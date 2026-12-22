import {
  HTTP_METHODS,
  type AuthConfig,
  type Collection,
  type Environment,
  type EnvVariable,
  type HttpMethod,
  type KeyValuePair,
  type SavedRequest,
} from "../types";
import { createId, parseParamsFromUrl, syncParamsIntoUrl } from "./http";

export interface ParsedCurlRequest {
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string;
  auth: AuthConfig;
}

export type ImportResult =
  | {
      kind: "collection";
      collections: Collection[];
      requestCount: number;
      folderCount: number;
    }
  | {
      kind: "environment";
      environment: Environment;
      variableCount: number;
    }
  | {
      kind: "curl";
      request: ParsedCurlRequest;
    };

export function isCurlInput(raw: string): boolean {
  return /^\s*curl(?:\s|\\)/i.test(raw);
}

function tokenizeShell(input: string): string[] {
  // Collapse backslash-newline line continuations first
  const normalized = input.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let hasToken = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];

    if (inSingle) {
      if (ch === "'") {
        inSingle = false;
      } else {
        current += ch;
      }
      continue;
    }

    if (inDouble) {
      if (ch === '"') {
        inDouble = false;
      } else if (ch === "\\" && i + 1 < normalized.length) {
        const next = normalized[i + 1];
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          current += next;
          i++;
        } else {
          current += ch;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      hasToken = true;
    } else if (ch === '"') {
      inDouble = true;
      hasToken = true;
    } else if (ch === "\\" && i + 1 < normalized.length) {
      current += normalized[i + 1];
      hasToken = true;
      i++;
    } else if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
    } else {
      current += ch;
      hasToken = true;
    }
  }

  if (hasToken) {
    tokens.push(current);
  }
  return tokens;
}

function normalizeMethod(raw: string | undefined): HttpMethod {
  const upper = (raw ?? "GET").trim().toUpperCase();
  return (HTTP_METHODS as string[]).includes(upper)
    ? (upper as HttpMethod)
    : "GET";
}

export function parseCurlCommand(raw: string): ParsedCurlRequest {
  const tokens = tokenizeShell(raw.trim());
  if (tokens.length === 0 || tokens[0].toLowerCase() !== "curl") {
    throw new Error("Input does not start with a valid `curl` command.");
  }

  let explicitMethod: HttpMethod | null = null;
  let headFlag = false;
  let url = "";
  const fallbackPositionals: string[] = [];
  const headers: KeyValuePair[] = [];
  const dataParts: string[] = [];
  let auth: AuthConfig = { type: "none" };

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];

    if (token === "-X" || token === "--request") {
      const next = tokens[++i];
      if (next) explicitMethod = normalizeMethod(next);
    } else if (token.startsWith("-X") && token.length > 2) {
      explicitMethod = normalizeMethod(token.slice(2));
    } else if (token === "-I" || token === "--head") {
      headFlag = true;
    } else if (token === "--url") {
      const next = tokens[++i];
      if (next) url = next;
    } else if (token === "-H" || token === "--header") {
      const headerLine = tokens[++i];
      if (headerLine) {
        const colonIdx = headerLine.indexOf(":");
        if (colonIdx > 0) {
          headers.push({
            key: headerLine.slice(0, colonIdx).trim(),
            value: headerLine.slice(colonIdx + 1).trim(),
            enabled: true,
          });
        }
      }
    } else if (
      token === "-d" ||
      token === "--data" ||
      token === "--data-raw" ||
      token === "--data-binary" ||
      token === "--data-urlencode"
    ) {
      const part = tokens[++i];
      if (part !== undefined) {
        dataParts.push(part);
      }
    } else if (token === "-u" || token === "--user") {
      const creds = tokens[++i];
      if (creds !== undefined) {
        const colonIdx = creds.indexOf(":");
        if (colonIdx >= 0) {
          auth = {
            type: "basic",
            username: creds.slice(0, colonIdx),
            password: creds.slice(colonIdx + 1),
          };
        } else {
          auth = { type: "basic", username: creds, password: "" };
        }
      }
    } else if (token.startsWith("-")) {
      // Skip common curl flags that accept an argument so values aren't mistaken for URLs
      if (
        token === "-o" ||
        token === "--output" ||
        token === "-m" ||
        token === "--max-time" ||
        token === "--connect-timeout" ||
        token === "--resolve" ||
        token === "-e" ||
        token === "--referer" ||
        token === "-A" ||
        token === "--user-agent" ||
        token === "-b" ||
        token === "--cookie" ||
        token === "-c" ||
        token === "--cookie-jar"
      ) {
        i++;
      }
    } else if (!url) {
      if (/^(https?:\/\/|\{\{)/i.test(token)) {
        url = token;
      } else {
        fallbackPositionals.push(token);
      }
    }
  }

  if (!url && fallbackPositionals.length > 0) {
    url = fallbackPositionals[0];
  }
  if (!url) {
    throw new Error("Could not find a URL in the cURL command.");
  }

  const body = dataParts.join("&");
  const method: HttpMethod =
    explicitMethod ?? (headFlag ? "HEAD" : body.length > 0 ? "POST" : "GET");

  return {
    method,
    url,
    params: parseParamsFromUrl(url),
    headers,
    body,
    auth,
  };
}

