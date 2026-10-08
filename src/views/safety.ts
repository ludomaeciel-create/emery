// The safety net on the island:
//   * the "Emery paused …" card, when a risky command or a key in a commit was
//     stopped (Allow once lets the agent's next try through);
//   * the Undo row on the finished card: put back what the agent changed in
//     its last turn, with Redo straight after.

import { h } from "./dom";
import type { ViewHost } from "./views";
import { Bridge } from "../core/bridge";
import { Sound } from "../core/sound";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { washRGBA } from "../core/layout";
import { guardWhy } from "../island/hooks";
import { findWayOut, improvePrompt, stuckWhy } from "../island/coach";
import { agentDisplayName } from "../core/agents";

export function buildGuard(hooks: { collapse(): void; notify(): void }): ViewHost {
  const title = h("div", { class: "title" });
  const code = h("div", { class: "code guard-code" });
  const why = h("div", { class: "sub guard-why" });
  const status = h("div", { class: "msg-status" });
  const allow = h("button", { class: "btn secondary", text: t("guard.allowOnce") }) as HTMLButtonElement;
  const ok = h("button", { class: "btn primary", text: t("btn.ok") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, ok, allow, status);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack msg-stack" }, title, code, why, row));
  card.style.setProperty("--wash", washRGBA("red"));

  let allowedFor = "";
  allow.addEventListener("click", () => {
    const g = State.guardPause;
    if (!g) return;
    void Bridge.guardAllowOnce(g.pause.command);
    allowedFor = g.pause.command;
    Sound.play("approve");
    hooks.notify();
  });
  ok.addEventListener("click", () => {
    State.isPinned = false;
    hooks.collapse();
  });

  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const g = State.guardPause;
      if (!g) return;
      const agent = agentDisplayName(g.agent);
      title.textContent = t("guard.paused", { agent });
      code.textContent = g.pause.command;
      why.textContent = guardWhy(g);
      why.title = g.pause.kind === "secret" ? t("guard.fixTip") : "";
      const done = allowedFor === g.pause.command;
      status.textContent = done ? t("guard.allowed") : "";
      allow.style.display = done ? "none" : "";
    },
  };
}

/** The Undo row for the finished card; null when there is nothing to undo. */
export function buildUndoRow(onChange: () => void): { el: HTMLElement; sync(): void } {
  const button = h("button", { class: "btn secondary undo-btn" }) as HTMLButtonElement;
  const note = h("div", { class: "msg-status" });
  const el = h("div", { class: "msg-row undo-row" }, button, note);
  let phase: "offer" | "confirm" | "working" | "done" | "failed" = "offer";
  let shownFor = "";
  let redo: { cwd: string; id: string } | null = null;
  let count = 0;
  let confirmTimer: number | null = null;

  button.addEventListener("click", async () => {
    const c = State.lastChanges;
    if (phase === "done" && redo) {
      // Redo: back to the agent's version.
      const target = redo;
      phase = "working";
      onChange();
      try {
        await Bridge.snapshotRestore(target.cwd, target.id);
        phase = "offer";
        redo = null;
        Sound.play("approve");
      } catch (err) {
        phase = "failed";
        note.textContent = String(err).replace(/^Error:\s*/, "");
      }
      onChange();
      return;
    }
    if (!c) return;
    if (phase === "offer") {
      // Two clicks: undoing a whole turn is not something to do by accident.
      phase = "confirm";
      if (confirmTimer != null) window.clearTimeout(confirmTimer);
      confirmTimer = window.setTimeout(() => {
        if (phase === "confirm") {
          phase = "offer";
          onChange();
        }
      }, 4000);
      onChange();
      return;
    }
    if (phase !== "confirm") return;
    phase = "working";
    State.isPinned = true;
    onChange();
    try {
      const r = await Bridge.snapshotRestore(c.cwd, c.snapshot);
      redo = { cwd: c.cwd, id: r.redo };
      count = r.restored;
      phase = "done";
      Sound.play("send");
    } catch (err) {
      phase = "failed";
      note.textContent = String(err).replace(/^Error:\s*/, "");
      Sound.play("error");
    } finally {
      State.isPinned = false;
    }
    onChange();
  });

  return {
    el,
    sync() {
      const c = State.lastChanges;
      const key = c ? `${c.session}:${c.snapshot}` : "";
      if (key !== shownFor) {
        shownFor = key;
        if (phase !== "done" && phase !== "working") phase = "offer";
      }
      const visible = !!c && c.count > 0 && (!c.agentId || c.agentId === State.focusTask?.id);
      el.style.display = visible || phase === "done" ? "" : "none";
      if (!c) return;
      button.disabled = phase === "working";
      button.classList.toggle("danger-soft", phase === "confirm");
      switch (phase) {
        case "offer":
          button.textContent = t("undo.button", { count: c.count });
          button.title = t("undo.changed", { count: c.count, files: c.files.slice(0, 3).join(", ") });
          note.textContent = "";
          break;
        case "confirm":
          button.textContent = t("undo.confirm", { count: c.count });
          note.textContent = "";
          break;
        case "working":
          button.textContent = t("undo.working");
          break;
        case "done":
          button.textContent = t("undo.redo");
          note.textContent = t("undo.done", { count });
          break;
        case "failed":
          button.textContent = t("undo.button", { count: c.count });
          break;
      }
    },
  };
}

/** "🌀 Claude Code seems stuck": what is repeating, and a way out. */
export function buildStuck(hooks: { collapse(): void }): ViewHost {
  const title = h("div", { class: "title" });
  const why = h("div", { class: "code guard-code" });
  const tip = h("div", { class: "sub guard-why", text: t("stuck.tip") });
  const help = h("button", { class: "btn primary", text: t("stuck.wayOut") }) as HTMLButtonElement;
  const ok = h("button", { class: "btn secondary", text: t("btn.ok") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, help, ok);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack msg-stack" }, title, why, tip, row));
  card.style.setProperty("--wash", washRGBA("amber"));
  help.addEventListener("click", () => findWayOut());
  ok.addEventListener("click", () => {
    State.isPinned = false;
    hooks.collapse();
  });
  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const s = State.stuck;
      if (!s) return;
      title.textContent = t("stuck.title", { agent: s.agent });
      why.textContent = stuckWhy(s);
    },
  };
}

/** "💬 Tip": the request to the agent is too vague; help write a better one. */
export function buildTip(hooks: { collapse(): void }): ViewHost {
  const title = h("div", { class: "title", text: t("coachp.title") });
  const said = h("div", { class: "code guard-code" });
  const why = h("div", { class: "sub guard-why" });
  const help = h("button", { class: "btn primary", text: t("coachp.help") }) as HTMLButtonElement;
  const ok = h("button", { class: "btn secondary", text: t("btn.ok") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, help, ok);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack msg-stack" }, title, said, why, row));
  card.style.setProperty("--wash", washRGBA("cyan"));
  help.addEventListener("click", () => improvePrompt());
  ok.addEventListener("click", () => hooks.collapse());
  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const tip = State.promptTip;
      if (!tip) return;
      said.textContent = `“${tip.prompt}”`;
      why.textContent = t(tip.reason === "short" ? "coachp.short" : "coachp.vague", { agent: tip.agent });
    },
  };
}
