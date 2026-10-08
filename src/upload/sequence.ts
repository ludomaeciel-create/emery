// The drop choreography: Emery swims for it, the way a real octopus moves.
//
// While you drag a file over the island, Emery floats under it, bobbing and
// drifting left and right to stay below it, eyes locked on the file. When you
// let go the file pops up out of your hand; Emery fills its body with water,
// then squeezes and jets after it — head first, tentacles streaming behind,
// a trail of bubbles — opens all its arms to grab it, wraps it up, and drifts
// back down like a parachute. Then it swims the file along the upload bar in
// little jet pulses and comes back holding it for the "what now?" card.
//
// The engine is pure arithmetic: it owns no DOM and draws nothing. `frame()`
// hands the canvas everything it needs for one frame. All coordinates are
// island points (the island is 640 × 176).

export const USC = {
  W: 640,
  ISL_H: 176,
  CARD_X: 10,
  CARD_Y: 42,
  CARD_W: 620,
  CARD_H: 124,
  CARD_R: 20,
  REST_X: 140,
  REST_Y: 106,
  /** Emery's size unit (R) in the drop scene. */
  R: 26,
  /** Smaller Emery carrying the file along the bar. */
  R_CARRY: 16,
  FOLLOW_MIN: 60,
  FOLLOW_MAX: 580,
  TEXT_X: 196,
  TEXT_Y: 94,
  BAR_X0: 46,
  BAR_X1: 520,
  BAR_Y: 112,
  CHOOSE_X: 60,
  CHOOSE_Y: 108,
  LOCK_IN: 70,
  LOCK_OUT: 110,
  // Timeline, in seconds on the reference clock (drop = 1.95).
  T_DROP: 1.95,
  /** The file leaves the hand and flies; Emery crouches, then dashes. */
  T_DASH: 2.05,
  /** Emery leaves the ground. */
  T_DIVE: 2.17,
  /** File and Emery meet. */
  T_CATCH: 2.37,
  /** Back on the ground: squash and dust. */
  T_LAND: 2.57,
  T_SETTLE: 2.95,
  T_SHRINK_END: 3.3,
  T_BAR_IN: 3.05,
  T_PROG_START: 3.3,
  DT: 1 / 240,
  /** Entry offset: gives 0.40 s of following before the drop. */
  ENTRY_T_REF: 1.95 - 0.4,
} as const;

// ── Easing ──────────────────────────────────────────────────────────────────

export const eOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const eIn = (t: number) => t * t * t;
export const eInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const eBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Progress curve of the upload bar: quick to 60 %, an unhurried middle, then a
 * last push.
 */
export function uploadProgressCurve(u: number): number {
  if (u < 0.4) return 0.6 * eOut(u / 0.4);
  if (u < 0.85) return 0.6 + 0.32 * eInOut((u - 0.4) / 0.45);
  return 0.92 + 0.08 * eIn((u - 0.85) / 0.15);
}

export function progressAt(t: number, progStart: number, progEnd: number): number {
  return t < progStart ? 0 : uploadProgressCurve(seg(t, progStart, progEnd));
}

// ── Spring ──────────────────────────────────────────────────────────────────

class USSpring {
  vel = 0;
  constructor(public v: number) {}

  step(target: number, response: number, damping: number, dt: number) {
    const k = Math.pow((2 * Math.PI) / response, 2);
    const c = 2 * damping * Math.sqrt(k);
    const a = k * (target - this.v) - c * this.vel;
    this.vel += a * dt;
    this.v += this.vel * dt;
  }
}

// ── Frame ───────────────────────────────────────────────────────────────────

export type UploadEyeShape = "pill" | "focus" | "content" | "wide";

