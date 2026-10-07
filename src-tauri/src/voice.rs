// Voice to action: "open YouTube and play lofi", "find my CV", "write to mum
// that I'm late", "add dentist on Friday at 3".
//
// The island records a few seconds of audio and sends it here as WAV. One
// Gemini call (the user's free key) turns it into a transcript plus one action
// from a short, fixed list. Running the action is a separate step, and every
// action is one of a few known shapes built here — the model never gets to
// pick a program to run or a URL scheme to open.
//
// Nothing is ever sent on the user's behalf: a message, an email or an event
// opens as a filled-in draft in WhatsApp, the mail app or Google Calendar, and
// the user presses Send or Save there.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::{gemini, platform, secrets};

/// About 30 s of 16 kHz mono WAV, base64. Anything bigger is refused.
const MAX_AUDIO_B64: usize = 1_400_000;

const ACTIONS: &str = r#"Pick exactly one action:
- "open_url": open a website. args: {"url": "https://..."}
- "web_search": search the web. args: {"query": "..."}
- "youtube": find or play something on YouTube. args: {"query": "..."}
- "music": play music. args: {"query": "..."} (song, artist or mood, e.g. "lofi")
- "find_file": find a file on this PC. args: {"query": "words from the file name", "kind": "pdf|document|image|spreadsheet|presentation|video|audio|any"}
- "whatsapp": write a WhatsApp message. args: {"text": "...", "phone": "digits with country code, only if spoken"}
- "email": write an email. args: {"to": "address if spoken, else empty", "subject": "...", "body": "..."}
- "calendar": add an event to Google Calendar. args: {"title": "...", "start": "YYYY-MM-DDTHH:MM", "end": "YYYY-MM-DDTHH:MM", "details": "..."} (local time; if no end, one hour after start)
- "note": take a note. args: {"text": "..."}
- "new_doc": start a new Google Doc. args: {}
- "notion": open a new Notion page. args: {}
- "send_to_phone": send something to the user's own phone over Telegram. args: {"text": "what to send, or empty to send Emery's last answer"}
- "open_app": open an app on this PC. args: {"app": "calculator|notepad|paint|files|settings|vscode|terminal|browser"}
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

/// Audio (WAV, base64) → transcript + action, in one Gemini call.
pub async fn parse(model: &str, audio_b64: String, now: String, language: String) -> Result<Parsed, String> {
    if audio_b64.len() > MAX_AUDIO_B64 {
        return Err("That recording is too long. Keep it under 30 seconds.".into());
    }
    let key = secrets::get("gemini-api-key")
        .ok_or_else(|| "Voice uses your free Gemini key. Add it in Settings → AI chat.".to_string())?;
    let instructions = format!(
        "You are the voice command reader of Emery, a desktop assistant on Windows. \
Listen to the audio. The person may speak any language. Local date and time now: {now}. \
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
    let model = if model.trim().is_empty() { gemini::DEFAULT_MODEL } else { model.trim() };
    let response = match gemini::call(&key, model, &body).await {
        Err(e) if e.starts_with(gemini::LIMIT_MESSAGE) && model != "gemini-flash-lite-latest" => {
            gemini::call(&key, "gemini-flash-lite-latest", &body).await?
        }
        other => other?,
    };
    let text = response
        .pointer("/candidates/0/content/parts/0/text")
        .and_then(Value::as_str)
        .ok_or("Emery didn't catch that. Try again.")?;
    let cleaned = text.trim().trim_start_matches("```json").trim_start_matches("```").trim_end_matches("```").trim();
    let mut parsed: Parsed = serde_json::from_str(cleaned).map_err(|_| "Emery didn't catch that. Try again.".to_string())?;
    if !parsed.args.is_object() {
        parsed.args = json!({});
    }
    Ok(parsed)
}

fn arg<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(Value::as_str).unwrap_or("").trim()
}

