// Emery's octopus — the shared drawing kit.
//
// Everything that draws the character (the island's engine, the launch greeting,
// the file-drop canvas, the mini pals) builds on these helpers so the octopus
// looks the same everywhere. Drawn entirely in Canvas 2D: no images.
//
// Coordinates are local to the octopus: (0, 0) is the middle of the whole
// character (head + tentacles), R is its size unit. The head sits above the
// middle and the tentacles hang below it.

import { activeOutfit, drawOutfit, type OutfitId } from "./outfits";

export type RGB = readonly [number, number, number]; // components 0…1

export interface Palette {
  top: string; mid: string; bot: string; deep: string;
  sucker: string; blush: string; ink: string;
}

export type PaletteId = "coral" | "ocean" | "lilac" | "mint" | "sunset" | "grape" | "honey" | "midnight";

/** Emery's colourways. Coral is the default; the others are picked in Settings. */
export const PALETTES: Record<PaletteId, Palette> = {
  coral: { top: "#FFD0C4", mid: "#FF8E92", bot: "#E5587C", deep: "#A8325A", sucker: "#FFE6E8", blush: "255,96,132", ink: "#2B0B1D" },
  ocean: { top: "#D2FAF4", mid: "#66D8CC", bot: "#20A3A0", deep: "#0E6B6D", sucker: "#E6FCF9", blush: "255,120,140", ink: "#06292B" },
  lilac: { top: "#EEE5FF", mid: "#BBA0FF", bot: "#8763EC", deep: "#5233AE", sucker: "#F3EEFF", blush: "255,110,180", ink: "#1C1040" },
  mint: { top: "#E2FFE9", mid: "#8EE8A6", bot: "#3FB86A", deep: "#1F7A45", sucker: "#F0FFF4", blush: "255,120,150", ink: "#0B2A17" },
  sunset: { top: "#FFE7B8", mid: "#FFB36B", bot: "#F2743A", deep: "#B4421E", sucker: "#FFF3DE", blush: "255,90,110", ink: "#2E1206" },
  grape: { top: "#F3D6FF", mid: "#D58CF2", bot: "#9B4BC9", deep: "#5E2585", sucker: "#FAEEFF", blush: "255,100,170", ink: "#220833" },
  honey: { top: "#FFF4C2", mid: "#FFD866", bot: "#E8A928", deep: "#A36C0E", sucker: "#FFFAE3", blush: "255,120,110", ink: "#2E1F02" },
  midnight: { top: "#C9D4FF", mid: "#7C8CF0", bot: "#4652C2", deep: "#232A78", sucker: "#E3E8FF", blush: "255,120,190", ink: "#0A0D2B" },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];

/**
 * The colourway the main Emery wears. A live object: every drawing reads it at
 * draw time, so setPalette() recolours Emery without rebuilding anything.
 */
export const PALETTE: Palette = { ...PALETTES.coral };

