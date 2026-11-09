// City things for the Test room: buildings, roads, cars, people, lamps, round
// trees, racing hoops and living-room furniture. Millimetres, simple shapes
// with painted textures and soft edges, our own designs.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { canvasTex, std } from "./parts";

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, shadow = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
};
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));

/** Soft reflections for paint and glass (a studio light box, made on the fly). */
export function environment(renderer: THREE.WebGLRenderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return env;
}

/** A sky: blue overhead fading to a pale haze at the horizon. */
export function makeSky(): THREE.Mesh {
  const tex = canvasTex(4, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#4F86C6");
    g.addColorStop(0.45, "#8DB8E2");
    g.addColorStop(0.5, "#D6E4EE");
    g.addColorStop(1, "#D6E4EE");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90000, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  return sky;
}

// ─── Textures ───────────────────────────────────────────────────────────────

const noise = (c: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size = 2) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[i % colors.length];
    c.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
};

export function asphalt(rx: number, ry: number) {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#4A4D52";
    c.fillRect(0, 0, w, h);
    noise(c, w, h, 5000, ["#55585D", "#3F4246", "#5E6166", "#44474B"]);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

export function paving(rx: number, ry: number) {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#B9B4AA";
    c.fillRect(0, 0, w, h);
    noise(c, w, h, 2500, ["#C3BEB4", "#ADA89E"]);
    c.strokeStyle = "#9A958B";
    c.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(0, (i * h) / 4); c.lineTo(w, (i * h) / 4); c.stroke();
      for (let j = 0; j < 4; j++) {
        const x = ((j + (i % 2) * 0.5) * w) / 4;
        c.beginPath(); c.moveTo(x, (i * h) / 4); c.lineTo(x, ((i + 1) * h) / 4); c.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

export function lawn(rx: number, ry: number) {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#5C8A3C";
    c.fillRect(0, 0, w, h);
    noise(c, w, h, 7000, ["#679645", "#527D35", "#6E9D4B", "#4F7832"], 2);
    // Mowing stripes.
    c.fillStyle = "rgba(255,255,255,0.04)";
    c.fillRect(0, 0, w / 2, h);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

/** A building's face: rows of windows in a wall colour; `floors` × `bays` windows per tile. */
function facade(wall: string, glass: string, floors: number, bays: number) {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = wall;
    c.fillRect(0, 0, w, h);
    noise(c, w, h, 900, ["rgba(0,0,0,0.05)", "rgba(255,255,255,0.05)"], 3);
    const fh = h / floors, bw = w / bays;
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const x = b * bw + bw * 0.18, y = f * fh + fh * 0.22, ww = bw * 0.64, wh = fh * 0.56;
        const lit = Math.random() < 0.12;
        const g = c.createLinearGradient(x, y, x + ww, y + wh);
        g.addColorStop(0, lit ? "#F3DFA4" : glass);
        g.addColorStop(1, lit ? "#D8B96A" : "#1C2833");
        c.fillStyle = g;
        c.fillRect(x, y, ww, wh);
        c.fillStyle = "rgba(255,255,255,0.25)";
        c.fillRect(x, y + wh, ww, 3);
      }
  });
}

// ─── City ───────────────────────────────────────────────────────────────────

const WALLS = ["#C9B79C", "#B7C1C9", "#D8CCB8", "#A9907A", "#C4C9BE", "#E0D6C6", "#9FA8B3"];

/** A building `w` × `d`, `h` tall (mm), with windows, a roof edge and roof boxes. */
export function makeBuilding(w: number, d: number, h: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const wall = WALLS[seed % WALLS.length], floors = Math.max(2, Math.round(h / 3200));
  const side = (len: number) => {
    const t = facade(wall, "#3B5468", 4, 4);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, Math.round(len / 4000)), floors / 4);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  };
  const roof = std("#6B6E72", { roughness: 0.95 });
  const mats = [side(d), side(d), roof, roof, side(w), side(w)];
  g.add(mesh(new THREE.BoxGeometry(w, h, d), mats, 0, h / 2, 0));
  // A ground floor with shop windows, a parapet, roof machinery.
  g.add(mesh(new THREE.BoxGeometry(w + 60, 3400, d + 60), std(seed % 2 ? "#3A3F45" : "#5B4A3E", { roughness: 0.7 }), 0, 1700, 0));
  const shop = new THREE.MeshPhysicalMaterial({ color: "#20303C", roughness: 0.08, metalness: 0.3 });
  g.add(mesh(new THREE.BoxGeometry(w + 80, 2200, d * 0.7), shop, 0, 1500, 0, false));
  g.add(mesh(new THREE.BoxGeometry(w * 0.7, 2200, d + 80), shop, 0, 1500, 0, false));
  g.add(mesh(new THREE.BoxGeometry(w + 200, 400, d + 200), std("#8D8F92", { roughness: 0.8 }), 0, h + 200, 0));
  for (let i = 0; i < 2 + (seed % 3); i++) g.add(mesh(new THREE.BoxGeometry(1600, 1200, 1400), std("#A7ABAF", { metalness: 0.4, roughness: 0.5 }), ((i * 2731) % (w * 0.6)) - w * 0.3, h + 600, ((i * 1931) % (d * 0.5)) - d * 0.25));
  return g;
}

