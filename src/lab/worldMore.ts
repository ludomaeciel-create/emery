// More of the drone world (world.ts): a village with a farm, a hut on a
// mountain peak, palm trees on the islands, and animals — sheep, horses and
// deer on the land, dolphins and a whale in the sea.
//
// Like world.ts: metres in, millimetres out (M), simple shapes made here,
// and every flat top is a Surface the drone can land on.

import * as THREE from "three";
import type { Surface } from "./world";

const M = 1000;

type Rnd = () => number;
type Ground = (x: number, z: number) => number;

/** What these add to the world, and how they move. */
export interface More {
  step(t: number): void;
}

const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w * M, h * M, d * M), m);
  b.position.set(x * M, y * M, z * M);
  b.castShadow = b.receiveShadow = true;
  return b;
};

// ─── Animals ────────────────────────────────────────────────────────────────

type Kind = "sheep" | "horse" | "deer";

/** A simple animal, standing on the ground, facing +x (metres: about life size). */
function animal(kind: Kind): THREE.Group {
  const a = new THREE.Group();
  if (kind === "sheep") {
    const wool = mat("#EEEBE3", 1), face = mat("#2C2724");
    a.add(box(1.2, 0.75, 0.7, wool, 0, 0.75, 0), box(0.32, 0.36, 0.3, face, 0.72, 0.95, 0));
    for (const lx of [-0.4, 0.4]) for (const lz of [-0.22, 0.22]) a.add(box(0.12, 0.42, 0.12, face, lx, 0.21, lz));
  } else if (kind === "horse") {
    const coat = mat("#7A4A2A"), dark = mat("#2E1D14");
    a.add(box(2.1, 0.9, 0.7, coat, 0, 1.45, 0), box(0.45, 1.0, 0.4, coat, 1.05, 1.9, 0), box(0.7, 0.36, 0.34, coat, 1.4, 2.35, 0), box(0.15, 0.6, 0.08, dark, 0.85, 2.1, 0));
    for (const lx of [-0.8, 0.8]) for (const lz of [-0.25, 0.25]) a.add(box(0.17, 1.05, 0.17, coat, lx, 0.52, lz));
    a.add(box(0.1, 0.8, 0.1, dark, -1.1, 1.3, 0));
  } else {
    const coat = mat("#A9764A"), pale = mat("#E8D8BF"), dark = mat("#3A2A1E");
    a.add(box(1.3, 0.6, 0.45, coat, 0, 1.0, 0), box(0.3, 0.6, 0.28, coat, 0.6, 1.4, 0), box(0.45, 0.25, 0.24, coat, 0.82, 1.72, 0), box(0.2, 0.18, 0.5, pale, -0.62, 1.05, 0));
    for (const lx of [-0.5, 0.5]) for (const lz of [-0.16, 0.16]) a.add(box(0.09, 0.75, 0.09, coat, lx, 0.37, lz));
    // Antlers.
    for (const s of [-1, 1]) a.add(box(0.05, 0.45, 0.05, dark, 0.7, 2.05, s * 0.12), box(0.05, 0.05, 0.3, dark, 0.7, 2.2, s * 0.24));
  }
  return a;
}

interface Herd {
  animals: { g: THREE.Group; home: THREE.Vector2; a: number; speed: number; r: number; phase: number }[];
}

/** A herd grazing round a place: each animal walks slowly on its own little circle and stops now and then. */
function herd(g: THREE.Group, kind: Kind, n: number, cx: number, cz: number, spread: number, ground: Ground, rnd: Rnd): Herd {
  const h: Herd = { animals: [] };
  for (let i = 0; i < n; i++) {
    const a = animal(kind);
    const home = new THREE.Vector2(cx + (rnd() - 0.5) * spread, cz + (rnd() - 0.5) * spread);
    const y = ground(home.x, home.y);
    if (y < 0.5) continue;
    a.position.set(home.x * M, y * M, home.y * M);
    g.add(a);
    h.animals.push({ g: a, home, a: rnd() * 6, speed: (kind === "horse" ? 0.5 : 0.25) * (0.6 + rnd() * 0.8), r: 2 + rnd() * 5, phase: rnd() * 10 });
  }
  return h;
}

function stepHerd(h: Herd, t: number, ground: Ground) {
  for (const b of h.animals) {
    // Walk a while, stop to eat a while.
    const walking = Math.sin(t * 0.15 + b.phase) > 0.2;
    if (walking) b.a += (b.speed / b.r) * 0.016;
    const x = b.home.x + Math.cos(b.a) * b.r, z = b.home.y + Math.sin(b.a) * b.r;
    b.g.position.set(x * M, ground(x, z) * M, z * M);
    b.g.rotation.y = -b.a - Math.PI / 2;
    // The head goes down to the grass when it stops.
    b.g.rotation.z = walking ? 0 : -0.06;
  }
}

