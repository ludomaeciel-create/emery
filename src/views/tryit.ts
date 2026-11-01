// "✍️ Your turn": the agent's code with a few lines hidden. The student writes
// them, Emery checks. Hint and answer are one tap away, and "Another one"
// moves to the next piece of the same changes.

import { h } from "./dom";
import type { ViewHost } from "./views";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { washRGBA } from "../core/layout";
import { tryAnother, tryCheck, tryShowAnswer, tryShowHint } from "../island/coach";

export function buildTryIt(hooks: { collapse(): void }): ViewHost {
  const title = h("div", { class: "title try-title" });
  const intro = h("div", { class: "sub try-intro", text: t("try.intro") });
  const before = h("pre", { class: "try-code try-before" });
  const gap = h("div", { class: "try-gap" });
  const after = h("pre", { class: "try-code try-after" });
  const code = h("div", { class: "try-snippet" }, before, gap, after);
  const box = h("textarea", { class: "try-input", rows: "3", spellcheck: "false" }) as HTMLTextAreaElement;
  const hint = h("div", { class: "sub try-hint" });
  const feedback = h("div", { class: "try-feedback" });
  const answer = h("pre", { class: "try-code try-answer" });
  const check = h("button", { class: "btn primary", text: t("try.check") }) as HTMLButtonElement;
  const hintBtn = h("button", { class: "btn secondary", text: t("try.hint") }) as HTMLButtonElement;
  const show = h("button", { class: "btn secondary", text: t("try.answer") }) as HTMLButtonElement;
  const another = h("button", { class: "btn secondary", text: t("try.another") }) as HTMLButtonElement;
  const close = h("button", { class: "btn secondary", text: t("btn.ok") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row try-row" }, check, hintBtn, show, another, close);
  const card = h(
    "div",
    { class: "card wash" },
    h("div", { class: "try-body" }, title, intro, code, box, hint, feedback, answer, row),
  );
  card.style.setProperty("--wash", washRGBA("indigo"));

  box.placeholder = t("try.placeholder");
  // Typing here must never reach the island's own shortcuts.
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void tryCheck(box.value);
    // Tab writes an indent instead of leaving the box.
    if (e.key === "Tab") {
      e.preventDefault();
      const at = box.selectionStart;
      box.setRangeText("  ", at, box.selectionEnd, "end");
    }
  });
  check.addEventListener("click", () => void tryCheck(box.value));
  hintBtn.addEventListener("click", () => tryShowHint());
  show.addEventListener("click", () => tryShowAnswer());
  another.addEventListener("click", () => {
    box.value = "";
    tryAnother();
  });
  close.addEventListener("click", () => {
    State.isPinned = false;
    State.tryit = null;
    hooks.collapse();
  });

  let drawn = "";
  return {
    el: h("div", { class: "view" }, card),
    focus() {
      box.focus();
    },
    sync() {
      const ex = State.tryit;
      if (!ex) return;
      const key = `${ex.file}:${ex.skip}:${ex.answer.length}`;
      if (key !== drawn) {
        drawn = key;
        box.value = "";
        title.textContent = t("try.title", { file: ex.file.split(/[\\/]/).pop() ?? ex.file });
        before.textContent = ex.before;
        after.textContent = ex.after;
        const lines = ex.answer.split(/\r?\n/).length;
        gap.textContent = t("try.gap", { lines });
        // Show the gap with a few lines of code around it.
        requestAnimationFrame(() => {
          code.scrollTop = Math.max(0, gap.offsetTop - 52);
        });
      }
      before.style.display = ex.before ? "" : "none";
      after.style.display = ex.after ? "" : "none";
      hint.textContent = ex.showHint ? `💡 ${ex.hint}` : "";
      hint.style.display = ex.showHint ? "" : "none";
      const done = ex.result === "right" || ex.showAnswer;
      feedback.className = `try-feedback ${ex.result}`;
      feedback.textContent =
        ex.result === "checking" ? t("try.checking")
        : ex.result === "right" ? `${t("try.right")} ${ex.feedback}`.trim()
        : ex.result === "close" ? `${t("try.close")} ${ex.feedback}`.trim()
        : ex.result === "wrong" ? `${t("try.wrong")} ${ex.feedback}`.trim()
        : "";
      feedback.style.display = feedback.textContent ? "" : "none";
      answer.textContent = ex.showAnswer || ex.result === "right" ? `${t("try.agentWrote")}\n${ex.answer}` : "";
      answer.style.display = answer.textContent ? "" : "none";
      check.disabled = ex.result === "checking";
      check.style.display = done ? "none" : "";
      hintBtn.style.display = done || ex.showHint ? "none" : "";
      show.style.display = done ? "none" : "";
      another.style.display = done ? "" : "none";
    },
  };
}
