// Chat view — DOM port of PromptView / ChatBubble / TypingDotsView from
// IslandViewContent.swift.

import { h, svg, clear } from "./dom";
import { ICONS } from "./icons";
import { Bridge, type ChatContext } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type ChatMessage } from "../core/state";
import type { ViewHost } from "./views";
import { t, promptLanguage } from "../core/i18n";

let nextId = 1;

/** Set by the prompt view so other views can start a question in it. */
let askInPrompt: ((query: string, shown: string) => void) | null = null;
/** Set by the island: runs lookAtScreen with its own collapse/open. */
let lookHooks: (() => void) | null = null;
export function setLookHandler(fn: () => void) {
  lookHooks = fn;
}

/** A failed agent step the chat is explaining, which "Fix it" can send back. */
export interface FixTarget {
  session: string;
  agent: string;
  step: string;
  error: string;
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
export async function askFresh(query: string, shown: string, open: () => void, target?: FixTarget) {
  releaseFix();
  if (target?.session) {
    fix = { target, status: "idle" };
    void Bridge.fixOffer(target.session, true);
  }
  State.chatHistory = [];
  await Bridge.chatReset();
  State.droppedFile = null;
  open();
  askInPrompt?.(query, shown);
}

/** The question sent along with a screenshot. */
function screenQuestion(): string {
  return (
    "This is a screenshot of what I am working on. If you see an error or a problem (in code, a terminal, " +
    "a browser or an app), explain in plain words what went wrong and exactly how to fix it, step by step. " +
    "If there is no error, say briefly what you see and how you could help. " +
    `Answer in ${promptLanguage()}.`
  );
}

/** Errors from Rust, in the user's language where Emery knows them. */
function readableError(err: unknown): string {
  const text = String(err).replace(/^Error:\s*/, "");
  if (text.startsWith("Free Gemini limit reached.")) return t("limit");
  return text;
}

/**
 * "Look at my screen": hides the island for a moment, captures the window you
 * are working in, starts a fresh chat about it and asks Emery to explain it.
 */
export async function lookAtScreen(hooks: { collapse: () => void; open: (view: "prompt" | "note") => void }) {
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
    askInPrompt?.(screenQuestion(), t("look.title"));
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
  const bar = h("div", { class: "chat-bar" }, input, look, send);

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
    h("div", { class: "card wash chat-card" }, h("div", { class: "chat-body" }, chipRow, log, fixRow, bar)),
  );
  (el.querySelector(".card") as HTMLElement).style.setProperty("--wash", "rgba(99,102,241,0.5)");

  let sending = false;
  let renderedCount = -1;

  async function submit(override?: { query: string; shown: string }) {
    const query = override?.query ?? input.value.trim();
    if (!query || sending) return;
    if (!override) input.value = "";
    sending = true;
    Sound.play("send");

    State.chatHistory.push({ id: nextId++, role: "user", content: override?.shown ?? query });
    State.stateOverride = "thinking";
    State.notify();
    onHeightChange();

    const file = State.droppedFile;
    const context: ChatContext | null =
      State.chatHistory.length === 1 && file ? { kind: "file", name: file.name, path: file.path } : null;

    try {
      const reply = await Bridge.chatSend(query, context);
      State.chatHistory.push({ id: nextId++, role: "assistant", content: reply.text });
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

  send.addEventListener("click", () => void submit());
  askInPrompt = (query, shown) => void submit({ query, shown });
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
        clear(log);
        for (const m of State.chatHistory) log.append(bubble(m));
        if (thinking) log.append(typingDots());
        log.scrollTop = log.scrollHeight;
      }

      input.placeholder = State.chatHistory.length === 0 ? t("chat.placeholder") : t("chat.continue");
      input.disabled = sending;

      // The button only makes sense once Emery has answered.
      const answered = State.chatHistory.some((m) => m.role === "assistant");
      const showFix = !!fix && answered && !thinking;
      fixRow.style.display = showFix ? "" : "none";
      if (fix && showFix) {
        const agent = fix.target.agent;
        fixBtn.textContent = t("chat.fixIt", { agent });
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
      input.focus();
      input.select();
    },
  };
}
