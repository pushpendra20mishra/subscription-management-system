import type { Pool } from 'pg';
import { config } from '@/config.js';
import { pool } from '@/db/pool.js';
import { isDirectRun } from '@/helpers/cli.js';
import { todayUtc } from '@/utils/dates.js';

const PLANS = [
  {
    id: 'plan_basic',
    name: 'Basic',
    monthly: 1000,
    yearly: 10000,
    projectLimit: 1,
    features: ['1 Project'],
    rank: 1,
    sortOrder: 1,
  },
  {
    id: 'plan_pro',
    name: 'Pro',
    monthly: 3000,
    yearly: 30000,
    projectLimit: 10,
    features: ['10 Projects'],
    rank: 2,
    sortOrder: 2,
  },
  {
    id: 'plan_enterprise',
    name: 'Enterprise',
    monthly: 10000,
    yearly: 100000,
    projectLimit: null,
    features: ['Unlimited Projects'],
    rank: 3,
    sortOrder: 3,
  },
] as const;

export async function seed(db: Pool = pool, startDate = todayUtc()): Promise<void> {
  await db.query(
    `INSERT INTO users (id, name, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO NOTHING`,
    [config.demoUserId, 'Demo User', 'demo@example.com'],
  );

  for (const plan of PLANS) {
    await db.query(
      `INSERT INTO plans
        (id, name, monthly_price_cents, yearly_price_cents, project_limit, features_json, rank, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         monthly_price_cents = EXCLUDED.monthly_price_cents,
         yearly_price_cents = EXCLUDED.yearly_price_cents,
         project_limit = EXCLUDED.project_limit,
         features_json = EXCLUDED.features_json,
         rank = EXCLUDED.rank,
         sort_order = EXCLUDED.sort_order`,
      [
        plan.id,
        plan.name,
        plan.monthly,
        plan.yearly,
        plan.projectLimit,
        JSON.stringify(plan.features),
        plan.rank,
        plan.sortOrder,
      ],
    );
  }

  await db.query(
    `INSERT INTO simulation_clock (id, as_of_date)
     VALUES (1, $1)
     ON CONFLICT (id) DO NOTHING`,
    [startDate],
  );
}

if (isDirectRun(import.meta.url)) {
  seed()
    .then(async () => {
      await pool.end();
      console.log('Seed data applied.');
    })
    .catch(async (error: unknown) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
