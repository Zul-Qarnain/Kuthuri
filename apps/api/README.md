# Kuthuri API

TypeScript + Hono implementation of the Kuthuri HTTP API. It preserves the web app's snake_case DTOs, `/api/v1` routes, status codes, and `{ "error": { "code", "message" } }` error envelope.

The same application can run as a Node server, a Cloudflare Worker, or Vercel serverless functions.

## Run locally

Requirements: Node.js 24 and npm.

```bash
cd apps/api
npm ci
KUTHURI_DEV_OTP=1 npm run dev
```

The development server listens on **http://localhost:8080**. Set `PORT` to use another port, for example `PORT=8081 npm run dev` when port 8080 is occupied.

For a compiled server:

```bash
npm run build
KUTHURI_DEV_OTP=1 npm start
```

`KUTHURI_DEV_OTP=1` returns `dev_code` from the OTP request endpoint for local sign-in. Do not enable it in production. If `KUTHURI_JWT_SECRET` is unset, the server logs a loud development warning and uses a public development fallback; set a strong secret outside local development.

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run dev` | Watch the Node server with `tsx` |
| `npm run build` | Compile the Node/Worker sources to `dist/` |
| `npm start` | Run `dist/node.js` |
| `npm test` | Run the Vitest/Hono API suite |
| `npm run typecheck` | Typecheck source, functions, and tests |
| `npm run db:push` | Apply the Drizzle Postgres schema using `DATABASE_URL` |

## Environment variables

Copy `apps/api/.env.example` as a reference and export the values in your shell or deployment dashboard. The Node scripts do not automatically load a `.env` file.

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Node HTTP port; defaults to `8080`. Ignored by Worker/Vercel routing. |
| `KUTHURI_JWT_SECRET` | Yes in production | HS256 access/refresh signing secret. Never commit a real value. |
| `KUTHURI_DEV_OTP` | No | Set to `1` or `true` to return development OTP codes. |
| `KUTHURI_CORS_ORIGINS` | No | Comma-separated allowed browser origins. `CORS_ORIGINS` is accepted as an alias. Localhost and `127.0.0.1` development origins are also allowed. |
| `DATABASE_URL` | No for the dev server | Postgres URL used by Drizzle provisioning for Neon/Supabase. See the storage note below. |

Example local CORS configuration:

```bash
KUTHURI_CORS_ORIGINS=http://localhost:5173,https://kuthuri-web.vercel.app
```

For a deployed web app, use its real Vercel or Cloudflare Pages origin; the placeholder `kuthuri-web.vercel.app` is only an example.

## Demo data and API

The seeded demo users are:

| Phone | Role |
| --- | --- |
| `+8801700000001` | customer |
| `+8801700000002` | homeowner |
| `+8801700000003` | admin |
| `+8801700000004` | homeowner |

All API routes are under `/api/v1`, with `GET /health` also available at the root. The suite covers OTP login and refresh, RBAC, listing moderation, search, favorites, viewings, conversations, messages, and admin endpoints.

Errors have this shape:

```json
{ "error": { "code": "validation_error", "message": "..." } }
```

## Storage

> **Top next step:** implement a Postgres-backed `Store` selected by `DATABASE_URL`, while keeping the seeded in-memory store as the default for development and tests. The current runtime does not provide persistence.

The zero-setup development runtime uses the seeded `InMemoryStore` in `src/store.ts`. Data is reset when the process or Worker isolate restarts; no database setup is required for local development and tests.

Postgres provisioning files are included:

- `src/db/schema.ts` — Drizzle schema for Neon/Supabase.
- `src/db/migrations/0001_init.sql` — PostgreSQL migration.
- `drizzle.config.ts` — reads `DATABASE_URL`.

The schema and migration are present and typechecked, but the current runtime does **not** yet switch `createStore()` to a Postgres repository when `DATABASE_URL` is set. A persistent Postgres repository can implement the existing `Store` interface without changing the HTTP contract.

Cloudflare D1 is SQLite-based, not Postgres-based. For a D1-backed deployment, provide a D1 repository and a SQLite-flavored migration (the legacy `db/migrations/0001_init.sql` is a reference); do not apply the Postgres schema to D1. The Worker currently uses the same in-memory store as local development.

## Cloudflare Workers (free tier)

From `apps/api`:

```bash
npx wrangler deploy
npx wrangler secret put KUTHURI_JWT_SECRET
```

`wrangler.toml` points to `src/worker.ts`, which exports the Hono application as a Worker fetch handler. Use `npx wrangler dev` for local Worker preview. Configure `KUTHURI_CORS_ORIGINS` and other non-secret settings in `[vars]` or the Cloudflare dashboard. Remember the in-memory storage limitation above when deploying beyond a demo.

## Vercel (free tier)

Deploy with **apps/api as the project root** so Vercel discovers the functions:

- `api/index.ts` handles the API entry point.
- `api/[...path].ts` forwards all `/api/*` paths to the same Hono application.
- `vercel.json` maps the root health check to `/api/v1/health`.

Add `KUTHURI_JWT_SECRET` and the deployed web origin to `KUTHURI_CORS_ORIGINS` in the Vercel environment variables. Do not enable `KUTHURI_DEV_OTP` in production. Vercel functions use the in-memory store unless a persistent `Store` implementation is added.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
