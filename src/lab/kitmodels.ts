// Draws the robot kit parts (kits.ts) from their shape numbers. Every part sits
// on the mat (y = 0 is the table), centred on its footprint, in millimetres.
// Holes are real holes (extruded shapes), so plates and beams read as metal
// and plastic you could bolt through, not as pictures of holes.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { KitPart, Shape } from "./kits";
import { canvasTex } from "./parts";

const mats = new Map<string, THREE.Material>();
function m(color: string, o: { metal?: number; rough?: number; clear?: boolean; glow?: string } = {}): THREE.Material {
  const key = `${color}|${o.metal ?? ""}|${o.rough ?? ""}|${o.clear ?? ""}|${o.glow ?? ""}`;
  let x = mats.get(key);
  if (!x) {
    x = new THREE.MeshStandardMaterial({
      color, metalness: o.metal ?? 0.1, roughness: o.rough ?? 0.55,
      transparent: !!o.clear, opacity: o.clear ? 0.72 : 1, depthWrite: !o.clear,
      emissive: o.glow ?? "#000000", emissiveIntensity: o.glow ? 0.9 : 0,
    });
    mats.set(key, x);
  }
  return x;
}
const metal = (c: string) => m(c, { metal: 0.75, rough: 0.35 });
const plastic = (c: string) => m(c, { rough: 0.6 });

