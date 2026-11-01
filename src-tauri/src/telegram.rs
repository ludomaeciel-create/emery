// Telegram: Emery's alerts on your phone, and Allow / Deny from there.
//
// You make your own bot with @BotFather; its token lives in the Windows
// Credential Manager (key "telegram-token"), never in settings.json and never in
// the log. Emery talks to api.telegram.org only while Telegram is switched on.
//
// Safety rules:
//   * only the one chat saved in Settings is listened to: a button pressed or a
//     message sent from any other chat is ignored;
//   * a phone answer goes through exactly the same path as a click on the
//     island (pipe::answer), so the relay's timeouts still hold and Claude Code
//     is never left waiting on a phone;
//   * by default nothing is sent while you are at the PC (input in the last two
//     minutes): the island is the faster place to answer.

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

use crate::island::WINDOW_LABEL;
use crate::{log, secrets, Shared};

pub const TOKEN_KEY: &str = "telegram-token";
/// No keyboard or mouse for this long = "away from the PC".
const AWAY_AFTER_SECS: u64 = 120;

/// Approval messages on the phone, so they can be marked when answered.
static APPROVALS: Mutex<Vec<(String, i64)>> = Mutex::new(Vec::new());
/// WhatsApp messages forwarded to the phone: Telegram message id → (sender, text),
/// so answering one with Telegram's own "Reply" answers that person.
static FORWARDED: Mutex<Vec<(i64, String, String)>> = Mutex::new(Vec::new());
/// The last private chat that wrote to the bot, for "Find my chat".
static LAST_CHAT: Mutex<Option<(i64, String)>> = Mutex::new(None);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundChat {
    id: String,
    name: String,
}

struct Config {
    token: String,
    chat: i64,
    approvals: bool,
    only_away: bool,
    /// Coding alerts ("alerts off" from the phone).
    alerts: bool,
}

fn token() -> Option<String> {
    secrets::get(TOKEN_KEY).map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
}

fn config(app: &AppHandle) -> Option<Config> {
    let s = app.state::<Shared>().settings.lock().unwrap().clone();
    if !s.telegram_enabled {
        return None;
    }
    Some(Config {
        token: token()?,
        chat: s.telegram_chat_id.trim().parse().ok()?,
        approvals: s.telegram_approvals,
        only_away: s.telegram_only_away,
        alerts: s.telegram_alerts,
    })
}

/// Seconds since the last keyboard or mouse input on this PC.
fn idle_secs() -> u64 {
    #[cfg(windows)]
    {
        use windows::Win32::System::SystemInformation::GetTickCount;
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        let mut info = LASTINPUTINFO {
            cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        unsafe {
            if GetLastInputInfo(&mut info).as_bool() {
                return (GetTickCount().wrapping_sub(info.dwTime) / 1000) as u64;
            }
        }
        0
    }
    #[cfg(not(windows))]
    {
        0
    }
}

fn should_send(cfg: &Config) -> bool {
    !cfg.only_away || is_away()
}

/// Nobody has touched the keyboard or mouse for two minutes.
pub fn is_away() -> bool {
    idle_secs() >= AWAY_AFTER_SECS
}

/// One Bot API call. Errors never carry the URL: it contains the token.
async fn api(token: &str, method: &str, body: &Value, timeout_secs: u64) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| e.without_url().to_string())?;
    let response = client
        .post(format!("https://api.telegram.org/bot{token}/{method}"))
        .json(body)
        .send()
        .await
        .map_err(|e| format!("network error: {}", e.without_url()))?;
    let value: Value = response.json().await.map_err(|e| e.without_url().to_string())?;
    if value.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(value.get("result").cloned().unwrap_or(Value::Null))
    } else {
        Err(value
            .get("description")
            .and_then(Value::as_str)
            .unwrap_or("unknown error")
            .to_string())
    }
}

/// A coding alert ("finished", "stopped on an error", …).
pub fn notify(app: &AppHandle, text: String) {
    let Some(cfg) = config(app) else { return };
    if !cfg.alerts || !should_send(&cfg) {
        return;
    }
    send_plain(cfg, text);
}

