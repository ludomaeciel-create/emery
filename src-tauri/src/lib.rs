// Emery for Windows — app wiring and the commands the island calls.

mod assist;
mod boards;
mod builder;
mod claude;
mod cli_key;
mod files;
mod focus;
mod fix;
mod gemini;
mod groq;
mod class;
mod lab;
mod labc;
mod gemini_hooks;
mod agent_hooks;
mod guard;
mod guard_rules;
mod hooks;
mod integrations;
mod island;
mod journal;
mod memory;
mod docs;
mod log;
mod mail;
mod messages;
mod openai;
mod pipe;
mod project;
mod reminders;
mod screen;
mod platform;
mod secrets;
mod settings;
mod shortcut;
mod snapshots;
mod telegram;
mod voice;
mod tray;

use std::process::Command;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::{ManagerExt, MacosLauncher};

use claude::{Chat, ChatContext, ChatReply};
use files::DroppedFile;
use hooks::{HookPreview, HookStatus};
use island::{PollGate, ScreenInfo};
use pipe::Pending;
use settings::Settings;

pub struct Shared {
    pub settings: Mutex<Settings>,
    pub gate: Arc<PollGate>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootInfo {
    settings: Settings,
    screen: ScreenInfo,
    version: String,
    hook_path: String,
    /// False where the OS has no global cursor (Wayland): the page then reports
    /// the cursor from its own mouse events.
    cursor_poll: bool,
}

/// A page's own startup report (see src/errlog.ts).
#[tauri::command]
fn log_ui(webview: tauri::Webview, line: String) {
    log::line(format!("ui {}: {}", webview.label(), line.chars().take(1500).collect::<String>()));
}

#[tauri::command]
fn boot(app: AppHandle, shared: State<Shared>, webview: tauri::Webview) -> BootInfo {
    log::line(format!("ui ready: {}", webview.label()));
    let mut settings = shared.settings.lock().unwrap().clone();
    // The real state of ~/.claude/settings.json wins over whatever we stored.
    settings.hooks_installed = hooks::status().installed;
    let screen = island::screen_info(&app, &settings.screen);
    BootInfo {
        settings,
        screen,
        version: env!("CARGO_PKG_VERSION").to_string(),
        hook_path: settings::hook_exe_path().to_string_lossy().to_string(),
        cursor_poll: platform::CURSOR_POLL,
    }
}

#[tauri::command]
fn save_settings(app: AppHandle, shared: State<Shared>, settings: Settings) {
    let (screen_changed, autostart_changed) = {
        let mut current = shared.settings.lock().unwrap();
        let screen_changed = current.screen != settings.screen;
        let autostart_changed = current.autostart != settings.autostart;
        *current = settings.clone();
        (screen_changed, autostart_changed)
    };
    if let Err(err) = settings::save(&settings) {
        eprintln!("[emery] could not save settings: {err}");
    }
    if autostart_changed {
        let manager = app.autolaunch();
        let result = if settings.autostart { manager.enable() } else { manager.disable() };
        if let Err(err) = result {
            eprintln!("[emery] autostart: {err}");
        }
    }
    if screen_changed {
        let collapsed = shared.gate.collapsed.load(Ordering::Relaxed);
        island::apply_geometry(&app, &settings.screen, collapsed);
    }
    // Keep the other window in step (island ⇄ settings window).
    let _ = app.emit("settings-changed", settings);
}

/// Hidden island → shrink the window to the invisible wake strip and park the
/// cursor poll; anything else → full panel and 60 Hz polling.
#[tauri::command]
fn set_collapsed(app: AppHandle, shared: State<Shared>, collapsed: bool) {
    let pref = shared.settings.lock().unwrap().screen.clone();
    shared.gate.collapsed.store(collapsed, Ordering::Relaxed);
    island::apply_geometry(&app, &pref, collapsed);
    // The wake strip must always take the mouse, and a resize invalidates the flag.
    island::refresh_click_through(&app, &shared.gate);
    shared.gate.set_active(!collapsed);
}

/// The front end pushes the island shape; Rust decides click-through from it.
#[tauri::command]
fn set_island_rect(app: AppHandle, shared: State<Shared>, x: f64, y: f64, width: f64, height: f64) {
    shared.gate.set_rect(island::IslandRect { x, y, w: width, h: height });
    // Without the cursor poll the input region is the click-through: it follows the island.
    if !platform::CURSOR_POLL {
        island::refresh_click_through(&app, &shared.gate);
    }
}

#[tauri::command]
fn focus_window(app: AppHandle, focused: bool) {
    let Some(win) = island::window(&app) else { return };
    platform::set_activating(&win, focused);
    if focused {
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn reposition(app: AppHandle, shared: State<Shared>) {
    let pref = shared.settings.lock().unwrap().screen.clone();
    let collapsed = shared.gate.collapsed.load(Ordering::Relaxed);
    island::apply_geometry(&app, &pref, collapsed);
}

#[tauri::command]
fn open_url(url: String) {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return;
    }
    platform::open_url(&url);
}

/// "Open terminal" opens the working folder in VS Code when `code` is on PATH,
/// and falls back to the file manager otherwise.
#[tauri::command]
fn open_in_vscode(path: Option<String>) -> bool {
    // No shell anywhere near this. The path is a project folder chosen by
    // whoever is using Claude Code, and a shell would happily read `&`, `^`, `%`
    // or `$` in a folder name as syntax. Finding the launcher ourselves and
    // handing the path over as a separate argument keeps it a path.
    let path = path.filter(|p| !p.is_empty());
    // It arrives in a hook payload: only an existing folder, given by its full
    // path, goes any further. `code` would read `--something` as an option, and
    // xdg-open would launch a file with whatever handles its type.
    if let Some(p) = path.as_deref() {
        let p = std::path::Path::new(p);
        if !(p.is_absolute() && p.is_dir()) {
            return false;
        }
    }
    if let Some(code) = platform::find_on_path("code") {
        let mut cmd = Command::new(code);
        if let Some(p) = path.as_deref() {
            cmd.arg(p);
        }
        if platform::no_console(&mut cmd).spawn().is_ok() {
            return true;
        }
    }
    if let Some(p) = path.as_deref() {
        platform::reveal_folder(p);
    }
    false
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Tray → Pause. Paused means paused: the pollers stop talking to the network,
/// not just the island stopping showing things.
#[tauri::command]
fn set_paused(paused: bool) {
    integrations::set_paused(paused);
}

// ── Claude Code hooks ─────────────────────────────────────────────────────────

#[tauri::command]
fn hooks_status() -> HookStatus {
    hooks::status()
}

#[tauri::command]
fn gemini_hooks_status() -> HookStatus {
    gemini_hooks::status()
}

#[tauri::command]
fn gemini_hooks_preview(install: bool) -> Result<HookPreview, String> {
    gemini_hooks::preview(install)
}

/// Gemini CLI's own key (GEMINI_API_KEY for this Windows user).
#[tauri::command]
async fn gemini_cli_key_present() -> bool {
    tauri::async_runtime::spawn_blocking(cli_key::present).await.unwrap_or(false)
}

#[tauri::command]
async fn gemini_cli_key_set(value: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || cli_key::set(&value))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn gemini_cli_key_clear() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(cli_key::clear)
        .await
        .map_err(|e| e.to_string())?
}

/// Antigravity and Cursor: same three steps as Gemini CLI, by agent name.
#[tauri::command]
fn agent_hooks_status(agent: String) -> Result<HookStatus, String> {
    Ok(agent_hooks::status(agent_hooks::Agent::parse(&agent)?))
}

#[tauri::command]
fn agent_hooks_preview(agent: String, install: bool) -> Result<HookPreview, String> {
    agent_hooks::preview(agent_hooks::Agent::parse(&agent)?, install)
}

/// Only ever called from an explicit click in the settings window.
#[tauri::command]
fn agent_hooks_apply(agent: String, install: bool, fingerprint: String) -> Result<String, String> {
    agent_hooks::write(agent_hooks::Agent::parse(&agent)?, install, &fingerprint)
}

/// Only ever called from an explicit click in the settings window.
#[tauri::command]
fn gemini_hooks_apply(install: bool, fingerprint: String) -> Result<String, String> {
    gemini_hooks::write(install, &fingerprint)
}

/// Returns the diff the user has to look at before anything is written.
#[tauri::command]
fn hooks_preview(install: bool) -> Result<HookPreview, String> {
    hooks::preview(install)
}

/// Only ever called from an explicit click in the settings window.
#[tauri::command]
fn hooks_apply(
    app: AppHandle,
    shared: State<Shared>,
    install: bool,
    fingerprint: String,
) -> Result<String, String> {
    // The fingerprint comes from the preview the user actually looked at, so a
    // settings.json that changed in between is refused rather than overwritten.
    let backup = hooks::write(install, &fingerprint)?;
    let updated = {
        let mut current = shared.settings.lock().unwrap();
        current.hooks_installed = install;
        let _ = settings::save(&current);
        current.clone()
    };
    let _ = app.emit("settings-changed", updated);
    Ok(backup)
}

// ── Fix it ────────────────────────────────────────────────────────────────────

/// Emery's explanation of a failure in `session` is on screen (open) or gone.
#[tauri::command]
fn fix_offer(fixes: State<fix::Fixes>, session: String, open: bool) {
    fixes.set_offer(&session, open);
}

/// Fix it was clicked: "sent" if a held stop took it, "queued" otherwise.
#[tauri::command]
fn fix_send(fixes: State<fix::Fixes>, session: String, text: String) -> String {
    fixes.send(&session, &text).to_string()
}

// ── Telegram ──────────────────────────────────────────────────────────────────

#[tauri::command]
async fn telegram_find_chat(app: AppHandle) -> Result<telegram::FoundChat, String> {
    telegram::find_chat(&app).await
}

#[tauri::command]
async fn telegram_test(app: AppHandle, text: String) -> Result<(), String> {
    telegram::test(&app, text).await
}

/// An alert from the island, already in the user's language.
#[tauri::command]
fn telegram_notify(app: AppHandle, text: String) {
    telegram::notify(&app, text);
}

/// Sends text to your Telegram chat (answers, "send to my phone").
#[tauri::command]
async fn telegram_reply(app: AppHandle, text: String) -> Result<(), String> {
    telegram::reply(&app, &text).await
}

/// A question asked from the phone, answered with its own conversation so the
/// chat on the PC is left alone.
#[tauri::command]
async fn telegram_ask(
    shared: State<'_, Shared>,
    chats: State<'_, PhoneChats>,
    query: String,
    reset: bool,
) -> Result<String, String> {
    if reset {
        chats.claude.reset();
        chats.gemini.reset();
        chats.openai.reset();
    }
    if query.trim().is_empty() {
        return Ok(String::new());
    }
    let (provider, model, gemini_model, openai_model) = {
        let s = shared.settings.lock().unwrap();
        (s.chat_provider.clone(), s.model.clone(), s.gemini_model.clone(), s.openai_model.clone())
    };
    let reply = if provider == "anthropic" {
        claude::send(&chats.claude, &model, query, None).await
    } else if provider == "openai" {
        openai::send(&chats.openai, &openai_model, query, None).await
    } else {
        gemini::send(&chats.gemini, &gemini_model, query, None).await
    }?;
    Ok(groq::strip_marker(&reply.text))
}

/// The conversation held with you over Telegram.
#[derive(Default)]
pub struct PhoneChats {
    claude: Chat,
    gemini: gemini::GeminiChat,
    openai: openai::OpenAiChat,
}

/// The approval card is up: offer Allow / Deny on the phone too.
#[tauri::command]
fn telegram_approval(app: AppHandle, request_id: String, text: String) {
    telegram::approval(&app, request_id, text);
}

// ── Voice to action ───────────────────────────────────────────────────────────

/// A recording (WAV, base64) → what was said and what to do.
#[tauri::command]
async fn voice_parse(
    shared: State<'_, Shared>,
    audio: String,
    now: String,
    language: String,
) -> Result<voice::Parsed, String> {
    let (model, contacts) = {
        let s = shared.settings.lock().unwrap();
        (s.gemini_model.clone(), s.contacts.clone())
    };
    voice::parse(&model, audio, now, language, &contacts).await
}

/// "Shorter" / "More polite" on a draft.
#[tauri::command]
async fn voice_rewrite(shared: State<'_, Shared>, text: String, how: String) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    voice::rewrite(&model, &text, &how).await
}

/// Dictation: recording → clean text, typed where the cursor is. Returns the text.
#[tauri::command]
async fn dictate(shared: State<'_, Shared>, audio: String, language: Option<String>) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    let language = language.filter(|l| !l.trim().is_empty()).unwrap_or_else(|| "English".into());
    let text = voice::dictate(&model, audio, &language).await?;
    let pasted = text.clone();
    tauri::async_runtime::spawn_blocking(move || voice::paste(&pasted))
        .await
        .map_err(|e| e.to_string())??;
    Ok(text)
}

// ── WhatsApp messages ─────────────────────────────────────────────────────────

/// Whether Windows lets Emery read notifications; `request` asks for it.
#[tauri::command]
async fn messages_access(request: bool) -> String {
    let status = tauri::async_runtime::spawn_blocking(move || messages::access(request))
        .await
        .unwrap_or_else(|_| "unsupported".into());
    // Windows only asks some apps itself: open the page where it's switched on.
    if request && status != "allowed" && status != "unsupported" {
        platform::open_url("ms-settings:privacy-notifications");
    }
    status
}

/// Answers a WhatsApp message: from typed words (`instruction`) or a recording (`audio`).
#[tauri::command]
async fn message_reply(
    app: AppHandle,
    from: String,
    incoming: String,
    instruction: Option<String>,
    audio: Option<String>,
) -> Result<messages::ReplyResult, String> {
    messages::reply(&app, &from, &incoming, instruction, audio).await
}

// ── Safety net: danger meter, secret guard, undo ─────────────────────────────

/// The danger meter for one agent step.
#[tauri::command]
fn risk_of(tool: String, input: serde_json::Value, cwd: String) -> guard::RiskInfo {
    let field = |k: &str| input.get(k).and_then(serde_json::Value::as_str).map(str::to_string);
    let file = field("file_path").or_else(|| field("path"));
    guard::risk_of(&tool, field("command").as_deref(), file.as_deref(), &cwd)
}

/// "Allow once" on a paused command: the agent's next try goes through.
#[tauri::command]
fn guard_allow_once(command: String) {
    guard::allow_once(&command);
}

/// Undo (or Redo): put the project back as it was at that snapshot.
#[tauri::command]
async fn snapshot_restore(cwd: String, id: String) -> Result<snapshots::Restored, String> {
    tauri::async_runtime::spawn_blocking(move || snapshots::restore(&cwd, &id))
        .await
        .map_err(|e| e.to_string())?
}

// ── Everyday helpers ──────────────────────────────────────────────────────────

/// The window in front right now (focus guardian).
#[tauri::command]
fn active_window() -> focus::ActiveWindow {
    focus::active_window()
}

/// "Explain this letter" / "is this a scam?" about a file (Telegram photos).
#[tauri::command]
async fn assist_file(
    shared: State<'_, Shared>,
    path: String,
    task: String,
    note: String,
    reader: String,
) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    assist::about_file(&model, &path, &task, &note, &reader).await
}

/// Ten study questions from course notes.
#[tauri::command]
async fn study_make(shared: State<'_, Shared>, path: String, reader: String) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    assist::study_cards(&model, &path, &reader).await
}

// ── Project Builder ───────────────────────────────────────────────────────────

/// One round of the builder conversation (with photos); Emery's JSON reply.
#[tauri::command]
async fn builder_ask(
    shared: State<'_, Shared>,
    turns: Vec<builder::Turn>,
    mode: String,
    plan: String,
    reader: String,
) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    builder::ask(&model, turns, &mode, &plan, &reader).await
}

