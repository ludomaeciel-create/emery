// Notes and documents: where "take a note" and "write me … and save it" go.
//
// Every document is first saved on this PC as a Word file in
// Documents\Emery Notes (so nothing is ever lost), then sent where the user
// chose in Settings:
//   "google" — a new Google Doc: the document goes on the clipboard (with its
//              headings), docs.new opens, and once the empty doc is in front
//              Emery presses Ctrl+V. Nothing is pasted anywhere else.
//   "notion" — a new page under the first Notion page shared with Emery.
//   "pc"     — the Word file opens.
//
// The text comes in a light format the AI writes: "## Heading", "- item",
// plain paragraphs. Nothing leaves the PC except to the place the user chose.

use std::path::PathBuf;

use serde::Serialize;
use serde_json::{json, Value};

use crate::{platform, secrets};

#[derive(Debug, Clone, PartialEq)]
pub enum Block {
    Heading(u8, String),
    Bullet(String),
    Para(String),
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    /// Where it went: "google", "notion" or "pc".
    pub target: String,
    /// The Word copy on this PC.
    pub path: String,
    /// The Notion page, when it went there.
    pub url: Option<String>,
    /// Google Docs: true when Emery pasted it, false when you have to press Ctrl+V.
    pub pasted: bool,
}

/// The folder every note and document lands in.
pub fn notes_dir() -> PathBuf {
    let home = platform::home_dir();
    let onedrive = home.join("OneDrive").join("Documents");
    let docs = if onedrive.is_dir() {
        onedrive
    } else {
        home.join("Documents")
    };
    docs.join("Emery Notes")
}

// ── The light format ──────────────────────────────────────────────────────────

/// "**bold**" and "`code`" marks off; the documents keep plain words.
fn clean_inline(s: &str) -> String {
    s.replace("**", "")
        .replace("__", "")
        .replace('`', "")
        .trim()
        .to_string()
}

pub fn parse(text: &str) -> Vec<Block> {
    let mut out = Vec::new();
    let mut para = String::new();
    let flush = |para: &mut String, out: &mut Vec<Block>| {
        let p = clean_inline(para);
        if !p.is_empty() {
            out.push(Block::Para(p));
        }
        para.clear();
    };
    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() {
            flush(&mut para, &mut out);
            continue;
        }
        let hashes = line.chars().take_while(|c| *c == '#').count();
        if hashes > 0 && hashes <= 6 && line[hashes..].starts_with(' ') {
            flush(&mut para, &mut out);
            out.push(Block::Heading(
                hashes.min(3) as u8,
                clean_inline(&line[hashes..]),
            ));
        } else if let Some(item) = line
            .strip_prefix("- ")
            .or_else(|| line.strip_prefix("* "))
            .or_else(|| line.strip_prefix("• "))
        {
            flush(&mut para, &mut out);
            out.push(Block::Bullet(clean_inline(item)));
        } else if line.len() > 2
            && line.as_bytes()[0].is_ascii_digit()
            && (line[1..].starts_with(". ") || line[1..].starts_with(") "))
        {
            // "1. step": keep the number, as a paragraph of its own.
            flush(&mut para, &mut out);
            out.push(Block::Para(clean_inline(line)));
        } else {
            if !para.is_empty() {
                para.push(' ');
            }
            para.push_str(line);
        }
    }
    flush(&mut para, &mut out);
    out
}

