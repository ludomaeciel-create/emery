// "Fix it" — sends Emery's fix for a failed step back into the agent.
//
// Neither Claude Code nor Gemini CLI can be typed into from outside, but both
// let a hook hand text back to the agent:
//   * when the agent stops (Claude Code `Stop`, Gemini `AfterAgent`) a hook can
//     refuse the stop and give a reason, which the agent reads as its next task;
//   * when the user sends a prompt (`UserPromptSubmit`, `BeforeAgent`) a hook can
//     add context to it.
//
// So a fix is delivered the next time the session stops or the user writes to
// it. While Emery's explanation of a failure is on screen (an "offer" is open
// for that session) a Stop is held for up to OFFER_WAIT so a click on Fix it can
// still reach it; closing the explanation releases the stop at once.
//
// Never blocking the agent still holds: no offer and no queued fix means the
// relay is answered immediately, and a held stop always ends after OFFER_WAIT.

use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use std::time::Duration;

use tokio::sync::oneshot;

use crate::log;

/// How long a stop may wait for a click while the explanation is on screen.
/// emery-hook allows 55 s and the hook entries 60 s, so this always wins.
pub const OFFER_WAIT: Duration = Duration::from_secs(45);
/// A fix longer than this is cut: it is an instruction, not a document.
const MAX_FIX: usize = 4_000;

#[derive(Default)]
struct Inner {
    /// Sessions whose failure explanation is on screen right now.
    offers: HashSet<String>,
    /// Fixes waiting for the session's next stop or prompt.
    queued: HashMap<String, String>,
    /// Stops being held for a click.
    waiting: HashMap<String, oneshot::Sender<Option<String>>>,
}

#[derive(Default)]
pub struct Fixes(Mutex<Inner>);

impl Fixes {
    /// The explanation for `session` opened (true) or closed (false).
    pub fn set_offer(&self, session: &str, open: bool) {
        if session.is_empty() {
            return;
        }
        let mut inner = self.0.lock().unwrap();
        if open {
            inner.offers.insert(session.to_string());
        } else {
            inner.offers.remove(session);
            if let Some(tx) = inner.waiting.remove(session) {
                let _ = tx.send(None);
            }
        }
    }

    /// Fix it was clicked. Returns "sent" when a held stop took it right away,
    /// "queued" when it waits for the next stop or prompt.
    pub fn send(&self, session: &str, text: &str) -> &'static str {
        let text: String = text.chars().take(MAX_FIX).collect();
        let mut inner = self.0.lock().unwrap();
        inner.offers.remove(session);
        if let Some(tx) = inner.waiting.remove(session) {
            if tx.send(Some(text.clone())).is_ok() {
                log::line(format!("fix sent to held stop session={session}"));
                return "sent";
            }
        }
        log::line(format!("fix queued session={session}"));
        inner.queued.insert(session.to_string(), text);
        "queued"
    }

    /// What to answer a Stop or UserPromptSubmit relay for `session`.
    pub async fn answer(&self, session: &str, is_stop: bool) -> Option<String> {
        if session.is_empty() {
            return None;
        }
        let rx = {
            let mut inner = self.0.lock().unwrap();
            if let Some(text) = inner.queued.remove(session) {
                inner.offers.remove(session);
                return Some(text);
            }
            if !is_stop || !inner.offers.contains(session) {
                return None;
            }
            let (tx, rx) = oneshot::channel();
            // A newer stop replaces an older one; the older is released.
            if let Some(old) = inner.waiting.insert(session.to_string(), tx) {
                let _ = old.send(None);
            }
            rx
        };
        log::line(format!("stop held for a fix session={session}"));
        let result = match tokio::time::timeout(OFFER_WAIT, rx).await {
            Ok(Ok(fix)) => fix,
            _ => None,
        };
        let mut inner = self.0.lock().unwrap();
        // Only our own entry: its receiver is gone now. A newer stop's is not.
        if inner.waiting.get(session).map(|tx| tx.is_closed()).unwrap_or(false) {
            inner.waiting.remove(session);
        }
        if result.is_none() {
            // Nobody clicked in time: the offer stays visible, and a later click
            // is queued for the next stop or prompt.
            log::line(format!("stop released session={session}"));
        }
        result
    }
}
