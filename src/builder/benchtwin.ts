// "🧪 Try it in BenchTwin": turns a Builder plan into a BenchTwin project file
// (benchtwin.com, a free browser simulator), so a student can run the circuit
// and the code before buying anything.
//
// BenchTwin's format (learned from its own "Plain JSON" export):
//   { format: "benchtwin", version: 1, name, uidN, parts: [{uid, type, x, z, rot, props, label}],
//     wires: [{a: "uid|PIN", b: "uid|PIN", color}], code, prog }
// Wires need no 3D curve: BenchTwin draws them itself (tested). Parts are wired
// pin to pin; a breadboard in Emery's plan is "seen through": everything that
// meets on the same breadboard point is connected directly.

import type { PlanPart, PlanWire } from "./diagram";

interface SimPart {
  uid: string;
  type: string;
  x: number;
  z: number;
  rot: number;
  props: Record<string, unknown>;
  label: string;
}

export interface SimResult {
  json: string;
  /** Plan parts the simulator has no model for (test those for real). */
  skipped: string[];
  /** True when a Nano/other 5 V Arduino is simulated on an Uno (same pins). */
  onUno: boolean;
}

type Kind = "uno" | "led" | "res" | "servo" | "hcsr04" | "pir" | "buzzer" | "button" | "passive";

/** What a plan part is, from its id and name. "passive" = breadboard, wires, cables: see-through. */
export function kindOf(part: { id: string; name: string }): Kind | "esp" | null {
  const s = `${part.id} ${part.name}`.toLowerCase();
  if (/breadboard|jumper|dupont|wire|cable|usb/.test(s)) return "passive";
  if (/esp32|esp8266|pico|rp2040|micro:?bit|raspberry|stm32/.test(s)) return "esp";
  if (/\buno\b|arduino uno|nano|leonardo|mega|arduino/.test(s)) return "uno";
  if (/hc-?sr04|ultrason|sonar/.test(s)) return "hcsr04";
  if (/\bpir\b|hc-?sr501|motion sensor/.test(s)) return "pir";
  if (/servo|sg90|mg90/.test(s)) return "servo";
  if (/buzzer|piezo/.test(s)) return "buzzer";
  if (/button|push|tactile|switch/.test(s)) return "button";
  if (/resistor|\bohm|Ω|\d+\s?k?\s?ohm/.test(s)) return "res";
  if (/\bled\b|led\d|diode/.test(s) && !/strip|neopixel|ws2812|matrix/.test(s)) return "led";
  return null;
}

const COLORS = ["red", "green", "yellow", "blue", "white", "orange"];

function ledColor(name: string): string {
  const s = name.toLowerCase();
  return COLORS.find((c) => s.includes(c)) ?? "red";
}

function ohms(name: string): number {
  const m = name.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(k|m)?\s*(?:Ω|ohm)?/);
  if (!m) return 220;
  const n = parseFloat(m[1].replace(",", "."));
  const mult = m[2] === "k" ? 1000 : m[2] === "m" ? 1_000_000 : 1;
  const v = Math.round(n * mult);
  return v >= 1 ? v : 220;
}

const BUZZER_MINUS = "−"; // BenchTwin writes the buzzer's − with a real minus sign.

/** Emery's pin name → BenchTwin's, per kind. null = unknown pin. Two-legged parts number their legs in order. */
function pinFor(kind: Kind, raw: string, legs: Map<string, string>): string | null {
  const p = raw.trim().toLowerCase().replace(/^pin\s*/, "");
  switch (kind) {
    case "uno": {
      let m = p.match(/^(?:d|digital\s*)?(\d{1,2})$/);
      if (m && +m[1] <= 13) return `D${+m[1]}`;
      m = p.match(/^a(\d)$/);
      if (m) return `A${m[1]}`;
      if (/^(\+?5v|5\s?v|vcc|\+5)$/.test(p)) return "5V";
      if (/^(3\.?3v|3v3)$/.test(p)) return "3V3";
      if (/^(gnd\d?|ground|-|−)$/.test(p)) return "GND";
      if (p === "vin") return "VIN";
      return null;
    }
    case "led":
      if (/^(a|anode|\+|long|pos(itive)?)$/.test(p)) return "A";
      if (/^(k|c|cathode|-|−|short|neg(ative)?|gnd)$/.test(p)) return "K";
      return null;
    case "servo":
      if (/^(sig(nal)?|s|pwm|data|in|orange|yellow|white)$/.test(p)) return "SIG";
      if (/^(vcc|v\+|\+|5v|red|power|vin)$/.test(p)) return "VCC";
      if (/^(gnd|-|−|brown|black|ground)$/.test(p)) return "GND";
      return null;
    case "hcsr04":
      if (/^(vcc|5v|\+)$/.test(p)) return "VCC";
      if (/^trig(ger)?$/.test(p)) return "TRIG";
      if (p === "echo") return "ECHO";
      if (/^(gnd|-|−|ground)$/.test(p)) return "GND";
      return null;
    case "pir":
      if (/^(vcc|5v|\+|power)$/.test(p)) return "VCC";
      if (/^(out(put)?|sig(nal)?|data|o)$/.test(p)) return "OUT";
      if (/^(gnd|-|−|ground)$/.test(p)) return "GND";
      return null;
    case "buzzer":
      if (/^(\+|pos(itive)?|sig(nal)?|i\/?o|s|vcc)$/.test(p)) return "+";
      if (/^(-|−|neg(ative)?|gnd|ground)$/.test(p)) return BUZZER_MINUS;
      return null;
    case "res":
    case "button": {
      if (p === "1" || p === "2") return p;
      // Any two names ("a/b", "in/out", "left/right"): first seen is leg 1, the next leg 2.
      const known = legs.get(p);
      if (known) return known;
      if (legs.size >= 2) return null;
      const leg = String(legs.size + 1);
      legs.set(p, leg);
      return leg;
    }
    default:
      return null;
  }
}

