//! Emery Lab classes: a teacher's PC as the classroom's hub.
//!
//! The teacher creates a class and opens it. This PC then answers on the local
//! network (classroom Wi-Fi or a phone hotspot, no internet needed) at
//! http://<this PC>:4747. Students scan the QR code: their phone loads Emery Lab
//! from this PC, they type their name, and the teacher approves them. From then
//! on each phone sends its course progress here, so the teacher sees the whole
//! class, and a student who lost their phone's data gets it back.
//!
//! Nothing goes to the internet. The class lives in <config>/lab-class.json.

use std::collections::BTreeMap;
use std::fs;
use std::io::Write as _;
use std::net::{Ipv4Addr, UdpSocket};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::AppHandle;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

pub const PORT: u16 = 4747;
/// A class this size is already a lot for one teacher; it also caps the file.
const MAX_STUDENTS: usize = 120;
/// Biggest request body accepted (a student's progress is a few kB).
const MAX_BODY: usize = 256 * 1024;

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Student {
    pub id: String,
    pub name: String,
    /// "pending", "ok" or "no".
    pub status: String,
    #[serde(skip_serializing)]
    #[serde(default)]
    pub token: String,
    pub joined_at: u64,
    pub last_seen: u64,
    /// The student's course progress, as their phone keeps it.
    #[serde(default)]
    pub progress: Value,
    /// The teacher's quizzes this student has answered (one try each).
    #[serde(default)]
    pub quizzes: BTreeMap<String, QuizResult>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct QuizResult {
    pub score: usize,
    pub total: usize,
    pub at: u64,
    pub picks: Vec<i64>,
}

/// A quiz the teacher wrote: same shape as Emery's own (2 to 4 answers, one right, and why).
#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Question {
    pub q: String,
    pub options: Vec<String>,
    pub right: usize,
    #[serde(default)]
    pub why: String,
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Quiz {
    #[serde(default)]
    pub id: String,
    pub title: String,
    pub questions: Vec<Question>,
    #[serde(default)]
    pub created_at: u64,
    /// Students only see it once it is open.
    #[serde(default)]
    pub open: bool,
}

/// "This week: lessons 2.1 to 2.3, by Friday."
#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Assignment {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub due: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub set_at: u64,
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Class {
    pub name: String,
    pub code: String,
    pub created_at: u64,
    pub students: Vec<Student>,
    #[serde(default)]
    pub quizzes: Vec<Quiz>,
    #[serde(default)]
    pub assignment: Option<Assignment>,
}

/// What the teacher's screen gets.
#[derive(Serialize)]
pub struct View {
    pub class: Option<Class>,
    pub open: bool,
    pub port: u16,
    /// This PC's addresses on the local network.
    pub addresses: Vec<String>,
    pub error: Option<String>,
}

#[derive(Default)]
pub struct ClassHub {
    class: Arc<Mutex<Option<Class>>>,
    stop: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    error: Mutex<Option<String>>,
}

fn file() -> PathBuf {
    crate::settings::config_dir().join("lab-class.json")
}

// Tokens are written with the student, so they must survive a restart.
#[derive(Serialize, Deserialize)]
struct Stored {
    class: Class,
    tokens: Vec<(String, String)>,
}

fn load() -> Option<Class> {
    let s: Stored = serde_json::from_str(&fs::read_to_string(file()).ok()?).ok()?;
    let mut c = s.class;
    for st in &mut c.students {
        if let Some((_, t)) = s.tokens.iter().find(|(id, _)| id == &st.id) {
            st.token = t.clone();
        }
    }
    Some(c)
}

fn save(c: &Option<Class>) {
    if cfg!(test) {
        return;
    }
    let path = file();
    match c {
        None => {
            let _ = fs::remove_file(&path);
        }
        Some(c) => {
            let stored = Stored { class: c.clone(), tokens: c.students.iter().map(|s| (s.id.clone(), s.token.clone())).collect() };
            if let Some(dir) = path.parent() {
                let _ = fs::create_dir_all(dir);
            }
            let tmp = path.with_extension("tmp");
            if let Ok(mut f) = fs::File::create(&tmp) {
                if f.write_all(serde_json::to_string(&stored).unwrap_or_default().as_bytes()).is_ok() {
                    let _ = fs::rename(&tmp, &path);
                }
            }
        }
    }
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// A hard-to-guess hex string (no extra crate: the clock, a counter and the input, hashed).
fn random_hex(seed: &str, len: usize) -> String {
    static N: AtomicU64 = AtomicU64::new(0);
    let n = N.fetch_add(1, Ordering::Relaxed);
    let t = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let mut h = Sha256::new();
    h.update(format!("{t}:{n}:{seed}:{:p}", &n).as_bytes());
    let out: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
    out[..len].to_string()
}

/// A class code that is easy to read out and type: no 0/O, 1/I.
fn class_code() -> String {
    const LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let hex = random_hex("code", 16);
    let mut out = String::new();
    for (i, pair) in hex.as_bytes().chunks(2).take(6).enumerate() {
        let v = u8::from_str_radix(std::str::from_utf8(pair).unwrap_or("00"), 16).unwrap_or(0);
        if i == 3 {
            out.push('-');
        }
        out.push(LETTERS[v as usize % LETTERS.len()] as char);
    }
    out
}

/// This PC's local network addresses, best first. Works with no internet: a UDP
/// "connect" only asks the system which way it would go; nothing is sent.
pub fn addresses() -> Vec<String> {
    let mut out = Vec::new();
    for probe in ["192.168.1.1:80", "10.0.0.1:80", "172.16.0.1:80", "8.8.8.8:80"] {
        if let Ok(s) = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)) {
            if s.connect(probe).is_ok() {
                if let Ok(a) = s.local_addr() {
                    let ip = a.ip().to_string();
                    if !a.ip().is_loopback() && !a.ip().is_unspecified() && !out.contains(&ip) {
                        out.push(ip);
                    }
                }
            }
        }
    }
    out
}

