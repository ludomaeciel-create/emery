// Groq — Emery's free backup AI.
//
// When Gemini's free limit runs out, Emery doesn't stop and wait for the
// reset: if the user added a free Groq key (console.groq.com, no card needed),
// the same question goes to Groq instead. Groq is also very fast.
//
// Text only: files, images and audio stay with Gemini. The key lives in the
// Credential Manager like every other key.
//
// Free plan (limits are per account, see the Limits page in Groq's console).
// Groq shut down llama-3.3-70b-versatile and llama-3.1-8b-instant on 16 Aug 2026
// and points to gpt-oss-120b and gpt-oss-20b instead.

use serde_json::{json, Value};

use crate::secrets;

const ENDPOINT: &str = "https://api.groq.com/openai/v1/chat/completions";
/// The best free model; the small one takes over when its daily limit is used up.
const MAIN_MODEL: &str = "openai/gpt-oss-120b";
const SMALL_MODEL: &str = "openai/gpt-oss-20b";

/// Added at the end of a chat answer that came from Groq; the island swaps it
/// for a short note in the user's language. Removed everywhere else.
pub const MARKER: &str = "[[emery:backup]]";

pub fn available() -> bool {
    secrets::get("groq-api-key").is_some()
}

pub fn strip_marker(text: &str) -> String {
    text.replace(MARKER, "").trim_end().to_string()
}

/// Gemini's `contents` (+ optional system text) → OpenAI-style messages.
/// Parts that aren't text (files, audio) are left out, with a word saying so.
pub fn messages_from_gemini(system: Option<&str>, contents: &[Value]) -> Vec<Value> {
    let mut out = Vec::new();
    if let Some(s) = system.filter(|s| !s.trim().is_empty()) {
        out.push(json!({ "role": "system", "content": s }));
    }
    for c in contents {
        let role = if c.get("role").and_then(Value::as_str) == Some("model") {
            "assistant"
        } else {
            "user"
        };
        let mut text = String::new();
        let mut skipped = false;
        for p in c
            .get("parts")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            if let Some(t) = p.get("text").and_then(Value::as_str) {
                if !text.is_empty() {
                    text.push('\n');
                }
                text.push_str(t);
            } else {
                skipped = true;
            }
        }
        if skipped {
            text.push_str("\n(A file was attached here, but the backup AI can't read files.)");
        }
        if !text.trim().is_empty() {
            out.push(json!({ "role": role, "content": text }));
        }
    }
    out
}

/// A Gemini request body (systemInstruction + contents + generationConfig) → the
/// same request for Groq. None when it carries audio or files: Groq can't take those.
pub fn messages_from_body(body: &Value) -> Option<(Vec<Value>, bool)> {
    let contents = body.get("contents").and_then(Value::as_array)?;
    let has_media = contents
        .iter()
        .flat_map(|c| {
            c.get("parts")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
        })
        .any(|p| p.get("text").is_none());
    if has_media {
        return None;
    }
    let system = body
        .pointer("/systemInstruction/parts/0/text")
        .and_then(Value::as_str);
    let json_mode = body
        .pointer("/generationConfig/responseMimeType")
        .and_then(Value::as_str)
        == Some("application/json");
    Some((messages_from_gemini(system, contents), json_mode))
}

/// Asks Groq. Tries the main model, then the small one if the main one's free limit is used up.
pub async fn ask(messages: &[Value], json_mode: bool) -> Result<String, String> {
    let key = secrets::get("groq-api-key").ok_or_else(|| "No Groq key.".to_string())?;
    match call(&key, MAIN_MODEL, messages, json_mode).await {
        Err(e) if e.contains("429") => {
            crate::log::line(format!(
                "groq: {MAIN_MODEL} limit reached, trying {SMALL_MODEL}"
            ));
            call(&key, SMALL_MODEL, messages, json_mode).await
        }
        other => other,
    }
}

async fn call(
    key: &str,
    model: &str,
    messages: &[Value],
    json_mode: bool,
) -> Result<String, String> {
    let mut body = json!({ "model": model, "messages": messages, "temperature": 0.4 });
    if json_mode {
        body["response_format"] = json!({ "type": "json_object" });
    }
    // gpt-oss thinks before it answers: keep that short and out of the reply.
    let mut tuned = body.clone();
    if model.contains("gpt-oss") {
        tuned["reasoning_effort"] = json!("low");
        tuned["include_reasoning"] = json!(false);
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    let post = |b: &Value| client.post(ENDPOINT).bearer_auth(key).json(b).send();
    let mut response = post(&tuned)
        .await
        .map_err(|e| format!("Network error: {}", e.without_url()))?;
    // If Groq ever refuses those extra settings, ask again plainly.
    if response.status().as_u16() == 400 && tuned != body {
        response = post(&body)
            .await
            .map_err(|e| format!("Network error: {}", e.without_url()))?;
    }
    let status = response.status();
    let text = response.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        let detail = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| {
                v.pointer("/error/message")
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .unwrap_or_else(|| text.chars().take(200).collect());
        return Err(format!("Groq API {}: {detail}", status.as_u16()));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| format!("Bad Groq response: {e}"))?;
    let answer = v
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if answer.is_empty() {
        return Err("Groq gave no answer.".into());
    }
    Ok(answer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_gemini_history() {
        let contents = vec![
            json!({ "role": "user", "parts": [{ "inline_data": { "mime_type": "image/png", "data": "x" } }, { "text": "what is this?" }] }),
            json!({ "role": "model", "parts": [{ "text": "A cat." }] }),
        ];
        let m = messages_from_gemini(Some("be kind"), &contents);
        assert_eq!(m.len(), 3);
        assert_eq!(m[0]["role"], "system");
        assert!(m[1]["content"]
            .as_str()
            .unwrap()
            .contains("can't read files"));
        assert_eq!(m[2]["role"], "assistant");
    }

    #[test]
    fn audio_bodies_stay_with_gemini() {
        let body = json!({ "contents": [{ "role": "user", "parts": [{ "inline_data": {} }, { "text": "hi" }] }] });
        assert!(messages_from_body(&body).is_none());
        let body = json!({ "contents": [{ "role": "user", "parts": [{ "text": "hi" }] }],
            "generationConfig": { "responseMimeType": "application/json" } });
        let (m, json_mode) = messages_from_body(&body).unwrap();
        assert_eq!(m.len(), 1);
        assert!(json_mode);
    }

    #[test]
    fn marker_is_removed() {
        assert_eq!(strip_marker(&format!("Hello\n\n{MARKER}")), "Hello");
    }
}
