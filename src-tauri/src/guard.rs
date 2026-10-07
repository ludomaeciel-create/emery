// The safety net between the agent and the project:
//
//   * danger meter — every shell command an agent is about to run is rated
//     (guard_rules.rs). A red one is paused and handed to the user;
//   * secret guard — before `git commit` / `git push`, what would be uploaded
//     is scanned for API keys, passwords and unprotected .env files.
//
// Runs inside the agent's PreToolUse hook, so it must be quick: every git call
// has a short deadline and the whole check gives up well inside the relay's
// budget. Giving up means "say nothing" — the agent carries on exactly as if
// Emery were not installed. Emery never blocks the agent by being slow.
//
// Pausing is never final: Claude Code asks the user (and the island shows the
// reason); for Gemini CLI the island offers "Allow once" and the agent retries.

use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::guard_rules::{self, Level};

/// Commands the user allowed once from the island, for a few minutes.
static ALLOWED: Mutex<Vec<(String, Instant)>> = Mutex::new(Vec::new());
const ALLOW_FOR: Duration = Duration::from_secs(600);
/// The whole check, every git call included.
const CHECK_BUDGET: Duration = Duration::from_millis(2_600);

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SecretHit {
    pub kind: String,
    pub preview: String,
    pub file: String,
}

/// Why Emery paused a step.
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Pause {
    /// "danger" or "secret".
    pub kind: String,
    pub level: String,
    /// i18n key under `risk.` (danger) — the island says it in the user's language.
    pub key: String,
    pub file: String,
    pub secrets: Vec<SecretHit>,
    pub command: String,
    /// What the agent is told, in English.
    pub reason: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RiskInfo {
    pub level: String,
    pub key: String,
    pub file: String,
}

/// The danger meter for any step (approval card, phone).
pub fn risk_of(tool: &str, command: Option<&str>, file: Option<&str>, cwd: &str) -> RiskInfo {
    let r = guard_rules::step_risk(tool, command, file, cwd);
    RiskInfo { level: r.level.word().into(), key: r.key.into(), file: r.file }
}

pub fn allow_once(command: &str) {
    let mut list = ALLOWED.lock().unwrap();
    list.retain(|(_, at)| at.elapsed() < ALLOW_FOR);
    list.push((command.trim().to_string(), Instant::now()));
}

fn allowed(command: &str) -> bool {
    let mut list = ALLOWED.lock().unwrap();
    list.retain(|(_, at)| at.elapsed() < ALLOW_FOR);
    list.iter().any(|(c, _)| c == command.trim())
}

/// Decides whether to pause a shell command the agent is about to run.
pub fn check(cwd: &str, command: &str, danger_on: bool, secrets_on: bool) -> Option<Pause> {
    if command.trim().is_empty() || allowed(command) {
        return None;
    }
    let started = Instant::now();
    if danger_on {
        let risk = guard_rules::command_risk(command);
        if risk.level == Level::High {
            return Some(Pause {
                kind: "danger".into(),
                level: "high".into(),
                key: risk.key.into(),
                file: risk.file.clone(),
                secrets: Vec::new(),
                command: command.to_string(),
                reason: format!(
                    "Emery, the user's safety assistant, paused this command because {}. \
Explain in simple words what it will do and why, and only run it if the user agrees.",
                    risk.english()
                ),
            });
        }
    }
    if secrets_on {
        let (commit, push) = guard_rules::commits_or_pushes(command);
        if (commit || push) && !cwd.is_empty() {
            let hits = scan_repo(Path::new(cwd), commit, push, started);
            if let Some(first) = hits.first() {
                let what = if first.kind == "secrets file" {
                    format!("{} is not in .gitignore, so it would be uploaded", first.file)
                } else {
                    format!("what looks like a {} is in {} ({})", first.kind, first.file, first.preview)
                };
                return Some(Pause {
                    kind: "secret".into(),
                    level: "high".into(),
                    key: "secret".into(),
                    file: first.file.clone(),
                    secrets: hits.clone(),
                    command: command.to_string(),
                    reason: format!(
                        "Emery, the user's safety assistant, paused this {}: {what}. Publishing it would leak it. \
Move the secret into a .env file, make sure .env is listed in .gitignore, read it from an environment \
variable in the code, and if it was already committed tell the user to revoke it and make a new one. \
Then try again.",
                        if push { "push" } else { "commit" }
                    ),
                });
            }
        }
    }
    None
}

/// Runs git in `dir` and returns stdout, or None on error or after `limit`.
pub(crate) fn git(dir: &Path, args: &[&str], limit: Duration) -> Option<String> {
    git_env(dir, args, &[], limit)
}

pub(crate) fn git_env(dir: &Path, args: &[&str], env: &[(&str, &str)], limit: Duration) -> Option<String> {
    let mut cmd = Command::new("git");
    // Paths as they are: by default git prints "café.env" as "caf\303\251.env".
    cmd.args(["-c", "core.quotePath=false"])
        .args(args)
        .current_dir(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        // Never a pager, never a prompt for credentials.
        .env("GIT_PAGER", "cat")
        .env("GIT_TERMINAL_PROMPT", "0");
    for (k, v) in env {
        cmd.env(k, v);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = cmd.spawn().ok()?;
    let mut out = child.stdout.take()?;
    // Read on a thread so a huge output can't fill the pipe and stall git.
    let reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = (&mut out).take(4 << 20).read_to_end(&mut buf);
        buf
    });
    let deadline = Instant::now() + limit;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let buf = reader.join().unwrap_or_default();
                return status.success().then(|| String::from_utf8_lossy(&buf).into_owned());
            }
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(15)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
}

