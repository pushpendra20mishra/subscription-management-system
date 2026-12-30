import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { pool } from '@/db/pool.js';
import { isDirectRun } from '@/helpers/cli.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function migrate(db: Pool = pool): Promise<void> {
  const schema = fs.readFileSync(path.join(here, 'schema.sql'), 'utf8');
  await db.query(schema);
  await db.query(
    `ALTER TABLE invoices
     ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  );
}

if (isDirectRun(import.meta.url)) {
  migrate()
    .then(async () => {
      await pool.end();
      console.log('Migrations applied.');
    })
    .catch(async (error: unknown) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