fn view(hub: &ClassHub) -> View {
    View {
        class: hub.class.lock().map(|c| c.clone()).unwrap_or(None),
        open: hub.stop.lock().map(|s| s.is_some()).unwrap_or(false),
        port: PORT,
        addresses: addresses(),
        error: hub.error.lock().map(|e| e.clone()).unwrap_or(None),
    }
}

fn ensure_loaded(hub: &ClassHub) {
    if let Ok(mut c) = hub.class.lock() {
        if c.is_none() {
            *c = load();
        }
    }
}

// ─── The teacher's commands ─────────────────────────────────────────────────

#[tauri::command]
pub fn class_get(hub: tauri::State<'_, ClassHub>) -> View {
    ensure_loaded(&hub);
    view(&hub)
}

#[tauri::command]
pub fn class_create(name: String, hub: tauri::State<'_, ClassHub>) -> Result<View, String> {
    let name: String = name.trim().chars().take(60).collect();
    if name.is_empty() {
        return Err("Give the class a name.".into());
    }
    let class = Class { name, code: class_code(), created_at: now(), ..Default::default() };
    if let Ok(mut c) = hub.class.lock() {
        *c = Some(class);
        save(&c);
    }
    Ok(view(&hub))
}

/// Remove the class from this PC (after the teacher confirmed it).
#[tauri::command]
pub fn class_delete(hub: tauri::State<'_, ClassHub>) -> View {
    if let Ok(mut s) = hub.stop.lock() {
        if let Some(job) = s.take() {
            job.abort();
        }
    }
    if let Ok(mut c) = hub.class.lock() {
        *c = None;
        save(&c);
    }
    view(&hub)
}

