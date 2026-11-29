// 3D looks for the everyday parts (everyday.ts): batteries and supplies, LED
// sizes, button cap colours, piezo discs and speakers.

import * as THREE from "three";
import { box, canvasTex, cyl, FONT, shadowed, std, type Buzzer } from "./parts";
import type { Battery } from "./everyday";

/** Red (+) and black (−) leads from (x, y, z) on the part to the two tips every battery has. */
function leads(g: THREE.Group, from: [number, number, number]) {
  for (const [x, col] of [[-4, "#D62F3A"], [4, "#1B1C1F"]] as const) {
    const a = new THREE.Vector3(from[0] + x * 0.5, from[1], from[2]), to = new THREE.Vector3(x, 1.2, 30);
    const curve = new THREE.CatmullRomCurve3([a, a.clone().add(new THREE.Vector3(0, 1, 2)), to.clone().add(new THREE.Vector3(0, 2, -1.5)), to]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.65, 8), std(col, { roughness: 0.4 })));
    cyl(g, 0.45, 2.4, std("#C8CDD2", { metalness: 0.9, roughness: 0.3 }), to.x, to.y, to.z + 0.4, 8).rotation.x = Math.PI / 2;
  }
}

function label(text: string, w: number, h: number, bg: string, fg = "#F4F4F4") {
  const t = canvasTex(512, 128, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    c.fillStyle = fg; c.font = `bold ${Math.min(70, 1000 / Math.max(6, text.length))}px ${FONT}`; c.textAlign = "center"; c.fillText(text, 256, 84);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  m.raycast = () => {};
  return m;
}

/** A battery or supply drawn from its kind. */
export function makePowerSource(b: Battery): THREE.Group {
  const g = new THREE.Group();
  const v = `${b.v} V`;
  switch (b.look) {
    case "cell": {
      const d = b.dia ?? 14.5, len = b.len ?? 50;
      box(g, d + 4, d * 0.55, len + 6, std("#141517", { roughness: 0.7 }), 0, d * 0.27, -4, 1);
      const c = cyl(g, d / 2, len, std(b.color ?? "#D9A126", { roughness: 0.35, metalness: 0.25 }), 0, d / 2 + 1, -4, 28);
      c.rotation.x = Math.PI / 2;
      cyl(g, d / 6, 1.4, std("#C8CDD2", { metalness: 0.9 }), 0, d / 2 + 1, -4 - len / 2 - 0.6, 16).rotation.x = Math.PI / 2;
      const t = label(`${b.pn.split(" ")[0]} ${v}`, len * 0.7, d * 0.5, b.color ?? "#D9A126");
      t.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      t.position.set(0, d + 1.05, -4);
      g.add(t);
      leads(g, [0, 3, len / 2 - 1]);
      break;
    }
    case "pack": {
      const n = Math.max(1, b.n ?? 1);
      const cols = n <= 2 ? n : 2, rows = Math.ceil(n / 2), w = cols * 15 + 4, len = rows > 1 ? 58 : 54;
      box(g, w, 14, len, std("#141517", { roughness: 0.7 }), 0, 7, -3, 1.2);
      for (let i = 0; i < cols; i++) cyl(g, 6.8, 50, std(b.kind.includes("nimh") ? "#2F6FB5" : "#D9A126", { roughness: 0.35, metalness: 0.25 }), -((cols - 1) * 7.5) + i * 15, 12, -3, 22).rotation.x = Math.PI / 2;
      const t = label(b.n ? `${v}  ${n}×` : v, w - 4, 6, "#141517");
      t.position.set(0, 7, len / 2 - 2.95);
      g.add(t);
      leads(g, [0, 4, len / 2 - 3]);
      break;
    }
    case "coin": {
      const d = b.dia ?? 20;
      cyl(g, d / 2 + 2, 3, std("#141517", { roughness: 0.6 }), 0, 1.5, 0, 32);
      cyl(g, d / 2, d >= 15 ? 3.2 : 2, std("#C8CDD2", { metalness: 0.9, roughness: 0.25 }), 0, 4, 0, 32);
      const t = label(b.pn, d * 0.8, d * 0.25, "#C8CDD2", "#2B2F35");
      t.rotation.x = -Math.PI / 2;
      t.position.set(0, 5.7, 0);
      g.add(t);
      leads(g, [0, 2, d / 2]);
      break;
    }
    case "pouch": {
      const s = b.n ?? 1, len = 30 + Math.min(70, b.mah / 60), w = 18 + s * 6, h = 4 + Math.min(20, b.mah / 300);
      box(g, w, h, len, std("#2E5C9E", { roughness: 0.4 }), 0, h / 2, -6, 1);
      const t = label(`${s}S ${b.mah} mAh`, w - 4, 6, "#2E5C9E");
      t.rotation.x = -Math.PI / 2;
      t.position.set(0, h + 0.05, -6);
      g.add(t);
      leads(g, [0, h / 2, len / 2 - 6]);
      break;
    }
    case "sla": {
      const big = b.v >= 12, w = big ? 65 : 40, len = big ? 90 : 60, h = big ? 50 : 35;
      box(g, w, h, len, std(b.color ?? "#1B1C1F", { roughness: 0.6 }), 0, h / 2, -20, 1.5);
      if (b.kind.startsWith("solar")) for (let i = 0; i < 4; i++) box(g, w - 6, 0.3, len / 4 - 2, std("#2C4A9A", { metalness: 0.5, roughness: 0.2 }), 0, h + 0.15, -20 - len / 2 + (i + 0.5) * (len / 4));
      const t = label(b.pn, w - 6, 9, b.color ?? "#1B1C1F");
      t.position.set(0, h / 2, len / 2 - 19.95);
      g.add(t);
      for (const x of [-w / 4, w / 4]) box(g, 6, 3, 4, std(x < 0 ? "#D62F3A" : "#C8CDD2", { metalness: 0.5 }), x, h + 1.5, -20 + len / 2 - 6);
      leads(g, [0, h, -20 + len / 2 - 4]);
      break;
    }
    case "adapter": {
      box(g, 32, 24, 40, std("#1B1C1F", { roughness: 0.6 }), 0, 12, -24, 2);
      const t = label(`${v} ${b.pn.match(/[\d.]+ A/)?.[0] ?? "USB"}`, 26, 7, "#1B1C1F");
      t.position.set(0, 14, -3.95);
      g.add(t);
      leads(g, [0, 6, -4]);
      break;
    }
    case "bank": {
      box(g, 70, 15, 140, std("#E9E6DF", { roughness: 0.5 }), 0, 7.5, -60, 3);
      box(g, 12, 5, 2, std("#2B2F35"), 0, 7.5, 10.5);
      leads(g, [0, 7, 10]);
      break;
    }
  }
  return shadowed(g);
}

/** LEDs of 3 mm or 10 mm: the epoxy body scales, the legs stay on the 2.54 mm grid. */
export function resizeLed(g: THREE.Group, scale: number) {
  if (scale === 1) return;
  for (const c of g.children) {
    if (c.position.y < 4) continue;
    c.scale.multiplyScalar(scale);
    c.position.y = 4 + (c.position.y - 4) * scale;
  }
}

/** A coloured button cap. */
export function paintCap(g: THREE.Group, color: string) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshStandardMaterial | undefined;
    if (mat?.color && mat.color.getHexString() === "e04a4a") m.material = std(color, { roughness: 0.4 });
  });
}

