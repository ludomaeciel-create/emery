// Things for the Test room's scenes: the drone field (trees, a shed, race
// gates) and the radar room (a ball, a cardboard person, a toy car, keys, a
// little drone). Millimetres, built from simple shapes, our own designs.

import * as THREE from "three";
import { canvasTex, std } from "./parts";

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

// ─── Drone field ──────────────────────────────────────────────────────────────

/** A pine tree about 5 m tall. */
export function makeTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(140, 190, 2200, 10), std("#6B4A2E", { roughness: 0.95 }), 0, 1100, 0));
  const leaf = std("#2F6B3A", { roughness: 0.9 }), leaf2 = std("#3B7D45", { roughness: 0.9 });
  g.add(mesh(new THREE.ConeGeometry(1300, 2400, 12), leaf, 0, 2600, 0));
  g.add(mesh(new THREE.ConeGeometry(1000, 2000, 12), leaf2, 0, 3600, 0));
  g.add(mesh(new THREE.ConeGeometry(650, 1500, 12), leaf, 0, 4500, 0));
  g.scale.setScalar(scale);
  return g;
}

/** A garden shed: 4 × 3 m, 2.6 m to the eaves. */
export function makeShed(): THREE.Group {
  const g = new THREE.Group();
  const wall = std("#B9813F", { roughness: 0.85 });
  g.add(mesh(new THREE.BoxGeometry(4000, 2600, 3000), wall, 0, 1300, 0));
  // Planks: thin dark lines on the long sides.
  const line = std("#8A5D2B", { roughness: 0.9 });
  for (let x = -1800; x <= 1800; x += 400) for (const z of [-1505, 1505]) g.add(mesh(new THREE.BoxGeometry(30, 2600, 10), line, x, 1300, z));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1, 2300, 1000, 4, 1), std("#5B3A2A", { roughness: 0.8 }));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.25, 1, 0.95);
  roof.position.y = 3100;
  roof.castShadow = true;
  g.add(roof);
  g.add(mesh(new THREE.BoxGeometry(900, 1900, 40), std("#3E2A1E"), 0, 950, 1520));
  return g;
}

export const GATE_W = 1600, GATE_H = 1400, GATE_BOTTOM = 900, GATE_BAR = 150;

export interface Gate {
  group: THREE.Group;
  setState(state: "next" | "done" | "later"): void;
}

/** A race gate: a square frame on two legs, the opening 1.6 × 1.4 m, its bottom 0.9 m up. It faces ±x. */
export function makeGate(n: number): Gate {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: "#E4E7EB", roughness: 0.5, emissive: "#000000" });
  const legMat = std("#3C434C", { roughness: 0.6 });
  const top = GATE_BOTTOM + GATE_H;
  // Frame bars (thin in x, the way you fly through).
  g.add(mesh(new THREE.BoxGeometry(GATE_BAR, GATE_BAR, GATE_W + 2 * GATE_BAR), frame, 0, top + GATE_BAR / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(GATE_BAR, GATE_BAR, GATE_W + 2 * GATE_BAR), frame, 0, GATE_BOTTOM - GATE_BAR / 2, 0));
  for (const z of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(GATE_BAR, GATE_H, GATE_BAR), frame, 0, GATE_BOTTOM + GATE_H / 2, z * (GATE_W / 2 + GATE_BAR / 2)));
    g.add(mesh(new THREE.BoxGeometry(80, GATE_BOTTOM - GATE_BAR, 80), legMat, 0, (GATE_BOTTOM - GATE_BAR) / 2, z * (GATE_W / 2 + GATE_BAR / 2)));
    g.add(mesh(new THREE.BoxGeometry(500, 40, 300), legMat, 0, 20, z * (GATE_W / 2 + GATE_BAR / 2)));
  }
  // Its number on a board above, seen from both sides.
  const tex = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = "#F7F4EC";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#1B1E23";
    c.font = "bold 96px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(n), w / 2, h / 2 + 6);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0, top + GATE_BAR + 320, 0);
  g.add(sign);
  return {
    group: g,
    setState(state) {
      const c = state === "next" ? "#FF5D7A" : state === "done" ? "#2FB36B" : "#E4E7EB";
      frame.color.set(c);
      frame.emissive.set(state === "next" ? "#7A1426" : "#000000");
    },
  };
}

// ─── Radar room ─────────────────────────────────────────────────────────────

