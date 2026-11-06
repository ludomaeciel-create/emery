// Emery Lab: a 3D electronics bench with a real simulated Arduino.
//
//   • Build: drag parts onto the mat, plug LEDs and buttons into the
//     breadboard, draw wires, place resistors, move, turn, delete, undo.
//   • Run: a real ATmega328P emulator runs the program; the circuit solver
//     (netlist.ts) decides what lights, what the input pins read, and what is
//     dangerous.
//   • Ready projects build themselves step by step (mission card).
//   • Save and open your own circuits (on this PC), shopping list with prices.
//   • English, French, Swahili. Emery's "Why?" needs internet; nothing else does.

import "./lab.css";
import * as THREE from "three";
import { listen } from "@tauri-apps/api/event";
import { markReady } from "../errlog";
import { Bridge } from "../core/bridge";
import { forReader } from "../core/level";
import { DEFAULT_SETTINGS, State } from "../core/state";
import { setLanguage } from "../core/i18n";
import { h, clear } from "../views/dom";
import { Bench, type View } from "./bench";
import { labLangFrom, lt, setLabLang, labLang, type LabKey } from "./i18n";
import { allPins, clone, emptyCircuit, insertion, newId, pinWorld, riders, snap, type Circuit, type Linked, type LinkedType, type PinRef, type Placed, type PlacedType } from "./model";
import { solve, type Problem, type Solved } from "./netlist";
import { PROGRAMS, READY, circuitAt, type ReadyProject } from "./projects";
import { Uno, parseHex, type PinChange } from "./sim";

// ─── State ──────────────────────────────────────────────────────────────────────

type Project = { kind: "ready"; ready: ReadyProject; step: number; fixed: boolean } | { kind: "free"; name: string | null };
type Mode = { kind: "pick" } | { kind: "place"; ghost: Placed } | { kind: "link"; type: LinkedType; start: PinRef | null };

let circuit: Circuit = emptyCircuit();
let project: Project = { kind: "free", name: null };
let history: Circuit[] = [];
let dirty = false;
let mode: Mode = { kind: "pick" };
let selected: string | null = null;
let solved: Solved | null = null;
const pressed = new Set<string>();
let running = false;
let wireColor: string | null = null;

const ui = {
  codeOpen: false,
  leftTab: "parts" as "parts" | "projects",
  missionFolded: false,
  compassFolded: false,
  hintOpen: false,
  serial: [] as string[],
  history: [] as PinChange[],
  saved: [] as { name: string; saved_at: number }[],
  confirmDelete: null as string | null,
};

let bench: Bench;
let chip: Uno;
let loadedProgram = "";

const PRICES: Record<string, number> = { uno: 8, breadboard: 2, led: 0.05, resistor: 0.02, button: 0.1, wire: 0.05 };
const WIRE_COLORS = ["#E2464F", "#2B2F35", "#F2C230", "#33C27A", "#3A8DDE", "#F08A24"];
const LED_COLORS = ["#FF3B4E", "#FFC21A", "#22D36F", "#3A8DDE", "#F4F4F4"];
const OHMS = [220, 330, 1000, 10000];

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ─── Changing the circuit (with undo) ──────────────────────────────────────────

function change(fn: (c: Circuit) => void, animate = false) {
  history.push(clone(circuit));
  if (history.length > 60) history.shift();
  fn(circuit);
  dirty = true;
  refresh(animate);
}

function undo() {
  const prev = history.pop();
  if (!prev) return;
  circuit = prev;
  dirty = true;
  refresh(false);
}

function setCircuit(c: Circuit, animate: boolean) {
  circuit = c;
  ensureProgram();
  refresh(animate);
}

function refresh(animate: boolean) {
  bench.sync(circuit, animate);
  if (selected && !circuit.parts.some((p) => p.id === selected) && !circuit.links.some((l) => l.id === selected)) selected = null;
  bench.select(selected);
  resolve();
  renderTop();
  renderMission();
  renderStatus();
}

// ─── Circuit + chip ─────────────────────────────────────────────────────────────

function ensureProgram() {
  const id = PROGRAMS[circuit.program] ? circuit.program : "blink";
  circuit.program = id;
  if (loadedProgram !== id) {
    loadedProgram = id;
    chip.load(parseHex(PROGRAMS[id].hex));
    if (running) {
      ui.history = [];
      ui.serial = [];
    }
    renderCode();
  }
}

function resolve() {
  solved = solve(circuit, running ? chip : null, pressed);
  if (running) for (const [pin, high] of solved.inputs) chip.setInput(pin, high);
  for (const p of circuit.parts) if (p.type === "led") bench.setLed(p.id, solved.leds.get(p.id)?.level ?? 0);
  const uno = circuit.parts.some((p) => p.type === "uno");
  bench.setBoardLeds(running && uno, running && uno && chip.isHigh(13));
  renderRight();
  renderStatus();
}

function setRunning(on: boolean) {
  running = on;
  if (on) {
    ensureProgram();
    chip.reset();
    ui.history = [];
    ui.serial = [];
    renderSerial();
    chip.start();
  } else {
    chip.stop();
    pressed.clear();
    for (const p of circuit.parts) if (p.type === "button") bench.setPressed(p.id, false);
  }
  renderTop();
  renderMission();
  resolve();
  drawTimeline();
}

// ─── Names ──────────────────────────────────────────────────────────────────────

function partOf(id: string): Placed | undefined {
  return circuit.parts.find((p) => p.id === id);
}
function linkOf(id: string): Linked | undefined {
  return circuit.links.find((l) => l.id === id);
}

function label(id: string): string {
  const p = partOf(id);
  if (p) return lt(`lab.part.${p.type}` as LabKey);
  const l = linkOf(id);
  if (l) return l.type === "resistor" ? `${lt("lab.part.resistor")} ${ohms(l.ohms ?? 220)}` : lt("lab.part.wire");
  return id;
}

function ohms(v: number) {
  return v >= 1000 ? `${v / 1000} kΩ` : `${v} Ω`;
}

function pinLabel(ref: PinRef): string {
  return ref.pin;
}

// ─── Page skeleton ──────────────────────────────────────────────────────────────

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
    h("header", { class: "lab-top", id: "top" }),
    h("div", { class: "lab-body" },
      h("aside", { class: "lab-left", id: "left" }),
      h("button", { class: "lab-rail lab-rail-left", id: "left-rail", onclick: () => toggle("left") }),
      h("main", { class: "lab-main" },
        h("section", { class: "lab-bench", id: "bench" },
          h("div", { class: "lab-mission", id: "mission" }),
          h("div", { class: "lab-tools", id: "tools", role: "toolbar" }),
          h("div", { class: "lab-compass", id: "compass" }),
          h("div", { class: "lab-help", id: "help" }),
          h("div", { class: "lab-toast", id: "toast" }),
        ),
        h("section", { class: "lab-code", id: "code" }),
      ),
      h("aside", { class: "lab-right", id: "right" }),
      h("button", { class: "lab-rail lab-rail-right", id: "right-rail", onclick: () => toggle("right") }),
    ),
    h("footer", { class: "lab-status", id: "status" }),
    h("div", { class: "lab-modal-back", id: "modal" }),
  );
}

function toggle(side: "left" | "right") {
  document.body.classList.toggle(`fold-${side}`);
}