function add(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
function rbox(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, r = 0) {
  const rr = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  return add(g, rr > 0.05 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}
/** A cylinder lying along x. */
function cylX(g: THREE.Group, r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, seg = 28) {
  const c = add(g, new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z);
  c.rotation.z = Math.PI / 2;
  return c;
}
function cylY(g: THREE.Group, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 24) {
  return add(g, new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z);
}

// ─── Flat shapes with real holes ───────────────────────────────────────────────

function roundRect(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2, rr = Math.min(r, w / 2, d / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + d - rr);
  s.quadraticCurveTo(x + w, y + d, x + w - rr, y + d);
  s.lineTo(x + rr, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}
function circle(x: number, y: number, r: number, seg = 10): THREE.Path {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  p.getPoints(seg);
  return p;
}
/** Holes on a grid inside w × d, keeping a margin; at most `max` of them. */
function grid(w: number, d: number, pitch: number, margin: number, max = 420): [number, number][] {
  let p = pitch;
  for (;;) {
    const nx = Math.max(1, Math.floor((w - 2 * margin) / p) + 1), nz = Math.max(1, Math.floor((d - 2 * margin) / p) + 1);
    if (nx * nz <= max) {
      const out: [number, number][] = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([(i - (nx - 1) / 2) * p, (j - (nz - 1) / 2) * p]);
      return out;
    }
    p *= 1.5;
  }
}
/** A slab lying flat: outline in x/z, thickness t, top at y0 + t. */
function slab(shape: THREE.Shape, t: number, holes: [number, number][], r: number): THREE.BufferGeometry {
  for (const [x, z] of holes) shape.holes.push(circle(x, z, r));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(Math.PI / 2); // shape's y becomes z; extrusion goes down
  geo.translate(0, t, 0);
  return geo;
}

// ─── Each shape ───────────────────────────────────────────────────────────────

function plate(g: THREE.Group, s: Extract<Shape, { s: "plate" }>) {
  const holes = s.pitch ? grid(s.w, s.d, s.pitch, Math.max(s.pitch * 0.6, (s.r ?? 0) * 0.6 + 4)) : [];
  const mat = s.clear ? m(s.color, { clear: true, rough: 0.2 }) : metal(s.color);
  add(g, slab(roundRect(s.w, s.d, s.r ?? 3), s.t, holes, (s.hole ?? 3) / 2), mat);
}

function wallXY(len: number, h: number, t: number, pitch: number, hole: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(len / 2, h); sh.lineTo(-len / 2, h); sh.lineTo(-len / 2, 0);
  if (h > pitch * 1.2) for (const [x, y] of grid(len, h - pitch * 0.6, pitch, pitch * 0.6, 200)) sh.holes.push(circle(x, y + h / 2, hole / 2));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 6 });
  geo.translate(0, 0, -t / 2);
  return geo;
}
function channel(g: THREE.Group, s: Extract<Shape, { s: "channel" }>) {
  const t = 2.4, hole = s.hole ?? 4;
  const mat = metal(s.color);
  add(g, slab(roundRect(s.len, s.w, 0.5), t, grid(s.len, s.w, s.pitch, s.pitch * 0.6, 300), hole / 2), mat);
  for (const side of [-1, 1]) add(g, wallXY(s.len, s.h, t, s.pitch, hole), mat, 0, 0, side * (s.w / 2 - t / 2));
}

function extrusion(g: THREE.Group, s: Extract<Shape, { s: "extrusion" }>) {
  const h = s.h ?? s.size;
  rbox(g, s.len, h, s.size, m(s.color, { metal: 0.4, rough: 0.45 }), 0, h / 2, 0, 0.8);
  const slot = plastic("#3A3F46");
  rbox(g, s.len, 0.4, 3, slot, 0, h + 0.05, 0);
  for (const side of [-1, 1]) rbox(g, s.len, 3, 0.4, slot, 0, h / 2, side * (s.size / 2 + 0.05));
  for (const end of [-1, 1]) cylX(g, 1.6, 0.4, plastic("#0E0F11"), end * (s.len / 2 + 0.1), h / 2, 0, 12);
}

function tube(g: THREE.Group, s: Extract<Shape, { s: "tube" }>) {
  rbox(g, s.len, s.h, s.w, metal(s.color), 0, s.h / 2, 0, 1);
  if (!s.pitch) return;
  const dot = plastic("#1A1C20");
  const n = Math.floor(s.len / s.pitch) - 1;
  const disc = new THREE.CircleGeometry(2.6, 14);
  for (let i = 0; i < n; i++) {
    const x = -s.len / 2 + s.pitch * (i + 1);
    const top = add(g, disc, dot, x, s.h + 0.05, 0);
    top.rotation.x = -Math.PI / 2;
    const side = add(g, disc, dot, x, s.h / 2, s.w / 2 + 0.05);
    side.castShadow = false;
  }
}

function beam(g: THREE.Group, s: Extract<Shape, { s: "beam" }>) {
  const len = s.holes * s.pitch;
  const holes: [number, number][] = [];
  const rows = s.double ? 2 : 1;
  for (let i = 0; i < s.holes; i++) for (let j = 0; j < rows; j++) holes.push([(i - (s.holes - 1) / 2) * s.pitch, rows === 2 ? (j - 0.5) * s.pitch : 0]);
  add(g, slab(roundRect(len, s.w, s.w / 2), s.t, holes, s.pitch * 0.3), plastic(s.color));
}

function frame(g: THREE.Group, s: Extract<Shape, { s: "frame" }>) {
  const w = s.cols * s.pitch, d = s.rows * s.pitch;
  const sh = roundRect(w, d, s.pitch / 2);
  const inner = roundRect(w - 2 * s.pitch, d - 2 * s.pitch, 1);
  sh.holes.push(new THREE.Path(inner.getPoints(4).reverse()));
  const holes: [number, number][] = [];
  for (let i = 0; i < s.cols; i++) for (const j of [0, s.rows - 1]) holes.push([(i - (s.cols - 1) / 2) * s.pitch, (j - (s.rows - 1) / 2) * s.pitch]);
  for (let j = 1; j < s.rows - 1; j++) for (const i of [0, s.cols - 1]) holes.push([(i - (s.cols - 1) / 2) * s.pitch, (j - (s.rows - 1) / 2) * s.pitch]);
  add(g, slab(sh, s.t, holes, s.pitch * 0.3), plastic(s.color));
}

function bracket(g: THREE.Group, s: Extract<Shape, { s: "bracket" }>) {
  const t = 2.2;
  const clear = s.color === "#E8B04A";
  const mat = clear ? m(s.color, { clear: true, rough: 0.2 }) : metal(s.color);
  const holes = s.pitch ? grid(s.w, s.a, s.pitch, s.pitch * 0.6, 120) : [];
  add(g, slab(roundRect(s.w, s.a, 0.6), t, holes, 2), mat);
  add(g, wallXY(s.w, s.b, t, s.pitch || 999, 4), mat, 0, 0, -s.a / 2 + t / 2);
}

function wheel(g: THREE.Group, s: Extract<Shape, { s: "wheel" }>) {
  const R = s.dia / 2, W = s.width, y = R;
  const tire = m(s.tire, { rough: 0.85 }), hub = plastic(s.hub);
  if (s.kind === "rubber" || s.kind === "traction" || s.kind === "colson") {
    const e = Math.min(W * 0.18, R * 0.12);
    const tread = add(g, new THREE.CylinderGeometry(R, R, W - 2 * e, 44, 1, true), tire, 0, y, 0);
    tread.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      const t = add(g, new THREE.TorusGeometry(R - e, e, 10, 44), tire, side * (W / 2 - e), y, 0);
      t.rotation.y = Math.PI / 2;
      const wall = add(g, new THREE.RingGeometry(R * 0.6, R - e, 44), m(s.tire, { rough: 0.85 }), side * (W / 2 - e * 0.3), y, 0);
      wall.rotation.y = (side * Math.PI) / 2;
    }
    cylX(g, R * 0.62, W * 0.9, hub, 0, y, 0, 32);
    cylX(g, R * 0.16, W * 1.04, plastic("#2A2C30"), 0, y, 0, 6);
    if (s.kind === "traction") {
      const groove = plastic("#0E0F11");
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const b = rbox(g, W * 0.95, 1.2, 2, groove, 0, y + Math.cos(a) * (R - 0.2), Math.sin(a) * (R - 0.2));
        b.rotation.x = a;
      }
    }
    if (s.kind === "rubber") for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = rbox(g, W * 0.5, R * 0.42, R * 0.12, hub, W * 0.25, y + Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38);
      sp.rotation.x = -a;
    }
    return;
  }
  // Omni and mecanum: two side plates and rollers round the rim.
  for (const side of [-1, 1]) cylX(g, R * 0.82, 3, hub, side * (W / 2 - 1.5), y, 0, 36);
  cylX(g, R * 0.3, W, plastic("#2A2C30"), 0, y, 0, 6);
  const n = s.kind === "omni" ? 12 : 10;
  const rr = s.kind === "omni" ? R * 0.16 : R * 0.17;
  for (let row = 0; row < (s.kind === "omni" ? 2 : 1); row++) {
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * Math.PI * 2;
      const len = s.kind === "omni" ? (2 * Math.PI * R) / n * 0.72 : W * 1.05;
      const roller = add(g, new THREE.CapsuleGeometry(rr, len - 2 * rr, 4, 12), tire);
      const cx = s.kind === "omni" ? (row - 0.5) * W * 0.45 : 0;
      roller.position.set(cx, y + Math.cos(a) * (R - rr), Math.sin(a) * (R - rr));
      if (s.kind === "omni") roller.rotation.x = a + Math.PI / 2;
      else roller.rotation.set(a + Math.PI / 2, 0, Math.PI / 4, "XZY");
    }
  }
}

