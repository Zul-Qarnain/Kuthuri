# Kuthuri desktop (GPUI)

Standalone Rust/GPUI native desktop scaffold for Windows, Linux, and macOS. It is separate from the SvelteKit web app and the TypeScript API; the API contract and design tokens are shared by convention, not by a webview.

## Status and scope

This is a source scaffold, not a finished native product. It includes a window, header, hero, keyboard-focused live search, a three-column listing grid, and a listing detail view. List and detail requests run asynchronously with loading, error, retry, empty, and labelled demo-fallback states. Maps, photo upload, push notifications, and native packaging are not implemented yet.

GPUI is pre-1.0 software. Both `gpui` and `gpui_platform` are pinned to **`=0.3.0`**, the latest and only 0.3.x release found on crates.io when this scaffold was written (2027-01-01). GPUI 0.3.0 uses Rust edition 2024 and does not declare an MSRV; its documentation says to track latest stable Rust. Expect API and dependency changes between pre-1.0 releases, so upgrade both crates together and treat upgrades as breaking-change reviews.

## Run locally

```bash
cd apps/desktop-gpui
cargo run
```

The API client reads `PUBLIC_API_URL` and defaults to `http://127.0.0.1:8080`:

```bash
PUBLIC_API_URL=http://127.0.0.1:8080 cargo run
```

It requests `GET $PUBLIC_API_URL/api/v1/listings?per_page=12` and `GET $PUBLIC_API_URL/api/v1/listings/{id}`. Requests use a two-second timeout on GPUI's background executor. If a request or JSON decoding fails, the screen shows an error and retry action; representative seed listings are shown only as an explicitly labelled fallback so the shell remains usable.

Check the crate independently of the web/API workspace:

```bash
cargo check --manifest-path apps/desktop-gpui/Cargo.toml
```

## Linux native dependencies

Official GPUI Linux guidance requires a graphics adapter and the development packages for the selected backend. On Debian/Ubuntu, the baseline package set is:

```bash
sudo apt install build-essential pkg-config libfontconfig-dev libwayland-dev \
  libxkbcommon-dev libxcb1-dev libxkbcommon-x11-dev libvulkan1
```

A Vulkan or OpenGL adapter is required at runtime. Enable at least one backend; this crate enables both `gpui_platform/wayland` and `gpui_platform/x11`. See the [official Linux documentation](https://gpui.rs/docs/platforms/linux/) for Fedora/Arch package names and runtime notes.

In the current Linux environment, `pkg-config` reports Wayland, X11, xkbcommon, fontconfig, and FreeType present. Vulkan pkg-config metadata and `/usr/include/vulkan/vulkan.h` are missing. `cargo check` passes with the existing toolchain and no warnings. This verifies Rust typechecking only; the window was not launched, and Vulkan/OpenGL runtime availability still needs a native machine check.

For CI, install the native packages before `cargo check`. The GPUI job is intentionally non-blocking while GPUI is pre-1.0 and native dependencies vary by runner image.

## Design tokens

| Token | Value |
| --- | --- |
| Bottle green | `#0E4D3A` |
| Cream | `#F7F1E5` |
| Marigold | `#E9A13B` |
| Terracotta | `#C96F4A` |
| Elevated card radius | `20px` |
| Font | `Plus Jakarta Sans` |

The values live in `src/tokens.rs`; the web tokens live in `apps/web/src/app.css`, and the iOS scaffold has its own token module. Keep the values synchronized until a shared generated-token artifact is introduced.

## Sources

- [GPUI repository](https://github.com/zed-industries/gpui)
- [GPUI installation](https://gpui.rs/docs/installation/)
- [GPUI Linux platform](https://gpui.rs/docs/platforms/linux/)
- [crates.io GPUI versions](https://crates.io/crates/gpui/versions)
