import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { pool } from '@/db/pool.js';
import { isDirectRun } from '@/shared/cli.js';

const here = path.dirname(fileURLToPath(import.meta.url));

function resolveSchemaPath(): string {
  const candidates = [
    path.join(here, 'schema.sql'),
    path.resolve(here, '../../src/db/schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'backend/src/db/schema.sql'),
  ];

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error(`schema.sql was not found. Looked in: ${candidates.join(', ')}`);
  }

  return found;
}

const MIGRATE_LOCK_ID = 87423001;

export async function migrate(db: Pool = pool): Promise<void> {
  const schema = fs.readFileSync(resolveSchemaPath(), 'utf8');
  const client = await db.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK_ID]);
    await client.query(schema);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK_ID]);
    client.release();
  }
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
