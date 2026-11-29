// The packages semiconductors come in, drawn to real size (mm) with legs that
// go straight into the breadboard holes semiLegs() gives (y = 0 is the
// breadboard's top). Each body carries its part number, as on the real thing.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { canvasTex } from "./parts";
import { capBody, semiLegs, type SemiDef } from "./semis";

const cache = new Map<string, THREE.Material>();
function mat(color: string, metal = 0.1, rough = 0.5, clear = false): THREE.Material {
  const key = `${color}|${metal}|${rough}|${clear}`;
  let m = cache.get(key);
  if (!m) {
    m = clear
      ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, transmission: 0.35, transparent: true, opacity: 0.85, thickness: 1 })
      : new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
    cache.set(key, m);
  }
  return m;
}
const LEG = () => mat("#C9CED4", 0.9, 0.3);
const EPOXY = () => mat("#1B1C1F", 0.05, 0.55);
const TIN = () => mat("#C3C8CE", 0.85, 0.3);

function mesh(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
function rbox(g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.3) {
  return mesh(g, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)), m, x, y, z);
}
/** A leg as a bent wire through these points. */
function wire(g: THREE.Group, pts: [number, number, number][], r = 0.25) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, "catmullrom", 0.1);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, r, 6), LEG()));
}
/** The part number printed on a face (a plane facing +z, or up when `up`). */
function print(g: THREE.Group, lines: string[], w: number, h: number, x: number, y: number, z: number, bg: string, fg = "#D8DCE0", up = false) {
  const tex = canvasTex(256, Math.round((256 * h) / w), (c, cw, ch) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const size = Math.min(ch / (lines.length + 0.6), (cw / Math.max(...lines.map((l) => l.length))) * 1.6);
    c.font = `bold ${size}px Segoe UI, Arial, sans-serif`;
    lines.forEach((l, i) => c.fillText(l, cw / 2, (ch * (i + 1)) / (lines.length + 1), cw * 0.94));
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, transparent: true }));
  p.position.set(x, y, z);
  if (up) p.rotation.x = -Math.PI / 2;
  g.add(p);
}
const split = (pn: string): string[] => (pn.length <= 6 ? [pn] : [pn.slice(0, Math.ceil(pn.length / 2)), pn.slice(Math.ceil(pn.length / 2))]);

// Axial: a body lying across the legs, cathode band toward the K end (+x).
const AXIAL: Record<string, { r: number; len: number; body: string; band: string; glass?: boolean }> = {
  DO35: { r: 0.9, len: 3.8, body: "#E8742A", band: "#111", glass: true },
  DO41: { r: 1.35, len: 5.2, body: "#1B1C1F", band: "#B9BEC4" },
  DO15: { r: 1.8, len: 7, body: "#1B1C1F", band: "#B9BEC4" },
  DO201: { r: 2.6, len: 9.5, body: "#1B1C1F", band: "#B9BEC4" },
  R6: { r: 4.5, len: 9, body: "#1B1C1F", band: "#B9BEC4" },
};
function axial(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const a = AXIAL[def.pkg];
  const y = a.r + 1.2;
  const body = mesh(g, new THREE.CylinderGeometry(a.r, a.r, a.len, 24), a.glass ? mat(a.body, 0, 0.15, true) : mat(a.body, 0.05, 0.45));
  body.rotation.z = Math.PI / 2;
  body.position.y = y;
  // Bidirectional parts (TVS "CA", diacs) have no band.
  if (!def.pins.includes("T1")) {
    const band = mesh(g, new THREE.CylinderGeometry(a.r + 0.02, a.r + 0.02, a.len * 0.16, 24), mat(a.band, 0.1, 0.5));
    band.rotation.z = Math.PI / 2;
    band.position.set(a.len * 0.36, y, 0);
  }
  for (const [lx] of Object.values(legs)) {
    const end = Math.sign(lx) * a.len * 0.5;
    wire(g, [[end, y, 0], [lx * 0.9, y, 0], [lx, y - 0.6, 0], [lx, 0, 0]], a.r > 2 ? 0.5 : 0.3);
  }
  if (def.pkg !== "DO35") print(g, [def.pn], a.len * 0.55, a.r * 1.1, -a.len * 0.12, y + a.r * 0.15, a.r * 0.98, a.body);
}

