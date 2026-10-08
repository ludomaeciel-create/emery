// Emery's memory: past chats and what the coding agents did, kept for three
// months in memory.json next to the settings, so closing the PC doesn't wipe
// the conversation. The island owns what goes in it (src/core/memory.ts) and
// prunes it; this side only stores it, checks it is sane JSON of a sane size,
// and can delete it. Nothing leaves the PC except as part of a question the
// user asks (and only when "Remember" is on).

const MAX_BYTES: usize = 6_000_000;

fn path() -> std::path::PathBuf {
    crate::platform::config_dir().join("memory.json")
}

pub fn read() -> String {
    std::fs::read_to_string(path()).unwrap_or_else(|_| "{}".into())
}

/// Two saves at once would share the temp file and could rename half of one.
static WRITING: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn write(text: &str) -> Result<(), String> {
    if text.len() > MAX_BYTES {
        return Err("Emery's memory is too big.".into());
    }
    let value: serde_json::Value = serde_json::from_str(text).map_err(|_| "Not a memory file.".to_string())?;
    if !value.is_object() {
        return Err("Not a memory file.".into());
    }
    let _one = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    let dir = crate::platform::config_dir();
    crate::platform::ensure_private_dir(&dir).map_err(|e| e.to_string())?;
    // Write then rename, so a crash never leaves half a file.
    let tmp = path().with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path()).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn clear() -> Result<(), String> {
    match std::fs::remove_file(path()) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
