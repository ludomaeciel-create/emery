// The Build guide: a ready project shown the way a good kit manual would.
// First every part laid out on the desk with its name; then, step by step,
// each part flies to its place and each wire draws itself while the matching
// line of "Do this" lights up. Its own screen with its own 3D view, so the
// student's bench is never touched.

import * as THREE from "three";
import { Bench } from "./bench";
import { CarShow } from "./carshow";
import { stepInstructions, stepPicture } from "./guide";
import { lt, type LabKey } from "./i18n";
import { pinWorld, sizeOf, type Circuit, type Placed } from "./model";
import { circuitAt, type ReadyProject } from "./projects";
import { h, clear } from "../views/dom";

export interface GuideDeps {
  /** Part names for a circuit ("Motor driver (L298N)", "Gear motor on the left"…). */
  name: (c: Circuit) => (id: string) => string;
  /** "Now build it myself": leave the guide and start the step-by-step build on the bench. */
  buildSelf: (r: ReadyProject) => void;
  /** The guide opened or closed (the lab's own bench can rest meanwhile). */
  shown: (open: boolean) => void;
  /** "Run the real code in the Test room": leave the guide, open the project, run it, open the room. */
  testRoom: (r: ReadyProject) => void;
}

interface Item {
  id: string;
  kind: "part" | "link";
}
interface Sub {
  items: Item[];
  text: string;
}

const say = (k: string, v?: Record<string, string | number>) => lt(k as LabKey, v);

export class BuildGuide {
  private screen: HTMLElement | null = null;
  private bench: Bench | null = null;
  private r: ReadyProject | null = null;
  private full: Circuit = { program: "", parts: [], links: [] };
  private tray = new Map<string, { x: number; z: number }>();
  private subs: Sub[][] = [];
  private step = 0;
  private sub = -1;
  private playing = false;
  private speed = 1;
  private run = 0;
  private ticked = new Set<string>();
  private labels: { el: HTMLElement; at: () => THREE.Vector3 | null }[] = [];
  private show: CarShow | null = null;
  /** Half the size of the finished project: how close the camera may come. */
  private radius = 150;
  private showTimer = 0;
  private droneRaf = 0;

  constructor(private deps: GuideDeps) {
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.screen && !this.screen.hidden) {
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
  }

  get isOpen() {
    return !!this.screen && !this.screen.hidden;
  }

  open(r: ReadyProject) {
    this.r = r;
    this.full = circuitAt(r, r.steps.length, false);
    this.subs = this.makeSubs();
    this.ticked.clear();
    if (!this.screen) this.build();
    this.screen!.hidden = false;
    document.body.classList.add("bg-on");
    this.deps.shown(true);
    if (this.bench) this.bench.paused = false;
    else {
      this.bench = new Bench(this.screen!.querySelector<HTMLElement>(".bg-view")!);
      this.bench.onFrame = () => this.placeLabels();
      // Room to step back for big projects (a drone frame is 45 cm across), and no haze close by.
      this.bench.maxFloor = 4000;
      this.bench.controls.maxDistance = 4000;
      const fog = this.bench.scene.fog;
      if (fog instanceof THREE.Fog) (fog.near = 3000), (fog.far = 9000);
    }
    const box = new THREE.Box3();
    this.bench.sync(this.full, false);
    for (const p of this.full.parts) {
      const real = this.bench.partSize(p.id);
      const [w, d] = real ? [real.w, real.d] : sizeOf(p);
      box.expandByPoint(new THREE.Vector3(p.x - w / 2, 0, p.z - d / 2)).expandByPoint(new THREE.Vector3(p.x + w / 2, 0, p.z + d / 2));
    }
    this.radius = box.getSize(new THREE.Vector3()).length() / 2;
    // Draw everything once to know how big each part really is, then lay out the tray.
    this.bench.sync(this.full, false);
    this.layTray();
    this.go(0);
  }

  /** The language changed: redraw every word on the open screen. */
  relang() {
    if (!this.screen) return;
    const q = (sel: string) => this.screen!.querySelector<HTMLElement>(sel)!;
    q(".bg-top .lab-chip").textContent = lt("lab.bg.back");
    q(".bg-play").title = lt("lab.bg.play");
    q(".bg-speed").title = lt("lab.film.speed");
    q(".bg-replay").title = lt("lab.bg.replay");
    if (this.isOpen && this.r) this.render();
  }