fn xml_escape(s: &str) -> String {
    let s: String = s
        .chars()
        .filter(|c| !c.is_control() || matches!(c, '\t' | '\n' | '\r'))
        .collect();
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub fn to_html(title: &str, blocks: &[Block]) -> String {
    let mut html = format!("<h1>{}</h1>", xml_escape(title));
    let mut in_list = false;
    for b in blocks {
        if !matches!(b, Block::Bullet(_)) && in_list {
            html.push_str("</ul>");
            in_list = false;
        }
        match b {
            Block::Heading(level, t) => {
                html.push_str(&format!("<h{0}>{1}</h{0}>", level + 1, xml_escape(t)))
            }
            Block::Bullet(t) => {
                if !in_list {
                    html.push_str("<ul>");
                    in_list = true;
                }
                html.push_str(&format!("<li>{}</li>", xml_escape(t)));
            }
            Block::Para(t) => html.push_str(&format!("<p>{}</p>", xml_escape(t))),
        }
    }
    if in_list {
        html.push_str("</ul>");
    }
    // Accents and Arabic as &#N; so the HTML is plain ASCII: PowerShell 5.1's
    // -AsHtml then can't get the CF_HTML byte offsets wrong for them.
    let mut ascii = String::with_capacity(html.len());
    for c in html.chars() {
        if c.is_ascii() {
            ascii.push(c);
        } else {
            ascii.push_str(&format!("&#{};", c as u32));
        }
    }
    ascii
}

// ── A Word file, written by hand (no extra library) ──────────────────────────

fn run(text: &str, size_half_points: u32, bold: bool) -> String {
    format!(
        "<w:r><w:rPr>{}<w:sz w:val=\"{size_half_points}\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r>",
        if bold { "<w:b/>" } else { "" },
        xml_escape(text)
    )
}

fn paragraph(text: &str, size: u32, bold: bool, space_after: u32) -> String {
    format!(
        "<w:p><w:pPr><w:spacing w:after=\"{space_after}\"/></w:pPr>{}</w:p>",
        run(text, size, bold)
    )
}

pub fn document_xml(title: &str, blocks: &[Block]) -> String {
    let mut body = paragraph(title, 40, true, 240);
    for b in blocks {
        body.push_str(&match b {
            Block::Heading(1, t) => paragraph(t, 32, true, 120),
            Block::Heading(_, t) => paragraph(t, 26, true, 100),
            Block::Bullet(t) => paragraph(&format!("•  {t}"), 22, false, 60),
            Block::Para(t) => paragraph(t, 22, false, 160),
        });
    }
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>{body}\
<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\" w:header=\"708\" w:footer=\"708\" w:gutter=\"0\"/></w:sectPr>\
</w:body></w:document>"
    )
}

const CONTENT_TYPES: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\
<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>\
<Default Extension=\"xml\" ContentType=\"application/xml\"/>\
<Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>\
</Types>";

const RELS: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\
<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\
<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>\
</Relationships>";

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            crc = if crc & 1 != 0 {
                (crc >> 1) ^ 0xEDB8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

/// A zip with stored (uncompressed) entries: all a .docx needs.
fn zip(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut central = Vec::new();
    for (name, data) in files {
        let offset = out.len() as u32;
        let crc = crc32(data);
        let size = data.len() as u32;
        let name_bytes = name.as_bytes();
        // Local file header.
        out.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes()); // version needed
        out.extend_from_slice(&0x0800u16.to_le_bytes()); // UTF-8 names
        out.extend_from_slice(&0u16.to_le_bytes()); // stored
        out.extend_from_slice(&0u16.to_le_bytes()); // time
        out.extend_from_slice(&0x21u16.to_le_bytes()); // date (1980-01-01)
        out.extend_from_slice(&crc.to_le_bytes());
        out.extend_from_slice(&size.to_le_bytes());
        out.extend_from_slice(&size.to_le_bytes());
        out.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(name_bytes);
        out.extend_from_slice(data);
        // Central directory entry.
        central.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        central.extend_from_slice(&20u16.to_le_bytes()); // made by
        central.extend_from_slice(&20u16.to_le_bytes()); // needed
        central.extend_from_slice(&0x0800u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0x21u16.to_le_bytes());
        central.extend_from_slice(&crc.to_le_bytes());
        central.extend_from_slice(&size.to_le_bytes());
        central.extend_from_slice(&size.to_le_bytes());
        central.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        central.extend_from_slice(&[0u8; 12]); // extra, comment, disk, attrs
        central.extend_from_slice(&offset.to_le_bytes());
        central.extend_from_slice(name_bytes);
    }
    let central_offset = out.len() as u32;
    let central_size = central.len() as u32;
    out.extend_from_slice(&central);
    out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    out.extend_from_slice(&[0u8; 4]); // disk numbers
    out.extend_from_slice(&(files.len() as u16).to_le_bytes());
    out.extend_from_slice(&(files.len() as u16).to_le_bytes());
    out.extend_from_slice(&central_size.to_le_bytes());
    out.extend_from_slice(&central_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

pub fn docx_bytes(title: &str, blocks: &[Block]) -> Vec<u8> {
    let doc = document_xml(title, blocks);
    zip(&[
        ("[Content_Types].xml", CONTENT_TYPES.as_bytes()),
        ("_rels/.rels", RELS.as_bytes()),
        ("word/document.xml", doc.as_bytes()),
    ])
}

/// "Pizza recipe!" → "Pizza recipe"; never empty, never a path.
pub fn safe_name(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' {
                c
            } else {
                ' '
            }
        })
        .collect();
    let words: Vec<&str> = cleaned.split_whitespace().collect();
    let mut name = words.join(" ");
    if name.chars().count() > 60 {
        name = name
            .chars()
            .take(60)
            .collect::<String>()
            .trim_end()
            .to_string();
    }
    if name.is_empty() {
        "Note".into()
    } else {
        name
    }
}

