import pg from 'pg';
import { config } from '@/config.js';

const { Pool } = pg;

pg.types.setTypeParser(1082, (value) => value);

export function createPool(databaseUrl = config.databaseUrl): pg.Pool {
  return new Pool({ connectionString: databaseUrl });
}

export const pool = createPool();
