// Relay server for emery-hook.
//
// Windows: the named pipe `\\.\pipe\emery-<sid>`, one instance per connection.
// Linux: the Unix socket `$XDG_RUNTIME_DIR/emery.sock`. Every hook event is
// forwarded to the island as a `hook` event. `PermissionRequest` is the only one
// that keeps its connection open: it waits for the island's decision and writes
// it back on the same connection, which is how approving from the island works.
//
// Claude Code is never blocked by us. Three things guarantee it:
//   * emery-hook gives the connection 300 ms and exits cleanly if we are closed;
//   * we only wait for a human once the island has *confirmed* the card is on
//     screen, so a paused island or a webview that is not listening costs a few
//     hundred milliseconds, not two minutes;
//   * whatever happens we drop the connection after the decision timeout, and
//     the terminal takes over.
//
// What we write back is the bare word `allow` or `deny`. Turning that into the
// documented hookSpecificOutput JSON is emery-hook's job, so the wire format
// Claude Code expects lives in exactly one place.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
#[cfg(windows)]
use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
use tokio::sync::mpsc;

use crate::island::WINDOW_LABEL;
use crate::log;

/// Slightly under emery-hook's own 110 s wait, so we always answer first.
const DECISION_TIMEOUT: Duration = Duration::from_secs(108);
/// How long the island gets to say "the card is up". This is the whole of B4:
/// without it, an island that is paused, hidden behind a crashed webview or
/// simply not listening would leave Claude Code staring at a prompt nobody can
/// see for nearly two minutes.
const ACK_TIMEOUT: Duration = Duration::from_millis(800);
const MAX_PAYLOAD: usize = 1 << 20;

/// What the island can say about a permission request.
pub enum Reply {
    /// The card is on screen and a human can act on it.
    Ack,
    /// A human clicked: `allow` or `deny`.
    Decision(String),
    /// Nobody can act on it — paused, or another request already holds the card.
    Decline,
}

/// Permission requests the island has been told about.
#[derive(Default)]
pub struct Pending(pub Mutex<HashMap<String, mpsc::Sender<Reply>>>);

static COUNTER: AtomicU64 = AtomicU64::new(1);

/// `\\.\pipe\emery-<sid>` — must match emery-hook's `pipe_path()` exactly.
#[cfg(windows)]
pub fn pipe_name() -> String {
    let key = crate::platform::current_user_sid()
        .unwrap_or_else(|| std::env::var("USERNAME").unwrap_or_else(|_| "user".into()));
    format!(r"\\.\pipe\emery-{key}")
}

#[cfg(windows)]
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let name = pipe_name();
        // first_pipe_instance also means we refuse to join a pipe somebody else
        // already owns under our name, rather than serving on top of it.
        let mut server = match ServerOptions::new().first_pipe_instance(true).create(&name) {
            Ok(s) => s,
            Err(err) => {
                log::line(format!("cannot open the relay pipe: {err}"));
                return;
            }
        };
        loop {
            if server.connect().await.is_err() {
                tokio::time::sleep(Duration::from_millis(200)).await;
                continue;
            }
            // Hand the connected instance to a task and listen on a fresh one.
            let next = match ServerOptions::new().create(&name) {
                Ok(s) => s,
                Err(err) => {
                    log::line(format!("cannot reopen the relay pipe: {err}"));
                    return;
                }
            };
            let connected = std::mem::replace(&mut server, next);
            let app = app.clone();
            tauri::async_runtime::spawn(async move { handle(app, connected).await });
        }
    });
}

#[cfg(target_os = "linux")]
pub fn start(app: AppHandle) {
    use std::os::unix::fs::PermissionsExt;
    use tokio::net::UnixListener;

    tauri::async_runtime::spawn(async move {
        let Some(path) = crate::platform::relay_socket_path() else {
            log::line("no private runtime directory ($XDG_RUNTIME_DIR) — Claude Code hooks are inactive");
            return;
        };
        // A socket file left behind by a crash answers nothing and can go. One
        // that answers belongs to a Emery that is still running: like
        // first_pipe_instance on Windows, we refuse to serve on top of it.
        if path.exists() {
            if std::os::unix::net::UnixStream::connect(&path).is_ok() {
                log::line("another Emery already serves the relay socket");
                return;
            }
            let _ = std::fs::remove_file(&path);
        }
        let listener = match UnixListener::bind(&path) {
            Ok(l) => l,
            Err(err) => {
                log::line(format!("cannot open the relay socket: {err}"));
                return;
            }
        };
        // The runtime directory is already 0700; this is belt and braces.
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        let uid = unsafe { libc::getuid() };
        loop {
            let stream = match listener.accept().await {
                Ok((stream, _)) => stream,
                Err(_) => {
                    tokio::time::sleep(Duration::from_millis(200)).await;
                    continue;
                }
            };
            // Only the relay run by our own user may drive the island.
            if !matches!(stream.peer_cred(), Ok(c) if c.uid() == uid) {
                log::line("refused a relay connection from another user");
                continue;
            }
            let app = app.clone();
            tauri::async_runtime::spawn(async move { handle(app, stream).await });
        }
    });
}

