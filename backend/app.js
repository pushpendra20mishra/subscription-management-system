import express from 'express';
import { createApp } from './dist/create-app.js';
import { migrate } from './dist/db/migrate.js';
import { pool } from './dist/db/pool.js';
import { seed } from './dist/db/seed.js';

await migrate(pool);
await seed(pool);

const app = createApp(pool);
app.set('trust proxy', 1);
app.disable('x-powered-by');

if (typeof express !== 'function') {
  throw new Error('Express failed to load.');
}

export default app;