let toastTimer = 0;
function toast(text: string) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("on");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("on"), 2600);
}

function renderAll() {
  $("#left-rail").textContent = `› ${lt("lab.tab.parts")} · ${lt("lab.tab.projects")}`;
  $("#right-rail").textContent = `‹ ${lt("lab.this")} · ${lt("lab.emery")}`;
  renderTop();
  renderLeft();
  renderMission();
  renderTools();
  renderCompass();
  renderHelp();
  renderRight();
  renderCode();
  renderStatus();
}

// ─── Top bar ────────────────────────────────────────────────────────────────────

function projectTitle(): string {
  if (project.kind === "ready") return lt(`lab.p.${project.ready.id}.title` as LabKey);
  return project.name ?? lt("lab.untitled");
}

function renderTop() {
  const top = $("#top");
  if (!top) return;
  clear(top);
  const langSel = h("select", { class: "lab-select", title: lt("lab.lang"), "aria-label": lt("lab.lang") },
    h("option", { value: "en", text: "English" }), h("option", { value: "fr", text: "Français" }), h("option", { value: "sw", text: "Kiswahili" }));
  langSel.value = labLang();
  langSel.addEventListener("change", () => {
    setLabLang(langSel.value);
    try { localStorage.setItem("emery-lab-lang", langSel.value); } catch { /* private mode: fine */ }
    renderAll();
  });
  top.append(
    h("div", { class: "lab-brand" }, octopus(28), h("b", { text: lt("lab.title") })),
    h("div", { class: "lab-proj" }, h("b", { text: projectTitle() }), h("span", { class: dirty ? "unsaved" : "", text: `· ${dirty && project.kind === "free" ? lt("lab.unsaved") : project.kind === "free" && project.name ? lt("lab.saved") : ""}` })),
    h("button", { class: `lab-run${running ? " stop" : ""}`, onclick: () => setRunning(!running) },
      icon(running ? `<rect x="3" y="3" width="12" height="12" rx="1.5" fill="currentColor"/>` : `<path d="M4 2.5l11 6.5-11 6.5z" fill="currentColor"/>`, 14),
      h("span", { text: running ? lt("lab.stop") : lt("lab.run") })),
    h("div", { class: "lab-grow" }),
    h("button", { class: "lab-btn", text: lt("lab.new"), onclick: () => newBench() }),
    h("button", { class: "lab-btn", text: lt("lab.save"), onclick: () => saveDialog() }),
    h("button", { class: "lab-btn", text: lt("lab.shopping"), onclick: () => shoppingList() }),
    langSel,
    h("span", { class: "lab-offline" }, h("i"), lt("lab.offline")),
  );
}

// ─── Left: parts and projects ───────────────────────────────────────────────────

const ART: Record<string, string> = {
  uno: `<rect x="14" y="10" width="72" height="38" rx="3" fill="#0B7E8A"/><rect x="22" y="12" width="44" height="4" fill="#17191C"/><rect x="40" y="26" width="30" height="8" fill="#17191C"/><rect x="6" y="16" width="16" height="11" fill="#C8CDD2"/><rect x="8" y="34" width="12" height="10" fill="#17191C"/>`,
  breadboard: `<rect x="10" y="12" width="80" height="34" rx="2" fill="#F4F4EF"/><path d="M14 16h72" stroke="#D63A49" stroke-width="1.2"/><path d="M14 42h72" stroke="#2F6FD1" stroke-width="1.2"/><g fill="#3B3F44"><rect x="16" y="22" width="3" height="3"/><rect x="26" y="22" width="3" height="3"/><rect x="36" y="22" width="3" height="3"/><rect x="46" y="22" width="3" height="3"/><rect x="56" y="22" width="3" height="3"/><rect x="66" y="22" width="3" height="3"/><rect x="76" y="22" width="3" height="3"/><rect x="16" y="33" width="3" height="3"/><rect x="26" y="33" width="3" height="3"/><rect x="36" y="33" width="3" height="3"/><rect x="46" y="33" width="3" height="3"/><rect x="56" y="33" width="3" height="3"/><rect x="66" y="33" width="3" height="3"/><rect x="76" y="33" width="3" height="3"/></g>`,
  led: `<path d="M42 26a8 8 0 0 1 16 0v10H42z" fill="#FF3B4E"/><rect x="40" y="35" width="20" height="3" fill="#C42536"/><path d="M46 38v14M54 38v10" stroke="#9AA3AB" stroke-width="1.6"/>`,
  resistor: `<path d="M8 28h18M74 28h18" stroke="#9AA3AB" stroke-width="1.6"/><rect x="26" y="21" width="48" height="14" rx="7" fill="#D8C39A"/><rect x="36" y="21" width="4" height="14" fill="#B5462E"/><rect x="46" y="21" width="4" height="14" fill="#B5462E"/><rect x="56" y="21" width="4" height="14" fill="#6B3E1E"/>`,
  button: `<rect x="32" y="16" width="36" height="28" rx="3" fill="#0F1114"/><circle cx="50" cy="30" r="8" fill="#E04A4A"/><path d="M36 44v6M64 44v6" stroke="#9AA3AB" stroke-width="1.6"/>`,
  wire: `<path d="M14 42c10-34 62-34 72 0" stroke="#E2464F" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="10" y="40" width="8" height="8" rx="1" fill="#2A2D31"/><rect x="82" y="40" width="8" height="8" rx="1" fill="#2A2D31"/>`,
  sensor: `<rect x="22" y="22" width="56" height="20" rx="2" fill="#1D5FA8"/><circle cx="38" cy="26" r="9" fill="#C9CED4"/><circle cx="62" cy="26" r="9" fill="#C9CED4"/>`,
  servo: `<rect x="28" y="20" width="44" height="22" rx="2" fill="#2E68C9"/><rect x="40" y="12" width="20" height="10" rx="2" fill="#F2F4F6"/>`,
  buzzer: `<circle cx="50" cy="28" r="16" fill="#17191C"/><circle cx="50" cy="28" r="10" fill="#2A2D31"/>`,
};

function art(type: string) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 100 56");
  s.setAttribute("width", "80");
  s.setAttribute("height", "46");
  s.innerHTML = ART[type] ?? "";
  return s;
}

function money(v: number) {
  return v < 1 ? `~$${v.toFixed(2)}` : `~$${v.toFixed(0)}`;
}

