// Emery Lab: a 3D electronics bench with a real simulated Arduino.
//
//   • The bench (bench.ts) is live Three.js: drag to look around, the compass
//     jumps to a side, click a part to see what it does.
//   • The chip (sim.ts) is a real ATmega328P emulator running the project's
//     compiled program, so the LEDs follow the actual code.
//   • The mission card walks the student through the build; each step drops
//     its parts onto the mat. The safety check reads the circuit, not a script.
//   • Emery's "Why?" needs internet; everything else works offline.

import "./lab.css";
import { listen } from "@tauri-apps/api/event";
import { Bridge } from "../core/bridge";
import { DEFAULT_SETTINGS, State } from "../core/state";
import { setLanguage } from "../core/i18n";
import { forReader } from "../core/level";
import { h, clear } from "../views/dom";
import { Bench, VIEW_NAMES, type View } from "./bench";
import { TRAFFIC_LIGHT, build, check, solve, type LedState, type PartInfo, type Warning } from "./circuit";
import { Uno, parseHex, type PinChange } from "./sim";

const P = TRAFFIC_LIGHT;
const LAST_STEP = P.steps.length;

const ui = {
  step: LAST_STEP, // the finished circuit first; "Build it yourself" goes back to step 1
  fixedGreen: false,
  selected: null as string | null,
  running: false,
  codeOpen: false,
  leftTab: "parts" as "parts" | "projects" | "lessons",
  serial: [] as string[],
  history: [] as PinChange[],
  leds: [] as LedState[],
};

let bench: Bench;
let chip: Uno | null = null;
let built: ReturnType<typeof build>;
let source = "";

// ─── Placed parts and the circuit ──────────────────────────────────────────────

function placedSet(): Set<string> {
  const s = new Set<string>();
  for (const p of P.parts) if (p.step <= ui.step) s.add(p.id);
  if (ui.fixedGreen && ui.step >= 5) {
    s.delete("jG");
    s.add("rG");
  }
  return s;
}

function syncBench(animate: boolean) {
  const placed = placedSet();
  for (const [id, o] of built.objects) {
    if (placed.has(id)) bench.add(id, o, animate);
    else bench.remove(id);
  }
  if (ui.selected && !placed.has(ui.selected)) ui.selected = null;
  refreshCircuit();
}

function refreshCircuit() {
  const placed = placedSet();
  ui.leds = solve(placed, (pin) => !!chip && ui.running && chip.isHigh(pin));
  for (const l of ui.leds) built.leds.get(l.id)?.setLevel(l.level);
  built.uno.setPowerLed(ui.running && placed.has("uno"));
  built.uno.setPin13Led(!!chip && ui.running && chip.isHigh(13));
  renderRight();
  renderStatus();
}

// ─── The simulated chip ────────────────────────────────────────────────────────

async function loadChip() {
  source = P.ino;
  chip = new Uno(parseHex(P.hex));
  chip.onPin = (c) => {
    ui.history.push(c);
    if (ui.history.length > 400) ui.history.splice(0, 100);
    refreshCircuit();
  };
  chip.onSerial = (line) => {
    ui.serial.push(line);
    if (ui.serial.length > 200) ui.serial.shift();
    renderSerial();
  };
  chip.onTick = () => drawTimeline();
  renderCode();
}

function setRunning(on: boolean) {
  if (!chip) return;
  ui.running = on;
  if (on) {
    chip.reset();
    ui.history = [];
    ui.serial = [];
    renderSerial();
    chip.start();
  } else chip.stop();
  renderRun();
  refreshCircuit();
  drawTimeline();
}

// ─── Page skeleton ──────────────────────────────────────────────────────────────

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

function icon(d: string, size = 18) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 18 18");
  s.setAttribute("width", String(size));
  s.setAttribute("height", String(size));
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = d;
  return s;
}

