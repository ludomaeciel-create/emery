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
import { forReader } from "../core/level";
import { checkPromise, reminderTime, splitLetter } from "./everyday";
import { agentNameById } from "../core/agents";
import { builderOnText, registerPhoneBuilder } from "./phoneBuilder";
import { projectNotes } from "../core/memory";

/** The deadline of the last letter explained on the phone, for "remind". */
let lastDeadline: { at: string; what: string } | null = null;
const REMIND = /^\s*\/?(remind|rappelle|rappel|recuérdame|recuerdame|lembra|lembrete|ذكرني)\b/i;
const SCAM_ASK = /^\s*\/?(scam|arnaque|estafa|golpe|احتيال)\b\s*[:?]?\s*/i;

/** "reply to Mum: I'll be late" (any of the five languages). */
const REPLY_NAMED =
  /^\s*(?:reply|answer|r[ée]ponds?|r[ée]pondre|responde|responder|رد)\s+(?:to\s+|à\s+|a\s+|على\s+)?([^:：\n]{1,40}?)\s*[:：]\s*([\s\S]+)$/i;
/** "reply: I'll be late" → the last WhatsApp message. */
const REPLY_LAST = /^\s*(?:reply|answer|r[ée]ponds?|r[ée]pondre|responde|responder|رد)\s*[:：]\s*([\s\S]+)$/i;
const ALERTS = /^\s*\/?(?:alerts?|alertes?|alertas?|تنبيهات)\s+(on|off|away|absent|ausente|fora)\s*$/i;

const NOTE = /^\s*(?:\/note|note|nota|notes|ملاحظة)\s*[:：\-]?\s+([\s\S]+)$/i;

function agentName(id: string): string {
  return agentNameById(id);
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

/** Answers a WhatsApp message from the phone, and says what happened. */
async function answerWhatsapp(from: string, incoming: string, instruction: string): Promise<string> {
  const result = await Bridge.messageReply(from, incoming, instruction, null);
  checkPromise(result.text, result.to);
  return result.status === "sent"
    ? t("msg.sent", { to: result.to, text: result.text })
    : t("msg.writtenAway", { to: result.to, text: result.text });
}

function setAlerts(mode: string): string {
  const s = State.settings;
  if (mode === "off") {
    s.telegramAlerts = false;
  } else if (mode === "on") {
    s.telegramAlerts = true;
    s.telegramOnlyAway = false;
  } else {
    s.telegramAlerts = true;
    s.telegramOnlyAway = true;
  }
  void Bridge.saveSettings(s);
  return t(mode === "off" ? "alerts.off" : mode === "on" ? "alerts.on" : "alerts.away");
}

/** A photo or PDF from the phone: a letter to explain, or a possible scam. */
async function handleFile(file: { name: string; path: string }, note: string, forwarded: boolean): Promise<string> {
  const scam = forwarded || SCAM_ASK.test(note);
  const raw = await Bridge.assistFile(file.path, scam ? "scam" : "letter", note.replace(SCAM_ASK, ""), forReader());
  if (scam) return raw;
  const { shown, facts } = splitLetter(raw);
  const at = facts?.deadline ? reminderTime(facts.deadline) : null;
  lastDeadline = at ? { at, what: facts?.what || facts?.subject || t("ev.letterDefault") } : null;
  return lastDeadline
    ? `${shown}\n\n${t("ev.phoneRemindOffer", { date: facts?.deadline ?? "" })}`
    : shown;
}

async function handle(
  text: string,
  replyTo?: { from: string; text: string } | null,
  file?: { name: string; path: string } | null,
  forwarded = false,
): Promise<string> {
  if (file) return handleFile(file, text, forwarded);
  // "I want to build …": the Builder on the phone (it answers by itself).
  if (!forwarded && !replyTo && (await builderOnText(text))) return "";
  // "remind": the deadline of the letter just explained.
  if (REMIND.test(text) && lastDeadline) {
    await Bridge.reminderAdd(lastDeadline.what, new Date(lastDeadline.at).getTime());
    const done = t("ev.phoneReminded", { when: lastDeadline.at.replace("T", " ") });
    lastDeadline = null;
    return done;
  }
  // A message forwarded from someone else, or "scam: …": is it a scam?
  if (forwarded || SCAM_ASK.test(text)) {
    return Bridge.telegramAsk(
      `Is this a scam? Start with "🚩 Very likely a scam", "⚠️ Suspicious" or "✅ Looks genuine", then the red flags in short bullets and what to do. Never tell me to open the link. The message: «${text.replace(SCAM_ASK, "")}»\n${forReader()}`,
      true,
    );
  }
  // Telegram's Reply on a forwarded WhatsApp message: that's the answer.
  if (replyTo) return answerWhatsapp(replyTo.from, replyTo.text, text);
  const alerts = text.match(ALERTS);
  if (alerts) {
    const word = alerts[1].toLowerCase();
    return setAlerts(word === "on" ? "on" : word === "off" ? "off" : "away");
  }
  const last = text.match(REPLY_LAST);
  if (last) {
    const msg = State.lastIncoming;
    if (!msg) return t("msg.noLast");
    return answerWhatsapp(msg.from, msg.text, last[1].trim());
  }
  const named = text.match(REPLY_NAMED);
  if (named) {
    const who = named[1].trim();
    const msg = State.lastIncoming;
    const incoming = msg && msg.from.toLowerCase().includes(who.toLowerCase()) ? msg.text : "";
    return answerWhatsapp(who, incoming, named[2].trim());
  }
  const lower = text.trim().toLowerCase();
  if (["/start", "/help", "help", "aide", "ayuda", "ajuda"].includes(lower)) return `${t("phone.help")}\n${t("phone.helpMore")}\n${t("pb.helpLine")}`;
  if (["/projects", "projects", "projets", "proyectos", "projetos", "مشاريعي", "where am i", "où j'en suis"].includes(lower)) return projectsText();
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

/** "projects" from the phone: the project notebook, where each one stopped. */
function projectsText(): string {
  const notes = projectNotes().slice(0, 5);
  if (notes.length === 0) return t("nb.none");
  return [
    t("nb.title"),
    ...notes.map((n) => `📁 ${n.name}\n${t("nb.stopped")}: ${n.stopped || "…"}${n.next ? `\n${t("nb.nextLabel")}: ${n.next}` : ""}`),
  ].join("\n\n");
}

export function registerPhone() {
  registerPhoneBuilder();
  void onEvent<{
    text: string;
    replyTo?: { from: string; text: string } | null;
    file?: { name: string; path: string } | null;
    forwarded?: boolean;
  }>("telegram-message", async ({ text, replyTo, file, forwarded }) => {
    let answer: string;
    try {
      answer = await handle(text, replyTo, file, forwarded ?? false);
    } catch (err) {
      const msg = String(err).replace(/^Error:\s*/, "");
      answer = `⚠️ ${msg.startsWith("Free Gemini limit reached.") ? t("limit") : msg.startsWith("Gemini is too busy right now.") ? t("busy") : msg}`;
    }
    if (answer.trim()) await Bridge.telegramReply(answer).catch(() => {});
  });
}
