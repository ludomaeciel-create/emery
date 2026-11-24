// The schematic: the circuit on the bench drawn the way electronics books draw
// it. The Arduino on the left with the pins in use, each part as a symbol on the
// right, and one coloured line (a "net") for each group of joined pins.

import { moduleDef } from "./modules";
import { insertion, type Circuit, type PinRef } from "./model";
import { solve } from "./netlist";

export interface SchText {
  /** Name of a part or link, numbered when there are several ("Red LED", "Resistor 220 Ω #2"). */
  name: (id: string) => string;
  arduino: string;
  nc: string;
}

export interface Net {
  name: string;
  color: string;
  /** "Arduino D13", "Red LED +"… */
  members: string[];
}

export interface Schematic {
  svg: string;
  nets: Net[];
  width: number;
  height: number;
}

interface Pin {
  label: string;
  ref: PinRef | null;
  y: number;
  x: number;
  /** Which way the stub leaves the box. */
  side: "left" | "right";
  member: string;
}

const ROW = 28;
const PALETTE = ["#2F7FD8", "#2E9E6B", "#8E44AD", "#D35400", "#16A085", "#C0392B", "#7F8C8D", "#B7950B", "#1F618D", "#AF7AC5"];
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ARDUINO_ORDER = (p: string) => (p === "5V" ? 0 : p === "3V3" ? 1 : p.startsWith("D") ? 10 + Number(p.slice(1)) : p.startsWith("A") ? 40 + Number(p.slice(1)) : 90);

