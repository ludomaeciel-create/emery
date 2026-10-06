// OpenAI client — for people who already pay for an OpenAI API key.
//
// Same rules as the Gemini and Claude clients: the key stays in the Credential
// Manager, file bytes never cross the IPC boundary. Uses the Chat Completions
// endpoint, which takes text, images and PDFs.

use std::sync::Mutex;

use serde_json::{json, Value};

use crate::claude::{base64_for, ChatContext, ChatReply};
use crate::secrets;

const ENDPOINT: &str = "https://api.openai.com/v1/chat/completions";
const MAX_INLINE_TEXT: u64 = 200_000;

/// A small, cheap default. Changeable in Settings and in the chat's model chip.
pub const DEFAULT_MODEL: &str = "gpt-5.4-mini";

const SYSTEM_PROMPT: &str = "You are Emery, a friendly octopus assistant living at the top of the user's screen. \
You help with coding, research, explanations and everyday tasks. When someone shares an error, explain in plain words what went wrong and how to fix it. \
When the user shares a screenshot, read it carefully: name the error, explain it simply, and give the exact fix. \
If the user wants you to see their screen or code, tell them to click Look at my screen (the eye button) in Emery. \
Respond in the user's language. Be clear and complete. \
No markdown formatting (no **, no ##, no bullet dashes). Use plain text with line breaks.";

#[derive(Default)]
pub struct OpenAiChat {
    messages: Mutex<Vec<Value>>,
}

impl OpenAiChat {
    pub fn reset(&self) {
        self.messages.lock().unwrap().clear();
    }
}

pub async fn send(
    chat: &OpenAiChat,
    model: &str,
    query: String,
    context: Option<ChatContext>,
) -> Result<ChatReply, String> {
    let key = secrets::get("openai-api-key")
        .ok_or_else(|| "OpenAI key missing. Open Settings → AI chat to add it.".to_string())?;

    let first = chat.messages.lock().unwrap().is_empty();
    let mut parts: Vec<Value> = Vec::new();
    if first {
        match &context {
            Some(ChatContext::File { name, path }) => {
                if let Some(part) = file_part(name, path) {
                    parts.push(part);
                }
                parts.push(json!({ "type": "text", "text": format!("File: {name}") }));
            }
            Some(ChatContext::Window { app_name, title, url }) => {
                let mut text = format!("Context — App: {app_name}, Window: {title}");
                if let Some(url) = url {
                    text.push_str(&format!(", URL: {url}"));
                }
                parts.push(json!({ "type": "text", "text": text }));
            }
            None => {}
        }
    }
    parts.push(json!({ "type": "text", "text": query }));
    chat.messages.lock().unwrap().push(json!({ "role": "user", "content": parts }));

    let model = if model.trim().is_empty() { DEFAULT_MODEL } else { model.trim() };
    let mut messages = vec![json!({ "role": "system", "content": SYSTEM_PROMPT })];
    messages.extend(chat.messages.lock().unwrap().iter().cloned());
    let body = json!({ "model": model, "messages": messages });

    let result = call(&key, &body).await;
    let response = match result {
        Ok(v) => v,
        Err(err) => {
            chat.messages.lock().unwrap().pop();
            return Err(err);
        }
    };
    let text = response
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if text.is_empty() {
        chat.messages.lock().unwrap().pop();
        return Err("No response text.".into());
    }
    chat.messages
        .lock()
        .unwrap()
        .push(json!({ "role": "assistant", "content": text.clone() }));
    Ok(ChatReply { text })
}

async fn call(key: &str, body: &Value) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .post(ENDPOINT)
        .bearer_auth(key)
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e.without_url()))?;
    let status = response.status();
    let text = response.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        let detail = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| v.pointer("/error/message").and_then(Value::as_str).map(str::to_string))
            .unwrap_or_else(|| text.chars().take(200).collect());
        if status.as_u16() == 429 {
            return Err(format!("OpenAI says you are over your limit or out of credit: {detail}"));
        }
        return Err(format!("OpenAI API {status}: {detail}"));
    }
    serde_json::from_str(&text).map_err(|e| format!("Bad OpenAI response: {e}"))
}

/// Images as data URLs, PDFs as file parts, text and code inline.
fn file_part(name: &str, path: &str) -> Option<Value> {
    let ext = std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let image = match ext.as_str() {
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    };
    if let Some(mime) = image {
        let bytes = std::fs::read(path).ok()?;
        return Some(json!({
            "type": "image_url",
            "image_url": { "url": format!("data:{mime};base64,{}", base64_for(&bytes)) },
        }));
    }
    if ext == "pdf" {
        let bytes = std::fs::read(path).ok()?;
        return Some(json!({
            "type": "file",
            "file": { "filename": name, "file_data": format!("data:application/pdf;base64,{}", base64_for(&bytes)) },
        }));
    }
    let len = std::fs::metadata(path).ok()?.len();
    if len > MAX_INLINE_TEXT {
        return None;
    }
    let text = std::fs::read_to_string(path).ok()?;
    Some(json!({ "type": "text", "text": format!("File contents:\n{text}") }))
}
