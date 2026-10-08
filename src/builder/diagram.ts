// Draws a wiring plan as a clear diagram: the main board in the middle, every
// other part beside it, and one coloured wire per connection from pin to pin.
// Deterministic — the AI only says which pin goes where; this decides the
// picture, so the same plan always looks the same.

export interface PlanPart {
  id: string;
  name: string;
  have?: boolean;
  why?: string;
}

export interface PlanWire {
  from: string;
  to: string;
  color?: string;
  note?: string;
}

const COLORS: Record<string, string> = {
  red: "#ef4444", black: "#9ca3af", gray: "#9ca3af", grey: "#9ca3af", white: "#e5e7eb",
  yellow: "#facc15", orange: "#fb923c", green: "#22c55e", blue: "#3b82f6", purple: "#a855f7",
  violet: "#a855f7", brown: "#a16207", pink: "#ec4899", cyan: "#22d3ee",
};
const SIGNALS = ["#facc15", "#3b82f6", "#22c55e", "#fb923c", "#a855f7", "#22d3ee", "#ec4899"];

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** "esp32.GPIO13" → ["esp32", "GPIO13"]; "LED anode" → ["LED anode", ""]. */
function split(end: string): [string, string] {
  const i = end.indexOf(".");
  return i > 0 ? [end.slice(0, i).trim(), end.slice(i + 1).trim()] : [end.trim(), ""];
}

function wireColor(w: PlanWire, i: number, pinA: string, pinB: string): string {
  const named = COLORS[(w.color ?? "").toLowerCase().trim()];
  if (named) return named;
  const pins = `${pinA} ${pinB}`.toUpperCase();
  if (/GND/.test(pins)) return COLORS.black;
  if (/VCC|VIN|5V|3V3|3\.3V|VBUS|\+/.test(pins)) return COLORS.red;
  return SIGNALS[i % SIGNALS.length];
}

interface Box {
  id: string;
  name: string;
  have: boolean;
  pins: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  side: "left" | "right" | "center";
}

const PIN_H = 18;
const HEAD = 30;
const BOX_W = 168;

