// The circuit on the bench, as plain data (saved to disk as JSON).
//
//   • Placed parts sit at a spot on the mat and can be turned: Arduino,
//     breadboard, LED, push button. LEDs and buttons plug into breadboard holes
//     when their legs land on them.
//   • Linked parts join two pins: jumper wires and resistors.
//
// Pins are named: Arduino "D13", "GND", "5V"…; breadboard holes "a1"…"j30" and
// rails "tp1" (top +), "tn1" (top −), "bp1", "bn1"; LED legs "A" (anode, the
// long leg) and "K"; button legs "1a", "1b" (one side) and "2a", "2b".

import * as THREE from "three";
import { makeBreadboard, makeUno } from "./parts";
import { moduleDef, moduleLegs } from "./modules";
import { kitPart, kitSize } from "./kits";
import { semiDef, semiLegs, semiSize } from "./semis";
import { dcDef, dcSize, servoDef, SERVO_SCALE } from "./motors";

export type PlacedType = "semi" | "kit" | "uno" | "breadboard" | "led" | "button" | "ldr" | "pir" | "mic" | "buzzer" | "pot" | "rgb" | "battery" | "tmp" | "servo" | "npn" | "motor" | "sonar" | "lcd" | "turret" | "block" | "dht" | "bmp" | "driver" | "gear" | "esc" | "bldc" | "f450" | "fc" | "rx" | "mod";
/** Parts that plug into breadboard holes with their legs. */
export type Pluggable = "led" | "button" | "ldr" | "pir" | "mic" | "buzzer" | "pot" | "rgb" | "tmp" | "npn" | "sonar" | "dht" | "bmp" | "mod" | "semi";
export const SENSORS = ["ldr", "pir", "mic"] as const;
export function pluggable(t: PlacedType): t is Pluggable {
  return t !== "uno" && t !== "breadboard" && t !== "battery" && t !== "servo" && t !== "motor" && t !== "lcd" && t !== "turret" && t !== "block" && t !== "kit" && t !== "driver" && t !== "gear" && t !== "esc" && t !== "bldc" && t !== "f450" && t !== "fc" && t !== "rx";
}

/** A battery's terminals: the ends of its red (+) and black (−) leads, in front of it. */
export const BATTERY_PINS: Record<string, [number, number, number]> = { "+": [-4, 1.2, 30], "-": [4, 1.2, 30] };
/** A servo's connector at the end of its cable: brown GND, red V+, orange signal. */
export const SERVO_PINS: Record<string, [number, number, number]> = { GND: [-2.54, 1.2, 40], "V+": [0, 1.2, 40], SIG: [2.54, 1.2, 40] };
/** A DC motor's two leads (red +, black −). */
export const MOTOR_PINS: Record<string, [number, number, number]> = { "+": [-3, 1.2, 26], "-": [3, 1.2, 26] };
/** The 16×2 screen's I2C backpack header, on its left end. */
export const LCD_PINS: Record<string, [number, number, number]> = { GND: [-44, 1.2, -3.81], VCC: [-44, 1.2, -1.27], SDA: [-44, 1.2, 1.27], SCL: [-44, 1.2, 3.81] };
/**
 * The sonar turret (an SG90 with an HC-SR04 on a bracket on its arm): the
 * servo's 3-pin connector (brown SGND, red S5V, orange SIG) and, beside it, the
 * sensor's 4-wire lead (VCC, TRIG, ECHO, GND).
 */
export const TURRET_PINS: Record<string, [number, number, number]> = {
  SGND: [-2.54, 1.2, 40], S5V: [0, 1.2, 40], SIG: [2.54, 1.2, 40],
  VCC: [10.19, 1.2, 40], TRIG: [12.73, 1.2, 40], ECHO: [15.27, 1.2, 40], GND: [17.81, 1.2, 40],
};
/**
 * L298N motor driver board: screw terminals OUT1/OUT2 (motor A, left side),
 * OUT3/OUT4 (motor B, right side), VS (6–12 V in), GND, 5V; and the header pins
 * ENA, IN1, IN2, IN3, IN4, ENB along the front.
 */
