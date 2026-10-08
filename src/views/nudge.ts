// The everyday helpers' card: a title, one line, and one or two buttons —
// "📚 3 questions are waiting", "⏰ Break time!", "💬 Mum is still waiting",
// "⏰ You promised Ana…". Never takes the keyboard.

import { h } from "./dom";
import type { ViewHost } from "./views";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { washRGBA } from "../core/layout";

export function buildNudge(hooks: { collapse(): void }): ViewHost {
  const title = h("div", { class: "title" });
  const text = h("div", { class: "sub guard-why nudge-text" });
  const primary = h("button", { class: "btn primary" }) as HTMLButtonElement;
  const secondary = h("button", { class: "btn secondary" }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, primary, secondary);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack msg-stack" }, title, text, row));
  const close = () => {
    State.isPinned = false;
    State.nudge = null;
    hooks.collapse();
  };
  primary.addEventListener("click", () => {
    const run = State.nudge?.primary?.run;
    close();
    run?.();
  });
  secondary.addEventListener("click", () => {
    const run = State.nudge?.secondary?.run;
    close();
    run?.();
  });
  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const n = State.nudge;
      if (!n) return;
      card.style.setProperty("--wash", washRGBA(n.wash));
      title.textContent = n.title;
      text.textContent = n.text;
      primary.textContent = n.primary?.label ?? t("btn.ok");
      secondary.textContent = n.secondary?.label ?? "";
      secondary.style.display = n.secondary ? "" : "none";
    },
  };
}
