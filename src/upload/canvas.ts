// The upload canvas: Emery catches your file like a goalkeeper.
//
// While the sequence engine is active this canvas draws the whole island body:
// card, dashed drop frame, drop text, progress bar, the choose card, Emery and
// the file being sucked in. The island's own Emery is hidden for the duration,
// because this canvas draws its own.

import { State } from "../core/state";
import { t as tr } from "../core/i18n";
import {
  PALETTE, REST, bodyFill, drawTentacles, floorShadow, geometry, glossyEye, headPath, shadeHead, suckerColors,
} from "../pal/octopus";
import { drawOutfit } from "../pal/outfits";
import {
  USC, eOut, lerp, progressAt,
  type UploadEyeShape, type UploadFrame,
} from "./sequence";

const FONT = 'system-ui, "Segoe UI Variable Text", "Segoe UI", sans-serif';

/** Mirrors the reference `rr()`: a rounded rect, radius clamped to the box. */
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left",
) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  // Leading / centre / trailing anchors are vertically centred.
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}

export interface UploadCanvasActions {
  /** Primary button — hand the file to the chat. */
  ask(): void;
  /** Secondary button. */
  cancel(): void;
}

export class UploadCanvas {
  /** Wrapper holding the canvas and the two invisible choose buttons. */
  readonly el: HTMLElement;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private overlay: HTMLElement;
  private sizedFor = 0;

  constructor(actions: UploadCanvasActions) {
    this.canvas = document.createElement("canvas");
    this.canvas.id = "upload-canvas";

    // Invisible hit areas at the reference button positions. The labels are
    // painted on the canvas; these only catch the click.
    const mk = (x: number, w: number, onclick: () => void) => {
      const b = document.createElement("button");
      b.className = "upload-hit";
      b.style.left = `${x}px`;
      b.style.top = "113px";
      b.style.width = `${w}px`;
      b.style.height = "26px";
      b.addEventListener("click", onclick);
      return b;
    };
    this.overlay = document.createElement("div");
    this.overlay.id = "upload-overlay";
    this.overlay.append(mk(114, 168, actions.ask), mk(290, 120, actions.cancel));

    this.el = document.createElement("div");
    this.el.id = "upload-layer";
    this.el.append(this.canvas, this.overlay);

    this.ctx = this.canvas.getContext("2d");
  }

