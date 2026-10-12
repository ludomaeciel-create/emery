// "Before I plan: 10 quick questions" — the same ten for every project, answered
// by tapping (a few seconds each), so Emery knows the board, power, budget and
// the student's level before designing anything. Every question can be left
// blank; the answers go with the first message as a short "About my project".

import { h } from "../views/dom";
import { t } from "../core/i18n";

interface Question {
  id: string;
  multi: boolean;
  options: string[];
}

/** Question ids and option ids; their words are i18n keys "bq.<id>" and "bo.<option>". */
export const QUESTIONS: Question[] = [
  { id: "where", multi: false, options: ["indoors", "outdoors", "wet", "moving"] },
  { id: "trigger", multi: true, options: ["motion", "distance", "light", "sound", "temp", "button", "time", "phone"] },
  { id: "output", multi: true, options: ["led", "buzzer", "motor", "servo", "screen", "notify", "data"] },
  { id: "board", multi: false, options: ["uno", "nano", "esp32", "microbit", "pico", "none", "unsure"] },
  { id: "power", multi: false, options: ["usb", "powerbank", "aa", "liion", "unsure"] },
  { id: "tools", multi: true, options: ["breadboard", "solder", "multimeter", "printer", "notools"] },
  { id: "level", multi: false, options: ["first", "few", "confident"] },
  { id: "budget", multi: false, options: ["zero", "ten", "thirty", "more"] },
  { id: "time", multi: false, options: ["hour", "weekend", "long"] },
  { id: "for", multi: false, options: ["me", "school", "show"] },
];

export interface Interview {
  el: HTMLElement;
  /** "About my project: …" for the first message, or "" when nothing was answered. */
  summary(): string;
  /** Hidden once the conversation has started. */
  setVisible(on: boolean): void;
}

/** Picks the board option from what is plugged in ("Arduino Uno on COM5"). */
function boardFrom(detected: string[]): string | null {
  const all = detected.join(" ").toLowerCase();
  if (all.includes("esp32")) return "esp32";
  if (all.includes("nano")) return "nano";
  if (all.includes("uno")) return "uno";
  if (all.includes("pico")) return "pico";
  return null;
}

export function buildInterview(detectedBoards: string[]): Interview {
  const chosen = new Map<string, Set<string>>();
  for (const q of QUESTIONS) chosen.set(q.id, new Set());
  const guess = boardFrom(detectedBoards);
  if (guess) chosen.get("board")!.add(guess);

  const body = h("div", { class: "b-iv-body" });
  const have = h("textarea", { class: "b-input b-iv-have", rows: "2", placeholder: t("bq.havePlaceholder") }) as HTMLTextAreaElement;

  QUESTIONS.forEach((q, i) => {
    const row = h("div", { class: "b-iv-opts" });
    const draw = () => {
      for (const b of row.querySelectorAll<HTMLButtonElement>("button")) {
        b.classList.toggle("on", chosen.get(q.id)!.has(b.dataset.opt!));
      }
    };
    for (const o of q.options) {
      const b = h("button", { class: "b-opt", text: t(`bo.${o}`) }) as HTMLButtonElement;
      b.dataset.opt = o;
      b.addEventListener("click", () => {
        const set = chosen.get(q.id)!;
        if (set.has(o)) set.delete(o);
        else {
          if (!q.multi) set.clear();
          set.add(o);
        }
        draw();
      });
      row.append(b);
    }
    draw();
    body.append(h("div", { class: "b-iv-q" },
      h("div", { class: "b-iv-label", text: `${i + 1}. ${t(`bq.${q.id}`)}${q.multi ? ` ${t("bq.many")}` : ""}` }),
      row,
    ));
  });
  body.append(h("div", { class: "b-iv-q" }, h("div", { class: "b-iv-label", text: t("bq.have") }), have));

  const toggle = h("button", { class: "b-iv-toggle" }) as HTMLButtonElement;
  const el = h("div", { class: "b-iv" }, toggle, body);
  let open = true;
  const drawToggle = () => {
    toggle.textContent = `${open ? "▾" : "▸"} ${t("bq.title")}`;
    body.style.display = open ? "" : "none";
  };
  toggle.addEventListener("click", () => {
    open = !open;
    drawToggle();
  });
  drawToggle();

  return {
    el,
    summary() {
      const lines: string[] = [];
      for (const q of QUESTIONS) {
        const picked = [...chosen.get(q.id)!];
        if (picked.length) lines.push(`- ${t(`bq.${q.id}`)} ${picked.map((o) => t(`bo.${o}`)).join(", ")}`);
      }
      const parts = have.value.trim();
      if (parts) lines.push(`- ${t("bq.have")} ${parts}`);
      return lines.length ? `${t("bq.about")}\n${lines.join("\n")}` : "";
    },
    setVisible(on: boolean) {
      el.style.display = on ? "" : "none";
    },
  };
}
