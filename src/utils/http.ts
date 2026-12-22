import type {
  AuthConfig,
  BodyMode,
  Collection,
  Environment,
  EnvVariable,
  FormDataEntry,
  HttpMethod,
  HttpResponsePayload,
  KeyValuePair,
  RawContentType,
  RequestDraft,
} from "../types";

export function createEmptyFormDataEntry(): FormDataEntry {
  return { key: "", value: "", enabled: true, entry_type: "text" };
}

export function inferBodyMode(
  bodyMode: BodyMode | undefined,
  body: string,
): BodyMode {
  if (
    bodyMode === "none" ||
    bodyMode === "json" ||
    bodyMode === "urlencoded" ||
    bodyMode === "form_data" ||
    bodyMode === "raw"
  ) {
    return bodyMode;
  }
  return body.trim().length > 0 ? "json" : "none";
}

export function normalizeRawContentType(
  value?: RawContentType | string,
): RawContentType {
  if (value === "application/xml" || value === "text/html") {
    return value;
  }
  return "text/plain";
}

export function createEmptyPair(): KeyValuePair {
  return { key: "", value: "", enabled: true };
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export const SAMPLE_REQUEST_URL = "https://httpbin.org/anything";

export function createEmptyEnvVariable(): EnvVariable {
  return { key: "", value: "", enabled: true, secret: false };
}

export function createDefaultEnvironment(): Environment {
  return {
    id: "local",
    name: "Local",
    updated_at: Date.now(),
    variables: [
      {
        key: "base_url",
        value: "https://httpbin.org",
        enabled: true,
        secret: false,
      },
    ],
  };
}

export function createDefaultCollection(): Collection {
  return {
    id: "starter",
    name: "Starter",
    updated_at: Date.now(),
    requests: [
      {
        id: "sample-httpbin-anything",
        name: "Echo Request",
        method: "GET",
        url: "{{base_url}}/anything",
        params: [],
        headers: [{ key: "Accept", value: "application/json", enabled: true }],
        body: "",
        auth: { type: "none" },
      },
    ],
  };
}

export function normalizeAuth(auth?: AuthConfig): AuthConfig {
  if (!auth) return { type: "none" };
  switch (auth.type) {
    case "bearer":
      return { type: "bearer", token: auth.token ?? "" };
    case "basic":
      return {
        type: "basic",
        username: auth.username ?? "",
        password: auth.password ?? "",
      };
    case "api_key":
      return {
        type: "api_key",
        key: auth.key ?? "",
        value: auth.value ?? "",
        add_to: auth.add_to === "query" ? "query" : "header",
      };
    default:
      return { type: "none" };
  }
}

export function methodTextColor(method: HttpMethod | string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "text-emerald-600 dark:text-emerald-400";
    case "POST":
      return "text-amber-600 dark:text-amber-400";
    case "PUT":
      return "text-sky-600 dark:text-sky-400";
    case "PATCH":
      return "text-violet-600 dark:text-violet-400";
    case "DELETE":
      return "text-rose-600 dark:text-rose-400";
    case "HEAD":
      return "text-cyan-600 dark:text-cyan-400";
    case "OPTIONS":
      return "text-zinc-600 dark:text-zinc-300";
    default:
      return "text-zinc-500 dark:text-zinc-400";
  }
}

export function statusBadgeClasses(status: number): string {
  if (status >= 200 && status < 300) {
    return "bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300 dark:border-emerald-500/30";
  }
  if (status >= 300 && status < 400) {
    return "bg-sky-500/15 text-sky-700 border-sky-500/35 dark:text-sky-300 dark:border-sky-500/30";
  }
  if (status >= 400 && status < 500) {
    return "bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300 dark:border-amber-500/30";
  }
  if (status >= 500) {
    return "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300 dark:border-rose-500/30";
  }
  return "bg-zinc-500/15 text-zinc-700 border-zinc-500/30 dark:text-zinc-300";
}

export function formatKb(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 10) {
    return `${kb.toFixed(2)} KB`;
  }
  if (kb < 100) {
    return `${kb.toFixed(1)} KB`;
  }
  return `${Math.round(kb)} KB`;
}

