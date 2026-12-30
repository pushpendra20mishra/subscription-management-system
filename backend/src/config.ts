import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, '..', '..', '.env') });
dotenv.config({ path: path.join(here, '..', '.env') });

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://billing:billing@localhost:5433/subscription_billing',
  demoUserId: process.env.DEMO_USER_ID ?? 'user_demo',
  nodeEnv: process.env.NODE_ENV ?? 'development',
};