// ─── Places ─────────────────────────────────────────────────────────────────

const HOUSE = ["#E9DFC9", "#D7B48A", "#C9D6DF", "#E7C4B1", "#F2EDE4"];

/** The village: houses with flat roofs (landable), a church tower, a farm with a barn, a fenced field. */
function village(g: THREE.Group, surfaces: Surface[], vx: number, vz: number, ground: Ground, rnd: Rnd) {
  const roofMat = mat("#7B5A48", 0.9), trim = mat("#5B4A3E"), glass = mat("#2E4558", 0.3);
  const y0 = ground(vx, vz);
  // Two streets crossing, with houses along them.
  for (let i = 0; i < 18; i++) {
    const along = (i % 9) * 28 - 112, side = i < 9 ? 1 : -1, ns = i % 2 === 0;
    const x = vx + (ns ? side * 17 : along), z = vz + (ns ? along : side * 17);
    if (Math.hypot(x - vx, z - vz) < 26) continue; // the square
    const w = 9 + rnd() * 4, d = 8 + rnd() * 3, h = 5.5 + rnd() * 3.5;
    const y = ground(x, z);
    const house = new THREE.Group();
    house.add(box(w, h, d, mat(HOUSE[i % HOUSE.length]), 0, h / 2, 0), box(w + 0.6, 0.5, d + 0.6, roofMat, 0, h + 0.25, 0));
    for (let k = -1; k <= 1; k++) house.add(box(1.3, 1.4, 0.1, glass, k * (w / 3.2), h * 0.6, d / 2 + 0.05), box(1.3, 1.4, 0.1, glass, k * (w / 3.2), h * 0.6, -d / 2 - 0.05));
    house.add(box(1.4, 2.3, 0.12, trim, 0, 1.15, d / 2 + 0.06));
    house.position.set(x * M, y * M, z * M);
    g.add(house);
    surfaces.push({ kind: "box", what: "roof", x0: x - w / 2 - 0.3, x1: x + w / 2 + 0.3, z0: z - d / 2 - 0.3, z1: z + d / 2 + 0.3, y0: y - 1, y1: y + h + 0.5 });
  }
  // The church on the square: a tower with a flat top (and a little flag).
  const tx = vx + 10, tz = vz - 10;
  const tower = new THREE.Group();
  tower.add(box(6, 22, 6, mat("#EDE6DA"), 0, 11, 0), box(6.6, 0.6, 6.6, roofMat, 0, 22.3, 0), box(1.6, 3, 0.2, glass, 0, 17, 3.05));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, 4 * M, 6), trim);
  pole.position.set(2.4 * M, 24.6 * M, 2.4 * M);
  const flag = box(1.6, 1, 0.05, mat("#C8312F"), 3.2, 26, 2.4);
  tower.add(pole, flag);
  tower.position.set(tx * M, y0 * M, tz * M);
  tower.traverse((o) => (o.castShadow = true));
  g.add(tower);
  surfaces.push({ kind: "box", what: "roof", x0: tx - 3.3, x1: tx + 3.3, z0: tz - 3.3, z1: tz + 3.3, y0: y0 - 1, y1: y0 + 22.6 });
  // The farm, south of the village: a red barn, a silo, a fenced field.
  const fx = vx + 120, fz = vz + 130, fy = ground(fx, fz);
  const barn = new THREE.Group();
  barn.add(box(22, 9, 14, mat("#A63A2E"), 0, 4.5, 0), box(23, 0.6, 15, mat("#4A4A4A"), 0, 9.3, 0), box(5, 6, 0.2, mat("#F2EDE4"), 0, 3, 7.1));
  barn.position.set(fx * M, fy * M, fz * M);
  g.add(barn);
  surfaces.push({ kind: "box", what: "roof", x0: fx - 11.5, x1: fx + 11.5, z0: fz - 7.5, z1: fz + 7.5, y0: fy - 1, y1: fy + 9.6 });
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(3 * M, 3 * M, 16 * M, 20), mat("#C9CDD2", 0.5));
  silo.position.set((fx + 16) * M, (fy + 8) * M, fz * M);
  silo.castShadow = true;
  g.add(silo);
  surfaces.push({ kind: "cyl", what: "roof", x: fx + 16, z: fz, r: 3, y0: fy - 1, y1: fy + 16 });
  // A fence round the field (posts and two rails).
  const wood = mat("#8A6A4A", 0.95), F = { x0: fx - 70, x1: fx + 50, z0: fz + 20, z1: fz + 110 };
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
    for (const h of [0.6, 1.1]) {
      const r = box(len, 0.1, 0.08, wood, (x0 + x1) / 2, ground((x0 + x1) / 2, (z0 + z1) / 2) + h, (z0 + z1) / 2);
      r.rotation.y = -a;
      g.add(r);
    }
    for (let k = 0; k <= len; k += 6) {
      const px = x0 + Math.cos(a) * k, pz = z0 + Math.sin(a) * k;
      g.add(box(0.14, 1.3, 0.14, wood, px, ground(px, pz) + 0.65, pz));
    }
  };
  rail(F.x0, F.z0, F.x1, F.z0);
  rail(F.x1, F.z0, F.x1, F.z1);
  rail(F.x1, F.z1, F.x0, F.z1);
  rail(F.x0, F.z1, F.x0, F.z0);
  return { field: F };
}

