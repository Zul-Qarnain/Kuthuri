# Kuthuri iOS app (SwiftUI source scaffold)

This directory contains an **unbuilt SwiftUI source scaffold** for the Kuthuri
mobile app. It is **not an Xcode project** and has **not been compiled, built,
or tested**. This environment is Linux with no Xcode or macOS SDK, so no
`.xcodeproj` is included and none should be fabricated. The Swift sources are
provided so they can be dropped into a real Xcode project on a Mac — see
"Opening in Xcode" below.

## What is included

```
apps/ios/
├── README.md                  # this file
└── Kuthuri/
    ├── KuthuriApp.swift       # @main app entry point with tab navigation
    ├── DesignTokens.swift     # colors, corner radius, typography
    ├── ApiClient.swift        # URLSession client for the /api/v1 contract
    ├── Models.swift           # Codable models matching the API wire format
    └── Views/
        ├── HomeView.swift     # home feed of listings
        ├── SearchView.swift   # search with filters
        ├── ListingDetailView.swift # single listing detail
        ├── LoginView.swift    # phone + OTP sign-in
        ├── FavoritesView.swift    # saved homes
        ├── MessagesView.swift     # conversations and chat
        ├── NotificationsView.swift # notification center
        ├── PaymentsView.swift     # promotion payments
        ├── ReviewsView.swift      # listing reviews
        └── OffersView.swift       # sale offers
```

## Design tokens

Defined in `Kuthuri/DesignTokens.swift`:

| Token | Value |
|-------|-------|
| Bottle green (primary) | `#0E4D3A` |
| Cream (background) | `#F7F1E5` |
| Marigold (accent) | `#E9A13B` |
| Terracotta (secondary accent) | `#C96F4A` |
| Elevated card corner radius | 20 pt |
| Typeface | Plus Jakarta Sans |

Plus Jakarta Sans is a custom font. To use it, download the TTFs, add them to
the Xcode project, and register them in the target's Info.plist under
`UIAppFonts`. Until then the scaffolding falls back to the system font.

## API contract

The client in `Kuthuri/ApiClient.swift` targets the existing `/api/v1`
contract of `apps/api`:

### Public endpoints

- `GET /api/v1/health`
- `POST /api/v1/auth/otp/request` — body `{ "phone": "..." }`
- `POST /api/v1/auth/otp/verify` — body `{ "phone", "code", "name"?, "role"? }`
- `GET /api/v1/listings` — query params `q`, `kind` (`rent`/`sale`),
  `property_type`, `area`, `min_price`, `max_price`, `beds`, `lat`, `lng`,
  `radius_km`, `page`, `per_page`
- `GET /api/v1/listings/{id}`
- `GET /api/v1/listings/{id}/reviews` — list reviews
- `POST /api/v1/listings/{id}/reviews` — create review
- `GET /api/v1/listings/{id}/offers` — list offers
- `POST /api/v1/listings/{id}/offers` — create offer

### Authenticated endpoints

- `POST /api/v1/auth/refresh` — body `{ "refresh_token" }`
- `GET /api/v1/me` — Bearer token
- `GET /api/v1/favorites` — list user favorites
- `POST /api/v1/favorites` — add a favorite
- `DELETE /api/v1/favorites/{listing_id}` — remove a favorite
- `GET /api/v1/notifications` — list notifications with unread count
- `POST /api/v1/notifications/{id}/read` — mark notification read
- `POST /api/v1/notifications/read-all` — mark all read
- `GET /api/v1/conversations` — list conversations
- `POST /api/v1/conversations` — start conversation
- `GET /api/v1/conversations/{id}/messages` — list messages
- `POST /api/v1/conversations/{id}/messages` — send message
- `GET /api/v1/payments` — list user payments
- `POST /api/v1/payments/promotions` — create promotion payment

Error responses have the shape `{ "error": { "code", "message" } }`.

## Configurable API base URL

The base URL defaults to `http://localhost:8080` and can be overridden:

- programmatically: `ApiClient(baseURL: "https://api.example.com")`
- or by editing the `defaultBaseURL` constant in `ApiClient.swift`

Notes for device testing:

- The iOS **simulator** shares the Mac's network, so `localhost:8080` reaches
  an API running on the Mac. A **physical device** cannot reach the Mac's
  localhost — use the Mac's LAN IP (for example
  `http://192.168.1.50:8080`) instead.
- App Transport Security blocks plain HTTP by default. To allow the local
  `http://` development URL, add an App Transport Security exception in the
  target's Info.plist (for example `NSAllowsLocalNetworking` or a specific
  `NSExceptionDomains` entry). Do not ship arbitrary-loads exceptions.

## Opening in Xcode (on macOS)

1. On a Mac with Xcode installed, open Xcode and choose
   **Create New Project > iOS > App**.
2. Product name: `Kuthuri`. Interface: **SwiftUI**. Language: **Swift**.
   Uncheck SwiftData/Core Data and tests if you do not want them.
3. Xcode creates a starter project with a `ContentView.swift`. Delete
   `ContentView.swift` and `KuthuriApp.swift` from the project navigator
   (keep them on disk if you want a backup).
4. In Finder, open `apps/ios/Kuthuri` in this repository. Drag the
   `Kuthuri` **folder** (or select all `.swift` files inside it) into the
   Xcode project navigator, under the `Kuthuri` group. In the dialog, ensure
   **Copy items if needed** is unchecked (the files stay in the repository)
   and the correct target is checked.
5. If you use Plus Jakarta Sans, add the font files and Info.plist entries
   described above.
6. Add the App Transport Security exception for local HTTP if you plan to
   run against `localhost:8080`.
7. Pick a simulator (or your device), set the API base URL if needed, and
   press **Run (⌘R)**.

The app has not been built here; any compile errors are expected to be
resolvable in Xcode but have not been verified.

## Phase 3 screens

The following screens have been added for Phase 3 (payments, notifications,
reviews, offers, favorites, messages):

| Screen | Status | Notes |
| --- | --- | --- |
| FavoritesView | **Added** | Lists saved homes, taps listing for detail |
| MessagesView | **Added** | Lists conversations with listing title and last message; chat view placeholder |
| NotificationsView | **Added** | Lists notifications with read/unread state and mark all read |
| PaymentsView | **Added** | Lists promotion payments with status |
| ReviewsView | **Added** | Shows listing reviews with average rating (embedded in detail) |
| OffersView | **Added** | Lists offers with counter offers and decisions (embedded in detail) |

These screens mirror the design and patterns of the existing home/search/detail
views and use the same API client methods. All models match the wire format
defined in `Models.swift`.

## Navigation structure

When signed in, the app uses a tab-based navigation:

- **Home** — listing feed
- **Search** — filtered listing search
- **Favorites** — saved homes
- **Messages** — conversations and chat
- **Notifications** — notification center

When signed out, only the **Sign in** screen is shown.

## Known limitations

- No build has been produced in this Linux environment.
- Xcode on macOS is required to compile, test, and sign the app.
- The API client includes error handling but requires a real network connection for production use.
- Chat view is a minimal placeholder without message history display or input.
- Reviews/Offers screens are designed to be embedded in `ListingDetailView`; standalone variants can be created if needed.
