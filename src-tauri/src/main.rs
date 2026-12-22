// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Some(exit_code) = tinybadger_lib::cli::maybe_run_cli() {
        std::process::exit(exit_code);
    }
    tinybadger_lib::run()
}
