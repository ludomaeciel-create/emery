// Thin wrapper over the Tauri commands/events. Every call is a no-op when the
// page is opened in a plain browser, so the island can be iterated on with
// `npm run dev` alone.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { RiskInfo, Settings } from "./state";

export const IS_TAURI =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!IS_TAURI) return null;
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.error(`[emery] ${cmd} failed`, err);
    return null;
  }
}

export interface BootInfo {
  settings: Settings;
  /** Logical screen rect of the monitor the island lives on. */
  screen: { x: number; y: number; width: number; height: number; scale: number };
  version: string;
  hookPath: string;
  /** False where the OS has no global cursor (Wayland): see Island.followPageCursor. */
  cursorPoll: boolean;
}

export const Bridge = {
  boot: () => call<BootInfo>("boot"),

  saveSettings: (settings: Settings) => call<void>("save_settings", { settings }),

  /** Shrink the window down to the invisible wake strip (hidden) or back to full. */
  setCollapsed: (collapsed: boolean) => call<void>("set_collapsed", { collapsed }),

  /**
   * Pushes the island shape in window coordinates. Rust flips click-through from
   * its own cursor poll, so the flag is never a frame behind a click.
   */
  setIslandRect: (x: number, y: number, width: number, height: number) =>
    call<void>("set_island_rect", { x, y, width, height }),

  /** Give the window keyboard focus (chat field) and take it away again. */
  focusWindow: (focused: boolean) => call<void>("focus_window", { focused }),

  reposition: () => call<void>("reposition"),

  openUrl: (url: string) => call<void>("open_url", { url }),

  /** "Open terminal" → opens the folder in VS Code when `code` is on PATH. */
  openInVSCode: (path: string | null) => call<boolean>("open_in_vscode", { path }),

  quit: () => call<void>("quit_app"),

  openSettingsWindow: () => call<void>("open_settings_window"),

  /** Writes to %LOCALAPPDATA%\Emery\emery.log, next to the Rust lines. */
  log: (message: string) => call<void>("log_line", { message }),

  // ── Claude Code hooks ─────────────────────────────────────────────────────
  hooksStatus: () => call<HookStatus>("hooks_status"),
  /** Diff to show before anything is written. `install: false` previews removal. */
  hooksPreview: (install: boolean) => callOrThrow<HookPreview>("hooks_preview", { install }),
  /**
   * Writes ~/.claude/settings.json — only ever after an explicit click, and only
   * when the file still matches the preview the user looked at.
   */
  hooksApply: (install: boolean, fingerprint: string) =>
    callOrThrow<string>("hooks_apply", { install, fingerprint }),

  // ── Gemini CLI hooks (same rules: preview, backup, explicit click) ────────
  geminiHooksStatus: () => call<HookStatus>("gemini_hooks_status"),
  geminiHooksPreview: (install: boolean) => callOrThrow<HookPreview>("gemini_hooks_preview", { install }),
  geminiHooksApply: (install: boolean, fingerprint: string) =>
    callOrThrow<string>("gemini_hooks_apply", { install, fingerprint }),
  // ── Antigravity / Cursor hooks (same rules, by agent name) ───────────────
  agentHooksStatus: (agent: string) => call<HookStatus>("agent_hooks_status", { agent }),
  agentHooksPreview: (agent: string, install: boolean) =>
    callOrThrow<HookPreview>("agent_hooks_preview", { agent, install }),
  agentHooksApply: (agent: string, install: boolean, fingerprint: string) =>
    callOrThrow<string>("agent_hooks_apply", { agent, install, fingerprint }),
  /** Gemini CLI's own key (GEMINI_API_KEY for this Windows user). */
  geminiCliKeyPresent: () => call<boolean>("gemini_cli_key_present"),
  geminiCliKeySet: (value: string) => callOrThrow<void>("gemini_cli_key_set", { value }),
  geminiCliKeyClear: () => callOrThrow<void>("gemini_cli_key_clear"),

  approvalDecision: (requestId: string, decision: "allow" | "deny") =>
    call<void>("approval_decision", { requestId, decision }),
  /** "The card is up" — until this lands the relay only waits a moment. */
  approvalAck: (requestId: string) => call<void>("approval_ack", { requestId }),
  /** "Nobody can act on this" — Claude Code asks in the terminal right away. */
  approvalDecline: (requestId: string) => call<void>("approval_decline", { requestId }),

  // ── Chat, files, secrets ──────────────────────────────────────────────────
  /** One chat turn. The API key and any file bytes never leave Rust. */
  chatSend: (query: string, context: ChatContext | null) =>
    callOrThrow<{ text: string }>("chat_send", { query, context }),
  chatReset: () => call<void>("chat_reset"),
  /** Copies a dropped file into the inbox. */
  ingestFile: (path: string) => callOrThrow<DroppedFile>("ingest_file", { path }),
  /** The Windows "open file" dialog; null when cancelled. */
  pickFile: () => callOrThrow<string | null>("pick_file"),
  /** Screenshot of the window you are working in, saved to the inbox. */
  lookAtScreen: () => callOrThrow<DroppedFile>("look_at_screen"),
  /** Only ever tells you whether a key exists — never its value. */
  secretPresent: (key: string) => call<boolean>("secret_present", { key }),
  secretSet: (key: string, value: string) => callOrThrow<void>("secret_set", { key, value }),
  secretClear: (key: string) => callOrThrow<void>("secret_clear", { key }),

  // ── Fix it ────────────────────────────────────────────────────────────────
  /** Emery's explanation of a failure in this session is on screen / gone. */
  fixOffer: (session: string, open: boolean) => call<void>("fix_offer", { session, open }),
  /** "sent" when the agent took it right away, "queued" for its next stop or prompt. */
  fixSend: (session: string, text: string) => callOrThrow<"sent" | "queued">("fix_send", { session, text }),

  // ── Shortcut ──────────────────────────────────────────────────────────────
  /** Registers the global shortcut; throws with a readable reason if it can't. */
  setShortcut: (main: string, voice: string, dictate: string) =>
    callOrThrow<void>("set_shortcut", { main, voice, dictate }),

  // ── Telegram ──────────────────────────────────────────────────────────────
  telegramFindChat: () => callOrThrow<{ id: string; name: string }>("telegram_find_chat"),
  telegramTest: (text: string) => callOrThrow<void>("telegram_test", { text }),
  /** An alert for the phone; Rust decides whether it goes (on, away, configured). */
  telegramNotify: (text: string) => call<void>("telegram_notify", { text }),
  /** Text to your own Telegram chat (answers, "send to my phone"). */
  telegramReply: (text: string) => callOrThrow<void>("telegram_reply", { text }),
  /** A question from the phone, with its own conversation. */
  telegramAsk: (query: string, reset: boolean) => callOrThrow<string>("telegram_ask", { query, reset }),
  /** Phone Builder: rich messages in your own Telegram chat. */
  telegramButtons: (text: string, rows: { text: string; data: string }[][]) =>
    callOrThrow<void>("telegram_buttons", { text, rows }),
  telegramPhoto: (png: number[], caption: string) => callOrThrow<void>("telegram_photo", { png, caption }),
  telegramDocument: (name: string, text: string, caption: string) =>
    callOrThrow<void>("telegram_document", { name, text, caption }),
  telegramQuiz: (question: string, options: string[], correct: number, explanation: string) =>
    callOrThrow<void>("telegram_quiz", { question, options, correct, explanation }),
  /** Allow / Deny buttons on the phone for this request. */
  telegramApproval: (requestId: string, text: string) =>
    call<void>("telegram_approval", { requestId, text }),

  // ── Voice to action ───────────────────────────────────────────────────────
  voiceParse: (audio: string, now: string, language: string) =>
    callOrThrow<VoiceParsed>("voice_parse", { audio, now, language }),
  voiceRun: (action: string, args: Record<string, unknown>, date: string, time: string) =>
    callOrThrow<VoiceResult>("voice_run", { action, args, date, time }),
  voiceOpenFile: (path: string, reveal: boolean) => callOrThrow<void>("voice_open_file", { path, reveal }),
  /** "shorter" | "polite" | "friendly" | "fix" */
  voiceRewrite: (text: string, how: string) => callOrThrow<string>("voice_rewrite", { text, how }),
  /** Recording → clean text, pasted where the cursor is. Returns the text. */
  dictate: (audio: string, language: string) => callOrThrow<string>("dictate", { audio, language }),

  // ── Safety net ────────────────────────────────────────────────────────────
  riskOf: (tool: string, input: Record<string, unknown>, cwd: string) =>
    call<RiskInfo>("risk_of", { tool, input, cwd }),
  guardAllowOnce: (command: string) => call<void>("guard_allow_once", { command }),
  snapshotRestore: (cwd: string, id: string) =>
    callOrThrow<{ restored: number; redo: string }>("snapshot_restore", { cwd, id }),
  // ── Project Builder ───────────────────────────────────────────────────────
  builderAsk: (turns: { role: string; text: string; images: string[] }[], mode: string, plan: string, reader: string) =>
    callOrThrow<string>("builder_ask", { turns, mode, plan, reader }),
  builderPreview: (path: string) => callOrThrow<string>("builder_preview", { path }),
  builderSim: (title: string, code: string, plan: string, svg: string, sim: string) =>
    callOrThrow<{ file: string; folder: string }>("builder_sim", { title, code, plan, svg, sim }),
  builderSave: (title: string, code: string, plan: string, svg: string) =>
    callOrThrow<{ sketch: string; folder: string }>("builder_save", { title, code, plan, svg }),
  builderOpen: (path: string, folder: boolean) => callOrThrow<void>("builder_open", { path, folder }),
  openBuilderWindow: () => call<void>("open_builder_window"),
  openLabWindow: () => call<void>("open_lab_window"),
  // In a plain browser (the lab on a phone) projects are kept in the browser, and files are downloads.
  labList: () => (IS_TAURI ? callOrThrow<{ name: string; saved_at: number }[]>("lab_list") : Promise.resolve(webSaves.list())),
  labSave: (name: string, data: string) => (IS_TAURI ? callOrThrow<string>("lab_save", { name, data }) : Promise.resolve(webSaves.save(name, data))),
  labLoad: (name: string) => (IS_TAURI ? callOrThrow<string>("lab_load", { name }) : webSaves.load(name)),
  labDelete: (name: string) => (IS_TAURI ? callOrThrow<void>("lab_delete", { name }) : Promise.resolve(webSaves.remove(name))),
  labSaveImage: (name: string, png: number[]) => (IS_TAURI ? callOrThrow<string>("lab_save_image", { name, png }) : Promise.resolve(download(`${name}.png`, new Uint8Array(png), "image/png"))),
  labExport: (name: string, data: string) => (IS_TAURI ? callOrThrow<string>("lab_export", { name, data }) : Promise.resolve(download(`${name}.emerylab`, data, "application/json"))),
  labSaveText: (name: string, ext: "svg" | "csv", data: string) => (IS_TAURI ? callOrThrow<string>("lab_save_text", { name, ext, data }) : Promise.resolve(download(`${name}.${ext}`, data, ext === "svg" ? "image/svg+xml" : "text/csv"))),
  labCompilerStatus: () => callOrThrow<{ found: boolean; source: "emery" | "arduino" | "path" | null; download_mb: number }>("lab_compiler_status"),
  labCompilerInstall: () => callOrThrow<void>("lab_compiler_install"),
  // Emery Lab classes: this PC as the classroom hub (desktop only).
  classGet: () => callOrThrow<ClassView>("class_get"),
  classCreate: (name: string) => callOrThrow<ClassView>("class_create", { name }),
  classDelete: () => callOrThrow<ClassView>("class_delete"),
  classDecide: (id: string, decision: "ok" | "no" | "remove") => callOrThrow<ClassView>("class_decide", { id, decision }),
  classOpen: (open: boolean) => callOrThrow<ClassView>("class_open", { open }),
  classQuizSave: (quiz: ClassQuiz) => callOrThrow<ClassView>("class_quiz_save", { quiz }),
  classQuizDelete: (id: string) => callOrThrow<ClassView>("class_quiz_delete", { id }),
  classAssign: (assignment: ClassAssignment | null) => callOrThrow<ClassView>("class_assign", { assignment }),
  labCompile: (source: string, prototypes: string) =>
    callOrThrow<{ ok: boolean; hex: string; size: number; diagnostics: { line: number; col: number; kind: "error" | "warning"; message: string }[]; log: string }>("lab_compile", { source, prototypes }),
  activeWindow: () => call<{ title: string; exe: string }>("active_window"),
  /** "letter" or "scam" about a file (photos from the phone). */
  assistFile: (path: string, task: string, note: string, reader: string) =>
    callOrThrow<string>("assist_file", { path, task, note, reader }),
  studyMake: (path: string, reader: string) => callOrThrow<string>("study_make", { path, reader }),
  boardsList: () => call<import("./arduino").Board[]>("boards_list"),
  projectOverview: (cwd: string) => callOrThrow<string>("project_overview", { cwd }),
  pickFolder: () => callOrThrow<string | null>("pick_folder"),
  journalRead: () => call<string>("journal_read"),
  memoryRead: () => call<string>("memory_read"),
  memoryWrite: (text: string) => callOrThrow<void>("memory_write", { text }),
  memoryClear: () => callOrThrow<void>("memory_clear"),
  docsSave: (title: string, text: string, date: string) =>
    callOrThrow<{ target: "google" | "notion" | "pc"; path: string; url: string | null; pasted: boolean }>("docs_save", { title, text, date }),
  docsOpenNotes: () => call<void>("docs_open_notes"),
  docsReveal: () => call<void>("docs_reveal"),
  journalWrite: (text: string) => callOrThrow<void>("journal_write", { text }),
  /** Three questions (JSON text) on what the agent built. */
  quizMake: (material: string, reader: string) => callOrThrow<string>("quiz_make", { material, reader }),
  /** A small JSON job (fast model, backup AI when Gemini's limit is used up). */
  aiJson: (prompt: string) => callOrThrow<string>("ai_json", { prompt }),
  backupAiReady: () => call<boolean>("backup_ai_ready"),
  snapshotPatch: (cwd: string, id: string) => callOrThrow<string>("snapshot_patch", { cwd, id }),
  snapshotList: () =>
    call<{ id: string; cwd: string; project: string; label: string; atMs: number }[]>("snapshot_list"),

  // ── WhatsApp messages ─────────────────────────────────────────────────────
  /** "allowed" | "denied" | "unspecified" | "unsupported"; `request` asks Windows. */
  messagesAccess: (request: boolean) => call<string>("messages_access", { request }),
  /** Writes the reply in WhatsApp (and sends it when "Send right away" is on). */
  messageReply: (from: string, incoming: string, instruction: string | null, audio: string | null) =>
    callOrThrow<{ text: string; to: string; status: "sent" | "written" }>("message_reply", {
      from, incoming, instruction, audio,
    }),

  // ── Email ─────────────────────────────────────────────────────────────────
  /** Only ever called by the Send button on the preview card. */
  emailSend: (to: string, subject: string, body: string) =>
    callOrThrow<void>("email_send", { to, subject, body }),
  emailReady: () => call<boolean>("email_ready"),

  // ── Reminders ─────────────────────────────────────────────────────────────
  reminderAdd: (text: string, atMs: number) => callOrThrow<Reminder>("reminder_add", { text, atMs }),
  reminderList: () => call<Reminder[]>("reminder_list"),
  reminderRemove: (id: number) => call<void>("reminder_remove", { id }),

  // ── Integrations ──────────────────────────────────────────────────────────
  refreshIntegration: (id: string) => call<void>("refresh_integration", { id }),
  /** Opens the configured n8n instance in the browser. */
  openN8n: () => call<void>("open_n8n"),

  /** Tray → Pause. Stops the integration pollers, not just the island. */
  setPaused: (paused: boolean) => call<void>("set_paused", { paused }),
};

