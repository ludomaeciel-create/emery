// Agent hook events and permission requests → island state.
// No terminal filter: on Windows the hook fires from any
// terminal (Windows Terminal, VS Code, PowerShell…) and all of them are handled.

import { Bridge, onEvent } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type GuardPause, type TurnChanges } from "../core/state";
import type { Island } from "./island";
import { askFresh, hasFixOffer } from "../views/chat";
import { t, tMaybe, lang } from "../core/i18n";
import * as journal from "../core/journal";
import { forReader } from "../core/level";
import { hardwareContext } from "../core/arduino";
import * as coach from "./coach";
import { AGENT_COLORS, agentDisplayName } from "../core/agents";

const CLAUDE_ID = "integration_claude";

/** Clears the approval card if no decision was made before the hook gave up. */
let pendingTimeout: number | null = null;

interface HookPayload {
  hook_event_name?: string;
  request_id?: string;
  session_id?: string;
  cwd?: string;
  message?: string;
  /** UserPromptSubmit carries `prompt`; `message` belongs to Notification/Stop. */
  prompt?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  /** Optional agent tag: lowercase, digits and hyphens, ≤ 24 chars. */
  emery_agent?: string;
  /** What a failed tool reported (PostToolUseFailure). */
  error?: string;
  /** stderr of a shell command, kept by the relay. */
  tool_stderr?: string;
}

// ── Error explainer ───────────────────────────────────────────────────────────

let lastExplainAt = 0;
let lastExplained = "";

/**
 * A command the agent ran just failed: ask the chat model to explain it in plain
 * words, in the user's language, and open the island on the answer. At most one
 * explanation every 20 s, never the same error twice in a row, and never while
 * the user is answering a permission request or typing in the chat.
 */
function explainFailure(island: Island, agent: string, payload: HookPayload, info: coach.FailureInfo | null) {
  const error = (payload.error ?? payload.tool_stderr ?? "").trim();
  if (!error) return;
  const now = Date.now();
  if (now - lastExplainAt < 20_000 || error === lastExplained) return;
  if (State.view === "approval" || State.view === "stuck" || (State.mode === "expanded" && State.view === "prompt")) return;
  if (coach.isStuck(payload.session_id)) return;
  lastExplainAt = now;
  lastExplained = error;

  const tool = payload.tool_name ?? "A step";
  const input = payload.tool_input ?? {};
  const what = typeof input.command === "string"
    ? input.command
    : typeof input.file_path === "string" ? input.file_path : JSON.stringify(input).slice(0, 400);
  const query =
    `My coding agent (${agent}) ran this ${tool} step and it failed.\n` +
    `Step: ${what.slice(0, 600)}\n` +
    `Error output:\n${error.slice(0, 1800)}\n\n` +
    "Explain in 2 to 5 short sentences: what went wrong, and the exact fix " +
    "(a command to run or what to change). If the agent will probably fix it by itself, say so. " +
    pastNote(info) +
    hardwareContext(error, what) +
    forReader();
  const seen = info?.seen;
  const shown = seen
    ? `📓 ${t(seen.how === "same" ? "journal.seenSame" : "journal.seenSimilar", { when: seenWhen(seen.entry.lastAt) })}\n${t("failed.shown", { tool, what: what.slice(0, 60) })}`
    : t("failed.shown", { tool, what: what.slice(0, 60) });
  Sound.play("error");
  const target = payload.session_id
    ? { session: payload.session_id, agent, step: what, error }
    : undefined;
  const remember = info ? (text: string) => journal.attachExplanation(info.journalId, text) : undefined;
  void askFresh(query, shown, () => island.alert("prompt"), target, remember);
}

/** "today", "yesterday", "Tue 7 Oct". */
function seenWhen(ms: number): string {
  return journal.whenWords(ms, lang(), t("journal.today"), t("journal.yesterday"));
}

/** What the journal knows about this error, for the explanation prompt. */
function pastNote(info: coach.FailureInfo | null): string {
  const seen = info?.seen;
  if (!seen) return "";
  const e = seen.entry;
  return (
    `\n\nThe student met ${seen.how === "same" ? "this same error" : "a very similar error"} before ` +
    `(${new Date(e.lastAt).toDateString()}, project "${e.project}", ${e.count} time${e.count > 1 ? "s" : ""}). ` +
    (e.fixedBy?.length ? `That time it was fixed by these steps: ${e.fixedBy.join(" → ")}. ` : "") +
    (e.explanation ? `What you told them then: "${e.explanation.slice(0, 600)}". ` : "") +
    "Start by reminding them in one short sentence that they've seen this before and what fixed it, " +
    "so they learn to recognise it. Then explain this case.\n"
  );
}