#[tauri::command]
async fn builder_preview(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || builder::preview(&path)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
fn builder_save(title: String, code: String, plan: String, svg: String) -> Result<builder::Saved, String> {
    builder::save(&title, &code, &plan, &svg)
}

/// Saves the project plus a BenchTwin file, and opens BenchTwin.
#[tauri::command]
fn builder_sim(title: String, code: String, plan: String, svg: String, sim: String) -> Result<builder::SimSaved, String> {
    builder::save_sim(&title, &code, &plan, &svg, &sim)
}

#[tauri::command]
fn builder_open(path: String, folder: bool) -> Result<(), String> {
    builder::open(&path, folder)
}

#[tauri::command]
fn open_builder_window(app: AppHandle) {
    show_page_window(&app, "builder");
}

#[tauri::command]
fn open_lab_window(app: AppHandle) {
    show_lab_window(&app);
}

/// The microcontroller boards plugged in right now.
#[tauri::command]
async fn boards_list() -> Vec<boards::Board> {
    tauri::async_runtime::spawn_blocking(boards::list).await.unwrap_or_default()
}

/// "Explain this project": the folder's tree and key files, for the chat.
#[tauri::command]
async fn project_overview(cwd: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || project::overview(&cwd))
        .await
        .map_err(|e| e.to_string())?
}

