// The error journal: every error an agent hits, what Emery said about it, and
// how it was fixed. When the same error comes back — next week, in another
// project — Emery says "you've seen this before" and reuses what worked.
// Quiz scores are kept here too, so a student (or a teacher) can see progress.
//
// Stored in journal.json on this PC (Rust: journal.rs). Nothing leaves it.

import { Bridge, onEvent } from "./bridge";

export interface JournalEntry {
  id: string;
  /** Exact signature (numbers blanked) and a looser one (quoted names blanked). */
  sig: string;
  family: string;
  error: string;
  step: string;
  agent: string;
  project: string;
  firstAt: number;
  lastAt: number;
  count: number;
  /** What Emery explained the first time (or the latest time). */
  explanation?: string;
  /** The agent's steps right after the last failure, when they worked. */
  fixedBy?: string[];
  resolvedAt?: number;
}

export interface QuizScore {
  at: number;
  project: string;
  score: number;
  total: number;
}

/** One study question, with its place in the spaced-repetition schedule. */
export interface StudyCard {
  q: string;
  options: string[];
  answer: number;
  why: string;
  /** Leitner box 0–5: higher = known better = asked less often. */
  box: number;
  /** When it should be asked next (ms). */
  due: number;
}

export interface Deck {
  id: string;
  title: string;
  createdAt: number;
  cards: StudyCard[];
}

interface Data {
  errors: JournalEntry[];
  quizzes: QuizScore[];
  decks: Deck[];
}

const MAX_ERRORS = 200;
const MAX_QUIZZES = 200;

let data: Data = { errors: [], quizzes: [], decks: [] };
let saveTimer: number | null = null;

function normalize(raw: unknown): Data {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  return {
    errors: Array.isArray(d.errors) ? d.errors : [],
    quizzes: Array.isArray(d.quizzes) ? d.quizzes : [],
    decks: Array.isArray(d.decks) ? d.decks : [],
  };
}

export async function loadJournal() {
  try {
    data = normalize(JSON.parse((await Bridge.journalRead()) ?? "{}"));
  } catch {
    data = { errors: [], quizzes: [], decks: [] };
  }
}

/** Settings cleared or edited it: reload. */
export function watchJournal() {
  void onEvent<null>("journal-changed", () => {
    if (saveTimer == null) void loadJournal();
  });
}

function save() {
  if (saveTimer != null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void Bridge.journalWrite(JSON.stringify(data)).catch(() => {});
  }, 800);
}

/** The line of the error that names the problem. */
export function headline(error: string): string {
  const lines = error.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return (lines.find((l) => /error|exception|failed|not found|cannot|denied|refused/i.test(l)) ?? lines[0] ?? "").slice(0, 200);
}

/** Same error even with other line numbers, ports or ids. */
export function signature(error: string): string {
  return headline(error).toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").slice(0, 140);
}