/// One accepted relay connection, whatever carries it.
trait Relay: AsyncRead + AsyncWrite + Unpin {
    /// Ends the conversation once everything has been written.
    fn finish(&mut self) {}
}

#[cfg(windows)]
impl Relay for NamedPipeServer {
    fn finish(&mut self) {
        let _ = self.disconnect();
    }
}

/// Dropping the stream closes it; the relay reads up to our newline first.
#[cfg(target_os = "linux")]
impl Relay for tokio::net::UnixStream {}

async fn handle(app: AppHandle, mut pipe: impl Relay) {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        match pipe.read(&mut chunk).await {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if buf.contains(&b'\n') || buf.len() > MAX_PAYLOAD {
                    break;
                }
            }
            Err(_) => return,
        }
    }
    let line = match buf.iter().position(|b| *b == b'\n') {
        Some(i) => &buf[..i],
        None => &buf[..],
    };
    let Ok(mut payload) = serde_json::from_slice::<Value>(line) else { return };
    if !payload.is_object() {
        return;
    }

    let event = payload
        .get("hook_event_name")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();

    let session = payload.get("session_id").and_then(Value::as_str).unwrap_or_default().to_string();
    let cwd = payload.get("cwd").and_then(Value::as_str).unwrap_or_default().to_string();
    let agent = payload.get("emery_agent").and_then(Value::as_str).unwrap_or_default().to_string();

    // Antigravity has no "new prompt" event, only PreInvocation before every
    // model call. The first one of a turn is the turn starting (undo snapshot,
    // "working" on the island); the rest are ignored until its Stop.
    let mut event = event;
    if event == "PreInvocation" {
        let new_turn = !session.is_empty() && starts_turn(&session);
        if !new_turn {
            pipe.finish();
            return;
        }
        event = "UserPromptSubmit".into();
        payload["hook_event_name"] = json!("UserPromptSubmit");
    }
    if event == "Stop" && !session.is_empty() {
        open_turns().remove(&session);
    }

    // A shell command is about to run: the danger meter and the secret guard
    // get a quick look (guard.rs). Silence lets it run.
    if event == "PreToolUse" {
        let command = payload
            .get("tool_input")
            .and_then(|i| i.get("command"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        log::line(format!("hook {event}"));
        let _ = app.emit_to(WINDOW_LABEL, "hook", payload);
        if !command.trim().is_empty() {
            let (danger, secrets) = {
                let s = app.state::<crate::Shared>().settings.lock().unwrap().clone();
                (s.guard_danger, s.guard_secrets)
            };
            let check = tauri::async_runtime::spawn_blocking(move || crate::guard::check(&cwd, &command, danger, secrets));
            if let Ok(Some(pause)) = check.await {
                log::line(format!("guard paused a {} step ({})", pause.kind, pause.key));
                let _ = app.emit_to(
                    WINDOW_LABEL,
                    "guard",
                    json!({ "session": session, "agent": agent, "pause": pause }),
                );
                let line = format!("guard {}\n", Value::String(pause.reason));
                let _ = pipe.write_all(line.as_bytes()).await;
                let _ = pipe.flush().await;
            }
        }
        pipe.finish();
        return;
    }

    // A stop or a new prompt is where a "Fix it" reaches the agent (see fix.rs).
    if event == "Stop" || event == "UserPromptSubmit" {
        log::line(format!("hook {event}"));
        let snapshots_on = app.state::<crate::Shared>().settings.lock().unwrap().undo_snapshots;
        if snapshots_on && !session.is_empty() {
            if event == "UserPromptSubmit" {
                crate::snapshots::on_prompt(session.clone(), cwd.clone());
            } else {
                // What the agent changed this turn, for the Undo button.
                let app2 = app.clone();
                let s2 = session.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    if let Some(changes) = crate::snapshots::on_stop(&s2) {
                        let _ = app2.emit_to(WINDOW_LABEL, "changes", changes);
                    }
                });
            }
        }
        let _ = app.emit_to(WINDOW_LABEL, "hook", payload);
        // Cursor and Antigravity can only take a fix at the stop: don't spend
        // a queued one on a prompt hook that can't deliver it.
        let prompt_only = event == "UserPromptSubmit" && matches!(agent.as_str(), "cursor" | "antigravity");
        let fixes = app.state::<crate::fix::Fixes>();
        let answer = if prompt_only { None } else { fixes.answer(&session, event == "Stop").await };
        if let Some(text) = answer {
            // One line: the word, then the text as a JSON string.
            let line = format!("fix {}\n", Value::String(text));
            let _ = pipe.write_all(line.as_bytes()).await;
            let _ = pipe.flush().await;
        }
        pipe.finish();
        return;
    }

    if event != "PermissionRequest" {
        log::line(format!("hook {event}"));
        let _ = app.emit_to(WINDOW_LABEL, "hook", payload);
        pipe.finish();
        return;
    }

    let id = format!("{}-{}", std::process::id(), COUNTER.fetch_add(1, Ordering::Relaxed));
    let (tx, mut rx) = mpsc::channel::<Reply>(4);
    {
        let pending = app.state::<Pending>();
        pending.0.lock().unwrap().insert(id.clone(), tx);
    }
    payload["request_id"] = json!(id);
    log::line(format!("hook PermissionRequest id={id}"));
    let _ = app.emit_to(WINDOW_LABEL, "hook", payload);

    let decision = wait_for_decision(&id, &mut rx).await;
    app.state::<Pending>().0.lock().unwrap().remove(&id);

    // No decision: say nothing at all. emery-hook then writes nothing to stdout
    // and Claude Code asks in the terminal, exactly as if Emery were closed.
    if let Some(d) = decision {
        let _ = pipe.write_all(format!("{d}\n").as_bytes()).await;
        let _ = pipe.flush().await;
    }
    pipe.finish();
}

