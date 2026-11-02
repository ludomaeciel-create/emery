// App state: everything the island shows, in one place.

import type { BotEmoteName, BotStateName, IslandMode, IslandViewName } from "./layout";
import type { EyeShape } from "../pal/engine";

export type AgentSource = "claudeCode" | "n8n" | "agent";
export type PillBadge = "approval" | "finished" | "error";

export interface AgentTask {
  id: string;
  name: string;
  color: string;
  state: BotStateName;
  stepIndex: number;
  steps: string[];
  source: AgentSource;
  isIntegration: boolean;
  emote?: BotEmoteName | null;
  miniEye?: EyeShape | null;
  pillBadge?: PillBadge | null;
  sessionCwd?: string | null;
}

export interface ApprovalInfo {
  requestId: string;
  sessionId: string;
  tool: string;
  command: string;
  /** The danger meter, filled in a moment after the card appears. */
  risk?: RiskInfo | null;
  /** Why Emery paused it, when it did. */
  why?: string;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
}

export type PromptContext =
  | { kind: "window"; appName: string; title: string; url?: string }
  | { kind: "file"; name: string; path?: string };

export interface ResultItem {
  label: string;
  detail: string;
  url?: string;
}

export interface SearchResult {
  title: string;
  items: ResultItem[];
  note?: string;
}

const task = (
  id: string, name: string, color: string, source: AgentSource,
): AgentTask => ({
  id, name, color, state: "idle", stepIndex: 0, steps: [], source, isIntegration: true,
});

/** The integration pills: ids, names and colours. */
export const INTEGRATION_AGENTS: AgentTask[] = [
  task("integration_claude", "VS Code", "#F5F6F8", "claudeCode"),
  task("integration_resend", "Resend", "#22C55E", "n8n"),
  task("integration_n8n", "n8n", "#F29B38", "n8n"),
  task("integration_vercel", "Vercel", "#7C5CFF", "n8n"),
  task("integration_github", "GitHub", "#F4505E", "n8n"),
  task("integration_notion", "Notion", "#8C8C8C", "n8n"),
  task("integration_calcom", "Cal.com", "#C9956A", "n8n"),
  task("integration_stripe", "Stripe", "#0570DE", "n8n"),
];

export const TOGGLEABLE_INTEGRATION_IDS = [
  "integration_resend", "integration_n8n", "integration_vercel", "integration_github",
  "integration_notion", "integration_calcom", "integration_stripe",
];

/** What an integration poller last reported. */
export interface IntegrationInfo {
  data: Record<string, unknown>;
  error: string | null;
  loaded: boolean;
  configured: boolean;
}

export interface Settings {
  soundEnabled: boolean;
  soundVolume: number;
  /** Lofi music while an agent works. */
  lofiEnabled: boolean;
  autoCloseInterval: number;
  absenceInterval: number;
  activeIntegrations: string[];
  screen: "primary" | "cursor";
  autostart: boolean;
  hooksInstalled: boolean;
  /** Claude model used by the chat. */
  model: string;
  /** Chat provider: "gemini" (free, default) or "anthropic". */
  chatProvider: "gemini" | "anthropic" | "openai";
  /** Gemini model used by the chat. */
  geminiModel: string;
  /** OpenAI model used by the chat. */
  openaiModel: string;
  /** Global shortcut that opens Emery ("" = off). */
  shortcut: string;
  /** Global shortcut that opens Emery listening ("" = off). */
  voiceShortcut: string;
  /** "auto" follows Windows; otherwise en, fr, es, pt or ar. */
  language: string;
  /** Emery's colourway and wardrobe piece ("none", "auto" or an outfit id). */
  palette: string;
  outfit: string;
  /** Telegram alerts on the phone. */
  telegramEnabled: boolean;
  telegramChatId: string;
  telegramApprovals: boolean;
  telegramOnlyAway: boolean;
  /** Dictation shortcut ("" = off). */
  dictateShortcut: string;
  /** People Emery can write to or call by name. */
  contacts: Contact[];
  /** Email is sent from this address (app password in the Credential Manager). */
  emailFrom: string;
  /** SMTP server; "" = worked out from the address. */
  smtpHost: string;
  /** Coding alerts on Telegram. */
  telegramAlerts: boolean;
  /** Read WhatsApp for Windows' notifications. */
  watchWhatsapp: boolean;
  messagesOnScreen: boolean;
  messagesToTelegram: boolean;
  /** Press Enter after writing a WhatsApp reply. */
  sendRightAway: boolean;
  /** Safety net: pause red commands, check commits for keys, snapshot for Undo. */
  guardDanger: boolean;
  guardSecrets: boolean;
  undoSnapshots: boolean;
  /** Who explanations are written for: "beginner", "student" or "pro". */
  learnerLevel: string;
  /** Gentle tips when a request to an agent is too vague. */
  promptTips: boolean;
  /** Notice boards being plugged in; hardware-aware explanations. */
  arduinoHelper: boolean;
  scamGuard: boolean;
  forgetNudges: boolean;
  studyReminders: boolean;
  /** Where notes and documents go. */
  notesTarget: "google" | "notion" | "pc";
  /** Keep chats and agent work for 3 months, and let Emery use them. */
  memory: boolean;
}

