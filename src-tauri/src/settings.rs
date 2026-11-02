// Preferences, stored as plain JSON in settings.json under platform::config_dir().
// No secret ever lands here — API keys live in the OS keychain (see secrets.rs).

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub sound_enabled: bool,
    pub sound_volume: f64,
    /// Lofi music while an agent works.
    #[serde(default = "default_true")]
    pub lofi_enabled: bool,
    pub auto_close_interval: f64,
    pub absence_interval: f64,
    pub active_integrations: Vec<String>,
    /// "primary" = the main display, "cursor" = whichever display the mouse is on.
    pub screen: String,
    pub autostart: bool,
    pub hooks_installed: bool,
    /// Claude model used by the chat. Changeable in the settings window.
    /// Defaulted explicitly so a settings.json written by an older build still loads.
    #[serde(default = "default_model")]
    pub model: String,
    /// Chat provider: "gemini" (free, default) or "anthropic".
    #[serde(default = "default_provider")]
    pub chat_provider: String,
    /// Gemini model used when the provider is "gemini".
    #[serde(default = "default_gemini_model")]
    pub gemini_model: String,
    /// OpenAI model used when the provider is "openai".
    #[serde(default = "default_openai_model")]
    pub openai_model: String,
    /// Global shortcut that opens Emery ("" = off).
    #[serde(default = "default_shortcut")]
    pub shortcut: String,
    /// Global shortcut that opens Emery listening ("" = off).
    #[serde(default = "default_voice_shortcut")]
    pub voice_shortcut: String,
    /// "auto" follows Windows; otherwise en, fr, es, pt or ar.
    #[serde(default = "default_language")]
    pub language: String,
    /// Emery's colourway (coral, ocean, lilac, mint, sunset, grape, honey, midnight).
    #[serde(default = "default_palette")]
    pub palette: String,
    /// Wardrobe piece, "none", or "auto" (follows the seasons).
    #[serde(default = "default_outfit")]
    pub outfit: String,
    /// Telegram alerts on the phone (the bot token is in the Credential Manager).
    #[serde(default)]
    pub telegram_enabled: bool,
    /// The one chat Emery writes to and listens to.
    #[serde(default)]
    pub telegram_chat_id: String,
    /// Allow / Deny buttons on the phone for permission requests.
    #[serde(default = "default_true")]
    pub telegram_approvals: bool,
    /// Only send while nobody is using the PC.
    #[serde(default = "default_true")]
    pub telegram_only_away: bool,
    /// Global shortcut for dictation: speak, and the text is typed where you are ("" = off).
    #[serde(default = "default_dictate_shortcut")]
    pub dictate_shortcut: String,
    /// People Emery can write to or call by name ("mum", "Ana").
    #[serde(default)]
    pub contacts: Vec<Contact>,
    /// The address Emery sends email from (its app password is in the Credential Manager).
    #[serde(default)]
    pub email_from: String,
    /// SMTP server; empty = worked out from the address (Gmail, Yahoo, iCloud).
    #[serde(default)]
    pub smtp_host: String,
    /// Coding alerts on Telegram ("alerts off" from the phone turns them off).
    #[serde(default = "default_true")]
    pub telegram_alerts: bool,
    /// Read WhatsApp for Windows' notifications (needs Windows' permission).
    #[serde(default)]
    pub watch_whatsapp: bool,
    /// Show a new WhatsApp message on the island.
    #[serde(default = "default_true")]
    pub messages_on_screen: bool,
    /// Send it to Telegram when you're away from the PC.
    #[serde(default = "default_true")]
    pub messages_to_telegram: bool,
    /// Press Enter in WhatsApp after writing a reply (off: you send it yourself).
    #[serde(default)]
    pub send_right_away: bool,
    /// Pause an agent's red (dangerous) commands and ask first.
    #[serde(default = "default_true")]
    pub guard_danger: bool,
    /// Check commits and pushes for API keys and passwords.
    #[serde(default = "default_true")]
    pub guard_secrets: bool,
    /// Snapshot the project before each request to an agent (Undo).
    #[serde(default = "default_true")]
    pub undo_snapshots: bool,
    /// Who explanations are written for: "beginner", "student" or "pro".
    #[serde(default = "default_level")]
    pub learner_level: String,
    /// Gentle tips when a request to an agent is too vague.
    #[serde(default = "default_true")]
    pub prompt_tips: bool,
    /// Notice microcontroller boards being plugged in (Arduino, ESP32, Pico…).
    #[serde(default = "default_true")]
    pub arduino_helper: bool,
    /// Red flags on incoming messages (links, money, codes, urgency).
    #[serde(default = "default_true")]
    pub scam_guard: bool,
    /// "Mum wrote 3 h ago and it's still unread" and promise reminders (opt-in).
    #[serde(default)]
    pub forget_nudges: bool,
    /// Spaced-repetition questions when they are due.
    #[serde(default = "default_true")]
    pub study_reminders: bool,
    /// Where notes and documents go: "google", "notion" or "pc" (a Word file).
    #[serde(default = "default_notes_target")]
    pub notes_target: String,
    /// Keep chats and agent work for 3 months, and let Emery use them.
    #[serde(default = "default_true")]
    pub memory: bool,
}

