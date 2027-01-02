import { Pool, type PoolConfig } from 'pg';

/** Build a pg pool without sending TLS to local Docker Postgres by default. */
export function postgresPoolConfig(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const sslMode = url.searchParams.get('sslmode');
  url.searchParams.delete('sslmode');
  const managedHost = /(?:^|\.)(?:neon\.tech|supabase\.co)$/i.test(url.hostname);
  const useSsl = sslMode === 'require' || (sslMode !== 'disable' && managedHost);
  return {
    connectionString: url.toString(),
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 5
  };
}

export function createPostgresPool(databaseUrl: string): Pool {
  return new Pool(postgresPoolConfig(databaseUrl));
}