/// Approve ("ok"), refuse ("no") or remove ("remove") a student.
#[tauri::command]
pub fn class_decide(id: String, decision: String, hub: tauri::State<'_, ClassHub>) -> View {
    ensure_loaded(&hub);
    if let Ok(mut c) = hub.class.lock() {
        if let Some(class) = c.as_mut() {
            if decision == "remove" {
                class.students.retain(|s| s.id != id);
            } else if decision == "ok" || decision == "no" {
                // Same name as a student already in the class (a new phone, or cleared data):
                // the new one takes over the old one's progress, so nothing is lost.
                let name = class.students.iter().find(|s| s.id == id).map(|s| s.name.to_lowercase());
                if decision == "ok" {
                    if let Some(name) = name {
                        let old = class.students.iter().position(|s| s.id != id && s.status == "ok" && s.name.to_lowercase() == name);
                        if let Some(i) = old {
                            let prev = class.students.remove(i);
                            if let Some(s) = class.students.iter_mut().find(|s| s.id == id) {
                                s.progress = prev.progress;
                                s.quizzes = prev.quizzes;
                            }
                        }
                    }
                }
                if let Some(s) = class.students.iter_mut().find(|s| s.id == id) {
                    s.status = decision;
                }
            }
        }
        save(&c);
    }
    view(&hub)
}

fn clip(s: &str, n: usize) -> String {
    s.trim().chars().filter(|c| !c.is_control() || *c == '\n').take(n).collect()
}

/// Save one of the teacher's quizzes (new when it has no id yet).
#[tauri::command]
pub fn class_quiz_save(quiz: Quiz, hub: tauri::State<'_, ClassHub>) -> Result<View, String> {
    ensure_loaded(&hub);
    let title = clip(&quiz.title, 80);
    if title.is_empty() {
        return Err("Give the quiz a title.".into());
    }
    let mut questions = Vec::new();
    for q in quiz.questions.iter().take(30) {
        let options: Vec<String> = q.options.iter().map(|o| clip(o, 140)).filter(|o| !o.is_empty()).take(4).collect();
        let text = clip(&q.q, 300);
        if text.is_empty() && options.is_empty() {
            continue;
        }
        if text.is_empty() || options.len() < 2 || q.right >= options.len() {
            return Err(format!("Question {}: write the question, at least 2 answers, and mark the right one.", questions.len() + 1));
        }
        questions.push(Question { q: text, options, right: q.right, why: clip(&q.why, 300) });
    }
    if questions.is_empty() {
        return Err("Add at least one question.".into());
    }
    if let Ok(mut c) = hub.class.lock() {
        let Some(class) = c.as_mut() else { return Err("Create the class first.".into()) };
        let id = if quiz.id.is_empty() { random_hex(&title, 10) } else { quiz.id.clone() };
        let saved = Quiz { id: id.clone(), title, questions, created_at: if quiz.created_at > 0 { quiz.created_at } else { now() }, open: quiz.open };
        match class.quizzes.iter_mut().find(|q| q.id == id) {
            Some(q) => *q = saved,
            None => class.quizzes.push(saved),
        }
        save(&c);
    }
    Ok(view(&hub))
}

#[tauri::command]
pub fn class_quiz_delete(id: String, hub: tauri::State<'_, ClassHub>) -> View {
    ensure_loaded(&hub);
    if let Ok(mut c) = hub.class.lock() {
        if let Some(class) = c.as_mut() {
            class.quizzes.retain(|q| q.id != id);
            for s in &mut class.students {
                s.quizzes.remove(&id);
            }
        }
        save(&c);
    }
    view(&hub)
}

/// Set (or clear, with None) what the class should do now.
#[tauri::command]
pub fn class_assign(assignment: Option<Assignment>, hub: tauri::State<'_, ClassHub>) -> View {
    ensure_loaded(&hub);
    if let Ok(mut c) = hub.class.lock() {
        if let Some(class) = c.as_mut() {
            class.assignment = assignment.map(|a| Assignment { from: clip(&a.from, 12), to: clip(&a.to, 12), due: clip(&a.due, 10), note: clip(&a.note, 300), set_at: now() });
        }
        save(&c);
    }
    view(&hub)
}

