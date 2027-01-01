# Kuthuri কুঠুরি

**Kuthuri (কুঠুরি — "store room")** is a Bangladesh home rental and buy/sell platform — find a place to rent, list your property, or browse homes for sale, all in one place.

## Stakeholders

| Role | What they do |
|------|--------------|
| **Customer** | Search listings, save favorites, book viewings, message owners |
| **Homeowner** | Create and manage listings, approve/reject interest, chat with customers |
| **Admin** | Moderate listings (approve/reject), view platform stats and users |
| **Broker** *(planned)* | Act on behalf of owners/customers — not yet in the MVP |

## Stack

- **Web app** — SvelteKit (Svelte 5 + TypeScript), SSR by default; static SPA build for the desktop shell
- **Desktop/mobile shells** — Tauri 2 wrapping the web build (Windows, Linux, macOS; Android/iOS planned)
- **API** — Rust, Axum 0.8, SQLx
- **Database** — SQLite for local dev; PostgreSQL + PostGIS in production (see `docker-compose.yml`, `db/`)

## Repository structure

```
Kuthuri/
├── crates/
│   ├── core/            # Shared domain models (kuthuri-core)
│   └── api/             # Axum HTTP API (kuthuri-api), SQLite via SQLx
├── apps/
│   ├── web/             # SvelteKit web app (Vite, port 5173, proxies /api -> :8080)
│   └── shell/           # Tauri 2 desktop shell (see apps/shell/README.md)
├── db/
│   ├── migrations/      # SQLite migrations (0001_init.sql)
│   ├── postgres/        # PostgreSQL/PostGIS bootstrap schema
│   └── README.md
├── docker-compose.yml   # Production Postgres+PostGIS (not needed for dev)
├── .env.example         # All configuration variables (copy to .env)
└── Cargo.toml           # Rust workspace
```

## Prerequisites

- **Rust** stable toolchain, installed via [rustup](https://rustup.rs) (see `rust-toolchain.toml`)
- **Node.js 24** + npm (for the web app and Tauri CLI)

## Running locally

### 1. API (Rust, port 8080)

```bash
KUTHURI_DEV_OTP=1 cargo run -p kuthuri-api
```

- Listens on port **8080** (override with `PORT`).
- Configuration is via environment variables — see [`.env.example`](.env.example) for all of them (`DATABASE_URL`, `KUTHURI_JWT_SECRET`, `KUTHURI_DEV_OTP`, `KUTHURI_CORS_ORIGINS`, …). Defaults work for local dev with a SQLite file.
- `KUTHURI_DEV_OTP=1` makes the API **return the OTP code in the response** (`dev_code` field) so you can sign in during development. Never enable this in production.

### 2. Web app (SvelteKit, port 5173)

```bash
cd apps/web
npm install
npm run dev
```

- Dev server on **http://localhost:5173**, proxies `/api` to the Rust API on `:8080`.

### Demo accounts

The API seeds these users on first run (when the users table is empty):

| Phone | Name | Role |
|-------|------|------|
| +8801700000001 | Arif Rahman | customer |
| +8801700000002 | Sharmin Akter | homeowner |
| +8801700000003 | Kuthuri Admin | admin |
| +8801700000004 | Tanvir Hasan | homeowner |

Sign in with any of these phone numbers. With `KUTHURI_DEV_OTP=1`, the OTP code is returned in the API response. If the API is unreachable, the web app falls back to demo mode with the fixed OTP code **123456**.

## Tests & checks

```bash
# Rust
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check

# Web
cd apps/web
npm run check    # svelte-check (types)
npm run build    # production build
```

## Tauri shell

`apps/shell/` contains a **desktop scaffold** (Windows/Linux/macOS) that wraps the static build of the web app — see [apps/shell/README.md](apps/shell/README.md) for details. **Mobile (Android/iOS) is not yet initialized** — the `cargo tauri android init` / `cargo tauri ios init` steps have not been run and no mobile builds exist.

## API endpoint summary

All endpoints are under `/api/v1` (health is also mounted at `/health`).

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Liveness probe |
| POST | `/auth/otp/request` | Request an OTP for a phone number |
| POST | `/auth/otp/verify` | Verify OTP, returns JWT tokens |
| POST | `/auth/refresh` | Refresh access token |
| GET | `/me` | Current user profile |
| GET/POST | `/listings` | List all listings / create a listing |
| GET/PATCH/DELETE | `/listings/{id}` | Read / update / delete a listing |
| GET | `/me/listings` | Current user's listings |
| GET | `/favorites` | List favorites |
| POST/DELETE | `/favorites/{id}` | Add / remove a favorite |
| POST | `/listings/{id}/viewings` | Book a viewing |
| GET | `/viewings` | List viewings |
| GET/POST | `/conversations` | List / create conversations |
| GET/POST | `/conversations/{id}/messages` | List / send messages |
| GET | `/admin/stats` | Platform statistics (admin) |
| GET | `/admin/listings` | All listings for moderation (admin) |
| POST | `/admin/listings/{id}/approve` | Approve a listing (admin) |
| POST | `/admin/listings/{id}/reject` | Reject a listing (admin) |
| GET | `/admin/users` | List users (admin) |

## Design identity

Inspired by Bengali home and craft aesthetics:

- **Bottle green** `#0E4D3A` — primary brand color
- **Cream** `#F7F1E5` — canvas/background
- **Marigold** `#E9A13B` — accent

Full token set lives in `apps/web/src/app.css`.

## Roadmap / next steps

- Payments via **SSLCommerz** (bKash/Nagad/card)
- Push notifications
- **MapLibre** map-based search
- App **store builds** (Tauri mobile shells, Play Store / App Store)
- Broker role

## Documentation

- [Architecture document](docs/ARCHITECTURE.md) — *currently on the PR #1 branch*
- [Database notes](db/README.md)
- [Tauri shell README](apps/shell/README.md)

## License

MIT
