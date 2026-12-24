use reqwest::header::{HeaderMap, HeaderName, HeaderValue, CONTENT_TYPE};
use reqwest::multipart::{Form, Part};
use reqwest::{Client, Method};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::str::FromStr;
use std::time::{Duration, Instant};
use tauri::State;
use url::{form_urlencoded, Url};

const DEFAULT_TIMEOUT_MS: u64 = 30_000;
const MIN_TIMEOUT_MS: u64 = 100;
const MAX_TIMEOUT_MS: u64 = 300_000;

fn default_enabled() -> bool {
    true
}

fn default_true() -> bool {
    true
}

fn default_entry_type() -> String {
    "text".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyValuePair {
    pub key: String,
    pub value: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FormDataEntry {
    pub key: String,
    pub value: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default = "default_entry_type")]
    pub entry_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResponseHeader {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HttpRequestPayload {
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValuePair>,
    #[serde(default)]
    pub headers: Vec<KeyValuePair>,
    #[serde(default)]
    pub body: Option<String>,
    #[serde(default)]
    pub body_mode: Option<String>,
    #[serde(default)]
    pub raw_content_type: Option<String>,
    #[serde(default)]
    pub form_urlencoded: Vec<KeyValuePair>,
    #[serde(default)]
    pub form_data: Vec<FormDataEntry>,
    #[serde(default)]
    pub timeout_ms: Option<u64>,
    #[serde(default = "default_true")]
    pub verify_ssl: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct HttpResponsePayload {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<ResponseHeader>,
    pub body: String,
    pub latency_ms: u64,
    pub size_bytes: usize,
}

pub struct HttpClientState {
    client: Option<Client>,
    insecure_client: Option<Client>,
}

impl HttpClientState {
    pub fn new() -> Result<Self, String> {
        let client = Client::builder()
            .user_agent(concat!("TinyBadger/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|err| format!("Failed to build HTTP client: {err}"))?;
        let insecure_client = Client::builder()
            .user_agent(concat!("TinyBadger/", env!("CARGO_PKG_VERSION")))
            .danger_accept_invalid_certs(true)
            .build()
            .ok();
        Ok(Self {
            client: Some(client),
            insecure_client,
        })
    }

    pub fn empty() -> Self {
        Self {
            client: None,
            insecure_client: None,
        }
    }

    fn client(&self, verify_ssl: bool) -> Result<Client, String> {
        if verify_ssl {
            if let Some(client) = &self.client {
                return Ok(client.clone());
            }
            return Client::builder()
                .user_agent(concat!("TinyBadger/", env!("CARGO_PKG_VERSION")))
                .build()
                .map_err(|err| format!("Failed to initialize HTTP client: {err}"));
        }

        if let Some(client) = &self.insecure_client {
            return Ok(client.clone());
        }
        Client::builder()
            .user_agent(concat!("TinyBadger/", env!("CARGO_PKG_VERSION")))
            .danger_accept_invalid_certs(true)
            .build()
            .map_err(|err| format!("Failed to initialize insecure HTTP client: {err}"))
    }
}

fn parse_method(raw: &str) -> Result<Method, String> {
    let normalized = raw.trim().to_ascii_uppercase();
    match normalized.as_str() {
        "GET" => Ok(Method::GET),
        "POST" => Ok(Method::POST),
        "PUT" => Ok(Method::PUT),
        "PATCH" => Ok(Method::PATCH),
        "DELETE" => Ok(Method::DELETE),
        "HEAD" => Ok(Method::HEAD),
        "OPTIONS" => Ok(Method::OPTIONS),
        _ => Err(format!(
            "Unsupported HTTP method '{raw}'. Supported: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS."
        )),
    }
}

fn build_url(raw_url: &str, params: &[KeyValuePair]) -> Result<Url, String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("Request URL cannot be empty.".to_string());
    }

    let mut parsed = Url::parse(trimmed)
        .map_err(|err| format!("Invalid URL '{trimmed}': {err}"))?;

    match parsed.scheme() {
        "http" | "https" => {}
        scheme => {
            return Err(format!(
                "Unsupported URL scheme '{scheme}://'. Only http:// and https:// are supported."
            ));
        }
    }

    if parsed.host_str().is_none() {
        return Err(format!("URL '{trimmed}' is missing a valid host."));
    }

    let active_params: Vec<(&str, &str)> = params
        .iter()
        .filter(|p| p.enabled && !p.key.trim().is_empty())
        .map(|p| (p.key.trim(), p.value.as_str()))
        .collect();

    if !active_params.is_empty() {
        let mut pairs = parsed.query_pairs_mut();
        for (k, v) in active_params {
            pairs.append_pair(k, v);
        }
    }

    Ok(parsed)
}

fn build_headers(headers: &[KeyValuePair]) -> Result<HeaderMap, String> {
    let mut header_map = HeaderMap::new();
    for item in headers {
        if !item.enabled {
            continue;
        }
        let key = item.key.trim();
        if key.is_empty() {
            continue;
        }
        let name = HeaderName::from_str(key)
            .map_err(|err| format!("Invalid header name '{key}': {err}"))?;
        let value = HeaderValue::from_str(&item.value)
            .map_err(|err| format!("Invalid value for header '{key}': {err}"))?;
        header_map.insert(name, value);
    }
    Ok(header_map)
}

fn build_multipart_form(entries: &[FormDataEntry]) -> Result<Form, String> {
    let mut form = Form::new();
    for item in entries {
        if !item.enabled {
            continue;
        }
        let key = item.key.trim().to_string();
        if key.is_empty() {
            continue;
        }

        if item.entry_type.eq_ignore_ascii_case("file") {
            let path_str = item.value.trim();
            if path_str.is_empty() {
                continue;
            }
            let path = Path::new(path_str);
            let bytes = fs::read(path).map_err(|err| {
                format!("Failed to read file '{path_str}' for field '{key}': {err}")
            })?;
            let filename = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("file")
                .to_string();
            let part = Part::bytes(bytes).file_name(filename);
            form = form.part(key, part);
        } else {
            form = form.text(key, item.value.clone());
        }
    }
    Ok(form)
}

fn encode_urlencoded(pairs: &[KeyValuePair]) -> String {
    let mut serializer = form_urlencoded::Serializer::new(String::new());
    for item in pairs {
        if !item.enabled {
            continue;
        }
        let key = item.key.trim();
        if key.is_empty() {
            continue;
        }
        serializer.append_pair(key, &item.value);
    }
    serializer.finish()
}

/// Shared HTTP execution engine used by both the Tauri GUI IPC command and the headless CLI.
pub async fn execute_http_request(
    req: HttpRequestPayload,
    state: &HttpClientState,
) -> Result<HttpResponsePayload, String> {
    let method = parse_method(&req.method)?;
    let url = build_url(&req.url, &req.params)?;
    let mut headers = build_headers(&req.headers)?;
    let timeout_ms = req
        .timeout_ms
        .unwrap_or(DEFAULT_TIMEOUT_MS)
        .clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);

    let client = state.client(req.verify_ssl)?;
    let mut request_builder = client
        .request(method.clone(), url.clone())
        .timeout(Duration::from_millis(timeout_ms));

    let body_allowed = !matches!(method, Method::GET | Method::HEAD);
    let mode = req
        .body_mode
        .as_deref()
        .map(|m| m.trim().to_ascii_lowercase())
        .unwrap_or_else(|| {
            if req.body.as_deref().is_some_and(|b| !b.is_empty()) {
                "json".to_string()
            } else {
                "none".to_string()
            }
        });

    if body_allowed {
        match mode.as_str() {
            "none" => {}
            "form_data" => {
                // Remove manual Content-Type so reqwest writes the multipart boundary cleanly
                headers.remove(CONTENT_TYPE);
                let form = build_multipart_form(&req.form_data)?;
                request_builder = request_builder.multipart(form);
            }
            "urlencoded" => {
                let encoded = encode_urlencoded(&req.form_urlencoded);
                if !headers.contains_key(CONTENT_TYPE) {
                    headers.insert(
                        CONTENT_TYPE,
                        HeaderValue::from_static("application/x-www-form-urlencoded"),
                    );
                }
                if !encoded.is_empty() {
                    request_builder = request_builder.body(encoded);
                }
            }
            "raw" => {
                if let Some(body) = req.body {
                    if !body.is_empty() {
                        if !headers.contains_key(CONTENT_TYPE) {
                            let raw_ct = req
                                .raw_content_type
                                .as_deref()
                                .map(str::trim)
                                .filter(|s| !s.is_empty())
                                .unwrap_or("text/plain");
                            if let Ok(val) = HeaderValue::from_str(raw_ct) {
                                headers.insert(CONTENT_TYPE, val);
                            }
                        }
                        request_builder = request_builder.body(body);
                    }
                }
            }
            _ => {
                // Default / "json"
                if let Some(body) = req.body {
                    if !body.is_empty() {
                        if !headers.contains_key(CONTENT_TYPE) {
                            headers.insert(
                                CONTENT_TYPE,
                                HeaderValue::from_static("application/json"),
                            );
                        }
                        request_builder = request_builder.body(body);
                    }
                }
            }
        }
    }

    request_builder = request_builder.headers(headers);

    let started = Instant::now();
    let response = request_builder.send().await.map_err(|err| {
        if err.is_timeout() {
            format!("Request timed out after {timeout_ms} ms ({url}).")
        } else if err.is_connect() {
            format!("Connection failed for {url}: {err}")
        } else {
            format!("Request error for {url}: {err}")
        }
    })?;

    let status_code = response.status();
    let status = status_code.as_u16();
    let status_text = status_code
        .canonical_reason()
        .unwrap_or("Unknown")
        .to_string();

    let response_headers: Vec<ResponseHeader> = response
        .headers()
        .iter()
        .map(|(name, value)| ResponseHeader {
            key: name.as_str().to_string(),
            value: value.to_str().unwrap_or("<non-utf8>").to_string(),
        })
        .collect();

    let bytes = response.bytes().await.map_err(|err| {
        if err.is_timeout() {
            format!("Timed out while reading response body after {timeout_ms} ms.")
        } else {
            format!("Failed to read response body: {err}")
        }
    })?;

    let latency_ms = started.elapsed().as_millis() as u64;
    let size_bytes = bytes.len();
    let body = String::from_utf8_lossy(&bytes).into_owned();

    Ok(HttpResponsePayload {
        status,
        status_text,
        headers: response_headers,
        body,
        latency_ms,
        size_bytes,
    })
}

#[tauri::command]
pub async fn send_http_request(
    req: HttpRequestPayload,
    state: State<'_, HttpClientState>,
) -> Result<HttpResponsePayload, String> {
    execute_http_request(req, &state).await
}
