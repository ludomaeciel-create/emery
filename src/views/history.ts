// 🕘 Emery's memory: the last three months, by day. A chat continues where
// it stopped; an agent's work opens a recap ("what did my agent build?").

import { h, clear } from "./dom";
import type { ViewHost } from "./views";
import { State } from "../core/state";
import { t, lang } from "../core/i18n";
import { dayLabel, memoryData, type SavedChat, type WorkItem } from "../core/memory";
import { askFresh, continueChat } from "./chat";
import { forReader } from "../core/level";

type Row = { at: number; chat?: SavedChat; work?: WorkItem };

function workQuestion(w: WorkItem): string {
  return (
    `On ${new Date(w.at).toLocaleString()}, my coding agent (${w.agent}) worked on my project "${w.project}".\n` +
    (w.request ? `What I asked: ${w.request}\n` : "") +
    (w.steps.length ? `Its last steps:\n${w.steps.map((s) => `- ${s}`).join("\n")}\n` : "") +
    (w.problems ? `It hit ${w.problems} problem(s) on the way.\n` : "") +
    "Remind me in a few lines what was built, and what I could do next to continue. " +
    forReader()
  );
}

export function buildHistory(hooks: { openChat(): void; collapse(): void }): ViewHost {
  const search = h("input", { type: "text", class: "chat-input hist-search", spellcheck: "false" }) as HTMLInputElement;
  const list = h("div", { class: "hist-list" });
  const back = h("button", { class: "btn secondary", text: t("mem.back") });
  const head = h("div", { class: "hist-head" }, h("div", { class: "title", text: t("mem.title") }), back);
  const card = h("div", { class: "card wash" }, h("div", { class: "stack hist-stack" }, head, search, list));
  card.style.setProperty("--wash", "rgba(99,102,241,0.45)");
  back.addEventListener("click", () => hooks.openChat());
  search.addEventListener("keydown", (e) => e.stopPropagation());
  search.addEventListener("input", () => draw());

  let drawnKey = "";

  function draw() {
    const { chats, work } = memoryData();
    const q = search.value.trim().toLowerCase();
    const key = `${chats.length}:${work.length}:${chats[0]?.updatedAt ?? 0}:${q}`;
    if (key === drawnKey) return;
    drawnKey = key;
    clear(list);
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    const rows: Row[] = [
      ...chats.filter((c) => match(c.title) || c.messages.some((m) => match(m.content))).map((c) => ({ at: c.updatedAt, chat: c })),
      ...work.filter((w) => match(`${w.project} ${w.request} ${w.agent}`)).map((w) => ({ at: w.at, work: w })),
    ].sort((a, b) => b.at - a.at);
    if (rows.length === 0) {
      list.append(h("div", { class: "sub", text: q ? t("mem.noMatch") : t("mem.empty") }));
      return;
    }
    let lastDay = "";
    for (const r of rows.slice(0, 150)) {
      const day = dayLabel(r.at, lang(), t("journal.today"), t("journal.yesterday"));
      if (day !== lastDay) {
        lastDay = day;
        list.append(h("div", { class: "hist-day", text: day }));
      }
      const time = new Date(r.at).toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
      if (r.chat) {
        const c = r.chat;
        const row = h(
          "button",
          { class: "hist-row", title: t("mem.continue") },
          h("span", { class: "hist-icon", text: "💬" }),
          h("span", { class: "hist-text", text: c.title }),
          h("span", { class: "hist-time", text: time }),
        );
        row.addEventListener("click", () => void continueChat(c.id));
        list.append(row);
      } else if (r.work) {
        const w = r.work;
        const row = h(
          "button",
          { class: "hist-row", title: t("mem.recap") },
          h("span", { class: "hist-icon", text: "🛠" }),
          h("span", { class: "hist-text", text: `${w.project} · ${w.request || w.agent}` }),
          h("span", { class: "hist-time", text: time }),
        );
        row.addEventListener("click", () =>
          void askFresh(workQuestion(w), t("mem.recapShown", { project: w.project }), () => hooks.openChat()),
        );
        list.append(row);
      }
    }
  }

  return {
    el: h("div", { class: "view" }, card),
    sync() {
      search.placeholder = t("mem.search");
      if (State.view === "history") draw();
    },
    focus() {
      drawnKey = "";
      draw();
    },
  };
}
