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
import { insertion } from "./model";

export interface PinSide {
  /** Arduino pin number (0–19) → is it an output, and is it HIGH? */
  mode(pin: number): "out-high" | "out-low" | "in" | "in-pullup";
}

export interface LedResult {
  id: string;
  /** 0 = off, 1 = normal; above 1 = too much current. */
  level: number;
  mA: number;
  problem: null | "unplugged" | "noPath" | "backwards" | "noResistor";
}

export interface Problem {
  kind: "short" | "noResistor" | "backwards" | "unplugged" | "pinShort";
  part: string;
  /** Pin name for pin problems. */
  pin?: string;
}

export interface Solved {
  leds: Map<string, LedResult>;
  /** Input pin levels to feed back to the chip. */
  inputs: Map<number, boolean>;
  problems: Problem[];
  netOf: (ref: PinRef) => string;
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
function nodeKey(c: Circuit, ref: PinRef): string {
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

export function solve(c: Circuit, chip: PinSide | null, pressed: Set<string>): Solved {
  const u = new Union();
  const uno = c.parts.find((p) => p.type === "uno");
  const ins = new Map(c.parts.map((p) => [p.id, insertion(c, p)] as const));

  // A plugged-in leg is the hole it sits in.
  const legNode = (part: string, leg: string): string | null => {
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
  const net = (key: string) => u.find(key);
  const netOf = (ref: PinRef) => net(nodeKey(c, ref));

  // Sources and ground.
  const gnd = uno ? net(`${uno.id}:GND`) : null;
  const sources = new Map<string, number>(); // net → volts
  const potential = new Set<string>(); // nets that could ever be a source (for static checks)
  if (uno) {
    sources.set(net(`${uno.id}:5V`), 5);
    sources.set(net(`${uno.id}:3V3`), 3.3);
    potential.add(net(`${uno.id}:5V`));
    potential.add(net(`${uno.id}:3V3`));
    for (let pin = 0; pin < 20; pin++) {
      const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
      const n = net(`${uno.id}:${name}`);
      potential.add(n);
      if (chip?.mode(pin) === "out-high") sources.set(n, 5);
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
  for (const p of c.parts) {
    if (p.type !== "led") continue;
    const a = legNode(p.id, "A"), k = legNode(p.id, "K");
    if (!a || !k) {
      leds.set(p.id, { id: p.id, level: 0, mA: 0, problem: "unplugged" });
      problems.push({ kind: "unplugged", part: p.id });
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
      problems.push({ kind: "noResistor", part: p.id });
    } else if (rStatic === null || rGnd === null) {
      const back = reach(kn, (n) => potential.has(n)) !== null && reach(an, isGnd) !== null;
      if (back) {
        problem = "backwards";
        problems.push({ kind: "backwards", part: p.id });
      } else problem = "noPath";
    }
    // Live: is it lit right now?
    let best = 0;
    for (const [srcNet, volts] of sources) {
      const r1 = reach(an, (n) => n === srcNet);
      if (r1 === null || rGnd === null || an === kn) continue;
      const total = r1 + rGnd;
      const mA = ((volts - 2) / Math.max(total, 25)) * 1000;
      best = Math.max(best, mA);
    }
    leds.set(p.id, { id: p.id, level: best <= 0 ? 0 : best / 14, mA: Math.round(best * 10) / 10, problem });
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
  const inputs = new Map<number, boolean>();
  if (uno && chip) {
    for (let pin = 0; pin < 20; pin++) {
      const mode = chip.mode(pin);
      if (mode !== "in" && mode !== "in-pullup") continue;
      const name = pin < 14 ? `D${pin}` : `A${pin - 14}`;
      const n = net(`${uno.id}:${name}`);
      if (n === gnd) inputs.set(pin, false);
      else if (sources.has(n)) inputs.set(pin, true);
      else inputs.set(pin, mode === "in-pullup");
    }
  }

  return { leds, inputs, problems, netOf };
}

export { DIGITAL };