interface PostmanKv {
  key?: unknown;
  value?: unknown;
  type?: unknown;
  disabled?: unknown;
  enabled?: unknown;
}

interface PostmanAuth {
  type?: unknown;
  bearer?: PostmanKv[];
  basic?: PostmanKv[];
  apikey?: PostmanKv[];
}

interface PostmanUrlObject {
  raw?: unknown;
  protocol?: unknown;
  host?: unknown;
  path?: unknown;
  query?: PostmanKv[];
}

interface PostmanRequest {
  method?: unknown;
  header?: PostmanKv[];
  url?: string | PostmanUrlObject;
  body?: {
    mode?: unknown;
    raw?: unknown;
  };
  auth?: PostmanAuth;
}

interface PostmanItem {
  name?: unknown;
  item?: PostmanItem[];
  request?: PostmanRequest;
  auth?: PostmanAuth;
}

function readPostmanKv(list: PostmanKv[] | undefined, targetKey: string): string {
  if (!Array.isArray(list)) return "";
  const match = list.find(
    (item) => typeof item.key === "string" && item.key === targetKey,
  );
  return match && match.value !== undefined && match.value !== null
    ? String(match.value)
    : "";
}

function parsePostmanAuth(
  auth: PostmanAuth | undefined,
  inherited: AuthConfig,
): AuthConfig {
  if (!auth || typeof auth.type !== "string") {
    return inherited;
  }
  switch (auth.type.toLowerCase()) {
    case "noauth":
      return { type: "none" };
    case "bearer":
      return {
        type: "bearer",
        token: readPostmanKv(auth.bearer, "token"),
      };
    case "basic":
      return {
        type: "basic",
        username: readPostmanKv(auth.basic, "username"),
        password: readPostmanKv(auth.basic, "password"),
      };
    case "apikey": {
      const location = readPostmanKv(auth.apikey, "in").toLowerCase();
      return {
        type: "api_key",
        key: readPostmanKv(auth.apikey, "key"),
        value: readPostmanKv(auth.apikey, "value"),
        add_to: location === "query" ? "query" : "header",
      };
    }
    default:
      return inherited;
  }
}

function parsePostmanUrl(urlField: string | PostmanUrlObject | undefined): {
  url: string;
  params: KeyValuePair[];
} {
  if (!urlField) return { url: "", params: [] };
  if (typeof urlField === "string") {
    return { url: urlField, params: parseParamsFromUrl(urlField) };
  }

  let baseUrl = typeof urlField.raw === "string" ? urlField.raw : "";
  if (!baseUrl) {
    const protocol =
      typeof urlField.protocol === "string" ? `${urlField.protocol}://` : "";
    const host = Array.isArray(urlField.host)
      ? urlField.host.join(".")
      : typeof urlField.host === "string"
        ? urlField.host
        : "";
    const path = Array.isArray(urlField.path)
      ? `/${urlField.path.join("/")}`
      : typeof urlField.path === "string"
        ? `/${urlField.path.replace(/^\/+/, "")}`
        : "";
    baseUrl = `${protocol}${host}${path}`;
  }

  if (Array.isArray(urlField.query) && urlField.query.length > 0) {
    const params: KeyValuePair[] = urlField.query
      .filter((q) => typeof q.key === "string" && q.key.trim() !== "")
      .map((q) => ({
        key: String(q.key),
        value: q.value !== undefined && q.value !== null ? String(q.value) : "",
        enabled: q.disabled !== true,
      }));
    const syncedUrl = syncParamsIntoUrl(baseUrl, params);
    return { url: syncedUrl, params };
  }

  return { url: baseUrl, params: parseParamsFromUrl(baseUrl) };
}

function makeSlugId(name: string, prefix: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return createId(slug || prefix);
}