/// The Windows folder dialog; None when cancelled.
#[tauri::command]
async fn pick_folder() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(files::pick_folder).await.map_err(|e| e.to_string())?
}

/// The error journal and quiz scores (journal.json).
#[tauri::command]
fn journal_read() -> String {
    journal::read()
}

#[tauri::command]
fn journal_write(app: AppHandle, text: String) -> Result<(), String> {
    journal::write(&app, &text)
}

/// Past chats and agent work (memory.json).
#[tauri::command]
fn memory_read() -> String {
    memory::read()
}

#[tauri::command]
async fn memory_write(text: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || memory::write(&text)).await.map_err(|e| e.to_string())?
}

/// Settings → "Forget everything" (two clicks).
#[tauri::command]
fn memory_clear(app: AppHandle) -> Result<(), String> {
    memory::clear()?;
    let _ = app.emit("memory-cleared", ());
    Ok(())
}

/// A note or document: saved on this PC, then sent where the user chose.
#[tauri::command]
async fn docs_save(shared: State<'_, Shared>, title: String, text: String, date: String) -> Result<docs::Saved, String> {
    let target = shared.settings.lock().unwrap().notes_target.clone();
    docs::save(&target, &title, &text, &date).await
}

/// "Open my notes".
#[tauri::command]
fn docs_open_notes(shared: State<Shared>) {
    let target = shared.settings.lock().unwrap().notes_target.clone();
    docs::open_notes(&target);
}

