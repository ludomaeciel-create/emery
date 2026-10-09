//! emery-hook — the relay Claude Code runs on every hook event.
//!
//! Reads the hook JSON on stdin, adds a little terminal context, and hands it to
//! Emery over the named pipe `\\.\pipe\emery-<sid>` (Windows) or the Unix
//! socket `$XDG_RUNTIME_DIR/emery.sock` (Linux).
//!
//! Hard rule (docs/CLAUDE.md): **never block Claude Code.**
//! * If the pipe does not exist — Emery is closed — we exit 0 immediately with
//!   nothing on stdout, and the session carries on untouched.
//! * Every step runs under a deadline enforced by the main thread, so a pipe that
//!   accepts the connection and then stops reading cannot wedge the session
//!   either: we abandon the worker and exit.
//! * Only `PermissionRequest` waits for a human, because approving from the
//!   island is the whole point. No answer means empty stdout, and Claude Code
//!   asks in the terminal exactly as if Emery were not installed.
//! * `PreToolUse` of a shell command waits a moment for Emery's safety check: a
//!   red command, or a commit holding an API key, is paused (Claude Code asks
//!   the user; Gemini CLI is told why). No answer in time means it just runs.
//! * `Stop` and `UserPromptSubmit` take an optional answer too: a fix the user
//!   sent from Emery ("Fix it"), handed to the agent as its next instruction.
//!   The app answers at once unless Emery's fix offer is on screen.
//!
//! Usage: `emery-hook <EventName>` (the name is also read from the JSON).

use std::io::{Read, Write};
use std::sync::mpsc;
use std::time::Duration;

/// Budget for getting a pipe connection. Beyond this Claude Code wins, always.
const CONNECT_TIMEOUT: Duration = Duration::from_millis(300);
/// Whole-run budget for an event nobody waits on: connect and write, no more.
const FIRE_AND_FORGET_BUDGET: Duration = Duration::from_secs(2);
/// How long a permission prompt may stay on screen before the terminal takes over.
const DECISION_BUDGET: Duration = Duration::from_secs(110);
/// A stop may be held while Emery's fix for a failure is on screen (fix.rs in
/// the app waits 45 s). The hook entries allow 60 s.
const STOP_BUDGET: Duration = Duration::from_secs(55);
/// A new prompt only picks up a fix that is already queued: a quick look.
const PROMPT_BUDGET: Duration = Duration::from_secs(2);
/// A shell command gets a quick safety look (danger meter, secret guard) before
/// it runs. The app gives up on its own well before this.
const GUARD_BUDGET: Duration = Duration::from_millis(3_200);

/// Fields that are pointless to forward and can be enormous (a whole file read,
/// a full command output). The island never shows them.
const DROPPED_FIELDS: &[&str] = &["tool_response", "transcript_path", "transcriptPath", "tool_output"];
/// Longest string forwarded for any single field; the island truncates to far
/// less than this anyway.
const MAX_FIELD_LEN: usize = 2_000;

#[cfg(windows)]
mod win;
#[cfg(windows)]
use win::connect;

#[cfg(target_os = "linux")]
mod unix;
#[cfg(target_os = "linux")]
use unix::connect;

