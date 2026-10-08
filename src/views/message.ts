// A WhatsApp message on the island: who wrote, what they said, and a mic to
// answer without leaving what you're doing. The island never takes the
// keyboard here (no text field), so VS Code keeps the focus.
//
//   🎤 Reply → speak → Done → Emery writes the answer in WhatsApp,
//   and presses Enter too when "Send right away" is on.

import { h } from "./dom";
import type { ViewHost } from "./views";
import { Bridge } from "../core/bridge";
import { Sound } from "../core/sound";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { washRGBA } from "../core/layout";
import { isRecording, startRecording, stopRecording, cancelRecording } from "../core/recorder";
import { checkPromise, scamCheckText, scamLine } from "../island/everyday";

type Phase = "idle" | "listening" | "writing" | "done" | "failed";

let toggle: (() => void) | null = null;
let cancel: (() => void) | null = null;

/** The voice shortcut while a message is shown: answer it. */
export function replyByVoice() {
  toggle?.();
}

/** The island closed: drop a recording in progress. */
export function stopMessageReply() {
  cancel?.();
}

export function buildMessage(hooks: { collapse(): void; notify(): void }): ViewHost {
  const title = h("div", { class: "title msg-title" });
  const body = h("div", { class: "sub msg-text" });
  // 🚩 Red flags from the scam guard, with "Why?".
  const scam = h("div", { class: "msg-scam" });
  const why = h("button", { class: "btn secondary", text: "?" }) as HTMLButtonElement;
  const status = h("div", { class: "msg-status" });
  const reply = h("button", { class: "btn primary" }) as HTMLButtonElement;
  const dismiss = h("button", { class: "btn secondary", text: t("msg.dismiss") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, reply, dismiss, why, status);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack msg-stack" }, title, scam, body, row));
  why.addEventListener("click", () => {
    const msg = State.incoming;
    if (msg) scamCheckText(msg.text, msg.from);
  });
  card.style.setProperty("--wash", washRGBA("green"));

  let phase: Phase = "idle";
  let shownFor: unknown = null;
  let detail = "";

  const setPhase = (p: Phase, words = "") => {
    phase = p;
    detail = words;
    // Stay open while listening or writing; let it close once it's done.
    State.isPinned = p === "listening" || p === "writing";
    hooks.notify();
  };

  async function finish() {
    const msg = State.incoming;
    if (phase !== "listening" || !msg) return;
    setPhase("writing", t("msg.writing"));
    State.stateOverride = "thinking";
    try {
      const audio = await stopRecording().catch(() => null);
      if (!audio) {
        setPhase("failed", t("voice.nothing"));
        return;
      }
      const result = await Bridge.messageReply(msg.from, msg.text, null, audio);
      Sound.play("send");
      // "I'll send it tomorrow": offer a reminder (when the helper is on).
      window.setTimeout(() => checkPromise(result.text, result.to), 2500);
      setPhase(
        "done",
        result.status === "sent"
          ? t("msg.sent", { to: result.to, text: result.text })
          : t("msg.written", { to: result.to }),
      );
    } catch (err) {
      Sound.play("error");
      setPhase("failed", String(err).replace(/^Error:\s*/, ""));
    } finally {
      State.stateOverride = null;
      hooks.notify();
    }
  }

  async function start() {
    if (phase === "listening") {
      await finish();
      return;
    }
    if (phase === "writing" || !State.incoming) return;
    if (isRecording()) return; // the chat or dictation has the microphone
    try {
      await startRecording(() => void finish(), 30);
    } catch {
      setPhase("failed", t("voice.micBlocked"));
      Sound.play("error");
      return;
    }
    Sound.play("peek");
    const key = State.settings.voiceShortcut || "Ctrl+Alt+V";
    setPhase("listening", t("msg.listening", { key }));
  }

  reply.addEventListener("click", () => void start());
  dismiss.addEventListener("click", () => {
    if (phase === "listening") cancelRecording();
    setPhase("idle");
    State.incoming = null;
    hooks.collapse();
  });
  toggle = () => void start();
  cancel = () => {
    if (phase === "listening") {
      cancelRecording();
      setPhase("idle");
    }
  };

  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const msg = State.incoming;
      // A new message resets the card.
      if (msg !== shownFor) {
        shownFor = msg;
        if (phase !== "listening" && phase !== "writing") {
          phase = "idle";
          detail = "";
        }
      }
      title.textContent = msg ? t("msg.from", { from: msg.from, app: msg.app }) : "";
      scam.textContent = msg ? scamLine(msg) : "";
      why.textContent = t("scam.why");
      why.style.display = msg?.scam?.level ? "" : "none";
      card.style.setProperty("--wash", washRGBA(msg?.scam?.level === 2 ? "red" : "green"));
      body.textContent = msg?.text ?? "";
      reply.textContent = phase === "listening" ? t("msg.stop") : t("msg.reply");
      reply.classList.toggle("rec", phase === "listening");
      reply.disabled = phase === "writing";
      reply.style.display = phase === "done" ? "none" : "";
      dismiss.textContent = phase === "done" ? t("reminder.ok") : t("msg.dismiss");
      status.textContent = detail;
      status.classList.toggle("err", phase === "failed");
    },
  };
}
