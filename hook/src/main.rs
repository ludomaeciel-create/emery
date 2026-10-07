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
const DROPPED_FIELDS: &[&str] = &["tool_response", "transcript_path"];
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
    let Some((payload, event, agent)) = read_event() else { std::process::exit(0) };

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

    if let Ok(Some(answer)) = rx.recv_timeout(budget) {
        let json = if event == "PermissionRequest" {
            decision_json(&answer)
        } else if event == "PreToolUse" {
            guard_json(&agent, &answer)
        } else {
            fix_json(&event, &agent, &answer)
        };
        if let Some(json) = json {
            let mut out = std::io::stdout();
            let _ = writeln!(out, "{json}");
            let _ = out.flush();
        }
    }
    // Nothing printed: Claude Code asks in the terminal, as if we were not here.
    std::process::exit(0);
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
fn fix_json(event: &str, agent: &str, answer: &str) -> Option<String> {
    let raw = answer.trim().strip_prefix("fix ")?;
    let text: String = serde_json::from_str(raw).ok()?;
    if text.trim().is_empty() {
        return None;
    }
    let gemini = agent == "gemini";
    let value = match (event, gemini) {
        ("Stop", false) => serde_json::json!({ "decision": "block", "reason": text }),
        ("Stop", true) => serde_json::json!({ "decision": "deny", "reason": text }),
        ("UserPromptSubmit", false) => serde_json::json!({
            "hookSpecificOutput": { "hookEventName": "UserPromptSubmit", "additionalContext": text }
        }),
        ("UserPromptSubmit", true) => serde_json::json!({
            "hookSpecificOutput": { "hookEventName": "BeforeAgent", "additionalContext": text }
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
fn guard_json(agent: &str, answer: &str) -> Option<String> {
    let raw = answer.trim().strip_prefix("guard ")?;
    let reason: String = serde_json::from_str(raw).ok()?;
    if reason.trim().is_empty() {
        return None;
    }
    let value = if agent == "gemini" {
        serde_json::json!({ "decision": "deny", "reason": reason })
    } else {
        serde_json::json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "ask",
                "permissionDecisionReason": reason,
            }
        })
    };
    Some(value.to_string())
}

/// Reads stdin and returns the payload to forward, the event name and the agent.
fn read_event() -> Option<(String, String, String)> {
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

    // Parse argv: "emery-hook.exe [--agent <name>] [<EventName>]"
    // --agent tags the payload with emery_agent so the app routes to the right pill.
    // Absent or invalid names are validated and discarded by the app, not here.
    let mut agent = String::new();
    let mut arg_event = String::new();
    {
        let mut it = std::env::args().skip(1);
        while let Some(arg) = it.next() {
            if arg == "--agent" {
                agent = it.next().unwrap_or_default();
            } else if arg_event.is_empty() {
                arg_event = arg;
            }
        }
    }
    // Which agent this hook was installed for. Absent means Claude Code,
    // so existing hook commands keep working unchanged.
    if !agent.is_empty() {
        map.insert("emery_agent".into(), serde_json::Value::String(agent.clone()));
    }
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
    Some((line, event, agent))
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

/// Gemini CLI event names → the Claude Code names the island understands.
fn normalize_event(name: &str) -> &str {
    match name {
        "BeforeTool" | "BeforeToolSelection" => "PreToolUse",
        "AfterTool" => "PostToolUse",
        "BeforeAgent" => "UserPromptSubmit",
        "AfterAgent" => "Stop",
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
}
