// The Builder on the phone: a student writes "I want to build …" to their
// Emery bot on Telegram, for ANY project (a plant waterer, a door alarm, a
// robot car…), and gets the whole thing on the phone:
//
//   1. three taps (board, budget, level) and the parts they already have;
//   2. the idea in a few lines, the parts with rough prices (✅ have / 🛒 buy);
//   3. the wiring as a picture, the code as a file, the safety points;
//   4. buttons for what's next: step by step, a quiz, test before buying,
//      "I'm missing parts" (re-plan), a new project.
//
// The plan comes from the same Builder brain as the PC window (builder.rs),
// and the project is saved on the PC too (Documents\Emery Projects).

import { Bridge, onEvent } from "../core/bridge";
import { t } from "../core/i18n";
import { forReader } from "../core/level";
import { wiringSvg, type PlanPart, type PlanWire } from "../builder/diagram";
import { toBenchTwin } from "../builder/benchtwin";
import { sendToLab } from "../builder/toLab";

interface PlanPartP extends PlanPart {
  price?: number;
}

interface Plan {
  title?: string;
  summary?: string;
  parts?: PlanPartP[];
  wires?: PlanWire[];
  steps?: string[];
  code?: string;
  libraries?: string[];
  warnings?: string[];
  test?: string;
}

type Step = "board" | "budget" | "level" | "have" | "questions" | "plan" | "missing";

interface Session {
  idea: string;
  board?: string;
  budget?: string;
  level?: string;
  have?: string;
  step: Step;
  turns: { role: string; text: string; images: string[] }[];
  plan?: Plan;
  busy: boolean;
}

let session: Session | null = null;