/** Which agent names are accepted. "claude" is reserved. */
function validateAgent(raw: string | undefined): string | null {
  if (!raw || raw.length > 24 || raw === "claude") return null;
  if (!/^[a-z0-9-]+$/.test(raw)) return null;
  return raw;
}

const FALLBACK_COLORS = ["#22C55E", "#EAB308", "#60A5FA", "#E879F9"];

function agentColor(name: string): string {
  if (AGENT_COLORS[name]) return AGENT_COLORS[name];
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (Math.imul(31, h) + name.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(h) % FALLBACK_COLORS.length];
}

const PROJECT_ALIASES: Record<string, string> = {
};

function aliasProjectName(name: string): string {
  return PROJECT_ALIASES[name.toLowerCase()] ?? name;
}

function lastPathComponent(p: string): string {
  const cleaned = p.replace(/[\\/]+$/, "");
  const idx = Math.max(cleaned.lastIndexOf("\\"), cleaned.lastIndexOf("/"));
  return idx >= 0 ? cleaned.slice(idx + 1) : cleaned;
}

/** What the agent is doing, in the user's language (i18n "tool.<name>"). */
function stepLabel(tool: string, input: Record<string, unknown>): string {
  const label = tMaybe(`tool.${tool}`) ?? tool;
  const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string) : null);
  const cmd = str("command");
  if (cmd) return `${label} · ${cmd.slice(0, 40)}`;
  const path = str("path");
  if (path) return `${label} · ${lastPathComponent(path)}`;
  const file = str("file_path");
  if (file) return `${label} · ${lastPathComponent(file)}`;
  const query = str("query");
  if (query) return `${label} · ${query.slice(0, 40)}`;
  return label;
}

/**
 * What the Allow button actually authorises. Approving "Write" tells you nothing
 * — approving `Write · C:\…\.env` tells you everything, and the difference is
 * the whole point of approving from the island rather than blind.
 *
 * Ordered by how specific the field is, so an unfamiliar tool still shows
 * whatever identifying string it carries instead of falling back to its name.
 */
const APPROVAL_FIELDS = [
  "command", // Bash, PowerShell
  "file_path", // Write, Edit, MultiEdit, NotebookEdit
  "path", // Read, LS
  "url", // WebFetch
  "query", // WebSearch
  "pattern", // Glob, Grep
  "prompt", // Task
] as const;

function approvalTarget(tool: string, input: Record<string, unknown>): string {
  for (const field of APPROVAL_FIELDS) {
    const value = input[field];
    if (typeof value === "string" && value.trim()) {
      return `${tool} · ${value.trim()}`;
    }
  }
  return tool;
}

function upsert(projectName: string, cwd: string) {
  const t = State.tasks.find((x) => x.id === CLAUDE_ID);
  if (!t) return;
  t.name = projectName;
  if (cwd) t.sessionCwd = cwd;
}

function clearSession() {
  const t = State.tasks.find((x) => x.id === CLAUDE_ID);
  if (!t) return;
  t.steps = [];
  t.stepIndex = 0;
  t.name = "VS Code";
  t.pillBadge = null;
}

/** Why Emery paused a step, in the user's language. */
export function guardWhy(g: GuardPause): string {
  const p = g.pause;
  if (p.kind === "secret") {
    const first = p.secrets[0];
    if (!first) return t("guard.fixTip");
    return first.kind === "secrets file"
      ? t("guard.secretFile", { file: first.file })
      : t("guard.secret", { kind: first.kind, file: first.file, preview: first.preview });
  }
  return t(`risk.${p.key}`, { file: p.file });
}

/** The danger meter as one line: "🔴 Risky — Deletes files for good". */
export function meterLine(level: string, key: string, file: string): string {
  return `${t(`risk.${level}`)} — ${t(`risk.${key}`, { file })}`;
}

function agentNameOf(agent: string): string {
  return agentDisplayName(agent);
}

export function registerHookHandlers(island: Island) {
  coach.setCoachIsland(island);
  void onEvent<HookPayload>("hook", (payload) => handleHook(island, payload));

  // Emery paused a risky step or a commit holding a key.
  void onEvent<GuardPause>("guard", (g) => {
    if (State.paused) return;
    State.guardPause = g;
    const why = guardWhy(g);
    const agentId = State.sessionAgent[g.session] ?? (g.agent ? `agent_${g.agent}` : CLAUDE_ID);
    const project = State.tasks.find((x) => x.id === agentId)?.name ?? "";
    void Bridge.telegramNotify(t("guard.phone", { agent: agentNameOf(g.agent), project, why }));
    Sound.play("approval");
    const show = () => {
      // Claude Code asks for permission next; its card carries the reason.
      if (State.pendingApproval) return;
      State.isPinned = true;
      island.alert("guard");
      State.notify();
    };
    if (g.agent) show();
    else window.setTimeout(show, 1500);
  });

  // What the agent changed this turn: the finished card offers Undo.
  void onEvent<TurnChanges>("changes", (c) => {
    c.agentId = State.sessionAgent[c.session];
    State.lastChanges = c;
    State.notify();
  });
  // Allow / Deny pressed on the phone (Telegram).
  void onEvent<{ requestId: string; decision: string }>("approval-decided", (e) =>
    island.decidedElsewhere(e.requestId, e.decision),
  );
}