export const DRIVER_PINS: Record<string, [number, number, number]> = {
  OUT1: [-22, 6, -9], OUT2: [-22, 6, 1],
  OUT3: [22, 6, 1], OUT4: [22, 6, -9],
  VS: [-12, 6, 21], GND: [-7, 6, 21], "5V": [-2, 6, 21],
  ENA: [4.6, 9, 18], IN1: [7.14, 9, 18], IN2: [9.68, 9, 18], IN3: [12.22, 9, 18], IN4: [14.76, 9, 18], ENB: [17.3, 9, 18],
};
/** A yellow TT gear motor with its wheel: two leads, like the small motor. */
export const GEAR_PINS: Record<string, [number, number, number]> = { "+": [-3, 1.2, 30], "-": [3, 1.2, 30] };
/**
 * A drone ESC (30 A, BLHeli): three motor wires A, B, C on its left end, the
 * battery's red and black leads on the right, and a servo-style lead (brown
 * SGND, red S5V from its BEC, orange SIG) in front.
 */
export const ESC_PINS: Record<string, [number, number, number]> = {
  A: [-36, 1.2, -6], B: [-36, 1.2, 0], C: [-36, 1.2, 6],
  "BAT+": [38, 1.2, -4], "BAT-": [38, 1.2, 4],
  SGND: [7.46, 1.2, 30], S5V: [10, 1.2, 30], SIG: [12.54, 1.2, 30],
};
/** The brushless motor on its thrust stand: three wires in front. */
export const BLDC_PINS: Record<string, [number, number, number]> = { A: [-5, 1.2, 46], B: [0, 1.2, 46], C: [5, 1.2, 46] };
/**
 * F450 quad frame kit: 4 motors with their ESCs already on the arms and the
 * power board between the plates. Front is +x: arms FR (+x,+z), FL (+x,−z),
 * RL (−x,−z), RR (−x,+z). The battery leads come out at the back of the lower
 * plate; on the top plate: each arm's ESC signal lead, and the board's 5 V (BEC).
 */
export const F450_PINS: Record<string, [number, number, number]> = {
  "BAT+": [-72, 61, -5], "BAT-": [-72, 61, 5],
  FR: [40, 96, 40], FL: [40, 96, -40], RL: [-40, 96, -40], RR: [-40, 96, 40],
  "5V": [-46, 96, -3], GND: [-46, 96, 3],
};
/** Flight controller: motor outputs M1–M4, the receiver input RC, and power (5V, GND) on its back edge. */
export const FC_PINS: Record<string, [number, number, number]> = {
  M1: [-26, 9, -12.7], M2: [-26, 9, -10.16], M3: [-26, 9, -7.62], M4: [-26, 9, -5.08],
  RC: [-26, 9, 2.54], "5V": [-26, 9, 7.62], GND: [-26, 9, 10.16],
};
/** Radio receiver: GND, 5V, SIG (its channels on one wire, PPM/SBUS). */
export const RX_PINS: Record<string, [number, number, number]> = { GND: [-15, 5, -2.54], "5V": [-15, 5, 0], SIG: [-15, 5, 2.54] };
/** Terminal pins of parts that sit on the mat and are wired (not plugged in). */
export function terminalPins(t: PlacedType): Record<string, [number, number, number]> | null {
  return t === "battery" ? BATTERY_PINS : t === "servo" ? SERVO_PINS : t === "motor" ? MOTOR_PINS : t === "lcd" ? LCD_PINS : t === "turret" ? TURRET_PINS : t === "driver" ? DRIVER_PINS : t === "gear" ? GEAR_PINS : t === "esc" ? ESC_PINS : t === "bldc" ? BLDC_PINS : t === "f450" ? F450_PINS : t === "fc" ? FC_PINS : t === "rx" ? RX_PINS : null;
}
/** The servo connector's pin names on a plain servo and on the sonar turret. */
export const servoLeads = (t: PlacedType) => (t === "turret" || t === "esc" ? { gnd: "SGND", vp: "S5V", sig: "SIG" } : { gnd: "GND", vp: "V+", sig: "SIG" });
export type LinkedType = "wire" | "resistor";

export interface Placed {
  id: string;
  type: PlacedType;
  x: number;
  z: number;
  /** Quarter turns, 0–3. */
  rot: number;
  color?: string;
  /** A knob's position, 0 to 1 (potentiometer); the room's °C (temperature sensor); cm to the object (ultrasonic). */
  value?: number;
  /** A battery's voltage (9 or 12). */
  volts?: number;
  /** Relative humidity around a DHT22, %. */
  humid?: number;
  /** Height above the mat, mm, for a part that sits on top of another (a flight controller on a frame). */
  y?: number;
  /** Which variant of the part (same pins, different behaviour): "piezo" (a passive buzzer), "dht11"; for a kit module ("mod"), which one (see modules.ts). */
  kind?: string;
  /** A joystick's Y position, 0 to 1 (X is `value`). */
  value2?: number;
}

