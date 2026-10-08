// WhatsApp messages: see them on the island (or on Telegram when you're away)
// and answer by voice or from Telegram.
//
// Personal WhatsApp has no API. What Emery reads is the Windows notification
// that WhatsApp for Windows shows ("Mum: are you coming?"), through Windows'
// own notification listener — only after the user allows it in Windows, and
// only while "Watch WhatsApp" is on. Nothing is read from WhatsApp itself.
//
// Answering opens WhatsApp for Windows on that person's chat with the reply
// already written. With "Send right away" on, Emery then presses Enter — but
// only when the window in front really is WhatsApp; otherwise the reply stays
// written there and the user sends it. Only people saved in Emery's contacts
// (with a phone number) can be answered, so a misheard name never reaches a
// stranger.

use std::time::Duration;

use serde::Serialize;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};

use crate::island::WINDOW_LABEL;
use crate::settings::Contact;
use crate::{log, telegram, voice, Shared};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Incoming {
    /// Which app it came from ("WhatsApp").
    pub app: String,
    /// The sender (or group) as WhatsApp shows it.
    pub from: String,
    pub text: String,
    /// True when nobody has used the PC for a while.
    pub away: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyResult {
    /// The message as written in WhatsApp.
    pub text: String,
    /// The contact it went to.
    pub to: String,
    /// "sent" (Enter pressed) or "written" (waiting for the user to send).
    pub status: String,
}

// ── Watching notifications ────────────────────────────────────────────────────

/// "allowed", "denied", "unspecified" or "unsupported".
pub fn access(request: bool) -> String {
    imp::access(request)
}

/// Polls the notification list every two seconds while "Watch WhatsApp" is on.
pub fn start(app: AppHandle) {
    std::thread::spawn(move || imp::watch(app));
}

/// A new WhatsApp notification: to the island, and to Telegram when away.
#[cfg_attr(not(windows), allow(dead_code))]
fn deliver(app: &AppHandle, from: String, text: String) {
    let (on_screen, to_phone) = {
        let shared = app.state::<Shared>();
        let s = shared.settings.lock().unwrap();
        (s.messages_on_screen, s.messages_to_telegram)
    };
    let away = telegram::is_away();
    log::line("whatsapp message noticed");
    let incoming = Incoming { app: "WhatsApp".into(), from, text, away };
    let _ = app.emit_to(WINDOW_LABEL, "incoming-message", incoming.clone());
    if to_phone && (away || !on_screen) {
        telegram::forward_message(app, &incoming.from, &incoming.text);
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Unread {
    pub from: String,
    /// When Emery first saw the oldest still-unread message from them.
    pub since_ms: u64,
    pub count: usize,
}

/// Tells the island who has unread WhatsApp messages, when that changes.
#[cfg_attr(not(windows), allow(dead_code))]
fn report_unread(app: &AppHandle, unread: &std::collections::HashMap<u32, (String, u64)>, last: &mut String) {
    let mut by: std::collections::BTreeMap<String, (u64, usize)> = std::collections::BTreeMap::new();
    for (from, at) in unread.values() {
        let e = by.entry(from.clone()).or_insert((*at, 0));
        e.0 = e.0.min(*at);
        e.1 += 1;
    }
    let list: Vec<Unread> = by.into_iter().map(|(from, (since_ms, count))| Unread { from, since_ms, count }).collect();
    let key = list.iter().map(|u| format!("{}:{}:{}", u.from, u.since_ms, u.count)).collect::<Vec<_>>().join("|");
    if &key != last {
        *last = key;
        let _ = app.emit_to(WINDOW_LABEL, "whatsapp-unread", list);
    }
}

/// Splits a notification's text lines into (sender, message).
#[cfg_attr(not(windows), allow(dead_code))]
fn split_texts(texts: &[String]) -> Option<(String, String)> {
    let mut lines = texts.iter().map(|t| t.trim()).filter(|t| !t.is_empty());
    let from = lines.next()?.to_string();
    let body: Vec<&str> = lines.collect();
    if body.is_empty() {
        return None;
    }
    Some((from, body.join("\n")))
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::collections::HashSet;
    use windows::UI::Notifications::Management::{UserNotificationListener, UserNotificationListenerAccessStatus};
    use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds, UserNotification};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    fn status_word(s: UserNotificationListenerAccessStatus) -> &'static str {
        if s == UserNotificationListenerAccessStatus::Allowed {
            "allowed"
        } else if s == UserNotificationListenerAccessStatus::Denied {
            "denied"
        } else {
            "unspecified"
        }
    }

    pub fn access(request: bool) -> String {
        // Runs on its own thread so COM is set up the way WinRT wants it.
        std::thread::spawn(move || {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let Ok(listener) = UserNotificationListener::Current() else { return "unsupported".to_string() };
            if request {
                if let Ok(op) = listener.RequestAccessAsync() {
                    if let Ok(status) = op.get() {
                        return status_word(status).to_string();
                    }
                }
            }
            match listener.GetAccessStatus() {
                Ok(status) => status_word(status).to_string(),
                Err(_) => "unsupported".to_string(),
            }
        })
        .join()
        .unwrap_or_else(|_| "unsupported".to_string())
    }

    fn read(n: &UserNotification) -> windows::core::Result<(String, Vec<String>)> {
        let app_name = n.AppInfo()?.DisplayInfo()?.DisplayName()?.to_string();
        let binding = n.Notification()?.Visual()?.GetBinding(&KnownNotificationBindings::ToastGeneric()?)?;
        let mut texts = Vec::new();
        for element in binding.GetTextElements()? {
            texts.push(element.Text()?.to_string());
        }
        Ok((app_name, texts))
    }

    pub fn watch(app: AppHandle) {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut seen: HashSet<u32> = HashSet::new();
        // WhatsApp notifications still in the Action Center: id → (sender, first seen).
        // Still there = still unread (opening the chat clears them).
        let mut unread: std::collections::HashMap<u32, (String, u64)> = std::collections::HashMap::new();
        let mut last_report = String::new();
        // The first pass after switching on only notes what is already there:
        // old messages are not announced again.
        let mut primed = false;
        let mut warned = false;
        loop {
            let enabled = app.state::<Shared>().settings.lock().unwrap().watch_whatsapp;
            if !enabled {
                primed = false;
                seen.clear();
                unread.clear();
                // Switched off: the island must not keep showing old unread names.
                report_unread(&app, &unread, &mut last_report);
                std::thread::sleep(Duration::from_secs(3));
                continue;
            }
            let listener = match UserNotificationListener::Current() {
                Ok(l) => l,
                Err(_) => {
                    std::thread::sleep(Duration::from_secs(30));
                    continue;
                }
            };
            let allowed = listener
                .GetAccessStatus()
                .map(|s| s == UserNotificationListenerAccessStatus::Allowed)
                .unwrap_or(false);
            if !allowed {
                if !warned {
                    log::line("whatsapp: Windows has not allowed reading notifications");
                    warned = true;
                }
                std::thread::sleep(Duration::from_secs(10));
                continue;
            }
            warned = false;
            let list = listener.GetNotificationsAsync(NotificationKinds::Toast).and_then(|op| op.get());
            if let Ok(list) = list {
                let mut current = HashSet::new();
                for n in list {
                    let Ok(id) = n.Id() else { continue };
                    current.insert(id);
                    if seen.contains(&id) {
                        continue;
                    }
                    let Ok((app_name, texts)) = read(&n) else { continue };
                    if !app_name.to_lowercase().contains("whatsapp") {
                        continue;
                    }
                    if let Some((from, text)) = split_texts(&texts) {
                        unread.entry(id).or_insert_with(|| (from.clone(), now_ms()));
                        // Old ones from before switching on are counted, not announced.
                        if primed {
                            deliver(&app, from, text);
                        }
                    }
                }
                // Forget the ones that are gone from the Action Center.
                seen = current;
                unread.retain(|id, _| seen.contains(id));
                primed = true;
                report_unread(&app, &unread, &mut last_report);
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    pub fn access(_request: bool) -> String {
        "unsupported".into()
    }

    pub fn watch(_app: AppHandle) {}
}

// ── Answering ─────────────────────────────────────────────────────────────────

/// The reply, written from what the user said (`instruction`, typed) or a
/// recording of them saying it (`audio`, WAV base64).
async fn compose(model: &str, from: &str, incoming: &str, instruction: Option<&str>, audio: Option<String>) -> Result<String, String> {
    let task = format!(
        "Write the WhatsApp reply the user wants to send to {from}, who wrote: «{incoming}». \
If the user dictated the exact words, use their words (drop filler like um / euh, fix spelling). \
If they described what to say (\"tell her I'm late but nicely\"), write it as they would: short, natural, \
in the language of the message they received unless they ask for another. \
Never add facts they didn't give. Reply with the message only, no quotes."
    );
    let mut parts = Vec::new();
    match (instruction, audio) {
        (_, Some(a)) => {
            parts.push(json!({ "inline_data": { "mime_type": "audio/wav", "data": a } }));
            parts.push(json!({ "text": format!("{task}\nThe recording is the user saying what to reply.") }));
        }
        (Some(i), None) => parts.push(json!({ "text": format!("{task}\nWhat the user said: «{i}»") })),
        (None, None) => return Err("What should Emery answer?".into()),
    }
    let body = json!({
        "contents": [{ "role": "user", "parts": parts }],
        "generationConfig": { "temperature": 0.3 },
    });
    let text = voice::generate(model, &body).await?;
    let text = text.trim().trim_matches(['«', '»', '"']).trim().to_string();
    if text.is_empty() {
        return Err("Emery didn't hear what to answer. Try again.".into());
    }
    Ok(text)
}

/// Answers `from`: writes the reply in WhatsApp, and sends it when "Send
/// right away" is on and WhatsApp is really the window in front.
pub async fn reply(
    app: &AppHandle,
    from: &str,
    incoming: &str,
    instruction: Option<String>,
    audio: Option<String>,
) -> Result<ReplyResult, String> {
    let (model, contacts, send_now): (String, Vec<Contact>, bool) = {
        let shared = app.state::<Shared>();
        let s = shared.settings.lock().unwrap();
        (s.gemini_model.clone(), s.contacts.clone(), s.send_right_away)
    };
    // Exact name or alias only: find_contact also accepts a name *inside* what
    // was said, so a group called "Ana's birthday" would reach Ana herself.
    let norm = |s: &str| s.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>();
    let from_n = norm(from);
    let contact = voice::find_contact(&contacts, from)
        .filter(|c| std::iter::once(c.name.as_str()).chain(c.aliases.split(',')).any(|n| norm(n) == from_n))
        .filter(|c| !c.phone.trim().is_empty())
        .cloned()
        .ok_or_else(|| {
            format!(
                "\"{from}\" isn't in your contacts with a phone number. Add them in Settings → Contacts \
(with the same name WhatsApp shows) and Emery can answer them."
            )
        })?;
    let text = compose(&model, from, incoming, instruction.as_deref(), audio).await?;
    let phone = contact.phone.clone();
    let message = text.clone();
    let sent = tauri::async_runtime::spawn_blocking(move || imp_send::write_and_maybe_send(&phone, &message, send_now))
        .await
        .map_err(|e| e.to_string())??;
    log::line(if sent { "whatsapp reply sent" } else { "whatsapp reply written" });
    Ok(ReplyResult { text, to: contact.name, status: if sent { "sent".into() } else { "written".into() } })
}

mod imp_send {
    use super::*;

    /// Opens the chat with the text in it; presses Enter only if asked and
    /// WhatsApp is in front. Returns whether it was sent.
    pub fn write_and_maybe_send(phone: &str, text: &str, send_now: bool) -> Result<bool, String> {
        let phone: String = phone.chars().filter(|c| c.is_ascii_digit()).collect();
        if phone.len() < 6 {
            return Err("That contact's number looks too short. Check it in Settings → Contacts.".into());
        }
        // WhatsApp already in front might still be showing another chat when
        // Enter lands, so then the reply is only written: you're right there.
        let was_in_front = whatsapp_in_front();
        voice::run("whatsapp", &json!({ "phone": phone, "text": text }), "", "")?;
        if !send_now || was_in_front {
            return Ok(false);
        }
        // Wait for WhatsApp to come to the front with the chat open.
        for _ in 0..30 {
            std::thread::sleep(Duration::from_millis(200));
            if whatsapp_in_front() {
                // A moment more for the text to land in the message box.
                std::thread::sleep(Duration::from_millis(900));
                return Ok(whatsapp_in_front() && press_enter());
            }
        }
        Ok(false)
    }

    #[cfg(windows)]
    fn whatsapp_in_front() -> bool {
        use windows::core::PWSTR;
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
        };
        use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return false;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return false;
            }
            let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return false };
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(process, PROCESS_NAME_FORMAT(0), PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(process);
            ok && String::from_utf16_lossy(&buf[..len as usize]).to_lowercase().contains("whatsapp")
        }
    }

    #[cfg(windows)]
    fn press_enter() -> bool {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY,
            VK_CONTROL, VK_MENU, VK_RETURN, VK_SHIFT,
        };
        let key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        // Shift+Enter would only add a new line: let go of the modifiers first.
        let inputs = [
            key(VK_SHIFT, true),
            key(VK_CONTROL, true),
            key(VK_MENU, true),
            key(VK_RETURN, false),
            key(VK_RETURN, true),
        ];
        let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
        sent as usize == inputs.len()
    }

    #[cfg(not(windows))]
    fn whatsapp_in_front() -> bool {
        false
    }

    #[cfg(not(windows))]
    fn press_enter() -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_sender_and_text() {
        let t = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(split_texts(&t(&["Mum", "Are you coming?"])), Some(("Mum".into(), "Are you coming?".into())));
        assert_eq!(split_texts(&t(&["Mum"])), None);
        assert_eq!(split_texts(&t(&["", "Team", "Ana: hi", "Bo: yo"])), Some(("Team".into(), "Ana: hi\nBo: yo".into())));
    }
}
