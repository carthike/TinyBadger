<div align="center">
  <img src="src-tauri/icons/128x128.png" alt="TinyBadger icon" width="96" height="96" />

  <h1>TinyBadger</h1>

  <p><strong>A fast, local-first, zero-cloud API client built with Tauri 2, Rust, and React.</strong></p>

  <p>
    <a href="https://github.com/carthike/TinyBadger/releases/latest">Download v0.7.0</a> ·
    <a href="#headless-cli-ci--terminal">Headless CLI</a> ·
    <a href="CHANGELOG.md">Changelog</a> ·
    <a href="CONTRIBUTING.md">Contributing</a> ·
    <a href="LICENSE">MIT License</a>
  </p>
</div>

<p align="center">
  <img src="docs/screenshot.png" alt="TinyBadger screenshot" width="920" />
</p>

---

## Why TinyBadger?

- **Native Rust + Tauri 2 performance** — uses `reqwest` with `rustls-tls` (no OpenSSL, no Electron runtime).
- **~40 MB RAM vs. Electron bloat** — live RSS memory badge right in the header so you can see the footprint yourself.
- **Zero cloud, zero accounts, zero telemetry** — no sign-ins, no sync servers, no analytics, ever.
- **Local, Git-friendly JSON storage** — every collection saves as a folder with one sorted pretty-printed `.json` file per request, plus live `git status` badges and `.gitignore` secret protection.

---

## Features (v0.1–v0.7)

- **3-pane HTTP client:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` with **Params**, **Headers**, **Auth** (`Bearer`, `Basic`, `API Key`), and **Body** modes (`None`, `JSON`, `form-data` multipart with text/file fields, `x-www-form-urlencoded`, `Raw` text/XML/HTML).
- **Environments & `{{variable}}` interpolation:** Switch profiles, mask secret tokens, extract response values directly into active environments, and interpolate across URLs, params, headers, auth, bodies, and generated snippets.
- **Imports & "Copy as..." snippets:** Import **Postman v2.1** Collections & Environments (`.json`), auto-import **cURL** pasted straight into the URL bar, and copy resolved requests as **`cURL`**, **JavaScript `fetch`**, **Axios**, **Python `requests`**, **Go `net/http`**, or **Rust `reqwest`**.
- **Declarative Checks & Response Diffing:** Assert on `status`, `latency_ms`, `header`, and `json_path` with zero JS sandbox, and compare the latest run against the previous response inline.
- **Power-user UX:** Multi-tab editing, `Cmd+K` quick-search palette, `Cmd+F` inline response search, per-request SSL verification & timeout controls, Light/Dark/System theme with native window chrome sync, and a skippable first-launch onboarding flow.
- **Lightweight Git awareness:** Read-only branch badge, `M` / `U` / `S` / `D` file status indicators in the sidebar, and a one-click `.gitignore` secret-protection banner in the Environments modal.
- **Headless CLI (`tinybadger run`):** The same binary runs collections headlessly in your terminal or CI pipelines with zero GUI startup.

---

## Download & Install

Grab the latest installers from [GitHub Releases](https://github.com/carthike/TinyBadger/releases/latest):

| Platform | Formats | Notes |
| --- | --- | --- |
| **macOS** | `.dmg` (Apple Silicon `aarch64` & Intel `x86_64`) | Early builds are unsigned; see Gatekeeper note below. |
| **Windows** | `.exe` (NSIS) / `.msi` | Windows 10/11 |
| **Linux** | `.AppImage` / `.deb` / `.rpm` | Built on Ubuntu 22.04 |

> **macOS Gatekeeper note (unsigned early builds):** If macOS says *"TinyBadger is damaged and can't be opened"* after downloading from a browser or Slack, clear the quarantine attribute once after moving it to `/Applications`:
> ```bash
> xattr -cr /Applications/TinyBadger.app
> ```

---

## Headless CLI (CI / Terminal)

The `tinybadger` binary doubles as a headless collection runner reusing the exact same Rust `reqwest` engine, `{{variable}}` interpolation, Auth injection, and declarative **Checks**:

```bash
# List requests inside a Git-friendly collection folder
tinybadger list ./collections/starter

# Run a collection with an environment profile (name or JSON path)
tinybadger run ./collections/starter --env local

# CI mode: stop on first failure and emit structured JSON
tinybadger run ./collections/starter --env ./environments/staging.json --bail --json
```

Exits with code `0` when all requests and checks pass, and `1` if any request or check fails. Launching with no arguments opens the desktop GUI.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl + Enter` | Send request |
| `Cmd/Ctrl + K` | Quick-search collections & history |
| `Cmd/Ctrl + T` | New tab |
| `Cmd/Ctrl + W` | Close active tab |
| `Cmd/Ctrl + F` | Search response body |
| `Cmd/Ctrl + S` | Save request to collection |
| `Cmd/Ctrl + L` | Focus URL input |

---

## Build from Source

Prerequisites: **Node.js (LTS)**, **Rust (stable)**, and platform WebView dependencies (Xcode Command Line Tools on macOS; `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf` on Ubuntu/Debian).

```bash
# Install frontend dependencies
npm install

# Run the desktop app in development mode
npm run tauri dev

# Build release bundles for your OS (.dmg/.app, .exe/.msi, .AppImage/.deb/.rpm)
npm run tauri build
```

macOS release artifacts are written to:
- `src-tauri/target/release/bundle/macos/TinyBadger.app`
- `src-tauri/target/release/bundle/dmg/TinyBadger_0.7.0_<arch>.dmg`

---

## Releasing (GitHub Actions)

Cross-platform installers for **macOS (Apple Silicon & Intel)**, **Linux**, and **Windows** are built automatically by [release.yml](.github/workflows/release.yml):

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.
2. Commit and push the version tag:
   ```bash
   git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
   git commit -m "chore: release vX.Y.Z"
   git tag vX.Y.Z && git push origin main --tags
   ```
3. Review the generated **Draft Release** under GitHub **Releases**, add notes if desired, and click **Publish release**.

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and checks. TinyBadger is open source under the [MIT License](LICENSE).
