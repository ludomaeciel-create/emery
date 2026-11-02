// Global shortcuts, changeable in Settings ("" turns one off):
//   * Ctrl+Alt+Z opens or closes Emery on the chat (Ctrl+Alt+Space belongs to the
//     Claude desktop app, so it opened Claude instead of Emery);
//   * Ctrl+Alt+V opens Emery and starts listening (voice to action);
//   * Ctrl+Shift+Space dictates: speak, and the text is typed where your cursor is.
//     (No Alt: letting go of Alt opens the menu letters in Notepad and Office.)

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::island::WINDOW_LABEL;
use crate::log;

pub const DEFAULT: &str = "Ctrl+Alt+Z";
pub const DEFAULT_VOICE: &str = "Ctrl+Alt+V";
pub const DEFAULT_DICTATE: &str = "Ctrl+Shift+Space";

/// The three shortcuts, in this order, and what each one tells the island.
pub type Accels<'a> = [&'a str; 3];
const WHAT: [&str; 3] = ["toggle", "voice", "dictate"];

/// Shortcuts currently held down (pressed, not yet let go).
static HELD: Mutex<Vec<(&'static str, Instant)>> = Mutex::new(Vec::new());

/// Each registered shortcut and the word it sends.
static REGISTERED: Mutex<Vec<(Shortcut, &'static str)>> = Mutex::new(Vec::new());

/// The plugin, with the one handler every registered shortcut shares.
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            let what = REGISTERED
                .lock()
                .unwrap()
                .iter()
                .find(|(s, _)| s == shortcut)
                .map(|(_, w)| *w)
                .unwrap_or("toggle");
            // Holding the keys makes Windows repeat the press: only the first
            // one counts until they are let go (a repeat used to stop and
            // restart the recording, and stray letters leaked into other windows).
            // If the "let go" never arrives, a press counts again after 30 s.
            {
                let mut held = HELD.lock().unwrap();
                let now = Instant::now();
                held.retain(|(_, at)| now.duration_since(*at) < Duration::from_secs(30));
                match event.state() {
                    ShortcutState::Pressed if held.iter().any(|(w, _)| *w == what) => return,
                    ShortcutState::Pressed => held.push((what, now)),
                    ShortcutState::Released => held.retain(|(w, _)| *w != what),
                }
            }
            match event.state() {
                ShortcutState::Pressed => {
                    // Alt is still held: keep the app in front from opening its menu when it's released.
                    crate::voice::mask_alt_menu();
                    let _ = app.emit_to(WINDOW_LABEL, "tray", what.to_string());
                }
                // Hold to talk: letting go of the voice or dictation keys ends the recording.
                ShortcutState::Released if what == "voice" || what == "dictate" => {
                    let _ = app.emit_to(WINDOW_LABEL, "tray", format!("{what}-up"));
                }
                _ => {}
            }
        })
        .build()
}

fn parse(accel: &str) -> Result<Option<Shortcut>, String> {
    let accel = accel.trim();
    if accel.is_empty() {
        return Ok(None);
    }
    accel
        .parse::<Shortcut>()
        .map(Some)
        .map_err(|e| format!("\"{accel}\" is not a shortcut Emery understands ({e})."))
}

/// Registers all three, replacing whatever Emery held. Fails when one is not a
/// shortcut or another app owns it; the previous set is then restored.
pub fn apply(app: &AppHandle, accels: Accels, previous: Accels) -> Result<(), String> {
    let result = register(app, accels);
    match &result {
        Ok(()) => log::line(format!("shortcuts {accels:?}")),
        Err(err) => {
            log::line(format!("shortcut failed: {err}"));
            let _ = register(app, previous);
        }
    }
    result
}

/// At launch: each shortcut on its own, so one taken by another app does not
/// take the others down with it.
pub fn apply_at_launch(app: &AppHandle, accels: Accels) {
    if register(app, accels).is_ok() {
        return;
    }
    let mut kept = ["", "", ""];
    for i in 0..3 {
        let mut trial = kept;
        trial[i] = accels[i];
        if register(app, trial).is_ok() {
            kept = trial;
        } else {
            log::line(format!("shortcut {:?} unavailable", accels[i]));
        }
    }
    let _ = register(app, kept);
}

fn register(app: &AppHandle, accels: Accels) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    REGISTERED.lock().unwrap().clear();
    let mut parsed: Vec<(Shortcut, &'static str, &str)> = Vec::new();
    for (i, accel) in accels.iter().enumerate() {
        if let Some(s) = parse(accel)? {
            if parsed.iter().any(|(p, _, _)| *p == s) {
                return Err("Each shortcut must be different.".into());
            }
            parsed.push((s, WHAT[i], accel.trim()));
        }
    }
    for (s, what, accel) in parsed {
        gs.register(s.clone())
            .map_err(|_| format!("{accel} is already used by another app. Try another one."))?;
        REGISTERED.lock().unwrap().push((s, what));
    }
    Ok(())
}
