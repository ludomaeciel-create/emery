// Voice to action: "open YouTube and play lofi", "find my CV", "write to mum
// that I'm late", "add dentist on Friday at 3".
//
// The island records a few seconds of audio and sends it here as WAV. One
// Gemini call (the user's free key) turns it into a transcript plus one action
// from a short, fixed list. Running the action is a separate step, and every
// action is one of a few known shapes built here — the model never gets to
// pick a program to run or a URL scheme to open.
//
// Nothing is ever sent on the user's behalf without a click: a message, an
// email, a call, an event or a reminder first shows as a card in the island,
// and only the user's Send / Call / Add button goes further. Contacts are
// resolved here, from Settings: the model only ever hears names, never numbers
// or addresses, and cannot make one up.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::settings::Contact;
use crate::{gemini, platform, secrets};

/// About 30 s of 16 kHz mono WAV, base64. Anything bigger is refused.
const MAX_AUDIO_B64: usize = 1_400_000;

const ACTIONS: &str = r#"Pick exactly one action:
- "open_url": open a website. args: {"url": "https://..."}
- "web_search": search the web. args: {"query": "..."}
- "youtube": find or play something on YouTube. args: {"query": "..."}
- "music": play music. args: {"query": "..."} (song, artist or mood, e.g. "lofi")
- "find_file": find a file on this PC. args: {"query": "words from the file name", "kind": "pdf|document|image|spreadsheet|presentation|video|audio|any"}
- "whatsapp": write a WhatsApp message. args: {"contact": "who, as said", "text": "the message itself", "phone": "digits with country code, only if spoken"}
- "email": write an email. args: {"contact": "who, as said", "to": "address only if spelled out", "subject": "...", "body": "the email, written properly"}
- "call": phone someone. args: {"contact": "who, as said", "phone": "digits only if spoken"}
- "reminder": remind the person later. args: {"text": "what to remember", "at": "YYYY-MM-DDTHH:MM"} (local time; "in 10 minutes" counts from now; a day with no time means 09:00)
- "calendar": add an event to Google Calendar. args: {"title": "...", "start": "YYYY-MM-DDTHH:MM", "end": "YYYY-MM-DDTHH:MM", "details": "..."} (local time; if no end, one hour after start)
- "note": save a short note of the person's own words. args: {"text": "what they said to note, nothing added"}
- "write_doc": write something new and keep it as a document (a recipe, a letter, a summary, a plan, a list, an essay…), or "put this in a document / Google Doc / Notion". args: {"title": "a short title", "request": "what to write, with every detail they gave; empty when they mean Emery's last answer"}
- "open_notes": open my notes / my documents. args: {}
- "new_doc": start a new Google Doc. args: {}
- "notion": open a new Notion page. args: {}
- "send_to_phone": send something to the user's own phone over Telegram. args: {"text": "what to send, or empty to send Emery's last answer"}
- "focus": start a focus session (messages held, distractions noticed). args: {"minutes": 25, "label": "what they will work on"}
- "stop_focus": end the focus session. args: {}
- "homework": help with the homework or exercise on screen, with hints. args: {}
- "open_app": open one or more apps or websites, e.g. "open WhatsApp, Telegram and YouTube". args: {"apps": ["whatsapp", "telegram", "youtube"]} — app names like whatsapp, telegram, spotify, discord, teams, outlook, calendar, camera, word, excel, powerpoint, chrome, edge, calculator, notepad, paint, files, terminal, vscode, arduino, settings, store; websites by name (youtube, gmail, github, chatgpt…) or by address ("bbc.com"). Use "music"/"youtube" instead when they want something played.
- "answer": anything else, or a question: answer it in "say". args: {}"#;

