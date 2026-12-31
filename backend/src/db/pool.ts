import pg from 'pg';
import { config } from '@/config.js';

const { Pool } = pg;

pg.types.setTypeParser(1082, (value) => value);

function shouldUseSsl(databaseUrl: string): boolean {
  if (process.env.PGSSLMODE === 'disable') {
    return false;
  }

  return (
    Boolean(process.env.VERCEL) ||
    databaseUrl.includes('sslmode=require') ||
    databaseUrl.includes('neon.tech')
  );
}

export function createPool(databaseUrl = config.databaseUrl): pg.Pool {
  if (shouldUseSsl(databaseUrl)) {
    return new Pool({
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: false },
    });
  }

  return new Pool({ connectionString: databaseUrl });
}

export const pool = createPool();