export function formatLatency(ms: number): string {
  return `${ms} ms`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return "now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function extractShortUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.host}${path}${parsed.search}`;
  } catch {
    return rawUrl || "Untitled";
  }
}

export function getFolderBasename(fullPath: string): string {
  const normalized = fullPath.replace(/[\\/]+$/, "");
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || fullPath;
}

export function slugifyFilename(raw: string, fallback = "item"): string {
  let slug = "";
  let prevDash = false;
  for (const ch of raw.trim()) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      slug += ch.toLowerCase();
      prevDash = false;
    } else if (!prevDash && slug.length > 0) {
      slug += "-";
      prevDash = true;
    }
    if (slug.length >= 48) break;
  }
  const cleaned = slug.replace(/^-+|-+$/g, "");
  return cleaned || fallback.toLowerCase().replace(/[^a-z0-9_-]/g, "-") || "item";
}

export function parseParamsFromUrl(rawUrl: string): KeyValuePair[] {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex === -1) return [];
  const hashIndex = rawUrl.indexOf("#", qIndex);
  const query =
    hashIndex === -1
      ? rawUrl.slice(qIndex + 1)
      : rawUrl.slice(qIndex + 1, hashIndex);
  if (!query) return [];
  const sp = new URLSearchParams(query);
  const result: KeyValuePair[] = [];
  sp.forEach((value, key) => {
    result.push({ key, value, enabled: true });
  });
  return result;
}

export function syncParamsIntoUrl(
  rawUrl: string,
  params: KeyValuePair[],
): string {
  const hashIndex = rawUrl.indexOf("#");
  const hash = hashIndex === -1 ? "" : rawUrl.slice(hashIndex);
  const withoutHash = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const qIndex = withoutHash.indexOf("?");
  const base = qIndex === -1 ? withoutHash : withoutHash.slice(0, qIndex);

  const sp = new URLSearchParams();
  for (const item of params) {
    if (item.enabled && item.key.trim() !== "") {
      sp.append(item.key.trim(), item.value);
    }
  }
  // Keep {{var}} interpolation tokens unencoded when syncing params into URL
  const qs = sp.toString().replace(/%7B%7B(.*?)%7D%7D/gi, "{{$1}}");
  return qs ? `${base}?${qs}${hash}` : `${base}${hash}`;
}

export function tryFormatJson(raw: string): {
  formatted: string;
  isJson: boolean;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { formatted: "", isJson: false, error: null };
  }
  try {
    const parsed = JSON.parse(trimmed);
    return {
      formatted: JSON.stringify(parsed, null, 2),
      isJson: true,
      error: null,
    };
  } catch (err) {
    return {
      formatted: raw,
      isJson: false,
      error: err instanceof Error ? err.message : "Invalid JSON",
    };
  }
}

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /mac/i.test(navigator.platform || navigator.userAgent);
}

function shellEscape(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

const TEMPLATE_VAR_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function buildEnvMap(env: Environment | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!env) return map;
  for (const variable of env.variables) {
    const key = variable.key.trim();
    if (variable.enabled && key !== "") {
      map.set(key, variable.value);
    }
  }
  return map;
}

export function interpolateTemplate(
  input: string,
  envMap: Map<string, string>,
  unresolved?: Set<string>,
): string {
  if (!input.includes("{{")) return input;
  return input.replace(TEMPLATE_VAR_RE, (fullMatch, name: string) => {
    if (envMap.has(name)) {
      return envMap.get(name) ?? "";
    }
    unresolved?.add(name);
    return fullMatch;
  });
}

function encodeUtf8Base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function appendQueryParam(rawUrl: string, key: string, value: string): string {
  const hashIndex = rawUrl.indexOf("#");
  const hash = hashIndex === -1 ? "" : rawUrl.slice(hashIndex);
  const withoutHash = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const qIndex = withoutHash.indexOf("?");
  const base = qIndex === -1 ? withoutHash : withoutHash.slice(0, qIndex);
  const existingQuery = qIndex === -1 ? "" : withoutHash.slice(qIndex + 1);
  const sp = new URLSearchParams(existingQuery);
  sp.append(key, value);
  return `${base}?${sp.toString()}${hash}`;
}

