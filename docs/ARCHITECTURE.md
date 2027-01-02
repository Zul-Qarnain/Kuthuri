# Kuthuri architecture

**Status:** owner-decided target architecture, updated 2027-01-02.
**Vision:** one Bangladesh home rental and buy/sell product, with a responsive web app, a shared HTTP API, and native experiences where they fit best.

## Platform, technology, and hosting

| Platform | Technology | Hosting / runtime |
| --- | --- | --- |
| Web | TypeScript, SvelteKit, Svelte 5 | Vercel or Cloudflare Pages; Node adapter remains available for local/self-hosted use |
| API | TypeScript + Hono | Cloudflare Workers or Vercel functions; Node locally |
| Relational data | PostgreSQL through Neon or Supabase; shared Drizzle repository with Node and Neon HTTP drivers | Free-tier Postgres projects; Workers use Neon HTTP when `DATABASE_URL` is set, otherwise seeded memory |
| Media | Validated local-disk development uploads and R2 presigned uploads | Node local disk or Cloudflare R2 configuration; production media delivery remains later work |
| Desktop Windows/Linux/macOS | Rust native UI with GPUI | Standalone `apps/desktop-gpui` crate; native OS window and GPU rendering |
| Android | Rust native evaluation first: Dioxus, Slint, Iced, or Tauri-Android | Spike first; lightweight Kotlin Jetpack Compose single-activity fallback if the criteria are not met |
| iOS | Swift + SwiftUI | Native Xcode project on macOS; optional shared Rust core through UniFFI later |

`RustDroid` is not treated as an established Android framework. Tauri-Android is an evaluation option, not a claim that a mobile build exists.

## Shared domain and API contract

The web, desktop, and mobile clients use the same API contract; changing a client does not require a second backend dialect.

- Routes are mounted under `/api/v1`, with `GET /health` also available at the root.
- Wire fields use snake_case. Listing responses embed an `owner` object and do not expose internal `owner_id` or `updated_at` fields.
- Errors use HTTP status codes and this envelope:

  ```json
  { "error": { "code": "validation_error", "message": "..." } }
  ```

- Roles are `customer`, `homeowner`, and `admin`. Customers cannot create listings; homeowner-created listings begin as `pending` and require admin moderation before public search.
- Authentication uses OTP request/verify, HS256 access tokens, and rotating hashed refresh tokens. Development OTP codes are available only when `KUTHURI_DEV_OTP=1` or `true`.
- The seed contract includes the same twelve listing IDs and four demo users as the existing API. Client-side demo fallbacks are not a substitute for a persistent production database.
- Public listing DTOs keep the `lat`/`lng` field names but carry deterministic approximate coordinates, 300–500 metres from the stored point. The offset is HMAC-SHA256 keyed by `KUTHURI_LOCATION_SALT` (falling back to `KUTHURI_JWT_SECRET`), so it cannot be reproduced from public listing IDs alone. Listing owners and admins can receive exact coordinates in their management/moderation responses; stored records and geo-search retain exact values internally.

The complete route summary is in the root `README.md`; API implementation details are in `apps/api/README.md`.

## Data and persistence

The runtime has three explicit repository paths:

- **Node and Vercel:** `createNodeStore()` selects the async Drizzle `PostgresStore` when `DATABASE_URL` is set. It uses `node-postgres`/`pg`, with TLS handling for Neon/Supabase URLs and no TLS by default for local Docker Postgres. Migrations and the idempotent demo seed can be run with `npm run db:migrate` and `npm run db:seed`; initialization also applies them.
- **Cloudflare Workers:** `createWorkerStore()` selects `NeonStore` when `DATABASE_URL` is set. `NeonStore` reuses the shared Drizzle query/mapping logic through `drizzle-orm/neon-http` and `@neondatabase/serverless`; the Worker graph does not import `pg`, `node:fs`, or other Node builtins. Without a URL it uses the seeded in-memory fallback.
- **Development and tests:** when `DATABASE_URL` is unset, the seeded `InMemoryStore` remains the zero-setup fallback. Data resets on restart, and tests do not require a database service.

The Neon HTTP driver does not execute the multi-statement filesystem migration files. Run `npm run db:migrate` and `npm run db:seed` from Node/Vercel (or apply `0001_init.sql` and `0002_phase3.sql` through the provider) before enabling `DATABASE_URL` on a Worker. Worker initialization fails loudly if the schema is not migrated instead of silently falling back to memory.