export function setPalette(id: string | undefined) {
  Object.assign(PALETTE, PALETTES[(id as PaletteId)] ?? PALETTES.coral);
}

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const rgbStr = (c: RGB, a = 1) =>
  `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

function shade(c: RGB, k: number): RGB {
  return k >= 0
    ? [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k]
    : [c[0] * (1 + k), c[1] * (1 + k), c[2] * (1 + k)];
}

// ── Geometry ──────────────────────────────────────────────────────────────────

export interface Geo {
  /** Head centre, relative to the character's middle. */
  hy: number;
  rx: number;
  ry: number;
  /** Tentacle length (front pair). */
  len: number;
}

export function geometry(R: number): Geo {
  return { hy: -R * 0.3, rx: R * 0.92, ry: R * 0.84, len: R * 1.02 };
}

/**
 * Dome-shaped mantle, flatter underneath where the tentacles join. `morph`
 * (0…1) blends it into a rounded box — used while a dropped file is swallowed.
 */
export function headPath(rx: number, ry: number, morph = 0, box?: { w: number; h: number; r: number }): Path2D {
  const p = new Path2D();
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ee = sa < 0 ? 0.94 : 0.8;
    let px = rx * Math.sign(ca) * Math.pow(Math.abs(ca), ee);
    let py = Math.sign(sa) * Math.pow(Math.abs(sa), ee);
    py *= sa > 0 ? ry * 0.74 : ry * 1.08;
    px *= 1 + 0.07 * Math.max(0, sa);
    if (morph > 0.005 && box) {
      const q = boxPoint(ca, sa, box.w, box.h, box.r);
      px += (q.x - px) * morph;
      py += (q.y - py) * morph;
    }
    if (i === 0) p.moveTo(px, py);
    else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}

/** Point on a rounded rectangle along direction (ca, sa). */
function boxPoint(ca: number, sa: number, W: number, H: number, cr: number) {
  const hw = W / 2, hh = H / 2;
  const tx = Math.abs(ca) > 1e-6 ? hw / Math.abs(ca) : Infinity;
  const ty = Math.abs(sa) > 1e-6 ? hh / Math.abs(sa) : Infinity;
  const t = Math.min(tx, ty);
  let x = ca * t, y = sa * t;
  const cx = hw - cr, cy = hh - cr;
  if (Math.abs(x) > cx && Math.abs(y) > cy) {
    const ox = Math.sign(x) * cx, oy = Math.sign(y) * cy;
    // Ray from origin to the corner circle.
    const b = ca * ox + sa * oy;
    const c = ox * ox + oy * oy - cr * cr;
    const d = b * b - c;
    if (d >= 0) {
      const s = b + Math.sqrt(d);
      x = ca * s; y = sa * s;
    }
  }
  return { x, y };
}

// ── Tentacles ─────────────────────────────────────────────────────────────────

export interface TentacleMotion {
  /** Seconds, continuous. */
  t: number;
  /** Sway speed multiplier and amplitude (radians). */
  speed: number;
  amp: number;
  /** How much the tentacles curl outward (radians over their length). */
  curl: number;
  /** Extra curl at the tips. */
  tip: number;
  /** 0…1 per tentacle (left → right): raised up and out. */
  raise: readonly number[];
  /** 0…1: the raised right tentacle waves (greeting, approval). */
  wave: number;
  /** 0…1: the two middle tentacles tap like typing. */
  typing: number;
  /** 0…1: all tentacles flare out (poke, hop). */
  flare: number;
}

export const REST: TentacleMotion = {
  t: 0, speed: 1.5, amp: 0.16, curl: 1.25, tip: 0.9,
  raise: [0, 0, 0, 0, 0, 0], wave: 0, typing: 0, flare: 0,
};

export interface TentacleLook {
  /** Fill for the tentacles (a gradient or a flat colour). */
  fill: string | CanvasGradient;
  sucker: string;
  suckerCore: string;
  /** Small sizes skip the shading and suckers. */
  detailed: boolean;
}

/**
 * Draws six tentacles under the head. Returns each tip [x, y, angle] so callers
 * can attach things to them (the agent orbs).
 */
export function drawTentacles(
  x: CanvasRenderingContext2D, R: number, g: Geo, m: TentacleMotion, look: TentacleLook,
): Array<[number, number, number]> {
  const tips: Array<[number, number, number]> = [];
  const order = [1, 4, 0, 5, 2, 3]; // back pair first
  for (const i of order) {
    const back = i === 1 || i === 4;
    const side = i < 2.5 ? -1 : 1;
    const tn = (i - 2.5) / 2.5;
    const bx = tn * g.rx * 0.66;
    const by = g.hy + g.ry * 0.48;
    const L = g.len * (back ? 0.85 : 1) * (1 - 0.1 * Math.abs(tn));
    const down = Math.PI / 2 - tn * 0.62;
    const up = side > 0 ? -0.8 : Math.PI + 0.8;
    const rs = smooth(0, 1, m.raise[i] ?? 0);
    const a0 = down + (up - down) * rs;
    const segs = look.detailed ? 22 : 12;
    const segL = L / segs;
    const pts: Array<[number, number, number]> = [[bx, by, a0]];
    let px = bx, py = by;
    for (let k = 1; k <= segs; k++) {
      const s = k / segs;
      let a = a0;
      a += -side * m.curl * (1 - rs * 0.8) * s * s;
      a += -side * m.tip * (1 - rs) * smooth(0.6, 1, s) * 1.4;
      a += m.amp * Math.sin(m.t * m.speed * 2.2 - s * 4.2 + i * 1.35) * (0.25 + s);
      a += -side * m.flare * 0.55 * s;
      if (i === 5 && rs > 0.01) a += m.wave * rs * 0.55 * Math.sin(m.t * 9 - s * 3) * s;
      if (i === 2 || i === 3) a += m.typing * 0.5 * Math.max(0, Math.sin(m.t * 12 + (i === 2 ? 0 : Math.PI))) * s * -side;
      px += Math.cos(a) * segL;
      py += Math.sin(a) * segL;
      pts.push([px, py, a]);
    }
    const wid = (s: number) => R * (back ? 0.17 : 0.19) * (1 - 0.8 * s);
    const Lp: Array<[number, number]> = [];
    const Rp: Array<[number, number]> = [];
    pts.forEach(([qx, qy, a], k) => {
      const w = wid(k / segs), nx = -Math.sin(a), ny = Math.cos(a);
      Lp.push([qx + nx * w, qy + ny * w]);
      Rp.push([qx - nx * w, qy - ny * w]);
    });
    const tip = pts[segs];
    const path = new Path2D();
    path.moveTo(Lp[0][0], Lp[0][1]);
    for (let k = 1; k < Lp.length; k++) path.lineTo(Lp[k][0], Lp[k][1]);
    path.arc(tip[0], tip[1], wid(1), tip[2] + Math.PI / 2, tip[2] - Math.PI / 2, true);
    for (let k = Rp.length - 1; k >= 0; k--) path.lineTo(Rp[k][0], Rp[k][1]);
    path.closePath();
    x.fillStyle = look.fill;
    x.fill(path);
    if (back) { x.fillStyle = "rgba(20,4,24,0.28)"; x.fill(path); }
    if (look.detailed) {
      x.save();
      x.clip(path);
      x.lineCap = "round";
      x.beginPath();
      pts.forEach(([qx, qy, a], k) => {
        const w = wid(k / segs) * 0.95, nx = -Math.sin(a), ny = Math.cos(a);
        if (k) x.lineTo(qx - nx * w, qy - ny * w); else x.moveTo(qx - nx * w, qy - ny * w);
      });
      x.strokeStyle = "rgba(40,0,30,0.22)";
      x.lineWidth = R * 0.09;
      x.stroke();
      x.beginPath();
      pts.forEach(([qx, qy, a], k) => {
        if (k / segs > 0.85) return;
        const w = wid(k / segs) * 0.4, nx = -Math.sin(a), ny = Math.cos(a);
        if (k) x.lineTo(qx + nx * w, qy + ny * w); else x.moveTo(qx + nx * w, qy + ny * w);
      });
      x.strokeStyle = "rgba(255,255,255,0.22)";
      x.lineWidth = R * 0.045;
      x.stroke();
      x.restore();
      if (!back) {
        for (let k = Math.round(segs * 0.5); k < segs - 1; k += 2) {
          const s = k / segs, [qx, qy, a] = pts[k], w = wid(s), nx = -Math.sin(a), ny = Math.cos(a);
          const sx = qx - nx * w * 0.42, sy = qy - ny * w * 0.42, sr = w * 0.34;
          x.beginPath(); x.arc(sx, sy, sr, 0, TAU); x.fillStyle = look.sucker; x.fill();
          x.beginPath(); x.arc(sx + nx * sr * 0.15, sy + ny * sr * 0.15, sr * 0.45, 0, TAU); x.fillStyle = look.suckerCore; x.fill();
        }
      }
    }
    tips[i] = tip;
  }
  return tips;
}

// ── Fills ─────────────────────────────────────────────────────────────────────

/** Vertical body gradient shared by head and tentacles, or a flat colour. */
export function bodyFill(
  x: CanvasRenderingContext2D, R: number, g: Geo, solid: RGB | null, pal: Palette = PALETTE,
): string | CanvasGradient {
  if (solid) {
    const gr = x.createLinearGradient(0, g.hy - g.ry, 0, g.hy + g.ry + g.len * 1.3);
    gr.addColorStop(0, rgbStr(shade(solid, 0.25)));
    gr.addColorStop(0.5, rgbStr(solid));
    gr.addColorStop(1, rgbStr(shade(solid, -0.3)));
    return gr;
  }
  const gr = x.createLinearGradient(0, g.hy - g.ry, 0, g.hy + g.ry + R * 1.35);
  gr.addColorStop(0, pal.top);
  gr.addColorStop(0.36, pal.mid);
  gr.addColorStop(0.7, pal.bot);
  gr.addColorStop(1, pal.deep);
  return gr;
}

export function suckerColors(solid: RGB | null, pal: Palette = PALETTE): { sucker: string; core: string } {
  if (solid) return { sucker: rgbStr(shade(solid, 0.55), 0.75), core: rgbStr(shade(solid, -0.2), 0.55) };
  return { sucker: hexA(pal.sucker, 0.75), core: hexA(pal.bot, 0.55) };
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Fills and shades the head: gradient, a state tint rising from below, freckles
 * that turn with the head, rim shadow, glossy highlight and a soft rim light.
 * `head` must already be in the head's own coordinates (centre 0, 0).
 */
export function shadeHead(
  x: CanvasRenderingContext2D, head: Path2D, R: number, rx: number, ry: number,
  o: { yaw: number; pitch: number; tint: number; tintColor: RGB; solid: RGB | null; detailed: boolean; pal?: Palette },
) {
  const pal = o.pal ?? PALETTE;
  if (o.solid) {
    const g = x.createLinearGradient(rx * 0.55, -ry, -rx * 0.6, ry * 0.8);
    g.addColorStop(0, rgbStr(shade(o.solid, 0.3)));
    g.addColorStop(1, rgbStr(shade(o.solid, -0.12)));
    x.fillStyle = g;
  } else {
    const g = x.createLinearGradient(rx * 0.55, -ry, -rx * 0.6, ry * 0.8);
    g.addColorStop(0, pal.top);
    g.addColorStop(0.55, pal.mid);
    g.addColorStop(1, pal.bot);
    x.fillStyle = g;
  }
  x.fill(head);
  x.save();
  x.clip(head);
  if (o.tint > 0.01) {
    const tg = x.createLinearGradient(0, ry, 0, -ry);
    tg.addColorStop(0, rgbStr(o.tintColor, 0.42 * o.tint));
    tg.addColorStop(0.6, rgbStr(o.tintColor, 0));
    x.fillStyle = tg;
    x.fill(head);
  }
  if (o.detailed && !o.solid) {
    const freckles: Array<[number, number, number]> = [
      [-0.9, 0.62, 0.05], [-0.55, 0.78, 0.035], [0.3, 0.8, 0.04],
      [0.75, 0.6, 0.05], [1.05, 0.72, 0.03], [-0.15, 0.9, 0.03],
    ];
    for (const [a, p, r] of freckles) {
      const aa = a + o.yaw;
      if (Math.cos(aa) < 0.1) continue;
      const fx = Math.sin(aa) * rx * 0.92;
      const fy = -Math.sin(p + o.pitch * 0.5) * ry * 0.95;
      x.beginPath();
      x.ellipse(fx, fy, R * r * Math.cos(aa), R * r * 0.8, 0, 0, TAU);
      x.fillStyle = hexA(pal.deep, 0.22);
      x.fill();
    }
  }
  const sh = x.createRadialGradient(0, -ry * 0.12, R * 0.3, 0, -ry * 0.05, R * 1.22);
  sh.addColorStop(0, "rgba(0,0,0,0)");
  sh.addColorStop(0.62, "rgba(0,0,0,0)");
  sh.addColorStop(1, "rgba(30,0,25,0.3)");
  x.fillStyle = sh;
  x.fill(head);
  const oc = x.createLinearGradient(0, ry * 0.25, 0, ry * 0.78);
  oc.addColorStop(0, "rgba(40,0,30,0)");
  oc.addColorStop(1, "rgba(40,0,30,0.22)");
  x.fillStyle = oc;
  x.fill(head);
  const hx = -rx * 0.34 - o.yaw * rx * 0.22;
  const hy = -ry * 0.5 - o.pitch * ry * 0.18;
  const hl = x.createRadialGradient(hx, hy, 0, hx, hy, R * 0.55);
  hl.addColorStop(0, "rgba(255,255,255,0.62)");
  hl.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = hl;
  x.fill(head);
  if (o.detailed) {
    x.save();
    x.translate(hx - R * 0.02, hy - R * 0.02);
    x.rotate(-0.55);
    x.beginPath();
    x.ellipse(0, 0, R * 0.15, R * 0.075, 0, 0, TAU);
    x.fillStyle = "rgba(255,255,255,0.7)";
    x.fill();
    x.restore();
    const rl = x.createLinearGradient(rx * 0.4, 0, rx, 0);
    rl.addColorStop(0, "rgba(255,255,255,0)");
    rl.addColorStop(1, "rgba(255,255,255,0.16)");
    x.lineWidth = R * 0.1;
    x.strokeStyle = rl;
    x.stroke(head);
  }
  x.restore();
}

/** Emery's eye: a glossy dark oval with two highlights. */
export function glossyEye(x: CanvasRenderingContext2D, w: number, hh: number, ink: string) {
  x.fillStyle = ink;
  x.beginPath();
  x.ellipse(0, 0, w / 2, Math.max(hh / 2, 0.5), 0, 0, TAU);
  x.fill();
  if (hh > w * 0.5) {
    x.fillStyle = "rgba(255,255,255,0.95)";
    x.beginPath();
    x.ellipse(-w * 0.14, -hh * 0.2, w * 0.17, w * 0.19, 0, 0, TAU);
    x.fill();
    x.fillStyle = "rgba(255,255,255,0.55)";
    x.beginPath();
    x.arc(w * 0.14, hh * 0.2, w * 0.07, 0, TAU);
    x.fill();
  }
}

/** Soft floor shadow under the character; `lift` 0…0.5 shrinks it during a hop. */
export function floorShadow(x: CanvasRenderingContext2D, cx: number, y: number, R: number, lift: number) {
  const r = R * (1.05 - lift * 0.7);
  if (r <= 0) return;
  const sg = x.createRadialGradient(cx, y, 0, cx, y, r);
  sg.addColorStop(0, `rgba(0,0,0,${0.38 - lift * 0.4})`);
  sg.addColorStop(1, "rgba(0,0,0,0)");
  x.save();
  x.translate(0, y);
  x.scale(1, 0.16);
  x.translate(0, -y);
  x.fillStyle = sg;
  x.beginPath();
  x.arc(cx, y, r, 0, TAU);
  x.fill();
  x.restore();
}

/**
 * One-call octopus for simple scenes (the greeting, the drop canvas, icons):
 * head, tentacles and dot or arc eyes, centred on (0, 0).
 */
export function drawSimpleOctopus(
  x: CanvasRenderingContext2D, R: number,
  o: {
    t: number; lookX?: number; lookY?: number; open?: number;
    eye?: "oval" | "happy" | "closed"; tint?: number; tintColor?: RGB;
    motion?: Partial<TentacleMotion>; solid?: RGB | null; detailed?: boolean;
    /** Wardrobe piece to wear ("active" = the one chosen in Settings). */
    outfit?: OutfitId | "active";
  },
) {
  const g = geometry(R);
  const outfit = o.outfit === "active" ? activeOutfit() : o.outfit;
  const pose = { R, rx: g.rx, ry: g.ry, hy: g.hy, yaw: (o.lookX ?? 0) * 0.6, pitch: (o.lookY ?? 0) * 0.35, t: o.t };
  if (outfit) drawOutfit(x, "back", pose, outfit);
  const solid = o.solid ?? null;
  const detailed = o.detailed ?? R > 14;
  const fill = bodyFill(x, R, g, solid);
  const sc = suckerColors(solid);
  drawTentacles(x, R, g, { ...REST, t: o.t, ...o.motion }, { fill, sucker: sc.sucker, suckerCore: sc.core, detailed });
  x.save();
  x.translate(0, g.hy);
  const head = headPath(g.rx, g.ry);
  const yaw = (o.lookX ?? 0) * 0.6;
  const pitch = (o.lookY ?? 0) * 0.35;
  shadeHead(x, head, R, g.rx, g.ry, {
    yaw, pitch, tint: o.tint ?? 0, tintColor: o.tintColor ?? [0.35, 0.66, 1], solid, detailed,
  });
  x.save();
  x.clip(head);
  const ink = PALETTE.ink;
  const open = o.open ?? 1;
  for (const sd of [-1, 1]) {
    const ey = Math.sin(0.37 * sd + yaw);
    const ex = ey * g.rx;
    const eyY = -Math.sin(0.02 + pitch) * g.ry + g.ry * 0.12;
    const fx = Math.max(0.2, Math.cos(0.37 * sd + yaw));
    x.save();
    x.translate(ex, eyY);
    x.scale(fx, 1);
    const w = R * 0.22, h = R * 0.31;
    x.strokeStyle = ink;
    x.lineCap = "round";
    if (o.eye === "happy") {
      x.lineWidth = w * 0.5;
      x.beginPath();
      x.arc(0, h * 0.22, w * 0.8, Math.PI * 1.13, Math.PI * 1.87);
      x.stroke();
    } else if (o.eye === "closed") {
      x.lineWidth = w * 0.36;
      x.beginPath();
      x.arc(0, -h * 0.12, w * 0.78, Math.PI * 0.16, Math.PI * 0.84);
      x.stroke();
    } else {
      glossyEye(x, w, Math.max(h * open, w * 0.24), ink);
    }
    x.restore();
  }
  // blush + small smile
  for (const sd of [-1, 1]) {
    const by = Math.sin(0.66 * sd + yaw);
    if (Math.cos(0.66 * sd + yaw) < 0.1) continue;
    x.beginPath();
    x.ellipse(by * g.rx * 0.95, g.ry * 0.32, R * 0.14, R * 0.08, 0, 0, TAU);
    x.fillStyle = `rgba(${PALETTE.blush},0.35)`;
    x.fill();
  }
  if (detailed) {
    x.strokeStyle = ink;
    x.lineWidth = R * 0.038;
    x.beginPath();
    x.arc(Math.sin(yaw) * g.rx, g.ry * 0.3, R * 0.085, Math.PI * 0.22, Math.PI * 0.78);
    x.stroke();
  }
  x.restore();
  if (outfit) drawOutfit(x, "head", pose, outfit);
  x.restore();
  if (outfit) drawOutfit(x, "front", pose, outfit);
}
