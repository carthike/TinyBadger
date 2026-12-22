# TinyBadger

**TinyBadger** (`v0.7.0`) is a lightweight, local-first, open-source HTTP client (Postman alternative) built with **Tauri 2**, **Rust** (`reqwest` + `rustls-tls`, no OpenSSL), **React (TypeScript)**, and **Tailwind CSS**.

## Core Principles

- **Zero cloud bloat:** No accounts, no telemetry, no analytics, no sync servers.
- **Tiny footprint:** Native Rust HTTP execution (`rustls-tls`) + minimal frontend bundle (~95 kB gzipped). Live RSS RAM badge in the header.
- **Git-friendly local storage:** Every collection lives in its own folder under `<storage_dir>/collections/<collection-slug>/` with `_collection.json` and one sorted pretty-printed `<request-slug>.json` file per request. Environments live in `<storage_dir>/environments/`.

## Features (v0.5)

- **HTTP Request Builder:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` with **Params**, **Headers**, **Body** (`None`, `JSON`, `x-www-form-urlencoded`, `form-data` multipart with text/file fields, `Raw` text/XML/HTML), and **Auth** (`None`, `Bearer`, `Basic`, `API Key`).
- **Environments & Interpolation:** Switch profiles, mask secret tokens, and interpolate `{{variables}}` across URLs, params, headers, auth, bodies, and copied cURL commands.
- **Response Viewer:** Color-coded status badges, exact latency (`ms`), size (`KB`), pretty JSON highlighting, **Headers** table, inline `Cmd+F` / `Ctrl+F` search, **Extract to Env**, and actionable network error hints.
- **Imports & Power-User Shortcuts:** Postman v2.1 Collection & Environment `.json` import, Paste-cURL auto-import (URL bar + Import modal), Copy as cURL, and `Cmd+K` / `Ctrl+K` quick-search palette.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd+Enter` / `Ctrl+Enter` | Send request |
| `Cmd+K` / `Ctrl+K` | Quick-search collections & history |
| `Cmd+S` / `Ctrl+S` | Save request to collection |
| `Cmd+L` / `Ctrl+L` | Focus URL input |
| `Cmd+F` / `Ctrl+F` | Find in response body |

## Development

```bash
npm install
npm run tauri dev
```

## Headless CLI (CI / Terminal)

The same `tinybadger` binary doubles as a zero-GUI headless CLI reusing the exact Rust `reqwest` engine, `{{variable}}` interpolation, Auth injection, and declarative **Checks**:

```bash
# Show CLI usage
tinybadger --help

# List requests in a Git-friendly collection folder
tinybadger list ./collections/starter

# Run a collection with an environment profile (name or JSON path)
tinybadger run ./collections/starter --env local

# CI mode: emit structured JSON and stop on the first failure
tinybadger run ./collections/starter --env ./environments/staging.json --bail --json
```

Exits with code `0` when all requests and checks pass, and `1` if any request or assertion fails. When invoked with no arguments, `tinybadger` launches the desktop GUI as usual.

## macOS Release Build (`.dmg` & `.app`)

To build the release macOS application bundle and disk image:

```bash
npm run tauri build
```

Artifacts are generated under:
- `src-tauri/target/release/bundle/macos/TinyBadger.app`
- `src-tauri/target/release/bundle/dmg/TinyBadger_0.7.0_<arch>.dmg`

The resulting `.app` and `.dmg` are ready for local distribution as-is (macOS Gatekeeper may ask users to right-click → **Open** on first launch). To distribute widely without Gatekeeper prompts, sign and notarize later by configuring your Apple Developer ID certificate and setting `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID` before running `npm run tauri build`.

## Releasing (GitHub Actions)

TinyBadger builds installers automatically for **macOS (Apple Silicon & Intel)**, **Linux**, and **Windows** via [release.yml](.github/workflows/release.yml):

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.
2. Commit and push the version tag:
   ```bash
   git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
   git commit -m "chore: release v0.7.0"
   git tag v0.7.0 && git push origin main --tags
   ```
3. Review the generated **Draft Release** under GitHub **Releases**, add notes if desired, and click **Publish release**.