export interface Reminder {
  id: number;
  text: string;
  atMs: number;
}

export interface VoiceParsed {
  transcript: string;
  action: string;
  args: Record<string, unknown>;
  say: string;
}

export interface VoiceResult {
  files: { name: string; path: string; folder: string }[];
  notePath: string | null;
}

export interface IntegrationUpdate {
  id: string;
  data: Record<string, unknown>;
  error: string | null;
  event: { success: boolean; label: string; detail: string | null } | null;
}

export type ChatContext =
  | { kind: "file"; name: string; path: string }
  | { kind: "window"; appName: string; title: string; url?: string };

export interface DroppedFile {
  name: string;
  path: string;
  size: number;
}

export interface HookStatus {
  installed: boolean;
  settingsPath: string;
  hookPath: string;
  hookReady: boolean;
}

export interface HookPreview {
  diff: string;
  backup: string;
  settingsPath: string;
  /** Hand back to hooksApply so only the reviewed diff is ever written. */
  fingerprint: string;
}

/** Same as `call`, but surfaces the error so the UI can show what went wrong. */
// ─── The lab in a plain browser: saves in the browser's storage, files as downloads ──
const WEB_SAVES = "emery.lab.saves";
const webSaves = {
  all(): Record<string, { data: string; saved_at: number }> {
    try {
      return JSON.parse(localStorage.getItem(WEB_SAVES) ?? "{}");
    } catch {
      return {};
    }
  },
  list() {
    return Object.entries(this.all()).map(([name, v]) => ({ name, saved_at: v.saved_at })).sort((a, b) => b.saved_at - a.saved_at);
  },
  save(name: string, data: string) {
    const all = this.all();
    all[name] = { data, saved_at: Date.now() };
    localStorage.setItem(WEB_SAVES, JSON.stringify(all));
    return name;
  },
  async load(name: string) {
    const v = this.all()[name];
    if (!v) throw new Error("not found");
    return v.data;
  },
  remove(name: string) {
    const all = this.all();
    delete all[name];
    localStorage.setItem(WEB_SAVES, JSON.stringify(all));
  },
};

