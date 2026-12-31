import { createApp } from '@/app.js';
import { config } from '@/config.js';
import { migrate } from '@/db/migrate.js';
import { pool } from '@/db/pool.js';
import { seed } from '@/db/seed.js';

async function main(): Promise<void> {
  await migrate(pool);
  await seed(pool);

  const app = createApp(pool);

  app.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

main().catch((error: unknown) => {
  console.error("Failed to start API:", error);
  process.exit(1);
});
