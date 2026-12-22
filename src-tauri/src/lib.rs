pub mod cli;
mod git;
pub mod http;
mod metrics;
pub mod storage;

use http::HttpClientState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client_state = HttpClientState::new().unwrap_or_else(|err| {
        eprintln!("Warning: failed to initialize shared HTTP client: {err}");
        HttpClientState::empty()
    });

    tauri::Builder::default()
        .manage(client_state)
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            http::send_http_request,
            git::get_git_status,
            git::ensure_secret_gitignore,
            metrics::get_memory_usage_mb,
            storage::get_storage_dir,
            storage::set_storage_dir,
            storage::load_collections,
            storage::save_collection,
            storage::delete_collection,
            storage::load_environments,
            storage::save_environment,
            storage::delete_environment,
            storage::load_history,
            storage::save_history,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TinyBadger");
}
