// "🧠 Quiz me": three questions on what the agent just built, so the student
// doesn't just ship code — they understand it. Pick an answer, see why, next.

import { h, clear } from "./dom";
import type { ViewHost } from "./views";
import { State } from "../core/state";
import { t } from "../core/i18n";
import { washRGBA } from "../core/layout";
import { quizNext, quizPick } from "../island/coach";

export function buildQuiz(hooks: { collapse(): void }): ViewHost {
  const progress = h("div", { class: "quiz-progress" });
  const question = h("div", { class: "title quiz-q" });
  const options = h("div", { class: "quiz-options" });
  const why = h("div", { class: "sub quiz-why" });
  const next = h("button", { class: "btn primary" }) as HTMLButtonElement;
  const close = h("button", { class: "btn secondary", text: t("btn.ok") }) as HTMLButtonElement;
  const row = h("div", { class: "msg-row" }, next, close);
  const card = h("div", { class: "card wash" }, h("div", { class: "quiz-body" }, progress, question, options, why, row));
  card.style.setProperty("--wash", washRGBA("indigo"));
  next.addEventListener("click", () => quizNext());
  close.addEventListener("click", () => {
    State.isPinned = false;
    State.quiz = null;
    hooks.collapse();
  });

  let drawnFor = "";
  return {
    el: h("div", { class: "view" }, card),
    sync() {
      const quiz = State.quiz;
      if (!quiz) return;
      if (quiz.done) {
        const total = quiz.questions.length;
        progress.textContent = t("quiz.title");
        question.textContent = t("quiz.score", { score: quiz.score, total });
        why.textContent = t(quiz.score === total ? "quiz.perfect" : quiz.score === 0 ? "quiz.zero" : "quiz.good");
        clear(options);
        drawnFor = "";
        next.style.display = "none";
        close.style.display = "";
        return;
      }
      const q = quiz.questions[quiz.index];
      const key = `${quiz.index}:${quiz.picked}`;
      progress.textContent = `${t("quiz.title")} · ${quiz.index + 1}/${quiz.questions.length}`;
      question.textContent = q.q;
      if (drawnFor !== key) {
        drawnFor = key;
        clear(options);
        q.options.slice(0, 4).forEach((text, i) => {
          const b = h("button", { class: "quiz-option", text }) as HTMLButtonElement;
          if (quiz.picked >= 0) {
            b.disabled = true;
            if (i === q.answer) b.classList.add("right");
            else if (i === quiz.picked) b.classList.add("wrong");
          }
          b.addEventListener("click", () => quizPick(i));
          options.append(b);
        });
      }
      const answered = quiz.picked >= 0;
      why.textContent = answered
        ? `${quiz.picked === q.answer ? t("quiz.right") : t("quiz.wrong")} ${q.why ?? ""}`
        : "";
      next.style.display = answered ? "" : "none";
      next.textContent = quiz.index + 1 < quiz.questions.length ? t("quiz.next") : t("quiz.finish");
      close.style.display = answered ? "none" : "";
    },
  };
}
