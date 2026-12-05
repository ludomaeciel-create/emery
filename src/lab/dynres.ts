// Sharpness that follows the phone's speed.
//
// A phone screen has 2–3 real pixels per CSS pixel. Drawing all of them is sharp
// but slow on a weak phone; drawing fewer is fast but blurry. Instead of one fixed
// choice for every phone, this watches how long frames really take:
//   • too slow (under ~40 frames a second)  → a bit fewer pixels
//   • plenty of time (over ~58 a second)     → a bit more, up to the screen's own
//   • nothing moving                         → full sharpness for that still frame
// Computers (not LIGHT) keep their fixed sharpness: they are fast enough.

import type { WebGLRenderer } from "three";

export class DynRes {
  private ratio: number;
  private readonly max: number;
  private readonly min: number;
  private last = 0;
  private sum = 0;
  private n = 0;
  private calm = 0;
  private still = false;

  constructor(private renderer: WebGLRenderer, opts: { start: number; min?: number; max?: number }) {
    const dpr = window.devicePixelRatio || 1;
    this.max = Math.min(dpr, opts.max ?? 2);
    this.min = Math.min(this.max, opts.min ?? 1);
    this.ratio = Math.max(this.min, Math.min(this.max, opts.start));
    renderer.setPixelRatio(this.ratio);
  }

  /** The sharpness in use now (for the speed checks). */
  get current() {
    return this.renderer.getPixelRatio();
  }

  /** Call once before each frame that is part of continuous motion. */
  moving(now: number) {
    if (this.still) {
      this.still = false;
      this.apply(this.ratio);
      this.last = 0;
    }
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    // Gaps over half a second are pauses (a tab switch), not slowness.
    if (dt <= 0 || dt > 500) return;
    this.sum += dt;
    // A very slow phone decides after a few frames, a fast one after 30.
    if (++this.n < 30 && this.sum < 1500) return;
    const avg = this.sum / this.n;
    this.sum = 0;
    this.n = 0;
    if (avg > 25 && this.ratio > this.min) {
      this.calm = 0;
      this.apply((this.ratio = Math.max(this.min, this.ratio - 0.25)));
    } else if (avg < 17.5 && this.ratio < this.max) {
      // Only climb after three calm windows in a row, so it never flickers up and down.
      if (++this.calm >= 3) {
        this.calm = 0;
        this.apply((this.ratio = Math.min(this.max, this.ratio + 0.25)));
      }
    } else this.calm = 0;
  }

  /** Frames on a fixed slow beat (the code running): keep the measured sharpness, measure nothing. */
  steady() {
    if (!this.still) return;
    this.still = false;
    this.last = 0;
    this.apply(this.ratio);
  }

  /** Call before a frame drawn while nothing moves: it gets the screen's full sharpness. */
  rest() {
    if (this.still) return;
    this.still = true;
    this.last = 0;
    this.apply(this.max);
  }

  private apply(r: number) {
    if (Math.abs(this.renderer.getPixelRatio() - r) > 0.01) this.renderer.setPixelRatio(r);
  }
}
