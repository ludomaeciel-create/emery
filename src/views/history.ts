// 🕘 Emery's memory: the last three months, by day. A chat continues where
// it stopped; an agent's work opens a recap ("what did my agent build?").

import { h, clear } from "./dom";
import type { ViewHost } from "./views";
import { State } from "../core/state";
import { t, lang } from "../core/i18n";
import { cleanRequest, dayLabel, memoryData, projectNotes, resumePrompt, type ProjectNote, type SavedChat, type WorkItem } from "../core/memory";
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
  /** The project whose page is open in the list. */
  let openProject = "";
  let copiedFor = "";

  function projectQuestion(p: ProjectNote): string {
    return (
      `My project "${p.name}" (folder ${p.cwd}). Emery's notebook for it:\n` +
      (p.stopped ? `Where I stopped: ${p.stopped}\n` : "") +
      (p.next ? `Next step noted: ${p.next}\n` : "") +
      `My requests to my coding agent, newest first:\n${p.recent.map((r) => `- ${new Date(r.at).toLocaleDateString()}: ${r.request}${r.problems ? ` (${r.problems} problem(s))` : ""}`).join("\n")}\n` +
      "Tell me in a few lines where I am in this project, what I have already learned on the way, and the next step to continue. " +
      forReader()
    );
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = h("textarea", {}) as HTMLTextAreaElement;
      area.value = text;
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
  }

  function projectRows(): HTMLElement[] {
    const notes = projectNotes().slice(0, 6);
    if (notes.length === 0) return [];
    const out: HTMLElement[] = [h("div", { class: "hist-day", text: t("nb.title") })];
    for (const p of notes) {
      const time = dayLabel(p.lastAt, lang(), t("journal.today"), t("journal.yesterday"));
      const row = h(
        "button",
        { class: "hist-row" },
        h("span", { class: "hist-icon", text: "📁" }),
        h("span", { class: "hist-text", text: p.name }),
        h("span", { class: "hist-time", text: time }),
      );
      row.addEventListener("click", () => {
        openProject = openProject === p.key ? "" : p.key;
        drawnKey = "";
        draw();
      });
      out.push(row);
      if (openProject !== p.key) continue;
      const copy = h("button", { class: "btn primary", text: copiedFor === p.key ? t("nb.copied") : t("nb.copy") }) as HTMLButtonElement;
      copy.addEventListener("click", () => {
        void copyText(resumePrompt(p)).then(() => {
          copiedFor = p.key;
          drawnKey = "";
          draw();
        });
      });
      const recap = h("button", { class: "btn secondary", text: t("nb.recap") }) as HTMLButtonElement;
      recap.addEventListener("click", () => void askFresh(projectQuestion(p), t("mem.recapShown", { project: p.name }), () => hooks.openChat()));
      out.push(
        h(
          "div",
          { class: "nb-page" },
          h("div", { class: "nb-label", text: t("nb.stopped") }),
          h("div", { class: "nb-text", text: p.stopped || "…" }),
          p.next ? h("div", { class: "nb-label", text: t("nb.nextLabel") }) : null,
          p.next ? h("div", { class: "nb-text", text: p.next }) : null,
          h("div", { class: "nb-meta", text: t("nb.sessions", { count: p.turns, when: time }) }),
          h("div", { class: "nb-actions" }, copy, recap),
        ),
      );
    }
    return out;
  }

  function draw() {
    const { chats, work } = memoryData();
    const q = search.value.trim().toLowerCase();
    const notes = projectNotes();
    const key = `${chats.length}:${work.length}:${chats[0]?.updatedAt ?? 0}:${q}:${notes.length}:${notes[0]?.lastAt ?? 0}:${notes[0]?.summarizedAt ?? 0}:${openProject}`;
    if (key === drawnKey) return;
    drawnKey = key;
    clear(list);
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    const rows: Row[] = [
      ...chats.filter((c) => match(c.title) || c.messages.some((m) => match(m.content))).map((c) => ({ at: c.updatedAt, chat: c })),
      ...work.filter((w) => match(`${w.project} ${w.request} ${w.agent}`)).map((w) => ({ at: w.at, work: w })),
    ].sort((a, b) => b.at - a.at);
    // The project notebook first (not while searching).
    if (!q) list.append(...projectRows());
    if (rows.length === 0) {
      if (q || notes.length === 0) list.append(h("div", { class: "sub", text: q ? t("mem.noMatch") : t("mem.empty") }));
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
          h("span", { class: "hist-text", text: `${w.project} · ${cleanRequest(w.request) || w.agent}` }),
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
