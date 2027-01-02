import { drizzle } from 'drizzle-orm/node-postgres';
import { createPostgresPool } from './connection.js';
import { applyPostgresMigrations } from './migrate.js';
import { PostgresStore } from './postgres-store.js';
import * as schema from './schema.js';

/** Node/Vercel factory: owns pg pools and filesystem migrations. */
export async function createPostgresStore(databaseUrl: string): Promise<PostgresStore> {
  const pool = createPostgresPool(databaseUrl);
  const db = drizzle(pool, { schema });
  const store = new PostgresStore(db, {
    initialize: async () => {
      await applyPostgresMigrations(pool);
    },
    close: () => pool.end()
  });
  try {
    await store.initialize();
    return store;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
