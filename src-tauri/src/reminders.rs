// Reminders: "remind me at 6 to call the bank".
//
// Kept in reminders.json next to the settings, so they survive a restart. A
// small loop checks every 15 s; when one is due, the island shows it and, if
// Telegram alerts are on, the phone gets it too (when you are away from the PC).
// One that came due while Emery was closed is shown at the next start.

use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::island::WINDOW_LABEL;
use crate::{log, platform, telegram};

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Reminder {
    pub id: u64,
    pub text: String,
    /// When, in milliseconds since 1970 (the island turns local time into this).
    pub at_ms: u64,
}

static LIST: Mutex<Option<Vec<Reminder>>> = Mutex::new(None);

fn path() -> std::path::PathBuf {
    platform::config_dir().join("reminders.json")
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Runs `f` on the list, loading it from disk the first time.
fn with<R>(f: impl FnOnce(&mut Vec<Reminder>) -> R) -> R {
    let mut guard = LIST.lock().unwrap();
    let list = guard.get_or_insert_with(|| {
        std::fs::read(path()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    });
    f(list)
}

fn save(list: &[Reminder]) {
    let dir = platform::config_dir();
    let _ = platform::ensure_private_dir(&dir);
    if let Ok(json) = serde_json::to_vec_pretty(list) {
        if let Err(err) = std::fs::write(path(), json) {
            log::line(format!("reminders: could not save: {err}"));
        }
    }
}

pub fn list() -> Vec<Reminder> {
    with(|l| {
        let mut out = l.clone();
        out.sort_by_key(|r| r.at_ms);
        out
    })
}

pub fn add(text: &str, at_ms: u64) -> Result<Reminder, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("What should Emery remind you about?".into());
    }
    if at_ms.saturating_add(60_000) < now_ms() {
        return Err("That time has already passed.".into());
    }
    with(|l| {
        if l.len() >= 200 {
            return Err("That's a lot of reminders. Remove a few in Settings first.".to_string());
        }
        let id = l.iter().map(|r| r.id).max().unwrap_or(0).max(now_ms()) + 1;
        let r = Reminder { id, text: text.chars().take(500).collect(), at_ms };
        l.push(r.clone());
        save(l);
        Ok(r)
    })
}

pub fn remove(id: u64) {
    with(|l| {
        l.retain(|r| r.id != id);
        save(l);
    });
}

#[derive(Serialize, Clone)]
struct Due {
    text: String,
}

/// The loop that fires reminders.
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            // Waiting first gives the island time to start listening, so a
            // reminder that came due while Emery was closed is not lost.
            tokio::time::sleep(Duration::from_secs(15)).await;
            let now = now_ms();
            let due: Vec<Reminder> = with(|l| {
                let (due, keep): (Vec<_>, Vec<_>) = l.drain(..).partition(|r| r.at_ms <= now);
                *l = keep;
                if !due.is_empty() {
                    save(l);
                }
                due
            });
            for r in due {
                log::line("reminder due");
                let _ = app.emit_to(WINDOW_LABEL, "reminder", Due { text: r.text.clone() });
                telegram::notify_personal(&app, format!("⏰ {}", r.text));
            }
        }
    });
}