fn default_notes_target() -> String {
    "google".into()
}

fn default_level() -> String {
    "beginner".into()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Contact {
    pub name: String,
    /// Other names for the same person, comma separated ("mum, maman, mom").
    pub aliases: String,
    /// With the country code, e.g. +33 6 12 34 56 78.
    pub phone: String,
    pub email: String,
    /// Gets through a focus session.
    pub important: bool,
}

fn default_dictate_shortcut() -> String {
    crate::shortcut::DEFAULT_DICTATE.into()
}

fn default_shortcut() -> String {
    crate::shortcut::DEFAULT.into()
}

fn default_voice_shortcut() -> String {
    crate::shortcut::DEFAULT_VOICE.into()
}

fn default_palette() -> String {
    "coral".into()
}

fn default_outfit() -> String {
    "none".into()
}

fn default_language() -> String {
    "auto".into()
}

fn default_provider() -> String {
    "gemini".into()
}

fn default_gemini_model() -> String {
    crate::gemini::DEFAULT_MODEL.to_string()
}

fn default_openai_model() -> String {
    crate::openai::DEFAULT_MODEL.to_string()
}

fn default_true() -> bool {
    true
}

fn default_model() -> String {
    crate::claude::DEFAULT_MODEL.to_string()
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            sound_enabled: true,
            sound_volume: 0.12,
            lofi_enabled: true,
            auto_close_interval: 15.0,
            absence_interval: 180.0,
            active_integrations: vec![
                "integration_resend".into(),
                "integration_n8n".into(),
                "integration_vercel".into(),
                "integration_github".into(),
            ],
            screen: "primary".into(),
            autostart: false,
            hooks_installed: false,
            model: default_model(),
            chat_provider: default_provider(),
            gemini_model: default_gemini_model(),
            openai_model: default_openai_model(),
            shortcut: default_shortcut(),
            voice_shortcut: default_voice_shortcut(),
            language: default_language(),
            palette: default_palette(),
            outfit: default_outfit(),
            telegram_enabled: false,
            telegram_chat_id: String::new(),
            telegram_approvals: true,
            telegram_only_away: true,
            dictate_shortcut: default_dictate_shortcut(),
            contacts: Vec::new(),
            email_from: String::new(),
            smtp_host: String::new(),
            telegram_alerts: true,
            watch_whatsapp: false,
            messages_on_screen: true,
            messages_to_telegram: true,
            send_right_away: false,
            guard_danger: true,
            guard_secrets: true,
            undo_snapshots: true,
            learner_level: default_level(),
            prompt_tips: true,
            arduino_helper: true,
            scam_guard: true,
            forget_nudges: false,
            study_reminders: true,
            notes_target: default_notes_target(),
            memory: true,
        }
    }
}

pub use crate::platform::{config_dir, local_dir};

pub fn hook_exe_path() -> PathBuf {
    local_dir().join("bin").join(crate::platform::HOOK_EXE)
}

fn settings_path() -> PathBuf {
    config_dir().join("settings.json")
}

pub fn load() -> Settings {
    let mut s: Settings = match std::fs::read(settings_path()) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_default(),
        Err(_) => Settings::default(),
    };
    // The old dictation default used Alt, and letting go of Alt opens the menu
    // letters in Notepad and Office (the text then never arrived). Only the
    // untouched old default moves; a shortcut the user picked stays.
    if s.dictate_shortcut.trim().eq_ignore_ascii_case("Ctrl+Alt+D") {
        s.dictate_shortcut = crate::shortcut::DEFAULT_DICTATE.into();
    }
    // The old main default is the Claude desktop app's own shortcut: pressing
    // it opened Claude, not Emery. Only the untouched old default moves.
    if s.shortcut.trim().eq_ignore_ascii_case("Ctrl+Alt+Space") {
        s.shortcut = crate::shortcut::DEFAULT.into();
    }
    s
}

pub fn save(settings: &Settings) -> std::io::Result<()> {
    let dir = config_dir();
    crate::platform::ensure_private_dir(&dir)?;
    let json = serde_json::to_vec_pretty(settings)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    std::fs::write(settings_path(), json)
}