/** A hut on the highest peak near the city, with a flat roof to land on: the mountain challenge. */
function hut(g: THREE.Group, surfaces: Surface[], best: { x: number; z: number; y: number }) {
  const { x, z, y } = best;
  const h = new THREE.Group();
  h.add(box(8, 4, 6, mat("#6B4A34", 0.95), 0, 2, 0), box(8.8, 0.5, 6.8, mat("#3E3E40"), 0, 4.25, 0), box(1.2, 2, 0.1, mat("#2E1D14"), 0, 1, 3.05));
  // Painted on the roof: an H, so it is easy to find from the air.
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(4.5 * M, 4.5 * M), new THREE.MeshStandardMaterial({ color: "#F2C230", roughness: 0.8 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 4.52 * M;
  h.add(pad);
  // It stands on a stone base, so no corner floats over the slope.
  h.add(box(9.5, 6, 7.5, mat("#77706A"), 0, -3, 0));
  h.position.set(x * M, y * M, z * M);
  h.traverse((o) => (o.castShadow = true));
  g.add(h);
  surfaces.push({ kind: "box", what: "hut", x0: x - 4.4, x1: x + 4.4, z0: z - 3.4, z1: z + 3.4, y0: y - 8, y1: y + 4.5 });
  return best;
}

/** Palm trees on the islands (and a beach hut on the biggest one). */
function islands(g: THREE.Group, surfaces: Surface[], list: { x: number; z: number; r: number; h: number }[], ground: Ground, rnd: Rnd, light: boolean) {
  const n = light ? 40 : 120;
  const trunkGeo = new THREE.CylinderGeometry(0.18 * M, 0.3 * M, 8 * M, 6);
  trunkGeo.translate(0, 4 * M, 0);
  const leafGeo = new THREE.ConeGeometry(3.2 * M, 1.2 * M, 7);
  leafGeo.translate(0, 8.2 * M, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat("#8C6B4A"), n), leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: "#3E8A3A", roughness: 0.8, flatShading: true }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let k = 0;
  for (let tries = 0; tries < n * 12 && k < n; tries++) {
    const is = list[Math.floor(rnd() * list.length)];
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * is.r * 0.85;
    const x = is.x + Math.cos(a) * r, z = is.z + Math.sin(a) * r, y = ground(x, z);
    if (y < 1 || y > is.h * 0.7) continue;
    m4.compose(p.set(x * M, y * M, z * M), q.setFromEuler(e.set((rnd() - 0.5) * 0.25, rnd() * 6, (rnd() - 0.5) * 0.25)), s.setScalar(0.8 + rnd() * 0.5));
    trunks.setMatrixAt(k, m4);
    leaves.setMatrixAt(k, m4);
    k++;
  }
  trunks.count = leaves.count = k;
  trunks.castShadow = leaves.castShadow = true;
  g.add(trunks, leaves);
  // A beach hut on the biggest island.
  const big = list.reduce((a, b) => (b.r > a.r ? b : a));
  const hx = big.x - big.r * 0.55, hz = big.z, hy = ground(hx, hz);
  const hut = new THREE.Group();
  hut.add(box(6, 3, 5, mat("#D9B98A"), 0, 1.5, 0), box(7, 0.4, 6, mat("#7A5A3A"), 0, 3.2, 0));
  hut.position.set(hx * M, hy * M, hz * M);
  hut.traverse((o) => (o.castShadow = true));
  g.add(hut);
  surfaces.push({ kind: "box", what: "roof", x0: hx - 3.5, x1: hx + 3.5, z0: hz - 3, z1: hz + 3, y0: hy - 1, y1: hy + 3.4 });
}

// ─── Sea animals ────────────────────────────────────────────────────────────

/** A dolphin (or, bigger and darker, a whale): a long smooth body with a fin, nose along +x. */
function swimmer(color: string, len: number) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5 * M, 16, 10), m);
  body.scale.set(len, len * 0.22, len * 0.24);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(len * 0.07 * M, len * 0.16 * M, 4), m);
  fin.position.set(-len * 0.05 * M, len * 0.14 * M, 0);
  fin.rotation.z = -0.4;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(len * 0.08 * M, len * 0.02 * M, len * 0.28 * M), m);
  tail.position.set(-len * 0.5 * M, 0, 0);
  g.add(body, fin, tail);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

