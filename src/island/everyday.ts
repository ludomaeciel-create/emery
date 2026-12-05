// Emery for everyday life — the helpers that use what only Emery has
// (your screen, your files, Telegram, reminders):
//
//   1. Explain this letter: what it is, what they want, the deadline →
//      a reminder card and a reply draft, on the PC or from a phone photo.
//   2. "Is this a scam?": a check for anything you show or forward.
//   3. Study coach: homework hints (not answers) from your screen, and
//      questions from your notes, asked again just before you'd forget.
//   4. Focus guardian: a focus session notices distractions and tells you
//      when it's break time.

import { Bridge } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type Nudge } from "../core/state";
import { t, lang } from "../core/i18n";
import { forReader } from "../core/level";
import * as journal from "../core/journal";
import { setOutfit } from "../pal/outfits";
import { hasTurn, tryTurn } from "./coach";
import { askFresh, lookNow, setQuickActions, setVoiceExtras, showActionCard, type QuickAction } from "../views/chat";
import type { Island } from "./island";

let island: Island | null = null;

// ── Nudges ────────────────────────────────────────────────────────────────────

/** True when a card would interrupt something that matters more. */
function busy(): boolean {
  return !!State.pendingApproval || State.isPinned || State.paused ||
    (State.mode === "expanded" && (State.view === "prompt" || State.view === "quiz"));
}

/** Shows a nudge unless something more important is on screen. */
export function showNudge(n: Nudge, force = false): boolean {
  if (!island || (!force && busy())) return false;
  State.nudge = n;
  island.alert("nudge");
  Sound.play("peek");
  State.notify();
  return true;
}

const fileOf = () => State.droppedFile;

// ── 1. Explain this letter ────────────────────────────────────────────────────

const LETTER =
  "This is a letter, bill, form, contract or official message I received. Explain it in plain, calm words: " +
  "1) what it is and who it's from, 2) what they want from me (pay, sign, reply, attend, nothing), " +
  "3) the deadline and the amount if any, 4) what happens if I do nothing, 5) my next step. " +
  "If anything looks like a scam, say so first. Keep it short. Then, on the very last line, write exactly: " +
  'EMERY {"deadline": "YYYY-MM-DD or null", "what": "a few words: what to do by the deadline", ' +
  '"reply": "a short polite reply I could send, or empty", "subject": "the letter\'s subject, a few words"}';

interface LetterFacts {
  deadline?: string | null;
  what?: string;
  reply?: string;
  subject?: string;
}