/// Something for you personally (a reminder): sent even with coding alerts off.
pub fn notify_personal(app: &AppHandle, text: String) {
    let Some(cfg) = config(app) else { return };
    if !should_send(&cfg) {
        return;
    }
    send_plain(cfg, text);
}

/// A WhatsApp message, forwarded so it can be answered with Telegram's Reply.
pub fn forward_message(app: &AppHandle, from: &str, text: &str) {
    let Some(cfg) = config(app) else { return };
    let (from, text) = (from.to_string(), text.to_string());
    tauri::async_runtime::spawn(async move {
        let body = json!({
            "chat_id": cfg.chat,
            "text": format!("💬 {from} · WhatsApp\n{text}\n\n↩️ Reply to this message to answer {from}."),
        });
        match api(&cfg.token, "sendMessage", &body, 15).await {
            Ok(msg) => {
                if let Some(id) = msg.get("message_id").and_then(Value::as_i64) {
                    let mut list = FORWARDED.lock().unwrap();
                    list.push((id, from, text));
                    let excess = list.len().saturating_sub(50);
                    list.drain(..excess);
                }
            }
            Err(err) => log::line(format!("telegram forward failed: {err}")),
        }
    });
}

fn send_plain(cfg: Config, text: String) {
    tauri::async_runtime::spawn(async move {
        let body = json!({ "chat_id": cfg.chat, "text": text });
        if let Err(err) = api(&cfg.token, "sendMessage", &body, 15).await {
            log::line(format!("telegram notify failed: {err}"));
        }
    });
}

/// A permission request with Allow / Deny buttons.
pub fn approval(app: &AppHandle, request_id: String, text: String) {
    let Some(cfg) = config(app) else { return };
    if !cfg.alerts || !cfg.approvals || !should_send(&cfg) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        let body = json!({
            "chat_id": cfg.chat,
            "text": text,
            "reply_markup": { "inline_keyboard": [[
                { "text": "⛔ Deny", "callback_data": format!("d:{request_id}") },
                { "text": "✅ Allow", "callback_data": format!("a:{request_id}") },
            ]]},
        });
        match api(&cfg.token, "sendMessage", &body, 15).await {
            Ok(msg) => {
                if let Some(id) = msg.get("message_id").and_then(Value::as_i64) {
                    let mut list = APPROVALS.lock().unwrap();
                    list.push((request_id, id));
                    // Only the recent ones matter; old ones have long timed out.
                    let excess = list.len().saturating_sub(20);
                    list.drain(..excess);
                }
            }
            Err(err) => log::line(format!("telegram approval failed: {err}")),
        }
    });
}

/// The request was answered (on the island or the phone): take the buttons off.
pub fn resolved(app: &AppHandle, request_id: &str, word: &str) {
    let message = {
        let mut list = APPROVALS.lock().unwrap();
        let pos = list.iter().position(|(id, _)| id == request_id);
        pos.map(|i| list.remove(i).1)
    };
    let Some(message_id) = message else { return };
    let Some(cfg) = config(app) else { return };
    let label = if word == "allow" { "✅ Allowed" } else { "⛔ Denied" };
    tauri::async_runtime::spawn(async move {
        let body = json!({
            "chat_id": cfg.chat,
            "message_id": message_id,
            "reply_markup": { "inline_keyboard": [[{ "text": label, "callback_data": "done" }]] },
        });
        let _ = api(&cfg.token, "editMessageReplyMarkup", &body, 15).await;
    });
}