/** The same kind of error about another name: "cannot find module '…'". */
export function family(error: string): string {
  return signature(error)
    .replace(/(["'`])(?:(?!\1).)*\1/g, "…")
    .replace(/[a-z]:\\[^\s]*|\/[^\s]*\/[^\s]*/gi, "…")
    .slice(0, 100);
}

export interface Seen {
  entry: JournalEntry;
  /** "same" error, or a "similar" one about another name. */
  how: "same" | "similar";
}

/** An earlier time this error (or one like it) happened and was explained or fixed. */
export function seenBefore(error: string): Seen | null {
  const sig = signature(error);
  const fam = family(error);
  const useful = (e: JournalEntry) => !!(e.explanation || e.fixedBy?.length);
  const same = data.errors.find((e) => e.sig === sig && useful(e));
  if (same) return { entry: { ...same }, how: "same" };
  const similar = data.errors.find((e) => e.family === fam && fam.length > 12 && useful(e));
  return similar ? { entry: { ...similar }, how: "similar" } : null;
}

/** Records a failure; returns the entry id. */
export function recordError(error: string, step: string, agent: string, project: string): string {
  const sig = signature(error);
  const now = Date.now();
  let entry = data.errors.find((e) => e.sig === sig);
  if (entry) {
    entry.count += 1;
    entry.lastAt = now;
    entry.project = project || entry.project;
    entry.error = error.slice(0, 800);
    entry.step = step.slice(0, 200);
    // Back again: whatever fixed it last time didn't stick.
    delete entry.resolvedAt;
    data.errors = [entry, ...data.errors.filter((e) => e !== entry)];
  } else {
    entry = {
      id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      sig, family: family(error), error: error.slice(0, 800), step: step.slice(0, 200),
      agent, project, firstAt: now, lastAt: now, count: 1,
    };
    data.errors.unshift(entry);
    data.errors.length = Math.min(data.errors.length, MAX_ERRORS);
  }
  save();
  return entry.id;
}

export function attachExplanation(id: string, text: string) {
  const entry = data.errors.find((e) => e.id === id);
  if (!entry || !text.trim()) return;
  entry.explanation = text.slice(0, 2000);
  save();
}

/** The agent's turn ended and these steps came after the error: that's the fix. */
export function markFixed(id: string, steps: string[]) {
  const entry = data.errors.find((e) => e.id === id);
  if (!entry || steps.length === 0) return;
  entry.fixedBy = steps.slice(0, 6).map((s) => s.slice(0, 200));
  entry.resolvedAt = Date.now();
  save();
}

export function recordQuiz(project: string, score: number, total: number) {
  data.quizzes.unshift({ at: Date.now(), project, score, total });
  data.quizzes.length = Math.min(data.quizzes.length, MAX_QUIZZES);
  save();
}

export function journalData(): Data {
  return data;
}

/** A few words for "when": "today", "yesterday", "on Tue 7 Oct". */
export function whenWords(ms: number, locale: string, today: string, yesterday: string): string {
  const d = new Date(ms);
  const now = new Date();
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return today;
  if (days === 1) return yesterday;
  return d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

// ── Study decks (spaced repetition) ───────────────────────────────────────────

const DAY = 86_400_000;
/** How long until a card is asked again, by box: the better you know it, the longer. */
const INTERVALS = [0, DAY, 2 * DAY, 4 * DAY, 8 * DAY, 16 * DAY];

export function addDeck(title: string, cards: { q: string; options: string[]; answer: number; why: string }[]): Deck {
  const now = Date.now();
  const deck: Deck = {
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    title: title.slice(0, 80) || "Study",
    createdAt: now,
    cards: cards.slice(0, 30).map((c) => ({ ...c, box: 0, due: now })),
  };
  data.decks.unshift(deck);
  data.decks.length = Math.min(data.decks.length, 40);
  save();
  return deck;
}

export function deckById(id: string): Deck | undefined {
  return data.decks.find((d) => d.id === id);
}

/** The deck with the most cards due now, and up to `limit` of them. */
export function dueCards(limit: number): { deck: Deck; idx: number[] } | null {
  const now = Date.now();
  let best: { deck: Deck; idx: number[] } | null = null;
  for (const deck of data.decks) {
    const idx = deck.cards.map((c, i) => [c, i] as const).filter(([c]) => c.due <= now).map(([, i]) => i);
    if (idx.length && (!best || idx.length > best.idx.length)) best = { deck, idx };
  }
  if (best) best.idx = best.idx.slice(0, limit);
  return best;
}

/** Right answers move up a box (asked later); wrong ones go back to the start. */
export function gradeCards(deckId: string, idx: number[], results: boolean[]) {
  const deck = deckById(deckId);
  if (!deck) return;
  const now = Date.now();
  idx.forEach((i, k) => {
    const card = deck.cards[i];
    if (!card || results[k] === undefined) return;
    if (results[k]) {
      card.box = Math.min(card.box + 1, INTERVALS.length - 1);
      card.due = now + INTERVALS[card.box];
    } else {
      card.box = 1;
      card.due = now + 6 * 3_600_000;
    }
  });
  save();
}

/** "Later": ask these again in a while. */
export function snooze(deckId: string, idx: number[], ms: number) {
  const deck = deckById(deckId);
  if (!deck) return;
  for (const i of idx) if (deck.cards[i]) deck.cards[i].due = Date.now() + ms;
  save();
}
