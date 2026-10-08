// Undo: a snapshot of the project before each request to the agent, and a
// one-click way back.
//
// Each project gets a hidden git store in Emery's own folder
// (…\Emery\snapshots\<id>.git) whose work tree is the project folder. The
// user's own .git, index and branches are never read or written, and a project
// without git works the same way. The project's .gitignore is respected, and
// heavy folders (node_modules, build output, virtual envs) are always left out.
//
// A snapshot is taken when a prompt reaches the agent (UserPromptSubmit), in
// the background: models take seconds to start editing, a snapshot of an
// already-known project takes well under one. When the agent stops, Emery
// counts what changed since and offers "Undo". Undo itself first takes a
// snapshot, so it can always be undone ("Redo").

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;

use crate::guard::git_env;

/// Snapshots kept per project; older ones are dropped.
const KEEP: usize = 30;
const GIT_LIMIT: Duration = Duration::from_secs(40);

/// Always left out, whatever the project's .gitignore says.
const EXCLUDES: &str = "node_modules/\n.venv/\nvenv/\nenv/\n__pycache__/\ntarget/\ndist/\nbuild/\n.next/\n.nuxt/\n\
.gradle/\n.idea/\n.vs/\nbin/\nobj/\n*.log\n*.tmp\n.DS_Store\nThumbs.db\n*.zip\n*.mp4\n*.mov\n*.iso\n";

/// One git operation on a project at a time.
static BUSY: Mutex<()> = Mutex::new(());
/// The snapshot taken at the start of each session's current turn.
static TURN: Mutex<Option<HashMap<String, (String, String)>>> = Mutex::new(None);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Changes {
    pub session: String,
    pub cwd: String,
    pub snapshot: String,
    pub count: usize,
    /// Up to six changed file names.
    pub files: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub cwd: String,
    pub project: String,
    pub label: String,
    pub at_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restored {
    pub restored: usize,
    /// Snapshot of the state just before the undo: restoring it is "Redo".
    pub redo: String,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// FNV-1a of the normalised folder path: a stable name for its store.
fn project_id(cwd: &str) -> String {
    let norm = cwd.trim_end_matches(['/', '\\']).replace('\\', "/").to_lowercase();
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in norm.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100_0000_01b3);
    }
    format!("{h:016x}")
}

/// Folders too big or too personal to snapshot as a "project".
pub(crate) fn refuse(cwd: &Path, home: &Path) -> Option<&'static str> {
    if !cwd.is_absolute() || !cwd.is_dir() {
        return Some("That folder doesn't exist.");
    }
    if cwd.parent().is_none() || cwd == home {
        return Some("Emery doesn't take snapshots of a whole drive or your whole user folder.");
    }
    if let Ok(rel) = cwd.strip_prefix(home) {
        let top = ["Desktop", "Documents", "Downloads", "Pictures", "Videos", "Music", "OneDrive", "AppData"];
        if rel.components().count() == 1 && top.iter().any(|t| rel.as_os_str().eq_ignore_ascii_case(t)) {
            return Some("Open a project folder for the agent, not a whole Documents or Desktop folder.");
        }
    }
    None
}

struct Store {
    git_dir: PathBuf,
    work: PathBuf,
}

impl Store {
    fn open(root: &Path, cwd: &str) -> Result<Store, String> {
        let work = PathBuf::from(cwd);
        let git_dir = root.join(format!("{}.git", project_id(cwd)));
        if !git_dir.join("HEAD").exists() {
            std::fs::create_dir_all(&git_dir).map_err(|e| e.to_string())?;
            git_env(&work, &["init", "--bare", "--quiet", &git_dir.to_string_lossy()], &[], GIT_LIMIT)
                .ok_or("Undo needs Git for Windows (git-scm.com). Install it, then restart Emery.")?;
            let info = git_dir.join("info");
            let _ = std::fs::create_dir_all(&info);
            let _ = std::fs::write(info.join("exclude"), EXCLUDES);
            // Byte-exact copies: no CRLF conversion, and no LFS or other filters
            // (an LFS smudge on Undo would look for objects this store never has).
            // info/attributes outranks the project's own .gitattributes.
            let _ = std::fs::write(info.join("attributes"), "* -text -eol -filter -ident -working-tree-encoding\n");
            // Which folder this store belongs to, for the Settings list.
            let _ = std::fs::write(git_dir.join("emery-project"), cwd);
        }
        Ok(Store { git_dir, work })
    }

