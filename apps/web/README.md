# Kuthuri web

SvelteKit web client for Kuthuri. The UI uses the bottle-green, cream, and marigold design tokens and keeps the existing demo-data fallback when the API is unavailable.

## Local development

```bash
npm ci
npm run dev
```

The dev server uses port `5173` and proxies `/api` to `http://localhost:8080`. Set `PUBLIC_API_URL` to an API origin (without `/api/v1`) for a deployed API, or `API_URL` for server-side Node rendering.

## Checks and builds

```bash
npm run check
npm run build
ADAPTER=static npm run build
ADAPTER=vercel npm run build
ADAPTER=cloudflare npm run build
```

## Phase 3 web flows

- The header notification bell and `/notifications` page use the in-app notification API, with local demo notifications when the API is unavailable.
- The homeowner dashboard includes promotion creation and payment history. Promotion creation maps a web-selected tier to `amount_bdt`; the current API has no duration field and activates paid promotions for 30 days. The UI states this limitation explicitly.
- Listing pages include reviews, homeowner responses, sale offers, counter-offers, and offer decisions through the `/api/v1` contract.
- The header language toggle persists English/Bangla in `localStorage` and a cookie. Untranslated strings fall back to English.

## End-to-end tests

```bash
npm run test:e2e
```

Playwright starts the TypeScript API on `8080` with `KUTHURI_DEV_OTP=1` and the web dev server on `5173` when they are not already running. The tests use headless Chromium and cover home/search, API listing details, OTP login, viewing notifications, the language toggle, and mock promotion creation. No real SSLCommerz, SMS, push, or database credentials are used.
