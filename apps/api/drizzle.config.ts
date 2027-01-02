import { defineConfig } from 'drizzle-kit';

// Postgres provisioning for Neon/Supabase free tier. Node/Vercel select
// PostgresStore and Workers select NeonStore when DATABASE_URL is set;
// otherwise the dev store is in-memory.
// Cloudflare D1 is SQLite-based: use a SQLite-flavored schema instead of
// src/db/schema.ts (see README "Storage" section).
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? ''
  }
});