/// The Emery Notes folder on this PC.
#[tauri::command]
fn docs_reveal() {
    docs::reveal_notes();
}

/// Three questions on what the agent just built, at the student's level.
#[tauri::command]
async fn quiz_make(shared: State<'_, Shared>, material: String, reader: String) -> Result<String, String> {
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    voice::quiz(&model, &material, &reader).await
}

/// Phone Builder: a message with buttons in your Telegram chat.
#[tauri::command]
async fn telegram_buttons(app: AppHandle, text: String, rows: Vec<Vec<telegram::Button>>) -> Result<(), String> {
    telegram::send_buttons(&app, &text, rows).await
}

/// Phone Builder: the wiring picture (PNG bytes) in your Telegram chat.
#[tauri::command]
async fn telegram_photo(app: AppHandle, png: Vec<u8>, caption: String) -> Result<(), String> {
    telegram::send_file(&app, "sendPhoto", "photo", "wiring.png", "image/png", png, &caption).await
}

/// Phone Builder: a text file (the Arduino sketch, a simulator file) in your Telegram chat.
#[tauri::command]
async fn telegram_document(app: AppHandle, name: String, text: String, caption: String) -> Result<(), String> {
    telegram::send_file(&app, "sendDocument", "document", &name, "text/plain", text.into_bytes(), &caption).await
}

