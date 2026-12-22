use crate::http::{FormDataEntry, KeyValuePair};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const CONFIG_FILE_NAME: &str = "config.json";
const COLLECTIONS_DIR_NAME: &str = "collections";
const COLLECTION_META_FILE: &str = "_collection.json";
const ENVIRONMENTS_DIR_NAME: &str = "environments";
const HISTORY_FILE_NAME: &str = "history.json";
const MAX_HISTORY_ENTRIES: usize = 100;
const MAX_SLUG_LEN: usize = 48;

fn default_enabled() -> bool {
    true
}

fn default_add_to() -> String {
    "header".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AppConfig {
    storage_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AuthConfig {
    None,
    Bearer {
        #[serde(default)]
        token: String,
    },
    Basic {
        #[serde(default)]
        username: String,
        #[serde(default)]
        password: String,
    },
    ApiKey {
        #[serde(default)]
        key: String,
        #[serde(default)]
        value: String,
        #[serde(default = "default_add_to")]
        add_to: String,
    },
}

impl Default for AuthConfig {
    fn default() -> Self {
        Self::None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResponseCheck {
    pub id: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    pub target: String,
    #[serde(default)]
    pub field: String,
    pub operator: String,
    #[serde(default)]
    pub expected: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedRequest {
    pub id: String,
    pub name: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValuePair>,
    #[serde(default)]
    pub headers: Vec<KeyValuePair>,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub body_mode: Option<String>,
    #[serde(default)]
    pub raw_content_type: Option<String>,
    #[serde(default)]
    pub form_urlencoded: Vec<KeyValuePair>,
    #[serde(default)]
    pub form_data: Vec<FormDataEntry>,
    #[serde(default)]
    pub auth: AuthConfig,
    #[serde(default)]
    pub checks: Vec<ResponseCheck>,
    #[serde(default)]
    pub verify_ssl: Option<bool>,
    #[serde(default)]
    pub timeout_sec: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub requests: Vec<SavedRequest>,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CollectionMeta {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub order: Vec<String>,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvVariable {
    pub key: String,
    pub value: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default)]
    pub secret: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Environment {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub variables: Vec<EnvVariable>,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryEntry {
    pub id: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValuePair>,
    #[serde(default)]
    pub headers: Vec<KeyValuePair>,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub body_mode: Option<String>,
    #[serde(default)]
    pub raw_content_type: Option<String>,
    #[serde(default)]
    pub form_urlencoded: Vec<KeyValuePair>,
    #[serde(default)]
    pub form_data: Vec<FormDataEntry>,
    #[serde(default)]
    pub auth: AuthConfig,
    #[serde(default)]
    pub checks: Vec<ResponseCheck>,
    #[serde(default)]
    pub verify_ssl: Option<bool>,
    #[serde(default)]
    pub timeout_sec: Option<u64>,
    #[serde(default)]
    pub status: Option<u16>,
    #[serde(default)]
    pub latency_ms: Option<u64>,
    #[serde(default)]
    pub size_bytes: Option<usize>,
    pub timestamp: u64,
}

fn app_data_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;
    fs::create_dir_all(&dir)
        .map_err(|err| format!("Failed to create app data directory '{}': {err}", dir.display()))?;
    Ok(dir)
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_root(app)?.join(CONFIG_FILE_NAME))
}

fn resolve_storage_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let cfg_path = config_path(app)?;
    let chosen = if cfg_path.exists() {
        let raw = fs::read_to_string(&cfg_path).unwrap_or_default();
        serde_json::from_str::<AppConfig>(&raw)
            .ok()
            .map(|c| c.storage_dir.trim().to_string())
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
    } else {
        None
    };

    let dir = match chosen {
        Some(path) => path,
        None => app_data_root(app)?.join("storage"),
    };

    ensure_storage_layout(&dir)?;
    Ok(dir)
}

fn ensure_storage_layout(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir)
        .map_err(|err| format!("Failed to create storage directory '{}': {err}", dir.display()))?;
    let collections_dir = dir.join(COLLECTIONS_DIR_NAME);
    fs::create_dir_all(&collections_dir).map_err(|err| {
        format!(
            "Failed to create collections directory '{}': {err}",
            collections_dir.display()
        )
    })?;
    let environments_dir = dir.join(ENVIRONMENTS_DIR_NAME);
    fs::create_dir_all(&environments_dir).map_err(|err| {
        format!(
            "Failed to create environments directory '{}': {err}",
            environments_dir.display()
        )
    })?;
    Ok(())
}

fn sanitize_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Item id cannot be empty.".to_string());
    }
    let sanitized: String = trimmed
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    if sanitized.trim_matches('-').is_empty() {
        return Err(format!("Item id '{raw}' contains no valid characters."));
    }
    Ok(sanitized)
}

fn slugify_filename(raw: &str, fallback: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;

    for ch in raw.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
        if slug.len() >= MAX_SLUG_LEN {
            break;
        }
    }

    let cleaned = slug.trim_matches('-').to_string();
    if !cleaned.is_empty() {
        return avoid_reserved_windows_name(&cleaned);
    }

    let fb = sanitize_id(fallback).unwrap_or_else(|_| "item".to_string());
    avoid_reserved_windows_name(&fb.to_ascii_lowercase())
}

