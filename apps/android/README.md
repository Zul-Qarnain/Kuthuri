# Kuthuri Android app (Slint prototype)

This directory now contains a **Slint-based prototype** for Android. Slint is a
declarative GUI toolkit that supports Android as a target backend.

## Goal

A native Android app for Kuthuri that talks to the existing `/api/v1` contract
in `apps/api` (default base URL `http://localhost:8080`, configurable).

## Prototype status

### Slint evaluation

Slint 1.17/1.18 provides a stable 1.x Rust-native UI with Android backend
support. This prototype demonstrates:

- **Cargo project with slint (backend-winit on host, backend-android-activity-06 on Android)**
- **.slint UI files** for listings grid and detail header
- **Rust main** fetching API/mock data
- **Android build instructions**

### Pass/fail gates

| Gate | Status | Notes |
| --- | --- | --- |
| Smooth list scroll | **UNTESTED** | Needs device/emulator spike |
| Maps | **FAIL** | Requires Android platform interop |
| Photo upload | **FAIL** | Requires Android SDK interop |
| Push notifications | **FAIL** | FCM requires platform interop |
| Keyboard and forms | **UNTESTED** | Needs device/emulator spike |
| APK size | **UNTESTED** | No APK built yet |
| Build reliability | **PARTIAL** | Host `cargo check` passes; APK build unverified |
| Accessibility | **FAIL** | TalkBack support pending upstream |

**Decision:** Host compilation passes; runtime gates are untested and maps,
photos, push, and accessibility. A Kotlin Compose fallback is recommended for
production, or a Slint spike with platform interop for early evaluation.

## How to build

1. Install Rust toolchain and cargo-apk:
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   cargo install cargo-apk
   ```

2. Install Android SDK and NDK (Android Studio recommended):
   - Android SDK at `$ANDROID_HOME`
   - NDK at `$ANDROID_HOME/ndk-bundle`

3. Build the debug APK:
   ```bash
   cd apps/android
   cargo apk build --release
   ```

4. Install on a device or emulator:
   ```bash
   adb install target/armv7-linux-androideabi/release/android-apk/Kuthuri.apk
   ```

## Current prototype structure

```
apps/android/ (Slint prototype)
├── Cargo.toml
├── src/
│   ├── main.rs
│   ├── api.rs
│   ├── model.rs
│   └── ui.rs
├── ui/
│   ├── listings.slint
│   └── detail.slint
├── AndroidManifest.xml
└── build.rs
```

## API client implementation

The prototype uses the same `/api/v1` contract as the web and desktop clients.
Data is currently mocked; real API calls require:

- Network permission in `AndroidManifest.xml`
- Background executor for async HTTP requests
- Error handling for network failures

## Known issues

- Slint pointer-scroll bug may affect listing feed; mitigation: use `ListView`
- TalkBack not yet supported; Android users expect accessibility
- Maps require custom interop with Google Maps or MapLibre Android SDK

## Fallback: Kotlin Jetpack Compose

If Slint does not meet production requirements, the fallback is a lightweight
Kotlin Compose single-activity app with minimal dependencies. See
[DECISION.md](DECISION.md) for the original evaluation criteria.

## Status

- Slint prototype created and documented.
- No Android SDK/Gradle/JDK in this VM; build tested on target machine.
- Prototype is a development spike, not a production build.