/// Phone Builder: a native Telegram quiz question.
#[tauri::command]
async fn telegram_quiz(app: AppHandle, question: String, options: Vec<String>, correct: usize, explanation: String) -> Result<(), String> {
    telegram::send_quiz(&app, &question, options, correct, &explanation).await
}

/// A small JSON job for the island (project notebook, "Your turn" exercises):
/// the fast model first, the backup AI when Gemini's free limit is used up.
#[tauri::command]
async fn ai_json(shared: State<'_, Shared>, prompt: String) -> Result<String, String> {
    if prompt.len() > 60_000 {
        return Err("Too much to send.".into());
    }
    let model = shared.settings.lock().unwrap().gemini_model.clone();
    let body = serde_json::json!({
        "contents": [{ "role": "user", "parts": [{ "text": prompt }] }],
        "generationConfig": { "responseMimeType": "application/json", "temperature": 0.3 },
    });
    voice::generate_fast(&model, &body).await
}

/// Whether the free backup AI (Groq) is set up.
#[tauri::command]
fn backup_ai_ready() -> bool {
    groq::available()
}

/// The agent's last changes as a diff, for "What just happened?".
#[tauri::command]
async fn snapshot_patch(cwd: String, id: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || snapshots::patch(&cwd, &id, 12_000))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn snapshot_list() -> Vec<snapshots::Snapshot> {
    tauri::async_runtime::spawn_blocking(|| snapshots::list(12)).await.unwrap_or_default()
}

// ── Email ─────────────────────────────────────────────────────────────────────

/// Sends the email on the preview card. Only ever called by its Send button.
#[tauri::command]
async fn email_send(
    shared: State<'_, Shared>,
    to: String,
    subject: String,
    body: String,
) -> Result<(), String> {
    let (from, host) = {
        let s = shared.settings.lock().unwrap();
        (s.email_from.clone(), s.smtp_host.clone())
    };
    let result = tauri::async_runtime::spawn_blocking(move || mail::send(&from, &host, &to, &subject, &body))
        .await
        .map_err(|e| e.to_string())?;
    log::line(if result.is_ok() { "email sent" } else { "email not sent" });
    result
}

/// True when Emery can send email itself (address, server and app password set).
#[tauri::command]
fn email_ready(shared: State<Shared>) -> bool {
    let s = shared.settings.lock().unwrap();
    !s.email_from.trim().is_empty()
        && mail::host_for(&s.email_from, &s.smtp_host).is_some()
        && secrets::present(mail::PASSWORD_KEY)
}

// ── Reminders ─────────────────────────────────────────────────────────────────