const OCTOPUS = `<circle cx="15" cy="12" r="9" fill="currentColor"/><path d="M8 18c-2 4-4 6-6 6M12 20c-1 4-2 6-4 8M18 20c1 4 2 6 4 8M22 18c2 4 4 6 6 6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="12" cy="12" r="1.6" fill="#141413"/><circle cx="18" cy="12" r="1.6" fill="#141413"/>`;

function octopus(size: number) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 30 30");
  s.setAttribute("width", String(size));
  s.setAttribute("height", String(size));
  s.setAttribute("class", "lab-octo");
  s.innerHTML = OCTOPUS;
  return s;
}

function skeleton() {
  const root = $("#lab-root");
  clear(root);
  root.append(
    h("header", { class: "lab-top" },
      h("div", { class: "lab-brand" }, octopus(28), h("b", { text: "Emery Lab" })),
      h("div", { class: "lab-proj" }, h("b", { text: P.title }), h("span", { text: "· ready project" })),
      h("button", { class: "lab-run", id: "run", onclick: () => setRunning(!ui.running) }),
      h("div", { class: "lab-grow" }),
      h("span", { class: "lab-offline" }, h("i"), "Works offline"),
    ),
    h("div", { class: "lab-body" },
      h("aside", { class: "lab-left", id: "left" }),
      h("button", { class: "lab-rail lab-rail-left", id: "left-rail", text: "› Parts · Projects", onclick: () => toggle("left") }),
      h("main", { class: "lab-main" },
        h("section", { class: "lab-bench", id: "bench" },
          h("div", { class: "lab-mission", id: "mission" }),
          tools(),
          compass(),
          h("div", { class: "lab-help", text: "Drag to look around · Scroll to zoom · Right-drag to slide · Click a part" }),
        ),
        h("section", { class: "lab-code", id: "code" }),
      ),
      h("aside", { class: "lab-right", id: "right" }),
      h("button", { class: "lab-rail lab-rail-right", id: "right-rail", text: "‹ Part · Safety · Emery", onclick: () => toggle("right") }),
    ),
    h("footer", { class: "lab-status", id: "status" }),
  );
}

function toggle(side: "left" | "right") {
  document.body.classList.toggle(`fold-${side}`);
}

function tools() {
  const t = (name: string, d: string, active: boolean, soon: boolean) =>
    h("button", { class: `lab-tool${active ? " on" : ""}`, title: soon ? `${name}: coming in the next build` : name, disabled: soon }, icon(d), h("span", { text: name }));
  return h("div", { class: "lab-tools", role: "toolbar", "aria-label": "Bench tools" },
    t("Pick", `<path d="M4 2l10 6-4.5 1.2L12 15l-2 1-2.5-5.6L4 13z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`, true, false),
    t("Move", `<path d="M9 1v16M1 9h16M9 1l-2.5 2.5M9 1l2.5 2.5M9 17l-2.5-2.5M9 17l2.5-2.5M1 9l2.5-2.5M1 9l2.5 2.5M17 9l-2.5-2.5M17 9l-2.5 2.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>`, false, true),
    t("Wire", `<path d="M3 15c0-8 12-4 12-12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="3" cy="15" r="1.8" fill="currentColor"/><circle cx="15" cy="3" r="1.8" fill="currentColor"/>`, false, true),
    t("Test", `<rect x="4" y="1.5" width="10" height="15" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="6" y="4" width="6" height="3.5" rx="0.5" fill="currentColor"/><circle cx="9" cy="12" r="2" stroke="currentColor" stroke-width="1.3" fill="none"/>`, false, true),
  );
}