function renderLeft() {
  const left = $("#left");
  clear(left);
  const tab = (id: typeof ui.leftTab, text: string) =>
    h("button", { class: `lab-tab${ui.leftTab === id ? " on" : ""}`, text, onclick: () => { ui.leftTab = id; if (id === "projects") void refreshSaved(); renderLeft(); } });
  left.append(h("div", { class: "lab-tabs" }, tab("parts", lt("lab.tab.parts")), tab("projects", lt("lab.tab.projects")),
    h("span", { class: "lab-grow" }), h("button", { class: "lab-fold", text: "‹", title: lt("lab.fold"), onclick: () => toggle("left") })));

  if (ui.leftTab === "parts") {
    const list = h("div", { class: "lab-cards" });
    const hasUno = circuit.parts.some((p) => p.type === "uno");
    const card = (type: string, ready: boolean) => {
      const active = (mode.kind === "place" && mode.ghost.type === type) || (mode.kind === "link" && mode.type === type);
      const disabled = !ready || (type === "uno" && hasUno);
      const el = h("button", { class: `lab-card${active ? " on" : ""}${ready ? "" : " soon"}`, disabled, title: ready ? lt("lab.price.note") : lt("lab.soon") },
        h("div", { class: "lab-card-art" }, art(type)),
        h("b", { text: lt(`lab.part.${type}` as LabKey) + (type === "resistor" ? " 220 Ω" : "") }),
        h("div", { class: "lab-card-foot" }, h("span", { text: ready ? money(PRICES[type]) : "" }), h("span", { class: "lab-soon", title: ready ? lt("lab.video") : "", text: ready ? "▶" : lt("lab.soon") })));
      if (ready && !disabled) el.addEventListener("pointerdown", (e) => startFromCard(type, e));
      return el;
    };
    for (const t of ["uno", "breadboard", "led", "resistor", "button", "wire"]) list.append(card(t, true));
    for (const t of ["sensor", "servo", "buzzer"]) list.append(card(t, false));
    left.append(h("p", { class: "lab-note", text: lt("lab.parts.hint") }), list);
    return;
  }

  const list = h("div", { class: "lab-list" });
  list.append(h("div", { class: "lab-list-head", text: lt("lab.ready") }));
  for (const r of READY) {
    const open = project.kind === "ready" && project.ready.id === r.id;
    list.append(h("div", { class: `lab-proj-card${open ? " on" : ""}` },
      h("div", { class: "lab-proj-head" }, h("b", { text: lt(`lab.p.${r.id}.title` as LabKey) }), h("span", { class: `lab-level ${r.level}`, text: lt(`lab.level.${r.level}` as LabKey) })),
      h("span", { class: "lab-muted", text: lt("lab.learn", { what: lt(`lab.p.${r.id}.learn` as LabKey) }) }),
      h("div", { class: "lab-row" }, h("button", { class: "lab-chip pink", text: lt("lab.open"), onclick: () => openReady(r) }))));
  }
  list.append(h("div", { class: "lab-list-head", text: lt("lab.mine") }));
  list.append(h("button", { class: "lab-chip wide", text: `+ ${lt("lab.emptyBench")}`, onclick: () => newBench() }));
  if (!ui.saved.length) list.append(h("p", { class: "lab-muted small", text: lt("lab.mine.none") }));
  for (const s of ui.saved) {
    const sure = ui.confirmDelete === s.name;
    list.append(h("div", { class: `lab-proj-card${project.kind === "free" && project.name === s.name ? " on" : ""}` },
      h("b", { text: s.name }),
      h("span", { class: "lab-muted small", text: new Date(s.saved_at).toLocaleString(labLang()) }),
      h("div", { class: "lab-row" },
        h("button", { class: "lab-chip pink", text: lt("lab.open"), onclick: () => void openSaved(s.name) }),
        h("button", { class: `lab-chip${sure ? " amber solid" : ""}`, text: sure ? `${lt("lab.delete")}?` : lt("lab.delete"), onclick: () => void deleteSaved(s.name) }))));
  }
  left.append(list);
}

// ─── Placing parts (click a card, or drag it onto the bench) ───────────────────

let cardDrag: { x: number; y: number } | null = null;

function startFromCard(type: string, e: PointerEvent) {
  e.preventDefault();
  if (type === "wire" || type === "resistor") {
    setMode({ kind: "link", type: type as LinkedType, start: null });
    return;
  }
  const t = type as PlacedType;
  const ghost: Placed = { id: "", type: t, x: 0, z: 0, rot: 0, color: t === "led" ? LED_COLORS[0] : undefined };
  setMode({ kind: "place", ghost });
  cardDrag = { x: e.clientX, y: e.clientY };
}

function setMode(m: Mode) {
  mode = m;
  if (m.kind !== "place") bench.showGhost(null, circuit);
  bench.showMarkers([]);
  if (m.kind !== "pick") {
    selected = null;
    bench.select(null);
  }
  renderLeft();
  renderTools();
  renderHelp();
  renderRight();
}

/** A free spot near the middle of the mat for a part placed with a click. */
function placeGhost(g: Placed, at: THREE.Vector3) {
  return snap(circuit, { ...g, x: at.x, z: at.z });
}

function dropGhost(at: THREE.Vector3) {
  if (mode.kind !== "place") return;
  const g = placeGhost(mode.ghost, at);
  const id = newId(circuit, g.type === "breadboard" ? "bb" : g.type);
  change((c) => c.parts.push({ ...g, id }), true);
  setMode({ kind: "pick" });
  select(id);
}

// ─── Wires and resistors ────────────────────────────────────────────────────────

function nearestPin(e: { clientX: number; clientY: number }): { ref: PinRef; pos: THREE.Vector3 } | null {
  let best: { ref: PinRef; pos: THREE.Vector3; d: number } | null = null;
  for (const p of allPins(circuit)) {
    const s = bench.screen(p.pos);
    const d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
    if (d < 16 && (!best || d < best.d)) best = { ...p, d };
  }
  return best;
}

function autoColor(a: PinRef, b: PinRef): string {
  if (wireColor) return wireColor;
  const pins = [a.pin, b.pin];
  if (pins.some((p) => /^GND|^tn|^bn/.test(p))) return "#2B2F35";
  if (pins.some((p) => /^5V|^3V3|^tp|^bp/.test(p))) return "#E2464F";
  return WIRE_COLORS[(circuit.links.length % 4) + 2];
}

function linkClick(e: { clientX: number; clientY: number }) {
  if (mode.kind !== "link") return;
  const hit = nearestPin(e);
  if (!hit) return;
  if (!mode.start) {
    if (mode.type === "resistor" && partOf(hit.ref.part)?.type !== "breadboard") return toast(lt("lab.only_holes"));
    mode = { ...mode, start: hit.ref };
    renderHelp();
    return;
  }
  const a = mode.start, b = hit.ref;
  if (a.part === b.part && a.pin === b.pin) return;
  if (mode.type === "resistor") {
    if (partOf(b.part)?.type !== "breadboard") return toast(lt("lab.only_holes"));
    const pa = pinWorld(circuit, a)!, pb = pinWorld(circuit, b)!;
    if (pa.distanceTo(pb) > 30) return toast(lt("lab.too_far"));
  }
  const type = mode.type;
  const id = newId(circuit, type === "wire" ? "w" : "r");
  change((c) => c.links.push(type === "wire" ? { id, type, a, b, color: autoColor(a, b) } : { id, type, a, b, ohms: 220 }));
  mode = { kind: "link", type, start: null };
  if (type === "resistor") setMode({ kind: "pick" });
  renderHelp();
  bench.showMarkers([]);
}

// ─── Pointer on the bench ──────────────────────────────────────────────────────

let down: { x: number; y: number; id: string | null } | null = null;
let drag: { id: string; offset: THREE.Vector3; moved: boolean; base: Circuit } | null = null;
let pressing: string | null = null;

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  down = { x: e.clientX, y: e.clientY, id: null };
  if (mode.kind !== "pick") return;
  const id = bench.pick(e);
  down.id = id;
  const p = id ? partOf(id) : undefined;
  if (p && p.type === "button" && running) {
    pressing = p.id;
    pressed.add(p.id);
    bench.setPressed(p.id, true);
    bench.controls.enabled = false;
    resolve();
    return;
  }
  if (p) {
    const g = bench.ground(e) ?? new THREE.Vector3();
    drag = { id: p.id, offset: new THREE.Vector3(p.x - g.x, 0, p.z - g.z), moved: false, base: clone(circuit) };
    bench.controls.enabled = false;
  }
}

