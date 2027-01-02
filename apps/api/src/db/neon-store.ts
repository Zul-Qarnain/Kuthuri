import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { PostgresStore } from './postgres-store.js';
import * as schema from './schema.js';

/** Worker-safe persistent store using Neon's HTTP driver (no node:pg). */
export class NeonStore extends PostgresStore {}

export interface NeonStoreOptions {
  /** Test/adaptation hook; production callers normally omit this. */
  client?: NeonQueryFunction<false, false>;
  /** Set false only for construction tests; normal workers initialize/seed. */
  initialize?: boolean;
}

export async function createNeonStore(
  databaseUrl: string,
  options: NeonStoreOptions = {}
): Promise<NeonStore> {
  const client = options.client ?? neon(databaseUrl);
  const db = drizzle({ client, schema });
  const store = new NeonStore(db);
  // Migrations are deliberately run from Node (db:migrate), not from the
  // Worker: the HTTP driver cannot execute the multi-statement SQL files.
  if (options.initialize !== false) await store.initialize();
  return store;
}