export interface UploadFrame {
  t: number;
  cursorX: number;
  cursorY: number;
  /** Emery's middle, size unit, squash and lean. */
  x: number;
  y: number;
  R: number;
  sx: number;
  sy: number;
  tilt: number;
  /** 0…1 keeper crouch (body low, tentacles planted wide). */
  crouch: number;
  /** 0…1 tentacles raised towards the file. */
  reach: number;
  /** 0…1 all tentacles flung wide (the dive). */
  spread: number;
  /** 0…1 two arms wrapped round the caught file. */
  hug: number;
  /** Tentacle gait: speed and size of the sway (running vs. idle). */
  gaitSpeed: number;
  gaitAmp: number;
  eye: UploadEyeShape;
  lookX: number;
  lookY: number;
  /** The file: free (in the air / in the hand) or held against Emery. */
  fileX: number;
  fileY: number;
  fileScale: number;
  fileRot: number;
  fileHeld: boolean;
  /** Carried above the head like a trophy (on the upload bar). */
  fileOverhead: boolean;
  fileVisible: boolean;
  /** Bubble trail behind a swim: strength, and the way Emery is heading. */
  speedLines: number;
  runDir: number;
  /** Unit vector Emery swims along (the trail goes the other way). */
  headX: number;
  headY: number;
  /** 0…1 tentacles streamlined behind the body (the jet). */
  stream: number;
  /** Seconds since landing (dust puff), or -1. */
  dust: number;
  /** Sparkles after the catch, 0…1 through their life, or -1. */
  sparkle: number;
  zoneOver: boolean;
  zoneAlpha: number;
  textAlpha: number;
  barReveal: number;
  barAlpha: number;
  progress: number;
  flash: number;
  check: number;
  greenWash: number;
  chooseAlpha: number;
  progEnd: number;
  growStart: number;
  growEnd: number;
}

function restFrame(): UploadFrame {
  return {
    t: 0,
    cursorX: 600,
    cursorY: 280,
    x: USC.REST_X,
    y: USC.REST_Y,
    R: USC.R,
    sx: 1,
    sy: 1,
    tilt: 0,
    crouch: 0,
    reach: 0,
    spread: 0,
    hug: 0,
    gaitSpeed: 1.5,
    gaitAmp: 0.16,
    eye: "pill",
    lookX: 0,
    lookY: 0,
    fileX: 600,
    fileY: 280,
    fileScale: 1,
    fileRot: 0,
    fileHeld: false,
    fileOverhead: false,
    fileVisible: true,
    speedLines: 0,
    runDir: 1,
    headX: 1,
    headY: 0,
    stream: 0,
    dust: -1,
    sparkle: -1,
    zoneOver: false,
    zoneAlpha: 1,
    textAlpha: 1,
    barReveal: 0,
    barAlpha: 0,
    progress: 0,
    flash: 0,
    check: 0,
    greenWash: 0,
    chooseAlpha: 0,
    progEnd: USC.T_PROG_START + 2.4,
    growStart: USC.T_PROG_START + 2.4 + 0.25,
    growEnd: USC.T_PROG_START + 2.4 + 0.7,
  };
}

// ── Engine ──────────────────────────────────────────────────────────────────

class UploadSequence {
  uploadDuration = 2.4;

  get progEnd() {
    return USC.T_PROG_START + this.uploadDuration;
  }
  get growStart() {
    return this.progEnd + 0.25;
  }
  get growEnd() {
    return this.progEnd + 0.7;
  }

  isActive = false;

  cursorX = 600;
  cursorY = 280;

  private entryWall = 0;
  private dropWall: number | null = null;

  private t = 0;
  private bx = new USSpring(USC.REST_X);
  private lean = 0;
  private locked = false;
  private entered = -9;

  private prevX = 600;
  private prevY = 280;
  private prevT = 0;
  private speed = 0;

  /** Where Emery stood, the file was released and the catch happens. */
  private dropFromX: number = USC.REST_X;
  private releaseX = 0;
  private releaseY = 0;
  private catchX: number = USC.REST_X;
  private catchY = 70;

  private now(): number {
    return performance.now() / 1000;
  }

  // ── Session lifecycle ─────────────────────────────────────────────────────

  /** A file entered the island. Coordinates are island points. */
  enterZone(x: number, y: number) {
    const now = this.now();
    this.cursorX = x;
    this.cursorY = y;
    this.prevX = x;
    this.prevY = y;
    this.prevT = now;
    this.speed = 0;

    this.t = USC.ENTRY_T_REF;
    this.entered = USC.ENTRY_T_REF;
    this.bx = new USSpring(USC.REST_X);
    this.lean = 0;
    this.locked = false;

    this.entryWall = now;
    this.dropWall = null;
    this.isActive = true;
  }

  updateCursor(x: number, y: number) {
    const now = this.now();
    const dt = now - this.prevT;
    if (dt > 0.001) this.speed = Math.hypot(x - this.prevX, y - this.prevY) / dt;
    this.prevX = x;
    this.prevY = y;
    this.prevT = now;
    this.cursorX = x;
    this.cursorY = y;
  }

  /** The island stays open, so leaving the zone changes nothing. */
  exitZone() {}

