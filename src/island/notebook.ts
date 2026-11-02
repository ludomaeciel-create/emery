// The project notebook in action:
//
//   • Welcome back — the first request of a new session in a folder Emery
//     knows says where the student stopped last time and what comes next.
//   • After each agent turn the page is updated at once (no AI needed), and a
//     few minutes after the work goes quiet Emery writes a two-line summary:
//     "where you stopped" and "next step". One AI call per burst of work, not
//     per turn, so the free limit isn't spent on bookkeeping.
//
// The data lives in Emery's memory (core/memory.ts), on this PC.

import { Bridge } from "../core/bridge";
import { State } from "../core/state";
import { t, lang } from "../core/i18n";
import { forReader } from "../core/level";
import { Sound } from "../core/sound";
import { cleanRequest, noteTurn, projectNote, setProjectSummary, type ProjectNote } from "../core/memory";
import type { Island } from "./island";

/** A project untouched this long gets a "welcome back". */
const AWAY_MS = 2 * 60 * 60_000;
/** Summarise once the agent has been quiet this long. */
const QUIET_MS = 3 * 60_000;

let island: Island | null = null;
const greeted = new Set<string>();
const timers = new Map<string, number>();
/** What happened since the last summary, per project (for the next one). */
const pending = new Map<string, { steps: string[]; problems: string[] }>();

export function setNotebookIsland(i: Island) {
  island = i;
}

function whenWords(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return t("journal.today");
  if (days === 1) return t("journal.yesterday");
  return new Date(ms).toLocaleDateString(lang(), { weekday: "long", day: "numeric", month: "short" });
}

/** The text of the welcome-back card. */
export function welcomeText(note: ProjectNote): string {
  const lines = [t("nb.welcome", { project: note.name, when: whenWords(note.lastAt), stopped: note.stopped || "…" })];
  if (note.next) lines.push(t("nb.next", { next: note.next }));
  return lines.join("\n");
}

/** A request reached an agent. On the first one of a session, maybe say welcome back. */
export function onSessionPrompt(session: string, cwd: string) {
  if (!session || greeted.has(session)) return;
  greeted.add(session);
  if (greeted.size > 50) greeted.delete(greeted.values().next().value as string);
  const note = projectNote(cwd);
  if (!note || Date.now() - note.lastAt < AWAY_MS || !note.stopped || !island) return;
  // Never over something the student is in the middle of.
  if (State.pendingApproval || State.isPinned || (State.mode === "expanded" && State.view === "prompt")) return;
  State.noteMessage = welcomeText(note);
  State.noteSticky = false;
  island.alert("note");
  Sound.play("peek");
  State.notify();
}

/** An agent turn ended: update the page now, summarise once things go quiet. */
export function afterTurn(cwd: string, name: string, request: string, steps: string[], problems: string[]) {
  const note = noteTurn(cwd, name, request, steps, problems.length);
  if (!note) return;
  const p = pending.get(note.key) ?? { steps: [], problems: [] };
  if (request.trim()) p.steps.push(`Asked: ${cleanRequest(request).slice(0, 300)}`);
  p.steps.push(...steps.slice(-15));
  p.problems.push(...problems.slice(-3));
  p.steps = p.steps.slice(-40);
  p.problems = p.problems.slice(-6);
  pending.set(note.key, p);
  const old = timers.get(note.key);
  if (old != null) window.clearTimeout(old);
  timers.set(
    note.key,
    window.setTimeout(() => {
      timers.delete(note.key);
      void summarize(note.key, cwd);
    }, QUIET_MS),
  );
}

async function summarize(key: string, cwd: string) {
  const note = projectNote(cwd);
  const p = pending.get(key);
  if (!note || !p) return;
  pending.delete(key);
  const prompt =
    `You keep a student's project notebook for the project "${note.name}".\n` +
    (note.summarizedAt ? `Notebook so far — where they stopped: ${note.stopped}\nNext step written then: ${note.next}\n` : "") +
    `Their recent requests to their coding agent (newest first):\n${note.recent.slice(0, 8).map((r) => `- ${r.request}`).join("\n")}\n` +
    `What the agent did in the latest work:\n${p.steps.map((s) => `- ${s}`).join("\n")}\n` +
    (p.problems.length ? `Problems it hit:\n${p.problems.map((e) => `- ${e}`).join("\n")}\n` : "") +
    "\nReply with JSON only: " +
    '{"stopped": "one or two sentences: what the project can do now and where the work stopped (unfinished parts, open errors)", ' +
    '"next": "one concrete next step the student could ask their agent, as a short request"}. ' +
    "Use only what is written above. \"stopped\" describes only work that was really done or started in the steps above; " +
    "never present an idea for later as unfinished or pending work (that belongs in \"next\"). " +
    forReader();
  try {
    const raw = await Bridge.aiJson(prompt);
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { stopped?: string; next?: string };
    if (parsed.stopped?.trim()) setProjectSummary(key, parsed.stopped.trim(), (parsed.next ?? "").trim());
  } catch {
    // No AI right now (limit, offline): the page keeps the last request. Retry with the next turn.
    const again = pending.get(key) ?? { steps: [], problems: [] };
    pending.set(key, { steps: [...p.steps, ...again.steps].slice(-40), problems: [...p.problems, ...again.problems].slice(-6) });
  }
}
