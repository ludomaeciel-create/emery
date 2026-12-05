// Emery's free AI: for people who haven't added an AI key of their own yet.
//
// Without any key (Gemini, Claude, OpenAI or Groq), text questions go to Emery's
// own small server (the Emery Lab bot's Cloudflare Worker), which answers with
// its AI and keeps a daily limit per person. Only the question and the last few
// chat turns are sent: no files, no screenshots, no audio, no keys.
//
// It is switched on by default and can be turned off in Settings → AI chat
// ("Use Emery's free AI when I have no key"). With a key of their own, nothing
// ever goes there.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde_json::{json, Value};

/// The Worker's door for the PC app (the website uses /lab).
const URL: &str = "https://emerybot.ludomaeciel.workers.dev/app";

/// Settings → AI chat → "Use Emery's free AI when I have no key".
static ALLOWED: AtomicBool = AtomicBool::new(true);

pub fn set_allowed(on: bool) {
    ALLOWED.store(on, Ordering::Relaxed);
}

/// No key of the user's own, and the free AI is allowed.
pub fn in_use() -> bool {
    ALLOWED.load(Ordering::Relaxed) && no_key_at_all()
}

/// The free chat's conversation so far (it has no state on the server).
#[derive(Default)]
pub struct CloudChat {
    turns: Mutex<Vec<Value>>,
}

impl CloudChat {
    pub fn reset(&self) {
        self.turns.lock().unwrap().clear();
    }
}

/// True when no AI key of the user's own is saved.
pub fn no_key_at_all() -> bool {
    ["gemini-api-key", "anthropic-api-key", "openai-api-key", "groq-api-key"]
        .iter()
        .all(|k| !crate::secrets::present(k))
}

/// One question to Emery's free AI. `history` is the conversation so far
/// (`{"role": "user"|"assistant", "content": "…"}`), oldest first.
pub async fn ask(prompt: &str, history: &[Value], json_mode: bool) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    let body = json!({ "prompt": prompt.chars().take(16_000).collect::<String>(), "history": history, "json": json_mode });
    let response = client
        .post(URL)
        .json(&body)
        .send()
        .await
        .map_err(|_| "No internet: Emery's free AI needs a connection.".to_string())?;
    let status = response.status().as_u16();
    let v: Value = response.json().await.unwrap_or(Value::Null);
    if let Some(text) = v.get("text").and_then(Value::as_str).filter(|t| !t.trim().is_empty()) {
        let text = text.trim();
        // A JSON job: keep only the object, even if the AI wrapped it in words.
        if json_mode {
            if let (Some(a), Some(b)) = (text.find('{'), text.rfind('}')) {
                if b > a {
                    return Ok(text[a..=b].to_string());
                }
            }
        }
        return Ok(text.to_string());
    }
    match v.get("error").and_then(Value::as_str) {
        Some("limit") => Err(format!(
            "You've used today's {} free questions to Emery. They come back tomorrow, or add your own free key in Settings → AI chat to keep going.",
            v.get("limit").and_then(Value::as_u64).unwrap_or(40)
        )),
        Some("off") => Err("Emery's free AI is switched off right now. Add your own free key in Settings → AI chat.".into()),
        _ if status == 429 || status == 503 => Err("Emery's free AI is busy right now. Try again in a minute, or add your own free key in Settings → AI chat.".into()),
        _ => Err(format!("Emery's free AI didn't answer ({status}). Try again in a minute.")),
    }
}

/// One chat turn with the free AI, remembering the conversation.
pub async fn chat(chat: &CloudChat, query: String, context_line: Option<String>) -> Result<String, String> {
    let history = chat.turns.lock().unwrap().clone();
    let prompt = match context_line {
        Some(c) if history.is_empty() => format!("{c}\n\n{query}"),
        _ => query.clone(),
    };
    let answer = ask(&prompt, &history, false).await?;
    let mut turns = chat.turns.lock().unwrap();
    turns.push(json!({ "role": "user", "content": prompt }));
    turns.push(json!({ "role": "assistant", "content": answer.chars().take(4000).collect::<String>() }));
    let excess = turns.len().saturating_sub(8);
    turns.drain(..excess);
    Ok(answer)
}

/// A Gemini-style request body (contents + systemInstruction) as one prompt,
/// for text jobs. None when it carries audio, images or files.
pub fn prompt_from_gemini_body(body: &Value) -> Option<(String, bool)> {
    let mut out = String::new();
    if let Some(sys) = body.pointer("/systemInstruction/parts").and_then(Value::as_array) {
        for p in sys {
            if let Some(t) = p.get("text").and_then(Value::as_str) {
                out.push_str(t);
                out.push_str("\n\n");
            }
        }
    }
    for c in body.get("contents")?.as_array()? {
        for p in c.get("parts")?.as_array()? {
            if let Some(t) = p.get("text").and_then(Value::as_str) {
                out.push_str(t);
                out.push('\n');
            } else {
                return None;
            }
        }
    }
    let json_mode = body.pointer("/generationConfig/responseMimeType").and_then(Value::as_str) == Some("application/json");
    let out = out.trim().to_string();
    (!out.is_empty()).then_some((out, json_mode))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_jobs_become_one_prompt() {
        let body = json!({
            "systemInstruction": { "parts": [{ "text": "be kind" }] },
            "contents": [{ "role": "user", "parts": [{ "text": "hello" }] }],
            "generationConfig": { "responseMimeType": "application/json" },
        });
        let (p, j) = prompt_from_gemini_body(&body).unwrap();
        assert!(p.starts_with("be kind") && p.ends_with("hello") && j);
    }

    #[test]
    fn audio_and_files_never_go() {
        let body = json!({ "contents": [{ "role": "user", "parts": [{ "inline_data": { "mime_type": "audio/wav", "data": "x" } }, { "text": "?" }] }] });
        assert!(prompt_from_gemini_body(&body).is_none());
    }
}
