import type { Pool } from 'pg';
import { migrate } from '@/db/migrate.js';
import { pool } from '@/db/pool.js';
import { seed } from '@/db/seed.js';
import { isDirectRun } from '@/helpers/cli.js';
import { todayUtc } from '@/utils/dates.js';

export async function resetDemoData(db: Pool = pool, startDate = todayUtc()): Promise<void> {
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