#[derive(Serialize, Deserialize, Clone)]
pub struct Parsed {
    pub transcript: String,
    pub action: String,
    #[serde(default)]
    pub args: Value,
    #[serde(default)]
    pub say: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundFile {
    name: String,
    path: String,
    folder: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ActionResult {
    /// Files found by find_file, newest first.
    files: Vec<FoundFile>,
    /// Where a note was written.
    note_path: Option<String>,
}

fn gemini_key() -> Result<String, String> {
    secrets::get("gemini-api-key")
        .ok_or_else(|| "Voice uses your free Gemini key. Add it in Settings → AI chat.".to_string())
}

/// Voice jobs (understand a command, write down dictation) are short and need
/// speed more than depth: Flash-Lite answers in a second or two, with no
/// "thinking" pause. The chosen model is the backup if Lite refuses.
pub(crate) async fn generate_fast(model: &str, body: &Value) -> Result<String, String> {
    match generate(gemini::LITE_MODEL, body).await {
        Err(e) if !e.contains("API key") && !e.contains("401") && !e.contains("403") => {
            crate::log::line(format!(
                "voice: Flash-Lite failed ({e}), using the chosen model"
            ));
            generate(model, body).await
        }
        other => other,
    }
}

/// One Gemini call, retried on the lighter model when the free limit is hit.
/// Returns the text of the first answer.
pub(crate) async fn generate(model: &str, body: &Value) -> Result<String, String> {
    let key = gemini_key()?;
    let model = if model.trim().is_empty() {
        gemini::DEFAULT_MODEL
    } else {
        model.trim()
    };
    let mut attempt = gemini::call(&key, model, body).await;
    if matches!(&attempt, Err(e) if e.starts_with(gemini::LIMIT_MESSAGE)) && model != gemini::LITE_MODEL {
        attempt = gemini::call(&key, gemini::LITE_MODEL, body).await;
    }
    // Both Gemini models out of free requests: text jobs (plans, quizzes,
    // summaries) go to the backup AI. Audio stays with Gemini.
    if matches!(&attempt, Err(e) if e.starts_with(gemini::LIMIT_MESSAGE)) && crate::groq::available() {
        if let Some((messages, json_mode)) = crate::groq::messages_from_body(body) {
            match crate::groq::ask(&messages, json_mode).await {
                Ok(text) => return Ok(text),
                Err(e) => crate::log::line(format!("groq backup failed: {e}")),
            }
        }
    }
    let response = attempt?;
    response
        .pointer("/candidates/0/content/parts/0/text")
        .and_then(Value::as_str)
        .map(|t| t.trim().to_string())
        .ok_or_else(|| "Emery didn't catch that. Try again.".to_string())
}

fn strip_fences(text: &str) -> &str {
    text.trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim()
}

/// Lower-case letters and digits only, for matching names.
fn norm(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}

/// The contact meant by `said` ("mum", "Ana Silva", "my mom"): an exact name
/// or alias first, then one contained in what was said.
pub fn find_contact<'a>(contacts: &'a [Contact], said: &str) -> Option<&'a Contact> {
    let said_n = norm(said);
    if said_n.is_empty() {
        return None;
    }
    let names = |c: &'a Contact| {
        std::iter::once(c.name.as_str())
            .chain(c.aliases.split(','))
            .map(norm)
            .filter(|n| !n.is_empty())
            .collect::<Vec<_>>()
    };
    contacts
        .iter()
        .find(|c| names(c).iter().any(|n| *n == said_n))
        .or_else(|| {
            contacts.iter().find(|c| {
                names(c)
                    .iter()
                    .any(|n| n.len() > 2 && said_n.contains(n.as_str()))
            })
        })
}

/// Fills in the number or address of the contact the model named.
fn resolve_contact(parsed: &mut Parsed, contacts: &[Contact]) {
    let said = arg(&parsed.args, "contact").to_string();
    let Some(c) = find_contact(contacts, &said) else {
        return;
    };
    let args = parsed.args.as_object_mut().expect("args is an object");
    args.insert("contactName".into(), json!(c.name));
    if !c.phone.trim().is_empty() {
        args.insert("phone".into(), json!(c.phone.trim()));
    }
    if !c.email.trim().is_empty() {
        args.insert("to".into(), json!(c.email.trim()));
    }
}