function compass() {
  const dir = (v: View, label: string, cls: string) => h("button", { class: `lab-dir ${cls}`, "data-view": v, text: label, title: `Look from the ${VIEW_NAMES[v]}`, onclick: () => bench.setView(v) });
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ring.setAttribute("viewBox", "0 0 172 172");
  ring.setAttribute("class", "lab-ring");
  ring.innerHTML = `<circle cx="86" cy="86" r="70" fill="#1F2A3A" stroke="#33415A" stroke-width="2"/><circle cx="86" cy="86" r="48" fill="none" stroke="#2A3647" stroke-dasharray="3 5"/><path d="M86 22v10M86 140v10M22 86h10M140 86h10" stroke="#46556C" stroke-width="2"/><g id="needle"><path d="M86 40L93 86H79Z" fill="#FF6F86"/><path d="M86 132L93 86H79Z" fill="#46556C"/></g>`;
  return h("div", { class: "lab-compass", "aria-label": "Look from" },
    h("div", { class: "lab-compass-head" }, h("span", { text: "LOOK FROM" }), h("b", { id: "view-name", text: "Overview" })),
    h("div", { class: "lab-dial" }, ring,
      dir("n", "N", "n"), dir("s", "S", "s"), dir("w", "W", "w"), dir("e", "E", "e"),
      h("button", { class: "lab-dir top", "data-view": "top", html: "Bird's<br>eye", title: "Look straight down", onclick: () => bench.setView("top") }),
    ),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", "data-view": "home", text: "Overview", onclick: () => bench.setView("home") }),
      h("button", { class: "lab-chip", "data-view": "eye", text: "Eye level", onclick: () => bench.setView("eye") }),
    ),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", text: "−", title: "Zoom out", onclick: () => bench.zoom(1.25) }),
      h("button", { class: "lab-chip wide", text: "Fit all", onclick: () => bench.setView("home") }),
      h("button", { class: "lab-chip", text: "+", title: "Zoom in", onclick: () => bench.zoom(0.8) }),
    ),
  );
}

const NEEDLE: Record<View, number> = { home: 215, top: 0, s: 180, e: 90, n: 0, w: 270, eye: 180 };

function renderView(v: View | null) {
  $("#view-name").textContent = v ? VIEW_NAMES[v] : "Your own angle";
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  const n = document.getElementById("needle");
  if (n) {
    n.setAttribute("transform", `rotate(${v ? NEEDLE[v] : 0} 86 86)`);
    n.style.opacity = v ? "1" : "0.25";
  }
  renderStatus();
}

// ─── Top bar ────────────────────────────────────────────────────────────────────

function renderRun() {
  const b = $("#run");
  clear(b);
  b.classList.toggle("stop", ui.running);
  b.append(icon(ui.running ? `<rect x="3" y="3" width="12" height="12" rx="1.5" fill="currentColor"/>` : `<path d="M4 2.5l11 6.5-11 6.5z" fill="currentColor"/>`, 14), h("span", { text: ui.running ? "Stop" : "Run" }));
}

// ─── Left: parts, projects, lessons ─────────────────────────────────────────────

