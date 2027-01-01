# Kuthuri — Architecture Proposal

**Status:** Proposed for owner review (Mohammad). Not a commitment until Phase 0 spike reports.
**Product:** Bangladesh home rent + buy/sell marketplace.
**Targets:** Web, Windows, Linux, macOS, Android, iOS (all six).
**Constraints:** lightweight and "super smooth"; Rust acceptable where it helps; solo student developer (C# / Avalonia background); owner dislikes flat UI; Google Stitch API coming later for UI design — no screens designed yet.
**Sources:** synthesized from `research-frameworks.md`, `research-backend.md`, `vibe-draft.md`, `kiro-review.md`, `cursor-review.md` (URLs in §23).

---

## 1. Executive summary

**The decision:** one shared TypeScript UI, deployed three ways —

- an **SSR website** (SvelteKit recommended; React/Next.js as the alternative) for public listing pages and SEO;
- **Tauri 2 shells** for Windows, Linux, macOS, Android, and iOS, reusing the same frontend as a static bundle;
- a **Rust backend** (Axum + PostgreSQL/PostGIS), one modular monolith.

**The honest conditional:** this only works if Tauri 2 mobile proves good enough on real devices. **Phase 0 (2 weeks) is a spike, not a feature phase** — it must validate Tauri mobile on a low-end Android phone and an iOS device (feed scroll, MapLibre map, photo upload, push, deep links, store builds). **If the spike fails, the fallback is a Flutter mobile app** that reuses the same API and design tokens; the web and desktop work is unchanged. No web or backend investment is lost either way.

| Decision | Choice | Why |
|---|---|---|
| Web frontend | SvelteKit (SSR) — React/Next.js alternative | Real HTML for Google; smallest bundles; gentlest learning curve |
| Desktop + mobile shells | Tauri 2 (conditional on spike) | One UI codebase, light binaries (~3–15 MB), Rust core |
| Mobile fallback | Flutter (only if spike fails) | Most mature app framework; reuses API + design tokens |
| Backend | Rust Axum + SQLx, modular monolith | Tower middleware, WebSocket extractor, compile-checked queries |
| Database | PostgreSQL + PostGIS + FTS/pg_trgm | Geo + structured filters + text in one transactional system |
| Search upgrade | Meilisearch (self-hosted) later | Only when typo/facet quality becomes the complaint |
| Maps | MapLibre GL + OSM (OpenFreeMap → PMTiles on R2) | $0–5/mo vs ~$630/mo for Google at 100k loads |
| Images | Cloudflare R2 + Cloudflare Images or imgproxy | Presigned direct upload, fixed variants, free egress |
| Payments | SSLCommerz first; bKash/Nagad direct later; no Stripe in BD | One aggregator integration; escrow never held by us |
| Auth | Phone OTP (BD-first) + Google OAuth; JWT + rotating refresh | Phone-first matches BD user expectation; anti-scam signal |
| Hosting | Hetzner VPS + Cloudflare (DNS/CDN/Pages/R2) | ~$10–25/mo at MVP; Docker Compose, portable |

**Why not the alternatives:**

- **Flutter-everywhere** — Flutter Web paints to canvas, so search engines see an empty page (fatal for a marketplace whose top acquisition channel is "rent apartment in Dhanmondi" on Google). It also forces **two UI codebases** (Flutter app + separate SSR site) and ships heavier apps (~7–12 MB Android, ~15–30 MB iOS) with higher RAM — a real cost on BD low-end phones and mobile data.
- **Dioxus** — the purest Rust-everywhere option, but still **0.x** with breaking changes each minor, young mobile support, and a tiny ecosystem and hiring pool. A research project, not a marketplace foundation — yet.
- **Avalonia** — comfortable for a C# dev, but mobile is its least mature target, the web target is preview-only canvas (no SEO), apps are heavy (~18 MB APK / ~31 MB IPA), and BD hiring is thin.
- **.NET MAUI** — disqualified outright: no Linux, no web target.
- **Kotlin Multiplatform** — credible, but web is Beta canvas (no SEO) and desktop ships a JVM runtime.
- **React Native** — great mobile and largest hiring pool, but no Linux desktop and a fragmented 2–3 layer UI story.

**Google Stitch:** the Stitch API is coming later for UI design. Stitch output is web-tech friendly (HTML/CSS/TS assets), which is another reason the shared TypeScript UI wins — Stitch designs slot straight into the web app and, via WebView, the Tauri shells. **No screens are designed yet**, and the owner dislikes flat UI, so design quality is a first-class concern, not an afterthought.

---

## 2. Product and stakeholders

Kuthuri is a **listings marketplace**, not a dashboard. Three current roles, one planned:

| Role | What they do | Primary surface |
|---|---|---|
| **Customer** (renter / buyer) | Search homes to rent or buy, view listings on map, save favorites, chat with owner, request viewing, book | Mobile app (primary in BD) + web |
| **Homeowner** (landlord / seller) | Create and manage listings with photos, respond to inquiries, schedule viewings, verify identity | Mobile app + web + desktop |
| **Admin** (system owner) | Moderate listings and users, handle reports, suspend accounts, view audit log, manage payments | Web admin panel only |
| **Broker** (later, v2) | Represent owners, manage assigned listings, earn commissions | Same clients, role-gated UI |

Design implications:

- **Public web = discovery.** Listing pages must be server-rendered, indexable, and shareable on Facebook/WhatsApp with correct Open Graph previews. This is the single most important constraint and it rules out canvas-rendered web UIs.
- **Mobile = primary customer surface.** Most customers will use cheap/mid Android phones on limited data. APK size, cold start, smooth image-feed scrolling, maps, push, camera upload, and deep links matter more than desktop polish.
- **Desktop = secondary power surface.** Mainly admin and homeowner power use. A light wrapped shell is acceptable; it must not sacrifice mobile or web quality.
- **One app, role-based UI.** A single codebase with role-aware screens (customer vs homeowner vs admin vs later broker) — designed role-first in auth so the broker role slots in without a rewrite.

---

## 3. Architecture diagram and request flows

```mermaid
flowchart TB
    subgraph Clients
        W["Web (SvelteKit SSR)"]
        D["Tauri desktop<br/>Win / Linux / macOS"]
        M["Tauri mobile<br/>Android / iOS"]
        F["Flutter mobile<br/>(fallback only)"]
        A["Admin panel (web)"]
    end

    subgraph Edge
        CF["Cloudflare<br/>DNS / CDN / WAF / Pages"]
        R2["Cloudflare R2<br/>images + map tiles"]
    end

    subgraph Backend["Hetzner VPS (Docker Compose)"]
        API["Axum API (modular monolith)<br/>REST /api/v1 + WebSocket /ws"]
        DB[("PostgreSQL + PostGIS<br/>+ FTS / pg_trgm")]
        IMG["imgproxy or<br/>Cloudflare Images"]
        JOB["Background jobs<br/>(Tokio tasks + PG job table)"]
    end

    subgraph External
        SMS["BD SMS aggregator<br/>(OTP)"]
        PAY["SSLCommerz /<br/>bKash / Nagad"]
        FCM["FCM + APNs (push)"]
        OSM["OpenFreeMap /<br/>Protomaps tiles"]
    end

    W --> CF
    D --> API
    M --> API
    F --> API
    A --> API
    CF --> API
    W -. static .-> CF
    API --> DB
    API --> R2
    API --> IMG
    R2 --> IMG
    IMG --> CF
    API --> JOB
    JOB --> DB
    API --> SMS
    API --> PAY
    API --> FCM
    M -. tiles .-> OSM
    W -. tiles .-> OSM
    D -. tiles .-> OSM
```

**Request flows:**

1. **Browse listings (web, SEO):** browser → Cloudflare → SvelteKit SSR renders listing HTML with per-listing meta/OG tags → hydrates for interactivity. Listing data comes from the Axum API (or directly from Postgres read models for public pages).
2. **Browse listings (mobile/desktop app):** app → Axum `GET /api/v1/listings` (paginated, geo-filtered) → images served from R2 via Cloudflare CDN with fixed size variants → MapLibre renders map tiles from OpenFreeMap/PMTiles.
3. **Photo upload:** app → `POST /api/v1/listings/{id}/images/presign` → gets presigned R2 URL → uploads **directly to R2** (never through the API) → backend validate webhook/job strips EXIF/GPS, generates variants → DB row created.
4. **Chat (realtime):** app ↔ `WS /ws` (token auth) → message persisted in Postgres first, then fanned out in-memory → Redis pub/sub only when scaling past one API instance.
5. **Payment:** app → `POST /api/v1/payments/initiate` (Idempotency-Key) → SSLCommerz hosted page redirect → return + IPN webhook → **server-side validation with `val_id`** (never trust the redirect) → internal payment state machine updates.

---

## 4. Client stack comparison and spike gate

### Options compared

| Framework | Targets from one UI | Web / SEO | Size (typical) | Maturity risk | Verdict for Kuthuri |
|---|---|---|---|---|---|
| **Tauri 2 + TS UI** | Win, macOS, Linux, Android, iOS + web deploy | Excellent on web deploy (SSR in web, not shell) | ~3–15 MB | Desktop proven; **mobile younger** | **Recommended, conditional on spike** |
| **Flutter** | All 6 officially | Canvas — no SEO; needs separate SSR site | ~7–12 MB Android, 15–30 MB iOS | Low | **Fallback if spike fails** |
| React Native / Expo | Android/iOS + web (real DOM); no Linux | Good (real DOM + SSR possible) | ~7–11 MB Android | Low on mobile; desktop fragmented | Not chosen (no Linux, 2–3 UI layers) |
| **Dioxus** | Web/WASM, desktop, mobile (in principle) | WASM SPA; SSR small ecosystem | <5 MB claimed | **High — 0.x, breaking changes** | Revisit in 2–3 years |
| **Avalonia** | Win/macOS/Linux/iOS/Android + WASM preview | Preview canvas — no SEO | ~18 MB APK, 31 MB IPA | Desktop mature; mobile newer | Not chosen (mobile + web weak) |
| **KMP / Compose MP** | Android/iOS/desktop; web Beta | Beta canvas — no SEO | +9 MB iOS overhead | Web beta | Not chosen |
| **.NET MAUI** | Android/iOS/Win/macOS | None | ~22 MB APK, 38 MB IPA | Mature (4 targets) | **Disqualified** (no Linux, no web) |

### Why shared TypeScript UI (SvelteKit recommended)

- **One component library, two build modes:** the same SvelteKit codebase deploys to the web **with SSR** (for SEO listing pages) and builds as a **static SPA bundle** for the Tauri shells. This pattern must be designed in from day one: abstract data fetching, keep server-only code out of shared components.
- **SvelteKit vs React/Next.js:** SvelteKit gives smaller bundles and a gentler learning curve (good for a solo student); React/Next.js has the bigger hiring pool in Bangladesh and more marketplace component/map libraries. **Both work with Tauri.** Recommend SvelteKit for velocity; choose React/Next if hiring becomes the priority.
- **Stitch-friendly:** Google Stitch output is web-tech (HTML/CSS/TS), so Stitch-designed screens import directly into this UI. Flutter would need a separate design port.
- **Rust where it helps:** Tauri only *requires* Rust for native commands/plugins; most app logic stays in TypeScript, with Rust growing in the core (offline cache, image processing, sync) and the backend. This matches "Rust preferred *if needed*."

### Phase 0 spike gate (2 weeks) — the honest conditional

Before committing to Tauri mobile, build a thin prototype and test on **real low-end devices**:

| Spike item | What must pass |
|---|---|
| Feed scroll | 60 fps scrolling of an image-heavy listing feed on a 3–4 GB RAM Android with an older WebView; acceptable memory (OS doesn't kill the app) |
| MapLibre map | Map renders and pans smoothly in the WebView on mobile |
| Photo upload | Camera/gallery → compressed upload to R2 works end to end |
| Push notifications | FCM (Android) and APNs (iOS) delivery works — known weak spot, test early |
| Deep links | `kuthuri://listing/123` and universal/app links resolve |
| Store builds | A signed test AAB and IPA build and submit (or reach final review) |
| iOS specifics | Safe-area and keyboard behaviour correct on WKWebView |

**Pass →** commit to Tauri for all six targets. **Fail →** fallback to a **Flutter mobile app** reusing the same API and design tokens; web (SSR) and desktop (Tauri) are unchanged. Either way the backend, database, and web SEO investment is preserved.

**Honest trade-offs of the Tauri path:** mobile is Tauri's youngest target; some native features will need hand-written Kotlin/Swift plugins; WebKit (Apple) vs Chromium (Android) differences need cross-engine testing; Apple App Store Guideline 4.2 rejects thin "website wrappers," so the app needs real native integrations (push, camera, offline, biometrics) to pass review. Note: the kiro and cursor reviews leaned Flutter-first for mobile — the spike exists precisely to resolve that disagreement with data instead of opinion.

---

## 5. Backend stack

**Rust Axum + SQLx, one modular monolith binary.**

- **Framework: Axum 0.8** (Tokio + Tower + Hyper). Chosen over Actix-web and Rocket for Tower middleware reuse (auth, rate-limit, tracing, compression, CORS), first-class WebSocket extractor for chat, SQLx compile-time-checked queries, and the largest ecosystem/tutorial pool. Throughput differences are irrelevant next to DB/image latency at marketplace scale.
- **Shape: modular monolith** — one binary with modules: `auth`, `users`/`roles`, `listings`, `media`, `search`, `chat`, `payments`, `notifications`, `admin`/`moderation`. Background jobs in the same binary initially (Tokio tasks + a Postgres job table with `FOR UPDATE SKIP LOCKED`); split a worker only when load proves it.
- **Database: PostgreSQL + PostGIS + pg_trgm + FTS**, one DB. Partial indexes on active listings. Geo stored as `geography(Point,4326)` with GiST index — radius (`ST_DWithin`), map viewport (bbox), nearest (`<->` KNN). At <100k listings, indexed geo queries are comfortably sub-10 ms.
- **Realtime:** Axum WebSockets in the same binary; persist every message in Postgres first, then in-memory fan-out (`tokio::sync::broadcast`). Add Redis pub/sub only when running >1 API instance.
- **API:** REST/JSON under `/api/v1`, OpenAPI generated from code (utoipa), idempotency keys on payment/booking POSTs.
- **Honest caution:** Rust backend velocity for a solo C# student is lower than ASP.NET. Keep handlers thin, domain logic in plain modules, and treat **Phase 0 as the Rust velocity check** — if Rust CRUD stalls the timeline, the honest fallback is ASP.NET with the same Postgres/PostGIS model (the domain model and clients don't change).

---

## 6. Domain model

Prices are integer taka (BDT has no decimals in practice). Geo is PostGIS `geography(Point,4326)`. Soft-delete for listings and users so marketplace data survives takedowns for audit.

**Core entities:**

- **User** — id, phone (E.164 +880…), email, password_hash (Argon2id, nullable when OAuth-only), status (`active`/`suspended`), consent flags, created_at.
- **Profile** — 1:1 with User; full_name, avatar_url, phone_verified_at, bio.
- **Role** — fixed set `customer`, `homeowner`, `admin`; `broker` added later. Many-to-many User↔Role so one user can rent *and* list.
- **HomeListing** — id, owner_id, title, description (sanitized), listing_type (`rent`|`sale`), property_type (apartment/house/room/studio…), price (integer BDT), negotiable bool, address fields (label, road/area, city, district, upazila), geo point, area_sqft, bedrooms, bathrooms, floor, furnishing, amenities, status, views_count, timestamps, published_at.
- **ListingImage** — id, listing_id, url, storage_key, position, is_cover.
- **Favorite** — (user_id, listing_id) unique pair.
- **Conversation / Message** — Conversation (listing_id, participant_a, participant_b); Message (conversation_id, sender_id, body, created_at, read_at).
- **ViewingRequest** — listing_id, requester_id, proposed datetime, status lifecycle (below).
- **Offer / Booking** — listing_id, buyer/renter_id, owner_id, offered amount, status lifecycle (below). (Broker-ready: can carry broker_id.)
- **Payment / Transaction** — id, listing_id (optional), payer_id, payee_id, provider (`sslcommerz`|`bkash`|`nagad`), provider_txn_id, amount, currency, status, idempotency_key, raw webhook payload.
- **Plan / Subscription** — listing_id, plan (`basic`|`featured`), starts_at, ends_at.
- **Review** — listing_id or user_id, reviewer_id, rating (1–5), comment, status (`pending`|`published`|`removed`) — published only after a completed rent/sale or viewing.
- **Verification** — user_id, type (`phone`|`nid`|`email`), status (`pending`|`verified`|`rejected`), verified_by (admin), verified_at. NID documents stored in **encrypted private storage**, never in a public bucket.
- **Report / Abuse** — reporter_id, target (listing/user), reason, status (admin queue).
- **AuditLog** — actor_id, action, target, metadata jsonb, created_at (every admin action).

**Status lifecycles:**

- **Listing:** `draft` → `published` (after admin approval if pre-moderation) → `paused` / `sold_or_rented` (rent vs sale both end here) → `removed`. Rent and sale share the lifecycle; only `listing_type` differs.
- **Viewing:** `requested` → `confirmed` / `declined` → `completed` / `cancelled`.
- **Offer/Booking:** `offered` → `accepted` / `rejected` / `countered` → `booked` → `completed` / `cancelled`.
- **Payment:** `initiated` → `pending` → `paid` / `failed` → `refunded` / `disputed`. (State machine designed now so licensed escrow can slot in later — see §11.)
- **Review:** `pending` (admin/moderation) → `published` or `removed`.
- **Verification:** `pending` → `verified` / `rejected`.
- **Moderation:** listings and reports flow through an admin queue (see §13).

**Broker-ready:** design RBAC, listing ownership/assignment, and a commission ledger now; expose the broker UI in v2 without schema changes.

---

## 7. API design

**REST/JSON under `/api/v1`**, OpenAPI schema generated from code (utoipa) so clients can be typed/generated against it. **Versioning:** URI version (`/api/v1`); breaking changes get a new version, old version supported for a deprecation window. **Idempotency:** all payment-initiate and message-send POSTs accept an `Idempotency-Key` header; server dedupes within a retention window. **Errors:** RFC 7807 problem JSON (`type`, `title`, `status`, `detail`, `instance`, machine-readable `code`).

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Start registration (phone/email) |
| POST | `/api/v1/auth/otp/send` | Send phone OTP |
| POST | `/api/v1/auth/otp/verify` | Verify OTP → session |
| POST | `/api/v1/auth/login` | Login (password or OAuth) |
| POST | `/api/v1/auth/refresh` | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Revoke session |
| GET | `/api/v1/me` | Current user + roles |
| PATCH | `/api/v1/me` | Update profile |
| GET | `/api/v1/me/export` | Data export (privacy) |
| POST | `/api/v1/me/delete` | Right-to-be-forgotten |
| GET | `/api/v1/listings` | List/search listings (filters + geo) |
| GET | `/api/v1/listings/{id}` | Listing detail |
| POST | `/api/v1/listings` | Create listing (homeowner) |
| PATCH | `/api/v1/listings/{id}` | Update listing (owner/admin) |
| POST | `/api/v1/listings/{id}/images/presign` | Get presigned upload URL |
| POST | `/api/v1/listings/{id}/favorite` | Toggle favorite |
| GET | `/api/v1/search?type=rent&city=Dhaka&min_price=&max_price=&near=lat,lng&radius=` | Geo + filter search |
| POST | `/api/v1/conversations` | Start conversation about a listing |
| GET | `/api/v1/conversations` | My conversations |
| GET | `/api/v1/conversations/{id}/messages` | Message history (paginated) |
| POST | `/api/v1/conversations/{id}/messages` | Send message (idempotent) |
| POST | `/api/v1/listings/{id}/viewings` | Request a viewing |
| POST | `/api/v1/offers` | Make an offer / booking |
| POST | `/api/v1/payments/initiate` | Initiate payment (idempotent) |
| POST | `/api/v1/webhooks/payments/{provider}` | Provider webhook (signature-verified) |
| POST | `/api/v1/listings/{id}/report` | Report listing/user |
| GET | `/api/v1/admin/moderation` | Moderation queue (admin) |
| POST | `/api/v1/admin/listings/{id}/moderate` | Approve/reject (admin) |
| GET | `/api/v1/admin/audit` | Audit log (admin) |

**Realtime WebSocket events** (`WS /ws`, token auth): `message.created`, `message.read`, `conversation.updated`, `listing.status_changed`, `notification.created`, `presence.updated`, `typing.started/stopped`. Reconnect = refetch since cursor (at-least-once, dedupe by message UUID).

---

## 8. Auth and RBAC

**Authn (BD-first):**

- **Primary: phone OTP** (+880, 6-digit, 3–5 min expiry, hashed at rest, rate-limited per number/IP/device, resend cooldown). Doubles as contact verification for homeowners — a key anti-scam signal.
- **Secondary: Google OAuth/OIDC** (Authorization Code + PKCE, system browser on mobile — never embedded WebView). Add Apple Sign-In if iOS offers social login (App Store rule). Defer Facebook login.
- **Sessions:** short-lived JWT access token (5–15 min) + **rotating opaque refresh token** (hashed server-side, reuse detection revokes the token family, idle + absolute expiry). Web: refresh in httpOnly/Secure/SameSite cookie + CSRF defence. Mobile/desktop: OS keychain/keystore, never plain storage.

**RBAC matrix (3 roles + broker later):**

| Capability | Customer | Homeowner | Admin | Broker (later) |
|---|---|---|---|---|
| Browse/search listings | yes | yes | yes | yes |
| Create/edit own listings | — | yes | yes | assigned only |
| Moderate listings/users | — | — | yes | — |
| Chat about a listing | yes | yes (own) | yes (audit) | assigned only |
| Request viewing / make offer | yes | — | — | on behalf |
| Initiate payment | yes (as payer) | yes (as payee) | read | yes |
| View audit log | — | — | yes | — |
| Manage brokers/commissions | — | — | yes | — |

Server re-checks permissions on every admin/payment action (never trust JWT role claims alone); instant revocation via refresh-family kill + short access lifetime. **Verification tiers:** OTP-verified → NID-verified homeowner (manual admin check at MVP) → payment-verified; badges shown; posting gated behind OTP + moderation.

---

## 9. Search, geo, and maps

- **Postgres-first search:** structured filters (price, beds, type, rent vs sale) + PostGIS geo + Postgres FTS (`tsvector` + GIN) and `pg_trgm` for typo-tolerant area-name matching and autocomplete. Zero new infra, transactional consistency (a rented home disappears from search in the same transaction). For Bangla/romanised text: `simple` config + trigram + a curated area synonym table (e.g. Mirpur/Dhanmondi transliteration variants) — test with real Dhaka area spellings early.
- **Upgrade path:** add **Meilisearch** (self-hosted, Rust) only when users complain about typo/as-you-type quality or facet counts. Keep Postgres as source of truth; index only active listings. Don't split-brain geo between systems.
- **Maps:** **MapLibre GL + OSM** everywhere (one shared style across web/mobile/desktop). Tiles from **OpenFreeMap** for MVP, then **Protomaps PMTiles (BD extract) on R2** for production control (~$1.50–5/mo, zero egress). Avoid hammering public OSM tile servers in production.
- **Geocoding:** don't rely on free geocoders for BD address quality. Build a curated division/district/upazila/area reference table + homeowner **pin-drop** (which you need anyway for location privacy). Paid Google Geocoding only as a fallback feature.
- **Privacy:** store exact coordinates privately; publish a **jittered/approximate pin (200–500 m)** until enquiry/booking — important for homeowner safety.

---

## 10. Media pipeline

Listing photos are the bandwidth and trust core.

1. Client compresses images on-device before upload (BD mobile data costs).
2. `POST /images/presign` → presigned **direct-to-R2** upload (never proxy through the API; never serve originals publicly).
3. Validate (content-type, size, dimensions, count) → **strip EXIF incl. GPS** → generate fixed variants (thumb ~320px, card ~768px, detail ~1280px) in WebP/AVIF.
4. Serve variants via Cloudflare CDN. Choose **Cloudflare Images** (zero ops, per-unique-variant billing — fixed sizes keep it tiny) **or** self-hosted **imgproxy** (watermarking to deter photo theft — a real BD problem; no per-transform meter). Don't run both.
5. Limits: max ~15–20 photos/listing, ~5 MB each. Add **perceptual-hash duplicate detection** (same photos reposted by scammers/brokers) and an NSFW/abuse moderation queue.

---

## 11. Payments (Bangladesh)

**Provider order:**

1. **SSLCommerz first** — one aggregator integration covers cards + bKash + Nagad + Rocket. Published pricing (re-verify before paying): **৳25,500 one-time setup, 2.5% per successful transaction**, sandbox free. Flow: create session → redirect to hosted Gateway page → return + IPN → **server-side validate with `val_id`** (never trust the redirect). Live approval needs trade licence, TIN, NID, business bank account, DBID — **start this paperwork early**; a student can't get a live gateway without forming the business.
2. **bKash / Nagad direct later** — only if wallet volume dominates and a negotiated rate beats 2.5%. One account per wallet; sandbox lead time can be weeks.
3. **Stripe — not available** to Bangladesh-registered businesses. Do not plan on it; revisit only for diaspora revenue via a US entity with legal advice.

**What to charge for:** listing boosts/featured placement, homeowner subscriptions, booking/token fees, commission on rent. **Not** the full rent/deposit through a 2.5% gateway if avoidable (৳30,000 rent = ৳750 fee) — prefer a flat, transparent service fee or commission only.

**Escrow — legal warning:** Bangladesh Bank's Merchant Acquiring and Escrow Service Policy 2023 (and the Payment and Settlement System Act 2024) mean you **must not hold other people's money in your own account**. MVP = platform records the agreement, parties pay directly (bKash/bank) off-platform, Kuthuri charges only its own fee via the gateway. If deposit protection becomes the product later, partner with a **licensed** acquirer/bank escrow provider, with written legal advice. The payment state machine (`initiated/pending/paid/failed/refunded/disputed`) is designed now so escrow can slot in without a rewrite.

**Webhooks:** verify signatures, store raw payloads, idempotent processing, daily reconciliation job (provider records vs internal statuses). Define a refund policy before launch.

---

## 12. Notifications (in-app, email, push, SMS)

- **In-app:** notification center — listing status changes, new messages, payment updates, moderation results.
- **Email:** transactional (verify, reset, inquiry received, payment receipt) via a transactional provider. Weekly "new homes in your area" digest later (v1 retention).
- **Push:** **FCM (free) for Android + APNs for iOS** (upload .p8 to Firebase; Apple Developer $99/yr is the real iOS cost). Web push via FCM + service worker or pure VAPID. Store device tokens per device; ask opt-in in context (Android 13+ runtime permission); respect quiet hours. Use for: new message, listing approved/rejected, viewing reminder, price drop on saved home, payment status.
- **SMS OTP:** BTRC-enlisted local aggregators — **Alpha Net (sms.bd), BulkSMSBD, MiMSMS** (~৳0.25–0.40 non-masking, ৳0.45–0.65 masking per SMS; masking sender ID "KUTHURI" when approved). Budget ~৳3,000–6,500 per 10k OTP/mo — often larger than hosting. Mitigate abuse (OTP only on signup/login-from-new-device/sensitive actions; refresh tokens keep users logged in; strict rate limits; CAPTCHA/Turnstile after threshold). Keep OTP SMS in English ASCII (Unicode SMS costs more per segment).

---

## 13. Admin panel

Web-only, role-gated routes on the same SSR app (don't force admin into the mobile app). No shared "root" accounts — individual admin users with audit.

- **Moderation queue** prioritized: flagged listings → listings pending >24h → reported users.
- **Auto-flagging:** listings containing URLs or phone numbers in text, repeated violations, duplicate photo hashes.
- **Actions:** approve/reject listing, suspend user, resolve reports — every action written to the **audit log** (actor, action, target, timestamp, metadata).
- **Payments oversight:** read payment statuses, trigger refunds per policy, reconciliation view.

---

## 14. Security, privacy, and trust & safety

Trust & safety **is** the product in BD rental markets (fake listings, advance-fee scams are rampant).

- **Scams:** phone verification required to publish; admin moderation queue; report/block flow; "verified owner" NID badge; duplicate-photo detection; in-app scam warnings around off-platform money transfers.
- **NID verification:** documents in encrypted private storage, strict admin access with logging — never in a public bucket.
- **Location privacy:** jitter exact coordinates (200–500 m) until enquiry/booking (see §9).
- **Rate limiting:** `/auth/login`, `/auth/otp/*`, and general `/api/v1/*` (e.g. 10–20 req/min per IP/user); CAPTCHA/Turnstile on register after failed attempts (fight bot signups and OTP bombing).
- **CSRF:** tokens for cookie-session web flows (Tauri WebView shells are less exposed, but the web app needs it).
- **XSS:** sanitize all HTML in listing descriptions and chat before render/store.
- **Tokens:** rotating refresh tokens with reuse detection; short access lifetime; OS secure storage on mobile/desktop.
- **Data protection:** encryption at rest for NID documents, exact locations, chat logs; private buckets; access logging; retention/deletion policy; `/me/export` and `/me/delete` endpoints; cookie consent banner for analytics. (BD data-protection law is evolving — get legal advice.)

---

## 15. Offline and mobile performance budgets

"Super smooth" = 60 fps image-feed scrolling, no jank on transitions, fast cold start, low memory so the OS doesn't kill the app — on **low-end Android** specifically.

| Budget | Target |
|---|---|
| Tauri binary size | Minimal <600 KB claim; real apps ~3–15 MB (vs Electron 90–150 MB) |
| Cold start | <500 ms to interactive shell |
| Idle memory | Low; validate on 3–4 GB RAM Android (WebView memory varies by platform) |
| Feed scroll | 60 fps with image-heavy cards; lazy loading + blur placeholders |
| Image sizes | Client-side compression before upload; fixed variants (320/768/1280) WebP/AVIF; lazy load |
| Bundle (web) | Small SvelteKit bundles; code-split routes; SSR for first paint |
| Data cost | Compress images on-device; limit variant sizes; cache map tiles |
| Low-end Android | Test on a real 3–4 GB device with an older WebView during the spike; old WebViews may ship on cheap BD phones |

Offline: cache recently viewed listings and favorites for offline read; queue writes (favorites, messages) and sync on reconnect. (Full offline support is a v1+ refinement; the spike only needs the app to degrade gracefully.)

---

## 16. Monorepo structure

```
kuthuri/
├── apps/
│   ├── web/                # SvelteKit SSR website (SEO-critical) + admin routes
│   ├── desktop/            # Tauri 2 shell (Windows/Linux/macOS)
│   ├── mobile/             # Tauri 2 mobile (Android/iOS) — or Flutter fallback
│   └── api/                # Axum service (or crates/kuthuri-api)
├── crates/                 # Rust workspace members
│   ├── kuthuri-domain/     # entities, validation, pure logic
│   ├── kuthuri-api/        # Axum handlers
│   ├── kuthuri-auth/       # tokens, OTP, RBAC
│   ├── kuthuri-payments/   # provider trait + sslcommerz/bkash/nagad
│   ├── kuthuri-media/      # presign, processing hooks
│   └── kuthuri-realtime/   # WebSocket hub
├── packages/
│   ├── shared-types/       # TS types generated from OpenAPI
│   ├── design-tokens/      # colors, type, spacing (owner dislikes flat UI)
│   └── stitch/             # Stitch-generated UI assets when provided
├── infra/                  # docker-compose, Caddy/TLS, migrations config
├── scripts/
└── docs/                   # this proposal, ADRs
```

Rust workspace (`Cargo.toml` at root) keeps domain logic shareable between the API and any Rust desktop commands (Tauri). Migrations live with the API (`sqlx migrate`), reviewed like code.

---

## 17. CI/CD, packaging, and signing

**CI (GitHub Actions):**

- PR checks: `cargo fmt`/`clippy`/`test`; web lint + typecheck; (Flutter analyze+test only if fallback path active).
- Build matrix: API Docker image; web SSR artifact; desktop installers per OS; mobile AAB/IPA.

**Packaging:**

| Target | Artifact | Notes |
|---|---|---|
| Web | Static/SSR deploy | Cloudflare Pages |
| Windows | `.msi` / NSIS | Code-signing identity needed |
| Linux | `.deb` / `.rpm` / AppImage | WebKitGTK 4.1 packaging across Ubuntu versions |
| macOS | `.app` / `.dmg` | Needs macOS runner + notarisation |
| Android | AAB/APK | Play internal track → staged rollout |
| iOS | IPA | **Requires macOS build machine** (dedicated runner or Codemagic) |

**Store costs:** Apple Developer Program **$99/yr**; Google Play **$25 one-time**. Code-signing identities for Windows/macOS/iOS must be purchased and stored safely (CI secrets, never in repo). Tag-based releases produce all artifacts + changelog; backend deploys blue/green or rolling on a single VPS at MVP scale.

---

## 18. Testing strategy

- **Backend:** unit tests for pure domain logic (fast); integration tests against real Postgres via **testcontainers** for API + PostGIS geo queries; **webhook contract tests** per payment provider using recorded payloads; simulate webhook failures and verify the reconciliation job catches them.
- **Frontend:** web — component/unit tests + **Playwright e2e** for critical flows (search → listing → inquiry). Mobile/desktop — integration tests; Playwright can drive the Tauri WebView UI.
- **Geo/search quality:** seed a dataset of Dhaka areas and assert radius/bounds results; test Bangla + romanised area queries.
- **Payments:** sandbox mode for all providers (SSLCommerz test cards; request bKash sandbox credentials early — lead time 2–3 weeks); never test against production wallets.
- **Definition of done per phase:** the phase's demo flows pass end-to-end.

---

## 19. Phased roadmap

Solo student team; ranges include realistic buffer. Reviews flagged that solo timelines run ~25–40% over — the ranges below already carry that buffer.

| Phase | Scope | Duration (with buffer) | Exit criteria |
|---|---|---|---|
| **Phase 0 — Spike** | Tauri mobile validation (feed scroll, MapLibre, photo upload, push, deep links, store builds) on low-end Android + iOS; Rust API velocity check; one SSR listing page; SSLCommerz sandbox round-trip | **2 weeks** (hard gate) | Go/no-go data for client strategy + Rust keep/kill decision written down |
| **MVP** | Web (SSR) + Android + desktop (Tauri). Phone/email auth + OTP; listing CRUD + images (R2); admin approve/reject + moderation queue; search filters + PostGIS radius; inquiry chat; promotion payment via SSLCommerz | **~10–14 weeks** | Owners can list, customers can find and inquire, admin can moderate; web + Android + desktop live |
| **v1** | iOS store release; payments (Nagad/bKash direct if merchants ready); search upgrade (Meilisearch) if needed; push notifications; favorites; reports; richer admin + audit; desktop installers finalized | **~8–12 weeks** | iOS in stores; payments live; push working |
| **v2** | Broker role (commission rules, mediation UX, manual payouts first); escrow **only via a licensed partner** with legal advice; realtime/search scale-out (Redis, Meilisearch) if load requires | **~6–10 weeks, after product-market fit** | Broker onboarded; commission ledger working |

**Sequencing rule:** don't schedule iOS and desktop in parallel with MVP feature work — one acquisition loop (SEO web + Android inquire) must work first.

---

## 20. Cost estimate (infra, monthly, USD approx.)

| Tier | Stack | Est. |
|---|---|---|
| **Validation / pre-launch** | Cloudflare Pages/Workers free + R2 free tier + smallest VPS or scale-to-zero; SMS pay-as-you-go | **$0–6/mo** |
| **MVP live** (Dhaka-first, <10k MAU) | Hetzner CX23-class ~€5.99 (CPX22 ~€16.99 fallback if stock forces) + R2 $0–3 + Cloudflare Images $0–5 + domain amortised | **$10–25/mo** |
| **Growth** (~50–100k MAU, chat active) | Bigger/managed Postgres, 2nd API + Redis, Meilisearch, imgproxy, paid monitoring | **$60–180/mo** |

**One-time / usage extras:** SSLCommerz setup **৳25,500** + 2.5%/txn; SMS ~৳0.25–0.65/OTP; Apple Developer **$99/yr**; Google Play **$25 once**; macOS CI (Codemagic) $0–100+/mo when building iOS; domain ~$1/mo amortised. Re-verify Hetzner stock/pricing and the R2 price change (2027-01-01) at provisioning; keep Docker Compose portable to Fly.io (Singapore) if EU latency hurts.

---

## 21. Risks

1. **Solo skill / velocity (highest).** Owner is C#/Avalonia building a Rust backend + possibly Flutter fallback. Mitigation: Phase 0 proves Rust API CRUD speed; honest fallback is ASP.NET with the same domain model.
2. **Tauri mobile immaturity.** Push, deep links, store packaging, and plugin gaps are the known weak spots — this is exactly what the Phase 0 spike tests, with a Flutter fallback ready. (kiro/cursor reviews leaned Flutter-first; the spike resolves this with data.)
3. **Six-target scope creep.** Web + Android + desktop + iOS + Linux + macOS in one MVP is how projects die. Platforms are a release matrix, not a day-one commitment.
4. **Web SEO dependency.** Any client-only web (canvas SPA) kills organic "rent in Dhanmondi" traffic. Mitigation: SSR web from day one.
5. **Payment merchant onboarding latency.** SSLCommerz live approval needs business formation (trade licence/TIN/DBID/bank); bKash sandbox can take weeks. Start contact in Phase 0; keep providers behind one interface.
6. **Fraud/scams.** Fake listings and advance-fee scams dominate. Mitigation is verification + moderation + reporting + UX warnings — not building a money vault early.
7. **Escrow legal exposure.** Holding rent/deposit money requires licensing. Never hold others' money in your account; use a licensed partner for any escrow (v2+).
8. **iOS cost & CI.** Apple Developer + macOS builders. Budget early; ship Android first.
9. **Bangladesh geo quality.** Free geocoders are weak locally. Mitigation: curated area table + pin-drop; paid geocoding only as fallback.
10. **Infra churn.** Hetzner stock/pricing and R2 pricing changed in late 2026/early 2027. Re-verify at provisioning; keep infrastructure portable.

---

## 22. Open questions / decisions needed from Mohammad

1. **Escrow:** is in-app rent/deposit payment a requirement, or are promotions/fees the only payment use case at MVP? (Confirms §11 scope — huge difference.)
2. **Business formation timeline:** when will trade licence, TIN, DBID, and a business bank account be ready? (Gates live payment gateway approval.)
3. **Frontend final pick:** SvelteKit (recommended) or React/Next.js — velocity vs hiring pool?
4. **Single app with role switch** (customer/homeowner/admin in one app) vs separate experiences?
5. **Design:** is consistency with Google Stitch output a hard requirement once Stitch arrives, and what design direction replaces "flat UI" (color, type, components)?
6. **Language:** Bangla + English UI, or English-first with i18n hooks? (Affects fonts/rendering in WebView.)
7. **Moderation model:** pre-publish review queue, or post-publish takedown?
8. **Broker commission model** (when v2 arrives): fixed %, flat fee, and who collects/pays out?
9. **Hosting preference:** self-hosted Hetzner VPS vs managed Postgres/object storage?
10. **Rust commitment:** is Rust backend acceptable if Phase 0 velocity is slow, or should ASP.NET be the planned fallback from the start?

---

## 23. Sources

Compiled from `research-frameworks.md` and `research-backend.md`.

**Tauri:**
- https://tauri.app/llms-full.txt
- https://byteledger.vizleo.com/blog/tauri-vs-electron-2026-comparison
- https://moklabs-research.pages.dev/reports/technology/2026-03-20-tauri-vs-electron-desktop-framework-decision/
- https://www.mayhemcode.com/2026/07/build-mobile-and-desktop-apps-from-one.html
- https://rustify.rs/articles/rust-tauri-v2-desktop-app-tutorial-2026
- https://cloudparts.dev/technologies/tauri/
- https://starterpick.com/guides/tauri-vs-electron-2026

**Flutter:**
- https://sharpskill.dev/en/blog/flutter/flutter-web-vs-react-2026-performance-seo
- https://flutterstudio.dev/blog/flutter-web-production.html
- https://www.fyrosofttech.com/blog/flutter-web-apps-2026/
- https://www.pkgpulse.com/guides/react-native-vs-flutter-vs-expo-2026
- https://flutter.unisbadri.com/en/architecture/native-comparison/
- https://design.jupe.one/guides/cross-platform-mobile/benchmarks-ota-compliance/
- https://www.qubainfotech.com/blog/dev/flutter-vs-react-native/

**React Native / Expo:**
- https://synthetixis.com/writing/react-native-vs-flutter-2026
- https://sb-techworks.de/en/flutter-vs-react-native-comparison/
- https://www.pkgpulse.com/guides/react-native-vs-flutter-vs-expo-2026

**Dioxus:**
- https://cloudparts.dev/technologies/dioxus/
- https://github.com/goldstrikearch/rust-gui-desktop-ecosystem-state/blob/HEAD/report/07-dioxus.md
- https://dioxuslabs.com/learn/0.3/roadmap/

**Avalonia / MAUI:**
- https://www.ctco.blog/posts/maui-vs-avalonia-2026-cross-platform-dotnet-ui/
- https://github.com/marius-bughiu/start-debugging/blob/HEAD/site/src/content/blog/2026/05/maui-vs-avalonia-vs-uno-in-2026.md
- https://v11.docs.avaloniaui.net/docs/overview/supported-platforms/
- https://mvano.com/courses/csharp-gui/15-maui/maui-project
- https://devhub.hrivix.com/technologies/ui/dotnet-maui
- https://dawloom.com/blog/avalonia-vs-maui-vs-wpf/

**Kotlin Multiplatform:**
- https://kotlinlang.org/docs/multiplatform/supported-platforms.html
- https://abd3lraouf.dev/writing/is-kotlin-multiplatform-production-ready/
- https://kotlinlang.org/multiplatform/

**Rust backend:**
- https://blog.codercops.com/blog/axum-actix-rocket-rust-web-frameworks-2026
- https://ajmani.dev/rust-backend-framework-comparison-2026/
- https://www.bacancytechnology.com/insights/axum-vs-actixweb-vs-rocket
- https://blog.rust.gay/posts/rust-web-frameworks-2026

**PostGIS / search:**
- https://www.dennenboom.be/blog/the-hidden-superpowers-of-postgresql-geospatial-queries
- https://www.selectcursor.com/blog/postgres-vs-elasticsearch-for-property-search/
- https://dev.to/icode49_technolabs_19d386/how-to-build-a-property-search-with-filters-and-map-based-queries-using-postgresql-and-postgis-6fd
- https://aidtoolstack.com/blog/building-search-functionality-web-apps
- https://bizarro.dev.to/libme/postgres-full-text-search-vs-meilisearch-vs-typesense-do-you-need-a-search-service-for-a-small-app-5hd2
- https://www.activeskill.dev/blog/full-text-search-postgres-meilisearch-typesense

**Realtime:**
- https://oneuptime.com/blog/post/2026-02-01-rust-realtime-applications/view
- https://rustify.rs/articles/rust-websocket-realtime-apps-tokio-axum-2026
- https://github.com/petar-basic/chat-systems

**Images / storage:**
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/images/pricing/
- https://heygovind.com/blog/cloudinary-alternatives/
- https://www.opensourcedrop.com/tools/imgproxy/imgproxy
- https://badilhost.com/self-hosted-open-source-image-processing-for-startups-compared-on-cost/

**Auth:**
- https://securityboulevard.com/2026/12/refresh-token-rotation-in-a-consumer-mobile-app/
- https://compile7.org/decompile/jwt-best-practices-for-mobile-apps
- https://iammgautam.github.io/notes/backend/jwt-and-refresh-tokens/

**Payments (BD) / escrow / Stripe:**
- https://saasventur.com/blog/payment-gateway-bangladesh/
- https://bengalcloud.com/best-payment-gateway-in-bangladesh/
- https://himon.com.bd/blog/sslcommerz-integration-guide
- https://builderx.bd/guides/payment-gateway-in-bangladesh
- https://amanatmossalli.com/bkash-payment-gateway-integration-website/
- https://codzen.com/blog/how-marketplace-payments-work-in-bangladesh-escrow-and-split-payouts/
- https://hold.bd/
- https://www.tbsnews.net/economy/banking/bb-forming-escrow-implementation-committee-regulate-e-commerce-business-710826
- https://incandout.com/from/bangladesh/stripe/
- https://remotebuilders.io/payments/bangladesh/

**Maps:**
- https://speakingofgis.com/guides/google-maps-api-pricing-and-alternatives
- https://dev.to/capawesome/maplibre-vs-google-maps-which-map-sdk-to-use-plc
- https://osm-monitor.com/compare/google-maps-api-alternatives
- https://rubberduckers.co.uk/google-maps-api-pricing/

**Push / SMS / hosting:**
- https://zeroraised.com/blog/best-push-notification-services-for-indie-apps
- https://larapush.com/blog/firebase-web-push-free/
- https://deshiz.com/bulk-sms-service-bangladesh/
- https://praggo.com.bd/blog/top-4-bulk-sms-service-providers-in-bangladesh/
- https://sms.bd/Knowledgebase/Top_5_Best_SMS_Providers_in_Bangladesh.html
- https://bex.co/blog/2026/10/14/railway-vs-render-vs-flyio-solo-developer-hidden-costs
- https://blog.chaosyn.com/en/posts/indie-developer-zero-and-low-cost-stack-2027/
- https://www.easel.sh/compare/cloudflare-workers-pricing
