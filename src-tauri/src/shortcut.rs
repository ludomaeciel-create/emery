// Global shortcuts, changeable in Settings ("" turns one off):
//   * Ctrl+Alt+Space opens or closes Emery on the chat;
//   * Ctrl+Alt+V opens Emery and starts listening (voice to action).

use std::sync::Mutex;

use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::island::WINDOW_LABEL;
use crate::log;

pub const DEFAULT: &str = "Ctrl+Alt+Space";
pub const DEFAULT_VOICE: &str = "Ctrl+Alt+V";

/// Which registered shortcut means "listen".
static VOICE: Mutex<Option<Shortcut>> = Mutex::new(None);

/// The plugin, with the one handler every registered shortcut shares.
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            let is_voice = VOICE.lock().unwrap().as_ref() == Some(shortcut);
            let what = if is_voice { "voice" } else { "toggle" };
            let _ = app.emit_to(WINDOW_LABEL, "tray", what.to_string());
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

/// Registers both shortcuts, replacing whatever Emery held. Fails when one is
/// not a shortcut or another app owns it; the previous pair is then restored.
pub fn apply(app: &AppHandle, main: &str, voice: &str, previous: (&str, &str)) -> Result<(), String> {
    let result = register(app, main, voice);
    match &result {
        Ok(()) => log::line(format!("shortcuts {main:?} / {voice:?}")),
        Err(err) => {
            log::line(format!("shortcut failed: {err}"));
            let _ = register(app, previous.0, previous.1);
        }
    }
    result
}

/// At launch: each shortcut on its own, so one taken by another app does not
/// take the other down with it.
pub fn apply_at_launch(app: &AppHandle, main: &str, voice: &str) {
    if register(app, main, voice).is_ok() {
        return;
    }
    if register(app, main, "").is_ok() {
        log::line(format!("voice shortcut {voice:?} unavailable"));
    } else if register(app, "", voice).is_ok() {
        log::line(format!("shortcut {main:?} unavailable"));
    } else {
        log::line("no global shortcut could be registered");
    }
}

fn register(app: &AppHandle, main: &str, voice: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    *VOICE.lock().unwrap() = None;
    let main_sc = parse(main)?;
    let voice_sc = parse(voice)?;
    if main_sc.is_some() && main_sc == voice_sc {
        return Err("The two shortcuts must be different.".into());
    }
    if let Some(s) = main_sc {
        gs.register(s)
            .map_err(|_| format!("{} is already used by another app. Try another one.", main.trim()))?;
    }
    if let Some(s) = voice_sc {
        gs.register(s.clone())
            .map_err(|_| format!("{} is already used by another app. Try another one.", voice.trim()))?;
        *VOICE.lock().unwrap() = Some(s);
    }
    Ok(())
}