fn main() {
    let (agent, arg_event) = parse_args();
    let (payload, event) = match read_event(&agent, &arg_event) {
        Input::Event(payload, event) => (payload, event),
        // A Claude Code hook that Cursor ran (Cursor also runs Claude Code's
        // hooks). Emery's own Cursor hooks handle Cursor; this one steps aside
        // with Cursor's documented "carry on" (exit code 1, no output), because
        // silence or exit 0 without JSON makes Cursor block the step.
        Input::ClaudeHookInCursor => std::process::exit(1),
        Input::Nothing => finish(&agent, &arg_event, None),
    };

    let shell_step = event == "PreToolUse" && runs_a_command(&payload);
    let budget = match event.as_str() {
        "PermissionRequest" => DECISION_BUDGET,
        "Stop" => STOP_BUDGET,
        "UserPromptSubmit" => PROMPT_BUDGET,
        "PreToolUse" if shell_step => GUARD_BUDGET,
        _ => FIRE_AND_FORGET_BUDGET,
    };
    let waits_for_answer = shell_step || matches!(event.as_str(), "PermissionRequest" | "Stop" | "UserPromptSubmit");

    // The worker owns every blocking call. If it overruns the budget we simply
    // stop listening and exit: the process dying takes the pipe handle with it.
    // (No catch_unwind here — the release profile is panic = "abort", so it would
    // be dead code. `talk` is written to have nothing to panic on instead.)
    let (tx, rx) = mpsc::channel::<Option<String>>();
    std::thread::spawn(move || {
        let _ = tx.send(talk(&payload, waits_for_answer));
    });

    let json = match rx.recv_timeout(budget) {
        Ok(Some(answer)) => {
            if event == "PermissionRequest" {
                decision_json(&answer)
            } else if event == "PreToolUse" {
                guard_json(&agent, &answer)
            } else {
                fix_json(&event, &agent, &answer)
            }
        }
        _ => None,
    };
    finish(&agent, &arg_event, json)
}

/// Prints Emery's answer, or the agent's "no opinion", and exits.
/// Claude Code and Gemini CLI: nothing printed means "carry on as usual".
/// Antigravity and Cursor need an answer every time (see `default_answer`).
fn finish(agent: &str, native_event: &str, json: Option<String>) -> ! {
    let (json, code) = match json {
        Some(j) => (Some(j), 0),
        None => default_answer(agent, native_event),
    };
    if let Some(json) = json {
        let mut out = std::io::stdout();
        let _ = writeln!(out, "{json}");
        let _ = out.flush();
    }
    std::process::exit(code);
}

