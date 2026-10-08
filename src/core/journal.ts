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

interface Data {
  errors: JournalEntry[];
  quizzes: QuizScore[];
}

const MAX_ERRORS = 200;
const MAX_QUIZZES = 200;

let data: Data = { errors: [], quizzes: [] };
let saveTimer: number | null = null;

function normalize(raw: unknown): Data {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  return {
    errors: Array.isArray(d.errors) ? d.errors : [],
    quizzes: Array.isArray(d.quizzes) ? d.quizzes : [],
  };
}

export async function loadJournal() {
  try {
    data = normalize(JSON.parse((await Bridge.journalRead()) ?? "{}"));
  } catch {
    data = { errors: [], quizzes: [] };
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
