// The launch greeting: Emery says hello when the app starts.
// Everything is laid out in a 640×150 reference space.

import { Sound } from "../core/sound";
import { COMPACT_W, BAR_H, HIDDEN_W } from "../core/layout";
import { drawSimpleOctopus, geometry, PALETTE, type RGB } from "./octopus";

const hexToRGB = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// ── Timing (mirrors greeting-v2.html `T`) ─────────────────────────────────────

const T = {
  grow: 0.45,
  squint0: 0.6,
  squint1: 0.82,
  dip0: 1.25,
  dip1: 1.4,
  pop0: 1.36,
  pop1: 1.52,
  content0: 2.45,
  content1: 2.58,
  tuck0: 2.58,
  tuck1: 2.8,
  badge: 2.72,
  down0: 2.85,
  down1: 3.2,
  blink2: 3.8,
  tint0: 3.85,
  tint1: 4.15,
  end: 4.6,
  autoLeave: 4.9,
  COLLAPSE: 0.34,
};

export const GREETING_END = T.end;

// ── Geometry (640×150) ────────────────────────────────────────────────────────

const C0 = { x: 320, y: 90 };
const HB = 58;
const ASP = 1.34;
const EAR_X = 40;
const EAR_Y = 16;
const EAR_HB = 17;
const CARD = { x: 10, y: 36, w: 620, h: 104 };
const CARD_R = 20;
const SMALL_W = COMPACT_W;
const SMALL_H = BAR_H;

// ── Easing ────────────────────────────────────────────────────────────────────

const E = {
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  easeIn: (t: number) => t * t * t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);

// ── Pose ──────────────────────────────────────────────────────────────────────

type EyeType = "dot" | "happy" | "content";

interface Pose {
  hb: number; x: number; y: number; sx: number; sy: number; tilt: number;
  eye: EyeType; open: number; eyeRoll: number;
  lookX: number; lookY: number;
  handL: number; handR: number; wave: number;
  badge: number; tint: number; halo: number; haloBlue: number; minis: number; fx: number;
  header: number; card: number;
  iw: number; ih: number;
}

function greetPose(t: number): Pose {
  const gx = seg(t, 0, 0.5);
  const g = Math.sin((Math.PI * gx) / 2) + 0.04 * Math.sin(Math.PI * gx) * gx;
  const iw = lerp(HIDDEN_W, 640, g);
  const ih = lerp(BAR_H, 150, g);

  const gg = E.back(seg(t, 0.02, T.grow));
  const hb = lerp(3, HB, gg);
  let x = C0.x;
  let y = lerp(16, C0.y, E.out(seg(t, 0.02, T.grow)));
  let sx = 1;
  let sy = 1;
  let tilt = 0;

  if (t >= T.dip0 && t < T.pop1) {
    const k = Math.sin(Math.PI * seg(t, T.dip0, T.pop1));
    y += hb * 0.22 * k;
    sy = 1 - 0.06 * k;
    sx = 1 + 0.04 * k;
  }
  if (t >= T.pop1 && t < T.tuck1) {
    const w = t - T.pop1;
    const fade = 1 - seg(t, T.tuck0, T.tuck1);
    x += Math.sin(w * 2 * Math.PI * 0.9) * hb * ASP * 0.05 * fade;
    tilt = Math.sin(w * 2 * Math.PI * 0.9 + 0.6) * 0.05 * fade;
    y += Math.sin(w * 2 * Math.PI * 1.8) * 0.8 * fade;
  }
  if (t >= T.tuck0 && t < T.down1) {
    y += hb * 0.12 * Math.sin(Math.PI * seg(t, T.tuck0, T.down1));
  }

  let eye: EyeType = "dot";
  if (t >= T.squint0 && t < T.squint1) eye = "happy";
  if (t >= T.content0 && t < T.content1) eye = "content";
  if (t >= T.down0 && t < T.down1) eye = "content";
  let eyeRoll = 0;
  if (t >= T.dip0 && t < T.pop1) eyeRoll = Math.sin(Math.PI * seg(t, T.dip0, T.pop1));
  const blink = (tb: number) => {
    const k = seg(t, tb, tb + 0.12);
    return k > 0 && k < 1 ? 1 - Math.sin(Math.PI * k) * 0.94 : 1;
  };
  const open = Math.min(blink(1.95), blink(T.blink2));

  let lookX = 0;
  let lookY = 0;
  if (t >= T.squint1 && t < T.dip0) lookY = -0.2;
  if (t >= T.pop1 && t < T.content0) { lookX = 0.55; lookY = -0.45; }
  if (t >= T.content0 && t < T.down1) { lookX = -0.3; lookY = 0.6; }
  if (t >= T.down1) {
    const k = E.inOut(seg(t, T.down1, T.down1 + 0.35));
    lookX = lerp(-0.3, 0, k);
    lookY = lerp(0.6, 0, k);
  }

  const handL = t < T.tuck0
    ? E.back(seg(t, T.pop0, T.pop0 + 0.14))
    : 1 - E.easeIn(seg(t, T.tuck0, T.tuck1 - 0.03));
  const handR = t < T.tuck0
    ? E.back(seg(t, T.pop0 + 0.04, T.pop0 + 0.18))
    : 1 - E.easeIn(seg(t, T.tuck0 + 0.03, T.tuck1));
  const wave = t >= T.pop1 && t < T.tuck0 ? t - T.pop1 : -1;

  return {
    hb, x, y, sx, sy, tilt,
    eye, open, eyeRoll,
    lookX, lookY,
    handL, handR, wave,
    badge: E.back(seg(t, T.badge, T.badge + 0.28)),
    tint: 0.6 * E.inOut(seg(t, T.tint0, T.tint1)),
    halo: E.out(seg(t, 0.3, 0.7)),
    haloBlue: seg(t, T.tint0, T.tint1),
    minis: 0,
    fx: 1,
    header: seg(t, 0.35, 0.6),
    card: seg(t, 0.18, 0.45),
    iw, ih,
  };
}

