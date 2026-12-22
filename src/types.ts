export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

export type BodyMode = "none" | "json" | "urlencoded" | "form_data" | "raw";

export type RawContentType = "text/plain" | "application/xml" | "text/html";

export interface KeyValuePair {
  key: string;
  value: string;
  enabled: boolean;
}

export interface FormDataEntry {
  key: string;
  value: string;
  enabled: boolean;
  entry_type: "text" | "file";
}

export interface ResponseHeader {
  key: string;
  value: string;
}

export type CheckTarget = "status" | "latency_ms" | "header" | "json_path";

export type CheckOperator =
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | "exists"
  | "contains";

export interface ResponseCheck {
  id: string;
  enabled: boolean;
  target: CheckTarget;
  field: string;
  operator: CheckOperator;
  expected: string;
}

export interface HttpRequestPayload {
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string | null;
  body_mode?: BodyMode;
  raw_content_type?: RawContentType;
  form_urlencoded?: KeyValuePair[];
  form_data?: FormDataEntry[];
  timeout_ms?: number;
  verify_ssl?: boolean;
}

export interface HttpResponsePayload {
  status: number;
  status_text: string;
  headers: ResponseHeader[];
  body: string;
  latency_ms: number;
  size_bytes: number;
}

export type AuthConfig =
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "api_key"; key: string; value: string; add_to: "header" | "query" };

export interface EnvVariable {
  key: string;
  value: string;
  enabled: boolean;
  secret: boolean;
}

export interface Environment {
  id: string;
  name: string;
  variables: EnvVariable[];
  updated_at: number;
}

export interface SavedRequest {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string;
  body_mode?: BodyMode;
  raw_content_type?: RawContentType;
  form_urlencoded?: KeyValuePair[];
  form_data?: FormDataEntry[];
  auth?: AuthConfig;
  checks?: ResponseCheck[];
  verify_ssl?: boolean;
  timeout_sec?: number;
}

export interface Collection {
  id: string;
  name: string;
  requests: SavedRequest[];
  updated_at: number;
}

export interface HistoryEntry {
  id: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string;
  body_mode?: BodyMode;
  raw_content_type?: RawContentType;
  form_urlencoded?: KeyValuePair[];
  form_data?: FormDataEntry[];
  auth?: AuthConfig;
  checks?: ResponseCheck[];
  verify_ssl?: boolean;
  timeout_sec?: number;
  status: number | null;
  latency_ms: number | null;
  size_bytes: number | null;
  timestamp: number;
}

export interface RequestDraft {
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string;
  bodyMode: BodyMode;
  rawContentType: RawContentType;
  formUrlEncoded: KeyValuePair[];
  formData: FormDataEntry[];
  auth: AuthConfig;
  checks: ResponseCheck[];
  verifySsl: boolean;
  timeoutSec: number;
  activeCollectionId: string | null;
  activeRequestId: string | null;
}

export interface RequestTab {
  id: string;
  draft: RequestDraft;
  response: HttpResponsePayload | null;
  previousResponse: HttpResponsePayload | null;
  error: string | null;
  loading: boolean;
  dirty: boolean;
}

export type ResponseLayout = "bottom" | "right";

export type GitFileStatus = "modified" | "untracked" | "staged" | "deleted";

export interface GitStatusSummary {
  is_repo: boolean;
  branch: string | null;
  files: Record<string, GitFileStatus>;
  secrets_ignored: boolean;
}
