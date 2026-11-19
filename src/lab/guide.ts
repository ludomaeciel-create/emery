// "Guide me": for each step of a project, plain instructions ("Take the red
// LED. Put its long leg in hole e5…"), a picture of what the step looks like
// from above, and a check of what the student built themselves — by what is
// connected to what, so any equivalent hole in the same breadboard strip counts.

import { breadboardHoles, insertion, pinWorld, pluggable, sizeOf, type Circuit, type Linked, type Placed, type PinRef } from "./model";
import { nodeKey } from "./netlist";

export type Say = (key: string, vars?: Record<string, string | number>) => string;

// ─── Words ──────────────────────────────────────────────────────────────────

const WIRE_COLORS: [string, string][] = [["#2B2F35", "black"], ["#E2464F", "red"], ["#F08A24", "orange"], ["#F2C230", "yellow"], ["#2FA35C", "green"], ["#3A8DDE", "blue"], ["#9B59D0", "purple"], ["#22C1D6", "cyan"], ["#E9579D", "pink"], ["#F5F5F0", "white"]];
function colorName(hex = "#F08A24"): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex.length === 7 ? hex : "#F08A24");
  let best = "orange", d = Infinity;
  for (const [h, n] of WIRE_COLORS) {
    const [r2, g2, b2] = rgb(h);
    const dd = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (dd < d) (d = dd), (best = n);
  }
  return best;
}

const BANDS = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"];
/** The colour bands of a resistor value: 220 Ω → red red brown. */
export function bands(ohms: number): string[] {
  const s = String(Math.round(ohms));
  if (s.length < 2) return ["black", BANDS[+s], "black"];
  return [BANDS[+s[0]], BANDS[+s[1]], BANDS[s.length - 2] ?? "black"];
}

/** A leg in words: an LED's long leg, a pot's middle leg, a module's VCC pin. */
function legWords(p: Placed, leg: string, say: Say): string {
  if (p.type === "led") return say(leg === "A" ? "lab.g.longLeg" : "lab.g.shortLeg");
  if (p.type === "buzzer") return say(leg === "P" ? "lab.g.plusLeg" : "lab.g.minusLeg");
  if (p.type === "pot") return say(leg === "W" ? "lab.g.midLeg" : leg === "1" ? "lab.g.leftLeg" : "lab.g.rightLeg");
  if (p.type === "rgb") return say(leg === "K" ? "lab.g.longLeg" : "lab.g.pinNamed", { pin: leg });
  if (p.type === "npn") return say("lab.g.pinNamed", { pin: { E: "E (emitter)", B: "B (base)", C: "C (collector)" }[leg] ?? leg });
  return say("lab.g.pinNamed", { pin: leg });
}

/** Where a wire end goes, in words. */
function endWords(c: Circuit, ref: PinRef, name: (id: string) => string, say: Say): string {
  const p = c.parts.find((q) => q.id === ref.part);
  if (p?.type === "uno") return say("lab.g.unoPin", { pin: /^GND/.test(ref.pin) ? "GND" : ref.pin });
  if (p?.type === "breadboard") {
    const rail = /^(t|b)(p|n)(\d+)$/.exec(ref.pin);
    if (rail) return say(`lab.g.rail.${rail[1]}${rail[2]}`, { col: rail[3] });
    return say("lab.g.hole", { hole: ref.pin });
  }
  return say("lab.g.partPin", { part: p ? name(p.id) : ref.part, pin: ref.pin });
}