export interface PinRef {
  part: string;
  pin: string;
}

export interface Linked {
  id: string;
  type: LinkedType;
  a: PinRef;
  b: PinRef;
  color?: string;
  ohms?: number;
}

export interface Note {
  id: string;
  x: number;
  z: number;
  text: string;
}

export interface Circuit {
  parts: Placed[];
  links: Linked[];
  /** Sticky notes pinned to the bench. */
  notes?: Note[];
  /** Which program the chip runs: a ready one, or "custom" (the student's own). */
  program: string;
  /** The student's own sketch, and its last good build. */
  code?: { ino: string; hex?: string };
}

export const emptyCircuit = (): Circuit => ({ parts: [], links: [], program: "blink" });

export const BB_HEIGHT = 9;

// ─── Local pin positions of each part type (part origin, no turn) ─────────────

const unoPins = new Map<string, Map<string, THREE.Vector3>>();
let bbHoles: Map<string, THREE.Vector3> | null = null;

/** The board's pins: an Uno, a Nano (kind "nano") or an Uno with a Sensor Shield (kind "shield"). */
export function unoPinMap(kind?: string): Map<string, THREE.Vector3> {
  const k = kind ?? "";
  let m = unoPins.get(k);
  if (!m) {
    const u = makeUno(0, 0, kind);
    m = new Map(u.pins.map((n) => [n, u.pin(n)]));
    unoPins.set(k, m);
  }
  return m;
}

/**
 * What a board pin is joined to inside the board: every GND is one node, and on
 * a Sensor Shield every G pin is GND and every V pin is 5 V.
 */
export function unoNode(pin: string): string {
  if (/^GND\d?$/.test(pin) || /^GA?\d+$/.test(pin)) return "GND";
  if (/^VA?\d+$/.test(pin)) return "5V";
  return pin;
}

export function breadboardHoles(): Map<string, THREE.Vector3> {
  if (!bbHoles) bbHoles = makeBreadboard().holes;
  return bbHoles;
}

const MODULE = { VCC: [-2.54, 0], GND: [0, 0], OUT: [2.54, 0] } as Record<string, [number, number]>;
const LEGS: Record<Exclude<Pluggable, "mod" | "semi">, Record<string, [number, number]>> = {
  ldr: MODULE,
  pir: MODULE,
  mic: MODULE,
  led: { A: [-1.27, 0], K: [1.27, 0] },
  // RGB LED, common cathode: red, the long common leg (−), green, blue.
  rgb: { R: [-3.81, 0], K: [-1.27, 0], G: [1.27, 0], B: [3.81, 0] },
  // HC-SR04 ultrasonic sensor: VCC, Trig, Echo, GND in a row.
  sonar: { VCC: [-3.81, 0], TRIG: [-1.27, 0], ECHO: [1.27, 0], GND: [3.81, 0] },
  // DHT22 module: + , DATA (with its pull-up on board), −.
  dht: { VCC: [-2.54, 0], DATA: [0, 0], GND: [2.54, 0] },
  // BMP280 module (4-pin, 5 V version): VCC, GND, SCL, SDA.
  bmp: { VCC: [-3.81, 0], GND: [-1.27, 0], SCL: [1.27, 0], SDA: [3.81, 0] },
  // NPN transistor (2N2222, TO-92), flat side toward you: E, B, C.
  npn: { E: [-2.54, 0], B: [0, 0], C: [2.54, 0] },
  // TMP36 temperature sensor, flat side toward you: +Vs, Vout, GND.
  tmp: { VCC: [-2.54, 0], OUT: [0, 0], GND: [2.54, 0] },
  // Active buzzer: + and − legs 7.6 mm apart (three holes).
  buzzer: { P: [-3.81, 0], N: [3.81, 0] },
  // Potentiometer: end 1, wiper W in the middle, end 2.
  pot: { "1": [-2.54, 0], W: [0, 0], "2": [2.54, 0] },
  button: { "1a": [-3.81, -3.2], "1b": [-3.81, 3.2], "2a": [3.81, -3.2], "2b": [3.81, 3.2] },
};

/** The legs of a plugged part (a kit module's come from its description). */
export function legsOf(p: { type: PlacedType; kind?: string }): Record<string, [number, number]> {
  if (p.type === "mod") {
    const d = moduleDef(p.kind);
    return d && !d.wired ? moduleLegs(d) : {};
  }
  if (p.type === "semi") {
    const d = semiDef(p.kind);
    return d ? semiLegs(d) : {};
  }
  return pluggable(p.type) ? LEGS[p.type as Exclude<Pluggable, "mod" | "semi">] : {};
}