/// What an agent gets when Emery has nothing to say — closed, slow, or happy.
///   Antigravity: every hook prints JSON; PreToolUse must carry a decision.
///     "ask" lets Antigravity's own permission rules decide (an earlier
///     "Always allow" still counts). Never "allow": that would skip them.
///   Cursor: a safety hook that prints nothing or bad JSON *blocks* the
///     command, so beforeShellExecution exits 1 instead — Cursor's documented
///     "hook failed, carry on" (fail-open). Other hooks get valid JSON.
fn default_answer(agent: &str, native_event: &str) -> (Option<String>, i32) {
    match (agent, native_event) {
        ("antigravity", "PreToolUse") => (Some(r#"{"decision":"ask"}"#.into()), 0),
        ("antigravity", _) => (Some("{}".into()), 0),
        ("cursor", "beforeShellExecution") => (None, 1),
        ("cursor", "beforeSubmitPrompt") => (Some(r#"{"continue":true}"#.into()), 0),
        ("cursor", _) => (Some("{}".into()), 0),
        _ => (None, 0),
    }
}

/// "emery-hook.exe [--agent <name>] [<EventName>]". --agent tags the payload
/// with emery_agent so the app routes to the right pill; absent means Claude
/// Code, so existing hook commands keep working unchanged.
fn parse_args() -> (String, String) {
    let mut agent = String::new();
    let mut event = String::new();
    let mut it = std::env::args().skip(1);
    while let Some(arg) = it.next() {
        if arg == "--agent" {
            agent = it.next().unwrap_or_default();
        } else if event.is_empty() {
            event = arg;
        }
    }
    (agent, event)
}

/// The documented PermissionRequest output. Anything we do not recognise prints
/// nothing at all rather than guessing — silence is the safe answer.
/// See https://code.claude.com/docs/en/hooks
fn decision_json(decision: &str) -> Option<String> {
    let behavior = match decision.trim() {
        // "always" still answers a plain allow; remembering it is the island's
        // business, not Claude Code's.
        "allow" | "always" => r#"{"behavior":"allow"}"#.to_string(),
        "deny" => r#"{"behavior":"deny","message":"Denied from Emery"}"#.to_string(),
        _ => return None,
    };
    Some(format!(
        r#"{{"hookSpecificOutput":{{"hookEventName":"PermissionRequest","decision":{behavior}}}}}"#
    ))
}

/// A fix from Emery, as the agent's next instruction. The app sends
/// `fix "<json string>"`; anything else prints nothing.
///   Claude Code Stop        → {"decision":"block","reason":…}
///   Claude Code prompt      → hookSpecificOutput.additionalContext
///   Gemini CLI AfterAgent   → {"decision":"deny","reason":…} (retry with reason)
///   Gemini CLI BeforeAgent  → hookSpecificOutput.additionalContext
///   Antigravity Stop        → {"decision":"continue","reason":…}
///   Cursor stop             → {"followup_message":…}
fn fix_json(event: &str, agent: &str, answer: &str) -> Option<String> {
    let raw = answer.trim().strip_prefix("fix ")?;
    let text: String = serde_json::from_str(raw).ok()?;
    if text.trim().is_empty() {
        return None;
    }
    let value = match (event, agent) {
        ("Stop", "gemini") => serde_json::json!({ "decision": "deny", "reason": text }),
        // Antigravity: "continue" keeps the agent going, the reason is its next note.
        ("Stop", "antigravity") => serde_json::json!({ "decision": "continue", "reason": text }),
        // Cursor sends followup_message as the user's next message.
        ("Stop", "cursor") => serde_json::json!({ "followup_message": text }),
        ("Stop", _) => serde_json::json!({ "decision": "block", "reason": text }),
        ("UserPromptSubmit", "gemini") => serde_json::json!({
            "hookSpecificOutput": { "hookEventName": "BeforeAgent", "additionalContext": text }
        }),
        // Cursor's prompt hook can't add text; the app keeps the fix for the stop.
        ("UserPromptSubmit", "cursor" | "antigravity") => return None,
        ("UserPromptSubmit", _) => serde_json::json!({
            "hookSpecificOutput": { "hookEventName": "UserPromptSubmit", "additionalContext": text }
        }),
        _ => return None,
    };
    Some(value.to_string())
}

/// True when the step is a shell command (it has `tool_input.command`).
fn runs_a_command(payload: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(payload.trim())
        .ok()
        .and_then(|v| v.get("tool_input")?.get("command")?.as_str().map(|c| !c.trim().is_empty()))
        .unwrap_or(false)
}

/// Emery paused this step. The app sends `guard "<json reason>"`.
///   Claude Code → permissionDecision "ask": the user decides, with the reason
///   Gemini CLI  → {"decision":"deny","reason":…}: the agent is told why, and
///                 the island offers "Allow once" for its next try
///   Antigravity → {"decision":"force_ask"}; Cursor → {"permission":"ask"}
fn guard_json(agent: &str, answer: &str) -> Option<String> {
    let raw = answer.trim().strip_prefix("guard ")?;
    let reason: String = serde_json::from_str(raw).ok()?;
    if reason.trim().is_empty() {
        return None;
    }
    let value = match agent {
        "gemini" => serde_json::json!({ "decision": "deny", "reason": reason }),
        // force_ask: asked every time, even after an earlier "Always allow".
        "antigravity" => serde_json::json!({ "decision": "force_ask", "reason": reason }),
        "cursor" => serde_json::json!({ "permission": "ask", "user_message": reason, "agent_message": reason }),
        _ => serde_json::json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "ask",
                "permissionDecisionReason": reason,
            }
        }),
    };
    Some(value.to_string())
}

enum Input {
    Event(String, String),
    ClaudeHookInCursor,
    Nothing,
}

/// Cursor's payloads: a cursor_version field, or a camelCase event name
/// ("preToolUse") where Claude Code always says "PreToolUse".
fn looks_like_cursor(map: &serde_json::Map<String, serde_json::Value>) -> bool {
    map.contains_key("cursor_version")
        || map
            .get("hook_event_name")
            .and_then(|v| v.as_str())
            .and_then(|n| n.chars().next())
            .map(|c| c.is_ascii_lowercase())
            .unwrap_or(false)
}

/// Reads stdin and returns the payload to forward and the event name.
fn read_event(agent: &str, arg_event: &str) -> Input {
    match read_event_inner(agent, arg_event) {
        Some(Ok(pair)) => Input::Event(pair.0, pair.1),
        Some(Err(())) => Input::ClaudeHookInCursor,
        None => Input::Nothing,
    }
}

fn read_event_inner(agent: &str, arg_event: &str) -> Option<Result<(String, String), ()>> {
    let mut raw = Vec::new();
    if std::io::stdin().read_to_end(&mut raw).is_err() || raw.is_empty() {
        return None;
    }
    // Some shells hand us a UTF-8 BOM; serde_json would choke on it.
    if raw.starts_with(&[0xEF, 0xBB, 0xBF]) {
        raw.drain(..3);
    }

    let mut payload = serde_json::from_slice::<serde_json::Value>(&raw).ok()?;
    let map = payload.as_object_mut()?;
    if agent.is_empty() && looks_like_cursor(map) {
        return Some(Err(()));
    }

    // Absent or invalid agent names are validated and discarded by the app.
    if !agent.is_empty() {
        map.insert("emery_agent".into(), serde_json::Value::String(agent.to_string()));
    }
    match agent {
        "antigravity" => reshape_antigravity(map),
        "cursor" => reshape_cursor(map),
        _ => {}
    }
    let arg_event = arg_event.to_string();
    let raw_event = map
        .get("hook_event_name")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .filter(|s| !s.is_empty())
        .unwrap_or(arg_event);
    let mut event = normalize_event(&raw_event).to_string();

    // Keep what a failed tool said, before tool_response is dropped below, so
    // Emery can explain the error. Gemini CLI reports failures inside
    // tool_response.error; turn those into PostToolUseFailure like Claude Code.
    if let Some(resp) = map.get("tool_response").cloned() {
        let error = resp.get("error").and_then(|e| {
            e.as_str()
                .map(str::to_string)
                .or_else(|| e.get("message").and_then(|m| m.as_str()).map(str::to_string))
        });
        // A shell command that ran but failed is not a tool error to Gemini
        // CLI: it reports "Exit Code: 1" inside the tool's text instead.
        let error = error.filter(|e| !e.trim().is_empty()).or_else(|| failed_command_output(&resp));
        if let Some(error) = error.filter(|e| !e.trim().is_empty()) {
            if !map.contains_key("error") {
                map.insert("error".into(), serde_json::Value::String(error));
            }
            if event == "PostToolUse" {
                event = "PostToolUseFailure".into();
            }
        }
        if let Some(stderr) = resp.get("stderr").and_then(|v| v.as_str()) {
            if !stderr.trim().is_empty() {
                map.insert("tool_stderr".into(), serde_json::Value::String(stderr.to_string()));
            }
        }
    }
    // Antigravity puts a failed tool's message straight in "error".
    let has_error = map.get("error").and_then(|e| e.as_str()).map(|e| !e.trim().is_empty()).unwrap_or(false);
    if has_error && event == "PostToolUse" {
        event = "PostToolUseFailure".into();
    }
    map.insert("hook_event_name".into(), serde_json::Value::String(event.clone()));

    for field in DROPPED_FIELDS {
        map.remove(*field);
    }

    let cwd_missing = map
        .get("cwd")
        .and_then(|v| v.as_str())
        .map(str::is_empty)
        .unwrap_or(true);
    if cwd_missing {
        if let Ok(cwd) = std::env::current_dir() {
            map.insert(
                "cwd".into(),
                serde_json::Value::String(cwd.to_string_lossy().to_string()),
            );
        }
    }

    // Which terminal the session runs in. Emery accepts
    // events from every terminal, so this is context only — never a filter.
    for (key, var) in [
        ("term_program", "TERM_PROGRAM"),
        ("wt_session", "WT_SESSION"),
        ("term_session_id", "TERM_SESSION_ID"),
        ("vscode_pid", "VSCODE_PID"),
        ("session_pid", "CLAUDE_CODE_SSE_PORT"),
    ] {
        if !map.contains_key(key) {
            let value = std::env::var(var).unwrap_or_default();
            map.insert(key.into(), serde_json::Value::String(value));
        }
    }

    truncate_strings(&mut payload);

    let mut line = payload.to_string();
    line.push('\n');
    Some(Ok((line, event)))
}

/// First string among `keys` in `obj`.
fn first_str(obj: &serde_json::Map<String, serde_json::Value>, keys: &[&str]) -> Option<String> {
    keys.iter().find_map(|k| obj.get(*k).and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(str::to_string))
}

/// Antigravity's camelCase payload → the Claude Code shape.
///   toolCall { name, args } → tool_name, tool_input (+ command, file_path)
///   conversationId → session_id, workspacePaths[0] → cwd
fn reshape_antigravity(map: &mut serde_json::Map<String, serde_json::Value>) {
    if let Some(call) = map.remove("toolCall") {
        if let Some(name) = call.get("name").and_then(|v| v.as_str()) {
            map.insert("tool_name".into(), name.into());
        }
        let mut input = call.get("args").and_then(|a| a.as_object()).cloned().unwrap_or_default();
        if !input.contains_key("command") {
            if let Some(c) = first_str(&input, &["CommandLine", "commandLine", "command_line", "cmd"]) {
                input.insert("command".into(), c.into());
            }
        }
        if !input.contains_key("file_path") {
            if let Some(f) = first_str(&input, &["TargetFile", "targetFile", "AbsolutePath", "absolutePath", "filePath", "path"]) {
                input.insert("file_path".into(), f.into());
            }
        }
        map.insert("tool_input".into(), serde_json::Value::Object(input));
    }
    if let Some(id) = first_str(map, &["conversationId"]) {
        map.insert("session_id".into(), id.into());
    }
    if !map.contains_key("cwd") {
        if let Some(dir) = map.get("workspacePaths").and_then(|w| w.get(0)).and_then(|v| v.as_str()).map(str::to_string) {
            map.insert("cwd".into(), dir.into());
        }
    }
    // An error may come as an object; the island wants text.
    if let Some(msg) = map.get("error").and_then(|e| e.get("message")).and_then(|m| m.as_str()).map(str::to_string) {
        map.insert("error".into(), msg.into());
    }
}

/// Cursor's payload → the Claude Code shape.
///   conversation_id → session_id, workspace_roots[0] → cwd
///   beforeShellExecution { command } → tool_name "Shell", tool_input.command
///   postToolUseFailure { error_message } → error
fn reshape_cursor(map: &mut serde_json::Map<String, serde_json::Value>) {
    // Not needed by Emery, and personal.
    map.remove("user_email");
    if let Some(id) = first_str(map, &["conversation_id"]) {
        map.insert("session_id".into(), id.into());
    }
    if first_str(map, &["cwd"]).is_none() {
        if let Some(dir) = map.get("workspace_roots").and_then(|w| w.get(0)).and_then(|v| v.as_str()).map(str::to_string) {
            map.insert("cwd".into(), dir.into());
        }
    }
    let event = map.get("hook_event_name").and_then(|v| v.as_str()).unwrap_or_default().to_string();
    if event == "beforeShellExecution" {
        if let Some(command) = first_str(map, &["command"]) {
            map.insert("tool_name".into(), "Shell".into());
            map.insert("tool_input".into(), serde_json::json!({ "command": command }));
        }
    }
    if let Some(err) = first_str(map, &["error_message"]) {
        if !map.contains_key("error") {
            map.insert("error".into(), err.into());
        }
    }
}

/// The text of a tool response: a string, or an array of `{ text }` parts.
fn response_text(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Array(items) => items
            .iter()
            .filter_map(|i| i.get("text").and_then(|t| t.as_str()).or_else(|| i.as_str()))
            .collect::<Vec<_>>()
            .join("\n"),
        _ => String::new(),
    }
}

