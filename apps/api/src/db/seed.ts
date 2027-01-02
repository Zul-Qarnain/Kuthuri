import { pathToFileURL } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { createPostgresPool } from './connection.js';
import { applyPostgresMigrations } from './migrate.js';
import { seedPostgres } from './postgres-store.js';
import * as schema from './schema.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required for db:seed');
  const pool = createPostgresPool(databaseUrl);
  try {
    await applyPostgresMigrations(pool);
    await seedPostgres(drizzle(pool, { schema }));
    console.log('Postgres demo seed applied (existing rows were left unchanged).');
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