/// Open the class to the room (start answering on the network), or close it.
#[tauri::command]
pub async fn class_open(open: bool, app: AppHandle, hub: tauri::State<'_, ClassHub>) -> Result<View, String> {
    ensure_loaded(&hub);
    let running = hub.stop.lock().map(|s| s.is_some()).unwrap_or(false);
    if !open {
        if let Ok(mut s) = hub.stop.lock() {
            if let Some(job) = s.take() {
                job.abort();
                crate::log::line("class: closed");
            }
        }
        return Ok(view(&hub));
    }
    if running {
        return Ok(view(&hub));
    }
    let listener = match TcpListener::bind((Ipv4Addr::UNSPECIFIED, PORT)).await {
        Ok(l) => l,
        Err(e) => {
            let msg = format!("Port {PORT} is busy or blocked ({e}).");
            if let Ok(mut err) = hub.error.lock() {
                *err = Some(msg.clone());
            }
            return Err(msg);
        }
    };
    if let Ok(mut err) = hub.error.lock() {
        *err = None;
    }
    let class = hub.class.clone();
    crate::log::line(format!("class: open on port {PORT}"));
    let job = tauri::async_runtime::spawn(async move {
        loop {
            if let Ok((stream, _)) = listener.accept().await {
                let class = class.clone();
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = tokio::time::timeout(std::time::Duration::from_secs(30), serve(stream, class, Some(app))).await;
                });
            }
        }
    });
    if let Ok(mut s) = hub.stop.lock() {
        *s = Some(job);
    }
    Ok(view(&hub))
}

// ─── The little web server ──────────────────────────────────────────────────

struct Request {
    method: String,
    path: String,
    query: String,
    body: Vec<u8>,
}

async fn read_request(stream: &mut TcpStream) -> Option<Request> {
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 4096];
    let head_end = loop {
        let n = stream.read(&mut chunk).await.ok()?;
        if n == 0 {
            return None;
        }
        buf.extend_from_slice(&chunk[..n]);
        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
        if buf.len() > 32 * 1024 {
            return None;
        }
    };
    let head = String::from_utf8_lossy(&buf[..head_end]).to_string();
    let mut lines = head.lines();
    let mut first = lines.next()?.split_whitespace();
    let method = first.next()?.to_string();
    let target = first.next()?.to_string();
    let len = lines
        .filter_map(|l| l.split_once(':'))
        .find(|(k, _)| k.trim().eq_ignore_ascii_case("content-length"))
        .and_then(|(_, v)| v.trim().parse::<usize>().ok())
        .unwrap_or(0);
    if len > MAX_BODY {
        return None;
    }
    let mut body = buf[head_end..].to_vec();
    while body.len() < len {
        let n = stream.read(&mut chunk).await.ok()?;
        if n == 0 {
            break;
        }
        body.extend_from_slice(&chunk[..n]);
    }
    body.truncate(len);
    let (path, query) = match target.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (target, String::new()),
    };
    Some(Request { method, path, query, body })
}

async fn respond(stream: &mut TcpStream, status: &str, kind: &str, body: &[u8]) {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: content-type\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(body).await;
    let _ = stream.flush().await;
}

async fn send_json(stream: &mut TcpStream, v: Value) {
    respond(stream, "200 OK", "application/json", v.to_string().as_bytes()).await;
}

fn query_value(q: &str, key: &str) -> String {
    q.split('&').filter_map(|kv| kv.split_once('=')).find(|(k, _)| *k == key).map(|(_, v)| v.replace('+', " ")).unwrap_or_default()
}

