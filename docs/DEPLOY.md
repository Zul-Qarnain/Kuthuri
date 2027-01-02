# Deploy Kuthuri on free tiers

**Updated:** 2027-01-02. These are deployment instructions, not a claim that accounts, domains, or production services have been created.

> **Persistence note:** Node and Vercel select the Drizzle Postgres repository when `DATABASE_URL` is set; Cloudflare Workers select the Neon HTTP repository under the same variable. Unset keeps the seeded in-memory fallback. The current VM has no real Postgres service, so mapping/SSL unit tests and the Worker bundle dry-run pass but live Neon/Supabase/local integration remains unverified. Run `npm run db:migrate` and `npm run db:seed` from Node before enabling the Worker database path; the HTTP driver does not execute filesystem migrations. See [`apps/api/README.md`](../apps/api/README.md).

## Choose a topology

You can deploy the web app and API to different providers. The API origin is shared by web, GPUI, and mobile clients; the API contract remains `/api/v1`.

```text
Web origin  ──HTTPS──> API origin /api/v1
Native app  ──HTTPS──> API origin /api/v1
API (Node/Vercel) ──Drizzle Postgres repository──> Neon or Supabase
API (Worker)      ──Neon HTTP when DATABASE_URL is set; otherwise memory──> Postgres/isolate
Media       ──R2 presigned uploads / local dev disk──> object storage
```

Use an API origin such as `https://api.example.com`, not a URL already ending in `/api/v1`. The web and native clients append `/api/v1` themselves.

## Environment variables

| Variable | Where | Value and notes |
| --- | --- | --- |
| `PUBLIC_API_URL` | Web build/runtime, native clients, and optionally API | API origin only, for example `https://api.example.com`; do not append `/api/v1`. The API uses it for SSLCommerz callback URLs when set. |
| `API_URL` | Optional web SSR server environment | Server-only API origin override when `PUBLIC_API_URL` is not suitable for SSR. |
| `DATABASE_URL` | Node/Vercel/Worker API secret environment | Selects persistent Postgres for Neon/Supabase/local Postgres on Node and Neon HTTP on Workers. Unset uses seeded memory. Migrate/seed from Node before enabling it on a Worker. |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD`, `SSLCOMMERZ_SANDBOX` | API secret/environment | SSLCommerz sandbox promotion provider. Unset uses the development mock; production requires configured credentials. |
| `SMS_API_URL`, `SMS_API_KEY` | API secret/environment | HTTP SMS aggregator for OTP. Production requires a configured provider; development can use the mock. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | API secret/environment | Web Push configuration boundary. Subscription storage works without them; live delivery needs an injected VAPID adapter. |
| `KUTHURI_JWT_SECRET` | API secret manager/dashboard | Strong random HS256 secret. Store it in Vercel/Cloudflare secrets, never in Git or docs. |
| `KUTHURI_LOCATION_SALT` | Optional API secret environment | Server-only HMAC salt for public listing location offsets. Defaults to `KUTHURI_JWT_SECRET`; use a separate strong random value for defense in depth. |
| `CORS_ORIGINS` | API environment | Comma-separated exact browser origins, for example `https://web.example.com`. `KUTHURI_CORS_ORIGINS` is also accepted. |
| `KUTHURI_DEV_OTP` | API environment | Leave unset in production. `1`/`true` exposes `dev_code`. |
| `ADAPTER` | Web build environment | `vercel` or `cloudflare`; this is a build selector, not a secret. |
| `PORT` | Local Node API only | Defaults to `8080`; provider platforms assign their own routing. |
| `COOKIE_SAMESITE`, `COOKIE_SECURE` | API environment | Refresh cookie defaults to `Lax`; use `None` plus HTTPS/`Secure` for a cross-site web/API origin. |
| `UPLOAD_DIR`, `PUBLIC_UPLOAD_URL` | Node API environment | Optional local-disk upload directory and public file base URL. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | API secret environment | Optional R2 presigned-upload configuration; never commit credentials. |

Localhost development can use `http://localhost:5173` and `http://127.0.0.1:8080`. Production CORS entries must match the exact scheme, host, and port of the web origin; a path is not an origin. Credentialed refresh-cookie requests also require the allowed origin and appropriate `SameSite`/`Secure` settings; bearer tokens remain available to native clients.

## Vercel: web and API functions

Use two Vercel projects from the same repository so each has the correct project root. Vercel's function detection is important for the API's `api/` directory.

### 1. Deploy the API first

