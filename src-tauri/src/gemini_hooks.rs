// Gemini CLI hook installation — same rules as hooks.rs (Claude Code):
// read %USERPROFILE%\.gemini\settings.json, take a dated backup, merge without
// touching anybody else's hooks, show the diff, and write only after an
// explicit click. Uninstall removes Emery's entries and nothing else.
//
// Gemini CLI names its events differently; each entry passes the matching
// Claude-style name on the command line and the relay normalises the payload.

use std::path::{Path, PathBuf};

use serde_json::{json, Map, Value};

use crate::hooks::{fingerprint, parse_settings, pretty, stamp, unified_diff, write_like, HookPreview, HookStatus};
use crate::{platform, settings};

/// (Gemini event, normalised event, timeout in milliseconds)
const EVENTS: &[(&str, &str, u64)] = &[
    ("SessionStart", "SessionStart", 10_000),
    ("SessionEnd", "SessionEnd", 10_000),
    ("BeforeTool", "PreToolUse", 5_000),
    ("AfterTool", "PostToolUse", 5_000),
    ("BeforeAgent", "UserPromptSubmit", 5_000),
    ("AfterAgent", "Stop", 60_000), // may be held for a fix (fix.rs)
];

const MARKER: &str = "emery-hook";

pub fn settings_path() -> PathBuf {
    platform::home_dir().join(".gemini").join("settings.json")
}

fn read_settings() -> Result<Value, String> {
    let path = settings_path();
    match std::fs::read(&path) {
        Ok(bytes) => parse_settings(&bytes, &path.display().to_string()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(err) => Err(format!("Can't read {}: {err}", path.display())),
    }
}

/// Gemini CLI runs hook commands through PowerShell on Windows, where a quoted
/// path followed by arguments is a parse error ("Unexpected token 'agent'").
/// A path without spaces is left bare (works in every shell); a path with
/// spaces gets PowerShell's call operator.
fn hook_command(event: &str) -> String {
    let exe = settings::hook_exe_path().to_string_lossy().to_string();
    if !exe.contains(' ') {
        format!("{exe} --agent gemini {event}")
    } else if cfg!(windows) {
        format!("& '{}' --agent gemini {event}", exe.replace('\'', "''"))
    } else {
        format!("\"{exe}\" --agent gemini {event}")
    }
}

fn group_is_ours(group: &Value) -> bool {
    let in_list = |list: Option<&Vec<Value>>| {
        list.map(|hooks| {
            hooks.iter().any(|h| {
                h.get("command").and_then(Value::as_str).map(|c| c.contains(MARKER)).unwrap_or(false)
            })
        })
        .unwrap_or(false)
    };
    // Grouped entries ({ matcher, hooks: [...] }) and flat ones ({ command }).
    in_list(group.get("hooks").and_then(Value::as_array))
        || group.get("command").and_then(Value::as_str).map(|c| c.contains(MARKER)).unwrap_or(false)
}

fn hooks_object(root: &Map<String, Value>) -> Result<Map<String, Value>, String> {
    match root.get("hooks") {
        None => Ok(Map::new()),
        Some(Value::Object(m)) => Ok(m.clone()),
        Some(_) => Err("~/.gemini/settings.json: \"hooks\" has an unexpected type — Emery won't touch it.".into()),
    }
}

fn merged(existing: &Value) -> Result<Value, String> {
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let mut hooks = hooks_object(&root)?;
    for (gemini_event, normalised, timeout) in EVENTS {
        let mut list = match hooks.get(*gemini_event) {
            None => Vec::new(),
            Some(Value::Array(a)) => a.clone(),
            Some(_) => {
                return Err(format!(
                    "~/.gemini/settings.json: \"hooks\".\"{gemini_event}\" has an unexpected type — Emery won't touch it."
                ))
            }
        };
        list.retain(|g| !group_is_ours(g));
        list.push(json!({
            "matcher": "*",
            "hooks": [{ "type": "command", "command": hook_command(normalised), "timeout": timeout }],
        }));
        hooks.insert((*gemini_event).to_string(), Value::Array(list));
    }
    root.insert("hooks".into(), Value::Object(hooks));
    Ok(Value::Object(root))
}

fn without_ours(existing: &Value) -> Result<Value, String> {
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let hooks = hooks_object(&root)?;
    let mut out = Map::new();
    for (event, value) in hooks {
        match value.as_array() {
            Some(list) => {
                let kept: Vec<Value> = list.iter().filter(|g| !group_is_ours(g)).cloned().collect();
                if !kept.is_empty() {
                    out.insert(event, Value::Array(kept));
                }
            }
            None => {
                out.insert(event, value);
            }
        }
    }
    if out.is_empty() {
        root.remove("hooks");
    } else {
        root.insert("hooks".into(), Value::Object(out));
    }
    Ok(Value::Object(root))
}

fn backup_path() -> PathBuf {
    settings_path().with_file_name(format!("settings.json.bak-{}", stamp()))
}

fn current_fingerprint() -> String {
    match std::fs::read(settings_path()) {
        Ok(bytes) => fingerprint(&bytes),
        Err(_) => fingerprint(b""),
    }
}

pub fn status() -> HookStatus {
    let current = read_settings().unwrap_or_else(|_| json!({}));
    let installed = current
        .get("hooks")
        .and_then(Value::as_object)
        .map(|hooks| hooks.values().filter_map(Value::as_array).flatten().any(group_is_ours))
        .unwrap_or(false);
    let hook_path = settings::hook_exe_path();
    HookStatus {
        installed,
        settings_path: settings_path().to_string_lossy().to_string(),
        hook_ready: hook_path.exists(),
        hook_path: hook_path.to_string_lossy().to_string(),
    }
}

pub fn preview(install: bool) -> Result<HookPreview, String> {
    let current = read_settings()?;
    let next = if install { merged(&current)? } else { without_ours(&current)? };
    Ok(HookPreview {
        diff: unified_diff(&pretty(&current), &pretty(&next)),
        backup: backup_path().to_string_lossy().to_string(),
        settings_path: settings_path().to_string_lossy().to_string(),
        fingerprint: current_fingerprint(),
    })
}

pub fn write(install: bool, expected: &str) -> Result<String, String> {
    let path = settings_path();
    let dir = path.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;

    let current = read_settings()?;
    if current_fingerprint() != expected {
        return Err(format!(
            "{} changed since the preview. Nothing was written — review the new diff.",
            path.display()
        ));
    }
    let next = if install { merged(&current)? } else { without_ours(&current)? };

    let backup = backup_path();
    if path.exists() {
        std::fs::copy(&path, &backup).map_err(|e| format!("backup failed: {e}"))?;
    }
    let mut text = pretty(&next);
    text.push('\n');
    let temp = path.with_extension(format!("json.emery-{}", std::process::id()));
    if let Err(err) = write_like(&temp, &path, text.as_bytes()) {
        let _ = std::fs::remove_file(&temp);
        return Err(format!("write failed: {err}"));
    }
    if let Err(err) = std::fs::rename(&temp, &path) {
        let _ = std::fs::remove_file(&temp);
        return Err(format!("write failed: {err}"));
    }
    Ok(backup.to_string_lossy().to_string())
}