/// Percent-encoding for a query string value.
fn enc(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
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
        "web_search" => platform::open_url(&format!("https://www.google.com/search?q={}", enc(arg(args, "query")))),
        "youtube" => platform::open_url(&format!(
            "https://www.youtube.com/results?search_query={}",
            enc(arg(args, "query"))
        )),
        "music" => platform::open_url(&format!("https://music.youtube.com/search?q={}", enc(arg(args, "query")))),
        "whatsapp" => {
            let phone: String = arg(args, "phone").chars().filter(|c| c.is_ascii_digit()).collect();
            platform::open_url(&format!("https://wa.me/{phone}?text={}", enc(arg(args, "text"))));
        }
        "email" => {
            let to = arg(args, "to");
            // Only a plain address goes before the "?": nothing that could add headers.
            let to = if to.contains('@') && !to.contains(['?', '&', ' ', '\n']) { to } else { "" };
            platform::open_url(&format!(
                "mailto:{to}?subject={}&body={}",
                enc(arg(args, "subject")),
                enc(arg(args, "body"))
            ));
        }
        "calendar" => {
            let start = gcal_time(arg(args, "start")).ok_or("Emery couldn't understand the date. Try again with a day and a time.")?;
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
            let dir = documents_dir().join("Emery Notes");
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            let safe_date: String = date.chars().filter(|c| c.is_ascii_digit() || *c == '-').take(10).collect();
            let file = dir.join(format!("{}.md", if safe_date.is_empty() { "notes" } else { safe_date.as_str() }));
            use std::io::Write;
            let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&file).map_err(|e| e.to_string())?;
            writeln!(f, "- {time} {text}").map_err(|e| e.to_string())?;
            result.note_path = Some(file.to_string_lossy().to_string());
        }
        "new_doc" => platform::open_url("https://docs.new"),
        "notion" => platform::open_url("https://www.notion.so/new"),
        "open_app" => open_app(arg(args, "app"))?,
        "find_file" => result.files = find_files(arg(args, "query"), arg(args, "kind")),
        // Sent by the island itself (it knows the last answer).
        "answer" | "send_to_phone" | "" => {}
        other => return Err(format!("Emery can't do \"{other}\" yet.")),
    }
    Ok(result)
}

/// Only these apps, started by fixed names: the model never names a program.
fn open_app(app: &str) -> Result<(), String> {
    let spawn = |exe: &str| Command::new(exe).spawn().map(|_| ()).map_err(|e| e.to_string());
    match app.to_lowercase().as_str() {
        "calculator" => spawn("calc.exe"),
        "notepad" => spawn("notepad.exe"),
        "paint" => spawn("mspaint.exe"),
        "files" | "explorer" => spawn("explorer.exe"),
        "settings" => {
            platform::open_url("ms-settings:");
            Ok(())
        }
        "browser" => {
            platform::open_url("https://www.google.com");
            Ok(())
        }
        "vscode" | "code" => match platform::find_on_path("code") {
            Some(code) => Command::new(code).spawn().map(|_| ()).map_err(|e| e.to_string()),
            None => Err("VS Code isn't installed, or isn't on the PATH.".into()),
        },
        "terminal" => spawn("wt.exe").or_else(|_| spawn("powershell.exe")),
        _ => Err("Emery can open the calculator, Notepad, Paint, files, settings, VS Code, a terminal or the browser.".into()),
    }
}

fn documents_dir() -> PathBuf {
    let home = platform::home_dir();
    let onedrive = home.join("OneDrive").join("Documents");
    if onedrive.is_dir() { onedrive } else { home.join("Documents") }
}

/// The folders people keep their files in, OneDrive copies included.
fn search_roots() -> Vec<PathBuf> {
    let home = platform::home_dir();
    let mut roots = Vec::new();
    for name in ["Desktop", "Documents", "Downloads", "Pictures", "Videos", "Music"] {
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

const SKIP_DIRS: &[&str] = &["node_modules", ".git", "target", "AppData", "$RECYCLE.BIN", ".cache", "venv", ".venv"];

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
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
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
            let ext = Path::new(&lower).extension().and_then(|e| e.to_str()).unwrap_or("").to_string();
            if !kind_matches(kind, &ext) || !words.iter().all(|w| lower.contains(w.as_str())) {
                continue;
            }
            let modified = entry.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
            hits.push((modified, path));
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0));
    hits.into_iter()
        .take(5)
        .map(|(_, p)| FoundFile {
            name: p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
            folder: p.parent().map(|f| f.to_string_lossy().to_string()).unwrap_or_default(),
            path: p.to_string_lossy().to_string(),
        })
        .collect()
}

/// The only kinds of file Emery opens: documents, pictures, sheets, slides,
/// video and audio. Anything else (programs, shortcuts, scripts…) is shown in
/// its folder instead, never run.
const OPENABLE: &[&str] = &[
    "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "png", "jpg", "jpeg", "gif", "webp", "heic", "bmp", "xls",
    "xlsx", "csv", "ods", "ppt", "pptx", "odp", "key", "mp4", "mov", "mkv", "avi", "webm", "mp3", "wav", "m4a",
    "ogg", "flac",
];

/// Selects the file in Explorer. Explorer reads its command line its own way,
/// so the path is quoted by hand.
fn reveal_path(p: &Path) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", p.display())).spawn();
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
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if reveal || !OPENABLE.contains(&ext.as_str()) {
        reveal_path(p);
        return Ok(());
    }
    platform::open_url(&p.to_string_lossy());
    Ok(())
}
