# Android implementation decision

**Status:** Slint prototype present; host `cargo check` passes (2027-01-02). No APK built, no Android SDK/emulator in this VM, runtime spike not run.

## Environment verified in this VM

The following tools and environment variables are absent:

- `ANDROID_HOME` and `ANDROID_SDK_ROOT`
- `adb`, `sdkmanager`, and `avdmanager`
- `gradle` and `java`

No Android SDK or emulator is available here. Host-target Rust code compiles (`cargo check` pass); no APK was produced and no runtime spike was run.

## Check results

### `cargo check`

Host `cargo check` passes with slint backend-winit/renderer-software; Android target uses backend-android-activity-06 (unverified without SDK).

### Android build verification

No Android build verification is possible without the Android SDK and toolchain.

## Decision matrix

The framework evidence below is the current input for the owner's Rust-first evaluation. "Not established" means this repository has no passing spike evidence; it is not a claim that a feature can never be integrated.

| Option | Android UI and maturity evidence | Scroll, maps, photos, push, and forms | Accessibility | Size and build reliability | Decision |
| --- | --- | --- | --- | --- | --- |
| **Slint 1.17/1.18** | Stable 1.x declarative UI with a documented Android backend. | Native UI is a plausible fit, but maps, gallery upload, FCM, and form interop still need a spike. Pointer-scroll bug reports are relevant to the listing feed. | No TalkBack support yet in the supplied evidence; this is a release blocker until accessibility is implemented and tested. | No local APK or clean CI build evidence. | Best Rust-native candidate for a time-boxed spike, not yet approved for production. |
| **Dioxus 0.7** | Mobile Android support is webview-based; the native renderer is experimental. Version 0.x has breaking changes. | Webview keyboard, map, photo, and push behavior depends on platform/WebView integration rather than a native renderer. | Accessibility depends on the webview and custom accessibility work; no TalkBack evidence. | No local APK or clean CI build evidence; 0.x upgrades may require code changes. | Do not choose for the first native release unless the owner explicitly accepts a webview and experimental renderer risk. |
| **Iced** | No official mobile Android backend in the supplied evidence; only a fork is available. | No official mobile path means maps, photos, push, keyboard, and forms cannot be assumed. | No official mobile accessibility evidence. | Fork maintenance and build reliability are additional risks. | Reject for this phase; do not build on an unofficial fork without a separate owner decision. |
| **Tauri 2** | Stable Android/webview packaging, but the UI is web technology rather than native Rust UI. | WebView maps, photo picker, push, and forms are possible through platform plugins, but they are not native UI. | WebView accessibility and TalkBack behavior need explicit testing. | Stable packaging is a positive, but no Android build or size measurement exists here. | Acceptable only as a webview distribution option, not as evidence for the native Rust UI goal. |
| **Kotlin Jetpack Compose** | Established native Android UI toolkit; fallback structure is documented in `README.md`. | Native lists, maps through platform libraries, photo picker, FCM, and forms can use Android APIs directly. | Compose semantics and TalkBack can be designed and tested explicitly. | Minimal single-activity dependencies are preferred; size and CI still need measurement. | Recommended fallback for the first production release. |

**RustDroid is not an established Android framework** and is not a candidate.

## Recommendation

Use a **lightweight Kotlin Jetpack Compose single-activity app with minimal dependencies** for the first production Android release unless a Rust candidate passes every gate below. Slint 1.18 is the only Rust-native option worth a time-boxed spike under the current evidence; its pointer-scroll reports and missing TalkBack support prevent an unconditional Rust recommendation.

If the owner requires Rust-first delivery, run the Slint spike before making a framework commitment. Dioxus, Iced, and Tauri should not be substituted for that spike without recording a new decision.

## Spike plan and pass/fail gates

A spike is a throwaway app against the existing `/api/v1` contract. It must produce reproducible measurements, not just a window or emulator screenshot.

1. **Toolchain and clean build**
   - Install a supported JDK, Android SDK, Gradle wrapper, and emulator or physical device outside this VM.
   - Build a debug APK from a clean checkout twice.
   - **Pass:** both builds succeed without manual machine state. **Fail:** any missing or undocumented setup step.

2. **Listing list and scroll**
   - Render a realistic listing feed from `GET /api/v1/listings`, including images, prices, and area text.
   - Measure scrolling on a mid-range Android device.
   - **Pass:** smooth 60 fps scrolling with no sustained dropped-frame pattern and no pointer-scroll trap. **Fail:** jank, trapped scrolling, or inability to reproduce the feed.

3. **Maps**
   - Show OpenStreetMap/MapLibre tiles and a listing marker through the chosen Android integration, with attribution and a fallback when tiles fail.
   - **Pass:** map, marker, attribution, and fallback all work on-device. **Fail:** any required part is missing or requires an unapproved API key/service.

4. **Photo selection and upload**
   - Pick a gallery image, validate type and size, and upload through the API's local or presigned upload flow.
   - **Pass:** gallery result, validation, upload, and error handling work. **Fail:** a webview-only workaround or unhandled permission/error case remains.

5. **Push notifications**
   - Register for FCM and receive foreground and background messages with notification permission handling.
   - **Pass:** registration and both message states work on-device. **Fail:** push is only mocked or requires undocumented manual steps.

6. **Keyboard and forms**
   - Exercise OTP, phone normalization, listing forms, validation messages, keyboard types, and back navigation.
   - **Pass:** native keyboard/form behavior and validation work without WebView quirks. **Fail:** input is lost, keyboard behavior is wrong, or validation is bypassed.

7. **APK size and startup**
   - Measure a release APK and cold startup on the target device.
   - **Pass:** release APK is acceptably small (the current planning target is under approximately 15 MB) and startup is usable. **Fail:** size or startup exceeds the agreed budget without an owner-approved exception.

8. **Build reliability**
   - Run clean debug and release CI builds, including signing configuration supplied through secret environment variables.
   - **Pass:** repeated clean builds succeed and secrets are not committed. **Fail:** any manual or non-reproducible step remains.

9. **Accessibility**
   - Test TalkBack, content descriptions, touch-target sizes, font scaling, and keyboard navigation.
   - **Pass:** all core flows are usable with TalkBack and accessibility settings. **Fail:** TalkBack is unsupported or any core flow cannot be completed. Slint currently fails this gate until support and tests exist.

A candidate is approved only when **all nine gates pass**. If any release-critical gate fails for every Rust option, use the Kotlin Compose fallback.

## Fallback structure

The future Kotlin fallback remains a single `MainActivity` with Compose navigation, a minimal HTTP client, and the shared Kuthuri design tokens. No fallback source files have been created in this phase. See `README.md` for the proposed directory structure and emulator API hostname notes.