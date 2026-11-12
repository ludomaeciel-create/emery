// Gemini API client — Emery's free default chat.
//
// Uses Google's Gemini API with a key from Google AI Studio (free tier). Same
// rules as the Claude client: the key stays in the Credential Manager and file
// bytes never cross the IPC boundary.

use std::sync::Mutex;

use serde_json::{json, Value};

use crate::claude::{base64_for, ChatContext, ChatReply};
use crate::secrets;

const ENDPOINT: &str = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_INLINE_TEXT: u64 = 200_000;

/// Shown when the free tier is used up (HTTP 429). The front end recognises it
/// by its start and shows it in the user's language.
pub const LIMIT_MESSAGE: &str = "Free Gemini limit reached.";

/// Shown when Google's servers are too busy ("high demand", HTTP 500/502/503/504).
/// The front end recognises it by its start, like LIMIT_MESSAGE.
pub const BUSY_MESSAGE: &str = "Gemini is too busy right now.";

/// Gemini can't answer now (out of free requests, or too busy): worth trying
/// the lighter model, then the backup AI.
pub fn unavailable(e: &str) -> bool {
    e.starts_with(LIMIT_MESSAGE) || e.starts_with(BUSY_MESSAGE)
}

/// Fallback when the chosen model's free requests are used up.
pub(crate) const LITE_MODEL: &str = "gemini-flash-lite-latest";

/// An alias Google keeps pointed at its current Flash model.
pub const DEFAULT_MODEL: &str = "gemini-flash-latest";

const SYSTEM_PROMPT: &str = "You are Emery, a friendly octopus assistant living at the top of the user's screen. \
You help with coding, research, explanations and everyday tasks. When someone shares an error, explain in plain words what went wrong and how to fix it. \
When the user shares a screenshot, read it carefully: name the error, explain it simply, and give the exact fix. \
If the user wants you to see their screen or code, tell them to click Look at my screen (the eye button) in Emery. \
Respond in the user's language. Be clear and complete. \
No markdown formatting (no **, no ##, no bullet dashes). Use plain text with line breaks.";

#[derive(Default)]
pub struct GeminiChat {
    contents: Mutex<Vec<Value>>,
}

impl GeminiChat {
    pub fn reset(&self) {
        self.contents.lock().unwrap().clear();
    }
}