#[tauri::command]
fn reminder_add(text: String, at_ms: u64) -> Result<reminders::Reminder, String> {
    reminders::add(&text, at_ms)
}

#[tauri::command]
fn reminder_list() -> Vec<reminders::Reminder> {
    reminders::list()
}

#[tauri::command]
fn reminder_remove(id: u64) {
    reminders::remove(id);
}

/// Runs a parsed action. Drafts only: nothing is sent for you.
#[tauri::command]
async fn voice_run(
    action: String,
    args: serde_json::Value,
    date: String,
    time: String,
) -> Result<voice::ActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || voice::run(&action, &args, &date, &time))
        .await
        .map_err(|e| e.to_string())?
}

/// Opens (or shows in its folder) a file that a voice search found.
#[tauri::command]
fn voice_open_file(path: String, reveal: bool) -> Result<(), String> {
    voice::open_file(&path, reveal)
}

// ── Shortcut ──────────────────────────────────────────────────────────────────

/// Called by the settings window before it saves a new shortcut, so a shortcut
/// that cannot be registered is reported instead of silently doing nothing.
#[tauri::command]
fn set_shortcut(
    app: AppHandle,
    shared: State<Shared>,
    main: String,
    voice: String,
    dictate: String,
) -> Result<(), String> {
    let old = {
        let s = shared.settings.lock().unwrap();
        [s.shortcut.clone(), s.voice_shortcut.clone(), s.dictate_shortcut.clone()]
    };
    shortcut::apply(&app, [&main, &voice, &dictate], [&old[0], &old[1], &old[2]])
}

#[tauri::command]
fn approval_decision(app: AppHandle, request_id: String, decision: String) {
    pipe::answer(&app, &request_id, &decision);
}

/// The island has the card on screen, so the long wait for a human may begin.
/// Until this arrives the relay only waits a few hundred milliseconds, which is
/// what stops a paused or unresponsive island from freezing Claude Code.
#[tauri::command]
fn approval_ack(app: AppHandle, request_id: String) {
    pipe::acknowledge(&app, &request_id);
}

/// Nobody can act on this request — the island is paused, or another card is
/// already up. Claude Code falls back to asking in the terminal immediately.
#[tauri::command]
fn approval_decline(app: AppHandle, request_id: String) {
    pipe::decline(&app, &request_id);
}

// ── Chat, files and secrets ───────────────────────────────────────────────────

/// One chat turn. The API key and any file bytes stay on the Rust side.
#[tauri::command]
async fn chat_send(
    shared: State<'_, Shared>,
    chat: State<'_, Chat>,
    gemini_chat: State<'_, gemini::GeminiChat>,
    openai_chat: State<'_, openai::OpenAiChat>,
    query: String,
    context: Option<ChatContext>,
) -> Result<ChatReply, String> {
    let (provider, model, gemini_model, openai_model) = {
        let s = shared.settings.lock().unwrap();
        (s.chat_provider.clone(), s.model.clone(), s.gemini_model.clone(), s.openai_model.clone())
    };
    if provider == "anthropic" {
        claude::send(&chat, &model, query, context).await
    } else if provider == "openai" {
        openai::send(&openai_chat, &openai_model, query, context).await
    } else {
        gemini::send(&gemini_chat, &gemini_model, query, context).await
    }
}

#[tauri::command]
fn chat_reset(chat: State<Chat>, gemini_chat: State<gemini::GeminiChat>, openai_chat: State<openai::OpenAiChat>) {
    chat.reset();
    gemini_chat.reset();
    openai_chat.reset();
}

/// "Look at my screen": captures the active window into the inbox.
#[tauri::command]
async fn look_at_screen() -> Result<DroppedFile, String> {
    tauri::async_runtime::spawn_blocking(screen::look)
        .await
        .map_err(|e| e.to_string())?
}

/// Copies a dropped file into the inbox and reports its name back.
#[tauri::command]
fn ingest_file(path: String) -> Result<DroppedFile, String> {
    let result = files::ingest(&path);
    match &result {
        Ok(f) => log::line(format!("ingest ok {} ({} bytes)", f.name, f.size)),
        Err(e) => log::line(format!("ingest failed: {e}")),
    }
    result
}

/// "Choose a file" in the drop area: the Windows open dialog.
#[tauri::command]
async fn pick_file() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(files::pick).await.map_err(|e| e.to_string())?
}

/// The island may only ask whether a key exists — never read it.
#[tauri::command]
fn secret_present(key: String) -> bool {
    secrets::present(&key)
}

#[tauri::command]
fn secret_set(key: String, value: String) -> Result<(), String> {
    secrets::set(&key, &value)
}

