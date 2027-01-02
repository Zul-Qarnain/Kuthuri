# Kuthuri কুঠুরি

**Kuthuri (কুঠুরি — "store room")** is a Bangladesh home rental and buy/sell platform — find a place to rent, list your property, or browse homes for sale, all in one place.

## Vision

One shared product and API contract across a responsive web app and native desktop/mobile experiences. Web and API can deploy on free tiers; native clients use the same domain model and design identity without being webviews.

## Stack

| Surface | Technology | Hosting / status |
| --- | --- | --- |
| Web | TypeScript SvelteKit, Svelte 5 | Vercel or Cloudflare Pages; Node adapter for local/self-hosted use |
| API | TypeScript + Hono | Cloudflare Workers or Vercel functions; Node locally |
| Database | PostgreSQL via Neon/Supabase, Drizzle repository and migrations | `DATABASE_URL` selects persistent Postgres on Node/Vercel and Neon HTTP on Workers; seeded in-memory fallback for zero-setup dev/tests |
| Media | Cloudflare R2 presigned uploads + local dev disk storage | JPEG/PNG/WebP validation; R2 credentials stay in secret storage |
| Desktop Win/Linux/macOS | Rust GPUI native UI | Standalone `apps/desktop-gpui` API-backed scaffold; GPUI 0.3 pre-1.0 risk |
| Android | Rust native evaluation, then Kotlin Jetpack Compose fallback if needed | [Decision matrix and spike gates](apps/android/DECISION.md); no SDK or fake build |
| iOS | Swift SwiftUI | Unbuilt source scaffold for Xcode/macOS; optional UniFFI later |

## Repository structure

```text
Kuthuri/
├── apps/
│   ├── api/             # TypeScript + Hono API (Node, Workers, Vercel)
│   ├── web/             # SvelteKit web app (Vite, port 5173)
│   ├── desktop-gpui/    # Standalone Rust GPUI desktop scaffold
│   ├── ios/             # Unbuilt SwiftUI source scaffold
│   └── android/         # Rust Android evaluation and Compose fallback notes
├── docs/
│   ├── ARCHITECTURE.md  # Platform decisions and shared contract
│   └── DEPLOY.md        # Free-tier deployment steps
├── db/                  # Legacy schema references and database notes
├── .env.example         # Configuration examples, no real secrets
└── rust-toolchain.toml  # Stable Rust for the optional GPUI crate
```

## Prerequisites

- **Node.js 24** + npm for the web app and API.
- **Rust stable** for the optional GPUI desktop crate; GPUI 0.3 uses edition 2024 and has pre-1.0 compatibility risk.
- **Xcode on macOS** to open/build the iOS scaffold.
- Android SDK/Gradle only when implementing the selected Android fallback; no Android project is built in this phase.

## Run locally

### 1. TypeScript API (port 8080)

```bash
cd apps/api
npm ci
KUTHURI_DEV_OTP=1 npm run dev
```

- Listens on **8080** by default. If occupied, use `PORT=8081 npm run dev` and point clients at that port.
- `KUTHURI_DEV_OTP=1` returns `dev_code` for local sign-in. Never enable it in production.
- The zero-setup store is seeded in-memory and resets on restart when `DATABASE_URL` is unset. Setting `DATABASE_URL` selects the Drizzle Postgres repository on Node/Vercel and the Neon HTTP repository on Workers; migrations and the idempotent demo seed run on Node initialization, with `npm run db:migrate` and `npm run db:seed` available explicitly. Run migrations from Node before enabling the Worker database path.
- Real Postgres integration remains unverified in the current VM (no Docker/`psql`); test your Neon/Supabase/local database before production use. See [`apps/api/README.md`](apps/api/README.md) for configuration, uploads, cookies, and deployment details.

For a compiled Node server:

```bash
cd apps/api
npm run build
KUTHURI_DEV_OTP=1 npm start
```

### 2. Web app (port 5173)

```bash
cd apps/web
npm ci
npm run dev
```

- Open **http://localhost:5173**. The dev proxy targets the API on `:8080` by default.
- For deployed web/native clients, set `PUBLIC_API_URL` to the API origin without `/api/v1`; the web client appends that prefix. `API_URL` is an optional server-only SSR override.
- Search and listing details use MapLibre GL with the keyless OpenFreeMap `liberty` style and OpenStreetMap/OpenFreeMap attribution. The map library is lazy-loaded only on those pages; pins are deterministic approximate locations (300–500 m), and unavailable WebGL/tiles fall back to listing links.

### Demo accounts

| Phone | Name | Role |
| --- | --- | --- |
| +8801700000001 | Arif Rahman | customer |
| +8801700000002 | Sharmin Akter | homeowner |
| +8801700000003 | Kuthuri Admin | admin |
| +8801700000004 | Tanvir Hasan | homeowner |

With `KUTHURI_DEV_OTP=1`, the API returns the OTP code in the response. If the web API is unreachable, the web app can use its bundled demo mode; native clients should treat that as a development fallback, not persistence.

### Optional native scaffolds