/** The danger meter for one step. `key` reads as t(`risk.${key}`, { file }). */
export interface RiskInfo {
  level: "low" | "medium" | "high";
  key: string;
  file: string;
}

/** Emery paused an agent's step. */
export interface GuardPause {
  session: string;
  agent: string;
  pause: {
    kind: "danger" | "secret";
    level: string;
    key: string;
    file: string;
    secrets: { kind: string; preview: string; file: string }[];
    command: string;
  };
}

/** What an agent changed during its last turn (for Undo). */
export interface TurnChanges {
  session: string;
  cwd: string;
  snapshot: string;
  count: number;
  files: string[];
  agentId?: string;
}

/** A message noticed in WhatsApp for Windows' notifications. */
export interface IncomingMessage {
  app: string;
  from: string;
  text: string;
  away: boolean;
  /** Red flags found by the scam guard. */
  scam?: import("./scam").ScamCheck;
}

/** A small card the everyday helpers use: a title, a line, one or two buttons. */
export interface Nudge {
  title: string;
  text: string;
  wash: "green" | "amber" | "cyan" | "indigo" | "red" | "pink";
  primary?: { label: string; run: () => void };
  secondary?: { label: string; run: () => void };
}

/** A focus session in progress. */
export interface FocusSession {
  label: string;
  startedAt: number;
  until: number;
  /** WhatsApp messages held until the break. */
  held: IncomingMessage[];
}

export interface Contact {
  /** Gets through a focus session. */
  important?: boolean;
  name: string;
  /** Other names, comma separated ("mum, maman"). */
  aliases: string;
  /** With the country code. */
  phone: string;
  email: string;
}

export const DEFAULT_SETTINGS: Settings = {
  soundEnabled: true,
  soundVolume: 0.12,
  lofiEnabled: true,
  autoCloseInterval: 15,
  absenceInterval: 180,
  activeIntegrations: [
    "integration_resend", "integration_n8n", "integration_vercel", "integration_github",
  ],
  screen: "primary",
  autostart: false,
  hooksInstalled: false,
  model: "claude-opus-5",
  chatProvider: "gemini",
  geminiModel: "gemini-flash-latest",
  openaiModel: "gpt-5.4-mini",
  shortcut: "Ctrl+Alt+Space",
  voiceShortcut: "Ctrl+Alt+V",
  language: "auto",
  palette: "coral",
  outfit: "none",
  telegramEnabled: false,
  telegramChatId: "",
  telegramApprovals: true,
  telegramOnlyAway: true,
  dictateShortcut: "Ctrl+Shift+Space",
  contacts: [],
  emailFrom: "",
  smtpHost: "",
  telegramAlerts: true,
  watchWhatsapp: false,
  messagesOnScreen: true,
  messagesToTelegram: true,
  sendRightAway: false,
  guardDanger: true,
  guardSecrets: true,
  undoSnapshots: true,
  learnerLevel: "beginner",
  promptTips: true,
  arduinoHelper: true,
  scamGuard: true,
  forgetNudges: false,
  studyReminders: true,
  notesTarget: "google",
  memory: true,
};

type Listener = () => void;

class AppState {
  mode: IslandMode = "hidden";
  view: IslandViewName = "overview";

  tasks: AgentTask[] = [];
  focusId: string | null = null;

  stateOverride: BotStateName | null = null;

  /** Cursor in logical screen pixels, origin top-left (like AppState.mousePosition). */
  mouse = { x: 0, y: 0 };
  /** Cursor relative to the island's top-left corner. */
  mouseInIsland = { x: 0, y: 0 };

  isPinned = false;
  paused = false;

  uploadProgress = 0;
  uploadDuration = 2.4;
  fileDragOver = false;

  promptContext: PromptContext | null = null;
  droppedFile: { name: string; path: string } | null = null;
  noteMessage: string | null = null;
  /** The note stays until its OK button is pressed (reminders). */
  noteSticky = false;
  /** A preview card (message, email, call, event, reminder) is waiting for a click. */
  actionCard = false;
  /** The WhatsApp message on the island, and the last one seen (for "reply: …"). */
  incoming: IncomingMessage | null = null;
  lastIncoming: IncomingMessage | null = null;
  /** The step Emery paused last, shown on the guard card. */
  guardPause: GuardPause | null = null;
  /** What the last agent turn changed, for the Undo button. */
  lastChanges: TurnChanges | null = null;
  /** The nudge card on screen. */
  nudge: Nudge | null = null;
  /** The focus session in progress. */
  focus: FocusSession | null = null;
  /** The last WhatsApp message from each sender. */
  lastBySender: Record<string, IncomingMessage> = {};
  /** Microcontroller boards plugged in right now. */
  boards: import("./arduino").Board[] = [];
  /** The prompt tip on screen. */
  promptTip: import("../island/coach").PromptTip | null = null;
  /** The folder the last agent event came from (for "Explain this project"). */
  lastCwd = "";
  /** The quiz on screen. */
  quiz: import("../island/coach").QuizState | null = null;
  /** "✍️ Your turn" exercise on screen. */
  tryit: import("../island/coach").TryState | null = null;
  /** The agent the stuck card is about. */
  stuck: import("../island/coach").StuckInfo | null = null;
  /** Which pill each agent session belongs to. */
  sessionAgent: Record<string, string> = {};
  searchResult: SearchResult | null = null;
  chatHistory: ChatMessage[] = [];
  pendingApproval: ApprovalInfo | null = null;