/// Antigravity sessions in the middle of a turn (see PreInvocation above),
/// with the time of their last model call.
fn open_turns() -> std::sync::MutexGuard<'static, HashMap<String, std::time::Instant>> {
    static OPEN: std::sync::OnceLock<Mutex<HashMap<String, std::time::Instant>>> = std::sync::OnceLock::new();
    OPEN.get_or_init(|| Mutex::new(HashMap::new())).lock().unwrap_or_else(|e| e.into_inner())
}

/// A model call starts a new turn unless the same session made one in the
/// last 30 minutes without stopping. The gap covers a Stop that never came
/// (agent closed mid-turn); within a turn even a long npm install is shorter.
fn starts_turn(session: &str) -> bool {
    let now = std::time::Instant::now();
    let mut open = open_turns();
    open.retain(|_, last| now.duration_since(*last) < Duration::from_secs(1800));
    open.insert(session.to_string(), now).is_none()
}

/// Two waits: a short one for "the card is up", then the long one for a human.
async fn wait_for_decision(id: &str, rx: &mut mpsc::Receiver<Reply>) -> Option<String> {
    match tokio::time::timeout(ACK_TIMEOUT, rx.recv()).await {
        Ok(Some(Reply::Ack)) => {}
        // A click that beats the ack is still a click.
        Ok(Some(Reply::Decision(d))) => {
            log::line(format!("hook id={id} answered {d}"));
            return Some(d);
        }
        Ok(Some(Reply::Decline)) => {
            log::line(format!("hook id={id} not shown — terminal takes over"));
            return None;
        }
        Ok(None) => return None,
        Err(_) => {
            log::line(format!("hook id={id} island never acknowledged — terminal takes over"));
            return None;
        }
    }

    match tokio::time::timeout(DECISION_TIMEOUT, rx.recv()).await {
        Ok(Some(Reply::Decision(d))) => {
            log::line(format!("hook id={id} answered {d}"));
            Some(d)
        }
        Ok(Some(Reply::Decline)) => {
            log::line(format!("hook id={id} released without a decision"));
            None
        }
        _ => {
            log::line(format!("hook id={id} timed out — terminal takes over"));
            None
        }
    }
}

fn send(app: &AppHandle, request_id: &str, reply: Reply, keep: bool) {
    let sender = {
        let pending = app.state::<Pending>();
        let mut map = pending.0.lock().unwrap();
        if keep { map.get(request_id).cloned() } else { map.remove(request_id) }
    };
    match sender {
        Some(tx) => {
            let _ = tx.try_send(reply);
        }
        None => log::line(format!("reply for id={request_id} — no pending request")),
    }
}

/// The island has the card on screen; the long wait may begin.
pub fn acknowledge(app: &AppHandle, request_id: &str) {
    send(app, request_id, Reply::Ack, true);
}

/// Nobody can act on this one — paused, or another card already holds the view.
pub fn decline(app: &AppHandle, request_id: &str) {
    log::line(format!("decline id={request_id}"));
    send(app, request_id, Reply::Decline, false);
}

/// Called by the island's Allow / Deny buttons. Only ever a bare word: turning
/// it into Claude Code's JSON is emery-hook's job.
pub fn answer(app: &AppHandle, request_id: &str, decision: &str) {
    let word = match decision {
        "allow" | "always" => "allow",
        _ => "deny",
    };
    log::line(format!("decision id={request_id} {word}"));
    send(app, request_id, Reply::Decision(word.to_string()), false);
    // Take the Allow / Deny buttons off the phone, wherever the answer came from.
    crate::telegram::resolved(app, request_id, word);
}