export function drawSchematic(c: Circuit, t: SchText): Schematic | null {
  const parts = c.parts.filter((p) => p.type !== "breadboard" && p.type !== "block" && p.type !== "kit");
  const resistors = c.links.filter((l) => l.type === "resistor");
  if (!parts.length && !resistors.length) return null;
  const s = solve(c, null, new Set());
  const uno = c.parts.find((p) => p.type === "uno");

  // ─── The Arduino block: pins that something is wired to, plus GND ─────────
  const pins: Pin[] = [];
  const x0 = 40, top = 70, boxW = 150;
  let unoBottom = top;
  if (uno) {
    const used = new Set<string>();
    for (const l of c.links) for (const e of [l.a, l.b]) if (e.part === uno.id) used.add(/^GND/.test(e.pin) ? "GND" : e.pin);
    const list = [...used].sort((a, b) => ARDUINO_ORDER(a) - ARDUINO_ORDER(b));
    list.forEach((p, i) => pins.push({ label: p, ref: { part: uno.id, pin: p }, x: x0 + boxW, y: top + 40 + i * ROW, side: "right", member: `${t.arduino} ${p}` }));
    unoBottom = top + 40 + Math.max(list.length, 1) * ROW;
  }

  // ─── The other parts, stacked on the right ───────────────────────────────
  type Block = { id: string; kind: string; top: number; h: number; pins: Pin[]; color?: string; extra?: string };
  const blocks: Block[] = [];
  const legsOf = (type: string): [string, string][] => {
    if (type === "led") return [["A", "+"], ["K", "−"]];
    if (type === "button") return [["1a", "1"], ["2a", "2"]];
    if (type === "buzzer") return [["P", "+"], ["N", "−"]];
    if (type === "sonar") return [["VCC", "VCC"], ["TRIG", "TRIG"], ["ECHO", "ECHO"], ["GND", "GND"]];
    if (type === "dht") return [["VCC", "VCC"], ["DATA", "DATA"], ["GND", "GND"]];
    if (type === "bmp") return [["VCC", "VCC"], ["GND", "GND"], ["SCL", "SCL"], ["SDA", "SDA"]];
    if (type === "npn") return [["B", "B"], ["C", "C"], ["E", "E"]];
    if (type === "rgb") return [["R", "R"], ["G", "G"], ["B", "B"], ["K", "−"]];
    if (type === "pot") return [["1", "1"], ["W", "W"], ["2", "2"]];
    return [["VCC", "VCC"], ["GND", "GND"], ["OUT", "OUT"]];
  };
  for (const p of parts) {
    if (p.type === "uno") continue;
    if (p.type === "lcd") {
      blocks.push({ id: p.id, kind: "lcd", top: 0, h: 0, pins: ["GND", "VCC", "SDA", "SCL"].map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` })) });
      continue;
    }
    if (p.type === "f450" || p.type === "fc" || p.type === "rx") {
      const pins = p.type === "f450" ? ["BAT+", "BAT-", "5V", "GND", "FR", "FL", "RL", "RR"] : p.type === "fc" ? ["5V", "GND", "RC", "M1", "M2", "M3", "M4"] : ["5V", "GND", "SIG"];
      blocks.push({ id: p.id, kind: p.type, top: 0, h: 0, pins: pins.map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` })) });
      continue;
    }
    if (p.type === "esc" || p.type === "bldc") {
      const pins = p.type === "esc" ? ["BAT+", "BAT-", "SGND", "S5V", "SIG", "A", "B", "C"] : ["A", "B", "C"];
      blocks.push({ id: p.id, kind: p.type, top: 0, h: 0, pins: pins.map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` })) });
      continue;
    }
    if (p.type === "driver") {
      blocks.push({ id: p.id, kind: "driver", top: 0, h: 0, pins: ["VS", "GND", "ENA", "IN1", "IN2", "IN3", "IN4", "ENB", "OUT1", "OUT2", "OUT3", "OUT4"].map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` })) });
      continue;
    }
    if (p.type === "motor" || p.type === "gear") {
      blocks.push({ id: p.id, kind: "motor", top: 0, h: 0, pins: [["+", "+"], ["-", "−"]].map(([pin, lbl]) => ({ label: lbl, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${lbl}` })) });
      continue;
    }
    if (p.type === "servo") {
      blocks.push({ id: p.id, kind: "servo", top: 0, h: 0, pins: ["GND", "V+", "SIG"].map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` })) });
      continue;
    }
    if (p.type === "turret") {
      blocks.push({ id: p.id, kind: "turret", top: 0, h: 0, pins: [["S5V", "SERVO +"], ["SGND", "SERVO −"], ["SIG", "SIG"], ["VCC", "VCC"], ["TRIG", "TRIG"], ["ECHO", "ECHO"], ["GND", "GND"]].map(([pin, lbl]) => ({ label: lbl, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${lbl}` })) });
      continue;
    }
    if (p.type === "mod") {
      // A kit module: its header pins (through the breadboard) and any screw terminals.
      const def = moduleDef(p.kind);
      if (!def) continue;
      const ins = insertion(c, p);
      const header = def.pins.map((pin) => ({ label: pin, ref: def.wired ? { part: p.id, pin } : ins ? ins[pin] : null, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` }));
      const terms = Object.keys(def.terms ?? {}).map((pin) => ({ label: pin, ref: { part: p.id, pin }, x: 0, y: 0, side: "left" as const, member: `${t.name(p.id)} ${pin}` }));
      blocks.push({ id: p.id, kind: "mod", extra: (def.search.split(" ")[0] ?? def.kind).slice(0, 8), top: 0, h: 0, pins: [...header, ...terms] });
      continue;
    }
    if (p.type === "battery") {
      blocks.push({ id: p.id, kind: "battery", top: 0, h: 0, extra: `${p.volts ?? 9} V`, pins: [
        { label: "+", ref: { part: p.id, pin: "+" }, x: 0, y: 0, side: "left", member: `${t.name(p.id)} +` },
        { label: "−", ref: { part: p.id, pin: "-" }, x: 0, y: 0, side: "left", member: `${t.name(p.id)} −` },
      ] });
      continue;
    }
    const ins = insertion(c, p);
    const legs = legsOf(p.type);
    blocks.push({
      id: p.id, kind: p.type, top: 0, h: 0, color: p.color,
      pins: legs.map(([leg, lbl]) => ({ label: lbl, ref: ins ? ins[leg] : null, x: 0, y: 0, side: "left", member: `${t.name(p.id)} ${lbl}` })),
    });
  }
  for (const l of resistors)
    blocks.push({ id: l.id, kind: "resistor", top: 0, h: 0, extra: `${l.ohms ?? 220} Ω`, pins: [
      { label: "1", ref: l.a, x: 0, y: 0, side: "left", member: `${t.name(l.id)} (1)` },
      { label: "2", ref: l.b, x: 0, y: 0, side: "left", member: `${t.name(l.id)} (2)` },
    ] });

  // ─── Nets ────────────────────────────────────────────────────────────────
  const allPins = () => [...pins, ...blocks.flatMap((b) => b.pins)];
  const netKey = (pin: Pin) => (pin.ref ? s.netOf(pin.ref) : null);
  const netName = (key: string, members: Pin[]) => {
    const ard = members.filter((m) => m.side === "right").map((m) => m.label);
    if (ard.includes("GND") || members.some((m) => m.ref?.pin === "-" && m.side === "left" && m.label === "−" && !uno)) return "GND";
    if (ard.includes("5V")) return "5V";
    if (ard.includes("3V3")) return "3V3";
    return ard[0] ?? key;
  };
  // Layout first (block positions), then buses.
  const busX0 = (uno ? x0 + boxW : 0) + 60;
  const groups = new Map<string, Pin[]>();
  const place = () => {
    groups.clear();
    for (const p of allPins()) {
      const k = netKey(p);
      if (k) groups.set(k, [...(groups.get(k) ?? []), p]);
    }
  };
  place();
  const shared = [...groups.entries()].filter(([, m]) => m.length >= 2);
  const compX = busX0 + shared.length * 20 + 50;
  let y = top;
  for (const b of blocks) {
    b.top = y;
    b.h = Math.max(b.pins.length, 2) * ROW + 24;
    b.pins.forEach((p, j) => {
      p.x = compX;
      p.y = y + 24 + (j + 0.5) * ROW + (b.pins.length === 2 ? 0 : 0);
    });
    y += b.h + 46;
  }
  // Order buses so lines cross as little as possible: by the middle of their pins.
  const nets = shared
    .map(([k, m]) => ({ k, m, mid: m.reduce((a, p) => a + p.y, 0) / m.length, name: netName(k, m) }))
    .sort((a, b) => (a.name === "GND" ? 1 : b.name === "GND" ? -1 : a.name === "5V" ? -1 : b.name === "5V" ? 1 : a.mid - b.mid));
  let named = 0;
  const out: Net[] = [];
  const colorOf = (name: string, i: number) => (name === "GND" ? "#1B1F24" : name === "5V" ? "#D62F3A" : name === "3V3" ? "#E67E22" : PALETTE[i % PALETTE.length]);

  const W = compX + 200 + 40;
  const H = Math.max(unoBottom + 40, y + 10, 220);
  const g: string[] = [];
  g.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif">`);
  g.push(`<style>.t{font-size:12px;fill:#222}.b{font-weight:700;font-size:13.5px;fill:#111}.s{font-size:10.5px;fill:#777}</style>`);
  g.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);

  // Buses and the stubs into them.
  nets.forEach((n, i) => {
    const bx = busX0 + i * 20;
    const name = /^(GND|5V|3V3|D\d+|A\d+)$/.test(n.name) ? n.name : `N${++named}`;
    const color = colorOf(name, i);
    const ys = n.m.map((p) => p.y);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    g.push(`<line x1="${bx}" y1="${y0}" x2="${bx}" y2="${y1}" stroke="${color}" stroke-width="2"/>`);
    for (const p of n.m) {
      const sx = p.side === "right" ? p.x + 18 : p.x - 18;
      g.push(`<line x1="${sx}" y1="${p.y}" x2="${bx}" y2="${p.y}" stroke="${color}" stroke-width="2"/>`);
      if (n.m.length > 2 || (p.y !== y0 && p.y !== y1)) g.push(`<circle cx="${bx}" cy="${p.y}" r="3.6" fill="${color}"/>`);
    }
    g.push(`<text x="${bx}" y="${y0 - 8}" font-size="10.5" font-weight="700" fill="${color}" text-anchor="middle">${esc(name)}</text>`);
    if (name === "GND") g.push(`<g stroke="${color}" stroke-width="2"><line x1="${bx}" y1="${y1}" x2="${bx}" y2="${y1 + 14}"/><line x1="${bx - 9}" y1="${y1 + 14}" x2="${bx + 9}" y2="${y1 + 14}"/><line x1="${bx - 6}" y1="${y1 + 18}" x2="${bx + 6}" y2="${y1 + 18}"/><line x1="${bx - 3}" y1="${y1 + 22}" x2="${bx + 3}" y2="${y1 + 22}"/></g>`);
    out.push({ name, color, members: n.m.map((p) => p.member) });
  });
  const inNet = new Set(nets.flatMap((n) => n.m));

  // The Arduino block.
  if (uno) {
    g.push(`<rect x="${x0}" y="${top}" width="${boxW}" height="${unoBottom - top}" rx="6" fill="#E8F4F5" stroke="#0B7E8A" stroke-width="2"/>`);
    g.push(`<text class="b" x="${x0 + boxW / 2}" y="${top - 10}" text-anchor="middle">${esc(t.name(uno.id))}</text>`);
    g.push(`<text class="s" x="${x0 + 12}" y="${top + 20}">ATmega328P</text>`);
  }

  // Part blocks with their symbols.
  for (const b of blocks) {
    const bx = compX, bw = 170;
    g.push(`<rect x="${bx}" y="${b.top}" width="${bw}" height="${b.h}" rx="6" fill="#FFFBF2" stroke="#333" stroke-width="1.8"/>`);
    g.push(`<text class="b" x="${bx + bw / 2}" y="${b.top - 9}" text-anchor="middle">${esc(t.name(b.id))}</text>`);
    const cx = bx + bw - (b.kind === "resistor" ? 66 : 48), cy = b.top + b.h / 2 + 6;
    if (b.kind === "led") {
      const col = b.color ?? "#FF3B4E";
      g.push(`<g stroke="#222" stroke-width="1.8" fill="none"><line x1="${cx}" y1="${cy - 26}" x2="${cx}" y2="${cy - 9}"/><path d="M${cx - 10} ${cy - 9}h20l-10 16z" fill="${col}"/><line x1="${cx - 10}" y1="${cy + 7}" x2="${cx + 10}" y2="${cy + 7}"/><line x1="${cx}" y1="${cy + 7}" x2="${cx}" y2="${cy + 24}"/><path d="M${cx + 13} ${cy - 4}l9-7m-4 0h4v4M${cx + 15} ${cy + 3}l9-7m-4 0h4v4"/></g>`);
    } else if (b.kind === "resistor") {
      g.push(`<path d="M${cx} ${cy - 28}v8l8 4-16 6 16 6-16 6 16 6-8 4v8" stroke="#222" stroke-width="1.8" fill="none"/><text class="t" x="${cx + 16}" y="${cy + 4}">${esc(b.extra ?? "")}</text>`);
    } else if (b.kind === "button") {
      g.push(`<g stroke="#222" stroke-width="1.8" fill="none"><line x1="${cx}" y1="${cy - 26}" x2="${cx}" y2="${cy - 10}"/><line x1="${cx}" y1="${cy + 10}" x2="${cx}" y2="${cy + 26}"/><circle cx="${cx}" cy="${cy - 10}" r="2.5" fill="#222"/><circle cx="${cx}" cy="${cy + 10}" r="2.5" fill="#222"/><line x1="${cx - 8}" y1="${cy - 12}" x2="${cx - 8}" y2="${cy + 12}"/><line x1="${cx - 8}" y1="${cy}" x2="${cx - 18}" y2="${cy}"/></g>`);
    } else if (b.kind === "lcd") {
      g.push(`<rect x="${cx - 40}" y="${cy - 16}" width="70" height="28" rx="3" fill="#2456D6" stroke="#222" stroke-width="1.6"/><text x="${cx - 5}" y="${cy + 3}" font-size="10" font-family="Consolas, monospace" fill="#EAF2FF" text-anchor="middle">16×2 · 0x27</text>`);
    } else if (b.kind === "motor") {
      g.push(`<circle cx="${cx}" cy="${cy}" r="18" fill="#FFF" stroke="#222" stroke-width="1.8"/><text x="${cx}" y="${cy + 6}" font-size="17" font-weight="700" fill="#222" text-anchor="middle">M</text>`);
    } else if (b.kind === "npn") {
      g.push(`<g stroke="#222" stroke-width="1.8" fill="none"><circle cx="${cx}" cy="${cy}" r="17"/><line x1="${cx - 16}" y1="${cy}" x2="${cx - 6}" y2="${cy}"/><line x1="${cx - 6}" y1="${cy - 10}" x2="${cx - 6}" y2="${cy + 10}" stroke-width="3"/><line x1="${cx - 6}" y1="${cy - 4}" x2="${cx + 8}" y2="${cy - 14}"/><line x1="${cx - 6}" y1="${cy + 4}" x2="${cx + 8}" y2="${cy + 14}"/><path d="M${cx + 2} ${cy + 13}l6 1-2-6" fill="#222"/></g><text class="s" x="${cx + 20}" y="${cy - 10}">C</text><text class="s" x="${cx + 20}" y="${cy + 18}">E</text>`);
    } else if (b.kind === "servo") {
      g.push(`<circle cx="${cx}" cy="${cy}" r="18" fill="#EAF1FB" stroke="#2F6FB5" stroke-width="1.8"/><text x="${cx}" y="${cy + 6}" font-size="17" font-weight="700" fill="#1F3D66" text-anchor="middle">M</text><text class="s" x="${cx}" y="${cy + 32}" text-anchor="middle">servo</text>`);
    } else if (b.kind === "f450" || b.kind === "fc" || b.kind === "rx") {
      const tag = b.kind === "f450" ? "QUAD" : b.kind === "fc" ? "FC" : "RX";
      g.push(`<rect x="${cx - 26}" y="${cy - 14}" width="52" height="28" rx="4" fill="#EEF2F6" stroke="#4A5868" stroke-width="1.6"/><text x="${cx}" y="${cy + 5}" font-size="13" font-weight="700" fill="#2B3540" text-anchor="middle">${tag}</text>`);
    } else if (b.kind === "esc") {
      g.push(`<rect x="${cx - 26}" y="${cy - 14}" width="52" height="28" rx="4" fill="#E8F0FC" stroke="#2E6FD1" stroke-width="1.6"/><text x="${cx}" y="${cy + 5}" font-size="13" font-weight="700" fill="#1D4F99" text-anchor="middle">ESC</text>`);
    } else if (b.kind === "bldc") {
      g.push(`<circle cx="${cx}" cy="${cy}" r="18" fill="#EAF1FB" stroke="#2F6FB5" stroke-width="1.8"/><text x="${cx}" y="${cy + 5}" font-size="14" font-weight="700" fill="#1F3D66" text-anchor="middle">M3~</text>`);
    } else if (b.kind === "driver") {
      g.push(`<rect x="${cx - 30}" y="${cy - 16}" width="60" height="32" rx="4" fill="#FBEAEA" stroke="#B3262E" stroke-width="1.6"/><text x="${cx}" y="${cy + 5}" font-size="13" font-weight="700" fill="#7A1A20" text-anchor="middle">L298N</text>`);
    } else if (b.kind === "turret") {
      g.push(`<circle cx="${cx}" cy="${cy - 22}" r="16" fill="#EAF1FB" stroke="#2F6FB5" stroke-width="1.8"/><text x="${cx}" y="${cy - 16}" font-size="15" font-weight="700" fill="#1F3D66" text-anchor="middle">M</text><rect x="${cx - 26}" y="${cy + 6}" width="52" height="26" rx="4" fill="#EAF1FB" stroke="#2F6FB5" stroke-width="1.6"/><text x="${cx}" y="${cy + 24}" font-size="12" font-weight="700" fill="#1F3D66" text-anchor="middle">SR04</text>`);
    } else if (b.kind === "battery") {
      g.push(`<g stroke="#222" stroke-width="2"><line x1="${cx - 12}" y1="${cy - 10}" x2="${cx + 12}" y2="${cy - 10}"/><line x1="${cx - 6}" y1="${cy - 3}" x2="${cx + 6}" y2="${cy - 3}" stroke-width="3.5"/><line x1="${cx - 12}" y1="${cy + 4}" x2="${cx + 12}" y2="${cy + 4}"/><line x1="${cx - 6}" y1="${cy + 11}" x2="${cx + 6}" y2="${cy + 11}" stroke-width="3.5"/><line x1="${cx}" y1="${cy - 26}" x2="${cx}" y2="${cy - 10}"/><line x1="${cx}" y1="${cy + 11}" x2="${cx}" y2="${cy + 26}"/></g><text class="t" x="${cx + 16}" y="${cy + 4}">${esc(b.extra ?? "")}</text>`);
    } else if (b.kind === "rgb") {
      for (const [i, col] of ["#FF3B4E", "#22D36F", "#3A8DDE"].entries()) {
        const x = cx - 26 + i * 22;
        g.push(`<g stroke="#222" stroke-width="1.6" fill="none"><path d="M${x - 7} ${cy - 10}h14l-7 12z" fill="${col}"/><line x1="${x - 7}" y1="${cy + 2}" x2="${x + 7}" y2="${cy + 2}"/><line x1="${x}" y1="${cy + 2}" x2="${x}" y2="${cy + 14}"/></g>`);
      }
      g.push(`<line x1="${cx - 26}" y1="${cy + 14}" x2="${cx + 18}" y2="${cy + 14}" stroke="#222" stroke-width="1.6"/>`);
    } else if (b.kind === "buzzer") {
      g.push(`<g stroke="#222" stroke-width="1.8" fill="none"><path d="M${cx - 10} ${cy - 10}h8v20h-8z"/><path d="M${cx - 2} ${cy - 10}l12 -10v40l-12 -10" fill="#EEE"/><path d="M${cx + 15} ${cy - 6}q5 6 0 12M${cx + 19} ${cy - 10}q8 10 0 20"/></g>`);
    } else if (b.kind === "pot") {
      g.push(`<path d="M${cx} ${cy - 36}v8l8 4-16 6 16 6-16 6 16 6-16 6 16 6-8 4v8" stroke="#222" stroke-width="1.8" fill="none"/><path d="M${cx - 30} ${cy + 2}h20m-6 -5l6 5-6 5" stroke="#222" stroke-width="1.8" fill="none"/><text class="t" x="${cx + 14}" y="${cy + 4}">10 kΩ</text>`);
    } else if (b.kind === "mod") {
      g.push(`<rect x="${cx - 30}" y="${cy - 18}" width="60" height="30" rx="4" fill="#EEF7EC" stroke="#2E8B57" stroke-width="1.6"/><text x="${cx}" y="${cy + 2}" font-size="11" font-weight="700" fill="#1E5A39" text-anchor="middle">${esc(b.extra ?? "MOD")}</text>`);
    } else {
      const tag = b.kind === "ldr" ? "LDR" : b.kind === "pir" ? "PIR" : b.kind === "tmp" ? "TMP36" : b.kind === "sonar" ? "SR04" : b.kind === "dht" ? "DHT22" : b.kind === "bmp" ? "BMP280" : "MIC";
      g.push(`<rect x="${cx - 26}" y="${cy - 18}" width="52" height="30" rx="4" fill="#EAF1FB" stroke="#2F6FB5" stroke-width="1.6"/><text x="${cx}" y="${cy + 2}" font-size="12" font-weight="700" fill="#1F3D66" text-anchor="middle">${tag}</text>`);
    }
  }
  // Pins: stub + label, "nc" when joined to nothing.
  for (const p of allPins()) {
    const right = p.side === "right";
    const sx = right ? p.x + 18 : p.x - 18;
    g.push(`<line x1="${p.x}" y1="${p.y}" x2="${sx}" y2="${p.y}" stroke="#333" stroke-width="1.6"/>`);
    g.push(`<text class="t" x="${right ? p.x - 7 : p.x + 7}" y="${p.y + 4}" text-anchor="${right ? "end" : "start"}">${esc(p.label)}</text>`);
    if (!inNet.has(p)) g.push(`<text class="s" x="${right ? sx + 4 : sx - 4}" y="${p.y + 4}" text-anchor="${right ? "start" : "end"}">${esc(t.nc)}</text>`);
  }

  g.push(`</svg>`);
  return { svg: g.join(""), nets: out, width: W, height: H };
}

/** The wiring list as CSV (opens in Excel or Google Sheets). */
export function netsCsv(nets: Net[]): string {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return ["net,connects", ...nets.map((n) => `${q(n.name)},${q(n.members.join("; "))}`)].join("\r\n");
}