/// Audio (WAV, base64) → transcript + action, in one Gemini call.
pub async fn parse(
    model: &str,
    audio_b64: String,
    now: String,
    language: String,
    contacts: &[Contact],
) -> Result<Parsed, String> {
    if audio_b64.len() > MAX_AUDIO_B64 {
        return Err("That recording is too long. Keep it under 30 seconds.".into());
    }
    // Names only: numbers and addresses stay on this PC.
    let known: Vec<String> = contacts
        .iter()
        .filter(|c| !c.name.trim().is_empty())
        .map(|c| {
            let aliases = c.aliases.trim();
            if aliases.is_empty() {
                c.name.trim().to_string()
            } else {
                format!("{} ({aliases})", c.name.trim())
            }
        })
        .collect();
    let known = if known.is_empty() {
        "none saved".to_string()
    } else {
        known.join("; ")
    };
    let instructions = format!(
        "You are the voice command reader of Emery, a desktop assistant on Windows. \
Listen to the audio. The person may speak any language. Local date and time now: {now}. \
The person's contacts: {known}. For \"contact\", use the matching contact name when there is one. \
{ACTIONS}\n\nReply with JSON only, no markdown: \
{{\"transcript\": \"exactly what was said\", \"action\": \"...\", \"args\": {{...}}, \
\"say\": \"one short sentence in {language} saying what you are doing, or the answer for action answer\"}}. \
If the audio is silent or unclear, use action \"answer\" and ask them to repeat in \"say\"."
    );
    let body = json!({
        "contents": [{ "role": "user", "parts": [
            { "inline_data": { "mime_type": "audio/wav", "data": audio_b64 } },
            { "text": instructions },
        ]}],
        "generationConfig": { "responseMimeType": "application/json", "temperature": 0.2 },
    });
    let text = generate_fast(model, &body).await?;
    let mut parsed: Parsed = serde_json::from_str(strip_fences(&text))
        .map_err(|_| "Emery didn't catch that. Try again.".to_string())?;
    if !parsed.args.is_object() {
        parsed.args = json!({});
    }
    resolve_contact(&mut parsed, contacts);
    Ok(parsed)
}

/// Rewrites a message: "shorter", "polite", "friendly" or "fix" (spelling only).
pub async fn rewrite(model: &str, text: &str, how: &str) -> Result<String, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("There is nothing to rewrite yet.".into());
    }
    let ask = match how {
        "shorter" => "Make it shorter: keep every fact, drop the padding.",
        "polite" => "Make it more polite and warm, without making it longer than needed.",
        "friendly" => "Make it more relaxed and friendly.",
        _ => "Fix the spelling, grammar and punctuation only.",
    };
    let body = json!({
        "contents": [{ "role": "user", "parts": [{ "text": format!(
            "{ask} Keep the same language and the same meaning. Reply with the new text only, \
    no quotes, no explanation.\n\n{text}"
        ) }] }],
        "generationConfig": { "temperature": 0.4 },
    });
    generate(model, &body).await
}

/// Three multiple-choice questions on what the agent just built, as JSON text:
/// [{"q", "options": [4], "answer": 0-3, "why"}]. `reader` says who the
/// student is and which language to use.
pub async fn quiz(model: &str, material: &str, reader: &str) -> Result<String, String> {
    let material: String = material.chars().take(14_000).collect();
    let body = json!({
        "contents": [{ "role": "user", "parts": [{ "text": format!(
            "You are a kind senior engineer checking that a student understands the code their AI agent just wrote. \
    From the material below, write exactly 3 multiple-choice questions about UNDERSTANDING: what a piece of code does, \
    why it is needed, what would happen if it were removed or changed. No trivia (no file names, no line numbers). \
    Each question has 4 short options, exactly one correct. Vary which option is correct. \
    Add a one-sentence explanation of the right answer. {reader}\n\
    Reply with JSON only: [{{\"q\": \"...\", \"options\": [\"...\", \"...\", \"...\", \"...\"], \"answer\": 0, \"why\": \"...\"}}]\n\n\
    MATERIAL:\n{material}"
        ) }] }],
        "generationConfig": { "responseMimeType": "application/json", "temperature": 0.5 },
    });
    let text = generate(model, &body).await?;
    let cleaned = strip_fences(&text).to_string();
    let parsed: Value = serde_json::from_str(&cleaned)
        .map_err(|_| "Emery couldn't write the quiz. Try again.".to_string())?;
    let ok = parsed.as_array().map(|qs| {
        !qs.is_empty()
            && qs.iter().all(|q| {
                q.get("q").and_then(Value::as_str).is_some()
                    && q.get("options")
                        .and_then(Value::as_array)
                        .map(|o| o.len() >= 2)
                        .unwrap_or(false)
                    && q.get("answer").and_then(Value::as_u64).is_some()
            })
    });
    if ok != Some(true) {
        return Err("Emery couldn't write the quiz. Try again.".into());
    }
    Ok(cleaned)
}

/// About 60 s of 16 kHz mono WAV, base64: dictation may run longer than a command.
const MAX_DICTATION_B64: usize = 2_800_000;