#[tauri::command]
fn secret_clear(key: String) -> Result<(), String> {
    secrets::clear(&key)
}

/// Opens the configured n8n instance — the URL lives in the Credential Manager.
#[tauri::command]
fn open_n8n() {
    if let Some(url) = secrets::get("n8n-url") {
        open_url(url);
    }
}

/// Refresh buttons in the integration cards.
#[tauri::command]
async fn refresh_integration(app: AppHandle, id: String) {
    integrations::poll_once(app, &id).await;
}

/// Lets the island write to the same log as the Rust side.
#[tauri::command]
fn log_line(message: String) {
    log::line(format!("ui  {message}"));
}

// ── Settings window ───────────────────────────────────────────────────────────

/// WebView2 allows exactly one browser environment per app, and its options are
/// fixed by whichever webview is created first. Every window must therefore ask
/// for the *same* arguments as the island (see `additionalBrowserArgs` in
/// tauri.conf.json) — a mismatch makes the second window come up blank, with no
/// error anywhere.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// In a dev build the pages are served by Vite, so the second window needs the
/// absolute dev URL; a bundled build resolves it inside the app bundle.
fn page_url(app: &AppHandle, page: &str) -> WebviewUrl {
    #[cfg(dev)]
    if let Some(mut base) = app.config().build.dev_url.clone() {
        base.set_path(&format!("/{page}"));
        return WebviewUrl::External(base);
    }
    let _ = app;
    WebviewUrl::App(page.into())
}

/// The settings and builder windows are created hidden at launch and only ever
/// shown and hidden afterwards. A WebView2 window created later — on the main
/// thread or not — silently comes up blank in this app, so the windows that
/// work are the ones that exist before the island's webview does.
fn create_page_window(app: &AppHandle, label: &str, page: &str, title: &str, size: (f64, f64)) {
    let url = page_url(app, page);
    match WebviewWindowBuilder::new(app, label, url)
        .additional_browser_args(BROWSER_ARGS)
        .title(title)
        .inner_size(size.0, size.1)
        .min_inner_size(460.0, 480.0)
        .resizable(true)
        .visible(false)
        .center()
        .build()
    {
        Ok(win) => {
            // Closing it must only hide it, or it could never be reopened.
            let hidden = win.clone();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = hidden.hide();
                }
            });
        }
        Err(err) => log::line(format!("{label} window failed: {err}")),
    }
}

fn show_page_window(app: &AppHandle, label: &str) {
    let Some(win) = app.get_webview_window(label) else {
        log::line(format!("{label} window missing"));
        return;
    };
    let _ = win.unminimize();
    let _ = win.show();
    let _ = win.set_focus();
}

pub fn show_settings_window(app: &AppHandle) {
    show_page_window(app, "settings");
}

pub fn show_builder_window(app: &AppHandle) {
    show_page_window(app, "builder");
}

/// Emery Lab opens big: the 3D bench needs the room.
pub fn show_lab_window(app: &AppHandle) {
    show_page_window(app, "lab");
    if let Some(win) = app.get_webview_window("lab") {
        let _ = win.maximize();
    }
    // The page builds its 3D scene only now, not when Emery starts.
    let _ = app.emit_to("lab", "lab-open", ());
}

#[tauri::command]
fn open_settings_window(app: AppHandle) {
    show_settings_window(&app);
}

/// Development builds only: forget the built-in browser's cached copies of the
/// page files. While `npm run tauri dev` runs, files change under it (git pull,
/// Vite re-bundling) and a stale cached copy made the island fail to load, which
/// leaves an invisible window. Release builds ship fixed files and keep the cache.
#[cfg(all(debug_assertions, windows))]
fn clear_dev_page_cache() {
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let base = std::path::Path::new(&local).join("io.github.ludomaeciel.emery").join("EBWebView").join("Default");
        for dir in ["Cache", "Code Cache"] {
            // Errors (in use, missing) are fine: it is only a cache.
            let _ = std::fs::remove_dir_all(base.join(dir));
        }
    }
}