  integrations: Record<string, IntegrationInfo> = {};

  lastActivity = performance.now();

  settings: Settings = { ...DEFAULT_SETTINGS };

  private listeners = new Set<Listener>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Marks the UI dirty; the island re-renders on the next frame. */
  notify() {
    for (const fn of this.listeners) fn();
  }

  get focusTask(): AgentTask | null {
    return this.tasks.find((t) => t.id === this.focusId) ?? this.tasks[0] ?? null;
  }

  get effectiveState(): BotStateName {
    return this.stateOverride ?? this.focusTask?.state ?? "idle";
  }

  get otherTasks(): AgentTask[] {
    return this.tasks.filter((t) => t.id !== this.focusId);
  }

  setFocus(id: string) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t) return;
    this.focusId = id;
    t.pillBadge = null;
    this.notify();
  }

  updateTask(id: string, state: BotStateName) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t) return;
    t.state = state;
    this.notify();
  }

  appendStep(id: string, step: string) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t) return;
    t.steps.push(step);
    if (t.steps.length > 20) t.steps.shift();
    t.stepIndex = t.steps.length - 1;
    this.notify();
  }

  setPillBadge(id: string, badge: PillBadge | null) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t) return;
    t.pillBadge = badge;
    this.notify();
  }

  /** loadIntegrationTasks() — VS Code always on, the rest opt-in (max 4). */
  loadIntegrationTasks() {
    for (const proto of INTEGRATION_AGENTS) {
      const shouldLoad =
        proto.id === "integration_claude" || this.settings.activeIntegrations.includes(proto.id);
      const idx = this.tasks.findIndex((t) => t.id === proto.id);
      if (shouldLoad && idx < 0) this.tasks.push({ ...proto, steps: [] });
      if (!shouldLoad && idx >= 0) this.tasks.splice(idx, 1);
    }
    // Order: integration_claude first, then agent_* pills (visible in slice(0,4)),
    // then other integrations in declaration order.
    const order = INTEGRATION_AGENTS.map((t) => t.id);
    this.tasks.sort((a, b) => {
      const isAgentA = a.id.startsWith("agent_");
      const isAgentB = b.id.startsWith("agent_");
      // integration_claude always first
      if (a.id === "integration_claude") return -1;
      if (b.id === "integration_claude") return 1;
      // agent_* before other integrations; preserve insertion order among themselves
      if (isAgentA && !isAgentB) return -1;
      if (isAgentB && !isAgentA) return 1;
      if (isAgentA && isAgentB) return 0;
      // both known integrations → declaration order
      return order.indexOf(a.id) - order.indexOf(b.id);
    });
    if (!this.focusId) this.focusId = "integration_claude";
    this.notify();
  }

  removeTask(id: string) {
    const idx = this.tasks.findIndex((t) => t.id === id);
    if (idx < 0) return;
    this.tasks.splice(idx, 1);
    if (this.focusId === id) this.focusId = this.tasks[0]?.id ?? "integration_claude";
    this.notify();
  }

  /** Creates a dynamic agent_ pill on first event; no-ops if it already exists.
   *  Inserted right after integration_claude so it appears in the visible slice(0,4). */
  upsertExternalAgent(id: string, name: string, color: string) {
    if (this.tasks.some((t) => t.id === id)) return;
    const at = this.tasks.findIndex((t) => t.id === "integration_claude") + 1;
    this.tasks.splice(at, 0, {
      id, name, color,
      state: "idle", stepIndex: 0, steps: [],
      source: "agent", isIntegration: false,
    });
    if (!this.focusId) this.focusId = id;
    this.notify();
  }

  toggleIntegration(id: string) {
    if (id === "integration_claude") return;
    const active = this.settings.activeIntegrations;
    if (active.includes(id)) {
      this.settings.activeIntegrations = active.filter((x) => x !== id);
      if (this.focusId === id) this.focusId = "integration_claude";
    } else {
      if (active.length >= 4) return;
      this.settings.activeIntegrations = [...active, id];
    }
    this.loadIntegrationTasks();
  }

  defaultView(): IslandViewName {
    return this.tasks.length === 0 ? "empty" : "overview";
  }
}

export const State = new AppState();