  performDrop(uploadDuration: number) {
    this.uploadDuration = uploadDuration;
    this.dropWall = this.now();
    this.t = USC.T_DROP;
    this.dropFromX = this.bx.v;
    this.releaseX = this.cursorX;
    this.releaseY = this.cursorY + 14;
    // The catch happens up in the card, a little towards where the file flies.
    this.catchX = clamp(this.cursorX, USC.FOLLOW_MIN + 10, USC.FOLLOW_MAX - 10);
    this.catchY = clamp(this.cursorY - 6, 64, 86);
  }

  deactivate() {
    this.isActive = false;
    this.dropWall = null;
  }

  private tRef(): number {
    if (!this.isActive) return 0;
    const now = this.now();
    if (this.dropWall != null) return USC.T_DROP + Math.max(0, now - this.dropWall);
    return USC.ENTRY_T_REF + Math.max(0, now - this.entryWall);
  }

  get dropped(): boolean {
    return this.dropWall != null;
  }

  /** Seconds since the drop, or null while still dragging. */
  sinceDrop(): number | null {
    return this.dropWall == null ? null : this.now() - this.dropWall;
  }

  frame(): UploadFrame {
    if (!this.isActive) return restFrame();
    const t = this.tRef();
    this.simulateTo(t);
    return this.computeFrame(t);
  }

  // ── Simulation (only the dragging part is physical) ───────────────────────

  private simulateTo(target: number) {
    if (target - this.t > 2) this.t = target - 2;
    while (this.t < target - 1e-10) {
      const dt = Math.min(USC.DT, target - this.t);
      this.stepOnce(dt);
      this.t += dt;
    }
  }

  private stepOnce(dt: number) {
    if (this.dropWall != null) return;
    const dist = Math.hypot(this.cursorX - this.bx.v, this.cursorY - USC.REST_Y);
    if (!this.locked && dist < USC.LOCK_IN && this.speed < 220) this.locked = true;
    if (this.locked && dist > USC.LOCK_OUT) this.locked = false;
    const tx = clamp(this.cursorX, USC.FOLLOW_MIN, USC.FOLLOW_MAX);
    // A keeper shuffles: quick, a little overshoot.
    this.bx.step(tx, this.locked ? 0.2 : 0.32, 0.62, dt);
    const leanTarget = clamp(this.bx.vel * 0.0016, -0.2, 0.2);
    this.lean = lerp(this.lean, leanTarget, 1 - Math.pow(0.0005, dt));
  }

  // ── Frame computation ─────────────────────────────────────────────────────

