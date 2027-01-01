# Database schemas

Kuthuri MVP ships two schema variants for the same logical model:

| Path | Engine | Used by |
| --- | --- | --- |
| `migrations/0001_init.sql` | SQLite | Local development and tests (embedded via `include_str!` and applied idempotently at startup) |
| `postgres/0001_init.sql` | PostgreSQL + PostGIS | Production path only (see `docker-compose.yml`; not executed by the Rust backend here) |

## SQLite (dev)

- Timestamps are RFC3339 UTC strings (`2025-01-01T10:00:00Z`), which compare
  lexicographically, so expiry checks can be done as string comparisons.
- `listings.lat` / `listings.lng` are plain `REAL` columns. Geo search
  (haversine) is computed in application code in `crates/api`.
- `amenities_json` / `images_json` are JSON arrays stored as text.
- `verified` is an integer boolean (`0`/`1`).
- Foreign keys are enabled per-connection (`PRAGMA foreign_keys = ON`) and all
  child tables use `ON DELETE CASCADE`, so hard-deleting a listing removes its
  favorites, viewings, conversations and messages.

## PostgreSQL + PostGIS (production)

- Native types: `uuid`, `timestamptz`, `boolean`, `jsonb`, `bigint`.
- `listings.location geography(Point, 4326)` replaces `lat`/`lng`, with a GiST
  index for radius searches:
  - SQLite dev: `haversine_km(lat1, lng1, lat2, lng2) <= radius_km` in app code.
  - Postgres: `ST_DWithin(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius_m)`.
  - Reading coordinates back: `ST_Y(location::geometry)` (lat), `ST_X(location::geometry)` (lng).
- `area` gets a `gin_trgm_ops` index so the case-insensitive `ILIKE '%area%'`
  search used in dev maps to a trigram index in production.
- `amenities` / `images` are `jsonb` columns instead of text.
- Enum-like columns (`kind`, `property_type`, `status`, `role`) carry
  `CHECK` constraints matching the Rust enums in `crates/core`.

When migrating a deployment from SQLite to Postgres, rewrite queries along
these lines; the HTTP API contract stays identical.
