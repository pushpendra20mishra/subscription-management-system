import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createApp } from '@/app.js';
import { createTestPool } from '../helpers.js';

describe('POST /api/gateway/tokens', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = await createTestPool();
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('returns a token, last4, and brand for a valid card', async () => {
    const response = await request(createApp(pool)).post('/api/gateway/tokens').send({
      number: '4242424242424242',
      expMonth: 12,
      expYear: 2030,
      cvv: '123',
    });

    expect(response.status).toBe(201);
    expect(response.body.token).toMatch(/^tok_/);
    expect(response.body.last4).toBe('4242');
    expect(response.body.brand).toBe('visa');
    expect(response.body.number).toBeUndefined();
    expect(response.body.cvv).toBeUndefined();
  });

  it('rejects an invalid card number', async () => {
    const response = await request(createApp(pool)).post('/api/gateway/tokens').send({
      number: '4242424242424241',
      expMonth: 12,
      expYear: 2030,
      cvv: '123',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_CARD');
  });
});
