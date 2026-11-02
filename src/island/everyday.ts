// Emery for everyday life — the five helpers that use what only Emery has
// (your screen, your files, WhatsApp, Telegram, reminders):
//
//   1. Explain this letter: what it is, what they want, the deadline →
//      a reminder card and a reply draft, on the PC or from a phone photo.
//   2. Scam guard: red flags on WhatsApp messages as they arrive, and an
//      "is this a scam?" check for anything you show or forward.
//   3. Study coach: homework hints (not answers) from your screen, and
//      questions from your notes, asked again just before you'd forget.
//   4. Focus guardian: a focus session holds your messages, notices
//      distractions, and tells you when it's break time.
//   5. Did I forget anyone? Messages from your contacts still unread after
//      hours, and the promises you made in your replies.

import { Bridge, onEvent } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type IncomingMessage, type Nudge } from "../core/state";
import { t, lang } from "../core/i18n";
import { forReader } from "../core/level";
import { checkScam } from "../core/scam";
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

export function scamCheckText(text: string, from = "") {
  if (!island) return;
  const isl = island;
  const query = `${SCAM}\n\nThe message${from ? ` (from "${from}" on WhatsApp)` : ""}:\n«${text.slice(0, 3000)}»\n${forReader()}`;
  void askFresh(query, t("ev.scamShown"), () => isl.alert("prompt"));
}

/** The red flags of a message, as a short line in the user's language. */
export function scamLine(msg: IncomingMessage): string {
  const s = msg.scam;
  if (!s || s.level === 0) return "";
  const head = s.level === 2 ? t("scam.likely") : t("scam.careful");
  return `${head} ${s.flags.slice(0, 2).map((f) => t(`scam.flag.${f}`)).join(" · ")}`;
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
  State.focus = { label: label.trim() || t("ev.focusDefault"), startedAt: now, until: now + mins * 60_000, held: [] };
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
  const senders = [...new Set(f.held.map((m) => m.from))];
  const scams = f.held.filter((m) => (m.scam?.level ?? 0) > 0).length;
  const held = senders.length
    ? t("ev.heldMessages", { count: f.held.length, who: senders.slice(0, 3).join(", ") }) + (scams ? ` ${t("ev.heldScams", { count: scams })}` : "")
    : t("ev.noMessages");
  showNudge({
    title: early ? t("ev.focusEnded") : t("ev.breakTime"),
    text: `${t("ev.focusedFor", { mins, label: f.label })} ${held}`,
    wash: "green",
    primary: f.held.length
      ? { label: t("ev.showMessages"), run: () => showHeld(f.held) }
      : { label: t("btn.ok"), run: () => {} },
    secondary: early ? undefined : { label: t("ev.fiveMore"), run: () => startFocus(5, f.label) },
  }, true);
  Sound.play("finish");
}