/// Settings → "Find my chat": the last private chat that wrote to the bot.
pub async fn find_chat(app: &AppHandle) -> Result<FoundChat, String> {
    let token = token().ok_or("Save the bot token first.")?;
    let polling = app.state::<Shared>().settings.lock().unwrap().telegram_enabled;
    // While the listener runs it owns getUpdates (Telegram allows one reader),
    // so read what it saw instead.
    if !polling {
        let updates = api(&token, "getUpdates", &json!({ "timeout": 0 }), 15).await?;
        for update in updates.as_array().into_iter().flatten() {
            remember_chat(update.get("message"));
        }
    }
    let found = LAST_CHAT.lock().unwrap().clone();
    match found {
        Some((id, name)) => Ok(FoundChat { id: id.to_string(), name }),
        None => Err("NOT_FOUND".into()),
    }
}

/// Settings → "Send a test". Ignores the away rule: you are at the PC.
pub async fn test(app: &AppHandle, text: String) -> Result<(), String> {
    let token = token().ok_or("Save the bot token first.")?;
    let chat: i64 = app
        .state::<Shared>()
        .settings
        .lock()
        .unwrap()
        .telegram_chat_id
        .trim()
        .parse()
        .map_err(|_| "Find your chat first.".to_string())?;
    api(&token, "sendMessage", &json!({ "chat_id": chat, "text": text }), 15).await.map(|_| ())
}

fn remember_chat(message: Option<&Value>) {
    let Some(chat) = message.and_then(|m| m.get("chat")) else { return };
    if chat.get("type").and_then(Value::as_str) != Some("private") {
        return;
    }
    let Some(id) = chat.get("id").and_then(Value::as_i64) else { return };
    let name = chat
        .get("first_name")
        .or_else(|| chat.get("username"))
        .and_then(Value::as_str)
        .unwrap_or("you")
        .to_string();
    *LAST_CHAT.lock().unwrap() = Some((id, name));
}

/// Listens for button presses while Telegram is on. Long polling: one open
/// request at a time, nothing at all while Telegram is off.
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut offset: i64 = 0;
        loop {
            let (enabled, chat) = {
                let s = app.state::<Shared>().settings.lock().unwrap().clone();
                (s.telegram_enabled, s.telegram_chat_id.trim().parse::<i64>().ok())
            };
            let token = token();
            let (Some(token), true) = (token, enabled) else {
                tokio::time::sleep(Duration::from_secs(5)).await;
                continue;
            };
            let body = json!({
                "offset": offset,
                "timeout": 25,
                "allowed_updates": ["message", "callback_query"],
            });
            match api(&token, "getUpdates", &body, 35).await {
                Ok(updates) => {
                    for update in updates.as_array().into_iter().flatten() {
                        if let Some(id) = update.get("update_id").and_then(Value::as_i64) {
                            offset = offset.max(id + 1);
                        }
                        remember_chat(update.get("message"));
                        if let (Some(cq), Some(chat)) = (update.get("callback_query"), chat) {
                            on_button(&app, &token, chat, cq).await;
                        }
                        if let (Some(msg), Some(chat)) = (update.get("message"), chat) {
                            on_message(&app, &token, chat, msg).await;
                        }
                    }
                }
                Err(err) => {
                    log::line(format!("telegram listener: {err}"));
                    tokio::time::sleep(Duration::from_secs(10)).await;
                }
            }
        }
    });
}

