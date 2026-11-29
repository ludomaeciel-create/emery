// Works out what any circuit on the bench does, from the parts, wires and the
// chip's pins. Small and honest about its limits (no real SPICE):
//
//   • Nets: breadboard columns of 5 holes are joined, each rail is joined, the
//     Arduino's GND pins are one net, wires join their two ends, a pressed
//     button joins its two sides.
//   • An LED lights when its anode reaches a source (5 V, 3.3 V, or a pin the
//     code set HIGH) and its cathode reaches GND, through resistors only.
//     Current = (V − 2 V) / total resistance; with no resistor only the pin's
//     own ≈ 25 Ω limits it: far too much for an LED.
//   • Input pins read HIGH or LOW from what they are connected to.

import type { Circuit, Linked, PinRef } from "./model";
import { insertion, servoLeads } from "./model";
import { moduleDef } from "./modules";
import { SUPPLY_PINS } from "./sensors";
import { LED_EXTRA, batteryDef, gateOut, potOhms, soundDef } from "./everyday";
import { dcDef, runOhms, servoDef } from "./motors";
import { semiDef } from "./semis";

export interface PinSide {
  /** Arduino pin number (0–19) → is it an output, and is it HIGH? */
  mode(pin: number): "out-high" | "out-low" | "in" | "in-pullup";
  /** Share of time the pin is HIGH while the code sends PWM (analogWrite), or null. */
  duty?(pin: number): number | null;
}

/** What the sensors feel right now (the Hand tool changes it). */
export interface SensorWorld {
  /** Light on a light sensor, 0 (dark) to 1 (flashlight). */
  light(id: string): number;
  /** Does the motion sensor see something move? */
  motion(id: string): boolean;
  /** Is it loud at the sound sensor (a clap)? */
  loud(id: string): boolean;
  /** Extra warmth on a temperature sensor, °C (a hand holding it). */
  heat?(id: string): number;
  /** A shift register's state: its output latch (Q0–Q7) and its shift stage (bit 7 is on Q7S). */
  shift?(id: string): { latch: number; stage: number };
}

export const QUIET_ROOM: SensorWorld = { light: () => 0.6, motion: () => false, loud: () => false };

export interface LedResult {
  id: string;
  /** 0 = off, 1 = normal; above 1 = too much current. */
  level: number;
  mA: number;
  problem: null | "unplugged" | "noPath" | "backwards" | "noResistor";
}

export interface Problem {
  kind: "short" | "noResistor" | "tooMuch" | "backwards" | "unplugged" | "pinShort" | "unpowered" | "batShort" | "overVolt" | "pinMotor" | "i2cWires" | "noCommonGnd" | "phases" | "motorUnwired" | "rcWire" | "floating" | "overload" | "gateLow" | "motorOver" | "servoPower";
  part: string;
  /** Numbers for the message ("120 mA / 100 mA"). */
  note?: string;
  /** Pin name for pin problems. */
  pin?: string;
}

export type Arm = "FR" | "FL" | "RL" | "RR";
export interface Quad {
  frame: string;
  /** The battery reaches the frame's power board. */
  powered: boolean;
  /** The flight controller has 5 V and GND from the board. */
  fcOk: boolean;
  /** The receiver is powered and its signal reaches the flight controller. */
  rcOk: boolean;
  /** Output M1–M4 of the flight controller → the arm whose ESC it reaches. */
  map: Record<"M1" | "M2" | "M3" | "M4", Arm | null>;
}

export interface Solved {
  leds: Map<string, LedResult>;
  /** Input pin levels to feed back to the chip. */
  inputs: Map<number, boolean>;
  /** Voltages on A0–A5 (channel → volts) for analogRead(). */
  analog: Map<number, number>;
  /** Sensors whose status light is on (powered light sensor, triggered motion/sound). */
  activeSensors: Set<string>;
  /** Active buzzers that are sounding. */
  buzzers: Set<string>;
  /** Passive buzzers (piezo) and the Uno pin that drives them (its other leg on GND), or null. */
  piezos: Map<string, number | null>;
  /** Current through each DC motor, mA. */
  motors: Map<string, number>;
  /** Volts across each motor, + to − (negative: it turns backwards). */
  motorVolts: Map<string, number>;
  /** Screens, and whether they are powered and on the I2C pins. */
  screens: { id: string; ok: boolean }[];
  /** Powered ultrasonic sensors and the Arduino pins on their TRIG and ECHO. */
  sonars: { id: string; trig: number | null; echo: number | null }[];
  /** Powered DHT22s and the Arduino pin on their DATA wire. */
  dhts: { id: string; pin: number | null }[];
  /** Drone ESCs: their battery volts, the motor on their three wires, and whether it turns the other way. */
  escs: { id: string; volts: number; motor: string | null; reverse: boolean }[];
  /** A quadcopter build: is each piece powered, and which arm each flight-controller output drives. */
  quad: Quad | null;
  /** BMP280s, and whether they are powered and on the I2C pins. */
  bmps: { id: string; ok: boolean }[];
  /**
   * Kit modules: a sensor is `active` when it detects (its board light);
   * an output's `levels` are 0–1 per input pin (a relay is on at 1).
   */
  modules: Map<string, { active: boolean; levels: number[] }>;
  /**
   * Chips the code talks to with fast pulses (the simulator feeds them pin
   * changes directly): which Arduino pin is on each of their inputs. A pin
   * value can also be "5V" or "GND" when tied there, or null when not wired to the Arduino.
   * `from`: the chip whose Q7S feeds this one's DS (a chain).
   */
  buses: { id: string; chip: string; pins: Record<string, number | "5V" | "GND" | null>; from?: string }[];
  /** Arduino pins that only talk to such chips (their changes need no full solve). */
  busPins: Set<number>;
  problems: Problem[];
  /** Semiconductors from the shelf: main current (mA) and state. */
  semis: Map<string, { mA: number; state: "off" | "on" | "half" | "latched"; vgs?: number }>;
  /** I2C parts and whether their SDA and SCL are on A4 and A5. */
  i2cMods: { id: string; addr: number; model?: string; ok: boolean }[];
  /** What current and voltage sensors measure between their terminals. */
  meterReads: Map<string, { amps: number; volts: number; at: number }>;
  netOf: (ref: PinRef) => string;
  /** Voltage of a pin against GND (null with no Arduino on the bench). */
  volts: (ref: PinRef) => number | null;
  /** Current through a part in mA (LEDs, resistors), null if it can't be measured. */
  currentOf: (id: string) => number | null;
  /** Resistance between two pins with the power off, in ohms (Infinity = open). */
  ohmsBetween: (a: PinRef, b: PinRef) => number;
}

const DIGITAL = (name: string): number | null => {
  const d = /^D(\d+)$/.exec(name);
  if (d) return Number(d[1]);
  const a = /^A(\d)$/.exec(name);
  if (a) return 14 + Number(a[1]);
  return null;
};