fn save_local(title: &str, date: &str, blocks: &[Block]) -> Result<PathBuf, String> {
    let dir = notes_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let date: String = date
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '-')
        .take(10)
        .collect();
    let base = format!("{date} {}", safe_name(title)).trim().to_string();
    let mut path = dir.join(format!("{base}.docx"));
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{base} ({n}).docx"));
        n += 1;
    }
    std::fs::write(&path, docx_bytes(title, blocks)).map_err(|e| e.to_string())?;
    Ok(path)
}

/// One line in "Quick notes.txt" (opens in Notepad on every PC).
pub fn quick_note(date: &str, time: &str, text: &str) -> Result<PathBuf, String> {
    use std::io::Write;
    let dir = notes_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join("Quick notes.txt");
    let new = !file.exists();
    let mut f = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file)
        .map_err(|e| e.to_string())?;
    if new {
        // A UTF-8 mark so Notepad shows accents and Arabic right.
        f.write_all(b"\xEF\xBB\xBF").map_err(|e| e.to_string())?;
    }
    writeln!(f, "{date} {time}  {}", text.replace(['\r', '\n'], " ")).map_err(|e| e.to_string())?;
    Ok(file)
}

// ── Google Docs ───────────────────────────────────────────────────────────────

/// "Untitled document - Google Docs - Google Chrome" in the user's language.
/// The sign-in page ("Google Docs: Sign-in") never matches.
pub fn is_new_google_doc(title: &str) -> bool {
    let t = title.to_lowercase();
    if t.contains("sign")
        || t.contains("connexion")
        || t.contains("iniciar")
        || t.contains("entrar")
        || t.contains("تسجيل")
    {
        return false;
    }
    let is_docs = [
        " - google docs",
        " - documentos de google",
        " - documentos google",
        " - مستندات google",
        " - google dokumente",
        " - google documenten",
        " - google dokumenter",
        " - google dokument",
        " - google-dokumentit",
        " - dokumenty google",
    ]
    .iter()
    .any(|m| t.contains(m));
    // Only the empty doc docs.new just made: an existing doc the user switched
    // to ("Thesis - Google Docs") must never get the paste. An unknown language
    // just means no paste (the document stays on the clipboard for Ctrl+V).
    let untitled = [
        "untitled",
        "sans titre",
        "sin título",
        "sem título",
        "senza titolo",
        "unbenannt",
        "naamloos",
        "بدون عنوان",
        "بلا عنوان",
        // Norwegian, Swedish, Danish, Finnish, Polish
        "uten navn",
        "uten tittel",
        "namnlöst",
        "unavngivet",
        "uden titel",
        "nimetön",
        "bez tytułu",
    ]
    .iter()
    .any(|m| t.contains(m));
    is_docs && untitled
}

fn is_browser(exe: &str) -> bool {
    [
        "chrome.exe",
        "msedge.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
        "arc.exe",
    ]
    .contains(&exe)
}