/// "Exit Code: N" (Gemini CLI's shell tool) or an exit_code field, when N ≠ 0:
/// returns what the command printed, so Emery can explain the failure.
fn failed_command_output(resp: &serde_json::Value) -> Option<String> {
    let numeric = ["exitCode", "exit_code", "code"]
        .iter()
        .find_map(|k| resp.get(*k).and_then(|v| v.as_i64()));
    let mut text = String::new();
    for key in ["llmContent", "output", "returnDisplay", "stdout"] {
        if let Some(v) = resp.get(key) {
            let t = response_text(v);
            if !t.trim().is_empty() {
                text = t;
                break;
            }
        }
    }
    if text.is_empty() {
        text = response_text(resp);
    }
    let from_text = text.find("Exit Code:").and_then(|i| {
        let rest = text[i + "Exit Code:".len()..].trim_start();
        let num: String = rest.chars().take_while(|c| c.is_ascii_digit() || *c == '-').collect();
        num.parse::<i64>().ok()
    });
    let code = numeric.or(from_text)?;
    if code == 0 {
        return None;
    }
    // Keep the command's own output: from "Output:" up to the summary lines.
    let body = match text.find("Output:") {
        Some(i) => {
            let rest = &text[i + "Output:".len()..];
            let end = ["\nError:", "\nExit Code:"].iter().filter_map(|m| rest.find(m)).min().unwrap_or(rest.len());
            rest[..end].trim().to_string()
        }
        None => text.trim().to_string(),
    };
    Some(if body.is_empty() { format!("Exit code {code}") } else { format!("{body}\n(exit code {code})") })
}

