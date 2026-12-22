# TinyBadger v0.1 — Architecture & Implementation Plan

TinyBadger is a lightweight, local-first, open-source HTTP client (Postman alternative) built with **Tauri 2**, **Rust**, **React (TypeScript)**, and **Tailwind CSS**.

## Core Principles

- **Zero cloud bloat:** No user accounts, telemetry, analytics, or sync servers.
- **Tiny footprint:** Uses `reqwest` with `default-features = false` and `rustls-tls` (no OpenSSL dependency), minimal Tokio features, and a lean frontend with no heavy editor/highlighting libraries.
- **Local & Git-friendly storage:** Collections are saved as individual pretty-printed JSON files under `<storage_dir>/collections/`, and request history is saved to `<storage_dir>/history.json`. Defaults to the OS app data directory and supports selecting a custom local folder.

## File Structure

```text
tinybadger/
├── PLAN.md
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── src/
│   ├── main.tsx                     # React entrypoint
│   ├── index.css                    # Tailwind CSS v4 + dark theme tokens
│   ├── types.ts                     # Shared TypeScript interfaces matching Rust structs
│   ├── api.ts                       # Typed Tauri `invoke` wrappers
│   ├── utils/
│   │   ├── http.ts                  # URL/query-param sync, formatting, status/method styles
│   │   └── jsonHighlight.tsx        # Zero-dependency safe JSX JSON syntax highlighter
│   ├── components/
│   │   ├── Header.tsx               # TinyBadger brand bar, storage folder picker, shortcuts
│   │   ├── Sidebar.tsx              # Collections & recent History navigation
│   │   ├── KeyValueEditor.tsx       # Reusable Params / Headers table editor
│   │   ├── RequestBuilder.tsx       # Method, URL, Send (Cmd/Ctrl+Enter), Params/Headers/Body tabs
│   │   └── ResponseViewer.tsx       # Status badge, latency (ms), size (KB), Pretty JSON & Headers
│   └── App.tsx                      # 3-pane layout, state orchestration, keyboard shortcuts
└── src-tauri/
    ├── Cargo.toml                   # Minimal Rust crate configuration
    ├── build.rs                     # Tauri build script
    ├── tauri.conf.json              # Tauri 2 window/app configuration
    ├── capabilities/
    │   └── default.json             # Minimal Tauri 2 capability permissions (core + dialog)
    ├── icons/                       # Minimal app icon assets for bundling/checks
    └── src/
        ├── main.rs                  # Binary entrypoint
        ├── lib.rs                   # Tauri builder, plugin setup, command registration
        ├── http.rs                  # `send_http_request` using reqwest + rustls-tls
        └── storage.rs               # Local JSON persistence & folder selection commands
```

## Dependencies

### Rust (`src-tauri/Cargo.toml`)
- `tauri = "2"` — Desktop shell and IPC runtime
- `tauri-plugin-dialog = "2"` — Native OS folder picker for Git-friendly storage directory
- `reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "charset", "http2"] }` — Async HTTP client without OpenSSL
- `tokio = { version = "1", features = ["rt-multi-thread", "macros", "time"] }` — Async runtime (used for request execution & timeouts)
- `serde = { version = "1", features = ["derive"] }` — Serialization/deserialization
- `serde_json = "1"` — Pretty-printed JSON storage & body formatting
- `url = "2"` — Strict URL validation before dispatching requests
- `tauri-build = "2"` (build dependency)

### Frontend (`package.json`)
- **Runtime:**
  - `react` & `react-dom`
  - `@tauri-apps/api` — IPC `invoke` bridge
  - `@tauri-apps/plugin-dialog` — Native folder selection dialog
  - `lucide-react` — Lightweight tree-shakeable icons
- **Dev:**
  - `typescript`, `@types/react`, `@types/react-dom`
  - `vite`, `@vitejs/plugin-react`
  - `tailwindcss`, `@tailwindcss/vite`
  - `@tauri-apps/cli`

## IPC Command Contract

### HTTP Execution (`src-tauri/src/http.rs`)
- `send_http_request(req: HttpRequestPayload) -> Result<HttpResponsePayload, String>`
  - Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`
  - Default timeout: `30s` (configurable per request via `timeout_ms`)
  - Uses `std::time::Instant` to measure exact elapsed latency in milliseconds (`latency_ms`)
  - Captures exact raw response body length in bytes (`size_bytes`)
  - Gracefully returns descriptive error strings for invalid URLs, unsupported methods, invalid header names/values, timeouts, and network errors (no panics)

### Local Persistence (`src-tauri/src/storage.rs`)
- `get_storage_dir(app: AppHandle) -> Result<String, String>`
- `set_storage_dir(app: AppHandle, path: String) -> Result<String, String>`
- `load_collections(app: AppHandle) -> Result<Vec<Collection>, String>`
- `save_collection(app: AppHandle, collection: Collection) -> Result<String, String>`
- `delete_collection(app: AppHandle, id: String) -> Result<(), String>`
- `load_history(app: AppHandle) -> Result<Vec<HistoryEntry>, String>`
- `save_history(app: AppHandle, entries: Vec<HistoryEntry>) -> Result<String, String>`

## Out of Scope for v0.1
GraphQL, WebSockets, OAuth flows, environment variables, team sync, telemetry, and auto-updaters.
