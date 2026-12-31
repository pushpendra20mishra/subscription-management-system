import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createTestPool } from '../helpers.js';

describe('database constraints', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = await createTestPool();
  });

  afterAll(async () => {
    await pool.query('DELETE FROM invoice_items');
    await pool.query('DELETE FROM invoices');
    await pool.query('DELETE FROM subscriptions');
    await pool.query('DELETE FROM payment_methods');
    await pool?.end();
  });

  it('rejects a plan with a non-positive monthly price', async () => {
    await expect(
      pool.query(
        `INSERT INTO plans
          (id, name, monthly_price_cents, yearly_price_cents, features_json, rank, sort_order)
         VALUES ('plan_invalid', 'Invalid', 0, 10000, '["x"]', 9, 9)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects a second open subscription for the same user', async () => {
    await pool.query('DELETE FROM invoice_items');
    await pool.query('DELETE FROM invoices');
    await pool.query('DELETE FROM subscriptions');
    await pool.query('DELETE FROM payment_methods');

    await pool.query(
      `INSERT INTO payment_methods
        (id, user_id, gateway_token, last4, brand, exp_month, exp_year, created_at)
       VALUES ('pm_constraint', 'user_demo', 'tok_constraint', '4242', 'visa', 12, 2030, NOW())`,
    );
    await pool.query(
      `INSERT INTO subscriptions (
        id, user_id, plan_id, billing_cycle, status, current_period_start, current_period_end,
        payment_method_id, created_at, updated_at
      ) VALUES (
        'sub_open_1', 'user_demo', 'plan_basic', 'monthly', 'active', '2026-01-01', '2026-02-01',
        'pm_constraint', NOW(), NOW()
      )`,
    );

    await expect(
      pool.query(
        `INSERT INTO subscriptions (
          id, user_id, plan_id, billing_cycle, status, current_period_start, current_period_end,
          payment_method_id, created_at, updated_at
        ) VALUES (
          'sub_open_2', 'user_demo', 'plan_pro', 'monthly', 'past_due', '2026-01-01', '2026-02-01',
          'pm_constraint', NOW(), NOW()
        )`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects an invoice with an unknown type', async () => {
    await expect(
      pool.query(
        `INSERT INTO invoices
          (id, user_id, type, status, amount_cents, currency, description, created_at)
         VALUES ('inv_bad_type', 'user_demo', 'refund', 'paid', 1000, 'USD', 'Bad type', NOW())`,
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects a gateway charge for an unknown token', async () => {
    await expect(
      pool.query(
        `INSERT INTO gateway_charges
          (id, idempotency_key, request_fingerprint, amount_cents, payment_method_token, status, created_at)
         VALUES ('ch_missing', 'missing-token', 'fp', 1000, 'tok_missing', 'succeeded', NOW())`,
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
});