/** A round leafy tree, about 6 m tall × `s`. */
export function makeRoundTree(s = 1, seed = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(120, 200, 2600, 10), std("#5E4632", { roughness: 0.95 }), 0, 1300, 0));
  const greens = ["#4E7F35", "#5A8C3E", "#467530", "#62953F"];
  const blobs = [[0, 3900, 0, 1500], [900, 3400, 300, 1050], [-800, 3500, -400, 1100], [200, 4700, -300, 1100], [-300, 3200, 800, 950], [500, 3600, -900, 950]];
  const k = Math.abs(Math.round(seed));
  for (const [i, [x, y, z, r]] of blobs.entries()) {
    const m = mesh(new THREE.IcosahedronGeometry(r, 1), std(greens[(i + k) % greens.length], { roughness: 0.9, flatShading: true }), x, y, z);
    m.rotation.set(i, seed + i * 0.7, 0);
    g.add(m);
  }
  g.scale.setScalar(s);
  g.rotation.y = seed;
  return g;
}

/** A street lamp, 5 m tall, its arm along +x. */
export function makeLamp(): THREE.Group {
  const g = new THREE.Group();
  const metal = std("#3C4248", { metalness: 0.6, roughness: 0.45 });
  g.add(mesh(new THREE.CylinderGeometry(70, 110, 5000, 12), metal, 0, 2500, 0));
  g.add(mesh(new THREE.CylinderGeometry(220, 260, 400, 12), metal, 0, 200, 0));
  const arm = mesh(new THREE.CylinderGeometry(40, 40, 1000, 8), metal, 450, 4900, 0);
  arm.rotation.z = Math.PI / 2;
  g.add(arm);
  g.add(mesh(rbox(600, 150, 300, 60), metal, 950, 4870, 0));
  g.add(mesh(new THREE.BoxGeometry(520, 20, 240), new THREE.MeshStandardMaterial({ color: "#FFF6DC", emissive: "#FFE9B0", emissiveIntensity: 0.4 }), 950, 4790, 0, false));
  return g;
}

/** A park bench, 1.8 m long along x. */
export function makeBench(): THREE.Group {
  const g = new THREE.Group();
  const wood = std("#8A5B35", { roughness: 0.8 }), iron = std("#2B2F33", { metalness: 0.5, roughness: 0.5 });
  for (let i = 0; i < 3; i++) g.add(mesh(rbox(1800, 40, 120, 15), wood, 0, 440, -150 + i * 140));
  for (let i = 0; i < 2; i++) {
    const b = mesh(rbox(1800, 40, 110, 15), wood, 0, 620 + i * 160, 260);
    b.rotation.x = -0.25;
    g.add(b);
  }
  for (const x of [-750, 750]) {
    g.add(mesh(new THREE.BoxGeometry(60, 440, 520), iron, x, 220, 0));
    g.add(mesh(new THREE.BoxGeometry(60, 500, 60), iron, x, 700, 270));
  }
  return g;
}