/// Gemini CLI and Cursor event names → the Claude Code names the island
/// understands. Antigravity already uses PreToolUse / PostToolUse / Stop;
/// its PreInvocation (every model call) is sorted out by the app.
fn normalize_event(name: &str) -> &str {
    match name {
        "BeforeTool" | "BeforeToolSelection" => "PreToolUse",
        "AfterTool" => "PostToolUse",
        "BeforeAgent" => "UserPromptSubmit",
        "AfterAgent" => "Stop",
        "sessionStart" => "SessionStart",
        "sessionEnd" => "SessionEnd",
        "beforeSubmitPrompt" => "UserPromptSubmit",
        "beforeShellExecution" => "PreToolUse",
        "postToolUse" => "PostToolUse",
        "postToolUseFailure" => "PostToolUseFailure",
        "stop" => "Stop",
        other => other,
    }
}

/// Caps every string in the payload. A single Write can carry a whole file.
fn truncate_strings(value: &mut serde_json::Value) {
    match value {
        serde_json::Value::String(s) => {
            if s.len() > MAX_FIELD_LEN {
                // Cut on a char boundary; a lone byte index can split UTF-8.
                let mut end = MAX_FIELD_LEN;
                while end > 0 && !s.is_char_boundary(end) {
                    end -= 1;
                }
                s.truncate(end);
                s.push('…');
            }
        }
        serde_json::Value::Array(items) => items.iter_mut().for_each(truncate_strings),
        serde_json::Value::Object(map) => map.values_mut().for_each(truncate_strings),
        _ => {}
    }
}