class Union {
  private parent = new Map<string, string>();
  find(a: string): string {
    let p = this.parent.get(a);
    if (p === undefined) {
      this.parent.set(a, a);
      return a;
    }
    if (p === a) return a;
    p = this.find(p);
    this.parent.set(a, p);
    return p;
  }
  join(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** The node key of a pin before nets are joined. */
export function nodeKey(c: Circuit, ref: PinRef): string {
  const p = c.parts.find((q) => q.id === ref.part);
  if (!p) return `?${ref.part}:${ref.pin}`;
  if (p.type === "breadboard") {
    const m = /^([a-j])(\d+)$/.exec(ref.pin);
    if (m) return `${p.id}:col${m[2]}${"abcde".includes(m[1]) ? "top" : "bot"}`;
    const r = /^(tp|tn|bp|bn)\d+$/.exec(ref.pin);
    if (r) return `${p.id}:rail-${r[1]}`;
  }
  if (p.type === "uno" && /^GND\d?$/.test(ref.pin)) return `${p.id}:GND`;
  return `${p.id}:${ref.pin}`;
}

export function solve(c: Circuit, chip: PinSide | null, pressed: Set<string>, world: SensorWorld = QUIET_ROOM): Solved {
  const u = new Union();
  const uno = c.parts.find((p) => p.type === "uno");
  const ins = new Map(c.parts.map((p) => [p.id, insertion(c, p)] as const));

  // A plugged-in leg is the hole it sits in.
  // A wired module (too big for the breadboard) takes wires on its own pins.
  const wired = new Set(c.parts.filter((p) => p.type === "mod" && moduleDef(p.kind)?.wired).map((p) => p.id));
  const legNode = (part: string, leg: string): string | null => {
    if (wired.has(part)) return `${part}:${leg}`;
    const i = ins.get(part);
    return i && i[leg] ? nodeKey(c, i[leg]) : null;
  };

  for (const l of c.links) if (l.type === "wire") u.join(nodeKey(c, l.a), nodeKey(c, l.b));
  for (const p of c.parts) {
    if (p.type !== "button") continue;
    const a1 = legNode(p.id, "1a"), b1 = legNode(p.id, "1b"), a2 = legNode(p.id, "2a"), b2 = legNode(p.id, "2b");
    if (a1 && b1) u.join(a1, b1);
    if (a2 && b2) u.join(a2, b2);
    if (pressed.has(p.id) && a1 && a2) u.join(a1, a2);
  }
  // A 7-segment display's two COM legs are joined inside it.
  for (const p of c.parts) {
    if (p.type !== "mod" || moduleDef(p.kind)?.chip !== "seg7") continue;
    const a = legNode(p.id, "COM"), b = legNode(p.id, "COM2");
    if (a && b) u.join(a, b);
  }
  // A relay's contacts: COM touches NO while it is on (from the last solve), NC otherwise.
  for (const p of c.parts) {
    if (p.type !== "mod" || p.kind !== "relay") continue;
    u.join(`${p.id}:COM`, `${p.id}:${pressed.has(`${p.id}#on`) ? "NO" : "NC"}`);
  }
  const net = (key: string) => u.find(key);
  const netOf = (ref: PinRef) => net(nodeKey(c, ref));

  // Batteries: a voltage between their + and − terminals (with ~1 Ω inside).
  const batteries = c.parts.filter((p) => p.type === "battery").map((p) => ({ id: p.id, p: net(`${p.id}:+`), n: net(`${p.id}:-`), v: p.volts ?? 9 }));

  // Sources and ground. With no Arduino, a battery's − is the 0 V reference.
  const gnd = uno ? net(`${uno.id}:GND`) : batteries[0]?.n ?? null;
  const potential = new Set<string>(); // nets that could ever be a source (for static checks)
  for (const b of batteries) potential.add(b.p);
  if (uno) {
    potential.add(net(`${uno.id}:5V`));
    potential.add(net(`${uno.id}:3V3`));
    for (let pin = 0; pin < 20; pin++) {
      const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
      const n = net(`${uno.id}:${name}`);
      potential.add(n);
    }
  }

  // Resistors are the edges between nets.
  const resistors: { a: string; b: string; ohms: number; link: Linked }[] = c.links
    .filter((l) => l.type === "resistor")
    .map((l) => ({ a: netOf(l.a), b: netOf(l.b), ohms: l.ohms ?? 220, link: l }));

  /** Least resistance from `from` to any net in `targets` (Dijkstra over resistors). */
  const reach = (from: string, targets: (n: string) => boolean): number | null => {
    const dist = new Map<string, number>([[from, 0]]);
    const todo = [from];
    while (todo.length) {
      todo.sort((x, y) => dist.get(x)! - dist.get(y)!);
      const n = todo.shift()!;
      const d = dist.get(n)!;
      if (targets(n)) return d;
      for (const r of resistors) {
        const other = r.a === n ? r.b : r.b === n ? r.a : null;
        if (other === null) continue;
        const nd = d + r.ohms;
        if (nd < (dist.get(other) ?? Infinity)) {
          dist.set(other, nd);
          todo.push(other);
        }
      }
    }
    return null;
  };

  const leds = new Map<string, LedResult>();
  const problems: Problem[] = [];
  // Every light-emitting diode: plain LEDs, and the three inside an RGB LED
  // (common cathode: legs R, K, G, B). Results are keyed "rgb1:R" etc. for RGB.
  const diodeSpecs: { id: string; part: string; a: string; k: string; color?: string; vf?: number }[] = [];
  for (const p of c.parts) {
    if (p.type === "led") diodeSpecs.push({ id: p.id, part: p.id, a: "A", k: "K", color: p.color });
    // Inside an RGB LED the green and blue chips need about 3 V, the red about 2 V.
    if (p.type === "rgb") for (const [leg, col, vf] of [["R", "#FF3B4E", 2.0], ["G", "#22D36F", 3.0], ["B", "#3A8DDE", 3.0]] as const) diodeSpecs.push({ id: `${p.id}:${leg}`, part: p.id, a: leg, k: "K", color: col, vf });
    // A 7-segment display: eight red LEDs (A–G and the dot) on one common cathode.
    if (p.type === "mod" && moduleDef(p.kind)?.chip === "seg7") for (const seg of ["A", "B", "C", "D", "E", "F", "G", "DP"]) diodeSpecs.push({ id: `${p.id}:${seg}`, part: p.id, a: seg, k: "COM", color: "#FF3B4E" });
  }
  const flagged = new Set<string>();
  for (const d of diodeSpecs) {
    const a = legNode(d.part, d.a), k = legNode(d.part, d.k);
    if (!a || !k) {
      leds.set(d.id, { id: d.id, level: 0, mA: 0, problem: "unplugged" });
      if (!flagged.has(`u${d.part}`)) problems.push({ kind: "unplugged", part: d.part }), flagged.add(`u${d.part}`);
      continue;
    }
    const an = net(a), kn = net(k);
    const isGnd = (n: string) => n === gnd;
    // Static checks (whatever the code does).
    const rStatic = reach(an, (n) => potential.has(n));
    const rGnd = reach(kn, isGnd);
    let problem: LedResult["problem"] = null;
    if (rStatic !== null && rGnd !== null && rStatic + rGnd === 0 && an !== kn) {
      problem = "noResistor";
      if (!flagged.has(`r${d.part}`)) problems.push({ kind: "noResistor", part: d.part }), flagged.add(`r${d.part}`);
    } else if (rStatic === null || rGnd === null) {
      const back = reach(kn, (n) => potential.has(n)) !== null && reach(an, isGnd) !== null;
      if (back) {
        problem = "backwards";
        if (!flagged.has(`b${d.part}`)) problems.push({ kind: "backwards", part: d.part }), flagged.add(`b${d.part}`);
      } else problem = "noPath";
    }
    leds.set(d.id, { id: d.id, level: 0, mA: 0, problem });
  }

  // ─── Live: node voltages (nodal analysis) ────────────────────────────────────
  const ledParts: Diode[] = [];
  for (const d of diodeSpecs) {
    const a = legNode(d.part, d.a), k = legNode(d.part, d.k);
    if (a && k) ledParts.push({ id: d.id, a: net(a), k: net(k), vf: d.vf ?? forwardVolts(d.color) });
  }
  const drivers: Driver[] = [];
  const pwm: { n: string; d: number; driver: number }[] = [];
  if (uno) {
    drivers.push({ n: net(`${uno.id}:5V`), v: 5, r: 0.05 }, { n: net(`${uno.id}:3V3`), v: 3.3, r: 0.05 });
    if (chip)
      for (let pin = 0; pin < 20; pin++) {
        const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
        const mode = chip.mode(pin);
        const n = net(`${uno.id}:${name}`);
        const d = chip.duty?.(pin) ?? null;
        if (d !== null && d > 0 && d < 1 && mode !== "in" && mode !== "in-pullup") {
          // PWM: solved once LOW here, once more with only this pin HIGH (below).
          pwm.push({ n, d, driver: drivers.length });
          drivers.push({ n, v: 0, r: 25 });
        } else if (mode === "out-high") drivers.push({ n, v: 5, r: 25 });
        else if (mode === "out-low") drivers.push({ n, v: 0, r: 25 });
        else if (mode === "in-pullup") drivers.push({ n, v: 5, r: 35_000 });
      }
  }
  // L298N motor driver: a logic block. Each side (ENA+IN1/IN2 → OUT1/OUT2,
  // ENB+IN3/IN4 → OUT3/OUT4) puts the battery's voltage, minus the ~2 V its
  // transistors lose, across the motor one way or the other. EN pins left
  // unwired keep the board's jumper: always on. EN on a PWM pin sets the speed.
  for (const p of c.parts) {
    if (p.type !== "driver") continue;
    const vs = net(`${p.id}:VS`), dg = net(`${p.id}:GND`);
    const bat = batteries.find((b) => b.p === vs && b.n === dg);
    if (!bat) {
      problems.push({ kind: "unpowered", part: p.id });
      continue;
    }
    if (uno && dg !== gnd) {
      problems.push({ kind: "noCommonGnd", part: p.id });
      continue;
    }
    const wired = (pin: string) => c.links.some((l) => (l.a.part === p.id && l.a.pin === pin) || (l.b.part === p.id && l.b.pin === pin));
    // How much of the time a logic pin is HIGH: from the Arduino pin on its net.
    const level = (pin: string): number => {
      if (!uno || !chip) return 0;
      const n = net(`${p.id}:${pin}`);
      if (n === net(`${uno.id}:5V`)) return 1;
      for (let i = 0; i < 20; i++) {
        if (net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`) !== n) continue;
        const mode = chip.mode(i), d = chip.duty?.(i) ?? null;
        if (mode === "in" || mode === "in-pullup") return 0;
        return d !== null ? d : mode === "out-high" ? 1 : 0;
      }
      return 0;
    };
    const vmax = Math.max(0, bat.v - 2);
    for (const [en, a, b, oa, ob] of [["ENA", "IN1", "IN2", "OUT1", "OUT2"], ["ENB", "IN3", "IN4", "OUT3", "OUT4"]]) {
      const on = wired(en) ? level(en) : 1;
      const ha = level(a) > 0.5, hb = level(b) > 0.5;
      drivers.push({ n: net(`${p.id}:${oa}`), v: ha && !hb ? on * vmax : 0, r: 1.5 }, { n: net(`${p.id}:${ob}`), v: hb && !ha ? on * vmax : 0, r: 1.5 });
    }
  }
  // Drone ESC: powered by its battery leads, listens to servo pulses on SIG
  // (the code side is in the lab), and spins the brushless motor on A, B, C.
  // Any order of the three wires works; swapping two makes it turn backwards.
  const escs: { id: string; volts: number; motor: string | null; reverse: boolean }[] = [];
  for (const p of c.parts) {
    if (p.type !== "esc") continue;
    const bat = batteries.find((b) => b.p === net(`${p.id}:BAT+`) && b.n === net(`${p.id}:BAT-`));
    if (!bat) {
      problems.push({ kind: "unpowered", part: p.id });
      continue;
    }
    if (uno && net(`${p.id}:SGND`) !== gnd) {
      problems.push({ kind: "noCommonGnd", part: p.id });
      continue;
    }
    let motor: string | null = null, reverse = false;
    for (const m of c.parts) {
      if (m.type !== "bldc") continue;
      const order = ["A", "B", "C"].map((ph) => ["A", "B", "C"].findIndex((q) => net(`${m.id}:${q}`) === net(`${p.id}:${ph}`)));
      const joined = order.filter((i) => i >= 0).length;
      if (!joined) continue;
      if (joined < 3 || new Set(order).size < 3) {
        problems.push({ kind: "phases", part: m.id });
        continue;
      }
      motor = m.id;
      // An even shuffle (A B C, B C A, C A B) turns one way, an odd one the other.
      reverse = (order[0] === 0 && order[1] === 2) || (order[0] === 1 && order[1] === 0) || (order[0] === 2 && order[1] === 1);
    }
    escs.push({ id: p.id, volts: bat.v, motor, reverse });
  }
  // Quadcopter: the frame's power board, the flight controller on its 5 V
  // (BEC), the receiver on the controller, and which output goes to which arm.
  let quad: Quad | null = null;
  const frame = c.parts.find((p) => p.type === "f450");
  if (frame) {
    const fc = c.parts.find((p) => p.type === "fc"), rx = c.parts.find((p) => p.type === "rx");
    const powered = batteries.some((b) => b.p === net(`${frame.id}:BAT+`) && b.n === net(`${frame.id}:BAT-`));
    if (!powered) problems.push({ kind: "unpowered", part: frame.id });
    const bec = net(`${frame.id}:5V`), bg = net(`${frame.id}:GND`);
    const fcOk = !!fc && powered && net(`${fc.id}:5V`) === bec && net(`${fc.id}:GND`) === bg;
    if (fc && !fcOk && powered) problems.push({ kind: "unpowered", part: fc.id });
    const rxPowered = !!rx && !!fc && net(`${rx.id}:5V`) === net(`${fc.id}:5V`) && net(`${rx.id}:GND`) === net(`${fc.id}:GND`);
    if (rx && fcOk && !rxPowered) problems.push({ kind: "unpowered", part: rx.id });
    const rcOk = rxPowered && fcOk && net(`${rx!.id}:SIG`) === net(`${fc!.id}:RC`);
    if (rx && rxPowered && fcOk && !rcOk) problems.push({ kind: "rcWire", part: rx.id });
    const map = { M1: null, M2: null, M3: null, M4: null } as Quad["map"];
    if (fc)
      for (const m of ["M1", "M2", "M3", "M4"] as const) {
        const n = net(`${fc.id}:${m}`);
        map[m] = (["FR", "FL", "RL", "RR"] as const).find((a) => net(`${frame.id}:${a}`) === n) ?? null;
        if (!map[m]) problems.push({ kind: "motorUnwired", part: fc.id, pin: m });
      }
    quad = { frame: frame.id, powered, fcOk, rcOk, map };
  }
  // Sensor modules: powered from 5 V (or 3.3 V) and GND, their OUT pin drives
  // a voltage that follows the world.
  const activeSensors = new Set<string>();
  for (const p of c.parts) {
    if (p.type !== "ldr" && p.type !== "pir" && p.type !== "mic" && p.type !== "tmp") continue;
    const vcc = legNode(p.id, "VCC"), g = legNode(p.id, "GND"), out = legNode(p.id, "OUT");
    if (!vcc || !g || !out) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    const supply = uno && net(vcc) === net(`${uno.id}:5V`) ? 5 : uno && net(vcc) === net(`${uno.id}:3V3`) ? 3.3 : 0;
    if (!supply || net(g) !== gnd) {
      problems.push({ kind: "unpowered", part: p.id });
      continue;
    }
    if (p.type === "tmp") {
      // TMP36: 0.5 V at 0 °C, +10 mV per °C. The room is the part's own setting.
      const t = (p.value ?? 25) + (world.heat?.(p.id) ?? 0);
      activeSensors.add(p.id);
      drivers.push({ n: net(out), v: Math.max(0, Math.min(supply, 0.5 + 0.01 * t)), r: 100 });
    } else if (p.type === "ldr") {
      // A light-dependent resistor divider: brighter light, lower voltage.
      activeSensors.add(p.id);
      drivers.push({ n: net(out), v: supply * (1 - 0.8 * Math.min(1, Math.max(0, world.light(p.id)))), r: 10_000 });
    } else {
      const on = p.type === "pir" ? world.motion(p.id) : world.loud(p.id);
      if (on) activeSensors.add(p.id);
      drivers.push({ n: net(out), v: on ? (p.type === "pir" ? 3.3 : supply) : 0, r: 100 });
    }
  }
  const res = resistors.map((r) => ({ a: r.a, b: r.b, ohms: r.ohms, id: r.link.id }));
  // Kit modules (modules.ts): powered from the Uno's 5 V or 3.3 V, they drive
  // their outputs from the student's setting, or load their inputs.
  const modules = new Map<string, { active: boolean; levels: number[] }>();
  const buses: Solved["buses"] = [];
  const busPins = new Set<number>();
  /** Input pins a device answers itself (a keypad's rows): left alone below. */
  const quietPins = new Set<number>();
  const modOuts: { id: string; pins: string[]; ohms: number; g: string }[] = [];
  const i2cMods: Solved["i2cMods"] = [];
  /** Outputs that follow other voltages (regulators, logic gates): solved again until they settle. */
  const follow: { driver: number; f: (v: (n: string) => number) => number }[] = [];
  const meters: { id: string; a: string; b: string; ohms: number; fn?: (amps: number, volts: number) => number; driver: number; ref: string | null; supply: number }[] = [];
  for (const p of c.parts) {
    if (p.type !== "mod") continue;
    const def = moduleDef(p.kind);
    if (!def) continue;
    const nodes = def.pins.map((pin) => legNode(p.id, pin));
    if (nodes.some((n) => !n)) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    const at = (pin: string) => net(legNode(p.id, pin)!);
    // A current or voltage sensor: a shunt between its two terminals (or pins).
    const node = (pin: string) => (def.terms?.[pin] ? net(`${p.id}:${pin}`) : at(pin));
    if (def.meter) res.push({ a: node(def.meter.a), b: node(def.meter.b), ohms: def.meter.ohms, id: `${p.id}:shunt` });
    if (def.meter && !def.powered) {
      if (def.meter.out) {
        meters.push({ id: p.id, a: node(def.meter.a), b: node(def.meter.b), ohms: def.meter.ohms, fn: def.meter.fn, driver: drivers.length, ref: def.meter.ref ? at(def.meter.ref) : null, supply: 5 });
        drivers.push({ n: at(def.meter.out), v: 0, r: 1000 });
      } else meters.push({ id: p.id, a: node(def.meter.a), b: node(def.meter.b), ohms: def.meter.ohms, driver: -1, ref: null, supply: 5 });
      modules.set(p.id, { active: true, levels: [] });
      continue;
    }
    if (def.variable) {
      res.push({ a: at(def.variable.a), b: at(def.variable.b), ohms: def.variable.ohms(Math.min(1, Math.max(0, p.value ?? 0))), id: p.id });
      modules.set(p.id, { active: (p.value ?? 0) > 0.01, levels: [] });
      continue;
    }
    const g = def.pins.includes("GND") ? at("GND") : null;
    let supply = 0;
    if (def.powered) {
      const vcc = at(def.pins.find((x) => SUPPLY_PINS.includes(x)) ?? "VCC");
      supply = uno && vcc === net(`${uno.id}:5V`) ? 5 : uno && vcc === net(`${uno.id}:3V3`) ? 3.3 : 0;
      if (!supply || g !== gnd) {
        problems.push({ kind: "unpowered", part: p.id });
        modules.set(p.id, { active: false, levels: [] });
        continue;
      }
    }
    if (def.chip === "seg7") continue; // its LEDs are solved with the others
    if (def.meter) {
      meters.push({ id: p.id, a: node(def.meter.a), b: node(def.meter.b), ohms: def.meter.ohms, fn: def.meter.fn, driver: def.meter.out ? drivers.length : -1, ref: null, supply });
      if (def.meter.out) drivers.push({ n: at(def.meter.out), v: supply / 2, r: 1000 });
    }
    // An I2C part: it answers only on the Uno's I2C pins (SDA on A4, SCL on A5).
    if (def.i2c) {
      const ok = !!uno && at("SDA") === net(`${uno.id}:A4`) && at("SCL") === net(`${uno.id}:A5`);
      if (!ok) problems.push({ kind: "i2cWires", part: p.id });
      i2cMods.push({ id: p.id, addr: def.i2c.addr, model: def.i2c.model, ok });
      modules.set(p.id, { active: ok, levels: [] });
      continue;
    }
    // Logic chips: each output follows its gate's inputs (HIGH above half the supply).
    if (def.logic) {
      const lg = def.logic, gnd0 = at("GND"), sup = at(def.pins.find((x) => SUPPLY_PINS.includes(x))!);
      for (const gate of lg.gates) {
        const ins = gate.slice(0, -1).map((pin) => at(pin)), out = at(gate[gate.length - 1]);
        follow.push({ driver: drivers.length, f: (v) => { const lo = v(gnd0), hi = v(sup); return gateOut(lg.fn, ins.map((n) => v(n) - lo > (hi - lo) / 2)) ? hi : lo; } });
        drivers.push({ n: out, v: 0, r: 50 });
      }
      modules.set(p.id, { active: true, levels: [] });
      continue;
    }
    if (def.wiringOnly || (def.meter && !def.sense)) {
      modules.set(p.id, { active: true, levels: [] });
      continue;
    }
    if (def.bus && def.chip !== "595") {
      // A display chip: which Arduino pins reach its inputs.
      const pins: Record<string, number | "5V" | "GND" | null> = {};
      for (const pin of def.bus) {
        const n = at(pin);
        let found: number | null = null;
        if (uno) for (let i = 0; i < 20 && found === null; i++) if (net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`) === n) found = i;
        pins[pin] = found;
        if (found === null) problems.push({ kind: "floating", part: p.id, pin });
        else busPins.add(found);
      }
      buses.push({ id: p.id, chip: def.chip ?? def.kind, pins });
      if (def.chip === "keypad") for (const k of ["R1", "R2", "R3", "R4"]) if (typeof pins[k] === "number") quietPins.add(pins[k] as number);
      // An IR receiver's output is played by the lab itself, flash by flash.
      if (def.chip === "irrecv" && typeof pins.S === "number") quietPins.add(pins.S as number);
      // An I2C screen only hears the Uno's I2C pins: SDA on A4, SCL on A5.
      if (def.chip === "oled" && (pins.SDA !== 18 || pins.SCL !== 19)) problems.push({ kind: "i2cWires", part: p.id });
      modules.set(p.id, { active: true, levels: [] });
      continue;
    }
    if (def.chip === "595") {
      const unoPin = (n: string): number | "5V" | "GND" | null => {
        if (n === gnd) return "GND";
        if (uno && n === net(`${uno.id}:5V`)) return "5V";
        if (uno) for (let i = 0; i < 20; i++) if (net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`) === n) return i;
        return null;
      };
      const pins: Record<string, number | "5V" | "GND" | null> = {};
      for (const pin of ["DS", "SHCP", "STCP", "MR", "OE"]) pins[pin] = unoPin(at(pin));
      // A DS fed by another register's Q7S: a chain.
      const from = c.parts.find((q) => q !== p && q.type === "mod" && moduleDef(q.kind)?.chip === "595" && legNode(q.id, "Q7S") && net(legNode(q.id, "Q7S")!) === at("DS"))?.id;
      for (const pin of ["MR", "OE"]) if (pins[pin] === null) problems.push({ kind: "floating", part: p.id, pin });
      if (pins.DS === null && !from) problems.push({ kind: "floating", part: p.id, pin: "DS" });
      for (const pin of ["SHCP", "STCP"]) if (pins[pin] === null) problems.push({ kind: "floating", part: p.id, pin });
      buses.push({ id: p.id, chip: "595", pins, from });
      for (const pin of ["DS", "SHCP", "STCP"]) if (typeof pins[pin] === "number") busPins.add(pins[pin] as number);
      // Outputs: on unless OE is HIGH (a pin set HIGH, or tied to 5 V).
      const oe = pins.OE;
      const enabled = oe === "GND" || (typeof oe === "number" && chip?.mode(oe) === "out-low");
      const st = world.shift?.(p.id) ?? { latch: 0, stage: 0 };
      const latch = pins.MR === "GND" ? 0 : st.latch;
      const levels: number[] = [];
      for (let i = 0; i < 8; i++) {
        const on = (latch >> i) & 1;
        levels.push(enabled ? on : 0);
        // A 74HC595 output is a strong push-pull pin (about 50 Ω at 5 V).
        if (enabled) drivers.push({ n: at(`Q${i}`), v: on ? supply : 0, r: 50 });
      }
      drivers.push({ n: at("Q7S"), v: (st.stage >> 7) & 1 ? supply : 0, r: 50 });
      modules.set(p.id, { active: enabled, levels });
      continue;
    }
    if (def.out) {
      if (!g) continue;
      for (const pin of def.out.inputs) res.push({ a: at(pin), b: g, ohms: def.out.ohms, id: `${p.id}:${pin}` });
      modOuts.push({ id: p.id, pins: def.out.inputs, ohms: def.out.ohms, g });
      continue;
    }
    if (def.joystick) {
      drivers.push({ n: at("VRX"), v: supply * Math.min(1, Math.max(0, p.value ?? 0.5)), r: 1000 });
      drivers.push({ n: at("VRY"), v: supply * Math.min(1, Math.max(0, p.value2 ?? 0.5)), r: 1000 });
      // The button joins SW to GND; released, the pin floats (use INPUT_PULLUP).
      const down = pressed.has(p.id);
      if (down) drivers.push({ n: at("SW"), v: 0, r: 50 });
      modules.set(p.id, { active: down, levels: [] });
      continue;
    }
    const sense = def.sense;
    if (!sense) continue;
    const v = sense.ctl === "hold" ? (pressed.has(p.id) ? 1 : 0) : Math.min(1, Math.max(0, p.value ?? sense.start ?? 0));
    let active = false;
    if (sense.digital) {
      active = v >= sense.digital.at;
      const high = active !== sense.digital.activeLow;
      drivers.push({ n: at(sense.digital.pin), v: high ? supply : 0, r: 100 });
    }
    if (sense.analog) {
      drivers.push({ n: at(sense.analog.pin), v: supply * Math.min(1, Math.max(0, sense.analog.fn(v))), r: 1000 });
      if (!sense.digital) active = true; // a powered analog module shows its power light
    }
    modules.set(p.id, { active, levels: [] });
  }
  // A potentiometer is two resistors that share the wiper: 10 kΩ split by the knob.
  // An active buzzer is a load of about 160 Ω (≈ 30 mA at 5 V) that beeps above ~2.5 V.
  const buzzerParts: { id: string; p: string; n: string }[] = [];
  // A passive buzzer makes no sound by itself: it plays the note the pin sends (tone()).
  const piezoParts: { id: string; p: string; n: string }[] = [];
  for (const p of c.parts) {
    if (p.type === "pot") {
      const e1 = legNode(p.id, "1"), w = legNode(p.id, "W"), e2 = legNode(p.id, "2");
      if (!e1 || !w || !e2) {
        problems.push({ kind: "unplugged", part: p.id });
        continue;
      }
      const v = Math.min(1, Math.max(0, p.value ?? 0.5));
      const total = potOhms(p.kind);
      res.push({ a: net(e1), b: net(w), ohms: Math.max(1, total * v), id: `${p.id}:1` }, { a: net(w), b: net(e2), ohms: Math.max(1, total * (1 - v)), id: `${p.id}:2` });
    } else if (p.type === "buzzer") {
      const bp = legNode(p.id, "P"), bn = legNode(p.id, "N");
      if (!bp || !bn) {
        problems.push({ kind: "unplugged", part: p.id });
        continue;
      }
      const sd = soundDef(p.kind);
      res.push({ a: net(bp), b: net(bn), ohms: sd?.ohms ?? 160, id: p.id });
      (p.kind === "piezo" || sd?.passive ? piezoParts : buzzerParts).push({ id: p.id, p: net(bp), n: net(bn) });
    }
  }
  const bjts: Bjt[] = [];
  for (const p of c.parts) {
    if (p.type !== "npn") continue;
    const b = legNode(p.id, "B"), cc = legNode(p.id, "C"), e = legNode(p.id, "E");
    if (!b || !cc || !e) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    bjts.push({ id: p.id, b: net(b), c: net(cc), e: net(e) });
  }
  // Semiconductors from the shelf (semis.ts): each one becomes diodes, a
  // transistor, a channel or a switch for the solver.
  const semiDiodes: Diode[] = [];
  const fets: Fet[] = [];
  const sws: Sw[] = [];
  const semiParts: { id: string; def: NonNullable<ReturnType<typeof semiDef>>; leg: (l: string) => string }[] = [];
  for (const p of c.parts) {
    if (p.type !== "semi") continue;
    const def = semiDef(p.kind);
    if (!def) continue;
    const nodes = Object.fromEntries(def.pins.map((l) => [l, legNode(p.id, l)]));
    if (def.pins.some((l) => !l.startsWith("NC") && !nodes[l])) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    const leg = (l: string) => net(nodes[l]!);
    semiParts.push({ id: p.id, def, leg });
    const m = def.m;
    const dio = (sub: string, a: string, k: string, vf: number, r: number) => semiDiodes.push({ id: sub ? `${p.id}:${sub}` : p.id, a: leg(a), k: leg(k), vf, r });
    switch (m.t) {
      case "d": dio("", "A", "K", m.vf, m.r); break;
      case "cap": break; // steady state: no current through it
      case "reg": {
        // OUT is a stiff source that follows IN: vout while IN is high enough, IN − drop below that.
        const vin = leg("IN"), g0 = leg("GND"), vo = leg("OUT"), m2 = m;
        follow.push({ driver: drivers.length, f: (v) => v(g0) + Math.max(0, Math.min(m2.vout, v(vin) - v(g0) - m2.drop)) });
        drivers.push({ n: vo, v: m.vout, r: 0.3 });
        break;
      }
      case "z":
        if (m.bi) dio("", "T1", "T2", m.vz, m.r), dio("z", "T2", "T1", m.vz, m.r);
        else dio("", "A", "K", 0.7, m.r), dio("z", "K", "A", m.vz, m.r);
        break;
      case "dd": dio("1", "A1", "K", m.vf, m.r), dio("2", "A2", "K", m.vf, m.r); break;
      case "br": dio("1", "AC1", "+", m.vf, m.r), dio("2", "AC2", "+", m.vf, m.r), dio("3", "-", "AC1", m.vf, m.r), dio("4", "-", "AC2", m.vf, m.r); break;
      case "bjt": bjts.push({ id: p.id, b: leg("B"), c: leg("C"), e: leg("E"), pol: m.pol, beta: m.beta, vbe: m.vbe, vsat: m.vsat }); break;
      case "fet": fets.push({ id: p.id, g: leg("G"), d: leg("D"), s: leg("S"), kind: m.pol === 1 ? "nmos" : "pmos", vth: m.vth, vfull: m.vfull, ron: m.ron }); break;
      case "igbt": fets.push({ id: p.id, g: leg("G"), d: leg("C"), s: leg("E"), kind: "igbt", vth: m.vth, vfull: m.vfull, ron: 0.02, vce: m.vce }); break;
      case "jfet": fets.push({ id: p.id, g: leg("G"), d: leg("D"), s: leg("S"), kind: m.pol === 1 ? "njfet" : "pjfet", vth: m.vp, vfull: 0, ron: m.ron }); break;
      case "opto": {
        dio("led", "A", "K", m.vf, 15);
        const led = `${p.id}:led`;
        const lit = (amps: number, min: number) => amps > min;
        if (m.out === "triac") sws.push({ id: p.id, a: leg("T2"), b: leg("T1"), ron: 5, drop: 0, oneWay: false, enable: (_v, da) => ({ on: lit(da(led), 0.008) }) });
        else if (m.out === "logic") sws.push({ id: p.id, a: leg("VO"), b: leg("GND"), ron: 30, drop: 0.2, oneWay: true, enable: (_v, da) => ({ on: lit(da(led), 0.002) }) });
        else {
          // A phototransistor passes about CTR × the LED's current: a resistor sized for that at 5 V.
          // It passes at most CTR × the LED's current; below that it saturates (≈ 0.2 V).
          const ctr = m.ctr, c2 = leg("C"), e2 = leg("E"), drop = m.out === "darl" ? 0.8 : 0.2;
          sws.push({ id: p.id, a: c2, b: e2, ron: 1e5, drop, oneWay: true, enable: (v, da) => {
            const imax = ctr * da(led);
            return { on: imax > 0.0001, ron: Math.min(1e5, Math.max(20, (v(c2) - v(e2) - drop) / Math.max(1e-6, imax))) };
          } });
        }
        break;
      }
      case "scr": {
        dio("g", "G", "K", 0.7, 50);
        const gate = `${p.id}:g`, igt = m.igt / 1000;
        sws.push({ id: p.id, a: leg("A"), b: leg("K"), ron: 0.05, drop: m.vt, oneWay: true, enable: (_v, da) => ({ on: latched.has(p.id) || da(gate) > igt }) });
        break;
      }
      case "triac": {
        dio("g", "G", "T1", 0.7, 50), dio("g2", "T1", "G", 0.7, 50);
        const igt = m.igt / 1000;
        sws.push({ id: p.id, a: leg("T2"), b: leg("T1"), ron: 0.05, drop: 0, oneWay: false, enable: (_v, da) => ({ on: latched.has(p.id) || da(`${p.id}:g`) > igt || da(`${p.id}:g2`) > igt }) });
        break;
      }
      case "diac": dio("", "T1", "T2", m.vbo, 5), dio("z", "T2", "T1", m.vbo, 5); break;
    }
  }

  // A DC motor: a resistance while it turns (25 Ω for the small fan motor,
  // its own value for every other kind); it spins when current flows.
  const motorParts: { id: string; p: string; n: string; ohms: number; rated?: number }[] = [];
  for (const p of c.parts) {
    if (p.type !== "motor" && p.type !== "gear") continue;
    const mp = net(`${p.id}:+`), mn = net(`${p.id}:-`);
    const md = p.type === "motor" ? dcDef(p.kind) : undefined;
    const ohms = md ? runOhms(md) : 25;
    res.push({ a: mp, b: mn, ohms, id: p.id });
    motorParts.push({ id: p.id, p: mp, n: mn, ohms, rated: md?.v });
    // A pin gives 20–40 mA at most: a motor straight on a pin is a mistake.
    if (uno)
      for (let i = 0; i < 20; i++) {
        const pn = net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`);
        if (pn === mp || pn === mn) {
          problems.push({ kind: "pinMotor", part: p.id, pin: i < 14 ? `D${i}` : `A${i - 14}` });
          break;
        }
      }
  }
  const sources = batteries.filter((b) => b.p !== b.n).map((b) => ({ p: b.p, n: b.n, v: b.v, r: batteryDef(c.parts.find((q) => q.id === b.id)?.kind)?.r ?? 1 }));
  const run = (ds: Driver[]) => analyse(gnd!, ds, res, [...ledParts, ...semiDiodes], undefined, 1e-9, sources, bjts, fets, sws);
  let base = gnd && (uno || sources.length) ? run(drivers) : null;
  // Sensors that measure the circuit: their output follows what flows through them.
  const meterReads = new Map<string, { amps: number; volts: number; at: number }>();
  if (base) {
    let again = false;
    for (const m of meters) {
      const volts = base.v(m.a) - base.v(m.b);
      meterReads.set(m.id, { amps: volts / m.ohms, volts, at: base.v(m.b) });
      if (m.driver >= 0 && m.fn) {
        drivers[m.driver] = { ...drivers[m.driver], v: Math.max(0, Math.min(m.supply, (m.ref ? base.v(m.ref) : 0) + m.fn(volts / m.ohms, volts))) };
        again = true;
      }
    }
    if (again) base = run(drivers);
    for (let round = 0; round < 8 && follow.length && base; round++) {
      let moved = false;
      for (const fl of follow) {
        const nv = fl.f((n) => base!.v(n));
        if (Math.abs(nv - drivers[fl.driver].v) > 0.01) (drivers[fl.driver] = { ...drivers[fl.driver], v: nv }), (moved = true);
      }
      if (!moved) break;
      base = run(drivers);
    }
  }
  // With PWM pins, what you see and measure is the average over time: the
  // all-LOW solution plus, for each PWM pin, its share of the time HIGH.
  const live = base && pwm.length ? averaged(base, pwm.map((p) => ({ d: p.d, s: run(drivers.map((dr, i) => (i === p.driver ? { ...dr, v: 5 } : dr))) }))) : base;
  // What each semiconductor is doing: its main current, and whether it is on.
  const semis = new Map<string, { mA: number; state: "off" | "on" | "half" | "latched"; vgs?: number }>();
  for (const sp of semiParts) {
    if (!live || !base) break;
    const m = sp.def.m, id = sp.id;
    const la = (sub = "") => (live.ledAmps.get(sub ? `${id}:${sub}` : id) ?? 0) * 1000;
    let mA = 0;
    let state: "off" | "on" | "half" | "latched" = "off";
    let vgs: number | undefined;
    switch (m.t) {
      case "d": mA = la(); break;
      case "z": case "diac": mA = Math.max(la(), la("z")); break;
      case "dd": mA = la("1") + la("2"); break;
      case "br": mA = Math.max(la("1") + la("2"), la("3") + la("4")); break;
      case "bjt": mA = (live.bjtAmps.get(id) ?? 0) * 1000; break;
      case "fet": case "igbt": case "jfet": {
        mA = Math.abs(live.fetAmps.get(id) ?? 0) * 1000;
        const f = fets.find((x) => x.id === id)!;
        vgs = live.v(f.g) - live.v(f.s);
        const k = base.fetK.get(id) ?? 0;
        if (k > 0.005 && k < 0.95 && mA > 1) state = "half";
        break;
      }
      case "opto": case "scr": case "triac": mA = Math.abs(live.swAmps.get(id) ?? 0) * 1000; break;
    }
    if (state === "off" && mA > 0.5) state = "on";
    if (m.t === "scr" || m.t === "triac") {
      const amps = Math.abs(base.swAmps.get(id) ?? 0) * 1000;
      if (amps >= m.ih) latched.add(id), (state = "latched");
      else latched.delete(id);
    }
    semis.set(id, { mA: Math.round(mA * 10) / 10, state, vgs });
    if (mA > sp.def.imax) problems.push({ kind: "overload", part: id, note: `${Math.round(mA)} mA / ${sp.def.imax} mA` });
    if (m.t === "opto" && la("led") > 50) problems.push({ kind: "overload", part: id, note: `LED ${Math.round(la("led"))} mA / 50 mA` });
    // A gate the Arduino drives, but too low to open the channel fully.
    if ((m.t === "fet" || m.t === "igbt") && vgs !== undefined) {
      const drive = m.t === "fet" && m.pol === -1 ? -vgs : vgs;
      const k = base.fetK.get(id) ?? 0;
      if (drive >= 2.5 && drive < m.vfull && (k < 0.95) && (mA > 10 || (k <= 0.005 && m.vth > 4))) problems.push({ kind: "gateLow", part: id, note: `${drive.toFixed(1)} V / ${m.vfull} V` });
    }
  }
  const motors = new Map<string, number>();
  const motorVolts = new Map<string, number>();
  if (live)
    for (const m of motorParts) {
      const v = live.v(m.p) - live.v(m.n);
      motorVolts.set(m.id, v);
      motors.set(m.id, (Math.abs(v) / m.ohms) * 1000);
      // Far more volts than it is made for: it overheats and its brushes wear out.
      if (m.rated && Math.abs(v) > m.rated * 1.5) problems.push({ kind: "motorOver", part: m.id, note: `${Math.abs(v).toFixed(1)} V / ${m.rated} V` });
    }
  if (live)
    for (const d of ledParts) {
      const mA = (live.ledAmps.get(d.id) ?? 0) * 1000;
      const l = leds.get(d.id)!;
      leds.set(d.id, { ...l, mA: Math.round(mA * 10) / 10, level: mA <= 0.05 ? 0 : mA / 14 });
      // A resistor is there but too small: the LED still gets too much current.
      if (mA > 21 && l.problem === null && !d.id.includes(":") && !flagged.has(`m${d.id}`)) problems.push({ kind: "tooMuch", part: d.id }), flagged.add(`m${d.id}`);
    }
  const volts = (ref: PinRef): number | null => (live ? live.v(netOf(ref)) : null);
  const buzzers = new Set<string>();
  if (live) for (const b of buzzerParts) if (live.v(b.p) - live.v(b.n) > 2.5) buzzers.add(b.id);
  for (const m of modOuts) {
    const levels = m.pins.map((pin) => {
      const n = net(legNode(m.id, pin)!);
      return live ? Math.max(0, Math.min(1, (live.v(n) - live.v(m.g)) / 5)) : 0;
    });
    modules.set(m.id, { active: levels.some((l) => l > 0.5), levels });
    // An active buzzer module sounds like the plain buzzer.
    if (c.parts.find((x) => x.id === m.id)?.kind === "buzzmod" && levels[0] > 0.5) buzzers.add(m.id);
  }
  const piezos = new Map<string, number | null>();
  for (const b of piezoParts) {
    let pin: number | null = null;
    if (uno && gnd)
      for (let i = 0; i < 20 && pin === null; i++) {
        const pn = net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`);
        if ((pn === b.p && b.n === gnd) || (pn === b.n && b.p === gnd)) pin = i;
      }
    piezos.set(b.id, pin);
  }
  const currentOf = (id: string): number | null => {
    const led = leds.get(id);
    if (led) return led.mA;
    const sm = semis.get(id);
    if (sm) return sm.mA;
    if (live?.bjtAmps.has(id)) return Math.round(live.bjtAmps.get(id)! * 10000) / 10;
    if (c.parts.some((p) => p.id === id && p.type === "rgb"))
      return Math.round(["R", "G", "B"].reduce((a, ch) => a + (leds.get(`${id}:${ch}`)?.mA ?? 0), 0) * 10) / 10;
    const r = res.find((x) => x.id === id);
    if (r && live) return Math.round(((live.v(r.a) - live.v(r.b)) / r.ohms) * 10000) / 10;
    // A wire has no resistance, so its two ends are one net. To see the current
    // in it, solve again with the wire as a tiny resistor (as a real meter in
    // series does: it adds a little resistance).
    const w = c.links.find((l) => l.id === id && l.type === "wire");
    if (w && live) {
      const c2: Circuit = { ...c, links: c.links.map((l) => (l.id === id ? { ...l, type: "resistor" as const, ohms: 0.01 } : l)) };
      const a = solve(c2, chip, pressed, world).currentOf(id);
      return a === null ? null : Math.abs(a);
    }
    return null;
  };
  const ohmsBetween = (a: PinRef, b: PinRef): number => {
    const na = netOf(a), nb = netOf(b);
    if (na === nb) return 0;
    // Not joined through resistors at all: open circuit ("OL").
    const joined = (() => {
      const seen = new Set([na]);
      const todo = [na];
      while (todo.length) {
        const n = todo.pop()!;
        if (n === nb) return true;
        for (const r of res) {
          const o = r.a === n ? r.b : r.b === n ? r.a : null;
          if (o !== null && !seen.has(o)) seen.add(o), todo.push(o);
        }
      }
      return false;
    })();
    if (!joined) return Infinity;
    // Power off: no drivers, LEDs don't conduct a meter's tiny current. Push 1 mA in.
    const r = analyse(nb, [], res, [], { node: na, amps: 0.001 }, 1e-15);
    const ohms = r.v(na) / 0.001;
    return ohms > 40e6 ? Infinity : ohms; // past the meter's top range

  };

  // Servos: need 5 V and GND on their connector; the signal goes to a pin.
  for (const p of c.parts) {
    if (p.type !== "servo" && p.type !== "turret") continue;
    const lead = servoLeads(p.type);
    if (!uno || net(`${p.id}:${lead.vp}`) !== net(`${uno.id}:5V`) || net(`${p.id}:${lead.gnd}`) !== gnd) problems.push({ kind: "unpowered", part: p.id });
    // A big servo pulls amps when it starts or holds: the Arduino's 5 V pin gives about 0.5 A.
    else if (p.type === "servo" && (servoDef(p.kind)?.stall ?? 0) > 1) problems.push({ kind: "servoPower", part: p.id, note: `${servoDef(p.kind)!.stall} A` });
  }

  // Screens: 5 V, GND, and the I2C lines SDA → A4, SCL → A5.
  const screens: { id: string; ok: boolean }[] = [];
  for (const p of c.parts) {
    if (p.type !== "lcd") continue;
    const powered = !!uno && net(`${p.id}:VCC`) === net(`${uno.id}:5V`) && net(`${p.id}:GND`) === gnd;
    if (!powered) problems.push({ kind: "unpowered", part: p.id });
    const bus = !!uno && net(`${p.id}:SDA`) === net(`${uno.id}:A4`) && net(`${p.id}:SCL`) === net(`${uno.id}:A5`);
    if (powered && !bus) problems.push({ kind: "i2cWires", part: p.id });
    screens.push({ id: p.id, ok: powered && bus });
  }

  // Batteries: shorted, or more than 5 V pushed into the Arduino.
  for (const b of batteries) {
    if (b.p === b.n) problems.push({ kind: "batShort", part: b.id });
    if (uno && b.v > 5.5) {
      const unoNets = ["5V", "3V3", ...Array.from({ length: 20 }, (_, i) => (i < 14 ? `D${i}` : `A${i - 14}`))];
      const hit = unoNets.find((pin) => net(`${uno.id}:${pin}`) === b.p);
      if (hit) problems.push({ kind: "overVolt", part: b.id, pin: hit });
    }
  }

  // Short circuits: a source joined straight to GND.
  if (uno && gnd) {
    if (net(`${uno.id}:5V`) === gnd) problems.push({ kind: "short", part: uno.id, pin: "5V" });
    if (net(`${uno.id}:3V3`) === gnd) problems.push({ kind: "short", part: uno.id, pin: "3V3" });
    for (let pin = 0; pin < 20; pin++) {
      const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
      if (net(`${uno.id}:${name}`) === gnd && chip?.mode(pin) === "out-high") problems.push({ kind: "pinShort", part: uno.id, pin: name });
    }
  }

  // Inputs: what each input pin reads.
  // Ultrasonic sensors: powered ones answer the code's trigger pulses with an
  // echo pulse (the simulator times it), so their ECHO pin is left alone here.
  const sonars: { id: string; trig: string; echo: string }[] = [];
  const echoNets = new Set<string>();
  for (const p of c.parts) {
    if (p.type !== "sonar" && p.type !== "turret") continue;
    // On the turret the sensor's four wires are terminals, not legs in holes.
    const end = (pin: string) => (p.type === "turret" ? `${p.id}:${pin}` : legNode(p.id, pin));
    const vcc = end("VCC"), g = end("GND"), tr = end("TRIG"), ec = end("ECHO");
    if (!vcc || !g || !tr || !ec) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    if (!uno || net(vcc) !== net(`${uno.id}:5V`) || net(g) !== gnd) {
      if (!problems.some((q) => q.part === p.id && q.kind === "unpowered")) problems.push({ kind: "unpowered", part: p.id });
      continue;
    }
    sonars.push({ id: p.id, trig: net(tr), echo: net(ec) });
    echoNets.add(net(ec));
  }
  /** Arduino pin number on a net, or null. */
  const pinOnNet = (n: string): number | null => {
    if (!uno) return null;
    for (let i = 0; i < 20; i++) if (net(`${uno.id}:${i < 14 ? `D${i}` : `A${i - 14}`}`) === n) return i;
    return null;
  };
  const sonarPins = sonars.map((s) => ({ id: s.id, trig: pinOnNet(s.trig), echo: pinOnNet(s.echo) }));

  // Weather sensors. A DHT22 answers on its DATA wire itself (the simulator
  // times its reply), so that pin is left alone here like an echo pin.
  const dhts: { id: string; pin: number | null }[] = [];
  const bmps: { id: string; ok: boolean }[] = [];
  for (const p of c.parts) {
    if (p.type !== "dht" && p.type !== "bmp") continue;
    const vcc = legNode(p.id, "VCC"), g = legNode(p.id, "GND");
    const sig = p.type === "dht" ? [legNode(p.id, "DATA")] : [legNode(p.id, "SDA"), legNode(p.id, "SCL")];
    if (!vcc || !g || sig.some((x) => !x)) {
      problems.push({ kind: "unplugged", part: p.id });
      continue;
    }
    const powered = !!uno && (net(vcc) === net(`${uno.id}:5V`) || net(vcc) === net(`${uno.id}:3V3`)) && net(g) === gnd;
    if (!powered) {
      problems.push({ kind: "unpowered", part: p.id });
      if (p.type === "bmp") bmps.push({ id: p.id, ok: false });
      continue;
    }
    if (p.type === "dht") {
      dhts.push({ id: p.id, pin: pinOnNet(net(sig[0]!)) });
      echoNets.add(net(sig[0]!));
    } else {
      const bus = net(sig[0]!) === net(`${uno!.id}:A4`) && net(sig[1]!) === net(`${uno!.id}:A5`);
      if (!bus) problems.push({ kind: "i2cWires", part: p.id });
      bmps.push({ id: p.id, ok: bus });
    }
  }

  const inputs = new Map<number, boolean>();
  const analog = new Map<number, number>();
  if (uno && live) for (let ch = 0; ch < 6; ch++) analog.set(ch, Math.max(0, Math.min(5, live.v(net(`${uno.id}:A${ch}`)))));
  if (uno && chip) {
    for (let pin = 0; pin < 20; pin++) {
      const mode = chip.mode(pin);
      if (mode !== "in" && mode !== "in-pullup") continue;
      const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
      const n = net(`${uno.id}:${name}`);
      if (echoNets.has(n) || quietPins.has(pin)) continue;
      inputs.set(pin, live ? live.v(n) > 2.5 : mode === "in-pullup");
    }
  }

  return { leds, inputs, analog, activeSensors, buzzers, piezos, motors, motorVolts, escs, quad, sonars: sonarPins, dhts, bmps, modules, buses, busPins, screens, problems, semis, i2cMods, meterReads, netOf, volts, currentOf, ohmsBetween };
}

/** SCRs and triacs that were triggered and still carry their holding current. */
const latched = new Set<string>();

// ─── Nodal analysis ─────────────────────────────────────────────────────────────

interface Driver {
  n: string;
  v: number;
  r: number;
}
interface Diode {
  id: string;
  a: string;
  k: string;
  vf: number;
  /** Its resistance while conducting (an LED's 8 Ω by default). */
  r?: number;
}

/** Typical forward voltage of a 5 mm LED by colour. */
function forwardVolts(color: string | undefined): number {
  const c = (color ?? "").toUpperCase();
  const extra = LED_EXTRA.find((l) => l.color.toUpperCase() === c);
  if (extra) return extra.vf;
  if (c === "#3A8DDE" || c === "#F4F4F4") return 3.0; // blue, white
  if (c === "#22D36F") return 2.1; // green
  if (c === "#FFC21A") return 2.0; // yellow
  return 1.9; // red
}

const LED_R = 8; // the LED's own resistance when it conducts

/**
 * Voltages of every net against `ref` (0 V), and the current through each LED.
 * Drivers are voltage sources with an internal resistance (a pin is about 25 Ω),
 * resistors are resistors, and an LED is a voltage drop plus a small resistance
 * while forward-biased, an open circuit otherwise (found by iterating).
 */
type Analysis = ReturnType<typeof analyse>;

/** Time-average of solutions: base + Σ duty × (solution with that pin HIGH − base). */
function averaged(base: Analysis, highs: { d: number; s: Analysis }[]): Analysis {
  const mix = (get: (a: Analysis) => number) => get(base) + highs.reduce((acc, h) => acc + h.d * (get(h.s) - get(base)), 0);
  const ids = (m: (a: Analysis) => Map<string, number>) => new Set([base, ...highs.map((h) => h.s)].flatMap((a) => [...m(a).keys()]));
  const mapMix = (m: (a: Analysis) => Map<string, number>) => new Map([...ids(m)].map((id) => [id, mix((a) => m(a).get(id) ?? 0)]));
  return { v: (n: string) => mix((a) => a.v(n)), ledAmps: mapMix((a) => a.ledAmps), bjtAmps: mapMix((a) => a.bjtAmps), bjtState: base.bjtState, fetAmps: mapMix((a) => a.fetAmps), fetK: base.fetK, swAmps: mapMix((a) => a.swAmps) };
}

// NPN transistor (2N2222-like): base–emitter is a diode (0.65 V, ~20 Ω); the
// collector current is β × the base current until the transistor saturates,
// where collector–emitter is a small 0.15 V drop. Found by iterating, like LEDs.
const BJT = { vbe: 0.65, rbe: 20, beta: 100, vsat: 0.15, rsat: 0.5 };
interface Bjt {
  id: string;
  b: string;
  c: string;
  e: string;
  /** 1 for NPN (the default), −1 for PNP: everything flows the other way. */
  pol?: 1 | -1;
  beta?: number;
  vbe?: number;
  vsat?: number;
}

/**
 * A voltage-controlled channel: MOSFETs, IGBTs and JFETs. Its gate takes no
 * current; how open the channel is (k, 0 to 1) follows the gate voltage, and
 * the channel is a resistor ron / k between drain and source (an IGBT also
 * loses `vce` and only conducts collector → emitter).
 */
export interface Fet {
  id: string;
  g: string;
  d: string;
  s: string;
  kind: "nmos" | "pmos" | "igbt" | "njfet" | "pjfet";
  vth: number;
  vfull: number;
  ron: number;
  vce?: number;
}

/** How open a channel is for a gate voltage (gate − source). */
export function channelOpen(f: Pick<Fet, "kind" | "vth" | "vfull">, vgs: number): number {
  switch (f.kind) {
    case "nmos": case "igbt": return vgs <= f.vth ? 0 : vgs >= f.vfull ? 1 : 0.05 + (0.95 * (vgs - f.vth)) / (f.vfull - f.vth);
    case "pmos": return -vgs <= f.vth ? 0 : -vgs >= f.vfull ? 1 : 0.05 + (0.95 * (-vgs - f.vth)) / (f.vfull - f.vth);
    // A JFET's vth is its pinch-off voltage (negative for N, positive for P).
    case "njfet": return vgs >= 0 ? 1 : vgs <= f.vth ? 0 : 1 - vgs / f.vth;
    case "pjfet": return vgs <= 0 ? 1 : vgs >= f.vth ? 0 : 1 - vgs / f.vth;
  }
}

/**
 * A switch something else turns on: the output side of an optocoupler, or the
 * main path of an SCR or triac. One-way switches also lose `drop` and only
 * conduct a → b; their `enable` is asked each round with the latest voltages.
 */
export interface Sw {
  id: string;
  a: string;
  b: string;
  ron: number;
  drop: number;
  oneWay: boolean;
  enable: (v: (n: string) => number, diodeAmps: (id: string) => number) => { on: boolean; ron?: number };
}

function analyse(ref: string, drivers: Driver[], res: { a: string; b: string; ohms: number }[], diodes: Diode[], inject?: { node: string; amps: number }, leak = 1e-9, sources: { p: string; n: string; v: number; r: number }[] = [], bjts: Bjt[] = [], fets: Fet[] = [], sws: Sw[] = []) {
  const nodes = new Set<string>();
  for (const t of bjts) nodes.add(t.b), nodes.add(t.c), nodes.add(t.e);
  for (const f of fets) nodes.add(f.g), nodes.add(f.d), nodes.add(f.s);
  for (const w of sws) nodes.add(w.a), nodes.add(w.b);
  const state = new Map<string, "off" | "active" | "sat">(bjts.map((t) => [t.id, "off"]));
  for (const s of sources) nodes.add(s.p), nodes.add(s.n);
  for (const d of drivers) nodes.add(d.n);
  for (const r of res) nodes.add(r.a), nodes.add(r.b);
  for (const d of diodes) nodes.add(d.a), nodes.add(d.k);
  if (inject) nodes.add(inject.node);
  nodes.delete(ref);
  const list = [...nodes];
  const idx = new Map(list.map((n, i) => [n, i]));
  const on = new Map(diodes.map((d) => [d.id, true]));
  const fetK = new Map(fets.map((f) => [f.id, 0]));
  // One-way switches: enabled (from outside) and forward (from the voltages).
  const swOn = new Map(sws.map((w) => [w.id, { en: false, fwd: true, ron: w.ron }]));
  let x: number[] = [];
  const vOf = (n: string) => (n === ref ? 0 : (x[idx.get(n) ?? -1] ?? 0));
  const dAmps = (d: Diode) => (on.get(d.id) && d.a !== d.k ? Math.max(0, (vOf(d.a) - vOf(d.k) - d.vf) / (d.r ?? LED_R)) : 0);
  const diodeById = new Map(diodes.map((d) => [d.id, d]));
  const diodeAmps = (id: string) => { const d = diodeById.get(id); return d ? dAmps(d) : 0; };
  const p = (t: Bjt) => ({ pol: t.pol ?? 1, beta: t.beta ?? BJT.beta, vbe: t.vbe ?? BJT.vbe, vsat: t.vsat ?? BJT.vsat });
  // The base–emitter diode runs A → K; collector current leaves X into Y.
  const ends = (t: Bjt) => ((t.pol ?? 1) === 1 ? { A: t.b, K: t.e, X: t.c, Y: t.e } : { A: t.e, K: t.b, X: t.e, Y: t.c });
  const rounds = fets.length || sws.length ? 40 : 12;
  for (let round = 0; round < rounds; round++) {
    const N = list.length;
    const G = Array.from({ length: N }, () => new Float64Array(N));
    const I = new Float64Array(N);
    const stamp = (a: string, b: string, g: number) => {
      const ia = idx.get(a), ib = idx.get(b);
      if (ia !== undefined) G[ia][ia] += g;
      if (ib !== undefined) G[ib][ib] += g;
      if (ia !== undefined && ib !== undefined) {
        G[ia][ib] -= g;
        G[ib][ia] -= g;
      }
    };
    // A conductance with a built-in voltage drop: current = g·(Va − Vb − drop).
    const stampDrop = (a: string, b: string, g: number, drop: number) => {
      stamp(a, b, g);
      const ia = idx.get(a), ib = idx.get(b);
      if (ia !== undefined) I[ia] += drop * g;
      if (ib !== undefined) I[ib] -= drop * g;
    };
    for (let i = 0; i < N; i++) G[i][i] += leak; // nothing floats forever
    for (const d of drivers) {
      const i = idx.get(d.n);
      if (i === undefined) continue; // the driver is on the reference net itself
      G[i][i] += 1 / d.r;
      I[i] += d.v / d.r;
    }
    for (const r of res) stamp(r.a, r.b, 1 / Math.max(r.ohms, 0.001));
    // A battery as a Norton source: its inner resistance between the terminals,
    // and a current V/r pushed from − to +.
    for (const s of sources) {
      stamp(s.p, s.n, 1 / s.r);
      const ip = idx.get(s.p), iN = idx.get(s.n);
      if (ip !== undefined) I[ip] += s.v / s.r;
      if (iN !== undefined) I[iN] -= s.v / s.r;
    }
    for (const d of diodes) {
      if (!on.get(d.id) || d.a === d.k) continue;
      stampDrop(d.a, d.k, 1 / (d.r ?? LED_R), d.vf);
    }
    for (const t of bjts) {
      const st = state.get(t.id)!;
      if (st === "off") continue;
      const q = p(t), e = ends(t);
      const g = 1 / BJT.rbe;
      stampDrop(e.A, e.K, g, q.vbe);
      if (st === "sat") stampDrop(e.X, e.Y, 1 / BJT.rsat, q.vsat);
      else {
        // Collector current = gm·(V_A − V_K − vbe), leaving X and arriving at Y.
        const gm = q.beta * g;
        const ix = idx.get(e.X), iy = idx.get(e.Y), ia = idx.get(e.A), ik = idx.get(e.K);
        for (const [row, sign] of [[ix, 1], [iy, -1]] as const) {
          if (row === undefined) continue;
          if (ia !== undefined) G[row][ia] += sign * gm;
          if (ik !== undefined) G[row][ik] -= sign * gm;
          I[row] += sign * gm * q.vbe;
        }
      }
    }
    for (const f of fets) {
      const k = fetK.get(f.id)!;
      if (k <= 0.005) continue;
      if (f.kind === "igbt") stampDrop(f.d, f.s, k / f.ron, f.vce ?? 1.8);
      else stamp(f.d, f.s, k / f.ron);
    }
    for (const w of sws) {
      const st = swOn.get(w.id)!;
      if (!st.en || (w.oneWay && !st.fwd)) continue;
      if (w.oneWay) stampDrop(w.a, w.b, 1 / st.ron, w.drop);
      else stamp(w.a, w.b, 1 / st.ron);
    }
    if (inject) {
      const i = idx.get(inject.node);
      if (i !== undefined) I[i] += inject.amps;
    }
    x = gauss(G, I);
    let changed = false;
    for (const t of bjts) {
      const st = state.get(t.id)!;
      const q = p(t), e = ends(t);
      const vbeNow = vOf(e.A) - vOf(e.K);
      const ibase = (vbeNow - q.vbe) / BJT.rbe;
      const vce = vOf(e.X) - vOf(e.Y);
      let next = st;
      if (st === "off") next = vbeNow > q.vbe + 1e-6 ? "active" : "off";
      else if (ibase < 0) next = "off";
      else if (st === "active" && vce < q.vsat) next = "sat";
      else if (st === "sat" && (vce - q.vsat) / BJT.rsat > q.beta * ibase) next = "active";
      if (next !== st) state.set(t.id, next), (changed = true);
    }
    for (const d of diodes) {
      const drop = vOf(d.a) - vOf(d.k);
      const isOn = on.get(d.id)!;
      const amps = (drop - d.vf) / (d.r ?? LED_R);
      if (isOn && amps < 0) on.set(d.id, false), (changed = true);
      else if (!isOn && drop > d.vf + 1e-6) on.set(d.id, true), (changed = true);
    }
    for (const f of fets) {
      const k = channelOpen(f, vOf(f.g) - vOf(f.s));
      const old = fetK.get(f.id)!;
      if (Math.abs(k - old) > 0.01) {
        // Move part of the way, so a channel that feeds its own gate settles.
        fetK.set(f.id, round > 20 ? old + (k - old) * 0.5 : k);
        changed = true;
      }
    }
    for (const w of sws) {
      const st = swOn.get(w.id)!;
      const e = w.enable(vOf, diodeAmps);
      const fwdAmps = (vOf(w.a) - vOf(w.b) - w.drop) / st.ron;
      const fwd = !w.oneWay || (st.fwd ? fwdAmps >= 0 : vOf(w.a) - vOf(w.b) > w.drop + 1e-6);
      const ron = e.ron ?? w.ron;
      if (e.on !== st.en || fwd !== st.fwd || Math.abs(ron - st.ron) / st.ron > 0.05) {
        swOn.set(w.id, { en: e.on, fwd, ron });
        changed = true;
      }
    }
    if (!changed) break;
  }
  const ledAmps = new Map<string, number>();
  for (const d of diodes) ledAmps.set(d.id, dAmps(d));
  const bjtAmps = new Map<string, number>();
  for (const t of bjts) {
    const st = state.get(t.id), q = p(t), e = ends(t);
    const ibase = Math.max(0, (vOf(e.A) - vOf(e.K) - q.vbe) / BJT.rbe);
    bjtAmps.set(t.id, st === "sat" ? Math.max(0, (vOf(e.X) - vOf(e.Y) - q.vsat) / BJT.rsat) : st === "active" ? q.beta * ibase : 0);
  }
  const fetAmps = new Map<string, number>();
  for (const f of fets) {
    const k = fetK.get(f.id)!;
    const vds = vOf(f.d) - vOf(f.s);
    fetAmps.set(f.id, k <= 0.005 ? 0 : f.kind === "igbt" ? Math.max(0, (vds - (f.vce ?? 1.8)) * k / f.ron) : (vds * k) / f.ron);
  }
  const swAmps = new Map<string, number>();
  for (const w of sws) {
    const st = swOn.get(w.id)!;
    const on2 = st.en && (!w.oneWay || st.fwd);
    swAmps.set(w.id, on2 ? (vOf(w.a) - vOf(w.b) - (w.oneWay ? w.drop : 0)) / st.ron : 0);
  }
  return { v: vOf, ledAmps, bjtAmps, bjtState: state, fetAmps, fetK, swAmps };
}

/** Solve G·x = I (Gaussian elimination with partial pivoting). */
function gauss(G: Float64Array[], I: Float64Array): number[] {
  const n = I.length;
  const a = G.map((row, i) => [...row, I[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const piv = a[c][c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / piv;
      if (f) for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = a[r][n];
    for (let k = r + 1; k < n; k++) sum -= a[r][k] * x[k];
    x[r] = sum / (a[r][r] || 1e-12);
  }
  return x;
}

export { DIGITAL };
export { analyse as __analyse };
