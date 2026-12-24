# Changelog

All notable changes to **TinyBadger** are documented in this file.

## [v0.7.1] - 2026-12-24

### Added
- **AppImage update metadata & `.zsync` delta updates** (`scripts/repack-appimage.sh`, `.github/workflows/release.yml`): Linux x86_64 AppImages are now repackaged with `X-AppImage-*` desktop entry fields (version read dynamically from `tauri.conf.json`), embedded `gh-releases-zsync` update info via `appimagetool -n -u`, and a companion `.AppImage.zsync` release artifact for `AppImageUpdate` / `AppManager` (#1).

## [v0.7.0] - 2026-12-22

### Added
- **Lightweight Git awareness** (`src-tauri/src/git.rs`) powered by the system `git` binary with no `libgit2` dependency.
- Read-only **branch badge**, changed-file count, refresh control, and subtle `M` / `U` / `S` / `D` status indicators in the Collections sidebar.
- One-click **Protect Secrets** `.gitignore` safety banner in the Environments modal when masked/secret variables exist inside a Git repository without ignore rules.
- **Light / Dark / System** theme toggle with semantic CSS tokens, flash-free startup, and native macOS window chrome sync (`getCurrentWindow().setTheme`).
- Skippable 3-step **first-launch Onboarding** modal with live theme selection, storage folder picker, Postman import shortcut, and keyboard cheat-sheet (replayable via `?` in the header).
- Custom geometric **TinyBadger** app icon across macOS/Windows/Linux bundles, header, onboarding, and favicon.
- Cross-platform **GitHub Actions** CI and Release workflows (macOS Apple Silicon & Intel, Ubuntu 22.04, Windows).

## [v0.6.1] - 2026-12-22

### Added
- **Headless CLI** (`tinybadger list`, `tinybadger run --env --bail --json`, `--help`, `--version`) reusing the shared Rust `reqwest` engine, `{{variable}}` interpolation, Auth injection, and declarative Checks with zero GUI startup and zero new dependencies.

## [v0.6.0] - 2026-12-22

### Added
- **"Copy as..."** snippet generator dropdown (`cURL`, JavaScript `fetch`, `Axios`, Python `requests`, Go `net/http`, Rust `reqwest`).
- Declarative **Checks** tab (`status`, `latency_ms`, `header`, `json_path`) with pass/fail summary badge and expandable breakdown — no JS sandbox required.
- In-memory **Diff vs. Previous** inline line-by-line response comparison.
- **Multiple tabs** (`Cmd/Ctrl+T`, `Cmd/Ctrl+W`) with unsaved-change indicators.
- Per-request **SSL Verification** toggle (`danger_accept_invalid_certs`) and custom **Timeout** slider (`5s`–`120s`).

## [v0.5.0] - 2026-12-22

### Added
- Practical request **Body** modes: `None`, `JSON`, `x-www-form-urlencoded`, `form-data` (multipart text & native file picker via `reqwest::multipart::Form`), and `Raw` (`text/plain`, `application/xml`, `text/html`).
- Inline **`Cmd+F` / `Ctrl+F` response search** with highlighted matches, count indicator, Prev/Next navigation, and auto-scroll.
- Actionable **error hints** for DNS failures, connection refused, TLS/SSL errors, timeouts, invalid URLs, and unresolved variables.
- macOS `.dmg` and `.app` release bundle configuration and `icon.icns`.

## [v0.4.0] - 2026-12-22

### Added
- **Postman v2.1** Collection and Environment `.json` import (file picker or paste raw JSON) preserving nested folders, params, headers, raw body, and Auth settings.
- **Paste-cURL auto-import** in the URL bar and Import modal (`-X`, `-H`, `-d`/`--data-raw`, `-u`, `-I`, query params).
- **Git-friendly folder-per-collection storage** (`collections/<collection-slug>/_collection.json` + one deterministically sorted `<request-slug>.json` per request), keeping backwards compatibility with legacy v0.1–v0.3 single-file collections.

## [v0.3.0] - 2026-12-22

### Added
- Local **Environments** profiles (`<storage_dir>/environments/*.json`) with switcher dropdown, management modal, and secret value masking.
- **`{{variable}}` interpolation** across URL, query params, headers, auth, body, and Copy cURL, with unresolved variable warnings.
- **Auth** tab supporting `None`, `Bearer Token`, `Basic Auth`, and `API Key` (`Header` or `Query Param`).
- **Response Quick-Extract** to save JSON dot-paths or response headers straight into the active environment.

## [v0.2.0] - 2026-12-22

### Added
- Seamless dark **macOS Overlay title bar** with drag region clearing native traffic lights.
- Live **`~XX MB RAM`** RSS badge powered by zero-dependency macOS `task_info` / Linux `/proc/self/statm`.
- **`Cmd+K` / `Ctrl+K`** fuzzy quick-search command palette across Collections and History.
- One-click **Copy as cURL** button.

## [v0.1.0] - 2026-12-22

### Added
- Initial **Tauri 2 + Rust (`reqwest` with `rustls-tls`) + React (TypeScript) + Tailwind CSS** scaffold.
- 3-pane dark-mode-first HTTP client (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`) with latency (`ms`), payload size (`KB`), pretty JSON viewer, and Headers table.
- Local JSON persistence (`collections`, `history`) in a user-selectable folder with a pre-loaded `GET https://httpbin.org/anything` starter request.