/** "I want to build…", "/build …" and the same in the other four languages. */
const BUILD = [
  /^\s*\/build\b/i,
  /\b(i\s*(want|would like|wanna|'d like)\s*(to\s*)?(build|make|create)|help me (build|make)|how (do|can) i (build|make)|let'?s build)\b/i,
  /\b(je veux|je voudrais|j'aimerais|aide-moi à|comment)\s+(construire|fabriquer|créer|faire|réaliser)\b/i,
  /\b(quiero|quisiera|me gustaría|ayúdame a|cómo)\s+(construir|hacer|crear|fabricar|armar)\b/i,
  /\b(quero|gostaria de|me ajuda a|como)\s+(construir|fazer|criar|montar)\b/i,
  /(أريد|اريد|ساعدني|كيف).{0,10}(أبني|ابني|أصنع|اصنع|بناء|صنع)/,
];

export function isBuildRequest(text: string): boolean {
  return BUILD.some((r) => r.test(text));
}

function idea(text: string): string {
  return text.replace(/^\s*\/build\s*/i, "").trim();
}

const send = (text: string) => Bridge.telegramReply(text).catch(() => {});

async function ask(text: string, rows: [string, string][][]) {
  await Bridge.telegramButtons(text, rows.map((row) => row.map(([label, data]) => ({ text: label, data })))).catch(() =>
    // No buttons (old Telegram, error): the question still arrives as text.
    send(text),
  );
}

// ── The questions ────────────────────────────────────────────────────────────

async function askBoard() {
  await ask(`${t("pb.start")}\n\n${t("pb.qBoard")}`, [
    [["Arduino Uno", "board:Arduino Uno"], ["Arduino Nano", "board:Arduino Nano"]],
    [["ESP32", "board:ESP32"], ["Raspberry Pi Pico", "board:Raspberry Pi Pico"]],
    [[t("pb.noBoard"), "board:none"]],
    [[t("pb.notElectronics"), "board:not"]],
  ]);
}

async function askBudget() {
  await ask(t("pb.qBudget"), [[["< $10", "budget:under 10 USD"], ["< $30", "budget:under 30 USD"], [t("pb.more"), "budget:more than 30 USD"]]]);
}

async function askLevel() {
  await ask(t("pb.qLevel"), [
    [[t("pb.first"), "level:first project ever"]],
    [[t("pb.few"), "level:built a few projects"], [t("pb.confident"), "level:confident"]],
  ]);
}

async function askHave() {
  if (!session) return;
  session.step = "have";
  await ask(t("pb.qHave"), [[[t("pb.skip"), "have:skip"]]]);
}

// ── The plan ─────────────────────────────────────────────────────────────────

function about(s: Session): string {
  const lines = [
    `- Board: ${s.board === "none" ? "none yet, suggest the best cheap one" : s.board}`,
    s.budget ? `- Budget: ${s.budget}` : "",
    s.level ? `- Experience: ${s.level}` : "",
    s.have ? `- Parts I already have: ${s.have}` : "- Parts I already have: not said",
  ].filter(Boolean);
  return `${s.idea}\n\nAbout my project:\n${lines.join("\n")}`;
}

async function makePlan() {
  const s = session;
  if (!s || s.busy) return;
  s.busy = true;
  if (s.turns.length === 0) s.turns.push({ role: "user", text: about(s), images: [] });
  await send(t("pb.planning"));
  const reader =
    `${forReader()} The student is on a phone (Telegram): keep "say" and each step short. ` +
    'In each part also add "price": its approximate price in US dollars, as a number.';
  try {
    const raw = await Bridge.builderAsk(s.turns, "plan", s.plan ? JSON.stringify(s.plan) : "", reader);
    s.turns.push({ role: "model", text: raw, images: [] });
    const reply = JSON.parse(raw) as { say?: string; questions?: string[]; plan?: Plan | null };
    if (!reply.plan && reply.questions?.length) {
      s.step = "questions";
      await send([reply.say, ...reply.questions.map((q, i) => `${i + 1}. ${q}`)].filter(Boolean).join("\n"));
      return;
    }
    if (!reply.plan) {
      await send(reply.say || t("pb.failed"));
      return;
    }
    s.plan = reply.plan;
    s.step = "plan";
    await sendPlan(reply.plan, reply.say);
  } catch (err) {
    const msg = String(err).replace(/^Error:\s*/, "");
    await send(`⚠️ ${msg.startsWith("Free Gemini limit reached.") ? t("limit") : msg.startsWith("Gemini is too busy right now.") ? t("busy") : msg}`);
  } finally {
    s.busy = false;
  }
}

function money(n: number): string {
  return n >= 10 ? `$${Math.round(n)}` : `$${n.toFixed(n % 1 ? 1 : 0)}`;
}

function partsText(parts: PlanPartP[]): string {
  const lines = parts.map((p) => {
    const price = typeof p.price === "number" && p.price > 0 ? ` · ~${money(p.price)}` : "";
    return `${p.have ? "✅" : "🛒"} ${p.name}${price}${p.why ? `\n    ${p.why}` : ""}`;
  });
  const toBuy = parts.filter((p) => !p.have && typeof p.price === "number").reduce((sum, p) => sum + (p.price ?? 0), 0);
  if (toBuy > 0) lines.push("", t("pb.toBuy", { total: money(toBuy) }));
  return `${t("pb.parts")}\n${lines.join("\n")}`;
}

function wiresText(wires: PlanWire[]): string {
  return `${t("pb.wires")}\n${wires.map((w) => `• ${w.from} → ${w.to}${w.note ? ` (${w.note})` : ""}`).join("\n")}`;
}

/** The wiring diagram as a PNG, on the dark background it was drawn for. */
async function svgToPng(svg: string): Promise<number[]> {
  const w = Number(svg.match(/width="(\d+)"/)?.[1] ?? 800);
  const h = Number(svg.match(/height="(\d+)"/)?.[1] ?? 600);
  const scale = 2;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("diagram"));
      img.src = url;
    });
    // Telegram crops very wide pictures in the chat (only the board in the
    // middle showed), so the canvas is never wider than 3:2; the diagram sits
    // in the middle of it, whole.
    const canvasH = Math.max(h, Math.round(w / 1.5));
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = canvasH * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#14161b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, ((canvasH - h) / 2) * scale, w * scale, h * scale);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("diagram");
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function fileName(title: string): string {
  return (title.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "project").toLowerCase();
}