const WIRE_HEX: Record<string, string> = {
  red: "#d32f2f", black: "#222", blue: "#1565c0", green: "#2e7d32", yellow: "#f4c20d",
  orange: "#ef6c00", white: "#eceff1", purple: "#6a1b9a", brown: "#6d4c41", grey: "#757575", gray: "#757575",
};

/** Places around the board (mm on the bench), roughly as a student would lay them out. */
const SPOTS: [number, number][] = [
  [-60, -35], [0, -50], [45, -45], [-60, 40], [0, 58], [45, 45],
  [-95, 0], [95, 0], [-30, 85], [30, 85], [-30, -85], [30, -85],
];

export function toBenchTwin(title: string, parts: PlanPart[], wires: PlanWire[], code: string): SimResult | { error: string } {
  const kinds = new Map<string, Kind>();
  const skipped: string[] = [];
  let esp = false;
  for (const part of parts) {
    const k = kindOf(part);
    if (k === "esp") esp = true;
    else if (k) kinds.set(part.id, k);
    else skipped.push(part.name);
  }
  const boards = parts.filter((p) => kinds.get(p.id) === "uno");
  if (boards.length === 0) {
    return { error: esp ? "esp" : "noboard" };
  }
  const board = boards[0];
  const onUno = !/uno/i.test(`${board.id} ${board.name}`);

  // Simulated parts, with uids like BenchTwin's own ("u1", "u2"…).
  const simParts: SimPart[] = [];
  const uidOf = new Map<string, string>();
  let n = 0;
  let spot = 0;
  for (const part of parts) {
    const k = kinds.get(part.id);
    if (!k || k === "passive") continue;
    if (k === "uno" && part !== board) {
      skipped.push(part.name);
      continue;
    }
    const uid = `u${++n}`;
    uidOf.set(part.id, uid);
    const [x, z] = k === "uno" ? [0, 4] : SPOTS[spot++ % SPOTS.length];
    const props: Record<string, unknown> =
      k === "uno" ? { power: "usb" }
      : k === "led" ? { color: ledColor(part.name), behavior: "connected" }
      : k === "res" ? { ohms: ohms(part.name) }
      : k === "hcsr04" ? { distance: 100 }
      : k === "pir" ? { motion: 0 }
      : k === "button" ? { pos: 0 }
      : {};
    const type = k === "button" ? "panelbtn-12mm-red-momentary" : k;
    simParts.push({ uid, type, x, z, rot: 0, props, label: part.name.slice(0, 40) });
  }

  // Nets: every wire end is a node; wires and see-through parts (breadboards)
  // join nodes. Each net then becomes direct wires between its real pins.
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let r = a;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    parent.set(a, r);
    return r;
  };
  const join = (a: string, b: string) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const legs = new Map<string, Map<string, string>>();
  const colorOf = new Map<string, string>();
  const real = new Map<string, string>(); // node → "uid|PIN"
  const node = (end: string): string => {
    const dot = end.indexOf(".");
    const id = dot > 0 ? end.slice(0, dot) : end;
    const pin = dot > 0 ? end.slice(dot + 1) : "";
    const kind = kinds.get(id);
    const key = `${id}.${pin.toLowerCase()}`;
    if (!parent.has(key)) parent.set(key, key);
    if (kind && kind !== "passive" && uidOf.has(id)) {
      if (!legs.has(id)) legs.set(id, new Map());
      const p = pinFor(kind, pin, legs.get(id)!);
      if (p) real.set(key, `${uidOf.get(id)}|${p}`);
    }
    return key;
  };
  for (const w of wires) {
    const a = node(w.from), b = node(w.to);
    join(a, b);
    if (w.color) colorOf.set(find(a), w.color);
  }
  // Breadboard rails / rows named the same way meet: "bb.gnd" and "bb.GND" already share a key.

  const nets = new Map<string, string[]>();
  for (const [key, pin] of real) {
    const r = find(key);
    const list = nets.get(r) ?? [];
    if (!list.includes(pin)) list.push(pin);
    nets.set(r, list);
  }
  const boardUid = uidOf.get(board.id)!;
  const simWires: { a: string; b: string; color: string }[] = [];
  for (const [root, pins] of nets) {
    if (pins.length < 2) continue;
    // The board's pin is the hub when it's in the net; otherwise the first pin.
    const hub = pins.find((p) => p.startsWith(`${boardUid}|`)) ?? pins[0];
    const name = (colorOf.get(root) ?? "").toLowerCase();
    const hubPin = hub.split("|")[1];
    const color = WIRE_HEX[name] ?? (hubPin === "GND" ? WIRE_HEX.black : /5V|3V3|VIN/.test(hubPin) ? WIRE_HEX.red : WIRE_HEX.blue);
    for (const p of pins) if (p !== hub) simWires.push({ a: hub, b: p, color });
  }

  const project = {
    format: "benchtwin",
    version: 1,
    name: title.slice(0, 60) || "Emery project",
    uidN: n,
    parts: simParts,
    wires: simWires,
    code: code || null,
    prog: null,
  };
  return { json: JSON.stringify(project, null, 1), skipped, onUno };
}
