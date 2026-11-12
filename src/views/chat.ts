// Chat view: the conversation, its bubbles and the typing dots.

import { h, svg, clear } from "./dom";
import { ICONS } from "./icons";
import { Bridge, type ChatContext } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type ChatMessage } from "../core/state";
import type { ViewHost } from "./views";
import { t, promptLanguage } from "../core/i18n";
import { forReader } from "../core/level";
import { screenContext } from "../core/arduino";
import { startRecording, stopRecording, cancelRecording } from "../core/recorder";
import { MODELS, MODEL_FIELD, PROVIDERS, type Provider } from "../core/models";
import { buildActionCard, CARD_ACTIONS, type CardAction } from "./actionCard";
import { memoryContext, rememberChat, resumeChat, takeResumed } from "../core/memory";
import { deliverDoc, docQuery, forChat, targetName, titleFrom } from "../island/notes";

let nextId = 1;

/** Set by the prompt view: start listening, or drop a recording in progress. */
let startVoice: (() => void) | null = null;
let stopVoiceIfListening: (() => void) | null = null;

/** Starts listening, or stops and sends when already listening (the voice shortcut). */
export function listenNow() {
  startVoice?.();
}

/** The island closed: never keep the microphone open behind it. */
export function stopListening() {
  stopVoiceIfListening?.();
}

/** Set by the prompt view so other views can start a question in it. */
type ReplyHook = (text: string) => string | void;
let askInPrompt: ((query: string, shown: string, onReply?: ReplyHook) => void) | null = null;
/** Set by the island: explains a project folder. */
let mapHook: (() => void) | null = null;
export function setMapHandler(fn: () => void) {
  mapHook = fn;
}

/** Emery's own "📄 Saved…" / "📋 Press Ctrl+V…" lines. */
function isNotesLine(text: string): boolean {
  return text.startsWith("📄") || text.startsWith("📋");
}

/** Set by the island: shows the history (🕘), or opens the chat. */
let historyHook: (() => void) | null = null;
let openChatHook: (() => void) | null = null;
export function setHistoryHandler(show: () => void, openChat: () => void) {
  historyHook = show;
  openChatHook = openChat;
}

/** A chat from the history, back on screen: continuing it keeps its context. */
export async function continueChat(id: string) {
  const history = resumeChat(id, () => nextId++);
  if (!history) return;
  releaseFix();
  await Bridge.chatReset();
  State.droppedFile = null;
  State.chatHistory = history;
  openChatHook?.();
  State.notify();
}

/** Set by the island: runs lookAtScreen with its own collapse/open. */
let lookHooks: ((mode?: "explain" | "homework") => void) | null = null;
/** "Look at my screen" from anywhere, in either mode. */
export function lookNow(mode: "explain" | "homework" = "explain") {
  lookHooks?.(mode);
}

export function setLookHandler(fn: (mode?: "explain" | "homework") => void) {
  lookHooks = fn;
}

/** A failed agent step the chat is explaining, which "Fix it" can send back. */
export interface FixTarget {
  session: string;
  agent: string;
  step: string;
  error: string;
  /** "prompt": Emery rewrote the student's request; the button sends it. */
  kind?: "fix" | "prompt";
}

/** The failure the current chat is about, and where its Fix it button stands. */
let fix: { target: FixTarget; status: "idle" | "sending" | "sent" | "queued" | "failed"; detail?: string } | null = null;

/** True while the chat is offering a fix for this session. */
export function hasFixOffer(session: string | undefined): boolean {
  return !!session && fix?.target.session === session;
}

/** Drops the current fix offer, releasing a stop the relay may be holding for it. */
function releaseFix() {
  if (fix && (fix.status === "idle" || fix.status === "failed")) {
    void Bridge.fixOffer(fix.target.session, false);
  }
  fix = null;
}

/** What the agent receives when the user clicks Fix it. */
function fixInstruction(target: FixTarget, explanation: string): string {
  if (target.kind === "prompt") {
    return (
      `The user's helper app, Emery, helped the user make their request clearer. ` +
      `Their first request was: "${target.step.slice(0, 600)}".\n` +
      `Here is the clearer version — follow it:\n${explanation.slice(0, 2500)}`
    );
  }
  return (
    `The user's helper app, Emery, explained the error from one of your steps, and the user clicked "Fix it".\n` +
    `Step: ${target.step.slice(0, 400)}\n` +
    `Error: ${target.error.slice(0, 1200)}\n` +
    `Emery's explanation and suggested fix:\n${explanation.slice(0, 2000)}\n\n` +
    `Please apply the fix now. Then tell the user, in ${promptLanguage()}, what you changed in one or two sentences.`
  );
}