pub fn run() {
    #[cfg(all(debug_assertions, windows))]
    clear_dev_page_cache();
    platform::prepare_environment();
    let loaded = settings::load();
    let gate = Arc::new(PollGate::new());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // Runs in the Emery that was already open: a second start hands over
            // to it and quits. Logged, because a stuck first Emery otherwise
            // looks like "it starts but never shows".
            log::line("another start handed over to this Emery (only one runs at a time)".to_string());
            let _ = app.emit_to(island::WINDOW_LABEL, "tray", "open".to_string());
        }))
        .on_page_load(|webview, payload| {
            let event = match payload.event() {
                tauri::webview::PageLoadEvent::Started => "loading",
                tauri::webview::PageLoadEvent::Finished => "loaded",
            };
            log::line(format!("page {event}: {} ({})", webview.label(), payload.url()));
        })
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(shortcut::plugin())
        .manage(Shared {
            settings: Mutex::new(loaded.clone()),
            gate: gate.clone(),
        })
        .manage(Pending::default())
        .manage(Chat::default())
        .manage(gemini::GeminiChat::default())
        .manage(openai::OpenAiChat::default())
        .manage(fix::Fixes::default())
        .manage(PhoneChats::default())
        .manage(class::ClassHub::default())
        .invoke_handler(tauri::generate_handler![
            log_ui,
            class::class_get,
            class::class_create,
            class::class_delete,
            class::class_decide,
            class::class_open,
            class::class_quiz_save,
            class::class_quiz_delete,
            class::class_assign,
            lab::lab_list,
            lab::lab_save,
            lab::lab_load,
            lab::lab_delete,
            lab::lab_save_image,
            lab::lab_export,
            lab::lab_save_text,
            labc::lab_compiler_status,
            labc::lab_compiler_install,
            labc::lab_compile,
            boot,
            save_settings,
            set_collapsed,
            set_island_rect,
            focus_window,
            reposition,
            open_url,
            open_in_vscode,
            quit_app,
            hooks_status,
            hooks_preview,
            hooks_apply,
            approval_decision,
            approval_ack,
            approval_decline,
            log_line,
            chat_send,
            chat_reset,
            ingest_file,
            pick_file,
            look_at_screen,
            fix_offer,
            fix_send,
            set_shortcut,
            telegram_find_chat,
            telegram_test,
            telegram_notify,
            telegram_approval,
            telegram_reply,
            telegram_ask,
            voice_parse,
            voice_run,
            voice_open_file,
            voice_rewrite,
            dictate,
            email_send,
            risk_of,
            guard_allow_once,
            snapshot_restore,
            snapshot_list,
            snapshot_patch,
            journal_read,
            project_overview,
            boards_list,
            active_window,
            assist_file,
            study_make,
            builder_ask,
            builder_save,
            builder_preview,
            builder_open,
            builder_sim,
            open_builder_window,
            open_lab_window,
            pick_folder,
            journal_write,
            memory_read,
            memory_write,
            memory_clear,
            docs_save,
            docs_open_notes,
            docs_reveal,
            quiz_make,
            ai_json,
            telegram_buttons,
            telegram_photo,
            telegram_document,
            telegram_quiz,
            backup_ai_ready,
            messages_access,
            message_reply,
            email_ready,
            reminder_add,
            reminder_list,
            reminder_remove,
            gemini_hooks_status,
            gemini_hooks_preview,
            gemini_hooks_apply,
            agent_hooks_status,
            agent_hooks_preview,
            agent_hooks_apply,
            gemini_cli_key_present,
            gemini_cli_key_set,
            gemini_cli_key_clear,
            secret_present,
            secret_set,
            secret_clear,
            refresh_integration,
            open_n8n,
            open_settings_window,
            set_paused,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            tray::build(&handle)?;
            // Before the island: see create_page_window.
            create_page_window(&handle, "settings", "settings.html", "Settings — Emery", (560.0, 680.0));
            create_page_window(&handle, "builder", "builder.html", "Project Builder — Emery", (980.0, 760.0));
            create_page_window(&handle, "lab", "lab.html", "Emery Lab", (1440.0, 900.0));

            if let Some(win) = island::window(&handle) {
                platform::make_non_activating(&win);
                island::apply_geometry(&handle, &loaded.screen, false);
                let _ = win.show();
            }
            gate.collapsed.store(false, Ordering::Relaxed);
            // Nothing drawn yet, so nothing takes the mouse until the page
            // reports the island's shape.
            if !platform::CURSOR_POLL {
                island::refresh_click_through(&handle, &gate);
            }
            gate.set_active(true);
            island::spawn_cursor_poll(handle.clone(), gate.clone());

            log::line(format!("--- Emery {} started ---", env!("CARGO_PKG_VERSION")));
            hooks::ensure_hook_exe(&handle);
            pipe::start(handle.clone());
            integrations::start(handle.clone());
            telegram::start(handle.clone());
            reminders::start(handle.clone());
            messages::start(handle.clone());
            boards::start(handle.clone());
            shortcut::apply_at_launch(
                &handle,
                [&loaded.shortcut, &loaded.voice_shortcut, &loaded.dictate_shortcut],
            );
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Emery");
}