/// The lines a diff adds, grouped by file.
fn added_by_file(diff: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    for line in diff.lines() {
        if let Some(path) = line.strip_prefix("+++ ") {
            let path = path.trim().trim_start_matches("b/").to_string();
            if path != "/dev/null" {
                out.push((path, String::new()));
            }
        } else if let Some(added) = line.strip_prefix('+') {
            if let Some((_, text)) = out.last_mut() {
                text.push_str(added);
                text.push('\n');
            }
        }
    }
    out
}

fn scan_repo(dir: &Path, commit: bool, push: bool, started: Instant) -> Vec<SecretHit> {
    let left = || CHECK_BUDGET.saturating_sub(started.elapsed());
    let mut hits: Vec<SecretHit> = Vec::new();
    if git(dir, &["rev-parse", "--is-inside-work-tree"], left()).is_none() {
        return hits;
    }
    let mut chunks: Vec<(String, String)> = Vec::new();
    let mut new_files: Vec<String> = Vec::new();
    if commit {
        // Staged and unstaged changes: `git add .` or `commit -a` in the same
        // line hasn't run yet, so both could end up in the commit.
        for args in [&["diff", "--cached", "--unified=0", "--no-color", "--no-ext-diff"][..], &["diff", "--unified=0", "--no-color", "--no-ext-diff"][..]] {
            if let Some(d) = git(dir, args, left()) {
                chunks.extend(added_by_file(&d));
            }
        }
        // New files git would pick up with `git add .`.
        if let Some(list) = git(dir, &["ls-files", "--others", "--exclude-standard"], left()) {
            for name in list.lines().take(300) {
                new_files.push(name.to_string());
                let path = dir.join(name);
                let small = std::fs::metadata(&path).map(|m| m.len() < 300_000).unwrap_or(false);
                if small {
                    if let Ok(bytes) = std::fs::read(&path) {
                        if !bytes.contains(&0) {
                            chunks.push((name.to_string(), String::from_utf8_lossy(&bytes).into_owned()));
                        }
                    }
                }
                if started.elapsed() > CHECK_BUDGET {
                    break;
                }
            }
        }
        // Secret files already staged.
        if let Some(list) = git(dir, &["diff", "--cached", "--name-only"], left()) {
            new_files.extend(list.lines().map(str::to_string));
        }
    }
    if push {
        let log = git(dir, &["log", "-p", "--unified=0", "--no-color", "--no-ext-diff", "@{u}..HEAD"], left())
            .or_else(|| git(dir, &["log", "-p", "--unified=0", "--no-color", "--no-ext-diff", "-n", "20"], left()));
        if let Some(d) = log {
            chunks.extend(added_by_file(&d));
        }
    }
    for name in &new_files {
        if guard_rules::secret_file(name) && !hits.iter().any(|h| &h.file == name) {
            hits.push(SecretHit { kind: "secrets file".into(), preview: String::new(), file: name.clone() });
        }
    }
    for (file, text) in &chunks {
        // Example and test files carry fake keys on purpose.
        let lower = file.to_lowercase();
        let in_tests = lower.split(['/', '\\']).any(|seg| matches!(seg, "test" | "tests" | "__tests__" | "fixtures"));
        if lower.ends_with(".example") || lower.ends_with(".sample") || lower.contains(".test.") || lower.contains(".spec.") || in_tests {
            continue;
        }
        for s in guard_rules::find_secrets(text) {
            if hits.len() >= 5 {
                break;
            }
            hits.push(SecretHit { kind: s.kind.into(), preview: s.preview, file: file.clone() });
        }
    }
    hits
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diff_lines_are_grouped_by_file() {
        let d = "diff --git a/x b/x\n--- a/x\n+++ b/src/x.ts\n@@ -1 +1 @@\n-old\n+new line\n+second\n+++ b/y.ts\n+y";
        let g = added_by_file(d);
        assert_eq!(g.len(), 2);
        assert_eq!(g[0].0, "src/x.ts");
        assert_eq!(g[0].1, "new line\nsecond\n");
        assert_eq!(g[1].1, "y\n");
    }
}