#[cfg(windows)]
fn set_clipboard_html(html: &str) -> Result<(), String> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // Windows PowerShell 5.1 (powershell.exe) has -AsHtml; the document keeps its headings.
    const SCRIPT: &str = "$b = [Console]::In.ReadLine(); \
$t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b)); Set-Clipboard -Value $t -AsHtml";
    let mut child = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-STA", "-Command", SCRIPT])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Could not reach the clipboard: {e}"))?;
    if let Some(mut input) = child.stdin.take() {
        let _ = writeln!(input, "{}", crate::claude::base64_for(html.as_bytes()));
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("Windows didn't let Emery use the clipboard.".into());
    }
    Ok(())
}

/// Opens a new Google Doc and pastes the document into it. Returns false when
/// the doc didn't come to the front in time (not signed in, slow browser…):
/// the document is still on the clipboard for a Ctrl+V.
#[cfg(windows)]
fn google_doc(html: &str) -> Result<bool, String> {
    use std::time::{Duration, Instant};
    set_clipboard_html(html)?;
    platform::open_url("https://docs.new");
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(25) {
        std::thread::sleep(Duration::from_millis(500));
        let w = crate::focus::active_window();
        if is_browser(&w.exe) && is_new_google_doc(&w.title) {
            // Let the editor take the cursor, then check it is still in front.
            std::thread::sleep(Duration::from_millis(2000));
            let again = crate::focus::active_window();
            if again.title == w.title && is_browser(&again.exe) {
                return Ok(crate::voice::press_paste());
            }
            return Ok(false);
        }
    }
    Ok(false)
}

#[cfg(not(windows))]
fn google_doc(_html: &str) -> Result<bool, String> {
    platform::open_url("https://docs.new");
    Ok(false)
}

// ── Notion ────────────────────────────────────────────────────────────────────

fn rich(text: &str) -> Value {
    // Notion takes at most 2000 characters per piece of text.
    let pieces: Vec<Value> = text
        .chars()
        .collect::<Vec<_>>()
        .chunks(1900)
        .map(|c| json!({ "type": "text", "text": { "content": c.iter().collect::<String>() } }))
        .collect();
    Value::Array(pieces)
}

pub fn notion_blocks(blocks: &[Block]) -> Vec<Value> {
    blocks
        .iter()
        .take(95)
        .map(|b| match b {
            Block::Heading(1, t) => json!({ "object": "block", "type": "heading_2", "heading_2": { "rich_text": rich(t) } }),
            Block::Heading(_, t) => json!({ "object": "block", "type": "heading_3", "heading_3": { "rich_text": rich(t) } }),
            Block::Bullet(t) => json!({ "object": "block", "type": "bulleted_list_item", "bulleted_list_item": { "rich_text": rich(t) } }),
            Block::Para(t) => json!({ "object": "block", "type": "paragraph", "paragraph": { "rich_text": rich(t) } }),
        })
        .collect()
}

