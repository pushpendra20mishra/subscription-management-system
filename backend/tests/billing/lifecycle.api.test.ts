import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createApp } from '@/create-app.js';
import { createTestPool } from '../helpers.js';

const successCard = {
  number: '4242424242424242',
  expMonth: 12,
  expYear: 2030,
  cvv: '123',
};

async function resetBillingData(pool: Pool) {
  await pool.query('DELETE FROM invoice_items');
  await pool.query('DELETE FROM invoices');
  await pool.query('DELETE FROM subscriptions');
  await pool.query('DELETE FROM payment_methods');
  await pool.query('DELETE FROM gateway_charges');
  await pool.query('DELETE FROM gateway_payment_methods');
  await pool.query('DELETE FROM api_idempotency');
  await pool.query(`UPDATE simulation_clock SET as_of_date = '2026-01-01'`);
}

async function subscribe(app: ReturnType<typeof createApp>, card = successCard, key = 'life-sub') {
  const response = await request(app)
    .post('/api/subscriptions')
    .set('Idempotency-Key', key)
    .send({ planId: 'plan_basic', billingCycle: 'monthly', card });
  expect(response.status).toBe(201);
  return response.body.subscription as { id: string };
}

describe('plan changes, cancellation, and billing simulation', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = await createTestPool();
  });

  beforeEach(async () => {
    await resetBillingData(pool);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('upgrades immediately and charges a prorated amount', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    await request(app).post('/api/billing/simulate').send({ days: 15 });

    const preview = await request(app).get(`/api/subscriptions/${subscription.id}/preview?planId=plan_pro`);
    expect(preview.status).toBe(200);
    expect(preview.body.kind).toBe('upgrade');
    expect(preview.body.proration.totalDays).toBe(31);
    expect(preview.body.proration.remainingDays).toBe(16);
    expect(preview.body.proration.unusedCreditCents).toBe(516);
    expect(preview.body.proration.remainingChargeCents).toBe(1548);
    expect(preview.body.proration.netCents).toBe(1032);

    const upgraded = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'upgrade-1')
      .send({ planId: 'plan_pro' });

    expect(upgraded.status).toBe(200);
    expect(upgraded.body.subscription.planId).toBe('plan_pro');
    expect(upgraded.body.invoice.type).toBe('proration');
    expect(upgraded.body.invoice.amountCents).toBe(1032);
    expect(upgraded.body.subscription.currentPeriodEnd).toBe('2026-02-01');
  });

  it('replays the same upgrade result when two requests share an idempotency key', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    const sendUpgrade = () =>
      request(app)
        .post(`/api/subscriptions/${subscription.id}/change-plan`)
        .set('Idempotency-Key', 'upgrade-concurrent')
        .send({ planId: 'plan_pro' });

    const [first, second] = await Promise.all([sendUpgrade(), sendUpgrade()]);
    const statuses = [first.status, second.status].sort();

    expect(statuses).toEqual([200, 200]);
    expect(first.body.subscription.planId).toBe('plan_pro');
    expect(second.body.subscription.planId).toBe('plan_pro');
    expect(first.body.invoice.id).toBe(second.body.invoice.id);

    const invoices = await request(app).get('/api/invoices');
    const upgrades = invoices.body.invoices.filter(
      (invoice: { type: string }) => invoice.type === 'proration',
    );
    expect(upgrades).toHaveLength(1);
  });

  it('keeps the current plan when an upgrade payment fails', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    await request(app).put('/api/payment-method').send({
      card: { ...successCard, number: '4000000000000002' },
    });

    const upgraded = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'upgrade-fail')
      .send({ planId: 'plan_pro' });

    expect(upgraded.status).toBe(402);
    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.planId).toBe('plan_basic');
  });

  it('schedules a downgrade until the next renewal', async () => {
    const app = createApp(pool);
    await subscribe(app, successCard, 'down-sub');
    const current = await request(app).get('/api/subscriptions/current');
    await request(app)
      .post(`/api/subscriptions/${current.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'to-pro')
      .send({ planId: 'plan_pro' });

    const downgraded = await request(app)
      .post(`/api/subscriptions/${current.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'to-basic')
      .send({ planId: 'plan_basic' });

    expect(downgraded.status).toBe(200);
    expect(downgraded.body.subscription.planId).toBe('plan_pro');
    expect(downgraded.body.subscription.pendingPlanId).toBe('plan_basic');

    await request(app).post('/api/billing/simulate').send({});
    const afterRenewal = await request(app).get('/api/subscriptions/current');
    expect(afterRenewal.body.subscription.planId).toBe('plan_basic');
    expect(afterRenewal.body.subscription.pendingPlanId).toBeNull();
    expect(afterRenewal.body.subscription.currentPeriodStart).toBe('2026-02-01');
  });

  it('clears a pending downgrade when cancellation is scheduled for period end', async () => {
    const app = createApp(pool);
    await subscribe(app, successCard, 'cancel-pending-sub');
    const current = await request(app).get('/api/subscriptions/current');
    await request(app)
      .post(`/api/subscriptions/${current.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'cancel-pending-pro')
      .send({ planId: 'plan_pro' });
    await request(app)
      .post(`/api/subscriptions/${current.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'cancel-pending-basic')
      .send({ planId: 'plan_basic' });

    const scheduled = await request(app)
      .post(`/api/subscriptions/${current.body.subscription.id}/cancel`)
      .send({ mode: 'period_end' });

    expect(scheduled.status).toBe(200);
    expect(scheduled.body.subscription.cancelAtPeriodEnd).toBe(true);
    expect(scheduled.body.subscription.pendingPlanId).toBeNull();
    expect(scheduled.body.subscription.planId).toBe('plan_pro');
  });

  it('keeps the current plan and pending downgrade when that renewal payment fails', async () => {
    const app = createApp(pool);
    const created = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'pending-fail-sub')
      .send({
        planId: 'plan_pro',
        billingCycle: 'monthly',
        card: { ...successCard, number: '4000000000000341' },
      });
    expect(created.status).toBe(201);

    await request(app)
      .post(`/api/subscriptions/${created.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'pending-fail-basic')
      .send({ planId: 'plan_basic' });

    await request(app).post('/api/billing/simulate').send({});

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.status).toBe('past_due');
    expect(current.body.subscription.planId).toBe('plan_pro');
    expect(current.body.subscription.pendingPlanId).toBe('plan_basic');

    const invoices = await request(app).get('/api/invoices');
    const failedRenewal = invoices.body.invoices.find(
      (invoice: { type: string; status: string }) => invoice.type === 'renewal' && invoice.status === 'failed',
    );
    expect(failedRenewal.amountCents).toBe(1000);
    expect(failedRenewal.description).toContain('Basic');
  });

  it('cancels a past-due subscription immediately even when period-end cancel is requested', async () => {
    const app = createApp(pool);
    await subscribe(app, { ...successCard, number: '4000000000000341' }, 'past-due-cancel-sub');
    await request(app).post('/api/billing/simulate').send({});

    const pastDue = await request(app).get('/api/subscriptions/current');
    expect(pastDue.body.subscription.status).toBe('past_due');

    const cancelled = await request(app)
      .post(`/api/subscriptions/${pastDue.body.subscription.id}/cancel`)
      .send({ mode: 'period_end' });

    expect(cancelled.status).toBe(200);
    expect(cancelled.body.subscription.status).toBe('cancelled');
    expect(cancelled.body.subscription.nextRetryAt).toBeNull();

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription).toBeNull();

    await request(app).post('/api/billing/simulate').send({});
    const invoices = await request(app).get('/api/invoices');
    const failedAttempts = invoices.body.invoices.filter(
      (invoice: { status: string }) => invoice.status === 'failed',
    );
    expect(failedAttempts).toHaveLength(1);
  });

  it('blocks plan changes while the subscription is past due', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app, { ...successCard, number: '4000000000000341' }, 'past-due-plan-sub');
    await request(app).post('/api/billing/simulate').send({});

    const blocked = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'past-due-upgrade')
      .send({ planId: 'plan_pro' });

    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('PLAN_CHANGE_BLOCKED');
  });

  it('blocks plan changes after cancellation is scheduled', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app, successCard, 'cancel-plan-sub');
    await request(app).post(`/api/subscriptions/${subscription.id}/cancel`).send({ mode: 'period_end' });

    const blocked = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'cancel-upgrade')
      .send({ planId: 'plan_pro' });

    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('CANCEL_SCHEDULED');
  });

  it('updates the card on file and uses it for the next retry', async () => {
    const app = createApp(pool);
    await subscribe(app, { ...successCard, number: '4000000000000341' }, 'update-card-sub');
    await request(app).post('/api/billing/simulate').send({});

    const updated = await request(app).put('/api/payment-method').send({ card: successCard });
    expect(updated.status).toBe(200);
    expect(updated.body.paymentMethod.last4).toBe('4242');

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.paymentMethod.last4).toBe('4242');
    expect(current.body.subscription.status).toBe('past_due');

    await request(app).post('/api/billing/simulate').send({});
    const recovered = await request(app).get('/api/subscriptions/current');
    expect(recovered.body.subscription.status).toBe('active');
    expect(recovered.body.paymentMethod.last4).toBe('4242');
  });

  it('keeps the original billing day after a month-end start', async () => {
    const app = createApp(pool);
    await pool.query(`UPDATE simulation_clock SET as_of_date = '2026-01-31'`);
    await subscribe(app, successCard, 'month-end-sub');

    await request(app).post('/api/billing/simulate').send({});
    const afterFebruary = await request(app).get('/api/subscriptions/current');
    expect(afterFebruary.body.subscription.currentPeriodStart).toBe('2026-02-28');
    expect(afterFebruary.body.subscription.currentPeriodEnd).toBe('2026-03-31');
  });

  it('renews a yearly subscription twelve months later', async () => {
    const app = createApp(pool);
    await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'yearly-renew-sub')
      .send({ planId: 'plan_basic', billingCycle: 'yearly', card: successCard });

    const simulated = await request(app).post('/api/billing/simulate').send({});
    expect(simulated.status).toBe(200);
    expect(simulated.body.subscription.currentPeriodStart).toBe('2027-01-01');
    expect(simulated.body.subscription.currentPeriodEnd).toBe('2028-01-01');

    const invoices = await request(app).get('/api/invoices');
    const renewal = invoices.body.invoices.find((invoice: { type: string }) => invoice.type === 'renewal');
    expect(renewal.amountCents).toBe(10000);
    expect(renewal.status).toBe('paid');
  });

  it('prorates a yearly upgrade with yearly prices', async () => {
    const app = createApp(pool);
    const created = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'yearly-upgrade-sub')
      .send({ planId: 'plan_basic', billingCycle: 'yearly', card: successCard });
    await request(app).post('/api/billing/simulate').send({ days: 15 });

    const preview = await request(app).get(
      `/api/subscriptions/${created.body.subscription.id}/preview?planId=plan_pro`,
    );
    expect(preview.body.proration.totalDays).toBe(365);
    expect(preview.body.proration.remainingDays).toBe(350);
    expect(preview.body.proration.netCents).toBe(19178);

    const upgraded = await request(app)
      .post(`/api/subscriptions/${created.body.subscription.id}/change-plan`)
      .set('Idempotency-Key', 'yearly-upgrade')
      .send({ planId: 'plan_pro' });
    expect(upgraded.status).toBe(200);
    expect(upgraded.body.invoice.amountCents).toBe(19178);
    expect(upgraded.body.subscription.currentPeriodEnd).toBe('2027-01-01');
  });

  it('fails a renewal when the saved card has expired on the simulated clock', async () => {
    const app = createApp(pool);
    await subscribe(
      app,
      { ...successCard, expMonth: 1, expYear: 2026 },
      'expired-renew-sub',
    );
    await request(app).post('/api/billing/simulate').send({});

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.status).toBe('past_due');

    const invoices = await request(app).get('/api/invoices');
    const renewal = invoices.body.invoices.find((invoice: { type: string }) => invoice.type === 'renewal');
    expect(renewal.status).toBe('failed');
  });

  it('returns the cancelled subscription when cancel is retried', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app, successCard, 'cancel-retry-sub');
    const first = await request(app)
      .post(`/api/subscriptions/${subscription.id}/cancel`)
      .send({ mode: 'immediate' });
    const second = await request(app)
      .post(`/api/subscriptions/${subscription.id}/cancel`)
      .send({ mode: 'immediate' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.subscription.status).toBe('cancelled');
    expect(second.body.subscription.id).toBe(subscription.id);
  });

  it('processes every due renewal after a long clock jump', async () => {
    const app = createApp(pool);
    await subscribe(app, successCard, 'long-jump-sub');
    await request(app).post('/api/billing/simulate').send({ days: 1200 });

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.status).toBe('active');
    expect(current.body.subscription.currentPeriodStart).toBe('2029-04-01');
    expect(current.body.subscription.currentPeriodEnd).toBe('2029-05-01');

    const invoices = await request(app).get('/api/invoices');
    const renewals = invoices.body.invoices.filter((invoice: { type: string }) => invoice.type === 'renewal');
    expect(renewals).toHaveLength(39);
  });

  it('cancels immediately', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    const cancelled = await request(app)
      .post(`/api/subscriptions/${subscription.id}/cancel`)
      .send({ mode: 'immediate' });

    expect(cancelled.status).toBe(200);
    expect(cancelled.body.subscription.status).toBe('cancelled');
    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription).toBeNull();
  });

  it('keeps access until period end when cancellation is scheduled', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    const scheduled = await request(app)
      .post(`/api/subscriptions/${subscription.id}/cancel`)
      .send({ mode: 'period_end' });

    expect(scheduled.body.subscription.status).toBe('active');
    expect(scheduled.body.subscription.cancelAtPeriodEnd).toBe(true);

    await request(app).post('/api/billing/simulate').send({});
    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription).toBeNull();
  });

  it('renews successfully and writes a paid invoice', async () => {
    const app = createApp(pool);
    await subscribe(app);
    const simulated = await request(app).post('/api/billing/simulate').send({});

    expect(simulated.status).toBe(200);
    expect(simulated.body.subscription.status).toBe('active');
    expect(simulated.body.subscription.currentPeriodStart).toBe('2026-02-01');
    expect(simulated.body.subscription.currentPeriodEnd).toBe('2026-03-01');

    const invoices = await request(app).get('/api/invoices');
    expect(invoices.body.invoices.some((invoice: { type: string; status: string }) => invoice.type === 'renewal' && invoice.status === 'paid')).toBe(true);
  });

  it('moves a failed renewal to past due and recovers after a successful retry', async () => {
    const app = createApp(pool);
    await subscribe(app, { ...successCard, number: '4000000000000341' }, 'retry-sub');
    await request(app).post('/api/billing/simulate').send({});

    let current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.status).toBe('past_due');

    await request(app).put('/api/payment-method').send({ card: successCard });
    await request(app).post('/api/billing/simulate').send({});

    current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.status).toBe('active');
  });

  it('cancels the subscription after retries are exhausted', async () => {
    const app = createApp(pool);
    await subscribe(app, { ...successCard, number: '4000000000000341' }, 'exhaust-sub');
    await request(app).post('/api/billing/simulate').send({});
    await request(app).post('/api/billing/simulate').send({});
    await request(app).post('/api/billing/simulate').send({});
    await request(app).post('/api/billing/simulate').send({});

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription).toBeNull();

    const invoices = await request(app).get('/api/invoices');
    const failedAttempts = invoices.body.invoices.filter(
      (invoice: { status: string; type: string }) => invoice.status === 'failed',
    );
    expect(failedAttempts.length).toBeGreaterThanOrEqual(4);
  });

  it('dates a jumped renewal invoice on the period end, not the later clock date', async () => {
    const app = createApp(pool);
    await subscribe(app);
    await request(app).post('/api/billing/simulate').send({ days: 40 });

    const clock = await request(app).get('/api/clock');
    expect(clock.body.currentDate).toBe('2026-02-10');

    const invoices = await request(app).get('/api/invoices');
    const renewal = invoices.body.invoices.find(
      (invoice: { type: string }) => invoice.type === 'renewal',
    );
    expect(renewal.createdAt.slice(0, 10)).toBe('2026-02-01');
  });

  it('dates jumped retry invoices on each scheduled retry day', async () => {
    const app = createApp(pool);
    await subscribe(app, { ...successCard, number: '4000000000000341' }, 'jump-retry-sub');
    await request(app).post('/api/billing/simulate').send({ days: 40 });

    const invoices = await request(app).get('/api/invoices');
    const failedDates = invoices.body.invoices
      .filter((invoice: { status: string }) => invoice.status === 'failed')
      .map((invoice: { createdAt: string }) => invoice.createdAt.slice(0, 10));

    expect(failedDates).toEqual(['2026-02-06', '2026-02-04', '2026-02-02', '2026-02-01']);
  });

  it('lists a same-day upgrade invoice above the original subscription invoice', async () => {
    const app = createApp(pool);
    const subscription = await subscribe(app);
    const upgraded = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'same-day-upgrade')
      .send({ planId: 'plan_pro' });
    expect(upgraded.status).toBe(200);

    const invoices = await request(app).get('/api/invoices');
    expect(invoices.body.invoices.map((invoice: { description: string }) => invoice.description)).toEqual([
      'Upgrade from Basic to Pro',
      'Basic monthly subscription',
    ]);
  });
});