fn mime(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" | "ts" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "woff2" => "font/woff2",
        "wasm" => "application/wasm",
        "hex" | "txt" | "ino" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

async fn serve(mut stream: TcpStream, class: Arc<Mutex<Option<Class>>>, app: Option<AppHandle>) {
    let Some(req) = read_request(&mut stream).await else { return };
    if req.method == "OPTIONS" {
        return respond(&mut stream, "204 No Content", "text/plain", b"").await;
    }
    if req.path.starts_with("/api/class/") {
        let v = api(&req, &class);
        return send_json(&mut stream, v).await;
    }
    if req.method != "GET" {
        return respond(&mut stream, "405 Method Not Allowed", "text/plain", b"").await;
    }
    // The lab itself, so phones need nothing but this PC.
    let path = if req.path == "/" { "/lab.html".to_string() } else { req.path.clone() };
    if path.contains("..") {
        return respond(&mut stream, "404 Not Found", "text/plain", b"").await;
    }
    let Some(app) = app else {
        return respond(&mut stream, "404 Not Found", "text/plain", b"").await;
    };
    if cfg!(debug_assertions) {
        // Vite's live-reload client would keep reloading phones (it cannot reach
        // Vite from there): a quiet stand-in that still applies the styles.
        if path == "/@vite/client" {
            return respond(&mut stream, "200 OK", "text/javascript; charset=utf-8", VITE_CLIENT_STUB.as_bytes()).await;
        }
        // While developing, the pages come from the Vite server.
        let url = format!("http://localhost:1420{}{}{}", path, if req.query.is_empty() { "" } else { "?" }, req.query);
        match reqwest::get(&url).await {
            Ok(r) => {
                let ok = r.status().is_success();
                let kind = r.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or(mime(&path)).to_string();
                let bytes = r.bytes().await.unwrap_or_default();
                respond(&mut stream, if ok { "200 OK" } else { "404 Not Found" }, &kind, &bytes).await;
            }
            Err(_) => respond(&mut stream, "502 Bad Gateway", "text/plain", b"The lab is not running.").await,
        }
        return;
    }
    match app.asset_resolver().get(path.clone()) {
        Some(a) => respond(&mut stream, "200 OK", &a.mime_type, &a.bytes).await,
        None => respond(&mut stream, "404 Not Found", "text/plain", b"").await,
    }
}

const VITE_CLIENT_STUB: &str = r#"const sheets = new Map();
export function updateStyle(id, css) { let s = sheets.get(id); if (!s) { s = document.createElement("style"); s.setAttribute("data-vite-dev-id", id); document.head.appendChild(s); sheets.set(id, s); } s.textContent = css; }
export function removeStyle(id) { sheets.get(id)?.remove(); sheets.delete(id); }
export function createHotContext() { return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} }; }
export function injectQuery(u) { return u; }
export class ErrorOverlay extends (globalThis.HTMLElement ?? Object) {}
"#;

fn find<'a>(c: &'a mut Class, token: &str) -> Option<&'a mut Student> {
    if token.is_empty() {
        return None;
    }
    c.students.iter_mut().find(|s| s.token == token)
}