1. In Vercel, create a new project and select this repository.
2. Set **Root Directory** to `apps/api` and the framework preset to **Other**.
3. Use Vercel's function detection for `api/index.ts` and `api/[...path].ts`; do not configure a static output directory. The included `vercel.json` maps `/health` to `/api/v1/health`.
4. If using the dashboard, set Install Command to `npm ci`. A build command of `npm run build` may be used for compilation, but leave the output path empty so the functions remain deployed. The CLI alternative below avoids a static-output ambiguity.
5. Add `KUTHURI_JWT_SECRET` as an encrypted production environment variable. Optionally add a separate strong `KUTHURI_LOCATION_SALT` for public map privacy; otherwise the JWT secret is used. Add `CORS_ORIGINS` with the planned web origin. Leave `KUTHURI_DEV_OTP` unset. For persistent storage, add `DATABASE_URL` and run `npm run db:migrate` plus `npm run db:seed` against that database during provisioning; for a cross-site web origin set `COOKIE_SAMESITE=None` and use HTTPS.
6. Deploy and record the generated `https://<api-project>.vercel.app` origin. Test `/health` and `/api/v1/health`.

CLI alternative after `vercel login`:

```bash
cd apps/api
npx vercel link
npx vercel env add KUTHURI_JWT_SECRET production
# Optional: npx vercel env add KUTHURI_LOCATION_SALT production
npx vercel env add CORS_ORIGINS production
npx vercel deploy --prod
```

The prompts request secret values; do not paste real secrets into a script or commit them.

### 2. Deploy the web app

1. Create a second Vercel project with **Root Directory** `apps/web` and framework preset **SvelteKit**.
2. Set Install Command to `npm ci` and Build Command to `npm run build`.
3. Add production environment variables:
   - `ADAPTER=vercel`
   - `PUBLIC_API_URL=https://<api-project>.vercel.app` (or your custom API origin).
4. Deploy. The Vercel adapter generates the web function/output; do not replace it with a static export.
5. Return to the API project and set its final `CORS_ORIGINS` to the generated web origin. Redeploy the API if the value changed.

For a custom domain, use the final custom origins in both `PUBLIC_API_URL` and `CORS_ORIGINS`, then redeploy the affected projects.

## Cloudflare Pages + Workers API

### 1. Deploy the Hono API as a Worker

From `apps/api`:

```bash
npm ci
npx wrangler secret put KUTHURI_JWT_SECRET
# Optional: npx wrangler secret put KUTHURI_LOCATION_SALT
```

Set non-secret configuration in `wrangler.toml` or the Workers dashboard, for example:

```toml
[vars]
CORS_ORIGINS = "https://kuthuri-web.pages.dev"
```

`KUTHURI_CORS_ORIGINS` is accepted as an alias. Do not enable `KUTHURI_DEV_OTP`. Then:

```bash
npx wrangler deploy
```

`wrangler.toml` points to `src/worker.ts`. Record the generated `https://<worker>.workers.dev` origin and test `/health` and `/api/v1/health`.

**Persistent Worker storage:** without `DATABASE_URL`, the Worker uses the same in-memory store as local development. For persistence, first run `npm run db:migrate` and `npm run db:seed` from Node/Vercel against Neon, then add `DATABASE_URL` with `npx wrangler secret put DATABASE_URL`. The Worker selects `NeonStore` through `drizzle-orm/neon-http`; it does not import `node:pg`, `node:fs`, or other Node builtins. The HTTP driver does not run the multi-statement migration files, so migrating from Node first is mandatory. Local-disk uploads remain Node-only. A D1 deployment still needs a separate SQLite-flavored repository and migration.

### 2. Build and deploy the SvelteKit app to Pages

From `apps/web`:

```bash
npm ci
ADAPTER=cloudflare PUBLIC_API_URL=https://<worker>.workers.dev npm run build
```

The adapter writes `.svelte-kit/cloudflare`. In the Cloudflare dashboard, create a Pages project and use **Direct Upload** for that directory. Alternatively, connect the repository with:

- Root directory: `apps/web`
- Build command: `ADAPTER=cloudflare npm run build`
- Build output directory: `.svelte-kit/cloudflare`
- Environment variable: `PUBLIC_API_URL=https://<worker>.workers.dev`

The included `apps/web/wrangler.toml` also records `pages_build_output_dir = ".svelte-kit/cloudflare"` for tooling that uses it. After deploying, set the API Worker's `CORS_ORIGINS` to the final Pages origin and redeploy if needed.

Cloudflare's current SvelteKit guide also supports Workers Static Assets; that is an alternative to Pages, not a reason to change the API contract. See the sources below.

## Neon Postgres