/**
 * Starts a fresh chat and asks `query`, showing `shown` as the user's bubble.
 * Used when an agent's command fails: the explanation lands in the chat, so
 * follow-up questions keep the context. With a `target`, a Fix it button
 * follows the answer, and the agent's next stop waits briefly for it.
 */
export async function askFresh(
  query: string,
  shown: string,
  open: () => void,
  target?: FixTarget,
  onReply?: ReplyHook,
  file?: { name: string; path: string } | null,
) {
  releaseFix();
  if (target?.session) {
    fix = { target, status: "idle" };
    void Bridge.fixOffer(target.session, true);
  }
  State.chatHistory = [];
  await Bridge.chatReset();
  // A file goes with the first message, so follow-up questions keep it in mind.
  State.droppedFile = file ?? null;
  open();
  askInPrompt?.(query, shown, onReply);
}

/** Set by the prompt view: shows a preview card (one at a time, queued). */
let cardHook: ((action: CardAction, args: Record<string, unknown>) => void) | null = null;
export function showActionCard(action: CardAction, args: Record<string, unknown>) {
  cardHook?.(action, args);
}

/** Quick actions shown on an empty chat (set by the everyday helpers). */
export interface QuickAction {
  label: string;
  run: () => void;
}
let quickActions: (() => QuickAction[]) | null = null;
/** Voice actions handled by the everyday helpers (focus, homework…): the reply, or null. */
let voiceExtra: ((action: string, args: Record<string, unknown>) => string | null) | null = null;
export function setVoiceExtras(fn: (action: string, args: Record<string, unknown>) => string | null) {
  voiceExtra = fn;
}
export function setQuickActions(fn: () => QuickAction[]) {
  quickActions = fn;
}

/** Homework: hints and questions, never the answer straight away. */
function homeworkQuestion(): string {
  return (
    "This is a screenshot of my homework or exercise. Be my tutor, not my answer sheet: say in one line what the " +
    "exercise asks, then give me ONLY the first hint or the first step, and ask me a question that makes me think " +
    "about the next step. Don't give the final answer unless I ask for it twice. If it's a test or exam that is " +
    "being graded right now, say kindly that you can help me revise instead. " +
    forReader()
  );
}

/** The question sent along with a screenshot. */
function screenQuestion(): string {
  return (
    "This is a screenshot of what I am working on. If you see an error or a problem (in code, a terminal, " +
    "a browser or an app), explain in plain words what went wrong and exactly how to fix it, step by step. " +
    "If there is no error, say briefly what you see and how you could help." +
    screenContext() +
    " " +
    forReader()
  );
}

/** Rust adds this to an answer that came from the backup AI (groq.rs). */
const BACKUP_MARKER = "[[emery:backup]]";

/** Errors from Rust, in the user's language where Emery knows them. */
function readableError(err: unknown): string {
  const text = String(err).replace(/^Error:\s*/, "");
  if (text.startsWith("Free Gemini limit reached.")) return t("limit");
  if (text.startsWith("Gemini is too busy right now.")) return t("busy");
  return text;
}

/**
 * "Look at my screen": hides the island for a moment, captures the window you
 * are working in, starts a fresh chat about it and asks Emery to explain it.
 */
export async function lookAtScreen(
  hooks: { collapse: () => void; open: (view: "prompt" | "note") => void },
  mode: "explain" | "homework" = "explain",
) {
  hooks.collapse();
  await new Promise((r) => setTimeout(r, 380));
  try {
    const shot = await Bridge.lookAtScreen();
    Sound.play("attach");
    releaseFix();
    State.chatHistory = [];
    await Bridge.chatReset();
    State.droppedFile = { name: shot.name, path: shot.path };
    hooks.open("prompt");
    askInPrompt?.(mode === "homework" ? homeworkQuestion() : screenQuestion(), mode === "homework" ? t("ev.homeworkShown") : t("look.title"));
  } catch (err) {
    State.noteMessage = readableError(err);
    Sound.play("error");
    hooks.open("note");
  }
}