/** Wooden floor boards. */
export function woodTexture(repeatX: number, repeatY: number) {
  const tex = canvasTex(256, 256, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      const shade = 150 + ((i * 37) % 30);
      c.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.72)}, ${Math.round(shade * 0.48)})`;
      c.fillRect(0, (i * h) / 8, w, h / 8);
      c.fillStyle = "rgba(60, 35, 15, 0.5)";
      c.fillRect(0, (i * h) / 8, w, 2);
      c.fillRect(((i * 97) % 200) + 20, (i * h) / 8, 2, h / 8);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/** A play ball, 22 cm across. */
export function makeBall(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(110, 32, 20);
  const tex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = "#E23B3B";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#F6F1E7";
    c.fillRect(0, h * 0.42, w, h * 0.16);
    c.fillStyle = "#2D62C9";
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc((i + 0.5) * (w / 4), h * 0.22, 12, 0, Math.PI * 2);
      c.fill();
    }
  });
  g.add(mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }), 0, 110, 0));
  return g;
}

/** A life-size cardboard cut-out of a person, on a fold-out stand. Faces −x. */
export function makeStandee(): THREE.Group {
  const g = new THREE.Group();
  const card = std("#C9A57A", { roughness: 0.95 });
  const T = 8; // cardboard thickness
  const skin = std("#8D5A3B", { roughness: 0.8 }), shirt = std("#2E8FD0", { roughness: 0.85 }), trousers = std("#2F3540", { roughness: 0.85 });
  const shoes = std("#1A1A1A"), hair = std("#1E1611");
  const part = (w: number, h: number, mat: THREE.Material, y: number, z: number) => g.add(mesh(new THREE.BoxGeometry(T, h, w), mat, -T, y, z));
  part(130, 80, shoes, 40, -90);
  part(130, 80, shoes, 40, 90);
  part(130, 760, trousers, 460, -80);
  part(130, 760, trousers, 460, 80);
  part(400, 600, shirt, 1120, 0);
  part(100, 560, shirt, 1100, -255);
  part(100, 560, shirt, 1100, 255);
  part(90, 120, skin, 770, -255);
  part(90, 120, skin, 770, 255);
  part(110, 90, skin, 1460, 0);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, T, 28), skin);
  head.rotation.z = Math.PI / 2;
  head.position.set(-T, 1610, 0);
  head.castShadow = true;
  g.add(head);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(125, 125, T + 2, 28, 1, false, 0, Math.PI), hair);
  top.rotation.set(0, 0, Math.PI / 2);
  top.rotation.x = -Math.PI / 2;
  top.position.set(-T - 1, 1640, 0);
  g.add(top);
  // The cardboard behind it all, and the stand that props it up.
  g.add(mesh(new THREE.BoxGeometry(4, 1500, 300), card, 0, 760, 0));
  const leg = mesh(new THREE.BoxGeometry(4, 900, 220), card, 260, 430, 0);
  leg.rotation.z = 0.32;
  g.add(leg);
  return g;
}

/** A toy RC car, 30 cm long. Faces +x. */
export function makeToyCar(): THREE.Group {
  const g = new THREE.Group();
  const paint = std("#F2C230", { roughness: 0.35, metalness: 0.1 });
  g.add(mesh(new THREE.BoxGeometry(300, 60, 150), paint, 0, 70, 0));
  g.add(mesh(new THREE.BoxGeometry(150, 50, 120), new THREE.MeshPhysicalMaterial({ color: "#20303F", roughness: 0.1, metalness: 0.2 }), -20, 125, 0));
  const tyre = std("#1A1A1A", { roughness: 0.9 });
  for (const x of [-95, 95]) for (const z of [-80, 80]) {
    const w = mesh(new THREE.CylinderGeometry(42, 42, 34, 20), tyre, x, 42, z);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  return g;
}

/** A bunch of keys lying on the floor: too small and too low for the sensor to see. */
export function makeKeys(): THREE.Group {
  const g = new THREE.Group();
  const steel = std("#C9CDD2", { metalness: 0.9, roughness: 0.3 }), brass = std("#C9A24A", { metalness: 0.9, roughness: 0.35 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 2, 8, 24), steel);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 3;
  g.add(ring);
  for (const [a, mat] of [[0.3, steel], [1.4, brass]] as const) {
    const k = new THREE.Group();
    k.add(mesh(new THREE.CylinderGeometry(12, 12, 3, 16), mat, 26, 3, 0));
    k.add(mesh(new THREE.BoxGeometry(46, 3, 7), mat, 58, 3, 0));
    k.rotation.y = a;
    g.add(k);
  }
  return g;
}

export interface MiniDrone {
  group: THREE.Group;
  spin(dt: number): void;
}

/** A small toy quadcopter, 25 cm across. */
export function makeMiniDrone(): MiniDrone {
  const g = new THREE.Group();
  const body = std("#E9ECEF", { roughness: 0.4 });
  g.add(mesh(new THREE.BoxGeometry(90, 35, 70), body, 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(20, 12, 30), std("#1B1C1F"), 50, -4, 0));
  const props: THREE.Mesh[] = [];
  for (const [x, z] of [[80, 80], [80, -80], [-80, 80], [-80, -80]]) {
    const arm = mesh(new THREE.BoxGeometry(Math.hypot(x, z), 10, 12), body, x / 2, 0, z / 2);
    arm.rotation.y = -Math.atan2(z, x);
    g.add(arm);
    g.add(mesh(new THREE.CylinderGeometry(14, 14, 18, 12), std("#2B2F35"), x, 10, z));
    const p = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 2, 24), new THREE.MeshBasicMaterial({ color: "#8E99A6", transparent: true, opacity: 0.35 }));
    p.position.set(x, 20, z);
    g.add(p);
    props.push(p);
  }
  return {
    group: g,
    spin(dt) {
      for (const [i, p] of props.entries()) p.rotation.y += (i % 2 ? -1 : 1) * dt * 60;
    },
  };
}