const PART_CARDS: { name: string; price: string; art: string }[] = [
  { name: "Arduino Uno", price: "~$8", art: `<rect x="14" y="10" width="72" height="38" rx="3" fill="#0B7E8A"/><rect x="22" y="12" width="44" height="4" fill="#17191C"/><rect x="40" y="26" width="30" height="8" fill="#17191C"/><rect x="6" y="16" width="16" height="11" fill="#C8CDD2"/><rect x="8" y="34" width="12" height="10" fill="#17191C"/>` },
  { name: "LED", price: "~$0.10", art: `<path d="M42 26a8 8 0 0 1 16 0v10H42z" fill="#FF3B4E"/><rect x="40" y="35" width="20" height="3" fill="#C42536"/><path d="M46 38v14M54 38v10" stroke="#9AA3AB" stroke-width="1.6"/>` },
  { name: "Resistor 220 Ω", price: "~$0.05", art: `<path d="M8 28h18M74 28h18" stroke="#9AA3AB" stroke-width="1.6"/><rect x="26" y="21" width="48" height="14" rx="7" fill="#D8C39A"/><rect x="36" y="21" width="4" height="14" fill="#B5462E"/><rect x="46" y="21" width="4" height="14" fill="#B5462E"/><rect x="56" y="21" width="4" height="14" fill="#6B3E1E"/>` },
  { name: "Breadboard", price: "~$2", art: `<rect x="10" y="12" width="80" height="34" rx="2" fill="#F4F4EF"/><path d="M14 16h72" stroke="#D63A49" stroke-width="1.2"/><path d="M14 42h72" stroke="#2F6FD1" stroke-width="1.2"/>` },
  { name: "Push button", price: "~$0.20", art: `<rect x="32" y="16" width="36" height="28" rx="3" fill="#0F1114"/><circle cx="50" cy="30" r="8" fill="#E04A4A"/>` },
  { name: "Distance sensor", price: "~$2", art: `<rect x="22" y="22" width="56" height="20" rx="2" fill="#1D5FA8"/><circle cx="38" cy="26" r="9" fill="#C9CED4"/><circle cx="62" cy="26" r="9" fill="#C9CED4"/>` },
  { name: "Servo motor", price: "~$3", art: `<rect x="28" y="20" width="44" height="22" rx="2" fill="#2E68C9"/><rect x="40" y="12" width="20" height="10" rx="2" fill="#F2F4F6"/>` },
  { name: "Buzzer", price: "~$0.50", art: `<circle cx="50" cy="28" r="16" fill="#17191C"/><circle cx="50" cy="28" r="10" fill="#2A2D31"/>` },
];

const PROJECTS = [
  { title: "Traffic light", level: "Beginner", learn: "Outputs, delay(), resistors", ready: true },
  { title: "Blink", level: "Beginner", learn: "Your first program", ready: false },
  { title: "Button LED", level: "Beginner", learn: "Inputs and if", ready: false },
  { title: "Night light", level: "Beginner", learn: "Light sensor, analogRead", ready: false },
  { title: "Parking sensor", level: "Intermediate", learn: "Distance sensor and buzzer", ready: false },
  { title: "Smart trash bin", level: "Intermediate", learn: "Sensor + servo lid", ready: false },
];

function renderLeft() {
  const left = $("#left");
  clear(left);
  const tab = (id: typeof ui.leftTab, label: string) =>
    h("button", { class: `lab-tab${ui.leftTab === id ? " on" : ""}`, text: label, onclick: () => { ui.leftTab = id; renderLeft(); } });
  left.append(h("div", { class: "lab-tabs" }, tab("parts", "Parts"), tab("projects", "Projects"), tab("lessons", "Lessons"),
    h("span", { class: "lab-grow" }), h("button", { class: "lab-fold", text: "‹", title: "Fold this panel", onclick: () => toggle("left") })));
  if (ui.leftTab === "parts") {
    const list = h("div", { class: "lab-cards" });
    for (const c of PART_CARDS) {
      const art = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      art.setAttribute("viewBox", "0 0 100 56");
      art.setAttribute("width", "80");
      art.setAttribute("height", "46");
      art.innerHTML = c.art;
      list.append(h("div", { class: "lab-card" }, h("div", { class: "lab-card-art" }, art), h("b", { text: c.name }),
        h("div", { class: "lab-card-foot" }, h("span", { text: c.price }), h("span", { class: "lab-soon", title: "1-minute video: coming soon", text: "▶ soon" }))));
    }
    left.append(h("p", { class: "lab-note", text: "Dragging your own parts onto the mat comes in the next build. For now, follow the mission." }), list);
  } else if (ui.leftTab === "projects") {
    const list = h("div", { class: "lab-list" });
    for (const p of PROJECTS)
      list.append(h("div", { class: `lab-proj-card${p.ready ? " on" : ""}` },
        h("div", { class: "lab-proj-head" }, h("b", { text: p.title }), h("span", { class: `lab-level ${p.level.toLowerCase()}`, text: p.level })),
        h("span", { class: "lab-muted", text: `You'll learn: ${p.learn}` }),
        h("span", { class: "lab-muted small", text: p.ready ? "Open now" : "Coming soon" })));
    left.append(list);
  } else {
    left.append(h("p", { class: "lab-note", text: "The course (lessons with short videos) comes after the ready projects. Each lesson will open its project here on the bench." }));
  }
}