function onPointerMove(e: PointerEvent) {
  const overBench = (e.target as Element | null)?.closest?.("#bench") && !(e.target as Element).closest(".lab-mission, .lab-tools, .lab-compass");
  if (mode.kind === "place") {
    const g = overBench ? bench.ground(e) : null;
    if (g) {
      mode.ghost = placeGhost(mode.ghost, g);
      bench.showGhost(mode.ghost, circuit);
    } else bench.showGhost(null, circuit);
    return;
  }
  if (mode.kind === "link") {
    const hit = overBench ? nearestPin(e) : null;
    const marks: { pos: THREE.Vector3; color: number }[] = [];
    if (mode.start) {
      const s = pinWorld(circuit, mode.start);
      if (s) marks.push({ pos: s, color: 0xff6f86 });
    }
    if (hit) marks.push({ pos: hit.pos, color: 0x22c07a });
    bench.showMarkers(marks);
    bench.canvas.title = hit ? hit.ref.pin : "";
    return;
  }
  if (!drag || !down) return;
  if (!drag.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) return;
  const g = bench.ground(e);
  if (!g) return;
  if (!drag.moved) {
    history.push(drag.base);
    drag.moved = true;
  }
  const base = drag.base;
  const orig = base.parts.find((p) => p.id === drag!.id)!;
  const nx = g.x + drag.offset.x, nz = g.z + drag.offset.z;
  const dx = nx - orig.x, dz = nz - orig.z;
  const ride = orig.type === "breadboard" ? new Set(riders(base, orig.id)) : new Set<string>();
  circuit.parts = base.parts.map((p) => {
    if (p.id === orig.id) return snap(circuit, { ...p, x: nx, z: nz });
    if (ride.has(p.id)) return { ...p, x: p.x + dx, z: p.z + dz };
    return p;
  });
  // Snap needs the moved breadboards in place first: do LEDs/buttons once more.
  if (orig.type === "led" || orig.type === "button") circuit.parts = circuit.parts.map((p) => (p.id === orig.id ? snap(circuit, { ...p, x: nx, z: nz }) : p));
  dirty = true;
  bench.sync(circuit, false);
  resolve();
}

function onPointerUp(e: PointerEvent) {
  bench.controls.enabled = true;
  if (pressing) {
    pressed.delete(pressing);
    bench.setPressed(pressing, false);
    pressing = null;
    resolve();
    down = null;
    return;
  }
  const onCanvas = e.target === bench.canvas;
  const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5;
  if (cardDrag && mode.kind === "place") {
    const movedFromCard = Math.hypot(e.clientX - cardDrag.x, e.clientY - cardDrag.y) > 8;
    cardDrag = null;
    if (movedFromCard && onCanvas) {
      const g = bench.ground(e);
      if (g) dropGhost(g);
    }
    down = null;
    return;
  }
  if (drag) {
    const was = drag;
    drag = null;
    if (was.moved) refresh(false);
    else if (click) select(was.id);
    down = null;
    return;
  }
  if (onCanvas && click && down) {
    if (mode.kind === "place") {
      const g = bench.ground(e);
      if (g) dropGhost(g);
    } else if (mode.kind === "link") linkClick(e);
    else select(bench.pick(e));
  }
  down = null;
}

function onKey(e: KeyboardEvent) {
  const typing = (e.target as Element | null)?.closest?.("input, select, textarea");
  if (typing) return;
  if (e.key === "Escape") {
    if (mode.kind === "link" && mode.start) {
      mode = { ...mode, start: null };
      bench.showMarkers([]);
      renderHelp();
    } else setMode({ kind: "pick" });
    closeModal();
  } else if (e.key === "r" || e.key === "R") {
    if (mode.kind === "place") {
      mode.ghost = { ...mode.ghost, rot: (mode.ghost.rot + 1) % 4 };
      bench.showGhost(mode.ghost, circuit);
    } else turnSelected();
  } else if ((e.key === "Delete" || e.key === "Backspace") && selected) deleteSelected();
  else if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
    e.preventDefault();
    undo();
  }
}

function select(id: string | null) {
  selected = id;
  bench.select(id);
  emeryText = "";
  renderRight();
  renderTools();
}

function turnSelected() {
  const p = selected ? partOf(selected) : undefined;
  if (!p || running) return;
  change((c) => {
    const ride = p.type === "breadboard" ? new Set(riders(c, p.id)) : new Set<string>();
    c.parts = c.parts.map((q) => {
      if (q.id === p.id) return snap(c, { ...q, rot: (q.rot + 1) % 4 });
      if (ride.has(q.id)) {
        // Turn riders around the breadboard's centre with it.
        const dx = q.x - p.x, dz = q.z - p.z;
        return { ...q, x: p.x - dz, z: p.z + dx, rot: (q.rot + 1) % 4 };
      }
      return q;
    });
  });
}

function deleteSelected() {
  const id = selected;
  if (!id) return;
  change((c) => {
    c.parts = c.parts.filter((p) => p.id !== id);
    c.links = c.links.filter((l) => l.id !== id && l.a.part !== id && l.b.part !== id);
  });
  select(null);
}

// ─── Tools, compass, help ───────────────────────────────────────────────────────

