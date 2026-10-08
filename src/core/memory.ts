// Emery's memory: past chats and what the coding agents built, kept for
// three months (memory.json on this PC, Rust: memory.rs). Closing the laptop
// no longer wipes the conversation:
//   • 🕘 in the chat lists them by day; tapping a chat continues it.
//   • A new chat starts with a short summary of recent work, so "what did I
//     build yesterday?" or "continue the robot from Monday" just works.
// Turned off in Settings → Memory, nothing is saved or sent.

import { Bridge, onEvent } from "./bridge";
import { State, type ChatMessage } from "./state";

const DAY = 86_400_000;
/** How long things are kept. */
export const KEEP_DAYS = 90;
const MAX_CHATS = 300;
const MAX_WORK = 500;
const MAX_MESSAGES = 60;
const MAX_CONTENT = 4000;

export interface SavedChat {
  id: string;
  startedAt: number;
  updatedAt: number;
  title: string;
  /** A file the chat was about (its name only). */
  file?: string;
  messages: { role: "user" | "assistant"; content: string }[];
}

export interface WorkItem {
  id: string;
  at: number;
  agent: string;
  project: string;
  /** What the student asked the agent. */
  request: string;
  /** Files it changed and commands it ran (short). */
  steps: string[];
  problems: number;
}

interface Data {
  chats: SavedChat[];
  work: WorkItem[];
}

let data: Data = { chats: [], work: [] };
let saveTimer: number | null = null;
let loaded = false;

/** The chat on screen: its first message object, and its saved id. */
let current: { first: ChatMessage; id: string } | null = null;
/** A chat brought back from history: its summary goes with the next question. */
let resumed: { id: string; recap: string } | null = null;

function on(): boolean {
  return State.settings.memory !== false;
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function normalize(raw: unknown): Data {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  return {
    chats: Array.isArray(d.chats) ? d.chats.filter((c) => c && Array.isArray(c.messages)) : [],
    work: Array.isArray(d.work) ? d.work : [],
  };
}

/** Older than three months, or past the caps: gone. */
export function prune(d: Data, now = Date.now()): Data {
  const cutoff = now - KEEP_DAYS * DAY;
  return {
    chats: d.chats.filter((c) => c.updatedAt >= cutoff).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS),
    work: d.work.filter((w) => w.at >= cutoff).sort((a, b) => b.at - a.at).slice(0, MAX_WORK),
  };
}

export async function loadMemory() {
  try {
    data = prune(normalize(JSON.parse((await Bridge.memoryRead()) ?? "{}")));
  } catch {
    data = { chats: [], work: [] };
  }
  loaded = true;
  void onEvent<null>("memory-cleared", () => {
    data = { chats: [], work: [] };
    current = null;
    resumed = null;
  });
}

function save() {
  if (!loaded) return;
  if (saveTimer != null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    data = prune(data);
    void Bridge.memoryWrite(JSON.stringify(data)).catch(() => {});
  }, 1200);
}

/** "🎤 what's the weather" → "what's the weather", short. */
export function titleOf(text: string): string {
  const t = text.replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s+/g, " ").trim();
  return t.length > 70 ? `${t.slice(0, 67)}…` : t || "Chat";
}

/**
 * Called whenever the chat changes: saves it. A different first message
 * means a new chat began (the old one stays saved).
 */
export function rememberChat(history: ChatMessage[]) {
  if (!on() || !loaded || history.length === 0) return;
  // Only chats where Emery answered something are worth keeping.
  if (!history.some((m) => m.role === "assistant")) return;
  const first = history[0];
  if (!current || current.first !== first) {
    current = { first, id: newId() };
    data.chats.unshift({ id: current.id, startedAt: Date.now(), updatedAt: Date.now(), title: "", messages: [] });
  }
  const chat = data.chats.find((c) => c.id === current!.id);
  if (!chat) return;
  const firstUser = history.find((m) => m.role === "user");
  chat.title = chat.title || titleOf(firstUser?.content ?? first.content);
  if (State.droppedFile && !chat.file) chat.file = State.droppedFile.name;
  chat.messages = history.slice(-MAX_MESSAGES).map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CONTENT) }));
  chat.updatedAt = Date.now();
  // Most recent first.
  data.chats = [chat, ...data.chats.filter((c) => c !== chat)];
  save();
}