export function parsePostmanCollection(data: unknown): {
  collections: Collection[];
  requestCount: number;
  folderCount: number;
} {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid Postman collection JSON object.");
  }

  const root = data as {
    info?: { name?: unknown; schema?: unknown };
    item?: unknown;
    auth?: PostmanAuth;
  };

  if (!Array.isArray(root.item)) {
    throw new Error("Missing `item` array in Postman collection.");
  }

  const rootName =
    typeof root.info?.name === "string" && root.info.name.trim()
      ? root.info.name.trim()
      : "Imported Collection";
  const rootAuth = parsePostmanAuth(root.auth, { type: "none" });
  const now = Date.now();

  const buckets = new Map<string, SavedRequest[]>();
  const addRequestToBucket = (folderName: string, req: SavedRequest) => {
    const list = buckets.get(folderName) ?? [];
    list.push(req);
    buckets.set(folderName, list);
  };

  const walk = (
    items: PostmanItem[],
    folderPath: string,
    inheritedAuth: AuthConfig,
  ) => {
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const itemName =
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim()
          : "Untitled Request";
      const itemAuth = parsePostmanAuth(item.auth, inheritedAuth);

      if (Array.isArray(item.item)) {
        const nextPath = folderPath ? `${folderPath} / ${itemName}` : itemName;
        walk(item.item, nextPath, itemAuth);
        continue;
      }

      if (item.request && typeof item.request === "object") {
        const req = item.request;
        const { url, params } = parsePostmanUrl(req.url);
        const headers: KeyValuePair[] = Array.isArray(req.header)
          ? req.header
              .filter((h) => typeof h.key === "string" && h.key.trim() !== "")
              .map((h) => ({
                key: String(h.key),
                value:
                  h.value !== undefined && h.value !== null
                    ? String(h.value)
                    : "",
                enabled: h.disabled !== true,
              }))
          : [];
        const body =
          req.body &&
          req.body.mode === "raw" &&
          typeof req.body.raw === "string"
            ? req.body.raw
            : "";
        const auth = parsePostmanAuth(req.auth, itemAuth);

        addRequestToBucket(folderPath, {
          id: makeSlugId(itemName, "req"),
          name: itemName,
          method: normalizeMethod(
            typeof req.method === "string" ? req.method : "GET",
          ),
          url,
          params,
          headers,
          body,
          auth,
        });
      }
    }
  };

  walk(root.item as PostmanItem[], rootName, rootAuth);

  const collections: Collection[] = [];
  let requestCount = 0;
  for (const [name, requests] of buckets.entries()) {
    if (requests.length === 0) continue;
    requestCount += requests.length;
    collections.push({
      id: makeSlugId(name, "col"),
      name,
      requests,
      updated_at: now,
    });
  }

  if (requestCount === 0) {
    throw new Error("No requests found inside this Postman collection.");
  }

  return {
    collections,
    requestCount,
    folderCount: collections.length,
  };
}

export function parsePostmanEnvironment(data: unknown): {
  environment: Environment;
  variableCount: number;
} {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid Postman environment JSON object.");
  }
  const obj = data as { name?: unknown; values?: unknown };
  if (!Array.isArray(obj.values)) {
    throw new Error("Missing `values` array in Postman environment.");
  }

  const name =
    typeof obj.name === "string" && obj.name.trim()
      ? obj.name.trim()
      : "Imported Environment";

  const variables: EnvVariable[] = (obj.values as PostmanKv[])
    .filter((v) => v && typeof v.key === "string" && v.key.trim() !== "")
    .map((v) => ({
      key: String(v.key).trim(),
      value: v.value !== undefined && v.value !== null ? String(v.value) : "",
      enabled: v.enabled !== false,
      secret: v.type === "secret",
    }));

  return {
    environment: {
      id: makeSlugId(name, "env"),
      name,
      variables,
      updated_at: Date.now(),
    },
    variableCount: variables.length,
  };
}

export function parseImportInput(rawText: string): ImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Paste a Postman v2.1 JSON file or a cURL command.");
  }

  if (isCurlInput(trimmed)) {
    return {
      kind: "curl",
      request: parseCurlCommand(trimmed),
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `Invalid JSON: ${err instanceof Error ? err.message : "could not parse input."}`,
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      "Unrecognized format. Expected a Postman Collection v2.1, Postman Environment JSON, or cURL command.",
    );
  }

  const obj = parsed as Record<string, unknown>;
  const info = obj.info as Record<string, unknown> | undefined;
  const schema = typeof info?.schema === "string" ? info.schema : "";

  if (
    schema.includes("getpostman.com/json/collection") ||
    Array.isArray(obj.item)
  ) {
    const result = parsePostmanCollection(parsed);
    return {
      kind: "collection",
      ...result,
    };
  }

  if (
    obj._postman_variable_scope === "environment" ||
    Array.isArray(obj.values)
  ) {
    const result = parsePostmanEnvironment(parsed);
    return {
      kind: "environment",
      ...result,
    };
  }

  throw new Error(
    "Unrecognized JSON format. Supported: Postman Collection v2.1, Postman Environment, or cURL.",
  );
}
