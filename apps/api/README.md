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

Public listing `lat`/`lng` values are approximate by default. The API derives a deterministic 300–500 metre offset with HMAC-SHA256 using `KUTHURI_LOCATION_SALT`, or the JWT secret when no separate salt is configured. Owners and admins receive exact coordinates in their authorized listing responses; public lists, details, and customer favorites receive approximate values. Keep the salt secret and stable across instances so pins do not move between replicas.

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run dev` | Watch the Node server with `tsx` |
| `npm run build` | Compile the Node/Worker sources to `dist/` |
| `npm start` | Run `dist/node.js` |
| `npm test` | Run the Vitest/Hono API suite |
| `npm run typecheck` | Typecheck source, functions, and tests |
| `npm run db:push` | Apply the Drizzle Postgres schema using `DATABASE_URL` |
| `npm run db:migrate` | Apply tracked SQL migrations using `DATABASE_URL` |
| `npm run db:seed` | Apply migrations and insert the deterministic demo seed idempotently |

## Environment variables

Copy `apps/api/.env.example` as a reference and export the values in your shell or deployment dashboard. The Node scripts do not automatically load a `.env` file.

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Node HTTP port; defaults to `8080`. Ignored by Worker/Vercel routing. |
| `PUBLIC_API_URL` | No | Public API origin used for SSLCommerz callback URLs; defaults to the request origin. Do not append `/api/v1`. |
| `KUTHURI_JWT_SECRET` | Yes in production | HS256 access/refresh signing secret. Never commit a real value. |
| `KUTHURI_LOCATION_SALT` | No | Server-only HMAC salt for public listing location offsets. Defaults to `KUTHURI_JWT_SECRET`; use a separate strong random value in production. |
| `KUTHURI_DEV_OTP` | No | Set to `1` or `true` to return development OTP codes. |
| `KUTHURI_CORS_ORIGINS` | No | Comma-separated allowed browser origins. `CORS_ORIGINS` is accepted as an alias. Localhost and `127.0.0.1` development origins are also allowed. |
| `DATABASE_URL` | No for zero-setup dev | Selects the persistent Postgres repository on Node/Vercel and the Neon HTTP repository on Workers. Unset uses the seeded in-memory store. Run migrations from Node before using it on a Worker. |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD` | No for mock dev | SSLCommerz sandbox credentials. If either is unset, the explicit mock provider is used outside production. |
| `SSLCOMMERZ_SANDBOX` | No | Defaults to true; set `0`/`false` only for the live gateway after configuring real credentials. |
| `SMS_API_URL`, `SMS_API_KEY` | No for mock dev | HTTP SMS aggregator endpoint and key. Without a URL, development uses the mock OTP sender; production requires a configured provider. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | No | Web Push configuration boundary. Subscription storage works without keys; live delivery requires an injected VAPID sender adapter. |
| `UPLOAD_DIR` | No | Local development upload directory; defaults to the OS temp directory. |
| `PUBLIC_UPLOAD_URL` | No | Public base URL for locally stored files; defaults to the request origin plus `/api/v1/uploads/files`. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | No | Enable R2 presigned uploads. Use secret storage for the first three values; no real credentials are committed. |
| `R2_REGION`, `R2_ENDPOINT` | No | Optional R2 region (default `auto`) and S3-compatible endpoint override. |
| `COOKIE_SECURE` | No | Set to `1`/`true` to force the refresh cookie's `Secure` flag. |
| `COOKIE_SAMESITE` | No | Defaults to `Lax`. For a cross-site web/API deployment, set `None` and use HTTPS so the cookie is sent with credentialed fetches. |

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

All API routes are under `/api/v1`, with `GET /health` also available at the root. The suite covers OTP login and refresh, RBAC, listing moderation, search, favorites, viewings, conversations, messages, payments, notifications, reviews, offers, and admin endpoints.