/// Dictation: the recording → clean written text, ready to paste. A closing
/// instruction ("…make it shorter", "…in English") is applied, not typed.
pub async fn dictate(model: &str, audio_b64: String, language: &str) -> Result<String, String> {
    if audio_b64.len() > MAX_DICTATION_B64 {
        return Err("That recording is too long. Keep dictation under a minute.".into());
    }
    let body = json!({
        "contents": [{ "role": "user", "parts": [
            { "inline_data": { "mime_type": "audio/wav", "data": audio_b64 } },
            { "text": format!("Write down what this person dictates, as clean written text. They most likely speak {language}, \
but write in whatever language they actually speak; never translate. People pause to think, hesitate, repeat words and \
correct themselves (\"no, I mean…\", \"sorry, …\"): write only what they finally mean, in clear sentences with punctuation \
and capitals. Leave out filler words (um, uh, euh, like, tu vois) and false starts, but keep their own words and meaning; \
never add ideas they didn't say, and when a word is unclear, choose the one that fits the sentence. \
If they end with an instruction about the text itself (make it shorter, more polite, more formal, \
translate it, make it a list), apply it and leave the instruction out. \
Reply with the text only. If nothing was said, reply with nothing.") },
        ]}],
        "generationConfig": { "temperature": 0.2 },
    });
    let text = generate(model, &body).await?;
    if text.is_empty() {
        return Err("Emery didn't hear anything.".into());
    }
    Ok(text)
}

/// Puts `text` on the clipboard and presses Ctrl+V in whatever window has the
/// focus. Emery's own window never takes the focus, so that is where you were typing.
#[cfg(windows)]
pub fn paste(text: &str) -> Result<(), String> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::Stdio;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // The text travels as UTF-8 base64 on stdin: accents and Arabic survive,
    // and nothing lands on a command line.
    const SCRIPT: &str = "$b = [Console]::In.ReadLine(); \
$t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b)); Set-Clipboard -Value $t";
    let mut child = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-STA", "-Command", SCRIPT])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Could not reach the clipboard: {e}"))?;
    if let Some(mut input) = child.stdin.take() {
        let _ = writeln!(input, "{}", crate::claude::base64_for(text.as_bytes()));
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("Windows didn't let Emery use the clipboard.".into());
    }

    if !press_paste() {
        return Err("The text is on the clipboard: press Ctrl+V to paste it.".into());
    }
    Ok(())
}

/// Presses Ctrl+V in the window in front. False when Windows refused the keys.
#[cfg(windows)]
pub fn press_paste() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        VIRTUAL_KEY, VK_CONTROL, VK_ESCAPE, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT, VK_V,
    };
    let key = |vk: VIRTUAL_KEY, up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: if up {
                    KEYEVENTF_KEYUP
                } else {
                    KEYBD_EVENT_FLAGS(0)
                },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let held = |vk: VIRTUAL_KEY| -> bool {
        let state = unsafe { GetAsyncKeyState(vk.0 as i32) } as u16;
        (state & 0x8000) != 0
    };
    // Let go only of what is really still held from the shortcut: Alt held down
    // would turn Ctrl+V into Ctrl+Alt+V (Emery's voice shortcut). A lone Alt
    // release must never be sent: Windows reads it as "open the menu" (Notepad
    // shows its F E V letters) and the paste vanishes into that menu. So a
    // harmless unassigned key goes first, which tells Windows Alt was used.
    const MASK: VIRTUAL_KEY = VIRTUAL_KEY(0xE8);
    let mut inputs = Vec::with_capacity(12);
    if held(VK_MENU) {
        inputs.push(key(MASK, false));
        inputs.push(key(MASK, true));
        inputs.push(key(VK_MENU, true));
    }
    for vk in [VK_SHIFT, VK_LWIN, VK_RWIN] {
        if held(vk) {
            inputs.push(key(vk, true));
        }
    }
    // Apps with "key tips" (Windows 11 Notepad, Paint, Office) show their menu
    // letters when an Alt shortcut is let go, whatever we do, and a Ctrl+V then
    // vanishes into that menu (seen on Notepad). Escape closes the letters and
    // is harmless in those apps' text. Never sent elsewhere: in WhatsApp,
    // Telegram or a browser's address bar Escape can close or undo things.
    if shows_key_tips(&crate::focus::active_window().exe) {
        inputs.push(key(VK_ESCAPE, false));
        inputs.push(key(VK_ESCAPE, true));
    }
    let before = inputs.len();
    if before > 0 {
        let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
        if sent as usize != before {
            return false;
        }
        // Give the app a moment to close its menu before the paste arrives.
        std::thread::sleep(std::time::Duration::from_millis(60));
    }
    let paste = [key(VK_CONTROL, false), key(VK_V, false), key(VK_V, true), key(VK_CONTROL, true)];
    let sent = unsafe { SendInput(&paste, std::mem::size_of::<INPUT>() as i32) };
    sent as usize == paste.len()
}

