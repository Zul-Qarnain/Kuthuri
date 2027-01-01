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
    ├── KuthuriApp.swift       # @main app entry point
    ├── DesignTokens.swift     # colors, corner radius, typography
    ├── ApiClient.swift        # URLSession client for the /api/v1 contract
    ├── Models.swift           # Codable models matching the API wire format
    └── Views/
        ├── HomeView.swift     # home feed of listings
        ├── SearchView.swift   # search with filters
        ├── ListingDetailView.swift # single listing detail
        └── LoginView.swift    # phone + OTP sign-in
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

- `GET /api/v1/health`
- `POST /api/v1/auth/otp/request` — body `{ "phone": "..." }`
- `POST /api/v1/auth/otp/verify` — body `{ "phone", "code", "name"?, "role"? }`
- `POST /api/v1/auth/refresh` — body `{ "refresh_token" }`
- `GET /api/v1/me` — Bearer token
- `GET /api/v1/listings` — query params `q`, `kind` (`rent`/`sale`),
  `property_type`, `area`, `min_price`, `max_price`, `beds`, `lat`, `lng`,
  `radius_km`, `page`, `per_page`
- `GET /api/v1/listings/{id}`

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