**Verification limit:** this VM has no Docker, `psql`, or real Postgres service. Repository mapping, SSL configuration, Worker store selection, mocked Neon construction, and the Wrangler dry-run are unit/build-tested, but live Neon, Supabase, and local Postgres integration has not been run. Do not claim production persistence until migration, seed, and API smoke tests pass against a real database.

Cloudflare D1 is SQLite-based, not Postgres-based. A D1 deployment needs a separate D1 repository and SQLite-flavored migration; the Postgres schema must not be applied to D1. Local-disk uploads are Node-only; R2 presigned uploads are configured separately and do not imply database persistence.

## Payments, notifications, reviews, and offers

Promotion payments use a provider boundary with a development mock and a fetch-based SSLCommerz sandbox adapter. Payment records have unique transaction and idempotency keys and a `pending -> processing -> paid/failed/cancelled` state machine, with refunds from paid. IPN handling verifies SSLCommerz `verify_sign`, validates amount/currency/status, and is replay-safe. Paid payments set `featured` and `promoted_until` once; no escrow or real credentials are included.

The notification center persists in-app notifications and unread/read state for viewing, message, moderation, payment, review, and offer events. Web Push subscriptions are stored through `POST/DELETE /notifications/push-subscriptions`; `PushSender` is the VAPID delivery boundary. The default is a no-op without keys, and live delivery requires an injected adapter—this phase does not claim working Web Push encryption/delivery. FCM is an interface stub for native clients. SMS OTP uses a mock development provider or an HTTP aggregator configured by `SMS_API_URL`/`SMS_API_KEY`; production requires a real provider.

Reviews require a viewing request or conversation with the owner, are unique per customer/listing, and support owner responses and admin moderation. Offers apply only to published sale listings and support counter-offers and customer responses with notifications.

## Maps and location privacy

The web search and listing-detail maps use MapLibre GL with the keyless OpenFreeMap `liberty` style at `https://tiles.openfreemap.org/styles/liberty`. MapLibre JavaScript and CSS are dynamically imported only when a map starts. The map shows OpenFreeMap, OpenMapTiles, and OpenStreetMap attribution; OpenFreeMap's attribution and usage terms are at <https://openfreemap.org/>, and OpenStreetMap's tile policy is at <https://operations.osmfoundation.org/policies/tiles/>. Do not hotlink `tile.openstreetmap.org` from the application.

The API, not the browser, computes public approximate coordinates. A server-only HMAC salt derives a stable 300–500 metre spherical offset for each listing ID; exact coordinates remain in internal records and geo-search. The web map consumes DTO coordinates directly, and demo seed pins are pre-approximated so the fallback does not expose exact seed locations. Tile/style errors do not destroy an already working map; hard initialization/WebGL failures and a load watchdog use listing-link fallback. Browser tile, WebGL, and resize behavior still requires a real-browser smoke test.

## Design system

The same visual identity is implemented independently in each native client until a generated shared-token artifact is available.

| Token | Value |
| --- | --- |
| Bottle green | `#0E4D3A` |
| Cream | `#F7F1E5` |
| Marigold | `#E9A13B` |
| Terracotta | `#C96F4A` |
| Elevated cards | Radius `20px` |
| Typeface | Plus Jakarta Sans |

Use sentence case and avoid emoji in product copy. Web tokens are in `apps/web/src/app.css`, GPUI tokens are in `apps/desktop-gpui/src/tokens.rs`, and the iOS scaffold has a Swift token module.

## Desktop: Rust GPUI

`apps/desktop-gpui` is a standalone Cargo workspace so web and API CI do not inherit native dependencies. It pins `gpui = "=0.3.0"` and `gpui_platform = "=0.3.0"`; `0.3.0` was the latest and only 0.3.x release found on crates.io when checked on 2027-01-01.

GPUI is pre-1.0 and uses Rust edition 2024. Its API and transitive dependencies can change without the stability guarantees of a 1.x release. Pin both crates together, review upgrades explicitly, and keep the native CI job non-blocking until the platform is stable. Linux builds need the appropriate Wayland/X11 development packages and a Vulkan or OpenGL adapter; see `apps/desktop-gpui/README.md` for the exact local dependency probe and build instructions.

The current desktop scaffold contains asynchronous API-backed home/search listing grids and a listing detail view, with loading, error, retry, empty, and labelled demo-fallback states. `cargo check` passes with the existing toolchain; the window was not launched without a GPU/display, and it is not yet a packaged application or a replacement for every web feature.

## Android decision rule

Evaluate Rust native options first: **Dioxus, Slint, Iced, and Tauri-Android**. Do not assume that a framework name alone makes Android support production-ready.

A Rust Android option must pass a spike covering:

