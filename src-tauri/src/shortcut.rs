// The global shortcut (Ctrl+Alt+Space by default) that opens or closes Emery
// from anywhere. Changeable in Settings; an empty string turns it off.

use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::island::WINDOW_LABEL;
use crate::log;

pub const DEFAULT: &str = "Ctrl+Alt+Space";

/// The plugin, with the one handler every registered shortcut shares.
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                let _ = app.emit_to(WINDOW_LABEL, "tray", "toggle".to_string());
            }
        })
        .build()
}

/// Replaces whatever shortcut Emery holds with `accel`. Fails when the text is
/// not a shortcut or another app already owns it; the old one is then restored.
pub fn apply(app: &AppHandle, accel: &str, previous: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let accel = accel.trim();
    if accel.is_empty() {
        log::line("shortcut off");
        return Ok(());
    }
    let result = accel
        .parse::<Shortcut>()
        .map_err(|e| format!("\"{accel}\" is not a shortcut Emery understands ({e})."))
        .and_then(|s| {
            gs.register(s)
                .map_err(|_| format!("{accel} is already used by another app. Try another one."))
        });
    match &result {
        Ok(()) => log::line(format!("shortcut {accel}")),
        Err(err) => {
            log::line(format!("shortcut failed: {err}"));
            if !previous.trim().is_empty() && previous.trim() != accel {
                if let Ok(s) = previous.trim().parse::<Shortcut>() {
                    let _ = gs.register(s);
                }
            }
        }
    }
    result
}