/** What to do for this step: one line per thing to take and put somewhere. */
export function stepInstructions(before: Circuit, after: Circuit, name: (id: string) => string, say: Say): string[] {
  const had = new Set([...before.parts.map((p) => p.id), ...before.links.map((l) => l.id)]);
  const out: string[] = [];
  const newParts = after.parts.filter((p) => !had.has(p.id));
  if (newParts.some((p) => p.type === "uno") || newParts.some((p) => p.type === "breadboard")) out.push(say("lab.g.boards"));
  for (const p of newParts) {
    if (p.type === "uno" || p.type === "breadboard") continue;
    const ins = insertion(after, p);
    if (pluggable(p.type) && ins) {
      if (p.type === "button") {
        // A button's four legs: just the four holes.
        out.push(say("lab.g.takeButton", { part: name(p.id), legs: Object.values(ins).map((r) => r.pin).join(", ") }));
        continue;
      }
      const legs = Object.entries(ins).map(([leg, ref]) => say("lab.g.legIn", { leg: legWords(p, leg, say), hole: ref.pin }));
      out.push(say("lab.g.take", { part: name(p.id), legs: legs.join(", ") }));
    } else {
      // No breadboard (a drone): say where it goes instead.
      const onFrame = (p.y ?? 0) > 0 || (p.type === "battery" && after.parts.some((q) => q.type === "f450"));
      const key = after.parts.some((q) => q.type === "breadboard") ? "lab.g.placeBeside" : onFrame ? "lab.g.placeOnFrame" : "lab.g.placeHere";
      out.push(say(key, { part: name(p.id) }));
    }
  }
  for (const l of after.links) {
    if (had.has(l.id)) continue;
    const a = endWords(after, l.a, name, say), b = endWords(after, l.b, name, say);
    if (l.type === "resistor") out.push(say("lab.g.resistor", { ohms: ohmsText(l.ohms ?? 220), bands: bands(l.ohms ?? 220).map((x) => say(`lab.g.c.${x}`)).join("-"), a, b }));
    else out.push(say("lab.g.wire", { color: say(`lab.g.c.${colorName(l.color)}`), a, b }));
  }
  return out;
}

const ohmsText = (o: number) => (o >= 1000 ? `${+(o / 1000).toFixed(1)} kΩ` : `${o} Ω`);

// ─── The picture: the step seen from above ──────────────────────────────────