1. Create a Neon project in the dashboard and choose a nearby region.
2. Copy the connection string from the project's connection details. For serverless functions, use the appropriate pooled/serverless connection method and require TLS.
3. From `apps/api`, provide it through the secret environment mechanism and provision the schema:

   ```bash
   export DATABASE_URL='postgresql://user:password@host.neon.tech/database?sslmode=require'
   npm run db:migrate
   npm run db:seed
   ```

   The value above is a placeholder, not a credential to commit. The server also applies migrations and the idempotent seed when `PostgresStore` initializes; `npm run db:push` remains available for Drizzle tooling.
4. Add the same value to the Node/Vercel API deployment's secret environment variables to select the persistent repository. For a Worker, also add it with `npx wrangler secret put DATABASE_URL` after running the migrations above. Verify a listing write and read after deployment; live integration was not tested in the development VM.

Neon's current free plan includes quotas for projects, branches, compute, storage, and network transfer; see the limits table below. Scale-to-zero and connection pooling affect latency and connection behavior.

## Supabase Postgres

1. Create a Supabase project and open **Project Settings > Database > Connect**.
2. Choose the connection string appropriate for serverless/pooled use and store the database password in the API secret manager.
3. Apply `apps/api/src/db/migrations/0001_init.sql` and `0002_phase3.sql` through the Supabase SQL editor, or run `npm run db:migrate` and `npm run db:seed` from `apps/api` with `DATABASE_URL` set.
4. Configure the Node/Vercel deployment's `DATABASE_URL` to select the persistent `PostgresStore`, or the Worker secret to select `NeonStore`, then verify reads and writes.

Supabase free projects can be paused after inactivity, and database size/egress/MAU quotas apply; see the current pricing source below.

## Custom domains

- **Vercel:** add the domain in each project's Domains settings, configure the provider's DNS records, and wait for certificate issuance. Use the final HTTPS origins in `PUBLIC_API_URL` and `CORS_ORIGINS`.
- **Cloudflare Pages:** add the site domain under the Pages project's Custom domains settings. For the API Worker, use Workers **Settings > Domains & Routes** to add a custom domain or route. Do not put a path in a CORS origin.
- Use separate origins for web and API when they are separate services. Redirects should preserve HTTPS and should not change the API `/api/v1` prefix.
- Never place `KUTHURI_JWT_SECRET`, `KUTHURI_LOCATION_SALT`, database passwords, or OTP development codes in DNS, source files, or public environment examples.

## Free-tier limits checked

These figures were read from official provider pages on 2027-01-01. They can change; recheck the linked source and dashboard before launch.

| Provider | Free-tier limits noted | Official source |
| --- | --- | --- |
| Cloudflare Workers | 100,000 requests/day; 10 ms CPU per HTTP request; 128 MB memory/isolate; 50 subrequests/request; 64 MiB Worker size; 100 Workers/account | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Cloudflare Pages | 500 builds/month; one concurrent build; 20-minute build timeout; 20,000 files/site; 25 MiB/file; 100 custom domains/project; 100 projects/account | [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) |
| Neon | 100 projects; 10 branches/project; 100 CU-hours/project; up to 2 CU; scale-to-zero after 5 minutes; 1 GB Postgres storage/project (20 GB account total); 5 GB public network transfer/project/month | [Neon plans](https://neon.com/docs/introduction/plans.md) |
| Supabase | 2 active projects; projects pause after one week of inactivity; 50,000 MAU; 500 MB database; shared CPU/500 MB RAM; 5 GB egress; 5 GB cached egress; 1 GB file storage; unlimited API requests | [Supabase pricing](https://supabase.com/pricing) |
| Vercel Hobby | 100 GB/month fast data transfer; 10 GB origin transfer; 1M CDN requests; 1M function invocations; 4 CPU-hours; 360 GB-hours memory; 300s maximum function duration; 200 projects; 100 deployments/day; 50 domains/project; 64 KB total environment variables/deployment | [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) |

Free tiers are not a persistence or availability guarantee. Monitor function errors, Worker CPU limits, database connections, egress, and build usage. The seeded in-memory fallback can lose state between processes/isolates even when a provider quota has not been reached. Use the Node/Vercel Postgres path or the migrated Neon HTTP Worker path for persistent deployments only after the relevant real-database smoke test passes. Live SSLCommerz, SMS, VAPID, and FCM delivery still require their respective production adapters and credentials.

## Additional primary sources

- [Vercel project configuration](https://vercel.com/docs/project-configuration)
- [Cloudflare Wrangler](https://developers.cloudflare.com/workers/wrangler/)
- [Cloudflare SvelteKit guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/sveltekit/)
- [Neon connection methods](https://neon.com/docs/connect/choose-connection.md)
- [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
