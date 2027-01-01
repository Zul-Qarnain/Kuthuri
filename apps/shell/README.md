# Kuthuri shell (Tauri 2)

Desktop (and eventual mobile) shell for the Kuthuri web app. Wraps the **static** build of
`apps/web` — no Rust application logic yet, just the webview.

## Prerequisites

- Rust toolchain (https://rustup.rs)
- Tauri CLI, either:
  - `cargo install tauri-cli --version "^2"`, or
  - `npm install` in this directory (provides `@tauri-apps/cli`)
- System dependencies for Tauri on your platform (see https://tauri.app/start/prerequisites/)
- Node.js + npm for the web app

## Develop

```bash
# terminal 1 is started automatically by tauri dev (beforeDevCommand)
npm run tauri dev          # or: npx tauri dev
```

This runs `npm --prefix ../web run dev` (Vite on http://localhost:5173) and opens the
Kuthuri window pointing at the dev server.

## Build

```bash
npm run tauri build        # or: npx tauri build
```

`beforeBuildCommand` runs `ADAPTER=static npm --prefix ../web run build`, which produces the
SPA static build in `apps/web/build` (with the `index.html` fallback) that the shell loads via
`build.frontendDist`.

> Windows note: `ADAPTER=static npm ...` is POSIX env-var syntax. On Windows use
> `cross-env ADAPTER=static npm --prefix ../web run build` (install `cross-env`) or set the
> `ADAPTER=static` environment variable in your shell before running the build.

## Icons

`src-tauri/icons/` contains a minimal PNG set (32x32, 128x128, 128x128@2x, 512 icon.png) generated
from the arch mark by `scripts/generate_icons.py` (requires Pillow: `pip install pillow`).

No `.ico`/`.icns` are included. To regenerate the full platform icon set (Windows `.ico`,
macOS `.icns`, Linux icons), run:

```bash
cargo tauri icon path/to/source.png
```

## Mobile (NOT yet set up)

The following init commands have **not** been run and no mobile builds exist:

```bash
cargo tauri android init
cargo tauri ios init
```

## Workspace exclusion (for the repo coordinator)

`src-tauri/Cargo.toml` contains an empty `[workspace]` table so this package is excluded from
any enclosing Cargo workspace. If the repo root has a Cargo workspace, make sure it **excludes**
`apps/shell/src-tauri` (e.g. `exclude = ["apps/shell/src-tauri"]` in the root `Cargo.toml`),
otherwise root workspace builds will try to compile the shell.

## Known gaps / TODO

- **CSP**: intentionally permissive for the MVP (`script-src 'unsafe-inline'` is required by the
  SvelteKit bootstrap). Tighten before release.
- **API base URL**: the web app calls `/api/v1` relatively. Inside the Tauri webview there is no
  Vite proxy, so those requests hit the app origin and the app falls back to bundled demo data.
  TODO: make the API base URL configurable (e.g. `http://localhost:8080`) for the shell build.
- No Tauri plugins (deep links, notifications, storage) wired up yet.
- `cargo build` has not been run in this environment (no Rust toolchain guarantee); the
  scaffold is validated by config parsing only.