const CAR_COLORS = ["#C8312F", "#2D62C9", "#E9ECEF", "#24272B", "#8A9199", "#2F8F5B", "#E1A23A", "#5B3A8C"];

/** A small car, 4.2 m long, facing +x. */
export function makeCar(seed = 0): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: CAR_COLORS[seed % CAR_COLORS.length], roughness: 0.3, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.15 });
  const glass = new THREE.MeshPhysicalMaterial({ color: "#1B2530", roughness: 0.05, metalness: 0.6 });
  const black = std("#1A1B1D", { roughness: 0.8 });
  const tail = new THREE.MeshBasicMaterial({ color: "#4A0A0C", toneMapped: false });
  g.add(mesh(rbox(4200, 700, 1760, 200), paint, 0, 600, 0));
  g.add(mesh(rbox(2300, 650, 1580, 260), paint, -250, 1180, 0));
  // Windows: a slightly smaller dark box inside the cabin shows through as glass.
  g.add(mesh(rbox(2340, 520, 1600, 220), glass, -250, 1190, 0, false));
  g.add(mesh(rbox(4230, 160, 1780, 70), black, 0, 330, 0));
  for (const z of [-620, 620]) {
    g.add(mesh(new THREE.BoxGeometry(60, 140, 300), new THREE.MeshStandardMaterial({ color: "#FFF8E8", emissive: "#FFF2C8", emissiveIntensity: 0.6 }), 2110, 700, z, false));
    g.add(mesh(new THREE.BoxGeometry(60, 140, 300), tail, -2110, 720, z, false));
  }
  // Brake lights: street.ts turns them bright red while the car slows or waits.
  g.userData.tail = tail;
  const tyre = std("#151617", { roughness: 0.9 }), rim = std("#B9BEC4", { metalness: 0.8, roughness: 0.3 });
  for (const x of [-1350, 1350]) for (const z of [-800, 800]) {
    const w = mesh(new THREE.CylinderGeometry(330, 330, 230, 24), tyre, x, 330, z);
    w.rotation.x = Math.PI / 2;
    g.add(w);
    const r = mesh(new THREE.CylinderGeometry(200, 200, 240, 16), rim, x, 330, z, false);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }
  return g;
}

export interface Walker {
  group: THREE.Group;
  /** Swing the legs and arms: `phase` grows as they walk (0: standing). */
  walk(phase: number): void;
}

const SHIRTS = ["#C8312F", "#2D62C9", "#E1A23A", "#2F8F5B", "#E9ECEF", "#7A4FA0", "#D9667A"];
const SKINS = ["#7A4B2E", "#A0663F", "#5C3A24", "#C68A5E", "#8D5A3B"];