/** Reopens a saved chat: its messages come back, and continuing it keeps the same entry. */
export function resumeChat(id: string, makeId: () => number): ChatMessage[] | null {
  const chat = data.chats.find((c) => c.id === id);
  if (!chat) return null;
  const history: ChatMessage[] = chat.messages.map((m) => ({ id: makeId(), role: m.role, content: m.content }));
  if (history.length === 0) return null;
  current = { first: history[0], id: chat.id };
  resumed = { id: chat.id, recap: recapOf(chat) };
  return history;
}

/** A saved chat as a few lines the AI can read. */
export function recapOf(chat: SavedChat): string {
  const lines = chat.messages.slice(-12).map((m) => `${m.role === "user" ? "User" : "Emery"}: ${m.content.slice(0, 600)}`);
  return `This continues a conversation from ${new Date(chat.startedAt).toLocaleString()}${chat.file ? ` about the file "${chat.file}"` : ""}:\n${lines.join("\n")}`;
}

/** The summary of a resumed chat, used once with the next question. */
export function takeResumed(): string {
  const r = resumed;
  resumed = null;
  return r ? r.recap : "";
}

/** An agent finished a turn: remember what was built. */
export function rememberWork(item: Omit<WorkItem, "id" | "at">) {
  if (!on() || !loaded) return;
  if (!item.request.trim() && item.steps.length === 0) return;
  data.work.unshift({
    ...item,
    id: newId(),
    at: Date.now(),
    request: item.request.slice(0, 400),
    steps: item.steps.slice(-12).map((s) => s.slice(0, 160)),
  });
  save();
}

/** "today" / "yesterday" / "Mon 5 Oct". */
export function dayLabel(ms: number, locale: string, today: string, yesterday: string, now = Date.now()): string {
  const d = new Date(ms);
  const days = Math.round((new Date(new Date(now).toDateString()).getTime() - new Date(d.toDateString()).getTime()) / DAY);
  if (days <= 0) return today;
  if (days === 1) return yesterday;
  return d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

/**
 * What Emery knows of the last weeks, for the first question of a new chat:
 * recent agent work and recent chat titles. Short on purpose.
 */
export function memoryContext(now = Date.now()): string {
  if (!on() || (data.work.length === 0 && data.chats.length === 0)) return "";
  const when = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const work = data.work.slice(0, 10).map((w) => {
    const files = w.steps.filter((s) => /^(Write|Edit|MultiEdit|write_to_file|replace_file_content)/.test(s)).length;
    return `- ${when(w.at)}: ${w.agent} in "${w.project}": ${w.request || "(no request seen)"}${files ? ` (${files} file changes)` : ""}${w.problems ? `, ${w.problems} problem(s) on the way` : ""}`;
  });
  const chats = data.chats
    .filter((c) => c.id !== current?.id && now - c.updatedAt < 30 * DAY)
    .slice(0, 12)
    .map((c) => `- ${when(c.updatedAt)}: ${c.title}`);
  if (work.length === 0 && chats.length === 0) return "";
  return (
    `[Emery's memory of the last weeks, saved on this PC. Today is ${when(now)}. Use it only if the question needs it; ` +
    `don't list it unprompted.]\n` +
    (work.length ? `What the user's coding agents built:\n${work.join("\n")}\n` : "") +
    (chats.length ? `Earlier chats with Emery:\n${chats.join("\n")}\n` : "")
  );
}

export function memoryData(): Data {
  return data;
}

/** Forget one saved chat. */
export function forgetChat(id: string) {
  data.chats = data.chats.filter((c) => c.id !== id);
  if (current?.id === id) current = null;
  save();
}
