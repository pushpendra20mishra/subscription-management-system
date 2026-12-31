import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createApp } from '@/create-app.js';
import { createTestPool } from './helpers.js';

describe('health and seed data', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = await createTestPool();
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('reports a healthy database connection', async () => {
    const response = await request(createApp(pool)).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      databaseStatus: 'healthy',
      appStatus: 'healthy',
    });
  });

  it('exposes the simulated clock', async () => {
    const response = await request(createApp(pool)).get('/api/clock');
    expect(response.status).toBe(200);
    expect(response.body.currentDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('seeds Basic, Pro, and Enterprise plans', async () => {
    const response = await request(createApp(pool)).get('/api/plans');
    expect(response.status).toBe(200);
    expect(response.body.plans.map((plan: { id: string }) => plan.id)).toEqual([
      'plan_basic',
      'plan_pro',
      'plan_enterprise',
    ]);
    expect(response.body.plans[0]).toMatchObject({
      name: 'Basic',
      monthlyPriceCents: 1000,
      yearlyPriceCents: 10000,
      features: ['1 Project'],
    });
  });
});