/// Apps that open their menu letters ("key tips") when Alt is let go.
pub fn shows_key_tips(exe: &str) -> bool {
    ["notepad.exe", "mspaint.exe", "winword.exe", "excel.exe", "powerpnt.exe", "onenote.exe", "wordpad.exe"]
        .contains(&exe.to_lowercase().as_str())
}

/// Called the moment an Emery shortcut is pressed, while Alt is still held.
/// Emery takes the shortcut's letter, so the app in front sees Alt go down and
/// up with nothing in between: Windows reads that as "show the menu"
/// (Notepad's F E V letters), and the next Ctrl+V vanishes into it. Tapping a
/// harmless unassigned key now tells Windows Alt was used with a key.
#[cfg(windows)]
pub fn mask_alt_menu() {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY,
    };
    let key = |up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(0xE8),
                wScan: 0,
                dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let inputs = [key(false), key(true)];
    unsafe {
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

#[cfg(not(windows))]
pub fn mask_alt_menu() {}

#[cfg(not(windows))]
pub fn press_paste() -> bool {
    false
}

#[cfg(not(windows))]
pub fn paste(_text: &str) -> Result<(), String> {
    Err("Typing the text for you works on Windows for now.".into())
}

fn arg<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(Value::as_str).unwrap_or("").trim()
}

/// Percent-encoding for a query string value.
fn enc(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// "2026-10-09T15:00" → "20261009T150000" (Google Calendar, local time).
fn gcal_time(s: &str) -> Option<String> {
    let digits: String = s.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 12 {
        return None;
    }
    Some(format!("{}T{}00", &digits[..8], &digits[8..12]))
}

/// Runs one parsed action. `date` and `time` are the user's local ones (for notes).
pub fn run(action: &str, args: &Value, date: &str, time: &str) -> Result<ActionResult, String> {
    let mut result = ActionResult::default();
    match action {
        "open_url" => {
            let url = arg(args, "url");
            let url = if url.starts_with("http://") || url.starts_with("https://") {
                url.to_string()
            } else if !url.is_empty() && !url.contains(':') && !url.contains(' ') {
                format!("https://{url}")
            } else {
                return Err("That doesn't look like a website address.".into());
            };
            platform::open_url(&url);
        }
        "web_search" => platform::open_url(&format!(
            "https://www.google.com/search?q={}",
            enc(arg(args, "query"))
        )),
        "youtube" => platform::open_url(&format!(
            "https://www.youtube.com/results?search_query={}",
            enc(arg(args, "query"))
        )),
        "music" => platform::open_url(&format!(
            "https://music.youtube.com/search?q={}",
            enc(arg(args, "query"))
        )),
        "whatsapp" => {
            let phone = digits(arg(args, "phone"));
            platform::open_url(&whatsapp_link(&phone, arg(args, "text")));
        }
        "call" => {
            let raw = arg(args, "phone");
            let phone = digits(raw);
            if phone.len() < 3 {
                return Err(
                    "Emery needs a number to call. Add it to the contact in Settings.".into(),
                );
            }
            // Keep the number as written: "+33…" / "0033…" is international,
            // "06…" is dialled as a local number by the phone.
            let international = raw.starts_with('+') || raw.starts_with("00");
            let phone = if raw.starts_with("00") {
                phone[2..].to_string()
            } else {
                phone
            };
            let number = if international {
                format!("+{phone}")
            } else {
                phone
            };
            // tel: opens Phone Link, which places the call on the paired phone
            // (Android or iPhone).
            platform::open_url(&format!("tel:{number}"));
        }
        "email" => {
            let to = arg(args, "to");
            // Only a plain address goes before the "?": nothing that could add headers.
            let to = if to.contains('@') && !to.contains(['?', '&', ' ', '\n']) {
                to
            } else {
                ""
            };
            platform::open_url(&format!(
                "mailto:{to}?subject={}&body={}",
                enc(arg(args, "subject")),
                enc(arg(args, "body"))
            ));
        }
        "calendar" => {
            let start = gcal_time(arg(args, "start"))
                .ok_or("Emery couldn't understand the date. Try again with a day and a time.")?;
            let end = gcal_time(arg(args, "end")).unwrap_or_else(|| start.clone());
            platform::open_url(&format!(
                "https://calendar.google.com/calendar/render?action=TEMPLATE&text={}&dates={start}/{end}&details={}",
                enc(arg(args, "title")),
                enc(arg(args, "details"))
            ));
        }
        "note" => {
            let text = arg(args, "text");
            if text.is_empty() {
                return Err("The note was empty.".into());
            }
            let file = crate::docs::quick_note(date, time, text)?;
            result.note_path = Some(file.to_string_lossy().to_string());
        }
        "new_doc" => platform::open_url("https://docs.new"),
        "notion" => platform::open_url("https://www.notion.so/new"),
        // One app ("app") or several ("apps"): "open WhatsApp and Telegram".
        "open_app" => {
            let mut list: Vec<String> = args
                .get("apps")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(Value::as_str)
                        .map(str::to_string)
                        .collect()
                })
                .unwrap_or_default();
            let one = arg(args, "app");
            if !one.is_empty() {
                list.insert(0, one.to_string());
            }
            open_targets(&list)?;
        }
        "find_file" => result.files = find_files(arg(args, "query"), arg(args, "kind")),
        // Handled by the island itself (it knows the last answer, and keeps reminders).
        "answer" | "send_to_phone" | "reminder" | "focus" | "stop_focus" | "homework"
        | "write_doc" | "open_notes" | "" => {}
        other => return Err(format!("Emery can't do \"{other}\" yet.")),
    }
    Ok(result)
}