// ─── Mission card ───────────────────────────────────────────────────────────────

let hintOpen = false;

function renderMission() {
  const m = $("#mission");
  clear(m);
  const done = ui.step >= LAST_STEP;
  const s = P.steps[Math.max(0, Math.min(ui.step, LAST_STEP) - 1)];
  const bars = h("div", { class: "lab-bars" });
  for (let i = 1; i <= LAST_STEP; i++) bars.append(h("i", { class: i <= ui.step ? "on" : "" }));
  m.append(
    h("div", { class: "lab-mission-head" }, h("span", { class: "lab-kicker", text: "YOUR MISSION" }), h("span", { class: "lab-muted", text: ui.step === 0 ? "Empty mat" : `Step ${ui.step} of ${LAST_STEP}` })),
    h("b", { class: "lab-mission-text", text: ui.step === 0 ? "Build a traffic light. Press Next to place the first part." : done ? "Circuit finished. Press Run to start the code." : s.text }),
    bars,
  );
  if (hintOpen && ui.step > 0) m.append(h("p", { class: "lab-hint", text: s.hint }));
  const row = h("div", { class: "lab-row" });
  if (ui.step > 0) row.append(h("button", { class: "lab-chip", text: "Back", onclick: () => { ui.step--; hintOpen = false; syncBench(false); renderMission(); } }));
  if (!done) row.append(h("button", { class: "lab-chip pink", text: ui.step === 0 ? "Start" : "Next", onclick: () => { ui.step++; hintOpen = false; syncBench(true); renderMission(); const f = P.steps[ui.step - 1]?.focus; if (f) setTimeout(() => select(f), 520); } }));
  if (ui.step > 0) row.append(h("button", { class: "lab-chip", text: hintOpen ? "Hide hint" : "Hint", onclick: () => { hintOpen = !hintOpen; renderMission(); } }));
  if (ui.step > 0) row.append(h("button", { class: "lab-chip", text: "Show me", onclick: () => bench.focus(s.focus) }));
  m.append(row);
  if (done) m.append(h("button", { class: "lab-link", text: "Build it yourself, step by step", onclick: () => { setRunning(false); ui.step = 0; ui.fixedGreen = false; syncBench(false); renderMission(); bench.setView("home"); } }));
}

// ─── Right: this part, safety check, Emery ──────────────────────────────────────

let emeryText = "";
let emeryBusy = false;

function partInfo(id: string): PartInfo | undefined {
  return P.parts.find((p) => p.id === id);
}

function select(id: string | null) {
  ui.selected = id;
  bench.select(id);
  emeryText = "";
  renderRight();
}