/// Connect, send, and — for a permission request — wait for the island's word.
fn talk(payload: &str, waits_for_answer: bool) -> Option<String> {
    let mut pipe = connect()?;

    if pipe.write_all(payload.as_bytes()).is_err() {
        return None;
    }
    let _ = pipe.flush();

    if !waits_for_answer {
        return None;
    }

    let mut buf = Vec::new();
    let mut chunk = [0u8; 1024];
    loop {
        match pipe.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if buf.contains(&b'\n') {
                    break;
                }
            }
            Err(_) => break,
        }
    }
    let answer = String::from_utf8_lossy(&buf).trim().to_string();
    (!answer.is_empty()).then_some(answer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decision_json_matches_the_documented_shape() {
        assert_eq!(
            decision_json("allow").unwrap(),
            r#"{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}"#
        );
        assert_eq!(
            decision_json("deny").unwrap(),
            r#"{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"deny","message":"Denied from Emery"}}}"#
        );
        // "always" is an island concept; Claude Code just gets an allow.
        assert!(decision_json("always").unwrap().contains(r#""behavior":"allow""#));
    }

    #[test]
    fn anything_unrecognised_prints_nothing() {
        assert!(decision_json("").is_none());
        assert!(decision_json("maybe").is_none());
        // The shape the app used to send must not be mistaken for a decision.
        assert!(decision_json(r#"{"permissionDecision":"allow"}"#).is_none());
    }

    #[test]
    fn fixes_become_the_agents_next_instruction() {
        let claude = fix_json("Stop", "", r#"fix "run npm install""#).unwrap();
        assert_eq!(claude, r#"{"decision":"block","reason":"run npm install"}"#);
        let gemini = fix_json("Stop", "gemini", r#"fix "x""#).unwrap();
        assert!(gemini.contains(r#""decision":"deny""#));
        let prompt = fix_json("UserPromptSubmit", "", r#"fix "x""#).unwrap();
        assert!(prompt.contains("additionalContext"));
        assert!(fix_json("Stop", "", "allow").is_none());
        assert!(fix_json("Stop", "", r#"fix """#).is_none());
    }

    #[test]
    fn guard_answers_pause_the_step() {
        let claude = guard_json("", r#"guard "it deletes files""#).unwrap();
        assert!(claude.contains(r#""permissionDecision":"ask""#));
        assert!(claude.contains("it deletes files"));
        let gemini = guard_json("gemini", r#"guard "x""#).unwrap();
        assert!(gemini.contains(r#""decision":"deny""#));
        assert!(guard_json("", "allow").is_none());
        assert!(guard_json("", r#"guard """#).is_none());
        assert!(runs_a_command(r#"{"tool_input":{"command":"ls"}}"#));
        assert!(!runs_a_command(r#"{"tool_input":{"file_path":"a"}}"#));
    }

    #[test]
    fn gemini_shell_failures_are_found() {
        let resp = serde_json::json!({ "llmContent": "Command: npm run x\nDirectory: (root)\nOutput: npm error Missing script\nError: (none)\nExit Code: 1\nSignal: (none)" });
        let out = failed_command_output(&resp).unwrap();
        assert!(out.contains("Missing script"));
        assert!(out.contains("exit code 1"));
        let ok = serde_json::json!({ "llmContent": "Output: hi\nExit Code: 0" });
        assert!(failed_command_output(&ok).is_none());
        assert!(failed_command_output(&serde_json::json!({ "llmContent": "file written" })).is_none());
    }

    #[test]
    fn long_strings_are_cut_on_a_char_boundary() {
        let mut v = serde_json::json!({ "tool_input": { "content": "é".repeat(4000) } });
        truncate_strings(&mut v);
        let s = v["tool_input"]["content"].as_str().unwrap();
        assert!(s.len() <= MAX_FIELD_LEN + 4);
        assert!(s.ends_with('…'));
    }

    #[test]
    fn antigravity_and_cursor_always_get_an_answer() {
        // Emery closed or silent: Antigravity's PreToolUse needs a decision,
        // and never "allow" (that would skip the user's own rules).
        assert_eq!(default_answer("antigravity", "PreToolUse"), (Some(r#"{"decision":"ask"}"#.into()), 0));
        assert_eq!(default_answer("antigravity", "Stop"), (Some("{}".into()), 0));
        // Cursor blocks a shell command on empty output: fail open with exit 1.
        assert_eq!(default_answer("cursor", "beforeShellExecution"), (None, 1));
        assert_eq!(default_answer("cursor", "beforeSubmitPrompt").0.unwrap(), r#"{"continue":true}"#);
        assert_eq!(default_answer("cursor", "stop").0.unwrap(), "{}");
        // Claude Code and Gemini CLI: unchanged, silence.
        assert_eq!(default_answer("", "PreToolUse"), (None, 0));
        assert_eq!(default_answer("gemini", "PreToolUse"), (None, 0));
    }

    #[test]
    fn guard_and_fix_speak_each_agents_language() {
        let ag = guard_json("antigravity", r#"guard "deletes files""#).unwrap();
        assert!(ag.contains(r#""decision":"force_ask""#) && ag.contains("deletes files"));
        let cu = guard_json("cursor", r#"guard "deletes files""#).unwrap();
        assert!(cu.contains(r#""permission":"ask""#) && cu.contains("agent_message"));
        let ag_fix = fix_json("Stop", "antigravity", r#"fix "run npm i""#).unwrap();
        assert_eq!(ag_fix, r#"{"decision":"continue","reason":"run npm i"}"#);
        let cu_fix = fix_json("Stop", "cursor", r#"fix "run npm i""#).unwrap();
        assert_eq!(cu_fix, r#"{"followup_message":"run npm i"}"#);
        assert!(fix_json("UserPromptSubmit", "cursor", r#"fix "x""#).is_none());
    }

    #[test]
    fn antigravity_payload_is_reshaped() {
        let mut v = serde_json::json!({
            "conversationId": "c1",
            "workspacePaths": ["C:/code/robot"],
            "toolCall": { "name": "run_command", "args": { "CommandLine": "rm -rf build", "Cwd": "C:/code/robot" } },
            "stepIdx": 3,
        });
        reshape_antigravity(v.as_object_mut().unwrap());
        assert_eq!(v["session_id"], "c1");
        assert_eq!(v["cwd"], "C:/code/robot");
        assert_eq!(v["tool_name"], "run_command");
        assert_eq!(v["tool_input"]["command"], "rm -rf build");
        assert!(runs_a_command(&v.to_string()));
        let mut e = serde_json::json!({ "error": { "message": "file not found" }, "toolCall": { "name": "view_file", "args": {} } });
        reshape_antigravity(e.as_object_mut().unwrap());
        assert_eq!(e["error"], "file not found");
        assert!(!runs_a_command(&e.to_string()));
    }

    #[test]
    fn cursor_payload_is_reshaped() {
        let mut v = serde_json::json!({
            "hook_event_name": "beforeShellExecution",
            "conversation_id": "k9",
            "workspace_roots": ["/home/a/app"],
            "command": "git push --force",
            "user_email": "someone@example.com",
        });
        reshape_cursor(v.as_object_mut().unwrap());
        assert_eq!(v["session_id"], "k9");
        assert_eq!(v["cwd"], "/home/a/app");
        assert_eq!(v["tool_input"]["command"], "git push --force");
        assert!(v.get("user_email").is_none());
        assert_eq!(normalize_event("beforeShellExecution"), "PreToolUse");
        assert_eq!(normalize_event("stop"), "Stop");
        let mut f = serde_json::json!({ "hook_event_name": "postToolUseFailure", "error_message": "exit 1" });
        reshape_cursor(f.as_object_mut().unwrap());
        assert_eq!(f["error"], "exit 1");
    }

    #[test]
    fn cursor_running_a_claude_hook_is_recognised() {
        let cursor = serde_json::json!({ "hook_event_name": "preToolUse", "tool_name": "Write" });
        assert!(looks_like_cursor(cursor.as_object().unwrap()));
        let cursor2 = serde_json::json!({ "hook_event_name": "PreToolUse", "cursor_version": "2.1" });
        assert!(looks_like_cursor(cursor2.as_object().unwrap()));
        let claude = serde_json::json!({ "hook_event_name": "PreToolUse", "session_id": "x" });
        assert!(!looks_like_cursor(claude.as_object().unwrap()));
    }
}