async function sendPlan(plan: Plan, say?: string) {
  const title = plan.title || t("pb.project");
  const parts = plan.parts ?? [];
  const wires = plan.wires ?? [];
  await send([`🛠 ${title}`, plan.summary, say].filter(Boolean).join("\n\n"));
  if (parts.length) await send(partsText(parts));
  let svg = "";
  if (wires.length) {
    svg = wiringSvg(parts, wires);
    try {
      await Bridge.telegramPhoto(await svgToPng(svg), t("pb.wiringCaption"));
    } catch {
      /* the list below still says it all */
    }
    await send(wiresText(wires));
  }
  if (plan.code?.trim()) {
    const libs = plan.libraries?.length ? `\n${t("pb.libraries", { libs: plan.libraries.join(", ") })}` : "";
    await Bridge.telegramDocument(`${fileName(title)}.ino`, plan.code, `${t("pb.codeCaption")}${libs}`).catch(() =>
      send(plan.code ?? ""),
    );
  }
  if (plan.warnings?.length) await send(`${t("pb.safety")}\n${plan.warnings.map((w) => `⚠️ ${w}`).join("\n")}`);
  // A copy on the PC, like the Builder window does.
  try {
    const saved = await Bridge.builderSave(title, plan.code ?? "", JSON.stringify(plan), svg);
    await send(t("pb.savedPc", { folder: saved.folder }));
  } catch {
    /* saving on the PC is a bonus */
  }
  await nextButtons();
}

async function nextButtons() {
  await ask(t("pb.next"), [
    [[t("pb.aSteps"), "act:steps"], [t("pb.aQuiz"), "act:quiz"]],
    [[t("pb.aLab"), "act:lab"], [t("pb.aTest"), "act:test"]],
    [[t("pb.aMissing"), "act:missing"], [t("pb.aNew"), "act:new"]],
  ]);
}

// ── After the plan ───────────────────────────────────────────────────────────

