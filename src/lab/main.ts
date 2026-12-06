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

import { LESSONS, PASS, UNITS, codeExercise, setTeacherPin, teacherPin, lessonDone, lessonNumber, nextLesson, quizPassed, readProgress, shuffled, unlocked, writeProgress, type Lang, type LabTestApi, type Lesson, type Question, type T as CT, type TestResult as CourseResult } from "./course";
import { askOwn, ownKey, OwnKeyError, PROVIDERS, removeOwnKey, saveOwnKey, type Provider } from "./ownkey";
import { ME, type Snapshot, addProfile, checkCircuit, cleanName, currentProfile, freshName, moveThumb, pinHash, profiles, projectFile, readAutosave, removeProfile, setCurrentProfile, setThumb, shownName, storedName, thumbs, updateProfile, writeAutosave } from "./memory";
import { Ssd1306 } from "./oled";
import "./lab.css";
import * as THREE from "three";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { markReady } from "../errlog";
import { IS_TAURI, Bridge } from "../core/bridge";
import { forReader } from "../core/level";
import { DEFAULT_SETTINGS, State } from "../core/state";
import { setLanguage } from "../core/i18n";
import { h, clear } from "../views/dom";
import { Bench, type View } from "./bench";
import { labLangFrom, lt, setLabLang, labLang, type LabKey } from "./i18n";
import { BB_HEIGHT, allPins, pluggable, servoLeads, turn, clone, emptyCircuit, footprint, insertion, newId, pinWorld, riders, snap, type Circuit, type Linked, type LinkedType, type PinRef, type Placed, type PlacedType } from "./model";
import { IR_KEYS, KEYPAD_LABELS, KEYPAD_X, KEYPAD_Z, MODULES, keypadKey, moduleDef, moduleStart, necFrame, necOldValue, necWave } from "./modules";
import { Keypads, Max7219s, ShiftRegisters, Steppers, Tm1637s } from "./devices";
import { solve, type Problem, type SensorWorld, type Solved } from "./netlist";
import { perfboardPlan } from "./pcb";
import { CATALOG, CATEGORIES, findItem, type Category, type CatalogItem } from "./catalog";
import { GROUPS as KIT_GROUPS, KITS, KIT_PARTS, kitPart, type Kit } from "./kits";
import { SEMIS, SEMI_GROUPS, semiDef } from "./semis";
import { MOD_GROUPS, SENSOR_GROUPS } from "./sensors";
import { BATTERIES, BUTTON_CAPS, CHIP_GROUPS, LED_EXTRA, LED_SIZES, POTS, POWER_GROUPS, SOUNDS } from "./everyday";
type T3g = { id: string; name: [string, string, string] }[];
const PASSIVE_GROUPS: T3g = [{ id: "res", name: ["Resistors", "Résistances", "Vipinga"] }, { id: "cap", name: ["Capacitors", "Condensateurs", "Kapasita"] }, { id: "other", name: ["Other", "Autres", "Vingine"] }];
const LIGHT_GROUPS: T3g = [{ id: "led5", name: ["LEDs 5 mm", "LED 5 mm", "LED 5 mm"] }, { id: "led3", name: ["LEDs 3 mm", "LED 3 mm", "LED 3 mm"] }, { id: "led10", name: ["LEDs 10 mm", "LED 10 mm", "LED 10 mm"] }, { id: "strip", name: ["LED strips, rings and bars", "Rubans, anneaux et barres LED", "Vipande, pete na baa za LED"] }, { id: "other", name: ["Lights and modules", "Lumières et modules", "Taa na moduli"] }];
const INPUT_GROUPS: T3g = [{ id: "button", name: ["Buttons", "Boutons", "Vitufe"] }, { id: "pot", name: ["Potentiometers and trimmers", "Potentiomètres et ajustables", "Potentiometa"] }, { id: "other", name: ["Keypads, joysticks and more", "Claviers, joysticks et plus", "Vibodi, joystick na zaidi"] }];
import { ALL_DC, MOTOR_GROUPS, SERVOS, dcDef, servoDef, type DcDef } from "./motors";
import { thumbnail } from "./thumbs";
import { Hd44780 } from "./lcd";
import { Bmp280, dhtAnswer } from "./weather";
import { Aht, Bh1750, Bme280, Ina219, Mlx90614, Mpu6050, Sht31, Vl53l0x, makeI2cChip, type I2cChip } from "./i2cchips";
import { CAMS, DRONE_CAMS, TestRoom, type CamMode, type RoomMode } from "./room";
import { placePlan, type Placement, type Plan } from "./placer";
import { checkStep, stepInstructions, stepPicture } from "./guide";
import { BuildGuide } from "./buildguide";
import { answer, classInfo, join as joinClass, joinCode, leave as leaveClass, member as classMember, quiz, startSync, work, type Member, type QuizAnswer } from "./classlink";
import qrcode from "qrcode-generator";
import type { ClassQuiz, ClassView } from "../core/bridge";
import { drawSchematic, netsCsv } from "./schematic";
import { PROGRAMS, READY, circuitAt, kit, programOf, type ReadyProject } from "./projects";
import { runTests, type TestResult } from "./tests";
import { Uno, parseHex, type PinChange } from "./sim";

// ─── State ──────────────────────────────────────────────────────────────────────

type Project = { kind: "ready"; ready: ReadyProject; step: number; fixed: boolean; diy?: boolean } | { kind: "free"; name: string | null };
type Mode =
  | { kind: "pick" }
  | { kind: "place"; ghost: Placed }
  | { kind: "link"; type: LinkedType; start: PinRef | null; ohms?: number }
  | { kind: "meter" }
  | { kind: "hand" }
  | { kind: "note" };
type Tab = "build" | "lab" | "view" | "project";
type MeterMode = "V" | "mA" | "ohm" | "beep";

let circuit: Circuit = emptyCircuit();
let project: Project = { kind: "free", name: null };
let history: Circuit[] = [];
let future: Circuit[] = [];
let dirty = false;
let mode: Mode = { kind: "pick" };
let selected: string | null = null;
let solved: Solved | null = null;
const pressed = new Set<string>();
let running = false;
let wireColor: string | null = null;

/**
 * The phone layout (panels slide over the bench, a bar at the bottom): a narrow
 * screen, a phone turned sideways (short), or a tablet held upright, where three
 * columns would leave the bench a thin strip. Same test as lab.css.
 */
/** Always the newest Windows installer: the release workflow publishes it under this fixed name. */
const PC_APP_URL = "https://github.com/ludomaeciel-create/emery/releases/latest/download/Emery-Windows-setup.exe";
const PHONE_Q = "(max-width: 760px), (max-height: 500px), (orientation: portrait) and (max-width: 1100px)";
/** A sideways phone has little height: the tool row folds away and opens when a tab is tapped. */
const SIDEWAYS = matchMedia("(max-height: 500px) and (min-width: 561px)");

const ui = {
  codeOpen: false,
  leftTab: "parts" as "parts" | "projects" | "course",
  partsQuery: "",
  partsCat: "all" as "all" | "recent" | Category,
  /** The Robots shelf shows one kit, or all ("" ). */
  partsKit: "",
  /** The Legged robots and Drones shelves show one group of parts, or all. */
  partsGroup: {} as Record<string, string>,
  missionFolded: false,
  /** The step picture and its "take this, put it there" list. */
  guideOpen: false,
  /** What the last "Check my work" said, for the step it checked. */
  guideCheck: null as null | { step: number; ok: boolean; issues: string[] },
  compassFolded: window.matchMedia(PHONE_Q).matches,
  hintOpen: false,
  serial: [] as string[],
  history: [] as PinChange[],
  saved: [] as { name: string; saved_at: number }[],
  confirmDelete: null as string | null,
  tab: "build" as Tab,
  meter: { mode: "V" as MeterMode, red: null as PinRef | null, black: null as PinRef | null, part: null as string | null },
  xray: false,
  wireframe: false,
  shadows: true,
  mat: "#1F2B3D" as string | null,
  scopePins: null as number[] | null,
  tests: null as TestResult[] | null,
  testing: false,
};

let bench: Bench;
let chip: Uno;
let loadedProgram = "";


// ─── The Hand tool and what the sensors feel ───────────────────────────────────

const hand = {
  kind: "hand" as "hand" | "light",
  height: 40,
  /** 1 = life size. */
  size: 0.5,
  x: 0,
  z: 0,
  /** Bench height under the hand (a breadboard top is 9 mm up). */
  floor: 0,
  over: false,
  /** A lamp put down on the bench; it keeps shining. */
  lamp: null as null | { x: number; z: number; height: number; size: number; floor: number },
  lastMove: 0,
  clapAt: 0,
};

try {
  const saved = Number(localStorage.getItem("emery-lab-hand-size"));
  if (saved >= 25 && saved <= 120) hand.size = saved / 100;
} catch {
  // Storage blocked: keep the default size.
}

/** Where a sensor's sensing element is (the LDR disc, the PIR dome, the microphone). */
function sensorSpot(p: Placed): THREE.Vector3 {
  const local = p.type === "pir" ? 14 : p.type === "mic" ? 21 : 20;
  const a = (p.rot * Math.PI) / 2;
  return new THREE.Vector3(p.x + Math.sin(a) * local, 0, p.z + Math.cos(a) * local);
}

/** Distance in mm along a ray to the nearest box on the bench (or the hand), or Infinity. */
function rayHit(ox: number, oz: number, dx: number, dz: number): number {
  let best = Infinity;
  for (const b of circuit.parts) {
    if (b.type !== "block") continue;
    // Quarter turns keep the box square to the axes: a slab test, 20 mm each way.
    let t0 = 0, t1 = Infinity;
    for (const [o, d, c] of [[ox, dx, b.x], [oz, dz, b.z]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (Math.abs(o - c) > 20) t0 = Infinity;
        continue;
      }
      const a = (c - 20 - o) / d, z = (c + 20 - o) / d;
      t0 = Math.max(t0, Math.min(a, z));
      t1 = Math.min(t1, Math.max(a, z));
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  // A hand held low in front works like a wall too.
  if (mode.kind === "hand" && hand.over && hand.kind === "hand" && hand.height < 120) {
    const r = 30 * hand.size, fx = hand.x - ox, fz = hand.z - oz;
    const along = fx * dx + fz * dz, side = Math.abs(fx * dz - fz * dx);
    if (along > 0 && side < r) best = Math.min(best, along - Math.sqrt(r * r - side * side));
  }
  return best;
}

/** What an HC-SR04 at (ox, oz) looking along (dx, dz) hears back, in mm: its beam is about 30° wide. */
function beamHit(ox: number, oz: number, dx: number, dz: number): number {
  let best = Infinity;
  for (const a of [-0.24, -0.12, 0, 0.12, 0.24]) {
    const c = Math.cos(a), s = Math.sin(a);
    best = Math.min(best, rayHit(ox, oz, dx * c - dz * s, dx * s + dz * c));
  }
  return best;
}

/** Where a sonar turret's sensor is and where it looks, from the servo's angle. */
function turretBeam(p: Placed) {
  const th = (((servoAngle.get(p.id) ?? 90) - 90) * Math.PI) / 180;
  const dir = turn(new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th)), p.rot);
  const shaft = turn(new THREE.Vector3(0, 0, -5.5), p.rot);
  return { x: p.x + shaft.x + dir.x * 12, z: p.z + shaft.z + dir.z * 12, dx: dir.x, dz: dir.z };
}

/** How far the ultrasonic sensor sees: a box or the hand in front, else the part's setting. */
function sonarCm(id: string): number {
  const p = partOf(id);
  if (!p) return 100;
  if (p.type === "turret") {
    // In the radar room the turret looks across the room and its things.
    if (room?.isOpen && room.mode === "radar") return Math.max(2, Math.min(400, room.radarMm() / 10));
    const b = turretBeam(p);
    const mm = beamHit(b.x, b.z, b.dx, b.dz);
    return Math.max(2, Math.min(400, mm / 10)); // nothing in range: the longest echo
  }
  // In the test room the sensor rides on the car's nose.
  if (room?.isOpen && room.mode === "car") return Math.max(2, Math.min(400, room.sonarMm() / 10));
  const front = turn(new THREE.Vector3(0, 0, 1), p.rot), eye = turn(new THREE.Vector3(0, 0, 12), p.rot);
  const base = Math.max(2, Math.min(400, p.value ?? 100, beamHit(p.x + eye.x, p.z + eye.z, front.x, front.z) / 10));
  if (mode.kind !== "hand" || !hand.over) return base;
  const a = (p.rot * Math.PI) / 2;
  const fx = Math.sin(a), fz = Math.cos(a);
  const dx = hand.x - p.x, dz = hand.z - p.z;
  const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
  // A 30° cone in front of the two "eyes".
  if (along > 15 && side < along * 0.55 + 20) return Math.max(2, Math.min(base, Math.round(along / 10)));
  return base;
}

/** Radius of the circle of light a lamp makes on the bench. */
const spotRadius = (height: number, size: number) => 12.5 * size + height * 0.34;

function placedLamp() {
  return hand.lamp && { ...hand.lamp, spotR: spotRadius(hand.lamp.height, hand.lamp.size) };
}

/** Chips the code drives with fast pulses (devices.ts): fed every pin change by the simulator. */
const shifts = new ShiftRegisters((pin) => chip.isHigh(pin));
/** A chip's outputs changed: solve the circuit at the next frame (not for every pulse). */
let busDirty = false;
shifts.onLatch = () => (busDirty = true);
const tms = new Tm1637s((pin) => chip.isHigh(pin));
/** What a TM1637 display shows, as the 3D part wants it: brightness, then each digit's segments. */
const tmLevels = (id: string) => {
  const st = tms.state.get(id);
  return st ? [st.on ? (st.brightness + 2) / 9 : 0, ...st.digits] : [0];
};
tms.onShow = (id) => bench.setMod(id, true, tmLevels(id));
const maxes = new Max7219s((pin) => chip.isHigh(pin), (id) => moduleDef(partOf(id)?.kind)?.chips ?? 1);
/** A MAX7219 module for the 3D part: each chip's brightness (0 = dark), then 8 rows per chip. */
const maxLevels = (id: string) => {
  const st = maxes.state.get(id);
  if (!st) return [];
  const n = st.on.length;
  // Display test lights every dot; a sleeping chip is dark; brightness 0–15 → 0.35–1.
  const k = st.on.map((on, c) => (st.test[c] ? 1 : on ? 0.35 + (st.intensity[c] / 15) * 0.65 : 0));
  const rows = st.rows.map((r, i) => (st.test[Math.floor(i / 8)] ? 0xff : (i % 8) < st.scan[Math.floor(i / 8)] ? r : 0));
  return [...k.slice(0, n), ...rows];
};
maxes.onShow = (id) => bench.setMod(id, true, maxLevels(id));
const keypads = new Keypads((pin) => chip.mode(pin), (pin, high) => chip.setInput(pin, high));
/** Which of a keypad's 16 keys are down (row by row). */
const padLevels = (id: string) => Array.from({ length: 16 }, (_, i) => (keypads.down.has(`${id}#${Math.floor(i / 4)}${i % 4}`) ? 1 : 0));
/** Press or release one key of a keypad. */
function padPress(id: string, r: number, c: number, isDown: boolean) {
  keypads.press(id, r, c, isDown);
  bench.setMod(id, true, padLevels(id));
}
const steppers = new Steppers((pin) => chip.isHigh(pin), () => chip.time);
/** A stepper's coils A–D, its shaft angle, and whether it is stuck (shaking). */
const stepLevels = (id: string) => {
  const s = steppers.state.get(id);
  return s ? [...s.coils.map((c) => (c ? 1 : 0)), s.angle, s.stuck ? 1 : 0] : [0, 0, 0, 0, 0, 0];
};
steppers.onMove = (id) => {
  bench.setMod(id, true, stepLevels(id));
  stepperPanel(id);
};
// ─── IR remote: the lab plays the receiver's output, flash by flash ──────────
const ir = {
  /** Receiver part → the Arduino pin its S reaches. */
  pins: new Map<string, number>(),
  /** The key held down: which receiver, which command, when the next repeat goes. */
  held: null as { id: string; command: number; next: number } | null,
  /** Until when (sim seconds) a signal is coming in, per receiver (its light). */
  busy: new Map<string, number>(),
  /** The last key sent, for "This part". */
  last: null as { label: string; command: number } | null,
};
function irConfigure(buses: Solved["buses"]) {
  ir.pins.clear();
  for (const b of buses) if (b.chip === "irrecv" && typeof b.pins.S === "number") ir.pins.set(b.id, b.pins.S as number);
  // Nothing seen: the receiver's output rests HIGH.
  if (running) for (const pin of ir.pins.values()) if (!ir.held) chip.setInput(pin, true);
}
function irSend(id: string, frame: number | null) {
  const pin = ir.pins.get(id);
  if (pin === undefined || !running) return;
  const wave = necWave(frame);
  chip.wave(pin, 0, wave);
  ir.busy.set(id, chip.time + wave.reduce((a, s) => a + s[1], 0) / 1e6);
  bench.setMod(id, true, []);
}
/** A key of the remote goes down (send its code) or up. */
function irPress(id: string, label: string, command: number, down: boolean) {
  if (!down) {
    ir.held = null;
    return;
  }
  ir.last = { label, command };
  ir.held = { id, command, next: chip.time + 0.108 };
  irSend(id, necFrame(0, command));
  irPanel(id);
}
/** Each frame: repeats while a key is held (every 108 ms, like the real remote), and the lights. */
function irFrame() {
  if (!running) return;
  const h = ir.held;
  if (h && chip.time >= h.next && chip.time >= (ir.busy.get(h.id) ?? 0)) {
    irSend(h.id, null);
    h.next += 0.108;
    if (h.next < chip.time) h.next = chip.time + 0.108;
  }
  for (const [id, until] of ir.busy) {
    if (chip.time > until) {
      ir.busy.delete(id);
      bench.setMod(id, false, []);
    }
  }
}
/** The last key's numbers in "This part". */
function irPanel(id: string) {
  const el = document.getElementById(`ir-${id}`);
  if (!el) return;
  clear(el);
  if (!ir.last) {
    el.append(h("span", { class: "lab-muted small", text: lt(running ? "lab.ir.pressKey" : "lab.ir.runFirst") }));
    return;
  }
  const frame = necFrame(0, ir.last.command);
  const stat = (k: string, v: string) => el.append(h("div", {}, h("span", { text: k }), h("b", { class: "lab-mono", text: v })));
  stat(lt("lab.ir.key"), ir.last.label);
  stat("command", `0x${ir.last.command.toString(16).toUpperCase().padStart(2, "0")}`);
  stat("results.value", necOldValue(frame).toString(16).toUpperCase());
  stat("decodedRawData", `0x${frame.toString(16).toUpperCase()}`);
}

/** The key being held with the pointer on the bench. */
let padHeld: { id: string; r: number; c: number } | null = null;

const world: SensorWorld = {
  shift: (id) => shifts.state.get(id) ?? { latch: 0, stage: 0 },
  light(id) {
    const p = partOf(id);
    if (!p) return 0.6;
    const at = sensorSpot(p);
    const lamp = hand.lamp;
    if (lamp && Math.hypot(at.x - lamp.x, at.z - lamp.z) < spotRadius(lamp.height, lamp.size)) return 1;
    const room = Math.max(0, Math.min(1, p.type === "ldr" ? p.value ?? 0.6 : 0.6)); // the room's light, set in the part box
    if (mode.kind !== "hand" || !hand.over) return room;
    const d = Math.hypot(at.x - hand.x, at.z - hand.z);
    if (hand.kind === "light") return d < spotRadius(hand.height, hand.size) ? 1 : room;
    if (d >= 50 * hand.size) return room;
    // The hand's shadow: the closer the hand, the darker (none above 130 mm).
    const shade = Math.max(0, Math.min(1, (130 - hand.height) / 100));
    return room * (1 - 0.92 * shade);
  },
  motion(id) {
    const p = partOf(id);
    if (!p || mode.kind !== "hand" || !hand.over) return false;
    const d = Math.hypot(sensorSpot(p).x - hand.x, sensorSpot(p).z - hand.z);
    return d < 160 && performance.now() - hand.lastMove < 900;
  },
  loud() {
    return performance.now() - hand.clapAt < 250;
  },
  // A hand held right over a temperature sensor warms it by about 8 °C.
  heat(id) {
    const p = partOf(id);
    if (!p || mode.kind !== "hand" || hand.kind !== "hand" || !hand.over) return 0;
    return Math.hypot(p.x - hand.x, p.z - hand.z) < 25 * Math.max(hand.size, 0.5) && hand.height < 70 ? 8 : 0;
  },
};

function clap() {
  hand.clapAt = performance.now();
  bench.clap();
  try {
    const ctx = new AudioContext();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = 0.25;
    src.buffer = buf;
    src.connect(g).connect(ctx.destination);
    src.start();
  } catch {
    // No sound: the sensor still hears it.
  }
  resolve();
  setTimeout(resolve, 300);
}

let motionTimer = 0;
function handMoved() {
  hand.lastMove = performance.now();
  resolve();
  window.clearTimeout(motionTimer);
  motionTimer = window.setTimeout(resolve, 950);
}

function showHand() {
  if (mode.kind !== "hand" || !hand.over) bench.setHand(null);
  else bench.setHand(hand.kind, hand.x, hand.z, hand.height, hand.size, spotRadius(hand.height, hand.size), hand.floor);
}

/** Put the held lamp down where it is: it keeps shining there. */
function putLampDown() {
  hand.lamp = { x: hand.x, z: hand.z, height: hand.height, size: hand.size, floor: hand.floor };
  bench.setLamp(placedLamp());
  toast(lt("lab.hand.lampDown"));
  renderHandBar();
  resolve();
}

function renderHandBar() {
  const el = $("#handbar");
  if (!el) return;
  queueMicrotask(placeBrowser);
  clear(el);
  el.style.display = mode.kind === "hand" ? "" : "none";
  if (mode.kind !== "hand") {
    bench.setHand(null);
    return;
  }
  const hasMic = circuit.parts.some((p) => p.type === "mic");
  const b = (key: LabKey, ic: string, on: boolean, act: (() => void) | null, title = "") =>
    h("button", { class: `lab-tool${on ? " on" : ""}`, disabled: !act, title: title || lt(key), onclick: () => act?.() }, icon(ic), h("span", { text: lt(key) }));
  const slider = h("input", { type: "range", min: "20", max: "160", value: String(hand.height), class: "lab-range" }) as HTMLInputElement;
  const val = h("b", { class: "lab-mono", text: `${hand.height} mm` });
  slider.addEventListener("input", () => {
    hand.height = Number(slider.value);
    val.textContent = `${hand.height} mm`;
    showHand();
    resolve();
  });
  const sizer = h("input", { type: "range", min: "25", max: "120", step: "5", value: String(Math.round(hand.size * 100)), class: "lab-range" }) as HTMLInputElement;
  const sizeVal = h("b", { class: "lab-mono", text: `${Math.round(hand.size * 100)} %` });
  sizer.addEventListener("input", () => {
    hand.size = Number(sizer.value) / 100;
    sizeVal.textContent = `${sizer.value} %`;
    try {
      localStorage.setItem("emery-lab-hand-size", sizer.value);
    } catch {
      // Not remembered: fine.
    }
    showHand();
    resolve();
  });
  el.append(
    b("lab.hand.hand", ICONS.hand, hand.kind === "hand", () => { hand.kind = "hand"; renderHandBar(); showHand(); resolve(); }),
    b("lab.hand.light", ICONS.light, hand.kind === "light", () => { hand.kind = "light"; renderHandBar(); showHand(); resolve(); }),
    b("lab.hand.breathe", ICONS.breathe, false, null, lt("lab.hand.breatheSoon")),
    b("lab.hand.clap", ICONS.clap, false, clap, hasMic ? lt("lab.hand.clapTip") : lt("lab.hand.clapNoMic")),
    h("label", { class: "lab-hand-height" }, h("span", { text: lt("lab.hand.size") }), sizer, sizeVal),
    h("label", { class: "lab-hand-height" }, h("span", { text: lt("lab.hand.height") }), slider, val),
    h("button", { class: "lab-fold small", text: "×", title: lt("lab.tool.pick"), onclick: () => setMode({ kind: "pick" }) }),
    h("p", { class: "lab-hand-help", text: lt(hand.kind === "light" ? "lab.hand.lightHelp" : "lab.hand.help") }),
  );
  if (hand.lamp) el.insertBefore(h("button", { class: "lab-chip", text: lt("lab.hand.pickUp"), onclick: () => { hand.lamp = null; bench.setLamp(null); renderHandBar(); resolve(); } }), el.lastChild!.previousSibling);
}
const WIRE_COLORS = ["#E2464F", "#2B2F35", "#F2C230", "#33C27A", "#3A8DDE", "#F08A24"];
const LED_COLORS = ["#FF3B4E", "#FFC21A", "#22D36F", "#3A8DDE", "#F4F4F4"];
const OHMS = [100, 220, 330, 1000, 4700, 10000];

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ─── Changing the circuit (with undo) ──────────────────────────────────────────

function change(fn: (c: Circuit) => void, animate = false) {
  history.push(clone(circuit));
  if (history.length > 60) history.shift();
  future = [];
  fn(circuit);
  dirty = true;
  refresh(animate);
}

function undo() {
  const prev = history.pop();
  if (!prev) return;
  future.push(clone(circuit));
  circuit = prev;
  dirty = true;
  refresh(false);
}

function redo() {
  const next = future.pop();
  if (!next) return;
  history.push(clone(circuit));
  circuit = next;
  dirty = true;
  refresh(false);
}

function setCircuit(c: Circuit, animate: boolean) {
  circuit = c;
  for (const id of [...burnt]) if (!c.parts.some((p) => p.id === id)) burnt.delete(id);
  ensureProgram();
  refresh(animate);
  // Another project: the Test room must follow it (or close if it has nothing that moves).
  if (room?.isOpen) {
    if (roomKind()) {
      configureRoom();
      room.reset();
      if (!running && circuit.parts.some((p) => p.type === "uno")) setRunning(true);
    } else toggleRoom();
  }
}

function refresh(animate: boolean) {
  for (const id of [...browser.hidden]) if (!partOf(id) && !linkOf(id)) browser.hidden.delete(id);
  bench.setHidden(browser.hidden);
  bench.sync(circuit, animate);
  for (const id of burnt) bench.setBurnt(id, true);
  if (selected && !circuit.parts.some((p) => p.id === selected) && !circuit.links.some((l) => l.id === selected)) selected = null;
  bench.select(selected);
  resolve();
  renderBrowser();
  renderRadar();
  renderTop();
  renderMission();
  renderRoomOffer();
  renderStatus();
  renderRibbon();
  renderNotes();
}

// ─── Circuit + chip ─────────────────────────────────────────────────────────────

function ensureProgram() {
  if (circuit.program === "custom" && !circuit.code) circuit.program = "blink";
  const id = circuit.program === "custom" || PROGRAMS[circuit.program] ? circuit.program : "blink";
  circuit.program = id;
  // The student's own code is keyed by its build, so a new upload reloads the chip.
  const key = id === "custom" ? `custom:${circuit.code?.hex ?? ""}` : id;
  if (loadedProgram !== key) {
    loadedProgram = key;
    chip.load(parseHex(programOf(circuit).hex));
    if (running) {
      ui.history = [];
      ui.serial = [];
    }
    renderCode();
  }
}

function resolve() {
  solved = solve(circuit, running ? chip : null, pressed, world);
  // A relay's contacts follow its coil: when one clicks over, solve once more
  // with its contacts moved (and let it be heard).
  let clicked = false;
  for (const p of circuit.parts) {
    if (p.type !== "mod" || p.kind !== "relay") continue;
    const on = (solved.modules.get(p.id)?.levels[0] ?? 0) > 0.5, key = `${p.id}#on`;
    if (on !== pressed.has(key)) {
      if (on) pressed.add(key);
      else pressed.delete(key);
      clicked = true;
    }
  }
  if (clicked) {
    relayClick();
    solved = solve(circuit, running ? chip : null, pressed, world);
  }
  shifts.configure(solved.buses);
  tms.configure(solved.buses);
  maxes.configure(solved.buses);
  keypads.configure(solved.buses);
  steppers.configure(solved.buses);
  irConfigure(solved.buses);
  busDirty = false;
  if (running) {
    for (const [pin, high] of solved.inputs) chip.setInput(pin, high);
    for (const [ch, v] of solved.analog) chip.setAnalog(ch, v);
  }
  for (const p of circuit.parts) if (p.type === "ldr" || p.type === "pir" || p.type === "mic") bench.setSensor(p.id, solved.activeSensors.has(p.id));
  for (const p of circuit.parts) if (p.type === "led") bench.setLed(p.id, burnt.has(p.id) ? 0 : solved.leds.get(p.id)?.level ?? 0);
  for (const p of circuit.parts) {
    if (p.type !== "mod") continue;
    const m = solved.modules.get(p.id);
    const levels = p.kind === "joystick" ? [p.value ?? 0.5, p.value2 ?? 0.5]
      : p.kind === "tm1637" ? tmLevels(p.id)
      : moduleDef(p.kind)?.chip === "max7219" ? maxLevels(p.id)
      : p.kind === "keypad" ? padLevels(p.id)
      : p.kind === "stepper" || p.kind === "nema17" ? stepLevels(p.id)
      : p.kind === "seg7" ? ["A", "G", "D", "F", "B", "E", "C", "DP"].map((seg) => solved!.leds.get(`${p.id}:${seg}`)?.level ?? 0)
      : m?.levels ?? [];
    bench.setMod(p.id, m?.active ?? false, levels);
  }
  for (const p of circuit.parts) if (p.type === "buzzer" && p.kind !== "piezo") bench.setBuzzer(p.id, solved.buzzers.has(p.id));
  updatePiezos();
  for (const p of circuit.parts) if (p.type === "rgb") bench.setRgb(p.id, ...(["R", "G", "B"].map((ch) => solved!.leds.get(`${p.id}:${ch}`)?.level ?? 0) as [number, number, number]));
  buzzSound(solved.buzzers.size > 0);
  findServoPins();
  screenShown = -1;
  updateScreens();
  for (const p of circuit.parts) if (p.type === "motor") bench.setMotor(p.id, motorRps(p));
  // A TT gear motor: about 3.3 turns a second at 6 V, either way round.
  for (const p of circuit.parts) if (p.type === "gear") { const v = solved.motorVolts.get(p.id) ?? 0; bench.setMotor(p.id, Math.abs(v) < 1 ? 0 : (v / 6) * 3.3); }
  updateRoomWheels();
  updateRoomQuad();
  updateRoomStreet();
  const uno = circuit.parts.some((p) => p.type === "uno");
  bench.setBoardLeds(running && uno, running && uno && chip.isHigh(13));
  renderRight();
  renderStatus();
  renderMeter();
}

/** The relay's click: a short burst of noise. */
function relayClick() {
  try {
    buzzCtx ??= new AudioContext();
    const ctx = buzzCtx, len = Math.floor(ctx.sampleRate * 0.012);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * 0.5;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  } catch {
    /* no sound: fine */
  }
}

// One soft tone while any buzzer sounds (a real active buzzer is about 2.3 kHz).
let buzzCtx: AudioContext | null = null;

// ─── Burning out: too much current for too long, and the part is gone ────────────
/** LEDs that burned out (they stay dark until replaced). */
const burnt = new Set<string>();
/** When each LED started taking too much current. */
const overSince = new Map<string, number>();
/** What burned last, for the card on the right. */
let burnNote: { id: string; mA: number } | null = null;
const BURN_MA = 45; // a 5 mm LED is rated 20 mA, and dies within moments above ~40 mA
/** Above its rating (20 mA) but not by much: it survives a few seconds, then goes. */
const HOT_MA = 21;

function watchBurns() {
  if (!solved) return;
  const now = performance.now();
  for (const p of circuit.parts) {
    if (p.type !== "led" || burnt.has(p.id)) continue;
    const mA = solved.leds.get(p.id)?.mA ?? 0;
    if (mA <= HOT_MA) {
      overSince.delete(p.id);
      continue;
    }
    const t0 = overSince.get(p.id) ?? now;
    overSince.set(p.id, t0);
    if (now - t0 > (mA > BURN_MA ? 1500 : 5000)) burnOut(p.id, mA);
  }
}
// The rails give power even with the code stopped, so keep watching then too.
setInterval(() => {
  if (!running && !document.hidden) watchBurns();
}, 250);

/** A new bench: nothing burnt yet. */
function clearBurns() {
  for (const id of burnt) bench.setBurnt(id, false);
  burnt.clear();
  overSince.clear();
  burnNote = null;
}

function burnOut(id: string, mA: number) {
  burnt.add(id);
  overSince.delete(id);
  bench.setBurnt(id, true);
  bench.setLed(id, 0);
  bench.smoke(id);
  popSound();
  burnNote = { id, mA };
  renderRight();
}

function replacePart(id: string) {
  burnt.delete(id);
  bench.setBurnt(id, false);
  if (burnNote?.id === id) burnNote = null;
  resolve();
  renderRight();
  toast(lt("lab.burn.replaced", { part: label(id) }));
}

/** A small pop: a burst of noise, quickly fading. */
function popSound() {
  try {
    buzzCtx ??= new AudioContext();
    const ctx = buzzCtx, len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.12));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.25;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  } catch {
    /* no sound */
  }
}
let buzzOsc: OscillatorNode | null = null;
function buzzSound(on: boolean) {
  if (on === !!buzzOsc) return;
  try {
    if (on) {
      buzzCtx ??= new AudioContext();
      const g = buzzCtx.createGain();
      g.gain.value = 0.025;
      buzzOsc = buzzCtx.createOscillator();
      buzzOsc.type = "square";
      buzzOsc.frequency.value = 2300;
      buzzOsc.connect(g).connect(buzzCtx.destination);
      buzzOsc.start();
    } else {
      buzzOsc?.stop();
      buzzOsc = null;
    }
  } catch {
    buzzOsc = null;
  }
}

// A passive buzzer plays whatever square wave its pin sends (tone()): the
// frequency is measured on the chip's pin, so a wrong note in the code sounds wrong.
const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
function noteName(hz: number) {
  const m = Math.round(69 + 12 * Math.log2(hz / 440));
  return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}
let toneOsc: OscillatorNode | null = null;
let toneGain: GainNode | null = null;
let toneNow = 0;
function toneSound(hz: number) {
  if (Math.abs(hz - toneNow) < 0.5) return;
  toneNow = hz;
  try {
    if (!toneOsc) {
      if (!hz) return;
      buzzCtx ??= new AudioContext();
      toneGain = buzzCtx.createGain();
      toneGain.gain.value = 0;
      toneOsc = buzzCtx.createOscillator();
      toneOsc.type = "square";
      toneOsc.connect(toneGain).connect(buzzCtx.destination);
      toneOsc.start();
    }
    const t = buzzCtx!.currentTime;
    if (hz) toneOsc.frequency.setValueAtTime(hz, t);
    toneGain!.gain.setTargetAtTime(hz ? 0.03 : 0, t, 0.004);
  } catch {
    toneOsc = null;
  }
}
function updatePiezos() {
  let hz = 0;
  for (const p of circuit.parts) {
    if (p.type !== "buzzer" || p.kind !== "piezo") continue;
    const pin = solved?.piezos.get(p.id);
    const f = running && pin != null ? chip.freq(pin) : 0;
    const audible = f >= 20 && f <= 20_000;
    bench.setBuzzer(p.id, audible);
    if (audible && !hz) hz = f;
    if (selected === p.id) {
      const el = document.getElementById("piezo-note");
      if (el) el.textContent = audible ? `${Math.round(f)} Hz · ${noteName(f)}` : lt("lab.piezo.quiet");
    }
  }
  toneSound(hz);
}

// PWM pins don't report every switch (hundreds a second); re-solve when the
// duty changes noticeably, or when the pin stops pulsing (back to plain HIGH/LOW).
const lastDuty = new Map<number, number>();
let pwmSolvedAt = -1;
function pwmWatch(pin: number) {
  const d = chip.duty(pin);
  if (d === null) return;
  if (Math.abs((lastDuty.get(pin) ?? -1) - d) < 0.02) return;
  lastDuty.set(pin, d);
  // At most every 20 ms of chip time: smooth to the eye, light on the CPU.
  if (chip.time - pwmSolvedAt < 0.02) return;
  pwmSolvedAt = chip.time;
  resolve();
}
function pwmEnded() {
  for (const pin of [...lastDuty.keys()])
    if (!chip.isPulsing(pin)) {
      lastDuty.delete(pin);
      resolve();
    }
}

// The screen controller each wired screen shows (one per I2C address 0x27).
let screenCtl = new Hd44780();
let screenShown = -1;

// Weather sensors: what the air around each one is like (set in its part box).
const bmpChips = new Map<string, Bmp280>();
/** The room's temperature for a sensor: its own setting, warmed by a hand held on it. */
function airTemp(p: Placed) {
  const dht = circuit.parts.find((q) => q.type === "dht");
  const base = p.type === "dht" ? p.value ?? 25 : dht?.value ?? 25;
  return base + (world.heat?.(p.id) ?? 0);
}
// ─── OLED screens (SSD1306 on I2C, address 0x3C) ─────────────────────────────
const oleds = new Map<string, Ssd1306>();
const oledShown = new Map<string, number>();
/** Which screens are wired right (powered, SDA on A4, SCL on A5). */
function oledsOk() {
  const ok: string[] = [];
  for (const b of solved?.buses ?? []) if (b.chip === "oled" && b.pins.SDA === 18 && b.pins.SCL === 19) ok.push(b.id);
  return ok;
}
/** Each frame: repaint a screen whose picture changed. */
function oledFrame() {
  const ok = new Set(oledsOk());
  for (const p of circuit.parts) {
    if (p.kind !== "oled") continue;
    const o = oleds.get(p.id);
    const live = running && ok.has(p.id) && o;
    const v = live ? o.version : -1;
    if (oledShown.get(p.id) === v) continue;
    oledShown.set(p.id, v);
    bench.drawOled(p.id, live ? (x, y) => o.lit(x, y) : null, live ? o.brightness() : 1);
  }
}

function updateSensorsOnBus() {
  chip.i2cSlaves.clear();
  if (!running) return;
  // OLEDs: one chip each (two on the same address would answer together: the first one is heard).
  for (const id of oledsOk()) {
    const o = oleds.get(id) ?? new Ssd1306();
    oleds.set(id, o);
    if (!chip.i2cSlaves.has(0x3c)) chip.i2cSlaves.set(0x3c, o);
  }
  for (const b of solved?.bmps ?? []) {
    const p = partOf(b.id);
    if (!b.ok || !p) continue;
    const chipB = bmpChips.get(b.id) ?? new Bmp280();
    bmpChips.set(b.id, chipB);
    chipB.hPa = p.value ?? 1013;
    chipB.tempC = airTemp(p);
    chip.i2cSlaves.set(0x76, chipB);
  }
  // Sensor and module boards on I2C (sensors.ts): a chip that answers, or just its address.
  for (const b of solved?.i2cMods ?? []) {
    const p = partOf(b.id);
    const def = moduleDef(p?.kind);
    if (!b.ok || !p || !def) continue;
    if (!b.model) {
      chip.i2cDevices.add(b.addr);
      continue;
    }
    let c = i2cChips.get(b.id);
    if (!c) {
      c = makeI2cChip(b.model) ?? undefined;
      if (!c) continue;
      i2cChips.set(b.id, c);
    }
    const s1 = (def.sense?.min ?? 0) + (p.value ?? def.sense?.start ?? 0) * (def.sense?.scale ?? 100);
    const s2 = (def.sense2?.min ?? 0) + (p.value2 ?? def.sense2?.start ?? 0) * (def.sense2?.scale ?? 100);
    if (c instanceof Bh1750) c.lux = s1;
    else if (c instanceof Mpu6050) Object.assign(c, { pitch: s1, roll: s2, tempC: airTemp(p) });
    else if (c instanceof Vl53l0x) c.mm = s1;
    else if (c instanceof Sht31 || c instanceof Aht) Object.assign(c, { tempC: s1, humidity: s2 });
    else if (c instanceof Bme280) Object.assign(c, { tempC: s1, humidity: s2 });
    else if (c instanceof Mlx90614) Object.assign(c, { objectC: s1, ambientC: s2 });
    else if (c instanceof Ina219) {
      const m = solved?.meterReads.get(b.id);
      Object.assign(c, { amps: m?.amps ?? 0, busVolts: m?.at ?? 0 });
    }
    if (!chip.i2cSlaves.has(b.addr)) chip.i2cSlaves.set(b.addr, c);
  }
}
const i2cChips = new Map<string, I2cChip>();

function updateScreens() {
  const ok = solved?.screens.filter((s) => s.ok) ?? [];
  chip.i2cDevices = new Set(ok.length && running ? [0x27] : []);
  updateSensorsOnBus();
  if (screenCtl.version === screenShown) return;
  screenShown = screenCtl.version;
  for (const s of solved?.screens ?? []) {
    if (s.ok && running) bench.setScreen(s.id, screenCtl.lines(), screenCtl.backlight);
    else bench.setScreen(s.id, ["                ", "                "], false);
  }
}

// Which Arduino pin drives each servo's signal wire (worked out on each resolve).
const servoPin = new Map<string, number | null>();
const servoAngle = new Map<string, number>();

function findServoPins() {
  servoPin.clear();
  const uno = circuit.parts.find((p) => p.type === "uno");
  for (const p of circuit.parts) {
    if (p.type !== "servo" && p.type !== "turret" && p.type !== "esc") continue;
    let pin: number | null = null;
    if (uno && solved && !solved.problems.some((q) => q.part === p.id && q.kind !== "servoPower")) {
      const sig = solved.netOf({ part: p.id, pin: servoLeads(p.type).sig });
      for (let i = 0; i < 20 && pin === null; i++) if (solved.netOf({ part: uno.id, pin: i < 14 ? `D${i}` : `A${i - 14}` }) === sig) pin = i;
    }
    servoPin.set(p.id, pin);
  }
}

/** Servo arms follow the pulse length the code sends: 544 µs = 0°, 2400 µs = 180°. */
function updateServos() {
  for (const [id, pin] of servoPin) {
    if (pin === null || !running || partOf(id)?.type === "esc") continue;
    const us = chip.pulseUs(pin);
    if (!us) continue;
    const deg = Math.round(((us - 544) / (2400 - 544)) * 180);
    if (servoAngle.get(id) !== deg) {
      servoAngle.set(id, deg);
      bench.setServo(id, deg);
      if (room?.isOpen && room.mode === "radar" && partOf(id)?.type === "turret") room.setRadarAngle(deg);
      if (selected === id) renderRight();
    }
  }
}

function setRunning(on: boolean) {
  running = on;
  bench.busy = on;
  bench.wake();
  screenCtl = new Hd44780();
  screenShown = -1;
  if (on) {
    ensureProgram();
    chip.reset();
    shifts.reset();
    tms.reset();
    for (const o of oleds.values()) o.reset();
    steppers.reset();
    maxes.reset();
    ui.history = [];
    ui.serial = [];
    radar.pts.clear();
    radar.angle = -1;
    drawRadar();
    renderSerial();
    chip.start();
  } else {
    chip.stop();
    pressed.clear();
    for (const p of circuit.parts) if (p.type === "button") bench.setPressed(p.id, false);
  }
  renderTop();
  renderMission();
  renderRoomOffer();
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

const LED_NAMES: Record<string, LabKey> = { "#FF3B4E": "lab.c.red", "#FFC21A": "lab.c.yellow", "#22D36F": "lab.c.green", "#3A8DDE": "lab.c.blue", "#F4F4F4": "lab.c.white", ...Object.fromEntries(LED_EXTRA.map((l) => [l.color, `lab.c.${l.id}` as LabKey])) };
/** " (3 mm)" for a 3 or 10 mm LED. */
const ledSize = (kind: string | undefined) => { const z = LED_SIZES.find((x) => x.id === kind); return z ? ` (${z.mm} mm)` : ""; };

/** A part's name, for one that may not be on the bench (the target of a guided step). */
function nameIn(c: Circuit) {
  const base = (p: Placed) => {
    if (p.type === "led" && p.color && LED_NAMES[p.color]) return lt("lab.ledNamed", { color: lt(LED_NAMES[p.color]) }) + ledSize(p.kind);
    if (p.type === "battery") return p.kind ? lt(`lab.part.${p.kind}` as LabKey) : lt("lab.part.battery", { v: p.volts ?? 9 });
    return lt(`lab.part.${p.kind ?? p.type}` as LabKey);
  };
  return (id: string) => {
    const p = c.parts.find((q) => q.id === id);
    if (!p) return label(id);
    const name = base(p);
    // Two of the same part: say which one (left / right), or number them.
    const same = c.parts.filter((q) => base(q) === name).sort((a, b) => a.x - b.x);
    if (same.length === 2) return lt("lab.sideNamed", { part: name, side: lt(same[0].id === p.id ? "lab.side.left" : "lab.side.right") });
    if (same.length > 2) return `${name} ${same.findIndex((q) => q.id === p.id) + 1}`;
    return name;
  };
}

function label(id: string): string {
  const p = partOf(id);
  if (p?.type === "led" && p.color && LED_NAMES[p.color]) return lt("lab.ledNamed", { color: lt(LED_NAMES[p.color]) }) + ledSize(p.kind);
  if (p?.type === "battery") return p.kind ? lt(`lab.part.${p.kind}` as LabKey) : lt("lab.part.battery", { v: p.volts ?? 9 });
  if (p) return lt(`lab.part.${p.kind ?? p.type}` as LabKey);
  const l = linkOf(id);
  if (l) return l.type === "resistor" ? `${lt("lab.part.resistor")} ${ohms(l.ohms ?? 220)}` : lt("lab.part.wire");
  return id;
}

function ohms(v: number) {
  return v >= 1e6 ? `${v / 1e6} MΩ` : v >= 1000 ? `${v / 1000} kΩ` : `${v} Ω`;
}

function pinLabel(ref: PinRef): string {
  return ref.pin === "-" ? "−" : ref.pin;
}

/** A pin or hole said plainly: "5V", "Pin 13", "+ rail", "Hole c10". */
function friendlyPin(ref: PinRef): string {
  const part = partOf(ref.part);
  const pin = ref.pin;
  if (part?.type === "breadboard") {
    if (/^[tb]p\d+$/.test(pin)) return lt("lab.pin.plusRail");
    if (/^[tb]n\d+$/.test(pin)) return lt("lab.pin.minusRail");
    const m = /^([a-j])(\d+)$/.exec(pin);
    if (m) return lt("lab.pin.hole", { hole: pin, col: m[2] });
  }
  if (part?.type === "uno") {
    const d = /^D(\d+)$/.exec(pin);
    if (d) return lt("lab.pin.digital", { n: d[1] });
    const shield = /^([GV])(A?)(\d+)$/.exec(pin);
    if (shield) return `${shield[2] ? `A${shield[3]}` : lt("lab.pin.digital", { n: shield[3] })} · ${shield[1] === "G" ? "G (−)" : "V (+ 5V)"}`;
    if (/^GND/.test(pin)) return "GND (−)";
    if (pin === "5V") return "5V (+)";
    return pin;
  }
  return `${label(ref.part)} · ${pinLabel(ref)}`;
}

/** The name of the pin under the pointer, next to the pointer (wire tool, meter). */
function pinTag(e: { clientX: number; clientY: number } | null, ref: PinRef | null) {
  let tag = document.getElementById("pin-tag");
  if (!e || !ref) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = h("div", { class: "lab-pin-tag", id: "pin-tag" });
    document.body.append(tag);
  }
  tag.textContent = friendlyPin(ref);
  tag.style.left = `${e.clientX + 16}px`;
  tag.style.top = `${e.clientY + 14}px`;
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
    h("nav", { class: "lab-ribbon", id: "ribbon" }),
    h("div", { class: "lab-body" },
      h("aside", { class: "lab-left", id: "left" }),
      h("button", { class: "lab-rail lab-rail-left", id: "left-rail", onclick: () => toggle("left") }),
      h("main", { class: "lab-main" },
        h("section", { class: "lab-bench", id: "bench" },
          h("div", { class: "lab-mission", id: "mission" }),
          h("div", { class: "lab-notes", id: "notes" }),
          h("div", { class: "lab-meter", id: "meter" }),
          h("div", { class: "lab-handbar", id: "handbar" }),
          h("div", { class: "lab-browser", id: "browser" }),
          h("div", { class: "lab-radar", id: "radar", hidden: "" }),
          h("div", { class: "lab-room", id: "room", hidden: "" }),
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
    h("div", { class: "lab-scrim", onclick: () => phonePanel(null) }),
    h("nav", { class: "lab-phonenav", id: "phonenav" }),
    h("div", { class: "lab-modal-back", id: "modal" }),
  );
}

function toggle(side: "left" | "right") {
  if (PHONE.matches) return phonePanel(side);
  document.body.classList.toggle(`fold-${side}`);
}

// ─── Phones: the side panels slide over the bench, a bar at the bottom opens them ───

const PHONE = window.matchMedia(PHONE_Q);
const COARSE = window.matchMedia("(pointer: coarse)");

function phonePanel(side: "left" | "right" | null) {
  const cur = document.body.classList.contains("ph-left") ? "left" : document.body.classList.contains("ph-right") ? "right" : null;
  const next = side === cur ? null : side;
  document.body.classList.toggle("ph-left", next === "left");
  document.body.classList.toggle("ph-right", next === "right");
  renderPhoneNav();
}

function renderPhoneNav() {
  const nav = document.getElementById("phonenav");
  if (!nav) return;
  clear(nav);
  const b = document.body.classList;
  const panel = b.contains("ph-left") ? "left" : b.contains("ph-right") ? "right" : null;
  const item = (on: boolean, d: string, text: string, onclick: () => void, dot = false) =>
    h("button", { class: `lab-ph-btn${on ? " on" : ""}`, onclick }, icon(d, 20), h("span", { text }), dot ? h("i", { class: "lab-ph-dot" }) : null);
  nav.append(
    item(panel === "left", `<rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="10" y="2.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="2.5" y="10" width="5.5" height="5.5" rx="1.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M12.75 10.5v4.5M10.5 12.75h4.5" stroke="currentColor" stroke-width="1.5"/>`, lt("lab.ph.parts"), () => phonePanel("left")),
    item(!panel && !ui.codeOpen, `<path d="M2 12.5h14M3.5 12.5V8.5h11v4M5 15.5h8" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`, lt("lab.ph.bench"), () => { phonePanel(null); if (ui.codeOpen) { ui.codeOpen = false; renderCode(); } renderPhoneNav(); }),
    item(panel === "right", `<circle cx="9" cy="9" r="6.5" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M9 8v4.5M9 5.5v0.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`, lt("lab.ph.part"), () => phonePanel("right"), !!selected && panel !== "right"),
    item(!panel && ui.codeOpen, `<path d="M6 5L2 9l4 4M12 5l4 4-4 4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, lt("lab.ph.code"), () => { phonePanel(null); ui.codeOpen = !ui.codeOpen; renderCode(); renderPhoneNav(); }),
  );
}
PHONE.addEventListener("change", () => phonePanel(null));
window.addEventListener("resize", () => requestAnimationFrame(placeBrowser));
// Speed meter for checking a phone: open the lab with ?speed in the address.
// Shows frames per second and the sharpness in use, in the corner.
if (new URLSearchParams(location.search).has("speed")) {
  const box = h("div", { class: "lab-speed" });
  document.body.append(box);
  let n = 0, t0 = performance.now();
  const tick = (now: number) => {
    n++;
    if (now - t0 >= 1000) {
      const fps = Math.round((n * 1000) / (now - t0));
      const canvas = [...document.querySelectorAll<HTMLCanvasElement>("canvas")].find((c) => c.clientWidth > 200 && c.offsetParent);
      const sharp = canvas ? (canvas.width / canvas.clientWidth).toFixed(2) : "–";
      const chipPct = running && chip ? Math.round(chip.realtime * 100) : null;
      box.textContent = `${fps} fps · sharp ${sharp}/${(window.devicePixelRatio || 1).toFixed(2)}` + (chipPct === null ? "" : ` · chip ${chipPct}%`);
      box.classList.toggle("bad", fps < 25 || (chipPct !== null && chipPct < 80));
      n = 0;
      t0 = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
document.addEventListener("fullscreenchange", () => {
  for (const b of document.querySelectorAll<HTMLElement>(".lab-full")) b.textContent = `⛶ ${lt(document.fullscreenElement ? "lab.fullExit" : "lab.full")}`;
});
SIDEWAYS.addEventListener("change", () => { document.body.classList.remove("rb-open"); renderRibbon(); });

// ─── "Install the app" on phones and tablets ───────────────────────────────────
// The website installs like an app (its own icon, full screen, offline). Android's
// Chrome offers a one-tap install; iPhones only allow it by hand from Safari's
// Share button, so there it explains the two taps. Never shown inside the PC app,
// on computers, or once installed.

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let installPrompt: InstallPrompt | null = null;
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const INSTALL_NUDGE_KEY = "emery.lab.installNudge";

function installed(): boolean {
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** A phone or tablet browser where the lab isn't installed yet. */
function canInstall(): boolean {
  return !IS_TAURI && !installed() && matchMedia("(pointer: coarse)").matches;
}

async function installApp() {
  document.querySelector(".lab-install")?.remove();
  if (installPrompt) {
    const p = installPrompt;
    installPrompt = null;
    await p.prompt();
    const { outcome } = await p.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    if (outcome === "dismissed") localStorage.setItem(INSTALL_NUDGE_KEY, String(Date.now()));
    return;
  }
  // No one-tap install here: say how to do it by hand.
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.install.title") }),
    h("p", { text: lt("lab.install.why") }),
    h("p", { class: "lab-install-how", text: lt(IOS ? "lab.install.ios" : "lab.install.other") }),
    h("div", { class: "lab-row" }, h("button", { class: "lab-btn", text: lt("lab.ok"), onclick: closeModal })),
  );
}

/** Once in a while on a phone, after a minute of use: a small bar offering it. */
function installNudge() {
  if (!canInstall() || document.querySelector(".lab-install")) return;
  const last = Number(localStorage.getItem(INSTALL_NUDGE_KEY) || 0);
  if (Date.now() - last < 14 * 86_400_000) return;
  // Android shows the bar only when Chrome can really install; iPhones always can, by hand.
  if (!installPrompt && !IOS) return;
  const later = () => { localStorage.setItem(INSTALL_NUDGE_KEY, String(Date.now())); bar.remove(); };
  const bar = h("div", { class: "lab-install", role: "status" },
    h("span", { text: lt("lab.install.nudge") }),
    h("button", { class: "lab-btn lab-install-go", text: lt("lab.install.go"), onclick: () => { localStorage.setItem(INSTALL_NUDGE_KEY, String(Date.now())); void installApp(); } }),
    h("button", { class: "lab-btn", text: lt("lab.install.later"), onclick: later }));
  document.body.append(bar);
}

if (!IS_TAURI) {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e as InstallPrompt;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    document.querySelector(".lab-install")?.remove();
    toast(lt("lab.install.done"));
  });
  window.setTimeout(installNudge, 60_000);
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
  renderRibbon();
  renderCompass();
  renderHelp();
  renderRight();
  renderCode();
  renderStatus();
  renderMeter();
  renderHandBar();
  renderBrowser();
  renderRadar();
  renderPhoneNav();
}

// ─── Top bar ────────────────────────────────────────────────────────────────────

function projectTitle(): string {
  if (project.kind === "ready") return project.ready.texts?.title ?? lt(`lab.p.${project.ready.id}.title` as LabKey);
  return project.name ?? lt("lab.untitled");
}

function renderTop() {
  const top = $("#top");
  if (!top) return;
  clear(top);
  top.append(
    h("div", { class: "lab-brand" }, octopus(28), h("b", { text: lt("lab.title") })),
    h("button", { class: "lab-filebtn", id: "filebtn", "aria-haspopup": "menu", onclick: (e: Event) => { e.stopPropagation(); toggleFileMenu(); } },
      h("span", { text: lt("lab.file") }), icon(`<path d="M5 7l4 4 4-4" stroke="currentColor" stroke-width="1.6" fill="none"/>`, 12)),
    h("div", { class: "lab-proj" }, h("b", { text: projectTitle() }), h("span", { class: dirty ? "unsaved" : "", text: `· ${dirty && project.kind === "free" ? lt("lab.unsaved") : project.kind === "free" && project.name ? lt("lab.saved") : ""}` })),
    h("button", { class: `lab-run${running ? " stop" : ""}`, onclick: () => setRunning(!running) },
      icon(running ? `<rect x="3" y="3" width="12" height="12" rx="1.5" fill="currentColor"/>` : `<path d="M4 2.5l11 6.5-11 6.5z" fill="currentColor"/>`, 14),
      h("span", { text: running ? lt("lab.stop") : lt("lab.run") })),
    h("div", { class: "lab-grow" }),
    h("button", { class: "lab-btn real", onclick: () => buildForReal() },
      icon(`<path d="M3 5h12l-1.4 7H4.4z M6 15.5a1 1 0 1 0 0.01 0M12 15.5a1 1 0 1 0 0.01 0M3 5L2.3 2.5H1" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>`, 16),
      h("span", { text: lt("lab.real.title") })),
    IS_TAURI ? "" : h("a", { class: "lab-btn pc", href: PC_APP_URL, title: lt("lab.pcapp.hint"), text: `⬇ ${lt("lab.pcapp")}` }),
    h("button", { class: "lab-btn", text: lt("lab.save"), onclick: () => saveDialog() }),
    h("button", { class: "lab-btn more", id: "morebtn", title: lt("lab.more.title"), "aria-label": lt("lab.more.title"), "aria-haspopup": "menu", onclick: (e: Event) => { e.stopPropagation(); toggleMoreMenu(); } },
      icon(`<circle cx="4" cy="9" r="1.4" fill="currentColor"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><circle cx="14" cy="9" r="1.4" fill="currentColor"/>`, 18)),
    h("span", { class: "lab-offline" }, h("i"), lt("lab.offline")),
  );
}

// ─── Left: parts and projects ───────────────────────────────────────────────────


function money(v: number) {
  return Number.isInteger(v) ? `~$${v}` : `~$${v.toFixed(2)}`;
}

function renderLeft() {
  const left = $("#left");
  clear(left);
  const tab = (id: typeof ui.leftTab, text: string) =>
    h("button", { class: `lab-tab${ui.leftTab === id ? " on" : ""}`, text, onclick: () => { ui.leftTab = id; if (id === "projects") void refreshSaved(); renderLeft(); } });
  left.append(h("div", { class: "lab-tabs" }, tab("parts", lt("lab.tab.parts")), tab("projects", lt("lab.tab.projects")), tab("course", lt("lab.tab.course")),
    h("span", { class: "lab-grow" }), h("button", { class: "lab-fold", text: "‹", title: lt("lab.fold"), onclick: () => toggle("left") })));

  if (ui.leftTab === "parts") {
    renderShelf(left);
    return;
  }
  if (ui.leftTab === "course") {
    const list = h("div", { class: "lab-list" });
    renderCourse(list);
    left.append(list);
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
  list.append(h("div", { class: "lab-row" },
    h("button", { class: "lab-chip", text: `+ ${lt("lab.emptyBench")}`, onclick: () => newBench() }),
    h("button", { class: "lab-chip pink", text: lt("lab.mem.all"), onclick: () => showProjectsPage() })));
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

// ─── The parts shelf: search, categories, real pictures ────────────────────────

function itemName(it: CatalogItem): string {
  if (it.type === "led" && it.color && LED_NAMES[it.color]) return lt("lab.ledNamed", { color: lt(LED_NAMES[it.color]) }) + ledSize(it.kind);
  if (it.type === "resistor") return `${lt("lab.part.resistor")} ${ohms(it.ohms ?? 220)}`;
  if (it.type === "battery") return it.kind ? lt(`lab.part.${it.kind}` as LabKey) : lt("lab.part.battery", { v: it.volts ?? 9 });
  return lt(`lab.part.${it.kind ?? it.type}` as LabKey);
}

function recentIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem("emery-lab-recent") ?? "[]") as string[];
  } catch {
    return [];
  }
}

function rememberRecent(id: string) {
  const list = [id, ...recentIds().filter((x) => x !== id)].slice(0, 8);
  try { localStorage.setItem("emery-lab-recent", JSON.stringify(list)); } catch { /* fine */ }
}

/** Search across every language's name plus the item's tags; all words must match. */
function matches(it: CatalogItem, q: string): boolean {
  if (!q) return true;
  // The shelf's name counts too ("sensor" finds every sensor), except the shared resistor-and-capacitor shelf.
  const hay = `${itemName(it)} ${it.cat === "passive" ? "" : lt(`lab.cat.${it.cat}` as LabKey)} ${it.tags}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

let thumbQueue: (() => void)[] = [];
// Shelf pictures: drawn when their card comes into view, a few per frame, so
// opening a shelf of 2000 parts stays instant and only what you see is drawn.
let thumbPumping = false;
const pumpThumbs = () => {
  const t0 = performance.now();
  while (thumbQueue.length && performance.now() - t0 < 24) thumbQueue.shift()!();
  thumbPumping = thumbQueue.length > 0;
  if (thumbPumping) requestAnimationFrame(pumpThumbs);
};
const thumbSeen = new IntersectionObserver((seen) => {
  for (const e of seen) {
    if (!e.isIntersecting) continue;
    thumbSeen.unobserve(e.target);
    const draw = (e.target as HTMLImageElement & { draw?: () => void }).draw;
    if (draw) thumbQueue.push(draw);
  }
  if (thumbQueue.length && !thumbPumping) (thumbPumping = true), requestAnimationFrame(pumpThumbs);
}, { rootMargin: "300px" });

function langIndex(): 0 | 1 | 2 {
  const l = labLang();
  return l === "fr" ? 1 : l === "sw" ? 2 : 0;
}

/** Every part on a legged-robot or drone shelf: its own parts and the simulated ones it uses. */
function shelfOf(kit: Kit) {
  return CATALOG.filter((i) => i.kit === kit || i.also?.includes(kit));
}

/** Shelves with a "type" menu: what's on them and how they are sorted. */
const shelfCache = new Map<string, { every: LabKey; groups: { id: string; name: [string, string, string] }[]; items: CatalogItem[]; of?: (i: CatalogItem) => string | undefined } | null>();
/** A board whose wiring is checked but whose readings are not simulated yet. */
function wiringOnly(it: CatalogItem) {
  const d = it.type === "mod" ? moduleDef(it.kind) : undefined;
  return !!d && (!!d.wiringOnly || (!!d.i2c && !d.i2c.model));
}

function shelfGroup(cat: string, i: CatalogItem) {
  const s = groupedShelf(cat);
  return s?.of ? s.of(i) : i.group;
}

/** How fast a DC motor kind turns with these volts: nothing below ~15 % (it cannot start). */
function motorSpin(md: DcDef, v: number) {
  return v < md.v * 0.15 ? 0 : (md.rpm * v) / md.v;
}

/** Turns a second to draw: true for slow gear motors, capped for fast ones (they blur). */
function motorRps(p: Placed) {
  const md = dcDef(p.kind);
  if (!md) return Math.max(0, ((solved?.motors.get(p.id) ?? 0) - 40) / 12);
  const v = Math.abs(solved?.motorVolts.get(p.id) ?? 0);
  // Solenoids and actuators move once they get about 60 % of their volts.
  if (md.group === "sol" || md.group === "linear") return v >= md.v * 0.6 ? 1 : 0;
  return Math.min(14, motorSpin(md, v) / 60);
}

function groupedShelf(cat: string) {
  if (!shelfCache.has(cat)) {
    shelfCache.set(cat,
      cat === "legged" ? { every: "lab.kit.every.legs", groups: KIT_GROUPS.legs, items: shelfOf("legs") }
      : cat === "drones" ? { every: "lab.kit.every.drone", groups: KIT_GROUPS.drone, items: shelfOf("drone") }
      : cat === "semis" ? { every: "lab.kit.every.semis", groups: SEMI_GROUPS, items: CATALOG.filter((i) => i.cat === "semis" || i.id === "npn") }
      : cat === "motors" ? { every: "lab.kit.every.motors", groups: MOTOR_GROUPS, items: CATALOG.filter((i) => i.cat === "motors"), of: (i: CatalogItem) => i.mgroup }
      : cat === "sensors" ? { every: "lab.kit.every.sensors", groups: SENSOR_GROUPS, items: CATALOG.filter((i) => i.cat === "sensors"), of: (i: CatalogItem) => i.sgroup }
      : cat === "modules" ? { every: "lab.kit.every.modules", groups: MOD_GROUPS, items: CATALOG.filter((i) => i.cat === "modules"), of: (i: CatalogItem) => i.sgroup }
      : cat === "power" ? { every: "lab.kit.every.power", groups: POWER_GROUPS, items: CATALOG.filter((i) => i.cat === "power"), of: (i: CatalogItem) => i.sgroup }
      : cat === "chips" ? { every: "lab.kit.every.chips", groups: CHIP_GROUPS, items: CATALOG.filter((i) => i.cat === "chips"), of: (i: CatalogItem) => i.sgroup }
      : cat === "passive" ? { every: "lab.kit.every.passive", groups: PASSIVE_GROUPS, items: CATALOG.filter((i) => i.cat === "passive"), of: (i: CatalogItem) => i.sgroup }
      : cat === "lights" ? { every: "lab.kit.every.lights", groups: LIGHT_GROUPS, items: CATALOG.filter((i) => i.cat === "lights"), of: (i: CatalogItem) => i.sgroup }
      : cat === "inputs" ? { every: "lab.kit.every.inputs", groups: INPUT_GROUPS, items: CATALOG.filter((i) => i.cat === "inputs"), of: (i: CatalogItem) => i.sgroup }
      : null);
  }
  return shelfCache.get(cat) ?? null;
}

function renderShelf(left: HTMLElement) {
  const hasUno = circuit.parts.some((p) => p.type === "uno");
  const search = h("input", { class: "lab-input lab-shelf-search", type: "search", placeholder: lt("lab.shelf.search"), value: ui.partsQuery, "aria-label": lt("lab.shelf.search") }) as HTMLInputElement;
  const chips = h("div", { class: "lab-shelf-cats" });
  const grid = h("div", { class: "lab-cards" });
  const count = h("div", { class: "lab-shelf-count" });
  const kitPick = h("div", { class: "lab-shelf-kitpick" });
  const recent = recentIds();
  const fill = () => {
    clear(chips);
    clear(grid);
    thumbQueue = [];
    thumbSeen.disconnect(); // the old cards are gone
    const q = ui.partsQuery.trim();
    const pool = (cat: typeof ui.partsCat) => cat === "all" ? CATALOG.filter((i) => i.type !== "kit") : cat === "recent" ? recent.map(findItem).filter((x): x is CatalogItem => !!x) : cat === "robots" ? CATALOG.filter((i) => i.kit && i.kit !== "legs" && i.kit !== "drone" && (!ui.partsKit || i.kit === ui.partsKit)) : groupedShelf(cat) ? groupedShelf(cat)!.items.filter((i) => !ui.partsGroup[cat] || shelfGroup(cat, i) === ui.partsGroup[cat]) : CATALOG.filter((i) => i.cat === cat);
    const chip = (cat: typeof ui.partsCat, text: string) => {
      const n = pool(cat).filter((i) => matches(i, q)).length;
      if (cat === "recent" && !recent.length) return;
      chips.append(h("button", { class: `lab-shelf-cat${ui.partsCat === cat ? " on" : ""}`, onclick: () => { ui.partsCat = cat; fill(); } }, h("span", { text }), h("i", { text: String(n) })));
    };
    chip("all", lt("lab.cat.all"));
    chip("recent", lt("lab.cat.recent"));
    for (const c of CATEGORIES) chip(c, lt(`lab.cat.${c}` as LabKey));
    // The Robots shelf: one kit at a time, or all of them.
    kitPick.replaceChildren();
    if (ui.partsCat === "robots") {
      const sel = h("select", { class: "lab-select lab-shelf-kit", "aria-label": lt("lab.kit.all") }) as HTMLSelectElement;
      const n = (k: string) => CATALOG.filter((i) => i.kit === k && matches(i, q)).length;
      sel.append(h("option", { value: "", text: lt("lab.kit.all") }), ...KITS.map((k) => h("option", { value: k.id, text: `${k.id === "car" ? lt("lab.kit.car") : k.name} (${n(k.id)})` })));
      sel.value = ui.partsKit;
      sel.addEventListener("change", () => { ui.partsKit = sel.value; fill(); });
      kitPick.append(sel);
    } else if (groupedShelf(ui.partsCat)) {
      const cat = ui.partsCat, shelf = groupedShelf(cat)!;
      const sel = h("select", { class: "lab-select lab-shelf-kit", "aria-label": lt(shelf.every) }) as HTMLSelectElement;
      const n = (g: string) => shelf.items.filter((i) => shelfGroup(cat, i) === g && matches(i, q)).length;
      sel.append(h("option", { value: "", text: lt(shelf.every) }), ...shelf.groups.map((g) => h("option", { value: g.id, text: `${g.name[langIndex()]} (${n(g.id)})` })));
      sel.value = ui.partsGroup[cat] ?? "";
      sel.addEventListener("change", () => { ui.partsGroup[cat] = sel.value; fill(); });
      kitPick.append(sel);
    }
    const items = pool(ui.partsCat).filter((i) => matches(i, q));
    // With a search, the closest names come first (exact, then starting with it, then containing every word).
    if (q) {
      const ql = q.toLowerCase(), words = ql.split(/\s+/).filter(Boolean);
      const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const starts = words.map((w) => new RegExp(`(^|[^\\p{L}\\d])${esc(w)}`, "u"));
      // Exact name, name starting with it, every word in the name, every word starting a tag, anything else.
      const rank = (i: CatalogItem) => {
        const n = itemName(i).toLowerCase();
        if (n === ql) return 0;
        if (n.startsWith(ql)) return 1;
        if (words.every((w) => n.includes(w))) return 2;
        const hay = `${n} ${i.tags}`.toLowerCase();
        return starts.every((re) => re.test(hay)) ? 3 : 4;
      };
      const r = new Map(items.map((i) => [i, rank(i)]));
      items.sort((x, y) => r.get(x)! - r.get(y)!);
    }
    count.textContent = lt("lab.shelf.count", { n: items.length });
    if (!items.length) grid.append(h("p", { class: "lab-muted small lab-shelf-none", text: lt("lab.shelf.none") }));
    for (const it of items) {
      const active = (mode.kind === "place" && mode.ghost.type === it.type && (it.type !== "led" || mode.ghost.color === it.color) && mode.ghost.kind === it.kind) || (mode.kind === "link" && mode.type === it.type && (it.type !== "resistor" || mode.ohms === it.ohms));
      const disabled = it.type === "uno" && hasUno;
      const img = h("img", { alt: "", draggable: "false" }) as HTMLImageElement;
      const el = h("button", { class: `lab-card${active ? " on" : ""}`, disabled, title: disabled ? lt("lab.shelf.oneUno") : lt("lab.shelf.place") },
        h("div", { class: "lab-card-art" }, img),
        h("b", { text: itemName(it) }),
        h("span", { class: "lab-card-cat", text: lt(`lab.cat.${it.cat}` as LabKey) }),
        h("div", { class: "lab-card-foot" }, it.type === "kit" ? h("span", { class: "lab-sim model", text: lt("lab.shelf.model") }) : wiringOnly(it) ? h("span", { class: "lab-sim model", text: lt("lab.shelf.wiring"), title: lt("lab.mod.wiringOnly") }) : h("span", { class: "lab-sim", text: lt("lab.shelf.sim") }), h("span", { class: "lab-price", text: money(it.price) })));
      if (!disabled) el.addEventListener("pointerdown", (e) => startFromCard(it, e));
      // Its picture is drawn only once the card scrolls into view.
      (img as HTMLImageElement & { draw?: () => void }).draw = () => { img.src = thumbnail(it); };
      thumbSeen.observe(img);
      grid.append(el);
    }
  };
  search.addEventListener("input", () => {
    ui.partsQuery = search.value;
    if (ui.partsQuery && ui.partsCat === "recent") ui.partsCat = "all";
    fill();
  });
  search.addEventListener("keydown", (e) => e.stopPropagation());
  left.append(h("div", { class: "lab-shelf-top" }, search, chips, kitPick, count), grid);
  fill();
}

// ─── Placing parts (click a card, or drag it onto the bench) ───────────────────

let cardDrag: { x: number; y: number } | null = null;

function startFromCard(it: CatalogItem, e: PointerEvent) {
  e.preventDefault();
  rememberRecent(it.id);
  if (PHONE.matches) {
    phonePanel(null);
    toast(lt("lab.ph.tapPlace"));
  }
  if (it.type === "wire" || it.type === "resistor") {
    setMode({ kind: "link", type: it.type as LinkedType, start: null, ohms: it.ohms });
    return;
  }
  const t = it.type as PlacedType;
  const ghost: Placed = { id: "", type: t, x: 0, z: 0, rot: 0, color: t === "led" ? (it.color ?? LED_COLORS[0]) : undefined, value: t === "pot" ? 0.5 : t === "tmp" ? 25 : t === "sonar" ? 100 : t === "mod" && moduleDef(it.kind) ? moduleStart(moduleDef(it.kind)!) : undefined, value2: it.kind === "joystick" ? 0.5 : undefined, volts: t === "battery" ? (it.volts ?? 9) : undefined, kind: it.kind };
  setMode({ kind: "place", ghost });
  cardDrag = { x: e.clientX, y: e.clientY };
}

function setMode(m: Mode) {
  mode = m;
  if (m.kind !== "place") bench.showGhost(null, circuit);
  if (m.kind !== "hand") bench.setHand(null);
  bench.showMarkers([]);
  if (m.kind !== "pick") {
    selected = null;
    bench.select(null);
  }
  renderLeft();
  renderRibbon();
  renderHelp();
  renderRight();
  renderMeter();
  renderHandBar();
  bench.canvas.style.cursor = m.kind === "hand" ? "grab" : m.kind === "meter" || m.kind === "note" || m.kind === "link" ? "crosshair" : "";
}

/** A free spot near the middle of the mat for a part placed with a click. */
function placeGhost(g: Placed, at: THREE.Vector3) {
  return snap(circuit, { ...g, x: at.x, z: at.z });
}

/**
 * Where the pointer points for a part that may go into a breadboard: on a
 * breadboard's top surface (9 mm up) when it is over one, otherwise on the mat.
 * Aiming at the mat would land LEDs a few millimetres off when seen at an angle.
 */
function aim(e: { clientX: number; clientY: number }, type: PlacedType): THREE.Vector3 | null {
  if (pluggable(type)) {
    const top = bench.ground(e, BB_HEIGHT);
    if (top && circuit.parts.some((p) => p.type === "breadboard" && inside(footprint(p), top))) return top;
  }
  return bench.ground(e);
}

function inside(f: { x0: number; z0: number; x1: number; z1: number }, p: THREE.Vector3) {
  return p.x >= f.x0 && p.x <= f.x1 && p.z >= f.z0 && p.z <= f.z1;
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
    if (d < (COARSE.matches ? 26 : 16) && (!best || d < best.d)) best = { ...p, d };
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
  const value = mode.ohms ?? 220;
  change((c) => c.links.push(type === "wire" ? { id, type, a, b, color: autoColor(a, b) } : { id, type, a, b, ohms: value }));
  mode = { kind: "link", type, start: null, ohms: mode.ohms };
  if (type === "resistor") setMode({ kind: "pick" });
  renderHelp();
  bench.showMarkers([]);
}

// ─── Pointer on the bench ──────────────────────────────────────────────────────

let down: { x: number; y: number; id: string | null } | null = null;
let drag: { id: string; offset: THREE.Vector3; moved: boolean; base: Circuit } | null = null;
let pressing: string | null = null;
/** Dragging one end of a wire (or a resistor) to another hole or pin. */
let endDrag: { link: string; end: "a" | "b"; base: Circuit; moved: boolean; target: PinRef | null } | null = null;

/** The wire end under the pointer: the selected wire's first, then the newest wire's. */
function linkEndAt(e: { clientX: number; clientY: number }): { link: Linked; end: "a" | "b"; d: number } | null {
  let best: { link: Linked; end: "a" | "b"; d: number; rank: number } | null = null;
  for (const [i, l] of circuit.links.entries()) {
    for (const end of ["a", "b"] as const) {
      const w = pinWorld(circuit, l[end]);
      if (!w) continue;
      const s = bench.screen(w), d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
      if (d > 14) continue;
      // The nearest end wins; ends on the same pin (within 3 px): the selected wire, then the one put down last.
      const rank = (l.id === selected ? 1000 : 0) + i;
      if (!best || d < best.d - 3 || (Math.abs(d - best.d) <= 3 && rank > best.rank)) best = { link: l, end, d, rank };
    }
  }
  return best ? { link: best.link, end: best.end, d: best.d } : null;
}

/** Show handles on both ends of the selected wire, so you can see where to grab. */
function showEndHandles() {
  if (mode.kind !== "pick") return;
  const l = selected ? linkOf(selected) : undefined;
  const marks: { pos: THREE.Vector3; color: number }[] = [];
  if (l) for (const end of [l.a, l.b]) {
    const w = pinWorld(circuit, end);
    if (w) marks.push({ pos: w, color: 0xff6f86 });
  }
  bench.showMarkers(marks);
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  down = { x: e.clientX, y: e.clientY, id: null };
  if (mode.kind !== "pick" && mode.kind !== "hand") return;
  const id = bench.pick(e);
  down.id = id;
  const p = id ? partOf(id) : undefined;
  if (p && p.kind === "keypad" && (running || mode.kind === "hand")) {
    // Which key is under the pointer: the hit on the pad, back in the keypad's own frame.
    const hit = bench.ground(e, (p.y ?? 0) + 2.4);
    const local = hit ? turn(new THREE.Vector3(hit.x - p.x, 0, hit.z - p.z), (4 - p.rot) % 4) : null;
    const key = local ? keypadKey(local.x, local.z) : null;
    if (key) {
      padHeld = { id: p.id, r: key[0], c: key[1] };
      padPress(p.id, key[0], key[1], true);
      bench.controls.enabled = false;
      return;
    }
  }
  if (p && p.type === "button" && (running || mode.kind === "hand")) {
    pressing = p.id;
    pressed.add(p.id);
    bench.setPressed(p.id, true);
    bench.controls.enabled = false;
    resolve();
    return;
  }
  if (mode.kind === "hand" && hand.kind === "light" && hand.over) {
    bench.controls.enabled = false;
    putLampDown();
    return;
  }
  if (mode.kind === "pick") {
    const end = linkEndAt(e);
    // A wire end wins over the breadboard, the Uno or the wire itself; over a part only if that wire is selected.
    // Right on a wire end (within ~9 px) it's always the wire, even next to an LED.
    if (end && (end.d < 9 || !p || p.type === "breadboard" || p.type === "uno" || end.link.id === selected)) {
      endDrag = { link: end.link.id, end: end.end, base: clone(circuit), moved: false, target: null };
      bench.controls.enabled = false;
      return;
    }
  }
  if (p && mode.kind === "pick") {
    const g = aim(e, p.type) ?? new THREE.Vector3();
    drag = { id: p.id, offset: new THREE.Vector3(p.x - g.x, 0, p.z - g.z), moved: false, base: clone(circuit) };
    bench.controls.enabled = false;
  }
}

function onPointerMove(e: PointerEvent) {
  if (mode.kind !== "link" && mode.kind !== "meter" && !endDrag) pinTag(null, null);
  const overBench = (e.target as Element | null)?.closest?.("#bench") && !(e.target as Element).closest(".lab-mission, .lab-compass, .lab-meter, .lab-note-pin");
  if (mode.kind === "place") {
    const g = overBench ? aim(e, mode.ghost.type) : null;
    if (g) {
      mode.ghost = placeGhost(mode.ghost, g);
      bench.showGhost(mode.ghost, circuit);
    } else bench.showGhost(null, circuit);
    return;
  }
  if (mode.kind === "hand") {
    let g = overBench ? bench.ground(e) : null;
    // Over a breadboard, the bench is its top.
    const onBoard = g && circuit.parts.some((p) => {
      if (p.type !== "breadboard") return false;
      const f = footprint(p);
      return g!.x > f.x0 && g!.x < f.x1 && g!.z > f.z0 && g!.z < f.z1;
    });
    if (onBoard) g = bench.ground(e, BB_HEIGHT);
    hand.over = !!g;
    if (g) {
      const moved = Math.hypot(g.x - hand.x, g.z - hand.z) > 1.5;
      hand.x = g.x;
      hand.z = g.z;
      hand.floor = onBoard ? BB_HEIGHT : 0;
      showHand();
      if (moved) handMoved();
    } else {
      showHand();
      resolve();
    }
  }
  if (mode.kind === "meter" && ui.meter.mode !== "mA") {
    const hit = overBench ? nearestPin(e) : null;
    bench.showMarkers(hit ? [{ pos: hit.pos, color: nextProbe === "red" ? 0xe53935 : 0x9aa3ab }] : []);
    bench.canvas.title = "";
    pinTag(hit ? e : null, hit?.ref ?? null);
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
    bench.canvas.title = "";
    pinTag(hit ? e : null, hit?.ref ?? null);
    return;
  }
  if (endDrag && down) {
    if (!endDrag.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (e.pointerType === "mouse" ? 9 : 18)) return;
    endDrag.moved = true;
    const l = endDrag.base.links.find((x) => x.id === endDrag!.link);
    const hit = overBench ? nearestPin(e) : null;
    const ok = hit && l && !(l.type === "resistor" && partOf(hit.ref.part)?.type !== "breadboard");
    endDrag.target = ok ? hit.ref : null;
    const other = l ? pinWorld(circuit, l[endDrag.end === "a" ? "b" : "a"]) : null;
    const marks: { pos: THREE.Vector3; color: number }[] = [];
    if (other) marks.push({ pos: other, color: 0xff6f86 });
    if (hit) marks.push({ pos: hit.pos, color: ok ? 0x22c07a : 0xe53935 });
    bench.showMarkers(marks);
    bench.canvas.style.cursor = "grabbing";
    bench.canvas.title = "";
    pinTag(hit ? e : null, hit?.ref ?? null);
    return;
  }
  // Over a wire end: show it can be grabbed.
  if (mode.kind === "pick" && !drag && overBench && e.target === bench.canvas) bench.canvas.style.cursor = linkEndAt(e) ? "grab" : "";
  if (!drag || !down) return;
  if (!drag.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (e.pointerType === "mouse" ? 9 : 18)) return;
  const g = aim(e, partOf(drag.id)?.type ?? "uno");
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
  if (padHeld) {
    padPress(padHeld.id, padHeld.r, padHeld.c, false);
    padHeld = null;
    down = null;
    return;
  }
  if (pressing) {
    pressed.delete(pressing);
    bench.setPressed(pressing, false);
    pressing = null;
    resolve();
    down = null;
    return;
  }
  const onCanvas = e.target === bench.canvas;
  // A tap is a click even if the finger or touchpad moves a little (5 px was too strict).
  const slop = e.pointerType === "mouse" ? 9 : 18;
  const click = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < slop;
  if (endDrag) {
    const was = endDrag;
    endDrag = null;
    bench.canvas.style.cursor = "";
    if (!was.moved) select(was.link);
    else if (was.target) {
      // Plug that end in its new place (change() keeps the undo step).
      const t = was.target;
      change((c) => {
        const l = c.links.find((x) => x.id === was.link);
        if (l) l[was.end] = { ...t };
      });
      select(was.link);
      toast(lt("lab.wire.moved", { pin: t.pin }));
    } else {
      toast(lt("lab.wire.dropOnPin"));
      showEndHandles();
    }
    down = null;
    return;
  }
  if (cardDrag && mode.kind === "place") {
    const movedFromCard = Math.hypot(e.clientX - cardDrag.x, e.clientY - cardDrag.y) > 8;
    cardDrag = null;
    if (movedFromCard && onCanvas) {
      const g = aim(e, mode.ghost.type);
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
      const g = aim(e, mode.ghost.type);
      if (g) dropGhost(g);
    } else if (mode.kind === "link") linkClick(e);
    else if (mode.kind === "meter") meterClick(e);
    else if (mode.kind === "note") {
      const g = bench.ground(e);
      if (g) noteDialog(g);
    } else if (mode.kind === "pick") select(bench.pick(e));
  }
  down = null;
}

function onKey(e: KeyboardEvent) {
  const typing = (e.target as Element | null)?.closest?.("input, select, textarea");
  if (typing) return;
  if (e.key === "Escape" && (document.getElementById("filemenu") || document.getElementById("moremenu"))) {
    closeFileMenu();
    return;
  }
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
    if (e.shiftKey) redo();
    else undo();
  } else if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y")) {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) {
    e.preventDefault();
    duplicateSelected();
  } else if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
    e.preventDefault();
    saveDialog();
  } else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (e.key === "w" || e.key === "W") setMode({ kind: "link", type: "wire", start: null });
  else if (e.key === "i" || e.key === "I") toggleWireframe();
  else if (e.key === "e" || e.key === "E") schematicDialog();
  else if (e.key === "b" || e.key === "B") { browser.open = !browser.open; renderBrowser(); }
  else if (e.key === "j" || e.key === "J") setMode(mode.kind === "meter" ? { kind: "pick" } : { kind: "meter" });
  else if (e.key === "g" || e.key === "G") setMode(mode.kind === "hand" ? { kind: "pick" } : { kind: "hand" });
  else if (e.key === "n" || e.key === "N") setMode({ kind: "note" });
  else if (e.key === "k" || e.key === "K") chartsDialog();
  else if (e.key === "t" || e.key === "T") testBenchDialog();
  else if (e.key === "p" || e.key === "P") pcbDialog();
  else if (e.key === "x" || e.key === "X") { ui.xray = !ui.xray; bench.setXray(ui.xray); renderRibbon(); }
  else if (e.key === "f" || e.key === "F") fullScreen();
  else if (e.key === "h" || e.key === "H") bench.fit();
  else if (e.key === "?") shortcutsDialog();
  else if (e.key === " ") {
    e.preventDefault();
    setRunning(!running);
  }
}

function select(id: string | null) {
  queueMicrotask(showEndHandles);
  selected = id;
  bench.select(id);
  renderBrowser();
  emeryText = "";
  renderRight();
  renderRibbon();
  renderPhoneNav();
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

// ─── The toolbar (tabs: Build, Lab tools, View, Project) ───────────────────────

const ICONS = {
  room: `<rect x="1.5" y="3" width="15" height="12" rx="1.5" stroke="currentColor" stroke-width="1.4" fill="none"/><rect x="5" y="8" width="6" height="4" rx="1" fill="currentColor"/><circle cx="6" cy="12.5" r="1.3" fill="currentColor"/><circle cx="10" cy="12.5" r="1.3" fill="currentColor"/><path d="M12 10h3" stroke="currentColor" stroke-width="1.2"/>`,
  schematic: `<path d="M1.5 9h3l1.5-3 2 6 2-6 2 6 1.5-3h3" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/><circle cx="2" cy="9" r="1.2" fill="currentColor"/><circle cx="16" cy="9" r="1.2" fill="currentColor"/>`,
  pcb: `<rect x="2" y="2" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M5 5h4v4h4M5 13h3" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="5" cy="5" r="1.2" fill="currentColor"/><circle cx="13" cy="9" r="1.2" fill="currentColor"/><circle cx="5" cy="13" r="1.2" fill="currentColor"/><circle cx="8" cy="13" r="1.2" fill="currentColor"/>`,
  pick: `<path d="M4 2l10 6-4.5 1.2L12 15l-2 1-2.5-5.6L4 13z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  wire: `<path d="M3 15c0-8 12-4 12-12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="3" cy="15" r="1.8" fill="currentColor"/><circle cx="15" cy="3" r="1.8" fill="currentColor"/>`,
  turn: `<path d="M15 9a6 6 0 1 1-2-4.5M13 1.5v3.5h-3.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  copy: `<rect x="2" y="5" width="9" height="11" rx="1.5" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M6 5V3a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-4" stroke="currentColor" stroke-width="1.5" fill="none"/>`,
  del: `<path d="M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`,
  undo: `<path d="M6 4L2 8l4 4M2 8h9a5 5 0 0 1 0 10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  redo: `<path d="M12 4l4 4-4 4M16 8H7a5 5 0 0 0 0 10" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  note: `<path d="M3 2h12v10l-4 4H3z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M11 16v-4h4M6 6h6M6 9h4" stroke="currentColor" stroke-width="1.4" fill="none"/>`,
  meter: `<rect x="4" y="1.5" width="10" height="15" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><rect x="6" y="4" width="6" height="3.5" rx="0.5" fill="currentColor"/><circle cx="9" cy="12" r="2" stroke="currentColor" stroke-width="1.3" fill="none"/>`,
  light: `<path d="M6 2h6v4l-1.5 2v8h-3V8L6 6z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/><path d="M2 3l2 1M16 3l-2 1M9 0.5v-0" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>`,
  breathe: `<path d="M2 6h9a2.5 2.5 0 1 0-2.5-2.5M2 10h12a2.5 2.5 0 1 1-2.5 2.5M2 14h6" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  clap: `<path d="M4 9h3l4-4v10l-4-4H4z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/><path d="M13.5 6.5a4 4 0 0 1 0 5M15.5 4.5a7 7 0 0 1 0 9" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
  hand: `<path d="M6 9V3.5a1.2 1.2 0 0 1 2.4 0V8M8.4 8V2.5a1.2 1.2 0 0 1 2.4 0V8M10.8 8V3.5a1.2 1.2 0 0 1 2.4 0V10c0 3.5-2 6-5 6-2.5 0-3.5-1.5-5-4L2 9.5a1.2 1.2 0 0 1 2-1.3L6 10.5" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linejoin="round"/>`,
  scope: `<rect x="1.5" y="3" width="15" height="12" rx="1.5" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M3 11h3V6h3v6h3V7h3" stroke="currentColor" stroke-width="1.4" fill="none"/>`,
  charts: `<path d="M3 15V3M3 15h12M6 12V8M9 12V5M12 12v-3" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  wireframe: `<path d="M9 2l6.5 3.7v6.6L9 16l-6.5-3.7V5.7z M9 2v14 M2.5 5.7L15.5 12.3 M15.5 5.7L2.5 12.3" stroke="currentColor" stroke-width="1.2" fill="none" stroke-linejoin="round"/>`,
  xray: `<circle cx="9" cy="9" r="7" stroke="currentColor" stroke-width="1.4" fill="none" stroke-dasharray="2 2"/><circle cx="9" cy="9" r="3" fill="currentColor"/>`,
  shadow: `<circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4" fill="none"/><ellipse cx="10" cy="14.5" rx="6" ry="2" fill="currentColor" opacity="0.5"/>`,
  mat: `<rect x="1.5" y="4" width="15" height="10" rx="1.5" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M5 4v10M9 4v10M13 4v10M1.5 9h15" stroke="currentColor" stroke-width="0.8" opacity="0.6"/>`,
  full: `<path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" stroke="currentColor" stroke-width="1.6" fill="none"/>`,
  fit: `<path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" stroke="currentColor" stroke-width="1.2" fill="none"/><rect x="6" y="6" width="6" height="6" rx="1" fill="currentColor"/>`,
  newb: `<path d="M4 2h7l4 4v10H4z" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M9.5 8v6M6.5 11h6" stroke="currentColor" stroke-width="1.5"/>`,
  open: `<path d="M2 5h5l2 2h7v8H2z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>`,
  save: `<path d="M3 2h10l3 3v11H3z" stroke="currentColor" stroke-width="1.4" fill="none"/><rect x="6" y="2" width="6" height="4" fill="currentColor"/><rect x="5.5" y="10" width="7" height="5" stroke="currentColor" stroke-width="1.2" fill="none"/>`,
  cart: `<path d="M1.5 2.5h2.5l2 9h9l1.5-6.5H5" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/><circle cx="7.5" cy="15" r="1.3" fill="currentColor"/><circle cx="13.5" cy="15" r="1.3" fill="currentColor"/>`,
  test: `<path d="M3 9.5l3.5 3.5L15 4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  photo: `<rect x="1.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="9" cy="10" r="3" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M6 4.5l1.2-2h3.6l1.2 2" stroke="currentColor" stroke-width="1.4" fill="none"/>`,
  keys: `<rect x="1.5" y="4" width="15" height="10" rx="1.5" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M4.5 7h1M8.5 7h1M12.5 7h1M5 11h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
};

const MATS: { color: string | null; key: LabKey }[] = [
  { color: "#1F2B3D", key: "lab.mat.navy" },
  { color: "#2F5D3A", key: "lab.mat.green" },
  { color: "#3A4048", key: "lab.mat.grey" },
  { color: null, key: "lab.mat.wood" },
];

function renderRibbon() {
  const r = $("#ribbon");
  if (!r) return;
  clear(r);
  const tabs = h("div", { class: "lab-ribbon-tabs", role: "tablist" });
  for (const [id, key] of [["build", "lab.rb.build"], ["lab", "lab.rb.lab"], ["view", "lab.rb.view"], ["project", "lab.rb.project"]] as [Tab, LabKey][])
    tabs.append(h("button", { class: `lab-rtab${ui.tab === id ? " on" : ""}`, role: "tab", text: lt(key), onclick: () => {
      if (SIDEWAYS.matches) document.body.classList.toggle("rb-open", ui.tab !== id || !document.body.classList.contains("rb-open"));
      ui.tab = id;
      renderRibbon();
    } }));
  if (SIDEWAYS.matches) tabs.append(fullChip());
  const row = h("div", { class: "lab-ribbon-row" });
  const group = (key: LabKey, ...items: (HTMLElement | null)[]) => h("div", { class: "lab-group" }, h("div", { class: "lab-group-items" }, ...items), h("span", { class: "lab-group-name", text: lt(key) }));
  const tool = (key: LabKey, ic: string, act: (() => void) | null, on = false, hint = "") =>
    h("button", { class: `lab-tool${on ? " on" : ""}`, title: hint ? `${lt(key)} (${hint})` : lt(key), disabled: !act, onclick: () => { if (SIDEWAYS.matches) document.body.classList.remove("rb-open"); act?.(); } }, icon(ic), h("span", { text: lt(key) }));
  const sel = selected ? partOf(selected) : undefined;
  const canEdit = !running;

  if (ui.tab === "build") {
    row.append(
      group("lab.g.tools",
        tool("lab.tool.pick", ICONS.pick, () => setMode({ kind: "pick" }), mode.kind === "pick", "Esc"),
        tool("lab.tool.wire", ICONS.wire, () => setMode({ kind: "link", type: "wire", start: null }), mode.kind === "link" && mode.type === "wire", "W"),
        tool("lab.tool.note", ICONS.note, () => setMode({ kind: "note" }), mode.kind === "note", "N")),
      group("lab.g.edit",
        tool("lab.tool.turn", ICONS.turn, sel && canEdit ? turnSelected : null, false, "R"),
        tool("lab.tool.copy", ICONS.copy, sel && sel.type !== "uno" && canEdit ? duplicateSelected : null, false, "Ctrl+D"),
        tool("lab.tool.delete", ICONS.del, selected ? deleteSelected : null, false, "Del"),
        tool("lab.tool.undo", ICONS.undo, history.length ? undo : null, false, "Ctrl+Z"),
        tool("lab.tool.redo", ICONS.redo, future.length ? redo : null, false, "Ctrl+Y")),
    );
    if (mode.kind === "link" && mode.type === "wire") {
      const sw = h("div", { class: "lab-swatches" });
      for (const c of WIRE_COLORS) sw.append(h("button", { class: `lab-swatch${wireColor === c ? " on" : ""}`, style: `--c:${c}`, "aria-label": c, onclick: () => { wireColor = wireColor === c ? null : c; renderRibbon(); } }));
      row.append(group("lab.wire.colors", sw));
    }
  } else if (ui.tab === "lab") {
    row.append(
      group("lab.g.measure",
        tool("lab.tool.meter", ICONS.meter, () => setMode(mode.kind === "meter" ? { kind: "pick" } : { kind: "meter" }), mode.kind === "meter", "J"),
        tool("lab.tool.scope", ICONS.scope, openScope, false),
        tool("lab.tool.hand", ICONS.hand, () => setMode(mode.kind === "hand" ? { kind: "pick" } : { kind: "hand" }), mode.kind === "hand", "G")),
      group("lab.g.test", tool("lab.tool.room", ICONS.room, toggleRoom, !!room?.isOpen)),
      group("lab.g.learn", tool("lab.tool.charts", ICONS.charts, chartsDialog, false, "K"), tool("lab.tool.pcb", ICONS.pcb, pcbDialog, false, "P"), tool("lab.sch.title", ICONS.schematic, schematicDialog, false, "E")),
    );
  } else if (ui.tab === "view") {
    const mats = h("div", { class: "lab-swatches" });
    for (const m of MATS)
      mats.append(h("button", { class: `lab-swatch mat${ui.mat === m.color ? " on" : ""}`, style: `--c:${m.color ?? "#A9744A"}`, title: lt(m.key), "aria-label": lt(m.key), onclick: () => { saveLook({ mat: m.color }); renderRibbon(); } }));
    row.append(
      group("lab.g.display",
        tool("lab.tool.wireframe", ICONS.wireframe, toggleWireframe, ui.wireframe, "I"),
        tool("lab.tool.xray", ICONS.xray, () => { ui.xray = !ui.xray; bench.setXray(ui.xray); renderRibbon(); }, ui.xray, "X"),
        tool("lab.tool.shadows", ICONS.shadow, () => { ui.shadows = !ui.shadows; bench.setShadows(ui.shadows); renderRibbon(); }, ui.shadows),
        tool("lab.tool.full", ICONS.full, fullScreen, document.body.classList.contains("focus"), "F")),
      group("lab.g.camera", tool("lab.fit", ICONS.fit, () => bench.fit(), false, "H")),
      group("lab.g.mat", mats),
    );
  } else {
    row.append(
      group("lab.g.file",
        tool("lab.new", ICONS.newb, newBench),
        tool("lab.open", ICONS.open, showMyProjects),
        tool("lab.save", ICONS.save, () => saveDialog(), false, "Ctrl+S")),
      group("lab.g.check", tool("lab.tool.testbench", ICONS.test, testBenchDialog, false, "T")),
      group("lab.g.share",
        tool("lab.shopping", ICONS.cart, shoppingList),
        tool("lab.tool.photo", ICONS.photo, () => void savePicture())),
      group("lab.g.help", tool("lab.tool.keys", ICONS.keys, shortcutsDialog, false, "?")),
    );
  }
  r.append(tabs, row);
}

function duplicateSelected() {
  const p = selected ? partOf(selected) : undefined;
  if (!p || p.type === "uno") return;
  const id = newId(circuit, p.type === "breadboard" ? "bb" : p.type);
  const copy = { ...p, id, x: p.x + (p.type === "breadboard" ? 0 : 7.62), z: p.z + (p.type === "breadboard" ? 70 : 0) };
  change((c) => c.parts.push(snap(c, copy)), true);
  select(id);
}

function toggleWireframe() {
  ui.wireframe = !ui.wireframe;
  bench.setWireframe(ui.wireframe);
  renderRibbon();
}

function fullScreen() {
  const on = !document.body.classList.contains("focus");
  document.body.classList.toggle("focus", on);
  document.body.classList.toggle("fold-left", on);
  document.body.classList.toggle("fold-right", on);
  if (on) {
    ui.codeOpen = false;
    renderCode();
    void document.documentElement.requestFullscreen?.().catch(() => {});
  } else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  renderRibbon();
  setTimeout(() => bench.fit(), 120);
}

// ─── Browser: every part on the bench, grouped, with counts ─────────────────────

const browser = { open: false, hidden: new Set<string>(), closed: new Set<string>() };

const GROUPS: { key: LabKey; types: string[] }[] = [
  { key: "lab.br.boards", types: ["uno", "breadboard"] },
  { key: "lab.cat.power", types: ["battery"] },
  { key: "lab.br.lights", types: ["led", "rgb"] },
  { key: "lab.cat.screens", types: ["lcd"] },
  { key: "lab.br.inputs", types: ["button", "pot"] },
  { key: "lab.br.sensors", types: ["ldr", "pir", "mic", "tmp", "sonar", "dht", "bmp", "mod"] },
  { key: "lab.cat.motors", types: ["servo", "turret", "motor", "gear", "driver", "esc", "bldc", "f450"] },
  { key: "lab.br.flight", types: ["fc", "rx"] },
  { key: "lab.br.resistors", types: ["resistor", "npn"] },
  { key: "lab.cat.sound", types: ["buzzer"] },
  { key: "lab.br.wires", types: ["wire"] },
  { key: "lab.cat.objects", types: ["block"] },
  { key: "lab.cat.robots", types: ["kit"] },
  { key: "lab.cat.semis", types: ["semi"] },
];

/** Where an item is plugged, in a few characters: "e13 → e14", "D13 → c13". */
function whereShort(id: string): string {
  const p = partOf(id);
  if (p) {
    if (!pluggable(p.type)) return "";
    const ins = insertion(circuit, p);
    if (!ins) return lt("lab.br.loose");
    return Object.values(ins).map((r) => r.pin).join(" · ");
  }
  const l = linkOf(id);
  return l ? `${l.a.pin} → ${l.b.pin}` : "";
}

function placeBrowser() {
  const el = document.getElementById("browser");
  const hb = document.getElementById("handbar");
  if (!el) return;
  let top = hb && hb.style.display !== "none" && hb.offsetHeight ? hb.offsetHeight + 24 : 14;
  // On a narrower bench (a tablet, a small laptop) the mission card and the
  // Browser would sit on top of each other: then the Browser goes under it.
  const mi = document.getElementById("mission");
  if (mi && mi.offsetHeight && mi.style.display !== "none") {
    const a = mi.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (b.width && a.right + 8 > b.left && a.left < b.right) top = Math.max(top, mi.offsetTop + mi.offsetHeight + 10);
  }
  el.style.top = `${top}px`;
  requestAnimationFrame(placeRadar);
}

// ─── Drone ESC and brushless motor ──────────────────────────────────────────────
// A real ESC listens to servo pulses: 1000 µs = stop, 2000 µs = full. It only
// arms after hearing "stop" for about a second (it beeps), and stops if the
// pulses stop. A 2207 1750 KV motor with a 5-inch prop on 3S: about 16 500 rpm
// and 900 g of thrust at full throttle; thrust grows with rpm², current with rpm³.

interface EscState { armed: boolean; lowSince: number; refused: boolean; rpm: number; us: number; throttle: number }
const escState = new Map<string, EscState>();
let escClock = 0;
const KV = 1750, LOADED = 0.85, FULL_RPM = KV * 11.1 * LOADED, FULL_GRAMS = 900, FULL_AMPS = 30;

function escBeep() {
  try {
    buzzCtx ??= new AudioContext();
    for (const at of [0, 0.18]) {
      const o = buzzCtx.createOscillator(), g = buzzCtx.createGain();
      o.frequency.value = 1760;
      g.gain.value = 0.04;
      o.connect(g).connect(buzzCtx.destination);
      o.start(buzzCtx.currentTime + at);
      o.stop(buzzCtx.currentTime + at + 0.12);
    }
  } catch {
    // No sound: fine.
  }
}

let whine: { osc: OscillatorNode; gain: GainNode } | null = null;
function motorSound(rpm: number) {
  try {
    if (Math.abs(rpm) < 300) {
      whine?.osc.stop();
      whine = null;
      return;
    }
    buzzCtx ??= new AudioContext();
    if (!whine) {
      const osc = buzzCtx.createOscillator(), gain = buzzCtx.createGain();
      osc.type = "sawtooth";
      gain.gain.value = 0.015;
      osc.connect(gain).connect(buzzCtx.destination);
      osc.start();
      whine = { osc, gain };
    }
    whine.osc.frequency.value = (Math.abs(rpm) / 60) * 7; // 7 magnet pairs
  } catch {
    // No sound: fine.
  }
}

function updateEscs() {
  const dt = Math.max(0, Math.min(0.2, chip.time - escClock));
  escClock = chip.time;
  let loudest = 0;
  for (const e of solved?.escs ?? []) {
    const st = escState.get(e.id) ?? { armed: false, lowSince: -1, refused: false, rpm: 0, us: 0, throttle: 0 };
    escState.set(e.id, st);
    const pin = servoPin.get(e.id) ?? null;
    const live = running && pin !== null && chip.isPulsing(pin);
    st.us = live ? Math.round(chip.pulseUs(pin!)) : 0;
    if (!live) Object.assign(st, { armed: false, lowSince: -1, throttle: 0 });
    else if (!st.armed) {
      if (st.us <= 1060) {
        if (st.lowSince < 0) st.lowSince = chip.time;
        st.refused = false;
        if (chip.time - st.lowSince >= 1) {
          st.armed = true;
          escBeep();
        }
      } else Object.assign(st, { lowSince: -1, refused: true });
      st.throttle = 0;
    } else st.throttle = Math.max(0, Math.min(1, (st.us - 1050) / 900));
    const target = st.throttle * KV * e.volts * LOADED * (e.reverse ? -1 : 1);
    st.rpm += (target - st.rpm) * Math.min(1, dt / 0.12);
    if (Math.abs(st.rpm) < 1 && !target) st.rpm = 0;
    if (e.motor) {
      bench.setStand(e.motor, st.rpm, FULL_GRAMS * (st.rpm / FULL_RPM) ** 2);
      loudest = Math.max(loudest, Math.abs(st.rpm));
    }
  }
  motorSound(running ? loudest : 0);
  if (selected && (partOf(selected)?.type === "esc" || partOf(selected)?.type === "bldc")) renderRight();
}

// ─── Test room: the robot car drives on the code, the circuit stays on the bench ──

let room: TestRoom | null = null;
let roomClock = 0;

/** The car's left and right wheels: the two gear motors, the one more to the left is "left". */
function carWheels(): [Placed | null, Placed | null] {
  const g = circuit.parts.filter((p) => p.type === "gear").sort((a, b) => a.x - b.x);
  return [g[0] ?? null, g[1] ?? null];
}

function updateRoomWheels() {
  if (!room) return;
  const [l, r] = carWheels();
  const v = (p: Placed | null) => (p && running ? solved?.motorVolts.get(p.id) ?? 0 : 0);
  room.setWheels(v(l), v(r));
}

function updateRoomQuad() {
  const q = solved?.quad;
  if (!room || !q) return;
  room.setQuad(q.map, q.powered && q.fcOk, q.rcOk);
}

/** What the Test room can test here: a car (two gear motors), a drone (F450 frame), a sonar turret, or nothing. */
function roomKind(): RoomMode | null {
  if (circuit.parts.some((p) => p.type === "f450")) return "drone";
  if (circuit.parts.filter((p) => p.type === "gear").length >= 2) return "car";
  if (circuit.parts.some((p) => p.type === "turret")) return "radar";
  if (trafficLeds()) return "street";
  return null;
}

/** A traffic light on the bench: a red, a yellow and a green LED (by their colour). */
function trafficLeds(): { r: string; y: string; g: string } | null {
  const hue = (hex: string) => {
    const c = new THREE.Color(hex), hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return hsl.h * 360;
  };
  let r = "", y = "", g = "";
  for (const p of circuit.parts) {
    if (p.type !== "led" || !p.color) continue;
    const h = hue(p.color);
    if ((h < 18 || h > 340) && !r) r = p.id;
    else if (h >= 30 && h <= 65 && !y) y = p.id;
    else if (h >= 85 && h <= 170 && !g) g = p.id;
  }
  return r && y && g ? { r, y, g } : null;
}

/** The street's lights follow the bench's LEDs. */
function updateRoomStreet() {
  const t = trafficLeds();
  if (!room || !t) return;
  const lit = (id: string) => running && (solved?.leds.get(id)?.level ?? 0) > 0.3;
  const r = lit(t.r), y = lit(t.y), g = lit(t.g);
  room.setStreetLights(r, y, g);
  const card = document.getElementById("room-light");
  if (!card) return;
  card.hidden = room.mode !== "street";
  for (const [cls, on] of [["r", r], ["y", y], ["g", g]] as const) card.querySelector(`.${cls}`)?.classList.toggle("on", on);
  const key = !running ? "off" : r ? "red" : y ? "yellow" : g ? "green" : "dark";
  card.dataset.light = key;
  $("#room-light-title").textContent = lt(`lab.street.${key}` as LabKey);
  $("#room-light-text").textContent = lt(`lab.street.${key}.what` as LabKey);
}

/** People in the street press the crossing button: press the bench's button for a moment. */
function pressCrossingButton() {
  const b = circuit.parts.find((p) => p.type === "button");
  if (!b || !running || pressed.has(b.id)) return;
  pressed.add(b.id);
  bench.setPressed(b.id, true);
  resolve();
  setTimeout(() => {
    pressed.delete(b.id);
    bench.setPressed(b.id, false);
    resolve();
  }, 350);
}

/** Full screen hides the phone's own browser bars: on a sideways phone that is a third of the screen back. */
function fullChip() {
  const b = h("button", { class: "lab-chip lab-full", hidden: document.fullscreenEnabled ? undefined : "" });
  b.textContent = `⛶ ${lt(document.fullscreenElement ? "lab.fullExit" : "lab.full")}`;
  b.addEventListener("click", () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
  });
  return b;
}

function toggleRoom() {
  const el = $("#room");
  if (room?.isOpen) {
    room.close();
    el.hidden = true;
    document.body.classList.remove("room-on");
    bench.paused = false;
    bench.wake();
    $("#radar").classList.remove("over-room");
    renderRibbon();
    renderRoomOffer();
    return;
  }
  // Lights, sensors and screens are tested on the bench; the room is for things that move.
  if (!roomKind()) {
    toast(lt("lab.room.none"));
    return;
  }
  el.hidden = false;
  if (!room) {
    clear(el);
    const view = h("div", { class: "lab-room-view" });
    const bump = h("span", { class: "lab-room-bump", text: lt("lab.room.bump"), "data-k": "lab.room.bump", hidden: "" });
    const status = h("span", { class: "lab-room-status", id: "room-status", hidden: "" });
    // Four cameras (keys 1–4): turn around it, behind it, from its own eyes, from above.
    const cams = h("div", { class: "lab-room-cams", role: "group", title: lt("lab.room.camKeys"), "data-kt": "lab.room.camKeys" },
      ...CAMS.map((c, i) => h("button", { class: "lab-chip", "data-cam": c, title: `${lt(`lab.room.cam.${c}` as LabKey)} (${i + 1})`, "data-kt": `lab.room.cam.${c}`, "data-suf": ` (${i + 1})`, text: lt(`lab.room.cam.${c}` as LabKey), "data-k": `lab.room.cam.${c}`, onclick: () => room?.setCam(c) })));
    // Radar yard: send the movers (person, RC car, drones) toward the turret, or stop them.
    const mini = h("button", { class: "lab-chip", id: "room-mini", text: lt("lab.room.approach"), hidden: "", onclick: () => {
      if (!room) return;
      // In the street, each press sends another queue of cars.
      if (room.mode === "street") return void room.street.approach();
      room.approach = !room.approach;
      showApproach();
    } });
    const showApproach = () => { if (room?.mode === "street") return; mini.classList.toggle("on", !!room?.approach); mini.textContent = lt(room?.approach ? "lab.room.stopApproach" : "lab.room.approach"); };
    const arm = h("button", { class: "lab-chip", id: "room-arm", text: lt("lab.room.arm"), "data-k": "lab.room.arm", hidden: "", onclick: () => room?.toggleArm() });
    const fast = h("button", { class: "lab-chip", id: "room-fast", text: `⚡ ${lt("lab.room.fast")}`, "data-k": "lab.room.fast", "data-pre": "⚡ ", title: lt("lab.room.fastTip"), "data-kt": "lab.room.fastTip", hidden: "", onclick: () => room?.toggleFast() });
    // "Go to": the drone straight to a place of the big world, ready to take off.
    const goTo = h("select", { class: "lab-select lab-room-go", id: "room-go", title: lt("lab.room.goTip"), "data-kt": "lab.room.goTip", hidden: "" },
      h("option", { value: "", text: `📍 ${lt("lab.room.go")}`, "data-k": "lab.room.go", "data-pre": "📍 " }),
      ...(["park", "tower", "village", "farm", "hut", "pier", "boat", "island"] as const).map((p) => h("option", { value: p, text: lt(`lab.room.place.${p}` as LabKey), "data-k": `lab.room.place.${p}` }))) as HTMLSelectElement;
    goTo.addEventListener("change", () => {
      if (goTo.value) room?.goTo(goTo.value);
      goTo.value = "";
      goTo.blur();
    });
    el.append(
      h("div", { class: "lab-room-bar" },
        h("b", { text: lt("lab.tool.room"), "data-k": "lab.tool.room" }),
        h("span", { class: "lab-muted small", id: "room-hint", text: lt("lab.room.hint") }),
        bump,
        status,
        arm,
        fast,
        goTo,
        mini,
        cams,
        h("button", { class: "lab-chip", id: "room-reset", text: lt("lab.room.reset"), "data-k": "lab.room.reset", onclick: () => { room?.reset(); showApproach(); } }),
        fullChip(),
        h("button", { class: "lab-chip", text: lt("lab.room.close"), "data-k": "lab.room.close", onclick: toggleRoom })),
      view);
    room = new TestRoom(view);
    // Phones have no keyboard: two thumb pads, like a real radio. Left: up/down and turn. Right: fly forward, back and sideways.
    const hold = (key: Parameters<TestRoom["press"]>[0], d: string) => {
      const b = h("button", { class: "lab-pad-btn", "aria-label": key }, icon(d, 22));
      const on = (e: PointerEvent) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add("on"); room?.press(key, true); };
      const off = () => { b.classList.remove("on"); room?.press(key, false); };
      b.addEventListener("pointerdown", on);
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, off);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      return b;
    };
    const up = `<path d="M9 4l5 7H4z" fill="currentColor"/>`, dn = `<path d="M9 14l5-7H4z" fill="currentColor"/>`;
    const lf = `<path d="M4 9l7-5v10z" fill="currentColor"/>`, rt = `<path d="M14 9l-7-5v10z" fill="currentColor"/>`;
    const turnR = `<path d="M13 6a5 5 0 1 0 1 6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M10 3l4 3-4 2z" fill="currentColor"/>`;
    const turnL = `<path d="M5 6a5 5 0 1 1-1 6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 3L4 6l4 2z" fill="currentColor"/>`;
    view.append(h("div", { class: "lab-pads", id: "room-pads", hidden: "" },
      h("div", { class: "lab-pad" }, h("i"), hold("ArrowUp", up), h("i"), hold("q", turnL), h("i"), hold("e", turnR), h("i"), hold("ArrowDown", dn), h("i")),
      h("div", { class: "lab-pad-mid" },
        h("button", { class: "lab-pad-arm", text: lt("lab.room.arm"), "data-k": "lab.room.arm", onclick: () => room?.toggleArm() }),
        h("button", { class: "lab-pad-arm", text: `⚡ ${lt("lab.room.fast")}`, "data-k": "lab.room.fast", "data-pre": "⚡ ", onclick: () => room?.toggleFast() })),
      h("div", { class: "lab-pad" }, h("i"), hold("w", up), h("i"), hold("a", lf), h("i"), hold("d", rt), h("i"), hold("s", dn), h("i"))));
    // The street's "what's happening" card: the light now, and what it means for cars and people.
    view.append(h("div", { class: "lab-room-light", id: "room-light", hidden: "" },
      h("div", { class: "lab-tl" }, h("i", { class: "r" }), h("i", { class: "y" }), h("i", { class: "g" })),
      h("div", {}, h("b", { id: "room-light-title" }), h("p", { id: "room-light-text" }))));
    room.street.onButton = pressCrossingButton;
    room.onBump = (b) => { bump.hidden = !b; };
    room.words = {
      crashed: lt("lab.room.crashed"), noPower: lt("lab.room.noPower"), noRc: lt("lab.room.noRc"), disarmed: lt("lab.room.disarmed"), armed: lt("lab.room.armed"), flying: lt("lab.room.flying"),
      cars: lt("lab.room.cars"), waiting: lt("lab.room.waiting"), through: lt("lab.room.through"), crossingNow: lt("lab.room.crossingNow"),
      gate: lt("lab.room.gate"), lap: lt("lab.room.lap"), best: lt("lab.room.best"), nothing: lt("lab.room.nothing"), wall: lt("lab.room.wall"),
      splash: lt("lab.room.splash"), tooFar: lt("lab.room.tooFar"), fromHome: lt("lab.room.fromHome"), fastOn: lt("lab.room.fastOn"),
      ...Object.fromEntries(["roof", "car", "boat", "pier", "lighthouse", "helipad", "bench", "hut"].map((t) => [`on.${t}`, lt(`lab.room.on.${t}` as LabKey)])),
      ...Object.fromEntries(["ball", "person", "car", "box", "fpv", "drone"].map((t) => [`thing.${t}`, lt(`lab.room.thing.${t}` as LabKey)])),
    };
    room.onFast = (on) => fast.classList.toggle("on", on);
    room.onCam = (c) => { for (const b of cams.querySelectorAll<HTMLElement>("[data-cam]")) b.classList.toggle("on", b.dataset.cam === c); };
    let shown = "";
    room.onStatus = (text, tone) => {
      if (text === shown) return;
      shown = text;
      status.hidden = false;
      status.textContent = text;
      status.className = `lab-room-status ${tone}`;
    };
  }
  configureRoom();
  document.body.classList.add("room-on");
  room.open();
  bench.paused = true; // hidden behind the room: no need to draw it
  // The car drives on the code, so the code must run: start it rather than show a car that never moves.
  if (!running && circuit.parts.some((p) => p.type === "uno")) setRunning(true);
  renderRibbon();
  renderRoomOffer();
}

/** The room's words that depend on what it shows: its hint and the movers button. */
function roomWords() {
  if (!room) return;
  const kind = roomKind() ?? "car";
  $("#room-hint").textContent = lt(kind === "drone" ? "lab.room.droneHint" : kind === "radar" ? "lab.room.radarHint" : kind === "street" ? "lab.room.streetHint" : "lab.room.hint");
  $("#room-mini").textContent = lt(kind === "radar" && room.approach ? "lab.room.stopApproach" : kind === "street" ? "lab.room.sendCars" : "lab.room.approach");
}

function configureRoom() {
  if (!room) return;
  roomClock = chip.time;
  const kind = roomKind() ?? "car";
  room.setMode(kind);
  roomWords();
  $("#room-arm").hidden = kind !== "drone";
  $("#room-fast").hidden = kind !== "drone";
  $("#room-go").hidden = kind !== "drone";
  for (const b of document.querySelectorAll<HTMLElement>(".lab-room-cams [data-cam]")) b.hidden = kind !== "drone" && DRONE_CAMS.includes(b.dataset.cam as CamMode);
  $("#room-pads").hidden = kind !== "drone" || !COARSE.matches;
  $("#room-mini").hidden = kind !== "radar" && kind !== "street";
  $("#room-mini").classList.toggle("on", kind === "radar" && room.approach);
  updateRoomStreet();
  $("#room-status").hidden = kind === "car";
  $("#room-reset").textContent = lt(kind === "drone" ? "lab.room.resetDrone" : kind === "radar" || kind === "street" ? "lab.room.resetThings" : "lab.room.reset");
  // The radar screen stays in view over the radar room, set to see across it.
  $("#radar").classList.toggle("over-room", kind === "radar");
  $("#room-light").hidden = kind !== "street";
  if (kind === "radar") {
    if (radar.range < 200) radar.range = 200;
    renderRadar();
    const t = circuit.parts.find((p) => p.type === "turret");
    room.setRadarAngle(t ? servoAngle.get(t.id) ?? 90 : 90);
  }
  updateRoomWheels();
  updateRoomQuad();
}

// ─── Radar screen: draws the "angle,distance" lines the Arduino prints ───────────
// Like the computer screen of a real sonar radar: the Arduino only measures and
// prints; this screen listens to the serial lines and draws them.

const radar = { open: true, angle: -1, range: 30, pts: new Map<number, { cm: number; t: number }>(), raf: 0, size: 1, pos: null as null | { x: number; y: number }, dragged: false };
const RADAR_SIZES = [0.7, 0.85, 1, 1.25, 1.5, 1.8];
const RADAR_W = 270, RADAR_H = 156, RADAR_FADE = 4000;

/** "45,23" or "45 23.5" or "angle: 45, cm: 23": the first two numbers are angle and cm. */
function radarFeed(line: string) {
  const nums = line.match(/-?\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return;
  const a = Math.round(Number(nums[0])), cm = Number(nums[1]);
  if (a < 0 || a > 180 || !(cm >= 0)) return;
  radar.angle = a;
  radar.pts.set(a, { cm, t: performance.now() });
  if (!radar.open) {
    const sum = document.getElementById("radar-sum");
    if (sum) sum.textContent = radarSummary();
  }
  drawRadar();
}

/** The radar screen sits under the Browser panel, on the right, clear of the mission card. */
function placeRadar() {
  const b = document.getElementById("browser"), r = document.getElementById("radar");
  if (!b || !r) return;
  // On a phone the Browser panel is hidden and the radar sits small at the
  // bottom (lab.css); an inline top would pin it over the bench instead.
  if (radar.pos) return keepRadarIn();
  if (matchMedia(PHONE_Q).matches || !b.offsetHeight) {
    r.style.top = "";
    return;
  }
  r.style.top = `${b.offsetTop + b.offsetHeight + 10}px`;
}

/** A radar screen the user dragged stays where they put it, but never off the screen. */
function keepRadarIn() {
  const r = document.getElementById("radar");
  const host = r?.offsetParent as HTMLElement | null;
  if (!r || !host || !radar.pos) return;
  const x = Math.max(4, Math.min(radar.pos.x, host.clientWidth - r.offsetWidth - 4));
  const y = Math.max(4, Math.min(radar.pos.y, host.clientHeight - Math.min(r.offsetHeight, 60) - 4));
  Object.assign(r.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" });
}

/** Drag the radar by its title, with a finger or a mouse. A short tap still folds it. */
function radarDrag(head: HTMLElement) {
  head.style.touchAction = "none";
  head.addEventListener("pointerdown", (e) => {
    const r = document.getElementById("radar");
    if (!r || (e.target as HTMLElement).closest(".lab-radar-fold")) return;
    const sx = e.clientX, sy = e.clientY, ox = r.offsetLeft, oy = r.offsetTop;
    let moving = false;
    radar.dragged = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moving && Math.hypot(dx, dy) < 8) return;
      if (!moving) { moving = true; r.classList.add("moved"); }
      radar.pos = { x: ox + dx, y: oy + dy };
      keepRadarIn();
    };
    // The finger leaves the title as soon as it moves: follow it on the whole window.
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      radar.dragged = moving;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}

/** What the folded radar header shows: the last angle and distance, so it still helps when small. */
function radarSummary() {
  const last = radar.pts.get(radar.angle);
  if (radar.angle < 0 || !last) return `0–${radar.range} cm`;
  return `${radar.angle}° · ${last.cm > radar.range ? "—" : `${Math.round(last.cm)} cm`}`;
}

function renderRadar() {
  const el = $("#radar");
  requestAnimationFrame(placeRadar);
  const has = circuit.parts.some((p) => p.type === "turret");
  el.hidden = !has;
  clear(el);
  if (!has) return;
  el.classList.toggle("folded", !radar.open);
  el.style.setProperty("--rs", String(radar.size));
  const fold = () => { if (radar.dragged) { radar.dragged = false; return; } radar.open = !radar.open; renderRadar(); };
  const head = h("button", { class: "lab-br-head lab-radar-head", "aria-expanded": String(radar.open), title: `${lt(radar.open ? "lab.radar.fold" : "lab.radar.unfold")} · ${lt("lab.radar.drag")}`, onclick: fold },
    h("span", { class: "lab-radar-grip", "aria-hidden": "true", text: "⠿" }),
    h("b", { text: lt("lab.radar.title") }),
    h("span", { class: "lab-br-count", id: "radar-sum", text: radar.open ? `0–${radar.range} cm` : radarSummary() }),
    h("span", { class: "lab-radar-fold", "aria-hidden": "true", text: radar.open ? "▾" : "▸" }));
  radarDrag(head);
  el.append(head);
  requestAnimationFrame(keepRadarIn);
  if (!radar.open) return;
  const cv = h("canvas", { id: "radar-canvas", class: "lab-radar-cv" }) as HTMLCanvasElement;
  const dpr = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, radar.size);
  cv.width = RADAR_W * dpr;
  cv.height = RADAR_H * dpr;
  const resize = (d: number) => {
    const i = Math.max(0, Math.min(RADAR_SIZES.length - 1, RADAR_SIZES.indexOf(radar.size) + d));
    radar.size = RADAR_SIZES[i];
    renderRadar();
  };
  const smaller = h("button", { class: "lab-radar-zoom", title: lt("lab.radar.smaller"), "aria-label": lt("lab.radar.smaller"), text: "−", disabled: radar.size === RADAR_SIZES[0] ? "" : undefined, onclick: () => resize(-1) });
  const bigger = h("button", { class: "lab-radar-zoom", title: lt("lab.radar.bigger"), "aria-label": lt("lab.radar.bigger"), text: "+", disabled: radar.size === RADAR_SIZES[RADAR_SIZES.length - 1] ? "" : undefined, onclick: () => resize(1) });
  const range = h("select", { class: "lab-select", title: lt("lab.radar.range") }) as HTMLSelectElement;
  for (const r of [20, 30, 50, 100, 200, 300, 400]) range.append(h("option", { value: String(r), text: `${r} cm`, selected: r === radar.range ? "" : undefined }));
  range.addEventListener("change", () => { radar.range = Number(range.value); renderRadar(); });
  el.append(cv, h("div", { class: "lab-radar-foot" }, h("span", { class: "lab-muted small", text: lt("lab.radar.hint") }), smaller, bigger, range));
  drawRadar();
}

function drawRadar() {
  if (radar.raf) return;
  radar.raf = requestAnimationFrame(() => {
    radar.raf = 0;
    const cv = document.getElementById("radar-canvas") as HTMLCanvasElement | null;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const dpr = cv.width / RADAR_W;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, RADAR_W, RADAR_H);
    const cx = RADAR_W / 2, cy = RADAR_H - 16, R = Math.min(RADAR_H - 54, RADAR_W / 2 - 26);
    const at = (deg: number, r: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)] as const;
    g.fillStyle = "#07140E";
    g.fillRect(0, 0, RADAR_W, RADAR_H);
    // Rings every quarter of the range, spokes every 30°.
    g.strokeStyle = "rgba(80, 220, 140, 0.35)";
    g.fillStyle = "rgba(120, 230, 160, 0.75)";
    g.lineWidth = 1;
    g.font = "10px Consolas, monospace";
    for (let i = 1; i <= 4; i++) {
      g.beginPath();
      g.arc(cx, cy, (R * i) / 4, Math.PI, 0);
      g.stroke();
      g.fillText(`${Math.round((radar.range * i) / 4)}`, cx + (R * i) / 4 - 14, cy + 12);
    }
    for (let d = 0; d <= 180; d += 30) {
      const [x, y] = at(d, R);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(x, y);
      g.stroke();
      const [lx, ly] = at(d, R + 9);
      g.textAlign = "center";
      g.fillText(`${d}°`, lx, ly + 3);
    }
    g.textAlign = "start";
    // What the sensor saw: red where something is, fading out.
    const now = performance.now();
    let alive = false;
    for (const [a, pt] of radar.pts) {
      const age = now - pt.t;
      if (age > RADAR_FADE) continue;
      alive = true;
      if (pt.cm > radar.range) continue;
      const k = 1 - age / RADAR_FADE;
      const [x1, y1] = at(a, (pt.cm / radar.range) * R), [x2, y2] = at(a, R);
      g.strokeStyle = `rgba(255, 70, 80, ${0.8 * k})`;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      g.fillStyle = `rgba(255, 120, 120, ${k})`;
      g.beginPath();
      g.arc(x1, y1, 3, 0, Math.PI * 2);
      g.fill();
    }
    // The sweep line where the sensor looks now.
    if (radar.angle >= 0) {
      const [x, y] = at(radar.angle, R);
      g.strokeStyle = "rgba(90, 255, 150, 0.95)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(x, y);
      g.stroke();
      const last = radar.pts.get(radar.angle);
      g.fillStyle = "#BDF5D2";
      g.fillText(`${radar.angle}°  ${last ? (last.cm > radar.range ? lt("lab.radar.clear") : `${Math.round(last.cm)} cm`) : ""}`, 8, 14);
    } else {
      g.fillStyle = "#BDF5D2";
      g.fillText(lt("lab.radar.wait"), 8, 14);
    }
    if (alive && running) drawRadar();
  });
}

function renderBrowser() {
  requestAnimationFrame(placeRadar);
  const el = $("#browser");
  if (!el) return;
  clear(el);
  const items = [
    ...circuit.parts.map((p) => ({ id: p.id, type: p.type as string })),
    ...circuit.links.map((l) => ({ id: l.id, type: l.type as string })),
  ];
  const chev = (open: boolean) => icon(`<path d="${open ? "M5 7l4 4 4-4" : "M7 5l4 4-4 4"}" stroke="currentColor" stroke-width="1.6" fill="none"/>`, 12);
  el.classList.toggle("folded", !browser.open);
  el.append(h("button", { class: "lab-br-head", "aria-expanded": String(browser.open), onclick: () => { browser.open = !browser.open; renderBrowser(); } },
    icon(`<path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" stroke-width="1.6"/>`, 16),
    h("b", { text: lt("lab.br.title") }),
    h("span", { class: "lab-br-count", text: lt("lab.br.items", { n: items.length }) }),
    chev(browser.open)));
  placeBrowser();
  if (!browser.open) return;
  const list = h("div", { class: "lab-br-list" });
  if (!items.length) list.append(h("p", { class: "lab-muted small", text: lt("lab.br.empty") }));
  const eye = (on: boolean) => icon(on
    ? `<path d="M1.5 9s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" stroke="currentColor" stroke-width="1.4" fill="none"/><circle cx="9" cy="9" r="2.2" fill="currentColor"/>`
    : `<path d="M1.5 9s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z M3 15L15 3" stroke="currentColor" stroke-width="1.4" fill="none"/>`, 15);
  const setHidden = (ids: string[], hide: boolean) => {
    for (const id of ids) hide ? browser.hidden.add(id) : browser.hidden.delete(id);
    bench.setHidden(browser.hidden);
    renderBrowser();
  };
  for (const g of GROUPS) {
    const mine = items.filter((it) => g.types.includes(it.type));
    if (!mine.length) continue;
    const open = !browser.closed.has(g.key);
    const allHidden = mine.every((it) => browser.hidden.has(it.id));
    list.append(h("div", { class: "lab-br-group" },
      h("button", { class: "lab-br-gname", onclick: () => { open ? browser.closed.add(g.key) : browser.closed.delete(g.key); renderBrowser(); } }, chev(open), h("span", { text: lt(g.key) })),
      h("span", { class: "lab-br-n", text: String(mine.length) }),
      h("button", { class: "lab-br-eye", title: lt(allHidden ? "lab.br.show" : "lab.br.hide"), onclick: () => setHidden(mine.map((m) => m.id), !allHidden) }, eye(!allHidden))));
    if (!open) continue;
    // Number repeated names: LED 1, LED 2…
    const seen = new Map<string, number>();
    const totals = new Map<string, number>();
    for (const it of mine) totals.set(label(it.id), (totals.get(label(it.id)) ?? 0) + 1);
    for (const it of mine) {
      const name = label(it.id);
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      const hidden = browser.hidden.has(it.id);
      const prob = solved?.problems.some((pr) => pr.part === it.id);
      const p = partOf(it.id);
      list.append(h("div", { class: `lab-br-item${selected === it.id ? " on" : ""}${hidden ? " hidden" : ""}` },
        h("button", { class: "lab-br-eye", title: lt(hidden ? "lab.br.show" : "lab.br.hide"), onclick: () => setHidden([it.id], !hidden) }, eye(!hidden)),
        h("button", { class: "lab-br-name", title: lt("lab.br.goto"), onclick: () => { if (hidden) setHidden([it.id], false); select(it.id); bench.focus(it.id); } },
          p?.type === "led" ? h("i", { class: "lab-br-dot", style: `background:${p.color ?? "#FF3B4E"}` }) : linkOf(it.id)?.type === "wire" ? h("i", { class: "lab-br-dot wire", style: `background:${linkOf(it.id)!.color ?? "#E2464F"}` }) : null,
          h("span", { text: (totals.get(name) ?? 0) > 1 ? `${name} #${n}` : name }),
          prob ? h("i", { class: "lab-br-warn", text: "!", title: lt("lab.br.problem") }) : null),
        h("span", { class: "lab-br-where", text: whereShort(it.id) })));
    }
  }
  el.append(list);
  if (items.length) el.append(h("div", { class: "lab-br-foot" },
    h("span", { class: "lab-muted small", text: lt("lab.br.need", { n: items.length }) }),
    h("button", { class: "lab-chip", text: lt("lab.real.tab.shop"), onclick: () => buildForReal("shop") })));
}

// ─── Multimeter ─────────────────────────────────────────────────────────────────

function fmt(v: number, unit: string): string {
  const a = Math.abs(v);
  if (unit === "Ω") {
    if (!isFinite(v)) return "OL";
    return a >= 1e6 ? `${(v / 1e6).toFixed(2)} MΩ` : a >= 1000 ? `${(v / 1000).toFixed(2)} kΩ` : `${v.toFixed(1)} Ω`;
  }
  return `${v.toFixed(unit === "V" ? 2 : 1)} ${unit}`;
}

/** The reading, and one sentence that says what it means. */
function meterReading(): { big: string; say: string; beep?: boolean } {
  const m = ui.meter;
  if (!solved) return { big: "– – –", say: "" };
  if (m.mode === "mA") {
    if (!m.part) return { big: "– – – mA", say: lt("lab.meter.pickPart") };
    const ma = solved.currentOf(m.part);
    if (ma === null) return { big: "– – – mA", say: lt("lab.meter.noCurrent") };
    const say = ma > 30 ? lt("lab.say.tooMuch") : ma >= 0.5 ? lt("lab.say.flows") : running ? lt("lab.say.noFlow") : lt("lab.say.pressRun");
    return { big: fmt(ma, "mA"), say };
  }
  if (!m.red || !m.black) return { big: m.mode === "V" ? "– – – V" : m.mode === "ohm" ? "– – – Ω" : "– – –", say: lt(m.red ? "lab.meter.black" : "lab.meter.red") };
  if (m.mode === "V") {
    const a = solved.volts(m.red), b = solved.volts(m.black);
    if (a === null || b === null) return { big: "– – – V", say: lt("lab.meter.noBoard") };
    const v = a - b;
    const say = Math.abs(v) < 0.1 ? (running ? lt("lab.say.zero") : lt("lab.say.pressRun"))
      : v < 0 ? lt("lab.say.negative")
      : v > 4.4 ? lt("lab.say.five")
      : v > 3.0 && v < 3.6 ? lt("lab.say.three")
      : lt("lab.say.some", { v: v.toFixed(2) });
    return { big: fmt(v, "V"), say };
  }
  const ohm = solved.ohmsBetween(m.red, m.black);
  if (m.mode === "ohm") return { big: fmt(ohm, "Ω"), say: !isFinite(ohm) ? lt("lab.say.open") : ohm < 1 ? lt("lab.say.wire") : lt("lab.say.resistor", { r: fmt(ohm, "Ω") }) };
  const beep = ohm < 50;
  return { big: beep ? "•)))" : "OL", say: beep ? lt("lab.say.connected") : lt("lab.say.notConnected"), beep };
}

let lastBeep = false;
function beepSound() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 2400;
    g.gain.value = 0.04;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.18);
  } catch {
    // No sound available: the screen still says it.
  }
}

/** Which probe the next click places. */
let nextProbe: "red" | "black" = "red";
let meterPos: { x: number; y: number } | null = null;

let meterKey = "";
let probeKey = "";

/** Only the numbers changed (the circuit ran on): update the screen in place. */
function updateMeterReading(el: HTMLElement): boolean {
  const screen = el.querySelector(".lab-meter-screen");
  const say = el.querySelector(".lab-meter-say");
  if (!screen || !say) return false;
  const r = meterReading();
  if (r.beep && !lastBeep) beepSound();
  lastBeep = !!r.beep;
  screen.classList.toggle("beep", !!r.beep);
  screen.firstElementChild!.textContent = r.big;
  say.textContent = r.say;
  return true;
}

function renderMeter() {
  const el = $("#meter");
  if (!el) return;
  // Probes on parts that are gone (deleted, another project) come off.
  const exists = (r: PinRef | null) => (r && partOf(r.part) ? r : null);
  ui.meter = { ...ui.meter, red: exists(ui.meter.red), black: exists(ui.meter.black), part: ui.meter.part && (partOf(ui.meter.part) || circuit.links.some((l) => l.id === ui.meter.part)) ? ui.meter.part : null };
  const key = JSON.stringify([mode.kind === "meter", ui.meter, nextProbe, labLang()]);
  if (key === meterKey && updateMeterReading(el)) return;
  meterKey = key;
  clear(el);
  el.style.display = mode.kind === "meter" ? "" : "none";
  if (mode.kind !== "meter") {
    probeKey = "";
    bench.showProbes([]);
    return;
  }
  if (meterPos) {
    el.style.left = `${meterPos.x}px`;
    el.style.top = `${meterPos.y}px`;
    el.style.bottom = "auto";
  }
  const m = ui.meter;
  const r = meterReading();
  if (r.beep && !lastBeep) beepSound();
  lastBeep = !!r.beep;
  const modeBtn = (mm: MeterMode, text: string, title: LabKey) =>
    h("button", { class: `lab-meter-mode${m.mode === mm ? " on" : ""}`, text, title: lt(title), onclick: () => { ui.meter = { ...ui.meter, mode: mm, part: null }; nextProbe = ui.meter.red && !ui.meter.black ? "black" : "red"; renderMeter(); renderHelp(); } });
  const head = h("div", { class: "lab-meter-head", title: lt("lab.meter.drag") }, h("span", { class: "lab-grip", text: "⠿" }), h("b", { text: lt("lab.tool.meter") }), h("span", { class: "lab-grow" }),
    h("button", { class: "lab-meter-x", text: "×", title: lt("lab.meter.away"), onclick: () => setMode({ kind: "pick" }) }));
  head.addEventListener("pointerdown", (e) => startMeterDrag(e, el));
  const probeRow = (which: "red" | "black") => {
    const ref = which === "red" ? m.red : m.black;
    return h("div", { class: `lab-probe${nextProbe === which && m.mode !== "mA" ? " next" : ""}` },
      h("i", { class: which }),
      h("span", { text: ref ? `${label(ref.part)} · ${ref.pin}` : lt("lab.meter.clickPin") }),
      h("button", { class: "lab-meter-small", text: lt("lab.meter.move"), onclick: () => { nextProbe = which; renderMeter(); renderHelp(); } }));
  };
  el.append(
    head,
    h("div", { class: `lab-meter-screen${r.beep ? " beep" : ""}` }, h("b", { text: r.big })),
    h("div", { class: "lab-meter-modes" }, modeBtn("V", "V⎓", "lab.meter.modeV"), modeBtn("mA", "mA", "lab.meter.modeA"), modeBtn("ohm", "Ω", "lab.meter.modeR"), modeBtn("beep", "•)))", "lab.meter.modeBeep")),
  );
  if (m.mode === "mA") el.append(h("div", { class: "lab-probe next" }, h("i", { class: "red" }), h("span", { text: m.part ? label(m.part) : lt("lab.meter.pickPart") })));
  else el.append(probeRow("red"), probeRow("black"));
  el.append(
    h("p", { class: "lab-meter-say", text: r.say }),
    h("div", { class: "lab-meter-row" },
      h("button", { class: "lab-meter-small wide", text: lt("lab.meter.scope"), disabled: !m.red, onclick: () => {
        const pin = m.red && /^D(\d+)$/.exec(m.red.pin);
        if (pin) ui.scopePins = [...new Set([...lanes(), Number(pin[1])])].slice(-6);
        openScope();
      } }),
      h("button", { class: "lab-meter-small wide", text: lt("lab.meter.swap"), disabled: !m.red || !m.black, onclick: () => { ui.meter = { ...m, red: m.black, black: m.red }; renderMeter(); } })),
  );
  const probes: { pos: THREE.Vector3; color: number }[] = [];
  const red = m.red && pinWorld(circuit, m.red), black = m.black && pinWorld(circuit, m.black);
  if (red && m.mode !== "mA") probes.push({ pos: red, color: 0xe53935 });
  if (black && m.mode !== "mA") probes.push({ pos: black, color: 0x202226 });
  const pk = JSON.stringify(probes.map((q) => [q.pos.x, q.pos.y, q.pos.z, q.color]));
  if (pk !== probeKey) {
    probeKey = pk;
    bench.showProbes(probes);
  }
}

function startMeterDrag(e: PointerEvent, el: HTMLElement) {
  if ((e.target as Element).closest("button")) return;
  e.preventDefault();
  const host = $("#bench").getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const dx = e.clientX - box.left, dy = e.clientY - box.top;
  const move = (ev: PointerEvent) => {
    meterPos = {
      x: Math.max(0, Math.min(host.width - box.width, ev.clientX - host.left - dx)),
      y: Math.max(0, Math.min(host.height - 40, ev.clientY - host.top - dy)),
    };
    el.style.left = `${meterPos.x}px`;
    el.style.top = `${meterPos.y}px`;
    el.style.bottom = "auto";
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

function meterClick(e: { clientX: number; clientY: number }) {
  const m = ui.meter;
  if (m.mode === "mA") {
    const id = bench.pick(e);
    ui.meter = { ...m, part: id };
    if (id) bench.select(id);
  } else {
    const hit = nearestPin(e);
    if (!hit) return;
    if (nextProbe === "red") {
      ui.meter = { ...m, red: hit.ref };
      nextProbe = "black";
    } else {
      ui.meter = { ...m, black: hit.ref };
      nextProbe = "red";
    }
  }
  renderMeter();
  renderHelp();
}

// ─── Scope: any pin on the timeline ─────────────────────────────────────────────

function lanes(): number[] {
  return ui.scopePins ?? programOf(circuit).pins;
}

function openScope() {
  ui.codeOpen = true;
  renderCode();
  document.getElementById("timeline")?.scrollIntoView({ block: "nearest" });
}

// ─── Notes on the bench ─────────────────────────────────────────────────────────

function renderNotes() {
  const layer = $("#notes");
  if (!layer) return;
  clear(layer);
  for (const n of circuit.notes ?? []) {
    const el = h("div", { class: "lab-note-pin", "data-id": n.id },
      h("span", { text: n.text }),
      h("button", { class: "lab-note-x", text: "×", title: lt("lab.delete"), onclick: () => change((c) => { c.notes = (c.notes ?? []).filter((x) => x.id !== n.id); }) }));
    layer.append(el);
  }
  placeNotes();
}

function placeNotes() {
  const layer = document.getElementById("notes");
  if (!layer || !bench) return;
  const box = layer.getBoundingClientRect();
  for (const el of layer.children as HTMLCollectionOf<HTMLElement>) {
    const n = (circuit.notes ?? []).find((x) => x.id === el.dataset.id);
    if (!n) continue;
    const s = bench.screen(new THREE.Vector3(n.x, 2, n.z));
    el.style.transform = `translate(${s.x - box.left}px, ${s.y - box.top}px)`;
  }
}

function noteDialog(at: THREE.Vector3) {
  const input = h("textarea", { class: "lab-input", rows: 3, maxlength: 200 }) as HTMLTextAreaElement;
  const add = () => {
    const text = input.value.trim();
    if (!text) return closeModal();
    const id = newId(circuit, "note");
    change((c) => { c.notes = [...(c.notes ?? []), { id, x: at.x, z: at.z, text }]; });
    closeModal();
    setMode({ kind: "pick" });
  };
  modal(h("b", { class: "lab-modal-title", text: lt("lab.tool.note") }), input,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: closeModal }), h("button", { class: "lab-chip pink", text: lt("lab.add"), onclick: add })));
  setTimeout(() => input.focus(), 30);
}

// ─── Charts (calculators) ───────────────────────────────────────────────────────

const BAND_COLORS: [LabKey, string][] = [["lab.c.black", "#111"], ["lab.c.brown", "#6B3E1E"], ["lab.c.red", "#C62828"], ["lab.c.orange", "#EF6C00"], ["lab.c.yellow", "#F9C80E"], ["lab.c.green", "#2E7D32"], ["lab.c.blue", "#1565C0"], ["lab.c.violet", "#6A1B9A"], ["lab.c.grey", "#757575"], ["lab.c.white", "#EEE"]];
const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

function chartsDialog() {
  const out = (el: HTMLElement, text: string) => { el.textContent = text; };
  const num = (v: string, ph: string) => h("input", { class: "lab-input small", type: "number", value: v, placeholder: ph, step: "any" }) as HTMLInputElement;

  // Ohm's law: fill two, get the third.
  const V = num("5", "V"), I = num("", "mA"), R = num("220", "Ω");
  const ohmOut = h("b", { class: "lab-calc-out" });
  const ohm = () => {
    const v = parseFloat(V.value), i = parseFloat(I.value) / 1000, r = parseFloat(R.value);
    if (!isNaN(v) && !isNaN(r) && isNaN(i)) out(ohmOut, `I = ${((v / r) * 1000).toFixed(1)} mA`);
    else if (!isNaN(v) && !isNaN(i) && isNaN(r)) out(ohmOut, `R = ${(v / i).toFixed(0)} Ω`);
    else if (!isNaN(i) && !isNaN(r) && isNaN(v)) out(ohmOut, `V = ${(i * r).toFixed(2)} V`);
    else out(ohmOut, lt("lab.c.ohmHint"));
  };
  for (const x of [V, I, R]) x.addEventListener("input", ohm);

  // LED resistor.
  const sup = num("5", "V"), vf = num("2", "V"), ma = num("15", "mA");
  const ledOut = h("b", { class: "lab-calc-out" });
  const led = () => {
    const r = (parseFloat(sup.value) - parseFloat(vf.value)) / (parseFloat(ma.value) / 1000);
    if (!(r > 0)) return out(ledOut, "—");
    const decade = Math.pow(10, Math.floor(Math.log10(r)));
    const std = [...E12.map((e) => (e * decade) / 10), ...E12.map((e) => e * decade)].find((x) => x >= r - 1e-9) ?? r;
    out(ledOut, lt("lab.c.ledOut", { r: Math.round(r), std: ohms(Math.round(std)) }));
  };
  for (const x of [sup, vf, ma]) x.addEventListener("input", led);

  // Resistor colour bands (4 bands).
  const bandSel = (start: number, digits: boolean) => {
    const s = h("select", { class: "lab-select" }) as HTMLSelectElement;
    BAND_COLORS.forEach(([k], i) => { if (digits || i < 7) s.append(h("option", { value: String(i), text: lt(k) })); });
    s.value = String(start);
    return s;
  };
  const b1 = bandSel(2, true), b2 = bandSel(2, true), b3 = bandSel(1, false);
  const bandOut = h("b", { class: "lab-calc-out" });
  const sw = (s: HTMLSelectElement) => h("i", { class: "lab-band", style: `background:${BAND_COLORS[Number(s.value)][1]}` });
  const bandArt = h("div", { class: "lab-resistor-art" });
  const bands = () => {
    const v = (Number(b1.value) * 10 + Number(b2.value)) * Math.pow(10, Number(b3.value));
    out(bandOut, `${ohms(v)} ±5%`);
    clear(bandArt);
    bandArt.append(sw(b1), sw(b2), sw(b3), h("i", { class: "lab-band", style: "background:#C9A227" }));
  };
  for (const x of [b1, b2, b3]) x.addEventListener("change", bands);
  ohm(); led(); bands();
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.tool.charts") }),
    h("div", { class: "lab-calc" }, h("b", { text: lt("lab.c.ohm") }), h("span", { class: "lab-muted small", text: "V = I × R" }),
      h("div", { class: "lab-row" }, h("label", {}, "V ", V), h("label", {}, "mA ", I), h("label", {}, "Ω ", R)), ohmOut),
    h("div", { class: "lab-calc" }, h("b", { text: lt("lab.c.led") }), h("span", { class: "lab-muted small", text: lt("lab.c.ledHow") }),
      h("div", { class: "lab-row" }, h("label", {}, `${lt("lab.c.supply")} `, sup), h("label", {}, "LED V ", vf), h("label", {}, "mA ", ma)), ledOut),
    h("div", { class: "lab-calc" }, h("b", { text: lt("lab.c.bands") }), bandArt, h("div", { class: "lab-row" }, b1, b2, b3), bandOut),
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })),
  );
}

// ─── Test Bench ─────────────────────────────────────────────────────────────────

function testBenchDialog() {
  const list = h("div", { class: "lab-tests" });
  const draw = () => {
    clear(list);
    if (ui.testing) list.append(h("p", { class: "lab-muted", text: lt("lab.t.running") }));
    else if (!ui.tests) list.append(h("p", { class: "lab-muted", text: lt("lab.t.intro", { file: programOf(circuit).file }) }));
    else {
      const ok = ui.tests.filter((t) => t.ok).length;
      list.append(h("p", { class: ok === ui.tests.length ? "lab-pass" : "lab-muted", text: lt("lab.t.score", { ok, n: ui.tests.length }) }));
      for (const t of ui.tests)
        list.append(h("div", { class: `lab-test${t.ok ? " ok" : " bad"}` }, h("i", { text: t.ok ? "✓" : "✗" }),
          h("div", {}, h("b", { text: lt(t.name, t.vars) }), !t.ok && t.hint ? h("span", { text: lt(t.hint, t.vars) }) : null)));
    }
  };
  const run = async () => {
    ui.testing = true;
    draw();
    try {
      ui.tests = await runTests(clone(circuit), label);
    } finally {
      ui.testing = false;
      draw();
    }
  };
  draw();
  modal(h("b", { class: "lab-modal-title", text: `${lt("lab.tool.testbench")} · ${projectTitle()}` }), list,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.shop.close"), onclick: closeModal }), h("button", { class: "lab-chip pink", text: lt("lab.t.run"), onclick: () => void run() })));
  void run();
}

// ─── Picture and shortcuts ──────────────────────────────────────────────────────

async function savePicture() {
  const url = bench.snapshot();
  bench.select(selected);
  await savePng(projectTitle(), url, "lab.photo.saved");
}

async function savePng(name: string, url: string, done: LabKey) {
  if (!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
    const a = h("a", { href: url, download: `${name}.png` }) as HTMLAnchorElement;
    a.click();
    return;
  }
  try {
    const bin = atob(url.split(",")[1]);
    const bytes = new Array<number>(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const where = await Bridge.labSaveImage(name, bytes);
    toast(lt(done, { where }));
  } catch (e) {
    toast(String(e));
  }
}

// ─── Schematic: the circuit as electronics books draw it ────────────────────────

/** A part's name, numbered when there are several the same ("Resistor 220 Ω #2"). */
function numberedName(id: string): string {
  const name = label(id);
  const same = [...circuit.parts.map((p) => p.id), ...circuit.links.map((l) => l.id)].filter((x) => label(x) === name);
  return same.length > 1 ? `${name} #${same.indexOf(id) + 1}` : name;
}

async function saveText(name: string, ext: "svg" | "csv", data: string, mime: string) {
  if (!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: mime }));
    a.download = `${name}.${ext}`;
    document.body.append(a);
    a.click();
    a.remove();
    return;
  }
  try {
    toast(lt("lab.sch.saved", { where: await Bridge.labSaveText(name, ext, data) }));
  } catch (e) {
    toast(String(e));
  }
}

function svgToPng(svg: string, w: number, h: number, done: (url: string) => void) {
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement("canvas");
    cv.width = w * 2;
    cv.height = h * 2;
    const ctx = cv.getContext("2d")!;
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);
    done(cv.toDataURL("image/png"));
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function schematicDialog() {
  const sch = drawSchematic(circuit, { name: numberedName, arduino: "Arduino", nc: lt("lab.sch.nc") });
  if (!sch) {
    toast(lt("lab.sch.empty"));
    return;
  }
  let tab: "draw" | "list" = "draw";
  const tabs = h("div", { class: "lab-pcb-tabs" });
  const body = h("div", { class: "lab-pcb-body" });
  const base = `${projectTitle()} - ${lt("lab.sch.title")}`;
  const draw = () => {
    clear(tabs);
    clear(body);
    for (const [k, key] of [["draw", "lab.sch.tab"], ["list", "lab.pcb.list"]] as const)
      tabs.append(h("button", { class: `lab-pcb-tab${tab === k ? " on" : ""}`, text: lt(key) + (k === "list" ? ` (${sch.nets.length})` : ""), onclick: () => { tab = k; draw(); } }));
    if (tab === "draw") {
      const pic = h("div", { class: "lab-pcb-plan lab-sch" });
      pic.innerHTML = sch.svg;
      body.append(pic, h("p", { class: "lab-muted small", text: lt("lab.sch.how") }));
    } else {
      const ol = h("ol", { class: "lab-pcb-list" });
      for (const n of sch.nets) ol.append(h("li", {}, h("b", { style: `color:${n.color === "#1B1F24" ? "var(--text)" : n.color}`, text: n.name }), h("span", { text: n.members.join("  ·  ") })));
      body.append(ol);
    }
  };
  draw();
  const print = () => {
    tab = "draw";
    draw();
    document.body.classList.add("print-plan");
    window.addEventListener("afterprint", () => document.body.classList.remove("print-plan"), { once: true });
    window.print();
  };
  const box = modal(
    h("div", { class: "lab-row" }, h("b", { class: "lab-modal-title", text: `${lt("lab.sch.title")} · ${projectTitle()}` }), h("span", { class: "lab-grow" }),
      h("button", { class: "lab-meter-x dark", text: "×", title: lt("lab.shop.close"), onclick: closeModal })),
    h("p", { class: "lab-muted", text: lt("lab.sch.intro") }),
    tabs, body,
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip pink", text: lt("lab.sch.svg"), onclick: () => void saveText(base, "svg", sch.svg, "image/svg+xml") }),
      h("button", { class: "lab-chip", text: lt("lab.sch.png"), onclick: () => svgToPng(sch.svg, sch.width, sch.height, (url) => void savePng(base, url, "lab.photo.saved")) }),
      h("button", { class: "lab-chip", text: lt("lab.sch.csv"), onclick: () => void saveText(`${projectTitle()} - ${lt("lab.pcb.list")}`, "csv", netsCsv(sch.nets), "text/csv") }),
      h("button", { class: "lab-chip", text: lt("lab.pcb.print"), onclick: print })),
  );
  box.classList.add("wide");
}

// ─── Make it permanent: perfboard plan and wiring list ─────────────────────────

const LEG_WORDS: Record<string, string> = { E: "E", C: "C", R: "R", G: "G", B: "B", A: "+", K: "−", "1a": "1", "1b": "1", "2a": "2", "2b": "2", P: "+", N: "−" };

function pcbDialog() {
  const plan = perfboardPlan(circuit, {
    part: label,
    leg: (_type, leg) => `(${LEG_WORDS[leg] ?? leg})`,
    line: (n) => lt("lab.pcb.net", { n }),
    trace: lt("lab.pcb.trace"),
    jumper: lt("lab.pcb.jumper"),
    toArduino: lt("lab.pcb.toArduino"),
  });
  if (!plan) {
    toast(lt("lab.pcb.empty"));
    return;
  }
  let tab: "plan" | "list" = "plan";
  const body = h("div", { class: "lab-pcb-body" });
  const tabs = h("div", { class: "lab-pcb-tabs" });
  const draw = () => {
    clear(tabs);
    clear(body);
    for (const [k, key] of [["plan", "lab.pcb.plan"], ["list", "lab.pcb.list"]] as const)
      tabs.append(h("button", { class: `lab-pcb-tab${tab === k ? " on" : ""}`, text: lt(key), onclick: () => { tab = k; draw(); } }));
    if (tab === "plan") {
      const pic = h("div", { class: "lab-pcb-plan" });
      pic.innerHTML = plan.svg;
      body.append(pic, h("p", { class: "lab-muted lab-pcb-steps", text: lt("lab.pcb.steps") }));
    } else {
      const ol = h("ol", { class: "lab-pcb-list" });
      plan.lines.forEach((items, i) => ol.append(h("li", {}, h("b", { text: lt("lab.pcb.net", { n: i + 1 }) }), h("span", { text: items.join("  ·  ") }))));
      body.append(ol);
    }
  };
  const save = () => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = plan.width;
      cv.height = plan.height;
      cv.getContext("2d")!.drawImage(img, 0, 0);
      void savePng(`${projectTitle()} - ${lt("lab.pcb.plan")}`, cv.toDataURL("image/png"), "lab.pcb.saved");
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(plan.svg)}`;
  };
  const print = () => {
    document.body.classList.add("print-plan");
    window.addEventListener("afterprint", () => document.body.classList.remove("print-plan"), { once: true });
    window.print();
  };
  draw();
  const box = modal(
    h("b", { class: "lab-modal-title", text: `${lt("lab.pcb.title")} · ${projectTitle()}` }),
    h("p", { class: "lab-muted", text: lt("lab.pcb.intro") }),
    tabs, body,
    h("div", { class: "lab-row end" },
      h("button", { class: "lab-chip", text: lt("lab.shop.close"), onclick: closeModal }),
      h("button", { class: "lab-chip", text: lt("lab.pcb.print"), onclick: print }),
      h("button", { class: "lab-chip pink", text: lt("lab.pcb.download"), onclick: save })),
  );
  box.classList.add("wide");
}

const SHORTCUTS: [string, LabKey][] = [
  ["Esc", "lab.tool.pick"], ["W", "lab.tool.wire"], ["R", "lab.tool.turn"], ["Ctrl+D", "lab.tool.copy"], ["Del", "lab.tool.delete"],
  ["Ctrl+Z", "lab.tool.undo"], ["Ctrl+Y", "lab.tool.redo"], ["N", "lab.tool.note"], ["J", "lab.tool.meter"], ["G", "lab.tool.hand"],
  ["K", "lab.tool.charts"], ["X", "lab.tool.xray"], ["I", "lab.tool.wireframe"], ["F", "lab.tool.full"], ["H", "lab.fit"], ["T", "lab.tool.testbench"], ["P", "lab.tool.pcb"], ["B", "lab.br.title"], ["E", "lab.sch.title"],
  ["Space", "lab.run"], ["Ctrl+S", "lab.save"], ["?", "lab.tool.keys"],
];

function shortcutsDialog() {
  const t = h("table", { class: "lab-table" });
  for (const [k, key] of SHORTCUTS) t.append(h("tr", {}, h("td", {}, h("kbd", { text: k })), h("td", { text: lt(key) })));
  modal(h("b", { class: "lab-modal-title", text: lt("lab.tool.keys") }), t, h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })));
}

function renderHelp() {
  const el = $("#help");
  if (!el) return;
  el.textContent =
    mode.kind === "meter" ? lt("lab.help.meter")
    : mode.kind === "hand" ? lt("lab.help.hand")
    : mode.kind === "note" ? lt("lab.help.note")
    : mode.kind === "place" ? lt("lab.help.place")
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
  const dir = (view: View, text: string, cls: string) => h("button", { class: `lab-dir ${cls}${v === view ? " on" : ""}`, text, title: lt(`lab.view.${view}` as LabKey), onclick: () => lookFrom(() => bench.setView(view)) });
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ring.setAttribute("viewBox", "0 0 172 172");
  ring.setAttribute("class", "lab-ring");
  ring.innerHTML = `<circle cx="86" cy="86" r="70" fill="#1F2A3A" stroke="#33415A" stroke-width="2"/><circle cx="86" cy="86" r="48" fill="none" stroke="#2A3647" stroke-dasharray="3 5"/><path d="M86 22v10M86 140v10M22 86h10M140 86h10" stroke="#46556C" stroke-width="2"/><g transform="rotate(${v ? NEEDLE[v] : 0} 86 86)" opacity="${v ? 1 : 0.25}"><path d="M86 40L93 86H79Z" fill="#FF6F86"/><path d="M86 132L93 86H79Z" fill="#46556C"/></g>`;
  const L = (k: string) => lt(`lab.view.${k}` as LabKey).slice(0, 1);
  c.append(
    h("div", { class: "lab-compass-head" }, h("span", { text: lt("lab.look") }), h("b", { text: v ? lt(`lab.view.${v}` as LabKey) : lt("lab.view.free") }),
      h("button", { class: "lab-fold small", text: "–", title: lt("lab.fold"), onclick: () => { ui.compassFolded = true; renderCompass(); } })),
    h("div", { class: "lab-dial" }, ring, dir("n", L("n"), "n"), dir("s", L("s"), "s"), dir("w", L("w"), "w"), dir("e", L("e"), "e"),
      h("button", { class: `lab-dir top${v === "top" ? " on" : ""}`, text: lt("lab.view.top"), onclick: () => lookFrom(() => bench.setView("top")) })),
    h("div", { class: "lab-row" },
      h("button", { class: `lab-chip${v === "home" ? " on" : ""}`, text: lt("lab.view.home"), onclick: () => lookFrom(() => bench.setView("home")) }),
      h("button", { class: `lab-chip${v === "eye" ? " on" : ""}`, text: lt("lab.view.eye"), onclick: () => lookFrom(() => bench.setView("eye")) })),
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", text: "−", onclick: () => bench.zoom(1.25) }),
      h("button", { class: "lab-chip wide", text: lt("lab.fit"), onclick: () => lookFrom(() => bench.fit()) }),
      h("button", { class: "lab-chip", text: "+", onclick: () => bench.zoom(0.8) })),
  );
}

/** Move the camera; on a phone, fold the compass so the bench is visible. */
function lookFrom(go: () => void) {
  go();
  if (PHONE.matches) {
    ui.compassFolded = true;
    renderCompass();
  }
}

// ─── Mission card (ready projects) ─────────────────────────────────────────────

function renderMission() {
  renderMissionCard();
  requestAnimationFrame(placeBrowser);
}

function renderMissionCard() {
  const m = $("#mission");
  if (!m) return;
  clear(m);
  m.classList.remove("lab-c-testbar");
  const lesson = courseTestLesson();
  if (lesson) return renderTestBar(m, lesson);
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
  const key = (k: "s" | "h", n: number) => (r.texts ? (k === "s" ? r.texts.steps : r.texts.hints)[n - 1] ?? "" : lt(`lab.p.${r.id}.${k}${n}` as LabKey));
  const hasButton = circuit.parts.some((p) => p.type === "button");
  // While a sensor project runs, say what to do with it (its last tip), not just "watch".
  const hasSensor = circuit.parts.some((p) => ["ldr", "pir", "mic", "tmp", "sonar", "turret", "dht", "bmp", "pot", "f450", "mod"].includes(p.type)) || r.id === "melody" || r.id === "serial_commands";
  // A plan from the Project Builder: its summary while it runs.
  if (r.texts && running && done) {
    m.append(h("div", { class: "lab-mission-head" }, h("span", { class: "lab-kicker", text: lt("lab.mission") }), h("span", { class: "lab-muted", text: r.texts.title })),
      h("b", { class: "lab-mission-text", text: r.texts.learn || lt("lab.mission.running") }));
    return;
  }
  const text = step === 0 ? lt("lab.mission.start") : running && done ? (hasButton ? lt("lab.mission.pressButton") : hasSensor ? key("h", total) : lt("lab.mission.running")) : done ? (circuit.parts.some((p) => p.type === "f450") ? key("h", total) : circuit.parts.some((p) => p.type === "uno") ? lt("lab.mission.done") : lt("lab.mission.doneNoCode")) : key("s", step);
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
    const pr = project as Extract<Project, { kind: "ready" }>;
    ui.guideCheck = null;
    // Building it yourself: the bench stays as you made it; only the step moves on.
    if (pr.diy && to > 0) {
      project = { ...pr, step: to };
      ui.guideOpen = true;
      renderMission();
      renderGuide();
      return;
    }
    history.push(clone(circuit));
    project = { ...pr, step: to };
    // A plan's steps say where each wire goes: keep that open while guiding.
    ui.hintOpen = !!r.texts;
    setCircuit(circuitAt(r, to, (project as Extract<Project, { kind: "ready" }>).fixed), to > step);
    const f = r.steps[to - 1]?.focus;
    if (to > step && f) setTimeout(() => select(f), 520);
  };
  const row = h("div", { class: "lab-row" });
  if (step > 0) row.append(h("button", { class: "lab-chip", text: lt("lab.back"), onclick: () => go(step - 1) }));
  if (!done) row.append(h("button", { class: "lab-chip pink", text: step === 0 ? lt("lab.start") : lt("lab.next"), onclick: () => go(step + 1) }));
  if (step > 0) row.append(h("button", { class: "lab-chip", text: ui.hintOpen ? lt("lab.hideHint") : lt("lab.hint"), onclick: () => { ui.hintOpen = !ui.hintOpen; renderMission(); } }));
  if (step > 0 && r.steps[step - 1]) row.append(h("button", { class: "lab-chip", text: lt("lab.showMe"), onclick: () => bench.focus(r.steps[Math.min(step, total) - 1].focus) }));
  if (step > 0) row.append(h("button", { class: `lab-chip${ui.guideOpen ? " on" : ""}`, text: lt("lab.g.picture"), onclick: () => { ui.guideOpen = !ui.guideOpen; renderMission(); renderGuide(); } }));
  m.append(row);
  if (r.film) m.append(h("button", { class: "lab-chip amber lab-film-open", text: `🎬 ${lt("lab.film.watch")}`, onclick: () => buildGuide.open(r) }));
  renderGuide();
  if (done) m.append(h("button", { class: "lab-link", text: lt("lab.mission.again"), onclick: () => go(0) }));
}

// ─── "Try it in the Test room": offered while the code runs, when there is one ──

function renderRoomOffer() {
  let el = document.getElementById("room-offer");
  const kind = roomKind();
  const show = running && !!kind && !room?.isOpen;
  if (!show || !kind) {
    el?.remove();
    return;
  }
  if (!el) {
    el = h("button", { class: "lab-room-offer", id: "room-offer", onclick: () => toggleRoom() });
    $("#bench").append(el);
  }
  clear(el);
  el.append(h("span", { text: "🧪" }), h("span", {}, h("b", { text: lt("lab.offer.title") }), h("span", { text: lt(`lab.offer.${kind}` as LabKey) })));
}

// ─── The step picture: take this, put it there; check my work ──────────────────

function renderGuide() {
  let g = document.getElementById("guide");
  const pr = project.kind === "ready" ? project : null;
  const show = !!pr && pr.step > 0 && pr.step <= pr.ready.steps.length && ui.guideOpen && !running;
  if (!show || !pr) {
    g?.remove();
    return;
  }
  if (!g) {
    g = h("div", { class: "lab-guide", id: "guide" });
    $("#bench").append(g);
  }
  clear(g);
  const r = pr.ready, step = pr.step;
  const before = circuitAt(r, step - 1, pr.fixed), after = circuitAt(r, step, pr.fixed);
  const say = (k: string, v?: Record<string, string | number>) => lt(k as LabKey, v);
  const name = nameIn(after);
  const lines = stepInstructions(before, after, name, say);
  const fresh = new Set(r.steps[step - 1]?.add ?? []);
  const pic = h("div", { class: "lab-guide-pic" });
  pic.innerHTML = stepPicture(after, fresh, name);
  pic.title = lt("lab.g.bigger");
  // Click: the picture full size, to see every hole.
  pic.addEventListener("click", () => {
    const big = h("div", { class: "lab-guide-big" });
    big.innerHTML = pic.innerHTML;
    modal(big, h("ol", { class: "lab-guide-list" }, ...lines.map((x) => h("li", { text: x }))), h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })));
  });
  const check = ui.guideCheck?.step === step ? ui.guideCheck : null;
  const result = check
    ? h("div", { class: `lab-guide-result ${check.ok ? "ok" : "bad"}` }, h("b", { text: check.ok ? lt("lab.g.ok") : lt("lab.g.notYet") }), ...check.issues.map((x) => h("p", { text: `• ${x}` })))
    : null;
  const last = step >= r.steps.length;
  g.append(
    h("div", { class: "lab-guide-head" }, h("span", { class: "lab-kicker", text: lt("lab.mission.step", { n: step, total: r.steps.length }) }),
      h("span", { class: "lab-grow" }),
      h("button", { class: "lab-fold", text: "×", title: lt("lab.shop.close"), onclick: () => { ui.guideOpen = false; renderGuide(); renderMission(); } })),
    pic,
    h("ol", { class: "lab-guide-list" }, ...lines.map((x) => h("li", { text: x }))),
    ...(result ? [result] : []),
    h("div", { class: "lab-row" },
      ...(pr.diy ? [h("button", { class: "lab-chip pink", text: lt("lab.g.checkWork"), onclick: () => {
        ui.guideCheck = { step, ...checkStep(after, circuit, name, say) };
        renderGuide();
      } })] : []),
      h("button", { class: "lab-chip", text: pr.diy ? lt("lab.g.doIt") : lt("lab.g.buildSelf"), onclick: () => {
        if (pr.diy) {
          // Do this step for me: the bench becomes exactly what the step shows.
          history.push(clone(circuit));
          setCircuit(after, true);
          ui.guideCheck = { step, ok: true, issues: [] };
        } else {
          project = { ...pr, diy: true, step };
          // Building it yourself from here: the bench goes back to before this step.
          history.push(clone(circuit));
          setCircuit(before, false);
          ui.guideCheck = null;
        }
        renderMission();
        renderGuide();
      } }),
      ...(pr.diy && check?.ok && !last ? [h("button", { class: "lab-chip pink", text: lt("lab.next"), onclick: () => {
        project = { ...pr, step: step + 1 };
        ui.guideCheck = null;
        renderMission();
        renderGuide();
      } })] : []),
    ),
  );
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
  // Something burned out: what happened, and how to come back from it.
  const gone = [...burnt].filter((id) => partOf(id));
  if (gone.length) {
    const id = burnNote && gone.includes(burnNote.id) ? burnNote.id : gone[0];
    r.append(h("div", { class: "lab-burn" },
      h("b", { text: lt("lab.burn.title", { part: label(id) }) }),
      h("p", { text: lt("lab.burn.why", { mA: Math.round(burnNote?.id === id ? burnNote.mA : BURN_MA) }) }),
      h("p", { text: lt("lab.burn.fix") }),
      h("div", { class: "lab-row" },
        h("button", { class: "lab-chip pink", text: lt("lab.burn.replace"), onclick: () => replacePart(id) }),
        h("button", { class: "lab-chip", text: lt("lab.showMe"), onclick: () => bench.focus(id) }))));
  }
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
      h("button", { class: "lab-chip ghost", text: lt("lab.explain"), disabled: emeryBusy || !selected, onclick: () => void askEmery("part") }),
      h("button", { class: "lab-chip ghost", text: lt("lab.chat.open"), onclick: () => { chat.open = !chat.open; renderChat(); } })),
    h("span", { class: "lab-muted small", text: lt("lab.needsNet") }),
  ));
}

/** A stepper's live numbers in "This part". */
function fillStepper(el: HTMLElement, s: ReturnType<typeof steppers.state.get>) {
  clear(el);
  const stat = (k: string, v: string) => el.append(h("div", {}, h("span", { text: k }), h("b", { text: v })));
  const turns = (s?.angle ?? 0) / 360;
  stat(lt("lab.step.angle"), `${(((s?.angle ?? 0) % 360) + 360) % 360 < 0.05 ? 0 : ((((s?.angle ?? 0) % 360) + 360) % 360).toFixed(1)}°`);
  stat(lt("lab.step.turns"), turns.toFixed(2));
  stat(lt("lab.step.steps"), String(Math.round(s?.steps ?? 0)));
  // Which way: ↻ forward (positive steps), ↺ back.
  stat(lt("lab.step.rpm"), `${Math.abs(s?.rpm ?? 0).toFixed(1)}${(s?.rpm ?? 0) > 0.05 ? " ↻" : (s?.rpm ?? 0) < -0.05 ? " ↺" : ""}`);
  if (s?.dir === undefined) stat(lt("lab.step.coils"), s ? "ABCD".split("").filter((_, i) => s.coils[i]).join(" ") || "—" : "—");
  if (s?.stuck) el.append(h("div", { class: "lab-muted small", text: lt(s.stuck === "order" ? "lab.step.order" : "lab.step.fast") }));
}

/** Refresh the stepper numbers if its panel is open (cheap: no full redraw). */
function stepperPanel(id: string) {
  const el = document.getElementById(`stepper-${id}`);
  if (el) fillStepper(el, steppers.state.get(id));
}

/** The controls of a kit module in "This part": what the sensor feels, or what the output does. */
function modControls(p: Placed, box: HTMLElement) {
  const def = moduleDef(p.kind);
  if (!def) return;
  const m = solved?.modules.get(p.id);
  const stats = h("div", { class: "lab-stats" });
  const stat = (k: string, v: string) => stats.append(h("div", {}, h("span", { text: k }), h("b", { text: v })));
  const pinNote = (pin: string) => {
    // A header pin is the breadboard hole it sits in.
    const ins = insertion(circuit, p);
    const ref = def.terms?.[pin] || def.wired ? { part: p.id, pin } : ins?.[pin];
    const v = ref ? solved?.volts(ref) : null;
    return v === null || v === undefined ? "—" : `${v.toFixed(2)} V`;
  };
  // The setting is 0–1; it shows as min + setting × scale (−90…90°, −10…50 °C…).
  const slider = (key: string, get: () => number, put: (q: Placed, n: number) => void, scale = 100, unit = "%", min = 0) => {
    const shown = (v: number) => Math.round(min + v * scale);
    const r = h("input", { type: "range", min: String(Math.round(min)), max: String(Math.round(min + scale)), value: String(shown(get())), class: "lab-range wide" }) as HTMLInputElement;
    const out = h("b", { class: "lab-mono", text: `${shown(get())} ${unit}` });
    r.addEventListener("input", () => {
      out.textContent = `${r.value} ${unit}`;
      const q = circuit.parts.find((x) => x.id === p.id);
      if (q) put(q, (Number(r.value) - min) / scale);
      resolve();
    });
    r.addEventListener("change", () => { dirty = true; renderTop(); });
    box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: key }), r, out));
  };
  /** A button that is "on" while held down (a finger on the touch pad, a knock). */
  const hold = (text: string) => {
    const b = h("button", { class: `lab-chip wide${pressed.has(p.id) ? " pink" : ""}`, text });
    const down = (e: Event) => { e.preventDefault(); pressed.add(p.id); b.classList.add("pink"); resolve(); };
    const up = () => { if (!pressed.delete(p.id)) return; b.classList.remove("pink"); resolve(); };
    b.addEventListener("pointerdown", down);
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, up);
    box.append(h("div", { class: "lab-row" }, b));
  };
  if (def.chip === "oled") {
    // What the screen got: nothing at all is the usual sign of a wrong address or display() forgotten.
    const o = oleds.get(p.id);
    const stats = h("div", { class: "lab-stats" });
    const stat = (k: string, v: string) => stats.append(h("div", {}, h("span", { text: k }), h("b", { text: v })));
    stat(lt("lab.oled.addr"), "0x3C");
    stat(lt("lab.oled.state"), !running ? "—" : !o?.spoken ? lt("lab.oled.silent") : !o.on ? lt("lab.oled.off") : !o.pump ? lt("lab.oled.noPump") : lt("lab.on"));
    box.append(stats);
    if (running && o && !o.spoken) box.append(h("div", { class: "lab-muted small", text: lt("lab.oled.silentHint") }));
    if (running && o?.spoken && o.on && !o.pump) box.append(h("div", { class: "lab-muted small", text: lt("lab.oled.pumpHint") }));
    return;
  }
  if (def.chip === "irrecv") {
    // The kit's remote: hold a key to send it (and its repeats) while the code runs.
    const remote = h("div", { class: "lab-remote" });
    IR_KEYS.forEach((row, r) => row.forEach(([label, command]) => {
      const b = h("button", { class: `lab-rkey${r < 1 ? " top" : r < 4 ? " mid" : ""}`, text: label });
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.classList.add("on"); irPress(p.id, label, command, true); });
      for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, () => { if (!b.classList.contains("on")) return; b.classList.remove("on"); irPress(p.id, label, command, false); });
      remote.append(b);
    }));
    const info = h("div", { class: "lab-stats", id: `ir-${p.id}` });
    box.append(remote, info);
    irPanel(p.id);
    return;
  }
  if (def.chip === "stepper" || def.chip === "stepdir") {
    // Where the shaft is, how fast it turns, and why it might only shake.
    const s = steppers.state.get(p.id);
    const live = h("div", { class: "lab-stats", id: `stepper-${p.id}` });
    box.append(live);
    fillStepper(live, s);
    return;
  }
  if (def.chip === "keypad") {
    // The 16 keys as buttons: hold one to press it (on a phone too).
    const grid = h("div", { class: "lab-keypad" });
    KEYPAD_LABELS.forEach((row, r) => [...row].forEach((ch, c) => {
      const b = h("button", { class: `lab-key${keypads.down.has(`${p.id}#${r}${c}`) ? " on" : ""}${/[A-D]/.test(ch) ? " letter" : ""}`, text: ch });
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.classList.add("on"); padPress(p.id, r, c, true); });
      for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, () => { if (!keypads.down.has(`${p.id}#${r}${c}`)) return; b.classList.remove("on"); padPress(p.id, r, c, false); });
      grid.append(b);
    }));
    box.append(grid, h("span", { class: "lab-muted small", text: lt("lab.keypad.hint") }));
    return;
  }
  if (def.joystick) {
    slider("X", () => p.value ?? 0.5, (q, n) => (q.value = n), 100, "%");
    slider("Y", () => p.value2 ?? 0.5, (q, n) => (q.value2 = n), 100, "%");
    hold(lt("lab.mod.press"));
    stat("VRX", pinNote("VRX"));
    stat("VRY", pinNote("VRY"));
    stat("SW", pressed.has(p.id) ? "GND" : lt("lab.mod.open"));
  } else if (def.sense) {
    const label = lt(`lab.mod.${def.kind}.label` as LabKey);
    if (def.sense.ctl === "slider") slider(label, () => p.value ?? def.sense!.start ?? 0, (q, n) => (q.value = n), def.sense.scale ?? 100, def.sense.unit ?? "%", def.sense.min ?? 0);
    if (def.sense2) slider(lt(`lab.mod.${def.kind}.label2` as LabKey), () => p.value2 ?? def.sense2!.start ?? 0, (q, n) => (q.value2 = n), def.sense2.scale ?? 100, def.sense2.unit ?? "%", def.sense2.min ?? 0);
    else if (def.sense.ctl === "hold") hold(label);
    else {
      const on = (p.value ?? 0) >= 0.5;
      box.append(h("div", { class: "lab-row" }, h("button", { class: `lab-chip wide${on ? " pink" : ""}`, text: `${on ? "✓ " : ""}${label}`, onclick: () => change((cc) => { const q = cc.parts.find((x) => x.id === p.id); if (q) q.value = on ? 0 : 1; }) })));
    }
    if (def.sense.digital) stat(def.sense.digital.pin, pinNote(def.sense.digital.pin));
    if (def.sense.analog) stat(def.sense.analog.pin, pinNote(def.sense.analog.pin));
    if (def.variable) stat("Ω", (() => { const o = def.variable!.ohms(p.value ?? 0); return o >= 1e6 ? "> 1 MΩ" : ohms(Math.round(o)); })());
  } else if (def.out) {
    def.out.inputs.forEach((pin, i) => stat(pin, `${pinNote(pin)} · ${(m?.levels[i] ?? 0) > 0.5 ? lt("lab.on") : lt("lab.off")}`));
    if (def.kind === "relay") stat("COM", (m?.levels[0] ?? 0) > 0.5 ? "→ NO" : "→ NC");
  }
  if (def.meter) {
    const mr = solved?.meterReads.get(p.id);
    stat(lt("lab.current"), mr ? `${(mr.amps * 1000).toFixed(1)} mA` : "—");
    if (def.meter.ohms > 1000) stat(lt("lab.volts"), mr ? `${mr.volts.toFixed(2)} V` : "—");
  }
  if (def.i2c) {
    const b = solved?.i2cMods.find((x) => x.id === p.id);
    stat("I2C", `0x${def.i2c.addr.toString(16).toUpperCase()} · ${b?.ok ? lt("lab.i2c.ok") : lt("lab.i2c.notOk")}`);
  }
  if (def.wiringOnly || (def.i2c && !def.i2c.model)) box.append(h("span", { class: "lab-muted small", text: lt("lab.mod.wiringOnly") }));
  if (def.hint) box.append(h("span", { class: "lab-muted small", text: lt(`lab.mod.${def.kind}.hint` as LabKey) }));
  if (stats.childElementCount) box.append(stats);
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
    box.append(h("p", { class: "lab-about", text: lt(`lab.about.${p.kind ?? p.type}` as LabKey) }));
    const kp = p.type === "kit" ? kitPart(p.kind) : undefined;
    if (kp) box.append(
      h("p", { class: "lab-muted small", text: lt("lab.kit.from", { kit: kp.kit === "car" ? lt("lab.kit.car") : kp.kit === "legs" ? lt("lab.cat.legged") : kp.kit === "drone" ? lt("lab.cat.drones") : KITS.find((k) => k.id === kp.kit)?.name ?? "" }) }),
      h("p", { class: "lab-tipline", text: lt(kp.kit === "car" || kp.kit === "legs" || kp.kit === "drone" ? "lab.kit.onlyCar" : "lab.kit.only") }));
    const ins = insertion(circuit, p);
    if (led) stat(lt("lab.current"), `${led.mA} mA`);
    if (pluggable(p.type) && !moduleDef(p.kind)?.wired) stat(lt("lab.holes"), ins ? Object.values(ins).map((x) => x.pin).join("–") : lt("lab.notPlugged"));
    if (p.type === "servo" || p.type === "turret") {
      stat(lt("lab.angle"), `${servoAngle.get(p.id) ?? 90}°`);
      const pin = servoPin.get(p.id);
      stat(lt("lab.signal"), pin === null || pin === undefined ? "—" : pin < 14 ? `D${pin}` : `A${pin - 14}`);
    }
    if (p.type === "turret") {
      const cm = sonarCm(p.id);
      stat(lt("lab.sees"), cm >= 400 ? lt("lab.seesNothing") : `${Math.round(cm)} cm`);
    }
    if (p.type === "motor") {
      stat(lt("lab.current"), `${Math.round(solved?.motors.get(p.id) ?? 0)} mA`);
      const md = dcDef(p.kind);
      if (md) {
        const v = Math.abs(solved?.motorVolts.get(p.id) ?? 0);
        stat(lt("lab.volts"), `${v.toFixed(1)} V / ${md.v} V`);
        stat(lt("lab.motor.speed"), `${Math.round(motorSpin(md, v))} rpm`);
      }
    }
    if (p.type === "servo" && servoDef(p.kind)) {
      const sd = servoDef(p.kind)!;
      stat(lt("lab.servo.torque"), `${sd.kg} kg·cm`);
      if (sd.group === "servo360") stat(lt("lab.motor.speed"), `${Math.round((((servoAngle.get(p.id) ?? 90) - 90) / 90) * sd.speed)} rpm`);
    }
    if (p.type === "fc") {
      const q = solved?.quad;
      for (const m of ["M1", "M2", "M3", "M4"] as const) {
        const want = ({ M1: "FR", M2: "RL", M3: "FL", M4: "RR" } as const)[m], got = q?.map[m] ?? null;
        stat(m, `${got ? lt(`lab.arm.${got}` as LabKey) : "—"}${got === want ? " ✓" : got ? ` ✗ (${lt(`lab.arm.${want}` as LabKey)})` : ""}`);
      }
      stat(lt("lab.fc.radio"), q?.rcOk ? "✓" : "—");
    }
    if (p.type === "rx") box.append(h("span", { class: "lab-muted small", text: lt("lab.rx.keys") }));
    if (p.type === "esc") {
      const st = escState.get(p.id);
      stat(lt("lab.esc.state"), !st || !running ? lt("lab.esc.off") : st.armed ? lt("lab.esc.armed") : st.refused ? lt("lab.esc.refused") : lt("lab.esc.arming"));
      stat(lt("lab.esc.pulse"), st?.us ? `${st.us} µs` : "—");
      stat(lt("lab.esc.throttle"), `${Math.round((st?.throttle ?? 0) * 100)} %`);
    }
    if (p.type === "bldc") {
      const e = solved?.escs.find((x) => x.motor === p.id);
      const rpm = e ? escState.get(e.id)?.rpm ?? 0 : 0, k = Math.abs(rpm) / FULL_RPM;
      stat(lt("lab.bldc.rpm"), `${Math.round(Math.abs(rpm))} rpm`);
      stat(lt("lab.bldc.thrust"), `${Math.round(FULL_GRAMS * k * k)} g`);
      stat(lt("lab.current"), `${(FULL_AMPS * k ** 3).toFixed(1)} A`);
      if (Math.abs(rpm) > 50) stat(lt("lab.turns"), lt(rpm > 0 ? "lab.bldc.cw" : "lab.bldc.ccw"));
    }
    if (p.type === "gear") {
      const v = solved?.motorVolts.get(p.id) ?? 0;
      stat(lt("lab.volts"), `${v.toFixed(1)} V`);
      stat(lt("lab.turns"), Math.abs(v) < 1 ? lt("lab.gear.still") : lt(v > 0 ? "lab.gear.forward" : "lab.gear.back"));
      const [l, r] = carWheels();
      if (l?.id === p.id || r?.id === p.id) stat(lt("lab.gear.side"), lt(l?.id === p.id ? "lab.gear.left" : "lab.gear.right"));
    }
    if (p.type === "npn") stat(lt("lab.collector"), `${solved?.currentOf(p.id)?.toFixed(1) ?? "0"} mA`);
    if (p.type === "semi") {
      const sm = solved?.semis.get(p.id);
      stat(lt("lab.semi.current"), `${sm?.mA.toFixed(1) ?? "0"} mA`);
      stat(lt("lab.semi.state"), lt(`lab.semi.${sm?.state ?? "off"}` as LabKey));
      if (sm?.vgs !== undefined) stat(lt("lab.semi.gate"), `${sm.vgs.toFixed(2)} V`);
      const d = semiDef(p.kind);
      if (d) stat(lt("lab.semi.legs"), d.pins.filter((x) => !x.startsWith("NC")).join(" · "));
    }
    if (p.type === "buzzer" || p.type === "rgb") stat(lt("lab.current"), `${solved?.currentOf(p.id)?.toFixed(1) ?? "0"} mA`);
    if (p.type === "buzzer" && p.kind === "piezo") stats.append(h("div", {}, h("span", { text: lt("lab.piezo.note") }), h("b", { id: "piezo-note", text: lt("lab.piezo.quiet") })));
    if (stats.childElementCount) box.append(stats);
    if (p.type === "sonar") {
      const d = Math.round(p.value ?? 100);
      const dist = h("input", { type: "range", min: "2", max: "300", value: String(d), class: "lab-range wide" }) as HTMLInputElement;
      const out = h("b", { class: "lab-mono", text: `${d} cm` });
      dist.addEventListener("input", () => {
        out.textContent = `${dist.value} cm`;
        const q = circuit.parts.find((x) => x.id === p.id);
        if (q) q.value = Number(dist.value);
      });
      dist.addEventListener("change", () => { dirty = true; renderTop(); });
      box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: lt("lab.objectDist") }), dist, out), h("span", { class: "lab-muted small", text: lt("lab.sonar.hint") }));
    }
    if (p.type === "ldr") {
      const v = Math.round((p.value ?? 0.6) * 100);
      const room = h("input", { type: "range", min: "0", max: "100", value: String(v), class: "lab-range wide" }) as HTMLInputElement;
      const out = h("b", { class: "lab-mono", text: `${v} %` });
      room.addEventListener("input", () => {
        out.textContent = `${room.value} %`;
        const q = circuit.parts.find((x) => x.id === p.id);
        if (q) q.value = Number(room.value) / 100;
        resolve();
      });
      room.addEventListener("change", () => { dirty = true; renderTop(); });
      box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: lt("lab.roomLight") }), room, out), h("span", { class: "lab-muted small", text: lt("lab.ldr.hint") }));
    }
    if (p.type === "dht" || p.type === "bmp") {
      const slider = (key: LabKey, min: number, max: number, v: number, unit: string, set: (q: Placed, n: number) => void) => {
        const r = h("input", { type: "range", min: String(min), max: String(max), value: String(v), class: "lab-range wide" }) as HTMLInputElement;
        const out = h("b", { class: "lab-mono", text: `${v} ${unit}` });
        r.addEventListener("input", () => {
          out.textContent = `${r.value} ${unit}`;
          const q = circuit.parts.find((x) => x.id === p.id);
          if (q) set(q, Number(r.value));
          resolve();
        });
        r.addEventListener("change", () => { dirty = true; renderTop(); });
        box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: lt(key) }), r, out));
      };
      if (p.type === "dht") {
        slider("lab.roomTemp", -10, 50, Math.round(p.value ?? 25), "°C", (q, n) => (q.value = n));
        slider("lab.humidity", 0, 100, Math.round(p.humid ?? 55), "%", (q, n) => (q.humid = n));
        box.append(h("span", { class: "lab-muted small", text: lt("lab.dht.hint") }));
      } else {
        slider("lab.pressure", 850, 1060, Math.round(p.value ?? 1013), "hPa", (q, n) => (q.value = n));
        box.append(h("span", { class: "lab-muted small", text: lt("lab.bmp.hint") }));
      }
    }
    if (p.type === "tmp") {
      const t = Math.round(p.value ?? 25);
      const room = h("input", { type: "range", min: "-10", max: "60", value: String(t), class: "lab-range wide" }) as HTMLInputElement;
      const out = h("b", { class: "lab-mono", text: `${t} °C` });
      room.addEventListener("input", () => {
        out.textContent = `${room.value} °C`;
        const q = circuit.parts.find((x) => x.id === p.id);
        if (q) q.value = Number(room.value);
        resolve();
      });
      room.addEventListener("change", () => { dirty = true; renderTop(); });
      box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: lt("lab.roomTemp") }), room, out), h("span", { class: "lab-muted small", text: lt("lab.tmp.hint") }));
    }
    if (p.type === "pot") {
      const v = Math.round((p.value ?? 0.5) * 100);
      const knob = h("input", { type: "range", min: "0", max: "100", value: String(v), class: "lab-range wide" }) as HTMLInputElement;
      const out = h("b", { class: "lab-mono", text: `${v} %` });
      knob.addEventListener("input", () => {
        out.textContent = `${knob.value} %`;
        const q = circuit.parts.find((x) => x.id === p.id);
        if (q) q.value = Number(knob.value) / 100;
        bench.sync(circuit, false);
        resolve();
      });
      knob.addEventListener("change", () => { dirty = true; renderTop(); });
      box.append(h("label", { class: "lab-knob" }, h("span", { class: "lab-muted small", text: lt("lab.knob") }), knob, out));
    }
    if (p.type === "mod") modControls(p, box);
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
    box.append(h("p", { class: "lab-tipline", text: lt("lab.wire.howMove") }));
    box.append(h("div", { class: "lab-row" }, h("button", { class: "lab-chip pink", text: lt(l.type === "resistor" ? "lab.wire.removeRes" : "lab.wire.remove"), onclick: deleteSelected })));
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
    h("b", { text: lt(titleKey, { part: name, pin: p.pin ?? "", note: p.note ?? "" }) }),
    h("span", { text: lt(textKey, { pin: p.pin ?? "", note: p.note ?? "" }) }),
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
  if (leds.some((l) => l.level > 1.5)) return lt("lab.e.burn");
  const chan: Record<string, LabKey> = { R: "lab.c.red", G: "lab.c.green", B: "lab.c.blue" };
  const lit = leds.filter((l) => l.level > 0).map((l) => (l.id.includes(":") ? `${label(l.id.split(":")[0])} (${lt(chan[l.id.split(":")[1]])})` : label(l.id)));
  if (running && lit.length) {
    // analogWrite on a ~ pin: on and off very fast, so it looks dimmer.
    const pwm = Array.from({ length: 20 }, (_, i) => chip.duty(i)).find((d) => d !== null && d > 0.02 && d < 0.98);
    if (pwm != null) return lt("lab.e.litPwm", { what: lit.join(", "), n: Math.round(pwm * 100) });
    return lt("lab.e.lit", { what: lit.join(", ") });
  }
  if (!circuit.parts.some((p) => p.type === "uno") && lit.length) return lt("lab.e.litBattery", { what: lit.join(", ") });
  if (running) return lt("lab.e.running");
  if (solved?.problems.length) return lt("lab.e.check");
  if (project.kind === "ready" && project.step < project.ready.steps.length) return lt("lab.e.build");
  return lt("lab.e.ready");
}

function describe(): string {
  const parts = circuit.parts.map((p) => {
    const ins = insertion(circuit, p);
    return `${p.id}: ${p.type}${p.kind ? " (" + p.kind + ")" : ""}${p.color ? " " + p.color : ""}${ins ? " in holes " + Object.entries(ins).map(([leg, r]) => `${leg}=${r.pin}`).join(",") : pluggable(p.type) ? " (not plugged in)" : ""}`;
  });
  const links = circuit.links.map((l) => `${l.id}: ${l.type}${l.type === "resistor" ? " " + ohms(l.ohms ?? 220) : ""} from ${l.a.part}.${l.a.pin} to ${l.b.part}.${l.b.pin}`);
  const leds = [...(solved?.leds.values() ?? [])].map((l) => `${l.id}: ${l.level > 0 ? `on, ${l.mA} mA` : "off"}${l.problem ? ` (${l.problem})` : ""}`);
  return `Parts:\n${parts.join("\n")}\nConnections:\n${links.join("\n")}\nLEDs now: ${leds.join("; ") || "none"}\nProblems: ${(solved?.problems ?? []).map((p) => `${p.kind} ${p.part}${p.pin ? " " + p.pin : ""}`).join("; ") || "none"}`;
}

/** Emery's AI on the website: the bot's Cloudflare Worker answers (the PC app uses its own key). */
const WEB_AI_URL: string = import.meta.env.VITE_EMERY_AI_URL ?? "";

class AiError extends Error {}

/** One AI answer: in the PC app with the user's key, on the website through Emery's server. */
async function askAi(prompt: string): Promise<string> {
  if (IS_TAURI) {
    try {
      return await Bridge.aiJson(prompt);
    } catch (e) {
      // Say what really happened (no key, free limit reached, busy…), not just "internet".
      const why = e instanceof Error ? e.message : typeof e === "string" ? e : "";
      throw new AiError(why || lt("lab.noNet"));
    }
  }
  if (!navigator.onLine) throw new AiError(lt("lab.ai.offline"));
  // Their own key: straight to that AI company, no daily limit from Emery.
  const own = ownKey();
  if (own) {
    try {
      return await askOwn(own, prompt);
    } catch (e) {
      const kind = e instanceof OwnKeyError ? e.kind : "other";
      if (kind === "offline") throw new AiError(lt("lab.ai.offline"));
      if (kind === "refused") throw new AiError(lt("lab.ai.ownRefused"));
      if (kind === "limit") throw new AiError(lt("lab.ai.ownLimit"));
      throw new AiError(lt("lab.ai.busy"));
    }
  }
  if (!WEB_AI_URL) throw new AiError(lt("lab.ai.off"));
  let r: Response;
  try {
    r = await fetch(WEB_AI_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt }) });
  } catch {
    throw new AiError(lt("lab.ai.offline"));
  }
  const out = (await r.json().catch(() => ({}))) as { text?: string; error?: string; limit?: number };
  if (r.ok && out.text) return out.text;
  if (out.error === "limit") throw new AiError(lt("lab.ai.limit").replace("{n}", String(out.limit ?? "")));
  if (out.error === "off") throw new AiError(lt("lab.ai.off"));
  throw new AiError(lt("lab.ai.busy"));
}

/** "My AI key": paste a key of your own (kept only in this browser), test it, or remove it. */
function keyDialog() {
  const now = ownKey();
  const pick = h("select", { class: "lab-select lab-key-pick" }) as HTMLSelectElement;
  for (const [id, p] of Object.entries(PROVIDERS)) {
    pick.append(h("option", { value: id, selected: (now?.provider ?? "gemini") === id ? "" : undefined, text: `${p.name} · ${lt(p.free ? "lab.key.free" : "lab.key.paid")}` }));
  }
  const get = h("a", { class: "lab-link", target: "_blank", rel: "noopener" }) as HTMLAnchorElement;
  const showGet = () => { const p = PROVIDERS[pick.value as Provider]; get.href = p.get; get.textContent = `${lt("lab.key.get")} ↗`; };
  showGet();
  pick.addEventListener("change", showGet);
  const input = h("input", { class: "lab-input", type: "password", autocomplete: "off", spellcheck: "false", placeholder: lt("lab.key.paste"), value: now?.key ?? "" }) as HTMLInputElement;
  const status = h("div", { class: "lab-key-status", role: "status", text: now ? lt("lab.key.using", { name: PROVIDERS[now.provider].name }) : "" });
  const save = h("button", { class: "lab-btn lab-key-save", text: lt("lab.key.save") }) as HTMLButtonElement;
  save.onclick = async () => {
    const key = input.value.trim();
    if (!key) return;
    const k = { provider: pick.value as Provider, key };
    save.disabled = true;
    status.textContent = lt("lab.key.checking");
    status.className = "lab-key-status";
    try {
      await askOwn(k, 'Reply with exactly: {"ok": true}');
      saveOwnKey(k);
      remove.disabled = false;
      status.textContent = lt("lab.key.ok", { name: PROVIDERS[k.provider].name });
      status.className = "lab-key-status good";
    } catch (e) {
      const kind = e instanceof OwnKeyError ? e.kind : "other";
      status.className = "lab-key-status bad";
      // A key that hit its limit is still a real key: keep it.
      if (kind === "limit") { saveOwnKey(k); remove.disabled = false; status.textContent = lt("lab.key.limitHit", { name: PROVIDERS[k.provider].name }); }
      else if (kind === "refused") status.textContent = lt("lab.key.bad");
      else if (kind === "offline") status.textContent = lt("lab.ai.offline");
      else status.textContent = lt("lab.key.err", { why: e instanceof Error ? e.message : "?" });
    } finally {
      save.disabled = false;
    }
  };
  const remove = h("button", { class: "lab-btn", text: lt("lab.key.remove"), disabled: now ? undefined : "", onclick: () => {
    removeOwnKey();
    input.value = "";
    remove.disabled = true;
    status.textContent = lt("lab.key.removed");
    status.className = "lab-key-status";
  } }) as HTMLButtonElement;
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.key.title") }),
    h("p", { text: lt("lab.key.why") }),
    h("label", { class: "lab-key-label", text: lt("lab.key.provider") }), pick, get,
    input,
    h("p", { class: "lab-muted small", text: lt("lab.key.privacy") }),
    status,
    h("div", { class: "lab-row lab-key-row" }, save, remove, h("button", { class: "lab-btn", text: lt("lab.ok"), onclick: closeModal })),
  );
}

/** The AI's reply as JSON, even when it wraps it in ``` or adds a sentence around it. */
function aiObject<T>(raw: string): T {
  const t = raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try {
    return JSON.parse(t) as T;
  } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1)) as T;
    return { answer: t } as T;
  }
}

async function askEmery(kind: "why" | "part") {
  const sel = selected ? `${label(selected)} (${selected})` : "";
  const langName = { en: "English", fr: "French", sw: "Swahili" }[labLang()];
  const prompt =
    `You are Emery, a friendly lab partner for a student in a 3D electronics lab with a simulated Arduino Uno.\n` +
    `Program running: ${programOf(circuit).file} (${running ? "running" : "stopped"}).\n${describe()}\n` +
    `The code:\n${programOf(circuit).ino}\n` +
    (kind === "part" && sel ? `The student asks: explain this part and its role here: ${sel}.\n` : `The student asks: why is the circuit doing what it does right now? If something is wrong, say what to change.\n`) +
    `Reply with JSON only: {"answer": "2 to 4 short sentences in ${langName}, concrete, about what is on the bench right now"}. ${forReader()}`;
  emeryBusy = true;
  renderRight();
  try {
    const parsed = aiObject<{ answer?: string }>(await askAi(prompt));
    emeryText = parsed.answer?.trim() || "…";
  } catch (e) {
    emeryText = e instanceof AiError ? e.message : lt("lab.ai.busy");
  }
  emeryBusy = false;
  renderRight();
}

// ─── Emery chat: talk about this project, ask for changes ──────────────────────

interface ChatMsg {
  me: boolean;
  text: string;
  /** A whole new sketch Emery suggests (the student decides). */
  code?: string;
  /** A whole new circuit Emery suggests, as a Project Builder plan. */
  plan?: Plan;
}
const chat = { open: false, busy: false, msgs: [] as ChatMsg[], draft: "", key: "" };
type BuilderContext = { title: string; summary: string; history: string[] };
/** Where this project came from: the Project Builder conversation, if any. */
let builderContext: BuilderContext | null = null;
/** A plan just arrived from the Project Builder: its chat starts with that context. */
let pendingBuilder: BuilderContext | null = null;

// Each project has its own chat with Emery, kept on this computer (per person).
function chatProjectKey(): string {
  if (project.kind === "ready") return project.ready.id === "plan" ? `plan:${project.ready.texts?.title ?? ""}` : `ready:${project.ready.id}`;
  return `free:${project.name ?? ""}`;
}
const chatStoreKey = () => `emery.lab.chat.${me.id}.${chatProjectKey()}`;

/** Load this project's chat, if the project changed since the chat was last shown. */
function ensureChat() {
  const key = chatStoreKey();
  if (key === chat.key) return;
  const prev = chat.key, prevMsgs = chat.msgs;
  chat.key = key;
  chat.draft = "";
  let saved: { msgs?: ChatMsg[]; builder?: BuilderContext | null } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    saved = null;
  }
  if (saved?.msgs) {
    chat.msgs = saved.msgs;
    builderContext = saved.builder ?? null;
    return;
  }
  chat.msgs = [];
  builderContext = pendingBuilder && key.endsWith(`plan:${pendingBuilder.title}`) ? pendingBuilder : null;
  // An unnamed bench that just got its name keeps its chat.
  if (prev.endsWith(".free:") && key.includes(".free:") && prev.split(".free:")[0] === key.split(".free:")[0] && prevMsgs.length) {
    chat.msgs = prevMsgs;
    saveChat();
  }
}

function saveChat() {
  try {
    const msgs = chat.msgs.slice(-40).map((m) => ({ ...m, code: m.code && m.code.length > 6000 ? undefined : m.code }));
    localStorage.setItem(chat.key, JSON.stringify({ msgs, builder: builderContext }));
  } catch {
    /* full: the chat still works, it just isn't kept */
  }
}

/** Everything Emery should know about where this project is going. */
function projectKnowledge(): string {
  const say = (k: string, v?: Record<string, string | number>) => lt(k as LabKey, v);
  if (project.kind === "ready" && project.step < project.ready.steps.length + 1) {
    const r = project.ready, total = r.steps.length;
    if (project.step <= total && (project.diy || project.step < total)) {
      const step = Math.max(1, project.step);
      const after = circuitAt(r, step, project.fixed), before = circuitAt(r, step - 1, project.fixed);
      const name = nameIn(after);
      const steps = (r.texts?.steps ?? []).map((x, i) => `${i + 1}. ${x}${i + 1 === step ? "  <- the student is here" : ""}`).join("\n");
      const now = stepInstructions(before, after, name, say).join(" ");
      const issues = project.diy ? checkStep(after, circuit, name, say) : null;
      return (
        `This is a guided build, step ${step} of ${total}. The student builds it part by part.\n` +
        (steps ? `All the steps:\n${steps}\n` : "") +
        `What this step asks: ${now}\n` +
        (issues ? (issues.ok ? "The student's bench matches this step.\n" : `What is still different from this step: ${issues.issues.join("; ")}\n`) : "") +
        `The finished circuit:\n${listCircuit(circuitAt(r, total, project.fixed))}\n`
      );
    }
  }
  const l = courseTestLesson();
  if (l) {
    return (
      `The student is doing the lab test of lesson ${lessonNumber(l.id)} "${l.title.en}". The task: ${l.test.task.en}\n` +
      (l.test.tips?.length ? `Tips: ${l.test.tips.map((t) => t.en).join(" ")}\n` : "") +
      (l.test.solution ? `One right answer:\n${listCircuit(l.test.solution())}\n` : "") +
      `It is a test: explain and give hints, never the whole answer.\n`
    );
  }
  return "";
}

/** A circuit as text: its parts, where they are plugged in, and its wires and resistors. */
function listCircuit(c: Circuit): string {
  const name = nameIn(c);
  const parts = c.parts.map((p) => {
    const ins = insertion(c, p);
    return `${p.id} (${name(p.id)})${ins ? ": " + Object.entries(ins).map(([leg, r]) => `${leg} in ${r.pin}`).join(", ") : ""}`;
  });
  const links = c.links.map((l) => `${l.type}${l.type === "resistor" ? " " + ohms(l.ohms ?? 220) : ""} ${l.a.part}.${l.a.pin} -> ${l.b.part}.${l.b.pin}`);
  return `${parts.join("\n")}\n${links.join("\n")}`;
}

/** What "show me how" plays: the steps from here to the end, or the lesson's answer. */
function showHowFrames(): { c: Circuit; caption: string }[] | null {
  const pr = project;
  if (pr.kind !== "ready") return null;
  const r = pr.ready, total = r.steps.length;
  if (!pr.diy || pr.step > total || !total) return null;
  const from = Math.max(1, pr.step);
  let ks = Array.from({ length: total - from + 1 }, (_, i) => from + i);
  if (ks.length > 8) ks = [...ks.slice(0, 6), ...ks.slice(-2)];
  return ks.map((k) => ({
    c: circuitAt(r, k, pr.fixed),
    caption: k === total ? lt("lab.chat.peekLast", { n: k, total, what: r.texts?.steps?.[k - 1] ?? "" }) : lt("lab.chat.peekStep", { n: k, total, what: r.texts?.steps?.[k - 1] ?? "" }),
  }));
}

/** Pictures of circuits, cropped to the parts, then the student's own bench back as it was. */
async function circuitPictures(cs: Circuit[]): Promise<string[]> {
  const raw: string[] = [];
  let crop: { x0: number; y0: number; x1: number; y1: number } | null = null;
  try {
    const r = bench.canvas.getBoundingClientRect();
    for (const c of cs) {
      bench.sync(c, false);
      raw.push(bench.snapshot());
      for (const p of c.parts) {
        const f = footprint(p);
        for (const [x, z] of [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]]) {
          const q = bench.screen(new THREE.Vector3(x, 0, z));
          const u = (q.x - r.left) / r.width, v = (q.y - r.top) / r.height;
          crop = crop ? { x0: Math.min(crop.x0, u), y0: Math.min(crop.y0, v), x1: Math.max(crop.x1, u), y1: Math.max(crop.y1, v) } : { x0: u, y0: v, x1: u, y1: v };
        }
      }
    }
  } finally {
    bench.sync(circuit, false);
    for (const id of burnt) bench.setBurnt(id, true);
    bench.select(selected);
    resolve();
  }
  if (!crop) return raw;
  const c = crop;
  return Promise.all(raw.map((src) => new Promise<string>((done) => {
    const full = new Image();
    full.onload = () => {
      const pad = 0.06;
      const x0 = Math.max(0, c.x0 - pad) * full.width, y0 = Math.max(0, c.y0 - pad) * full.height;
      const w = Math.min(1, c.x1 + pad) * full.width - x0, hh = Math.min(1, c.y1 + pad) * full.height - y0;
      if (w < 20 || hh < 20) return done(src);
      const cv = document.createElement("canvas");
      cv.width = Math.round(w);
      cv.height = Math.round(hh);
      cv.getContext("2d")!.drawImage(full, x0, y0, w, hh, 0, 0, w, hh);
      done(cv.toDataURL("image/png"));
    };
    full.onerror = () => done(src);
    full.src = src;
  })));
}

// ─── The Build guide: its own screen, parts that fly into place ─────────────
const buildGuide = new BuildGuide({
  name: (c) => nameIn(c),
  shown: (open) => {
    bench.paused = open;
    if (!open) bench.wake();
  },
  testRoom: (r) => {
    openReady(r);
    setTimeout(() => {
      if (!running) setRunning(true);
      if (!room?.isOpen) toggleRoom();
    }, 400);
  },
  buildSelf: (r) => {
    openReady(r);
    project = { kind: "ready", ready: r, step: 1, fixed: false, diy: true };
    setCircuit(circuitAt(r, 0, false), false);
    ui.guideOpen = true;
    renderMission();
    renderGuide();
  },
});

let showHowTimer = 0;
/** Emery's "show me how": 30 seconds of pictures, step after step, then they go away. */
async function playShowHow(frames: { c: Circuit; caption: string }[]) {
  endShowHow();
  const imgs = await circuitPictures(frames.map((f) => f.c));
  const until = Date.now() + PEEK_SECONDS * 1000;
  const each = Math.min(6000, Math.max(2500, (PEEK_SECONDS * 1000) / frames.length));
  const pic = h("img", { alt: lt("lab.chat.peekTitle") }) as HTMLImageElement;
  const cap = h("p", { class: "lab-c-peekcap" });
  const count = h("b", { class: "lab-c-peekcount", text: String(PEEK_SECONDS) });
  const box = h("div", { class: "lab-c-peek show", id: "showhow", title: lt("lab.c.peekBig") },
    h("div", { class: "lab-c-peekhead" }, h("span", { text: `🎬 ${lt("lab.chat.peekTitle")}` }), count, h("button", { class: "lab-chip small", text: "✕", onclick: (e: Event) => { e.stopPropagation(); endShowHow(); } })),
    pic, cap);
  box.addEventListener("click", () => box.classList.toggle("big"));
  $("#bench").append(box);
  const t0 = Date.now();
  const draw = () => {
    const left = Math.ceil((until - Date.now()) / 1000);
    count.textContent = String(Math.max(0, left));
    const i = Math.floor((Date.now() - t0) / each) % frames.length;
    if (pic.dataset.i !== String(i)) {
      pic.dataset.i = String(i);
      pic.src = imgs[i];
      cap.textContent = frames[i].caption;
    }
    if (left <= 0) endShowHow();
  };
  draw();
  showHowTimer = window.setInterval(draw, 200);
}

function endShowHow() {
  clearInterval(showHowTimer);
  document.getElementById("showhow")?.remove();
}

/** The student asks Emery to do it: Emery shows how (30 s) instead of doing it. */
function showHow(): boolean {
  const frames = showHowFrames();
  if (frames) {
    chat.msgs.push({ me: false, text: lt("lab.chat.showSay") });
    void playShowHow(frames);
    return true;
  }
  const l = courseTestLesson();
  if (!l) return false;
  const tries = courseState.fails[l.id] ?? 0;
  if (!prog().teacher && tries < HINT_AFTER) chat.msgs.push({ me: false, text: lt("lab.chat.peekWait", { n: HINT_AFTER - tries }) });
  else {
    chat.msgs.push({ me: false, text: lt(l.test.solution ? "lab.chat.showSay" : "lab.chat.showCode") });
    showHint(l);
  }
  return true;
}
const DO_IT = /(do it for me|build it for me|finish it for me|make it for me|show me how|i'?m stuck|i am stuck|fais[- ]le pour moi|faites[- ]le pour moi|construis[- ]le pour moi|montre[- ]moi comment|je suis bloqu|nifanyie|nijengee|nionyeshe jinsi|nimekwama)/i;

const LAB_PARTS = "Arduino Uno, breadboard, LEDs (any colour), RGB LED, resistors, push button, potentiometer, LDR light sensor module, PIR motion sensor, sound sensor, TMP36, DHT11, DHT22, BMP280, HC-SR04 ultrasonic sensor, SG90 servo, active buzzer, passive buzzer, NPN transistor, 16x2 I2C LCD";

function chatPrompt(question: string): string {
  const langName = { en: "English", fr: "French", sw: "Swahili" }[labLang()];
  const serial = ui.serial.slice(-8).join("\n");
  const diags = build.diags.filter((d) => d.kind === "error").slice(0, 5).map((d) => `line ${d.line}: ${d.message}`).join("\n");
  const past = chat.msgs.slice(-10).map((m) => `${m.me ? "Student" : "Emery"}: ${m.text}${m.code ? " [suggested new code]" : ""}${m.plan ? " [suggested new circuit]" : ""}`).join("\n");
  return (
    `You are Emery, a friendly lab partner in Emery Lab, an offline 3D electronics lab with a simulated Arduino Uno. Parts the lab has: ${LAB_PARTS}.\n` +
    projectKnowledge() +
    (builderContext ? `This project came from the Project Builder: "${builderContext.title}". ${builderContext.summary}\nThe Project Builder conversation (latest last):\n${builderContext.history.join("\n")}\n` : "") +
    `Project: ${projectTitle()}. The code is ${running ? "running" : "stopped"}.\n${describe()}\n` +
    `The code:\n${programOf(circuit).ino}\n` +
    (diags ? `Compiler errors:\n${diags}\n` : "") +
    (serial ? `Serial monitor (last lines):\n${serial}\n` : "") +
    (past ? `The chat so far:\n${past}\n` : "") +
    `Student: ${question}\n` +
    `Reply with JSON only: {"answer": "short and concrete, in ${langName}"` +
    `, "code": "the WHOLE new sketch, only if the student asked to change the code or a fix needs it"` +
    `, "plan": {"title": "...", "summary": "...", "parts": [{"id": "led1", "name": "Red LED", "why": "..."}], "wires": [{"from": "uno.D9", "to": "led1.A"}], "code": "..."} only if the student asked to add, remove or rewire parts (the WHOLE new circuit, parts from the list above, Uno pins like uno.D9 / uno.A0 / uno.5V / uno.GND)` +
    `, "show": true only if the student asks you to do or finish it for them, or how to finish it (the lab then plays a 30-second picture of how to finish; you never build it for them)` +
    `}. Leave out "code", "plan" and "show" unless they are needed. Never build or finish a guided build or a test for the student: explain the next step instead. Never change what the student didn't ask for. Code may only use these libraries: Servo, Wire, LiquidCrystal_I2C, DHT, Adafruit_BMP280, Adafruit_BME280, Adafruit_MPU6050, Adafruit_INA219, Adafruit_SHT31, Adafruit_AHTX0, Adafruit_MLX90614, BH1750, VL53L0X, Adafruit_SSD1306, TM1637Display, LedControl, Keypad, Stepper, IRremote, pitches.h. ${forReader()}`
  );
}

async function sendChat(text: string) {
  const q = text.trim();
  if (!q || chat.busy) return;
  ensureChat();
  chat.msgs.push({ me: true, text: q });
  chat.draft = "";
  // "Do it for me": Emery shows how instead (works without internet too).
  if (DO_IT.test(q) && showHow()) {
    saveChat();
    renderChat();
    return;
  }
  chat.busy = true;
  renderChat();
  try {
    const r = aiObject<{ answer?: string; code?: string; plan?: Plan; show?: boolean }>(await askAi(chatPrompt(q)));
    const plan = r.plan && Array.isArray(r.plan.parts) && Array.isArray(r.plan.wires) ? { ...r.plan, code: r.plan.code || r.code || programOf(circuit).ino } : undefined;
    chat.msgs.push({ me: false, text: r.answer?.trim() || "…", code: typeof r.code === "string" && r.code.includes("loop") && !plan ? r.code : undefined, plan });
    if (r.show === true) showHow();
  } catch (e) {
    chat.msgs.push({ me: false, text: e instanceof AiError ? e.message : lt("lab.ai.busy") });
  }
  chat.busy = false;
  saveChat();
  renderChat();
}

/** Use Emery's new code: into the editor, and run it if the compiler is there. */
function useChatCode(code: string) {
  change((c) => {
    c.program = "custom";
    c.code = { ino: code };
  });
  ui.codeOpen = true;
  ensureProgram();
  renderCode();
  if (build.compiler?.found) void checkAndUpload();
  toast(lt("lab.chat.codeUsed"));
}

function renderChat() {
  let panel = document.getElementById("emery-chat");
  if (!chat.open) {
    panel?.remove();
    return;
  }
  if (!panel) {
    panel = h("div", { class: "lab-chat", id: "emery-chat" });
    document.body.append(panel);
  }
  ensureChat();
  clear(panel);
  const list = h("div", { class: "lab-chat-list" });
  if (!chat.msgs.length) list.append(h("p", { class: "lab-chat-empty", text: lt(builderContext ? "lab.chat.emptyPlan" : "lab.chat.empty", { title: builderContext?.title ?? "" }) }));
  for (const m of chat.msgs) {
    const b = h("div", { class: `lab-chat-msg ${m.me ? "me" : "emery"}` }, h("p", { text: m.text }));
    if (m.code) {
      const code = m.code;
      b.append(h("pre", { class: "lab-chat-code", text: code.length > 900 ? code.slice(0, 900) + "\n…" : code }),
        h("button", { class: "lab-chip pink", text: lt("lab.chat.useCode"), onclick: () => useChatCode(code) }));
    }
    if (m.plan) {
      const plan = m.plan;
      b.append(h("div", { class: "lab-chat-plan" }, h("b", { text: plan.title }), h("span", { text: plan.parts.map((x) => x.name).join(", ") })),
        h("button", { class: "lab-chip pink", text: lt("lab.chat.usePlan"), onclick: () => importDialog(plan) }));
    }
    list.append(b);
  }
  if (chat.busy) list.append(h("div", { class: "lab-chat-msg emery" }, h("p", { class: "lab-muted", text: lt("lab.thinking") })));
  const input = h("textarea", { class: "lab-chat-in", rows: "2", placeholder: lt("lab.chat.placeholder") }) as HTMLTextAreaElement;
  input.value = chat.draft;
  input.addEventListener("input", () => (chat.draft = input.value));
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendChat(input.value);
    }
  });
  panel.append(
    h("div", { class: "lab-chat-head" }, octopus(30), h("div", {}, h("b", { text: lt("lab.emery") }), h("span", { text: `${lt("lab.chat.sub")} · ${projectTitle()}` })),
      h("span", { class: "lab-grow" }), h("button", { class: "lab-fold", text: "×", title: lt("lab.shop.close"), onclick: () => { chat.open = false; renderChat(); } })),
    list,
    h("div", { class: "lab-chat-quick" },
      ...(showHowFrames() || courseTestLesson() ? [h("button", { class: "lab-chip amber", text: `🎬 ${lt("lab.chat.showHow")}`, disabled: chat.busy, onclick: () => void sendChat(lt("lab.chat.showHow.ask")) })] : []),
      ...(["why", "fix", "explain"] as const).map((k) => h("button", { class: "lab-chip ghost", text: lt(`lab.chat.q.${k}` as LabKey), disabled: chat.busy, onclick: () => void sendChat(lt(`lab.chat.q.${k}.ask` as LabKey)) }))),
    h("div", { class: "lab-chat-send" }, input, h("button", { class: "lab-chip pink", text: lt("lab.serial.send"), disabled: chat.busy, onclick: () => void sendChat(input.value) })),
    h("span", { class: "lab-muted small", text: lt("lab.needsNet") }),
  );
  list.scrollTop = list.scrollHeight;
  if (!chat.busy) input.focus();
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
  sel.append(h("option", { value: "custom", text: `✎ ${lt("lab.code.mine")}` }));
  sel.value = circuit.program;
  sel.addEventListener("change", () => {
    ui.scopePins = null;
    change((c) => {
      // Picking "my code" the first time starts from the program shown now.
      if (sel.value === "custom" && !c.code) c.code = { ino: programOf(c).ino };
      c.program = sel.value;
    });
    if (sel.value === "custom") ui.codeOpen = true;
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
  const prog = programOf(circuit);
  if (!ui.codeOpen) {
    c.append(h("div", { class: "lab-code-bar" },
      h("span", { class: "lab-braces", text: "{ }" }), h("b", { text: lt("lab.code") }), programSelect(),
      h("span", { class: "lab-muted", text: `${lt("lab.timeline")} · ${lt("lab.serial")}` }),
      h("span", { class: "lab-grow" }), h("button", { class: "lab-chip", text: lt("lab.code.open"), onclick: () => { ui.codeOpen = true; renderCode(); } })));
    return;
  }
  c.append(
    circuit.program === "custom" ? codeEditor() :
    h("div", { class: "lab-code-left" },
      h("div", { class: "lab-pane-head" }, programSelect(), h("span", { class: "lab-muted", text: lt("lab.code.real") }), h("span", { class: "lab-grow" }),
        h("button", { class: "lab-chip pink", text: lt("lab.code.editCopy"), onclick: editCopy }),
        h("button", { class: "lab-chip", text: lt("lab.code.hide"), onclick: () => { ui.codeOpen = false; renderCode(); } })),
      h("pre", { class: "lab-pre", html: highlight(prog.ino) })),
    h("div", { class: "lab-code-right" },
      h("div", { class: "lab-pane-head" }, h("b", { text: lt("lab.timeline") }), h("span", { class: "lab-muted", text: lt("lab.timeline.sub") }), h("span", { class: "lab-grow" }), scopePicker()),
      h("canvas", { id: "timeline", class: "lab-timeline" }),
      h("div", { class: "lab-pane-head" }, h("b", { text: lt("lab.serial") })),
      h("div", { id: "serial", class: "lab-serial" }),
      serialInput()),
  );
  renderSerial();
  drawTimeline();
}

// ─── Your own code: edit, check and upload (compiled on this PC) ────────────────

/** Start editing a copy of the program shown now. */
function editCopy() {
  const ino = programOf(circuit).ino;
  change((c) => {
    c.code = { ino };
    c.program = "custom";
  });
  ui.codeOpen = true;
  ensureProgram();
  renderCode();
}

/**
 * Arduino lets you use a function before you write it: it adds a declaration
 * for each of your functions at the top. Same here, for simple signatures.
 */
export function prototypesOf(ino: string): string {
  const types = "void|int|long|float|double|bool|boolean|byte|char|unsigned int|unsigned long|unsigned char|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|word|size_t";
  const clean = ino.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").replace(/"(?:\\.|[^"\\])*"/g, '""');
  const re = new RegExp(`^\\s*((?:static\\s+|inline\\s+)*(?:${types})\\s*\\*?\\s+([A-Za-z_]\\w*)\\s*\\(([^()]*)\\))\\s*\\{`, "gm");
  const out: string[] = [];
  for (const m of clean.matchAll(re)) {
    if (m[2] === "setup" || m[2] === "loop" || /=/.test(m[3])) continue;
    out.push(`${m[1].replace(/\s+/g, " ")};`);
  }
  return [...new Set(out)].join("\n");
}

type Diag = { line: number; col: number; kind: "error" | "warning"; message: string };
const build = {
  compiler: null as null | { found: boolean; source: "emery" | "arduino" | "path" | null; download_mb: number },
  busy: false,
  installing: null as null | { done: number; total: number; stage: string },
  diags: [] as Diag[],
  size: 0,
  note: "",
};
const inTauri = () => !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;

async function checkCompiler() {
  if (!inTauri()) return;
  try {
    build.compiler = await Bridge.labCompilerStatus();
  } catch {
    build.compiler = null;
  }
  renderCode();
}

async function installCompiler() {
  build.installing = { done: 0, total: (build.compiler?.download_mb ?? 52) * 1e6, stage: "download" };
  renderCode();
  const off = await listen<{ done: number; total: number; stage: string }>("lab-compiler-progress", (e) => {
    build.installing = e.payload;
    const bar = document.getElementById("compiler-bar");
    if (bar) bar.style.width = `${Math.round((e.payload.done / e.payload.total) * 100)}%`;
  });
  try {
    await Bridge.labCompilerInstall();
    toast(lt("lab.code.installed"));
  } catch (e) {
    toast(String(e));
  } finally {
    off();
    build.installing = null;
    await checkCompiler();
  }
}

/** Compile the sketch; if it builds, load it into the chip and run it. */
async function checkAndUpload() {
  const ino = circuit.code?.ino ?? "";
  if (build.busy) return;
  build.busy = true;
  build.note = lt("lab.code.building");
  renderCode();
  try {
    const r = await Bridge.labCompile(ino, prototypesOf(ino));
    build.diags = r.diagnostics;
    build.size = r.size;
    if (r.ok) {
      change((c) => { if (c.code) c.code.hex = r.hex; });
      build.note = lt("lab.code.uploaded", { kb: (r.size / 1024).toFixed(1) });
      ui.scopePins = null;
      ensureProgram();
      setRunning(true);
    } else build.note = lt("lab.code.fix", { n: r.diagnostics.filter((d) => d.kind === "error").length });
  } catch (e) {
    build.note = String(e);
  } finally {
    build.busy = false;
    renderCode();
  }
}

/** Plain-words help for the compiler messages students meet most. */
function explainDiag(m: string): string {
  if (/was not declared in this scope/.test(m)) return lt("lab.code.why.undeclared");
  if (/expected ';'/.test(m)) return lt("lab.code.why.semicolon");
  if (/expected '\}'|expected declaration/.test(m)) return lt("lab.code.why.brace");
  if (/No such file or directory/.test(m)) return lt("lab.code.why.library");
  if (/expected constructor, destructor, or type conversion|expected unqualified-id/.test(m)) return lt("lab.code.why.outside");
  return "";
}

function codeEditor(): HTMLElement {
  const ino = circuit.code?.ino ?? "";
  const lines = () => (ta.value.match(/\n/g)?.length ?? 0) + 1;
  const errLines = new Set(build.diags.filter((d) => d.kind === "error").map((d) => d.line));
  const gutter = h("div", { class: "lab-ed-gutter" });
  const paint = () => {
    clear(gutter);
    for (let i = 1; i <= lines(); i++) gutter.append(h("div", { class: errLines.has(i) ? "err" : "", text: String(i) }));
    view.innerHTML = highlight(ta.value) + "\n";
  };
  const view = h("pre", { class: "lab-pre lab-ed-view", "aria-hidden": "true" });
  const ta = h("textarea", { class: "lab-ed-text", spellcheck: "false", "aria-label": lt("lab.code.mine"), autocomplete: "off" }) as HTMLTextAreaElement;
  ta.value = ino;
  ta.addEventListener("input", () => {
    if (circuit.code) circuit.code.ino = ta.value;
    dirty = true;
    paint();
  });
  ta.addEventListener("change", () => renderTop());
  ta.addEventListener("scroll", () => {
    view.scrollTop = ta.scrollTop;
    view.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  });
  ta.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Tab") {
      e.preventDefault();
      const a = ta.selectionStart;
      ta.setRangeText("  ", a, ta.selectionEnd, "end");
      ta.dispatchEvent(new Event("input"));
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void checkAndUpload();
    } else if (e.key === "Enter") {
      // Keep the indent of the line above.
      e.preventDefault();
      const a = ta.selectionStart;
      const lineStart = ta.value.lastIndexOf("\n", a - 1) + 1;
      const indent = /^\s*/.exec(ta.value.slice(lineStart, a))![0];
      const extra = /\{\s*$/.test(ta.value.slice(lineStart, a)) ? "  " : "";
      ta.setRangeText(`\n${indent}${extra}`, a, ta.selectionEnd, "end");
      ta.dispatchEvent(new Event("input"));
    }
  });
  paint();
  const goTo = (line: number) => {
    const at = ta.value.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    ta.focus();
    ta.setSelectionRange(at, at);
    ta.scrollTop = Math.max(0, (line - 4) * 20.8);
  };

  // What can build the code here.
  let status: HTMLElement;
  if (!inTauri()) status = h("span", { class: "lab-muted small", text: lt("lab.code.appOnly") });
  else if (build.installing)
    status = h("span", { class: "lab-ed-install" }, h("span", { class: "small", text: lt(build.installing.stage === "unpack" ? "lab.code.unpacking" : "lab.code.downloading") }), h("span", { class: "lab-ed-bar" }, h("i", { id: "compiler-bar", style: `width:${Math.round((build.installing.done / build.installing.total) * 100)}%` })));
  else if (build.compiler && !build.compiler.found)
    status = h("span", { class: "lab-ed-install" }, h("span", { class: "small", text: lt("lab.code.needCompiler", { mb: build.compiler.download_mb }) }), h("button", { class: "lab-chip pink", text: lt("lab.code.install"), onclick: () => void installCompiler() }));
  else status = h("span", { class: "lab-muted small", text: build.note || (build.compiler?.source === "arduino" ? lt("lab.code.usingArduino") : lt("lab.code.ready")) });

  const canBuild = inTauri() && !!build.compiler?.found && !build.busy;
  const errors = h("div", { class: "lab-ed-diags" });
  for (const d of build.diags.slice(0, 8)) {
    const why = explainDiag(d.message);
    errors.append(h("button", { class: `lab-ed-diag ${d.kind}`, onclick: () => goTo(d.line) },
      h("b", { text: d.line ? lt("lab.code.line", { n: d.line }) : "" }), h("span", { text: d.message }), why ? h("em", { text: why }) : null));
  }
  if (inTauri() && !build.compiler) void checkCompiler();
  return h("div", { class: "lab-code-left" },
    h("div", { class: "lab-pane-head" }, programSelect(),
      h("button", { class: "lab-chip pink", disabled: !canBuild, title: "Ctrl+Enter", text: build.busy ? lt("lab.code.building") : `▶ ${lt("lab.code.upload")}`, onclick: () => void checkAndUpload() }),
      status, h("span", { class: "lab-grow" }),
      h("button", { class: "lab-chip", text: lt("lab.code.hide"), onclick: () => { ui.codeOpen = false; renderCode(); } })),
    build.diags.length ? errors : null,
    h("div", { class: "lab-ed" }, gutter, h("div", { class: "lab-ed-wrap" }, view, ta)));
}

/** Scope: add any pin to the timeline, or take one off (click its chip). */
function scopePicker() {
  const wrap = h("span", { class: "lab-row" });
  for (const pin of lanes())
    wrap.append(h("button", { class: "lab-chip", text: `D${pin} ×`, onclick: () => { ui.scopePins = lanes().filter((x) => x !== pin); renderCode(); } }));
  const add = h("select", { class: "lab-select", title: lt("lab.tool.scope") }) as HTMLSelectElement;
  add.append(h("option", { value: "", text: lt("lab.scope.add") }));
  for (let pin = 0; pin < 14; pin++) if (!lanes().includes(pin)) add.append(h("option", { value: String(pin), text: `D${pin}` }));
  add.addEventListener("change", () => {
    if (add.value === "") return;
    ui.scopePins = [...lanes(), Number(add.value)].slice(-6);
    renderCode();
  });
  wrap.append(add);
  return wrap;
}

// Type to the board, like the Arduino serial monitor's box ("Newline" ending).
function serialInput() {
  const box = h("input", { class: "lab-serial-in", id: "serial-in", placeholder: lt("lab.serial.type"), spellcheck: "false", autocomplete: "off" }) as HTMLInputElement;
  const send = () => {
    if (!running) {
      toast(lt("lab.serial.notRunning"));
      return;
    }
    const text = box.value;
    chip.send(text + "\n");
    ui.serial.push(`→ ${text}`);
    renderSerial();
    box.value = "";
  };
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") send();
  });
  return h("div", { class: "lab-serial-row" }, box, h("button", { class: "lab-chip", text: lt("lab.serial.send"), onclick: send }));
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
  const pins = lanes();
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

// ─── File menu (next to the title) ─────────────────────────────────────────────

function closeFileMenu() {
  for (const id of ["filemenu", "moremenu"]) document.getElementById(id)?.remove();
  for (const id of ["filebtn", "morebtn"]) document.getElementById(id)?.classList.remove("on");
}

type MenuKit = {
  item: (key: LabKey, act: () => void, keys?: string, disabled?: boolean) => HTMLElement;
  toggle: (key: LabKey, on: boolean, act: () => void) => HTMLElement;
  head: (key: LabKey) => HTMLElement;
  line: () => HTMLElement;
};

/** A drop-down menu under `btnId`; `align` "right" keeps it inside the window. */
function popMenu(menuId: string, btnId: string, build: (k: MenuKit) => (Node | null)[], align: "left" | "right" = "left") {
  const wasOpen = !!document.getElementById(menuId);
  closeFileMenu();
  if (wasOpen) return;
  const btn = document.getElementById(btnId)!;
  btn.classList.add("on");
  const r = btn.getBoundingClientRect();
  const menu = h("div", { class: "lab-filemenu", id: menuId, role: "menu" });
  if (align === "left") menu.style.left = `${r.left}px`;
  else menu.style.right = `${window.innerWidth - r.right}px`;
  menu.style.top = `${r.bottom + 6}px`;
  const kit: MenuKit = {
    item: (key, act, keys = "", disabled = false) =>
      h("button", { class: "lab-fm-item", role: "menuitem", disabled, onclick: () => { closeFileMenu(); act(); } }, h("span", { text: lt(key) }), keys ? h("kbd", { text: keys }) : null),
    toggle: (key, on, act) =>
      h("button", { class: "lab-fm-item", role: "menuitemcheckbox", "aria-checked": String(on), onclick: () => { closeFileMenu(); act(); } }, h("span", { text: lt(key) }), h("i", { class: `lab-fm-on${on ? " on" : ""}`, text: on ? lt("lab.more.on") : lt("lab.more.off") })),
    head: (key) => h("div", { class: "lab-fm-head", text: lt(key) }),
    line: () => h("hr", { class: "lab-fm-line" }),
  };
  for (const n of build(kit)) if (n) menu.append(n);
  document.body.append(menu);
  menu.style.maxHeight = `${window.innerHeight - r.bottom - 20}px`;
  setTimeout(() => {
    const away = (e: Event) => {
      if (!document.getElementById(menuId)) return document.removeEventListener("pointerdown", away, true);
      if (!(e.target as Element).closest?.(`#${menuId}, #${btnId}`)) {
        closeFileMenu();
        document.removeEventListener("pointerdown", away, true);
      }
    };
    document.addEventListener("pointerdown", away, true);
  }, 0);
}

function toggleFileMenu() {
  popMenu("filemenu", "filebtn", ({ item, head, line }) => {
    const start = h("select", { class: "lab-select lab-fm-select", "aria-label": lt("lab.fm.startFrom") },
      h("option", { value: "", text: lt("lab.fm.startFrom") }),
      ...READY.map((rp) => h("option", { value: rp.id, text: lt(`lab.p.${rp.id}.title` as LabKey) })));
    start.addEventListener("change", () => {
      const rp = READY.find((x) => x.id === start.value);
      closeFileMenu();
      if (rp) openReady(rp);
    });
    const recent = (ui.saved ?? []).slice(0, 3).map((sv) =>
      h("button", { class: "lab-fm-item recent", role: "menuitem", onclick: () => { closeFileMenu(); void openSaved(sv.name); } }, h("span", { text: sv.name })));
    return [
      item("lab.fm.new", newBench),
      item("lab.fm.open", showMyProjects),
      item("lab.tab.course", showCourse),
      line(),
      head("lab.fm.fromReady"),
      start,
      line(),
      item("lab.save", () => saveDialog(), "Ctrl+S"),
      item("lab.fm.saveAs", () => saveDialog(true)),
      item("lab.mem.upload", importProject),
      item("lab.mem.people", peopleDialog),
      head("lab.fm.export"),
      item("lab.fm.exportFile", () => void exportProject()),
      item("lab.tool.photo", () => void savePicture()),
      item("lab.tool.pcb", pcbDialog, "P"),
      item("lab.sch.title", schematicDialog, "E"),
      item("lab.real.title", buildForReal),
      ...(recent.length ? [line(), head("lab.fm.recent"), ...recent] : []),
      line(),
      item("lab.tool.testbench", testBenchDialog, "T"),
      item("lab.tool.charts", chartsDialog, "K"),
      item("lab.tool.keys", shortcutsDialog, "?"),
      item("lab.fm.settings", settingsDialog),
    ];
  });
}

function setLangTo(code: string) {
  setLabLang(code);
  try { localStorage.setItem("emery-lab-lang", code); } catch { /* private mode: fine */ }
  document.documentElement.lang = labLang();
  renderAll();
  // What stays open while the language changes switches too, straight away.
  relangDom(document.body);
  $("#toast").classList.remove("on");
  $("#toast").textContent = "";
  if (chat.open) renderChat();
  if (document.querySelector("#modal.on .lab-mp")) renderProjectsPage();
  buildGuide.relang();
  if (room) roomWords();
}

/** Labels built once and kept (the test room's bar): data-k is the text's key, data-kt the title's. */
function relangDom(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>("[data-k]")) el.textContent = (el.dataset.pre ?? "") + lt(el.dataset.k as LabKey);
  for (const el of root.querySelectorAll<HTMLElement>("[data-kt]")) el.title = lt(el.dataset.kt as LabKey) + (el.dataset.suf ?? "");
}


function toggleMoreMenu() {
  popMenu("moremenu", "morebtn", ({ item, toggle, head, line }) => {
    const panel = (cls: string) => () => { document.body.classList.toggle(cls); setTimeout(() => bench.fit(), 150); };
    const lang = (code: string, name: string) =>
      h("button", { class: "lab-fm-item", role: "menuitemradio", "aria-checked": String(labLang() === code), onclick: () => { closeFileMenu(); setLangTo(code); } },
        h("span", { text: name }), labLang() === code ? h("i", { class: "lab-fm-on on", text: "✓" }) : null);
    return [
      canInstall() ? item("lab.install", () => { closeFileMenu(); void installApp(); }) : null,
      IS_TAURI ? null : item("lab.key.menu", () => { closeFileMenu(); keyDialog(); }),
      IS_TAURI ? null : item("lab.pcapp.long", () => { location.href = PC_APP_URL; }),
      IS_TAURI ? null : line(),
      item("lab.tool.undo", undo, "Ctrl+Z", !history.length),
      item("lab.tool.redo", redo, "Ctrl+Y", !future.length),
      line(),
      head("lab.more.help"),
      item("lab.tool.keys", shortcutsDialog, "?"),
      item("lab.tab.course", showCourse),
      item("lab.more.lessons", () => { ui.leftTab = "projects"; document.body.classList.remove("fold-left"); if (PHONE.matches) phonePanel("left"); renderLeft(); }),
      head("lab.more.project"),
      item("lab.fm.open", showMyProjects),
      item("lab.real.title", buildForReal),
      item("lab.fm.exportFile", () => void exportProject()),
      item("lab.tool.pcb", pcbDialog, "P"),
      item("lab.sch.title", schematicDialog, "E"),
      item("lab.tool.charts", chartsDialog, "K"),
      head("lab.more.view"),
      toggle("lab.br.title", browser.open, () => { browser.open = !browser.open; renderBrowser(); }),
      toggle("lab.more.partsPanel", !document.body.classList.contains("fold-left"), panel("fold-left")),
      toggle("lab.more.infoPanel", !document.body.classList.contains("fold-right"), panel("fold-right")),
      toggle("lab.more.codePanel", ui.codeOpen, () => { ui.codeOpen = !ui.codeOpen; renderCode(); }),
      toggle("lab.tool.shadows", ui.shadows, () => { ui.shadows = !ui.shadows; bench.setShadows(ui.shadows); renderRibbon(); }),
      toggle("lab.tool.wireframe", ui.wireframe, toggleWireframe),
      toggle("lab.tool.xray", ui.xray, () => { ui.xray = !ui.xray; bench.setXray(ui.xray); renderRibbon(); }),
      item("lab.more.fullscreen", fullScreen),
      item("lab.look.menu", appearanceDialog),
      head("lab.lang"),
      lang("en", "English"),
      lang("fr", "Français"),
      lang("sw", "Kiswahili"),
      line(),
      item("lab.role.menu", () => roleDialog(false)),
      item("lab.fm.settings", settingsDialog),
    ];
  }, "right");
}

function showMyProjects() {
  showProjectsPage();
}

/** Downloads what is open as a project file (to carry to another PC or phone). */
async function exportProject() {
  try {
    await downloadFile(projectTitle(), projectFile(projectTitle(), circuit));
  } catch (e) {
    toast(String(e));
  }
}

/**
 * Uploads a project file: checked part by part, then kept in My projects
 * (a new name if that one is taken) and opened exactly as it was.
 */
function importProject() {
  const input = h("input", { type: "file", accept: ".json,application/json" }) as HTMLInputElement;
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      if (f.size > 2_000_000) throw new Error("too big");
      const data = JSON.parse(await f.text()) as { circuit?: unknown; name?: unknown };
      const checked = checkCircuit(data.circuit);
      if (!checked.ok || !checked.circuit.parts.length) throw new Error("not a circuit");
      const c = checked.circuit;
      if (!PROGRAMS[c.program] && !(c.program === "custom" && c.code)) c.program = "blink";
      const base = cleanName(typeof data.name === "string" ? data.name : f.name.replace(/(\.emerylab)?\.json$/i, "")) || lt("lab.mem.base");
      const taken = ui.saved.map((s) => s.name);
      const name = await saveMine(taken.includes(base) ? freshName(taken, base) : base, c);
      await keepWork();
      if (running) setRunning(false);
      history.push(clone(circuit));
      project = { kind: "free", name };
      dirty = false;
      selected = null;
      setCircuit(c, true);
      lastAutosave = "";
      closeModal();
      renderLeft();
      renderTop();
      setTimeout(() => { bench.setView("home"); takeThumb(name); }, 400);
      toast(checked.dropped ? lt("lab.mem.upDropped", { name, n: checked.dropped }) : lt("lab.mem.uploaded", { name }));
      void refreshSaved();
    } catch {
      toast(lt("lab.fm.badFile"));
    }
  });
  input.click();
}


// ─── Appearance: dark or light, an accent colour, the room and the mat ─────────

const LOOK_KEY = "emery.lab.look";
type Theme = "dark" | "light" | "auto";
interface Look { theme: Theme; accent: string; room: string; mat?: string | null }
/** Accent colours, each tuned twice: bright on dark, deeper on light. */
const ACCENTS: { id: string; key: LabKey; dark: string; light: string; onDark: string }[] = [
  { id: "pink", key: "lab.look.pink", dark: "#ff6f86", light: "#d63a58", onDark: "#2a0a12" },
  { id: "olive", key: "lab.look.olive", dark: "#b3bf4a", light: "#66751a", onDark: "#1c2005" },
  { id: "forest", key: "lab.look.forest", dark: "#4cbd82", light: "#1d6b45", onDark: "#06180e" },
  { id: "blue", key: "lab.look.blue", dark: "#5aa9f0", light: "#1d68b8", onDark: "#061526" },
  { id: "orange", key: "lab.look.orange", dark: "#ff9d4d", light: "#bd5a08", onDark: "#2a1300" },
  { id: "purple", key: "lab.look.purple", dark: "#b59cff", light: "#6646cc", onDark: "#160a33" },
];
/** The room around the desk. "auto" follows dark or light. */
const ROOMS: { id: string; key: LabKey; color: string }[] = [
  { id: "auto", key: "lab.look.roomAuto", color: "" },
  { id: "wood", key: "lab.look.wood", color: "#3A2A1E" },
  { id: "night", key: "lab.look.night", color: "#151C27" },
  { id: "class", key: "lab.look.class", color: "#3E4A38" },
  { id: "studio", key: "lab.look.studio", color: "#D6D0C6" },
];
function getLook(): Look {
  try {
    const l = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "{}") as Partial<Look>;
    return { theme: l.theme === "light" || l.theme === "auto" ? l.theme : "dark", accent: ACCENTS.some((a) => a.id === l.accent) ? l.accent! : "pink", room: ROOMS.some((r) => r.id === l.room) ? l.room! : "auto", mat: l.mat };
  } catch {
    return { theme: "dark", accent: "pink", room: "auto" };
  }
}
function saveLook(change: Partial<Look>) {
  try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...getLook(), ...change })); } catch { /* private mode: this visit only */ }
  applyLook();
}
const DARK_OS = matchMedia("(prefers-color-scheme: dark)");
function isLight(look = getLook()) {
  return look.theme === "light" || (look.theme === "auto" && !DARK_OS.matches);
}
/** Puts the saved look on the page and the bench. Safe before the bench exists. */
function applyLook() {
  const look = getLook();
  const light = isLight(look);
  const root = document.documentElement;
  root.dataset.theme = light ? "light" : "dark";
  const a = ACCENTS.find((x) => x.id === look.accent) ?? ACCENTS[0];
  root.style.setProperty("--pink", light ? a.light : a.dark);
  root.style.setProperty("--on-pink", light ? "#fff" : a.onDark);
  const room = ROOMS.find((r) => r.id === look.room)?.color || (light ? "#D6D0C6" : "#3A2A1E");
  root.style.setProperty("--room", room);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#ffffff" : "#121a25");
  if (bench) {
    bench.setRoom(room);
    if (look.mat !== undefined && look.mat !== ui.mat) {
      ui.mat = look.mat;
      bench.setMat(look.mat);
    }
  }
}
DARK_OS.addEventListener("change", () => { if (getLook().theme === "auto") applyLook(); });

function appearanceDialog() {
  const look = getLook();
  const redo = (change: Partial<Look>) => { saveLook(change); renderRibbon(); appearanceDialog(); };
  const theme = (t: Theme, key: LabKey, pic: string) =>
    h("button", { class: `lab-look-theme${look.theme === t ? " on" : ""}`, onclick: () => redo({ theme: t }) }, h("i", { style: `background:${pic}` }), h("span", { text: lt(key) }));
  const light = isLight(look);
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.look.title") }),
    h("div", { class: "lab-look-row" }, h("b", { text: lt("lab.look.mode") }),
      h("div", { class: "lab-look-opts" },
        theme("dark", "lab.look.dark", "linear-gradient(90deg,#18212e 0 30%,#3a2a1e 30%)"),
        theme("light", "lab.look.light", "linear-gradient(90deg,#ffffff 0 30%,#d6d0c6 30%)"),
        theme("auto", "lab.look.auto", "linear-gradient(135deg,#18212e 0 50%,#ffffff 50%)"))),
    h("div", { class: "lab-look-row" }, h("b", { text: lt("lab.look.accent") }),
      h("div", { class: "lab-look-opts" }, ...ACCENTS.map((a) =>
        h("button", { class: `lab-look-dot${look.accent === a.id ? " on" : ""}`, style: `--c:${light ? a.light : a.dark}`, title: lt(a.key), "aria-label": lt(a.key), onclick: () => redo({ accent: a.id }) })))),
    h("div", { class: "lab-look-row" }, h("b", { text: lt("lab.look.room") }),
      h("div", { class: "lab-look-opts" }, ...ROOMS.map((r) =>
        h("button", { class: `lab-look-dot room${look.room === r.id ? " on" : ""}`, style: `--c:${r.color || "linear-gradient(135deg,#3A2A1E 0 50%,#D6D0C6 50%)"}`, title: lt(r.key), "aria-label": lt(r.key), onclick: () => redo({ room: r.id }) })))),
    h("div", { class: "lab-look-row" }, h("b", { text: lt("lab.g.mat") }),
      h("div", { class: "lab-look-opts" }, ...MATS.map((m) =>
        h("button", { class: `lab-look-dot room${ui.mat === m.color ? " on" : ""}`, style: `--c:${m.color ?? "#A9744A"}`, title: lt(m.key), "aria-label": lt(m.key), onclick: () => redo({ mat: m.color }) })))),
    h("p", { class: "lab-muted small", text: lt("lab.look.note") }),
    h("div", { class: "lab-row end" },
      h("button", { class: "lab-chip", text: lt("lab.look.reset"), onclick: () => { try { localStorage.removeItem(LOOK_KEY); } catch { /* fine */ } ui.mat = null; redo({ mat: "#1F2B3D" }); } }),
      h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })),
  );
}

function settingsDialog() {
  const langSel = h("select", { class: "lab-select" },
    h("option", { value: "en", text: "English" }), h("option", { value: "fr", text: "Français" }), h("option", { value: "sw", text: "Kiswahili" }));
  langSel.value = labLang();
  langSel.addEventListener("change", () => {
    setLangTo(langSel.value);
    settingsDialog();
  });
  const mats = h("div", { class: "lab-swatches" });
  for (const m of MATS)
    mats.append(h("button", { class: `lab-swatch mat${ui.mat === m.color ? " on" : ""}`, style: `--c:${m.color ?? "#A9744A"}`, title: lt(m.key), onclick: () => { saveLook({ mat: m.color }); renderRibbon(); settingsDialog(); } }));
  const shadows = h("input", { type: "checkbox" }) as HTMLInputElement;
  shadows.checked = ui.shadows;
  shadows.addEventListener("change", () => { ui.shadows = shadows.checked; bench.setShadows(ui.shadows); renderRibbon(); });
  const row = (key: LabKey, ...c: Node[]) => h("label", { class: "lab-set-row" }, h("span", { text: lt(key) }), ...c);
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.fm.settings").replace(/…$/, "") }),
    row("lab.lang", langSel),
    row("lab.g.mat", mats),
    row("lab.tool.shadows", shadows),
    h("button", { class: "lab-chip wide", text: `🎨 ${lt("lab.look.title")}…`, onclick: appearanceDialog }),
    h("p", { class: "lab-muted", text: lt("lab.fm.settingsNote") }),
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })),
  );
}

// ─── Projects: new, ready, save, open ──────────────────────────────────────────

function newBench() {
  clearBurns();
  void keepWork();
  if (running) setRunning(false);
  history.push(clone(circuit));
  project = { kind: "free", name: null };
  dirty = false;
  selected = null;
  setCircuit(emptyCircuit(), false);
  renderLeft();
  bench.setView("home");
}

// ─── A plan from the Project Builder ────────────────────────────────────────────

/** The Project Builder (or Telegram) leaves a plan here, then opens the lab. */
const IMPORT_KEY = "emery.labImport";

let lastImport = 0;
function checkImport() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(IMPORT_KEY);
    if (raw) localStorage.removeItem(IMPORT_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const data = JSON.parse(raw) as { plan: Plan; at?: number; history?: string[] };
    if (data.at && Date.now() - data.at > 30 * 60_000) return;
    if (data.at && data.at === lastImport) return;
    lastImport = data.at ?? Date.now();
    if (data.plan && Array.isArray(data.plan.parts)) {
      pendingBuilder = { title: data.plan.title, summary: data.plan.summary ?? "", history: (data.history ?? []).slice(-10).map((x) => String(x).slice(0, 700)) };
      importDialog(data.plan);
    }
  } catch {
    /* not a plan */
  }
}

/** "Here's your project": build it for me, or guide me step by step. */
function importDialog(plan: Plan) {
  const placed = placePlan(plan);
  if (placed.error) {
    modal(h("b", { class: "lab-modal-title", text: plan.title }), h("p", { text: lt(placed.error === "esp" ? "lab.plan.esp" : "lab.plan.noBoard") }),
      h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.shop.close"), onclick: closeModal })));
    return;
  }
  const notes: HTMLElement[] = [];
  if (placed.skipped.length) notes.push(h("p", { class: "lab-warn-line", text: lt("lab.plan.skipped", { parts: placed.skipped.join(", ") }) }));
  if (placed.missingLibs.length) notes.push(h("p", { class: "lab-warn-line", text: lt("lab.plan.libs", { libs: placed.missingLibs.join(", ") }) }));
  if (placed.loose.length) notes.push(h("p", { class: "lab-warn-line", text: lt("lab.plan.loose", { ends: placed.loose.slice(0, 6).join(", ") }) }));
  const count = placed.circuit.parts.length - 2 + placed.circuit.links.filter((l) => l.type === "resistor").length;
  modal(
    h("span", { class: "lab-kicker", text: lt("lab.plan.from") }),
    h("b", { class: "lab-modal-title", text: plan.title }),
    plan.summary ? h("p", { class: "lab-muted", text: plan.summary }) : null,
    h("p", { text: lt("lab.plan.ready", { n: count, steps: placed.steps.length }) }),
    ...notes,
    h("div", { class: "lab-plan-choice" },
      h("button", { class: "lab-plan-btn pink", onclick: () => { closeModal(); openPlan(plan, placed, "build"); } },
        h("b", { text: lt("lab.plan.build") }), h("span", { text: lt("lab.plan.buildWhat") })),
      h("button", { class: "lab-plan-btn", onclick: () => { closeModal(); openPlan(plan, placed, "guide"); } },
        h("b", { text: lt("lab.plan.guide") }), h("span", { text: lt("lab.plan.guideWhat") }))),
  );
}

function openPlan(plan: Plan, placed: Placement, mode: "build" | "guide") {
  void keepWork();
  const pinLine = (q: { pin: string; to: string[] }) => `• ${q.pin} → ${q.to.join(", ")}`;
  const steps = placed.steps.map((s) => (s.part ? lt("lab.plan.add", { part: s.part.name }) : lt("lab.plan.s0")));
  const hints = placed.steps.map((s) => (s.part ? [s.part.why ?? "", ...s.pins.map(pinLine)].filter(Boolean).join("\n") : lt("lab.plan.h0")));
  const ready: ReadyProject = {
    id: "plan",
    level: "beginner",
    program: "custom",
    steps: placed.steps.map((s) => ({ add: s.add, focus: s.focus })),
    circuit: placed.circuit,
    texts: { title: plan.title, learn: plan.summary ?? "", steps, hints },
  };
  if (running) setRunning(false);
  history.push(clone(circuit));
  const step = mode === "build" ? ready.steps.length : 0;
  project = { kind: "ready", ready, step, fixed: false, diy: mode === "guide" };
  ui.guideOpen = mode === "guide";
  dirty = true;
  selected = null;
  ui.missionFolded = false;
  ui.hintOpen = mode === "guide";
  loadedProgram = ""; // new code: reload the chip and the editor
  setCircuit(circuitAt(ready, step, false), true);
  renderCode();
  renderLeft();
  setTimeout(() => bench.setView("home"), 60);
  endShowHow();
  if (chat.open) renderChat();
  // Build it for me: compile Emery's code and run it straight away.
  if (mode === "build") {
    ui.codeOpen = true;
    renderCode();
    if (build.compiler?.found) void checkAndUpload();
  }
}

function openReady(r: ReadyProject) {
  clearBurns();
  if (PHONE.matches) phonePanel(null);
  void keepWork();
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
    ui.saved = await listMine();
  } catch {
    ui.saved = [];
  }
  if (ui.leftTab === "projects") renderLeft();
  if (document.querySelector(".lab-mp")) renderProjectsPage();
}

// ─── The lab's memory: this person's projects, autosave, "welcome back" ─────────

let me = currentProfile();

/** This person's saved projects (names as they see them), newest first. */
async function listMine(): Promise<{ name: string; saved_at: number }[]> {
  const all = await Bridge.labList();
  return all.flatMap((s) => {
    const name = shownName(me.id, s.name);
    return name === null ? [] : [{ name, saved_at: s.saved_at }];
  });
}
async function saveMine(name: string, circ: Circuit): Promise<string> {
  const stored = await Bridge.labSave(storedName(me.id, cleanName(name)), JSON.stringify({ version: 1, circuit: circ }));
  return shownName(me.id, stored) ?? cleanName(name);
}
const loadMine = (name: string) => Bridge.labLoad(storedName(me.id, name));
const deleteMine = (name: string) => Bridge.labDelete(storedName(me.id, name));

/** What is open, for the autosave. */
function snapshotNow(): Snapshot {
  const open: Snapshot["open"] = project.kind === "ready" && project.ready.id !== "plan"
    ? { kind: "ready", id: project.ready.id, step: project.step, ...(project.diy ? { diy: true } : {}) }
    : { kind: "free", name: project.kind === "free" ? project.name : null };
  return { v: 1, at: Date.now(), open, circuit };
}

let lastAutosave = "";
let lastThumb = 0;
let autosaving = false;
/** True while "Who is working?" is open at start: nothing is kept until someone is picked. */
let picking = false;
/**
 * Keeps the work: every few seconds (and when the page is hidden or closed).
 * New work gets a name on its first change ("My project 3") and is saved
 * under it, so it is in "My projects" even if Save is never pressed.
 */
async function autosave() {
  if (!started || autosaving || picking) return;
  autosaving = true;
  try {
    if (project.kind === "free" && !project.name && dirty && circuit.parts.length) {
      project = { kind: "free", name: freshName(ui.saved.map((s) => s.name), lt("lab.mem.base")) };
      renderTop();
    }
    const snap = snapshotNow();
    const sig = JSON.stringify([snap.open, circuit]);
    if (sig === lastAutosave) return;
    lastAutosave = sig;
    writeAutosave(me.id, snap);
    if (project.kind === "free" && project.name && dirty) {
      const name = await saveMine(project.name, circuit);
      if (project.kind === "free") project.name = name;
      dirty = false;
      renderTop();
      if (Date.now() - lastThumb > 15_000 || !thumbs(me.id)[name]) {
        lastThumb = Date.now();
        takeThumb(name);
      }
      void refreshSaved();
    }
  } catch {
    /* storage full or blocked: try again next time */
  } finally {
    autosaving = false;
  }
}

/** A small picture of the bench for "My projects". */
function takeThumb(name: string) {
  try {
    thumbFrom(name, bench.snapshot());
  } catch {
    /* no picture: fine */
  }
}
function thumbFrom(name: string, dataUrl: string) {
  try {
    const src = new Image();
    src.onload = () => {
      const c = document.createElement("canvas");
      c.width = 240;
      c.height = 150;
      const ctx = c.getContext("2d")!;
      const k = Math.max(240 / src.width, 150 / src.height);
      ctx.drawImage(src, (240 - src.width * k) / 2, (150 - src.height * k) / 2, src.width * k, src.height * k);
      setThumb(me.id, name, c.toDataURL("image/jpeg", 0.72));
      if (document.querySelector(".lab-mp")) renderProjectsPage();
    };
    src.src = dataUrl;
  } catch {
    /* no picture: fine */
  }
}

/**
 * Before opening something else: the work on the bench is kept, so nothing
 * is lost. A saved project is saved again, new work gets a name, and a ready
 * project the student changed becomes their own copy ("Traffic light (mine)").
 * What to keep is read right away, so the caller may open the next thing at once.
 */
async function keepWork() {
  if (!started || picking || !dirty || !circuit.parts.length) return;
  const was = project;
  if (was.kind === "ready" && was.ready.id === "plan") return;
  const circ = clone(circuit);
  const taken = ui.saved.map((s) => s.name);
  let name: string;
  if (was.kind === "free") name = was.name ?? freshName(taken, lt("lab.mem.base"));
  else {
    const base = cleanName(`${projectTitle()} - ${lt("lab.mem.mine")}`);
    name = taken.includes(base) ? freshName(taken, base) : base;
  }
  const pic = (() => { try { return bench.snapshot(); } catch { return ""; } })();
  dirty = false;
  try {
    const saved = await saveMine(name, circ);
    if (pic) thumbFrom(saved, pic);
    if (was.kind === "ready") toast(lt("lab.mem.kept", { name: saved }));
    void refreshSaved();
  } catch {
    /* fine: the autosave still has it */
  }
}

/** Opens what was open last time; false if there is nothing to go back to. */
function restoreLast(quiet = false): boolean {
  const s = readAutosave(me.id);
  if (!s || !s.circuit.parts.length) return false;
  if (s.open.kind === "ready") {
    const id = s.open.id;
    const r = READY.find((x) => x.id === id);
    if (!r) return false;
    const step = Math.max(0, Math.min(r.steps.length, s.open.step));
    project = { kind: "ready", ready: r, step, fixed: false, ...(s.open.diy ? { diy: true } : {}) };
    ui.guideOpen = !!s.open.diy;
    const fresh = checkCircuit(circuitAt(r, step, false));
    dirty = !fresh.ok || JSON.stringify(s.circuit) !== JSON.stringify(fresh.circuit);
  } else {
    project = { kind: "free", name: s.open.name };
    dirty = !s.open.name;
  }
  selected = null;
  loadedProgram = "";
  setCircuit(s.circuit, false);
  lastAutosave = JSON.stringify([snapshotNow().open, circuit]);
  renderLeft();
  renderTop();
  renderCode();
  setTimeout(() => bench.setView("home"), 60);
  if (!quiet) toast(lt("lab.mem.back", { name: projectTitle() }));
  return true;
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

function saveDialog(asNew = false) {
  const input = h("input", { class: "lab-input", value: !asNew && project.kind === "free" && project.name ? project.name : asNew ? `${projectTitle()} 2` : projectTitle(), maxlength: 60 });
  const save = async () => {
    const name = input.value.trim();
    if (!name) return;
    try {
      const saved = await saveMine(name, circuit);
      if (project.kind === "free" && project.name && project.name !== saved && asNew === false) moveThumb(me.id, project.name, null);
      project = { kind: "free", name: saved };
      takeThumb(saved);
      lastAutosave = "";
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
  if (PHONE.matches) phonePanel(null);
  try {
    await keepWork();
    const raw = await loadMine(name);
    const checked = checkCircuit((JSON.parse(raw) as { circuit?: unknown }).circuit);
    if (!checked.ok) throw new Error(lt("lab.fm.badFile"));
    const data = { circuit: checked.circuit };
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
    await deleteMine(name);
    moveThumb(me.id, name, null);
  } catch (e) {
    toast(String(e));
  }
  void refreshSaved();
}

// ─── The course: learn, quiz, lab test, next lesson ─────────────────────────────

const tr = (x: CT) => x[(labLang() as Lang)] ?? x.en;
const prog = () => readProgress(me.id);
const courseState = {
  result: null as { id: string; ok: boolean; hint: string } | null,
  /** The test bar's tips are unfolded. */
  tips: false,
  /** The test bar is folded small. */
  folded: false,
  /** Failed checks per lesson: after HINT_AFTER, "Show me" appears. */
  fails: {} as Record<string, number>,
  /** The hint shown now (30 seconds): the lesson and when it ends. */
  peek: null as { id: string; until: number } | null,
  quiz: null as { id: string; qs: Question[]; picks: (number | null)[]; checked: boolean } | null,
};

/** The lesson whose lab test is on the bench now, if any. */
function courseTestLesson(): Lesson | null {
  const o = prog().open;
  if (!o || project.kind !== "free" || project.name !== o.name) return null;
  return LESSONS.find((l) => l.id === o.id) ?? null;
}

function renderCourse(list: HTMLElement) {
  const p = prog();
  const done = LESSONS.filter((l) => lessonDone(p, l.id)).length;
  const next = nextLesson(p);
  list.append(h("div", { class: "lab-c-top" },
    h("b", { text: lt("lab.c.done", { n: done, total: LESSONS.length }) }),
    h("div", { class: "lab-c-bar" }, h("i", { style: `width:${(100 * done) / LESSONS.length}%` })),
    next ? h("button", { class: "lab-chip pink wide", text: done ? lt("lab.c.continue", { n: lessonNumber(next.id) }) : lt("lab.c.start"), onclick: () => lessonDialog(next.id) }) : h("p", { class: "lab-muted small", text: lt("lab.c.allDone") }),
    h("p", { class: "lab-muted small", text: lt("lab.c.rule", { need: PASS, total: 5 }) })));
  if (p.teacher) list.append(h("p", { class: "lab-c-teacher on", text: `👩‍🏫 ${lt("lab.c.teacherOn")}` }));
  if (p.teacher && IS_TAURI) list.append(h("button", { class: "lab-chip amber wide", text: `🏫 ${lt("lab.cl.mine")}`, onclick: () => void classDialog() }));
  const cm = classMember();
  if (cm) {
    list.append(classPill(cm));
    if (cm.status === "ok") {
      const box = h("div", { class: "lab-cl-work" });
      list.append(box);
      classWork(box);
    }
  }
  UNITS.forEach((u, ui_) => {
    const n = u.lessons.filter((l) => lessonDone(p, l.id)).length;
    list.append(h("div", { class: "lab-list-head", text: `${lt("lab.c.unit", { n: ui_ + 1 })} · ${tr(u.title)} (${n}/${u.lessons.length})` }));
    for (const l of u.lessons) {
      const ok = lessonDone(p, l.id);
      const open = unlocked(p, l.id);
      const st = p.lessons[l.id];
      const sub = ok ? `${lt("lab.c.quizN", { n: st?.quiz ?? 0 })} · ${lt("lab.c.testOk")}` : st?.quiz !== undefined ? lt("lab.c.quizN", { n: st.quiz }) : "";
      list.append(h("button", { class: `lab-c-row${ok ? " done" : open ? " open" : " locked"}${next?.id === l.id ? " next" : ""}`, onclick: () => (open ? lessonDialog(l.id) : toast(lt("lab.c.locked", { n: lessonNumber(LESSONS[LESSONS.indexOf(l) - 1].id) }))) },
        h("span", { class: "lab-c-ico", text: ok ? "✓" : open ? "▶" : "🔒" }),
        h("span", { class: "lab-c-num", text: lessonNumber(l.id) }),
        h("span", { class: "lab-c-name" }, h("b", { text: tr(l.title) }), sub ? h("span", { class: "lab-muted small", text: sub }) : null)));
    }
  });
  // A student's device never shows the teacher's switch (⋯ → Student or teacher changes it).
  if (getRole() === "student") return;
  // Teacher mode: every lesson open (to prepare a class, or to test), for this person only.
  const box = h("input", { type: "checkbox" }) as HTMLInputElement;
  box.checked = !!p.teacher;
  box.addEventListener("change", () => {
    if (!box.checked) return setTeacher(false);
    box.checked = false;
    // Turning it on needs the teacher's PIN (made the first time).
    teacherPinDialog(teacherPin() ? "ask" : "create", () => setTeacher(true));
  });
  list.append(h("label", { class: "lab-c-teacher" }, box, h("span", {}, h("b", { text: `🔒 ${lt("lab.c.teacher")}` }), h("span", { class: "lab-muted small", text: lt("lab.c.teacherNote") }))));
  if (p.teacher && teacherPin()) list.append(h("button", { class: "lab-c-howbtn", text: lt("lab.c.changePin"), onclick: () => teacherPinDialog("ask", () => teacherPinDialog("create", () => toast(lt("lab.c.pinChanged")))) }));
}

// ─── Classes: the teacher's PC as the classroom hub ─────────────────────────

let classTimer = 0;
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? lt("lab.cl.now") : m < 60 ? lt("lab.cl.min", { n: m }) : m < 1440 ? lt("lab.cl.hour", { n: Math.round(m / 60) }) : lt("lab.cl.day", { n: Math.round(m / 1440) });
};

/** The teacher's class: create it, open it to the room, approve students, see their progress. */
let classTab: "room" | "table" | "quizzes" | "week" = "room";
let quizDraft: ClassQuiz | null = null;

async function classDialog() {
  let v: ClassView;
  try {
    v = await Bridge.classGet();
  } catch {
    return toast(lt("lab.cl.desktopOnly"));
  }
  const body = h("div", { class: "lab-cl" });
  const act = async (f: () => Promise<ClassView>) => {
    try {
      v = await f();
    } catch (e) {
      toast(String(e));
    }
    draw();
  };
  const draw = () => {
    clear(body);
    const c = v.class;
    if (!c) {
      const name = h("input", { class: "lab-input", placeholder: lt("lab.cl.namePh"), maxlength: 60 }) as HTMLInputElement;
      const make = () => name.value.trim() ? act(() => Bridge.classCreate(name.value)) : name.focus();
      name.addEventListener("keydown", (e) => e.key === "Enter" && void make());
      body.append(h("p", { class: "lab-muted", text: lt("lab.cl.intro") }), h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.name") }), name),
        h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.cl.create"), onclick: () => void make() })));
      setTimeout(() => name.focus(), 30);
      return;
    }
    const waiting = c.students.filter((x) => x.status === "pending");
    const tabs = h("div", { class: "lab-cl-tabs" },
      ...(["room", "table", "quizzes", "week"] as const).map((t) => h("button", { class: `lab-tab${classTab === t ? " on" : ""}`, text: lt(`lab.cl.tab.${t}` as LabKey) + (t === "room" && waiting.length ? ` (${waiting.length})` : ""), onclick: () => { classTab = t; quizDraft = null; draw(); } })));
    body.append(h("div", { class: "lab-cl-title" }, h("b", { text: c.name }), h("span", { class: "lab-cl-code small", text: c.code }), h("span", { class: `lab-cl-state ${v.open ? "on" : ""}`, text: v.open ? lt("lab.cl.isOpen") : lt("lab.cl.isClosed") })), tabs);
    if (classTab === "room") drawRoom(c);
    if (classTab === "table") drawTable(c);
    if (classTab === "quizzes") drawQuizzes(c);
    if (classTab === "week") drawWeek(c);
  };

  type C = NonNullable<ClassView["class"]>;

  const drawRoom = (c: C) => {
    const ip = v.addresses[0];
    const url = ip ? `http://${ip}:${v.port}/lab.html?join=${c.code}` : "";
    body.append(h("div", { class: "lab-cl-head" },
      h("div", {}, h("p", { class: "lab-muted small", text: lt("lab.cl.code") }), h("b", { class: "lab-cl-code", text: c.code })),
      h("button", { class: `lab-chip ${v.open ? "" : "pink"}`, text: v.open ? lt("lab.cl.close") : lt("lab.cl.open"), onclick: () => act(async () => { try { return await Bridge.classOpen(!v.open); } catch (e) { toast(String(e)); return Bridge.classGet(); } }) })));
    if (v.open && url) {
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      const pic = h("div", { class: "lab-cl-qr" });
      pic.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
      body.append(h("div", { class: "lab-cl-join" }, pic,
        h("div", {}, h("b", { text: lt("lab.cl.howTitle") }),
          h("ol", { class: "lab-cl-steps" }, h("li", { text: lt("lab.cl.how1") }), h("li", { text: lt("lab.cl.how2") }), h("li", { text: lt("lab.cl.how3") })),
          h("p", { class: "lab-muted small", text: lt("lab.cl.orType") }), h("code", { class: "lab-cl-url", text: url }),
          ...(v.addresses.length > 1 ? [h("p", { class: "lab-muted small", text: `${lt("lab.cl.other")} ${v.addresses.slice(1).map((a) => `http://${a}:${v.port}`).join(" · ")}` })] : []))));
    } else if (v.open) body.append(h("p", { class: "lab-c-why", text: lt("lab.cl.noNet") }));
    else body.append(h("p", { class: "lab-muted small", text: lt("lab.cl.closedNote") }));
    if (v.error) body.append(h("p", { class: "lab-c-why", text: v.error }));
    const waiting = c.students.filter((x) => x.status === "pending");
    if (waiting.length) {
      body.append(h("div", { class: "lab-list-head", text: lt("lab.cl.waiting", { n: waiting.length }) }));
      for (const st of waiting)
        body.append(h("div", { class: "lab-cl-row wait" }, h("b", { text: st.name }), h("span", { class: "lab-muted small", text: ago(st.joined_at) }), h("span", { class: "lab-grow" }),
          h("button", { class: "lab-chip small pink", text: `✓ ${lt("lab.cl.approve")}`, onclick: () => act(() => Bridge.classDecide(st.id, "ok")) }),
          h("button", { class: "lab-chip small", text: "✗", title: lt("lab.cl.refuse"), onclick: () => act(() => Bridge.classDecide(st.id, "no")) })));
    }
    const ok = c.students.filter((x) => x.status === "ok").sort((a, b) => a.name.localeCompare(b.name));
    body.append(h("div", { class: "lab-list-head", text: lt("lab.cl.students", { n: ok.length }) }));
    if (!ok.length) body.append(h("p", { class: "lab-muted small", text: lt("lab.cl.none") }));
    for (const st of ok) {
      const lessons = st.progress?.lessons ?? {};
      const passed = LESSONS.filter((l) => lessons[l.id]?.test).length;
      const quizzes = LESSONS.map((l) => lessons[l.id]?.quiz).filter((x): x is number => x !== undefined);
      const avg = quizzes.length ? quizzes.reduce((a, x) => a + x, 0) / quizzes.length : null;
      const nextL = LESSONS.find((l) => !lessons[l.id]?.test);
      body.append(h("div", { class: "lab-cl-row" },
        h("div", { class: "lab-cl-who" }, h("b", { text: st.name }), h("span", { class: "lab-muted small", text: `${lt("lab.cl.seen")} ${ago(st.last_seen)}` })),
        h("div", { class: "lab-cl-prog" },
          h("div", { class: "lab-c-bar" }, h("i", { style: `width:${(100 * passed) / LESSONS.length}%` })),
          h("span", { class: "small", text: `${lt("lab.c.done", { n: passed, total: LESSONS.length })}${avg !== null ? ` · ${lt("lab.cl.avg", { n: avg.toFixed(1) })}` : ""}${nextL ? ` · ${lt("lab.cl.at", { n: lessonNumber(nextL.id) })}` : ""}` })),
        h("button", { class: "lab-chip small ghost", text: "✗", title: lt("lab.cl.remove"), onclick: () => { if (confirm(lt("lab.cl.removeAsk", { name: st.name }))) void act(() => Bridge.classDecide(st.id, "remove")); } })));
    }
    body.append(h("div", { class: "lab-row end" },
      h("button", { class: "lab-link", text: lt("lab.cl.delete"), onclick: () => { if (confirm(lt("lab.cl.deleteAsk", { name: c.name }))) void act(() => Bridge.classDelete()); } }),
      h("button", { class: "lab-chip", text: lt("lab.ok"), onclick: closeModal })));
  };

  /** Every student against every lesson (and every class quiz): who is ahead, who is stuck. */
  const drawTable = (c: C) => {
    const ok = c.students.filter((x) => x.status === "ok").sort((a, b) => a.name.localeCompare(b.name));
    if (!ok.length) return body.append(h("p", { class: "lab-muted", text: lt("lab.cl.none") }));
    const a = c.assignment;
    const inWeek = (id: string) => {
      if (!a) return false;
      const i = LESSONS.findIndex((l) => l.id === id), f = LESSONS.findIndex((l) => l.id === a.from), t = LESSONS.findIndex((l) => l.id === a.to);
      return f >= 0 && t >= 0 && i >= Math.min(f, t) && i <= Math.max(f, t);
    };
    const quizzes = c.quizzes;
    const table = h("table", { class: "lab-cl-table" });
    table.append(h("tr", {}, h("th", { text: lt("lab.cl.student") }),
      ...LESSONS.map((l) => h("th", { class: inWeek(l.id) ? "week" : "", title: tr(l.title), text: lessonNumber(l.id) })),
      ...quizzes.map((q) => h("th", { class: "quiz", title: q.title, text: `📝${quizzes.indexOf(q) + 1}` }))));
    for (const st of ok) {
      const ls = st.progress?.lessons ?? {};
      table.append(h("tr", {}, h("td", { class: "who", text: st.name }),
        ...LESSONS.map((l) => {
          const x = ls[l.id];
          const cls = x?.test ? "pass" : x?.quiz !== undefined ? (x.quiz >= PASS ? "quiz" : "low") : "";
          return h("td", { class: `${cls}${inWeek(l.id) ? " week" : ""}`, title: x ? `${tr(l.title)} · ${lt("lab.c.quizN", { n: x.quiz ?? 0 })}${x.test ? " · " + lt("lab.c.testOk") : ""}` : tr(l.title), text: x?.test ? "✓" : x?.quiz !== undefined ? String(x.quiz) : "" });
        }),
        ...quizzes.map((q) => {
          const r = st.quizzes?.[q.id];
          return h("td", { class: r ? (r.score / r.total >= 0.5 ? "pass" : "low") : "", text: r ? `${r.score}/${r.total}` : "" });
        })));
    }
    body.append(h("div", { class: "lab-cl-legend small lab-muted" },
      h("span", {}, h("i", { class: "pass" }), lt("lab.cl.legPass")), h("span", {}, h("i", { class: "quiz" }), lt("lab.cl.legQuiz")), h("span", {}, h("i", { class: "low" }), lt("lab.cl.legLow")),
      ...(a ? [h("span", {}, h("i", { class: "week" }), lt("lab.cl.legWeek"))] : [])),
      h("div", { class: "lab-cl-tablewrap" }, table));
  };

  /** The teacher's own quizzes: write, open to the class, see the results. */
  const drawQuizzes = (c: C) => {
    if (quizDraft) return drawEditor();
    body.append(h("p", { class: "lab-muted small", text: lt("lab.cl.quizIntro") }),
      h("div", { class: "lab-row" }, h("button", { class: "lab-chip pink", text: `＋ ${lt("lab.cl.newQuiz")}`, onclick: () => { quizDraft = { id: "", title: "", questions: [{ q: "", options: ["", "", "", ""], right: 0, why: "" }], created_at: 0, open: false }; draw(); } })));
    const ok = c.students.filter((x) => x.status === "ok");
    for (const q of c.quizzes) {
      const results = ok.map((st) => st.quizzes?.[q.id]).filter((r): r is NonNullable<typeof r> => !!r);
      const avg = results.length ? results.reduce((a, r) => a + r.score, 0) / results.length : null;
      body.append(h("div", { class: "lab-cl-row" },
        h("div", { class: "lab-cl-who" }, h("b", { text: q.title }), h("span", { class: "lab-muted small", text: lt("lab.cl.qCount", { n: q.questions.length }) })),
        h("div", { class: "lab-cl-prog" }, h("span", { class: "small", text: lt("lab.cl.answered", { n: results.length, total: ok.length }) + (avg !== null ? ` · ${lt("lab.cl.qAvg", { n: avg.toFixed(1), total: q.questions.length })}` : "") })),
        h("button", { class: `lab-chip small ${q.open ? "pink" : ""}`, text: q.open ? lt("lab.cl.qOpen") : lt("lab.cl.qClosed"), title: lt("lab.cl.qToggle"), onclick: () => act(() => Bridge.classQuizSave({ ...q, open: !q.open })) }),
        h("button", { class: "lab-chip small ghost", text: "✎", title: lt("lab.cl.edit"), onclick: () => { quizDraft = JSON.parse(JSON.stringify(q)); quizDraft!.questions.forEach((x) => { while (x.options.length < 4) x.options.push(""); }); draw(); } }),
        h("button", { class: "lab-chip small ghost", text: "✗", title: lt("lab.cl.qDelete"), onclick: () => { if (confirm(lt("lab.cl.qDeleteAsk", { name: q.title }))) void act(() => Bridge.classQuizDelete(q.id)); } })));
    }
    if (!c.quizzes.length) body.append(h("p", { class: "lab-muted small", text: lt("lab.cl.noQuiz") }));
  };

  const drawEditor = () => {
    const d = quizDraft!;
    const title = h("input", { class: "lab-input", value: d.title, placeholder: lt("lab.cl.qTitlePh"), maxlength: 80 }) as HTMLInputElement;
    title.addEventListener("input", () => (d.title = title.value));
    body.append(h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.qTitle") }), title));
    d.questions.forEach((x, qi) => {
      const box = h("div", { class: "lab-cl-qedit" });
      const qa = h("textarea", { class: "lab-input", rows: 2, placeholder: lt("lab.cl.qPh") }) as HTMLTextAreaElement;
      qa.value = x.q;
      qa.addEventListener("input", () => (x.q = qa.value));
      box.append(h("div", { class: "lab-row" }, h("b", { text: `${qi + 1}.` }), h("span", { class: "lab-grow" }),
        d.questions.length > 1 ? h("button", { class: "lab-link small", text: lt("lab.cl.qRemove"), onclick: () => { d.questions.splice(qi, 1); draw(); } }) : null), qa);
      x.options.forEach((o, oi) => {
        const radio = h("input", { type: "radio", name: `right-${qi}`, title: lt("lab.cl.qRight") }) as HTMLInputElement;
        radio.checked = x.right === oi;
        radio.addEventListener("change", () => (x.right = oi));
        const inp = h("input", { class: "lab-input", value: o, placeholder: lt("lab.cl.qOption", { n: oi + 1 }), maxlength: 140 }) as HTMLInputElement;
        inp.addEventListener("input", () => (x.options[oi] = inp.value));
        box.append(h("label", { class: "lab-cl-opt" }, radio, inp));
      });
      const why = h("input", { class: "lab-input", value: x.why, placeholder: lt("lab.cl.qWhyPh"), maxlength: 300 }) as HTMLInputElement;
      why.addEventListener("input", () => (x.why = why.value));
      box.append(h("p", { class: "lab-muted small", text: lt("lab.cl.qRightNote") }), why);
      body.append(box);
    });
    body.append(h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", text: `＋ ${lt("lab.cl.qAdd")}`, onclick: () => { d.questions.push({ q: "", options: ["", "", "", ""], right: 0, why: "" }); draw(); } }),
      h("span", { class: "lab-grow" }),
      h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => { quizDraft = null; draw(); } }),
      h("button", { class: "lab-chip pink", text: lt("lab.cl.qSave"), onclick: async () => {
        try {
          v = await Bridge.classQuizSave(d);
          quizDraft = null;
          toast(lt("lab.cl.qSaved"));
        } catch (e) {
          toast(String(e));
        }
        draw();
      } })));
  };

  /** What the class should do now: a range of lessons, by a day, with a note. */
  const drawWeek = (c: C) => {
    const a = c.assignment;
    const pick = (val: string) => {
      const sel = h("select", { class: "lab-select" }) as HTMLSelectElement;
      for (const l of LESSONS) sel.append(h("option", { value: l.id, text: `${lessonNumber(l.id)} · ${tr(l.title)}` }));
      sel.value = val;
      return sel;
    };
    const next = LESSONS[0].id;
    const from = pick(a?.from ?? next), to = pick(a?.to ?? next);
    const due = h("input", { class: "lab-input", type: "date", value: a?.due ?? "" }) as HTMLInputElement;
    const note = h("textarea", { class: "lab-input", rows: 2, placeholder: lt("lab.cl.notePh"), maxlength: 300 }) as HTMLTextAreaElement;
    note.value = a?.note ?? "";
    body.append(h("p", { class: "lab-muted small", text: lt("lab.cl.weekIntro") }),
      h("div", { class: "lab-cl-week" },
        h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.from") }), from),
        h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.to") }), to),
        h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.due") }), due)),
      h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.note") }), note),
      h("div", { class: "lab-row end" },
        a ? h("button", { class: "lab-link", text: lt("lab.cl.clearWeek"), onclick: () => act(() => Bridge.classAssign(null)) }) : null,
        h("button", { class: "lab-chip pink", text: lt("lab.cl.saveWeek"), onclick: async () => { await act(() => Bridge.classAssign({ from: from.value, to: to.value, due: due.value, note: note.value })); toast(lt("lab.cl.weekSaved")); } })));
    if (a) {
      const ok = c.students.filter((x) => x.status === "ok");
      const f = LESSONS.findIndex((l) => l.id === a.from), t = LESSONS.findIndex((l) => l.id === a.to);
      const ids = LESSONS.slice(Math.min(f, t), Math.max(f, t) + 1).map((l) => l.id);
      const done = ok.filter((st) => ids.every((id) => st.progress?.lessons?.[id]?.test)).length;
      body.append(h("p", { class: "lab-cl-pill ok", text: lt("lab.cl.weekDone", { n: done, total: ok.length }) }));
    }
  };

  draw();
  modal(h("b", { class: "lab-modal-title", text: `🏫 ${lt("lab.cl.mine")}` }), body);
  body.closest(".lab-modal")?.classList.add("wide");
  // New students and progress arrive while the window is open (not while the teacher is typing).
  clearInterval(classTimer);
  classTimer = window.setInterval(async () => {
    if (!body.isConnected) return clearInterval(classTimer);
    if (quizDraft || classTab === "week") return;
    const before = JSON.stringify(v);
    try {
      v = await Bridge.classGet();
    } catch {
      return;
    }
    if (JSON.stringify(v) !== before && !body.contains(document.activeElement)) draw();
  }, 3000);
}

/** The teacher's work, on the student's Course page: the week's lessons and the class quizzes. */
function classWork(box: HTMLElement) {
  void work().then((w) => {
    if (!w || !box.isConnected) return;
    const a = w.assignment;
    if (a) {
      const date = a.due ? new Date(a.due + "T12:00").toLocaleDateString(labLang(), { weekday: "short", day: "numeric", month: "short" }) : "";
      box.append(h("div", { class: "lab-cl-assign" }, h("b", { text: `📌 ${lt("lab.cl.fromTeacher")}` }),
        h("span", { text: `${lt("lab.cl.lessons", { from: lessonNumber(a.from), to: lessonNumber(a.to) })}${date ? ` · ${lt("lab.cl.by", { date })}` : ""}` }),
        ...(a.note ? [h("span", { class: "lab-muted small", text: a.note })] : [])));
    }
    if (w.quizzes.length) {
      box.append(h("div", { class: "lab-list-head", text: `📝 ${lt("lab.cl.classQuizzes")}` }));
      for (const q of w.quizzes)
        box.append(h("button", { class: `lab-c-row${q.done ? " done" : " open"}`, onclick: () => void takeClassQuiz(q.id) },
          h("span", { class: "lab-c-ico", text: q.done ? "✓" : "▶" }),
          h("span", { class: "lab-c-name" }, h("b", { text: q.title }), h("span", { class: "lab-muted small", text: q.done ? lt("lab.cl.yourScore", { n: q.done.score, total: q.done.total }) : lt("lab.cl.qCount", { n: q.count }) }))));
    }
  });
}

/** A class quiz on the blackboard: one try, checked on the teacher's PC. */
async function takeClassQuiz(id: string) {
  const q = await quiz(id);
  if (!q) return toast(lt("lab.cl.offline"));
  const picks: number[] = q.questions.map(() => -1);
  const body = h("div", { class: "lab-c-quiz" });
  const draw = (res: QuizAnswer | null) => {
    clear(body);
    const board = h("div", { class: `lab-chalk${res ? "" : " writing"}` },
      h("div", { class: "lab-chalk-head" }, h("span", { text: q.title }), h("span", { class: "lab-chalk-rule", text: res ? lt("lab.cl.yourScore", { n: res.score, total: res.total }) : lt("lab.cl.oneTry") })));
    q.questions.forEach((qq, i) => {
      const box = h("div", { class: "lab-c-q", style: `--d:${i * 0.35}s` }, h("b", { text: `${i + 1}. ${qq.q}` }));
      const opts = h("div", { class: "lab-c-opts" });
      qq.options.forEach((o, oi) => {
        const mine = (res ? res.picks[i] : picks[i]) === oi;
        const right = res ? res.review[i].right === oi : false;
        const b = h("button", { class: `lab-c-opt${mine ? " on" : ""}${res && right ? " right" : ""}${res && mine && !right ? " wrong" : ""}`, text: o, disabled: !!res, onclick: () => {
          picks[i] = oi;
          opts.querySelectorAll(".lab-c-opt").forEach((x, k) => x.classList.toggle("on", k === oi));
        } });
        opts.append(b);
      });
      box.append(opts);
      if (res && res.review[i].why) box.append(h("p", { class: `lab-c-why${res.picks[i] === res.review[i].right ? " ok" : ""}`, text: res.review[i].why }));
      board.append(box);
    });
    body.append(board, h("div", { class: "lab-chalk-tray" }, h("i"), h("i", { class: "y" }), h("i", { class: "p" }), h("b")));
    body.append(h("div", { class: "lab-row end" }, res
      ? h("button", { class: "lab-chip pink", text: lt("lab.ok"), onclick: () => { closeModal(); if (ui.leftTab === "course") renderLeft(); } })
      : h("button", { class: "lab-chip pink", text: lt("lab.cl.send"), onclick: async () => {
        if (picks.some((p) => p < 0) && !confirm(lt("lab.cl.notAll"))) return;
        const r = await answer(id, picks);
        if (!r) return toast(lt("lab.cl.offline"));
        draw(r);
      } })));
  };
  modal(h("b", { class: "lab-modal-title", text: `📝 ${q.title}` }), body);
  body.closest(".lab-modal")?.classList.add("wide");
  // Already answered: show the result straight away.
  const done = (await work())?.quizzes.find((x) => x.id === id)?.done;
  if (done) {
    const r = await answer(id, picks);
    draw(r);
  } else draw(null);
}

/** On a student's phone: which class, and whether the teacher has let them in. */
function classPill(m: Member) {
  const state = m.status === "ok" ? lt("lab.cl.in") : m.status === "pending" ? lt("lab.cl.waitTeacher") : lt("lab.cl.out");
  return h("div", { class: `lab-cl-pill ${m.status}` }, h("span", { text: `🏫 ${m.class} · ${m.name}` }), h("span", { class: "lab-muted small", text: state }));
}

/** "Join your class": the student opened the teacher's QR code. */
async function joinDialog(code: string) {
  const name = await classInfo(code);
  if (!name) return toast(lt("lab.cl.badCode"));
  const input = h("input", { class: "lab-input", placeholder: lt("lab.cl.yourNamePh"), maxlength: 40, value: me.name ?? "" }) as HTMLInputElement;
  const msg = h("p", { class: "lab-muted small", text: lt("lab.cl.joinNote") });
  const go = async () => {
    if (!input.value.trim()) return input.focus();
    const r = await joinClass(code, input.value);
    if (typeof r === "string") {
      msg.textContent = lt(r === "full" ? "lab.cl.full" : r === "offline" ? "lab.cl.offline" : "lab.cl.badCode");
      msg.classList.add("bad");
      return;
    }
    closeModal();
    window.history.replaceState(null, "", location.pathname);
    beginClassSync();
    toast(lt("lab.cl.asked"));
  };
  input.addEventListener("keydown", (e) => e.key === "Enter" && void go());
  modal(h("b", { class: "lab-modal-title", text: `🏫 ${lt("lab.cl.joinTitle", { name })}` }), msg,
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.cl.yourName") }), input),
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: closeModal }), h("button", { class: "lab-chip pink", text: lt("lab.cl.join"), onclick: () => void go() })));
  setTimeout(() => input.focus(), 30);
}

let classSyncing = 0;
function beginClassSync() {
  if (classSyncing) return;
  classSyncing = startSync(
    () => readProgress(me.id),
    (p) => {
      writeProgress(me.id, { ...readProgress(me.id), lessons: p.lessons });
      if (ui.leftTab === "course") renderLeft();
    },
    (m) => {
      if (m.status === "ok") toast(lt("lab.cl.welcome", { name: m.class }));
      if (m.status === "no" || m.status === "gone") {
        toast(lt("lab.cl.removed"));
        leaveClass();
        clearInterval(classSyncing);
        classSyncing = 0;
      }
      if (ui.leftTab === "course") renderLeft();
    },
  );
}

/** At start: a QR code to join, or a class this phone is already in. */
function startClass() {
  if (IS_TAURI) return;
  const code = joinCode();
  const m = classMember();
  if (m && (!code || code === m.code)) beginClassSync();
  else if (code) void joinDialog(code);
}

// ─── Student or teacher: asked once on each device ──────────────────────────

const ROLE_KEY = "emery.lab.role";
type Role = "student" | "teacher";
function getRole(): Role | null {
  const r = localStorage.getItem(ROLE_KEY);
  return r === "student" || r === "teacher" ? r : null;
}
function setRole(r: Role) {
  localStorage.setItem(ROLE_KEY, r);
}

/** "Are you a student or a teacher?" The first time on a device, or from ⋯ → Student or teacher. */
function roleDialog(first: boolean) {
  const now = getRole();
  const inClass = !!classMember();
  const card = (r: Role, icon: string, title: LabKey, note: LabKey, go: () => void, off = false) =>
    h("button", { class: `lab-role${now === r ? " on" : ""}`, disabled: off, onclick: go },
      h("span", { class: "lab-role-ico", text: icon }), h("b", { text: lt(title) }), h("span", { class: "lab-muted small", text: lt(note) }));
  const asStudent = () => {
    setRole("student");
    if (prog().teacher) setTeacher(false);
    closeModal();
    renderLeft();
    if (!first) toast(lt("lab.role.isStudent"));
  };
  const asTeacher = () => {
    closeModal();
    // Becoming a teacher needs the PIN (made now, the first time).
    teacherPinDialog(teacherPin() ? "ask" : "create", () => {
      setRole("teacher");
      setTeacher(true);
      if (IS_TAURI) void classDialog();
      else {
        toast(lt("lab.role.teacherPhone"));
        showCourse();
      }
    });
  };
  modal(h("b", { class: "lab-modal-title", text: lt(first ? "lab.role.welcome" : "lab.role.title") }),
    h("p", { class: "lab-muted", text: lt("lab.role.ask") }),
    h("div", { class: "lab-roles" },
      card("student", "🎒", "lab.role.student", "lab.role.studentNote", asStudent),
      card("teacher", "👩‍🏫", "lab.role.teacher", inClass ? "lab.role.inClass" : "lab.role.teacherNote", asTeacher, inClass)),
    h("p", { class: "lab-muted small", text: lt("lab.role.later") }),
    ...(first ? [] : [h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: closeModal }))]));
}

function setTeacher(on: boolean) {
  const q = prog();
  if (on) q.teacher = true;
  else delete q.teacher;
  writeProgress(me.id, q);
  renderLeft();
}

/** Asks for the teacher PIN, or makes a new one (typed twice). */
function teacherPinDialog(kind: "ask" | "create", ok: () => void) {
  const pin = h("input", { class: "lab-input lab-pin", type: "password", inputmode: "numeric", maxlength: 4, autocomplete: "off", placeholder: "••••" }) as HTMLInputElement;
  const again = h("input", { class: "lab-input lab-pin", type: "password", inputmode: "numeric", maxlength: 4, autocomplete: "off", placeholder: "••••" }) as HTMLInputElement;
  const msg = h("p", { class: "lab-muted small", text: lt(kind === "ask" ? "lab.c.pinAsk" : "lab.c.pinCreateNote") });
  for (const i of [pin, again]) i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 4); });
  const bad = (k: LabKey) => {
    msg.textContent = lt(k);
    msg.classList.add("bad");
    pin.value = again.value = "";
    pin.focus();
  };
  const go = () => {
    if (pin.value.length !== 4) return bad("lab.mem.pinFour");
    if (kind === "ask") {
      if (pinHash(pin.value) !== teacherPin()) return bad("lab.mem.pinWrong");
    } else {
      if (again.value !== pin.value) return bad("lab.c.pinDiffer");
      setTeacherPin(pinHash(pin.value));
    }
    closeModal();
    ok();
  };
  for (const i of [pin, again]) i.addEventListener("keydown", (e) => e.key === "Enter" && go());
  if (kind === "ask") pin.addEventListener("input", () => pin.value.length === 4 && go());
  modal(
    h("b", { class: "lab-modal-title", text: `🔒 ${lt(kind === "ask" ? "lab.c.pinTitle" : "lab.c.pinCreate")}` }),
    msg,
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.c.pin") }), pin),
    kind === "create" ? h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.c.pinAgain") }), again) : null,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: closeModal }), h("button", { class: "lab-chip pink", text: lt("lab.ok"), onclick: go })),
  );
  setTimeout(() => pin.focus(), 30);
}

function showCourse() {
  ui.leftTab = "course";
  document.body.classList.remove("fold-left");
  if (PHONE.matches) phonePanel("left");
  renderLeft();
}

/** The lesson window: Learn, Quiz, Lab test. */
function lessonDialog(id: string, tab?: "learn" | "quiz" | "test") {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) return;
  const p = prog();
  const st = p.lessons[id] ?? {};
  const page = tab ?? (quizPassed(p, id) ? "test" : "learn");
  if (PHONE.matches) phonePanel(null);
  const tabBtn = (t_: typeof page, text: string, enabled = true) =>
    h("button", { class: `lab-c-tab${page === t_ ? " on" : ""}`, disabled: !enabled, text, onclick: () => lessonDialog(id, t_) });
  const body = h("div", { class: "lab-c-body" });
  modal(
    h("div", { class: "lab-c-head" },
      h("div", { class: "lab-c-titles" }, h("span", { class: "lab-kicker", text: lt("lab.c.lesson", { n: lessonNumber(id) }) }), h("b", { class: "lab-modal-title", text: tr(l.title) })),
      h("button", { class: "lab-chip", text: "✕", title: lt("lab.shop.close"), onclick: closeModal })),
    h("div", { class: "lab-c-tabs" },
      tabBtn("learn", `1 · ${lt("lab.c.learn")}`),
      tabBtn("quiz", `2 · ${lt("lab.c.quiz")}${st.quiz !== undefined ? ` (${st.quiz}/5)` : ""}`),
      tabBtn("test", `3 · ${lt("lab.c.test")}${st.test ? " ✓" : ""}`)),
    body,
  );
  $("#modal").firstElementChild?.classList.add("wide", "lab-lesson");
  if (page === "learn") {
    for (const s of l.learn) body.append("p" in s ? h("p", { class: "lab-c-p", text: tr(s.p) }) : h("pre", { class: "lab-c-code", text: s.code }));
    body.append(h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.c.toQuiz"), onclick: () => { courseState.quiz = null; lessonDialog(id, "quiz"); } })));
  } else if (page === "quiz") renderQuiz(l, body);
  else renderTestPage(l, body);
}

function renderQuiz(l: Lesson, body: HTMLElement) {
  let q = courseState.quiz;
  if (!q || q.id !== l.id) q = courseState.quiz = { id: l.id, qs: shuffled(l.quiz), picks: l.quiz.map(() => null), checked: false };
  const cur = q;
  const teacher = !!prog().teacher;
  if (teacher) body.append(h("p", { class: "lab-c-teacher on", text: `👩‍🏫 ${lt("lab.c.keyNote")}` }));
  // The questions are written on a school blackboard, in chalk.
  const board = h("div", { class: `lab-chalk${cur.checked ? "" : " writing"}` },
    h("div", { class: "lab-chalk-head" }, h("span", { text: tr(l.title) }), h("span", { class: "lab-chalk-rule", text: lt("lab.c.chalkRule", { need: PASS, total: cur.qs.length }) })));
  body.append(board, h("div", { class: "lab-chalk-tray" }, h("i"), h("i", { class: "y" }), h("i", { class: "p" }), h("b")));
  cur.qs.forEach((qq, i) => {
    const box = h("div", { class: "lab-c-q", style: `--d:${i * 0.35}s` }, h("b", { text: `${i + 1}. ${tr(qq.q)}` }));
    const opts = h("div", { class: "lab-c-opts" });
    qq.a.forEach((a, j) => {
      const picked = cur.picks[i] === j;
      // Teacher mode: the answer key (the right answer is marked before checking).
      const key = teacher && !cur.checked && j === qq.right ? " key" : "";
      const cls = (cur.checked ? (j === qq.right ? " right" : picked ? " wrong" : "") : picked ? " on" : "") + key;
      // Picking only marks the answer (no redraw), so the page stays where it is.
      opts.append(h("button", { class: `lab-c-opt${cls}`, disabled: cur.checked, text: tr(a), onclick: (e: Event) => {
        cur.picks[i] = j;
        for (const b of opts.children) b.classList.toggle("on", b === e.currentTarget);
        const go = body.querySelector<HTMLButtonElement>(".lab-c-checkbtn");
        if (go) go.disabled = cur.picks.some((x) => x === null);
      } }));
    });
    box.append(opts);
    if (cur.checked) box.append(h("p", { class: `lab-c-why${cur.picks[i] === qq.right ? " ok" : ""}`, text: `${cur.picks[i] === qq.right ? "✓" : "✗"} ${tr(qq.why)}` }));
    board.append(box);
  });
  const total = cur.qs.length;
  if (!cur.checked) {
    const all = cur.picks.every((x) => x !== null);
    body.append(h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink lab-c-checkbtn", disabled: !all, text: lt("lab.c.checkAnswers"), onclick: () => {
      cur.checked = true;
      const score = cur.qs.filter((qq, i) => cur.picks[i] === qq.right).length;
      const p = prog();
      const st = (p.lessons[l.id] ??= {});
      st.quiz = Math.max(st.quiz ?? 0, score);
      writeProgress(me.id, p);
      lessonDialog(l.id, "quiz");
      setTimeout(() => document.querySelector(".lab-c-score")?.scrollIntoView({ block: "center" }), 30);
      if (ui.leftTab === "course") renderLeft();
    } })));
    return;
  }
  const score = cur.qs.filter((qq, i) => cur.picks[i] === qq.right).length;
  const pass = score >= PASS;
  body.append(h("div", { class: `lab-c-score${pass ? " pass" : ""}` },
    h("b", { text: lt("lab.c.score", { n: score, total }) }),
    h("span", { text: pass ? lt("lab.c.quizPass") : lt("lab.c.quizFail", { need: PASS, total }) })));
  body.append(h("div", { class: "lab-row end" }, ...(pass
    ? [h("button", { class: "lab-chip pink", text: lt("lab.c.toTest"), onclick: () => lessonDialog(l.id, "test") })]
    : [h("button", { class: "lab-chip", text: lt("lab.c.reread"), onclick: () => { courseState.quiz = null; lessonDialog(l.id, "learn"); } }),
       h("button", { class: "lab-chip pink", text: lt("lab.c.retry"), onclick: () => { courseState.quiz = null; lessonDialog(l.id, "quiz"); } })])));
}

function renderTestPage(l: Lesson, body: HTMLElement) {
  const p = prog();
  if (!quizPassed(p, l.id) && !p.teacher) {
    body.append(h("p", { class: "lab-c-p", text: lt("lab.c.needQuiz", { need: PASS, total: 5 }) }),
      h("div", { class: "lab-row end" }, h("button", { class: "lab-chip pink", text: lt("lab.c.quiz"), onclick: () => lessonDialog(l.id, "quiz") })));
    return;
  }
  body.append(h("p", { class: "lab-c-task", text: tr(l.test.task) }));
  if (p.teacher && (l.test.solution || l.test.answer !== undefined)) {
    const ex = l.test.code ? codeExercise(l.test.code) : null;
    body.append(h("p", { class: "lab-c-teacher on", text: `👩‍🏫 ${ex && l.test.answer !== undefined ? lt("lab.c.keyLine", { line: ex.options[l.test.answer] }) : lt("lab.c.keyPicture")}` }));
  }
  if (l.test.tips.length) body.append(h("ul", { class: "lab-c-tips" }, ...l.test.tips.map((x) => h("li", { text: tr(x) }))));
  const passed = !!p.lessons[l.id]?.test;
  const onBench = courseTestLesson()?.id === l.id;
  const next = LESSONS[LESSONS.indexOf(l) + 1];
  body.append(h("div", { class: "lab-row end" },
    passed ? h("span", { class: "lab-c-passed", text: `✓ ${lt("lab.c.passed")}` }) : null,
    h("button", { class: `lab-chip${passed ? "" : " pink"}`, text: onBench ? lt("lab.c.backToTest") : lt("lab.c.startTest"), onclick: () => void startTest(l) }),
    passed && next ? h("button", { class: "lab-chip pink", text: lt("lab.c.next"), onclick: () => lessonDialog(next.id, "learn") }) : null));
}

const testName = (l: Lesson) => cleanName(`${lt("lab.c.lesson", { n: lessonNumber(l.id).replace(".", "-") })} ${tr(l.title)}`);

/** Puts the lesson's test on the bench (the student's earlier try, if there is one). */
async function startTest(l: Lesson) {
  closeModal();
  const name = testName(l);
  const p = prog();
  p.open = { id: l.id, name };
  writeProgress(me.id, p);
  courseState.result = null;
  if (project.kind === "free" && project.name === name) return renderMission();
  if (ui.saved.some((s) => s.name === name)) {
    await openSaved(name);
    renderMission();
    return;
  }
  freshTest(l, name);
}

function freshTest(l: Lesson, name: string) {
  clearBurns();
  void keepWork();
  if (running) setRunning(false);
  history.push(clone(circuit));
  const c = l.test.start?.() ?? emptyCircuit();
  // A "pick the right line" test starts with the line missing (nothing runs yet).
  if (l.test.code) {
    c.program = "custom";
    c.code = { ino: codeExercise(l.test.code).template, hex: "" };
  }
  project = { kind: "free", name };
  dirty = false;
  selected = null;
  courseState.result = null;
  setCircuit(c, false);
  lastAutosave = "";
  renderLeft();
  renderTop();
  renderMission();
  renderCode();
  // Close up from above, so pins and holes are easy to click; the compass folds out of the way.
  ui.compassFolded = true;
  renderCompass();
  setTimeout(() => (c.parts.length ? bench.setView("top", c.parts.length > 2 ? 0.7 : 0.62) : bench.setView("home")), 60);
}

function testApi(): LabTestApi {
  return {
    circuit,
    plugged: (id) => {
      const p = partOf(id);
      return !!p && !!insertion(circuit, p);
    },
    leds: () => {
      resolve();
      return [...(solved?.leds.values() ?? [])].map((x) => (burnt.has(x.id) ? { id: x.id, level: 0, problem: "burnt" } : { id: x.id, level: x.level, problem: x.problem }));
    },
    problems: () => {
      resolve();
      return (solved?.problems ?? []).map((x) => x.kind);
    },
    press: (id, down) => {
      if (down) pressed.add(id);
      else pressed.delete(id);
      resolve();
    },
    run: (sec, every, each) => {
      setRunning(true);
      const end = chip.time + sec;
      while (chip.time < end - 1e-9) {
        chip.runUntil(Math.min(end, chip.time + every));
        resolve();
        each();
      }
    },
    wait: (sec) => {
      const end = chip.time + sec;
      while (chip.time < end - 1e-9) {
        chip.runUntil(Math.min(end, chip.time + 0.02));
        resolve();
      }
    },
    serial: () => ui.serial.join("\n"),
  };
}

/** "Check my work": the lab runs the test on what is on the bench. */
function checkTest() {
  const l = courseTestLesson();
  if (!l) return;
  if (l.test.code && codeExercise(l.test.code).which(circuit.code?.ino) < 0) {
    courseState.result = { id: l.id, ok: false, hint: lt("lab.c.pickFirst") };
    return renderMission();
  }
  let r: CourseResult;
  try {
    r = l.test.check(testApi());
  } catch {
    r = { ok: false, hint: { en: "Something went wrong — try again.", fr: "Un problème est survenu — réessaie.", sw: "Kuna hitilafu — jaribu tena." } };
  }
  // The code keeps running from the start, so the student sees it work (or not).
  if (l.test.code || running) setRunning(true);
  for (const b of circuit.parts) if (b.type === "button") pressed.delete(b.id);
  resolve();
  courseState.result = { id: l.id, ok: r.ok, hint: r.ok ? "" : tr(r.hint) };
  if (!r.ok) {
    courseState.tips = true;
    courseState.fails[l.id] = (courseState.fails[l.id] ?? 0) + 1;
  }
  if (r.ok) {
    const p = prog();
    const st = (p.lessons[l.id] ??= {});
    st.test = true;
    st.at = Date.now();
    writeProgress(me.id, p);
    toast(lt("lab.c.passed"));
    if (ui.leftTab === "course") renderLeft();
  }
  renderMission();
}

/** After this many failed checks, a lab test offers "Show me". */
const HINT_AFTER = 3;
const PEEK_SECONDS = 30;

function showMeButton(l: Lesson): HTMLElement | null {
  const done = !!prog().lessons[l.id]?.test;
  const can = l.test.solution || l.test.answer !== undefined;
  const teacher = !!prog().teacher;
  if (!can || (!teacher && (done || (courseState.fails[l.id] ?? 0) < HINT_AFTER))) return null;
  if (courseState.peek?.id === l.id) return h("p", { class: "lab-c-peeknote", text: lt(l.test.solution ? "lab.c.peekOn" : "lab.c.peekCode", { s: PEEK_SECONDS }) });
  return h("button", { class: "lab-chip lab-c-showme", text: `🖼 ${lt("lab.c.showMe", { s: PEEK_SECONDS })}`, onclick: () => showHint(l) });
}

/**
 * The hint: for 30 seconds, a picture of the finished work in the corner of
 * the bench (or, in a code test, the right line marked ✓). Then it goes away.
 */
function showHint(l: Lesson) {
  const until = Date.now() + PEEK_SECONDS * 1000;
  courseState.peek = { id: l.id, until };
  document.getElementById("peek")?.remove();
  if (l.test.solution) {
    let img = "";
    let crop: { x0: number; y0: number; x1: number; y1: number } | null = null;
    try {
      // Draw the finished work for one picture, then put the student's work back.
      const sol = l.test.solution();
      bench.sync(sol, false);
      img = bench.snapshot();
      // Where the parts are in the picture, to cut away the empty bench around them.
      const r = bench.canvas.getBoundingClientRect();
      for (const p of sol.parts) {
        const f = footprint(p);
        for (const [x, z] of [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]]) {
          const q = bench.screen(new THREE.Vector3(x, 0, z));
          const u = (q.x - r.left) / r.width, v = (q.y - r.top) / r.height;
          crop = crop ? { x0: Math.min(crop.x0, u), y0: Math.min(crop.y0, v), x1: Math.max(crop.x1, u), y1: Math.max(crop.y1, v) } : { x0: u, y0: v, x1: u, y1: v };
        }
      }
    } finally {
      bench.sync(circuit, false);
      for (const id of burnt) bench.setBurnt(id, true);
      bench.select(selected);
      resolve();
    }
    const pic = h("img", { src: img, alt: lt("lab.c.peekTitle") }) as HTMLImageElement;
    if (crop) {
      const c = crop;
      const full = new Image();
      full.onload = () => {
        const pad = 0.06;
        const x0 = Math.max(0, c.x0 - pad) * full.width, y0 = Math.max(0, c.y0 - pad) * full.height;
        const w = Math.min(1, c.x1 + pad) * full.width - x0, hh = Math.min(1, c.y1 + pad) * full.height - y0;
        if (w < 20 || hh < 20) return;
        const cv = document.createElement("canvas");
        cv.width = Math.round(w);
        cv.height = Math.round(hh);
        cv.getContext("2d")!.drawImage(full, x0, y0, w, hh, 0, 0, w, hh);
        pic.src = cv.toDataURL("image/png");
      };
      full.src = img;
    }
    const count = h("b", { class: "lab-c-peekcount", text: String(PEEK_SECONDS) });
    const box = h("div", { class: "lab-c-peek", id: "peek", title: lt("lab.c.peekBig") },
      h("div", { class: "lab-c-peekhead" }, h("span", { text: `💡 ${lt("lab.c.peekTitle")}` }), count, h("button", { class: "lab-chip small", text: "✕", onclick: (e: Event) => { e.stopPropagation(); endHint(); } })),
      pic);
    box.addEventListener("click", () => box.classList.toggle("big"));
    $("#bench").append(box);
  }
  renderMission();
  const tick = setInterval(() => {
    const left = Math.ceil((until - Date.now()) / 1000);
    const c = document.querySelector(".lab-c-peekcount");
    if (c) c.textContent = String(Math.max(0, left));
    if (left <= 0 || courseState.peek?.until !== until) {
      clearInterval(tick);
      if (courseState.peek?.until === until) endHint();
    }
  }, 250);
}

function endHint() {
  courseState.peek = null;
  document.getElementById("peek")?.remove();
  renderMission();
}

/** The lab test bar on the bench (in place of the mission). */
function renderTestBar(m: HTMLElement, l: Lesson) {
  m.style.display = "";
  m.classList.remove("folded");
  m.classList.add("lab-c-testbar");
  const res = courseState.result?.id === l.id ? courseState.result : null;
  m.append(h("div", { class: "lab-mission-head" },
    h("span", { class: "lab-kicker", text: lt("lab.c.kicker", { n: lessonNumber(l.id) }) }),
    h("span", { class: "lab-grow" }),
    h("button", { class: "lab-chip small", text: lt("lab.c.backLesson"), onclick: () => lessonDialog(l.id, "test") }),
    h("button", { class: "lab-chip small", text: courseState.folded ? "＋" : "－", title: courseState.folded ? lt("lab.c.unfold") : lt("lab.c.fold"), onclick: () => { courseState.folded = !courseState.folded; renderMission(); } })));
  // Folded: just the Check button, so the bench (and the Arduino's pins) can be seen.
  if (courseState.folded) {
    m.append(h("div", { class: "lab-row" }, h("button", { class: "lab-chip pink", text: lt("lab.c.check"), onclick: checkTest })));
    const res0 = courseState.result?.id === l.id ? courseState.result : null;
    if (res0) m.append(h("p", { class: `lab-c-result${res0.ok ? " ok" : ""}`, text: res0.ok ? `🎉 ${lt("lab.c.passed")}` : res0.hint }));
    const show = showMeButton(l);
    if (show) m.append(show);
    return;
  }
  m.append(h("b", { class: "lab-mission-text", text: tr(l.test.task) }));
  if (l.test.code) {
    const ex = codeExercise(l.test.code);
    const now = ex.which(circuit.code?.ino);
    const peeking = courseState.peek?.id === l.id && l.test.answer !== undefined;
    const sel = h("select", { class: `lab-select lab-c-pick${peeking ? " peek" : ""}` }, h("option", { value: "-1", text: lt("lab.c.pick") }), ...ex.options.map((o, i) => h("option", { value: String(i), text: peeking && i === l.test.answer ? `✓ ${o}` : o }))) as HTMLSelectElement;
    sel.value = String(now);
    sel.addEventListener("change", () => {
      const n = Number(sel.value);
      if (n < 0) return;
      change((c) => {
        c.program = "custom";
        c.code = ex.pick(n);
      });
      courseState.result = null;
      ensureProgram();
      if (running) setRunning(true);
      renderCode();
      renderMission();
    });
    const pre = h("pre", { class: "lab-c-code small" });
    const [before, ...rest] = ex.template.split("___");
    pre.append(before);
    rest.forEach((after, i) => {
      if (i === 0) pre.append(sel);
      else pre.append(h("span", { class: "lab-c-same", text: now >= 0 ? ex.options[now] : "___" }));
      pre.append(after);
    });
    m.append(pre);
  }
  // The tips, on the bench where they are needed (folded until asked for).
  if (l.test.tips.length) {
    m.append(h("button", { class: "lab-c-howbtn", text: `💡 ${courseState.tips ? lt("lab.c.hideHow") : lt("lab.c.how")}`, onclick: () => { courseState.tips = !courseState.tips; renderMission(); } }));
    if (courseState.tips) m.append(h("ul", { class: "lab-c-tips" }, ...l.test.tips.map((x) => h("li", { text: tr(x) }))));
  }
  if (res) m.append(h("p", { class: `lab-c-result${res.ok ? " ok" : ""}`, text: res.ok ? `🎉 ${lt("lab.c.passed")}` : res.hint }));
  const show = showMeButton(l);
  if (show) m.append(show);
  const next = LESSONS[LESSONS.indexOf(l) + 1];
  const done = !!prog().lessons[l.id]?.test;
  m.append(h("div", { class: "lab-row" },
    h("button", { class: "lab-chip pink", text: lt("lab.c.check"), onclick: checkTest }),
    h("button", { class: "lab-chip", text: lt("lab.c.restart"), onclick: () => freshTest(l, testName(l)) }),
    done ? h("button", { class: "lab-chip pink", text: next ? lt("lab.c.next") : lt("lab.tab.course"), onclick: () => (next ? lessonDialog(next.id, "learn") : showCourse()) }) : null));
}

// ─── My projects: pictures, rename, copy, download, upload ──────────────────────

const mp = { confirm: null as string | null, rename: null as string | null };

function showProjectsPage() {
  mp.confirm = mp.rename = null;
  if (PHONE.matches) phonePanel(null);
  modal(h("div", { class: "lab-mp" }));
  $("#modal").firstElementChild?.classList.add("wide");
  void refreshSaved();
  renderProjectsPage();
}

function personName(p: { id: string; name: string }, i = profiles().findIndex((x) => x.id === p.id)): string {
  return p.name || lt("lab.mem.person", { n: Math.max(1, i + 1) });
}

function renderProjectsPage() {
  const page = document.querySelector<HTMLElement>(".lab-mp");
  if (!page) return;
  clear(page);
  const pics = thumbs(me.id);
  const many = profiles().length > 1;
  page.append(h("div", { class: "lab-mp-head" },
    h("b", { class: "lab-modal-title", text: lt("lab.mem.title") }),
    h("span", { class: "lab-grow" }),
    h("button", { class: "lab-chip", title: lt("lab.mem.people"), text: `👤 ${many ? personName(me) : lt("lab.mem.people")}`, onclick: () => peopleDialog() }),
    h("button", { class: "lab-chip", text: "✕", title: lt("lab.shop.close"), onclick: closeModal })));
  page.append(h("div", { class: "lab-row" },
    h("button", { class: "lab-chip pink", text: `+ ${lt("lab.fm.new")}`, onclick: () => { closeModal(); newBench(); } }),
    h("button", { class: "lab-chip", text: `⤒ ${lt("lab.mem.upload")}`, onclick: () => importProject() })));
  page.append(h("p", { class: "lab-muted small", text: lt("lab.mem.note") }));
  const grid = h("div", { class: "lab-mp-grid" });
  if (!ui.saved.length) grid.append(h("p", { class: "lab-muted", text: lt("lab.mem.none") }));
  for (const s of ui.saved) {
    const open = project.kind === "free" && project.name === s.name;
    const pic = pics[s.name]?.img;
    const card = h("div", { class: `lab-mp-card${open ? " on" : ""}` },
      h("button", { class: "lab-mp-pic", title: lt("lab.open"), onclick: () => { closeModal(); void openSaved(s.name); } },
        pic ? h("img", { src: pic, alt: "" }) : h("span", { text: "⌁" })));
    if (mp.rename === s.name) {
      const input = h("input", { class: "lab-input", value: s.name, maxlength: 50 }) as HTMLInputElement;
      const go = () => void renameSaved(s.name, input.value);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); if (e.key === "Escape") { mp.rename = null; renderProjectsPage(); } });
      card.append(input, h("div", { class: "lab-row" },
        h("button", { class: "lab-chip pink", text: lt("lab.mem.rename"), onclick: go }),
        h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => { mp.rename = null; renderProjectsPage(); } })));
      setTimeout(() => { input.focus(); input.select(); }, 20);
    } else {
      const sure = mp.confirm === s.name;
      card.append(
        h("b", { class: "lab-mp-name", text: s.name }),
        h("span", { class: "lab-muted small", text: `${open ? `${lt("lab.mem.openNow")} · ` : ""}${new Date(s.saved_at).toLocaleString(labLang(), { dateStyle: "medium", timeStyle: "short" })}` }),
        h("div", { class: "lab-row lab-mp-acts" },
          h("button", { class: "lab-chip pink", text: lt("lab.open"), onclick: () => { closeModal(); void openSaved(s.name); } }),
          h("button", { class: "lab-chip", text: lt("lab.mem.rename"), onclick: () => { mp.rename = s.name; mp.confirm = null; renderProjectsPage(); } }),
          h("button", { class: "lab-chip", text: lt("lab.mem.copy"), onclick: () => void copySaved(s.name) }),
          h("button", { class: "lab-chip", text: lt("lab.mem.download"), onclick: () => void downloadSaved(s.name) }),
          h("button", { class: `lab-chip${sure ? " amber solid" : ""}`, text: sure ? lt("lab.mem.sure") : lt("lab.delete"), onclick: () => {
            if (!sure) { mp.confirm = s.name; renderProjectsPage(); return; }
            mp.confirm = null;
            ui.confirmDelete = s.name;
            void deleteSaved(s.name);
          } })));
    }
    grid.append(card);
  }
  page.append(grid);
}

async function readSaved(name: string): Promise<Circuit> {
  const checked = checkCircuit((JSON.parse(await loadMine(name)) as { circuit?: unknown }).circuit);
  if (!checked.ok) throw new Error(lt("lab.fm.badFile"));
  return checked.circuit;
}

async function renameSaved(from: string, to: string) {
  const name = cleanName(to);
  mp.rename = null;
  if (!name || name === from) return renderProjectsPage();
  if (ui.saved.some((s) => s.name === name)) {
    toast(lt("lab.mem.taken", { name }));
    return renderProjectsPage();
  }
  try {
    const circ = await readSaved(from);
    const saved = await saveMine(name, circ);
    await deleteMine(from);
    moveThumb(me.id, from, saved);
    if (project.kind === "free" && project.name === from) {
      project.name = saved;
      renderTop();
    }
  } catch (e) {
    toast(String(e));
  }
  void refreshSaved();
}

async function copySaved(name: string) {
  try {
    const circ = await readSaved(name);
    const copy = freshName(ui.saved.map((s) => s.name), cleanName(`${name} ${lt("lab.mem.copyOf")}`));
    const saved = await saveMine(copy, circ);
    const pic = thumbs(me.id)[name];
    if (pic) setThumb(me.id, saved, pic.img);
    toast(lt("lab.mem.copied", { name: saved }));
  } catch (e) {
    toast(String(e));
  }
  void refreshSaved();
}

async function downloadSaved(name: string) {
  try {
    await downloadFile(name, projectFile(name, await readSaved(name)));
  } catch (e) {
    toast(String(e));
  }
}

/** Gives a project file to the person: the browser's Downloads, or a file on the PC. */
async function downloadFile(name: string, data: string) {
  if (!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    a.download = `${cleanName(name) || "project"}.emerylab.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(lt("lab.mem.downloaded", { name }));
    return;
  }
  const where = await Bridge.labExport(cleanName(name) || "project", data);
  toast(lt("lab.fm.exported", { where }));
}

// ─── People on a shared PC or phone ─────────────────────────────────────────────

/** Switches to another person: their projects, and where they left off. */
async function switchTo(id: string) {
  await keepWork();
  setCurrentProfile(id);
  me = currentProfile();
  lastAutosave = "";
  ui.saved = [];
  if (!restoreLast()) {
    if (running) setRunning(false);
    project = { kind: "free", name: null };
    dirty = false;
    selected = null;
    setCircuit(emptyCircuit(), false);
    renderLeft();
    renderTop();
    toast(lt("lab.mem.hello", { name: personName(me) }));
  }
  void refreshSaved();
}

/** "Who's working?": each person taps their name (and their PIN, if they set one). */
function whoIsWorking(done: () => void, title: LabKey = "lab.mem.who") {
  const list = h("div", { class: "lab-mp-people" });
  const people = profiles();
  people.forEach((p, i) => {
    list.append(h("button", { class: `lab-mp-person${p.id === me.id ? " on" : ""}`, onclick: () => askPin(p, () => {
      closeModal();
      if (p.id === me.id) return done();
      if (picking) {
        // At start: nothing is open yet, so just change who is working.
        setCurrentProfile(p.id);
        me = currentProfile();
        return done();
      }
      void switchTo(p.id).then(done);
    }) }, h("span", { class: "lab-mp-av", text: personName(p, i).slice(0, 1).toUpperCase() }), h("b", { text: personName(p, i) }), p.pin ? h("i", { text: "🔒" }) : null));
  });
  modal(
    h("b", { class: "lab-modal-title", text: lt(title) }),
    list,
    h("div", { class: "lab-row" }, h("button", { class: "lab-chip", text: `+ ${lt("lab.mem.addPerson")}`, onclick: () => addPersonDialog(done) })),
  );
  // Closing it keeps whoever was working last.
  $("#modal").onclick = (e) => { if (e.target === $("#modal")) { closeModal(); done(); } };
}

function askPin(p: { id: string; name: string; pin?: string }, ok: () => void) {
  if (!p.pin) return ok();
  const input = h("input", { class: "lab-input lab-pin", type: "password", inputmode: "numeric", maxlength: 4, autocomplete: "off", placeholder: "••••" }) as HTMLInputElement;
  const msg = h("p", { class: "lab-muted small", text: lt("lab.mem.pinAsk") });
  const check = () => {
    if (pinHash(input.value) === p.pin) return ok();
    msg.textContent = lt("lab.mem.pinWrong");
    msg.classList.add("bad");
    input.value = "";
    input.focus();
  };
  input.addEventListener("input", () => input.value.length === 4 && check());
  input.addEventListener("keydown", (e) => e.key === "Enter" && check());
  modal(h("b", { class: "lab-modal-title", text: personName(p) }), msg, input,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => whoIsWorking(() => undefined) }), h("button", { class: "lab-chip pink", text: lt("lab.ok"), onclick: check })));
  setTimeout(() => input.focus(), 30);
}

function addPersonDialog(done: () => void = () => undefined) {
  const name = h("input", { class: "lab-input", maxlength: 30, placeholder: lt("lab.mem.namePh") }) as HTMLInputElement;
  const pin = h("input", { class: "lab-input lab-pin", type: "password", inputmode: "numeric", maxlength: 4, autocomplete: "off", placeholder: "••••" }) as HTMLInputElement;
  const first = profiles().length === 1 && !profiles()[0].name;
  const firstName = h("input", { class: "lab-input", maxlength: 30, placeholder: lt("lab.mem.namePh") }) as HTMLInputElement;
  const msg = h("p", { class: "lab-muted small", text: lt("lab.mem.pinNote") });
  const add = () => {
    if (!name.value.trim()) return name.focus();
    if (pin.value && !/^\d{4}$/.test(pin.value)) {
      msg.textContent = lt("lab.mem.pinFour");
      msg.classList.add("bad");
      return pin.focus();
    }
    if (first && firstName.value.trim()) updateProfile(ME, { name: firstName.value });
    const p = addProfile(name.value, pin.value);
    closeModal();
    void switchTo(p.id).then(done);
  };
  for (const i of [name, pin, firstName]) i.addEventListener("keydown", (e) => e.key === "Enter" && add());
  pin.addEventListener("input", () => { pin.value = pin.value.replace(/\D/g, "").slice(0, 4); });
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.mem.addPerson") }),
    first ? h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.mem.firstName") }), firstName) : null,
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.mem.newName") }), name),
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.mem.pinOpt") }), pin),
    msg,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => peopleDialog() }), h("button", { class: "lab-chip pink", text: lt("lab.mem.addPerson"), onclick: add })),
  );
  setTimeout(() => (first ? firstName : name).focus(), 30);
}

/** The people on this device: switch, rename, PIN, remove. */
function peopleDialog() {
  const people = profiles();
  const list = h("div", { class: "lab-mp-people col" });
  people.forEach((p, i) => {
    const isMe = p.id === me.id;
    const row = h("div", { class: `lab-mp-prow${isMe ? " on" : ""}` },
      h("span", { class: "lab-mp-av", text: personName(p, i).slice(0, 1).toUpperCase() }),
      h("b", { text: personName(p, i) }), p.pin ? h("i", { text: "🔒" }) : null, h("span", { class: "lab-grow" }));
    if (!isMe) row.append(h("button", { class: "lab-chip pink", text: lt("lab.mem.switch"), onclick: () => askPin(p, () => { closeModal(); void switchTo(p.id); }) }));
    else {
      row.append(h("span", { class: "lab-muted small", text: lt("lab.mem.you") }),
        h("button", { class: "lab-chip", text: lt("lab.mem.rename"), onclick: () => editMeDialog() }));
    }
    if (p.id !== ME && !isMe) row.append(h("button", { class: "lab-chip", text: lt("lab.delete"), onclick: () => removePersonDialog(p) }));
    list.append(row);
  });
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.mem.people") }),
    h("p", { class: "lab-muted small", text: lt("lab.mem.peopleNote") }),
    list,
    h("div", { class: "lab-row" },
      h("button", { class: "lab-chip", text: `+ ${lt("lab.mem.addPerson")}`, onclick: () => addPersonDialog() }),
      h("span", { class: "lab-grow" }),
      h("button", { class: "lab-chip pink", text: lt("lab.mem.title"), onclick: () => showProjectsPage() })),
  );
}

function editMeDialog() {
  const name = h("input", { class: "lab-input", maxlength: 30, value: me.name, placeholder: lt("lab.mem.namePh") }) as HTMLInputElement;
  const pin = h("input", { class: "lab-input lab-pin", type: "password", inputmode: "numeric", maxlength: 4, autocomplete: "off", placeholder: me.pin ? lt("lab.mem.pinKeep") : "••••" }) as HTMLInputElement;
  const noPin = h("input", { type: "checkbox" }) as HTMLInputElement;
  const msg = h("p", { class: "lab-muted small", text: lt("lab.mem.pinNote") });
  pin.addEventListener("input", () => { pin.value = pin.value.replace(/\D/g, "").slice(0, 4); });
  const save = () => {
    if (pin.value && pin.value.length !== 4) {
      msg.textContent = lt("lab.mem.pinFour");
      msg.classList.add("bad");
      return;
    }
    updateProfile(me.id, { name: name.value, ...(noPin.checked ? { pin: "" } : pin.value ? { pin: pin.value } : {}) });
    me = currentProfile();
    peopleDialog();
  };
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.mem.rename") }),
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.mem.newName") }), name),
    h("label", { class: "lab-set-row col" }, h("span", { text: lt("lab.mem.pinOpt") }), pin),
    me.pin ? h("label", { class: "lab-set-row" }, noPin, h("span", { text: lt("lab.mem.pinRemove") })) : null,
    msg,
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => peopleDialog() }), h("button", { class: "lab-chip pink", text: lt("lab.save"), onclick: save })),
  );
}

function removePersonDialog(p: { id: string; name: string }) {
  const go = async () => {
    try {
      for (const s of await Bridge.labList()) if (shownName(p.id, s.name) !== null) await Bridge.labDelete(s.name);
    } catch {
      /* fine */
    }
    removeProfile(p.id);
    peopleDialog();
  };
  modal(
    h("b", { class: "lab-modal-title", text: lt("lab.mem.removeQ", { name: personName(p) }) }),
    h("p", { class: "lab-muted", text: lt("lab.mem.removeNote") }),
    h("div", { class: "lab-row end" }, h("button", { class: "lab-chip", text: lt("lab.cancel"), onclick: () => peopleDialog() }), h("button", { class: "lab-chip amber solid", text: lt("lab.delete"), onclick: () => void go() })),
  );
}

function shoppingList() {
  buildForReal("shop");
}

// ─── Build it for real: what to buy, how to wire it, the code to upload ─────────

/**
 * Typical online prices in US dollars (late 2026, cheap clones and small packs),
 * what to search for, and how the part is sold. Not live prices.
 */
const SHOP: Record<string, { search: string; each: number; pack?: number; packPrice?: number; note?: LabKey }> = {
  uno: { search: "Arduino Uno R3", each: 8, note: "lab.real.note.uno" },
  nano: { search: "Arduino Nano V3 ATmega328P USB-C", each: 4, note: "lab.real.note.uno" },
  shield: { search: "Arduino Uno R3 + Sensor Shield V5.0", each: 11, note: "lab.real.note.uno" },
  usbnano: { search: "USB cable for Arduino Nano (mini-USB or USB-C)", each: 1.5, note: "lab.real.note.usb" },
  usb: { search: "USB A to B cable Arduino", each: 1.5, note: "lab.real.note.usb" },
  breadboard: { search: "400 point breadboard", each: 2.5 },
  led: { search: "5mm LED assortment kit", each: 0.05, pack: 100, packPrice: 4, note: "lab.real.note.pack" },
  resistor: { search: "220 ohm resistor 1/4W", each: 0.02, pack: 100, packPrice: 1.5, note: "lab.real.note.pack" },
  button: { search: "6x6mm tactile push button", each: 0.1, pack: 20, packPrice: 2, note: "lab.real.note.pack" },
  wire: { search: "male to male jumper wires breadboard", each: 0.05, pack: 65, packPrice: 3, note: "lab.real.note.pack" },
  ldr: { search: "LDR light sensor module Arduino", each: 1 },
  pir: { search: "HC-SR501 PIR motion sensor", each: 2, note: "lab.real.note.pir" },
  mic: { search: "KY-038 sound sensor module", each: 1.5 },
  battery9: { search: "9V battery with snap connector", each: 2, note: "lab.real.note.battery" },
  battery12: { search: "8 x AA battery holder 12V", each: 4, note: "lab.real.note.battery12" },
  rgb: { search: "RGB LED 5mm common cathode", each: 0.15, pack: 10, packPrice: 1.5, note: "lab.real.note.rgb" },
  buzzer: { search: "5V active buzzer module", each: 0.5, note: "lab.real.note.buzzer" },
  piezo: { search: "5V passive buzzer", each: 0.5, note: "lab.real.note.piezo" },
  dht11: { search: "DHT11 temperature humidity sensor module", each: 1.5, note: "lab.real.note.dht11" },
  pot: { search: "10k potentiometer breadboard", each: 0.6 },
  motor: { search: "130 DC motor 3-6V with fan propeller", each: 1, note: "lab.real.note.motor" },
  gear: { search: "2WD robot car chassis kit TT motor wheels", each: 4, note: "lab.real.note.gear" },
  driver: { search: "L298N motor driver module", each: 2.5, note: "lab.real.note.driver" },
  battery6: { search: "4 x AA battery holder with switch", each: 1.5, note: "lab.real.note.battery6" },
  "battery11.1": { search: "3S LiPo 11.1V 1300mAh XT60", each: 12, note: "lab.real.note.lipo" },
  esc: { search: "30A BLHeli ESC 2-4S", each: 9, note: "lab.real.note.esc" },
  f450: { search: "F450 frame kit 920KV motors 30A ESC 1045 props", each: 70, note: "lab.real.note.f450" },
  fc: { search: "drone flight controller ArduPilot Pixhawk", each: 35, note: "lab.real.note.fc" },
  rx: { search: "2.4GHz radio transmitter receiver SBUS", each: 12, note: "lab.real.note.rx" },
  bldc: { search: "2207 1750KV brushless motor 5 inch props thrust stand", each: 25, note: "lab.real.note.bldc" },
  npn: { search: "2N2222 NPN transistor", each: 0.1, pack: 20, packPrice: 2, note: "lab.real.note.pack" },
  servo: { search: "SG90 micro servo", each: 2, note: "lab.real.note.servo" },
  sonar: { search: "HC-SR04 ultrasonic sensor", each: 1.5 },
  dht: { search: "DHT22 AM2302 module", each: 3, note: "lab.real.note.dht" },
  bmp: { search: "BMP280 module 5V I2C", each: 1.5, note: "lab.real.note.bmp" },
  turret: { search: "SG90 servo HC-SR04 ultrasonic sensor mount bracket", each: 4.5, note: "lab.real.note.turret" },
  lcd: { search: "1602 LCD 16x2 I2C module blue", each: 4, note: "lab.real.note.lcd" },
  tmp: { search: "TMP36 temperature sensor", each: 1.5, note: "lab.real.note.tmp" },
  battery3: { search: "2 x AA battery holder 3V", each: 1, note: "lab.real.note.battery" },
  "battery3.7": { search: "18650 Li-ion battery with holder", each: 3, note: "lab.real.note.battery" },
};
for (const m of MODULES) SHOP[m.kind] ??= { search: m.search, each: m.price };
for (const k of KIT_PARTS) SHOP[k.kind] ??= { search: k.search, each: k.price };
for (const d of ALL_DC) SHOP[d.kind] ??= { search: `${d.pn} ${d.group === "gear" ? "gear motor" : d.group === "vib" ? "vibration motor" : "DC motor"}`, each: d.price, note: "lab.real.note.motor" };
for (const b of BATTERIES) SHOP[b.kind] ??= { search: b.pn, each: b.price };
for (const p of POTS) SHOP[p.kind] ??= { search: `${p.trim ? "trimmer potentiometer 3296" : "potentiometer"} ${p.kind.split("_")[1]}`, each: p.price };
for (const c of BUTTON_CAPS) SHOP[c.id] ??= { search: "12x12 tactile push button with cap", each: 0.15 };
for (const s of SOUNDS) SHOP[s.kind] ??= { search: s.pn, each: s.price };
for (const d of SERVOS) SHOP[d.kind] ??= { search: `${d.pn} servo`, each: d.price, note: "lab.real.note.servo" };
for (const d of SEMIS) SHOP[d.kind] ??= { search: `${d.pn} ${d.pkg.replace(/^(\D+)(\d)/, "$1-$2")}`, each: d.price };

function openLink(url: string) {
  if ((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) void Bridge.openUrl(url);
  else window.open(url, "_blank", "noopener");
}

/** Hole names in plain words: "c13", "the top − rail (14)". */
function holeWords(pin: string): string {
  const r = /^(tp|tn|bp|bn)(\d+)$/.exec(pin);
  return r ? lt(`lab.real.rail.${r[1]}` as LabKey, { n: r[2] }) : pin;
}

function endWords(ref: PinRef): string {
  const p = partOf(ref.part);
  if (p?.type === "uno") {
    // A Sensor Shield pin: its number, then the row (G = GND, V = 5 V, S = signal).
    const sh = p.kind === "shield" ? /^([GV]?)(A?)(\d+)$/.exec(ref.pin.replace(/^D(\d)/, "$1")) : null;
    if (sh) return lt("lab.real.arduinoPin", { pin: `${sh[2]}${sh[3]} ${sh[1] === "G" ? "G (GND)" : sh[1] === "V" ? "V (5V)" : "S"}` });
    return lt("lab.real.arduinoPin", { pin: ref.pin });
  }
  if (p?.type === "lcd") return lt("lab.real.screenPin", { part: label(p.id), pin: ref.pin });
  if (p?.type === "driver" || p?.type === "esc" || p?.type === "bldc" || p?.type === "f450" || p?.type === "fc" || p?.type === "rx") return lt("lab.real.driverPin", { part: label(p.id), pin: ref.pin });
  if (p?.type === "gear") return lt("lab.real.batLead", { part: label(p.id), lead: ref.pin === "+" ? lt("lab.real.redPlus") : lt("lab.real.blackMinus") });
  if (p?.type === "motor") return lt("lab.real.batLead", { part: label(p.id), lead: ref.pin === "+" ? lt("lab.real.redPlus") : lt("lab.real.blackMinus") });
  if (p?.type === "turret") return ["SGND", "S5V", "SIG"].includes(ref.pin)
    ? lt("lab.real.servoLead", { part: label(p.id), lead: lt(`lab.real.servo.${ref.pin === "S5V" ? "vp" : ref.pin === "SGND" ? "gnd" : "sig"}` as LabKey) })
    : lt("lab.real.turretLead", { part: label(p.id), pin: ref.pin });
  if (p?.type === "servo") return lt("lab.real.servoLead", { part: label(p.id), lead: lt(`lab.real.servo.${ref.pin === "V+" ? "vp" : ref.pin.toLowerCase()}` as LabKey) });
  if (p?.type === "battery") return lt("lab.real.batLead", { part: label(p.id), lead: ref.pin === "+" ? lt("lab.real.redPlus") : lt("lab.real.blackMinus") });
  if (p?.type === "breadboard") return /^(tp|tn|bp|bn)/.test(ref.pin) ? holeWords(ref.pin) : lt("lab.real.hole", { hole: ref.pin });
  return `${label(ref.part)} ${ref.pin}`;
}

/** Build steps in order: board, breadboard, parts in holes, then wires and resistors. */
function wiringSteps(): string[] {
  const steps: string[] = [];
  if (circuit.parts.some((p) => p.type === "uno")) steps.push(lt("lab.real.step.uno"));
  if (circuit.parts.some((p) => p.type === "breadboard")) steps.push(lt("lab.real.step.bb"));
  for (const p of circuit.parts) if (p.type === "battery") steps.push(lt("lab.real.step.battery", { part: label(p.id) }));
  for (const p of circuit.parts) if (p.type === "lcd") steps.push(lt("lab.real.step.lcd", { part: label(p.id) }));
  for (const p of circuit.parts) if (p.type === "motor") steps.push(lt("lab.real.step.motor", { part: label(p.id) }));
  if (circuit.parts.some((p) => p.type === "gear")) steps.push(lt("lab.real.step.car"));
  if (circuit.parts.some((p) => p.type === "bldc")) steps.push(lt("lab.real.step.bldc"));
  if (circuit.parts.some((p) => p.type === "f450")) steps.push(lt("lab.real.step.f450"));
  for (const p of circuit.parts) if (p.type === "servo") steps.push(lt("lab.real.step.servo", { part: label(p.id) }));
  for (const p of circuit.parts) if (p.type === "turret") steps.push(lt("lab.real.step.turret", { part: label(p.id) }));
  for (const p of circuit.parts) {
    if (!pluggable(p.type) || moduleDef(p.kind)?.wired) continue;
    const ins = insertion(circuit, p);
    if (!ins) {
      steps.push(lt("lab.real.step.loose", { part: label(p.id) }));
      continue;
    }
    if (p.type === "led") steps.push(lt("lab.real.step.led", { part: label(p.id), a: holeWords(ins.A.pin), k: holeWords(ins.K.pin) }));
    else if (p.type === "button") steps.push(lt("lab.real.step.button", { part: label(p.id), holes: [ins["1a"], ins["1b"], ins["2a"], ins["2b"]].map((r) => holeWords(r.pin)).join(", ") }));
    else if (p.type === "rgb") steps.push(lt("lab.real.step.rgb", { part: label(p.id), r: holeWords(ins.R.pin), k: holeWords(ins.K.pin), g: holeWords(ins.G.pin), b: holeWords(ins.B.pin) }));
    else if (p.type === "sonar") steps.push(lt("lab.real.step.sonar", { part: label(p.id), vcc: holeWords(ins.VCC.pin), t: holeWords(ins.TRIG.pin), e: holeWords(ins.ECHO.pin), g: holeWords(ins.GND.pin) }));
    else if (p.type === "dht") steps.push(lt("lab.real.step.dht", { part: label(p.id), vcc: holeWords(ins.VCC.pin), d: holeWords(ins.DATA.pin), g: holeWords(ins.GND.pin) }));
    else if (p.type === "bmp") steps.push(lt("lab.real.step.bmp", { part: label(p.id), vcc: holeWords(ins.VCC.pin), g: holeWords(ins.GND.pin), scl: holeWords(ins.SCL.pin), sda: holeWords(ins.SDA.pin) }));
    else if (p.type === "npn") steps.push(lt("lab.real.step.npn", { part: label(p.id), e: holeWords(ins.E.pin), b: holeWords(ins.B.pin), c: holeWords(ins.C.pin) }));
    else if (p.type === "buzzer") steps.push(lt("lab.real.step.buzzer", { part: label(p.id), p: holeWords(ins.P.pin), n: holeWords(ins.N.pin) }));
    else if (p.type === "pot") steps.push(lt("lab.real.step.pot", { part: label(p.id), a: holeWords(ins["1"].pin), w: holeWords(ins.W.pin), b: holeWords(ins["2"].pin) }));
    else if (ins.VCC && ins.GND && ins.OUT && Object.keys(ins).length === 3) steps.push(lt("lab.real.step.sensor", { part: label(p.id), vcc: holeWords(ins.VCC.pin), gnd: holeWords(ins.GND.pin), out: holeWords(ins.OUT.pin) }));
    // Any other part: every leg and its hole.
    else steps.push(lt("lab.real.step.legs", { part: label(p.id), legs: Object.entries(ins).map(([leg, r]) => `${leg} → ${holeWords(r.pin)}`).join(", ") }));
  }
  for (const l of circuit.links) {
    if (l.type === "resistor") steps.push(lt("lab.real.step.resistor", { ohms: ohms(l.ohms ?? 220), a: endWords(l.a), b: endWords(l.b) }));
    else steps.push(lt("lab.real.step.wire", { a: endWords(l.a), b: endWords(l.b) }));
  }
  if (circuit.parts.some((p) => p.type === "uno")) steps.push(lt("lab.real.step.power"));
  return steps;
}

function buildForReal(tab: "shop" | "wire" | "code" | "check" = "shop") {
  const problems = solved?.problems ?? [];
  // What to buy.
  const rows = new Map<string, { key: string; name: string; qty: number }>();
  const add = (key: string, name: string) => {
    const r = rows.get(key) ?? { key, name, qty: 0 };
    r.qty++;
    rows.set(key, r);
  };
  for (const p of circuit.parts) add(p.type === "led" ? `led${p.color ?? ""}${p.kind ? `#${p.kind}` : ""}` : p.type === "battery" ? (p.kind ?? `battery${p.volts ?? 9}`) : (p.kind ?? p.type), label(p.id));
  for (const l of circuit.links) add(l.type === "resistor" ? `resistor${l.ohms ?? 220}` : "wire", l.type === "resistor" ? `${lt("lab.part.resistor")} ${ohms(l.ohms ?? 220)}` : lt("lab.part.wire"));
  if (circuit.parts.some((p) => p.type === "uno" && p.kind === "nano")) add("usbnano", lt("lab.real.usbNano"));
  else if (circuit.parts.some((p) => p.type === "uno")) add("usb", lt("lab.real.usb"));
  const shopOf = (key: string) => SHOP[key] ?? SHOP[key.replace(/#.*$/, "").replace(/[\d.]+$/, "")];

  const body = h("div", { class: "lab-real-body" });
  const tabs = h("div", { class: "lab-pcb-tabs" });
  const draw = () => {
    clear(tabs);
    clear(body);
    for (const [k, key] of [["shop", "lab.real.tab.shop"], ["wire", "lab.real.tab.wire"], ["code", "lab.real.tab.code"], ["check", "lab.real.tab.check"]] as const)
      tabs.append(h("button", { class: `lab-pcb-tab${tab === k ? " on" : ""}`, text: lt(key) + (k === "check" && problems.length ? ` (${problems.length})` : ""), onclick: () => { tab = k; draw(); } }));
    if (tab === "shop") {
      if (!rows.size) return body.append(h("p", { class: "lab-muted", text: lt("lab.shop.empty") }));
      const t = h("table", { class: "lab-table lab-real-table" },
        h("tr", {}, ...(["lab.real.part", "lab.shop.qty", "lab.shop.each", "lab.shop.total", "lab.real.where", "lab.real.notes"] as LabKey[]).map((k) => h("th", { text: lt(k) }))));
      let total = 0;
      for (const r of rows.values()) {
        // A part with no shop entry still shows, searched by its name.
        const sh = shopOf(r.key) ?? { search: r.name, each: 0 };
        // Small parts come in packs: the cost is the pack, once.
        const cost = sh.pack ? sh.packPrice! : sh.each * r.qty;
        total += cost;
        const q = encodeURIComponent(sh.search);
        const link = (text: string, url: string) => h("button", { class: "lab-real-link", text, onclick: () => openLink(url) });
        t.append(h("tr", {},
          h("td", { text: r.name }),
          h("td", { class: "num", "data-l": lt("lab.shop.qty"), text: String(r.qty) }),
          h("td", { class: "num", "data-l": lt("lab.shop.each"), text: sh.each ? money(sh.each) : "—" }),
          h("td", { class: "num", "data-l": lt("lab.shop.total"), text: sh.pack ? `${money(sh.packPrice!)} · ${lt("lab.real.packOf", { n: sh.pack })}` : money(cost) }),
          h("td", {}, h("div", { class: "lab-real-links" },
            link("Amazon", `https://www.amazon.com/s?k=${q}`),
            link("AliExpress", `https://www.aliexpress.com/wholesale?SearchText=${q}`),
            link(lt("lab.real.video"), `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to use ${sh.search} arduino`)}`))),
          h("td", { class: "lab-muted", text: sh.note ? lt(sh.note) : "" })));
      }
      t.append(h("tr", { class: "total" }, h("td", { text: lt("lab.shop.total") }), h("td"), h("td"), h("td", { class: "num", text: money(Math.round(total * 100) / 100) }), h("td"), h("td")));
      body.append(t, h("p", { class: "lab-muted small", text: lt("lab.real.priceNote") }));
    } else if (tab === "wire") {
      const ol = h("ol", { class: "lab-real-steps" });
      for (const st of wiringSteps()) {
        const box = h("input", { type: "checkbox" }) as HTMLInputElement;
        const li = h("li", {}, h("label", {}, box, h("span", { text: st })));
        box.addEventListener("change", () => li.classList.toggle("done", box.checked));
        ol.append(li);
      }
      body.append(h("p", { class: "lab-muted", text: lt("lab.real.wireIntro") }), ol,
        h("div", { class: "lab-row" }, h("button", { class: "lab-chip", text: lt("lab.sch.title"), onclick: () => { closeModal(); schematicDialog(); } }), h("button", { class: "lab-chip", text: lt("lab.tool.pcb"), onclick: () => { closeModal(); pcbDialog(); } })));
    } else if (tab === "code") {
      const prog = programOf(circuit);
      const pre = h("pre", { class: "lab-real-code", text: prog?.ino ?? "" });
      const copy = h("button", { class: "lab-chip pink", text: lt("lab.real.copy"), onclick: async () => {
        try {
          await navigator.clipboard.writeText(prog?.ino ?? "");
          toast(lt("lab.real.copied"));
        } catch {
          toast(lt("lab.real.copyFail"));
        }
      } });
      body.append(
        h("div", { class: "lab-row" }, h("b", { text: prog?.file ?? "" }), h("span", { class: "lab-grow" }), copy),
        pre,
        h("ol", { class: "lab-real-howto" },
          h("li", {}, h("span", { text: lt("lab.real.up1") }), " ", h("button", { class: "lab-real-link", text: "arduino.cc", onclick: () => openLink("https://www.arduino.cc/en/software") })),
          h("li", { text: lt("lab.real.up2") }),
          h("li", { text: lt("lab.real.up3") }),
          h("li", { text: lt("lab.real.up4") })),
      );
    } else {
      if (!problems.length) body.append(h("p", { class: "lab-real-ok", text: lt("lab.real.allGood") }));
      else body.append(h("p", { class: "lab-real-bad", text: lt("lab.real.fixFirst", { n: problems.length }) }), ...problems.map((pr) => problemCard(pr)));
      body.append(h("div", { class: "lab-row" }, h("button", { class: "lab-chip", text: lt("lab.tool.testbench"), onclick: () => { closeModal(); testBenchDialog(); } })));
    }
  };
  draw();
  const box = modal(
    h("div", { class: "lab-row" }, h("b", { class: "lab-modal-title", text: lt("lab.real.heading", { name: projectTitle() }) }), h("span", { class: "lab-grow" }),
      h("button", { class: "lab-meter-x dark", text: "×", title: lt("lab.shop.close"), onclick: closeModal })),
    h("p", { class: problems.length ? "lab-real-bad" : "lab-muted", text: problems.length ? lt("lab.real.fixFirst", { n: problems.length }) : lt("lab.real.sub") }),
    tabs, body,
  );
  box.classList.add("wide");
}

// ─── Start ──────────────────────────────────────────────────────────────────────

let started = false;

/** The ready project a link asks for (?p=<id>), then the link is tidied so a reload does not reopen it. */
function linkedProject(): ReadyProject | null {
  const url = new URL(location.href);
  const id = url.searchParams.get("p");
  if (!id) return null;
  url.searchParams.delete("p");
  url.searchParams.delete("lang");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  return READY.find((r) => r.id === id) ?? null;
}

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
  // A link can ask for a language (?lang=fr), e.g. from the Telegram bot.
  const urlLang = new URLSearchParams(location.search).get("lang");
  if (urlLang === "en" || urlLang === "fr" || urlLang === "sw") {
    chosen = urlLang;
    try { localStorage.setItem("emery-lab-lang", urlLang); } catch { /* fine */ }
  }
  setLabLang(chosen ?? labLangFrom(State.settings.language));
  document.documentElement.lang = labLang();

  skeleton();
  applyLook();
  bench = new Bench($("#bench"));
  applyLook();
  bench.onView = () => { renderCompass(); renderStatus(); };
  chip = new Uno(parseHex(PROGRAMS.blink.hex));
  chip.onPin = (c) => {
    ui.history.push(c);
    if (ui.history.length > 600) ui.history.splice(0, 200);
    // A pin that only talks to chips (a shift register's clock and data): they
    // hear it directly (onEdge); the circuit is solved when their outputs change.
    if (solved?.busPins.has(c.pin)) return;
    resolve();
  };
  chip.onEdge = (pin, high) => {
    shifts.edge(pin, high);
    tms.edge(pin, high);
    maxes.edge(pin, high);
    keypads.edge(pin);
    steppers.edge(pin);
  };
  chip.onSerial = (line) => {
    radarFeed(line);
    ui.serial.push(line);
    if (ui.serial.length > 200) ui.serial.shift();
    renderSerial();
  };
  chip.onPulse = (pin, us) => {
    pwmWatch(pin);
    // An ultrasonic sensor hears its trigger (≥ 10 µs) and answers with an echo
    // as long as the sound's trip: 58 µs per cm, after a short 0.45 ms delay.
    if (us < 8 || !solved) return;
    if (servoPin.size) updateServos(); // a turret measures where its servo points right now
    for (const s of solved.sonars) if (s.trig === pin && s.echo !== null) chip.echo(s.echo, 450, sonarCm(s.id) * 58);
  };
  chip.onI2c = (_addr, byte) => screenCtl.pins(byte);
  // A DHT22 wakes up when the code holds its DATA line LOW for about 1 ms, then answers.
  chip.onRelease = (pin, lowUs) => {
    if (!solved || lowUs < 800) return;
    for (const d of solved.dhts) {
      const p = partOf(d.id);
      if (d.pin === pin && p) chip.wave(pin, 30, dhtAnswer(airTemp(p), Math.min(100, (p.humid ?? 55) + (world.heat?.(p.id) ? 12 : 0)), p.kind === "dht11"));
    }
  };
  chip.onTick = () => {
    if (busDirty) resolve();
    updatePiezos();
    watchBurns();
    if (room?.isOpen) {
      // Run restarts the chip's clock at 0: never step the room backwards.
      room.advance(running ? Math.max(0, Math.min(0.1, chip.time - roomClock)) : 0);
      roomClock = chip.time;
    }
    pwmEnded();
    updateEscs();
    drawTimeline();
    updateScreens();
    updateServos();
  };
  bench.onFrame = () => {
    placeNotes();
    if (running) {
      steppers.settle();
      irFrame();
    }
    oledFrame();
  };

  bench.canvas.addEventListener("pointerdown", onPointerDown, true);
  // Right-click a wire or a resistor: pull it out (Undo puts it back).
  bench.canvas.addEventListener("contextmenu", (e) => {
    if (mode.kind !== "pick") return;
    const end = linkEndAt(e);
    const id = end?.link.id ?? bench.pick(e);
    const l = id ? linkOf(id) : undefined;
    if (!l) return;
    e.preventDefault();
    change((c) => {
      c.links = c.links.filter((x) => x.id !== l.id);
    });
    if (selected === l.id) select(null);
    toast(lt("lab.wire.removed"));
  });
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKey);
  setInterval(() => running && renderStatus(), 1000);

  renderAll();
  // The memory: who is working (on a shared device), then where they left off.
  void refreshSaved();
  const startWork = () => {
    // A link straight to a project (?p=robot_car), e.g. from the Telegram bot.
    // The work that was on the bench is kept in My projects first.
    const linked = linkedProject();
    if (linked) {
      restoreLast(true);
      openReady(linked);
    } else if (!restoreLast()) openReady(READY[0]);
    void refreshSaved();
    checkImport();
    // Opened from a teacher's QR code (a student), or a phone already in a class.
    if (!IS_TAURI && joinCode()) setRole("student");
    startClass();
    // The first time on this device: student or teacher?
    if (!getRole()) setTimeout(() => !document.querySelector(".lab-modal") && roleDialog(true), 600);
  };
  if (profiles().length > 1) {
    picking = true;
    whoIsWorking(() => {
      picking = false;
      startWork();
    });
  } else startWork();
  setInterval(() => void autosave(), 2500);
  // A phone locked, a tab switched, the window closed: keep the work right now.
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void autosave());
  window.addEventListener("pagehide", () => void autosave());
}

// The lab window is created hidden when Emery starts. Build the 3D scene only
// when Emery opens it ("lab-open"), so it costs nothing at startup. (A hidden
// WebView2 window still reports itself "visible", so that can't be used.)
// Outside Emery (a plain browser, for testing) there is no event: start now.
if ((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
  void listen("lab-open", () => void start().then(() => checkImport()));
  // A plan sent from the Project Builder (or Telegram) while the lab is open.
  void listen<{ plan: Plan; at: number }>("lab-import", (e) => {
    try {
      localStorage.setItem(IMPORT_KEY, JSON.stringify(e.payload));
    } catch {
      /* use it straight away below */
    }
    void start().then(() => checkImport());
  });
  window.addEventListener("focus", () => void start().then(() => checkImport()));
  // After a reload (F5, or the dev server updating the page) the window is
  // already open, so neither event comes again: ask the window itself, and start
  // as soon as someone moves the mouse over it.
  if (document.hasFocus() || !IS_TAURI) void start();
  // (Only the Emery app has a window to ask; in a phone's browser this would throw.)
  if (IS_TAURI) void getCurrentWindow().isVisible().then((v) => { if (v) void start(); }).catch(() => {});
  window.addEventListener("pointermove", () => void start(), { once: true });
  window.addEventListener("keydown", () => void start(), { once: true });
} else {
  void start();
  // Test hook for the automated browser checks (never present inside Emery).
  (window as unknown as { __lab: unknown }).__lab = {
    circuit: () => circuit,
    roomInfo: () => room?.drawInfo(),
    chipTime: () => chip?.time ?? 0,
    chipRealtime: () => chip?.realtime ?? 0,
    installNudge: () => installNudge(),
    mem: () => ({ kind: project.kind, name: project.kind === "free" ? project.name : project.ready.id, step: project.kind === "ready" ? project.step : null, dirty, me: me.id, title: projectTitle() }),
    addPart: (part: Record<string, unknown>) => change((c) => c.parts.push(part as unknown as Circuit["parts"][number])),
    newBench: () => newBench(),
    classDemo: (v: ClassView) => { Object.assign(Bridge, { classGet: async () => v, classDecide: async () => v, classOpen: async () => v }); void classDialog(); },
    readyIds: () => READY.map((r) => r.id),
    setBench: (c: Circuit) => setCircuit(c, false),
    lessonInfo: () => LESSONS.map((l) => ({ id: l.id, sol: !!l.test.solution, code: !!l.test.code, answer: l.test.answer ?? null })),
    lessonSolution: (id: string) => LESSONS.find((x) => x.id === id)?.test.solution?.() ?? null,
    courseResult: () => courseState.result,
    guide: (id: string) => { const r = READY.find((x) => x.id === id); if (r) buildGuide.open(r); },
    guideState: () => { const g = buildGuide as unknown as Record<string, unknown>; return { run: g.run, playing: g.playing, step: g.step, sub: g.sub, speed: g.speed, tray: [...(g.tray as Map<string, unknown>)] }; },
    chatSay: (t: string) => { chat.open = true; renderChat(); return sendChat(t); },
    chatMsgs: () => chat.msgs.map((m) => `${m.me ? "me" : "emery"}: ${m.text}`),
    chatKey: () => chat.key,
    addLink: (l: Record<string, unknown>) => change((c) => c.links.push(l as unknown as Circuit["links"][number])),
    burnt: () => [...burnt],
    openReadyAt: (i: number | string) => openReady(typeof i === "string" ? READY.find((r) => r.id === i)! : READY[i]),
    autosave: () => autosave(),
    projectsPage: () => showProjectsPage(),
    kit,
    courseStart: (id: string) => { const l = LESSONS.find((x) => x.id === id)!; const p = prog(); p.open = { id, name: testName(l) }; writeProgress(me.id, p); freshTest(l, testName(l)); },
    courseCheck: () => { checkTest(); return courseState.result; },
    coursePick: (n: number) => { const sel = document.querySelector<HTMLSelectElement>(".lab-c-pick"); if (sel) { sel.value = String(n); sel.dispatchEvent(new Event("change")); } },
    lesson: (id: string, tab?: "learn" | "quiz" | "test") => lessonDialog(id, tab),
    progress: () => prog(),
    showCourse: () => showCourse(),
    solved: () => solved,
    i2cChips: () => i2cChips,
    pinScreen: (part: string, pin: string) => { const p = pinWorld(circuit, { part, pin }); return p ? bench.screen(p) : null; },
    partScreen: (id: string) => { const p = partOf(id); return p ? bench.screen(new THREE.Vector3(p.x, (pluggable(p.type) && insertion(circuit, p) ? 9 : 0) + 6, p.z)) : null; },
    ins: (id: string) => { const p = partOf(id); return p ? insertion(circuit, p) : null; },
    resolveNow: () => { resolve(); return solved?.problems; },
    current: (id: string) => solved?.currentOf(id),
    volts: (part: string, pin: string) => solved?.volts({ part, pin }),
    view: (v: View) => bench.setView(v),
    zoom: (f: number) => bench.zoom(f),
    focus: (id: string) => bench.focus(id),
    pressed: () => [...pressed],
    padPress: (id: string, r: number, c: number, d: boolean) => padPress(id, r, c, d),
    padDown: () => [...keypads.down].join(","),
    keyScreen: (id: string, r: number, c: number) => { const p = partOf(id)!; const w = turn(new THREE.Vector3(KEYPAD_X[c], 0, KEYPAD_Z[r]), p.rot); return bench.screen(new THREE.Vector3(p.x + w.x, (p.y ?? 0) + 2.4, p.z + w.z)); },
    maxState: () => [...maxes.state].map(([id, s]) => ({ id, ...s })),
    tmState: () => [...tms.state].map(([id, s]) => ({ id, ...s })),
    stepState: () => [...steppers.state].map(([id, s]) => ({ id, ...s })),
    lcdLines: () => screenCtl.lines(),
    oledArt: (id: string) => { const o = oleds.get(id); if (!o) return null; const rows: string[] = []; for (let y = 0; y < 64; y++) { let r = ""; for (let x = 0; x < 128; x++) r += o.lit(x, y) ? "#" : "."; rows.push(r); } return { rows, on: o.on, pump: o.pump, spoken: o.spoken }; },
    irPress: (id: string, label: string, command: number, down: boolean) => irPress(id, label, command, down),
    shiftState: () => [...shifts.state].map(([id, s]) => `${id}:${s.latch.toString(2).padStart(8, "0")}`).join(" "),
    pin: (n: number) => chip.isHigh(n),
    time: () => chip.time,
    press: (id: string, down: boolean) => { if (down) pressed.add(id); else pressed.delete(id); resolve(); },
    pick: (x: number, y: number) => bench.pick({ clientX: x, clientY: y }),
    mode: (pin: number) => chip.mode(pin),
    meter: () => ({ ...ui.meter, nextProbe }),
    chipInfo: (pin: number) => ({ t: chip.time, duty: chip.duty(pin), mode: chip.mode(pin), pulsing: chip.isPulsing(pin), us: chip.pulseUs(pin) }),
    runFor: (sec: number) => chip.runUntil(chip.time + sec),
    freq: (pin: number) => chip.freq(pin),
    roomApi: () => room,
    importPlan: (plan: Plan) => importDialog(plan),
    checkImport: () => checkImport(),
    selectId: (id: string | null) => select(id),
    endAt: (x: number, y: number) => { const r = linkEndAt({ clientX: x, clientY: y }); return r ? { id: r.link.id, end: r.end, d: r.d, pick: bench.pick({ clientX: x, clientY: y }), top: document.elementFromPoint(x, y)?.className } : { pick: bench.pick({ clientX: x, clientY: y }), top: document.elementFromPoint(x, y)?.className }; },
    addToBench: (part?: Placed, link?: Linked) => change((c) => { if (part) c.parts.push(part); if (link) c.links.push(link); }),
    openChat: () => { chat.open = true; renderChat(); },
    mission: () => document.querySelector("#mission")?.textContent ?? "",
    radarEcho: () => (room?.isOpen && room.mode === "radar" ? room.radarMm() : null),
    send: (text: string) => chip.send(text),
    updatePiezos: () => { updatePiezos(); return document.getElementById("piezo-note")?.textContent ?? null; },
    radar: () => [...radar.pts].map(([a, p]) => [a, p.cm]),
    serial: () => [...ui.serial],
    room: () => { if (!room?.isOpen) toggleRoom(); return room!.state(); },
    tick: () => chip.onTick(),
    fly: (plan: [number, number, number, number, number][]) => {
      // plan: [seconds, climb, forward, right, turn]; returns the track.
      if (!room?.isOpen) toggleRoom();
      const f = room!.flight;
      room!.close();
      f.reset(0, 0);
      f.arm(true);
      const out: unknown[] = [];
      for (const [sec, climb, forward, right, turn] of plan) {
        for (let t = 0; t < sec; t += 0.005) f.step(0.005, { climb, forward, right, turn }, () => false);
        const a = f.attitude();
        out.push({ x: +f.pos.x.toFixed(2), y: +f.pos.y.toFixed(2), z: +f.pos.z.toFixed(2), roll: Math.round((a.roll * 180) / Math.PI), pitch: Math.round((a.pitch * 180) / Math.PI), hdg: Math.round((a.heading * 180) / Math.PI), state: f.state });
      }
      return out;
    },
    esc: () => [...escState].map(([id, st]) => ({ id, ...st, rpm: Math.round(st.rpm) })),
    roomStep: (sec: number) => { for (let t = 0; t < sec; t += 0.05) { chip.runUntil(chip.time + 0.05); chip.onTick(); } return room!.state(); },
  };
}
// On a phone or tablet (no Emery app): keep every file for offline use. Only
// the built web version has sw.js (not the dev server).
if (!IS_TAURI && import.meta.env.PROD && "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  // A new version: the offline copy updates in the background. When it takes over
  // while an older one was running, say so, with a Reload button (never reload by
  // ourselves: the person may be in the middle of something).
  const hadOld = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    // Look for a new version when the app comes back to the screen, not only at start.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadOld || document.querySelector(".lab-update")) return;
    const bar = h("div", { class: "lab-install lab-update", role: "status" },
      h("span", { text: lt("lab.update.ready") }),
      h("button", { class: "lab-btn lab-install-go", text: lt("lab.update.reload"), onclick: () => void autosave().finally(() => location.reload()) }),
      h("button", { class: "lab-btn", text: lt("lab.install.later"), onclick: () => bar.remove() }));
    document.body.append(bar);
  });
}