  /** `wallTime` in seconds drives the marching dashes. */
  draw(f: UploadFrame, wallTime: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.sizedFor !== dpr) {
      this.sizedFor = dpr;
      this.canvas.width = Math.round(USC.W * dpr);
      this.canvas.height = Math.round(USC.ISL_H * dpr);
      this.canvas.style.width = `${USC.W}px`;
      this.canvas.style.height = `${USC.ISL_H}px`;
    }
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, USC.W, USC.ISL_H);

    this.drawScene(ctx, f, wallTime);

    // The buttons only exist once the choose card has faded in.
    this.overlay.style.display = f.chooseAlpha > 0.5 ? "block" : "none";
  }

  // ── Scene ─────────────────────────────────────────────────────────────────

  private drawScene(ctx: CanvasRenderingContext2D, f: UploadFrame, wallTime: number) {
    // Island background.
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, USC.W, USC.ISL_H);

    // Card.
    ctx.save();
    rr(ctx, USC.CARD_X, USC.CARD_Y, USC.CARD_W, USC.CARD_H, USC.CARD_R);
    ctx.clip();
    ctx.fillStyle = "#0D0E10";
    ctx.fillRect(USC.CARD_X, USC.CARD_Y, USC.CARD_W, USC.CARD_H);

    // Green glow, fanning up from the bottom edge of the card.
    if (f.greenWash > 0) {
      const gx = USC.CARD_X + USC.CARD_W / 2;
      const gy = USC.CARD_Y + USC.CARD_H;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, USC.CARD_H * 1.5);
      g.addColorStop(0, `rgba(40,212,130,${f.greenWash * 0.9})`);
      g.addColorStop(0.55, `rgba(40,212,130,${f.greenWash * 0.3})`);
      g.addColorStop(1, "rgba(40,212,130,0)");
      ctx.fillStyle = g;
      ctx.fillRect(USC.CARD_X, USC.CARD_Y, USC.CARD_W, USC.CARD_H);
    }
    ctx.restore();

    // Dashed border, marching left to right at ~20 pt/s.
    if (f.zoneAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = f.zoneAlpha;
      ctx.strokeStyle = f.zoneOver ? "rgba(52,212,153,0.55)" : "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -wallTime * 20;
      rr(ctx, USC.CARD_X + 0.75, USC.CARD_Y + 0.75, USC.CARD_W - 1.5, USC.CARD_H - 1.5, USC.CARD_R - 0.5);
      ctx.stroke();
      ctx.restore();
    }

    if (f.zoneAlpha > 0 && f.textAlpha > 0) this.drawDropText(ctx, f);
    if (f.barAlpha > 0 || f.barReveal > 0) this.drawProgressBar(ctx, f);
    if (f.chooseAlpha > 0) this.drawChoose(ctx, f);

    this.drawEmery(ctx, f);
    if (f.fileVisible) this.drawFile(ctx, f);
  }

  // ── Drop zone text and chips ──────────────────────────────────────────────

  private drawDropText(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    ctx.save();
    ctx.globalAlpha = f.textAlpha;
    text(ctx, tr("drop.title"), USC.TEXT_X, USC.TEXT_Y - 4, `500 13px ${FONT}`, "#D5D7DB");

    let cx = USC.TEXT_X;
    for (const chip of tr("drop.tags").split(",")) {
      // Chips are measured roughly, so the row lines up.
      const w = chip.length * 6.5 + 16;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      rr(ctx, cx, USC.TEXT_Y + 9, w, 18, 9);
      ctx.fill();
      text(ctx, chip, cx + 8, USC.TEXT_Y + 18, `500 11px ${FONT}`, "#B9BDC4");
      cx += w + 6;
    }
    ctx.restore();
  }

  // ── Progress bar ──────────────────────────────────────────────────────────

  private drawProgressBar(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    ctx.save();
    ctx.globalAlpha = Math.max(f.barAlpha, 0.001);

    const x0 = USC.BAR_X0;
    const x1 = USC.BAR_X1;
    const by = USC.BAR_Y;
    const barLen = (x1 - x0) * f.barReveal;

    const name = State.droppedFile?.name ?? "file";
    // Below the bar: Emery runs along the top of it.
    const ty = by + 24;
    text(ctx, tr("drop.uploading", { name }), x0, ty, `500 12.5px ${FONT}`, "#A9ADB5");

    if (f.check > 0) {
      ctx.save();
      ctx.translate(x1 - 8, ty);
      ctx.scale(f.check, f.check);
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#34D399";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3.6, 0.2);
      ctx.lineTo(-1, 2.8);
      ctx.lineTo(3.8, -2.6);
      ctx.strokeStyle = "#07130E";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();
    } else {
      text(ctx, `${Math.round(f.progress * 100)} %`, x1, ty, `500 12.5px ${FONT}`, "#A9ADB5", "right");
    }

    // Track.
    if (barLen > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      rr(ctx, x0, by - 3, barLen, 6, 3);
      ctx.fill();
    }

    // Fill.
    const fx = lerp(x0, x1, f.progress);
    if (fx > x0 + 1) {
      const flashGreen = `rgb(${Math.round(lerp(52, 110, f.flash))},${Math.round(
        lerp(211, 231, f.flash),
      )},${Math.round(lerp(153, 183, f.flash))})`;
      const g = ctx.createLinearGradient(x0, 0, fx, 0);
      g.addColorStop(0, "#1FA87A");
      g.addColorStop(1, flashGreen);
      ctx.fillStyle = g;
      rr(ctx, x0, by - 3, fx - x0, 6, 3);
      ctx.fill();
    }

    // Glow trail, its length driven by how fast the bar is moving.
    if (f.progress > 0.01 && f.progress < 1) {
      const v =
        (progressAt(f.t + 0.01, USC.T_PROG_START, f.progEnd) -
          progressAt(f.t, USC.T_PROG_START, f.progEnd)) / 0.01;
      const tl = Math.max(8, Math.min(34, 8 + v * 40));
      const g = ctx.createLinearGradient(fx - tl, 0, fx, 0);
      g.addColorStop(0, "rgba(52,212,153,0)");
      g.addColorStop(1, "rgba(110,231,183,0.6)");
      ctx.save();
      ctx.filter = "blur(3px)";
      ctx.fillStyle = g;
      rr(ctx, fx - tl, by - 4, tl, 8, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ── Choose card ───────────────────────────────────────────────────────────

  private drawChoose(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    ctx.save();
    ctx.globalAlpha = f.chooseAlpha;
    ctx.translate(0, (1 - f.chooseAlpha) * 4);

    const name = State.droppedFile?.name ?? "file";
    text(ctx, tr("drop.ready", { name }), 114, 80, `600 14px ${FONT}`, "#F5F6F8");
    text(ctx, tr("choose.sub"), 114, 100, `400 12.5px ${FONT}`, "#9398A1");

    ctx.fillStyle = "#F5F6F8";
    rr(ctx, 114, 113, 168, 26, 13);
    ctx.fill();
    text(ctx, tr("choose.ask"), 198, 126, `500 12.5px ${FONT}`, "#0B0C0E", "center");

    ctx.fillStyle = "rgba(255,255,255,0.09)";
    rr(ctx, 290, 113, 120, 26, 13);
    ctx.fill();
    text(ctx, tr("btn.cancel"), 350, 126, `500 12.5px ${FONT}`, "#F1F2F4", "center");
    ctx.restore();
  }

  // ── Emery the keeper ──────────────────────────────────────────────────────

  private drawEmery(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    const R = f.R;
    const g = geometry(R);
    const now = performance.now() / 1000;

    // Shadow on the "pitch" while Emery is full size.
    if (R > USC.R * 0.8) {
      const ground = USC.REST_Y + R * 1.15;
      const lift = Math.max(0, Math.min(0.5, (ground - (f.y + R * 1.12)) / 70));
      floorShadow(ctx, f.x, ground, R, lift);
    }

    if (f.speedLines > 0.02) this.drawSpeedLines(ctx, f, now);

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.tilt);
    ctx.scale(f.sx, f.sy);

    const pose = { R, rx: g.rx, ry: g.ry, hy: g.hy, yaw: f.lookX * 0.55, pitch: f.lookY * 0.35, t: now };
    drawOutfit(ctx, "back", pose);

    // Tentacles: planted wide in the crouch, outer pair up and ready, all eight
    // (well, six drawn) flung wide in the dive.
    const s = f.spread;
    const r = f.reach;
    const raise = [
      Math.max(s, r * 0.8), Math.max(s * 0.75, r * 0.35), s * 0.3,
      s * 0.3, Math.max(s * 0.75, r * 0.35), Math.max(s, r * 0.8),
    ];
    const fill = bodyFill(ctx, R, g, null);
    const sc = suckerColors(null);
    // Jetting, the tentacles stream straight out behind the body.
    const st = f.stream;
    drawTentacles(ctx, R, g, {
      ...REST,
      t: now,
      speed: f.gaitSpeed,
      amp: f.gaitAmp * (1 - 0.6 * st),
      curl: (1.25 - 0.45 * f.crouch - 0.6 * s) * (1 - st) + 0.12 * st,
      tip: (0.9 - 0.4 * s) * (1 - st) + 0.15 * st,
      raise: raise.map((v) => v * (1 - st)),
      flare: Math.max(s * 0.9, f.crouch * 0.45) * (1 - st),
      // While hugging, the front pair is busy holding the file.
      typing: 0,
    }, { fill, sucker: sc.sucker, suckerCore: sc.core, detailed: R > 14 });

    // Head.
    ctx.save();
    ctx.translate(0, g.hy);
    const head = headPath(g.rx, g.ry);
    const yaw = f.lookX * 0.55;
    const pitch = f.lookY * 0.35;
    shadeHead(ctx, head, R, g.rx, g.ry, {
      yaw, pitch, tint: 0, tintColor: [0.2, 0.83, 0.6], solid: null, detailed: R > 14,
    });
    ctx.save();
    ctx.clip(head);
    drawFace(ctx, f.eye, R, g.rx, g.ry, yaw, pitch);
    ctx.restore();
    drawOutfit(ctx, "head", pose);
    ctx.restore();
    // Things held in front would clash with the caught file: only while empty-handed.
    if (!f.fileHeld) drawOutfit(ctx, "front", pose);

    // The caught file: overhead like a trophy, or held against the body with
    // two arms round it.
    if (f.fileHeld && f.fileVisible && f.fileOverhead) {
      const k = f.fileScale * 0.95;
      const bob = Math.sin(now * 18) * R * 0.04;
      const docY = g.hy - g.ry * 1.08 - 21 * k + bob;
      drawDoc(ctx, 0, docY, k, k);
      // Two arms reaching up to hold it.
      for (const side of [-1, 1]) {
        drawArmCurve(ctx, R,
          [side * g.rx * 0.72, g.hy + g.ry * 0.35],
          [side * g.rx * 1.45, g.hy - g.ry * 0.4],
          [side * 13 * k, docY + 18 * k],
          fill, sc.sucker);
      }
    } else if (f.fileHeld && f.fileVisible) {
      drawDoc(ctx, 0, R * 0.62, f.fileScale, f.fileScale);
      if (f.hug > 0.02) {
        for (const side of [-1, 1]) drawHugArm(ctx, side, R, g, f.hug, fill, sc.sucker);
      }
    }
    ctx.restore();

    if (f.dust >= 0 && f.dust < 0.55) this.drawDust(ctx, f);
    if (f.sparkle >= 0 && f.sparkle < 1) this.drawSparkles(ctx, f);
  }

  /** 🫧 A trail of bubbles behind a swim. */
  private drawSpeedLines(ctx: CanvasRenderingContext2D, f: UploadFrame, now: number) {
    const R = f.R;
    // Behind Emery: opposite to where it swims, from the tentacle end.
    const bx = -f.headX;
    const by = -f.headY;
    const px = -by;
    const py = bx;
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const phase = (now * 2.6 + i * 0.143) % 1;
      const dist = R * (0.9 + phase * 2.2);
      const side = Math.sin(i * 2.3 + now * 3) * R * 0.35;
      const x = f.x + bx * dist + px * side;
      const y = f.y + by * dist + py * side - phase * R * 0.5;
      const r = Math.max(1, R * (0.07 + 0.06 * ((i * 5) % 3)) * (1 - phase * 0.4));
      const a = 0.6 * f.speedLines * (1 - phase);
      ctx.strokeStyle = `rgba(214,240,255,${a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${a * 0.6})`;
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.35, Math.max(0.4, r * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A puff of bubbles rising where Emery caught the file. */
  private drawDust(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    const k = f.dust / 0.55;
    ctx.save();
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.42;
      const d = f.R * (0.7 + eOut(k) * (0.6 + (i % 3) * 0.35));
      const x = f.fileX + Math.cos(a) * d;
      const y = f.fileY + Math.sin(a) * d - eOut(k) * f.R * 0.5;
      const r = Math.max(1, f.R * (0.06 + 0.05 * (i % 3)));
      const alpha = 0.7 * (1 - k);
      ctx.strokeStyle = `rgba(214,240,255,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Little green-and-white stars at the moment of the catch. */
  private drawSparkles(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    const k = f.sparkle;
    const cx = f.fileX;
    const cy = f.fileY - f.R * 0.2;
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.62;
      const d = f.R * (0.9 + 0.9 * eOut(k));
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const size = f.R * 0.13 * Math.sin(Math.PI * k);
      ctx.fillStyle = i % 2 ? "rgba(110,231,183,0.95)" : "rgba(255,255,255,0.95)";
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const rr2 = p % 2 ? size * 0.35 : size;
        const aa = (p / 8) * Math.PI * 2;
        if (p) ctx.lineTo(x + Math.cos(aa) * rr2, y + Math.sin(aa) * rr2);
        else ctx.moveTo(x + Math.cos(aa) * rr2, y + Math.sin(aa) * rr2);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ── The file in the air (or still in your hand) ───────────────────────────

  private drawFile(ctx: CanvasRenderingContext2D, f: UploadFrame) {
    if (f.fileHeld) return;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.translate(f.fileX, f.fileY);
    ctx.rotate(f.fileRot);
    drawDoc(ctx, 0, 0, f.fileScale, f.fileScale);
    ctx.restore();
  }
}

// ── Face ────────────────────────────────────────────────────────────────────


/** Eyes, brows and mouth, drawn in head coordinates (inside the head clip). */
function drawFace(
  ctx: CanvasRenderingContext2D, shape: UploadEyeShape, R: number, rx: number, ry: number,
  yaw: number, pitch: number,
) {
  const w = R * 0.22;
  const h = R * 0.31;
  for (const sd of [-1, 1]) {
    const ex = Math.sin(0.37 * sd + yaw) * rx;
    const ey = -Math.sin(0.02 + pitch) * ry + ry * 0.12;
    const fx = Math.max(0.2, Math.cos(0.37 * sd + yaw));
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(fx, 1);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineCap = "round";
    switch (shape) {
      case "pill":
        glossyEye(ctx, w, h, PALETTE.ink);
        break;
      case "wide":
        glossyEye(ctx, w * 1.2, h * 1.12, PALETTE.ink);
        break;
      case "focus":
        // Narrowed eyes and a determined brow: keeper mode.
        glossyEye(ctx, w, h * 0.78, PALETTE.ink);
        ctx.lineWidth = w * 0.34;
        ctx.beginPath();
        ctx.moveTo(-sd * w * 0.75, -h * 0.72);
        ctx.lineTo(sd * w * 0.55, -h * 0.5);
        ctx.stroke();
        break;
      case "content":
        ctx.lineWidth = w * 0.5;
        ctx.beginPath();
        ctx.arc(0, h * 0.22, w * 0.8, Math.PI * 1.13, Math.PI * 1.87);
        ctx.stroke();
        break;
    }
    ctx.restore();
  }
  // Blush.
  for (const sd of [-1, 1]) {
    if (Math.cos(0.66 * sd + yaw) < 0.1) continue;
    ctx.beginPath();
    ctx.ellipse(Math.sin(0.66 * sd + yaw) * rx * 0.95, ry * 0.32, R * 0.14, R * 0.08, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${PALETTE.blush},${shape === "content" ? 0.55 : 0.35})`;
    ctx.fill();
  }
  // Mouth: an "o" for the dive, a grin when happy, a small smile otherwise.
  const mx = Math.sin(yaw) * rx;
  ctx.strokeStyle = PALETTE.ink;
  ctx.fillStyle = PALETTE.ink;
  ctx.lineWidth = R * 0.045;
  ctx.beginPath();
  if (shape === "wide") {
    ctx.ellipse(mx, ry * 0.36, R * 0.07, R * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "content") {
    ctx.arc(mx, ry * 0.26, R * 0.12, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (shape === "focus") {
    ctx.moveTo(mx - R * 0.07, ry * 0.36);
    ctx.lineTo(mx + R * 0.07, ry * 0.36);
    ctx.stroke();
  } else {
    ctx.arc(mx, ry * 0.3, R * 0.085, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
  }
}

/**
 * One arm wrapped round the held file: from the side of the body, round the
 * outside, curling in over the front of the page. `hug` 0…1 closes it.
 */
function drawHugArm(
  ctx: CanvasRenderingContext2D, side: number, R: number, g: ReturnType<typeof geometry>,
  hug: number, fill: string | CanvasGradient, sucker: string,
) {
  drawArmCurve(ctx, R,
    [side * g.rx * 0.7, g.hy + g.ry * 0.45],
    [side * g.rx * 1.25, R * 0.55],
    [side * lerp(g.rx * 1.05, R * 0.14, hug), lerp(R * 1.0, R * 0.78, hug)],
    fill, sucker);
}

/** A tapered tentacle along a quadratic curve S → (C) → E, with suckers. */
function drawArmCurve(
  ctx: CanvasRenderingContext2D, R: number,
  [sx, sy]: [number, number], [cx, cy]: [number, number], [ex, ey]: [number, number],
  fill: string | CanvasGradient, sucker: string,
) {
  const pts: Array<[number, number]> = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push([u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey]);
  }
  const wid = (t: number) => R * (0.19 - 0.12 * t);
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const a = pts[Math.min(N, i + 1)];
    const b = pts[Math.max(0, i - 1)];
    const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
    const w = wid(i / N);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (const [x, y] of left) ctx.lineTo(x, y);
  const tip = pts[N];
  ctx.arc(tip[0], tip[1], wid(1), 0, Math.PI * 2);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (R > 14) {
    for (const t of [0.55, 0.72, 0.88]) {
      const i = Math.round(t * N);
      ctx.beginPath();
      ctx.arc(pts[i][0], pts[i][1] + wid(t) * 0.3, wid(t) * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = sucker;
      ctx.fill();
    }
  }
}

// ── Document icon ───────────────────────────────────────────────────────────

/**
 * The generic sheet with a folded corner, drawn for every file type.
 * NSWorkspace; Windows has no equivalent reachable from the webview, so this is
 * the shape in every case — it is the same in every case.
 */
function drawDoc(ctx: CanvasRenderingContext2D, cx: number, cy: number, wsc: number, hsc: number) {
  const w = 34 * wsc;
  const h = 42 * hsc;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const fold = 8 * Math.min(wsc, hsc);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.lineTo(x + w - fold, y);
  ctx.lineTo(x + w, y + fold);
  ctx.lineTo(x + w, y + h - 2);
  ctx.quadraticCurveTo(x + w, y + h, x + w - 2, y + h);
  ctx.lineTo(x + 2, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - 2);
  ctx.lineTo(x, y + 2);
  ctx.quadraticCurveTo(x, y, x + 2, y);
  ctx.closePath();
  ctx.fillStyle = "#F4F4F6";
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(x + w - fold, y);
  ctx.lineTo(x + w - fold, y + fold);
  ctx.lineTo(x + w, y + fold);
  ctx.closePath();
  ctx.fillStyle = "#D5D6DB";
  ctx.fill();

  ctx.fillStyle = "#3B82F5";
  rr(ctx, x + w * 0.18, y + h * 0.58, w * 0.64, h * 0.16, 2);
  ctx.fill();
}