function showHeld(held: IncomingMessage[]) {
  const last = held.at(-1);
  if (!last || !island) return;
  State.incoming = last;
  island.alert("message");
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

/** True when a contact may reach you during focus. */
function important(from: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const who = n(from);
  return (State.settings.contacts ?? []).some((c) =>
    c.important && [c.name, ...(c.aliases ?? "").split(",")].map(n).some((x) => x.length > 1 && (x === who || who.includes(x))));
}

/**
 * A WhatsApp message arrived: flag scams, and hold it during focus.
 * Returns true when it must not pop up now.
 */
export function onIncoming(msg: IncomingMessage): boolean {
  State.lastBySender[msg.from] = msg;
  if (State.settings.scamGuard) {
    const check = checkScam(msg.text);
    if (check.level > 0) {
      msg.scam = check;
      // Forwarded to the phone already? Add the warning there too.
      if (msg.away && State.settings.telegramEnabled && State.settings.messagesToTelegram) {
        void Bridge.telegramReply(`${check.level === 2 ? "🚩" : "⚠️"} ${msg.from}: ${scamLine(msg)}`).catch(() => {});
      }
    }
  }
  if (State.focus && !important(msg.from)) {
    State.focus.held.push(msg);
    return true;
  }
  return false;
}

// ── 5. Did I forget anyone? ───────────────────────────────────────────────────

interface Unread {
  from: string;
  sinceMs: number;
  count: number;
}

let unread: Unread[] = [];
const nudgedToday = new Map<string, string>();
const WAIT = 2 * 3_600_000;

function isContact(from: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const who = n(from);
  return (State.settings.contacts ?? []).some((c) =>
    [c.name, ...(c.aliases ?? "").split(",")].map(n).some((x) => x.length > 1 && (x === who || who.includes(x))));
}

function ago(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  return h >= 1 ? t("ev.hours", { h }) : t("ev.minutes", { m: Math.max(1, Math.round(ms / 60_000)) });
}

function checkUnread() {
  if (!State.settings.forgetNudges || State.focus) return;
  const today = new Date().toDateString();
  for (const u of unread) {
    const waited = Date.now() - u.sinceMs;
    if (waited < WAIT || !isContact(u.from) || nudgedToday.get(u.from) === today) continue;
    const shown = showNudge({
      title: t("ev.waitingTitle", { from: u.from }),
      text: t("ev.waitingText", { from: u.from, ago: ago(waited), count: u.count }),
      wash: "pink",
      primary: {
        label: t("ev.replyNow"),
        run: () => {
          const last = State.lastBySender[u.from];
          if (last && island) {
            State.incoming = last;
            island.alert("message");
          }
        },
      },
      secondary: { label: t("ev.later"), run: () => {} },
    });
    if (shown) nudgedToday.set(u.from, today);
    return;
  }
}

const PROMISE = [
  { re: /\b(tomorrow|demain|mañana|manana|amanhã|amanha|غدا|غدًا)\b/i, when: "tomorrow" },
  { re: /\b(tonight|this evening|ce soir|esta noche|hoje à noite|hoje a noite|الليلة)\b/i, when: "tonight" },
  { re: /\b(next week|la semaine prochaine|la próxima semana|semana que vem|الأسبوع القادم)\b/i, when: "week" },
  { re: /\b(later|plus tard|tout à l'heure|luego|más tarde|mais tarde|depois|لاحقا|لاحقًا)\b/i, when: "later" },
] as const;
const COMMIT = /\b(i'?ll|i will|i'm going to|let me|je vais|je t'|je te|j'?envoie|je passe|voy a|te (lo |la |los |las )?(envío|envio|mando|llamo|paso)|vou|te (mando|ligo|envio)|eu (mando|ligo|envio))|سأ/i;

/** "I'll send it tomorrow" → when to remind, or null. */
export function promiseIn(text: string): { at: number; words: string } | null {
  if (!COMMIT.test(text)) return null;
  const hit = PROMISE.find((p) => p.re.test(text));
  if (!hit) return null;
  const d = new Date();
  switch (hit.when) {
    case "tomorrow":
      d.setDate(d.getDate() + 1);
      d.setHours(10, 0, 0, 0);
      break;
    case "tonight":
      d.setHours(Math.max(d.getHours() + 1, 19), 0, 0, 0);
      break;
    case "week":
      d.setDate(d.getDate() + 7);
      d.setHours(10, 0, 0, 0);
      break;
    default:
      d.setHours(d.getHours() + 3);
  }
  return { at: d.getTime(), words: t(`ev.when.${hit.when}`) };
}

/** After you answered someone: a promise in it can become a reminder. */
export function checkPromise(text: string, to: string) {
  if (!State.settings.forgetNudges) return;
  const p = promiseIn(text);
  if (!p) return;
  showNudge({
    title: t("ev.promiseTitle"),
    text: t("ev.promiseText", { to, text: text.slice(0, 120) }),
    wash: "amber",
    primary: {
      label: t("ev.remindWhen", { when: p.words }),
      run: () => void Bridge.reminderAdd(`${to}: ${text.slice(0, 200)}`, p.at),
    },
    secondary: { label: t("ev.noThanks"), run: () => {} },
  });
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
  void onEvent<Unread[]>("whatsapp-unread", (list) => {
    unread = list ?? [];
    checkUnread();
  });
  // Study questions and waiting messages, looked at every 10 minutes.
  window.setTimeout(checkDue, 90_000);
  window.setInterval(() => {
    checkDue();
    checkUnread();
  }, 10 * 60_000);
}
