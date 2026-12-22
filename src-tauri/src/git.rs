use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const SECRET_IGNORE_PATTERNS: &[&str] = &["environments/*.local.json", "*.secret.json"];

#[derive(Debug, Clone, Serialize)]
pub struct GitStatusSummary {
    pub is_repo: bool,
    pub branch: Option<String>,
    pub files: HashMap<String, String>,
    pub secrets_ignored: bool,
}

impl GitStatusSummary {
    fn not_a_repo() -> Self {
        Self {
            is_repo: false,
            branch: None,
            files: HashMap::new(),
            secrets_ignored: false,
        }
    }
}

fn unquote_git_path(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.starts_with('"') && trimmed.ends_with('"') && trimmed.len() >= 2 {
        return trimmed[1..trimmed.len() - 1].replace("\\\"", "\"");
    }
    trimmed.to_string()
}

fn parse_porcelain_status(x: char, y: char) -> &'static str {
    if x == '?' && y == '?' {
        "untracked"
    } else if x == 'D' || y == 'D' {
        "deleted"
    } else if x != ' ' && y == ' ' {
        "staged"
    } else {
        "modified"
    }
}

fn git_repo_root(workspace: &Path) -> Option<PathBuf> {
    let output = Command::new("git")
        .arg("-C")
        .arg(workspace)
        .args(["rev-parse", "--show-toplevel"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let root = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if root.is_empty() {
        None
    } else {
        Some(PathBuf::from(root))
    }
}

fn has_secret_gitignore_rules(workspace: &Path, repo_root: &Path) -> bool {
    let mut candidates = vec![workspace.join(".gitignore")];
    if repo_root != workspace {
        candidates.push(repo_root.join(".gitignore"));
    }

    let mut content = String::new();
    for path in candidates {
        if let Ok(raw) = fs::read_to_string(path) {
            content.push_str(&raw);
            content.push('\n');
        }
    }

    let lines: Vec<&str> = content
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .collect();

    if lines.iter().any(|l| *l == "environments/" || *l == "environments") {
        return true;
    }

    SECRET_IGNORE_PATTERNS
        .iter()
        .all(|pattern| lines.contains(pattern))
}

#[tauri::command]
pub fn get_git_status(workspace_path: String) -> Result<GitStatusSummary, String> {
    let trimmed = workspace_path.trim();
    if trimmed.is_empty() {
        return Ok(GitStatusSummary::not_a_repo());
    }

    let workspace = Path::new(trimmed);
    if !workspace.is_dir() {
        return Ok(GitStatusSummary::not_a_repo());
    }

    let Some(repo_root) = git_repo_root(workspace) else {
        return Ok(GitStatusSummary::not_a_repo());
    };

    let branch_output = Command::new("git")
        .arg("-C")
        .arg(workspace)
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .output()
        .ok();

    let branch = branch_output.and_then(|out| {
        if !out.status.success() {
            return None;
        }
        let name = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if name.is_empty() {
            None
        } else {
            Some(name)
        }
    });

    let status_output = Command::new("git")
        .arg("-C")
        .arg(workspace)
        .args(["status", "--porcelain=v1", "-uall"])
        .output()
        .ok();

    let workspace_canon = fs::canonicalize(workspace).unwrap_or_else(|_| workspace.to_path_buf());
    let repo_canon = fs::canonicalize(&repo_root).unwrap_or_else(|_| repo_root.clone());

    let mut files = HashMap::new();
    if let Some(out) = status_output {
        if out.status.success() {
            let stdout = String::from_utf8_lossy(&out.stdout);
            for line in stdout.lines() {
                if line.len() < 4 {
                    continue;
                }
                let mut chars = line.chars();
                let x = chars.next().unwrap_or(' ');
                let y = chars.next().unwrap_or(' ');
                let raw_path_part = &line[3..];
                let rel_to_repo = if let Some((_, new_path)) = raw_path_part.split_once(" -> ") {
                    unquote_git_path(new_path)
                } else {
                    unquote_git_path(raw_path_part)
                };

                let abs_path = repo_canon.join(&rel_to_repo);
                let normalized_key = if let Ok(rel_to_ws) = abs_path.strip_prefix(&workspace_canon) {
                    rel_to_ws.to_string_lossy().replace('\\', "/")
                } else {
                    continue;
                };

                if !normalized_key.is_empty() {
                    files.insert(
                        normalized_key,
                        parse_porcelain_status(x, y).to_string(),
                    );
                }
            }
        }
    }

    let secrets_ignored = has_secret_gitignore_rules(&workspace_canon, &repo_canon);

    Ok(GitStatusSummary {
        is_repo: true,
        branch,
        files,
        secrets_ignored,
    })
}

#[tauri::command]
pub fn ensure_secret_gitignore(workspace_path: String) -> Result<bool, String> {
    let trimmed = workspace_path.trim();
    if trimmed.is_empty() {
        return Err("Workspace path cannot be empty.".to_string());
    }

    let workspace = Path::new(trimmed);
    if !workspace.is_dir() {
        return Err(format!(
            "Workspace directory '{}' does not exist.",
            workspace.display()
        ));
    }

    let gitignore_path = workspace.join(".gitignore");
    let existing = if gitignore_path.is_file() {
        fs::read_to_string(&gitignore_path)
            .map_err(|err| format!("Failed to read .gitignore: {err}"))?
    } else {
        String::new()
    };

    let existing_lines: Vec<&str> = existing.lines().map(str::trim).collect();
    let missing: Vec<&str> = SECRET_IGNORE_PATTERNS
        .iter()
        .copied()
        .filter(|pattern| !existing_lines.contains(pattern))
        .collect();

    if missing.is_empty() {
        return Ok(false);
    }

    let mut updated = existing;
    if !updated.is_empty() && !updated.ends_with('\n') {
        updated.push('\n');
    }
    if !updated.is_empty() {
        updated.push('\n');
    }
    updated.push_str("# TinyBadger local secret files\n");
    for pattern in missing {
        updated.push_str(pattern);
        updated.push('\n');
    }

    fs::write(&gitignore_path, updated)
        .map_err(|err| format!("Failed to update '{}': {err}", gitignore_path.display()))?;

    Ok(true)
}
