// The Gemini CLI's own API key, kept apart from Emery's chat key.
//
// Gemini CLI reads its key from the GEMINI_API_KEY environment variable. Emery
// sets it for the current Windows user only, so the CLI and Emery's chat can
// each have their own key (and their own free allowance). The value goes to
// PowerShell on stdin, never on a command line where other programs could see
// it. It is an ordinary user environment variable: that is where Gemini CLI
// looks, so it cannot live in the Credential Manager like Emery's own keys.

const VAR: &str = "GEMINI_API_KEY";

#[cfg(windows)]
fn powershell(script: &str, stdin: Option<&str>) -> Result<String, String> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut child = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Could not start PowerShell: {e}"))?;
    if let Some(mut input) = child.stdin.take() {
        if let Some(text) = stdin {
            let _ = writeln!(input, "{text}");
        }
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("Windows refused to save it. Try again.".into());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[cfg(windows)]
pub fn present() -> bool {
    powershell(
        &format!("if ([Environment]::GetEnvironmentVariable('{VAR}', 'User')) {{ 'yes' }}"),
        None,
    )
    .map(|s| s == "yes")
    .unwrap_or(false)
}

#[cfg(windows)]
pub fn set(value: &str) -> Result<(), String> {
    let value = value.trim();
    if value.is_empty() || value.contains(['\n', '\r']) {
        return Err("Paste the key on its own.".into());
    }
    powershell(
        &format!("$v = [Console]::In.ReadLine(); [Environment]::SetEnvironmentVariable('{VAR}', $v, 'User')"),
        Some(value),
    )
    .map(|_| ())
}

#[cfg(windows)]
pub fn clear() -> Result<(), String> {
    powershell(&format!("[Environment]::SetEnvironmentVariable('{VAR}', $null, 'User')"), None).map(|_| ())
}

#[cfg(not(windows))]
pub fn present() -> bool {
    std::env::var(VAR).map(|v| !v.is_empty()).unwrap_or(false)
}

#[cfg(not(windows))]
pub fn set(_value: &str) -> Result<(), String> {
    Err(format!("On Linux, add `export {VAR}=…` to your shell profile."))
}

#[cfg(not(windows))]
pub fn clear() -> Result<(), String> {
    Err(format!("On Linux, remove {VAR} from your shell profile."))
}
