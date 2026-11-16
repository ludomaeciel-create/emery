// The wide world around the drone park, 20 km across: a city of streets and
// towers, hills with forests, lakes and animals (cows, sheep, horses, deer),
// a village with a farm, big mountains to the north with a hut on a peak, and
// to the south a beach, a pier, a lighthouse, boats, an island, dolphins and a
// whale in the ocean. Birds fly and clouds drift.
//
// Scene units are millimetres (like the rest of the Test room); the layout
// below is in metres and converted with M. The park in the middle (±32 m) is
// built by room.ts. Everything flat on top (roofs, cars, boats, the pier,
// the lighthouse) is a surface the drone can land on: see `surfaces`.
//
// All shapes are simple and made here (no downloaded models), merged into a
// few big meshes so a school PC or a phone can draw a 2 km world.

import * as THREE from "three";
import { canvasTex } from "./parts";
import { makeCar } from "./city";
import { Water } from "three/examples/jsm/objects/Water.js";
import { addMore } from "./worldMore";

const M = 1000;

/** Where the drone can be and what it can land on (metres; y is the top). */
export type Surface =
  | { kind: "box"; what: SurfaceKind; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
  | { kind: "cyl"; what: SurfaceKind; x: number; z: number; r: number; y0: number; y1: number };
/** The "Go to" places. */
export type Place = "park" | "tower" | "village" | "farm" | "hut" | "pier" | "boat" | "island";
export type SurfaceKind = "roof" | "car" | "boat" | "pier" | "lighthouse" | "helipad" | "hut";

/** How big the world is: past this (metres, from the middle) the map ends. */
export const WORLD_R = 10000;
/** The detailed land around the city (metres); the far land beyond it is coarser. */
const NEAR = { x: 3500, z0: -4200, z1: 2600 };
/** The far land reaches this far out (metres). */
const FAR = 12000;
/** The sea's surface, metres (the city's streets are at 0). */
export const SEA_Y = -2;
/** Where the sunlight comes from (the room puts its sun there too). */
export const SUN_DIR = new THREE.Vector3(-0.3, 0.83, 0.43).normalize();
/** Where the city ends and the beach begins (metres along z, to the south). */
const COAST = 430;
const CITY = 460;

// ─── The ground's shape ─────────────────────────────────────────────────────

/** Smooth random numbers (value noise), the same every time. */
function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 5; i++) {
    s += a * vnoise(x * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The islands out at sea (metres): middle, radius, height. */
const ISLANDS = [
  { x: 1900, z: 2900, r: 340, h: 34 },
  { x: -2600, z: 4600, r: 520, h: 70 },
  { x: 5200, z: 6400, r: 700, h: 120 },
];
/** The village and its farm, east of the city (metres). */
export const VILLAGE = { x: 4300, z: -700 };

/** Above this height (metres) the mountains are white: only the high tops. */
function snowAt(x: number, z: number) {
  return 520 + 480 * smooth(-3000, -7500, z) + 80 * vnoise(x / 140, z / 140);
}

/** How much of the fine detail the ground keeps here: all of it near the city, none at the edge of the detailed land. */
function detail(x: number, z: number) {
  const e = Math.max(Math.abs(x) / NEAR.x, z < 0 ? -z / -NEAR.z0 : z / NEAR.z1);
  return 1 - smooth(0.78, 0.97, e);
}

/** The height of the ground (metres) at x, z: flat in the city, hills, mountains, lakes, the sea floor, islands. */
export function groundAt(x: number, z: number): number {
  // Outside the city: how far into the countryside (east, west, north).
  const d = Math.max(Math.abs(x) - CITY, -z - CITY, 0);
  let h = 0;
  if (d > 0) {
    const k = detail(x, z);
    const north = smooth(-CITY, -1800, z); // the mountains rise to the north
    const amp = 70 + 560 * north;
    // Near the city: fine hills and sharp crests (they fade out far away).
    const n = fbm(x / 700 + 11, z / 700 - 3);
    const ridge = 1 - Math.abs(fbm(x / 380 - 5, z / 380 + 7) * 2 - 1);
    const near = amp * (0.35 + 0.55 * n + 0.35 * ridge * north);
    // Far away: big smooth shapes — high mountains to the north, rolling hills and lakes east and west.
    const bigNorth = smooth(-2500, -7000, z);
    const nf = fbm(x / 2300 + 4, z / 2300 + 9);
    const rf = 1 - Math.abs(fbm(x / 1500 + 2, z / 1500 - 6) * 2 - 1);
    const far = (90 + 1050 * bigNorth) * (0.2 + 0.6 * nf + 0.7 * rf * bigNorth) + 260 * north - 160 * (1 - bigNorth) * smooth(0.55, 0.75, vnoise(x / 1700, z / 1700));
    h = smooth(0, 450, d) * (near * k + far * (1 - k));
    // A flat meadow for the village and its farm.
    const v = smooth(420, 260, Math.hypot(x - VILLAGE.x, z - VILLAGE.z));
    if (v > 0) h = h * (1 - v) + 14 * v;
  }
  // To the south the land slopes into the sea: a beach, then deep water.
  const c = smooth(COAST, COAST + 120, z);
  if (c > 0) h = h * (1 - c) + (-9 + 4 * vnoise(x / 60, z / 60) - 30 * smooth(COAST + 400, COAST + 3000, z)) * c;
  // Islands rise out of the sea.
  for (const is of ISLANDS) {
    const q = Math.hypot(x - is.x, z - is.z) / is.r;
    if (q < 1.25) h = Math.max(h, SEA_Y - 8 + (is.h + 8) * smooth(1.25, 0.25, q) * (0.75 + 0.35 * vnoise(x / 120, z / 120)));
  }
  return h;
}

/**
 * The ground exactly as a land mesh draws it: the heights of its grid, and
 * the same two triangles per square that three.js's PlaneGeometry makes. The
 * drone and the camera use this, so they never sink into a drawn hill.
 */
class HeightGrid {
  constructor(readonly x0: number, readonly z0: number, readonly cx: number, readonly cz: number, readonly n: number, readonly h: Float32Array) {}
  static of(geo: THREE.PlaneGeometry, x0: number, z0: number, w: number, d: number, n: number) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const h = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) h[i] = pos.getY(i) / M;
    return new HeightGrid(x0, z0, w / n, d / n, n, h);
  }
  covers(x: number, z: number) {
    return x >= this.x0 && x <= this.x0 + this.cx * this.n && z >= this.z0 && z <= this.z0 + this.cz * this.n;
  }
  at(x: number, z: number) {
    const fx = Math.min(this.n - 1e-6, Math.max(0, (x - this.x0) / this.cx)), fz = Math.min(this.n - 1e-6, Math.max(0, (z - this.z0) / this.cz));
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, W = this.n + 1;
    const a = this.h[ix + W * iz], b = this.h[ix + W * (iz + 1)], c = this.h[ix + 1 + W * (iz + 1)], d = this.h[ix + 1 + W * iz];
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }
  /** The highest grid point in a box (metres): a true top of the drawn ground. */
  top(x0: number, x1: number, z0: number, z1: number) {
    let best = { x: 0, z: 0, y: -1e9 };
    for (let iz = 0; iz <= this.n; iz++) for (let ix = 0; ix <= this.n; ix++) {
      const x = this.x0 + ix * this.cx, z = this.z0 + iz * this.cz;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const y = this.h[ix + (this.n + 1) * iz];
      if (y > best.y) best = { x, z, y };
    }
    return best;
  }
}

