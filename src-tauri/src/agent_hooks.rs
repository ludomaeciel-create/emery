// Hooks for more coding agents: Antigravity (Google's CLI `agy`, the
// Antigravity 2.0 desktop app and the IDE all read the same file) and Cursor.
// Same rules as hooks.rs and gemini_hooks.rs: read the file, take a dated
// backup, merge without touching anybody else's hooks, show the diff, and
// write only after an explicit click. Uninstall removes Emery's entries only.
//
// Each agent names its events differently. Every hook command passes
// `--agent <name>` and the agent's own event name; the relay (emery-hook)
// turns the payload into the Claude Code shape the island already knows,
// and answers in the agent's own format.
//
// Antigravity: ~/.gemini/config/hooks.json — { "<hook name>": { "<Event>": [...] } }
//   https://antigravity.google/docs/hooks/  (timeouts in seconds)
// Cursor:      ~/.cursor/hooks.json — { "version": 1, "hooks": { "<event>": [...] } }
//   https://cursor.com/docs/hooks          (timeouts in seconds)

use std::path::{Path, PathBuf};

use serde_json::{json, Map, Value};

use crate::hooks::{fingerprint, parse_settings, pretty, stamp, unified_diff, write_like, HookPreview, HookStatus};
use crate::{platform, settings};

const MARKER: &str = "emery-hook";
/// Antigravity's hooks file is keyed by hook name: this one is ours.
const ANTIGRAVITY_KEY: &str = "emery";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Agent {
    Antigravity,
    Cursor,
}

impl Agent {
    pub fn parse(name: &str) -> Result<Agent, String> {
        match name {
            "antigravity" => Ok(Agent::Antigravity),
            "cursor" => Ok(Agent::Cursor),
            other => Err(format!("Unknown agent: {other}")),
        }
    }

    fn id(self) -> &'static str {
        match self {
            Agent::Antigravity => "antigravity",
            Agent::Cursor => "cursor",
        }
    }

    pub fn path(self) -> PathBuf {
        let home = platform::home_dir();
        match self {
            Agent::Antigravity => home.join(".gemini").join("config").join("hooks.json"),
            Agent::Cursor => home.join(".cursor").join("hooks.json"),
        }
    }
}

/// The relay's path in a form every shell accepts. On Windows a path with a
/// space ("C:\Users\Ana Lima\…") becomes its short 8.3 form, which has none;
/// if that's not available the path is double-quoted (cmd and sh accept it).
fn exe_for_command() -> String {
    let exe = settings::hook_exe_path();
    let text = exe.to_string_lossy().to_string();
    if !text.contains(' ') {
        return text;
    }
    // Shorten the folder only: the short form of the file name itself would be
    // "EMERY-~1.EXE", which loses the "emery-hook" marker is_ours() looks for
    // (uninstall would miss it, and every install would add another copy).
    let short = exe.parent().and_then(short_path).zip(exe.file_name()).map(|(dir, name)| {
        let name = name.to_string_lossy();
        if dir.ends_with(['\\', '/']) { format!("{dir}{name}") } else { format!("{dir}\\{name}") }
    });
    match short {
        Some(short) if !short.contains(' ') && short.contains(MARKER) => short,
        _ => format!("\"{text}\""),
    }
}

#[cfg(windows)]
fn short_path(path: &Path) -> Option<String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetShortPathNameW;

    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    let mut buf = vec![0u16; 1024];
    // SAFETY: `wide` is NUL-terminated and outlives the call; the buffer is ours.
    let n = unsafe { GetShortPathNameW(PCWSTR(wide.as_ptr()), Some(&mut buf)) } as usize;
    if n == 0 || n >= buf.len() {
        return None;
    }
    Some(String::from_utf16_lossy(&buf[..n]))
}

#[cfg(not(windows))]
fn short_path(_path: &Path) -> Option<String> {
    None
}

fn command(agent: Agent, event: &str) -> String {
    format!("{} --agent {} {event}", exe_for_command(), agent.id())
}

fn is_ours(entry: &Value) -> bool {
    let has = |v: &Value| v.get("command").and_then(Value::as_str).map(|c| c.contains(MARKER)).unwrap_or(false);
    has(entry)
        || entry
            .get("hooks")
            .and_then(Value::as_array)
            .map(|list| list.iter().any(has))
            .unwrap_or(false)
}

// ── Antigravity ───────────────────────────────────────────────────────────────