/** Agent name for alerts. */
function agentLabel(validAgent: string | null): string {
  return agentDisplayName(validAgent);
}

function handleHook(island: Island, payload: HookPayload) {
  if (State.paused) {
    // Silence here used to cost Claude Code nearly two minutes: the relay waited
    // for a decision from an island that had already decided not to look. Say so,
    // and the terminal takes the question immediately.
    if (payload.request_id) void Bridge.approvalDecline(payload.request_id);
    return;
  }

  const name = payload.hook_event_name ?? "";
  const cwd = payload.cwd ?? "";
  const raw = lastPathComponent(cwd);
  const projectName = aliasProjectName(raw || "Session");

  // Route to the right pill. Valid emery_agent → dynamic "agent_<name>" pill.
  // "claude" is reserved; absent or invalid → Claude Code pill unchanged.
  const validAgent = validateAgent(payload.emery_agent);
  const agentId = validAgent ? `agent_${validAgent}` : CLAUDE_ID;
  const isExternalAgent = validAgent !== null;

  const focused = State.focusId === agentId;
  if (payload.session_id) State.sessionAgent[payload.session_id] = agentId;
  if (cwd) State.lastCwd = cwd;

  /** Alerts force the island open; work events only reveal the compact island. */
  const surface = (view: Parameters<Island["alert"]>[0], isAlert: boolean) => {
    if (State.mode === "expanded") {
      if (isAlert) island.setView(view);
    } else if (isAlert) {
      island.alert(view);
    } else if (State.mode === "hidden") {
      island.reveal();
    }
  };

  /** Ensure the agent pill exists (no-op for Claude Code). */
  const ensurePill = () => {
    if (isExternalAgent) {
      State.upsertExternalAgent(agentId, agentDisplayName(validAgent), agentColor(validAgent!));
    } else {
      upsert(projectName, cwd);
    }
  };

  switch (name) {
    case "SessionStart":
      ensurePill();
      surface("overview", false);
      Sound.play("work");
      break;

    case "UserPromptSubmit": {
      ensurePill();
      State.updateTask(agentId, "thinking");
      // The field is `prompt`; reading `message` meant this step was always blank.
      const asked = payload.prompt ?? payload.message;
      coach.onPrompt(payload.session_id ?? "", agentId, agentLabel(validAgent), projectName, asked ?? "", cwd);
      coach.checkPrompt(payload.session_id ?? "", agentLabel(validAgent), asked ?? "");
      if (asked) State.appendStep(agentId, asked.slice(0, 60));
      surface("overview", false);
      break;
    }

    case "PreToolUse": {
      ensurePill();
      State.updateTask(agentId, "working");
      const tool = payload.tool_name ?? "Tool";
      State.appendStep(agentId, stepLabel(tool, payload.tool_input ?? {}));
      coach.onStep(payload.session_id ?? "", agentId, agentLabel(validAgent), projectName, tool, payload.tool_input ?? {});
      surface("overview", false);
      break;
    }

    case "PostToolUse":
      State.updateTask(agentId, "working");
      break;

    case "PostToolUseFailure":
      State.updateTask(agentId, "working");
      State.appendStep(agentId, t("step.failed"));
      const info = coach.onFailure(
        payload.session_id ?? "", agentId, agentLabel(validAgent), projectName,
        payload.tool_name ?? "Tool", payload.tool_input ?? {}, payload.error ?? payload.tool_stderr ?? "",
      );
      explainFailure(island, agentLabel(validAgent), payload, info);
      break;

    case "Notification": {
      const message = payload.message ?? "";
      const lower = message.toLowerCase();
      if (lower.includes("rate limit") || lower.includes("limite d")) {
        State.updateTask(agentId, "ratelimit");
        Sound.play("rate");
      } else if (message.endsWith("?")) {
        void Bridge.telegramNotify(`🐙 ${t("question.who", { agent: agentLabel(validAgent) })}\n${message}`);
        State.updateTask(agentId, "question");
        State.appendStep(agentId, message);
      }
      break;
    }

    case "Stop": {
      State.updateTask(agentId, "finished");
      coach.onStop(payload.session_id ?? "");
      if (payload.message) State.appendStep(agentId, payload.message.slice(0, 60));
      const last = State.tasks.find((x) => x.id === agentId)?.steps.at(-1);
      void Bridge.telegramNotify(
        `🐙 ${t("finished.who", { agent: agentLabel(validAgent) })} · ${projectName}${last ? `\n${last}` : ""}`,
      );
      Sound.play("finish");
      // Emery is offering a fix for this session: keep the chat on screen —
      // the relay is holding this stop for the Fix it button.
      if (hasFixOffer(payload.session_id) && State.view === "prompt") State.setPillBadge(agentId, "finished");
      else if (focused) surface("finished", true);
      else State.setPillBadge(agentId, "finished");
      window.setTimeout(() => {
        if (isExternalAgent) {
          State.removeTask(agentId);
        } else {
          State.updateTask(agentId, "idle");
          State.setPillBadge(agentId, null);
        }
      }, 5200);
      break;
    }

    case "StopFailure":
      void Bridge.telegramNotify(`🐙 ${agentLabel(validAgent)} · ${projectName}\n⛔ ${t("error.session")}`);
      State.updateTask(agentId, "error");
      Sound.play("error");
      if (focused) surface("error", true);
      else State.setPillBadge(agentId, "error");
      break;

    case "SessionEnd":
      if (isExternalAgent) {
        State.removeTask(agentId);
      } else {
        State.updateTask(agentId, "idle");
        clearSession();
      }
      break;

    case "SubagentStart":
      State.appendStep(agentId, t("step.subagent"));
      break;

    case "SubagentStop":
      State.appendStep(agentId, t("step.subagentDone"));
      break;

    case "PermissionRequest": {
      // External agents do not get an approval card — showing one would look like
      // a Claude Code request. Decline immediately so the agent re-asks in its
      // terminal. Approval support for other agents will come with Codex support.
      if (isExternalAgent) {
        if (payload.request_id) void Bridge.approvalDecline(payload.request_id);
        break;
      }

      const requestId = payload.request_id ?? "";
      // One card, one request. A second one must never quietly replace the first
      // — that would leave a human staring at request B while request A waits for
      // a decision nobody can give. Hand it straight back to the terminal.
      if (State.pendingApproval && State.pendingApproval.requestId !== requestId) {
        if (requestId) void Bridge.approvalDecline(requestId);
        break;
      }
      upsert(projectName, cwd);
      if (pendingTimeout != null) window.clearTimeout(pendingTimeout);
      const tool = payload.tool_name ?? "Tool";
      const input = payload.tool_input ?? {};
      State.pendingApproval = {
        requestId,
        sessionId: payload.session_id ?? "",
        tool,
        command: approvalTarget(tool, input),
      };
      // Emery paused this very command a moment ago: say why on the card.
      const g = State.guardPause;
      if (g && typeof input.command === "string" && g.pause.command === input.command) {
        State.pendingApproval.why = guardWhy(g);
      }
      // The relay's short ack window closes in 800 ms; everything below this
      // line is synchronous, so the card really is up by the time it lands.
      if (requestId) void Bridge.approvalAck(requestId);
      // The danger meter arrives a moment later, on the card and on the phone.
      void Bridge.riskOf(tool, input, cwd).then((risk) => {
        const card = State.pendingApproval;
        if (risk && card?.requestId === requestId) {
          card.risk = risk;
          State.notify();
        }
        if (!requestId) return;
        const meter = card?.why
          ? `${t("risk.high")} — ${card.why}`
          : risk ? meterLine(risk.level, risk.key, risk.file) : "";
        void Bridge.telegramApproval(
          requestId,
          `🐙 Claude Code ${t("approval.who")} · ${projectName}\n${approvalTarget(tool, input)}${meter ? `\n${meter}` : ""}`,
        );
      });
      State.updateTask(CLAUDE_ID, "approval");
      State.isPinned = true;
      Sound.play("approval");
      if (focused) {
        island.alert("approval");
      } else {
        // Another agent holds the view, so the card would yank it away. The badge
        // is the signal instead — but it has to be on screen for that to mean
        // anything, hence the reveal. We just told the relay a human can act.
        State.setPillBadge(CLAUDE_ID, "approval");
        island.reveal();
      }
      // Emery answers within 108 s or not at all; after that the terminal has
      // taken over and the card would be lying.
      pendingTimeout = window.setTimeout(() => {
        pendingTimeout = null;
        if (!State.pendingApproval) return;
        State.pendingApproval = null;
        State.isPinned = false;
        island.dropPin();
        State.updateTask(CLAUDE_ID, "working");
        State.setPillBadge(CLAUDE_ID, null);
        if (State.view === "approval") island.setView(State.defaultView());
        State.notify();
      }, 110_000);
      break;
    }

    default:
      break;
  }
  State.notify();
}