function renderRight() {
  const r = $("#right");
  if (!r) return;
  clear(r);
  r.append(h("div", { class: "lab-right-head" }, h("span", { class: "lab-kicker grey", text: "THIS PART" }), h("button", { class: "lab-fold", text: "›", title: "Fold this panel", onclick: () => toggle("right") })));
  const p = ui.selected ? partInfo(ui.selected) : undefined;
  if (!p) {
    r.append(h("div", { class: "lab-box" }, h("span", { class: "lab-muted", text: "Click a part on the bench to see what it does, its pin and the current flowing through it." })));
  } else {
    const led = ui.leds.find((l) => l.id === p.id);
    const stats = h("div", { class: "lab-stats" });
    const stat = (k: string, v: string) => stats.append(h("div", {}, h("span", { text: k }), h("b", { text: v })));
    if (p.pin) stat("Pin", p.pin === "GND" ? "GND" : `D${p.pin}`);
    if (led) stat("Current", `${led.mA} mA`);
    if (p.holes) stat("Holes", p.holes);
    const box = h("div", { class: "lab-box" },
      h("div", { class: "lab-part-head" },
        led ? h("i", { class: `lab-led-dot${led.level ? " lit" : ""}`, style: `--c:${p.color}` }) : null,
        h("b", { text: p.name }),
        led ? h("span", { class: `lab-state${led.level ? " on" : ""}`, text: led.level === 2 ? "TOO BRIGHT" : led.level ? "ON" : "OFF" }) : null),
      h("p", { class: "lab-about", text: p.about }),
      stats.childElementCount ? stats : null,
      led?.missing && ui.running ? h("p", { class: "lab-warn-small", text: `Won't light: ${led.missing}.` }) : null,
    );
    r.append(box);
  }

  const warnings = check(placedSet());
  r.append(h("span", { class: "lab-kicker grey", text: "SAFETY CHECK" }));
  if (!warnings.length) r.append(h("div", { class: "lab-ok" }, h("i"), ui.step === 0 ? "Nothing on the mat yet." : "No problems found."));
  for (const w of warnings) r.append(warningCard(w));

  r.append(h("div", { class: "lab-grow" }));
  const answer = h("p", { class: "lab-emery-text", text: emeryText || emeryDefault() });
  r.append(h("div", { class: "lab-emery" },
    h("div", { class: "lab-emery-head" }, octopus(42), h("div", {}, h("b", { text: "Emery" }), h("span", { text: "your lab partner" }))),
    answer,
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip pink", text: emeryBusy ? "Thinking…" : "Why?", disabled: emeryBusy, onclick: () => void askEmery("why") }),
      h("button", { class: "lab-chip ghost", text: "Explain this part", disabled: emeryBusy || !ui.selected, onclick: () => void askEmery("part") })),
    h("span", { class: "lab-muted small", text: "Needs internet. The lab works without it." }),
  ));
}

function warningCard(w: Warning) {
  return h("div", { class: "lab-warn" },
    h("b", { text: w.title }),
    h("span", { text: w.text }),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip amber", text: "Show me where", onclick: () => bench.focus(w.part) }),
      w.fix ? h("button", { class: "lab-chip amber solid", text: "Fix it: add a resistor", onclick: () => { ui.fixedGreen = true; syncBench(true); setTimeout(() => select("rG"), 520); } }) : null),
  );
}

function emeryDefault(): string {
  if (ui.step === 0) return "Let's build a traffic light together. Press Start on the mission card.";
  const burning = ui.leds.find((l) => l.level === 2);
  if (burning) return "Careful! The green LED is getting about 120 mA. A real one would burn out. Add a resistor.";
  const lit = ui.leds.filter((l) => l.level === 1).map((l) => partInfo(l.id)?.name.replace(/^(\w+) LED$/, (_, c: string) => `${c.toLowerCase()} LED`));
  if (ui.running && lit.length) return `The ${lit.join(" and ")} is on because its pin is HIGH in your code right now.`;
  if (ui.running) return "Your code is running. Watch the pin timeline at the bottom to see each pin switch.";
  if (check(placedSet()).length) return "Before you press Run, look at the safety check: one LED has no resistor.";
  return ui.step >= LAST_STEP ? "All set. Press Run and watch the code switch the lights." : "Follow the mission card. Press Hint if you are stuck.";
}

