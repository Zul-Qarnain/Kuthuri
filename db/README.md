# Database schemas

The TypeScript API currently uses the seeded `InMemoryStore` for zero-setup local development and tests. The database files below are provisioning/reference material, not an automatically selected runtime repository.

| Path | Engine | Current status |
| --- | --- | --- |
| `apps/api/src/db/schema.ts` | PostgreSQL via Drizzle | Typechecked schema for a future Postgres `Store` repository |
| `apps/api/src/db/migrations/0001_init.sql` | PostgreSQL | Migration for Neon/Supabase; apply with `npm run db:push` from `apps/api` |
| `db/migrations/0001_init.sql` | SQLite | Legacy schema reference; not executed by the TypeScript dev server |
| `db/postgres/0001_init.sql` | PostgreSQL + PostGIS | Legacy schema; not used by the current Drizzle schema or Compose file |

## Current Postgres schema

The Drizzle schema uses text IDs and RFC3339 timestamp strings to preserve the API wire format, JSONB `amenities_json` / `images_json` columns, and `BIGINT` for `price_bdt`. Geo coordinates remain `lat` / `lng`; radius search is computed in application code, so PostGIS is not required.

`DATABASE_URL` is read by `apps/api/drizzle.config.ts`. Setting it provisions the Postgres schema but does **not** currently switch `createStore()` away from the in-memory repository. A persistent repository can implement the existing `Store` interface without changing the HTTP contract.

## Cloudflare D1

D1 is SQLite-based and cannot use the Postgres Drizzle schema directly. For a D1-backed deployment, add a D1 repository and a SQLite-flavored migration; `db/migrations/0001_init.sql` is a reference for the legacy logical model. The current Worker uses the in-memory store.

`docker-compose.yml` provides an optional plain-Postgres container that mounts the current Drizzle migration for schema provisioning. Docker is not needed for the zero-setup development loop.