  close() {
    this.run++;
    this.playing = false;
    this.endShow();
    if (this.screen) this.screen.hidden = true;
    if (this.bench) this.bench.paused = true;
    document.body.classList.remove("bg-on");
    this.deps.shown(false);
  }

  // ─── What goes where ──────────────────────────────────────────────────────

  /** Every part's place on the desk before it is used: rows in front of the mat. */
  private layTray() {
    this.tray.clear();
    const gap = 34, maxW = 400;
    let x = 0, z = 0, rowD = 0;
    const rows: { id: string; x: number; z: number; w: number }[][] = [[]];
    for (const p of this.full.parts) {
      const real = this.bench?.partSize(p.id);
      const [w, d] = real ? [real.w, real.d] : sizeOf(p);
      if (x > 0 && x + w > maxW) {
        rows.push([]);
        x = 0;
        z += rowD + gap + 12;
        rowD = 0;
      }
      rows[rows.length - 1].push({ id: p.id, x: x + w / 2, z: z + d / 2, w });
      x += w + gap;
      rowD = Math.max(rowD, d);
    }
    // Behind the mat, so nothing waiting on the tray stands between the camera and the work.
    const back = Math.min(-100, ...this.full.parts.map((p) => p.z - sizeOf(p)[1] / 2)) - 50;
    for (const row of rows) {
      const width = row.length ? row[row.length - 1].x + row[row.length - 1].w / 2 : 0;
      for (const it of row) this.tray.set(it.id, { x: it.x - width / 2 - 4, z: back - it.z });
    }
  }

  /** The small moves of each step: the Arduino and breadboard together, then one thing at a time. */
  private makeSubs(): Sub[][] {
    const r = this.r!;
    const name = this.deps.name(this.full);
    const have = new Set<string>();
    const out: Sub[][] = [];
    for (const st of r.steps) {
      const boards = st.add.filter((id) => id === "uno" || id === "bb");
      const groups = [...(boards.length ? [boards] : []), ...st.add.filter((id) => id !== "uno" && id !== "bb").map((id) => [id])];
      const subs: Sub[] = [];
      for (const g of groups) {
        const before = this.placed(have);
        g.forEach((id) => have.add(id));
        const text = stepInstructions(before, this.placed(have), name, say).join(" ");
        subs.push({ items: g.map((id) => ({ id, kind: this.full.parts.some((p) => p.id === id) ? "part" : "link" })), text });
      }
      out.push(subs);
    }
    return out;
  }

  /** Only what is in place (for the words). */
  private placed(ids: Set<string>): Circuit {
    return { program: this.full.program, parts: this.full.parts.filter((p) => ids.has(p.id)), links: this.full.links.filter((l) => ids.has(l.id)) };
  }

  /** The desk after `sub` moves of step `step` (sub = -1: none yet): placed parts in place, the rest on the tray. */
  private stateAt(step: number, sub: number): Circuit {
    const done = new Set<string>();
    const r = this.r!;
    for (let s = 1; s < step; s++) for (const id of r.steps[s - 1].add) done.add(id);
    if (step >= 1 && step <= r.steps.length) for (let i = 0; i <= sub; i++) for (const it of this.subs[step - 1][i]?.items ?? []) done.add(it.id);
    if (step > r.steps.length) for (const p of this.full.parts) done.add(p.id), this.full.links.forEach((l) => done.add(l.id));
    const parts: Placed[] = this.full.parts.map((p) => (done.has(p.id) ? p : { ...p, ...this.tray.get(p.id)!, rot: 0, y: undefined }));
    return { program: this.full.program, parts, links: this.full.links.filter((l) => done.has(l.id)) };
  }

  // ─── The screen ───────────────────────────────────────────────────────────