/** A person, 1.7 m, facing +x. */
export function makePerson(seed = 0): Walker {
  const g = new THREE.Group();
  const shirt = std(SHIRTS[seed % SHIRTS.length], { roughness: 0.85 }), trousers = std(seed % 2 ? "#2F3540" : "#4A5A6E", { roughness: 0.85 });
  const skin = std(SKINS[seed % SKINS.length], { roughness: 0.7 }), hair = std("#1E1611");
  const limb = (r: number, len: number, mat: THREE.Material, y: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, y, z);
    pivot.add(mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat, 0, -len / 2 - r, 0));
    g.add(pivot);
    return pivot;
  };
  const legs = [limb(70, 720, trousers, 880, -100), limb(70, 720, trousers, 880, 100)];
  for (const l of legs) l.add(mesh(rbox(240, 90, 110, 30), std("#222"), 50, -880 + 45, 0));
  g.add(mesh(new THREE.CapsuleGeometry(185, 420, 4, 14), shirt, 0, 1180, 0));
  const arms = [limb(55, 560, shirt, 1440, -250), limb(55, 560, shirt, 1440, 250)];
  g.add(mesh(new THREE.CylinderGeometry(55, 60, 90, 10), skin, 0, 1500, 0));
  g.add(mesh(new THREE.SphereGeometry(115, 20, 16), skin, 10, 1620, 0));
  const cap = mesh(new THREE.SphereGeometry(120, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 1640, 0);
  g.add(cap);
  return {
    group: g,
    walk(phase) {
      const a = Math.sin(phase) * 0.45;
      legs[0].rotation.z = a;
      legs[1].rotation.z = -a;
      arms[0].rotation.z = -a * 0.8;
      arms[1].rotation.z = a * 0.8;
    },
  };
}

export interface Signal {
  group: THREE.Group;
  /** The three car lights. */
  set(red: boolean, yellow: boolean, green: boolean): void;
  /** The walking-man light: true = walk (green), false = wait (red). */
  walk(on: boolean): void;
}

/** A soft glow round a lit lamp. */
let glowTex: THREE.Texture | null = null;
function glow(color: string, size: number) {
  glowTex ??= canvasTex(64, 64, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
  sp.scale.setScalar(size);
  sp.visible = false;
  return sp;
}

/** One lamp: its own colour, bright when on, dim (but still that colour) when off. */
function lamp(g: THREE.Group, color: string, x: number, y: number, z: number, r: number, face: "x" | "z") {
  const off = new THREE.Color(color).multiplyScalar(0.12);
  const mat = new THREE.MeshBasicMaterial({ color: off, toneMapped: false });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat);
  m.position.set(x, y, z);
  m.rotation.y = face === "x" ? Math.PI / 2 : 0;
  g.add(m);
  const halo = glow(color, r * 6);
  halo.position.set(x + (face === "x" ? 40 : 0), y, z + (face === "z" ? 40 : 0));
  g.add(halo);
  return (on: boolean) => {
    mat.color.set(on ? new THREE.Color(color) : off);
    halo.visible = on;
  };
}

/** A signal head: a black box with red, yellow and green lamps under visors, facing +x. */
function signalHead(g: THREE.Group, x: number, y: number, z: number) {
  const metal = std("#1B1D20", { roughness: 0.6 });
  g.add(mesh(rbox(260, 1250, 420, 50), metal, x, y, z));
  // A white border makes it stand out against the sky, as on real ones.
  g.add(mesh(new THREE.BoxGeometry(20, 1450, 600), std("#E9ECEF"), x - 140, y, z));
  const fronts: ((on: boolean) => void)[] = [];
  for (const [i, color] of ["#FF2B2B", "#FFB000", "#19E36B"].entries()) {
    const ly = y + 380 - i * 380;
    fronts.push(lamp(g, color, x + 132, ly, z, 145, "x"));
    const visor = mesh(new THREE.CylinderGeometry(165, 165, 200, 20, 1, true, 0, Math.PI), metal, x + 230, ly + 15, z, false);
    visor.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    g.add(visor);
  }
  return fronts;
}

/** A traffic-light pole: the car lights face +x (one on the pole, one over the lane at `reach`
 *  along +z), the walk light faces +z, a push button below it. */