function smallPose(): Pose {
  return {
    hb: EAR_HB,
    x: 320 - SMALL_W / 2 + EAR_X,
    y: EAR_Y,
    sx: 1, sy: 1, tilt: 0,
    eye: "dot", open: 1, eyeRoll: 0,
    lookX: 0, lookY: 0,
    handL: 0, handR: 0, wave: -1,
    badge: 1, tint: 0.6, halo: 0.6, haloBlue: 1,
    minis: 1, fx: 1,
    header: 0, card: 0,
    iw: SMALL_W, ih: SMALL_H,
  };
}

function pose(t: number, tc: number): Pose {
  if (t < tc) return greetPose(Math.min(t, T.end + 10));
  const a = greetPose(tc);
  const b = smallPose();
  const e = E.inOut(seg(t, tc, tc + T.COLLAPSE));
  const p: Pose = { ...a };
  p.iw = lerp(a.iw, b.iw, e);
  p.ih = lerp(a.ih, b.ih, e);
  p.x = lerp(a.x, b.x, e);
  p.y = lerp(a.y, b.y, e);
  p.hb = lerp(a.hb, b.hb, e);
  p.badge = lerp(a.badge, b.badge, e);
  p.tint = lerp(a.tint, b.tint, e);
  p.halo = lerp(a.halo, b.halo, e);
  p.haloBlue = lerp(a.haloBlue, b.haloBlue, e);
  p.header = a.header * (1 - seg(t, tc, tc + 0.1));
  p.card = a.card * (1 - seg(t, tc, tc + 0.18));
  p.handL = a.handL * (1 - seg(t, tc, tc + 0.15));
  p.handR = a.handR * (1 - seg(t, tc, tc + 0.15));
  p.tilt = a.tilt * (1 - e);
  p.sx = lerp(a.sx, 1, e);
  p.sy = lerp(a.sy, 1, e);
  p.eyeRoll = a.eyeRoll * (1 - e);
  const bk = seg(t, tc + 0.14, tc + 0.26);
  p.eye = "dot";
  p.open = bk > 0 && bk < 1 ? 1 - Math.sin(Math.PI * bk) * 0.94 : 1;
  p.lookX = a.lookX * (1 - e);
  p.lookY = a.lookY * (1 - e);
  p.minis = E.back(seg(t, tc + 0.24, tc + 0.42));
  p.fx = 1 - seg(t, tc, tc + 0.2);
  return p;
}

// ── Ocean effects (seeded LCG, seed = 7) ─────────────────────────────────────
//
// Emery arrives the way an octopus would: out of a puff of its own ink, with a
// soft bioluminescent ripple and a few bubbles rising — all in Emery's current
// colours, nothing white and flashy.

interface Blob { a: number; d: number; r: number; t0: number }
interface Bubble { x: number; r: number; t0: number; dur: number; wob: number; ph: number }