  private build() {
    this.screen = h("div", { class: "bg-screen", hidden: true },
      h("header", { class: "bg-top" },
        h("button", { class: "lab-chip", text: lt("lab.bg.back"), onclick: () => this.close() }),
        h("b", { class: "bg-title" }),
        h("span", { class: "lab-grow" }),
        h("span", { class: "bg-count lab-muted" })),
      h("div", { class: "bg-main" },
        h("div", { class: "bg-view" },
          h("div", { class: "bg-labels" }),
          h("div", { class: "bg-ctl" },
            h("button", { class: "bg-play", title: lt("lab.bg.play"), onclick: () => this.togglePlay() }),
            h("button", { class: "bg-speed", title: lt("lab.film.speed"), onclick: () => this.nextSpeed() }),
            h("button", { class: "bg-replay", text: "↺", title: lt("lab.bg.replay"), onclick: () => this.replay() }))),
        h("aside", { class: "bg-side" })),
      h("nav", { class: "bg-strip" }));
    document.body.append(this.screen);
  }

  private stepTitle(n: number): string {
    const r = this.r!;
    if (n === 0) return lt("lab.bg.parts");
    if (n > r.steps.length) return lt(r.working === "car" ? "lab.bg.carShort" : r.working === "drone" ? "lab.bg.droneShort" : "lab.bg.doneTitle");
    return r.texts ? r.texts.steps[n - 1] ?? "" : lt(`lab.p.${r.id}.s${n}` as LabKey);
  }

  private stepHint(n: number): string {
    const r = this.r!;
    return r.texts ? r.texts.hints[n - 1] ?? "" : lt(`lab.p.${r.id}.h${n}` as LabKey);
  }

  /** Open step `n` (0 = the parts, last + 1 = finished) and play it. */
  private go(n: number) {
    const r = this.r!;
    this.run++;
    this.step = Math.max(0, Math.min(r.steps.length + 1, n));
    this.sub = -1;
    this.render();
    const b = this.bench!;
    this.endShow();
    b.sync(this.stateAt(this.step, -1), false);
    if (this.step > r.steps.length && r.working === "drone") {
      this.playing = false;
      this.startFlight();
      this.renderSide();
      return;
    }
    if (this.step > r.steps.length && r.working === "car") {
      this.playing = false;
      this.startShow();
      this.renderSide();
      return;
    }
    if (this.step === 0 || this.step > r.steps.length) {
      this.playing = false;
      b.overview(this.step === 0 ? 0.95 : 0.85, 700);
      this.renderSide();
      return;
    }
    this.playing = true;
    void this.playFrom(0);
  }

  private replay() {
    if (this.step === 0 || this.step > this.r!.steps.length) return this.go(this.step);
    this.run++;
    this.playing = true;
    void this.playFrom(0);
  }

  private togglePlay() {
    const r = this.r!;
    if (this.step === 0 || this.step > r.steps.length) return this.go(this.step === 0 ? 1 : this.step);
    if (!this.playing && this.sub >= this.subs[this.step - 1].length - 1) return this.replay();
    this.playing = !this.playing;
    this.renderCtl();
  }

  private nextSpeed() {
    this.speed = this.speed === 1 ? 1.5 : this.speed === 1.5 ? 2 : this.speed === 2 ? 0.5 : 1;
    this.renderCtl();
  }

  /** The finale: the parts come together on the car, then it drives. */
  private startShow() {
    const b = this.bench!;
    b.setHidden(new Set([...this.full.parts.map((p) => p.id), ...this.full.links.map((l) => l.id)]));
    const show = (this.show = new CarShow(this.full, -4, 6));
    show.onFrame = () => b.wake(120);
    b.scene.add(show.group);
    b.lookAt(30, 6, 640, 900);
    // Once it is put together, step back to watch it drive.
    this.showTimer = window.setTimeout(() => this.show === show && b.lookAt(-4, 6, 1800, 2200, [-30, 50]), 4600);
  }