function track(g: THREE.Group, s: Extract<Shape, { s: "track" }>) {
  const r = s.dia / 2, belt = m(s.color, { rough: 0.85 });
  for (const side of [-1, 1]) {
    const x = side * (s.width / 2 + 30);
    const inner = s.len - s.dia;
    rbox(g, s.width, 4, inner, belt, x, 2, 0);
    rbox(g, s.width, 4, inner, belt, x, s.dia - 2, 0);
    for (const end of [-1, 1]) {
      const c = add(g, new THREE.CylinderGeometry(r, r, s.width, 28, 1, true, end > 0 ? 0 : Math.PI, Math.PI), belt, x, r, end * inner / 2);
      c.rotation.z = Math.PI / 2;
      (c.material as THREE.Material).side = THREE.DoubleSide;
      cylX(g, r - 4, s.width - 4, metal(s.wheel), x, r, end * inner / 2, 24);
    }
    for (let i = 0; i < 14; i++) rbox(g, s.width, 1.6, 3, belt, x, -0.2 + 0.8, -inner / 2 + (i * inner) / 13);
    cylX(g, r * 0.5, s.width - 6, metal(s.wheel), x, r * 0.55, 0, 20);
  }
}

function motor(g: THREE.Group, s: Extract<Shape, { s: "motor" }>) {
  const r = s.dia / 2, gl = s.gear?.len ?? 0, total = s.len + gl;
  const y = Math.max(r, (s.gear?.w ?? 0) / 2);
  const x0 = -total / 2 - 6;
  cylX(g, r, s.len, metal(s.color), x0 + s.len / 2, y, 0, 36);
  if (s.cap) cylX(g, r * 0.98, 3, plastic(s.cap), x0 + 1.5, y, 0, 36);
  if (s.band) cylX(g, r + 0.3, s.len * 0.22, plastic(s.band), x0 + s.len * 0.35, y, 0, 36);
  if (s.gear) {
    const gm = metal(s.gear.color);
    if (s.gear.round) cylX(g, s.gear.w / 2, gl, gm, x0 + s.len + gl / 2, y, 0, 32);
    else rbox(g, gl, s.gear.w, s.gear.w, gm, x0 + s.len + gl / 2, y, 0, 3);
  }
  const shaft = metal("#C9CED4");
  const sx = x0 + total + 6;
  const sh = cylX(g, s.shaft === "hex" ? 3 : 2.5, 12, shaft, sx, y, 0, s.shaft === "hex" ? 6 : 16);
  sh.castShadow = true;
  // Two leads out of the back.
  for (const [dz, c] of [[-2.5, "#D62F3A"], [2.5, "#1B1C1F"]] as const) cylX(g, 0.8, 10, plastic(c), x0 - 5, y * 0.7, dz, 8);
}

function tt(g: THREE.Group, color: string) {
  const yel = plastic(color);
  rbox(g, 37, 22, 18.5, yel, 8, 11, 0, 1.5);
  cylX(g, 10, 26, metal("#C9CED4"), -23, 10, 0, 28);
  rbox(g, 3, 20, 20, plastic("#1E2024"), -36.5, 10, 0, 1);
  const shaft = plastic("#F4F4F2");
  const s = cylY(g, 2.7, 46, shaft, 18, 11, 0, 12);
  s.rotation.x = Math.PI / 2;
  for (const [dz, c] of [[-2.5, "#D62F3A"], [2.5, "#1B1C1F"]] as const) cylX(g, 0.7, 8, plastic(c), -41, 14, dz, 8);
}

function label(text: string, bg: string, fg: string) {
  return canvasTex(512, 96, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 512, 96);
    c.fillStyle = fg; c.font = "bold 52px Segoe UI, Arial, sans-serif"; c.textBaseline = "middle";
    c.fillText(text, 24, 50, 470);
  });
}

