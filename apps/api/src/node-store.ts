import { createPostgresStore } from './db/node-postgres-store.js';
import { InMemoryStore, type Store } from './store.js';

/** Node/Vercel store factory with statically traceable Postgres imports. */
export async function createNodeStore(options: { databaseUrl?: string } = {}): Promise<Store> {
  if (options.databaseUrl) return createPostgresStore(options.databaseUrl);
  return new InMemoryStore(true);
}
