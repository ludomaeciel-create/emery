// Hand a plan to Emery Lab: left where the lab looks for it (shared storage),
// sent to the lab window as an event too, and the lab opened. Used by the
// Project Builder window and by the Telegram builder.

import { emitTo } from "@tauri-apps/api/event";
import { Bridge } from "../core/bridge";
import type { PlanPart, PlanWire } from "./diagram";

export interface LabPlan {
  title: string;
  summary?: string;
  parts: PlanPart[];
  wires: PlanWire[];
  code: string;
  libraries?: string[];
}

/** `history`: the conversation so far ("Student: …", "Emery: …"), so Emery in the lab remembers it. */
export async function sendToLab(p: LabPlan, history: string[]) {
  const data = { plan: { title: p.title, summary: p.summary, parts: p.parts, wires: p.wires, code: p.code, libraries: p.libraries }, at: Date.now(), history: history.slice(-10) };
  try {
    localStorage.setItem("emery.labImport", JSON.stringify(data));
  } catch {
    /* storage full or off: the event below still carries it */
  }
  await Bridge.openLabWindow();
  await emitTo("lab", "lab-import", data).catch(() => {});
}