Phase 3 route summary:

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/payments/promotions` | Homeowner creates an idempotent promotion payment and receives a gateway redirect URL. |
| GET | `/payments` | List the current user's payments. |
| GET | `/payments/{id}` | Read one of the current user's payments. |
| POST | `/payments/sslcommerz/ipn` | Verify SSLCommerz `verify_sign`, validate amount/status, and apply the payment transition idempotently. |
| POST | `/payments/sslcommerz/success`, `/fail`, `/cancel` | Gateway success/failure/cancellation callbacks. Configured gateways require signatures; mock callbacks are development-only. |
| GET | `/admin/payments` | List all payments (admin). |
| GET | `/notifications`, `/notifications/unread-count` | In-app notification center and unread count. |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | Mark notifications read. |
| POST/DELETE | `/notifications/push-subscriptions` | Save or remove a Web Push subscription. |
| GET/POST | `/listings/{id}/reviews` | Public visible reviews or create an eligible customer review. |
| POST | `/reviews/{id}/response` | Listing owner/admin responds to a review. |
| GET | `/admin/reviews` | List reviews, optionally filtered by `listing_id` (admin). |
| PATCH/DELETE | `/admin/reviews/{id}` | Hide/show or delete a review (admin). |
| POST/GET | `/listings/{id}/offers` | Create an offer or list offers visible to the caller. |
| GET | `/offers`, `/offers/{id}` | List the user's incoming/outgoing offers or read one participant offer. |
| POST | `/offers/{id}/decision` | Owner accept/decline/counter, or customer response to a counter-offer. |
| POST | `/offers/{id}/withdraw` | Customer withdraws a pending/countered offer. |
| POST | `/viewings/{id}/decision` | Listing owner accepts or declines a viewing request. |

Errors have this shape:

```json
{ "error": { "code": "validation_error", "message": "..." } }
```

## Storage

The zero-setup development runtime uses the seeded `InMemoryStore` in `src/store.ts` when `DATABASE_URL` is unset. Data is reset when the process or Worker isolate restarts; no database setup is required for local development and tests.

Set `DATABASE_URL` on Node or Vercel to select `PostgresStore`, which implements the same `Store` contract through Drizzle and `node-postgres`. Cloudflare Workers select `NeonStore`, the same repository logic backed by `drizzle-orm/neon-http` and `@neondatabase/serverless`, when `DATABASE_URL` is set. With no URL, both runtimes use the seeded in-memory store:

```bash
export DATABASE_URL='postgresql://user:password@host.neon.tech/kuthuri?sslmode=require'
npm run db:migrate
npm run db:seed
npm run dev
```

The Node server also applies migrations and the idempotent demo seed during store initialization. `src/db/schema.ts` and `src/db/migrations/0001_init.sql` plus `0002_phase3.sql` define the schema; `drizzle.config.ts` supports Drizzle tooling. Local Docker Postgres is supported without TLS by default, while Neon/Supabase hosts and `sslmode=require` enable TLS.

**Worker migration rule:** the Neon HTTP driver is intentionally not used to execute the multi-statement filesystem migration files. Run `npm run db:migrate` from Node/Vercel (or apply both SQL files through your Postgres provider) before deploying the Worker with `DATABASE_URL`. The Worker does not import `pg`, `node:fs`, or other Node builtins; its dry-run bundle is checked in CI/local verification. If the database has not been migrated, Worker initialization fails rather than silently using memory.

**Verification limit:** this VM has no Docker, `psql`, or real Postgres service. Repository mapping, SSL configuration, Worker store selection, and a mocked Neon client construction are unit-tested, but a real Neon/Supabase/local Postgres integration test has not been run. Run migration, seed, and API smoke tests against your database before relying on persistence in production. A timeboxed PGlite test-only `node-postgres` adapter attempt failed during seed with `e.types?.forEach is not a function`; the test and dependency were reverted, and PGlite is not a supported integration path in this phase.

For local uploads, `POST /api/v1/uploads/local` stores validated JPEG/PNG/WebP files outside the repository by default and serves them from `/api/v1/uploads/files/:key`. Set `UPLOAD_DIR` and `PUBLIC_UPLOAD_URL` to override those defaults. `POST /api/v1/uploads/presign` returns SigV4-presigned R2 PUT URLs when the `R2_*` variables are configured; otherwise it returns `503 upload_unavailable`. Uploads are limited to 5 files, 5 MiB each, with JPEG/PNG/WebP content types.

The web refresh token is also available in the `kuthuri_refresh` HttpOnly cookie. Bearer refresh tokens remain in JSON for native clients. The cookie defaults to `SameSite=Lax`; set `COOKIE_SAMESITE=None` and HTTPS for a cross-site web/API deployment, and allow the exact web origin in CORS.

Cloudflare D1 is SQLite-based, not Postgres-based. A D1 deployment still needs a separate D1 repository and SQLite-flavored migration; the Postgres schema must not be applied to D1. Local-disk uploads are Node-only. The Worker supports persistent Postgres through Neon HTTP, not through `node:pg` or filesystem uploads.

OTP request and verification attempt limits remain enforced per phone (5 requests per 15 minutes and 5 failed attempts). These limits use the selected store; an in-memory store resets with the process, and there is no shared distributed rate limiter across serverless instances. Use platform/WAF rate limiting at the edge for production abuse protection.

## Cloudflare Workers (free tier)

From `apps/api`:

```bash
npx wrangler deploy
npx wrangler secret put KUTHURI_JWT_SECRET
```

`wrangler.toml` points to `src/worker.ts`, which exports the Hono application as a Worker fetch handler. Use `npx wrangler dev` for local Worker preview. Configure `KUTHURI_CORS_ORIGINS` and other non-secret settings in `[vars]` or the Cloudflare dashboard. Without `DATABASE_URL`, the Worker uses the seeded in-memory store. To enable persistence, run `npm run db:migrate` and `npm run db:seed` from Node first, then set `DATABASE_URL` as a Worker secret so `NeonStore` uses the Neon HTTP driver. Local-disk uploads remain Node-only.

## Vercel (free tier)

Deploy with **apps/api as the project root** so Vercel discovers the functions:

- `api/index.ts` handles the API entry point.
- `api/[...path].ts` forwards all `/api/*` paths to the same Hono application.
- `vercel.json` maps the root health check to `/api/v1/health`.

Add `KUTHURI_JWT_SECRET` and the deployed web origin to `KUTHURI_CORS_ORIGINS` in the Vercel environment variables. Do not enable `KUTHURI_DEV_OTP` in production. Vercel's Node functions can use `DATABASE_URL` for `PostgresStore`; run `npm run db:migrate` and `npm run db:seed` against that database during provisioning. For a cross-site web origin, also configure `COOKIE_SAMESITE=None` and HTTPS.

## Payments, notifications, reviews, and offers

Payments use the SSLCommerz sandbox abstraction. With no store credentials, development uses `MockPaymentProvider`; a configured provider uses `https://sandbox.sslcommerz.com` by default. The IPN endpoint verifies the gateway's MD5 `verify_sign` construction, checks transaction amount/currency/status, and treats replays idempotently. A paid promotion marks the listing `featured` and sets `promoted_until` once. Mock payment callbacks and mock SMS delivery are not production providers; production requests fail clearly when those providers are not configured.

Notifications are persisted in-app before best-effort push delivery. Web Push subscriptions can be stored without VAPID keys. `PushSender` is the delivery boundary: the default is a no-op when keys are unset, and a real VAPID encryption/signing adapter must be injected for live delivery. FCM is represented by a separate interface stub for native clients; no FCM delivery is implemented or claimed here. SMS OTP uses the mock provider in development or the HTTP aggregator configured by `SMS_API_URL`/`SMS_API_KEY`; `dev_code` remains gated by `KUTHURI_DEV_OTP`.

Reviews require a prior viewing request or conversation with the listing owner, allow one review per customer/listing, and support owner responses plus admin hide/delete moderation. Offers are restricted to published sale listings and support pending, countered, accepted, declined, and withdrawn states with notifications.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
