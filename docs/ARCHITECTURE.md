# Kuthuri architecture

**Status:** owner-decided target architecture, updated 2027-01-02.
**Vision:** one Bangladesh home rental and buy/sell product, with a responsive web app, a shared HTTP API, and native experiences where they fit best.

## Platform, technology, and hosting

| Platform | Technology | Hosting / runtime |
| --- | --- | --- |
| Web | TypeScript, SvelteKit, Svelte 5 | Vercel or Cloudflare Pages; Node adapter remains available for local/self-hosted use |
| API | TypeScript + Hono | Cloudflare Workers or Vercel functions; Node locally |
| Relational data | PostgreSQL through Neon or Supabase; Drizzle repository, schema, and migrations on Node/Vercel | Free-tier Postgres projects; Workers remain in-memory in this phase |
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

The runtime now has two explicit repository paths:

- **Node and Vercel:** `createNodeStore()` selects the async Drizzle `PostgresStore` when `DATABASE_URL` is set. It uses `node-postgres`/`pg`, with TLS handling for Neon/Supabase URLs and no TLS by default for local Docker Postgres. Migrations and the idempotent demo seed can be run with `npm run db:migrate` and `npm run db:seed`; initialization also applies them.
- **Development and tests:** when `DATABASE_URL` is unset, the seeded `InMemoryStore` remains the zero-setup fallback. Data resets on restart, and tests do not require a database service.

**Verification limit:** this VM has no Docker, `psql`, or real Postgres service. Repository mapping and SSL configuration are unit-tested and typechecked, but live Neon, Supabase, and local Postgres integration has not been run. Do not claim production persistence until migration, seed, and API smoke tests pass against a real database.

**Cloudflare Workers:** the supported Worker configuration remains the seeded in-memory store. Slice 2 did not add a `drizzle-orm/neon-http` repository: the existing Postgres implementation is coupled to `NodePgDatabase`, `pg::Pool`, and filesystem migration loading, and the Worker bundle must not pull Node builtins into its graph. A separate Worker-safe Neon HTTP repository and bundle validation are required before `DATABASE_URL` can be supported there. Setting it on the current Worker is unsupported, not a persistence switch.

Cloudflare D1 is SQLite-based, not Postgres-based. A D1 deployment needs a separate D1 repository and SQLite-flavored migration; the Postgres schema must not be applied to D1. Local-disk uploads are Node-only; R2 presigned uploads are configured separately and do not imply database persistence.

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

The Node/Vercel Postgres repository is implemented but still needs a real-database integration check. The current Worker's in-memory store is especially important on serverless platforms: a new isolate or instance can have empty state, and restarts lose data. Do not present the Worker deployment as persistent. R2 media delivery, push notifications, browser map validation, and native app-store distribution are separate follow-up work.

## Roadmap

1. Keep web and TypeScript API checks green; validate the new MapLibre pages in a browser, including tile/WebGL fallback.
2. Verify the Node/Vercel Postgres `Store` against Neon, Supabase, or local Postgres with migration, seed, and API smoke tests.
3. Decide whether a separate Worker-safe Neon HTTP repository or D1 repository is needed; do not assume the Node driver works on Workers.
4. Run the GPUI app on a supported desktop GPU/display and continue native platform checks.
5. Run the Android spike against all eight criteria and choose Rust or Kotlin Compose from evidence.
6. Build and test the SwiftUI iOS app in Xcode; evaluate UniFFI only if shared Rust logic has a clear benefit.
7. Add production R2 media delivery, push notifications, payments, and app-store packaging in dependency order.

## Documentation

- [Deployment guide](DEPLOY.md)
- [API setup and storage](../apps/api/README.md)
- [GPUI desktop scaffold](../apps/desktop-gpui/README.md)
- [Android evaluation](../apps/android/DECISION.md)
- [iOS SwiftUI scaffold](../apps/ios/README.md)
