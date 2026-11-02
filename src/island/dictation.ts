// Dictation (Ctrl+Shift+Space): hold while you speak (or tap, speak, tap again) — Emery writes it down
// cleanly and types it where your cursor is, in any app. Ending with "make it
// shorter" or "more polite" changes the text instead of being typed.
//
// The island never takes the keyboard focus while dictating (the note view has
// no text field), so the paste lands in the window you were typing in.

import { Bridge } from "../core/bridge";
import { Sound } from "../core/sound";
import { State } from "../core/state";
import { t, promptLanguage } from "../core/i18n";
import { isRecording, startRecording, stopRecording } from "../core/recorder";
import type { Island } from "./island";

/** A minute of speech is plenty for a message, and keeps the upload small. */
const MAX_DICTATION_SECONDS = 60;

let dictating = false;
let busy = false;

function show(island: Island, message: string, pinned: boolean) {
  State.noteMessage = message;
  State.noteSticky = false;
  // alert() copies isPinned into the state machine, so set it first.
  State.isPinned = pinned;
  island.alert("note");
  State.notify();
}

async function finish(island: Island) {
  if (!dictating) return;
  dictating = false;
  busy = true;
  State.stateOverride = null;
  try {
    const audio = await stopRecording().catch(() => null);
    if (!audio) {
      show(island, t("voice.nothing"), false);
      Sound.play("blip");
      return;
    }
    show(island, t("dictate.working"), true);
    State.stateOverride = "thinking";
    await Bridge.dictate(audio, promptLanguage());
    State.stateOverride = null;
    island.collapse();
    Sound.play("send");
  } catch (err) {
    State.stateOverride = null;
    show(island, String(err).replace(/^Error:\s*/, ""), false);
    Sound.play("error");
  } finally {
    busy = false;
    State.notify();
  }
}

/** The dictation shortcut was pressed: start, or stop and type. */
export async function toggleDictation(island: Island) {
  if (busy) return;
  if (dictating) {
    await finish(island);
    return;
  }
  // The chat's microphone is in use: one recording at a time.
  if (isRecording()) return;
  try {
    await startRecording(() => void finish(island), MAX_DICTATION_SECONDS);
  } catch {
    show(island, t("voice.micBlocked"), false);
    Sound.play("error");
    return;
  }
  dictating = true;
  Sound.play("peek");
  const key = State.settings.dictateShortcut || "Ctrl+Shift+Space";
  show(island, t("dictate.listening", { key }), true);
  State.stateOverride = "searching";
  State.notify();
}
