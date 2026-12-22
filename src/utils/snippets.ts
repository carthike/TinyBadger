import type { Environment, RequestDraft } from "../types";
import {
  buildCurlCommand,
  resolveRequestForExecution,
  SAMPLE_REQUEST_URL,
} from "./http";

export type SnippetTarget =
  | "curl"
  | "fetch"
  | "axios"
  | "python"
  | "go"
  | "rust";

export const SNIPPET_OPTIONS: { id: SnippetTarget; label: string }[] = [
  { id: "curl", label: "cURL" },
  { id: "fetch", label: "JavaScript fetch" },
  { id: "axios", label: "Axios" },
  { id: "python", label: "Python requests" },
  { id: "go", label: "Go net/http" },
  { id: "rust", label: "Rust reqwest" },
];

type SnippetDraft = Pick<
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
>;

function effectiveHeaders(
  resolved: ReturnType<typeof resolveRequestForExecution>,
): { key: string; value: string }[] {
  const allowsBody = resolved.method !== "GET" && resolved.method !== "HEAD";
  const out = resolved.headers
    .filter((h) => h.enabled && h.key.trim() !== "")
    .map((h) => ({ key: h.key.trim(), value: h.value }))
    .filter(
      (h) =>
        !(
          resolved.bodyMode === "form_data" &&
          h.key.toLowerCase() === "content-type"
        ),
    );

  const hasCt = out.some((h) => h.key.toLowerCase() === "content-type");
  if (allowsBody && !hasCt) {
    if (resolved.bodyMode === "json" && resolved.body.length > 0) {
      out.push({ key: "Content-Type", value: "application/json" });
    } else if (resolved.bodyMode === "raw" && resolved.body.length > 0) {
      out.push({ key: "Content-Type", value: resolved.rawContentType });
    } else if (resolved.bodyMode === "urlencoded") {
      out.push({
        key: "Content-Type",
        value: "application/x-www-form-urlencoded",
      });
    }
  }
  return out;
}

function encodedFormBody(
  pairs: { key: string; value: string; enabled: boolean }[],
): string {
  const sp = new URLSearchParams();
  for (const item of pairs) {
    if (item.enabled && item.key.trim() !== "") {
      sp.append(item.key.trim(), item.value);
    }
  }
  return sp.toString();
}

function goString(val: string): string {
  return JSON.stringify(val);
}

function rustString(val: string): string {
  return JSON.stringify(val);
}

function generateFetch(draft: SnippetDraft, env: Environment | null): string {
  const r = resolveRequestForExecution(draft, env);
  const url = r.url || SAMPLE_REQUEST_URL;
  const headers = effectiveHeaders(r);
  const allowsBody = r.method !== "GET" && r.method !== "HEAD";
  const lines: string[] = [];

  if (allowsBody && r.bodyMode === "form_data") {
    lines.push("const form = new FormData();");
    for (const item of r.formData) {
      if (!item.enabled || !item.key.trim()) continue;
      if (item.entry_type === "file") {
        lines.push(
          `// Replace with a File/Blob from ${item.value || "disk"}`,
        );
        lines.push(`form.append(${JSON.stringify(item.key.trim())}, fileBlob);`);
      } else {
        lines.push(
          `form.append(${JSON.stringify(item.key.trim())}, ${JSON.stringify(item.value)});`,
        );
      }
    }
    lines.push("");
  }

  lines.push(`const response = await fetch(${JSON.stringify(url)}, {`);
  lines.push(`  method: ${JSON.stringify(r.method)},`);
  if (headers.length > 0) {
    lines.push("  headers: {");
    for (const h of headers) {
      lines.push(`    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`);
    }
    lines.push("  },");
  }
  if (allowsBody) {
    if (r.bodyMode === "form_data") {
      lines.push("  body: form,");
    } else if (r.bodyMode === "urlencoded") {
      lines.push(
        `  body: ${JSON.stringify(encodedFormBody(r.formUrlEncoded))},`,
      );
    } else if (
      (r.bodyMode === "json" || r.bodyMode === "raw") &&
      r.body.length > 0
    ) {
      lines.push(`  body: ${JSON.stringify(r.body)},`);
    }
  }
  lines.push("});");
  lines.push("const data = await response.text();");
  lines.push("console.log(response.status, data);");
  return lines.join("\n");
}

function generateAxios(draft: SnippetDraft, env: Environment | null): string {
  const r = resolveRequestForExecution(draft, env);
  const url = r.url || SAMPLE_REQUEST_URL;
  const headers = effectiveHeaders(r);
  const allowsBody = r.method !== "GET" && r.method !== "HEAD";
  const lines: string[] = [
    'import axios from "axios";',
    "",
    "const response = await axios.request({",
    `  method: ${JSON.stringify(r.method)},`,
    `  url: ${JSON.stringify(url)},`,
  ];
  if (headers.length > 0) {
    lines.push("  headers: {");
    for (const h of headers) {
      lines.push(`    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`);
    }
    lines.push("  },");
  }
  if (allowsBody) {
    if (r.bodyMode === "json" && r.body.length > 0) {
      try {
        const parsed = JSON.parse(r.body);
        lines.push(
          `  data: ${JSON.stringify(parsed, null, 2).replace(/\n/g, "\n  ")},`,
        );
      } catch {
        lines.push(`  data: ${JSON.stringify(r.body)},`);
      }
    } else if (r.bodyMode === "raw" && r.body.length > 0) {
      lines.push(`  data: ${JSON.stringify(r.body)},`);
    } else if (r.bodyMode === "urlencoded") {
      lines.push(
        `  data: ${JSON.stringify(encodedFormBody(r.formUrlEncoded))},`,
      );
    }
  }
  lines.push("});");
  lines.push("console.log(response.status, response.data);");
  return lines.join("\n");
}

