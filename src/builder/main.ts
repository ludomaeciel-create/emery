// The Project Builder window: say what you want to build, show Emery your
// parts, and get back a plan you can follow — parts, a wiring diagram, steps
// to tick off, the Arduino code — then check your wiring with a photo.

import "./builder.css";
import { Bridge, onDragDrop, onEvent } from "../core/bridge";
import { sendToLab as toLab } from "./toLab";
import type { Settings } from "../core/state";
import { DEFAULT_SETTINGS, State } from "../core/state";
import { h, clear } from "../views/dom";
import { t, setLanguage, lang } from "../core/i18n";
import { forReader } from "../core/level";
import { boardsLine } from "../core/arduino";
import { wiringSvg, type PlanPart, type PlanWire } from "./diagram";
import { buildInterview, type Interview } from "./interview";
import { toBenchTwin } from "./benchtwin";

interface Plan {
  title: string;
  summary: string;
  parts: PlanPart[];
  wires: PlanWire[];
  steps: string[];
  code: string;
  libraries: string[];
  warnings: string[];
  test: string;
}

/** Hand the plan to Emery Lab, with the conversation so Emery in the lab knows what was said. */
async function sendToLab(p: Plan) {
  const history = turns.slice(-10).map((t) => `${t.role === "user" ? "Student" : "Emery"}: ${t.text.replace(/\(Plan: [\s\S]*\)$/, "(made the plan)").slice(0, 700)}`);
  await toLab(p, history);
}

interface Reply {
  say?: string;
  parts_seen?: string[];
  questions?: string[];
  plan?: Plan | null;
}

interface Turn {
  role: "user" | "model";
  text: string;
  images: string[];
}

const turns: Turn[] = [];
/** Photos chosen for the next message. */
let pending: string[] = [];
let plan: Plan | null = null;
let busy = false;
const done = new Set<number>();
/** The 10 quick questions, shown until the first message. */
let interview: Interview | null = null;
/** "I have it" / "I don't have it" the student changed on the parts list (part id → has it). */
const haveNow = new Map<string, boolean>();

const root = document.getElementById("builder-root")!;

// ── Memory: the conversation survives closing the window; past projects stay listed ──

interface Saved {
  id: string;
  at: number;
  title: string;
  turns: Turn[];
  plan: Plan | null;
  done: number[];
  have: [string, boolean][];
}
const CURRENT = "emery.builder.current", PROJECTS = "emery.builder.projects";
let sessionId = `p${Date.now().toString(36)}`;

function snapshot(): Saved {
  return { id: sessionId, at: Date.now(), title: plan?.title || turns.find((x) => x.role === "user")?.text.slice(0, 60) || t("b.untitled"), turns: [...turns], plan, done: [...done], have: [...haveNow] };
}

