// Emery on your phone: messages you send to your Telegram bot arrive here.
//
//   status        → what your coding agents are doing, right now
//   note: …       → a note saved on the PC (Documents\Emery Notes)
//   /new          → a fresh conversation
//   anything else → answered by the chat AI, in a conversation of its own
//
// Only your own chat reaches this (Rust drops every other chat).

import { Bridge, onEvent } from "../core/bridge";
import { State } from "../core/state";
import { t, tMaybe, promptLanguage } from "../core/i18n";

const NOTE = /^\s*(?:\/note|note|nota|notes|ملاحظة)\s*[:：\-]?\s+([\s\S]+)$/i;

function agentName(id: string): string {
  if (id === "agent_gemini") return "Gemini CLI";
  if (id.startsWith("agent_")) return id.slice(6);
  return "Claude Code";
}

/** Plain-words status of every coding agent Emery is watching. */
export function statusText(): string {
  const agents = State.tasks.filter(
    (task) => (task.id === "integration_claude" || task.id.startsWith("agent_")) &&
      (task.state !== "idle" || task.steps.length > 0),
  );
  if (agents.length === 0 && !State.pendingApproval) return t("phone.nothing");
  const lines = [t("phone.statusTitle")];
  for (const a of agents) {
    const state = tMaybe(`state.${a.state}`) ?? a.state;
    const last = a.steps.at(-1);
    lines.push(`• ${agentName(a.id)} · ${a.name}: ${state}${last ? `\n   ${last}` : ""}`);
  }
  if (State.pendingApproval) lines.push(t("phone.waiting", { what: State.pendingApproval.command }));
  return lines.join("\n");
}

function localDateTime(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

async function handle(text: string): Promise<string> {
  const lower = text.trim().toLowerCase();
  if (["/start", "/help", "help", "aide", "ayuda", "ajuda"].includes(lower)) return t("phone.help");
  if (["/status", "status", "statut", "estado"].includes(lower)) return statusText();
  if (lower === "/new") {
    await Bridge.telegramAsk("", true);
    return t("phone.newChat");
  }
  const note = text.match(NOTE);
  if (note) {
    const { date, time } = localDateTime(new Date());
    const result = await Bridge.voiceRun("note", { text: note[1].trim() }, date, time);
    return t("phone.noted", { path: result.notePath ?? "Emery Notes" });
  }
  return Bridge.telegramAsk(
    `${text}\n\n(I'm asking from my phone over Telegram: keep the answer short and easy to read on a phone. ` +
      `Answer in ${promptLanguage()} unless I wrote in another language.)`,
    false,
  );
}

export function registerPhone() {
  void onEvent<{ text: string }>("telegram-message", async ({ text }) => {
    let answer: string;
    try {
      answer = await handle(text);
    } catch (err) {
      const msg = String(err).replace(/^Error:\s*/, "");
      answer = `⚠️ ${msg.startsWith("Free Gemini limit reached.") ? t("limit") : msg}`;
    }
    if (answer.trim()) await Bridge.telegramReply(answer).catch(() => {});
  });
}
