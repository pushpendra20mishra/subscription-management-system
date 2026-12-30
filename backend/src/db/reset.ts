import type { Pool } from 'pg';
import { config } from '@/config.js';
import { migrate } from '@/db/migrate.js';
import { pool } from '@/db/pool.js';
import { seed } from '@/db/seed.js';
import { isDirectRun } from '@/shared/cli.js';
import { todayUtc } from '@/utils/dates.js';

function assertResetAllowed(): void {
  const environment = config.nodeEnv;
  const confirmed = process.env.ALLOW_DEMO_RESET === 'true';
  if (environment !== 'development' && environment !== 'test' && !confirmed) {
    throw new Error(
      'Demo data reset is disabled outside development/test. Set NODE_ENV=development or ALLOW_DEMO_RESET=true to continue.',
    );
  }
}

export async function resetDemoData(db: Pool = pool, startDate = todayUtc()): Promise<void> {
  assertResetAllowed();
  await migrate(db);
  await db.query('DELETE FROM invoice_items');
  await db.query('DELETE FROM invoices');
  await db.query('DELETE FROM subscriptions');
  await db.query('DELETE FROM payment_methods');
  await db.query('DELETE FROM gateway_charges');
  await db.query('DELETE FROM gateway_payment_methods');
  await db.query('DELETE FROM api_idempotency');
  await seed(db, startDate);
  await db.query('UPDATE simulation_clock SET as_of_date = $1 WHERE id = 1', [startDate]);
}

if (isDirectRun(import.meta.url)) {
  resetDemoData()
    .then(async () => {
      await pool.end();
      console.log('Demo data reset.');
    })
    .catch(async (error: unknown) => {
      await pool.end();
      console.error(error);
      process.exit(1);
    });
}