/** Packages that stand up, print toward you (+z), legs in a row. */
function standing(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const xs = Object.values(legs).map(([x]) => x);
  const lift = 3.5; // legs show a little above the breadboard
  switch (def.pkg) {
    case "TO92": {
      for (const x of xs) wire(g, [[x, 0, 0], [x, 2.5, 0], [x * 0.5, 4.2, 0], [x * 0.5, 5.2, 0]], 0.22);
      // Round back away from you, flat printed face towards you (like the real part).
      mesh(g, new THREE.CylinderGeometry(2.4, 2.4, 5, 24, 1, false, Math.PI / 2, Math.PI), EPOXY(), 0, 7.7, 0);
      mesh(g, new THREE.BoxGeometry(4.8, 5, 0.05), EPOXY(), 0, 7.7, -0.03);
      print(g, split(def.pn), 4.6, 4.6, 0, 7.7, 0.02, "#1B1C1F");
      return;
    }
    case "TO126": {
      for (const x of xs) wire(g, [[x, 0, 0], [x, lift, 0]], 0.3);
      rbox(g, 8, 11, 2.8, EPOXY(), 0, lift + 5.5, 0, 0.3);
      mesh(g, new THREE.CylinderGeometry(1.6, 1.6, 2.9, 16), mat("#0E0F11"), 0, lift + 8.3, 0).rotation.x = Math.PI / 2;
      print(g, split(def.pn), 7, 4, 0, lift + 3.6, 1.42, "#1B1C1F");
      return;
    }
    case "TO220": case "TO247": {
      const big = def.pkg === "TO247";
      const [w, h, d] = big ? [15.8, 20.5, 5] : [10, 9, 4.4];
      for (const x of xs) wire(g, [[x, 0, 0], [x, lift, 0], [x, lift + 0.6, d * 0.35]], big ? 0.5 : 0.35);
      rbox(g, w, h, d, EPOXY(), 0, lift + h / 2, d * 0.35, 0.4);
      if (!big) {
        // The metal tab above the body, with its screw hole: it carries the heat.
        const tab = new THREE.Shape();
        tab.moveTo(-5, 0); tab.lineTo(5, 0); tab.lineTo(5, 6.3); tab.lineTo(-5, 6.3); tab.lineTo(-5, 0);
        const hole = new THREE.Path(); hole.absarc(0, 3, 1.8, 0, Math.PI * 2, true); tab.holes.push(hole);
        mesh(g, new THREE.ExtrudeGeometry(tab, { depth: 1.3, bevelEnabled: false }), TIN(), 0, lift + h, -0.3);
      } else mesh(g, new THREE.CylinderGeometry(1.8, 1.8, d + 0.1, 20), mat("#0E0F11"), 0, lift + h * 0.78, d * 0.35).rotation.x = Math.PI / 2;
      print(g, split(def.pn), w * 0.8, big ? 6 : 4.5, 0, lift + h * (big ? 0.42 : 0.45), d * 0.85 + 0.02, "#1B1C1F");
      return;
    }
    case "TO39": {
      for (const x of xs) wire(g, [[x, 0, 0], [x, lift, 0]], 0.25);
      mesh(g, new THREE.CylinderGeometry(4.6, 4.6, 0.8, 32), TIN(), 0, lift + 0.4, 0);
      mesh(g, new THREE.CylinderGeometry(4.2, 4.2, 5.4, 32), TIN(), 0, lift + 3.5, 0);
      rbox(g, 1, 0.8, 1, TIN(), 3.4, lift + 0.4, 3.4, 0.1);
      print(g, split(def.pn), 6, 4, 0, lift + 6.25, 0, "#C3C8CE", "#26282C", true);
      return;
    }
    case "KBP": case "GBU": {
      const big = def.pkg === "GBU";
      const [w, h, d] = big ? [22, 17, 3.6] : [14.5, 10, 3.4];
      for (const x of xs) wire(g, [[x, 0, 0], [x, lift, 0]], 0.4);
      rbox(g, w, h, d, EPOXY(), 0, lift + h / 2, 0, 0.6);
      if (big) mesh(g, new THREE.CylinderGeometry(1.8, 1.8, d + 0.1, 20), mat("#0E0F11"), 0, lift + h * 0.72, 0).rotation.x = Math.PI / 2;
      print(g, [def.pn, "+  ~  ~  −"], w * 0.85, big ? 6 : 5, 0, lift + h * (big ? 0.3 : 0.5), d / 2 + 0.02, "#1B1C1F");
      return;
    }
  }
}

function dip(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const n = def.pins.length;
  const w = def.pkg === "DB" ? 6.5 : (n / 2) * 2.54 + 1.2;
  const y = 2.6;
  for (const [x, z] of Object.values(legs)) wire(g, [[x, 0, z], [x, 1.4, z], [x, y - 0.4, z * 0.82], [x, y, z * 0.7]], 0.22);
  rbox(g, w, 3.3, 6.4, def.pkg === "DB" ? EPOXY() : mat("#F0F0EE", 0.05, 0.55), 0, y + 0.8, 0, 0.4);
  const dark = def.pkg === "DB";
  mesh(g, new THREE.CylinderGeometry(0.45, 0.45, 0.1, 12), mat(dark ? "#555" : "#B4B2A9"), -w / 2 + 1, y + 2.5, 2.2);
  print(g, split(def.pn), w * 0.8, 3.8, 0, y + 2.47, -0.3, dark ? "#1B1C1F" : "#F0F0EE", dark ? "#D8DCE0" : "#1E2024", true);
}

function round(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const lift = 3;
  for (const [x, z] of Object.values(legs)) wire(g, [[x, 0, z], [x, lift, z]], 0.3);
  mesh(g, new THREE.CylinderGeometry(4.6, 4.6, 5.6, 32), EPOXY(), 0, lift + 2.8, 1.27);
  print(g, [def.pn], 6, 3, 0, lift + 5.62, 1.27, "#1B1C1F", "#D8DCE0", true);
}