  /** The drone's finale: the props spin up, it lifts off and flies a slow circle over the desk. */
  private startFlight() {
    const b = this.bench!;
    const frame = this.full.parts.find((p) => p.type === "f450");
    if (!frame) return;
    const ids = [...this.full.parts.map((p) => p.id), ...this.full.links.map((l) => l.id)];
    const pivot = { x: frame.x, z: frame.z };
    const t0 = performance.now();
    const R = 260;
    b.lookAt(pivot.x, pivot.z, 1100, 900, [-35, 32], 60);
    let stepped = false;
    const tick = (now: number) => {
      this.droneRaf = requestAnimationFrame(tick);
      const t = (now - t0) / 1000;
      const spin = Math.min(1, t / 1.6);
      b.setQuad(frame.id, [1, 1, 1, 1].map((k, i) => k * (12 + 30 * spin + (t > 1.6 ? Math.sin(t * 3 + i) * 2 : 0))) as [number, number, number, number]);
      let lift = 0, dx = 0, dz = 0, yaw = 0, tilt = 0;
      if (t > 1.6) {
        const k = Math.min(1, (t - 1.6) / 2.2);
        lift = 300 * (1 - Math.pow(1 - k, 3)) + Math.sin(t * 2.1) * 6;
      }
      if (t > 4.2) {
        // A slow circle, nose first, leaning a little into the turn.
        const a = (t - 4.2) * 0.45;
        dx = R * Math.sin(a);
        dz = R * (1 - Math.cos(a));
        yaw = -a;
        tilt = Math.min(1, (t - 4.2) / 1.5) * 0.09;
        if (!stepped) {
          stepped = true;
          b.lookAt(pivot.x, pivot.z + R, 1900, 2200, [-30, 30], 330);
        }
      }
      b.pose(ids, pivot, dx, lift, dz, yaw, tilt);
    };
    this.droneRaf = requestAnimationFrame(tick);
  }

  private endShow() {
    if (this.droneRaf) {
      cancelAnimationFrame(this.droneRaf);
      this.droneRaf = 0;
      const ids = [...this.full.parts.map((p) => p.id), ...this.full.links.map((l) => l.id)];
      const frame = this.full.parts.find((p) => p.type === "f450");
      this.bench?.pose(ids, { x: frame?.x ?? 0, z: frame?.z ?? 0 }, 0, 0, 0, 0);
      if (frame) this.bench?.setQuad(frame.id, [0, 0, 0, 0]);
    }
    clearTimeout(this.showTimer);
    if (!this.show) return;
    this.show.dispose();
    this.show = null;
    this.bench?.setHidden(new Set());
  }

  /** Waits `ms` (at the chosen speed), holding while paused; false if something else started. */
  private async wait(ms: number, id: number): Promise<boolean> {
    let left = ms;
    let last = performance.now();
    while (left > 0) {
      await new Promise((ok) => setTimeout(ok, 40));
      if (id !== this.run) return false;
      const now = performance.now();
      if (this.playing) left -= (now - last) * this.speed;
      last = now;
    }
    return id === this.run;
  }

  /** Plays the moves of the current step from move `from` on. */
  private async playFrom(from: number) {
    const id = ++this.run;
    const b = this.bench!;
    const subs = this.subs[this.step - 1];
    b.sync(this.stateAt(this.step, from - 1), false);
    this.sub = from - 1;
    this.renderSide();
    this.renderCtl();
    if (from === 0) {
      b.overview(0.9, 700);
      if (!(await this.wait(900, id))) return;
    }
    for (let i = from; i < subs.length; i++) {
      this.sub = i;
      this.renderSide();
      const s = subs[i];
      const c = this.stateAt(this.step, i);
      // Look where the work happens, then do it.
      const at = this.focusOf(c, s);
      b.lookAt(at.x, at.z, at.d, 850 / this.speed, undefined, at.y);
      if (!(await this.wait(750, id))) return;
      const before = this.stateAt(this.step, i - 1);
      b.sync(c, false);
      for (const it of s.items) {
        if (it.kind === "part") {
          const was = before.parts.find((p) => p.id === it.id)!;
          b.fly(it.id, { x: was.x, z: was.z, y: 0 }, 1300 / this.speed);
        } else b.grow(it.id, 1200 / this.speed);
      }
      this.showTag(s);
      // Both ends of a wire glow, so you see exactly which two holes or pins.
      const ends = s.items.filter((it) => it.kind === "link").flatMap((it) => {
        const l = c.links.find((q) => q.id === it.id)!;
        return [pinWorld(c, l.a), pinWorld(c, l.b)].filter((v): v is THREE.Vector3 => !!v);
      });
      b.showMarkers(ends.map((pos) => ({ pos, color: 0xf2c230 })));
      if (!(await this.wait(1450, id))) return b.showMarkers([]);
      if (!(await this.wait(1500, id))) return b.showMarkers([]);
      b.showMarkers([]);
      this.clearTags();
    }
    this.sub = subs.length;
    this.playing = false;
    this.renderSide();
    this.renderCtl();
    b.overview(0.9, 900);
  }