export function makeSignal(reach = 0): Signal {
  const g = new THREE.Group();
  const metal = std("#2E3338", { metalness: 0.5, roughness: 0.5 });
  const tall = reach ? 5600 : 3600;
  g.add(mesh(new THREE.CylinderGeometry(80, 100, tall, 12), metal, 0, tall / 2, 0));
  const heads = [signalHead(g, 160, 3000, 0)];
  if (reach) {
    const arm = mesh(new THREE.CylinderGeometry(55, 55, reach + 300, 10), metal, 0, 5450, reach / 2);
    arm.rotation.x = Math.PI / 2;
    g.add(arm);
    heads.push(signalHead(g, 160, 4750, reach));
  }
  // The pedestrian light (a standing man on red, a walking one on green) and its push button.
  g.add(mesh(rbox(340, 640, 200, 40), std("#1B1D20"), 0, 2000, 170));
  const stop = lamp(g, "#FF2B2B", 0, 2150, 272, 110, "z"), go = lamp(g, "#19E36B", 0, 1850, 272, 110, "z");
  g.add(mesh(rbox(180, 240, 120, 30), std("#E1C23A"), 0, 1150, 130));
  return {
    group: g,
    set(a, b, c) {
      for (const [r, y, gr] of heads) {
        r(a);
        y(b);
        gr(c);
      }
    },
    walk(w) {
      go(w);
      stop(!w);
    },
  };
}

export interface Hoop {
  group: THREE.Group;
  setState(state: "next" | "done" | "later"): void;
}

/** A racing hoop: a striped ring 1.6 m across on a slim pole, its middle `HOOP_Y` up. It faces ±x. */
export const HOOP_R = 800, HOOP_TUBE = 60, HOOP_Y = 1900;
export function makeHoop(n: number): Hoop {
  const g = new THREE.Group();
  const stripes = canvasTex(256, 8, (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? "#FFFFFF" : "#F2F2F2";
      c.fillRect((i * w) / 16, 0, w / 16, h);
    }
  });
  stripes.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.MeshPhysicalMaterial({ map: stripes, color: "#E4E7EB", roughness: 0.35, clearcoat: 0.6, emissive: "#000000" });
  const ring = mesh(new THREE.TorusGeometry(HOOP_R, HOOP_TUBE, 16, 64), mat, 0, HOOP_Y, 0);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  const metal = std("#596069", { metalness: 0.6, roughness: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(35, 35, HOOP_Y - HOOP_R, 10), metal, 0, (HOOP_Y - HOOP_R) / 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(260, 300, 60, 20), metal, 0, 30, 0));
  const tex = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = "#1B1E23";
    c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#FFFFFF";
    c.font = "bold 80px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(n), w / 2, h / 2 + 4);
  });
  const sign = new THREE.Mesh(new THREE.CircleGeometry(220, 32), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0, HOOP_Y + HOOP_R + 320, 0);
  g.add(sign);
  return {
    group: g,
    setState(state) {
      mat.color.set(state === "next" ? "#FF5D7A" : state === "done" ? "#3CC27A" : "#E4E7EB");
      mat.emissive.set(state === "next" ? "#5A0F1E" : "#000000");
    },
  };
}

// ─── Living room (the robot car's room) ─────────────────────────────────────