async function sendSteps(plan: Plan) {
  const steps = (plan.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join("\n");
  await send([t("pb.stepsTitle"), steps, plan.test ? `${t("pb.testTitle")}\n${plan.test}` : ""].filter(Boolean).join("\n\n"));
}

async function sendQuiz(plan: Plan) {
  await send(t("pb.quizMaking"));
  const material =
    `The student's electronics project: ${plan.title}. ${plan.summary}\n` +
    `Parts: ${(plan.parts ?? []).map((p) => `${p.name} (${p.why ?? ""})`).join("; ")}\n` +
    `Connections: ${(plan.wires ?? []).map((w) => `${w.from}→${w.to}${w.note ? ` ${w.note}` : ""}`).join("; ")}\n` +
    `Code:\n${(plan.code ?? "").slice(0, 3000)}`;
  try {
    const raw = await Bridge.quizMake(material, forReader());
    const questions = (JSON.parse(raw) as { q: string; options: string[]; answer: number; why: string }[])
      .filter((q) => q.q && Array.isArray(q.options) && q.options.length >= 2)
      .slice(0, 3);
    if (questions.length === 0) throw new Error(t("pb.failed"));
    for (const q of questions) {
      const answer = Math.min(Math.max(0, Number(q.answer) || 0), q.options.length - 1);
      await Bridge.telegramQuiz(q.q, q.options, answer, q.why ?? "");
    }
  } catch (err) {
    await send(`⚠️ ${String(err).replace(/^Error:\s*/, "")}`);
  }
}

async function sendTest(plan: Plan) {
  const result = toBenchTwin(plan.title || "Emery project", plan.parts ?? [], plan.wires ?? [], plan.code ?? "");
  if ("error" in result) {
    await send(t(result.error === "esp" ? "pb.simEsp" : "pb.simNoBoard"));
    return;
  }
  const skipped = result.skipped.length ? `\n${t("pb.simSkipped", { parts: result.skipped.join(", ") })}` : "";
  await Bridge.telegramDocument(`${fileName(plan.title || "project")}.benchtwin.json`, result.json, t("pb.simCaption")).catch(() => {});
  await send(`${t("pb.simHow")}${skipped}`);
}

// ── Wiring it to the chat ────────────────────────────────────────────────────

/**
 * A message from the phone. True when the Builder took it (a new project, or
 * an answer to one of its questions); false lets the normal phone chat answer.
 */
export async function builderOnText(text: string): Promise<boolean> {
  if (isBuildRequest(text) && idea(text).length > 3) {
    session = { idea: idea(text), step: "board", turns: [], busy: false };
    await askBoard();
    return true;
  }
  const s = session;
  if (!s || s.busy) return false;
  if (s.step === "have") {
    s.have = text.slice(0, 600);
    await makePlan();
    return true;
  }
  if (s.step === "questions") {
    s.turns.push({ role: "user", text: text.slice(0, 2000), images: [] });
    await makePlan();
    return true;
  }
  if (s.step === "missing") {
    s.turns.push({ role: "user", text: `I don't have these parts: ${text.slice(0, 600)}. Re-plan with what I have.`, images: [] });
    s.step = "plan";
    await makePlan();
    return true;
  }
  return false;
}

/** A Builder button was tapped on the phone ("board:ESP32", "act:quiz"…). */
export async function builderOnButton(data: string) {
  const [key, ...rest] = data.split(":");
  const value = rest.join(":");
  const s = session;
  if (!s) {
    await send(t("pb.expired"));
    return;
  }
  if (s.busy) return;
  switch (key) {
    case "board":
      if (value === "not") {
        // Not a hardware project: the normal chat answers the request.
        const asked = s.idea;
        session = null;
        const answer = await Bridge.telegramAsk(`${asked}\n\n(Asked from my phone: keep it short.) ${forReader()}`, false).catch((e) => `⚠️ ${e}`);
        await send(answer?.trim() ? answer : t("pb.failed"));
        return;
      }
      s.board = value;
      s.step = "budget";
      await askBudget();
      return;
    case "budget":
      s.budget = value;
      s.step = "level";
      await askLevel();
      return;
    case "level":
      s.level = value;
      await askHave();
      return;
    case "have":
      await makePlan();
      return;
    case "act":
      if (!s.plan) return;
      if (value === "steps") await sendSteps(s.plan);
      else if (value === "quiz") await sendQuiz(s.plan);
      else if (value === "test") await sendTest(s.plan);
      else if (value === "lab") {
        // Open it in Emery Lab on the PC, with this chat so Emery there remembers it.
        const p = s.plan;
        const history = s.turns.slice(-10).map((x) => `${x.role === "user" ? "Student" : "Emery"}: ${x.text.slice(0, 700)}`);
        await sendToLab({ title: p.title || t("pb.project"), summary: p.summary, parts: p.parts ?? [], wires: p.wires ?? [], code: p.code ?? "", libraries: p.libraries }, history);
        await send(t("pb.labOpened"));
      }
      else if (value === "missing") {
        s.step = "missing";
        await send(t("pb.qMissing"));
        return;
      } else if (value === "new") {
        session = null;
        await send(t("pb.newProject"));
        return;
      }
      await nextButtons();
      return;
  }
}

export function registerPhoneBuilder() {
  void onEvent<{ data: string }>("telegram-button", ({ data }) => {
    void builderOnButton(data).catch((err) => send(`⚠️ ${String(err).replace(/^Error:\s*/, "")}`));
  });
}