function boxPart(g: THREE.Group, s: Extract<Shape, { s: "box" }>) {
  const body = plastic(s.color);
  rbox(g, s.w, s.h, s.d, body, 0, s.h / 2, 0, s.r ?? 3);
  if (s.top) rbox(g, s.w * 0.96, 3, s.d * 0.96, plastic(s.top), 0, s.h + 0.6, 0, 1.4);
  const top = s.h + (s.top ? 2.2 : 0);
  if (s.accent) {
    for (const side of [-1, 1]) rbox(g, s.w * 0.9, 2.2, 0.6, plastic(s.accent), 0, s.h * 0.55, side * (s.d / 2 + 0.2));
  }
  if (s.screen) {
    const sc = add(g, new THREE.PlaneGeometry(s.w * 0.62, s.d * 0.6), m(s.screen, { glow: "#0A2236", rough: 0.15 }), -s.w * 0.08, top + 0.15, 0);
    sc.rotation.x = -Math.PI / 2;
  }
  if (s.matrix) {
    const on = m("#FFFFFF", { glow: "#FFF6C8" }), off = plastic("#3A3A3A");
    const pattern = ["01010", "01010", "00000", "10001", "01110"];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) rbox(g, 4.2, 0.8, 4.2, pattern[j][i] === "1" ? on : off, (i - 2) * 6.4 - s.w * 0.12, top + 0.4, (j - 2) * 6.4);
  }
  if (s.button) cylY(g, s.matrix ? 6 : 7, 2.4, plastic(s.button), s.matrix ? s.w * 0.3 : 0, top + 1.2, 0, 24);
  if (s.ports) {
    const port = plastic("#0E0F11");
    const per = Math.ceil(s.ports / 2);
    for (let i = 0; i < s.ports; i++) {
      const side = i < per ? 1 : -1, k = i < per ? i : i - per;
      const x = (k - (per - 1) / 2) * Math.min(9, (s.w * 0.86) / per);
      rbox(g, Math.min(6.5, (s.w * 0.8) / per), 4, 1.2, port, x, s.h * 0.45, side * (s.d / 2 + 0.3));
    }
  }
  if (s.label) {
    const tex = label(s.label, s.color, s.color === "#F4F5F7" || s.color === "#ECEEF1" || s.color === "#F5F5F2" ? "#1E2024" : "#F4F4F4");
    const pl = add(g, new THREE.PlaneGeometry(Math.min(s.w * 0.7, 60), Math.min(s.w * 0.7, 60) * 0.19), new THREE.MeshBasicMaterial({ map: tex }), 0, top + 0.2, s.screen ? s.d * 0.36 : 0);
    pl.rotation.x = -Math.PI / 2;
    pl.castShadow = false;
  }
}

function servo(g: THREE.Group, s: Extract<Shape, { s: "servo" }>) {
  const body = plastic(s.color);
  rbox(g, s.w, s.h, s.d, body, 0, s.h / 2, 0, 1.5);
  rbox(g, s.w + 14, 2.4, s.d, body, 0, s.h * 0.72, 0, 0.6);
  cylY(g, 5, 4, plastic("#E8E8E6"), s.w * 0.25, s.h + 2, 0, 20);
  rbox(g, 30, 2, 6, plastic(s.horn ?? "#F4F4F2"), s.w * 0.25, s.h + 4.5, 0, 1);
}

function gearGeo(teeth: number, dia: number, t: number, bore: string | undefined, sprocket: boolean, spokes: boolean): THREE.BufferGeometry {
  const R = dia / 2, depth = Math.min(R * 0.14, 2.2 + R * 0.04), Rr = R - depth;
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2, step = (Math.PI * 2) / teeth;
    const pts: [number, number][] = sprocket
      ? [[Rr, a0], [R, a0 + step * 0.3], [R, a0 + step * 0.45], [Rr, a0 + step * 0.75]]
      : [[Rr, a0], [R, a0 + step * 0.22], [R, a0 + step * 0.48], [Rr, a0 + step * 0.7]];
    pts.forEach(([r, a], k) => (i === 0 && k === 0 ? s.moveTo(r * Math.cos(a), r * Math.sin(a)) : s.lineTo(r * Math.cos(a), r * Math.sin(a))));
  }
  s.closePath();
  const b = Math.max(1.6, R * 0.12);
  if (bore === "hex") {
    const p = new THREE.Path();
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2; if (i) p.lineTo(b * Math.cos(a), b * Math.sin(a)); else p.moveTo(b, 0); }
    s.holes.push(p);
  } else if (bore === "cross") {
    const w = 0.9, l = 2.4, p = new THREE.Path();
    p.moveTo(-w, -l); p.lineTo(w, -l); p.lineTo(w, -w); p.lineTo(l, -w); p.lineTo(l, w); p.lineTo(w, w); p.lineTo(w, l); p.lineTo(-w, l); p.lineTo(-w, w); p.lineTo(-l, w); p.lineTo(-l, -w); p.lineTo(-w, -w); p.lineTo(-w, -l);
    s.holes.push(p);
  } else if (bore === "square") {
    const q = 1.7, p = new THREE.Path();
    p.moveTo(-q, -q); p.lineTo(q, -q); p.lineTo(q, q); p.lineTo(-q, q); p.lineTo(-q, -q);
    s.holes.push(p);
  } else if (bore) s.holes.push(circle(0, 0, b, 16));
  if (spokes) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.holes.push(circle(Math.cos(a) * Rr * 0.58, Math.sin(a) * Rr * 0.58, Rr * 0.2, 16)); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, t, 0);
  return geo;
}