async function askEmery(kind: "why" | "part") {
  const p = ui.selected ? partInfo(ui.selected) : undefined;
  const leds = ui.leds.map((l) => `${partInfo(l.id)?.name}: ${l.level === 2 ? "on, too bright, " + l.mA + " mA" : l.level ? "on, " + l.mA + " mA" : "off" + (l.missing ? " (" + l.missing + ")" : "")}`).join("; ");
  const prompt =
    `You are Emery, a friendly lab partner for a student in a 3D electronics lab. Project: ${P.title} (Arduino Uno).\n` +
    `Build step ${ui.step} of ${LAST_STEP}. Code running: ${ui.running ? "yes" : "no"}. LEDs: ${leds}.\n` +
    `Safety warnings: ${check(placedSet()).map((w) => w.title).join("; ") || "none"}.\n` +
    `The code:\n${source}\n` +
    (kind === "part" && p ? `The student asks: explain this part — ${p.name} (${p.about}).\n` : `The student asks: why is the circuit doing what it does right now?\n`) +
    `Reply with JSON only: {"answer": "2 to 4 short sentences, concrete, about what is on the bench right now"}. ${forReader()}`;
  emeryBusy = true;
  renderRight();
  try {
    const raw = await Bridge.aiJson(prompt);
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { answer?: string };
    emeryText = parsed.answer?.trim() || "I couldn't put that into words. Try again.";
  } catch {
    emeryText = "I need internet (and your AI key in Settings) for that. Everything else in the lab works offline.";
  }
  emeryBusy = false;
  renderRight();
}

// ─── Bottom: code, pin timeline, serial monitor ─────────────────────────────────

function highlight(code: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return code
    .split("\n")
    .map((line) => {
      const ci = line.indexOf("//");
      const body = ci >= 0 ? line.slice(0, ci) : line;
      const comment = ci >= 0 ? `<span class="c">${esc(line.slice(ci))}</span>` : "";
      const b = esc(body)
        .replace(/("[^"]*")/g, '<span class="s">$1</span>')
        .replace(/\b(void|const|int|long|float|bool|if|else|for|while|return)\b/g, '<span class="k">$1</span>')
        .replace(/\b(setup|loop|pinMode|digitalWrite|digitalRead|delay|Serial)\b/g, '<span class="f">$1</span>')
        .replace(/\b(HIGH|LOW|OUTPUT|INPUT|\d+)\b/g, '<span class="n">$1</span>');
      return b + comment;
    })
    .join("\n");
}

function renderCode() {
  const c = $("#code");
  clear(c);
  c.classList.toggle("open", ui.codeOpen);
  if (!ui.codeOpen) {
    c.append(h("button", { class: "lab-code-bar", onclick: () => { ui.codeOpen = true; renderCode(); } },
      h("span", { class: "lab-braces", text: "{ }" }), h("b", { text: "Code" }), h("span", { class: "lab-muted", text: `${P.id}.ino · pin timeline · serial monitor` }),
      h("span", { class: "lab-grow" }), h("span", { class: "lab-chip", text: "Open ▴" })));
    return;
  }
  const pre = h("pre", { class: "lab-pre", html: highlight(source || "Loading…") });
  c.append(
    h("div", { class: "lab-code-left" },
      h("div", { class: "lab-pane-head" }, h("b", { text: `${P.id}.ino` }), h("span", { class: "lab-muted", text: "the real code the chip is running · editing comes next" }), h("span", { class: "lab-grow" }),
        h("button", { class: "lab-chip", text: "Hide ▾", onclick: () => { ui.codeOpen = false; renderCode(); } })),
      pre),
    h("div", { class: "lab-code-right" },
      h("div", { class: "lab-pane-head" }, h("b", { text: "Pin timeline" }), h("span", { class: "lab-muted", text: "last 10 seconds" })),
      h("canvas", { id: "timeline", class: "lab-timeline" }),
      h("div", { class: "lab-pane-head" }, h("b", { text: "Serial monitor" })),
      h("div", { id: "serial", class: "lab-serial" })),
  );
  renderSerial();
  drawTimeline();
}

function renderSerial() {
  const s = document.getElementById("serial");
  if (!s) return;
  clear(s);
  if (!ui.serial.length) s.append(h("span", { class: "lab-muted", text: ui.running ? "…" : "Press Run to see what the code prints." }));
  for (const line of ui.serial.slice(-30)) s.append(h("div", { text: line }));
  s.scrollTop = s.scrollHeight;
}

const LANES: [number, string][] = [[13, "#FF5A6E"], [12, "#F2C230"], [11, "#22C07A"]];

function drawTimeline() {
  const cv = document.getElementById("timeline") as HTMLCanvasElement | null;
  if (!cv) return;
  const w = cv.clientWidth, hgt = cv.clientHeight;
  if (cv.width !== w * 2) { cv.width = w * 2; cv.height = hgt * 2; }
  const g = cv.getContext("2d")!;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, w, hgt);
  const now = chip?.time ?? 0;
  const span = 10, x0 = 40, lane = (hgt - 8) / LANES.length;
  g.font = "11px JetBrains Mono, Consolas, monospace";
  LANES.forEach(([pin, color], i) => {
    const top = 4 + i * lane, hi = top + 4, lo = top + lane - 6;
    g.fillStyle = "#9AA8BA";
    g.fillText(`D${pin}`, 4, top + lane / 2 + 4);
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    const events = ui.history.filter((c) => c.pin === pin);
    let level = false;
    for (const e of events) if (e.t <= now - span) level = e.high;
    const xs = (t: number) => x0 + ((t - (now - span)) / span) * (w - x0 - 6);
    g.moveTo(x0, level ? hi : lo);
    for (const e of events) {
      if (e.t <= now - span) continue;
      const x = xs(e.t);
      g.lineTo(x, level ? hi : lo);
      level = e.high;
      g.lineTo(x, level ? hi : lo);
    }
    g.lineTo(w - 6, level ? hi : lo);
    g.stroke();
  });
}