/// A message you wrote to the bot from your phone. Only your own chat is
/// heard; the island decides what to do with it (status, note, question).
async fn on_message(app: &AppHandle, token: &str, chat: i64, msg: &Value) {
    let from_chat = msg.get("chat").and_then(|c| c.get("id")).and_then(Value::as_i64);
    if from_chat != Some(chat) {
        log::line("telegram: ignored a message from another chat");
        return;
    }
    // A photo or a PDF (a letter, a screenshot of a suspicious message…).
    let file = attached_file(msg);
    let text = msg
        .get("text")
        .or_else(|| msg.get("caption"))
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
        .to_string();
    if text.is_empty() && file.is_none() {
        let _ = api(token, "sendMessage", &json!({
            "chat_id": chat,
            "text": "🐙 Emery reads text, photos and PDFs.",
        }), 10).await;
        return;
    }
    let saved = match file {
        Some((file_id, name)) => match download(token, &file_id, &name).await {
            Ok(path) => Some(json!({ "name": name, "path": path })),
            Err(err) => {
                log::line(format!("telegram: file not downloaded: {err}"));
                let _ = api(token, "sendMessage", &json!({ "chat_id": chat, "text": format!("⚠️ {err}") }), 10).await;
                return;
            }
        },
        None => None,
    };
    // Forwarded from someone else: a good moment for the scam check.
    let forwarded = msg.get("forward_origin").is_some() || msg.get("forward_from").is_some()
        || msg.get("forward_sender_name").is_some() || msg.get("forward_date").is_some();
    let text = text.as_str();
    log::line("telegram: message from your phone");
    let _ = api(token, "sendChatAction", &json!({ "chat_id": chat, "action": "typing" }), 10).await;
    // Telegram's "Reply" on a forwarded WhatsApp message answers that person.
    let replied = msg
        .get("reply_to_message")
        .and_then(|r| r.get("message_id"))
        .and_then(Value::as_i64)
        .and_then(|id| {
            FORWARDED.lock().unwrap().iter().find(|(m, _, _)| *m == id).map(|(_, from, text)| json!({ "from": from, "text": text }))
        });
    let _ = app.emit_to(
        WINDOW_LABEL,
        "telegram-message",
        json!({ "text": text, "replyTo": replied, "file": saved, "forwarded": forwarded }),
    );
}

/// The photo (largest size) or the PDF / image document in a message.
fn attached_file(msg: &Value) -> Option<(String, String)> {
    if let Some(sizes) = msg.get("photo").and_then(Value::as_array) {
        let best = sizes.iter().max_by_key(|p| p.get("file_size").and_then(Value::as_u64).unwrap_or(0))?;
        let id = best.get("file_id")?.as_str()?.to_string();
        return Some((id, "photo.jpg".into()));
    }
    let doc = msg.get("document")?;
    let mime = doc.get("mime_type").and_then(Value::as_str).unwrap_or("");
    if !(mime.starts_with("image/") || mime == "application/pdf") {
        return None;
    }
    let id = doc.get("file_id")?.as_str()?.to_string();
    let name = doc.get("file_name").and_then(Value::as_str).unwrap_or("document.pdf").to_string();
    Some((id, name))
}

/// Downloads a file the user sent to the bot into Emery's inbox.
async fn download(token: &str, file_id: &str, name: &str) -> Result<String, String> {
    let info = api(token, "getFile", &json!({ "file_id": file_id }), 15).await?;
    let size = info.get("file_size").and_then(Value::as_u64).unwrap_or(0);
    if size > 12 * 1024 * 1024 {
        return Err("That file is too big (over 12 MB).".into());
    }
    let remote = info.get("file_path").and_then(Value::as_str).ok_or("Telegram didn't give the file.")?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.without_url().to_string())?;
    let bytes = client
        .get(format!("https://api.telegram.org/file/bot{token}/{remote}"))
        .send()
        .await
        .map_err(|e| format!("network error: {}", e.without_url()))?
        .bytes()
        .await
        .map_err(|e| e.without_url().to_string())?;
    // getFile's file_size is optional: check what actually arrived too.
    if bytes.len() as u64 > 12 * 1024 * 1024 {
        return Err("That file is too big (over 12 MB).".into());
    }
    let dir = crate::files::inbox_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // Only a safe file name of our own: never a path from outside.
    let ext = std::path::Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .filter(|e| matches!(e.as_str(), "jpg" | "jpeg" | "png" | "webp" | "heic" | "pdf"))
        .unwrap_or_else(|| "jpg".into());
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let path = dir.join(format!("phone-{stamp}.{ext}"));
    std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// Writes to your chat whatever Emery wants to tell you, split into