/// "+33 6 12-34" → "33612 34" without the spaces: digits only.
fn digits(s: &str) -> String {
    s.chars().filter(|c| c.is_ascii_digit()).collect()
}

/// The WhatsApp app when it is installed (it opens straight on the chat),
/// otherwise wa.me in the browser.
fn whatsapp_link(phone: &str, text: &str) -> String {
    if whatsapp_app_installed() {
        let to = if phone.is_empty() {
            String::new()
        } else {
            format!("phone={phone}&")
        };
        format!("whatsapp://send?{to}text={}", enc(text))
    } else {
        format!("https://wa.me/{phone}?text={}", enc(text))
    }
}

#[cfg(windows)]
fn whatsapp_app_installed() -> bool {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    Command::new("reg.exe")
        .args(["query", r"HKCR\whatsapp"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[cfg(not(windows))]
fn whatsapp_app_installed() -> bool {
    false
}

/// Only these apps, started by fixed names: the model never names a program.
/// Apps people ask for by name: (names, Windows link or program, website if the app isn't installed).
/// A link like "whatsapp:" opens the installed app; without it, the website opens instead.
const APPS: &[(&[&str], &str, &str)] = &[
    (&["whatsapp"], "whatsapp:", "https://web.whatsapp.com"),
    (&["telegram"], "tg:", "https://web.telegram.org"),
    (&["spotify"], "spotify:", "https://open.spotify.com"),
    (&["discord"], "discord:", "https://discord.com/app"),
    (
        &["teams", "microsoft teams"],
        "msteams:",
        "https://teams.microsoft.com",
    ),
    (
        &["outlook", "mail", "email"],
        "outlookmail:",
        "https://outlook.live.com/mail",
    ),
    (&["calendar"], "outlookcal:", "https://calendar.google.com"),
    (&["camera"], "microsoft.windows.camera:", ""),
    (&["store", "microsoft store"], "ms-windows-store:", ""),
    (&["settings"], "ms-settings:", ""),
    (
        &["word"],
        "start:winword",
        "https://www.office.com/launch/word",
    ),
    (
        &["excel"],
        "start:excel",
        "https://www.office.com/launch/excel",
    ),
    (
        &["powerpoint"],
        "start:powerpnt",
        "https://www.office.com/launch/powerpoint",
    ),
    (&["chrome", "google chrome"], "start:chrome", ""),
    (&["edge", "microsoft edge"], "start:msedge", ""),
    (&["firefox"], "start:firefox", ""),
    (&["calculator", "calc"], "start:calc", ""),
    (&["notepad"], "start:notepad", ""),
    (&["paint"], "start:mspaint", ""),
    (
        &["files", "explorer", "file explorer"],
        "start:explorer",
        "",
    ),
    (&["terminal", "powershell"], "start:wt", ""),
    (&["vscode", "vs code", "code"], "start:code", ""),
    (&["arduino", "arduino ide"], "start:arduino ide", ""),
    (&["browser"], "https://www.google.com", ""),
    // Popular websites by name.
    (&["youtube"], "https://www.youtube.com", ""),
    (&["gmail"], "https://mail.google.com", ""),
    (&["google docs", "docs"], "https://docs.google.com", ""),
    (&["google drive", "drive"], "https://drive.google.com", ""),
    (&["maps", "google maps"], "https://maps.google.com", ""),
    (&["github"], "https://github.com", ""),
    (&["notion"], "https://www.notion.so", ""),
    (&["chatgpt"], "https://chatgpt.com", ""),
    (&["facebook"], "https://www.facebook.com", ""),
    (&["instagram"], "https://www.instagram.com", ""),
    (&["tiktok"], "https://www.tiktok.com", ""),
    (&["x", "twitter"], "https://x.com", ""),
    (&["linkedin"], "https://www.linkedin.com", ""),
    (&["netflix"], "https://www.netflix.com", ""),
];

/// True when an app registered this kind of link ("whatsapp:", "tg:"…).
#[cfg(windows)]
fn has_link_handler(scheme: &str) -> bool {
    let key = format!("HKCR\\{}", scheme.trim_end_matches(':'));
    platform::no_console(Command::new("reg").args(["query", &key]))
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(not(windows))]
fn has_link_handler(_scheme: &str) -> bool {
    false
}

/// Installed programs list themselves under "App Paths" (winword.exe, chrome.exe…).
#[cfg(windows)]
fn is_installed(program: &str) -> bool {
    ["HKLM", "HKCU"].iter().any(|root| {
        let key = format!(
            "{root}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{program}.exe"
        );
        platform::no_console(Command::new("reg").args(["query", &key]))
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    })
}

#[cfg(not(windows))]
fn is_installed(_program: &str) -> bool {
    false
}

/// Starts a program by name the way the Run box does (Word, Chrome… are found
/// even when they aren't on the PATH).
#[cfg(windows)]
fn start_program(name: &str) -> Result<(), String> {
    if name == "code" {
        return match platform::find_on_path("code") {
            Some(code) => Command::new(code)
                .spawn()
                .map(|_| ())
                .map_err(|e| e.to_string()),
            None => Err("VS Code isn't installed.".into()),
        };
    }
    platform::no_console(Command::new("cmd").args(["/C", "start", "", name]))
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn start_program(_name: &str) -> Result<(), String> {
    Err("Opening apps works on Windows for now.".into())
}

/// Opens one app or website: "whatsapp", "telegram", "word", "youtube", "bbc.com"…
fn open_target(target: &str) -> Result<(), String> {
    let name = target.trim().to_lowercase();
    if name.is_empty() {
        return Err("Nothing to open.".into());
    }
    if name.starts_with("http://") || name.starts_with("https://") {
        platform::open_url(target.trim());
        return Ok(());
    }
    if let Some((_, how, web)) = APPS
        .iter()
        .find(|(names, _, _)| names.contains(&name.as_str()))
    {
        if let Some(program) = how.strip_prefix("start:") {
            // Office and browsers: the web version when the program isn't installed.
            if !web.is_empty() && !is_installed(program) {
                platform::open_url(web);
                return Ok(());
            }
            return start_program(program).or_else(|e| {
                if web.is_empty() {
                    Err(e)
                } else {
                    platform::open_url(web);
                    Ok(())
                }
            });
        }
        if how.starts_with("http") {
            platform::open_url(how);
            return Ok(());
        }
        // A link only an installed app understands: the app, or its website.
        if has_link_handler(how) || web.is_empty() {
            platform::open_url(how);
        } else {
            platform::open_url(web);
        }
        return Ok(());
    }
    // "bbc.com", "wikipedia.org": a website address.
    if name.contains('.') && !name.contains(' ') && !name.contains('\\') {
        platform::open_url(&format!("https://{name}"));
        return Ok(());
    }
    Err(format!(
        "Emery doesn't know how to open \"{target}\" yet. Try its website address."
    ))
}

/// Several at once: "open WhatsApp, Telegram and YouTube".
fn open_targets(targets: &[String]) -> Result<(), String> {
    let mut failed = Vec::new();
    let mut opened = 0;
    for t in targets.iter().take(8) {
        match open_target(t) {
            Ok(()) => opened += 1,
            Err(e) => failed.push(e),
        }
        // A short pause so each window gets its own place.
        std::thread::sleep(std::time::Duration::from_millis(350));
    }
    if opened == 0 {
        return Err(failed.join(" "));
    }
    if !failed.is_empty() {
        crate::log::line(format!("open: {}", failed.join(" ")));
    }
    Ok(())
}

/// The folders people keep their files in, OneDrive copies included.
fn search_roots() -> Vec<PathBuf> {
    let home = platform::home_dir();
    let mut roots = Vec::new();
    for name in [
        "Desktop",
        "Documents",
        "Downloads",
        "Pictures",
        "Videos",
        "Music",
    ] {
        for base in [home.clone(), home.join("OneDrive")] {
            let p = base.join(name);
            if p.is_dir() {
                roots.push(p);
            }
        }
    }
    roots
}

fn kind_matches(kind: &str, ext: &str) -> bool {
    let list: &[&str] = match kind {
        "pdf" => &["pdf"],
        "document" => &["doc", "docx", "odt", "rtf", "txt", "md", "pdf"],
        "image" => &["png", "jpg", "jpeg", "gif", "webp", "heic", "bmp"],
        "spreadsheet" => &["xls", "xlsx", "csv", "ods"],
        "presentation" => &["ppt", "pptx", "odp", "key"],
        "video" => &["mp4", "mov", "mkv", "avi", "webm"],
        "audio" => &["mp3", "wav", "m4a", "ogg", "flac"],
        _ => return true,
    };
    list.contains(&ext)
}

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "AppData",
    "$RECYCLE.BIN",
    ".cache",
    "venv",
    ".venv",
];

/// File names containing every word of `query`, newest first. Bounded: five
/// levels deep and 40 000 entries, so a huge Downloads folder can't stall Emery.
pub fn find_files(query: &str, kind: &str) -> Vec<FoundFile> {
    let words: Vec<String> = query
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 1)
        .map(str::to_string)
        .collect();
    let mut hits: Vec<(SystemTime, PathBuf)> = Vec::new();
    let mut budget = 40_000usize;
    let mut stack: Vec<(PathBuf, usize)> = search_roots().into_iter().map(|p| (p, 0)).collect();
    while let Some((dir, depth)) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            if budget == 0 {
                break;
            }
            budget -= 1;
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let Ok(ft) = entry.file_type() else { continue };
            if ft.is_dir() {
                if depth < 5 && !name.starts_with('.') && !SKIP_DIRS.contains(&name.as_str()) {
                    stack.push((path, depth + 1));
                }
                continue;
            }
            if !ft.is_file() {
                continue;
            }
            let lower = name.to_lowercase();
            let ext = Path::new(&lower)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_string();
            if !kind_matches(kind, &ext) || !words.iter().all(|w| lower.contains(w.as_str())) {
                continue;
            }
            let modified = entry
                .metadata()
                .and_then(|m| m.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            hits.push((modified, path));
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0));
    hits.into_iter()
        .take(5)
        .map(|(_, p)| FoundFile {
            name: p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            folder: p
                .parent()
                .map(|f| f.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: p.to_string_lossy().to_string(),
        })
        .collect()
}

/// The only kinds of file Emery opens: documents, pictures, sheets, slides,
/// video and audio. Anything else (programs, shortcuts, scripts…) is shown in
/// its folder instead, never run.
const OPENABLE: &[&str] = &[
    "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "png", "jpg", "jpeg", "gif", "webp", "heic",
    "bmp", "xls", "xlsx", "csv", "ods", "ppt", "pptx", "odp", "key", "mp4", "mov", "mkv", "avi",
    "webm", "mp3", "wav", "m4a", "ogg", "flac",
];

/// Selects the file in Explorer. Explorer reads its command line its own way,
/// so the path is quoted by hand.
fn reveal_path(p: &Path) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("explorer.exe")
            .raw_arg(format!("/select,\"{}\"", p.display()))
            .spawn();
    }
    #[cfg(not(windows))]
    {
        if let Some(dir) = p.parent() {
            platform::reveal_folder(&dir.to_string_lossy());
        }
    }
}

/// Opens a file that find_file returned: inside your own folders, never a program.
pub fn open_file(path: &str, reveal: bool) -> Result<(), String> {
    let p = Path::new(path);
    let home = platform::home_dir();
    if !p.is_absolute() || !p.starts_with(&home) || !p.is_file() {
        return Err("Emery can only open files in your own folders.".into());
    }
    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if reveal || !OPENABLE.contains(&ext.as_str()) {
        reveal_path(p);
        return Ok(());
    }
    platform::open_url(&p.to_string_lossy());
    Ok(())
}

#[cfg(test)]
mod key_tip_tests {
    use super::shows_key_tips;

    #[test]
    fn escape_only_where_menu_letters_appear() {
        assert!(shows_key_tips("notepad.exe"));
        assert!(shows_key_tips("WINWORD.EXE"));
        assert!(!shows_key_tips("whatsapp.exe"));
        assert!(!shows_key_tips("telegram.exe"));
        assert!(!shows_key_tips("chrome.exe"));
    }
}
