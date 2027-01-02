# Kuthuri Android app (Rust options evaluation and fallback plan)

This directory intentionally contains **documentation only** — no Android
project, Gradle files, Kotlin sources, or Rust sources have been created, and
nothing here has been built. The evidence matrix, recommendation, and spike
gates are recorded in [DECISION.md](DECISION.md).

## Goal

A native Android app for Kuthuri that talks to the existing `/api/v1` contract
in `apps/api` (default base URL `http://localhost:8080`, configurable).

## Rust native options evaluated

See [DECISION.md](DECISION.md) for the evidence matrix, recommendation, and
pass/fail gates. The current evidence is:

| Option | Assessment |
| --- | --- |
| **Slint 1.17/1.18** | Stable 1.x with a documented Android backend; pointer-scroll bug reports and no TalkBack support yet keep it at spike-only status. |
| **Dioxus 0.7** | Webview mobile support with an experimental native renderer and 0.x breaking-change risk. |
| **Iced** | No official mobile Android backend in the current evidence; only a fork is available. |
| **Tauri 2** | Stable webview packaging, not a native Rust UI. |

**RustDroid is not an established framework** and is not a candidate.

## Owner decision rule

The owner decides the Android strategy by applying this rule:

> Run the spike below against the criteria. If **any** criterion fails for
> every Rust option, fall back to the Kotlin Jetpack Compose plan below. If a
> Rust option passes all criteria, the owner may approve it; otherwise the
> default is the Kotlin fallback.

## Spike criteria

A time-boxed spike (a small throwaway app, not production code) must demonstrate
all of the following for the candidate Rust option:

1. **Smooth list scroll** — a feed of listings (the `GET /api/v1/listings`
   shape) scrolls at 60 fps on a mid-range Android device.
2. **Maps** — rendering an OpenStreetMap/MapLibre map with a listing
   marker works via platform interop.
3. **Photo upload** — picking a photo from the gallery and uploading it works
   via platform interop.
4. **Push notifications** — FCM push reception works via platform interop.
5. **Keyboard and forms** — text input, keyboard types, and form validation
   behave natively (no webview keyboard quirks).
6. **APK size** — the release APK is acceptably small (target: under ~15 MB).
7. **Build reliability** — a clean CI build from clone to signed APK succeeds
   repeatably without manual steps.
8. **Accessibility** — TalkBack, content descriptions, touch targets, font
   scaling, and keyboard navigation work for every core flow.

## Fallback: lightweight Kotlin Jetpack Compose (not created)

If Rust Android is not good enough against the criteria above, the fallback is
a **lightweight Kotlin Jetpack Compose single-activity app** with minimal
dependencies. This structure is described here only — no such project has been
created or built.

Proposed structure:

```
apps/android/ (fallback, future)
├── settings.gradle.kts
├── build.gradle.kts
├── gradle.properties
└── app/
    ├── build.gradle.kts          # Compose BOM, navigation, minimal deps
    └── src/main/
        ├── AndroidManifest.xml   # single activity, INTERNET permission
        ├── java/app/kuthuri/
        │   ├── MainActivity.kt   # the only activity; Compose content
        │   ├── KuthuriApp.kt     # NavHost: Home, Search, Listing, Login
        │   ├── ui/theme/         # Color.kt, Type.kt, Theme.kt
        │   │                     # bottle green #0E4D3A, cream #F7F1E5,
        │   │                     # marigold #E9A13B, terracotta #C96F4A,
        │   │                     # 20 dp cards, Plus Jakarta Sans
        │   ├── network/ApiClient.kt   # Ktor or OkHttp against /api/v1
        │   ├── network/models/   # Listing, User, OTP requests/responses
        │   └── ui/screens/       # HomeScreen, SearchScreen,
        │                         # ListingScreen, LoginScreen (composables)
        └── res/                  # strings, Plus Jakarta Sans font files
```

Design decisions for the fallback:

- **Single activity** (`MainActivity`) with Compose navigation — no fragments.
- **Minimal dependencies**: Compose BOM, navigation-compose, and one HTTP
  client (Ktor or OkHttp). No DI framework, no heavy annotation processing.
- **Same design tokens as iOS**: bottle green `#0E4D3A`, cream `#F7F1E5`,
  marigold `#E9A13B`, terracotta `#C96F4A`, 20 dp elevated cards, Plus Jakarta
  Sans (bundled as a font resource).
- **Same API contract**: `/api/v1` endpoints with a configurable base URL
  defaulting to `http://localhost:8080` (for emulator use
  `http://10.0.2.2:8080`, which maps to the host machine's localhost).

## Status

- No spike has been run and no Android SDK/Gradle/JDK is available in this VM.
- No Rust or Kotlin Android code exists in this repository.
- The recommendation and detailed gates are in [DECISION.md](DECISION.md).
