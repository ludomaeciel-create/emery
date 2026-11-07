//! Emery Lab: the student's own circuits, saved as JSON files on this PC
//! (<config>/lab-projects/<name>.json). Nothing leaves the computer.

use std::fs;
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

use serde::Serialize;

#[derive(Serialize)]
pub struct Saved {
    pub name: String,
    /// Milliseconds since 1970.
    pub saved_at: u64,
}

fn dir() -> PathBuf {
    crate::settings::config_dir().join("lab-projects")
}

/// A file name from what the student typed: letters, digits, spaces, - and _.
fn file_name(name: &str) -> Option<String> {
    let clean: String = name
        .trim()
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_'))
        .take(60)
        .collect();
    let clean = clean.trim().to_string();
    (!clean.is_empty()).then_some(clean)
}

fn path(name: &str) -> Result<PathBuf, String> {
    let n = file_name(name).ok_or("Give the circuit a name.")?;
    Ok(dir().join(format!("{n}.json")))
}

#[tauri::command]
pub fn lab_list() -> Vec<Saved> {
    let mut out: Vec<Saved> = fs::read_dir(dir())
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            if p.extension()? != "json" {
                return None;
            }
            let saved_at = e
                .metadata()
                .ok()?
                .modified()
                .ok()?
                .duration_since(UNIX_EPOCH)
                .ok()?
                .as_millis() as u64;
            Some(Saved { name: p.file_stem()?.to_string_lossy().to_string(), saved_at })
        })
        .collect();
    out.sort_by(|a, b| b.saved_at.cmp(&a.saved_at));
    out
}

#[tauri::command]
pub fn lab_save(name: String, data: String) -> Result<String, String> {
    if data.len() > 2_000_000 {
        return Err("This circuit is too big to save.".into());
    }
    serde_json::from_str::<serde_json::Value>(&data).map_err(|e| e.to_string())?;
    let p = path(&name)?;
    fs::create_dir_all(dir()).map_err(|e| e.to_string())?;
    fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(file_name(&name).unwrap_or_default())
}

#[tauri::command]
pub fn lab_load(name: String) -> Result<String, String> {
    fs::read_to_string(path(&name)?).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn lab_delete(name: String) -> Result<(), String> {
    fs::remove_file(path(&name)?).map_err(|e| e.to_string())
}

/// Save a picture of the bench to Pictures/Emery Lab and return where it went.
#[tauri::command]
pub fn lab_save_image(name: String, png: Vec<u8>) -> Result<String, String> {
    if png.len() > 30_000_000 || !png.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Err("Not a picture.".into());
    }
    let home = std::env::var(crate::platform::HOME_VAR).map_err(|e| e.to_string())?;
    let folder = PathBuf::from(home).join("Pictures").join("Emery Lab");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let base = file_name(&name).unwrap_or_else(|| "Emery Lab".into());
    let mut p = folder.join(format!("{base}.png"));
    let mut n = 2;
    while p.exists() {
        p = folder.join(format!("{base} ({n}).png"));
        n += 1;
    }
    fs::write(&p, png).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// Export a project file to Documents/Emery Lab so it can be shared or copied
/// to another PC; returns where it went.
#[tauri::command]
pub fn lab_export(name: String, data: String) -> Result<String, String> {
    if data.len() > 2_000_000 {
        return Err("This circuit is too big to export.".into());
    }
    serde_json::from_str::<serde_json::Value>(&data).map_err(|e| e.to_string())?;
    let home = std::env::var(crate::platform::HOME_VAR).map_err(|e| e.to_string())?;
    let folder = PathBuf::from(home).join("Documents").join("Emery Lab");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let base = file_name(&name).unwrap_or_else(|| "Emery Lab".into());
    let mut p = folder.join(format!("{base}.emerylab.json"));
    let mut n = 2;
    while p.exists() {
        p = folder.join(format!("{base} ({n}).emerylab.json"));
        n += 1;
    }
    fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

/// Save a drawing or table (schematic .svg, wiring list .csv) to
/// Documents/Emery Lab; returns where it went.
#[tauri::command]
pub fn lab_save_text(name: String, ext: String, data: String) -> Result<String, String> {
    if !matches!(ext.as_str(), "svg" | "csv") {
        return Err("Only .svg and .csv can be saved here.".into());
    }
    if data.len() > 4_000_000 {
        return Err("This file is too big.".into());
    }
    let home = std::env::var(crate::platform::HOME_VAR).map_err(|e| e.to_string())?;
    let folder = PathBuf::from(home).join("Documents").join("Emery Lab");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let base = file_name(&name).unwrap_or_else(|| "Emery Lab".into());
    let mut p = folder.join(format!("{base}.{ext}"));
    let mut n = 2;
    while p.exists() {
        p = folder.join(format!("{base} ({n}).{ext}"));
        n += 1;
    }
    fs::write(&p, data).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::file_name;

    #[test]
    fn names_are_safe_file_names() {
        assert_eq!(file_name("  My robot! v2 ").as_deref(), Some("My robot v2"));
        assert_eq!(file_name("../../etc/passwd").as_deref(), Some("etcpasswd"));
        assert_eq!(file_name("   "), None);
        assert_eq!(file_name("Feu tricolore é").as_deref(), Some("Feu tricolore é"));
    }
}