function readProjects(): Saved[] {
  try {
    const list = JSON.parse(localStorage.getItem(PROJECTS) ?? "[]") as Saved[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Keep the conversation now (after every answer, every tick on the plan). */
function remember() {
  if (!turns.length) return;
  const snap = snapshot();
  try {
    localStorage.setItem(CURRENT, JSON.stringify(snap));
    // Every project with a conversation is in the list, newest first (up to 40).
    const list = [snap, ...readProjects().filter((x) => x.id !== snap.id)].slice(0, 40);
    localStorage.setItem(PROJECTS, JSON.stringify(list));
  } catch {
    /* storage full: the conversation still works, it just isn't kept */
  }
  drawProjectsButton();
}

/** Bring a saved conversation back on screen. */
function restore(saved: Saved) {
  sessionId = saved.id;
  turns.length = 0;
  turns.push(...saved.turns);
  plan = saved.plan ? normalize(saved.plan) : null;
  done.clear();
  for (const i of saved.done ?? []) done.add(i);
  haveNow.clear();
  for (const [k, v] of saved.have ?? []) haveNow.set(k, v);
  clear(log);
  log.append(bubble({ role: "model", text: t("b.hello"), images: [] }));
  for (const turn of turns) log.append(bubble({ ...turn, text: turn.role === "model" ? turn.text.replace(/\n\(Plan: [\s\S]*\)$/, "") : turn.text }));
  interview?.setVisible(turns.length === 0);
  check.disabled = !plan;
  drawPlan();
  log.scrollTop = log.scrollHeight;
  try {
    localStorage.setItem(CURRENT, JSON.stringify(snapshot()));
  } catch {
    /* fine */
  }
}

function newProject() {
  remember();
  sessionId = `p${Date.now().toString(36)}`;
  turns.length = 0;
  plan = null;
  done.clear();
  haveNow.clear();
  pending = [];
  void drawThumbs();
  input.value = "";
  status.textContent = "";
  clear(log);
  log.append(bubble({ role: "model", text: t("b.hello"), images: [] }));
  interview?.setVisible(true);
  check.disabled = true;
  drawPlan();
  try {
    localStorage.removeItem(CURRENT);
  } catch {
    /* fine */
  }
  drawProjectsButton();
}

const projectsBtn = h("button", { class: "b-btn" }) as HTMLButtonElement;
const newBtn = h("button", { class: "b-btn", text: t("b.newProject") }) as HTMLButtonElement;
const projectsPanel = h("div", { class: "b-projects", hidden: "" });
newBtn.addEventListener("click", () => {
  if (busy) return;
  newProject();
  projectsPanel.hidden = true;
});
projectsBtn.addEventListener("click", () => {
  projectsPanel.hidden = !projectsPanel.hidden;
  if (!projectsPanel.hidden) drawProjects();
});

function drawProjectsButton() {
  projectsBtn.textContent = t("b.myProjects", { n: readProjects().length });
}

function drawProjects() {
  clear(projectsPanel);
  const list = readProjects();
  projectsPanel.append(h("div", { class: "b-projects-head" }, h("b", { text: t("b.myProjectsTitle") }), h("button", { class: "b-thumb-x", text: "×", onclick: () => (projectsPanel.hidden = true) })));
  if (!list.length) projectsPanel.append(h("p", { class: "b-hint", text: t("b.noProjects") }));
  for (const item of list) {
    const when = new Date(item.at).toLocaleString(lang(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const open = h("button", { class: "b-btn primary", text: t("b.openProject") });
    open.addEventListener("click", () => {
      if (busy) return;
      remember();
      restore(item);
      projectsPanel.hidden = true;
    });
    const reuse = h("button", { class: "b-btn", text: t("b.reuseProject") });
    reuse.title = t("b.reuseHint");
    reuse.addEventListener("click", () => {
      if (busy) return;
      remember();
      // A copy to change: same conversation and plan, a new project in the list.
      restore({ ...item, id: `p${Date.now().toString(36)}` });
      remember();
      projectsPanel.hidden = true;
    });
    const del = h("button", { class: "b-btn ghost", text: "🗑" });
    del.title = t("b.deleteProject");
    del.addEventListener("click", () => {
      if (!confirm(t("b.deleteConfirm", { title: item.title }))) return;
      try {
        localStorage.setItem(PROJECTS, JSON.stringify(readProjects().filter((x) => x.id !== item.id)));
        if (item.id === sessionId) localStorage.removeItem(CURRENT);
      } catch {
        /* fine */
      }
      drawProjects();
      drawProjectsButton();
    });
    projectsPanel.append(h("div", { class: `b-project${item.id === sessionId ? " current" : ""}` },
      h("div", { class: "b-project-text" }, h("b", { text: item.title }), h("span", { text: `${when} · ${t("b.projectMsgs", { n: item.turns.filter((x) => x.role === "user").length })}${item.plan ? " · " + t("b.hasPlan") : ""}` })),
      h("div", { class: "b-row" }, open, reuse, del)));
  }
}
const PHOTO = /\.(jpe?g|png|webp|heic)$/i;

function errText(err: unknown): string {
  const s = String(err).replace(/^Error:\s*/, "");
  return s.startsWith("Free Gemini limit reached.") ? t("limit") : s.startsWith("Gemini is too busy right now.") ? t("busy") : s;
}

// ── Left: goal, photos, conversation ──────────────────────────────────────────

const log = h("div", { class: "b-log" });
const thumbs = h("div", { class: "b-thumbs" });
const input = h("textarea", { class: "b-input", rows: "3", placeholder: t("b.goalPlaceholder") }) as HTMLTextAreaElement;
const addPhoto = h("button", { class: "b-btn", text: t("b.addPhoto") }) as HTMLButtonElement;
const send = h("button", { class: "b-btn primary", text: t("b.send") }) as HTMLButtonElement;
const status = h("div", { class: "b-status" });

async function addPaths(paths: string[]) {
  for (const p of paths) {
    if (!PHOTO.test(p)) {
      status.textContent = t("b.onlyPhotos");
      continue;
    }
    if (pending.length >= 4 || pending.includes(p)) continue;
    pending.push(p);
  }
  await drawThumbs();
}

async function drawThumbs() {
  clear(thumbs);
  for (const p of pending) {
    const img = h("img", { class: "b-thumb", alt: p.split(/[\\/]/).pop() ?? "" }) as HTMLImageElement;
    const remove = h("button", { class: "b-thumb-x", text: "×", title: t("b.remove") });
    remove.addEventListener("click", () => {
      pending = pending.filter((x) => x !== p);
      void drawThumbs();
    });
    thumbs.append(h("div", { class: "b-thumb-wrap" }, img, remove));
    Bridge.builderPreview(p).then((url) => (img.src = url)).catch((err) => (status.textContent = errText(err)));
  }
}

addPhoto.addEventListener("click", async () => {
  const path = await Bridge.pickFile().catch(() => null);
  if (path) await addPaths([path]);
});

function bubble(turn: Turn, reply?: Reply): HTMLElement {
  if (turn.role === "user") {
    return h("div", { class: "b-msg user" },
      h("div", { text: turn.text }),
      turn.images.length ? h("div", { class: "b-msg-photos", text: `📷 × ${turn.images.length}` }) : h("span", {}),
    );
  }
  const el = h("div", { class: "b-msg emery" }, h("div", { text: reply?.say ?? turn.text }));
  if (reply?.parts_seen?.length) {
    el.append(h("div", { class: "b-seen" }, ...reply.parts_seen.map((p) => h("span", { class: "b-chip", text: `🔍 ${p}` }))));
  }
  if (reply?.questions?.length) {
    el.append(h("ol", { class: "b-questions" }, ...reply.questions.map((q) => h("li", { text: q }))));
  }
  return el;
}

async function ask(mode: "plan" | "check") {
  const text = input.value.trim();
  if (busy) return;
  if (mode === "plan" && !text && pending.length === 0) {
    status.textContent = t("b.needGoal");
    return;
  }
  if (mode === "check" && pending.length === 0) {
    status.textContent = t("b.checkNeedsPhoto");
    return;
  }
  // The first message carries the quick answers and what Emery can see on this
  // PC: the boards plugged in.
  const about = turns.length === 0 && mode === "plan" ? interview?.summary() ?? "" : "";
  const context = turns.length === 0 ? `${about ? `\n\n${about}` : ""}\n\n(${boardsLine()})` : "";
  const userText = mode === "check" ? text || t("b.checkAsk") : text;
  const turn: Turn = { role: "user", text: userText, images: [...pending] };
  const sendTurns = mode === "check"
    ? [{ role: "user", text: userText, images: [...pending] }]
    : [...turns, { ...turn, text: userText + context }];
  busy = true;
  send.disabled = true;
  check.disabled = true;
  status.textContent = mode === "check" ? t("b.checking") : pending.length ? t("b.looking") : t("b.thinking");
  log.append(bubble(about ? { ...turn, text: `${userText}\n📝 ${t("bq.sent")}` } : turn));
  log.scrollTop = log.scrollHeight;
  try {
    const raw = await Bridge.builderAsk(sendTurns, mode, plan ? JSON.stringify(plan) : "", forReader());
    const reply = JSON.parse(raw) as Reply;
    turns.push(about ? { ...turn, text: `${userText}\n\n${about}` } : turn);
    interview?.setVisible(false);
    // The model's turn is kept as its own words, so the conversation reads naturally.
    const said = [reply.say ?? "", ...(reply.questions ?? []).map((q, i) => `${i + 1}. ${q}`)].join("\n");
    turns.push({ role: "model", text: reply.plan ? `${said}\n(Plan: ${JSON.stringify(reply.plan).slice(0, 4000)})` : said, images: [] });
    log.append(bubble({ role: "model", text: said, images: [] }, reply));
    if (reply.plan) {
      plan = normalize(reply.plan);
      done.clear();
      haveNow.clear();
      drawPlan();
    }
    input.value = "";
    try {
      localStorage.removeItem("emery.builder.draft");
    } catch {
      /* fine */
    }
    pending = [];
    await drawThumbs();
    status.textContent = "";
    remember();
  } catch (err) {
    log.lastElementChild?.remove();
    status.textContent = errText(err);
  } finally {
    busy = false;
    send.disabled = false;
    check.disabled = !plan;
    log.scrollTop = log.scrollHeight;
  }
}

function normalize(p: Plan): Plan {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x != null) : []);
  return {
    title: String(p.title ?? t("b.untitled")),
    summary: String(p.summary ?? ""),
    parts: list(p.parts) as PlanPart[],
    wires: (list(p.wires) as PlanWire[]).filter((w) => typeof w.from === "string" && typeof w.to === "string"),
    steps: list(p.steps).map(String),
    code: String(p.code ?? ""),
    libraries: list(p.libraries).map(String),
    warnings: list(p.warnings).map(String),
    test: String(p.test ?? ""),
  };
}

send.addEventListener("click", () => void ask("plan"));
// What you're typing is kept too, so a closed window doesn't lose it.
input.addEventListener("input", () => {
  try {
    localStorage.setItem("emery.builder.draft", input.value);
  } catch {
    /* fine */
  }
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void ask("plan");
});

// ── Right: the plan ───────────────────────────────────────────────────────────

const planEl = h("div", { class: "b-plan" });
const check = h("button", { class: "b-btn", text: t("b.check") }) as HTMLButtonElement;
check.disabled = true;
check.addEventListener("click", () => void ask("check"));

function section(title: string, ...children: (Node | string)[]): HTMLElement {
  return h("section", { class: "b-sec" }, h("h3", { text: title }), ...children);
}

function drawPlan() {
  clear(planEl);
  if (!plan) {
    planEl.append(h("div", { class: "b-empty" },
      h("div", { class: "b-empty-icon", text: "🛠️" }),
      h("div", { class: "b-empty-title", text: t("b.emptyTitle") }),
      h("div", { class: "b-empty-text", text: t("b.emptyText") }),
    ));
    return;
  }
  const p = plan;
  planEl.append(h("h2", { class: "b-title", text: p.title }), h("p", { class: "b-summary", text: p.summary }));

  // A part the plan lists but never wires (a "resistor in between" only
  // mentioned in words): the circuit wouldn't match the steps. Say so.
  const wiredIds = new Set(p.wires.flatMap((w) => [w.from.split(".")[0], w.to.split(".")[0]]));
  const notWired = p.parts.filter((part) => !wiredIds.has(part.id) && !/breadboard|jumper|wire|cable|usb|battery|power/i.test(`${part.id} ${part.name}`));
  if (p.wires.length && notWired.length) {
    planEl.append(h("div", { class: "b-warn" },
      h("div", { class: "b-warn-title", text: t("b.notWiredTitle") }),
      h("p", { text: t("b.notWired", { parts: notWired.map((x) => x.name).join(", ") }) }),
    ));
  }

  // Safety first, always on top.
  if (p.warnings.length) {
    planEl.append(h("div", { class: "b-warn" },
      h("div", { class: "b-warn-title", text: t("b.warnings") }),
      h("ul", {}, ...p.warnings.map((w) => h("li", { text: w }))),
    ));
  }

  // Each part: does the student have it? Changing it lets Emery re-plan
  // around what they really have.
  const has = (part: PlanPart) => haveNow.get(part.id) ?? part.have !== false;
  const changed = p.parts.some((part) => haveNow.has(part.id) && haveNow.get(part.id) !== (part.have !== false));
  const replan = h("button", { class: "b-btn primary", text: t("b.replan") }) as HTMLButtonElement;
  replan.disabled = !changed || busy;
  replan.addEventListener("click", () => {
    const yes = p.parts.filter(has).map((x) => x.name);
    const no = p.parts.filter((x) => !has(x)).map((x) => x.name);
    input.value = t("b.replanAsk", { have: yes.join(", ") || "—", missing: no.join(", ") || "—" });
    void ask("plan");
  });
  planEl.append(section(t("b.parts"),
    h("p", { class: "b-hint", text: t("b.haveHint") }),
    h("ul", { class: "b-parts" }, ...p.parts.map((part) => {
      const yes = has(part);
      const mark = (v: boolean) => {
        haveNow.set(part.id, v);
        remember();
        drawPlan();
      };
      const haveBtn = h("button", { class: `b-opt${yes ? " on" : ""}`, text: t("b.iHave") }) as HTMLButtonElement;
      const needBtn = h("button", { class: `b-opt${yes ? "" : " on"}`, text: t("b.iDont") }) as HTMLButtonElement;
      haveBtn.addEventListener("click", () => mark(true));
      needBtn.addEventListener("click", () => mark(false));
      return h("li", { class: yes ? "have" : "need" },
        h("div", { class: "b-part-top" },
          h("span", { class: "b-part-name", text: `${yes ? "✅" : "🛒"} ${part.name}` }),
          h("span", { class: "b-part-btns" }, haveBtn, needBtn),
        ),
        part.why ? h("span", { class: "b-part-why", text: part.why }) : h("span", {}),
      );
    })),
    h("div", { class: "b-row" }, replan),
  ));

  if (p.wires.length) {
    const svgText = wiringSvg(p.parts, p.wires);
    const holder = h("div", { class: "b-diagram" });
    holder.innerHTML = svgText;
    const table = h("table", { class: "b-wires" },
      ...p.wires.map((w) => h("tr", {},
        h("td", { class: "mono", text: w.from }),
        h("td", { text: "→" }),
        h("td", { class: "mono", text: w.to }),
        h("td", { class: "b-wire-note", text: w.note ?? "" }),
      )));
    planEl.append(section(t("b.wiring"), holder, table));
  }

  if (p.steps.length) {
    planEl.append(section(t("b.steps"),
      h("ol", { class: "b-steps" }, ...p.steps.map((s, i) => {
        const box = h("input", { type: "checkbox" }) as HTMLInputElement;
        box.checked = done.has(i);
        box.addEventListener("change", () => {
          if (box.checked) done.add(i);
          else done.delete(i);
          remember();
          li.classList.toggle("done", box.checked);
        });
        const li = h("li", { class: done.has(i) ? "done" : "" }, h("label", {}, box, h("span", { text: s })));
        return li;
      })),
    ));
  }

  if (p.code.trim()) {
    const save = h("button", { class: "b-btn primary", text: t("b.saveOpen") }) as HTMLButtonElement;
    const copy = h("button", { class: "b-btn", text: t("b.copy") }) as HTMLButtonElement;
    const folder = h("button", { class: "b-btn", text: t("b.showFolder") }) as HTMLButtonElement;
    const note = h("div", { class: "b-status" });
    let saved: { sketch: string; folder: string } | null = null;
    folder.style.display = "none";
    save.addEventListener("click", async () => {
      try {
        saved = await Bridge.builderSave(p.title, p.code, JSON.stringify(p, null, 2), wiringSvg(p.parts, p.wires));
        await Bridge.builderOpen(saved.sketch, false);
        note.textContent = t("b.saved", { path: saved.sketch });
        folder.style.display = "";
      } catch (err) {
        note.textContent = errText(err);
      }
    });
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(p.code);
        note.textContent = t("b.copied");
      } catch {
        note.textContent = t("b.copyFailed");
      }
    });
    folder.addEventListener("click", () => {
      if (saved) void Bridge.builderOpen(saved.sketch, true);
    });
    planEl.append(section(t("b.code"),
      p.libraries.length ? h("div", { class: "b-libs", text: `${t("b.libraries")} ${p.libraries.join(", ")}` }) : h("span", {}),
      h("pre", { class: "b-code", text: p.code }),
      h("div", { class: "b-row" }, save, copy, folder),
      note,
    ));
  }

  // 🔬 Open it in Emery Lab: built on the bench, ready to run (or step by step).
  {
    const labBtn = h("button", { class: "b-btn primary", text: t("b.labOpen") }) as HTMLButtonElement;
    const labNote = h("div", { class: "b-sim-note" });
    labBtn.addEventListener("click", async () => {
      clear(labNote);
      labBtn.disabled = true;
      try {
        await sendToLab(p);
        labNote.append(h("p", { class: "b-hint", text: t("b.labOpened") }));
      } catch (err) {
        labNote.append(h("p", { class: "b-status", text: errText(err) }));
      } finally {
        labBtn.disabled = false;
      }
    });
    planEl.append(section(t("b.labTitle"), h("p", { class: "b-hint", text: t("b.labHint") }), h("div", { class: "b-row" }, labBtn), labNote));
  }

  // 🧪 Test it in a simulator before buying anything.
  {
    const tryBtn = h("button", { class: "b-btn primary", text: t("b.simTry") }) as HTMLButtonElement;
    const simNote = h("div", { class: "b-sim-note" });
    tryBtn.addEventListener("click", async () => {
      clear(simNote);
      const sim = toBenchTwin(p.title, p.parts, p.wires, p.code);
      if ("error" in sim) {
        simNote.append(h("p", { class: "b-status", text: t(sim.error === "esp" ? "b.simEsp" : "b.simNoBoard") }));
        return;
      }
      tryBtn.disabled = true;
      try {
        const saved = await Bridge.builderSim(p.title, p.code, JSON.stringify(p, null, 2), wiringSvg(p.parts, p.wires), sim.json);
        const file = saved.file.split(/[\\/]/).pop() ?? "";
        simNote.append(
          h("p", { class: "b-hint", text: t("b.simOpened") }),
          h("ol", { class: "b-sim-steps" },
            h("li", { text: t("b.simStep1") }),
            h("li", { text: t("b.simStep2", { file }) }),
            h("li", { text: t("b.simStep3") }),
            h("li", { text: t("b.simStep4") }),
          ),
        );
        if (sim.onUno) simNote.append(h("p", { class: "b-hint", text: t("b.simOnUno") }));
        if (sim.skipped.length) simNote.append(h("p", { class: "b-status", text: t("b.simSkipped", { parts: sim.skipped.join(", ") }) }));
      } catch (err) {
        simNote.append(h("p", { class: "b-status", text: errText(err) }));
      } finally {
        tryBtn.disabled = false;
      }
    });
    planEl.append(section(t("b.simTitle"),
      h("p", { class: "b-hint", text: t("b.simHint") }),
      h("div", { class: "b-row" }, tryBtn),
      simNote,
    ));
  }

  if (p.test.trim()) planEl.append(section(t("b.test"), h("p", { class: "b-test", text: p.test })));
  planEl.append(section(t("b.checkTitle"), h("p", { class: "b-hint", text: t("b.checkHint") }), h("div", { class: "b-row" }, check)));
}