/** Size of a part on the mat (a kit module's from its description). */
export function sizeOf(p: { type: PlacedType; kind?: string }): [number, number] {
  if (p.type === "mod") {
    const d = moduleDef(p.kind);
    return d ? [d.w, d.d] : [15, 20];
  }
  if (p.type === "kit") {
    const k = kitPart(p.kind);
    return k ? kitSize(k) : [40, 40];
  }
  if (p.type === "semi") {
    const d = semiDef(p.kind);
    return d ? semiSize(d) : [6, 6];
  }
  if (p.type === "uno" && p.kind === "nano") return [44, 20];
  if (p.type === "motor" && dcDef(p.kind)) return dcSize(dcDef(p.kind)!);
  if (p.type === "servo" && servoDef(p.kind)) {
    const k = SERVO_SCALE[servoDef(p.kind)!.size];
    return [24 * k, Math.max(34, 34 * k)];
  }
  return SIZE[p.type];
}

/** Footprint size on the mat (for placing and picking), before turning. */
export const SIZE: Record<PlacedType, [number, number]> = {
  uno: [68.6, 53.4],
  breadboard: [84, 56],
  led: [6, 6],
  button: [8, 8],
  ldr: [12, 12],
  pir: [24, 24],
  mic: [14, 14],
  buzzer: [12, 12],
  rgb: [10, 6],
  battery: [30, 52],
  tmp: [6, 6],
  servo: [24, 34],
  npn: [6, 6],
  sonar: [45, 12],
  turret: [46, 40],
  dht: [16, 14],
  driver: [44, 44],
  esc: [50, 26],
  f450: [120, 120],
  fc: [52, 40],
  rx: [30, 20],
  bldc: [96, 76],
  gear: [40, 70],
  bmp: [12, 12],
  block: [40, 40],
  kit: [40, 40],
  semi: [6, 6],
  lcd: [92, 38],
  motor: [26, 34],
  pot: [10, 12],
  mod: [15, 20],
};

export function legNames(type: PlacedType, kind?: string): string[] {
  return Object.keys(legsOf({ type, kind }));
}

export function turn(v: THREE.Vector3, rot: number): THREE.Vector3 {
  const a = (-rot * Math.PI) / 2;
  const c = Math.cos(a), s = Math.sin(a);
  return new THREE.Vector3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
}

/** Height a placed part stands at: on a breadboard if its legs are in holes. */
export function standHeight(c: Circuit, p: Placed): number {
  return pluggable(p.type) && insertion(c, p) ? BB_HEIGHT : p.y ?? 0;
}

/** World position of a pin of a placed part (legs: where they touch down). */
export function pinWorld(c: Circuit, ref: PinRef): THREE.Vector3 | null {
  const p = c.parts.find((q) => q.id === ref.part);
  if (!p) return null;
  let local: THREE.Vector3 | undefined;
  if (p.type === "uno") local = unoPinMap(p.kind).get(ref.pin);
  else if (p.type === "breadboard") local = breadboardHoles().get(ref.pin);
  else if (terminalPins(p.type)) {
    const b = terminalPins(p.type)![ref.pin];
    if (b) local = new THREE.Vector3(...b);
  }
  else if (p.type === "mod" && moduleDef(p.kind)?.wired && moduleLegs(moduleDef(p.kind)!)[ref.pin]) {
    // A wired module's header pins point up from its board: wires plug onto them.
    const [tx, tz] = moduleLegs(moduleDef(p.kind)!)[ref.pin];
    const w = turn(new THREE.Vector3(tx, 0, tz), p.rot);
    return new THREE.Vector3(p.x + w.x, (p.y ?? 0) + 11, p.z + w.z);
  }
  else if (p.type === "mod" && moduleDef(p.kind)?.terms?.[ref.pin]) {
    // A relay's screw terminals, on top of its board.
    const [tx, tz] = moduleDef(p.kind)!.terms![ref.pin];
    const w = turn(new THREE.Vector3(tx, 0, tz), p.rot);
    return new THREE.Vector3(p.x + w.x, standHeight(c, p) + 12, p.z + w.z);
  }
  else if (pluggable(p.type)) {
    const l = legsOf(p)[ref.pin];
    if (l) local = new THREE.Vector3(l[0], 0, l[1]);
  }
  if (!local) return null;
  const w = turn(local, p.rot);
  const y = pluggable(p.type) ? standHeight(c, p) : local.y + (p.y ?? 0);
  return new THREE.Vector3(p.x + w.x, y, p.z + w.z);
}