function standoffs(g: THREE.Group, s: Extract<Shape, { s: "standoff" }>) {
  const n = s.count ?? 1, mat = metal(s.color);
  for (let i = 0; i < n; i++) {
    const len = s.len * [1, 0.5, 0.25, 0.75][i % 4];
    cylY(g, s.d / 2, len, mat, (i - (n - 1) / 2) * 12, len / 2, 0, 6);
  }
}

function battery(g: THREE.Group, s: Extract<Shape, { s: "battery" }>) {
  rbox(g, s.w, s.h, s.d, plastic(s.color), 0, s.h / 2, 0, 3);
  if (s.band) rbox(g, s.w + 0.4, s.h * 0.3, s.d * 0.18, plastic(s.band), 0, s.h * 0.5, s.d * 0.3, 1);
  if (s.cells) {
    const cell = m("#2F6FB5", { metal: 0.3, rough: 0.35 });
    for (let i = 0; i < s.cells; i++) {
      const c = cylY(g, 9, s.d * 0.86, cell, (i - (s.cells - 1) / 2) * 19.5, s.h - 2, 0, 24);
      c.rotation.x = Math.PI / 2;
    }
  }
  if (s.label) {
    const pl = add(g, new THREE.PlaneGeometry(Math.min(s.w * 0.8, 70), Math.min(s.w * 0.8, 70) * 0.19), new THREE.MeshBasicMaterial({ map: label(s.label, s.color, "#F4F4F4") }), 0, s.h + 0.1, -s.d * 0.1);
    pl.rotation.x = -Math.PI / 2;
    pl.rotation.z = Math.PI / 2;
  }
  for (const [dx, c] of [[-4, "#D62F3A"], [4, "#1B1C1F"]] as const) {
    const lead = cylY(g, 0.9, 12, plastic(c), dx, s.h * 0.4, s.d / 2 + 5, 8);
    lead.rotation.x = Math.PI / 2;
  }
}

function sensor(g: THREE.Group, s: Extract<Shape, { s: "sensor" }>) {
  const body = plastic(s.color);
  rbox(g, s.w, s.h, s.d, body, 0, s.h / 2, 0, 2);
  const top = s.h + 0.05;
  const lens = m("#0B0D10", { rough: 0.1, metal: 0.4 });
  const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number) => { const p = add(g, geo, mat, x, top, z); p.rotation.x = -Math.PI / 2; p.castShadow = false; return p; };
  switch (s.eye) {
    case "color":
      flat(new THREE.CircleGeometry(s.w * 0.22, 24), lens, 0, 0);
      flat(new THREE.CircleGeometry(s.w * 0.06, 12), m("#FFFFFF", { glow: "#FFFFFF" }), s.w * 0.28, 0).position.y += 0.05;
      break;
    case "tof": flat(new THREE.PlaneGeometry(s.w * 0.45, s.d * 0.3), lens, 0, 0); break;
    case "eyes":
      for (const x of [-1, 1]) {
        cylY(g, s.d * 0.32, 4, plastic("#2BA3E0"), x * s.w * 0.24, top + 2, 0, 24);
        flat(new THREE.CircleGeometry(s.d * 0.22, 20), lens, x * s.w * 0.24, 0).position.y += 4.1;
      }
      break;
    case "button": cylY(g, s.w * 0.28, 4, plastic("#D32F2F"), 0, top + 2, 0, 24); break;
    case "dome": add(g, new THREE.SphereGeometry(s.w * 0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m("#E6F3FF", { glow: "#3C9BFF", rough: 0.2 }), 0, top, 0); break;
    case "lens": {
      const c = cylY(g, Math.min(s.h, s.w) * 0.32, 6, lens, 0, s.h / 2, s.d / 2 + 3, 28);
      c.rotation.x = Math.PI / 2;
      break;
    }
    case "magnet": flat(new THREE.CircleGeometry(s.w * 0.2, 20), plastic("#6B7178"), 0, 0); break;
    case "two": for (const x of [-1, 1]) flat(new THREE.CircleGeometry(s.w * 0.07, 12), m("#3AD27A", { glow: "#3AD27A" }), x * s.w * 0.25, -s.d * 0.25); break;
    case "force": cylY(g, s.w * 0.22, 8, plastic("#1E2024"), 0, top + 4, 0, 24); break;
    case "row":
      for (let i = 0; i < 3; i++) for (const dz of [-2.2, 2.2]) flat(new THREE.CircleGeometry(2, 14), plastic(dz < 0 ? "#1E2024" : "#3A6FD8"), (i - 1) * s.w * 0.3, dz);
      break;
  }
}

function axle(g: THREE.Group, s: Extract<Shape, { s: "axle" }>) {
  const mat = s.profile === "cross" ? plastic(s.color) : metal(s.color);
  const y = s.dia / 2;
  if (s.profile === "square") rbox(g, s.len, s.dia, s.dia, mat, 0, y, 0);
  else if (s.profile === "cross") {
    rbox(g, s.len, s.dia, s.dia * 0.38, mat, 0, y, 0);
    rbox(g, s.len, s.dia * 0.38, s.dia, mat, 0, y, 0);
  } else cylX(g, y, s.len, mat, 0, y, 0, s.profile === "hex" ? 6 : 18);
}