pub async fn send(
    chat: &GeminiChat,
    model: &str,
    query: String,
    context: Option<ChatContext>,
) -> Result<ChatReply, String> {
    let key = secrets::get("gemini-api-key").ok_or_else(|| {
        "Gemini key missing. Open Settings → AI chat to add your free key.".to_string()
    })?;

    let first = chat.contents.lock().unwrap().is_empty();
    let mut parts: Vec<Value> = Vec::new();
    if first {
        match &context {
            Some(ChatContext::File { name, path }) => {
                if let Some(part) = file_part(path) {
                    parts.push(part);
                }
                parts.push(json!({ "text": format!("File: {name}") }));
            }
            Some(ChatContext::Window {
                app_name,
                title,
                url,
            }) => {
                let mut text = format!("Context — App: {app_name}, Window: {title}");
                if let Some(url) = url {
                    text.push_str(&format!(", URL: {url}"));
                }
                parts.push(json!({ "text": text }));
            }
            None => {}
        }
    }
    parts.push(json!({ "text": query }));
    chat.contents
        .lock()
        .unwrap()
        .push(json!({ "role": "user", "parts": parts }));

    let model = if model.trim().is_empty() {
        DEFAULT_MODEL
    } else {
        model.trim()
    };
    let contents = chat.contents.lock().unwrap().clone();

    // Try with Google Search grounding first. Web search has its own, much
    // smaller free quota: when it (or anything else but the key) refuses, ask
    // again without it. If the model itself is out of free requests, fall back
    // to the Flash-Lite model, which has a separate free allowance.
    let with_search = json!({
        "systemInstruction": { "parts": [{ "text": SYSTEM_PROMPT }] },
        "contents": contents,
        "tools": [{ "google_search": {} }],
    });
    let plain = json!({
        "systemInstruction": { "parts": [{ "text": SYSTEM_PROMPT }] },
        "contents": contents,
    });
    let key_problem = |e: &str| e.contains("401") || e.contains("403") || e.contains("API key");
    // Web search refused recently (its free quota is small): don't pay for a
    // refused try on every message, ask without it for 15 minutes.
    let search_ok = SEARCH_PAUSED_UNTIL
        .lock()
        .unwrap()
        .map_or(true, |t| std::time::Instant::now() >= t);
    let mut attempt = if search_ok {
        call_within(&key, model, &with_search, 40).await
    } else {
        Err("search paused".into())
    };
    if matches!(&attempt, Err(e) if !key_problem(e)) {
        if search_ok {
            *SEARCH_PAUSED_UNTIL.lock().unwrap() =
                Some(std::time::Instant::now() + std::time::Duration::from_secs(15 * 60));
        }
        attempt = call(&key, model, &plain).await;
    }
    if matches!(&attempt, Err(e) if unavailable(e)) && model != LITE_MODEL {
        crate::log::line(format!(
            "gemini: {model} can't answer now, trying {LITE_MODEL}"
        ));
        attempt = call(&key, LITE_MODEL, &plain).await;
    }
    // Still out of free requests: the backup AI answers instead of stopping.
    if matches!(&attempt, Err(e) if unavailable(e)) && crate::groq::available() {
        let messages = crate::groq::messages_from_gemini(Some(SYSTEM_PROMPT), &contents);
        match crate::groq::ask(&messages, false).await {
            Ok(text) => {
                crate::log::line("gemini: can't answer now, answered by Groq");
                chat.contents
                    .lock()
                    .unwrap()
                    .push(json!({ "role": "model", "parts": [{ "text": text.clone() }] }));
                return Ok(ChatReply { text: format!("{text}\n\n{}", crate::groq::MARKER) });
            }
            Err(e) => crate::log::line(format!("groq backup failed: {e}")),
        }
    }
    let response = match attempt {
        Ok(v) => v,
        Err(err) => {
            chat.contents.lock().unwrap().pop();
            return Err(err);
        }
    };

    let candidate = response
        .get("candidates")
        .and_then(Value::as_array)
        .and_then(|c| c.first())
        .cloned();
    let Some(candidate) = candidate else {
        chat.contents.lock().unwrap().pop();
        let why = response
            .get("promptFeedback")
            .and_then(|f| f.get("blockReason"))
            .and_then(Value::as_str)
            .map(|r| format!("Gemini declined this one ({r})."))
            .unwrap_or_else(|| "Unexpected Gemini response.".into());
        return Err(why);
    };

    let text = candidate
        .get("content")
        .and_then(|c| c.get("parts"))
        .and_then(Value::as_array)
        .map(|parts| {
            parts
                .iter()
                .filter_map(|p| p.get("text").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join("")
        })
        .unwrap_or_default()
        .trim()
        .to_string();

    if text.is_empty() {
        chat.contents.lock().unwrap().pop();
        return Err("No response text.".into());
    }
    chat.contents
        .lock()
        .unwrap()
        .push(json!({ "role": "model", "parts": [{ "text": text.clone() }] }));
    Ok(ChatReply { text })
}

static SEARCH_PAUSED_UNTIL: Mutex<Option<std::time::Instant>> = Mutex::new(None);

pub(crate) async fn call(key: &str, model: &str, body: &Value) -> Result<Value, String> {
    let first = call_within(key, model, body, 90).await;
    // "High demand" usually passes in a moment: one more try before giving up.
    if matches!(&first, Err(e) if e.starts_with(BUSY_MESSAGE)) {
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        return call_within(key, model, body, 90).await;
    }
    first
}

/// Same as `call`, giving up after `secs` seconds.
pub(crate) async fn call_within(
    key: &str,
    model: &str,
    body: &Value,
    secs: u64,
) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(secs))
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("{ENDPOINT}/{model}:generateContent");
    let response = client
        .post(url)
        .header("x-goog-api-key", key)
        .header("content-type", "application/json")
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Network error: {e}"))?;
    let status = response.status();
    let text = response.text().await.map_err(|e| e.to_string())?;
    if status.as_u16() == 429 || text.contains("RESOURCE_EXHAUSTED") {
        // Keep Google's own words in the log: they say which quota ran out.
        let detail: String = text.chars().take(400).collect();
        crate::log::line(format!(
            "gemini 429 on {model}: {}",
            detail.replace('\n', " ")
        ));
        return Err(LIMIT_MESSAGE.into());
    }
    if matches!(status.as_u16(), 500 | 502 | 503 | 504) || text.contains("\"UNAVAILABLE\"") || text.contains("overloaded") {
        let detail: String = text.chars().take(300).collect();
        crate::log::line(format!(
            "gemini busy ({status}) on {model}: {}",
            detail.replace('\n', " ")
        ));
        return Err(BUSY_MESSAGE.into());
    }
    if !status.is_success() {
        let detail = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| {
                v.get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .unwrap_or_else(|| text.chars().take(200).collect());
        return Err(format!("Gemini API {status}: {detail}"));
    }
    serde_json::from_str(&text).map_err(|e| format!("Bad Gemini response: {e}"))
}

/// PDF and images → inline data, text/code → inline text.
fn file_part(path: &str) -> Option<Value> {
    let ext = std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "pdf" => Some("application/pdf"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    };
    if let Some(mime) = mime {
        let bytes = std::fs::read(path).ok()?;
        return Some(json!({ "inline_data": { "mime_type": mime, "data": base64_for(&bytes) } }));
    }
    let len = std::fs::metadata(path).ok()?.len();
    if len > MAX_INLINE_TEXT {
        return None;
    }
    let text = std::fs::read_to_string(path).ok()?;
    Some(json!({ "text": format!("File contents:\n{text}") }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn busy_and_limit_both_fall_back() {
        assert!(unavailable(LIMIT_MESSAGE));
        assert!(unavailable(BUSY_MESSAGE));
        assert!(!unavailable("Gemini API 400 Bad Request: bad key"));
    }
}