function renderTools() {
  const t = $("#tools");
  if (!t) return;
  clear(t);
  const tool = (name: string, d: string, on: boolean, act: (() => void) | null, soon = false) =>
    h("button", { class: `lab-tool${on ? " on" : ""}`, title: soon ? lt("lab.tool.soon", { name }) : name, disabled: soon || !act, onclick: () => act?.() }, icon(d), h("span", { text: name }));
  const hasSel = !!selected && !!partOf(selected);
  t.append(
    tool(lt("lab.tool.pick"), `<path d="M4 2l10 6-4.5 1.2L12 15l-2 1-2.5-5.6L4 13z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`, mode.kind === "pick", () => setMode({ kind: "pick" })),
    tool(lt("lab.tool.wire"), `<path d="M3 15c0-8 12-4 12-12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="3" cy="15" r="1.8" fill="currentColor"/><circle cx="15" cy="3" r="1.8" fill="currentColor"/>`, mode.kind === "link" && mode.type === "wire", () => setMode({ kind: "link", type: "wire", start: null })),
    tool(lt("lab.tool.turn"), `<path d="M15 9a6 6 0 1 1-2-4.5M13 1.5v3.5h-3.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, false, hasSel && !running ? turnSelected : null),
    tool(lt("lab.tool.delete"), `<path d="M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`, false, selected ? deleteSelected : null),
    tool(lt("lab.tool.undo"), `<path d="M6 4L2 8l4 4M2 8h9a5 5 0 0 1 0 10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, false, history.length ? undo : null),
    tool(lt("lab.tool.test"), `<rect x="4" y="1.5" width="10" height="15" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="6" y="4" width="6" height="3.5" rx="0.5" fill="currentColor"/><circle cx="9" cy="12" r="2" stroke="currentColor" stroke-width="1.3" fill="none"/>`, false, null, true),
  );
  if (mode.kind === "link" && mode.type === "wire") {
    const row = h("div", { class: "lab-swatches", title: lt("lab.wire.colors") });
    for (const c of WIRE_COLORS) row.append(h("button", { class: `lab-swatch${wireColor === c ? " on" : ""}`, style: `--c:${c}`, "aria-label": c, onclick: () => { wireColor = wireColor === c ? null : c; renderTools(); } }));
    t.append(row);
  }
}

function renderHelp() {
  const el = $("#help");
  if (!el) return;
  el.textContent =
    mode.kind === "place" ? lt("lab.help.place")
    : mode.kind === "link" ? (mode.start ? lt("lab.help.wire2") : mode.type === "resistor" ? lt("lab.help.resistor") : lt("lab.help.wire"))
    : running && circuit.parts.some((p) => p.type === "button") ? lt("lab.help.press")
    : lt("lab.help.pick");
}

const NEEDLE: Record<View, number> = { home: 215, top: 0, s: 180, e: 90, n: 0, w: 270, eye: 180 };

function renderCompass() {
  const c = $("#compass");
  if (!c) return;
  clear(c);
  c.classList.toggle("folded", ui.compassFolded);
  if (ui.compassFolded) {
    c.append(h("button", { class: "lab-compass-mini", title: lt("lab.look"), onclick: () => { ui.compassFolded = false; renderCompass(); } }, icon(`<circle cx="9" cy="9" r="7.5" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M9 3l2 6H7z" fill="#FF6F86"/><path d="M9 15l2-6H7z" fill="currentColor"/>`, 26)));
    return;
  }
  const v = bench?.view ?? null;
  const dir = (view: View, text: string, cls: string) => h("button", { class: `lab-dir ${cls}${v === view ? " on" : ""}`, text, title: lt(`lab.view.${view}` as LabKey), onclick: () => bench.setView(view) });
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ring.setAttribute("viewBox", "0 0 172 172");
  ring.setAttribute("class", "lab-ring");
  ring.innerHTML = `<circle cx="86" cy="86" r="70" fill="#1F2A3A" stroke="#33415A" stroke-width="2"/><circle cx="86" cy="86" r="48" fill="none" stroke="#2A3647" stroke-dasharray="3 5"/><path d="M86 22v10M86 140v10M22 86h10M140 86h10" stroke="#46556C" stroke-width="2"/><g transform="rotate(${v ? NEEDLE[v] : 0} 86 86)" opacity="${v ? 1 : 0.25}"><path d="M86 40L93 86H79Z" fill="#FF6F86"/><path d="M86 132L93 86H79Z" fill="#46556C"/></g>`;
  const L = (k: string) => lt(`lab.view.${k}` as LabKey).slice(0, 1);
  c.append(
    h("div", { class: "lab-compass-head" }, h("span", { text: lt("lab.look") }), h("b", { text: v ? lt(`lab.view.${v}` as LabKey) : lt("lab.view.free") }),
      h("button", { class: "lab-fold small", text: "–", title: lt("lab.fold"), onclick: () => { ui.compassFolded = true; renderCompass(); } })),
    h("div", { class: "lab-dial" }, ring, dir("n", L("n"), "n"), dir("s", L("s"), "s"), dir("w", L("w"), "w"), dir("e", L("e"), "e"),
      h("button", { class: `lab-dir top${v === "top" ? " on" : ""}`, text: lt("lab.view.top"), onclick: () => bench.setView("top") })),
    h("div", { class: "lab-row" },
      h("button", { class: `lab-chip${v === "home" ? " on" : ""}`, text: lt("lab.view.home"), onclick: () => bench.setView("home") }),
      h("button", { class: `lab-chip${v === "eye" ? " on" : ""}`, text: lt("lab.view.eye"), onclick: () => bench.setView("eye") })),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", text: "−", onclick: () => bench.zoom(1.25) }),
      h("button", { class: "lab-chip wide", text: lt("lab.fit"), onclick: () => bench.fit() }),
      h("button", { class: "lab-chip", text: "+", onclick: () => bench.zoom(0.8) })),
  );
}

// ─── Mission card (ready projects) ─────────────────────────────────────────────

function renderMission() {
  const m = $("#mission");
  if (!m) return;
  clear(m);
  if (project.kind !== "ready") {
    m.style.display = "none";
    return;
  }
  m.style.display = "";
  const r = project.ready;
  const total = r.steps.length;
  const step = project.step;
  m.classList.toggle("folded", ui.missionFolded);
  if (ui.missionFolded) {
    m.append(h("button", { class: "lab-mission-mini", onclick: () => { ui.missionFolded = false; renderMission(); } },
      h("span", { class: "lab-kicker", text: lt("lab.mission") }), h("span", { text: step ? lt("lab.mission.step", { n: step, total }) : lt("lab.mission.empty") }), h("span", { text: "▸" })));
    return;
  }
  const done = step >= total;
  const key = (k: "s" | "h", n: number) => lt(`lab.p.${r.id}.${k}${n}` as LabKey);
  const hasButton = circuit.parts.some((p) => p.type === "button");
  const text = step === 0 ? lt("lab.mission.start") : running && done ? (hasButton ? lt("lab.mission.pressButton") : lt("lab.mission.running")) : done ? lt("lab.mission.done") : key("s", step);
  const bars = h("div", { class: "lab-bars" });
  for (let i = 1; i <= total; i++) bars.append(h("i", { class: i <= step ? "on" : "" }));
  m.append(
    h("div", { class: "lab-mission-head" }, h("span", { class: "lab-kicker", text: lt("lab.mission") }),
      h("span", { class: "lab-muted", text: step === 0 ? lt("lab.mission.empty") : lt("lab.mission.step", { n: step, total }) }),
      h("button", { class: "lab-fold small", text: "–", title: lt("lab.fold"), onclick: () => { ui.missionFolded = true; renderMission(); } })),
    h("b", { class: "lab-mission-text", text }),
    bars,
  );
  if (ui.hintOpen && step > 0) m.append(h("p", { class: "lab-hint", text: key("h", Math.min(step, total)) }));
  const go = (to: number) => {
    if (running) setRunning(false);
    history.push(clone(circuit));
    project = { ...(project as Extract<Project, { kind: "ready" }>), step: to };
    ui.hintOpen = false;
    setCircuit(circuitAt(r, to, (project as Extract<Project, { kind: "ready" }>).fixed), to > step);
    const f = r.steps[to - 1]?.focus;
    if (to > step && f) setTimeout(() => select(f), 520);
  };
  const row = h("div", { class: "lab-row" });
  if (step > 0) row.append(h("button", { class: "lab-chip", text: lt("lab.back"), onclick: () => go(step - 1) }));
  if (!done) row.append(h("button", { class: "lab-chip pink", text: step === 0 ? lt("lab.start") : lt("lab.next"), onclick: () => go(step + 1) }));
  if (step > 0) row.append(h("button", { class: "lab-chip", text: ui.hintOpen ? lt("lab.hideHint") : lt("lab.hint"), onclick: () => { ui.hintOpen = !ui.hintOpen; renderMission(); } }));
  if (step > 0 && r.steps[step - 1]) row.append(h("button", { class: "lab-chip", text: lt("lab.showMe"), onclick: () => bench.focus(r.steps[Math.min(step, total) - 1].focus) }));
  m.append(row);
  if (done) m.append(h("button", { class: "lab-link", text: lt("lab.mission.again"), onclick: () => go(0) }));
}

// ─── Right: this part, safety check, Emery ─────────────────────────────────────

let emeryText = "";
let emeryBusy = false;

function swatches(colors: string[], current: string | undefined, pick: (c: string) => void) {
  const row = h("div", { class: "lab-swatches" });
  for (const c of colors) row.append(h("button", { class: `lab-swatch${current === c ? " on" : ""}`, style: `--c:${c}`, "aria-label": c, onclick: () => pick(c) }));
  return row;
}

function renderRight() {
  const r = $("#right");
  if (!r) return;
  clear(r);
  r.append(h("div", { class: "lab-right-head" }, h("span", { class: "lab-kicker grey", text: lt("lab.this") }), h("button", { class: "lab-fold", text: "›", title: lt("lab.fold"), onclick: () => toggle("right") })));
  r.append(partBox());

  const problems = solved?.problems ?? [];
  r.append(h("span", { class: "lab-kicker grey", text: lt("lab.safety") }));
  if (!circuit.parts.length) r.append(h("div", { class: "lab-ok" }, h("i"), lt("lab.safety.empty")));
  else if (!problems.length) r.append(h("div", { class: "lab-ok" }, h("i"), lt("lab.safety.ok")));
  for (const p of problems.slice(0, 4)) r.append(problemCard(p));

  r.append(h("div", { class: "lab-grow" }));
  r.append(h("div", { class: "lab-emery" },
    h("div", { class: "lab-emery-head" }, octopus(42), h("div", {}, h("b", { text: lt("lab.emery") }), h("span", { text: lt("lab.emery.sub") }))),
    h("p", { class: "lab-emery-text", text: emeryText || emeryDefault() }),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip pink", text: emeryBusy ? lt("lab.thinking") : lt("lab.why"), disabled: emeryBusy, onclick: () => void askEmery("why") }),
      h("button", { class: "lab-chip ghost", text: lt("lab.explain"), disabled: emeryBusy || !selected, onclick: () => void askEmery("part") })),
    h("span", { class: "lab-muted small", text: lt("lab.needsNet") }),
  ));
}