function generatePython(draft: SnippetDraft, env: Environment | null): string {
  const r = resolveRequestForExecution(draft, env);
  const url = r.url || SAMPLE_REQUEST_URL;
  const headers = effectiveHeaders(r);
  const allowsBody = r.method !== "GET" && r.method !== "HEAD";
  const lines: string[] = ["import requests", ""];

  lines.push(`url = ${JSON.stringify(url)}`);
  if (headers.length > 0) {
    lines.push("headers = {");
    for (const h of headers) {
      lines.push(`    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`);
    }
    lines.push("}");
  }

  const args: string[] = [JSON.stringify(r.method), "url"];
  if (headers.length > 0) args.push("headers=headers");

  if (allowsBody) {
    if (r.bodyMode === "json" && r.body.length > 0) {
      lines.push(`payload = ${JSON.stringify(r.body)}`);
      args.push("data=payload");
    } else if (r.bodyMode === "raw" && r.body.length > 0) {
      lines.push(`payload = ${JSON.stringify(r.body)}`);
      args.push("data=payload");
    } else if (r.bodyMode === "urlencoded") {
      lines.push("data = {");
      for (const item of r.formUrlEncoded) {
        if (!item.enabled || !item.key.trim()) continue;
        lines.push(
          `    ${JSON.stringify(item.key.trim())}: ${JSON.stringify(item.value)},`,
        );
      }
      lines.push("}");
      args.push("data=data");
    } else if (r.bodyMode === "form_data") {
      lines.push("files = {");
      for (const item of r.formData) {
        if (!item.enabled || !item.key.trim()) continue;
        if (item.entry_type === "file") {
          lines.push(
            `    ${JSON.stringify(item.key.trim())}: open(${JSON.stringify(item.value)}, "rb"),`,
          );
        } else {
          lines.push(
            `    ${JSON.stringify(item.key.trim())}: (None, ${JSON.stringify(item.value)}),`,
          );
        }
      }
      lines.push("}");
      args.push("files=files");
    }
  }

  lines.push(`response = requests.request(${args.join(", ")})`);
  lines.push("print(response.status_code, response.text)");
  return lines.join("\n");
}

function generateGo(draft: SnippetDraft, env: Environment | null): string {
  const r = resolveRequestForExecution(draft, env);
  const url = r.url || SAMPLE_REQUEST_URL;
  const headers = effectiveHeaders(r);
  const allowsBody = r.method !== "GET" && r.method !== "HEAD";
  const bodyStr =
    allowsBody && r.bodyMode === "urlencoded"
      ? encodedFormBody(r.formUrlEncoded)
      : allowsBody && (r.bodyMode === "json" || r.bodyMode === "raw")
        ? r.body
        : "";

  const imports = [
    '"fmt"',
    '"io"',
    '"net/http"',
    ...(bodyStr ? ['"strings"'] : []),
  ];

  const lines: string[] = [
    "package main",
    "",
    "import (",
    ...imports.map((i) => `\t${i}`),
    ")",
    "",
    "func main() {",
  ];

  if (bodyStr) {
    lines.push(`\tbody := strings.NewReader(${goString(bodyStr)})`);
    lines.push(
      `\treq, err := http.NewRequest(${goString(r.method)}, ${goString(url)}, body)`,
    );
  } else {
    lines.push(
      `\treq, err := http.NewRequest(${goString(r.method)}, ${goString(url)}, nil)`,
    );
  }
  lines.push("\tif err != nil { panic(err) }");
  for (const h of headers) {
    lines.push(`\treq.Header.Set(${goString(h.key)}, ${goString(h.value)})`);
  }
  lines.push("\tresp, err := http.DefaultClient.Do(req)");
  lines.push("\tif err != nil { panic(err) }");
  lines.push("\tdefer resp.Body.Close()");
  lines.push("\tdata, _ := io.ReadAll(resp.Body)");
  lines.push("\tfmt.Println(resp.Status, string(data))");
  lines.push("}");
  return lines.join("\n");
}

function generateRust(draft: SnippetDraft, env: Environment | null): string {
  const r = resolveRequestForExecution(draft, env);
  const url = r.url || SAMPLE_REQUEST_URL;
  const headers = effectiveHeaders(r);
  const allowsBody = r.method !== "GET" && r.method !== "HEAD";

  const lines: string[] = [
    "let client = reqwest::Client::new();",
    `let res = client`,
    `    .request(reqwest::Method::${r.method}, ${rustString(url)})`,
  ];
  for (const h of headers) {
    lines.push(`    .header(${rustString(h.key)}, ${rustString(h.value)})`);
  }
  if (allowsBody) {
    if (r.bodyMode === "urlencoded") {
      lines.push(
        `    .body(${rustString(encodedFormBody(r.formUrlEncoded))})`,
      );
    } else if (
      (r.bodyMode === "json" || r.bodyMode === "raw") &&
      r.body.length > 0
    ) {
      lines.push(`    .body(${rustString(r.body)})`);
    }
  }
  lines.push("    .send()");
  lines.push("    .await?;");
  lines.push('println!("{} {}", res.status(), res.text().await?);');
  return lines.join("\n");
}

export function generateSnippet(
  target: SnippetTarget,
  draft: SnippetDraft,
  env: Environment | null,
): string {
  switch (target) {
    case "curl":
      return buildCurlCommand(draft, env);
    case "fetch":
      return generateFetch(draft, env);
    case "axios":
      return generateAxios(draft, env);
    case "python":
      return generatePython(draft, env);
    case "go":
      return generateGo(draft, env);
    case "rust":
      return generateRust(draft, env);
  }
}