  /** Where the camera looks for a move, and from how far: mostly where it lands, a little towards where it comes from. */
  private focusOf(c: Circuit, s: Sub): { x: number; y: number; z: number; d: number } {
    const land: THREE.Vector3[] = [];
    const from: THREE.Vector3[] = [];
    for (const it of s.items) {
      const p = c.parts.find((q) => q.id === it.id);
      if (p) {
        const [w, d] = sizeOf(p);
        land.push(new THREE.Vector3(p.x - w / 2, p.y ?? 0, p.z - d / 2), new THREE.Vector3(p.x + w / 2, p.y ?? 0, p.z + d / 2));
        const t = this.stateAt(this.step, this.sub - 1).parts.find((q) => q.id === it.id);
        if (t) from.push(new THREE.Vector3(t.x, 0, t.z));
      }
      const l = c.links.find((q) => q.id === it.id);
      if (l) for (const e of [l.a, l.b]) {
        const w = pinWorld(c, e);
        if (w) land.push(w);
      }
    }
    const box = new THREE.Box3().setFromPoints(land.length ? land : [new THREE.Vector3()]);
    const ctr = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    let span = Math.max(size.x, size.z) * 1.9;
    if (from.length) {
      const f = new THREE.Box3().setFromPoints(from).getCenter(new THREE.Vector3());
      span = Math.max(span, f.distanceTo(ctr) * 1.35);
      ctr.lerp(f, 0.28);
    }
    return { x: ctr.x, y: Math.max(6, ctr.y), z: ctr.z, d: Math.max(230, this.radius * 1.4, span) };
  }

  // ─── Name tags in the 3D view ─────────────────────────────────────────────

  private labelLayer() {
    return this.screen!.querySelector<HTMLElement>(".bg-labels")!;
  }

  private clearTags() {
    clear(this.labelLayer());
    this.labels = [];
  }

  /** Name tags on every part still on the tray (the parts step). */
  private trayTags() {
    this.clearTags();
    const name = this.deps.name(this.full);
    for (const p of this.full.parts) {
      const el = h("span", { class: "bg-tag", text: name(p.id) });
      this.labelLayer().append(el);
      const t = this.tray.get(p.id)!;
      this.labels.push({ el, at: () => new THREE.Vector3(t.x, 14, t.z + sizeOf(p)[1] / 2) });
    }
  }

  /** A tag on what is moving now. */
  private showTag(s: Sub) {
    this.clearTags();
    const name = this.deps.name(this.full);
    for (const it of s.items) {
      if (it.kind !== "part") continue;
      const p = this.full.parts.find((q) => q.id === it.id)!;
      const el = h("span", { class: "bg-tag now", text: name(p.id) });
      this.labelLayer().append(el);
      this.labels.push({ el, at: () => new THREE.Vector3(p.x, 22, p.z) });
    }
  }

