import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { SimulatedClock } from '@/utils/clock.js';
import { MockPaymentGateway } from '@/gateway/mock-payment-gateway.js';
import { createTestPool } from '../helpers.js';

const successCard = {
  number: '4242424242424242',
  expMonth: 12,
  expYear: 2030,
  cvv: '123',
};

describe('mock payment gateway', () => {
  let pool: Pool;
  let gateway: MockPaymentGateway;

  beforeAll(async () => {
    pool = await createTestPool();
    gateway = new MockPaymentGateway(pool, new SimulatedClock(pool));
  });

  beforeEach(async () => {
    await pool.query('DELETE FROM gateway_charges');
    await pool.query('DELETE FROM gateway_payment_methods');
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('tokenizes a valid card without storing the full number or CVV', async () => {
    const token = await gateway.tokenize(successCard);

    expect(token.last4).toBe('4242');
    expect(token.brand).toBe('visa');
    expect(token.token).toMatch(/^tok_/);

    const stored = await pool.query('SELECT * FROM gateway_payment_methods WHERE token = $1', [
      token.token,
    ]);
    expect(JSON.stringify(stored.rows[0])).not.toContain('4242424242424242');
    expect(JSON.stringify(stored.rows[0])).not.toContain('123');
  });

  it('charges a success card', async () => {
    const method = await gateway.tokenize(successCard);
    const charge = await gateway.charge({
      amountCents: 1000,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-success-1',
    });

    expect(charge.status).toBe('succeeded');
    expect(charge.replayed).toBe(false);
  });

  it('always declines a card ending in 0002', async () => {
    const method = await gateway.tokenize({
      number: '4000000000000002',
      expMonth: 12,
      expYear: 2030,
      cvv: '123',
    });
    const charge = await gateway.charge({
      amountCents: 1000,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-fail-0002',
    });

    expect(charge.status).toBe('failed');
    expect(charge.failureReason).toBe('card_declined');
  });

  it('declines a 0341 card after the first successful charge', async () => {
    const method = await gateway.tokenize({
      number: '4000000000000341',
      expMonth: 12,
      expYear: 2030,
      cvv: '123',
    });

    const first = await gateway.charge({
      amountCents: 1000,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-0341-first',
    });
    const second = await gateway.charge({
      amountCents: 1000,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-0341-second',
    });

    expect(first.status).toBe('succeeded');
    expect(second.status).toBe('failed');
  });

  it('replays the original result for the same idempotency key and payload', async () => {
    const method = await gateway.tokenize(successCard);
    const request = {
      amountCents: 2500,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-replay-1',
    };

    const first = await gateway.charge(request);
    const second = await gateway.charge(request);
    const charges = await pool.query('SELECT id FROM gateway_charges');

    expect(second.replayed).toBe(true);
    expect(second.id).toBe(first.id);
    expect(charges.rowCount).toBe(1);
  });

  it('replays one charge when two requests share an idempotency key', async () => {
    const method = await gateway.tokenize(successCard);
    const request = {
      amountCents: 1800,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-concurrent-1',
    };

    const [first, second] = await Promise.all([gateway.charge(request), gateway.charge(request)]);
    const charges = await pool.query('SELECT id FROM gateway_charges');

    expect(first.id).toBe(second.id);
    expect([first.replayed, second.replayed].filter(Boolean)).toHaveLength(1);
    expect(charges.rowCount).toBe(1);
  });

  it('rejects the same idempotency key with a different payload', async () => {
    const method = await gateway.tokenize(successCard);
    await gateway.charge({
      amountCents: 1000,
      paymentMethodToken: method.token,
      idempotencyKey: 'charge-conflict-1',
    });

    await expect(
      gateway.charge({
        amountCents: 2000,
        paymentMethodToken: method.token,
        idempotencyKey: 'charge-conflict-1',
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'IDEMPOTENCY_CONFLICT',
    });
  });
});