/** Every connectable pin in the circuit (holes and Arduino pins), for the wire tool. */
export function allPins(c: Circuit): { ref: PinRef; pos: THREE.Vector3 }[] {
  const out: { ref: PinRef; pos: THREE.Vector3 }[] = [];
  for (const p of c.parts) {
    const names = p.type === "uno" ? [...unoPinMap(p.kind).keys()] : p.type === "breadboard" ? [...breadboardHoles().keys()] : terminalPins(p.type) ? Object.keys(terminalPins(p.type)!) : p.type === "mod" ? [...(moduleDef(p.kind)?.wired ? moduleDef(p.kind)!.pins : []), ...Object.keys(moduleDef(p.kind)?.terms ?? {})] : [];
    for (const n of names) {
      const pos = pinWorld(c, { part: p.id, pin: n });
      if (pos) out.push({ ref: { part: p.id, pin: n }, pos });
    }
  }
  return out;
}

/** Which breadboard hole each leg of an LED or button sits in, or null if not plugged in. */
export function insertion(c: Circuit, p: Placed): Record<string, PinRef> | null {
  if (!pluggable(p.type) || (p.type === "mod" && moduleDef(p.kind)?.wired)) return null;
  const legs = legsOf(p);
  const out: Record<string, PinRef> = {};
  for (const [leg, [lx, lz]] of Object.entries(legs)) {
    const w = turn(new THREE.Vector3(lx, 0, lz), p.rot);
    const at = new THREE.Vector3(p.x + w.x, 0, p.z + w.z);
    let found: PinRef | null = null;
    for (const bb of c.parts) {
      if (bb.type !== "breadboard") continue;
      for (const [name, local] of breadboardHoles()) {
        const hw = turn(local, bb.rot);
        if (Math.hypot(bb.x + hw.x - at.x, bb.z + hw.z - at.z) < 0.6) {
          found = { part: bb.id, pin: name };
          break;
        }
      }
      if (found) break;
    }
    if (!found) return null;
    out[leg] = found;
  }
  return out;
}

/**
 * Where to put an LED or button dropped near (x, z): if its first leg is close
 * to a breadboard hole, shift it so every leg lands exactly in a hole.
 */
export function snap(c: Circuit, p: Placed): Placed {
  if (!pluggable(p.type) || (p.type === "mod" && moduleDef(p.kind)?.wired)) return p;
  const [first] = Object.values(legsOf(p));
  const w = turn(new THREE.Vector3(first[0], 0, first[1]), p.rot);
  const leg = new THREE.Vector2(p.x + w.x, p.z + w.z);
  let best: { d: number; x: number; z: number } | null = null;
  for (const bb of c.parts) {
    if (bb.type !== "breadboard") continue;
    for (const [, local] of breadboardHoles()) {
      const hw = turn(local, bb.rot);
      const d = Math.hypot(bb.x + hw.x - leg.x, bb.z + hw.z - leg.y);
      if (d < 3 && (!best || d < best.d)) best = { d, x: bb.x + hw.x, z: bb.z + hw.z };
    }
  }
  if (!best) return p;
  const moved = { ...p, x: p.x + best.x - leg.x, z: p.z + best.z - leg.y };
  return insertion(c, moved) ? moved : p;
}

/** Parts whose legs sit in this breadboard (they move with it). */
export function riders(c: Circuit, bbId: string): string[] {
  return c.parts.filter((p) => {
    const ins = insertion(c, p);
    return ins && Object.values(ins).some((r) => r.part === bbId);
  }).map((p) => p.id);
}

/** A part's footprint rectangle on the mat (for picking an empty spot). */
export function footprint(p: Placed): { x0: number; z0: number; x1: number; z1: number } {
  const [w, d] = sizeOf(p);
  const [hw, hd] = p.rot % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
  // The Uno's origin is its board centre; same for the others.
  return { x0: p.x - hw, z0: p.z - hd, x1: p.x + hw, z1: p.z + hd };
}

let counter = 0;
export function newId(c: Circuit, prefix: string): string {
  const used = new Set([...c.parts.map((p) => p.id), ...c.links.map((l) => l.id)]);
  let id = "";
  do id = `${prefix}${++counter}`;
  while (used.has(id));
  return id;
}

export function clone(c: Circuit): Circuit {
  return JSON.parse(JSON.stringify(c)) as Circuit;
}