function pins(g: THREE.Group, s: Extract<Shape, { s: "pins" }>) {
  const mat = s.color === "#C9CED4" ? metal(s.color) : plastic(s.color);
  for (let i = 0; i < s.count; i++) {
    const x = (i - (s.count - 1) / 2) * 7;
    const z = (i % 2) * 4 - 2;
    cylY(g, 2.4, 14, mat, x, 7, z, 14);
    cylY(g, 3.2, 1.2, mat, x, 7, z, 14);
  }
}

function caster(g: THREE.Group, s: Extract<Shape, { s: "caster" }>) {
  const st = metal("#B9BEC4");
  if (s.kind === "ball") {
    add(g, new THREE.SphereGeometry(s.dia / 2, 24, 16), metal("#D7DBE0"), 0, s.dia / 2, 0);
    cylY(g, s.dia * 0.62, s.dia * 0.5, plastic("#2A2C30"), 0, s.dia * 0.78, 0, 24);
    rbox(g, s.dia * 1.6, 2, s.dia * 0.9, plastic("#2A2C30"), 0, s.dia + 0.4, 0, 0.6);
    return;
  }
  const h = s.dia + 10;
  rbox(g, s.dia * 1.5, 2, s.dia * 1.5, st, 0, h, 0, 1);
  cylY(g, s.dia * 0.45, 4, st, 0, h - 3, 0, 20);
  for (const x of [-1, 1]) rbox(g, 1.6, s.dia * 0.8, s.dia * 0.6, st, x * s.dia * 0.3, h - 4 - s.dia * 0.4, 0);
  cylX(g, s.dia / 2, s.dia * 0.45, plastic("#E9E9E6"), 0, s.dia / 2, 2, 28);
}

function gamepad(g: THREE.Group, s: Extract<Shape, { s: "gamepad" }>) {
  const body = plastic(s.color);
  rbox(g, 110, 24, 52, body, 0, 12, -8, 10);
  for (const x of [-1, 1]) {
    const grip = add(g, new THREE.CapsuleGeometry(16, 30, 6, 16), body, x * 46, 14, 14);
    grip.rotation.x = Math.PI / 2 - 0.25;
    grip.rotation.z = x * 0.3;
    cylY(g, 7, 6, plastic("#3A3D42"), x * 22, 27, 6, 20);
  }
  const acc = s.accent ?? "#8A8F96";
  for (let i = 0; i < 4; i++) cylY(g, 3.2, 2, plastic(i === 0 ? acc : "#8A8F96"), 38 + (i % 2 ? 0 : (i - 1) * 6), 24.5, -14 + (i % 2 ? (i - 2) * 6 : 0), 14);
  for (let i = 0; i < 4; i++) rbox(g, 5, 2, 5, plastic("#5B6068"), -38 + [0, 0, -6, 6][i], 24.5, -14 + [-6, 6, 0, 0][i], 0.8);
}

function slide(g: THREE.Group, s: Extract<Shape, { s: "slide" }>) {
  for (let i = 0; i < s.stages; i++) {
    const w = 40 - i * 7, h = 22 - i * 3;
    rbox(g, w, h, s.len - i * 6, m(i % 2 ? "#3A3F46" : s.color, { metal: 0.5, rough: 0.4 }), 0, h / 2 + i * 0.5, i * 3, 1);
  }
  cylY(g, 9, 6, plastic("#F2C300"), 0, 24, -s.len / 2 + 10, 24);
}

function swerve(g: THREE.Group, s: Extract<Shape, { s: "swerve" }>) {
  const R = s.wheel / 2, plateY = s.wheel + 10;
  rbox(g, 130, 4, 130, metal(s.color), 0, plateY, 0, 3);
  for (const side of [-1, 1]) rbox(g, 4, plateY - 8, 40, metal(s.color), side * 22, (plateY - 8) / 2 + 8, 0, 1);
  wheel(g, { s: "wheel", dia: s.wheel, width: 38, tire: "#2B2D31", hub: "#2B2D31", kind: "colson" });
  const mot = metal(s.motor);
  for (const [x, z, r] of [[-38, -38, 30], [38, 38, 18]] as const) {
    cylY(g, r, 56, mot, x, plateY + 30, z, 32);
    cylY(g, r + 0.3, 6, plastic("#BFC5CC"), x, plateY + 44, z, 32);
  }
  void R;
}

function breaker(g: THREE.Group) {
  rbox(g, 56, 30, 44, plastic("#1E2024"), 0, 15, 0, 3);
  rbox(g, 22, 8, 12, plastic("#D32F2F"), 0, 33, -4, 2);
  for (const x of [-1, 1]) {
    cylY(g, 5, 4, metal("#C9A227"), x * 18, 32, 12, 6);
  }
}

function disc(g: THREE.Group, s: Extract<Shape, { s: "disc" }>) {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, s.dia / 2, 0, Math.PI * 2, false);
  for (let i = 0; i < s.slots; i++) {
    const a = (i / s.slots) * Math.PI * 2, r0 = s.dia / 2 - 5, r1 = s.dia / 2 - 1.2, h = 0.9;
    const p = new THREE.Path();
    const pts = [[r0, -h], [r1, -h], [r1, h], [r0, h]].map(([r, o]) => [r * Math.cos(a) - o * Math.sin(a), r * Math.sin(a) + o * Math.cos(a)]);
    p.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) p.lineTo(x, y); p.lineTo(pts[0][0], pts[0][1]);
    sh.holes.push(p);
  }
  sh.holes.push(circle(0, 0, 2.6, 14));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 24 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 1.2, 0);
  add(g, geo, plastic(s.color));
}

