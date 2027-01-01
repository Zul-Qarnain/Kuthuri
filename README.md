# Kuthuri

**Bangladesh home rent + buy/sell marketplace.**

Kuthuri connects people looking for a home to rent or buy with homeowners (and later, brokers) who want to rent out or sell. Customers search listings by area, price, and type on a map; homeowners list properties with photos; admins moderate for safety.

## Vision

Make finding a rental or a home to buy in Bangladesh simple, trustworthy, and fast — on the devices people actually use (cheap Android phones and the web), with verification and moderation that keep scams out.

## Stakeholders

- **Customer** (renter / buyer) — searches, views on map, saves favorites, chats, requests viewings.
- **Homeowner** (landlord / seller) — lists properties with photos, responds to inquiries, gets verified.
- **Admin** (system owner) — moderates listings and users, handles reports, audits actions.
- **Broker** (later) — represents owners and earns commissions.

## Platforms

Web, Windows, Linux, macOS, Android, iOS — from one shared TypeScript UI:

- **Web:** server-rendered site (SvelteKit) for SEO and sharing.
- **Desktop + mobile shells:** Tauri 2 (Windows/Linux/macOS/Android/iOS), with a **Flutter mobile fallback** if the Phase 0 mobile spike fails.
- **Backend:** Rust (Axum) + PostgreSQL/PostGIS.

## Status

**Architecture phase.** The full proposal lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The key gate is **Phase 0 (2-week spike)** validating Tauri mobile on low-end Android + iOS before committing to the all-Tauri path.

## Roadmap summary

| Phase | Scope |
|---|---|
| **0 — Spike** (2 weeks) | Validate Tauri mobile, Rust API velocity, one SSR page, SSLCommerz sandbox |
| **MVP** (~10–14 weeks) | Web + Android + desktop; auth + OTP; listings + images; admin moderation; search; inquiry chat; promotion payments |
| **v1** (~8–12 weeks) | iOS, payments (Nagad/bKash), search upgrade, push, favorites, reports |
| **v2** (after product-market fit) | Broker role, licensed escrow partner, scale-out |

## Contributing

Roadmap items are tracked in [GitHub Issues](https://github.com/Zul-Qarnain/Kuthuri/issues). Good-first-issues are marked for new contributors. Please read the architecture proposal before picking up an issue, and discuss scope changes with the owner (Mohammad) first.
