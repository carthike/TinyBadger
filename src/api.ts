import { invoke } from "@tauri-apps/api/core";
import type {
  Collection,
  Environment,
  GitStatusSummary,
  HistoryEntry,
  HttpRequestPayload,
  HttpResponsePayload,
} from "./types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function sendHttpRequest(
  req: HttpRequestPayload,
): Promise<HttpResponsePayload> {
  return invoke<HttpResponsePayload>("send_http_request", { req });
}

export async function getStorageDir(): Promise<string> {
  return invoke<string>("get_storage_dir");
}

export async function setStorageDir(path: string): Promise<string> {
  return invoke<string>("set_storage_dir", { path });
}

export async function loadCollections(): Promise<Collection[]> {
  return invoke<Collection[]>("load_collections");
}

export async function saveCollection(collection: Collection): Promise<string> {
  return invoke<string>("save_collection", { collection });
}

export async function deleteCollection(id: string): Promise<void> {
  return invoke<void>("delete_collection", { id });
}

export async function loadEnvironments(): Promise<Environment[]> {
  return invoke<Environment[]>("load_environments");
}

export async function saveEnvironment(environment: Environment): Promise<string> {
  return invoke<string>("save_environment", { environment });
}

export async function deleteEnvironment(id: string): Promise<void> {
  return invoke<void>("delete_environment", { id });
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  return invoke<HistoryEntry[]>("load_history");
}

export async function saveHistory(entries: HistoryEntry[]): Promise<string> {
  return invoke<string>("save_history", { entries });
}

export async function getMemoryUsageMb(): Promise<number> {
  return invoke<number>("get_memory_usage_mb");
}

export async function getGitStatus(
  workspacePath: string,
): Promise<GitStatusSummary> {
  return invoke<GitStatusSummary>("get_git_status", { workspacePath });
}

export async function ensureSecretGitignore(
  workspacePath: string,
): Promise<boolean> {
  return invoke<boolean>("ensure_secret_gitignore", { workspacePath });
}