/// Telegram-sized pieces. Ignores the away rule: you asked, or you clicked.
pub async fn reply(app: &AppHandle, text: &str) -> Result<(), String> {
    let token = token().ok_or("Save the bot token first.")?;
    let chat: i64 = app
        .state::<Shared>()
        .settings
        .lock()
        .unwrap()
        .telegram_chat_id
        .trim()
        .parse()
        .map_err(|_| "Find your chat first (Settings → Telegram).".to_string())?;
    let chars: Vec<char> = text.chars().collect();
    for piece in chars.chunks(3900) {
        let part: String = piece.iter().collect();
        api(&token, "sendMessage", &json!({ "chat_id": chat, "text": part }), 15).await?;
    }
    Ok(())
}

async fn on_button(app: &AppHandle, token: &str, chat: i64, cq: &Value) {
    let cq_id = cq.get("id").and_then(Value::as_str).unwrap_or_default().to_string();
    let from_chat = cq
        .get("message")
        .and_then(|m| m.get("chat"))
        .and_then(|c| c.get("id"))
        .and_then(Value::as_i64);
    // Somebody else's chat: not a word, not an answer.
    if from_chat != Some(chat) {
        log::line("telegram: ignored a button from another chat");
        return;
    }
    let data = cq.get("data").and_then(Value::as_str).unwrap_or_default();
    // A button of the phone Builder ("b:…"): the island decides what it means.
    if let Some(choice) = data.strip_prefix("b:") {
        let _ = api(token, "answerCallbackQuery", &json!({ "callback_query_id": cq_id, "text": "✓" }), 10).await;
        // Take the buttons away so a second tap can't answer twice.
        if let Some(id) = cq.get("message").and_then(|m| m.get("message_id")).and_then(Value::as_i64) {
            let _ = api(
                token,
                "editMessageReplyMarkup",
                &json!({ "chat_id": chat, "message_id": id, "reply_markup": { "inline_keyboard": [] } }),
                10,
            )
            .await;
        }
        let _ = app.emit_to(WINDOW_LABEL, "telegram-button", json!({ "data": choice }));
        return;
    }
    let (word, request_id) = match data.split_once(':') {
        Some(("a", id)) => ("allow", id),
        Some(("d", id)) => ("deny", id),
        _ => {
            let _ = api(token, "answerCallbackQuery", &json!({ "callback_query_id": cq_id }), 10).await;
            return;
        }
    };
    let still_waiting = app
        .state::<crate::pipe::Pending>()
        .0
        .lock()
        .unwrap()
        .contains_key(request_id);
    let reply = if still_waiting {
        log::line(format!("telegram answered {word} id={request_id}"));
        crate::pipe::answer(app, request_id, word);
        let _ = app.emit_to(
            WINDOW_LABEL,
            "approval-decided",
            json!({ "requestId": request_id, "decision": word }),
        );
        if word == "allow" { "✅" } else { "⛔" }
    } else {
        "⌛ Too late: answered in the terminal."
    };
    let _ = api(
        token,
        "answerCallbackQuery",
        &json!({ "callback_query_id": cq_id, "text": reply }),
        10,
    )
    .await;
}

// ── Rich messages for the phone Builder ─────────────────────────────────────

#[derive(serde::Deserialize)]
pub struct Button {
    pub text: String,
    /// Sent back as "b:<data>" when tapped (at most 60 characters).
    pub data: String,
}

fn your_chat(app: &AppHandle) -> Result<(String, i64), String> {
    let token = token().ok_or("Save the bot token first.")?;
    let chat: i64 = app
        .state::<Shared>()
        .settings
        .lock()
        .unwrap()
        .telegram_chat_id
        .trim()
        .parse()
        .map_err(|_| "Find your chat first (Settings → Telegram).".to_string())?;
    Ok((token, chat))
}

