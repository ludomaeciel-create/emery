// Real email, sent only after the user clicks Send on the preview card.
//
// Uses the user's own mailbox over SMTP with an app password (Gmail, Yahoo,
// iCloud and most providers offer one). The password lives in the Credential
// Manager; it reaches PowerShell on stdin, inside base64 JSON, never on a
// command line. PowerShell's .NET SmtpClient does the sending, so Emery needs
// no mail library of its own.

use serde_json::json;

use crate::secrets;

pub const PASSWORD_KEY: &str = "email-app-password";

/// The SMTP server for an address, unless Settings names one.
pub fn host_for(from: &str, configured: &str) -> Option<String> {
    let configured = configured.trim();
    if !configured.is_empty() {
        return Some(configured.to_string());
    }
    let domain = from.rsplit('@').next()?.to_lowercase();
    let host = match domain.as_str() {
        "gmail.com" | "googlemail.com" => "smtp.gmail.com",
        "yahoo.com" | "yahoo.fr" | "yahoo.es" | "yahoo.com.br" | "ymail.com" => "smtp.mail.yahoo.com",
        "icloud.com" | "me.com" | "mac.com" => "smtp.mail.me.com",
        "gmx.com" | "gmx.net" | "gmx.fr" => "mail.gmx.com",
        "zoho.com" => "smtp.zoho.com",
        _ => return None,
    };
    Some(host.to_string())
}

/// A plain address: no spaces, no line breaks, one @ with something on each side.
fn plain_address(a: &str) -> bool {
    let a = a.trim();
    let mut parts = a.split('@');
    let (Some(user), Some(domain), None) = (parts.next(), parts.next(), parts.next()) else { return false };
    !user.is_empty()
        && domain.contains('.')
        && !a.chars().any(|c| c.is_whitespace() || c.is_control() || "<>\"(),;:[]\\".contains(c))
}

/// "ana@x.com, bo@y.com" → the addresses, or an error naming the bad one.
fn recipients(to: &str) -> Result<Vec<String>, String> {
    let list: Vec<String> = to.split([',', ';']).map(|a| a.trim().to_string()).filter(|a| !a.is_empty()).collect();
    if list.is_empty() {
        return Err("Who is it for? Add an email address.".into());
    }
    if let Some(bad) = list.iter().find(|a| !plain_address(a)) {
        return Err(format!("\"{bad}\" isn't an email address."));
    }
    if list.len() > 10 {
        return Err("Emery sends to ten people at most.".into());
    }
    Ok(list)
}

/// Sends one plain-text email from the configured mailbox.
pub fn send(from: &str, smtp_host: &str, to: &str, subject: &str, body: &str) -> Result<(), String> {
    let from = from.trim();
    if !plain_address(from) {
        return Err("Add your email address in Settings → Email first.".into());
    }
    let host = host_for(from, smtp_host)
        .ok_or("Emery doesn't know your mail server. Add it in Settings → Email.")?;
    // App passwords are often shown in groups of four ("abcd efgh …").
    let password: String = secrets::get(PASSWORD_KEY)
        .ok_or("Add your app password in Settings → Email first.")?
        .split_whitespace()
        .collect();
    let to = recipients(to)?;
    let subject: String = subject.chars().filter(|c| !c.is_control()).collect();
    let job = json!({
        "host": host, "from": from, "pass": password,
        "to": to.join(","), "subject": subject, "body": body,
    });
    run_powershell(&job.to_string())
}

#[cfg(windows)]
fn run_powershell(job: &str) -> Result<(), String> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadLine())) | ConvertFrom-Json
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$c = New-Object System.Net.Mail.SmtpClient($j.host, 587)
$c.EnableSsl = $true
$c.Timeout = 30000
$c.Credentials = New-Object System.Net.NetworkCredential($j.from, $j.pass)
$m = New-Object System.Net.Mail.MailMessage
$m.From = $j.from
$m.To.Add($j.to)
$m.Subject = $j.subject
$m.Body = $j.body
$m.SubjectEncoding = [Text.Encoding]::UTF8
$m.BodyEncoding = [Text.Encoding]::UTF8
try { $c.Send($m); Write-Output 'SENT' } catch { Write-Output ('ERR ' + $_.Exception.GetBaseException().Message) }
$m.Dispose(); $c.Dispose()
"#;
    let utf16: Vec<u8> = SCRIPT.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let encoded = crate::claude::base64_for(&utf16);
    let mut child = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", &encoded])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Could not start PowerShell: {e}"))?;
    if let Some(mut input) = child.stdin.take() {
        let _ = writeln!(input, "{}", crate::claude::base64_for(job.as_bytes()));
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.ends_with("SENT") {
        return Ok(());
    }
    let detail = text.lines().last().unwrap_or("").trim_start_matches("ERR ").to_string();
    let stderr = String::from_utf8_lossy(&out.stderr);
    let stderr = stderr.lines().find(|l| !l.trim().is_empty()).unwrap_or("").trim();
    crate::log::line(format!("email failed: {detail} {stderr}"));
    Err(friendly(&detail))
}

#[cfg(not(windows))]
fn run_powershell(_job: &str) -> Result<(), String> {
    Err("Sending email works on Windows for now. Use \"Open in mail app\".".into())
}

fn friendly(detail: &str) -> String {
    let d = detail.to_lowercase();
    if d.contains("5.7.8") || d.contains("authentication") || d.contains("username and password") || d.contains("5.7.0") {
        "Your mail server refused the login. Use an app password, not your normal password (Settings → Email).".into()
    } else if d.contains("remote name could not be resolved") || d.contains("unable to connect") || d.contains("timed out") {
        "Emery couldn't reach the mail server. Check the internet connection.".into()
    } else if detail.is_empty() {
        "The email didn't go out. Try again.".into()
    } else {
        format!("The email didn't go out: {detail}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses() {
        assert!(plain_address("ana@example.com"));
        assert!(!plain_address("ana@example"));
        assert!(!plain_address("ana example@x.com"));
        assert!(!plain_address("a@b.com\nBcc: x@y.com"));
        assert!(recipients("a@b.com, c@d.org").unwrap().len() == 2);
        assert!(recipients("").is_err());
        assert_eq!(host_for("me@gmail.com", "").as_deref(), Some("smtp.gmail.com"));
        assert_eq!(host_for("me@work.io", "smtp.work.io").as_deref(), Some("smtp.work.io"));
        assert!(host_for("me@work.io", "").is_none());
    }
}