/// The students' side: join, ask whether they are in, send their progress.
fn api(req: &Request, class: &Arc<Mutex<Option<Class>>>) -> Value {
    let body: Value = serde_json::from_slice(&req.body).unwrap_or(Value::Null);
    let Ok(mut guard) = class.lock() else { return json!({ "error": "busy" }) };
    let Some(c) = guard.as_mut() else { return json!({ "error": "no-class" }) };
    let code_ok = |code: &str| code.trim().eq_ignore_ascii_case(&c.code);
    let out = match req.path.as_str() {
        "/api/class/info" => {
            if code_ok(&query_value(&req.query, "code")) {
                json!({ "name": c.name })
            } else {
                json!({ "error": "code" })
            }
        }
        "/api/class/join" => {
            let code = body["code"].as_str().unwrap_or("");
            let name: String = body["name"].as_str().unwrap_or("").trim().chars().filter(|ch| !ch.is_control()).take(40).collect();
            if !code_ok(code) {
                json!({ "error": "code" })
            } else if name.is_empty() {
                json!({ "error": "name" })
            } else if c.students.len() >= MAX_STUDENTS {
                json!({ "error": "full" })
            } else {
                let token = random_hex(&name, 32);
                let id = random_hex(&token, 10);
                let t = now();
                c.students.push(Student { id: id.clone(), name: name.clone(), status: "pending".into(), token: token.clone(), joined_at: t, last_seen: t, progress: Value::Null, quizzes: BTreeMap::new() });
                json!({ "id": id, "token": token, "name": name, "class": c.name, "status": "pending" })
            }
        }
        "/api/class/me" => {
            let token = query_value(&req.query, "token");
            match find(c, &token) {
                Some(s) => {
                    s.last_seen = now();
                    let progress = if s.status == "ok" { s.progress.clone() } else { Value::Null };
                    json!({ "status": s.status, "name": s.name, "class": c.name, "progress": progress })
                }
                None => json!({ "status": "gone" }),
            }
        }
        "/api/class/sync" => {
            let token = body["token"].as_str().unwrap_or("").to_string();
            let name = c.name.clone();
            match find(c, &token) {
                Some(s) if s.status == "ok" => {
                    s.last_seen = now();
                    if body["progress"].is_object() {
                        s.progress = body["progress"].clone();
                    }
                    json!({ "status": "ok", "class": name })
                }
                Some(s) => json!({ "status": s.status }),
                None => json!({ "status": "gone" }),
            }
        }
        "/api/class/work" => {
            let token = query_value(&req.query, "token");
            let quizzes = c.quizzes.clone();
            let assignment = c.assignment.clone();
            match find(c, &token) {
                Some(s) if s.status == "ok" => {
                    s.last_seen = now();
                    let list: Vec<Value> = quizzes
                        .iter()
                        .filter(|q| q.open)
                        .map(|q| json!({ "id": q.id, "title": q.title, "count": q.questions.len(), "done": s.quizzes.get(&q.id).map(|r| json!({ "score": r.score, "total": r.total })) }))
                        .collect();
                    json!({ "assignment": assignment, "quizzes": list })
                }
                _ => json!({ "error": "not-in" }),
            }
        }
        "/api/class/quiz" => {
            let token = query_value(&req.query, "token");
            let id = query_value(&req.query, "id");
            let quiz = c.quizzes.iter().find(|q| q.id == id && q.open).cloned();
            match (find(c, &token), quiz) {
                (Some(s), Some(q)) if s.status == "ok" => {
                    // The questions, never the right answers: those are checked here.
                    let qs: Vec<Value> = q.questions.iter().map(|x| json!({ "q": x.q, "options": x.options })).collect();
                    json!({ "id": q.id, "title": q.title, "questions": qs })
                }
                _ => json!({ "error": "no-quiz" }),
            }
        }
        "/api/class/answer" => {
            let token = body["token"].as_str().unwrap_or("").to_string();
            let id = body["id"].as_str().unwrap_or("").to_string();
            let quiz = c.quizzes.iter().find(|q| q.id == id && q.open).cloned();
            match (find(c, &token), quiz) {
                (Some(s), Some(q)) if s.status == "ok" => {
                    let review: Vec<Value> = q.questions.iter().map(|x| json!({ "right": x.right, "why": x.why })).collect();
                    if let Some(r) = s.quizzes.get(&id) {
                        json!({ "score": r.score, "total": r.total, "picks": r.picks, "review": review, "already": true })
                    } else {
                        let picks: Vec<i64> = (0..q.questions.len()).map(|i| body["picks"][i].as_i64().unwrap_or(-1)).collect();
                        let score = q.questions.iter().zip(&picks).filter(|(x, p)| **p == x.right as i64).count();
                        let r = QuizResult { score, total: q.questions.len(), at: now(), picks: picks.clone() };
                        s.quizzes.insert(id.clone(), r);
                        s.last_seen = now();
                        json!({ "score": score, "total": q.questions.len(), "picks": picks, "review": review })
                    }
                }
                _ => json!({ "error": "no-quiz" }),
            }
        }
        _ => json!({ "error": "unknown" }),
    };
    // Joins, approvals and progress are kept at once (a class must survive a power cut).
    if matches!(req.path.as_str(), "/api/class/join" | "/api/class/sync" | "/api/class/answer") {
        save(&guard);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_are_readable() {
        let c = class_code();
        assert_eq!(c.len(), 7);
        assert_eq!(&c[3..4], "-");
        assert!(!c.contains('0') && !c.contains('O') && !c.contains('1') && !c.contains('I'));
        assert_ne!(class_code(), class_code());
    }

    #[test]
    fn join_approve_sync() {
        let class = Arc::new(Mutex::new(Some(Class { name: "5B".into(), code: "ABC-DEF".into(), ..Default::default() })));
        let req = |path: &str, body: Value| Request { method: "POST".into(), path: path.into(), query: String::new(), body: body.to_string().into_bytes() };
        let bad = api(&req("/api/class/join", json!({ "code": "XXX", "name": "Grace" })), &class);
        assert_eq!(bad["error"], "code");
        let j = api(&req("/api/class/join", json!({ "code": "abc-def", "name": "Grace" })), &class);
        let token = j["token"].as_str().unwrap().to_string();
        // Not approved yet: progress is not taken.
        let s = api(&req("/api/class/sync", json!({ "token": token, "progress": { "lessons": {} } })), &class);
        assert_eq!(s["status"], "pending");
        class.lock().unwrap().as_mut().unwrap().students[0].status = "ok".into();
        let s = api(&req("/api/class/sync", json!({ "token": token, "progress": { "lessons": { "loop": { "test": true } } } })), &class);
        assert_eq!(s["status"], "ok");
        let me = Request { method: "GET".into(), path: "/api/class/me".into(), query: format!("token={token}"), body: vec![] };
        let m = api(&me, &class);
        assert_eq!(m["progress"]["lessons"]["loop"]["test"], true);
        let gone = Request { method: "GET".into(), path: "/api/class/me".into(), query: "token=nope".into(), body: vec![] };
        assert_eq!(api(&gone, &class)["status"], "gone");
    }

    #[test]
    fn teacher_quiz_one_try() {
        let class = Arc::new(Mutex::new(Some(Class { name: "5B".into(), code: "ABC-DEF".into(), ..Default::default() })));
        {
            let mut g = class.lock().unwrap();
            let c = g.as_mut().unwrap();
            c.quizzes.push(Quiz { id: "q1".into(), title: "Ohm".into(), open: true, created_at: 1, questions: vec![
                Question { q: "V = ?".into(), options: vec!["I × R".into(), "I / R".into()], right: 0, why: "Ohm's law".into() },
                Question { q: "1 kΩ = ?".into(), options: vec!["10 Ω".into(), "1000 Ω".into(), "100 Ω".into()], right: 1, why: String::new() },
            ] });
            c.students.push(Student { id: "s".into(), name: "Grace".into(), status: "ok".into(), token: "tok".into(), ..Default::default() });
        }
        let get = |path: &str, q: &str| Request { method: "GET".into(), path: path.into(), query: q.into(), body: vec![] };
        let post = |path: &str, body: Value| Request { method: "POST".into(), path: path.into(), query: String::new(), body: body.to_string().into_bytes() };
        let w = api(&get("/api/class/work", "token=tok"), &class);
        assert_eq!(w["quizzes"][0]["count"], 2);
        let q = api(&get("/api/class/quiz", "token=tok&id=q1"), &class);
        assert!(q["questions"][0].get("right").is_none(), "answers must not leave the PC");
        let a = api(&post("/api/class/answer", json!({ "token": "tok", "id": "q1", "picks": [0, 2] })), &class);
        assert_eq!(a["score"], 1);
        // A second try changes nothing.
        let b = api(&post("/api/class/answer", json!({ "token": "tok", "id": "q1", "picks": [0, 1] })), &class);
        assert_eq!(b["score"], 1);
        assert_eq!(b["already"], true);
        assert_eq!(api(&get("/api/class/work", "token=nope"), &class)["error"], "not-in");
    }

    #[test]
    fn over_a_real_socket() {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        rt.block_on(async {
            let class = Arc::new(Mutex::new(Some(Class { name: "5B".into(), code: "ABC-DEF".into(), ..Default::default() })));
            let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
            let addr = listener.local_addr().unwrap();
            let c2 = class.clone();
            let server = tokio::spawn(async move {
                for _ in 0..2 {
                    let (s, _) = listener.accept().await.unwrap();
                    serve(s, c2.clone(), None).await;
                }
            });
            let ask = |raw: String| async move {
                let mut s = TcpStream::connect(addr).await.unwrap();
                s.write_all(raw.as_bytes()).await.unwrap();
                let mut out = String::new();
                s.read_to_string(&mut out).await.unwrap();
                out
            };
            let body = r#"{"code":"ABC-DEF","name":"Grace"}"#;
            let r = ask(format!("POST /api/class/join HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len())).await;
            assert!(r.starts_with("HTTP/1.1 200"), "{r}");
            assert!(r.contains("\"status\":\"pending\""), "{r}");
            let r = ask("GET /api/class/info?code=abc-def HTTP/1.1\r\nHost: x\r\n\r\n".into()).await;
            assert!(r.contains("\"name\":\"5B\""), "{r}");
            server.await.unwrap();
            assert_eq!(class.lock().unwrap().as_ref().unwrap().students.len(), 1);
        });
    }
}