// ─── Status bar ─────────────────────────────────────────────────────────────────

function renderStatus() {
  const s = $("#status");
  if (!s) return;
  clear(s);
  const w = check(placedSet()).length;
  s.append(
    h("span", { text: `${P.title} · ${P.level}` }),
    h("span", { text: ui.step === 0 ? "Mission not started" : `Mission step ${Math.min(ui.step, LAST_STEP)} of ${LAST_STEP}` }),
    h("span", { text: `Looking from: ${bench?.view ? VIEW_NAMES[bench.view] : "your own angle"}` }),
    h("span", { class: "lab-grow" }),
    h("span", { class: ui.running ? "green" : "", text: ui.running ? `Running · ${chip ? chip.time.toFixed(0) : 0} s` : "Stopped" }),
    h("span", { class: w ? "amber" : "", text: w ? `${w} safety warning` : "No problems" }),
  );
}

// ─── Start ──────────────────────────────────────────────────────────────────────

let started = false;

async function start() {
  if (started) return;
  started = true;
  skeleton();
  renderRun();
  renderLeft();
  renderCode();
  bench = new Bench($("#bench"));
  bench.onPick = (id) => select(id);
  bench.onView = (v) => renderView(v);
  built = build();
  syncBench(false);
  renderMission();
  renderView("home");
  setInterval(() => ui.running && renderStatus(), 1000);
  try {
    await loadChip();
  } catch (e) {
    ui.serial = [`Could not load the program: ${e}`];
  }
  try {
    const boot = await Bridge.boot();
    State.settings = { ...DEFAULT_SETTINGS, ...(boot?.settings ?? {}) };
    setLanguage(State.settings.language);
  } catch {
    // Outside Emery (a plain browser): defaults are fine.
  }
}

// The lab window is created hidden when Emery starts. Build the 3D scene only
// when Emery opens it ("lab-open"), so it costs nothing at startup. (A hidden
// WebView2 window still reports itself "visible", so that can't be used.)
// Outside Emery (a plain browser, for testing) there is no event: start now.
if ((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
  void listen("lab-open", () => void start());
  window.addEventListener("focus", () => void start());
} else void start();