/** A piezo disc on two legs, or a speaker cone. */
export function makeSounder(look: "disc" | "speaker", dia: number): Buzzer {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-3.81, 3.81]) cyl(g, 0.3, 4, leg, x, 2, 0, 8);
  const r = dia / 2;
  let moving: THREE.Object3D;
  if (look === "disc") {
    // Brass disc standing up, white ceramic in the middle.
    const disc = new THREE.Group();
    const brass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.3, 40).rotateX(Math.PI / 2), std("#C9A443", { metalness: 0.85, roughness: 0.3 }));
    const ceramic = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.4, 40).rotateX(Math.PI / 2), std("#EDEDE8", { roughness: 0.6 }));
    ceramic.position.z = 0.3;
    disc.add(brass, ceramic);
    disc.position.set(0, 4 + r, 0);
    g.add(disc);
    moving = ceramic;
  } else {
    // A round speaker standing up: steel frame, black paper cone, magnet behind.
    const s = new THREE.Group();
    s.add(new THREE.Mesh(new THREE.TorusGeometry(r - 1, 1, 10, 40), std("#8A9097", { metalness: 0.7, roughness: 0.4 })));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r - 1.5, r * 0.35, 40, 1, true).rotateX(-Math.PI / 2), std("#1B1C1F", { roughness: 0.85, side: THREE.DoubleSide }));
    cone.position.z = r * 0.17;
    s.add(cone);
    const dust = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), std("#2B2F35", { roughness: 0.6 }));
    dust.position.z = r * 0.02;
    s.add(dust);
    const magnet = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, r * 0.3, 24).rotateX(Math.PI / 2), std("#3A3D42", { metalness: 0.6 }));
    magnet.position.z = -r * 0.3;
    s.add(magnet);
    s.position.set(0, 4 + r, -r * 0.2);
    g.add(s);
    moving = dust;
  }
  box(g, Math.max(10, dia * 0.4), 2, 4, std("#141517"), 0, 4, 0);
  shadowed(g);
  let raf = 0, on = false;
  const buzz = (t: number) => {
    moving.position.z = (look === "disc" ? 0.3 : dia * 0.01) + (on ? Math.sin(t / 8) * 0.25 : 0);
    raf = on ? requestAnimationFrame(buzz) : 0;
  };
  return {
    group: g,
    setOn(v) {
      on = v;
      if (v && !raf) raf = requestAnimationFrame(buzz);
    },
  };
}
