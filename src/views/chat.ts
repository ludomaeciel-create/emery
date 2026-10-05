// Chat view — DOM port of PromptView / ChatBubble / TypingDotsView from
// IslandViewContent.swift.

import { h, svg, clear } from "./dom";
import { ICONS } from "./icons";
import { Bridge, type ChatContext } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type ChatMessage } from "../core/state";
import type { ViewHost } from "./views";

let nextId = 1;

/** Set by the prompt view so other views can start a question in it. */
let askInPrompt: ((query: string, shown: string) => void) | null = null;
/** Set by the island: runs lookAtScreen with its own collapse/open. */
let lookHooks: (() => void) | null = null;
export function setLookHandler(fn: () => void) {
  lookHooks = fn;
}

/**
 * Starts a fresh chat and asks `query`, showing `shown` as the user's bubble.
 * Used when an agent's command fails: the explanation lands in the chat, so
 * follow-up questions keep the context.
 */
export async function askFresh(query: string, shown: string, open: () => void) {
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
    `Answer in this language: ${navigator.language || "en"}.`
  );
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
    State.chatHistory = [];
    await Bridge.chatReset();
    State.droppedFile = { name: shot.name, path: shot.path };
    hooks.open("prompt");
    askInPrompt?.(screenQuestion(), "Look at my screen");
  } catch (err) {
    State.noteMessage = String(err).replace(/^Error:\s*/, "");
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
    placeholder: "Ask me anything…",
    spellcheck: "false",
  }) as HTMLInputElement;
  const send = h("button", { class: "send-btn", title: "Send" }, svg(ICONS.arrowUp, 11));
  const look = h(
    "button",
    { class: "send-btn look-btn", title: "Look at my screen" },
    svg(ICONS.eye, 13),
  );
  const bar = h("div", { class: "chat-bar" }, input, look, send);

  const el = h(
    "div",
    { class: "view" },
    h("div", { class: "card wash chat-card" }, h("div", { class: "chat-body" }, chipRow, log, bar)),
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
      State.noteMessage = String(err).replace(/^Error:\s*/, "");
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

      input.placeholder = State.chatHistory.length === 0 ? "Ask me anything…" : "Continue…";
      input.disabled = sending;
    },
    focus() {
      input.focus();
      input.select();
    },
  };
}