/// A message with tap-to-answer buttons under it.
pub async fn send_buttons(app: &AppHandle, text: &str, rows: Vec<Vec<Button>>) -> Result<(), String> {
    let (token, chat) = your_chat(app)?;
    let keyboard: Vec<Vec<Value>> = rows
        .into_iter()
        .map(|row| {
            row.into_iter()
                .map(|b| {
                    let data: String = format!("b:{}", b.data).chars().take(64).collect();
                    json!({ "text": b.text, "callback_data": data })
                })
                .collect()
        })
        .collect();
    let text: String = text.chars().take(3900).collect();
    api(&token, "sendMessage", &json!({ "chat_id": chat, "text": text, "reply_markup": { "inline_keyboard": keyboard } }), 15)
        .await
        .map(|_| ())
}

/// A native Telegram quiz (tap an answer, see right or wrong and why).
pub async fn send_quiz(app: &AppHandle, question: &str, options: Vec<String>, correct: usize, explanation: &str) -> Result<(), String> {
    let (token, chat) = your_chat(app)?;
    let options: Vec<String> = options.into_iter().take(10).map(|o| o.chars().take(100).collect()).collect();
    if options.len() < 2 || correct >= options.len() {
        return Err("A quiz needs at least two answers.".into());
    }
    let body = json!({
        "chat_id": chat,
        "question": question.chars().take(300).collect::<String>(),
        "options": options.iter().map(|o| json!({ "text": o })).collect::<Vec<_>>(),
        "type": "quiz",
        "correct_option_id": correct,
        "explanation": explanation.chars().take(200).collect::<String>(),
        "is_anonymous": false,
    });
    api(&token, "sendPoll", &body, 15).await.map(|_| ())
}

/// A picture or a file, uploaded as multipart/form-data. `field` is "photo" or "document".
pub async fn send_file(app: &AppHandle, method: &str, field: &str, name: &str, mime: &str, bytes: Vec<u8>, caption: &str) -> Result<(), String> {
    let (token, chat) = your_chat(app)?;
    if bytes.len() > 10 * 1024 * 1024 {
        return Err("That file is too big to send.".into());
    }
    let body = multipart(chat, field, name, mime, &bytes, caption);
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.without_url().to_string())?;
    let response = client
        .post(format!("https://api.telegram.org/bot{token}/{method}"))
        .header("content-type", format!("multipart/form-data; boundary={BOUNDARY}"))
        .body(body)
        .send()
        .await
        .map_err(|e| format!("network error: {}", e.without_url()))?;
    let value: Value = response.json().await.map_err(|e| e.without_url().to_string())?;
    if value.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(())
    } else {
        Err(value.get("description").and_then(Value::as_str).unwrap_or("unknown error").to_string())
    }
}

const BOUNDARY: &str = "----EmeryBoundary7MA4YWxkTrZu0gW";

/// The form body by hand: chat_id, caption and one file. (No extra crate needed.)
fn multipart(chat: i64, field: &str, name: &str, mime: &str, bytes: &[u8], caption: &str) -> Vec<u8> {
    // Only a plain file name of our own in the header.
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_')).take(60).collect();
    let safe = if safe.is_empty() { "file".to_string() } else { safe };
    let caption: String = caption.chars().take(1000).collect();
    let mut out = Vec::with_capacity(bytes.len() + 600);
    let text_part = |out: &mut Vec<u8>, key: &str, value: &str| {
        out.extend_from_slice(format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{key}\"\r\n\r\n{value}\r\n").as_bytes());
    };
    text_part(&mut out, "chat_id", &chat.to_string());
    if !caption.is_empty() {
        text_part(&mut out, "caption", &caption);
    }
    out.extend_from_slice(
        format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{safe}\"\r\nContent-Type: {mime}\r\n\r\n").as_bytes(),
    );
    out.extend_from_slice(bytes);
    out.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn multipart_body_is_well_formed() {
        let body = multipart(42, "document", "my sketch?.ino", "text/plain", b"void setup(){}", "Your code");
        let text = String::from_utf8(body).unwrap();
        assert!(text.contains("name=\"chat_id\"\r\n\r\n42\r\n"));
        assert!(text.contains("filename=\"mysketch.ino\""));
        assert!(text.contains("void setup(){}"));
        assert!(text.ends_with(&format!("--{BOUNDARY}--\r\n")));
    }
}