/** Splits the answer into the text to show and the facts on its last line. */
export function splitLetter(text: string): { shown: string; facts: LetterFacts | null } {
  const at = text.lastIndexOf("EMERY");
  if (at < 0) return { shown: text, facts: null };
  const brace = text.indexOf("{", at);
  const end = text.lastIndexOf("}");
  let facts: LetterFacts | null = null;
  if (brace >= 0 && end > brace) {
    try {
      facts = JSON.parse(text.slice(brace, end + 1)) as LetterFacts;
    } catch {
      facts = null;
    }
  }
  return { shown: text.slice(0, at).replace(/[`\s]+$/, "").trim(), facts };
}

/** The day before a deadline at 9:00, or in two hours if that's already past. */
export function reminderTime(deadline: string): string | null {
  const m = deadline.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 9, 0);
  if (Number.isNaN(due.getTime()) || due.getTime() < Date.now() - 86_400_000) return null;
  let at = new Date(due.getTime() - 86_400_000);
  if (at.getTime() < Date.now()) at = new Date(Date.now() + 2 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

export function explainLetter(file = fileOf()) {
  if (!island || !file) return;
  const isl = island;
  void askFresh(`${LETTER}\n${forReader()}`, t("ev.letterShown"), () => isl.alert("prompt"), undefined, (text) => {
    const { shown, facts } = splitLetter(text);
    // The deadline becomes a reminder card, then the reply a draft — both editable, nothing sent.
    const at = facts?.deadline ? reminderTime(facts.deadline) : null;
    if (at) showActionCard("reminder", { text: facts?.what || facts?.subject || t("ev.letterDefault"), at });
    if (facts?.reply?.trim()) {
      showActionCard("email", { subject: facts.subject ? `Re: ${facts.subject}` : "", body: facts.reply });
    }
    return shown;
  }, file);
}

// ── 2. Scam guard ─────────────────────────────────────────────────────────────

const SCAM =
  "I want to know if this is a scam. Look for the real red flags: urgency or threats, requests for money, codes or " +
  "passwords, links whose domain doesn't match the sender, prizes, parcel or bank alerts I didn't expect, poor " +
  "spelling, strange numbers. Start with one line: \"🚩 Very likely a scam\", \"⚠️ Suspicious — be careful\" or " +
  "\"✅ Looks genuine\". Then the reasons in short bullets, and exactly what to do (don't click, block, call the real " +
  "company using the number on its official website…). Never tell me to open the link to check.";

export function scamCheckFile(file = fileOf()) {
  if (!island || !file) return;
  const isl = island;
  void askFresh(`${SCAM}\n${forReader()}`, t("ev.scamShown"), () => isl.alert("prompt"), undefined, undefined, file);
}

// ── 3. Study coach ────────────────────────────────────────────────────────────

let lastStudyNudge = 0;

function startDeckQuiz(deckId: string, idx: number[]) {
  const deck = journal.deckById(deckId);
  if (!deck || !island || idx.length === 0) return;
  State.quiz = {
    project: deck.title,
    questions: idx.map((i) => deck.cards[i]).map((c) => ({ q: c.q, options: c.options, answer: c.answer, why: c.why })),
    index: 0,
    picked: -1,
    score: 0,
    done: false,
    results: [],
    onDone: (results) => journal.gradeCards(deckId, idx, results),
  };
  State.isPinned = true;
  island.alert("quiz");
  Sound.play("question");
  State.notify();
}

/** Course notes (photo, PDF or text) → a deck of questions, first round now. */
export async function studyFromFile(file = fileOf()) {
  if (!island) return;
  let path = file?.path ?? "";
  if (!path) path = (await Bridge.pickFile().catch(() => null)) ?? "";
  if (!path) return;
  State.noteMessage = t("ev.studyWriting");
  State.noteSticky = false;
  State.isPinned = true;
  State.stateOverride = "thinking";
  island.alert("note");
  State.notify();
  try {
    const raw = await Bridge.studyMake(path, forReader());
    const parsed = JSON.parse(raw) as { title?: string; cards?: { q: string; options: string[]; answer: number; why: string }[] };
    const cards = (parsed.cards ?? [])
      .filter((c) => c.q && Array.isArray(c.options) && c.options.length >= 2)
      .map((c) => ({ ...c, answer: Math.min(Math.max(0, Number(c.answer) || 0), c.options.length - 1) }));
    if (cards.length === 0) throw new Error(t("quiz.failed"));
    const deck = journal.addDeck(parsed.title ?? "", cards);
    State.stateOverride = null;
    State.isPinned = false;
    startDeckQuiz(deck.id, deck.cards.map((_, i) => i).slice(0, 5));
  } catch (err) {
    State.stateOverride = null;
    State.isPinned = false;
    State.noteMessage = String(err).replace(/^Error:\s*/, "");
    Sound.play("error");
    island.setView("note");
  }
  State.notify();
}

/** Questions due again: ask, unless something more important is on. */
function checkDue() {
  if (!State.settings.studyReminders || State.focus || Date.now() - lastStudyNudge < 3 * 3_600_000) return;
  const due = journal.dueCards(5);
  if (!due || due.idx.length < 3) return;
  const shown = showNudge({
    title: t("ev.studyDueTitle", { count: due.idx.length }),
    text: t("ev.studyDueText", { title: due.deck.title }),
    wash: "indigo",
    primary: { label: t("ev.studyStart"), run: () => startDeckQuiz(due.deck.id, due.idx) },
    secondary: { label: t("ev.later"), run: () => journal.snooze(due.deck.id, due.idx, 2 * 3_600_000) },
  });
  if (shown) lastStudyNudge = Date.now();
}

// ── 4. Focus guardian ─────────────────────────────────────────────────────────

/** Sites and games that pull you away; the window title says where you are. */
const DISTRACTION_TITLE = /\b(youtube|instagram|tiktok|facebook|netflix|twitch|reddit|twitter|9gag|prime video|disney\+|snapchat|pinterest|crunchyroll)\b|(^|\s)x$/i;
const DISTRACTION_EXE = /^(steam|epicgameslauncher|robloxplayerbeta|minecraft.*|javaw|valorant.*|leagueclient.*|fortnite.*|riotclientservices)\.exe$/i;
let focusTimer: number | null = null;
let distractedSince = 0;
let lastFocusNudge = 0;

export function startFocus(minutes = 25, label = "") {
  const mins = Math.min(Math.max(Math.round(minutes) || 25, 5), 180);
  const now = Date.now();
  State.focus = { label: label.trim() || t("ev.focusDefault"), startedAt: now, until: now + mins * 60_000 };
  // Emery puts its headphones on while you work.
  setOutfit("headphones");
  distractedSince = 0;
  if (focusTimer != null) window.clearInterval(focusTimer);
  focusTimer = window.setInterval(() => void tickFocus(), 5000);
  const until = new Date(State.focus.until).toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
  showNudge({
    title: t("ev.focusStarted", { mins }),
    text: t("ev.focusStartedText", { until }),
    wash: "cyan",
    primary: { label: t("btn.ok"), run: () => {} },
    secondary: { label: t("ev.focusStop"), run: () => stopFocus(true) },
  }, true);
}

export function stopFocus(early = false) {
  const f = State.focus;
  if (!f) return;
  if (focusTimer != null) window.clearInterval(focusTimer);
  focusTimer = null;
  State.focus = null;
  setOutfit(State.settings.outfit);
  const mins = Math.max(1, Math.round((Date.now() - f.startedAt) / 60_000));
  showNudge({
    title: early ? t("ev.focusEnded") : t("ev.breakTime"),
    text: t("ev.focusedFor", { mins, label: f.label }),
    wash: "green",
    primary: { label: t("btn.ok"), run: () => {} },
    secondary: early ? undefined : { label: t("ev.fiveMore"), run: () => startFocus(5, f.label) },
  }, true);
  Sound.play("finish");
}

async function tickFocus() {
  const f = State.focus;
  if (!f) return;
  if (Date.now() >= f.until) {
    stopFocus(false);
    return;
  }
  const w = await Bridge.activeWindow();
  if (!w) return;
  const distracted = DISTRACTION_TITLE.test(w.title) || DISTRACTION_EXE.test(w.exe);
  if (!distracted) {
    distractedSince = 0;
    return;
  }
  if (!distractedSince) distractedSince = Date.now();
  // A quick look is fine; 20 s on it, and a gentle word (at most every 4 min).
  if (Date.now() - distractedSince > 20_000 && Date.now() - lastFocusNudge > 4 * 60_000) {
    const left = Math.max(1, Math.round((f.until - Date.now()) / 60_000));
    if (showNudge({
      title: t("ev.backToIt", { label: f.label }),
      text: t("ev.minutesLeft", { left }),
      wash: "cyan",
      primary: { label: t("ev.backButton"), run: () => {} },
      secondary: { label: t("ev.focusStop"), run: () => stopFocus(true) },
    })) lastFocusNudge = Date.now();
  }
}

// ── Wiring ────────────────────────────────────────────────────────────────────

function quickActions(): QuickAction[] {
  const file = State.droppedFile;
  if (file) {
    return [
      { label: t("ev.qLetter"), run: () => explainLetter(file) },
      { label: t("ev.qScam"), run: () => scamCheckFile(file) },
      { label: t("ev.qStudy"), run: () => void studyFromFile(file) },
    ];
  }
  // The last agent turn changed code: "Your turn" stays reachable here after
  // the green card has closed (until the agent's next turn).
  const tryIt: QuickAction[] =
    hasTurn(undefined) && State.lastChanges?.count ? [{ label: t("try.button"), run: () => void tryTurn(undefined) }] : [];
  return [
    ...tryIt,
    { label: t("ev.qHomework"), run: () => lookNow("homework") },
    { label: t("ev.qStudyNotes"), run: () => void studyFromFile(null) },
    State.focus
      ? { label: t("ev.qStopFocus"), run: () => stopFocus(true) }
      : { label: t("ev.qFocus"), run: () => startFocus(25) },
  ];
}

export function registerEveryday(i: Island) {
  island = i;
  setQuickActions(quickActions);
  setVoiceExtras((action, args) => {
    switch (action) {
      case "focus":
        startFocus(Number(args.minutes) || 25, String(args.label ?? ""));
        return "";
      case "stop_focus":
        stopFocus(true);
        return "";
      case "homework":
        lookNow("homework");
        return "";
      default:
        return null;
    }
  });
  // Study questions, looked at every 10 minutes.
  window.setTimeout(checkDue, 90_000);
  window.setInterval(() => {
    checkDue();
  }, 10 * 60_000);
}