function pantilt(g: THREE.Group, color: string) {
  const b = plastic(color), blue = plastic("#2E6FD8");
  rbox(g, 40, 3, 36, b, 0, 1.5, 0, 1);
  rbox(g, 23, 22, 12, blue, 0, 14, 0, 1);
  rbox(g, 30, 3, 14, b, 0, 27, 0, 1);
  for (const x of [-1, 1]) rbox(g, 3, 24, 14, b, x * 14, 39, 0, 1);
  rbox(g, 23, 12, 22, blue, 0, 40, 0, 1);
}

function holder(g: THREE.Group, color: string) {
  const b = plastic(color);
  rbox(g, 55, 2.5, 18, b, 0, 1.25, 0, 0.8);
  const face = new THREE.Shape();
  face.moveTo(-27.5, 0); face.lineTo(27.5, 0); face.lineTo(27.5, 24); face.lineTo(-27.5, 24); face.lineTo(-27.5, 0);
  for (const x of [-13, 13]) face.holes.push(circle(x, 13, 8.2, 24));
  const geo = new THREE.ExtrudeGeometry(face, { depth: 2.5, bevelEnabled: false, curveSegments: 16 });
  add(g, geo, b, 0, 0, -9);
}

function rocker(g: THREE.Group) {
  rbox(g, 21, 10, 15, plastic("#1E2024"), 0, 5, 0, 1);
  const r = rbox(g, 15, 3, 10, plastic("#2A2C30"), 0, 11, 0, 1);
  r.rotation.z = 0.18;
  for (const x of [-1, 1]) rbox(g, 0.6, 4, 3, metal("#C9CED4"), x * 4, 1, 0);
}

function poly(g: THREE.Group, s: Extract<Shape, { s: "poly" }>) {
  const sh = new THREE.Shape(), R = s.dia / 2;
  for (let i = 0; i <= s.sides; i++) {
    const a = (i / s.sides) * Math.PI * 2 + Math.PI / s.sides;
    if (i) sh.lineTo(R * Math.cos(a), R * Math.sin(a)); else sh.moveTo(R * Math.cos(a), R * Math.sin(a));
  }
  const holes = s.pitch ? grid(s.dia * 0.6, s.dia * 0.6, s.pitch, s.pitch * 0.5, 200) : [];
  add(g, slab(sh, s.t, holes, 1.6), s.color === "#26282C" ? m(s.color, { rough: 0.35, metal: 0.3 }) : plastic(s.color));
}

function foot(g: THREE.Group, s: Extract<Shape, { s: "foot" }>) {
  const r = s.dia / 2;
  const ball = add(g, new THREE.SphereGeometry(r, 24, 16), m(s.color, { rough: 0.9 }), 0, r * 0.8, 0);
  ball.scale.y = 0.8;
  cylY(g, r * 0.45, 18, metal("#BFC5CC"), 0, r * 1.4 + 7, 0, 16);
}

function bearing(g: THREE.Group, s: Extract<Shape, { s: "bearing" }>) {
  const ring = add(g, new THREE.TorusGeometry(s.dia / 2, Math.max(1.2, s.t / 2), 10, 48), s.dia > 50 ? plastic("#1E2024") : metal("#C9CED4"), 0, s.t / 2, 0);
  ring.rotation.x = Math.PI / 2;
  if (s.dia <= 50) cylY(g, s.dia * 0.6, s.t * 0.4, metal("#9EA5AD"), 0, s.t * 0.8, 0, 24);
}

function xframe(g: THREE.Group, s: Extract<Shape, { s: "xframe" }>) {
  const carbon = m(s.color, { rough: 0.35, metal: 0.3 });
  const L = s.span / 2;
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const arm = rbox(g, s.span, 4, s.arm, carbon, 0, 2, 0, 1.5);
    arm.rotation.y = a;
  }
  rbox(g, s.span * 0.35, 2, s.span * 0.25, carbon, 0, 4.5, 0, 3);
  rbox(g, s.span * 0.3, 2, s.span * 0.22, carbon, 0, 26, 0, 3);
  for (const x of [-1, 1]) for (const z of [-1, 1]) cylY(g, 2.5, 22, metal("#C9A227"), x * s.span * 0.11, 15, z * s.span * 0.08, 6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) cylY(g, s.arm * 0.7, 1, plastic("#3A3D42"), x * L * 0.7071, 4.6, z * L * 0.7071, 20);
}

function prop(g: THREE.Group, s: Extract<Shape, { s: "prop" }>) {
  const mat = m(s.color, { rough: 0.3, clear: s.color === "#2E8CFF" || s.color === "#F26B21" });
  cylY(g, 6, 6, plastic(s.color), 0, 5, 0, 20);
  for (let i = 0; i < s.blades; i++) {
    const a = (i / s.blades) * Math.PI * 2;
    const bl = rbox(g, s.dia / 2 - 5, 1.4, s.dia * 0.09, mat, Math.cos(a) * (s.dia / 4 + 2), 5, -Math.sin(a) * (s.dia / 4 + 2), 0.6);
    bl.rotation.set(0.25, a, 0, "YXZ");
  }
}

