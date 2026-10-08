// Everyday helpers that read a file or a photo: "explain this letter", "is
// this a scam?", and study cards from your course notes. One Gemini call with
// the file inline (photo or PDF), on the user's own key. Used from Telegram
// (a photo sent to the bot) and by the study coach; on the PC the chat does
// the letter and scam checks itself, so follow-up questions keep the context.

use std::path::Path;

use serde_json::{json, Value};

use crate::voice;

const MAX_BYTES: u64 = 14 * 1024 * 1024;

fn mime_for(path: &Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_lowercase().as_str() {
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "webp" => Some("image/webp"),
        "heic" => Some("image/heic"),
        "pdf" => Some("application/pdf"),
        "txt" | "md" => Some("text/plain"),
        _ => None,
    }
}

fn file_part(path: &str) -> Result<Value, String> {
    let p = Path::new(path);
    let mime = mime_for(p).ok_or("Emery reads photos, PDFs and text files.")?;
    let size = std::fs::metadata(p).map_err(|_| "That file is gone.".to_string())?.len();
    if size > MAX_BYTES {
        return Err("That file is too big (over 14 MB).".into());
    }
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
    Ok(json!({ "inline_data": { "mime_type": mime, "data": crate::claude::base64_for(&bytes) } }))
}

/// The prompts for each helper. Each ends with the reader (level + language).
fn task_prompt(task: &str) -> &'static str {
    match task {
        "letter" => "This is a letter, bill, form, contract or official message the person received. Explain it in plain, \
calm words: 1) what it is and who it's from, 2) what they want from the person (pay, sign, reply, attend, nothing), \
3) the deadline and the amount if any, 4) what happens if they do nothing, 5) the next step. If anything looks like a scam, \
say so first. Keep it short. Then, on the very last line, write a JSON block exactly like this (no other JSON): \
EMERY {\"deadline\": \"YYYY-MM-DD or null\", \"what\": \"a few words: what to do by the deadline\", \"reply\": \"a short polite reply the person could send, or empty\", \"scam\": false}",
        "scam" => "The person wants to know if this message, email, page or link is a scam. Look for the real red flags: \
urgency or threats, requests for money, codes or passwords, links whose domain doesn't match the sender, prizes, \
parcel or bank alerts they didn't expect, poor spelling, strange numbers. Answer first with one line: \
\"🚩 Very likely a scam\", \"⚠️ Suspicious — be careful\" or \"✅ Looks genuine\". Then list the reasons in short bullets, \
and say exactly what to do (don't click, block, call the real company using the number on their official website…). \
Never tell them to open the link to check.",
        _ => "Help the person with this file.",
    }
}

/// A short answer about a file, for Telegram.
pub async fn about_file(model: &str, path: &str, task: &str, note: &str, reader: &str) -> Result<String, String> {
    let mut parts = vec![file_part(path)?];
    let note = note.trim();
    let mut text = format!("{}\n{reader}", task_prompt(task));
    if !note.is_empty() {
        text.push_str(&format!("\nWhat the person wrote with it: «{}»", note.chars().take(1000).collect::<String>()));
    }
    parts.push(json!({ "text": text }));
    let body = json!({
        "contents": [{ "role": "user", "parts": parts }],
        "generationConfig": { "temperature": 0.3 },
    });
    voice::generate(model, &body).await
}

/// Study cards from course notes (photo, PDF or text): JSON text
/// {"title", "cards": [{"q", "options": [4], "answer", "why"}]}.
pub async fn study_cards(model: &str, path: &str, reader: &str) -> Result<String, String> {
    let body = json!({
        "contents": [{ "role": "user", "parts": [
            file_part(path)?,
            { "text": format!(
                "These are a student's course notes. Write 10 multiple-choice questions that check they UNDERSTAND \
and REMEMBER the important points (definitions, causes, how things work, key facts) — not page numbers or trivia. \
Each has 4 short options, exactly one correct (vary its position), and a one-sentence explanation. \
Give the deck a short title from the subject. {reader}\n\
Reply with JSON only: {{\"title\": \"...\", \"cards\": [{{\"q\": \"...\", \"options\": [\"...\",\"...\",\"...\",\"...\"], \"answer\": 0, \"why\": \"...\"}}]}}"
            ) },
        ]}],
        "generationConfig": { "responseMimeType": "application/json", "temperature": 0.4 },
    });
    let text = voice::generate(model, &body).await?;
    let cleaned = text.trim().trim_start_matches("```json").trim_start_matches("```").trim_end_matches("```").trim();
    let v: Value = serde_json::from_str(cleaned).map_err(|_| "Emery couldn't make the questions. Try again.".to_string())?;
    let ok = v.get("cards").and_then(Value::as_array).map(|c| !c.is_empty()).unwrap_or(false);
    if !ok {
        return Err("Emery couldn't make the questions. Try again.".into());
    }
    Ok(v.to_string())
}
