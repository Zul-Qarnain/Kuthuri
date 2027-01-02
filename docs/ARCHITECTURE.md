# Kuthuri architecture

**Status:** owner-decided target architecture, updated 2027-01-01.  
**Vision:** one Bangladesh home rental and buy/sell product, with a responsive web app, a shared HTTP API, and native experiences where they fit best.

## Platform, technology, and hosting

| Platform | Technology | Hosting / runtime |
| --- | --- | --- |
| Web | TypeScript, SvelteKit, Svelte 5 | Vercel or Cloudflare Pages; Node adapter remains available for local/self-hosted use |
| API | TypeScript + Hono | Cloudflare Workers or Vercel functions; Node locally |
| Relational data | PostgreSQL through Neon or Supabase; Drizzle schema and migrations | Free-tier Postgres projects; see the persistence limitation below |
| Media | Object storage for listing photos | Cloudflare R2 later; not implemented in this phase |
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

The complete route summary is in the root `README.md`; API implementation details are in `apps/api/README.md`.

## Data and persistence — important limitation

> **Top next step: implement a Postgres-backed `Store` selected by `DATABASE_URL`, while retaining the seeded in-memory store as the default for development and tests.**

The current runtime is honest about its state:

- `createStore()` currently always creates the seeded `InMemoryStore`.
- `DATABASE_URL` is read by Drizzle configuration for Postgres schema provisioning with Neon/Supabase.
- `apps/api/src/db/schema.ts` and `apps/api/src/db/migrations/0001_init.sql` are present and typechecked, but no working Postgres repository is wired to the runtime yet.
- Data therefore resets when a Node process or Worker isolate restarts. Deploying the current API does **not** provide persistence.
- Cloudflare D1 is SQLite-based, not Postgres-based. A D1 deployment needs a separate D1 repository and SQLite-flavored migration; the Postgres schema must not be applied to D1.
- Media/R2 uploads are a later phase and are not implied by the Postgres schema.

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

The current desktop scaffold contains a home/search shell and an API client stub. It is not yet a packaged application or a replacement for every web feature.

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

If any release-critical criterion is not good enough, fall back to a **lightweight Kotlin Jetpack Compose single-activity app with minimal dependencies**. `apps/android/README.md` records the evaluation and fallback structure; no Android build is claimed in this phase.

## iOS

`apps/ios` is an unbuilt SwiftUI source scaffold for Home, Search, Listing, and Login, plus an API client and design tokens. It must be opened and built in Xcode on macOS; this repository does not claim an iOS build was produced in the Linux development environment.

A shared Rust core can be exposed through **UniFFI** later if it proves useful. The initial iOS client should remain SwiftUI/native and call the same HTTP API rather than coupling itself to GPUI or web code.

## Free-tier and operational limits

Free tiers are quotas, not unlimited production capacity. Request/CPU time, function execution, bandwidth, storage, database connections, custom-domain, and build limits vary by provider and can change. The deployment guide records provider-specific steps and sources; always recheck the current dashboard before launch.

The current API's in-memory store is especially important on serverless platforms: a new isolate or instance can have empty state, and restarts lose data. Do not present the free-tier deployment as persistent until the Postgres repository is implemented and tested. R2 media, push delivery, maps, and native app-store distribution are separate later work.

## Roadmap

1. Keep web and TypeScript API checks green; finish the architecture and deployment guides.
2. Implement and test the Postgres `Store` selected by `DATABASE_URL`, with migration and rollback instructions.
3. Complete the GPUI shell and run native checks on supported desktop platforms.
4. Run the Android spike against all seven criteria and choose Rust or Kotlin Compose from evidence.
5. Build and test the SwiftUI iOS app in Xcode; evaluate UniFFI only if shared Rust logic has a clear benefit.
6. Add maps, R2 photo storage/upload, push notifications, payments, and app-store packaging in dependency order.

## Documentation

- [Deployment guide](DEPLOY.md)
- [API setup and storage](../apps/api/README.md)
- [GPUI desktop scaffold](../apps/desktop-gpui/README.md)
- [Android evaluation](../apps/android/README.md)
- [iOS SwiftUI scaffold](../apps/ios/README.md)