  private placeLabels() {
    if (!this.labels.length || !this.bench) return;
    const r = this.bench.canvas.getBoundingClientRect();
    // Tags that would sit on top of each other move apart (small screens).
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const items = this.labels.map((l) => ({ l, q: l.at() && this.bench!.screen(l.at()!) })).filter((x) => x.q).sort((a, b) => a.q!.y - b.q!.y);
    for (const { l, q } of items) {
      const w = l.el.offsetWidth || 80, hh = l.el.offsetHeight || 20;
      let x = q!.x - r.left, y = q!.y - r.top;
      for (let tries = 0; tries < 6; tries++) {
        const hit = placed.find((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 4 && Math.abs(p.y - y) < (p.h + hh) / 2 + 2);
        if (!hit) break;
        y = hit.y + (hit.h + hh) / 2 + 3;
      }
      placed.push({ x, y, w, h: hh });
      l.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
  }

  // ─── Words, lists and buttons ─────────────────────────────────────────────

  private render() {
    const r = this.r!;
    const name = this.deps.name(this.full);
    this.screen!.querySelector(".bg-title")!.textContent = `🎬 ${r.texts?.title ?? lt(`lab.p.${r.id}.title` as LabKey)}`;
    this.screen!.querySelector(".bg-count")!.textContent = this.step === 0 ? lt("lab.bg.getReady") : this.step > r.steps.length ? lt("lab.bg.finish") : lt("lab.bg.build", { n: this.step, total: r.steps.length });
    // The strip of steps at the bottom, each with a small picture.
    const strip = this.screen!.querySelector<HTMLElement>(".bg-strip")!;
    clear(strip);
    for (let n = 0; n <= r.steps.length + 1; n++) {
      const pic = h("span", { class: "bg-thumb" });
      if (n >= 1 && n <= r.steps.length) {
        const after = circuitAt(r, n, false);
        pic.innerHTML = stepPicture(after, new Set(r.steps[n - 1].add), name);
      } else pic.textContent = n === 0 ? "🧰" : "🏁";
      strip.append(h("button", { class: `bg-card${n === this.step ? " on" : ""}${n < this.step ? " done" : ""}`, onclick: () => this.go(n) },
        pic, h("span", { class: "bg-num", text: String(n).padStart(2, "0") }), h("span", { class: "bg-name", text: this.stepTitle(n) })));
    }
    strip.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    if (this.step === 0) this.trayTags();
    else this.clearTags();
    this.renderSide();
    this.renderCtl();
  }

  private renderCtl() {
    const q = (s: string) => this.screen!.querySelector<HTMLElement>(s)!;
    const ended = this.step >= 1 && this.step <= this.r!.steps.length && !this.playing && this.sub >= this.subs[this.step - 1].length - 1;
    q(".bg-play").textContent = ended ? "↺" : this.playing ? "❚❚" : "▶";
    q(".bg-speed").textContent = `${this.speed}×`;
    q(".bg-ctl").hidden = this.step === 0 || this.step > this.r!.steps.length;
  }

  /** "You'll need": what the step uses, counted (3× jumper wire…). */
  private need(ids: string[]): string[] {
    const name = this.deps.name(this.full);
    const counts = new Map<string, number>();
    const add = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
    for (const id of ids) {
      const p = this.full.parts.find((q) => q.id === id);
      if (p) add(name(p.id).replace(/ (on the|de|wa) (left|right|gauche|droite|kushoto|kulia)$/, ""));
      const l = this.full.links.find((q) => q.id === id);
      if (l) add(l.type === "resistor" ? lt("lab.bg.res", { ohms: (l.ohms ?? 220) >= 1000 ? `${(l.ohms ?? 220) / 1000} kΩ` : `${l.ohms ?? 220} Ω` }) : lt("lab.bg.wire"));
    }
    return [...counts].map(([k, n]) => `${n}× ${k}`);
  }

  private renderSide() {
    const r = this.r!;
    const side = this.screen!.querySelector<HTMLElement>(".bg-side")!;
    clear(side);
    const total = r.steps.length;
    const head = (num: string, kicker: string, title: string) =>
      h("div", { class: "bg-head" }, h("span", { class: "bg-badge", text: num }), h("div", {}, h("span", { class: "lab-kicker", text: kicker }), h("h2", { text: title })));
    const nav = () => {
      const row = h("div", { class: "bg-nav" });
      if (this.step > 0) row.append(h("button", { class: "lab-chip", text: lt("lab.bg.prev"), onclick: () => this.go(this.step - 1) }));
      row.append(h("span", { class: "lab-grow" }));
      if (this.step <= total) row.append(h("button", { class: `lab-chip pink${this.step >= 1 && !this.playing && this.sub >= this.subs[this.step - 1].length ? " bg-pulse" : ""}`, text: lt("lab.bg.next", { title: this.stepTitle(this.step + 1) }), onclick: () => this.go(this.step + 1) }));
      return row;
    };
    if (this.step === 0) {
      // The bill of materials, to tick off.
      const all = [...this.full.parts.map((p) => p.id), ...this.full.links.map((l) => l.id)];
      const lines = this.need(all);
      const list = h("ul", { class: "bg-bom" });
      for (const line of lines)
        list.append(h("li", { class: this.ticked.has(line) ? "on" : "", onclick: () => { this.ticked.has(line) ? this.ticked.delete(line) : this.ticked.add(line); this.renderSide(); } }, h("i"), h("span", { text: line })));
      side.append(head("00", lt("lab.bg.getReady"), lt("lab.bg.partsTitle")), h("p", { class: "bg-text", text: lt("lab.bg.partsText") }),
        h("div", { class: "bg-sec" }, h("span", { class: "lab-kicker", text: lt("lab.bg.bom") }), h("span", { class: "bg-pill", text: `${this.ticked.size} / ${lines.length}` })), list, nav());
      return;
    }
    if (this.step > total) {
      if (r.working === "car") side.append(head("✓", lt("lab.bg.finish"), lt("lab.bg.carTitle")), h("p", { class: "bg-text", text: lt("lab.bg.carText") }),
        h("p", { class: "bg-text small", text: lt("lab.bg.carPreview") }),
        h("button", { class: "lab-chip amber", text: lt("lab.bg.testRoom"), onclick: () => { this.close(); this.deps.testRoom(r); } }));
      else if (r.working === "drone") side.append(head("✓", lt("lab.bg.finish"), lt("lab.bg.droneTitle")), h("p", { class: "bg-text", text: lt("lab.bg.droneText") }),
        h("p", { class: "bg-text small", text: lt("lab.bg.dronePreview") }),
        h("button", { class: "lab-chip amber", text: lt("lab.bg.flyRoom"), onclick: () => { this.close(); this.deps.testRoom(r); } }));
      else side.append(head("✓", lt("lab.bg.finish"), lt("lab.bg.doneTitle")), h("p", { class: "bg-text", text: lt("lab.film.done") }));
      const real = lt(`lab.film.real.${r.id}` as LabKey);
      if (real && !real.startsWith("lab.")) side.append(h("div", { class: "bg-note" }, h("b", { text: lt("lab.bg.realKit") }), h("p", { text: real })));
      side.append(h("div", { class: "bg-nav col" },
        h("button", { class: "lab-chip pink", text: lt("lab.bg.buildSelf"), onclick: () => { this.close(); this.deps.buildSelf(r); } }),
        h("button", { class: "lab-chip", text: lt("lab.bg.back"), onclick: () => this.close() }),
        h("button", { class: "lab-link", text: lt("lab.bg.again"), onclick: () => this.go(1) })));
      return;
    }
    const subs = this.subs[this.step - 1];
    const hint = this.stepHint(this.step);
    const list = h("ol", { class: "bg-do" });
    subs.forEach((s, i) => {
      const state = i < this.sub || this.sub >= subs.length ? "done" : i === this.sub ? "now" : "";
      list.append(h("li", { class: state, title: lt("lab.bg.tap"), onclick: () => { this.playing = true; void this.playFrom(i); } }, h("span", { class: "bg-n", text: state === "done" ? "✓" : String(i + 1) }), h("span", { text: s.text })));
    });
    side.append(
      head(String(this.step).padStart(2, "0"), lt("lab.bg.build", { n: this.step, total }), this.stepTitle(this.step)),
      ...(hint ? [h("p", { class: "bg-text", text: hint })] : []),
      h("div", { class: "bg-sec" }, h("span", { class: "lab-kicker", text: lt("lab.bg.need") })),
      h("ul", { class: "bg-need" }, ...this.need(r.steps[this.step - 1].add).map((x) => h("li", { text: x }))),
      h("div", { class: "bg-sec" }, h("span", { class: "lab-kicker", text: lt("lab.bg.do") }), h("span", { class: "bg-pill", text: `${Math.min(subs.length, Math.max(0, this.sub + (this.sub >= subs.length ? 0 : 1)))} / ${subs.length}` })),
      list,
      nav(),
    );
    side.querySelector(".now")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}