export interface ResolvedRequest {
  method: HttpMethod;
  url: string;
  headers: KeyValuePair[];
  body: string;
  bodyMode: BodyMode;
  rawContentType: RawContentType;
  formUrlEncoded: KeyValuePair[];
  formData: FormDataEntry[];
  unresolvedVars: string[];
}

export function resolveRequestForExecution(
  draft: Pick<
    RequestDraft,
    | "method"
    | "url"
    | "params"
    | "headers"
    | "body"
    | "bodyMode"
    | "rawContentType"
    | "formUrlEncoded"
    | "formData"
    | "auth"
  >,
  env: Environment | null,
): ResolvedRequest {
  const envMap = buildEnvMap(env);
  const unresolved = new Set<string>();

  // Interpolate URL and check any enabled params for unresolved vars too
  let url = interpolateTemplate(draft.url.trim(), envMap, unresolved);
  for (const p of draft.params) {
    if (!p.enabled) continue;
    interpolateTemplate(p.key, envMap, unresolved);
    interpolateTemplate(p.value, envMap, unresolved);
  }

  const headers: KeyValuePair[] = draft.headers.map((h) => {
    if (!h.enabled) return h;
    return {
      key: interpolateTemplate(h.key, envMap, unresolved),
      value: interpolateTemplate(h.value, envMap, unresolved),
      enabled: true,
    };
  });

  const bodyMode = inferBodyMode(draft.bodyMode, draft.body);
  const rawContentType = normalizeRawContentType(draft.rawContentType);
  const body =
    bodyMode === "json" || bodyMode === "raw"
      ? interpolateTemplate(draft.body, envMap, unresolved)
      : "";

  const formUrlEncoded: KeyValuePair[] =
    bodyMode === "urlencoded"
      ? draft.formUrlEncoded.map((item) => {
          if (!item.enabled) return item;
          return {
            key: interpolateTemplate(item.key, envMap, unresolved),
            value: interpolateTemplate(item.value, envMap, unresolved),
            enabled: true,
          };
        })
      : draft.formUrlEncoded;

  const formData: FormDataEntry[] =
    bodyMode === "form_data"
      ? draft.formData.map((item) => {
          if (!item.enabled) return item;
          return {
            ...item,
            key: interpolateTemplate(item.key, envMap, unresolved),
            value: interpolateTemplate(item.value, envMap, unresolved),
          };
        })
      : draft.formData;

  const auth = normalizeAuth(draft.auth);

  const hasHeader = (name: string) =>
    headers.some(
      (h) => h.enabled && h.key.trim().toLowerCase() === name.toLowerCase(),
    );

  if (auth.type === "bearer") {
    const token = interpolateTemplate(auth.token, envMap, unresolved).trim();
    if (token && !hasHeader("authorization")) {
      headers.push({
        key: "Authorization",
        value: `Bearer ${token}`,
        enabled: true,
      });
    }
  } else if (auth.type === "basic") {
    const username = interpolateTemplate(auth.username, envMap, unresolved);
    const password = interpolateTemplate(auth.password, envMap, unresolved);
    if ((username || password) && !hasHeader("authorization")) {
      const encoded = encodeUtf8Base64(`${username}:${password}`);
      headers.push({
        key: "Authorization",
        value: `Basic ${encoded}`,
        enabled: true,
      });
    }
  } else if (auth.type === "api_key") {
    const key = interpolateTemplate(auth.key, envMap, unresolved).trim();
    const value = interpolateTemplate(auth.value, envMap, unresolved);
    if (key) {
      if (auth.add_to === "query") {
        url = appendQueryParam(url, key, value);
      } else if (!hasHeader(key)) {
        headers.push({ key, value, enabled: true });
      }
    }
  }

  return {
    method: draft.method,
    url,
    headers,
    body,
    bodyMode,
    rawContentType,
    formUrlEncoded,
    formData,
    unresolvedVars: Array.from(unresolved),
  };
}

