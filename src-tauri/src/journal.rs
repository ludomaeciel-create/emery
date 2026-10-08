// The error journal and quiz scores, kept in journal.json next to the
// settings. The island owns what goes in it (src/core/journal.ts); this side
// only stores it, checks it is sane JSON of a sane size, and tells every
// window when it changed. Nothing leaves the PC.

use tauri::{AppHandle, Emitter};

const MAX_BYTES: usize = 1_500_000;

fn path() -> std::path::PathBuf {
    crate::platform::config_dir().join("journal.json")
}

pub fn read() -> String {
    std::fs::read_to_string(path()).unwrap_or_else(|_| "{}".into())
}

pub fn write(app: &AppHandle, text: &str) -> Result<(), String> {
    if text.len() > MAX_BYTES {
        return Err("The journal is too big.".into());
    }
    let value: serde_json::Value = serde_json::from_str(text).map_err(|_| "Not a journal.".to_string())?;
    if !value.is_object() {
        return Err("Not a journal.".into());
    }
    let dir = crate::platform::config_dir();
    crate::platform::ensure_private_dir(&dir).map_err(|e| e.to_string())?;
    // Write then rename, so a crash never leaves half a journal.
    let tmp = path().with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path()).map_err(|e| e.to_string())?;
    let _ = app.emit("journal-changed", ());
    Ok(())
}