function partBox(): HTMLElement {
  if (!selected) return h("div", { class: "lab-box" }, h("span", { class: "lab-muted", text: lt("lab.this.none") }));
  const p = partOf(selected);
  const l = linkOf(selected);
  const box = h("div", { class: "lab-box" });
  const stats = h("div", { class: "lab-stats" });
  const stat = (k: string, v: string) => stats.append(h("div", {}, h("span", { text: k }), h("b", { text: v })));
  if (p) {
    const led = p.type === "led" ? solved?.leds.get(p.id) : undefined;
    box.append(h("div", { class: "lab-part-head" },
      p.type === "led" ? h("i", { class: `lab-led-dot${led?.level ? " lit" : ""}`, style: `--c:${p.color}` }) : null,
      h("b", { text: label(p.id) }),
      led ? h("span", { class: `lab-state${led.level ? " on" : ""}`, text: led.level > 1.6 ? lt("lab.tooBright") : led.level > 0 ? lt("lab.on") : lt("lab.off") }) : null));
    box.append(h("p", { class: "lab-about", text: lt(`lab.about.${p.type}` as LabKey) }));
    const ins = insertion(circuit, p);
    if (led) stat(lt("lab.current"), `${led.mA} mA`);
    if (p.type === "led" || p.type === "button") stat(lt("lab.holes"), ins ? Object.values(ins).map((x) => x.pin).join("–") : lt("lab.notPlugged"));
    if (stats.childElementCount) box.append(stats);
    if (p.type === "led") box.append(h("span", { class: "lab-muted small", text: lt("lab.color") }), swatches(LED_COLORS, p.color, (c) => change((cc) => { const q = cc.parts.find((x) => x.id === p.id); if (q) q.color = c; })));
    const row = h("div", { class: "lab-row" });
    if (!running) row.append(h("button", { class: "lab-chip", text: `↻ ${lt("lab.tool.turn")}`, onclick: turnSelected }));
    row.append(h("button", { class: "lab-chip", text: lt("lab.tool.delete"), onclick: deleteSelected }));
    box.append(row);
  } else if (l) {
    box.append(h("div", { class: "lab-part-head" }, h("b", { text: label(l.id) })));
    box.append(h("p", { class: "lab-about", text: lt(l.type === "resistor" ? "lab.about.resistor" : "lab.about.wire") }));
    stat(lt("lab.holes"), `${pinLabel(l.a)} → ${pinLabel(l.b)}`);
    box.append(stats);
    if (l.type === "resistor") {
      const sel = h("select", { class: "lab-select" });
      for (const o of OHMS) sel.append(h("option", { value: String(o), text: ohms(o) }));
      sel.value = String(l.ohms ?? 220);
      sel.addEventListener("change", () => change((c) => { const q = c.links.find((x) => x.id === l.id); if (q) q.ohms = Number(sel.value); }));
      box.append(h("span", { class: "lab-muted small", text: lt("lab.value") }), sel);
    } else box.append(h("span", { class: "lab-muted small", text: lt("lab.color") }), swatches(WIRE_COLORS, l.color, (c) => change((cc) => { const q = cc.links.find((x) => x.id === l.id); if (q) q.color = c; })));
    box.append(h("div", { class: "lab-row" }, h("button", { class: "lab-chip", text: lt("lab.tool.delete"), onclick: deleteSelected })));
  }
  box.append(h("span", { class: "lab-soon small", text: lt("lab.video") }));
  return box;
}

function problemCard(p: Problem) {
  const name = label(p.part);
  const titleKey = `lab.p.${p.kind}` as LabKey;
  const textKey = `lab.p.${p.kind}.text` as LabKey;
  const fixable = p.kind === "noResistor" && project.kind === "ready" && project.ready.mistake?.led === p.part && !project.fixed;
  return h("div", { class: "lab-warn" },
    h("b", { text: lt(titleKey, { part: name, pin: p.pin ?? "" }) }),
    h("span", { text: lt(textKey, { pin: p.pin ?? "" }) }),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip amber", text: lt("lab.showWhere"), onclick: () => bench.focus(p.part) }),
      fixable ? h("button", { class: "lab-chip amber solid", text: lt("lab.fixIt"), onclick: fixMistake }) : null));
}

function fixMistake() {
  if (project.kind !== "ready" || !project.ready.mistake) return;
  const m = project.ready.mistake;
  project = { ...project, fixed: true };
  change((c) => {
    c.links = c.links.filter((l) => l.id !== m.remove);
    c.links.push(JSON.parse(JSON.stringify(m.add)) as Linked);
  }, true);
  setTimeout(() => select(m.add.id), 520);
}

function emeryDefault(): string {
  if (!circuit.parts.length) return lt("lab.e.empty");
  const leds = [...(solved?.leds.values() ?? [])];
  if (leds.some((l) => l.level > 1.6)) return lt("lab.e.burn");
  const lit = leds.filter((l) => l.level > 0).map((l) => label(l.id));
  if (running && lit.length) return lt("lab.e.lit", { what: lit.join(", ") });
  if (running) return lt("lab.e.running");
  if (solved?.problems.length) return lt("lab.e.check");
  if (project.kind === "ready" && project.step < project.ready.steps.length) return lt("lab.e.build");
  return lt("lab.e.ready");
}

