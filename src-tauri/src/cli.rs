use crate::http::{
    execute_http_request, FormDataEntry, HttpClientState, HttpRequestPayload, HttpResponsePayload,
    KeyValuePair,
};
use crate::storage::{
    load_collection_from_path, load_environment_by_name_or_path, AuthConfig, Environment,
    ResponseCheck, SavedRequest,
};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::env;
use std::io::{self, IsTerminal};
use std::path::Path;
use std::time::Instant;
use url::Url;

const VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize)]
struct CheckEval {
    id: String,
    label: String,
    expected: String,
    actual: String,
    passed: bool,
}

#[derive(Debug, Clone, Serialize)]
struct RequestRunReport {
    id: String,
    name: String,
    method: String,
    url: String,
    status: Option<u16>,
    status_text: Option<String>,
    latency_ms: Option<u64>,
    size_bytes: Option<usize>,
    checks_passed: usize,
    checks_total: usize,
    checks: Vec<CheckEval>,
    error: Option<String>,
    passed: bool,
}

#[derive(Debug, Clone, Serialize)]
struct CollectionRunReport {
    collection: String,
    environment: Option<String>,
    total: usize,
    passed: usize,
    failed: usize,
    duration_ms: u64,
    results: Vec<RequestRunReport>,
}

fn use_color() -> bool {
    env::var_os("NO_COLOR").is_none() && io::stdout().is_terminal()
}

fn paint(text: &str, code: &str, color: bool) -> String {
    if color {
        format!("\x1b[{code}m{text}\x1b[0m")
    } else {
        text.to_string()
    }
}

fn print_help() {
    println!(
        "\
TinyBadger v{VERSION} — Lightweight, local-first HTTP client & headless CLI

USAGE:
  tinybadger                                Launch the desktop GUI
  tinybadger list <collection-dir>          List requests in a collection folder
  tinybadger run <collection-dir> [OPTIONS] Execute requests and evaluate checks

OPTIONS:
  --env <name-or-path>   Load an environment JSON file or profile name for {{{{vars}}}}
  --bail                 Stop immediately on the first failed check or network error
  --json                 Emit structured JSON output for CI pipelines
  -h, --help             Show this help message
  -V, --version          Show version information"
    );
}

fn build_env_map(env: Option<&Environment>) -> HashMap<String, String> {
    let mut map = HashMap::new();
    if let Some(environment) = env {
        for var in &environment.variables {
            let key = var.key.trim();
            if var.enabled && !key.is_empty() {
                map.insert(key.to_string(), var.value.clone());
            }
        }
    }
    map
}