// ─── Textures ───────────────────────────────────────────────────────────────

const STYLES = [
  { wall: "#C9C2B6", glass: "#2E4558", lit: "#F3D58A" },
  { wall: "#8E9AA6", glass: "#22384A", lit: "#E9E3C4" },
  { wall: "#B5865E", glass: "#30404C", lit: "#F2C77A" },
  { wall: "#DDE3E8", glass: "#3A6C8C", lit: "#CFE6F2" }, // glass towers
];

/** A wall of windows: 4 windows across, 4 floors up (one floor is 3.2 m, one window 4 m). */
function facade(style: (typeof STYLES)[number], tower: boolean) {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = style.wall;
    c.fillRect(0, 0, w, h);
    for (let fy = 0; fy < 4; fy++) for (let fx = 0; fx < 4; fx++) {
      const x = fx * 64, y = fy * 64;
      c.fillStyle = Math.random() < 0.12 ? style.lit : style.glass;
      if (tower) c.fillRect(x + 3, y + 6, 58, 50);
      else c.fillRect(x + 12, y + 14, 40, 36);
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.fillRect(x + (tower ? 3 : 12), y + (tower ? 6 : 14), tower ? 58 : 40, 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function roofTex() {
  const t = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = "#6E7175";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = ["#7A7D81", "#62656A", "#85888C"][i % 3];
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Ripples for the sea: a normal map drawn from smooth noise, moved a little every frame. */
function waterNormals() {
  const S = 256;
  const hgt = (x: number, y: number) => fbm(x / 22, y / 22) + 0.5 * vnoise(x / 7, y / 7);
  return canvasTex(S, S, (c) => {
    const img = c.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = hgt((x + 1) % S, y) - hgt((x + S - 1) % S, y), dy = hgt(x, (y + 1) % S) - hgt(x, (y + S - 1) % S);
      const n = new THREE.Vector3(-dx * 3, -dy * 3, 1).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}

function cloudTex() {
  return canvasTex(256, 128, (c, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w * (0.2 + 0.6 * Math.random()), y = h * (0.45 + 0.25 * Math.random()), r = 18 + Math.random() * 34;
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

// ─── Building geometry: many buildings in a few meshes ──────────────────────

class Batch {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** A flat quad from four corners (mm), with the texture repeated `ru` × `rv` times. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ru: number, rv: number) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    const i = this.pos.length / 3;
    for (const [p, u, v] of [[a, 0, 0], [b, ru, 0], [c, ru, rv], [d, 0, rv]] as [THREE.Vector3, number, number][]) {
      this.pos.push(p.x, p.y, p.z);
      this.nrm.push(n.x, n.y, n.z);
      this.uv.push(u, v);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** A box's walls (and, if `top`, its top), metres in, millimetres out. */
  box(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, top: Batch | null, uPer = 16, vPer = 12.8) {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x * M, y * M, z * M);
    const hh = (y1 - y0) / vPer;
    this.quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), (x1 - x0) / uPer, hh);
    this.quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), (x1 - x0) / uPer, hh);
    this.quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), (z1 - z0) / uPer, hh);
    this.quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), (z1 - z0) / uPer, hh);
    top?.quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), (x1 - x0) / 12, (z1 - z0) / 12);
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  }
}