  private computeFrame(t: number): UploadFrame {
    const f = restFrame();
    f.t = t;
    f.cursorX = this.cursorX;
    f.cursorY = this.cursorY;
    const progEnd = this.progEnd;
    const growStart = this.growStart;
    const growEnd = this.growEnd;
    f.progEnd = progEnd;
    f.growStart = growStart;
    f.growEnd = growEnd;

    const isDragging = this.dropWall == null;
    const entered = this.entered >= 0 ? this.entered : 1e9;

    if (isDragging) {
      // Floating under the file: a slow bob, drifting after it, tentacles
      // rippling; moving fast, it leans into the swim and leaves bubbles.
      const k = eBack(seg(t, entered, entered + 0.35));
      const run = clamp(Math.abs(this.bx.vel) / 260, 0, 1);
      f.x = this.bx.v;
      f.crouch = 0;
      f.y = USC.REST_Y - 4 * clamp(k, 0, 1) + 3 * Math.sin(t * 2.4);
      const breathe = Math.sin(t * 2.4 + 0.8);
      f.sy = 1 + 0.03 * breathe;
      f.sx = 1 - 0.02 * breathe;
      f.tilt = this.lean * 1.6;
      f.reach = this.locked ? 0.45 + 0.1 * Math.sin(t * 5) : 0.15;
      f.gaitSpeed = lerp(2.2, 5, run);
      f.gaitAmp = lerp(0.3, 0.42, run);
      f.stream = run * 0.6;
      f.eye = this.locked ? "focus" : "pill";
      f.speedLines = run > 0.45 ? (run - 0.45) / 0.55 : 0;
      f.runDir = Math.sign(this.bx.vel) || 1;
      f.headX = f.runDir;
      f.headY = 0;
      f.fileX = this.cursorX;
      f.fileY = this.cursorY + 14;
      f.lookX = clamp((f.fileX - f.x) / 200, -1, 1);
      f.lookY = clamp((f.fileY - f.y) / 120, -1, 1);
      f.zoneOver = t >= entered;
      f.greenWash = f.zoneOver ? 0.22 : 0;
      f.textAlpha = Math.abs(f.x - (USC.TEXT_X + 90)) < 120 ? 0.3 : 1;
      return f;
    }

    // ── After the drop ────────────────────────────────────────────────────
    const fromX = this.dropFromX;
    const cx = this.catchX;
    const cy = this.catchY;
    const dir = Math.sign(cx - fromX) || 1;
    f.runDir = dir;

    // The file: pops out of the hand in an arc to the catch point.
    if (t < USC.T_CATCH) {
      const s = seg(t, USC.T_DROP, USC.T_CATCH);
      f.fileX = lerp(this.releaseX, cx, eOut(s));
      f.fileY = lerp(this.releaseY, cy, s) - 34 * Math.sin(Math.PI * s);
      f.fileRot = 0.9 * s * -dir;
      f.fileScale = 1;
    }

    // Emery.
    const startY = USC.REST_Y - 4;
    const endY = cy + USC.R * 0.75;
    // Head first towards the file: the body turns so its top faces the way it
    // swims. The file is always caught up in the card, so the swim always has
    // some upward push — without it, a file dropped right above Emery would
    // send it tumbling sideways.
    const dxSwim = cx - fromX;
    const dySwim = Math.min(endY - startY, -36);
    const lean = clamp(Math.atan2(dxSwim, -dySwim), -0.8, 0.8);
    const len = Math.hypot(dxSwim, dySwim) || 1;
    f.headX = dxSwim / len;
    f.headY = dySwim / len;
    let x: number = fromX;
    let y: number = startY;
    let sx = 1;
    let sy = 1;
    let tilt = 0;
    if (t < USC.T_DASH) {
      // Filling up: the body swells with water, arms gather in.
      const k = eOut(seg(t, USC.T_DROP, USC.T_DASH));
      sx = lerp(1, 1.12, k);
      sy = lerp(1, 1.12, k);
      tilt = lean * 0.4 * k;
      f.reach = 0.2;
      f.crouch = 0.35 * k;
      f.eye = "focus";
    } else if (t < USC.T_CATCH) {
      // The jet: squeeze, shoot head first, tentacles streaming, bubbles behind.
      const k = seg(t, USC.T_DASH, USC.T_CATCH);
      const along = eOut(k);
      x = lerp(fromX, cx, along);
      // A slight curve up, like a real push through water.
      y = lerp(startY, endY, along) - 10 * Math.sin(Math.PI * along);
      // Two pulses: the big squeeze, then a smaller one halfway.
      const pulse = Math.max(Math.sin(Math.PI * seg(k, 0, 0.45)), 0.55 * Math.sin(Math.PI * seg(k, 0.5, 0.85)));
      sx = lerp(1, 0.76, pulse);
      sy = lerp(1, 1.24, pulse);
      // Upright again just before the catch.
      tilt = lean * (1 - seg(k, 0.7, 1));
      f.stream = 1 - seg(k, 0.65, 0.95);
      f.spread = eOut(seg(k, 0.7, 1));
      f.reach = 0.5 + 0.5 * seg(k, 0.7, 1);
      f.gaitSpeed = 9;
      f.gaitAmp = 0.12;
      f.speedLines = 1 - seg(k, 0.7, 1);
      f.eye = k > 0.7 ? "wide" : "focus";
    } else if (t < USC.T_SETTLE) {
      // Caught! Arms wrap round the file and Emery drifts down like a parachute.
      const k = seg(t, USC.T_CATCH, USC.T_SETTLE);
      x = cx;
      y = lerp(endY, USC.REST_Y - 4, eInOut(k));
      const flutter = Math.sin(t * 14) * (1 - k);
      sx = 1 + 0.05 * flutter;
      sy = 1 - 0.04 * flutter;
      f.spread = 0.55 * (1 - eOut(k));
      f.hug = eOut(seg(k, 0, 0.4));
      f.reach = 0.3 * (1 - k);
      f.gaitSpeed = 4;
      f.gaitAmp = 0.35;
      f.eye = "content";
      // A puff of bubbles where the catch happened.
      f.dust = t - USC.T_CATCH;
    }
    if (t >= USC.T_CATCH) f.sparkle = seg(t, USC.T_CATCH, USC.T_CATCH + 0.7);

    // Carry the file to the bar, run along it, then come back for the choice.
    let R: number = USC.R;
    if (t >= USC.T_SETTLE) {
      const k = eInOut(seg(t, USC.T_SETTLE, USC.T_SHRINK_END));
      const barStandY = USC.BAR_Y - USC.R_CARRY * 1.05;
      x = lerp(cx, USC.BAR_X0, k);
      y = lerp(USC.REST_Y, barStandY, k);
      R = lerp(USC.R, USC.R_CARRY, k);
      sx = 1;
      sy = 1;
      f.hug = 1;
      if (t >= USC.T_PROG_START) {
        const p = progressAt(t, USC.T_PROG_START, progEnd);
        const v = (progressAt(t + 0.01, USC.T_PROG_START, progEnd) - p) / 0.01;
        x = lerp(USC.BAR_X0, USC.BAR_X1, p);
        // Swimming along the bar in little jet pulses.
        const speed = clamp(v * 1.5, 0, 1);
        const pulse = Math.max(0, Math.sin(t * 9));
        y = barStandY - 2 - 2 * pulse * speed;
        sx = 1 - 0.12 * pulse * speed;
        sy = 1 + 0.12 * pulse * speed;
        f.gaitSpeed = lerp(2, 7, speed);
        f.gaitAmp = lerp(0.25, 0.18, speed);
        f.stream = 0.7 * speed;
        f.speedLines = clamp((v - 0.3) * 2, 0, 1) * 0.7;
        f.runDir = 1;
        f.headX = 1;
        f.headY = 0;
        tilt = 0.5 * speed;
      }
      if (t >= progEnd) {
        // Made it: a happy little twirl up at the end of the bar.
        x = USC.BAR_X1;
        y = barStandY - 10 * Math.sin(Math.PI * seg(t, progEnd, progEnd + 0.3));
        f.reach = Math.sin(Math.PI * seg(t, progEnd, progEnd + 0.4));
        f.eye = "content";
        tilt = 0;
      }
      if (t >= growStart) {
        const g = eInOut(seg(t, growStart, growEnd));
        x = lerp(USC.BAR_X1, USC.CHOOSE_X, g);
        y = lerp(barStandY, USC.CHOOSE_Y, g);
        R = lerp(USC.R_CARRY, USC.R, eBack(seg(t, growStart, growEnd)));
        f.reach = 0;
        f.eye = t > growEnd ? "pill" : "content";
      }
    }
    f.x = x;
    f.y = y;
    f.R = R;
    f.sx = sx;
    f.sy = sy;
    f.tilt = tilt;

    // Once caught the file rides with Emery, held in front of its body.
    if (t >= USC.T_CATCH) {
      f.fileHeld = true;
      f.fileScale = (R / USC.R) * 0.72;
      f.fileX = x;
      f.fileY = y + R * 0.15;
      f.fileRot = 0;
      // On the bar: arms up, file overhead, like carrying a trophy.
      if (t >= USC.T_SETTLE + 0.12 && t < growStart + 0.2) {
        f.fileOverhead = true;
        f.hug = 0;
        f.reach = Math.max(f.reach, 0.95);
      }
    }

    f.lookX = t < USC.T_CATCH ? clamp((f.fileX - x) / 160, -1, 1) : 0.25;
    f.lookY = t < USC.T_CATCH ? clamp((f.fileY - y) / 100, -1, 1) : 0;

    // Content alphas.
    f.zoneOver = t < USC.T_SETTLE;
    f.zoneAlpha = 1 - seg(t, USC.T_SETTLE - 0.1, USC.T_SETTLE + 0.15);
    f.textAlpha = f.zoneAlpha * 0.3;
    f.barReveal =
      eOut(seg(t, USC.T_BAR_IN, USC.T_BAR_IN + 0.25)) * (1 - seg(t, growStart, growStart + 0.2));
    f.barAlpha =
      seg(t, USC.T_BAR_IN + 0.05, USC.T_BAR_IN + 0.25) * (1 - seg(t, growStart, growStart + 0.2));
    f.progress = progressAt(t, USC.T_PROG_START, progEnd);
    f.flash = t >= progEnd ? Math.sin(Math.PI * seg(t, progEnd, progEnd + 0.3)) : 0;
    f.check = t >= progEnd ? eBack(seg(t, progEnd, progEnd + 0.25)) : 0;

    let uploadGreen = 0;
    if (t >= USC.T_PROG_START) {
      const flashExtra = t >= progEnd ? 0.2 * Math.sin(Math.PI * seg(t, progEnd, progEnd + 0.4)) : 0;
      uploadGreen = (f.progress * 0.5 + flashExtra) * (1 - seg(t, growEnd, growEnd + 0.6));
    }
    f.greenWash = Math.max(f.zoneOver ? 0.22 : 0, uploadGreen);
    f.chooseAlpha = seg(t, growStart + 0.15, growEnd);
    return f;
  }
}

export const UploadSeq = new UploadSequence();