fn avoid_reserved_windows_name(name: &str) -> String {
    match name {
        "con" | "prn" | "aux" | "nul" | "com1" | "com2" | "com3" | "com4" | "lpt1" | "lpt2" => {
            format!("{name}-item")
        }
        _ => name.to_string(),
    }
}

fn unique_slug(base: &str, used: &mut HashSet<String>) -> String {
    let mut candidate = base.to_string();
    let mut counter = 2usize;
    while used.contains(&candidate) || candidate == "_collection" {
        candidate = format!("{base}-{counter}");
        counter += 1;
    }
    used.insert(candidate.clone());
    candidate
}

/// Serializes via `serde_json::Value` (backed by `BTreeMap`) so all JSON keys
/// are deterministically alphabetically sorted for clean `git diff`s.
fn write_sorted_pretty_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let sorted_value: Value = serde_json::to_value(value)
        .map_err(|err| format!("Failed to convert value for '{}': {err}", path.display()))?;
    let mut json = serde_json::to_string_pretty(&sorted_value)
        .map_err(|err| format!("Failed to serialize JSON for '{}': {err}", path.display()))?;
    json.push('\n');
    fs::write(path, json)
        .map_err(|err| format!("Failed to write file '{}': {err}", path.display()))
}

pub fn read_collection_folder(folder: &Path) -> Option<Collection> {
    let meta_path = folder.join(COLLECTION_META_FILE);
    if !meta_path.is_file() {
        return None;
    }
    let meta_raw = fs::read_to_string(&meta_path).ok()?;
    let meta: CollectionMeta = serde_json::from_str(&meta_raw).ok()?;

    let mut requests = Vec::new();
    let mut loaded_files = HashSet::new();

    // Load requests in the deterministic order listed inside `_collection.json`
    for entry_name in &meta.order {
        let safe_name = slugify_filename(entry_name, entry_name);
        let file_name = if entry_name.ends_with(".json") {
            entry_name.clone()
        } else {
            format!("{safe_name}.json")
        };
        let req_path = folder.join(&file_name);
        if !req_path.is_file() {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&req_path) {
            if let Ok(req) = serde_json::from_str::<SavedRequest>(&raw) {
                loaded_files.insert(file_name);
                requests.push(req);
            }
        }
    }

    // Pick up any additional `.json` request files added manually or via git merge
    if let Ok(entries) = fs::read_dir(folder) {
        let mut extra_paths: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.is_file()
                    && p.extension().and_then(|s| s.to_str()) == Some("json")
                    && p.file_name().and_then(|s| s.to_str()) != Some(COLLECTION_META_FILE)
            })
            .collect();
        extra_paths.sort();

        for path in extra_paths {
            let Some(fname) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if loaded_files.contains(fname) {
                continue;
            }
            if let Ok(raw) = fs::read_to_string(&path) {
                if let Ok(req) = serde_json::from_str::<SavedRequest>(&raw) {
                    requests.push(req);
                }
            }
        }
    }

    Some(Collection {
        id: meta.id,
        name: meta.name,
        requests,
        updated_at: meta.updated_at,
    })
}

fn find_collection_folder_by_id(collections_dir: &Path, id: &str) -> Option<PathBuf> {
    let entries = fs::read_dir(collections_dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let meta_path = path.join(COLLECTION_META_FILE);
        let Ok(raw) = fs::read_to_string(&meta_path) else {
            continue;
        };
        if let Ok(meta) = serde_json::from_str::<CollectionMeta>(&raw) {
            if meta.id == id {
                return Some(path);
            }
        }
    }
    None
}

pub fn load_collection_from_path(path: &Path) -> Result<Collection, String> {
    if path.is_dir() {
        return read_collection_folder(path).ok_or_else(|| {
            format!(
                "Directory '{}' does not contain a valid '{COLLECTION_META_FILE}'.",
                path.display()
            )
        });
    }
    if path.is_file() {
        let raw = fs::read_to_string(path).map_err(|err| {
            format!("Failed to read collection file '{}': {err}", path.display())
        })?;
        return serde_json::from_str::<Collection>(&raw).map_err(|err| {
            format!("Failed to parse collection JSON '{}': {err}", path.display())
        });
    }
    Err(format!("Collection path '{}' does not exist.", path.display()))
}