fn interpolate_template(input: &str, env_map: &HashMap<String, String>) -> String {
    if !input.contains("{{") {
        return input.to_string();
    }

    let mut out = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(start) = rest.find("{{") {
        out.push_str(&rest[..start]);
        let after_start = &rest[start + 2..];
        if let Some(end) = after_start.find("}}") {
            let raw_key = after_start[..end].trim();
            if let Some(val) = env_map.get(raw_key) {
                out.push_str(val);
            } else {
                out.push_str(&rest[start..start + 2 + end + 2]);
            }
            rest = &after_start[end + 2..];
        } else {
            out.push_str(&rest[start..]);
            rest = "";
        }
    }

    out.push_str(rest);
    out
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn append_query_param(raw_url: &str, key: &str, value: &str) -> String {
    if let Ok(mut parsed) = Url::parse(raw_url) {
        parsed.query_pairs_mut().append_pair(key, value);
        return parsed.to_string();
    }
    let sep = if raw_url.contains('?') { '&' } else { '?' };
    format!("{raw_url}{sep}{key}={value}")
}

fn resolve_request(req: &SavedRequest, env: Option<&Environment>) -> HttpRequestPayload {
    let env_map = build_env_map(env);
    let mut url = interpolate_template(req.url.trim(), &env_map);

    let mut headers: Vec<KeyValuePair> = req
        .headers
        .iter()
        .filter(|h| h.enabled && !h.key.trim().is_empty())
        .map(|h| KeyValuePair {
            key: interpolate_template(&h.key, &env_map),
            value: interpolate_template(&h.value, &env_map),
            enabled: true,
        })
        .collect();

    let has_header = |name: &str| {
        headers
            .iter()
            .any(|h| h.enabled && h.key.trim().eq_ignore_ascii_case(name))
    };

    match &req.auth {
        AuthConfig::None => {}
        AuthConfig::Bearer { token } => {
            let resolved_token = interpolate_template(token, &env_map).trim().to_string();
            if !resolved_token.is_empty() && !has_header("authorization") {
                headers.push(KeyValuePair {
                    key: "Authorization".to_string(),
                    value: format!("Bearer {resolved_token}"),
                    enabled: true,
                });
            }
        }
        AuthConfig::Basic { username, password } => {
            let user = interpolate_template(username, &env_map);
            let pass = interpolate_template(password, &env_map);
            if (!user.is_empty() || !pass.is_empty()) && !has_header("authorization") {
                let encoded = base64_encode(format!("{user}:{pass}").as_bytes());
                headers.push(KeyValuePair {
                    key: "Authorization".to_string(),
                    value: format!("Basic {encoded}"),
                    enabled: true,
                });
            }
        }
        AuthConfig::ApiKey { key, value, add_to } => {
            let k = interpolate_template(key, &env_map).trim().to_string();
            let v = interpolate_template(value, &env_map);
            if !k.is_empty() {
                if add_to.eq_ignore_ascii_case("query") {
                    url = append_query_param(&url, &k, &v);
                } else if !has_header(&k) {
                    headers.push(KeyValuePair {
                        key: k,
                        value: v,
                        enabled: true,
                    });
                }
            }
        }
    }

    let body_mode = req.body_mode.clone().unwrap_or_else(|| {
        if req.body.trim().is_empty() {
            "none".to_string()
        } else {
            "json".to_string()
        }
    });

    let body = if body_mode == "json" || body_mode == "raw" {
        let interpolated = interpolate_template(&req.body, &env_map);
        if interpolated.is_empty() {
            None
        } else {
            Some(interpolated)
        }
    } else {
        None
    };

    let form_urlencoded = req
        .form_urlencoded
        .iter()
        .filter(|p| p.enabled && !p.key.trim().is_empty())
        .map(|p| KeyValuePair {
            key: interpolate_template(&p.key, &env_map),
            value: interpolate_template(&p.value, &env_map),
            enabled: true,
        })
        .collect();

    let form_data = req
        .form_data
        .iter()
        .filter(|f| f.enabled && !f.key.trim().is_empty())
        .map(|f| FormDataEntry {
            key: interpolate_template(&f.key, &env_map),
            value: interpolate_template(&f.value, &env_map),
            enabled: true,
            entry_type: f.entry_type.clone(),
        })
        .collect();

    let timeout_ms = req.timeout_sec.unwrap_or(30).clamp(5, 120) * 1000;

    HttpRequestPayload {
        method: req.method.clone(),
        url,
        // Query params are already encoded inside `req.url`
        params: Vec::new(),
        headers,
        body,
        body_mode: Some(body_mode),
        raw_content_type: req.raw_content_type.clone(),
        form_urlencoded,
        form_data,
        timeout_ms: Some(timeout_ms),
        verify_ssl: req.verify_ssl.unwrap_or(true),
    }
}

fn extract_json_path(body: &str, raw_path: &str) -> Option<String> {
    let trimmed = raw_path.trim().trim_start_matches("$.").replace('[', ".");
    let parts: Vec<&str> = trimmed
        .split('.')
        .map(|s| s.trim_end_matches(']'))
        .filter(|s| !s.is_empty())
        .collect();
    if parts.is_empty() {
        return None;
    }

    let root: Value = serde_json::from_str(body).ok()?;
    let mut current = &root;
    for part in parts {
        match current {
            Value::Object(map) => current = map.get(part)?,
            Value::Array(arr) => {
                let idx: usize = part.parse().ok()?;
                current = arr.get(idx)?;
            }
            _ => return None,
        }
    }

    match current {
        Value::String(s) => Some(s.clone()),
        Value::Null => Some("null".to_string()),
        other => Some(other.to_string()),
    }
}

fn compare_values(actual: &str, op: &str, expected: &str, exists: bool) -> bool {
    if op == "exists" {
        return exists;
    }
    if !exists {
        return false;
    }

    let num_a = actual.trim().parse::<f64>().ok();
    let num_b = expected.trim().parse::<f64>().ok();
    match (op, num_a, num_b) {
        ("==", Some(a), Some(b)) => (a - b).abs() < f64::EPSILON,
        ("!=", Some(a), Some(b)) => (a - b).abs() >= f64::EPSILON,
        ("<", Some(a), Some(b)) => a < b,
        ("<=", Some(a), Some(b)) => a <= b,
        (">", Some(a), Some(b)) => a > b,
        ("==", _, _) => actual == expected,
        ("!=", _, _) => actual != expected,
        ("<", _, _) => actual < expected,
        ("<=", _, _) => actual <= expected,
        (">", _, _) => actual > expected,
        ("contains", _, _) => actual.to_ascii_lowercase().contains(&expected.to_ascii_lowercase()),
        _ => false,
    }
}

fn evaluate_checks(checks: &[ResponseCheck], response: &HttpResponsePayload) -> Vec<CheckEval> {
    let mut evals = Vec::new();
    for check in checks {
        if !check.enabled {
            continue;
        }

        let (label, exists, actual) = match check.target.as_str() {
            "status" => ("status".to_string(), true, response.status.to_string()),
            "latency_ms" => (
                "latency_ms".to_string(),
                true,
                response.latency_ms.to_string(),
            ),
            "header" => {
                let name = check.field.trim();
                let found = response
                    .headers
                    .iter()
                    .find(|h| h.key.eq_ignore_ascii_case(name));
                match found {
                    Some(h) => (format!("header:{name}"), true, h.value.clone()),
                    None => (format!("header:{name}"), false, "<missing>".to_string()),
                }
            }
            "json_path" => {
                let path = check.field.trim();
                match extract_json_path(&response.body, path) {
                    Some(val) => (format!("json:{path}"), true, val),
                    None => (format!("json:{path}"), false, "<missing>".to_string()),
                }
            }
            other => (other.to_string(), false, "<unknown target>".to_string()),
        };

        let passed = compare_values(
            if exists { &actual } else { "" },
            &check.operator,
            &check.expected,
            exists,
        );
        let expected = if check.operator == "exists" {
            "exists".to_string()
        } else {
            format!("{} {}", check.operator, check.expected)
        };

        evals.push(CheckEval {
            id: check.id.clone(),
            label,
            expected,
            actual,
            passed,
        });
    }
    evals
}

fn format_kb(bytes: usize) -> String {
    let kb = bytes as f64 / 1024.0;
    if kb < 10.0 {
        format!("{kb:.2} KB")
    } else if kb < 100.0 {
        format!("{kb:.1} KB")
    } else {
        format!("{kb:.0} KB")
    }
}

fn cmd_list(args: &[String]) -> i32 {
    let Some(target) = args.first() else {
        eprintln!("Error: missing <collection-dir>.\nUsage: tinybadger list <collection-dir>");
        return 1;
    };

    let collection = match load_collection_from_path(Path::new(target)) {
        Ok(col) => col,
        Err(err) => {
            eprintln!("Error: {err}");
            return 1;
        }
    };

    let color = use_color();
    println!(
        "{} ({} request{})",
        paint(&collection.name, "1", color),
        collection.requests.len(),
        if collection.requests.len() == 1 { "" } else { "s" }
    );
    for req in &collection.requests {
        println!(
            "  {:<7}  {:<28}  {}",
            paint(&req.method.to_ascii_uppercase(), "36", color),
            req.name,
            req.url
        );
    }
    0
}

fn cmd_run(args: &[String]) -> i32 {
    let mut collection_arg: Option<String> = None;
    let mut env_arg: Option<String> = None;
    let mut bail = false;
    let mut json_output = false;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--env" | "-e" => {
                i += 1;
                if i >= args.len() {
                    eprintln!("Error: --env requires a name or file path.");
                    return 1;
                }
                env_arg = Some(args[i].clone());
            }
            "--bail" => bail = true,
            "--json" => json_output = true,
            "-h" | "--help" => {
                print_help();
                return 0;
            }
            flag if flag.starts_with('-') => {
                eprintln!("Error: unknown option '{flag}'. Run `tinybadger --help` for usage.");
                return 1;
            }
            pos => {
                if collection_arg.is_none() {
                    collection_arg = Some(pos.to_string());
                } else {
                    eprintln!("Error: unexpected extra argument '{pos}'.");
                    return 1;
                }
            }
        }
        i += 1;
    }

    let Some(collection_path_str) = collection_arg else {
        eprintln!(
            "Error: missing <collection-dir>.\nUsage: tinybadger run <collection-dir> [--env <name-or-path>] [--bail] [--json]"
        );
        return 1;
    };

    let collection_path = Path::new(&collection_path_str);
    let collection = match load_collection_from_path(collection_path) {
        Ok(col) => col,
        Err(err) => {
            eprintln!("Error: {err}");
            return 1;
        }
    };

    let environment = match env_arg {
        Some(spec) => match load_environment_by_name_or_path(collection_path, &spec) {
            Ok(env) => Some(env),
            Err(err) => {
                eprintln!("Error: {err}");
                return 1;
            }
        },
        None => None,
    };

    let client_state = match HttpClientState::new() {
        Ok(state) => state,
        Err(err) => {
            eprintln!("Error: {err}");
            return 1;
        }
    };

    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
    {
        Ok(rt) => rt,
        Err(err) => {
            eprintln!("Error: failed to initialize async runtime: {err}");
            return 1;
        }
    };

    let color = use_color() && !json_output;
    let started = Instant::now();
    let mut results = Vec::new();
    let mut passed_count = 0usize;
    let mut failed_count = 0usize;

    if !json_output {
        let env_suffix = environment
            .as_ref()
            .map(|e| format!(" [env: {}]", e.name))
            .unwrap_or_default();
        println!(
            "Running {}{} ({} request{})\n",
            paint(&collection.name, "1", color),
            env_suffix,
            collection.requests.len(),
            if collection.requests.len() == 1 { "" } else { "s" }
        );
    }

    for req in &collection.requests {
        let payload = resolve_request(req, environment.as_ref());
        let resolved_url = payload.url.clone();
        let method_label = payload.method.to_ascii_uppercase();

        let report = match runtime.block_on(execute_http_request(payload, &client_state)) {
            Ok(resp) => {
                let checks = evaluate_checks(&req.checks, &resp);
                let checks_total = checks.len();
                let checks_passed = checks.iter().filter(|c| c.passed).count();
                let passed = checks_passed == checks_total;

                if !json_output {
                    let badge = if passed {
                        paint("PASS", "32;1", color)
                    } else {
                        paint("FAIL", "31;1", color)
                    };
                    let status_raw = format!("{} {}", resp.status, resp.status_text);
                    let status_color = match resp.status {
                        200..=299 => "32",
                        300..=399 => "36",
                        400..=499 => "33",
                        _ => "31",
                    };
                    let checks_label = if checks_total > 0 {
                        format!("  {checks_passed}/{checks_total} checks")
                    } else {
                        String::new()
                    };
                    println!(
                        "{badge}  {method_label:<7}  {}  {}  {}ms  {}{}",
                        req.name,
                        paint(&status_raw, status_color, color),
                        resp.latency_ms,
                        format_kb(resp.size_bytes),
                        checks_label
                    );
                    for chk in &checks {
                        if !chk.passed {
                            println!(
                                "      {} {} {} (actual: {})",
                                paint("✗", "31", color),
                                chk.label,
                                chk.expected,
                                chk.actual
                            );
                        }
                    }
                }

                RequestRunReport {
                    id: req.id.clone(),
                    name: req.name.clone(),
                    method: method_label,
                    url: resolved_url,
                    status: Some(resp.status),
                    status_text: Some(resp.status_text),
                    latency_ms: Some(resp.latency_ms),
                    size_bytes: Some(resp.size_bytes),
                    checks_passed,
                    checks_total,
                    checks,
                    error: None,
                    passed,
                }
            }
            Err(err) => {
                if !json_output {
                    println!(
                        "{}  {method_label:<7}  {}  {}",
                        paint("FAIL", "31;1", color),
                        req.name,
                        paint(&err, "31", color)
                    );
                }

                RequestRunReport {
                    id: req.id.clone(),
                    name: req.name.clone(),
                    method: method_label,
                    url: resolved_url,
                    status: None,
                    status_text: None,
                    latency_ms: None,
                    size_bytes: None,
                    checks_passed: 0,
                    checks_total: req.checks.iter().filter(|c| c.enabled).count(),
                    checks: Vec::new(),
                    error: Some(err),
                    passed: false,
                }
            }
        };

        if report.passed {
            passed_count += 1;
        } else {
            failed_count += 1;
        }

        let should_bail = bail && !report.passed;
        results.push(report);
        if should_bail {
            break;
        }
    }

    let duration_ms = started.elapsed().as_millis() as u64;
    let total = results.len();

    if json_output {
        let summary = CollectionRunReport {
            collection: collection.name,
            environment: environment.map(|e| e.name),
            total,
            passed: passed_count,
            failed: failed_count,
            duration_ms,
            results,
        };
        match serde_json::to_string_pretty(&summary) {
            Ok(text) => println!("{text}"),
            Err(err) => {
                eprintln!("Error: failed to serialize JSON report: {err}");
                return 1;
            }
        }
    } else {
        println!(
            "\nDone in {}ms: {} passed, {} failed ({} total)",
            duration_ms, passed_count, failed_count, total
        );
    }

    if failed_count > 0 { 1 } else { 0 }
}

/// Inspects process CLI args. Returns `Some(exit_code)` if a headless CLI subcommand
/// was handled, or `None` to launch the normal TinyBadger desktop GUI.
pub fn maybe_run_cli() -> Option<i32> {
    let args: Vec<String> = env::args().skip(1).collect();
    let first = args.first()?;

    match first.as_str() {
        "-h" | "--help" | "help" => {
            print_help();
            Some(0)
        }
        "-V" | "--version" | "version" => {
            println!("tinybadger {VERSION}");
            Some(0)
        }
        "list" => Some(cmd_list(&args[1..])),
        "run" => Some(cmd_run(&args[1..])),
        _ => None,
    }
}
