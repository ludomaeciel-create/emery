// Emery as the senior engineer next to the student:
//
//   * a short log of each agent turn (what was asked, what it ran, what failed);
//   * "What just happened?" — a plain recap of the turn, with the real changes
//     (from the Undo snapshot) so it explains what was done, not what was said;
//   * the stuck detector — the same error or the same command over and over
//     means the agent is going in circles: Emery says so, finds a way out, and
//     "Fix it" hands that plan back to the agent.
//
// Every explanation is written for the student's level (core/level.ts).

import { Bridge } from "../core/bridge";
import { Sound } from "../core/sound";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { forReader } from "../core/level";
import { askFresh } from "../views/chat";
import type { Island } from "./island";

interface Turn {
  agentId: string;
  agent: string;
  project: string;
  prompt: string;
  steps: string[];
  failures: { step: string; error: string; sig: string }[];
  commands: Record<string, number>;
  errors: Record<string, number>;
  /** The stuck card was shown for this turn already. */
  warned: boolean;
  finished: boolean;
}

export interface StuckInfo {
  session: string;
  agentId: string;
  agent: string;
  project: string;
  /** "sameError" | "sameCommand" | "manyFailures" */
  reason: string;
  detail: string;
  count: number;
}

const turns = new Map<string, Turn>();
let island: Island | null = null;

/** Same error 3 times, same command 4 times, or 6 failures in one turn. */
const SAME_ERROR = 3;
const SAME_COMMAND = 4;
const MANY_FAILURES = 6;

export function setCoachIsland(i: Island) {
  island = i;
}

/** "Error: Cannot find module './x' at line 12" → a stable signature. */
function signature(error: string): string {
  const lines = error.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const line = lines.find((l) => /error|exception|failed|not found|cannot/i.test(l)) ?? lines[0] ?? "";
  return line.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").slice(0, 120);
}

function firstLine(error: string): string {
  const lines = error.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return (lines.find((l) => /error|exception|failed|not found|cannot/i.test(l)) ?? lines[0] ?? "").slice(0, 160);
}

function describe(tool: string, input: Record<string, unknown>): string {
  const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string) : "");
  const what = str("command") || str("file_path") || str("path") || str("url") || str("query") || str("pattern");
  return what ? `${tool}: ${what.slice(0, 200)}` : tool;
}

export function onPrompt(session: string, agentId: string, agent: string, project: string, prompt: string) {
  if (!session) return;
  turns.set(session, {
    agentId, agent, project, prompt: prompt.slice(0, 800), steps: [], failures: [],
    commands: {}, errors: {}, warned: false, finished: false,
  });
  // Keep only the recent sessions.
  if (turns.size > 12) turns.delete(turns.keys().next().value as string);
}

function turnFor(session: string, agentId: string, agent: string, project: string): Turn | null {
  if (!session) return null;
  let turn = turns.get(session);
  if (!turn || turn.finished) {
    // A turn we didn't see start (Emery opened mid-task, or the agent kept going).
    onPrompt(session, agentId, agent, project, turn?.prompt ?? "");
    turn = turns.get(session)!;
  }
  return turn;
}

export function onStep(session: string, agentId: string, agent: string, project: string, tool: string, input: Record<string, unknown>) {
  const turn = turnFor(session, agentId, agent, project);
  if (!turn) return;
  turn.steps.push(describe(tool, input));
  if (turn.steps.length > 40) turn.steps.shift();
  const cmd = typeof input.command === "string" ? input.command.trim() : "";
  if (cmd) {
    turn.commands[cmd] = (turn.commands[cmd] ?? 0) + 1;
    if (turn.commands[cmd] >= SAME_COMMAND) {
      stuck(session, turn, "sameCommand", cmd.slice(0, 120), turn.commands[cmd]);
    }
  }
}

export function onFailure(session: string, agentId: string, agent: string, project: string, tool: string, input: Record<string, unknown>, error: string) {
  const turn = turnFor(session, agentId, agent, project);
  if (!turn || !error.trim()) return;
  const sig = signature(error);
  turn.failures.push({ step: describe(tool, input), error: error.slice(0, 1500), sig });
  if (turn.failures.length > 15) turn.failures.shift();
  turn.errors[sig] = (turn.errors[sig] ?? 0) + 1;
  if (turn.errors[sig] >= SAME_ERROR) {
    stuck(session, turn, "sameError", firstLine(error), turn.errors[sig]);
  } else if (turn.failures.length >= MANY_FAILURES) {
    stuck(session, turn, "manyFailures", firstLine(error), turn.failures.length);
  }
}

export function onStop(session: string) {
  const turn = turns.get(session);
  if (turn) turn.finished = true;
}