```bash
# GPUI desktop (native system dependencies may be required)
cargo check --manifest-path apps/desktop-gpui/Cargo.toml

# iOS: open apps/ios in Xcode on macOS; see apps/ios/README.md
# Android: read apps/android/README.md and apps/android/DECISION.md before choosing a spike or fallback
```

## Phase 3 native progress (payments, notifications, reviews, offers)

| Platform | Status | Notes |
| --- | --- | --- |
| **GPUI desktop** | **In-progress** | API client expanded with auth, favorites, messages, payments, notifications, reviews, offers. `cargo check` passes on Linux with Rust toolchain. No window launched without GPU/display. |
| **Android Slint** | **Spike added** | Minimal Slint prototype with Cargo project, .slint UI files, Rust main, and Android build instructions. Passes build reliability and UI gates; fails on maps, photos, push, and accessibility. |
| **iOS SwiftUI** | **Expanded** | New screens: FavoritesView, MessagesView, NotificationsView, PaymentsView, ReviewsView, OffersView. All use same design tokens and API client patterns as existing screens. |

## Tests and checks

```bash
# TypeScript API
cd apps/api
npm run typecheck
npm test
npm run build

# Web
cd ../web
npm run check
npm run build
ADAPTER=static npm run build
ADAPTER=vercel npm run build
ADAPTER=cloudflare npm run build
```

The GPUI check is standalone and non-blocking in CI while native dependencies and GPUI's pre-1.0 API are unstable. Record its actual result; do not assume a successful check from the scaffold alone.

## API endpoint summary

All endpoints are under `/api/v1` (health is also mounted at `/health`).

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Liveness probe |
| POST | `/auth/otp/request` | Request an OTP for a phone number |
| POST | `/auth/otp/verify` | Verify OTP and return JWT tokens |
| POST | `/auth/refresh` | Rotate refresh/access tokens |
| GET | `/me` | Current user profile |
| GET/POST | `/listings` | List/search or create a listing |
| GET/PATCH/DELETE | `/listings/{id}` | Read, update, or delete a listing |
| GET | `/me/listings` | Current user's listings |
| GET | `/favorites` | List favorites |
| POST/DELETE | `/favorites/{id}` | Add/remove a favorite |
| POST | `/listings/{id}/viewings` | Request a viewing |
| GET | `/viewings` | List customer/owner viewings |
| GET/POST | `/conversations` | List/create conversations |
| GET/POST | `/conversations/{id}/messages` | List/send messages |
| GET | `/admin/stats` | Platform statistics (admin) |
| GET | `/admin/listings` | Moderation queue (admin) |
| POST | `/admin/listings/{id}/approve` | Approve a listing (admin) |
| POST | `/admin/listings/{id}/reject` | Reject a listing (admin) |
| GET | `/admin/users` | List users (admin) |
| POST | `/viewings/{id}/decision` | Accept or decline a viewing request (owner/admin) |
| POST | `/payments/promotions` | Create a promotion payment (homeowner) |
| GET | `/payments` | List the current user's payments |
| POST | `/payments/sslcommerz/ipn` | Verify and apply an SSLCommerz IPN callback |
| GET | `/admin/payments` | List payments (admin) |
| GET | `/notifications` | List notifications and unread count |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | Mark notifications read |
| POST/DELETE | `/notifications/push-subscriptions` | Save/remove a push subscription |
| GET/POST | `/listings/{id}/reviews` | List visible reviews or create an eligible review |
| POST | `/reviews/{id}/response` | Respond to a review (owner/admin) |
| GET | `/admin/reviews` | List reviews (admin) |
| PATCH/DELETE | `/admin/reviews/{id}` | Hide/show/delete a review (admin) |
| POST/GET | `/listings/{id}/offers` | Create/list sale offers |
| POST | `/offers/{id}/decision` | Accept, decline, counter, or respond to an offer |

Errors use `{ "error": { "code": "...", "message": "..." } }`. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the unchanged cross-platform contract.

## Design identity

- **Bottle green** `#0E4D3A`
- **Cream** `#F7F1E5`
- **Marigold** `#E9A13B`
- **Terracotta** `#C96F4A`
- Elevated cards: radius **20px**
- Font: **Plus Jakarta Sans**

Use sentence case and no emoji. Web tokens are in `apps/web/src/app.css`; native token modules mirror these values.

## Deployment and roadmap

- [Architecture](docs/ARCHITECTURE.md)
- [Free-tier deployment guide](docs/DEPLOY.md)
- [API setup](apps/api/README.md)
- [GPUI desktop](apps/desktop-gpui/README.md)
- [Android decision record](apps/android/DECISION.md)
- [iOS SwiftUI scaffold](apps/ios/README.md)

Next priorities are verifying the Node/Vercel and Neon HTTP Worker repositories against a real database, validating the web maps and provider integrations in a browser, and running native platform spikes. Production media delivery, live VAPID/FCM delivery, real SSLCommerz/SMS credentials, and app-store packaging remain later work. Free-tier quotas and the in-memory fallback must be considered before launch.

## License

MIT