pub fn load_environment_by_name_or_path(
    collection_path: &Path,
    spec: &str,
) -> Result<Environment, String> {
    let trimmed = spec.trim();
    if trimmed.is_empty() {
        return Err("Environment name or path cannot be empty.".to_string());
    }

    let direct = Path::new(trimmed);
    if direct.is_file() {
        let raw = fs::read_to_string(direct).map_err(|err| {
            format!("Failed to read environment file '{}': {err}", direct.display())
        })?;
        return serde_json::from_str::<Environment>(&raw).map_err(|err| {
            format!("Failed to parse environment JSON '{}': {err}", direct.display())
        });
    }

    let mut search_dirs: Vec<PathBuf> = Vec::new();
    // Typical layout: <workspace>/collections/<collection-slug> -> <workspace>/environments
    if let Some(parent) = collection_path.parent() {
        search_dirs.push(parent.join(ENVIRONMENTS_DIR_NAME));
        if let Some(grandparent) = parent.parent() {
            search_dirs.push(grandparent.join(ENVIRONMENTS_DIR_NAME));
        }
    }
    search_dirs.push(PathBuf::from(ENVIRONMENTS_DIR_NAME));

    let needle = trimmed.to_ascii_lowercase();
    for env_dir in search_dirs {
        if !env_dir.is_dir() {
            continue;
        }
        let Ok(entries) = fs::read_dir(&env_dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            let Ok(raw) = fs::read_to_string(&path) else {
                continue;
            };
            let Ok(env) = serde_json::from_str::<Environment>(&raw) else {
                continue;
            };
            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if env.name.to_ascii_lowercase() == needle
                || env.id.to_ascii_lowercase() == needle
                || stem == needle
            {
                return Ok(env);
            }
        }
    }

    Err(format!(
        "Environment '{trimmed}' not found as a file path or inside nearby environments/ folders."
    ))
}

#[tauri::command]
pub fn get_storage_dir(app: AppHandle) -> Result<String, String> {
    let dir = resolve_storage_dir(&app)?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn set_storage_dir(app: AppHandle, path: String) -> Result<String, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Storage directory path cannot be empty.".to_string());
    }
    let target = PathBuf::from(trimmed);
    if !target.is_absolute() {
        return Err("Storage directory path must be absolute.".to_string());
    }
    ensure_storage_layout(&target)?;

    let cfg_path = config_path(&app)?;
    let cfg = AppConfig {
        storage_dir: target.to_string_lossy().into_owned(),
    };
    write_sorted_pretty_json(&cfg_path, &cfg)?;
    Ok(cfg.storage_dir)
}

#[tauri::command]
pub fn load_collections(app: AppHandle) -> Result<Vec<Collection>, String> {
    let dir = resolve_storage_dir(&app)?.join(COLLECTIONS_DIR_NAME);
    let mut collections = Vec::new();
    let mut seen_ids = HashSet::new();

    let entries = fs::read_dir(&dir).map_err(|err| {
        format!(
            "Failed to read collections directory '{}': {err}",
            dir.display()
        )
    })?;

    let mut paths: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
    paths.sort();

    // 1. Load v0.4 Git-friendly folder-per-collection format
    for path in &paths {
        if !path.is_dir() {
            continue;
        }
        if let Some(collection) = read_collection_folder(path) {
            seen_ids.insert(collection.id.clone());
            collections.push(collection);
        }
    }

    // 2. Backwards compatibility: load legacy single-file collections from v0.1–v0.3
    for path in &paths {
        if !path.is_file() || path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(path) else {
            continue;
        };
        if let Ok(collection) = serde_json::from_str::<Collection>(&raw) {
            if !seen_ids.contains(&collection.id) {
                seen_ids.insert(collection.id.clone());
                collections.push(collection);
            }
        }
    }

    collections.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(collections)
}