function download(file: string, data: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return file;
}

async function callOrThrow<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!IS_TAURI) throw new Error("not running inside Emery");
  return invoke<T>(cmd, args);
}

export type BridgeEvent =
  | { name: "cursor"; payload: { x: number; y: number } }
  | { name: "tray"; payload: string }
  | { name: "hook"; payload: Record<string, unknown> }
  | { name: "screen-changed"; payload: null };

export interface DragDropPayload {
  type: "enter" | "over" | "drop" | "leave";
  paths?: string[];
}

/** Files dragged onto the island. Only reaches us when the window takes the mouse. */
export async function onDragDrop(handler: (e: DragDropPayload) => void) {
  if (!IS_TAURI) return () => {};
  return getCurrentWebview().onDragDropEvent((event) => {
    handler(event.payload as DragDropPayload);
  });
}

export async function onEvent<T>(name: string, handler: (payload: T) => void) {
  if (!IS_TAURI) return () => {};
  return listen<T>(name, (e) => handler(e.payload));
}

export interface ClassStudent {
  id: string;
  name: string;
  status: "pending" | "ok" | "no";
  joined_at: number;
  last_seen: number;
  progress: { lessons?: Record<string, { quiz?: number; test?: boolean; at?: number }> } | null;
  quizzes?: Record<string, { score: number; total: number; at: number; picks: number[] }>;
}
export interface ClassQuestion {
  q: string;
  options: string[];
  right: number;
  why: string;
}
export interface ClassQuiz {
  id: string;
  title: string;
  questions: ClassQuestion[];
  created_at: number;
  open: boolean;
}
export interface ClassAssignment {
  from: string;
  to: string;
  due: string;
  note: string;
  set_at?: number;
}
export interface ClassView {
  class: { name: string; code: string; created_at: number; students: ClassStudent[]; quizzes: ClassQuiz[]; assignment: ClassAssignment | null } | null;
  open: boolean;
  port: number;
  addresses: string[];
  error: string | null;
}