function kbpc(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const cz = 7.62;
  for (const [x, z] of Object.values(legs)) {
    wire(g, [[x, 0, z], [x, 3, z]], 0.4);
    rbox(g, 6.3, 3, 0.8, TIN(), x * 0.72, 4.5, cz + (z - cz) * 0.72, 0.1);
  }
  const s = new THREE.Shape();
  s.moveTo(-14.3, -14.3); s.lineTo(14.3, -14.3); s.lineTo(14.3, 14.3); s.lineTo(-14.3, 14.3); s.lineTo(-14.3, -14.3);
  const hole = new THREE.Path(); hole.absarc(0, 0, 2.6, 0, Math.PI * 2, true); s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 10, bevelEnabled: true, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 16, cz);
  mesh(g, geo, mat("#A9AFB6", 0.7, 0.35));
  print(g, [def.pn], 18, 4, 0, 16.65, cz + 8, "#A9AFB6", "#26282C", true);
}

function to3(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const y = 4;
  for (const [x, z] of Object.values(legs)) wire(g, [[x, 0, z], [x, y, z]], 0.5);
  const s = new THREE.Shape();
  s.absellipse(0, 0, 19.5, 12.7, 0, Math.PI * 2, false, 0);
  for (const x of [-15, 15]) { const h = new THREE.Path(); h.absarc(x, 0, 2, 0, Math.PI * 2, true); s.holes.push(h); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false, curveSegments: 32 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, y + 1.5, 2.54);
  mesh(g, geo, TIN());
  mesh(g, new THREE.CylinderGeometry(10.5, 11, 6.5, 40), TIN(), 0, y + 4.75, 2.54);
  print(g, split(def.pn), 13, 6, 0, y + 8.02, 2.54, "#C3C8CE", "#26282C", true);
}

/** The 3D model of one semiconductor. */
export function makeSemi(def: SemiDef | undefined): THREE.Group {
  const g = new THREE.Group();
  if (!def) {
    rbox(g, 5, 5, 5, EPOXY(), 0, 2.5, 0);
    return g;
  }
  const legs = semiLegs(def);
  switch (def.pkg) {
    case "DO35": case "DO41": case "DO15": case "DO201": case "R6": axial(g, def, legs); break;
    case "DIP4": case "DIP6": case "DIP8": case "DB": dip(g, def, legs); break;
    case "RADIAL": case "RADIAL5": case "DISC": case "FILM": case "SCAP": capacitor(g, def, legs); break;
    case "WROUND": round(g, def, legs); break;
    case "KBPC": kbpc(g, def, legs); break;
    case "TO3": to3(g, def, legs); break;
    default: standing(g, def, legs);
  }
  return g;
}

/** Capacitors: an electrolytic can with its − stripe, a ceramic disc, a film box or a supercap. */
function capacitor(g: THREE.Group, def: SemiDef, legs: Record<string, [number, number]>) {
  const [dia, h] = capBody(def);
  const lift = 3; // legs show a little above the breadboard
  const xs = Object.values(legs).map(([x]) => x);
  for (const x of xs) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, lift + 6, 6), LEG());
    leg.position.set(x, lift / 2 - 3, 0);
    g.add(leg);
  }
  if (def.pkg === "DISC") {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(dia / 2, dia / 2, 2, 24).rotateX(Math.PI / 2), mat("#D9822B", 0.1, 0.6));
    d.position.set(0, lift + dia / 2, 0);
    g.add(d);
    print(g, [def.pn.match(/\((\d+)\)/)?.[1] ?? ""], dia * 0.8, dia * 0.4, 0, lift + dia / 2, 1.05, "#D9822B", "#2B2F35");
    return;
  }
  if (def.pkg === "FILM") {
    rbox(g, dia, h, 4.5, mat("#C93A3A", 0.1, 0.5), 0, lift + h / 2, 0);
    return;
  }
  const isScap = def.pkg === "SCAP";
  const can = new THREE.Mesh(new THREE.CylinderGeometry(dia / 2, dia / 2, h, 28), mat(isScap ? "#1B1C1F" : "#1E3F8F", 0.1, 0.4));
  can.position.set(0, lift + h / 2, 0);
  g.add(can);
  // The − stripe on the side of the − leg.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(dia / 2 + 0.05, dia / 2 + 0.05, h * 0.96, 28, 1, true, Math.PI / 2 - 0.5, 1), new THREE.MeshStandardMaterial({ color: isScap ? "#E9C46A" : "#C9D3E6", roughness: 0.5, side: THREE.DoubleSide }));
  stripe.position.copy(can.position);
  g.add(stripe);
  // Top: silver with the vent cross.
  const top = new THREE.Mesh(new THREE.CylinderGeometry(dia / 2 - 0.3, dia / 2 - 0.3, 0.2, 28), mat("#B8BEC4", 0.8, 0.35));
  top.position.set(0, lift + h + 0.05, 0);
  g.add(top);
}