export function buildCurlCommand(
  draft: Pick<
    RequestDraft,
    | "method"
    | "url"
    | "params"
    | "headers"
    | "body"
    | "bodyMode"
    | "rawContentType"
    | "formUrlEncoded"
    | "formData"
    | "auth"
  >,
  env: Environment | null = null,
): string {
  const resolved = resolveRequestForExecution(draft, env);
  const parts: string[] = ["curl"];
  const method = resolved.method.toUpperCase();
  const allowsBody = method !== "GET" && method !== "HEAD";

  if (method !== "GET") {
    parts.push("-X", method);
  }

  parts.push(shellEscape(resolved.url || SAMPLE_REQUEST_URL));

  const hasContentType = resolved.headers.some(
    (h) => h.enabled && h.key.trim().toLowerCase() === "content-type",
  );

  for (const header of resolved.headers) {
    if (!header.enabled) continue;
    const key = header.key.trim();
    if (!key) continue;
    if (
      resolved.bodyMode === "form_data" &&
      key.toLowerCase() === "content-type"
    ) {
      continue;
    }
    parts.push("-H", shellEscape(`${key}: ${header.value}`));
  }

  if (allowsBody) {
    if (resolved.bodyMode === "json" && resolved.body.length > 0) {
      if (!hasContentType) {
        parts.push("-H", shellEscape("Content-Type: application/json"));
      }
      parts.push("--data-raw", shellEscape(resolved.body));
    } else if (resolved.bodyMode === "raw" && resolved.body.length > 0) {
      if (!hasContentType) {
        parts.push(
          "-H",
          shellEscape(`Content-Type: ${resolved.rawContentType}`),
        );
      }
      parts.push("--data-raw", shellEscape(resolved.body));
    } else if (resolved.bodyMode === "urlencoded") {
      if (!hasContentType) {
        parts.push(
          "-H",
          shellEscape("Content-Type: application/x-www-form-urlencoded"),
        );
      }
      for (const item of resolved.formUrlEncoded) {
        if (!item.enabled || !item.key.trim()) continue;
        parts.push(
          "--data-urlencode",
          shellEscape(`${item.key.trim()}=${item.value}`),
        );
      }
    } else if (resolved.bodyMode === "form_data") {
      for (const item of resolved.formData) {
        if (!item.enabled || !item.key.trim()) continue;
        const val = item.entry_type === "file" ? `@${item.value}` : item.value;
        parts.push("-F", shellEscape(`${item.key.trim()}=${val}`));
      }
    }
  }

  return parts.join(" \\\n  ");
}

function getAtDotPath(root: unknown, pathParts: string[]): unknown {
  let current: unknown = root;
  for (const part of pathParts) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) {
        return undefined;
      }
      current = current[idx];
    } else if (typeof current === "object") {
      const record = current as Record<string, unknown>;
      if (!(part in record)) return undefined;
      current = record[part];
    } else {
      return undefined;
    }
  }
  return current;
}

export function extractValueFromResponse(
  response: HttpResponsePayload,
  rawPath: string,
): { found: boolean; value: string } {
  const trimmed = rawPath.trim().replace(/^\$\./, "");
  if (!trimmed) return { found: false, value: "" };

  // Support `headers.<header-name>` case-insensitively against HTTP response headers
  if (trimmed.toLowerCase().startsWith("headers.")) {
    const headerName = trimmed.slice("headers.".length).trim().toLowerCase();
    const matched = response.headers.find(
      (h) => h.key.toLowerCase() === headerName,
    );
    if (matched) {
      return { found: true, value: matched.value };
    }
  }

  // Otherwise traverse parsed JSON body by dot path (e.g. `json.token` or `data.items.0.id`)
  const parts = trimmed
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean);
  if (parts.length === 0) return { found: false, value: "" };

  try {
    const parsed = JSON.parse(response.body) as unknown;
    const extracted = getAtDotPath(parsed, parts);
    if (extracted === undefined) {
      return { found: false, value: "" };
    }
    if (extracted === null) {
      return { found: true, value: "null" };
    }
    if (typeof extracted === "object") {
      return { found: true, value: JSON.stringify(extracted) };
    }
    return { found: true, value: String(extracted) };
  } catch {
    return { found: false, value: "" };
  }
}