export function parquet(rx: number, ry: number) {
  const t = canvasTex(256, 256, (c, w, h) => {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 2; j++) {
        const shade = 168 + (((i * 7 + j * 13) * 37) % 34);
        c.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.74)}, ${Math.round(shade * 0.5)})`;
        const x = j * (w / 2) + ((i % 2) * w) / 4;
        c.fillRect(x % w, (i * h) / 8, w / 2, h / 8);
        if (x + w / 2 > w) c.fillRect(0, (i * h) / 8, (x + w / 2) % w, h / 8);
        c.fillStyle = "rgba(70, 40, 20, 0.35)";
        c.fillRect(0, (i * h) / 8, w, 1.5);
        c.fillRect(x % w, (i * h) / 8, 1.5, h / 8);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

/** A sofa `w` long, its back toward −z. */
export function makeSofa(w: number, color = "#5C6B7A"): THREE.Group {
  const g = new THREE.Group();
  const fabric = std(color, { roughness: 0.95 });
  g.add(mesh(rbox(w, 260, 850, 60), fabric, 0, 230, 0));
  g.add(mesh(rbox(w, 520, 220, 80), fabric, 0, 560, -315));
  for (const x of [-w / 2 + 110, w / 2 - 110]) g.add(mesh(rbox(220, 360, 850, 80), fabric, x, 420, 0));
  for (let i = 0; i < 3; i++) g.add(mesh(rbox((w - 440) / 3 - 20, 160, 600, 70), fabric, -w / 2 + 220 + ((w - 440) / 3) * (i + 0.5), 440, 60));
  for (const x of [-w / 2 + 80, w / 2 - 80]) for (const z of [-350, 350]) g.add(mesh(new THREE.CylinderGeometry(25, 20, 100, 8), std("#2B2118"), x, 50, z));
  return g;
}

/** A low coffee table: only its four legs are down where the car is. */
export function makeTable(w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const wood = std("#7A5234", { roughness: 0.6 });
  g.add(mesh(rbox(w, 50, d, 15), wood, 0, 430, 0));
  for (const x of [-w / 2 + 50, w / 2 - 50]) for (const z of [-d / 2 + 50, d / 2 - 50]) g.add(mesh(new THREE.BoxGeometry(50, 410, 50), wood, x, 205, z));
  return g;
}

export function makeShelf(w: number, h: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const wood = std("#E4DCCF", { roughness: 0.7 });
  g.add(mesh(new THREE.BoxGeometry(w, h, 20), wood, 0, h / 2, -d / 2 + 10));
  for (const x of [-w / 2 + 10, w / 2 - 10]) g.add(mesh(new THREE.BoxGeometry(20, h, d), wood, x, h / 2, 0));
  const colors = ["#C8312F", "#2D62C9", "#E1A23A", "#2F8F5B", "#5B3A8C", "#8A9199"];
  for (let s = 0; s < 5; s++) {
    const y = 20 + (s * (h - 40)) / 4;
    g.add(mesh(new THREE.BoxGeometry(w, 25, d), wood, 0, y, 0));
    if (s === 4) break;
    let x = -w / 2 + 40;
    for (let b = 0; x < w / 2 - 80; b++) {
      const bw = 40 + ((b * 17 + s * 7) % 30), bh = 220 + ((b * 31 + s * 11) % 90);
      g.add(mesh(new THREE.BoxGeometry(bw, bh, d * 0.75), std(colors[(b + s) % colors.length], { roughness: 0.8 }), x + bw / 2, y + 12 + bh / 2, 0));
      x += bw + 4;
    }
  }
  return g;
}

export function makePlant(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(200, 160, 380, 20), std("#C9C2B5", { roughness: 0.8 }), 0, 190, 0));
  for (let i = 0; i < 9; i++) {
    const leaf = mesh(new THREE.SphereGeometry(1, 10, 8), std(i % 2 ? "#3F7A3A" : "#4E8E45", { roughness: 0.8 }), Math.cos(i * 2.4) * 150, 650 + (i % 3) * 180, Math.sin(i * 2.4) * 150);
    leaf.scale.set(90, 260, 40);
    leaf.rotation.set(Math.cos(i) * 0.6, i * 2.4, Math.sin(i) * 0.6);
    g.add(leaf);
  }
  return g;
}

export function makeRug(w: number, d: number): THREE.Mesh {
  const t = canvasTex(256, 256, (c, ww, hh) => {
    c.fillStyle = "#A8463F";
    c.fillRect(0, 0, ww, hh);
    c.strokeStyle = "#E9D8B8";
    c.lineWidth = 10;
    c.strokeRect(14, 14, ww - 28, hh - 28);
    c.lineWidth = 4;
    c.strokeRect(36, 36, ww - 72, hh - 72);
    c.fillStyle = "#2C4A6B";
    c.beginPath(); c.moveTo(ww / 2, 70); c.lineTo(ww - 70, hh / 2); c.lineTo(ww / 2, hh - 70); c.lineTo(70, hh / 2); c.fill();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 3;
  m.receiveShadow = true;
  return m;
}