// ─── Birds ──────────────────────────────────────────────────────────────────

interface Flock {
  wings: [THREE.InstancedMesh, THREE.InstancedMesh];
  birds: { a: number; r: number; y: number; speed: number; phase: number }[];
  cx: number;
  cz: number;
}

function makeFlock(n: number, color: string, size: number, cx: number, cz: number, height: number, radius: number, speed: number): Flock {
  // One wing: a thin triangle, from the body out to the tip.
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.22, 1, 0, 0.05], 3));
  wing.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const left = new THREE.InstancedMesh(wing, mat, n), right = new THREE.InstancedMesh(wing, mat, n);
  for (const w of [left, right]) {
    w.frustumCulled = false;
    w.userData.size = size;
  }
  const birds = Array.from({ length: n }, (_, i) => ({ a: (i / n) * Math.PI * 2 + Math.random() * 0.4, r: radius * (0.7 + 0.5 * Math.random()), y: height + (Math.random() - 0.5) * 18, speed: speed * (0.85 + 0.3 * Math.random()), phase: Math.random() * 6 }));
  return { wings: [left, right], birds, cx, cz };
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

function stepFlock(f: Flock, t: number) {
  const [left, right] = f.wings, size = left.userData.size as number;
  f.birds.forEach((b, i) => {
    const a = b.a + (t * b.speed) / b.r;
    const x = f.cx + Math.cos(a) * b.r, z = f.cz + Math.sin(a) * b.r * 0.7, y = b.y + Math.sin(t * 0.7 + b.phase) * 4;
    const heading = Math.atan2(Math.cos(a) * 0.7, -Math.sin(a)); // along the circle
    const flap = Math.sin(t * 9 + b.phase) * 0.55;
    tmpP.set(x * M, y * M, z * M);
    tmpS.setScalar(size * M);
    for (const [w, side] of [[left, 1], [right, -1]] as [THREE.InstancedMesh, number][]) {
      tmpE.set(0, heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2), side * flap, "YXZ");
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpP, tmpQ, tmpS);
      w.setMatrixAt(i, tmpM);
    }
  });
  left.instanceMatrix.needsUpdate = right.instanceMatrix.needsUpdate = true;
}

// ─── The world ──────────────────────────────────────────────────────────────

export interface World {
  group: THREE.Group;
  /** Roofs, cars, boats, the pier, the lighthouse: what can be landed on (and hit from the side). */
  surfaces: Surface[];
  /** Waves, birds, clouds, boats and animals move. `t` in seconds. */
  step(t: number): void;
  /** The hut on the mountain peak (metres). */
  peak: { x: number; z: number; y: number };
  /** The ground as it is drawn, metres (land, hills, mountains; the sea floor under the water). */
  height(x: number, z: number): number;
  /** Places to go straight to (the "Go to" menu): where to put the drone, metres. */
  places: { id: Place; x: number; z: number }[];
}