1. Smooth list scrolling with realistic listing data.
2. Maps and location interaction.
3. Photo selection and upload.
4. Push notification integration.
5. Keyboard behavior and forms.
6. APK size and startup performance.
7. Repeatable build reliability on the target toolchain.
8. Accessibility, including TalkBack, content descriptions, touch targets, and font scaling.

If any release-critical criterion is not good enough, fall back to a **lightweight Kotlin Jetpack Compose single-activity app with minimal dependencies**. `apps/android/DECISION.md` records the evidence matrix, recommendation, and pass/fail gates; no Android SDK or build is available in this phase.

## iOS

`apps/ios` is an unbuilt SwiftUI source scaffold for Home, Search, Listing, and Login, plus an API client and design tokens. It must be opened and built in Xcode on macOS; this repository does not claim an iOS build was produced in the Linux development environment.

A shared Rust core can be exposed through **UniFFI** later if it proves useful. The initial iOS client should remain SwiftUI/native and call the same HTTP API rather than coupling itself to GPUI or web code.

## Free-tier and operational limits

Free tiers are quotas, not unlimited production capacity. Request/CPU time, function execution, bandwidth, storage, database connections, custom-domain, and build limits vary by provider and can change. The deployment guide records provider-specific steps and sources; always recheck the current dashboard before launch.

The Node/Vercel and Neon HTTP Worker repositories are implemented but still need real-database integration checks. Without `DATABASE_URL`, a Worker isolate's in-memory store can be empty after restart; do not present that fallback as persistent. R2 media delivery, live VAPID/FCM delivery, real SSLCommerz/SMS credentials, browser map validation, and native app-store distribution are separate follow-up work.

## Roadmap

1. Keep web and TypeScript API checks green; validate the new MapLibre pages in a browser, including tile/WebGL fallback.
2. Verify both the Node/Vercel Postgres `Store` and the Worker Neon HTTP `Store` against Neon, Supabase, or local Postgres with migration, seed, and API smoke tests.
3. Keep the Neon HTTP Worker path bundle-checked; evaluate a separate D1 repository only if SQLite storage is explicitly required.
4. Keep the GPUI app on a supported desktop GPU/display and continue native platform checks.
5. Run the Android spike against all eight criteria and choose Rust or Kotlin Compose from evidence.
6. Build and test the SwiftUI iOS app in Xcode; evaluate UniFFI only if shared Rust logic has a clear benefit.
7. Add production R2 media delivery, live VAPID/FCM delivery, real payment/SMS credentials, and app-store packaging in dependency order.

## Phase 3: native support (payments, notifications, reviews, offers)

### Desktop (Rust GPUI)

`apps/desktop-gpui` is updated to support Phase 3 features:

- **Auth screen** with phone/OTP login pattern
- **Favorites screen** for saved homes with loading/error/empty states
- **Messages screen** for conversations with listing titles and last message
- **Payments screen** for promotion payments and status tracking
- **Notifications screen** for unread/read notification state
- **Reviews screen** for listing reviews with average rating
- **Offers screen** for sale offers with counter offers and decisions

The API client in `src/api.rs` includes all new endpoints with error handling and demo fallback. The UI screens follow the same patterns as the existing home/search/detail views with consistent design tokens.

`cargo check` passes on Linux with Rust stable. A real GPU/display is required to launch the window; no native packaging is provided.

### Android (Slint evaluation)

See `apps/android/README.md` for the Slint prototype and `apps/android/DECISION.md` for the evaluation matrix. The prototype includes:

- Cargo project with `slint` and `slint-android` dependencies
- `.slint` UI files for listing grid and detail header
- Rust main fetching API/mock data
- Android build instructions via `cargo-apk`

Gates: Build reliability and UI pass; maps, photos, push, and accessibility fail without platform interop.

### iOS (SwiftUI expanded)

`apps/ios` is expanded with Phase 3 screens:

- **FavoritesView** — lists saved homes, taps listing for detail
- **MessagesView** — lists conversations with listing title and last message
- **NotificationsView** — lists notifications with read/unread state
- **PaymentsView** — lists promotion payments with status
- **ReviewsView** — shows listing reviews with average rating
- **OffersView** — lists offers with counter offers and decisions

All screens use the same design tokens and API client as existing views. No build has been produced in this Linux environment; Xcode on macOS is required to compile and test.

## Documentation

- [Deployment guide](DEPLOY.md)
- [API setup and storage](../apps/api/README.md)
- [GPUI desktop scaffold](../apps/desktop-gpui/README.md)
- [Android evaluation and prototype](../apps/android/README.md)
- [iOS SwiftUI scaffold](../apps/ios/README.md)
