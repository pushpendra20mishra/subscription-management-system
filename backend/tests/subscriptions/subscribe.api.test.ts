import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createApp } from '@/create-app.js';
import { createTestPool } from '../helpers.js';

const successCheckout = {
  planId: 'plan_basic',
  billingCycle: 'monthly',
  card: {
    number: '4242424242424242',
    expMonth: 12,
    expYear: 2030,
    cvv: '123',
  },
};

async function resetBillingData(pool: Pool) {
  await pool.query('DELETE FROM invoice_items');
  await pool.query('DELETE FROM invoices');
  await pool.query('DELETE FROM subscriptions');
  await pool.query('DELETE FROM payment_methods');
  await pool.query('DELETE FROM gateway_charges');
  await pool.query('DELETE FROM gateway_payment_methods');
  await pool.query('DELETE FROM api_idempotency');
}

describe('subscribe and invoices', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = await createTestPool();
  });

  beforeEach(async () => {
    await resetBillingData(pool);
    await pool.query(`UPDATE simulation_clock SET as_of_date = '2026-01-01'`);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('creates an active subscription and paid invoice after a successful payment', async () => {
    const app = createApp(pool);
    const response = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-success-1')
      .send(successCheckout);

    expect(response.status).toBe(201);
    expect(response.body.subscription.status).toBe('active');
    expect(response.body.subscription.planId).toBe('plan_basic');
    expect(response.body.subscription.billingCycle).toBe('monthly');
    expect(response.body.invoice.status).toBe('paid');
    expect(response.body.invoice.amountCents).toBe(1000);
    expect(response.body.invoice.description).toContain('Basic');
    expect(response.body.paymentMethod.last4).toBe('4242');
    expect(response.body.paymentMethod.brand).toBe('visa');
    expect(response.body.paymentMethod.number).toBeUndefined();
  });

  it('does not create a subscription when the card is declined', async () => {
    const app = createApp(pool);
    const response = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-fail-1')
      .send({
        ...successCheckout,
        card: { ...successCheckout.card, number: '4000000000000002' },
      });

    expect(response.status).toBe(402);
    expect(response.body.error.code).toBe('PAYMENT_FAILED');

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription).toBeNull();

    const invoices = await request(app).get('/api/invoices');
    expect(invoices.body.invoices).toHaveLength(1);
    expect(invoices.body.invoices[0]).toMatchObject({
      status: 'failed',
      amountCents: 1000,
    });
    expect(invoices.body.invoices[0].createdAt).toBeTruthy();
    expect(invoices.body.invoices[0].description).toBeTruthy();
  });

  it('rejects a second open subscription for the same user', async () => {
    const app = createApp(pool);
    await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-first')
      .send(successCheckout);

    const second = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-second')
      .send({ ...successCheckout, planId: 'plan_pro' });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('SUBSCRIPTION_EXISTS');
  });

  it('returns the current subscription after checkout', async () => {
    const app = createApp(pool);
    await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-current')
      .send(successCheckout);

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.status).toBe(200);
    expect(current.body.subscription.status).toBe('active');
    expect(current.body.plan.name).toBe('Basic');
    expect(current.body.paymentMethod.last4).toBe('4242');
  });

  it('charges the yearly price when yearly billing is selected', async () => {
    const app = createApp(pool);
    const response = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-yearly')
      .send({ ...successCheckout, billingCycle: 'yearly' });

    expect(response.status).toBe(201);
    expect(response.body.invoice.amountCents).toBe(10000);
    expect(response.body.subscription.currentPeriodEnd).toBe('2027-01-01');
  });

  it('rolls back the gateway charge when subscription persistence fails', async () => {
    const app = createApp(pool);
    await pool.query(`
      CREATE OR REPLACE FUNCTION fail_subscription_insert()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'forced subscription insert failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await pool.query(`
      CREATE TRIGGER fail_subscription_insert
      BEFORE INSERT ON subscriptions
      FOR EACH ROW
      EXECUTE FUNCTION fail_subscription_insert();
    `);

    try {
      const response = await request(app)
        .post('/api/subscriptions')
        .set('Idempotency-Key', 'sub-rollback-1')
        .send(successCheckout);

      expect(response.status).toBe(500);

      const current = await request(app).get('/api/subscriptions/current');
      expect(current.body.subscription).toBeNull();

      const charges = await pool.query(`SELECT id FROM gateway_charges WHERE status = 'succeeded'`);
      expect(charges.rowCount).toBe(0);
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS fail_subscription_insert ON subscriptions');
      await pool.query('DROP FUNCTION IF EXISTS fail_subscription_insert()');
    }
  });

  it('replays the original subscribe result for the same idempotency key', async () => {
    const app = createApp(pool);
    const first = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-replay')
      .send(successCheckout);
    const second = await request(app)
      .post('/api/subscriptions')
      .set('Idempotency-Key', 'sub-replay')
      .send(successCheckout);

    expect(second.status).toBe(201);
    expect(second.body.subscription.id).toBe(first.body.subscription.id);

    const invoices = await request(app).get('/api/invoices');
    expect(invoices.body.invoices).toHaveLength(1);
  });

  it('replays the same subscribe result when two requests share an idempotency key', async () => {
    const app = createApp(pool);
    const sendCheckout = () =>
      request(app)
        .post('/api/subscriptions')
        .set('Idempotency-Key', 'sub-concurrent')
        .send(successCheckout);

    const [first, second] = await Promise.all([sendCheckout(), sendCheckout()]);
    const statuses = [first.status, second.status].sort();

    expect(statuses).toEqual([201, 201]);
    expect(first.body.subscription.id).toBe(second.body.subscription.id);

    const current = await request(app).get('/api/subscriptions/current');
    expect(current.body.subscription.id).toBe(first.body.subscription.id);

    const invoices = await request(app).get('/api/invoices');
    expect(invoices.body.invoices).toHaveLength(1);
  });
});
