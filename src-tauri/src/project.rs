// "Explain this project": a compact picture of a project folder for Emery to
// explain — its tree (a few levels, heavy folders left out) and the start of
// the files that say what it is (README, package.json, requirements.txt,
// platformio.ini, the Arduino sketch, the entry point…). Read-only.

use std::path::Path;

const SKIP: &[&str] = &[
    "node_modules", ".git", "target", "dist", "build", ".next", ".nuxt", "venv", ".venv", "env", "__pycache__",
    ".idea", ".vs", ".vscode", "bin", "obj", ".gradle", "coverage", ".pio", ".cache", "vendor",
];

/// Files that say what a project is, in the order they're worth reading.
const KEY_FILES: &[&str] = &[
    "README.md", "README.txt", "README", "readme.md", "package.json", "requirements.txt", "pyproject.toml",
    "Cargo.toml", "go.mod", "pom.xml", "build.gradle", "platformio.ini", "composer.json", "Gemfile",
    "docker-compose.yml", "Dockerfile", "index.html", "main.py", "app.py", "manage.py", "src/main.ts",
    "src/main.tsx", "src/index.ts", "src/index.js", "src/App.tsx", "src/App.jsx", "src/main.rs", "src/main.py",
    "src/main.cpp", "main.cpp", "index.js", "server.js", "app.js", ".gitignore", ".env.example",
];

const MAX_TREE: usize = 260;
const MAX_FILE: usize = 2_500;
const MAX_TOTAL: usize = 16_000;

fn tree(dir: &Path, depth: usize, prefix: &str, out: &mut Vec<String>) {
    if out.len() >= MAX_TREE || depth > 3 {
        return;
    }
    let Ok(read) = std::fs::read_dir(dir) else { return };
    let mut entries: Vec<_> = read.flatten().collect();
    entries.sort_by_key(|e| (!e.path().is_dir(), e.file_name().to_string_lossy().to_lowercase()));
    let total = entries.len();
    for (i, e) in entries.into_iter().enumerate() {
        if out.len() >= MAX_TREE {
            out.push(format!("{prefix}… (more)"));
            return;
        }
        // Long folders: the first ones are enough to see the pattern.
        if i >= 25 {
            out.push(format!("{prefix}… and {} more", total - i));
            return;
        }
        let name = e.file_name().to_string_lossy().to_string();
        let is_dir = e.path().is_dir();
        if is_dir && (SKIP.contains(&name.as_str()) || (name.starts_with('.') && name != ".github")) {
            out.push(format!("{prefix}{name}/ (skipped)"));
            continue;
        }
        if is_dir {
            out.push(format!("{prefix}{name}/"));
            tree(&e.path(), depth + 1, &format!("{prefix}  "), out);
        } else {
            out.push(format!("{prefix}{name}"));
        }
    }
}

/// The overview text Emery explains.
pub fn overview(cwd: &str) -> Result<String, String> {
    let dir = Path::new(cwd);
    if let Some(why) = crate::snapshots::refuse(dir, &crate::platform::home_dir()) {
        return Err(why.into());
    }
    let mut lines = Vec::new();
    tree(dir, 0, "", &mut lines);
    let name = dir.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let mut text = format!("Project folder: {name}\n\nFiles:\n{}\n", lines.join("\n"));

    let mut files: Vec<String> = KEY_FILES.iter().map(|s| s.to_string()).collect();
    // An Arduino sketch is named after its folder.
    if let Ok(read) = std::fs::read_dir(dir) {
        for e in read.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.ends_with(".ino") {
                files.insert(0, n);
            }
        }
    }
    for f in files {
        if text.len() >= MAX_TOTAL {
            break;
        }
        let path = dir.join(&f);
        let Ok(bytes) = std::fs::read(&path) else { continue };
        if bytes.contains(&0) {
            continue;
        }
        let content = String::from_utf8_lossy(&bytes);
        // .env.example only shows which settings exist; never real .env files.
        let mut cut: String = content.chars().take(MAX_FILE).collect();
        if content.chars().count() > MAX_FILE {
            cut.push_str("\n… (cut)");
        }
        text.push_str(&format!("\n--- {f} ---\n{cut}\n"));
    }
    if text.len() > MAX_TOTAL + 3_000 {
        let mut end = MAX_TOTAL + 3_000;
        while !text.is_char_boundary(end) {
            end -= 1;
        }
        text.truncate(end);
    }
    Ok(text)
}