function describe(): string {
  const parts = circuit.parts.map((p) => {
    const ins = insertion(circuit, p);
    return `${p.id}: ${p.type}${p.color ? " " + p.color : ""}${ins ? " in holes " + Object.entries(ins).map(([leg, r]) => `${leg}=${r.pin}`).join(",") : p.type === "led" || p.type === "button" ? " (not plugged in)" : ""}`;
  });
  const links = circuit.links.map((l) => `${l.id}: ${l.type}${l.type === "resistor" ? " " + ohms(l.ohms ?? 220) : ""} from ${l.a.part}.${l.a.pin} to ${l.b.part}.${l.b.pin}`);
  const leds = [...(solved?.leds.values() ?? [])].map((l) => `${l.id}: ${l.level > 0 ? `on, ${l.mA} mA` : "off"}${l.problem ? ` (${l.problem})` : ""}`);
  return `Parts:\n${parts.join("\n")}\nConnections:\n${links.join("\n")}\nLEDs now: ${leds.join("; ") || "none"}\nProblems: ${(solved?.problems ?? []).map((p) => `${p.kind} ${p.part}${p.pin ? " " + p.pin : ""}`).join("; ") || "none"}`;
}

async function askEmery(kind: "why" | "part") {
  const sel = selected ? `${label(selected)} (${selected})` : "";
  const langName = { en: "English", fr: "French", sw: "Swahili" }[labLang()];
  const prompt =
    `You are Emery, a friendly lab partner for a student in a 3D electronics lab with a simulated Arduino Uno.\n` +
    `Program running: ${PROGRAMS[circuit.program].file} (${running ? "running" : "stopped"}).\n${describe()}\n` +
    `The code:\n${PROGRAMS[circuit.program].ino}\n` +
    (kind === "part" && sel ? `The student asks: explain this part and its role here: ${sel}.\n` : `The student asks: why is the circuit doing what it does right now? If something is wrong, say what to change.\n`) +
    `Reply with JSON only: {"answer": "2 to 4 short sentences in ${langName}, concrete, about what is on the bench right now"}. ${forReader()}`;
  emeryBusy = true;
  renderRight();
  try {
    const raw = await Bridge.aiJson(prompt);
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { answer?: string };
    emeryText = parsed.answer?.trim() || "…";
  } catch {
    emeryText = lt("lab.noNet");
  }
  emeryBusy = false;
  renderRight();
}

// ─── Bottom: code, pin timeline, serial monitor ────────────────────────────────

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
        .replace(/\b(HIGH|LOW|OUTPUT|INPUT_PULLUP|INPUT|\d+)\b/g, '<span class="n">$1</span>');
      return b + comment;
    })
    .join("\n");
}

function programSelect() {
  const sel = h("select", { class: "lab-select", title: lt("lab.code.program") });
  for (const p of Object.values(PROGRAMS)) sel.append(h("option", { value: p.id, text: p.file }));
  sel.value = circuit.program;
  sel.addEventListener("change", () => {
    change((c) => { c.program = sel.value; });
    ensureProgram();
    if (running) setRunning(true);
  });
  sel.addEventListener("click", (e) => e.stopPropagation());
  sel.addEventListener("pointerdown", (e) => e.stopPropagation());
  return sel;
}

function renderCode() {
  const c = $("#code");
  if (!c) return;
  clear(c);
  c.classList.toggle("open", ui.codeOpen);
  const prog = PROGRAMS[circuit.program] ?? PROGRAMS.blink;
  if (!ui.codeOpen) {
    c.append(h("div", { class: "lab-code-bar" },
      h("span", { class: "lab-braces", text: "{ }" }), h("b", { text: lt("lab.code") }), programSelect(),
      h("span", { class: "lab-muted", text: `${lt("lab.timeline")} · ${lt("lab.serial")}` }),
      h("span", { class: "lab-grow" }), h("button", { class: "lab-chip", text: lt("lab.code.open"), onclick: () => { ui.codeOpen = true; renderCode(); } })));
    return;
  }
  c.append(
    h("div", { class: "lab-code-left" },
      h("div", { class: "lab-pane-head" }, programSelect(), h("span", { class: "lab-muted", text: lt("lab.code.real") }), h("span", { class: "lab-grow" }),
        h("button", { class: "lab-chip", text: lt("lab.code.hide"), onclick: () => { ui.codeOpen = false; renderCode(); } })),
      h("pre", { class: "lab-pre", html: highlight(prog.ino) })),
    h("div", { class: "lab-code-right" },
      h("div", { class: "lab-pane-head" }, h("b", { text: lt("lab.timeline") }), h("span", { class: "lab-muted", text: lt("lab.timeline.sub") })),
      h("canvas", { id: "timeline", class: "lab-timeline" }),
      h("div", { class: "lab-pane-head" }, h("b", { text: lt("lab.serial") })),
      h("div", { id: "serial", class: "lab-serial" })),
  );
  renderSerial();
  drawTimeline();
}

function renderSerial() {
  const s = document.getElementById("serial");
  if (!s) return;
  clear(s);
  if (!ui.serial.length) s.append(h("span", { class: "lab-muted", text: running ? "…" : lt("lab.serial.empty") }));
  for (const line of ui.serial.slice(-30)) s.append(h("div", { text: line }));
  s.scrollTop = s.scrollHeight;
}

const LANE_COLORS = ["#FF5A6E", "#F2C230", "#22C07A", "#3A8DDE"];

