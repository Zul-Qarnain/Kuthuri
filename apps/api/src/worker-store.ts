import { createNeonStore } from './db/neon-store.js';
import { InMemoryStore, type Store } from './store.js';

export interface WorkerStoreOptions {
  databaseUrl?: string;
}

export interface WorkerStoreDependencies {
  createNeonStore?: (databaseUrl: string) => Promise<Store>;
}

/** Select persistent Neon storage only when DATABASE_URL is configured. */
export async function createWorkerStore(
  options: WorkerStoreOptions = {},
  dependencies: WorkerStoreDependencies = {}
): Promise<Store> {
  if (options.databaseUrl) {
    return (dependencies.createNeonStore ?? createNeonStore)(options.databaseUrl);
  }
  return new InMemoryStore(true);
}
