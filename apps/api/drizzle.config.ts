import { defineConfig } from 'drizzle-kit';

// Postgres provisioning for Neon/Supabase free tier.
// The runtime dev store is in-memory (src/store.ts); this config provisions
// the Postgres schema so it can be wired as the repository backend later.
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
