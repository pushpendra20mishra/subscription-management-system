import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createApp } from '@/app.js';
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
    expect(preview.body.proration.netCents).toBeGreaterThan(0);

    const upgraded = await request(app)
      .post(`/api/subscriptions/${subscription.id}/change-plan`)
      .set('Idempotency-Key', 'upgrade-1')
      .send({ planId: 'plan_pro' });

    expect(upgraded.status).toBe(200);
    expect(upgraded.body.subscription.planId).toBe('plan_pro');
    expect(upgraded.body.invoice.type).toBe('proration');
    expect(upgraded.body.invoice.amountCents).toBe(preview.body.proration.netCents);
    expect(upgraded.body.subscription.currentPeriodEnd).toBe('2026-02-01');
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