function bell(g: THREE.Group, s: Extract<Shape, { s: "bell" }>) {
  const r = s.dia / 2;
  cylY(g, r, s.h * 0.35, metal(s.color), 0, s.h * 0.175, 0, 32);
  cylY(g, r, s.h * 0.62, metal(s.bell ?? s.color), 0, s.h * 0.35 + s.h * 0.31, 0, 32);
  cylY(g, 2.5, 8, metal("#C9CED4"), 0, s.h + 4, 0, 12);
  for (const [dx, c] of [[-3, "#D62F3A"], [0, "#1B1C1F"], [3, "#F2C300"]] as const) {
    const w = cylY(g, 0.7, 14, plastic(c), dx, 2, r + 6, 8);
    w.rotation.x = Math.PI / 2;
  }
}

function puck(g: THREE.Group, s: Extract<Shape, { s: "puck" }>) {
  const r = s.dia / 2;
  cylY(g, r, 12, plastic(s.color), 0, 6, 0, 36);
  add(g, new THREE.SphereGeometry(r, 32, 10, 0, Math.PI * 2, 0, 0.5), plastic(s.color), 0, 12 - r * 0.88, 0);
  const arrow = new THREE.Shape();
  arrow.moveTo(0, 10); arrow.lineTo(6, -4); arrow.lineTo(0, 0); arrow.lineTo(-6, -4); arrow.lineTo(0, 10);
  const geo = new THREE.ShapeGeometry(arrow);
  geo.rotateX(-Math.PI / 2);
  add(g, geo, plastic("#F4F4F2"), 0, 12 + r * 0.13, 0);
}

function stick(g: THREE.Group, s: Extract<Shape, { s: "stick" }>) {
  rbox(g, s.w, s.h, s.d, plastic(s.color), 0, s.h / 2, 0, 1.5);
  if (s.lens) {
    const c = cylY(g, s.w * 0.36, 8, m("#0B0D10", { rough: 0.1, metal: 0.4 }), 0, s.h / 2, s.d / 2 + 4, 24);
    c.rotation.x = Math.PI / 2;
  }
  if (s.antenna) {
    const ant = cylY(g, 0.9, 50, plastic("#1E2024"), 0, s.h / 2, -s.d / 2 - 25, 8);
    ant.rotation.x = Math.PI / 2;
    cylY(g, 2.4, 10, plastic("#2E6FD8"), 0, s.h / 2, -s.d / 2 - 46, 12).rotation.x = Math.PI / 2;
  }
  if (s.label) {
    const pl = add(g, new THREE.PlaneGeometry(s.w * 0.8, s.w * 0.15), new THREE.MeshBasicMaterial({ map: label(s.label, s.color, "#F4F4F4") }), 0, s.h + 0.1, 0);
    pl.rotation.x = -Math.PI / 2;
  }
}

/** The 3D model of one kit part. */
export function makeKitPart(part: KitPart | undefined): THREE.Group {
  const g = new THREE.Group();
  if (!part) {
    rbox(g, 30, 30, 30, plastic("#888"), 0, 15, 0, 2);
    return g;
  }
  const s = part.shape;
  switch (s.s) {
    case "plate": plate(g, s); break;
    case "channel": channel(g, s); break;
    case "extrusion": extrusion(g, s); break;
    case "tube": tube(g, s); break;
    case "beam": beam(g, s); break;
    case "frame": frame(g, s); break;
    case "bracket": bracket(g, s); break;
    case "wheel": wheel(g, s); break;
    case "track": track(g, s); break;
    case "motor": motor(g, s); break;
    case "tt": tt(g, s.color); break;
    case "box": boxPart(g, s); break;
    case "servo": servo(g, s); break;
    case "gear": add(g, gearGeo(s.teeth, s.dia, s.t, s.bore, !!s.sprocket, !!s.spokes), s.color === "#8C9198" || s.color === "#9EA5AD" ? metal(s.color) : plastic(s.color)); break;
    case "standoff": standoffs(g, s); break;
    case "battery": battery(g, s); break;
    case "sensor": sensor(g, s); break;
    case "axle": axle(g, s); break;
    case "pins": pins(g, s); break;
    case "caster": caster(g, s); break;
    case "rocker": rocker(g); break;
    case "gamepad": gamepad(g, s); break;
    case "slide": slide(g, s); break;
    case "swerve": swerve(g, s); break;
    case "breaker": breaker(g); break;
    case "disc": disc(g, s); break;
    case "pantilt": pantilt(g, s.color); break;
    case "holder": holder(g, s.color); break;
    case "poly": poly(g, s); break;
    case "foot": foot(g, s); break;
    case "bearing": bearing(g, s); break;
    case "xframe": xframe(g, s); break;
    case "prop": prop(g, s); break;
    case "bell": bell(g, s); break;
    case "puck": puck(g, s); break;
    case "stick": stick(g, s); break;
  }
  return g;
}