/** `light`: a phone or a small PC — fewer trees, clouds and birds, a coarser ground. */
export function buildWorld(light: boolean): World {
  const g = new THREE.Group();
  const surfaces: Surface[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  // The city's ground: asphalt streets and pavements (the park in the middle is room.ts's).
  const asph = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#4A4D52";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = ["#55585D", "#3F4246", "#5E6166"][i % 3];
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  asph.wrapS = asph.wrapT = THREE.RepeatWrapping;
  asph.repeat.set(160, 160);
  const city = new THREE.Mesh(new THREE.PlaneGeometry(CITY * 2 * M, (CITY + COAST + 20) * M), new THREE.MeshStandardMaterial({ map: asph, roughness: 0.95 }));
  city.rotation.x = -Math.PI / 2;
  city.position.set(0, -5, ((COAST + 20 - CITY) / 2) * M);
  city.receiveShadow = true;
  g.add(city);
  const blockMat = new THREE.MeshStandardMaterial({ color: "#9C9A94", roughness: 0.9 });

  // Buildings, block by block: a grid of 70 m with 14 m streets, taller in the middle.
  const walls = STYLES.map(() => new Batch());
  const roofs = new Batch();
  const pavements = new Batch();
  const pavementTops = new Batch();
  let tallest: { x: number; z: number; w: number; d: number; h: number } | null = null;
  for (let bx = -6; bx <= 6; bx++) for (let bz = -6; bz <= 5; bz++) {
    const cx = bx * 70, cz = bz * 70;
    if (Math.abs(cx) < 70 && Math.abs(cz) < 70) continue; // the park
    if (cz + 28 > COAST - 30) continue; // the promenade and the beach
    // The block's pavement, 15 cm up.
    pavements.box(cx - 28, cx + 28, cz - 28, cz + 28, -0.005, 0.15, pavementTops, 8, 8);
    const centre = Math.hypot(cx, cz);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (rnd() < 0.12) continue; // a gap: a little square
      const w = 16 + rnd() * 8, d = 16 + rnd() * 8;
      const tower = rnd() < Math.max(0.03, 0.22 - centre / 2500);
      const h = tower ? 80 + rnd() * 70 : (10 + rnd() * 34) * (1.3 - Math.min(0.7, centre / 600));
      const x = cx + lx * 13, z = cz + lz * 13;
      const style = tower ? 3 : Math.floor(rnd() * 3);
      walls[style].box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0, h, roofs);
      surfaces.push({ kind: "box", what: "roof", x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: -1, y1: h });
      if (!tallest || h > tallest.h) tallest = { x, z, w, d, h };
    }
  }
  const towerWalls = walls.map((b, i) => {
    const m = b.mesh(new THREE.MeshStandardMaterial({ map: facade(STYLES[i], i === 3), roughness: i === 3 ? 0.25 : 0.85, metalness: i === 3 ? 0.35 : 0 }));
    g.add(m);
    return m;
  });
  void towerWalls;
  g.add(roofs.mesh(new THREE.MeshStandardMaterial({ map: roofTex(), roughness: 0.95 })));
  g.add(pavements.mesh(blockMat), pavementTops.mesh(blockMat));

  // A helipad on the tallest tower: the best place to land.
  if (tallest) {
    const t = tallest;
    const padTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = "#2F3338";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#F2C230";
      c.lineWidth = 12;
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.4, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#F2F2F2";
      c.font = "bold 150px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("H", w / 2, h / 2 + 8);
    });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(Math.min(t.w, t.d) * 0.42 * M, 40), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.8 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(t.x * M, t.h * M + 30, t.z * M);
    g.add(pad);
    const roof = surfaces.find((s) => s.kind === "box" && s.x0 === t.x - t.w / 2 && s.z0 === t.z - t.d / 2);
    if (roof) roof.what = "helipad";
  }

  // Parked cars along the streets.
  for (let i = 0; i < (light ? 14 : 30); i++) {
    const along = Math.round((rnd() - 0.5) * 12) * 70 + (rnd() - 0.5) * 40;
    const street = (Math.floor(rnd() * 12) - 6) * 70 + 35;
    const ns = rnd() < 0.5; // a street running north–south
    const x = ns ? street + 4.5 : along, z = ns ? along : street + 4.5;
    if (Math.abs(x) < 40 && Math.abs(z) < 40) continue;
    if (z > COAST - 40 || Math.abs(x) > CITY - 10 || z < -CITY + 10) continue;
    const car = makeCar(i + 5);
    car.position.set(x * M, 0, z * M);
    car.rotation.y = ns ? Math.PI / 2 : 0;
    g.add(car);
    surfaces.push(ns ? { kind: "box", what: "car", x0: x - 0.9, x1: x + 0.9, z0: z - 2.1, z1: z + 2.1, y0: -1, y1: 1.45 } : { kind: "box", what: "car", x0: x - 2.1, x1: x + 2.1, z0: z - 0.9, z1: z + 0.9, y0: -1, y1: 1.45 });
  }

  // The land around: hills, forests, mountains, the beach and the sea floor.
  // Near the city one detailed mesh; beyond it, out to 12 km, a coarser one
  // (its middle is pushed down out of sight, under the detailed one).
  const cSand = new THREE.Color("#D8C49A"), cGrass = new THREE.Color("#6E9A4A"), cDry = new THREE.Color("#93A35A"), cForest = new THREE.Color("#3F6B35"), cRock = new THREE.Color("#7C746A"), cDark = new THREE.Color("#5E5850"), cSnow = new THREE.Color("#F2F4F6"), cWet = new THREE.Color("#9C8B66");
  const tc = new THREE.Color();
  const landMesh = (geo: THREE.PlaneGeometry, hide: ((x: number, z: number) => boolean) | null, step: number, under = 0) => {
    const lp = geo.attributes.position as THREE.BufferAttribute;
    const col: number[] = [];
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i) / M, z = lp.getZ(i) / M;
      const inCity = Math.abs(x) < CITY && z > -CITY && z < COAST;
      let y = inCity ? -1 : groundAt(x, z);
      if (hide?.(x, z)) y -= 60;
      else y -= under;
      lp.setY(i, y * M);
      const slope = (Math.abs(groundAt(x + step, z) - groundAt(x - step, z)) + Math.abs(groundAt(x, z + step) - groundAt(x, z - step))) * (8 / step);
      const snowLine = snowAt(x, z);
      if (y < SEA_Y + 0.3) tc.copy(cWet);
      else if (y < 3 && (z > COAST - 20 || Math.hypot(x, z) > 1500)) tc.copy(cSand);
      else if (y > snowLine && slope < 22) tc.copy(cSnow);
      else if (slope > 14 || y > snowLine - 90) tc.copy(cRock).lerp(cDark, vnoise(x / 70, z / 70));
      else tc.copy(cGrass).lerp(cDry, 0.5 * vnoise(x / 400 + 3, z / 400)).lerp(cForest, smooth(0.45, 0.65, vnoise(x / 160, z / 160)));
      const shade = 0.9 + 0.18 * vnoise(x / 30, z / 30);
      col.push(tc.r * shade, tc.g * shade, tc.b * shade);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    m.receiveShadow = true;
    return m;
  };
  const SIZE_X = NEAR.x * 2, Z0 = NEAR.z0, Z1 = NEAR.z1, seg = light ? 110 : 190;
  const land = new THREE.PlaneGeometry(SIZE_X * M, (Z1 - Z0) * M, seg, seg);
  land.rotateX(-Math.PI / 2);
  land.translate(0, 0, ((Z0 + Z1) / 2) * M);
  g.add(landMesh(land, null, 8));
  const farSeg = light ? 120 : 220;
  const farLand = new THREE.PlaneGeometry(FAR * 2 * M, FAR * 2 * M, farSeg, farSeg);
  farLand.rotateX(-Math.PI / 2);
  const cell = (FAR * 2) / farSeg;
  const hidden = (x: number, z: number) => Math.abs(x) < NEAR.x - cell && z > NEAR.z0 + cell && z < NEAR.z1 - cell;
  // 40 cm lower: where the two meshes overlap at the edge, the detailed one is always on top (no flicker).
  g.add(landMesh(farLand, hidden, cell / 2, 0.4));
  const nearGrid = HeightGrid.of(land, -NEAR.x, Z0, SIZE_X, Z1 - Z0, seg), farGrid = HeightGrid.of(farLand, -FAR, -FAR, FAR * 2, FAR * 2, farSeg);
  /** The ground as drawn (metres): the city's own ground, else the detailed land, else the far land (the higher where both show). */
  const heightAt = (x: number, z: number) => {
    if (Math.abs(x) < CITY && z > -CITY && z < COAST) return groundAt(x, z);
    const inNear = nearGrid.covers(x, z), farShows = !hidden(x, z) && farGrid.covers(x, z);
    if (inNear && farShows) return Math.max(nearGrid.at(x, z), farGrid.at(x, z));
    if (inNear) return nearGrid.at(x, z);
    if (farShows) return farGrid.at(x, z);
    return groundAt(x, z);
  };

  // Forests: many simple pines on the gentle slopes (one mesh for all of them).
  const nTrees = light ? 450 : 1600;
  const crown = new THREE.ConeGeometry(2.6 * M, 9 * M, 7);
  crown.translate(0, 7.5 * M, 0);
  const trunk = new THREE.CylinderGeometry(0.35 * M, 0.45 * M, 3.2 * M, 5);
  trunk.translate(0, 1.6 * M, 0);
  const maxTrees = nTrees + (light ? 700 : 2600);
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: "#2F5A2E", roughness: 0.95, flatShading: true }), maxTrees);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: "#5A4030", roughness: 1 }), maxTrees);
  let placed = 0;
  for (let tries = 0; tries < nTrees * 8 && placed < nTrees; tries++) {
    const x = (rnd() - 0.5) * 5600, z = -3600 + rnd() * 4000;
    const y = groundAt(x, z);
    if (y < 4 || y > 260) continue;
    if (Math.abs(x) < CITY + 20 && z > -CITY - 20) continue;
    if (vnoise(x / 160, z / 160) < 0.42) continue; // forests in patches, meadows between
    const s = 0.7 + rnd() * 0.7;
    tmpM.compose(tmpP.set(x * M, (y - 0.3) * M, z * M), tmpQ.setFromEuler(tmpE.set(0, rnd() * 6, 0)), tmpS.setScalar(s));
    crowns.setMatrixAt(placed, tmpM);
    trunks.setMatrixAt(placed, tmpM);
    placed++;
  }
  // Far forests, out to the edge of the world (bigger patches, same pines).
  const far = light ? 700 : 2600;
  for (let tries = 0; tries < far * 10 && placed < nTrees + far; tries++) {
    const x = (rnd() - 0.5) * 2 * (FAR - 500), z = (rnd() - 0.5) * 2 * (FAR - 500);
    if ((Math.abs(x) < NEAR.x && z > NEAR.z0 && z < NEAR.z1) || z > COAST) continue; // not in the city's land, not on the islands (palms there)
    const y = groundAt(x, z);
    if (y < 4 || y > snowAt(x, z) - 160) continue;
    if (vnoise(x / 500, z / 500) < 0.5) continue;
    const s = 0.8 + rnd() * 0.9;
    tmpM.compose(tmpP.set(x * M, (y - 0.5) * M, z * M), tmpQ.setFromEuler(tmpE.set(0, rnd() * 6, 0)), tmpS.setScalar(s));
    crowns.setMatrixAt(placed, tmpM);
    trunks.setMatrixAt(placed, tmpM);
    placed++;
  }
  crowns.count = trunks.count = placed;
  crowns.castShadow = true;
  g.add(crowns, trunks);

  // Cows grazing on the meadows east and west of the city.
  const cowMat = new THREE.MeshStandardMaterial({ color: "#F4F1EA", roughness: 0.9 }), spotMat = new THREE.MeshStandardMaterial({ color: "#2B2522", roughness: 0.9 });
  const cows: THREE.Group[] = [];
  for (let i = 0; i < (light ? 6 : 14); i++) {
    const side = i % 2 ? 1 : -1, x = side * (CITY + 90 + rnd() * 160), z = -200 + rnd() * 450;
    const y = groundAt(x, z);
    if (y < 1) continue;
    const cow = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2000, 1000, 800), cowMat);
    body.position.y = 1100;
    const spot = new THREE.Mesh(new THREE.BoxGeometry(700, 1010, 810), spotMat);
    spot.position.set(300, 1100, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(600, 550, 500), spotMat);
    head.position.set(1150, 1350, 0);
    cow.add(body, spot, head);
    for (const lx of [-750, 750]) for (const lz of [-280, 280]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(180, 650, 180), cowMat);
      leg.position.set(lx, 320, lz);
      cow.add(leg);
    }
    cow.position.set(x * M, y * M, z * M);
    cow.rotation.y = rnd() * Math.PI * 2;
    cow.traverse((o) => (o.castShadow = true));
    g.add(cow);
    cows.push(cow);
  }

  // The sea (and the lakes: all water is at sea level). On a PC it mirrors the
  // sky, the city and the mountains, with moving waves; on a phone a simpler
  // shiny surface (the mirror draws the world twice).
  const normals = waterNormals();
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  let water: Water | null = null;
  if (!light) {
    normals.colorSpace = THREE.NoColorSpace;
    water = new Water(new THREE.PlaneGeometry(FAR * 4 * M, FAR * 4 * M), {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals: normals,
      sunDirection: SUN_DIR.clone(),
      sunColor: 0x6d7a86,
      waterColor: 0x0f5a80,
      distortionScale: 2.4,
      fog: true,
    });
    water.material.uniforms.size.value = 0.0012;
    water.rotation.x = -Math.PI / 2;
    water.position.y = SEA_Y * M;
    g.add(water);
  } else {
    normals.repeat.set(600, 600);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(FAR * 4 * M, FAR * 4 * M), new THREE.MeshStandardMaterial({ color: "#1C5878", roughness: 0.12, metalness: 0.35, normalMap: normals, normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.94 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = SEA_Y * M;
    g.add(sea);
  }

  // The promenade, a pier into the sea, and a lighthouse at its end.
  const prom = new THREE.Mesh(new THREE.BoxGeometry(CITY * 2 * M, 300, 20 * M), new THREE.MeshStandardMaterial({ color: "#B9AE98", roughness: 0.9 }));
  prom.position.set(0, 150, (COAST - 12) * M);
  prom.receiveShadow = true;
  g.add(prom);
  const wood = new THREE.MeshStandardMaterial({ color: "#8A6A4A", roughness: 0.9 });
  const pierX = 120, pierZ0 = COAST - 4, pierZ1 = COAST + 230;
  const pier = new THREE.Mesh(new THREE.BoxGeometry(6 * M, 0.5 * M, (pierZ1 - pierZ0) * M), wood);
  pier.position.set(pierX * M, 1.0 * M, ((pierZ0 + pierZ1) / 2) * M);
  pier.castShadow = pier.receiveShadow = true;
  g.add(pier);
  for (let z = pierZ0 + 10; z < pierZ1; z += 14) for (const dx of [-2.6, 2.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, 12 * M, 8), wood);
    post.position.set((pierX + dx) * M, -5 * M, z * M);
    g.add(post);
  }
  surfaces.push({ kind: "box", what: "pier", x0: pierX - 3, x1: pierX + 3, z0: pierZ0, z1: pierZ1, y0: 0.7, y1: 1.25 });
  const lh = new THREE.Group();
  const stripes = canvasTex(16, 256, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#C8312F" : "#F4F4F2";
      c.fillRect(0, (i * h) / 8, w, h / 8);
    }
  });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * M, 3.2 * M, 24 * M, 24), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }));
  tower.position.y = 12 * M;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.8 * M, 1.8 * M, 2.4 * M, 16), new THREE.MeshStandardMaterial({ color: "#FFF2B0", emissive: "#FFE27A", emissiveIntensity: 1.2 }));
  lamp.position.y = 25.2 * M;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(3 * M, 3 * M, 0.5 * M, 24), new THREE.MeshStandardMaterial({ color: "#2B2F35", roughness: 0.6 }));
  cap.position.y = 26.6 * M;
  lh.add(tower, lamp, cap);
  lh.position.set(pierX * M, 1.25 * M, (pierZ1 + 4) * M);
  lh.traverse((o) => (o.castShadow = true));
  g.add(lh);
  surfaces.push({ kind: "cyl", what: "lighthouse", x: pierX, z: pierZ1 + 4, r: 3.2, y0: SEA_Y - 5, y1: 1.25 + 26.85 });

  // Boats out on the water, rocking a little (and you can land on their decks).
  const boats: { g: THREE.Group; phase: number }[] = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: "#F2F2EE", roughness: 0.5 }), deckMat = new THREE.MeshStandardMaterial({ color: "#A27C55", roughness: 0.8 });
  for (let i = 0; i < 5; i++) {
    const x = -520 + i * 260 + rnd() * 60, z = COAST + 260 + rnd() * 700, len = 9 + rnd() * 8;
    const b = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(len * M, 1.6 * M, 3.4 * M), hullMat);
    hull.position.y = 0.4 * M;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len * M * 0.96, 0.12 * M, 3.2 * M), deckMat);
    deck.position.y = 1.26 * M;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(len * 0.3 * M, 1.6 * M, 2.4 * M), hullMat);
    cabin.position.set(-len * 0.2 * M, 2.1 * M, 0);
    b.add(hull, deck, cabin);
    b.position.set(x * M, SEA_Y * M, z * M);
    b.rotation.y = rnd() * Math.PI;
    b.traverse((o) => (o.castShadow = true));
    g.add(b);
    boats.push({ g: b, phase: rnd() * 6 });
    // The deck is the surface (the boat's long side follows its turn: a rough, safe box).
    const c = Math.abs(Math.cos(b.rotation.y)), s = Math.abs(Math.sin(b.rotation.y));
    const hx = (len / 2) * c + 1.6 * s, hz = (len / 2) * s + 1.6 * c;
    surfaces.push({ kind: "box", what: "boat", x0: x - hx * 0.8, x1: x + hx * 0.8, z0: z - hz * 0.8, z1: z + hz * 0.8, y0: SEA_Y - 1, y1: SEA_Y + 1.3 });
  }

  // Clouds, high up.
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex(), transparent: true, depthWrite: false, opacity: 0.9 });
  const clouds: THREE.Sprite[] = [];
  for (let i = 0; i < (light ? 18 : 60); i++) {
    const c = new THREE.Sprite(cloudMat);
    const s = 300 + rnd() * 700;
    c.scale.set(s * M, s * 0.5 * M, 1);
    c.position.set((rnd() - 0.5) * 2 * FAR * M, (650 + rnd() * 900 + (i % 5 === 0 ? 1200 : 0)) * M, (rnd() - 0.5) * 2 * FAR * M);
    g.add(c);
    clouds.push(c);
  }

  // Birds: seagulls over the shore, pigeons round the park, eagles over the mountains.
  const flocks = [
    makeFlock(light ? 8 : 16, "#F4F4F2", 0.55, 60, COAST + 60, 28, 120, 9),
    makeFlock(light ? 6 : 12, "#7C8088", 0.35, 0, 0, 22, 45, 7),
    makeFlock(3, "#4A3526", 1.1, -300, -1400, 260, 220, 12),
  ];
  for (const f of flocks) g.add(...f.wings);

  // The village and farm, the hut on the peak, the islands' palms, more animals.
  const more = addMore(g, surfaces, { ground: heightAt, rnd, light, seaY: SEA_Y, village: VILLAGE, islands: ISLANDS, coast: COAST, peak: farGrid.top(-3200, 3200, -7800, NEAR.z0 - 200) });

  // The places of the "Go to" menu: the middle of each landing spot.
  const mid = (s: Surface | undefined) => (s ? (s.kind === "box" ? { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 } : { x: s.x, z: s.z }) : { x: 0, z: 0 });
  const nearest = (what: string, x: number, z: number) => surfaces.filter((s) => s.what === what).sort((a, b) => Math.hypot(mid(a).x - x, mid(a).z - z) - Math.hypot(mid(b).x - x, mid(b).z - z))[0];
  const places: World["places"] = [
    { id: "park", x: 0, z: 0 },
    { id: "tower", ...mid(surfaces.find((s) => s.what === "helipad")) },
    { id: "village", ...mid(nearest("roof", VILLAGE.x + 10, VILLAGE.z - 10)) },
    { id: "farm", ...mid(nearest("roof", VILLAGE.x + 120, VILLAGE.z + 130)) },
    { id: "hut", ...mid(surfaces.find((s) => s.what === "hut")) },
    { id: "pier", x: 120, z: COAST + 200 },
    { id: "boat", ...mid(surfaces.find((s) => s.what === "boat")) },
    { id: "island", x: ISLANDS[1].x, z: ISLANDS[1].z },
  ];

  return {
    group: g,
    surfaces,
    places,
    height: heightAt,
    peak: more.peak,
    step(t) {
      if (water) water.material.uniforms.time.value = t * 0.5;
      else normals.offset.set(t * 0.004, t * 0.0025);
      more.step(t);
      for (const f of flocks) stepFlock(f, t);
      for (const b of boats) {
        b.g.rotation.z = Math.sin(t * 0.9 + b.phase) * 0.03;
        b.g.position.y = (SEA_Y + Math.sin(t * 1.1 + b.phase) * 0.12) * M;
      }
      for (const [i, c] of clouds.entries()) c.position.x += (i % 2 ? 0.6 : 0.4) * M * 0.016;
      for (const [i, cow] of cows.entries()) cow.rotation.y += Math.sin(t * 0.2 + i) * 0.0008;
    },
  };
}