// ── Page ──────────────────────────────────────────────────────────────────────

async function main() {
  const boot = await Bridge.boot();
  State.settings = { ...DEFAULT_SETTINGS, ...(boot?.settings ?? {}) };
  setLanguage(State.settings.language);
  document.documentElement.dir = lang() === "ar" ? "rtl" : "ltr";
  document.title = `${t("b.window")} — Emery`;
  State.boards = (await Bridge.boardsList()) ?? [];

  interview = buildInterview(State.boards.map((b) => b.name));
  clear(root);
  root.append(
    h("div", { class: "b-layout" },
      h("div", { class: "b-left" },
        h("div", { class: "b-top" }, h("h1", {}, h("span", { text: "🐙 " }), h("span", { text: t("b.window") })), h("div", { class: "b-row" }, projectsBtn, newBtn)),
        projectsPanel,
        h("p", { class: "b-intro", text: t("b.intro") }),
        interview.el,
        log,
        h("div", { class: "b-compose" }, thumbs, input, h("div", { class: "b-row" }, addPhoto, send), status),
      ),
      h("div", { class: "b-right" }, planEl),
    ),
  );
  drawPlan();
  log.append(bubble({ role: "model", text: t("b.hello"), images: [] }));
  drawProjectsButton();
  try {
    input.value = localStorage.getItem("emery.builder.draft") ?? "";
  } catch {
    /* fine */
  }
  // Back where you left off: the conversation and plan from last time.
  try {
    const last = JSON.parse(localStorage.getItem(CURRENT) ?? "null") as Saved | null;
    if (last?.turns?.length) restore(last);
  } catch {
    /* nothing kept */
  }

  // This window is made when Emery starts and stays open (hidden), so it has
  // to follow Settings: a new language or level applies at once. With no
  // conversation yet, the page is rebuilt in the new language; during one,
  // the next answers switch language and the conversation is kept.
  void onEvent<Settings>("settings-changed", (s) => {
    const before = State.settings.language;
    State.settings = { ...State.settings, ...s };
    if (State.settings.language === before) return;
    setLanguage(State.settings.language);
    document.documentElement.dir = lang() === "ar" ? "rtl" : "ltr";
    document.title = `${t("b.window")} — Emery`;
    if (turns.length === 0) location.reload();
  });

  // Photos dragged onto the window.
  await onDragDrop((e) => {
    if (e.type === "drop" && e.paths?.length) void addPaths(e.paths);
  });
}

void main();
