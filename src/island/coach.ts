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
import { hardwareContext } from "../core/arduino";
import { askFresh, setMapHandler } from "../views/chat";
import * as journal from "../core/journal";
import type { Island } from "./island";
import { rememberWork } from "../core/memory";
import * as notebook from "./notebook";
import { pickExercise, sameCode } from "./exercise";

interface Turn {
  agentId: string;
  agent: string;
  project: string;
  /** The folder the agent works in (for the project notebook). */
  cwd: string;
  prompt: string;
  steps: string[];
  failures: { step: string; error: string; sig: string; journalId: string; after: string[] }[];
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
  notebook.setNotebookIsland(i);
  setMapHandler(() => void explainProject());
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

export function onPrompt(session: string, agentId: string, agent: string, project: string, prompt: string, cwd = "") {
  if (!session) return;
  const folder = cwd || turns.get(session)?.cwd || State.lastCwd || "";
  // Back on a project after a while: where you stopped, what's next.
  // Only for a request we saw arrive (hooks pass the folder), not a turn picked up midway.
  if (prompt.trim() && cwd) notebook.onSessionPrompt(session, folder);
  turns.set(session, {
    agentId, agent, project, cwd: folder, prompt: prompt.slice(0, 800), steps: [], failures: [],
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
  const step = describe(tool, input);
  turn.steps.push(step);
  if (turn.steps.length > 40) turn.steps.shift();
  // What the agent does after an error is, if it works, how the error got fixed.
  for (const f of turn.failures) if (f.after.length < 6) f.after.push(step);
  const cmd = typeof input.command === "string" ? input.command.trim() : "";
  if (cmd) {
    turn.commands[cmd] = (turn.commands[cmd] ?? 0) + 1;
    if (turn.commands[cmd] >= SAME_COMMAND) {
      stuck(session, turn, "sameCommand", cmd.slice(0, 120), turn.commands[cmd]);
    }
  }
}

export interface FailureInfo {
  journalId: string;
  /** An earlier time this error (or one like it) was explained or fixed. */
  seen: journal.Seen | null;
}

export function onFailure(session: string, agentId: string, agent: string, project: string, tool: string, input: Record<string, unknown>, error: string): FailureInfo | null {
  const turn = turnFor(session, agentId, agent, project);
  if (!turn || !error.trim()) return null;
  const sig = signature(error);
  const step = describe(tool, input);
  // Look before recording, so "seen before" means an earlier time.
  const seen = journal.seenBefore(error);
  const journalId = journal.recordError(error, step, agent, project);
  // The same error again: what came after the last one didn't fix it.
  for (const f of turn.failures) if (f.journalId === journalId) f.after = [];
  // The failing step itself was the last one logged; the fix comes after it.
  turn.failures.push({ step, error: error.slice(0, 1500), sig, journalId, after: [] });
  if (turn.failures.length > 15) turn.failures.shift();
  turn.errors[sig] = (turn.errors[sig] ?? 0) + 1;
  if (turn.errors[sig] >= SAME_ERROR) {
    stuck(session, turn, "sameError", firstLine(error), turn.errors[sig]);
  } else if (turn.failures.length >= MANY_FAILURES) {
    stuck(session, turn, "manyFailures", firstLine(error), turn.failures.length);
  }
  return { journalId, seen };
}

export function onStop(session: string) {
  const turn = turns.get(session);
  if (!turn) return;
  if (!turn.finished) {
    // Emery's memory: what was built, kept three months.
    rememberWork({
      agent: turn.agent,
      project: turn.project,
      request: turn.prompt,
      steps: turn.steps,
      problems: turn.failures.length,
    });
    // The project notebook: this folder's page, followed across days.
    notebook.afterTurn(turn.cwd || State.lastCwd || "", turn.project, turn.prompt, turn.steps, turn.failures.map((f) => `${f.step}: ${firstLine(f.error)}`));
  }
  turn.finished = true;
  // Errors the agent got past: remember how, for next time.
  const last = new Map<string, string[]>();
  for (const f of turn.failures) last.set(f.journalId, f.after);
  for (const [id, after] of last) {
    if (after.length > 0) journal.markFixed(id, after);
  }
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
    hardwareContext(lastFailure?.error ?? s.detail, lastFailure?.step ?? "") +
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

// ── Understand-your-code quiz ─────────────────────────────────────────────────

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface QuizState {
  project: string;
  questions: QuizQuestion[];
  index: number;
  /** The option picked for the current question, or -1. */
  picked: number;
  score: number;
  done: boolean;
  /** Right or wrong, per question answered. */
  results?: boolean[];
  /** Called once at the end (study decks reschedule their cards). */
  onDone?: (results: boolean[]) => void;
}

/** "🧠 Quiz me": three questions on what the agent just built. */
export async function quizTurn(agentId: string | undefined) {
  if (!island) return;
  const entries = [...turns.entries()].filter(([, tn]) => !agentId || tn.agentId === agentId);
  const [session, turn] = entries.at(-1) ?? [];
  if (!turn || !session) return;
  State.noteMessage = t("quiz.writing");
  State.noteSticky = false;
  State.isPinned = true;
  island.alert("note");
  State.stateOverride = "thinking";
  State.notify();
  try {
    let diff = "";
    const changes = State.lastChanges;
    if (changes && changes.session === session) {
      diff = (await Bridge.snapshotPatch(changes.cwd, changes.snapshot).catch(() => "")) ?? "";
    }
    const material =
      (turn.prompt ? `What the student asked the agent: ${turn.prompt}\n` : "") +
      (turn.steps.length ? `What the agent did:\n${turn.steps.slice(-20).map((x) => `- ${x}`).join("\n")}\n` : "") +
      (diff ? `The code changes:\n${diff}\n` : "");
    const raw = await Bridge.quizMake(material, forReader());
    const questions = (JSON.parse(raw) as QuizQuestion[])
      .filter((q) => q.q && Array.isArray(q.options) && q.options.length >= 2)
      .slice(0, 3)
      .map((q) => ({ ...q, answer: Math.min(Math.max(0, Number(q.answer) || 0), q.options.length - 1) }));
    if (questions.length === 0) throw new Error(t("quiz.failed"));
    State.quiz = { project: turn.project, questions, index: 0, picked: -1, score: 0, done: false };
    State.stateOverride = null;
    island.alert("quiz");
    State.isPinned = true;
    Sound.play("question");
  } catch (err) {
    State.stateOverride = null;
    State.isPinned = false;
    State.noteMessage = String(err).replace(/^Error:\s*/, "");
    Sound.play("error");
    island.setView("note");
  }
  State.notify();
}

/** An answer was picked on the quiz card. */
export function quizPick(option: number) {
  const quiz = State.quiz;
  if (!quiz || quiz.done || quiz.picked >= 0) return;
  quiz.picked = option;
  const right = option === quiz.questions[quiz.index].answer;
  if (right) quiz.score += 1;
  (quiz.results ??= []).push(right);
  Sound.play(right ? "proud" : "blip");
  State.notify();
}

/** Next question, or the score at the end. */
export function quizNext() {
  const quiz = State.quiz;
  if (!quiz) return;
  if (quiz.index + 1 < quiz.questions.length) {
    quiz.index += 1;
    quiz.picked = -1;
  } else if (!quiz.done) {
    quiz.done = true;
    journal.recordQuiz(quiz.project, quiz.score, quiz.questions.length);
    quiz.onDone?.(quiz.results ?? []);
    Sound.play(quiz.score === quiz.questions.length ? "love" : "finish");
  }
  State.notify();
}

// ── Your turn: the agent built it, now the student writes a piece ──────────────

export interface TryState {
  project: string;
  file: string;
  before: string;
  answer: string;
  after: string;
  hint: string;
  showHint: boolean;
  showAnswer: boolean;
  result: "" | "checking" | "right" | "close" | "wrong";
  feedback: string;
  /** Which exercise of this diff ("Another one" moves on). */
  skip: number;
  /** Counted in the learning journal already. */
  scored: boolean;
  diff: string;
}

/** A first hint that needs no AI: how the hidden code starts. */
function offlineHint(answer: string): string {
  const first = answer.split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";
  const lines = answer.split(/\r?\n/).filter((l) => l.trim()).length;
  return t("try.startsWith", { start: first.slice(0, Math.min(14, Math.ceil(first.length / 3))), lines });
}

function setExercise(project: string, diff: string, skip: number): boolean {
  const ex = pickExercise(diff, skip);
  if (!ex) return false;
  State.tryit = { project, ...ex, hint: offlineHint(ex.answer), showHint: false, showAnswer: false, result: "", feedback: "", skip, scored: false, diff };
  void betterHint();
  return true;
}

/** A real hint from the AI (what the hidden lines must do), when there is one. */
async function betterHint() {
  const ex = State.tryit;
  if (!ex) return;
  const prompt =
    `A student is practising on code their coding agent just wrote, in ${ex.file}. These lines are hidden:\n${ex.answer}\n` +
    `Code above the gap:\n${ex.before}\nCode below the gap:\n${ex.after}\n` +
    'Reply with JSON only: {"hint": "one or two sentences saying what the hidden lines must do and which tool or function helps, without giving the code"}. ' +
    forReader();
  try {
    const raw = await Bridge.aiJson(prompt);
    const hint = (JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { hint?: string }).hint?.trim();
    if (hint && State.tryit === ex) {
      ex.hint = hint;
      State.notify();
    }
  } catch {
    /* the offline hint stays */
  }
}

/** "✍️ Your turn" on the finished card. */
export async function tryTurn(agentId: string | undefined) {
  if (!island) return;
  const entries = [...turns.entries()].filter(([, tn]) => !agentId || tn.agentId === agentId);
  const [session, turn] = entries.at(-1) ?? [];
  if (!turn || !session) return;
  const changes = State.lastChanges;
  const diff =
    changes && changes.session === session ? ((await Bridge.snapshotPatch(changes.cwd, changes.snapshot).catch(() => "")) ?? "") : "";
  if (!diff || !setExercise(turn.project, diff, 0)) {
    State.noteMessage = t("try.noCode");
    State.noteSticky = false;
    island.alert("note");
    Sound.play("blip");
    State.notify();
    return;
  }
  State.isPinned = true;
  island.alert("tryit");
  Sound.play("question");
  State.notify();
}

function score(right: boolean) {
  const ex = State.tryit;
  if (!ex || ex.scored) return;
  ex.scored = true;
  journal.recordQuiz(ex.project, right ? 1 : 0, 1);
}

/** "Check": the same code passes at once; anything else is judged by the AI. */
export async function tryCheck(attempt: string) {
  const ex = State.tryit;
  if (!ex || !attempt.trim() || ex.result === "checking") return;
  if (sameCode(attempt, ex.answer)) {
    ex.result = "right";
    ex.feedback = "";
    score(true);
    Sound.play("proud");
    State.notify();
    return;
  }
  ex.result = "checking";
  State.notify();
  const prompt =
    `A student is practising on code their coding agent wrote, in ${ex.file}.\nCode above the gap:\n${ex.before}\n` +
    `The agent's lines for the gap:\n${ex.answer}\nCode below the gap:\n${ex.after}\n` +
    `The student wrote for the gap:\n${attempt.slice(0, 3000)}\n` +
    'Judge whether the student\'s lines would work in that place. Reply with JSON only: {"verdict": "right" | "close" | "wrong", ' +
    '"feedback": "one or two encouraging sentences: what is good, and the one thing to fix if any, without writing the full answer"}. ' +
    '"right" = works the same (different style or names are fine), "close" = small mistake (typo, missing bracket), "wrong" = does something else. ' +
    forReader();
  try {
    const raw = await Bridge.aiJson(prompt);
    const v = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { verdict?: string; feedback?: string };
    if (State.tryit !== ex) return;
    ex.result = v.verdict === "right" ? "right" : v.verdict === "close" ? "close" : "wrong";
    ex.feedback = (v.feedback ?? "").trim();
    if (ex.result === "right") score(true);
    Sound.play(ex.result === "right" ? "proud" : "blip");
  } catch {
    // No AI to judge: it isn't the same code, so show how it differs.
    if (State.tryit !== ex) return;
    ex.result = "wrong";
    ex.feedback = t("try.offline");
    Sound.play("blip");
  }
  State.notify();
}

export function tryShowHint() {
  if (!State.tryit) return;
  State.tryit.showHint = true;
  State.notify();
}

export function tryShowAnswer() {
  if (!State.tryit) return;
  State.tryit.showAnswer = true;
  score(false);
  State.notify();
}

/** "Another one": the next piece of the same changes. */
export function tryAnother() {
  const ex = State.tryit;
  if (!ex) return;
  setExercise(ex.project, ex.diff, ex.skip + 1);
  State.notify();
}

// ── Prompt coach ──────────────────────────────────────────────────────────────

export interface PromptTip {
  session: string;
  agent: string;
  prompt: string;
  /** "short" | "vague" */
  reason: string;
}

const VAGUE = [
  /\b(fix it|fix this|make it work|it doesn'?t work|does not work|not working|doesn'?t run|broken|it'?s wrong|help me|any idea)\b/i,
  /\b(ça marche pas|ca marche pas|marche pas|ne marche pas|ça bug|répare|corrige ça|aide[- ]moi)\b/i,
  /\b(no funciona|arréglalo|arreglalo|ayúdame|ayudame)\b/i,
  /\b(não funciona|nao funciona|conserta|arruma isso|me ajuda)\b/i,
];
let lastTipAt = 0;

/** Why this request might confuse an agent, or null when it looks clear. */
export function vagueness(prompt: string): string | null {
  const p = prompt.trim();
  if (!p || p.startsWith("/")) return null;
  // Code, file names, error text or long requests are specific enough.
  if (/[`{};]|\w\.\w{1,5}\b|error:|exception|line \d/i.test(p) || p.length > 140) return null;
  const words = p.split(/\s+/).filter(Boolean).length;
  if (VAGUE.some((r) => r.test(p))) return "vague";
  if (words <= 3) return "short";
  return null;
}

/** A new request reached the agent: a gentle tip when it is too vague. */
export function checkPrompt(session: string, agent: string, prompt: string) {
  const level = State.settings.learnerLevel ?? "beginner";
  if (!State.settings.promptTips || level === "pro" || State.paused) return;
  const reason = vagueness(prompt);
  if (!reason || Date.now() - lastTipAt < 10 * 60_000) return;
  // Never over something the student is in the middle of.
  if (State.pendingApproval || State.isPinned || (State.mode === "expanded" && State.view === "prompt")) return;
  lastTipAt = Date.now();
  State.promptTip = { session, agent, prompt: prompt.slice(0, 600), reason };
  island?.alert("tip");
  State.notify();
}

/** "✍️ Help me say it better": a clearer request, sendable to the agent. */
export function improvePrompt() {
  const tip = State.promptTip;
  if (!tip || !island) return;
  const turn = turns.get(tip.session);
  const recent = turn?.failures.at(-1);
  const query =
    `I asked my coding agent (${tip.agent}): "${tip.prompt}"\n` +
    (turn?.project ? `Project: ${turn.project}\n` : "") +
    (recent ? `The last error it saw: ${firstLine(recent.error)}\n` : "") +
    "\nAs a senior engineer coaching me: in one sentence, say what an agent needs that my request is missing " +
    "(the goal, what I expected vs what happened, where, any limits). Then write a clearer version of my request " +
    "that the agent can act on. Use only what is known; where a detail is unknown, tell the agent how to find it " +
    "(for example: read the error in the terminal first, then …). Put the clearer request last, on its own. " +
    forReader();
  const target = { session: tip.session, agent: tip.agent, step: tip.prompt, error: "", kind: "prompt" as const };
  State.isPinned = false;
  const isl = island;
  void askFresh(query, t("coachp.shown"), () => isl.alert("prompt"), target);
}

// ── Project map ───────────────────────────────────────────────────────────────

/** "🗺 Explain this project": the folder the agent works in, or one you pick. */
export async function explainProject() {
  if (!island) return;
  let cwd = State.lastCwd;
  if (!cwd) cwd = (await Bridge.pickFolder().catch(() => null)) ?? "";
  if (!cwd) return;
  try {
    const overview = await Bridge.projectOverview(cwd);
    const name = cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? cwd;
    const query =
      `${overview}\n\n` +
      "Explain this project to me like a senior engineer showing a new team member around:\n" +
      "1. What it is and what it does, in two sentences.\n" +
      "2. How it's organised: the role of each main folder and key file.\n" +
      "3. How to run it (the commands), if the files say.\n" +
      "4. Where I should start reading to understand it.\n" +
      "5. Anything that looks missing or risky (no README, no .gitignore, secrets in files, no tests).\n" +
      "Keep it short and structured. " +
      forReader();
    const isl = island;
    void askFresh(query, t("map.shown", { name }), () => isl.alert("prompt"));
  } catch (err) {
    State.noteMessage = String(err).replace(/^Error:\s*/, "");
    Sound.play("error");
    island.alert("note");
  }
}
