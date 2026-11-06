// Entry point: boot the bridge, wire the island, start the greeting.

import "./style.css";
import { markReady, uiLog } from "./errlog";
import { Bridge, IS_TAURI, onEvent } from "./core/bridge";
import { Sound } from "./core/sound";
import { State, type Settings } from "./core/state";
import { Island } from "./island/island";
import { registerHookHandlers } from "./island/hooks";
import { registerIntegrationHandlers, refreshConfigured } from "./island/integrations";
import { setLanguage } from "./core/i18n";
import { setPalette } from "./pal/octopus";
import { setOutfit } from "./pal/outfits";
import { listenNow } from "./views/chat";
import { isRecording, setHolding } from "./core/recorder";
import { registerPhone } from "./island/phone";
import { toggleDictation } from "./island/dictation";
import { replyByVoice } from "./views/message";
import { loadJournal, watchJournal } from "./core/journal";
import { loadMemory } from "./core/memory";
import { registerBoards } from "./core/arduino";
import { registerEveryday, onIncoming } from "./island/everyday";
import { t as tr } from "./core/i18n";
import type { IncomingMessage } from "./core/state";

async function main() {
  markReady();
  const root = document.getElementById("root");
  if (!root) return;

  void Sound.preload();

  // Settings first: the language decides every word the views are built with.
  const boot = await Bridge.boot();
  if (boot) {
    State.settings = { ...State.settings, ...boot.settings };
  }
  setLanguage(State.settings.language);
  await loadJournal();
  await loadMemory();
  watchJournal();
  setPalette(State.settings.palette);
  setOutfit(State.settings.outfit);

  const island = new Island(root);
  island.applySettings();
  State.loadIntegrationTasks();
  if (boot && !boot.cursorPoll) island.followPageCursor();

  await onEvent<{ x: number; y: number }>("cursor", ({ x, y }) => island.onCursor(x, y));

  /** Pause has to reach Rust too, or the pollers keep calling out. */
  const setPaused = (on: boolean) => {
    if (State.paused === on) return;
    State.paused = on;
    void Bridge.setPaused(on);
  };

  // Hold to talk: a press that starts a recording and lasts this long is a
  // hold, so letting go stops it. A quick tap keeps listening hands-free.
  const HOLD_MS = 700;
  let heldSince = 0;
  const pressStarts = () => {
    heldSince = isRecording() ? 0 : Date.now();
    setHolding(heldSince > 0);
  };
  const letGo = (stop: () => void) => {
    const held = heldSince > 0 && Date.now() - heldSince >= HOLD_MS;
    heldSince = 0;
    setHolding(false);
    if (held && isRecording()) stop();
  };

  await onEvent<string>("tray", (what) => {
    switch (what) {
      case "voice-up":
        letGo(() => listenNow());
        break;
      case "dictate-up":
        letGo(() => void toggleDictation(island));
        break;
      case "settings":
        setPaused(false);
        island.alert("settings");
        break;
      case "open":
        setPaused(false);
        island.alert(State.defaultView());
        break;
      case "voice":
        // A WhatsApp message is on screen: the shortcut answers it.
        if (State.mode === "expanded" && State.view === "message" && State.incoming) {
          replyByVoice();
          break;
        }
        // The voice shortcut: open on the chat and start listening at once.
        setPaused(false);
        if (State.pendingApproval) {
          island.alert("approval");
          break;
        }
        if (State.mode !== "expanded" || State.view !== "prompt") island.alert("prompt");
        pressStarts();
        window.setTimeout(listenNow, 150);
        break;
      case "dictate":
        setPaused(false);
        pressStarts();
        void toggleDictation(island);
        break;
      case "toggle":
        // The global shortcut: open on the chat, ready to type; again to close.
        // An approval card stays put — it is waiting for an answer.
        if (State.mode === "expanded") {
          if (State.view !== "approval") island.collapse();
        } else {
          setPaused(false);
          island.alert(State.pendingApproval ? "approval" : "prompt");
        }
        break;
      case "pause":
        setPaused(!State.paused);
        if (State.paused) island.fsm.forceHidden();
        else island.reveal();
        break;
    }
  });

  await onEvent<null>("screen-changed", () => void Bridge.reposition());

  // A reminder came due: it stays on screen until "Got it".
  const showReminder = (text: string) => {
    // Never cover a permission card: try again once it has been answered.
    if (State.pendingApproval) {
      window.setTimeout(() => showReminder(text), 20_000);
      return;
    }
    setPaused(false);
    State.noteMessage = `⏰ ${text}`;
    State.noteSticky = true;
    State.isPinned = true;
    island.alert("note");
    Sound.play("approve");
    State.notify();
  };
  await onEvent<{ text: string }>("reminder", ({ text }) => showReminder(text));

  // A WhatsApp message: shown on the island unless something more important is
  // there (a permission card, the chat you're typing in, a dictation, a reminder).
  await onEvent<IncomingMessage>("incoming-message", (msg) => {
    State.lastIncoming = msg;
    // Scam flags, and held quietly during a focus session.
    if (onIncoming(msg)) return;
    if (!State.settings.messagesOnScreen || State.paused) return;
    const busy =
      !!State.pendingApproval ||
      State.isPinned ||
      (State.mode === "expanded" && State.view === "prompt");
    if (busy) return;
    State.incoming = msg;
    island.alert("message");
    Sound.play("peek");
    State.notify();
  });

  // The settings window writes preferences; apply them here without a restart.
  await onEvent<Settings>("settings-changed", (s) => {
    // A new language rebuilds the island with the new words.
    if (s.language !== undefined && s.language !== State.settings.language) {
      window.location.reload();
      return;
    }
    State.settings = { ...State.settings, ...s };
    setPalette(State.settings.palette);
    setOutfit(State.settings.outfit);
    island.applySettings();
    State.loadIntegrationTasks();
    void refreshConfigured();
  });

  // A board plugged in: say what it is and which port to pick.
  registerBoards((e) => {
    if (!State.settings.arduinoHelper || State.paused || State.pendingApproval || State.isPinned) return;
    if (State.mode === "expanded" && State.view === "prompt") return;
    const b = e.added[0];
    if (!b) return;
    State.noteMessage = b.driverProblem
      ? tr("board.driver", { name: b.name })
      : tr("board.plugged", { name: b.name, port: b.port });
    State.noteSticky = false;
    island.alert("note");
    Sound.play(b.driverProblem ? "question" : "peek");
    State.notify();
  });

  registerEveryday(island);
  registerHookHandlers(island);
  registerPhone();
  registerIntegrationHandlers(island);

  island.launch();

  // In a plain browser there is no wake strip behind the cursor: make the whole
  // page wake the island so the visuals can be checked with `npm run dev`.
  if (!IS_TAURI) {
    document.addEventListener("click", () => Sound.resume(), { once: true });
  }
}

main().catch((e: unknown) => uiLog(`island start failed: ${(e as { stack?: string })?.stack ?? String(e)}`));