function drawTimeline() {
  const cv = document.getElementById("timeline") as HTMLCanvasElement | null;
  if (!cv) return;
  const w = cv.clientWidth, hgt = cv.clientHeight;
  if (!w || !hgt) return;
  if (cv.width !== w * 2) { cv.width = w * 2; cv.height = hgt * 2; }
  const g = cv.getContext("2d")!;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, w, hgt);
  const now = running ? chip.time : 0;
  const span = 10, x0 = 40;
  const pins = (PROGRAMS[circuit.program] ?? PROGRAMS.blink).pins;
  const lane = (hgt - 8) / Math.max(pins.length, 1);
  g.font = "11px Consolas, monospace";
  pins.forEach((pin, i) => {
    const top = 4 + i * lane, hi = top + 4, lo = top + lane - 6;
    g.fillStyle = "#9AA8BA";
    g.fillText(`D${pin}`, 4, top + lane / 2 + 4);
    g.strokeStyle = LANE_COLORS[i % LANE_COLORS.length];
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
  const w = solved?.problems.length ?? 0;
  const v = bench?.view;
  s.append(
    h("span", { text: projectTitle() }),
    h("span", { text: lt("lab.status.parts", { n: circuit.parts.length + circuit.links.length }) }),
    h("span", { text: lt("lab.status.view", { view: v ? lt(`lab.view.${v}` as LabKey) : lt("lab.view.free") }) }),
    h("span", { class: "lab-grow" }),
    h("span", { class: running ? "green" : "", text: running ? lt("lab.status.running", { s: chip.time.toFixed(0) }) : lt("lab.status.stopped") }),
    h("span", { class: w ? "amber" : "", text: w ? lt("lab.status.warn", { n: w }) : lt("lab.status.ok") }),
  );
}

// ─── Projects: new, ready, save, open ──────────────────────────────────────────

function newBench() {
  if (running) setRunning(false);
  history.push(clone(circuit));
  project = { kind: "free", name: null };
  dirty = false;
  selected = null;
  setCircuit(emptyCircuit(), false);
  renderLeft();
  bench.setView("home");
}

function openReady(r: ReadyProject) {
  if (running) setRunning(false);
  history.push(clone(circuit));
  project = { kind: "ready", ready: r, step: r.steps.length, fixed: false };
  dirty = false;
  selected = null;
  ui.missionFolded = false;
  setCircuit(circuitAt(r, r.steps.length, false), true);
  renderLeft();
  setTimeout(() => bench.setView("home"), 60);
}

async function refreshSaved() {
  try {
    ui.saved = await Bridge.labList();
  } catch {
    ui.saved = [];
  }
  if (ui.leftTab === "projects") renderLeft();
}

function closeModal() {
  const m = $("#modal");
  if (m) {
    clear(m);
    m.classList.remove("on");
  }
}

function modal(...children: (Node | null)[]) {
  const m = $("#modal");
  clear(m);
  m.classList.add("on");
  const box = h("div", { class: "lab-modal" }, ...children);
  m.append(box);
  m.onclick = (e) => e.target === m && closeModal();
  return box;
}

function saveDialog() {
  const input = h("input", { class: "lab-input", value: project.kind === "free" && project.name ? project.name : projectTitle(), maxlength: 60 });
  const save = async () => {
    const name = input.value.trim();
    if (!name) return;
    try {
      const saved = await Bridge.labSave(name, JSON.stringify({ version: 1, circuit }));
      project = { kind: "free", name: saved };
      dirty = false;
      closeModal();
      toast(`${lt("lab.saved")}: ${saved}`);
      renderTop();
      renderMission();
      void refreshSaved();
    } catch (e) {
      toast(String(e));
    }
  };
  input.addEventListener("keydown", (e) => e.key === "Enter" && void save());
  modal(h("b", { class: "lab-modal-title", text: lt("lab.saveAs") }), input,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: closeModal }), h("button", { class: "lab-chip pink", text: lt("lab.save"), onclick: () => void save() })));
  setTimeout(() => { input.focus(); input.select(); }, 30);
}

async function openSaved(name: string) {
  try {
    const raw = await Bridge.labLoad(name);
    const data = JSON.parse(raw) as { circuit?: Circuit };
    if (!data.circuit) return;
    if (running) setRunning(false);
    history.push(clone(circuit));
    project = { kind: "free", name };
    dirty = false;
    selected = null;
    setCircuit(data.circuit, true);
    renderLeft();
    setTimeout(() => bench.setView("home"), 60);
  } catch (e) {
    toast(String(e));
  }
}

async function deleteSaved(name: string) {
  if (ui.confirmDelete !== name) {
    ui.confirmDelete = name;
    renderLeft();
    return;
  }
  ui.confirmDelete = null;
  try {
    await Bridge.labDelete(name);
  } catch (e) {
    toast(String(e));
  }
  void refreshSaved();
}

function shoppingList() {
  const items = new Map<string, { name: string; qty: number; each: number }>();
  const add = (key: string, name: string, each: number) => {
    const it = items.get(key) ?? { name, qty: 0, each };
    it.qty++;
    items.set(key, it);
  };
  for (const p of circuit.parts) add(`${p.type}${p.color ?? ""}`, label(p.id), PRICES[p.type]);
  for (const l of circuit.links) add(l.type === "resistor" ? `r${l.ohms}` : "wire", label(l.id), PRICES[l.type]);
  const table = h("table", { class: "lab-table" }, h("tr", {}, h("th", { text: "" }), h("th", { text: lt("lab.shop.qty") }), h("th", { text: lt("lab.shop.each") }), h("th", { text: lt("lab.shop.total") })));
  let total = 0;
  for (const it of items.values()) {
    total += it.qty * it.each;
    table.append(h("tr", {}, h("td", { text: it.name }), h("td", { text: String(it.qty) }), h("td", { text: money(it.each) }), h("td", { text: money(it.qty * it.each) })));
  }
  table.append(h("tr", { class: "total" }, h("td", { text: lt("lab.shop.total") }), h("td", { text: "" }), h("td", { text: "" }), h("td", { text: `~$${total.toFixed(2)}` })));
  modal(h("b", { class: "lab-modal-title", text: `${lt("lab.shop.title")} · ${projectTitle()}` }),
    items.size ? table : h("p", { class: "lab-muted", text: lt("lab.shop.empty") }),
    h("p", { class: "lab-muted small", text: lt("lab.price.note") }),
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })));
}

// ─── Start ──────────────────────────────────────────────────────────────────────

let started = false;

async function start() {
  if (started) return;
  started = true;
  markReady();
  try {
    const boot = await Bridge.boot();
    State.settings = { ...DEFAULT_SETTINGS, ...(boot?.settings ?? {}) };
    setLanguage(State.settings.language);
  } catch {
    // Outside Emery (a plain browser): defaults are fine.
  }
  let chosen: string | null = null;
  try { chosen = localStorage.getItem("emery-lab-lang"); } catch { /* fine */ }
  setLabLang(chosen ?? labLangFrom(State.settings.language));
  document.documentElement.lang = labLang();

  skeleton();
  bench = new Bench($("#bench"));
  bench.onView = () => { renderCompass(); renderStatus(); };
  chip = new Uno(parseHex(PROGRAMS.blink.hex));
  chip.onPin = (c) => {
    ui.history.push(c);
    if (ui.history.length > 600) ui.history.splice(0, 200);
    resolve();
  };
  chip.onSerial = (line) => {
    ui.serial.push(line);
    if (ui.serial.length > 200) ui.serial.shift();
    renderSerial();
  };
  chip.onTick = () => drawTimeline();

  bench.canvas.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKey);
  setInterval(() => running && renderStatus(), 1000);

  renderAll();
  openReady(READY[0]);
  void refreshSaved();
}

// The lab window is created hidden when Emery starts. Build the 3D scene only
// when Emery opens it ("lab-open"), so it costs nothing at startup. (A hidden
// WebView2 window still reports itself "visible", so that can't be used.)
// Outside Emery (a plain browser, for testing) there is no event: start now.
if ((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
  void listen("lab-open", () => void start());
  window.addEventListener("focus", () => void start());
} else {
  void start();
  // Test hook for the automated browser checks (never present inside Emery).
  (window as unknown as { __lab: unknown }).__lab = {
    circuit: () => circuit,
    solved: () => solved,
    pinScreen: (part: string, pin: string) => { const p = pinWorld(circuit, { part, pin }); return p ? bench.screen(p) : null; },
    partScreen: (id: string) => { const p = partOf(id); return p ? bench.screen(new THREE.Vector3(p.x, (p.type === "led" || p.type === "button" ? (insertion(circuit, p) ? 9 : 0) : 0) + 6, p.z)) : null; },
    ins: (id: string) => { const p = partOf(id); return p ? insertion(circuit, p) : null; },
    resolveNow: () => { resolve(); return solved?.problems; },
    view: (v: View) => bench.setView(v),
    pressed: () => [...pressed],
    pick: (x: number, y: number) => bench.pick({ clientX: x, clientY: y }),
    mode: (pin: number) => chip.mode(pin),
  };
}