/** An SVG of `c` from above; what `fresh` lists is bright and outlined, the rest faded. */
export function stepPicture(c: Circuit, fresh: Set<string>, name: (id: string) => string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const grow = (x: number, z: number) => ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z)));
  // Zoom on what matters: the breadboard and everything new in this step (Uno pins included).
  const rect = (p: Placed) => {
    const [w, d] = sizeOf(p);
    grow(p.x - w / 2, p.z - d / 2);
    grow(p.x + w / 2, p.z + d / 2);
  };
  const bbPart = c.parts.find((p) => p.type === "breadboard");
  const freshParts = c.parts.filter((p) => fresh.has(p.id) && p.type !== "uno" && p.type !== "breadboard");
  const freshLinks = c.links.filter((l) => fresh.has(l.id));
  if (bbPart && (freshParts.length || freshLinks.length)) {
    rect(bbPart);
    for (const p of freshParts) rect(p);
    for (const l of freshLinks) for (const e of [l.a, l.b]) {
      const w = pinWorld(c, e);
      if (w) (grow(w.x - 6, w.z - 6), grow(w.x + 6, w.z + 6));
    }
  } else for (const p of c.parts) rect(p);
  if (!isFinite(x0)) return "";
  const pad = 8;
  const W = x1 - x0 + 2 * pad, H = z1 - z0 + 2 * pad;
  const X = (x: number) => (x - x0 + pad).toFixed(1), Z = (z: number) => (z - z0 + pad).toFixed(1);
  const fade = (id: string) => (fresh.has(id) ? 1 : 0.32);
  const out: string[] = [];
  const holes = breadboardHoles();
  for (const p of c.parts) {
    const [w, d] = sizeOf(p);
    const o = fade(p.id);
    if (p.type === "breadboard") {
      out.push(`<rect x="${X(p.x - w / 2)}" y="${Z(p.z - d / 2)}" width="${w}" height="${d}" rx="2" fill="#EEF0F2" stroke="#C9CDD2" stroke-width="0.4"/>`);
      for (const [n, h] of holes) {
        const rail = /^(t|b)(p|n)/.exec(n);
        out.push(`<circle cx="${X(p.x + h.x)}" cy="${Z(p.z + h.z)}" r="0.45" fill="${rail ? (rail[2] === "p" ? "#E2464F" : "#3A6FD8") : "#8F959C"}"/>`);
      }
      // Column numbers every 5, row letters at the left, so holes can be found.
      for (const c2 of [1, 5, 10, 15, 20, 25, 30]) {
        const h = holes.get(`a${c2}`);
        if (h) out.push(`<text x="${X(p.x + h.x)}" y="${Z(p.z + h.z - 2.2)}" font-size="2" text-anchor="middle" fill="#6B7178">${c2}</text>`);
      }
      for (const r of "abcdefghij") {
        const h = holes.get(`${r}1`);
        if (h) out.push(`<text x="${X(p.x + h.x - 2.4)}" y="${Z(p.z + h.z + 0.7)}" font-size="1.9" text-anchor="middle" fill="#6B7178">${r}</text>`);
      }
      continue;
    }
    if (p.type === "uno") {
      out.push(`<g opacity="${o}"><rect x="${X(p.x - w / 2)}" y="${Z(p.z - d / 2)}" width="${w}" height="${d}" rx="2.5" fill="#1F7A8C" stroke="#14525E" stroke-width="0.5"/><text x="${X(p.x)}" y="${Z(p.z + 2)}" font-size="5" text-anchor="middle" fill="#E8F6F8" font-weight="700">UNO</text></g>`);
      continue;
    }
    const ins = insertion(c, p);
    const label = esc(name(p.id));
    if (p.type === "led" && ins) {
      out.push(`<g opacity="${o}"><circle cx="${X(p.x)}" cy="${Z(p.z)}" r="2.6" fill="${p.color ?? "#FF3B30"}" stroke="#333" stroke-width="0.3"/></g>`);
    } else {
      out.push(`<g opacity="${o}"><rect x="${X(p.x - w / 2)}" y="${Z(p.z - d / 2)}" width="${w}" height="${d}" rx="1.5" fill="#3B4048" stroke="#22262B" stroke-width="0.4"/>${w > 12 ? `<text x="${X(p.x)}" y="${Z(p.z + 1)}" font-size="2.6" text-anchor="middle" fill="#E8ECF0">${label.slice(0, 18)}</text>` : ""}</g>`);
    }
    if (ins) for (const [leg, ref] of Object.entries(ins)) {
      const h = holes.get(ref.pin);
      const bb = c.parts.find((q) => q.type === "breadboard");
      if (!h || !bb) continue;
      out.push(`<circle cx="${X(bb.x + h.x)}" cy="${Z(bb.z + h.z)}" r="0.9" fill="#D9B44A" opacity="${o}"/>`);
      if (fresh.has(p.id) && !(p.type === "button" && leg.endsWith("b"))) out.push(`<text x="${X(bb.x + h.x)}" y="${Z(bb.z + h.z + 3.2)}" font-size="2.2" text-anchor="middle" fill="#C2185B" font-weight="700">${ref.pin}</text>`);
    }
  }
  // Wires and resistors on top, the new ones bright and thick.
  for (const l of c.links) {
    const a = pinWorld(c, l.a), b = pinWorld(c, l.b);
    if (!a || !b) continue;
    const o = fade(l.id), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2 - Math.min(10, Math.hypot(b.x - a.x, b.z - a.z) * 0.18);
    if (l.type === "resistor") {
      const bs = bands(l.ohms ?? 220);
      const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, ang = (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
      const css: Record<string, string> = { black: "#111", brown: "#7A4A21", red: "#D32F2F", orange: "#F57C00", yellow: "#FBC02D", green: "#388E3C", blue: "#1976D2", violet: "#7B1FA2", grey: "#9E9E9E", white: "#FAFAFA" };
      out.push(`<g opacity="${o}"><line x1="${X(a.x)}" y1="${Z(a.z)}" x2="${X(b.x)}" y2="${Z(b.z)}" stroke="#9AA0A6" stroke-width="0.5"/><g transform="translate(${X(cx)} ${Z(cz)}) rotate(${ang.toFixed(1)})"><rect x="-3.5" y="-1.1" width="7" height="2.2" rx="1" fill="#E9D3A8" stroke="#B89B6A" stroke-width="0.25"/>${bs.map((bb, i) => `<rect x="${-2.3 + i * 1.5}" y="-1.1" width="0.7" height="2.2" fill="${css[bb]}"/>`).join("")}</g></g>`);
    } else {
      out.push(`<path d="M${X(a.x)} ${Z(a.z)} Q${X(mx)} ${Z(mz)} ${X(b.x)} ${Z(b.z)}" fill="none" stroke="${l.color ?? "#F08A24"}" stroke-width="${fresh.has(l.id) ? 1.3 : 0.8}" stroke-linecap="round" opacity="${o}"/>`);
    }
    if (fresh.has(l.id)) for (const e of [a, b]) out.push(`<circle cx="${X(e.x)}" cy="${Z(e.z)}" r="1.3" fill="none" stroke="#C2185B" stroke-width="0.45"/>`);
  }
  // The Uno pins the new wires use, named.
  for (const l of c.links) {
    if (!fresh.has(l.id)) continue;
    for (const end of [l.a, l.b]) {
      const p = c.parts.find((q) => q.id === end.part);
      const w = pinWorld(c, end);
      if (p?.type !== "uno" || !w) continue;
      out.push(`<text x="${X(w.x)}" y="${Z(w.z + (w.z < p.z ? -2 : 4))}" font-size="2.4" text-anchor="middle" fill="#FFE3EC" stroke="#7A1530" stroke-width="0.5" paint-order="stroke" font-weight="700">${esc(end.pin)}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" font-family="system-ui, sans-serif">${out.join("")}</svg>`;
}

// ─── The check: did the student build it? ───────────────────────────────────

class Union {
  private p = new Map<string, string>();
  find(a: string): string {
    let r = a;
    while (this.p.has(r) && this.p.get(r) !== r) r = this.p.get(r)!;
    if (!this.p.has(a)) this.p.set(a, a);
    return r;
  }
  join(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.p.set(ra, rb);
  }
}

function wiresOf(c: Circuit) {
  const u = new Union();
  for (const l of c.links) if (l.type === "wire") u.join(nodeKey(c, l.a), nodeKey(c, l.b));
  // A button's two legs on the same side are one metal strip.
  for (const p of c.parts) {
    if (p.type !== "button") continue;
    const ins = insertion(c, p);
    if (!ins) continue;
    for (const s of ["1", "2"]) if (ins[`${s}a`] && ins[`${s}b`]) u.join(nodeKey(c, ins[`${s}a`]), nodeKey(c, ins[`${s}b`]));
  }
  return u;
}

/** The pins that matter in a circuit (Uno pins, part legs and pins), each with the node it is on. */
function pinsOf(c: Circuit): { key: string; part: Placed; pin: string; node: string }[] {
  const out: { key: string; part: Placed; pin: string; node: string }[] = [];
  for (const p of c.parts) {
    if (p.type === "breadboard" || p.type === "uno") continue;
    const ins = insertion(c, p);
    if (ins) for (const [leg, ref] of Object.entries(ins)) out.push({ key: `${p.id}.${leg}`, part: p, pin: leg, node: nodeKey(c, ref) });
    else if (!pluggable(p.type)) {
      const pins = new Set<string>();
      for (const l of c.links) for (const e of [l.a, l.b]) if (e.part === p.id) pins.add(e.pin);
      for (const pin of pins) out.push({ key: `${p.id}.${pin}`, part: p, pin, node: `${p.id}:${pin}` });
    }
  }
  return out;
}

export interface CheckResult {
  ok: boolean;
  /** What's wrong or missing, in words. */
  issues: string[];
}

/** Compare what the student built (`user`) with what this step should be (`target`). */
export function checkStep(target: Circuit, user: Circuit, name: (id: string) => string, say: Say): CheckResult {
  const issues: string[] = [];
  const tu = wiresOf(target), uu = wiresOf(user);
  // ─ Parts: each one of the target has a match of the same type (the same id first) ─
  const map = new Map<string, string>(); // target part id → user part id
  const used = new Set<string>();
  for (const tp of target.parts) {
    if (tp.type === "uno" || tp.type === "breadboard") {
      const up = user.parts.find((q) => q.type === tp.type);
      if (!up) issues.push(say("lab.g.missingPart", { part: name(tp.id) }));
      else map.set(tp.id, up.id);
      continue;
    }
    const cands = user.parts.filter((q) => q.type === tp.type && (q.kind ?? "") === (tp.kind ?? "") && !used.has(q.id));
    const up = cands.find((q) => q.id === tp.id) ?? cands.find((q) => samePlace(target, tp, user, q)) ?? cands[0];
    if (!up) {
      issues.push(say("lab.g.missingPart", { part: name(tp.id) }));
      continue;
    }
    used.add(up.id);
    map.set(tp.id, up.id);
    if (pluggable(up.type) && !insertion(user, up)) issues.push(say("lab.g.notPlugged", { part: name(tp.id) }));
  }
  // ─ Connections: pins that are together in the target must be together here, and apart if apart ─
  const uno = (c: Circuit) => c.parts.find((p) => p.type === "uno");
  const tUno = uno(target), uUno = uno(user);
  const pins: { label: string; t: string; u: string | null }[] = [];
  for (const p of pinsOf(target)) {
    const uid = map.get(p.part.id);
    const up = uid ? user.parts.find((q) => q.id === uid) : undefined;
    let un: string | null = null;
    if (up) {
      const ins = insertion(user, up);
      un = ins ? (ins[p.pin] ? nodeKey(user, ins[p.pin]) : null) : !pluggable(up.type) ? `${up.id}:${p.pin}` : null;
    }
    pins.push({ label: `${name(p.part.id)} (${p.pin})`, t: tu.find(p.node), u: un === null ? null : uu.find(un) });
  }
  if (tUno && uUno) {
    const usedPins = new Set<string>();
    for (const l of target.links) for (const e of [l.a, l.b]) if (e.part === tUno.id) usedPins.add(/^GND/.test(e.pin) ? "GND" : e.pin);
    for (const pin of usedPins) pins.push({ label: say("lab.g.unoPin", { pin }), t: tu.find(nodeKey(target, { part: tUno.id, pin })), u: uu.find(nodeKey(user, { part: uUno.id, pin })) });
  }
  const groups = new Map<string, typeof pins>();
  for (const p of pins) (groups.get(p.t) ?? groups.set(p.t, []).get(p.t)!).push(p);
  const reported = new Set<string>();
  for (const g of groups.values()) {
    const [first, ...rest] = g;
    for (const p of rest) {
      if (p.u === null || first.u === null || p.u === first.u) continue;
      const k = `${first.label}|${p.label}`;
      if (reported.has(k)) continue;
      reported.add(k);
      issues.push(say("lab.g.connect", { a: first.label, b: p.label }));
    }
  }
  const tGroups = [...groups.entries()];
  for (let i = 0; i < tGroups.length; i++)
    for (let j = i + 1; j < tGroups.length; j++) {
      const a = tGroups[i][1][0], b = tGroups[j][1][0];
      if (a.u !== null && a.u === b.u) issues.push(say("lab.g.apart", { a: a.label, b: b.label }));
    }
  // ─ Resistors: one of the right value between the right two nets ─
  const rep = (net: string) => tGroups.find(([n]) => n === net)?.[1][0];
  const userRes = user.links.filter((l) => l.type === "resistor").map((l) => ({ l, a: uu.find(nodeKey(user, l.a)), b: uu.find(nodeKey(user, l.b)) }));
  const usedRes = new Set<Linked>();
  for (const r of target.links.filter((l) => l.type === "resistor")) {
    const ra = rep(tu.find(nodeKey(target, r.a))), rb = rep(tu.find(nodeKey(target, r.b)));
    if (!ra?.u || !rb?.u) continue;
    const m = userRes.find((x) => !usedRes.has(x.l) && ((x.a === ra.u && x.b === rb.u) || (x.a === rb.u && x.b === ra.u)));
    if (!m) issues.push(say("lab.g.needResistor", { ohms: ohmsText(r.ohms ?? 220), a: ra.label, b: rb.label }));
    else {
      usedRes.add(m.l);
      if ((m.l.ohms ?? 220) !== (r.ohms ?? 220)) issues.push(say("lab.g.wrongValue", { ohms: ohmsText(m.l.ohms ?? 220), want: ohmsText(r.ohms ?? 220) }));
    }
  }
  return { ok: issues.length === 0, issues: [...new Set(issues)].slice(0, 6) };
}

/** Is the student's part in the same breadboard strips as the target's (any hole of the strip)? */
function samePlace(tc: Circuit, tp: Placed, uc: Circuit, up: Placed) {
  const a = insertion(tc, tp), b = insertion(uc, up);
  if (!a || !b) return false;
  return Object.keys(a).every((leg) => b[leg] && nodeKey(tc, a[leg]) === nodeKey(uc, b[leg]));
}
