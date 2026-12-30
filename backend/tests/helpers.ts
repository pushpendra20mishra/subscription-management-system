import { createPool } from '@/db/pool.js';
import { migrate } from '@/db/migrate.js';
import { seed } from '@/db/seed.js';

export const testDatabaseUrl =
  process.env.DATABASE_URL ?? 'postgres://billing:billing@localhost:5433/subscription_billing';

export async function createTestPool() {
  const pool = createPool(testDatabaseUrl);
  await migrate(pool);
  await seed(pool, '2026-01-01');
  return pool;
}
