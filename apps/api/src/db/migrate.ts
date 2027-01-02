import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type { Pool } from 'pg';
import { createPostgresPool } from './connection.js';

const migrationsDirectory = new URL('./migrations/', import.meta.url);

/** Apply each SQL migration once, in filename order, with a per-file transaction. */
export async function applyPostgresMigrations(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);
  const files = (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const filename of files) {
    const existing = await pool.query('SELECT filename FROM schema_migrations WHERE filename = $1', [
      filename
    ]);
    if (existing.rows.length > 0) continue;
    const sql = await readFile(new URL(filename, migrationsDirectory), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename, applied_at) VALUES ($1, $2)', [
        filename,
        new Date().toISOString()
      ]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required for db:migrate');
  const pool = createPostgresPool(databaseUrl);
  try {
    await applyPostgresMigrations(pool);
    console.log('Postgres migrations applied.');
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