const OCEAN = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const ink: Blob[] = Array.from({ length: 11 }, (_, i) => ({
    a: (i / 11) * Math.PI * 2 + (rnd() - 0.5) * 0.5,
    d: 6 + rnd() * 18,
    r: 16 + rnd() * 18,
    t0: rnd() * 0.12,
  }));
  const bubbles: Bubble[] = Array.from({ length: 16 }, () => ({
    x: (rnd() - 0.5) * 150,
    r: 1.4 + rnd() * 3.2,
    t0: 0.25 + rnd() * 1.9,
    dur: 1.1 + rnd() * 0.9,
    wob: 3 + rnd() * 6,
    ph: rnd() * Math.PI * 2,
  }));
  return { ink, bubbles };
})();

/** "#FF8E92" → "255,142,146" */
function rgb255(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// ── Drawing ───────────────────────────────────────────────────────────────────

function rr(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, R: number) {
  const r = Math.max(0, Math.min(R, W / 2, H / 2));
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + W, Y, X + W, Y + H, r);
  x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r);
  x.arcTo(X, Y, X + W, Y, r);
  x.closePath();
}

function drawEmery(x: CanvasRenderingContext2D, p: Pose) {
  const hh = p.hb / 2;
  const hw = hh * ASP;
  if (hh <= 0.4) return;

  // Halo: a soft glow in Emery's own colour, two passes.
  if (p.halo > 0) {
    const c = rgb255(PALETTE.mid);
    for (const [R, alpha] of [[hw * 2.4, 0.16], [hw * 4.0, 0.06]] as const) {
      const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      g.addColorStop(0, `rgba(${c},${alpha * p.halo})`);
      g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g;
      x.beginPath();
      x.arc(p.x, p.y, R, 0, Math.PI * 2);
      x.fill();
    }
  }

  x.save();
  x.translate(p.x, p.y);
  x.rotate(p.tilt);
  x.scale(p.sx, p.sy);

  // The octopus, its head centred in the greeting.
  const R = hh / 0.9;
  x.save();
  x.translate(0, -geometry(R).hy);
  drawSimpleOctopus(x, R, {
    t: performance.now() / 1000,
    lookX: p.lookX,
    lookY: p.lookY - p.eyeRoll * 0.6,
    open: p.open,
    eye: p.eye === "happy" ? "happy" : p.eye === "content" ? "closed" : "oval",
    tint: p.tint,
    tintColor: [0.5, 0.71, 0.92],
    motion: {
      raise: [p.handL * 0.5, 0, 0, 0, 0, p.handR],
      wave: p.wave >= 0 ? 1 : 0,
    },
    outfit: "active",
  });
  x.restore();

  // Activity badge
  if (p.badge > 0.01) {
    const br = hh * 0.3;
    x.save();
    x.translate(hw * 0.78, -hh * 0.72);
    x.scale(p.badge, p.badge);
    x.fillStyle = "#000";
    x.beginPath();
    x.arc(0, 0, br + hh * 0.07, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#3BA0F5";
    x.beginPath();
    x.arc(0, 0, br, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#0B1B3A";
    for (const i of [-1, 0, 1]) {
      x.beginPath();
      x.arc(i * br * 0.5, 0, br * 0.17, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
  }

  x.restore();
}

function drawParticles(x: CanvasRenderingContext2D, t: number, p: Pose) {
  if (!(p.card > 0 || p.fx < 1)) return;
  const fade = p.fx * Math.max(p.card, p.fx < 1 ? p.fx : 0);

  // 1. Ink puff: Emery comes out of its own ink, which spreads and thins out.
  const deep = rgb255(PALETTE.deep);
  for (const b of OCEAN.ink) {
    const k = seg(t, b.t0, b.t0 + 1.0);
    if (k <= 0 || k >= 1) continue;
    const spread = E.out(k);
    const cx = C0.x + Math.cos(b.a) * (b.d + spread * 60);
    const cy = C0.y + Math.sin(b.a) * (b.d + spread * 60) * 0.45;
    const r = b.r * (0.6 + spread * 1.6);
    const alpha = 0.32 * (1 - k) * (k < 0.1 ? k / 0.1 : 1) * fade;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${deep},${alpha})`);
    g.addColorStop(1, `rgba(${deep},0)`);
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
  }

  // 2. A bioluminescent ripple: three soft rings in Emery's colour.
  const mid = rgb255(PALETTE.mid);
  for (const t0 of [0.18, 0.4, 0.62]) {
    const k = seg(t, t0, t0 + 1.2);
    if (k <= 0 || k >= 1) continue;
    const rx = lerp(30, 300, E.out(k));
    const alpha = 0.38 * (1 - k) * (k < 0.08 ? k / 0.08 : 1) * fade;
    x.strokeStyle = `rgba(${mid},${alpha})`;
    x.lineWidth = lerp(3, 1, k);
    x.beginPath();
    x.ellipse(C0.x, C0.y + 6, rx, rx * 0.3, 0, 0, Math.PI * 2);
    x.stroke();
  }

  // 3. Bubbles rising past Emery.
  const top = rgb255(PALETTE.top);
  for (const b of OCEAN.bubbles) {
    const k = seg(t, b.t0, b.t0 + b.dur);
    if (k <= 0 || k >= 1) continue;
    const by = lerp(150, 20, E.out(k));
    const bx = C0.x + b.x + Math.sin(b.ph + k * 7) * b.wob;
    const alpha = 0.7 * (k < 0.15 ? k / 0.15 : 1) * (1 - Math.max(0, k - 0.75) / 0.25) * fade;
    x.strokeStyle = `rgba(${top},${alpha})`;
    x.lineWidth = 1;
    x.beginPath();
    x.arc(bx, by, b.r, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = `rgba(${top},${alpha * 0.18})`;
    x.fill();
    // The little shine every bubble has.
    x.fillStyle = `rgba(255,255,255,${alpha * 0.55})`;
    x.beginPath();
    x.arc(bx - b.r * 0.35, by - b.r * 0.35, Math.max(0.5, b.r * 0.28), 0, Math.PI * 2);
    x.fill();
  }
}

const MINI_COLORS = ["#E86A6A", "#3E86E0", "#EFAE5A", "#8C73F2"];

function drawMinis(x: CanvasRenderingContext2D, alpha: number) {
  if (alpha <= 0.01) return;
  const cx = 320 + SMALL_W / 2 - 27;
  const cy = 16;
  const sp = 6;
  const offsets: [number, number][] = [[-sp, -sp], [sp, -sp], [-sp, sp], [sp, sp]];
  offsets.forEach(([dx, dy], i) => {
    x.save();
    x.translate(cx + dx, cy + dy);
    x.scale(alpha, alpha);
    drawSimpleOctopus(x, 4.2, { t: performance.now() / 1000, solid: hexToRGB(MINI_COLORS[i]), detailed: false });
    x.restore();
  });
}

// ── Controller ────────────────────────────────────────────────────────────────

/**
 * Runs the greeting animation on its own canvas. `onComplete` fires once at
 * T.end (or right after the collapse when interrupted) so the FSM can move on.
 */
export class Greeting {
  private startMs = 0;
  private tc = Number.POSITIVE_INFINITY;
  private fired = false;
  private timers: number[] = [];

  onComplete: (() => void) | null = null;

  start() {
    this.startMs = performance.now();
    this.tc = Number.POSITIVE_INFINITY;
    this.fired = false;
    this.cancelTimers();
    this.timers.push(
      window.setTimeout(() => Sound.play("greet"), T.pop0 * 1000),
      window.setTimeout(() => Sound.play("blip"), T.badge * 1000),
      window.setTimeout(() => this.fire(), (T.end + 0.05) * 1000),
    );
  }

  /** Mouse entered the island during the greeting — hold it open. */
  hover() {
    if (this.tc >= T.autoLeave) this.tc = Number.POSITIVE_INFINITY;
  }

  /** Mouse left — collapse from now. */
  interrupt() {
    const t = (performance.now() - this.startMs) / 1000;
    if (!Number.isFinite(this.tc) || this.tc > t) this.tc = t;
    this.cancelTimers();
  }

  get elapsed(): number {
    return (performance.now() - this.startMs) / 1000;
  }

  get done(): boolean {
    return this.fired;
  }

  private fire() {
    if (this.fired) return;
    this.fired = true;
    this.cancelTimers();
    this.onComplete?.();
  }

  private cancelTimers() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
  }

  draw(x: CanvasRenderingContext2D) {
    const t = this.elapsed;
    if (!this.fired && t >= T.end && this.tc >= T.autoLeave) this.fire();

    const p = pose(t, this.tc);
    x.clearRect(0, 0, 640, 150);

    if (p.card > 0) {
      x.save();
      x.globalAlpha = p.card;
      rr(x, CARD.x, CARD.y, CARD.w, CARD.h, CARD_R);
      x.fillStyle = "#141518";
      x.fill();
      x.restore();

      x.save();
      rr(x, CARD.x, CARD.y, CARD.w, CARD.h, CARD_R);
      x.clip();
      drawParticles(x, t, p);
      x.restore();
    } else if (Number.isFinite(this.tc) && t >= this.tc) {
      drawParticles(x, t, p);
    }

    drawMinis(x, p.minis);
    drawEmery(x, p);
  }
}