async fn notion_page(title: &str, blocks: &[Block]) -> Result<String, String> {
    let token = secrets::get("notion-api-key").ok_or_else(|| {
        "Notion isn't connected. Add your Notion token in Settings → Integrations.".to_string()
    })?;
    let client = reqwest::Client::new();
    let api = |req: reqwest::RequestBuilder| {
        req.bearer_auth(&token)
            .header("Notion-Version", "2022-06-28")
            .timeout(std::time::Duration::from_secs(20))
    };
    // The page Emery writes under: the first page shared with the integration.
    let found: Value = api(client.post("https://api.notion.com/v1/search"))
        .json(&json!({ "filter": { "property": "object", "value": "page" }, "page_size": 1 }))
        .send()
        .await
        .map_err(|e| format!("Notion didn't answer: {}", e.without_url()))?
        .json()
        .await
        .map_err(|_| "Notion sent an odd answer.".to_string())?;
    let parent = found
        .get("results")
        .and_then(Value::as_array)
        .and_then(|r| r.first())
        .and_then(|p| p.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(|| "No Notion page is shared with Emery yet. In Notion, open a page → ••• → Connections → add your Emery integration.".to_string())?
        .to_string();
    let body = json!({
        "parent": { "page_id": parent },
        "properties": { "title": { "title": rich(title) } },
        "children": notion_blocks(blocks),
    });
    let resp = api(client.post("https://api.notion.com/v1/pages"))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Notion didn't answer: {}", e.without_url()))?;
    let status = resp.status();
    let page: Value = resp.json().await.unwrap_or(Value::Null);
    if !status.is_success() {
        let msg = page
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("unknown error");
        return Err(format!("Notion said no: {msg}"));
    }
    Ok(page
        .get("url")
        .and_then(Value::as_str)
        .unwrap_or("https://www.notion.so")
        .to_string())
}

// ── Together ──────────────────────────────────────────────────────────────────

/// Saves the document on this PC, then sends it where the user chose.
pub async fn save(target: &str, title: &str, text: &str, date: &str) -> Result<Saved, String> {
    let title = if title.trim().is_empty() {
        "Note"
    } else {
        title.trim()
    };
    let blocks = parse(text);
    if blocks.is_empty() {
        return Err("The document was empty.".into());
    }
    let local = {
        let (t, d, b) = (title.to_string(), date.to_string(), blocks.clone());
        tauri::async_runtime::spawn_blocking(move || save_local(&t, &d, &b))
            .await
            .map_err(|e| e.to_string())??
    };
    let path = local.to_string_lossy().to_string();
    match target {
        "notion" => {
            let url = notion_page(title, &blocks).await?;
            platform::open_url(&url);
            Ok(Saved {
                target: "notion".into(),
                path,
                url: Some(url),
                pasted: false,
            })
        }
        "pc" => {
            platform::open_url(&path);
            Ok(Saved {
                target: "pc".into(),
                path,
                url: None,
                pasted: false,
            })
        }
        _ => {
            let html = to_html(title, &blocks);
            let pasted = tauri::async_runtime::spawn_blocking(move || google_doc(&html))
                .await
                .map_err(|e| e.to_string())??;
            Ok(Saved {
                target: "google".into(),
                path,
                url: None,
                pasted,
            })
        }
    }
}

/// "Open my notes": the place the notes go.
pub fn open_notes(target: &str) {
    match target {
        "notion" => platform::open_url("https://www.notion.so"),
        "pc" => {
            let dir = notes_dir();
            let _ = std::fs::create_dir_all(&dir);
            platform::reveal_folder(&dir.to_string_lossy());
        }
        _ => platform::open_url("https://docs.google.com/document/u/0/"),
    }
}

/// The local folder (always there, whatever the choice).
pub fn reveal_notes() {
    let dir = notes_dir();
    let _ = std::fs::create_dir_all(&dir);
    platform::reveal_folder(&dir.to_string_lossy());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn light_format_is_read() {
        let b = parse("## Ingredients\n- flour\n- **water**\n\nMix it all.\nThen wait.\n1. Bake");
        assert_eq!(
            b,
            vec![
                Block::Heading(2, "Ingredients".into()),
                Block::Bullet("flour".into()),
                Block::Bullet("water".into()),
                Block::Para("Mix it all. Then wait.".into()),
                Block::Para("1. Bake".into()),
            ]
        );
    }

    #[test]
    fn google_doc_titles() {
        assert!(is_new_google_doc(
            "Untitled document - Google Docs - Google Chrome"
        ));
        assert!(is_new_google_doc(
            "Document sans titre - Google Docs - Personnel - Microsoft Edge"
        ));
        assert!(is_new_google_doc(
            "Documento sin título - Documentos de Google - Google Chrome"
        ));
        assert!(!is_new_google_doc("Google Docs: Sign-in - Google Chrome"));
        assert!(!is_new_google_doc("docs.new - Google Chrome"));
        assert!(!is_new_google_doc("Thesis - Google Docs - Google Chrome"));
        assert!(is_new_google_doc(
            "Dokument uten navn - Google Dokumenter - Google Chrome"
        ));
        assert!(is_new_google_doc(
            "Namnlöst dokument - Google Dokument - Microsoft Edge"
        ));
        assert!(!is_new_google_doc(
            "Oppgave - Google Dokumenter - Google Chrome"
        ));
    }

    #[test]
    fn names_are_safe() {
        assert_eq!(safe_name("Pizza: recipe!/../x"), "Pizza recipe x");
        assert_eq!(safe_name("   "), "Note");
    }
}