function bubble(message: ChatMessage): HTMLElement {
  if (message.role === "user") {
    return h(
      "div",
      { class: "chat-row user" },
      h("div", { class: "bubble", text: message.content }),
    );
  }
  return h("div", { class: "chat-row" }, h("div", { class: "reply", text: message.content }));
}

function typingDots(): HTMLElement {
  return h(
    "div",
    { class: "chat-row" },
    h("div", { class: "typing" }, h("i"), h("i"), h("i")),
  );
}

/** The coloured chip showing what the question is about (a dropped file). */
function contextChip(label: string): HTMLElement {
  const chip = h("div", { class: "chip" }, h("i", { class: "chip-dot" }), h("span", { text: label }));
  requestAnimationFrame(() => chip.classList.add("settled"));
  return chip;
}

export function buildPrompt(onHeightChange: () => void): ViewHost {
  const chipRow = h("div", { class: "chip-row" });
  const log = h("div", { class: "chat-log" });
  const input = h("input", {
    type: "text",
    class: "chat-input",
    placeholder: t("chat.placeholder"),
    spellcheck: "false",
  }) as HTMLInputElement;
  const send = h("button", { class: "send-btn", title: t("chat.send") }, svg(ICONS.arrowUp, 11));
  const look = h(
    "button",
    { class: "send-btn look-btn", title: t("look.title") },
    svg(ICONS.eye, 13),
  );
  // 🗺 "Explain this project".
  const map = h("button", { class: "send-btn look-btn map-btn", title: t("map.title"), text: "🗺" });
  // 🛠 The Project Builder: photos of parts → wiring, steps, code.
  const build = h("button", { class: "send-btn look-btn map-btn", title: t("b.open"), text: "🛠" });
  build.addEventListener("click", () => void Bridge.openBuilderWindow());
  // 🔬 Emery Lab: the 3D bench with a simulated Arduino.
  const lab = h("button", { class: "send-btn look-btn map-btn", title: "Emery Lab", text: "🔬" });
  lab.addEventListener("click", () => void Bridge.openLabWindow());
  map.addEventListener("click", () => {
    if (!sending) mapHook?.();
  });
  // Model chip: which AI answers, switchable without opening Settings.
  const modelSelect = h("select", { class: "model-chip", title: "AI model" }) as HTMLSelectElement;
  const haveKey: Record<Provider, boolean> = { gemini: true, anthropic: false, openai: false };
  let chipKey = "";
  function fillModels() {
    const s = State.settings;
    const current = `${s.chatProvider}:${s[MODEL_FIELD[s.chatProvider]] ?? ""}`;
    const key = current + JSON.stringify(haveKey);
    if (key === chipKey) return;
    chipKey = key;
    clear(modelSelect);
    for (const p of PROVIDERS) {
      const group = h("optgroup", {
        label: `${p.name}${p.id === "gemini" ? ` (${t("chat.free")})` : ""}${haveKey[p.id] ? "" : ` · ${t("chat.noKey")}`}`,
      }) as HTMLOptGroupElement;
      const list = [...MODELS[p.id]];
      const chosen = s[MODEL_FIELD[p.id]];
      if (chosen && !list.some(([id]) => id === chosen)) list.push([chosen, chosen]);
      for (const [id, label] of list) group.append(h("option", { value: `${p.id}:${id}`, text: label }));
      modelSelect.append(group);
    }
    modelSelect.value = current;
  }
  async function refreshKeys() {
    for (const p of PROVIDERS) haveKey[p.id] = (await Bridge.secretPresent(p.keyName)) ?? false;
    fillModels();
  }
  modelSelect.addEventListener("change", () => {
    const [provider, ...rest] = modelSelect.value.split(":");
    const model = rest.join(":");
    const prov = provider as Provider;
    const switched = prov !== State.settings.chatProvider;
    State.settings.chatProvider = prov;
    (State.settings as unknown as Record<string, string>)[MODEL_FIELD[prov]] = model;
    void Bridge.saveSettings(State.settings);
    Sound.play("blip");
    // Another provider has none of this conversation: start a fresh one.
    if (switched && State.chatHistory.length > 0) {
      releaseFix();
      State.chatHistory = [];
      void Bridge.chatReset();
    }
    State.notify();
    onHeightChange();
  });

  // "Send to my phone": the last answer, to your Telegram (when it's set up).
  const phoneBtn = h("button", { class: "phone-chip", title: t("phone.sendTitle"), text: "📱" }) as HTMLButtonElement;
  phoneBtn.addEventListener("click", async () => {
    const last = [...State.chatHistory].reverse().find((m) => m.role === "assistant");
    if (!last) return;
    phoneBtn.disabled = true;
    try {
      await Bridge.telegramReply(last.content);
      Sound.play("send");
      phoneBtn.textContent = "✓";
    } catch (err) {
      State.noteMessage = readableError(err);
      State.view = "note";
      Sound.play("error");
      State.notify();
    } finally {
      window.setTimeout(() => {
        phoneBtn.textContent = "📱";
        phoneBtn.disabled = false;
      }, 1600);
    }
  });

  // 🕘 Past chats and what the agents built (Emery's memory).
  const historyBtn = h("button", { class: "phone-chip", title: t("mem.title"), text: "🕘" }) as HTMLButtonElement;
  historyBtn.addEventListener("click", () => {
    if (!sending) historyHook?.();
  });
  // 📄 Keep the last answer as a document (Google Docs, Notion or Word).
  const docBtn = h("button", { class: "phone-chip", text: "📄" }) as HTMLButtonElement;
  docBtn.addEventListener("click", async () => {
    // The last real answer, not Emery's "📄 Saved in Google Docs" line.
    const last = [...State.chatHistory].reverse().find((m) => m.role === "assistant" && !isNotesLine(m.content));
    if (!last || docBtn.disabled) return;
    const asked = [...State.chatHistory].reverse().find((m) => m.role === "user")?.content ?? "";
    docBtn.disabled = true;
    docBtn.textContent = "…";
    const where = await deliverDoc(titleFrom(asked.replace(/^🎤\s*/, "")), last.content);
    State.chatHistory.push({ id: nextId++, role: "assistant", content: where });
    Sound.play("send");
    docBtn.textContent = "📄";
    docBtn.disabled = false;
    State.notify();
    onHeightChange();
  });

  const mic = h("button", { class: "send-btn mic-btn", title: t("voice.speak") }, svg(ICONS.mic, 13));
  const bar = h("div", { class: "chat-bar" }, input, mic, lab, build, map, look, send);
  // Quick actions on an empty chat: what Emery can do right now.
  const quickRow = h("div", { class: "quick-row" });
  let quickKey = "";

  // Files a voice search found: click to open, or show in the folder.
  const filesRow = h("div", { class: "voice-files" });
  function showFiles(files: { name: string; path: string; folder: string }[]) {
    clear(filesRow);
    for (const f of files) {
      const open = h("button", { class: "file-btn", title: f.path, text: f.name });
      open.addEventListener("click", () => {
        Bridge.voiceOpenFile(f.path, false).catch((err) => {
          void Bridge.voiceOpenFile(f.path, true);
          State.noteMessage = readableError(err);
        });
      });
      const folder = h("button", { class: "link-btn", text: t("voice.showFolder") });
      folder.addEventListener("click", () => void Bridge.voiceOpenFile(f.path, true));
      filesRow.append(h("div", { class: "file-row" }, open, folder));
    }
    onHeightChange();
  }

  // The preview card: a message, email, call, event or reminder waiting for a click.
  const cardSlot = h("div", { class: "act-slot" });
  function closeCard() {
    clear(cardSlot);
    State.actionCard = false;
    State.isPinned = false;
  }
  const cardQueue: [CardAction, Record<string, unknown>][] = [];
  cardHook = (action, args) => {
    if (State.actionCard) cardQueue.push([action, args]);
    else void showCard(action, args);
  };
  async function showCard(action: CardAction, args: Record<string, unknown>) {
    closeCard();
    const card = await buildActionCard(action, args, {
      done(message, ok) {
        closeCard();
        State.chatHistory.push({ id: nextId++, role: "assistant", content: message });
        Sound.play(ok ? "send" : "blip");
        State.notify();
        onHeightChange();
        // The next card waiting (a reply draft after a reminder…).
        const next = cardQueue.shift();
        if (next) window.setTimeout(() => void showCard(next[0], next[1]), 250);
      },
      failed(err) {
        Sound.play("error");
        return readableError(err);
      },
      resize: onHeightChange,
    });
    cardSlot.append(card);
    State.actionCard = true;
    // Stay open while it is being read and edited.
    State.isPinned = true;
    State.notify();
    onHeightChange();
    (card.querySelector("textarea, input") as HTMLElement | null)?.focus();
  }

  // Fix it: shown under Emery's explanation of a failed agent step.
  const fixBtn = h("button", { class: "btn primary fix-btn" }) as HTMLButtonElement;
  const notNow = h("button", { class: "btn secondary", text: t("chat.notNow") });
  const fixNote = h("div", { class: "fix-note" });
  const fixRow = h("div", { class: "fix-row" }, fixBtn, notNow, fixNote);
  fixBtn.addEventListener("click", async () => {
    const lastReply = [...State.chatHistory].reverse().find((m) => m.role === "assistant");
    if (!fix || !lastReply || fix.status === "sending") return;
    fix.status = "sending";
    State.notify();
    try {
      const result = await Bridge.fixSend(fix.target.session, fixInstruction(fix.target, lastReply.content));
      if (fix) fix.status = result;
      Sound.play(result === "sent" ? "send" : "approve");
    } catch (err) {
      if (fix) {
        fix.status = "failed";
        fix.detail = readableError(err);
      }
      Sound.play("error");
    }
    State.notify();
    onHeightChange();
  });
  notNow.addEventListener("click", () => {
    releaseFix();
    State.notify();
    onHeightChange();
  });

  const el = h(
    "div",
    { class: "view" },
    h("div", { class: "card wash chat-card" }, h("div", { class: "chat-body" }, h("div", { class: "chat-top" }, chipRow, h("div", { class: "chat-tools" }, historyBtn, docBtn, phoneBtn), modelSelect), log, quickRow, filesRow, cardSlot, fixRow, bar)),
  );
  (el.querySelector(".card") as HTMLElement).style.setProperty("--wash", "rgba(99,102,241,0.5)");

  let sending = false;
  let renderedCount = -1;

  async function submit(override?: { query: string; shown: string; onReply?: ReplyHook }) {
    const query = override?.query ?? input.value.trim();
    if (!query || sending) return;
    if (!override) input.value = "";
    clear(filesRow);
    sending = true;
    Sound.play("send");

    State.chatHistory.push({ id: nextId++, role: "user", content: override?.shown ?? query });
    State.stateOverride = "thinking";
    State.notify();
    onHeightChange();

    const file = State.droppedFile;
    const context: ChatContext | null =
      State.chatHistory.length === 1 && file ? { kind: "file", name: file.name, path: file.path } : null;
    // A chat brought back from the history: its summary goes first, once.
    // A new chat the user started: what Emery remembers of the last weeks.
    const fromUser = !override || override.shown.startsWith("🎤");
    const recap = takeResumed();
    const memory = State.chatHistory.length === 1 && fromUser && !recap ? memoryContext() : "";
    const sent = [recap, memory, recap || memory ? `Now: ${query}` : query].filter(Boolean).join("\n\n");

    try {
      const reply = await Bridge.chatSend(sent, context);
      // Answered by the backup AI (Gemini's free limit used up): say so, in the user's language.
      const backup = reply.text.includes(BACKUP_MARKER);
      const text = reply.text.replace(BACKUP_MARKER, "").trimEnd();
      const replaced = override?.onReply?.(text);
      const shown = typeof replaced === "string" ? replaced : text;
      State.chatHistory.push({ id: nextId++, role: "assistant", content: backup ? `${shown}\n\n${t("backup.used")}` : shown });
      State.stateOverride = null;
      Sound.play("finish");
    } catch (err) {
      State.stateOverride = null;
      State.noteMessage = readableError(err);
      releaseFix();
      State.view = "note";
      Sound.play("error");
    } finally {
      sending = false;
      State.notify();
      onHeightChange();
      input.focus();
    }
  }

  // ── Voice to action ─────────────────────────────────────────────────────────
  let listening = false;

  function micIcon(recording: boolean) {
    clear(mic);
    mic.append(svg(recording ? ICONS.stop : ICONS.mic, recording ? 11 : 13));
    mic.classList.toggle("rec", recording);
  }

  async function toggleMic() {
    if (sending) return;
    if (listening) {
      await finishVoice();
      return;
    }
    try {
      await startRecording(() => void finishVoice());
    } catch {
      State.noteMessage = t("voice.micBlocked");
      State.view = "note";
      Sound.play("error");
      State.notify();
      return;
    }
    listening = true;
    Sound.play("peek");
    input.value = "";
    input.placeholder = t("voice.listening");
    micIcon(true);
  }

  function localDateTime(d: Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  }

  async function finishVoice() {
    if (!listening) return;
    listening = false;
    micIcon(false);
    const audio = await stopRecording().catch(() => null);
    if (!audio) {
      State.chatHistory.push({ id: nextId++, role: "assistant", content: t("voice.nothing") });
      State.notify();
      onHeightChange();
      return;
    }
    clear(filesRow);
    closeCard();
    sending = true;
    State.stateOverride = "thinking";
    State.notify();
    onHeightChange();
    try {
      const now = new Date();
      const parsed = await Bridge.voiceParse(audio, now.toString(), promptLanguage());
      const heard = parsed.transcript.trim();
      if (parsed.action === "answer" || !parsed.action) {
        State.stateOverride = null;
        sending = false;
        // A question: answer it properly in the chat (with web search).
        if (heard.length > 2) {
          void submit({ query: heard, shown: `🎤 ${heard}` });
        } else {
          State.chatHistory.push({ id: nextId++, role: "assistant", content: parsed.say || t("voice.nothing") });
        }
        return;
      }
      State.chatHistory.push({ id: nextId++, role: "user", content: `🎤 ${heard}` });
      if (parsed.action === "send_to_phone") {
        const asked = String(parsed.args?.text ?? "").trim();
        const last = [...State.chatHistory].reverse().find((m) => m.role === "assistant")?.content ?? "";
        await Bridge.telegramReply(asked || last || heard);
        State.chatHistory.push({ id: nextId++, role: "assistant", content: t("phone.sent") });
        Sound.play("send");
        return;
      }
      if (parsed.action === "open_notes") {
        await Bridge.docsOpenNotes();
        State.chatHistory.push({ id: nextId++, role: "assistant", content: t("notes.opened", { where: targetName() }) });
        Sound.play("finish");
        return;
      }
      if (parsed.action === "write_doc") {
        const request = String(parsed.args?.request ?? "").trim();
        const title = String(parsed.args?.title ?? "").trim();
        const last = [...State.chatHistory].reverse().find((m) => m.role === "assistant" && !isNotesLine(m.content));
        if (!request && last) {
          // "Put that in a Google Doc": the last answer.
          const where = await deliverDoc(title || titleFrom(last.content), last.content);
          State.chatHistory.push({ id: nextId++, role: "assistant", content: where });
          Sound.play("send");
          return;
        }
        State.stateOverride = null;
        sending = false;
        void submit({
          query: docQuery(request || heard, title),
          shown: `🎤 ${heard}`,
          onReply: (text) => {
            void deliverDoc(title || titleFrom(text), text).then((where) => {
              State.chatHistory.push({ id: nextId++, role: "assistant", content: where });
              State.notify();
              onHeightChange();
            });
            return forChat(text);
          },
        });
        return;
      }
      const extra = voiceExtra?.(parsed.action, parsed.args ?? {});
      if (extra != null) {
        if (extra || parsed.say) State.chatHistory.push({ id: nextId++, role: "assistant", content: extra || parsed.say });
        Sound.play("finish");
        return;
      }
      if (CARD_ACTIONS.includes(parsed.action)) {
        // Shown first, sent only on a click.
        if (parsed.say) State.chatHistory.push({ id: nextId++, role: "assistant", content: parsed.say });
        await showCard(parsed.action as CardAction, parsed.args ?? {});
        Sound.play("finish");
        return;
      }
      const { date, time } = localDateTime(now);
      const result = await Bridge.voiceRun(parsed.action, parsed.args ?? {}, date, time);
      let reply = parsed.say;
      if (result.notePath) {
        const noteText = String(parsed.args?.text ?? "").trim();
        // The note is in Quick notes.txt; it also goes where notes go (Google Docs, Notion).
        if (State.settings.notesTarget !== "pc" && noteText) {
          reply += `\n${await deliverDoc(`${t("notes.note")} ${date}`, noteText)}`;
        } else {
          reply += `\n${t("voice.noted", { path: result.notePath })}`;
        }
      }
      if (parsed.action === "find_file") {
        if (result.files.length === 0) reply = t("voice.noFiles");
        else showFiles(result.files);
      }
      State.chatHistory.push({ id: nextId++, role: "assistant", content: reply.trim() });
      Sound.play("finish");
    } catch (err) {
      State.noteMessage = readableError(err);
      State.view = "note";
      Sound.play("error");
    } finally {
      State.stateOverride = null;
      sending = false;
      State.notify();
      onHeightChange();
    }
  }

  mic.addEventListener("click", () => void toggleMic());
  /** Lets the island start listening straight away (voice shortcut). */
  startVoice = () => void toggleMic();
  stopVoiceIfListening = () => {
    if (listening) {
      listening = false;
      micIcon(false);
      cancelRecording();
    }
  };

  send.addEventListener("click", () => void submit());
  askInPrompt = (query, shown, onReply) => void submit({ query, shown, onReply });
  look.addEventListener("click", () => {
    if (sending) return;
    lookHooks?.();
  });
  input.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") {
      e.preventDefault();
      void submit();
    }
    e.stopPropagation(); // Escape closes the island, not the chat
  });

  return {
    el,
    sync() {
      fillModels();
      const hasAnswer = State.chatHistory.some((m) => m.role === "assistant");
      phoneBtn.style.display = State.settings.telegramEnabled && hasAnswer ? "" : "none";
      docBtn.style.display = hasAnswer ? "" : "none";
      docBtn.title = t("notes.saveTo", { where: targetName() });
      historyBtn.style.display = State.settings.memory !== false ? "" : "none";
      const file = State.droppedFile;
      const wantChip = file?.name ?? "";
      if (chipRow.dataset.label !== wantChip) {
        chipRow.dataset.label = wantChip;
        clear(chipRow);
        if (wantChip) chipRow.append(contextChip(wantChip));
      }

      const thinking = State.stateOverride === "thinking";
      const count = State.chatHistory.length + (thinking ? 0.5 : 0);
      if (count !== renderedCount) {
        renderedCount = count;
        if (!thinking) rememberChat(State.chatHistory);
        clear(log);
        for (const m of State.chatHistory) log.append(bubble(m));
        if (thinking) log.append(typingDots());
        log.scrollTop = log.scrollHeight;
      }

      input.placeholder = listening
        ? t("voice.listening")
        : State.chatHistory.length === 0 ? t("chat.placeholder") : t("chat.continue");
      input.disabled = sending;
      const quick = State.chatHistory.length === 0 && !sending && !State.actionCard && quickActions ? quickActions() : [];
      const key = quick.map((q) => q.label).join("|");
      if (key !== quickKey) {
        quickKey = key;
        clear(quickRow);
        for (const q of quick) {
          const b = h("button", { class: "quick-chip", text: q.label });
          b.addEventListener("click", () => q.run());
          quickRow.append(b);
        }
      }
      bar.style.display = State.actionCard ? "none" : "";

      // The button only makes sense once Emery has answered.
      const answered = State.chatHistory.some((m) => m.role === "assistant");
      const showFix = !!fix && answered && !thinking;
      fixRow.style.display = showFix ? "" : "none";
      if (fix && showFix) {
        const agent = fix.target.agent;
        fixBtn.textContent = fix.target.kind === "prompt" ? t("coachp.send", { agent }) : t("chat.fixIt", { agent });
        const waiting = fix.status === "idle" || fix.status === "failed";
        fixBtn.style.display = waiting ? "" : "none";
        notNow.style.display = waiting ? "" : "none";
        fixBtn.disabled = false;
        fixNote.textContent =
          fix.status === "sent" ? t("chat.fixSent", { agent })
          : fix.status === "queued" ? t("chat.fixQueued", { agent })
          : fix.status === "failed" ? t("chat.fixFailed", { err: fix.detail ?? "" })
          : "";
      }
    },
    focus() {
      void refreshKeys();
      input.focus();
      input.select();
    },
  };
}