/** The diagram as an SVG string (also saved next to the sketch). */
export function wiringSvg(parts: PlanPart[], wires: PlanWire[]): string {
  // Every part a wire mentions, even if the parts list forgot it.
  const known = new Map<string, PlanPart>();
  for (const p of parts) known.set(p.id, p);
  const ends = wires.map((w) => [split(w.from), split(w.to)] as const);
  for (const [[a], [b]] of ends) {
    for (const id of [a, b]) if (!known.has(id)) known.set(id, { id, name: id, have: true });
  }
  const pinsOf = new Map<string, string[]>();
  const add = (id: string, pin: string) => {
    const list = pinsOf.get(id) ?? [];
    const p = pin || "•";
    if (!list.includes(p)) list.push(p);
    pinsOf.set(id, list);
  };
  for (const [[a, pa], [b, pb]] of ends) {
    add(a, pa);
    add(b, pb);
  }
  // The main board: the part with the most connections.
  const ids = [...known.keys()].filter((id) => pinsOf.has(id));
  if (ids.length === 0) return "";
  const main = ids.reduce((best, id) => ((pinsOf.get(id)?.length ?? 0) > (pinsOf.get(best)?.length ?? 0) ? id : best), ids[0]);
  const others = ids.filter((id) => id !== main);
  const right = others.filter((_, i) => i % 2 === 0);
  const left = others.filter((_, i) => i % 2 === 1);

  const boxFor = (id: string, side: Box["side"]): Box => {
    const p = known.get(id)!;
    const pins = pinsOf.get(id) ?? [];
    return { id, name: p.name, have: p.have !== false, pins, x: 0, y: 0, w: BOX_W, h: HEAD + pins.length * PIN_H + 10, side };
  };
  const centerBox = boxFor(main, "center");
  const column = (list: string[], side: Box["side"]) => list.map((id) => boxFor(id, side));
  const leftBoxes = column(left, "left");
  const rightBoxes = column(right, "right");

  const gap = 26;
  const colH = (bs: Box[]) => bs.reduce((s, b) => s + b.h, 0) + Math.max(0, bs.length - 1) * gap;
  const height = Math.max(centerBox.h, colH(leftBoxes), colH(rightBoxes)) + 40;
  const width = leftBoxes.length ? 3 * BOX_W + 2 * 150 + 40 : 2 * BOX_W + 170 + 40;
  const cx = leftBoxes.length ? 20 + BOX_W + 150 : 20;
  centerBox.x = cx;
  centerBox.y = (height - centerBox.h) / 2;
  const place = (bs: Box[], x: number) => {
    let y = (height - colH(bs)) / 2;
    for (const b of bs) {
      b.x = x;
      b.y = y;
      y += b.h + gap;
    }
  };
  place(leftBoxes, 20);
  place(rightBoxes, cx + BOX_W + 150);
  const all = [centerBox, ...leftBoxes, ...rightBoxes];
  const byId = new Map(all.map((b) => [b.id, b]));

  // Board pins face the part they go to; sort them to keep wires from crossing.
  const pinY = (b: Box, pin: string) => b.y + HEAD + (b.pins.indexOf(pin || "•") + 0.5) * PIN_H;
  const order = (pin: string) => {
    const other = ends.find(([[a, pa], [b, pb]]) => (a === main && (pa || "•") === pin) || (b === main && (pb || "•") === pin));
    if (!other) return 0;
    const [[a], [b]] = other;
    const ob = byId.get(a === main ? b : a);
    return ob ? ob.y + (ob.side === "left" ? -1e5 : 0) : 0;
  };
  centerBox.pins.sort((p, q) => order(p) - order(q));

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="width:100%;height:auto;max-width:${width}px" font-family="Inter, Segoe UI, sans-serif">`);
  out.push(`<rect width="100%" height="100%" rx="14" fill="#0f1115"/>`);

  // Wires under the boxes.
  ends.forEach(([[a, pa], [b, pb]], i) => {
    const A = byId.get(a);
    const B = byId.get(b);
    if (!A || !B) return;
    // From the side of A that faces B.
    const ax = A.x + (B.x + B.w / 2 > A.x + A.w / 2 ? A.w : 0);
    const bx = B.x + (A.x + A.w / 2 > B.x + B.w / 2 ? B.w : 0);
    const ay = pinY(A, pa);
    const by = pinY(B, pb);
    const dx = Math.max(40, Math.abs(bx - ax) * 0.45) * (bx > ax ? 1 : -1);
    const color = wireColor(wires[i], i, pa, pb);
    const note = wires[i].note ? `<title>${esc(`${wires[i].from} → ${wires[i].to}: ${wires[i].note}`)}</title>` : "";
    out.push(`<path d="M${ax} ${ay} C${ax + dx} ${ay} ${bx - dx} ${by} ${bx} ${by}" stroke="${color}" stroke-width="3.2" fill="none" stroke-linecap="round">${note}</path>`);
    out.push(`<circle cx="${ax}" cy="${ay}" r="3.6" fill="${color}"/><circle cx="${bx}" cy="${by}" r="3.6" fill="${color}"/>`);
  });

  for (const b of all) {
    const isMain = b === centerBox;
    out.push(`<g>`);
    out.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${isMain ? "#1d2b45" : "#1b1e24"}" stroke="${b.have ? (isMain ? "#3b82f6" : "#3a3f4a") : "#f59e0b"}" stroke-width="${isMain ? 2 : 1.4}" ${b.have ? "" : 'stroke-dasharray="5 4"'}/>`);
    out.push(`<text x="${b.x + 10}" y="${b.y + 19}" fill="#f3f4f6" font-size="12.5" font-weight="600">${esc(b.name.length > 24 ? `${b.name.slice(0, 23)}…` : b.name)}${b.have ? "" : " 🛒"}</text>`);
    b.pins.forEach((pin, i) => {
      const y = b.y + HEAD + (i + 0.5) * PIN_H;
      // Pin labels sit on the side(s) the wires leave from: a board pin like
      // GND can feed parts on both sides.
      const sides: boolean[] = [];
      if (b.side === "right") sides.push(true);
      else if (b.side === "left") sides.push(false);
      else {
        const toward = (leftSide: boolean) => ends.some(([[a, pa], [c, pc]]) => {
          const other = a === main && (pa || "•") === pin ? c : c === main && (pc || "•") === pin ? a : null;
          return other != null && (byId.get(other)?.side === "left") === leftSide;
        });
        if (toward(true)) sides.push(true);
        if (toward(false) || sides.length === 0) sides.push(false);
      }
      for (const onLeft of sides) {
        const tx = onLeft ? b.x + 12 : b.x + b.w - 12;
        out.push(`<text x="${tx}" y="${y + 4}" fill="#cbd5e1" font-size="11.5" font-family="Consolas, monospace" text-anchor="${onLeft ? "start" : "end"}">${esc(pin)}</text>`);
      }
    });
    out.push(`</g>`);
  }
  out.push(`</svg>`);
  return out.join("");
}