    /// git with this store and work tree. Never touches the project's own .git.
    fn run(&self, args: &[&str]) -> Option<String> {
        let gd = self.git_dir.to_string_lossy().to_string();
        let wt = self.work.to_string_lossy().to_string();
        let mut full: Vec<&str> = vec![
            "--git-dir", &gd, "--work-tree", &wt,
            "-c", "core.autocrlf=false", "-c", "core.safecrlf=false", "-c", "core.longpaths=true",
            "-c", "user.name=Emery", "-c", "user.email=emery@localhost",
        ];
        full.extend_from_slice(args);
        git_env(&self.work, &full, &[("GIT_INDEX_FILE", &self.git_dir.join("index").to_string_lossy())], GIT_LIMIT)
    }

    /// Records the work tree as it is now; returns the snapshot id (a commit).
    fn take(&self, label: &str) -> Result<String, String> {
        self.run(&["add", "--all", "--ignore-errors", "."])
            .ok_or("Emery couldn't read the project files for a snapshot.")?;
        let tree = self.run(&["write-tree"]).ok_or("Emery couldn't save the snapshot.")?;
        let tree = tree.trim();
        let parent = self.run(&["rev-parse", "--verify", "--quiet", "refs/emery/last"]);
        let mut args = vec!["commit-tree", tree, "-m", label];
        let parent = parent.map(|p| p.trim().to_string());
        if let Some(p) = &parent {
            args.push("-p");
            args.push(p);
        }
        let id = self.run(&args).ok_or("Emery couldn't save the snapshot.")?.trim().to_string();
        let name = format!("refs/emery/snap/{:015}", now_ms());
        self.run(&["update-ref", &name, &id]);
        self.run(&["update-ref", "refs/emery/last", &id]);
        self.prune();
        Ok(id)
    }

    fn prune(&self) {
        let Some(list) = self.run(&["for-each-ref", "--format=%(refname)", "--sort=-refname", "refs/emery/snap/"]) else {
            return;
        };
        for old in list.lines().skip(KEEP) {
            self.run(&["update-ref", "-d", old]);
        }
    }

    /// Files that differ between snapshot `id` and the work tree, as (status, path).
    fn diff(&self, id: &str) -> Result<Vec<(char, String)>, String> {
        self.run(&["add", "--all", "--ignore-errors", "."]);
        let now = self.run(&["write-tree"]).ok_or("Emery couldn't read the project files.")?;
        let out = self
            .run(&["diff-tree", "-r", "--name-status", "--no-renames", "-z", id, now.trim()])
            .ok_or("That snapshot is gone.")?;
        let mut parts = out.split('\0').filter(|s| !s.is_empty());
        let mut changes = Vec::new();
        while let (Some(status), Some(path)) = (parts.next(), parts.next()) {
            changes.push((status.chars().next().unwrap_or('M'), path.to_string()));
        }
        Ok(changes)
    }

    /// The changes since snapshot `id` as a unified diff (for "What just happened?").
    fn patch(&self, id: &str) -> Result<String, String> {
        self.run(&["add", "--all", "--ignore-errors", "."]);
        let now = self.run(&["write-tree"]).ok_or("Emery couldn't read the project files.")?;
        self.run(&["diff-tree", "-r", "-p", "--no-color", "--no-ext-diff", "--unified=2", "--no-renames", id, now.trim()])
            .ok_or_else(|| "That snapshot is gone.".to_string())
    }
}

/// What changed since snapshot `id`, as a diff cut to `max` bytes.
pub fn patch(cwd: &str, id: &str, max: usize) -> Result<String, String> {
    if id.len() < 7 || !id.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("That snapshot is gone.".into());
    }
    let _busy = BUSY.lock().unwrap();
    let store = Store::open(&root(), cwd)?;
    let mut text = store.patch(id)?;
    if text.len() > max {
        let mut end = max;
        while end > 0 && !text.is_char_boundary(end) {
            end -= 1;
        }
        text.truncate(end);
        text.push_str("\n… (cut: the change is longer)");
    }
    Ok(text)
}

fn root() -> PathBuf {
    crate::platform::local_dir().join("snapshots")
}

/// A prompt reached the agent: snapshot the project, in the background.
pub fn on_prompt(session: String, cwd: String) {
    std::thread::spawn(move || {
        if refuse(Path::new(&cwd), &crate::platform::home_dir()).is_some() {
            return;
        }
        let _busy = BUSY.lock().unwrap();
        let result = Store::open(&root(), &cwd).and_then(|s| s.take("before the agent's turn"));
        match result {
            Ok(id) => {
                TURN.lock().unwrap().get_or_insert_with(HashMap::new).insert(session, (cwd, id));
            }
            Err(err) => crate::log::line(format!("snapshot skipped: {err}")),
        }
    });
}