export function addMore(g: THREE.Group, surfaces: Surface[], o: { ground: Ground; rnd: Rnd; light: boolean; seaY: number; village: { x: number; z: number }; islands: { x: number; z: number; r: number; h: number }[]; coast: number; peak: { x: number; z: number; y: number } }): More & { peak: { x: number; z: number; y: number } } {
  const { ground, rnd, light, seaY } = o;
  const v = village(g, surfaces, o.village.x, o.village.z, ground, rnd);
  const peak = hut(g, surfaces, o.peak);
  islands(g, surfaces, o.islands, ground, rnd, light);
  // Herds: sheep and horses in the farm's field, deer at the forest edges west of the city.
  const F = v.field;
  const herds = [
    herd(g, "sheep", light ? 10 : 22, (F.x0 + F.x1) / 2 - 20, (F.z0 + F.z1) / 2, 60, ground, rnd),
    herd(g, "horse", light ? 3 : 6, (F.x0 + F.x1) / 2 + 30, (F.z0 + F.z1) / 2, 30, ground, rnd),
    herd(g, "deer", light ? 5 : 10, -1500, -900, 220, ground, rnd),
    herd(g, "deer", light ? 4 : 8, 2300, -2400, 200, ground, rnd),
  ];
  for (const h of herds) for (const b of h.animals) b.g.traverse((x) => (x.castShadow = true));
  // A pod of dolphins jumping off the beach, and a whale further out.
  const dolphins = Array.from({ length: light ? 3 : 6 }, (_, i) => {
    const d = swimmer("#6F8290", 2.4);
    g.add(d);
    return { d, i, a: rnd() * 6, r: 60 + rnd() * 40, speed: 7 + rnd() * 2 };
  });
  const whale = swimmer("#33404A", 15);
  g.add(whale);
  const spout = new THREE.Sprite(new THREE.SpriteMaterial({ color: "#FFFFFF", transparent: true, opacity: 0, depthWrite: false }));
  spout.scale.set(3 * M, 8 * M, 1);
  g.add(spout);
  const W = { x: -900, z: o.coast + 1800 };
  return {
    peak,
    step(t) {
      for (const h of herds) stepHerd(h, t, ground);
      // Each dolphin swims round in a circle and leaps out every few seconds.
      for (const f of dolphins) {
        const a = f.a + (t * f.speed) / f.r;
        const x = 220 + Math.cos(a) * f.r, z = o.coast + 420 + Math.sin(a) * f.r * 0.6;
        const jump = (t * 0.45 + f.i * 0.37) % 1; // 0..1: the leap is the first quarter
        const up = jump < 0.25 ? Math.sin((jump / 0.25) * Math.PI) : -0.4;
        f.d.position.set(x * M, (seaY + up * 2.2 - 0.3) * M, z * M);
        f.d.rotation.set(0, -a - Math.PI / 2, jump < 0.25 ? (0.5 - jump / 0.25) * 1.4 : 0);
        f.d.visible = up > -0.3;
      }
      // The whale rises, breathes (a spout), and goes back down: every 20 seconds.
      const w = (t % 20) / 20;
      const rise = Math.sin(Math.min(1, w / 0.45) * Math.PI);
      whale.position.set((W.x + ((t * 0.8) % 3000)) * M, (seaY - 3.5 + rise * 3.2) * M, W.z * M);
      whale.rotation.z = (0.5 - Math.min(1, w / 0.45)) * 0.25;
      whale.visible = rise > 0.02;
      spout.position.set(whale.position.x + 2 * M, (seaY + 4 + rise * 2) * M, whale.position.z);
      (spout.material as THREE.SpriteMaterial).opacity = w > 0.18 && w < 0.32 ? 0.85 * Math.sin(((w - 0.18) / 0.14) * Math.PI) : 0;
    },
  };
}
