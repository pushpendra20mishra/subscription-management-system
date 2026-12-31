import express from 'express';
import { createApp } from '@/create-app.js';
import { config } from '@/config.js';
import { migrate } from '@/db/migrate.js';
import { pool } from '@/db/pool.js';
import { seed } from '@/db/seed.js';

await migrate(pool);
await seed(pool);

const app = createApp(pool);
app.set('trust proxy', 1);
app.disable('x-powered-by');

if (typeof express !== 'function') {
  throw new Error('Express failed to load.');
}

if (!process.env.VERCEL) {
  app.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

export default app;