#[tauri::command]
pub fn save_collection(app: AppHandle, collection: Collection) -> Result<String, String> {
    let safe_id = sanitize_id(&collection.id)?;
    let collections_dir = resolve_storage_dir(&app)?.join(COLLECTIONS_DIR_NAME);

    // Reuse existing folder if this collection ID already has one; otherwise create a readable slug folder
    let folder = match find_collection_folder_by_id(&collections_dir, &collection.id) {
        Some(existing) => existing,
        None => {
            let base_slug = slugify_filename(&collection.name, &safe_id);
            let mut candidate = collections_dir.join(&base_slug);
            let mut counter = 2usize;
            while candidate.exists() && candidate.is_dir() {
                // Only reuse if it matches our ID (checked above); otherwise append suffix
                candidate = collections_dir.join(format!("{base_slug}-{counter}"));
                counter += 1;
            }
            candidate
        }
    };

    fs::create_dir_all(&folder).map_err(|err| {
        format!(
            "Failed to create collection directory '{}': {err}",
            folder.display()
        )
    })?;

    let mut used_slugs = HashSet::new();
    let mut order = Vec::with_capacity(collection.requests.len());
    let mut active_files = HashSet::new();

    for req in &collection.requests {
        let base_req_slug = slugify_filename(&req.name, &req.id);
        let req_slug = unique_slug(&base_req_slug, &mut used_slugs);
        let file_name = format!("{req_slug}.json");
        let req_path = folder.join(&file_name);
        write_sorted_pretty_json(&req_path, req)?;
        order.push(req_slug);
        active_files.insert(file_name);
    }

    let meta = CollectionMeta {
        id: collection.id.clone(),
        name: collection.name.clone(),
        order,
        updated_at: collection.updated_at,
    };
    write_sorted_pretty_json(&folder.join(COLLECTION_META_FILE), &meta)?;

    // Clean up removed or renamed request files inside this collection folder
    if let Ok(entries) = fs::read_dir(&folder) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() || path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            let Some(fname) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if fname != COLLECTION_META_FILE && !active_files.contains(fname) {
                let _ = fs::remove_file(&path);
            }
        }
    }

    // Remove legacy monolithic file once migrated to folder format
    let legacy_file = collections_dir.join(format!("{safe_id}.json"));
    if legacy_file.is_file() {
        let _ = fs::remove_file(&legacy_file);
    }

    Ok(folder.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn delete_collection(app: AppHandle, id: String) -> Result<(), String> {
    let safe_id = sanitize_id(&id)?;
    let collections_dir = resolve_storage_dir(&app)?.join(COLLECTIONS_DIR_NAME);

    if let Some(folder) = find_collection_folder_by_id(&collections_dir, &id) {
        fs::remove_dir_all(&folder).map_err(|err| {
            format!(
                "Failed to delete collection directory '{}': {err}",
                folder.display()
            )
        })?;
    }

    let legacy_file = collections_dir.join(format!("{safe_id}.json"));
    if legacy_file.is_file() {
        fs::remove_file(&legacy_file).map_err(|err| {
            format!(
                "Failed to delete collection '{}': {err}",
                legacy_file.display()
            )
        })?;
    }

    Ok(())
}

#[tauri::command]
pub fn load_environments(app: AppHandle) -> Result<Vec<Environment>, String> {
    let dir = resolve_storage_dir(&app)?.join(ENVIRONMENTS_DIR_NAME);
    let mut environments = Vec::new();

    let entries = fs::read_dir(&dir).map_err(|err| {
        format!(
            "Failed to read environments directory '{}': {err}",
            dir.display()
        )
    })?;

    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        if let Ok(env) = serde_json::from_str::<Environment>(&raw) {
            environments.push(env);
        }
    }

    environments.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(environments)
}

#[tauri::command]
pub fn save_environment(app: AppHandle, environment: Environment) -> Result<String, String> {
    let safe_id = sanitize_id(&environment.id)?;
    let dir = resolve_storage_dir(&app)?.join(ENVIRONMENTS_DIR_NAME);
    let file_path = dir.join(format!("{safe_id}.json"));
    write_sorted_pretty_json(&file_path, &environment)?;
    Ok(file_path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn delete_environment(app: AppHandle, id: String) -> Result<(), String> {
    let safe_id = sanitize_id(&id)?;
    let file_path = resolve_storage_dir(&app)?
        .join(ENVIRONMENTS_DIR_NAME)
        .join(format!("{safe_id}.json"));
    if file_path.exists() {
        fs::remove_file(&file_path).map_err(|err| {
            format!(
                "Failed to delete environment '{}': {err}",
                file_path.display()
            )
        })?;
    }
    Ok(())
}

#[tauri::command]
pub fn load_history(app: AppHandle) -> Result<Vec<HistoryEntry>, String> {
    let file_path = resolve_storage_dir(&app)?.join(HISTORY_FILE_NAME);
    if !file_path.exists() {
        return Ok(Vec::new());
    }
    let raw = fs::read_to_string(&file_path).map_err(|err| {
        format!(
            "Failed to read history file '{}': {err}",
            file_path.display()
        )
    })?;
    let mut entries: Vec<HistoryEntry> = serde_json::from_str(&raw).unwrap_or_default();
    entries.truncate(MAX_HISTORY_ENTRIES);
    Ok(entries)
}

#[tauri::command]
pub fn save_history(app: AppHandle, mut entries: Vec<HistoryEntry>) -> Result<String, String> {
    let file_path = resolve_storage_dir(&app)?.join(HISTORY_FILE_NAME);
    entries.truncate(MAX_HISTORY_ENTRIES);
    write_sorted_pretty_json(&file_path, &entries)?;
    Ok(file_path.to_string_lossy().into_owned())
}