/// Our named hook. PreToolUse only watches the shell tool: a matcher that
/// doesn't match means no hook at all, never an extra question on other tools.
fn antigravity_block() -> Value {
    let a = Agent::Antigravity;
    json!({
        "PreInvocation": [{ "type": "command", "command": command(a, "PreInvocation"), "timeout": 5 }],
        "PreToolUse": [{
            "matcher": "run_command",
            "hooks": [{ "type": "command", "command": command(a, "PreToolUse"), "timeout": 5 }],
        }],
        "PostToolUse": [{
            "matcher": ".*",
            "hooks": [{ "type": "command", "command": command(a, "PostToolUse"), "timeout": 5 }],
        }],
        // May be held while Emery's "Fix it" offer is on screen (fix.rs).
        "Stop": [{ "type": "command", "command": command(a, "Stop"), "timeout": 60 }],
    })
}

fn antigravity_merged(existing: &Value) -> Result<Value, String> {
    let mut root = root_object(existing, Agent::Antigravity)?;
    // A hook somebody else named "emery" is theirs: never overwrite it.
    if let Some(block) = root.get(ANTIGRAVITY_KEY) {
        if !antigravity_is_ours(block) {
            return Err(format!(
                "{} already has a hook called \"{ANTIGRAVITY_KEY}\" that isn't Emery's — Emery won't replace it.",
                Agent::Antigravity.path().display()
            ));
        }
    }
    root.insert(ANTIGRAVITY_KEY.into(), antigravity_block());
    Ok(Value::Object(root))
}

fn antigravity_without(existing: &Value) -> Result<Value, String> {
    let mut root = root_object(existing, Agent::Antigravity)?;
    // Only remove the "emery" entry when it really is ours.
    if root.get(ANTIGRAVITY_KEY).map(antigravity_is_ours).unwrap_or(false) {
        root.remove(ANTIGRAVITY_KEY);
    }
    Ok(Value::Object(root))
}

fn antigravity_is_ours(block: &Value) -> bool {
    block
        .as_object()
        .map(|events| events.values().filter_map(Value::as_array).flatten().any(is_ours))
        .unwrap_or(false)
}

// ── Cursor ────────────────────────────────────────────────────────────────────

/// (Cursor event, timeout in seconds)
const CURSOR_EVENTS: &[(&str, u64)] = &[
    ("sessionStart", 10),
    ("sessionEnd", 10),
    ("beforeSubmitPrompt", 5),
    ("beforeShellExecution", 5),
    ("postToolUse", 5),
    ("postToolUseFailure", 5),
    ("stop", 60),
];

fn cursor_hooks(root: &Map<String, Value>) -> Result<Map<String, Value>, String> {
    match root.get("hooks") {
        None => Ok(Map::new()),
        Some(Value::Object(m)) => Ok(m.clone()),
        Some(_) => Err("~/.cursor/hooks.json: \"hooks\" has an unexpected type — Emery won't touch it.".into()),
    }
}

fn cursor_merged(existing: &Value) -> Result<Value, String> {
    let mut root = root_object(existing, Agent::Cursor)?;
    let mut hooks = cursor_hooks(&root)?;
    for (event, timeout) in CURSOR_EVENTS {
        let mut list = match hooks.get(*event) {
            None => Vec::new(),
            Some(Value::Array(a)) => a.clone(),
            Some(_) => {
                return Err(format!(
                    "~/.cursor/hooks.json: \"hooks\".\"{event}\" has an unexpected type — Emery won't touch it."
                ))
            }
        };
        list.retain(|e| !is_ours(e));
        list.push(json!({ "command": command(Agent::Cursor, event), "timeout": timeout }));
        hooks.insert((*event).to_string(), Value::Array(list));
    }
    if !root.contains_key("version") {
        root.insert("version".into(), json!(1));
    }
    root.insert("hooks".into(), Value::Object(hooks));
    Ok(Value::Object(root))
}

fn cursor_without(existing: &Value) -> Result<Value, String> {
    let mut root = root_object(existing, Agent::Cursor)?;
    let hooks = cursor_hooks(&root)?;
    let mut out = Map::new();
    for (event, value) in hooks {
        match value.as_array() {
            Some(list) => {
                let kept: Vec<Value> = list.iter().filter(|e| !is_ours(e)).cloned().collect();
                if !kept.is_empty() {
                    out.insert(event, Value::Array(kept));
                }
            }
            None => {
                out.insert(event, value);
            }
        }
    }
    root.insert("hooks".into(), Value::Object(out));
    Ok(Value::Object(root))
}

// ── Shared ────────────────────────────────────────────────────────────────────