/** True when the stuck card is about to show for this session (explainers stand back). */
export function isStuck(session: string | undefined): boolean {
  return !!session && !!turns.get(session)?.warned;
}

function stuck(session: string, turn: Turn, reason: string, detail: string, count: number) {
  if (turn.warned || State.paused) return;
  turn.warned = true;
  const info: StuckInfo = { session, agentId: turn.agentId, agent: turn.agent, project: turn.project, reason, detail, count };
  State.stuck = info;
  void Bridge.telegramNotify(t("stuck.phone", { agent: turn.agent, project: turn.project, why: stuckWhy(info) }));
  // Never over a permission card or the chat the student is typing in.
  if (State.pendingApproval || (State.mode === "expanded" && State.view === "prompt")) {
    State.setPillBadge(turn.agentId, "error");
    return;
  }
  Sound.play("question");
  island?.alert("stuck");
  State.notify();
}

/** The stuck reason in the student's language. */
export function stuckWhy(s: StuckInfo): string {
  return t(`stuck.${s.reason}`, { count: s.count, detail: s.detail });
}

/** The 💡 button on the stuck card: diagnose and propose a different approach. */
export function findWayOut() {
  const s = State.stuck;
  if (!s || !island) return;
  const turn = turns.get(s.session);
  const lastFailure = turn?.failures.at(-1);
  const why =
    s.reason === "sameError" ? `it hit the same error ${s.count} times`
    : s.reason === "sameCommand" ? `it ran the same command ${s.count} times`
    : `${s.count} of its steps failed`;
  const query =
    `My coding agent (${s.agent}) seems stuck: ${why}.\n` +
    (turn?.prompt ? `What I asked it: ${turn.prompt}\n` : "") +
    (turn ? `Its recent steps:\n${turn.steps.slice(-12).map((x) => `- ${x}`).join("\n")}\n` : "") +
    (turn?.failures.length ? `Recent errors:\n${turn.failures.slice(-3).map((f) => `- ${f.step}\n  ${f.error.slice(0, 600)}`).join("\n")}\n` : "") +
    "\nAs a senior engineer: say in one sentence why it keeps failing (the root cause, not the symptom). " +
    "Then give a different approach as short, clear instructions the agent can follow. " +
    "If something only I can do is missing (install a program, add a key, give a permission), say exactly what and how. " +
    forReader();
  const target = lastFailure
    ? { session: s.session, agent: s.agent, step: lastFailure.step, error: lastFailure.error }
    : { session: s.session, agent: s.agent, step: s.detail, error: s.detail };
  State.isPinned = false;
  const isl = island;
  void askFresh(query, t("stuck.shown", { agent: s.agent }), () => isl.alert("prompt"), target);
}

/** "💡 What happened?" on the finished card: a plain recap of the agent's turn. */
export async function explainTurn(agentId: string | undefined) {
  if (!island) return;
  const entries = [...turns.entries()].filter(([, tn]) => !agentId || tn.agentId === agentId);
  const [session, turn] = entries.at(-1) ?? [];
  if (!turn || !session) return;
  let diff = "";
  const changes = State.lastChanges;
  if (changes && changes.session === session) {
    diff = (await Bridge.snapshotPatch(changes.cwd, changes.snapshot).catch(() => "")) ?? "";
  }
  const query =
    `My coding agent (${turn.agent}) just finished working on my project "${turn.project}".\n` +
    (turn.prompt ? `What I asked: ${turn.prompt}\n` : "") +
    (turn.steps.length ? `What it did, step by step:\n${turn.steps.slice(-25).map((x) => `- ${x}`).join("\n")}\n` : "") +
    (turn.failures.length ? `Problems along the way:\n${turn.failures.slice(-4).map((f) => `- ${f.step}: ${firstLine(f.error)}`).join("\n")}\n` : "") +
    (diff ? `The exact changes it made (diff):\n\`\`\`diff\n${diff}\n\`\`\`\n` : "") +
    "\nExplain what just happened, like a senior engineer to a student:\n" +
    "1. In one or two sentences: what the agent did, and whether it did what I asked.\n" +
    "2. The main changes, file by file, in plain words (what each change is for — not line by line).\n" +
    "3. One thing worth learning from this, if there is one.\n" +
    "4. Anything that looks wrong, risky or unfinished — or say it looks fine.\n" +
    "Keep it short. " +
    forReader();
  const isl = island;
  void askFresh(query, t("recap.shown", { agent: turn.agent }), () => isl.alert("prompt"));
}

/** True when there is a turn to explain for this agent. */
export function hasTurn(agentId: string | undefined): boolean {
  return [...turns.values()].some((tn) => (!agentId || tn.agentId === agentId) && (tn.steps.length > 0 || !!tn.prompt));
}
