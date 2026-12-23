# Contributing to TinyBadger

Thanks for your interest in contributing to **TinyBadger**! TinyBadger is built around three strict principles:

- **Zero cloud bloat:** No user accounts, telemetry, analytics, or sync servers.
- **Tiny footprint:** Keep Rust dependencies minimal (`rustls-tls`, no OpenSSL) and avoid heavy frontend packages.
- **Local & Git-friendly storage:** All collections and environments stay clean, diffable JSON files on disk.

## Local Development Setup

### Prerequisites
- **Node.js** (LTS) and `npm`
- **Rust** (stable toolchain via `rustup`)
- Platform dependencies:
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Ubuntu/Debian:** `sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`
  - **Windows:** Microsoft Edge WebView2 + Visual Studio C++ Build Tools

### Run Locally
```bash
npm install
npm run tauri dev
```

## Checks Before Opening a PR

Make sure both the frontend build and Rust backend check pass cleanly:

```bash
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
```

If your changes touch the headless CLI, verify it exits cleanly without launching the GUI:

```bash
cargo run --manifest-path src-tauri/Cargo.toml -- --help
```

## Pull Request Guidelines

- Keep PRs focused, small, and easy to review.
- Avoid adding new crates or npm packages unless strictly necessary.
- Match existing formatting and TypeScript strictness (`tsc --noEmit`).
- Use concise commit messages (e.g., `feat:`, `fix:`, `docs:`, `ci:`).

Found a bug or have a lean feature idea? Open an issue on [GitHub](https://github.com/carthike/TinyBadger/issues).
