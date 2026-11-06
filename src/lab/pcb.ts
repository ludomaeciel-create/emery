// "Make it permanent": the breadboard circuit drawn as a perfboard plan to
// solder, plus a plain wiring list. Same holes as the breadboard, so a student
// can move each part across hole by hole.

import { breadboardHoles, insertion, type Circuit, type PinRef } from "./model";
import { solve } from "./netlist";

export interface PlanText {
  part: (id: string) => string;
  leg: (type: string, leg: string) => string;
  line: (n: number) => string;
  trace: string;
  jumper: string;
  toArduino: string;
}

export interface Plan {
  svg: string;
  /** Wiring list: each line joins these things. */
  lines: string[][];
  width: number;
  height: number;
}

const S = 10; // px per mm
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The group of joined holes a breadboard hole belongs to. */
function group(pin: string): string | null {
  const m = /^([a-j])(\d+)$/.exec(pin);
  if (m) return `col${m[2]}${"abcde".includes(m[1]) ? "top" : "bot"}`;
  const r = /^(tp|tn|bp|bn)\d+$/.exec(pin);
  return r ? `rail-${r[1]}` : null;
}

export function perfboardPlan(c: Circuit, t: PlanText): Plan | null {
  const bb = c.parts.find((p) => p.type === "breadboard");
  if (!bb) return null;
  const holes = breadboardHoles();
  const xs = [...holes.values()].map((v) => v.x), zs = [...holes.values()].map((v) => v.z);
  const M = 7; // margin in mm
  const x0 = Math.min(...xs) - M, z0 = Math.min(...zs) - M - 4;
  const W = Math.max(...xs) - x0 + M, H = Math.max(...zs) - z0 + M + 6;
  const X = (pin: string) => (holes.get(pin)!.x - x0) * S;
  const Z = (pin: string) => (holes.get(pin)!.z - z0) * S;

  // Which holes are used, and by what.
  const used = new Set<string>();
  const onBoard = (r: PinRef) => r.part === bb.id && holes.has(r.pin);
  const legs = new Map<string, Record<string, string>>();
  for (const p of c.parts) {
    const ins = insertion(c, p);
    if (!ins || Object.values(ins).some((r) => r.part !== bb.id)) continue;
    const m: Record<string, string> = {};
    for (const [leg, r] of Object.entries(ins)) {
      m[leg] = r.pin;
      used.add(r.pin);
    }
    legs.set(p.id, m);
  }
  for (const l of c.links) for (const e of [l.a, l.b]) if (onBoard(e)) used.add(e.pin);
  if (!used.size) return null;

  const out: string[] = [];
  const W_ = W * S, H_ = H * S;
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W_}" height="${H_}" viewBox="0 0 ${W_} ${H_}" font-family="Segoe UI, Arial, sans-serif">`);
  out.push(`<style>text{paint-order:stroke;stroke:#F3EBD6;stroke-width:5px;stroke-linejoin:round}.tag text{stroke:none}</style>`);
  out.push(`<rect width="${W_}" height="${H_}" rx="18" fill="#F3EBD6"/>`);
  out.push(`<rect x="8" y="8" width="${W_ - 16}" height="${H_ - 16 - 60}" rx="12" fill="#E7D7AE" stroke="#C8B07A" stroke-width="2"/>`);

  // Solder lines: join the used holes of each group.
  const groups = new Map<string, string[]>();
  for (const pin of used) {
    const g = group(pin);
    if (g) groups.set(g, [...(groups.get(g) ?? []), pin]);
  }
  for (const [g, pins] of groups) {
    if (pins.length < 2) continue;
    const vertical = g.startsWith("col");
    pins.sort((a, b) => (vertical ? Z(a) - Z(b) : X(a) - X(b)));
    const a = pins[0], b = pins[pins.length - 1];
    const color = g === "rail-tp" || g === "rail-bp" ? "#D9534F" : g.startsWith("rail") ? "#3B4452" : "#2F7FD8";
    out.push(`<line x1="${X(a)}" y1="${Z(a)}" x2="${X(b)}" y2="${Z(b)}" stroke="${color}" stroke-width="9" stroke-linecap="round" opacity="0.85"/>`);
  }

  // Every hole as a pad; used ones darker.
  for (const [name] of holes) {
    const u = used.has(name);
    out.push(`<circle cx="${X(name)}" cy="${Z(name)}" r="${u ? 7 : 5.5}" fill="${u ? "#B9832F" : "#D4B26A"}"/><circle cx="${X(name)}" cy="${Z(name)}" r="2.2" fill="#F3EBD6"/>`);
  }

  // Column numbers.
  for (let col = 1; col <= 30; col += col === 1 ? 4 : 5) {
    const a = `a${col}`;
    if (holes.has(a)) out.push(`<text x="${X(a)}" y="${Z(a) - 14}" font-size="13" fill="#8A7550" text-anchor="middle">${col}</text>`);
  }

  // Resistors and jumpers on the board; wires that leave to the Arduino.
  for (const l of c.links) {
    const a = onBoard(l.a) ? l.a.pin : null, b = onBoard(l.b) ? l.b.pin : null;
    if (a && b) {
      const [x1, y1, x2, y2] = [X(a), Z(a), X(b), Z(b)];
      if (l.type === "resistor") {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
        out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#7B7F86" stroke-width="3"/>`);
        out.push(`<g transform="translate(${mx} ${my}) rotate(${ang})"><rect x="-22" y="-8" width="44" height="16" rx="7" fill="#E9C995" stroke="#8A6A3A" stroke-width="2"/><rect x="-12" y="-8" width="4" height="16" fill="#C0392B"/><rect x="-3" y="-8" width="4" height="16" fill="#C0392B"/><rect x="6" y="-8" width="4" height="16" fill="#7B4A1E"/></g>`);
        out.push(`<text x="${mx + 14}" y="${my - 12}" font-size="13" fill="#4A3A20">${esc(t.part(l.id))}</text>`);
      } else {
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 24;
        out.push(`<path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="${l.color ?? "#2B2F35"}" stroke-width="5" stroke-linecap="round"/>`);
      }
    } else if (a || b) {
      const pin = (a ?? b)!;
      const other = a ? l.b : l.a;
      const top = pin.startsWith("t") || "abcde".includes(pin[0]);
      const x = X(pin), y = Z(pin), ty = top ? 22 : H_ - 60 - 30;
      out.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${ty}" stroke="${l.color ?? "#2B2F35"}" stroke-width="4" stroke-dasharray="7 5"/>`);
      out.push(`<g class="tag" transform="translate(${x} ${ty})"><rect x="-26" y="-12" width="52" height="24" rx="12" fill="#1F2A3A"/><text y="5" font-size="13" font-weight="700" fill="#FFFFFF" text-anchor="middle">${esc(other.pin)}</text></g>`);
    }
  }

  // Parts sitting in holes.
  for (const [id, m] of legs) {
    const p = c.parts.find((q) => q.id === id)!;
    const pts = Object.values(m).map((pin) => [X(pin), Z(pin)]);
    const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    if (p.type === "led") {
      out.push(`<circle cx="${cx}" cy="${cy}" r="27" fill="${p.color ?? "#FF3B4E"}" fill-opacity="0.35" stroke="${p.color ?? "#FF3B4E"}" stroke-width="3"/>`);
      out.push(`<text x="${X(m.A)}" y="${Z(m.A) - 12}" font-size="16" font-weight="700" fill="#222" text-anchor="middle">+</text>`);
    } else if (p.type === "button") {
      out.push(`<rect x="${cx - 48}" y="${cy - 42}" width="96" height="84" rx="8" fill="#2B2F35" fill-opacity="0.18" stroke="#2B2F35" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="18" fill="#2B2F35" fill-opacity="0.35"/>`);
    } else {
      out.push(`<rect x="${cx - 44}" y="${cy - 30}" width="88" height="46" rx="6" fill="#2F6FB5" fill-opacity="0.2" stroke="#2F6FB5" stroke-width="3"/>`);
      for (const [leg, pin] of Object.entries(m)) out.push(`<text x="${X(pin)}" y="${Z(pin) + 30}" font-size="9" font-weight="700" fill="#1F3D66" text-anchor="middle">${leg}</text>`);
    }
    out.push(`<text x="${cx}" y="${p.type === "led" ? cy + 46 : cy - (p.type === "button" ? 50 : 38)}" font-size="14" font-weight="600" fill="#2A2418" text-anchor="middle">${esc(t.part(id))}</text>`);
  }

  // Legend.
  const ly = H_ - 34;
  const legend: [string, string][] = [
    [`<line x1="0" y1="0" x2="40" y2="0" stroke="#2F7FD8" stroke-width="9" stroke-linecap="round"/>`, t.trace],
    [`<path d="M0 6 Q20 -14 40 6" fill="none" stroke="#2B2F35" stroke-width="5"/>`, t.jumper],
    [`<g class="tag"><rect x="0" y="-12" width="40" height="24" rx="12" fill="#1F2A3A"/><text x="20" y="5" font-size="11" fill="#fff" text-anchor="middle">D13</text></g>`, t.toArduino],
  ];
  legend.forEach(([g, label], i) => {
    const x = 40 + i * (W_ - 60) / 3;
    out.push(`<g transform="translate(${x} ${ly})">${g}<text x="54" y="5" font-size="15" fill="#2A2418">${esc(label)}</text></g>`);
  });
  out.push(`</svg>`);

  // Wiring list from the nets.
  const s = solve(c, null, new Set());
  const nets = new Map<string, string[]>();
  const put = (ref: PinRef, text: string) => {
    const n = s.netOf(ref);
    const list = nets.get(n) ?? [];
    if (!list.includes(text)) list.push(text);
    nets.set(n, list);
  };
  for (const [id, m] of legs) {
    const p = c.parts.find((q) => q.id === id)!;
    for (const [leg, pin] of Object.entries(m)) put({ part: bb.id, pin }, `${t.part(id)} ${t.leg(p.type, leg)}`);
  }
  for (const l of c.links) {
    if (l.type === "resistor") {
      put(l.a, `${t.part(l.id)} (1)`);
      put(l.b, `${t.part(l.id)} (2)`);
    }
    for (const e of [l.a, l.b]) if (!onBoard(e) && e.part !== bb.id) put(e, `Arduino ${e.pin}`);
  }
  const lines = [...nets.values()].filter((l) => l.length >= 2).sort((a, b) => (a.some((x) => x.startsWith("Arduino")) ? -1 : 0) - (b.some((x) => x.startsWith("Arduino")) ? -1 : 0));
  return { svg: out.join(""), lines, width: W_, height: H_ };
}