fn root_object(existing: &Value, agent: Agent) -> Result<Map<String, Value>, String> {
    match existing {
        Value::Object(m) => Ok(m.clone()),
        Value::Null => Ok(Map::new()),
        _ => Err(format!("{} isn't a JSON object — Emery won't touch it.", agent.path().display())),
    }
}

fn next(agent: Agent, current: &Value, install: bool) -> Result<Value, String> {
    match (agent, install) {
        (Agent::Antigravity, true) => antigravity_merged(current),
        (Agent::Antigravity, false) => antigravity_without(current),
        (Agent::Cursor, true) => cursor_merged(current),
        (Agent::Cursor, false) => cursor_without(current),
    }
}

fn installed_in(agent: Agent, current: &Value) -> bool {
    match agent {
        Agent::Antigravity => current.get(ANTIGRAVITY_KEY).map(antigravity_is_ours).unwrap_or(false),
        Agent::Cursor => current
            .get("hooks")
            .and_then(Value::as_object)
            .map(|h| h.values().filter_map(Value::as_array).flatten().any(is_ours))
            .unwrap_or(false),
    }
}

fn read(agent: Agent) -> Result<Value, String> {
    let path = agent.path();
    match std::fs::read(&path) {
        Ok(bytes) => parse_settings(&bytes, &path.display().to_string()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(err) => Err(format!("Can't read {}: {err}", path.display())),
    }
}

fn current_fingerprint(agent: Agent) -> String {
    match std::fs::read(agent.path()) {
        Ok(bytes) => fingerprint(&bytes),
        Err(_) => fingerprint(b""),
    }
}

fn backup_path(agent: Agent) -> PathBuf {
    agent.path().with_file_name(format!("hooks.json.bak-{}", stamp()))
}

pub fn status(agent: Agent) -> HookStatus {
    let current = read(agent).unwrap_or_else(|_| json!({}));
    let hook_path = settings::hook_exe_path();
    HookStatus {
        installed: installed_in(agent, &current),
        settings_path: agent.path().to_string_lossy().to_string(),
        hook_ready: hook_path.exists(),
        hook_path: hook_path.to_string_lossy().to_string(),
    }
}

pub fn preview(agent: Agent, install: bool) -> Result<HookPreview, String> {
    let current = read(agent)?;
    let next = next(agent, &current, install)?;
    Ok(HookPreview {
        diff: unified_diff(&pretty(&current), &pretty(&next)),
        backup: backup_path(agent).to_string_lossy().to_string(),
        settings_path: agent.path().to_string_lossy().to_string(),
        fingerprint: current_fingerprint(agent),
    })
}

pub fn write(agent: Agent, install: bool, expected: &str) -> Result<String, String> {
    let path = agent.path();
    let dir = path.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;

    let current = read(agent)?;
    if current_fingerprint(agent) != expected {
        return Err(format!(
            "{} changed since the preview. Nothing was written — review the new diff.",
            path.display()
        ));
    }
    let next = next(agent, &current, install)?;

    let backup = backup_path(agent);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn antigravity_keeps_other_hooks_and_removes_only_ours() {
        let theirs = json!({ "format": { "PostToolUse": [{ "matcher": "x", "hooks": [{ "command": "fmt" }] }] } });
        let merged = antigravity_merged(&theirs).unwrap();
        assert!(merged.get("format").is_some());
        assert!(installed_in(Agent::Antigravity, &merged));
        let back = antigravity_without(&merged).unwrap();
        assert_eq!(back, theirs);
        // Somebody else's hook that happens to be called "emery" stays.
        let other = json!({ "emery": { "Stop": [{ "command": "something else" }] } });
        assert_eq!(antigravity_without(&other).unwrap(), other);
        assert!(antigravity_merged(&other).is_err());
    }

    #[test]
    fn cursor_merge_is_idempotent_and_reversible() {
        let theirs = json!({ "version": 1, "hooks": { "stop": [{ "command": "./audit.sh" }] } });
        let once = cursor_merged(&theirs).unwrap();
        let twice = cursor_merged(&once).unwrap();
        assert_eq!(once, twice);
        assert_eq!(once["hooks"]["stop"].as_array().unwrap().len(), 2);
        let back = cursor_without(&twice).unwrap();
        assert_eq!(back["hooks"]["stop"], theirs["hooks"]["stop"]);
        assert!(back["hooks"].get("sessionStart").is_none());
        // A fresh file gets a version.
        assert_eq!(cursor_merged(&json!({})).unwrap()["version"], 1);
    }
}