/// The agent stopped: what changed during its turn (None when nothing did).
pub fn on_stop(session: &str) -> Option<Changes> {
    // Busy first: a snapshot still being taken for this turn finishes before we look.
    let _busy = BUSY.lock().unwrap();
    let (cwd, id) = TURN.lock().unwrap().as_ref()?.get(session)?.clone();
    let store = Store::open(&root(), &cwd).ok()?;
    let diff = store.diff(&id).ok()?;
    if diff.is_empty() {
        return None;
    }
    Some(Changes {
        session: session.to_string(),
        cwd,
        snapshot: id,
        count: diff.len(),
        files: diff.iter().take(6).map(|(_, p)| p.clone()).collect(),
    })
}

/// Puts the project back the way it was at snapshot `id`.
pub fn restore(cwd: &str, id: &str) -> Result<Restored, String> {
    if let Some(why) = refuse(Path::new(cwd), &crate::platform::home_dir()) {
        return Err(why.into());
    }
    if id.len() < 7 || !id.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("That snapshot is gone.".into());
    }
    let _busy = BUSY.lock().unwrap();
    let store = Store::open(&root(), cwd)?;
    // First, a snapshot of now: the undo can itself be undone.
    let redo = store.take("before undo")?;
    let changes = store.diff(id)?;
    let mut restored = 0;
    let mut failed = Vec::new();
    let mut to_checkout: Vec<String> = Vec::new();
    for (status, path) in &changes {
        if *status == 'A' {
            // Added since the snapshot (the snapshot → now diff says A): remove it.
            let full = store.work.join(path);
            if std::fs::remove_file(&full).is_ok() {
                restored += 1;
            } else {
                failed.push(path.clone());
            }
        } else {
            to_checkout.push(path.clone());
        }
    }
    // 40 paths a call keeps well inside Windows' 32 767-character command line.
    for batch in to_checkout.chunks(40) {
        let literal: Vec<String> = batch.iter().map(|p| format!(":(literal){p}")).collect();
        let mut args = vec!["checkout", id, "--"];
        args.extend(literal.iter().map(String::as_str));
        if store.run(&args).is_some() {
            restored += batch.len();
        } else {
            failed.extend(batch.iter().cloned());
        }
    }
    crate::log::line(format!("undo: {restored} files restored, {} failed", failed.len()));
    if !failed.is_empty() && restored == 0 {
        return Err(format!(
            "Emery couldn't put back {} (is it open in another program?). Close it and try again.",
            failed.first().cloned().unwrap_or_default()
        ));
    }
    Ok(Restored { restored, redo })
}

/// The most recent snapshots across projects, for Settings.
pub fn list(limit: usize) -> Vec<Snapshot> {
    let mut out = Vec::new();
    let Ok(dirs) = std::fs::read_dir(root()) else { return out };
    for entry in dirs.flatten() {
        let Ok(cwd) = std::fs::read_to_string(entry.path().join("emery-project")) else { continue };
        let Ok(store) = Store::open(&root(), &cwd) else { continue };
        let Some(refs) = store.run(&[
            "for-each-ref", "--sort=-refname", "--count=8", "--format=%(refname:lstrip=3) %(objectname) %(subject)", "refs/emery/snap/",
        ]) else {
            continue;
        };
        let project = Path::new(&cwd).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        for line in refs.lines() {
            let mut it = line.splitn(3, ' ');
            let (Some(stamp), Some(id), label) = (it.next(), it.next(), it.next().unwrap_or("")) else { continue };
            out.push(Snapshot {
                id: id.to_string(),
                cwd: cwd.clone(),
                project: project.clone(),
                label: label.to_string(),
                at_ms: stamp.parse().unwrap_or(0),
            });
        }
    }
    out.sort_by(|a, b| b.at_ms.cmp(&a.at_ms));
    out.truncate(limit);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_stable_and_case_blind() {
        assert_eq!(project_id("C:\\Code\\App"), project_id("c:/code/app/"));
        assert_ne!(project_id("C:\\Code\\App"), project_id("C:\\Code\\App2"));
    }

    #[test]
    fn home_and_drive_roots_are_refused() {
        let home = std::env::temp_dir();
        assert!(refuse(&home, &home).is_some());
        assert!(refuse(Path::new("/"), &home).is_some());
    }
}
