// The lab's 3D parts, built from simple shapes (no model files to download).
// Units are millimetres; the mat lies on the XZ plane, Y points up.
//
// Every part is a THREE.Group whose userData.id is the part's id in the
// project (see circuit.ts), so a click on any of its pieces selects it.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });

function shadowed<T extends THREE.Object3D>(m: T): T {
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return m;
}

function box(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, r = 0) {
  const geo = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(shadowed(m));
  return m;
}

function cyl(g: THREE.Group, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  g.add(shadowed(m));
  return m;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = "Segoe UI, Arial, sans-serif";

// ─── The desk and the Emery mat ────────────────────────────────────────────────

/** The desk, with the Emery mat in `matColor` (null: no mat, bare wood). */
export function makeDesk(matColor: string | null = "#1F2B3D"): THREE.Group {
  const g = new THREE.Group();
  const wood = canvasTex(2048, 2048, (c, w, h) => {
    c.fillStyle = "#A9744A";
    c.fillRect(0, 0, w, h);
    for (let p = 0; p < 26; p++) {
      const y = p * (h / 26);
      c.fillStyle = `hsl(${24 + ((p * 7) % 6)}, ${42 + ((p * 13) % 10)}%, ${40 + ((p * 17) % 9)}%)`;
      c.fillRect(0, y, w, h / 26 - 3);
      c.fillStyle = "rgba(40,20,8,0.35)";
      c.fillRect(0, y + h / 26 - 3, w, 3);
      for (let k = 0; k < 40; k++) {
        c.strokeStyle = `rgba(60,30,10,${0.05 + ((k * 37 + p * 11) % 10) / 120})`;
        c.lineWidth = 1 + (k % 3);
        const yy = y + ((k * 53 + p * 7) % Math.floor(h / 26 - 6));
        c.beginPath();
        c.moveTo(0, yy);
        for (let x = 0; x <= w; x += 64) c.lineTo(x, yy + Math.sin(x / 180 + k + p) * 2.5);
        c.stroke();
      }
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(1.6, 1.6);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), std("#ffffff", { map: wood, roughness: 0.7 }));
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -0.6;
  desk.receiveShadow = true;
  g.add(desk);

  if (!matColor) return g;
  const MW = 330, MD = 210;
  const matTex = canvasTex(3300, 2100, (c, w, h) => {
    const s = w / MW;
    c.fillStyle = matColor;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(160,190,220,0.13)";
    c.lineWidth = 2;
    for (let x = 0; x <= MW; x += 10) { c.beginPath(); c.moveTo(x * s, 0); c.lineTo(x * s, h); c.stroke(); }
    for (let y = 0; y <= MD; y += 10) { c.beginPath(); c.moveTo(0, y * s); c.lineTo(w, y * s); c.stroke(); }
    c.strokeStyle = "rgba(230,240,250,0.55)";
    c.fillStyle = "rgba(230,240,250,0.6)";
    c.font = `34px ${FONT}`;
    c.lineWidth = 3;
    for (let x = 0; x <= MW; x += 5) {
      const t = x % 50 === 0 ? 60 : x % 10 === 0 ? 38 : 22;
      c.beginPath(); c.moveTo(x * s, 0); c.lineTo(x * s, t); c.stroke();
      if (x % 50 === 0 && x) c.fillText(String(x / 10), x * s + 8, 92);
    }
    for (let y = 0; y <= MD; y += 5) {
      const t = y % 50 === 0 ? 60 : y % 10 === 0 ? 38 : 22;
      c.beginPath(); c.moveTo(0, y * s); c.lineTo(t, y * s); c.stroke();
    }
    const cx = w - 640, cy = h - 190;
    c.fillStyle = "#FF6F86";
    c.beginPath(); c.arc(cx, cy, 46, 0, 7); c.fill();
    c.strokeStyle = "#FF6F86"; c.lineWidth = 12; c.lineCap = "round";
    for (const [a, b, d, e] of [[-30, 30, -60, 70], [-12, 40, -26, 90], [12, 40, 26, 90], [30, 30, 60, 70]]) {
      c.beginPath(); c.moveTo(cx + a, cy + b); c.quadraticCurveTo(cx + a * 1.4, cy + b + 30, cx + d, cy + e); c.stroke();
    }
    c.fillStyle = "#E8EEF6"; c.font = `bold 64px ${FONT}`; c.fillText("EMERY LAB", cx + 80, cy + 22);
    c.font = `36px ${FONT}`; c.fillStyle = "rgba(232,238,246,0.6)"; c.fillText("learn · build · try", cx + 82, cy + 72);
  });
  const mat = new THREE.Mesh(new RoundedBoxGeometry(MW, 1.2, MD, 3, 0.5), std(matColor, { roughness: 0.85 }));
  mat.position.set(-4, 0, 6);
  mat.receiveShadow = true;
  g.add(mat);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(MW - 1, MD - 1), std("#ffffff", { map: matTex, roughness: 0.85 }));
  top.rotation.x = -Math.PI / 2;
  top.position.set(-4, 0.62, 6);
  top.receiveShadow = true;
  g.add(top);
  return g;
}

// ─── Arduino Uno (generic look, no logo) ───────────────────────────────────────

export interface Uno {
  group: THREE.Group;
  /** Top of the header socket for a pin name: "D13", "GND", "5V", … (local) */
  pin(name: string): THREE.Vector3;
  pins: string[];
  setPowerLed(on: boolean): void;
  setPin13Led(on: boolean): void;
}

const metal = () => std("#C8CDD2", { metalness: 0.9, roughness: 0.28 });
const black = () => std("#17191C", { roughness: 0.5 });

export function makeUno(AX = 0, AZ = 0): Uno {
  const g = new THREE.Group();
  const BW = 68.6, BD = 53.4, PCB = 1.6;
  const pcbTex = canvasTex(1372, 1068, (c) => {
    c.fillStyle = "#0B7E8A"; c.fillRect(0, 0, 1372, 1068);
    c.strokeStyle = "rgba(160,230,235,0.22)"; c.lineWidth = 5;
    for (let i = 0; i < 26; i++) {
      const y = 160 + i * 28;
      c.beginPath(); c.moveTo(360, y); c.lineTo(560 + (i % 5) * 30, y); c.lineTo(700 + (i % 5) * 30, y - 80); c.lineTo(1100, y - 80); c.stroke();
    }
    c.fillStyle = "#E8F7F8";
    c.font = `bold 120px ${FONT}`; c.fillText("UNO", 860, 760);
    c.font = `bold 40px ${FONT}`; c.fillText("DIGITAL (PWM ~)", 700, 200);
    c.fillText("POWER", 460, 960); c.fillText("ANALOG IN", 880, 960);
    c.font = `bold 26px ${FONT}`;
    const vlab = (p: string, x: number) => { c.save(); c.translate(x + 9, 100); c.rotate(-Math.PI / 2); c.textAlign = "right"; c.fillText(p, 0, 0); c.restore(); };
    ["SCL", "SDA", "AREF", "GND", "13", "12", "~11", "~10", "~9", "8"].forEach((p, i) => vlab(p, 280 + 50.8 * i + 25));
    ["7", "~6", "~5", "4", "~3", "2", "TX1", "RX0"].forEach((p, i) => vlab(p, 813 + 50.8 * i));
    c.font = `bold 30px ${FONT}`;
    c.fillText("ON", 1180, 420); c.fillText("L", 640, 300); c.fillText("RESET", 120, 70);
    c.fillStyle = "#E3E8EA";
    for (const [x, y] of [[300, 40], [1310, 160], [1310, 900], [270, 1020]]) {
      c.fillStyle = "#E3E8EA"; c.beginPath(); c.arc(x, y, 34, 0, 7); c.fill();
      c.fillStyle = "#0E1A1C"; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill();
    }
  });
  const side = std("#0A5F68");
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(BW, PCB, BD), [side, side, std("#ffffff", { map: pcbTex, roughness: 0.45 }), side, side, side]);
  pcb.position.set(AX, 3 + PCB / 2, AZ);
  g.add(shadowed(pcb));
  for (const [x, z] of [[-30, -22], [30, -20], [30, 20], [-30, 22]]) cyl(g, 1.6, 3, std("#cfd5da"), AX + x, 1.5, AZ + z, 12);
  const top = 3 + PCB;
  // USB-B socket, power jack, chip, crystal, reset button, capacitors.
  box(g, 16, 11, 12, metal(), AX - BW / 2 + 5, top + 5.5, AZ - 12, 0.6);
  box(g, 8, 7, 0.6, black(), AX - BW / 2 - 3.05, top + 5.5, AZ - 12);
  box(g, 14, 11, 9, black(), AX - BW / 2 + 5, top + 5.5, AZ + 18, 0.8);
  box(g, 37, 1.2, 9.5, std("#202326"), AX + 12, top + 0.6, AZ + 10);
  box(g, 35, 3.6, 7.5, black(), AX + 12, top + 3, AZ + 10, 0.3);
  const legs = metal();
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) box(g, 0.5, 1.6, 1.2, legs, AX + 12 - 16.5 + i * 2.54, top + 0.8, AZ + 10 + s * 4.3);
  box(g, 10, 3.5, 4, metal(), AX - 6, top + 1.75, AZ - 2, 1.5);
  box(g, 6, 3.5, 6, std("#F1F3F5", { roughness: 0.3 }), AX - 22, top + 1.75, AZ - 18, 0.6);
  cyl(g, 2, 1.5, std("#D63A3A"), AX - 22, top + 4.1, AZ - 18, 16);
  cyl(g, 3, 6, std("#2A2D31"), AX - 20, top + 3, AZ + 6, 20);
  cyl(g, 3, 6, std("#2A2D31"), AX - 13, top + 3, AZ + 6, 20);
  box(g, 7, 3, 6, black(), AX - 18, top + 1.5, AZ + 20);
  box(g, 10, 2.5, 10, black(), AX + 20, top + 1.25, AZ - 8);
  const onMat = std("#2ECC71", { emissive: "#2ECC71", emissiveIntensity: 0 });
  box(g, 1.6, 0.8, 0.9, onMat, AX + 27, top + 0.4, AZ - 3);
  const lMat = std("#FFB13B", { emissive: "#FFB13B", emissiveIntensity: 0 });
  box(g, 1.6, 0.8, 0.9, lMat, AX - 2, top + 0.4, AZ - 12);
  // Female headers.
  const hdr = std("#1A1C1F", { roughness: 0.55 });
  const hole = std("#050506");
  const header = (n: number, x0: number, z: number) => {
    box(g, n * 2.54, 8.5, 2.54, hdr, x0 + (n * 2.54) / 2, top + 4.25, z);
    for (let i = 0; i < n; i++) box(g, 1.0, 0.2, 1.0, hole, x0 + 1.27 + i * 2.54, top + 8.55, z);
  };
  const zTop = AZ - BD / 2 + 2.2, zBot = AZ + BD / 2 - 2.2;
  const d1 = AX - 16.5;
  header(10, d1 - 5.08, zTop);
  header(8, d1 + 21.6, zTop);
  header(8, AX - 12, zBot);
  header(6, AX + 11, zBot);
  const topRow = ["SCL", "SDA", "AREF", "GND", "D13", "D12", "D11", "D10", "D9", "D8"];
  const topRow2 = ["D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0"];
  const power = ["NC", "IOREF", "RESET", "3V3", "5V", "GND2", "GND3", "VIN"];
  const analog = ["A0", "A1", "A2", "A3", "A4", "A5"];
  const pin = (name: string) => {
    let i = topRow.indexOf(name);
    if (i >= 0) return new THREE.Vector3(d1 - 5.08 + 1.27 + i * 2.54, top + 8.6, zTop);
    i = topRow2.indexOf(name);
    if (i >= 0) return new THREE.Vector3(d1 + 21.6 + 1.27 + i * 2.54, top + 8.6, zTop);
    i = power.indexOf(name);
    if (i >= 0) return new THREE.Vector3(AX - 12 + 1.27 + i * 2.54, top + 8.6, zBot);
    i = analog.indexOf(name);
    if (i >= 0) return new THREE.Vector3(AX + 11 + 1.27 + i * 2.54, top + 8.6, zBot);
    return new THREE.Vector3(AX, top, AZ);
  };
  return {
    group: g,
    pin,
    pins: [...topRow, ...topRow2, ...power.filter((p) => p !== "NC"), ...analog],
    setPowerLed: (on) => { onMat.emissiveIntensity = on ? 1.6 : 0; },
    setPin13Led: (on) => { lMat.emissiveIntensity = on ? 1.5 : 0; },
  };
}

// ─── Breadboard (half size: 30 columns, rows a–j, two rails on each side) ──────

export interface Breadboard {
  group: THREE.Group;
  /** Hole position: column 1–30, row "a"–"j". */
  hole(col: number, row: string): THREE.Vector3;
  /** Rail hole: column 1–30; rail "top+", "top-", "bot+", "bot-". */
  rail(col: number, rail: string): THREE.Vector3;
  /** Every hole by name: "a1"…"j30", rails "tp1" (top +), "tn1", "bp1", "bn1". */
  holes: Map<string, THREE.Vector3>;
  height: number;
}

export function makeBreadboard(BX = 0, BZ = 0): Breadboard {
  const g = new THREE.Group();
  const BBW = 84, BBD = 56, BBH = 9, cols = 30, pitch = 2.54;
  const x0 = -((cols - 1) * pitch) / 2;
  const rowZ = (r: number) => (r < 5 ? -3.2 - (4 - r) * pitch : 3.2 + (r - 5) * pitch); // 0=a … 9=j
  const railZ: Record<string, number> = { "top+": -24.2, "top-": -21.66, "bot+": 24.2, "bot-": 21.66 };
  const tex = canvasTex(1680, 1120, (c, w) => {
    const s = w / BBW;
    c.fillStyle = "#F4F4EF"; c.fillRect(0, 0, w, 1120);
    const hole = (x: number, z: number) => { c.fillStyle = "#3B3F44"; c.fillRect((x + BBW / 2) * s - 13, (z + BBD / 2) * s - 13, 26, 26); };
    for (let col = 0; col < cols; col++) for (let r = 0; r < 10; r++) hole(x0 + col * pitch, rowZ(r));
    for (const z of Object.values(railZ)) for (let col = 0; col < cols; col++) if (col % 6 !== 5) hole(x0 + col * pitch, z);
    c.lineWidth = 8;
    const line = (color: string, z: number) => { c.strokeStyle = color; c.beginPath(); c.moveTo(40, (z + BBD / 2) * s); c.lineTo(w - 40, (z + BBD / 2) * s); c.stroke(); };
    line("#D63A49", -26.2); line("#2F6FD1", -19.6); line("#2F6FD1", 19.6); line("#D63A49", 26.2);
    c.fillStyle = "#DADAD3"; c.fillRect(0, (BBD / 2 - 1.2) * s, w, 2.4 * s);
    c.fillStyle = "#9AA0A6"; c.font = `bold 30px ${FONT}`;
    "abcdefghij".split("").forEach((l, i) => c.fillText(l, 22, (rowZ(i) + BBD / 2) * s + 10));
    for (let col = 0; col < cols; col += 5) c.fillText(String(col + 1), (x0 + col * pitch + BBW / 2) * s - 10, (-16.5 + BBD / 2) * s);
  });
  const sideMat = std("#E2E2DC", { roughness: 0.7 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(BBW, BBH, BBD, 2, 0.8), sideMat);
  body.position.set(BX, BBH / 2, BZ);
  g.add(shadowed(body));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BBW - 1.4, BBD - 1.4), std("#ffffff", { map: tex, roughness: 0.75 }));
  top.rotation.x = -Math.PI / 2;
  top.position.set(BX, BBH + 0.02, BZ);
  top.receiveShadow = true;
  g.add(top);
  const holes = new Map<string, THREE.Vector3>();
  for (let col = 1; col <= cols; col++) {
    for (let r = 0; r < 10; r++) holes.set(`${"abcdefghij"[r]}${col}`, new THREE.Vector3(BX + x0 + (col - 1) * pitch, BBH, BZ + rowZ(r)));
    if ((col - 1) % 6 !== 5)
      for (const [name, key] of [["tp", "top+"], ["tn", "top-"], ["bp", "bot+"], ["bn", "bot-"]]) holes.set(`${name}${col}`, new THREE.Vector3(BX + x0 + (col - 1) * pitch, BBH, BZ + railZ[key]));
  }
  return {
    group: g,
    holes,
    height: BBH,
    hole: (col, row) => new THREE.Vector3(BX + x0 + (col - 1) * pitch, BBH, BZ + rowZ("abcdefghij".indexOf(row))),
    rail: (col, r) => new THREE.Vector3(BX + x0 + (col - 1) * pitch, BBH, BZ + railZ[r]),
  };
}

// ─── LED ────────────────────────────────────────────────────────────────────────

export interface Led {
  group: THREE.Group;
  /** 0 = off, 1 = normal, above 1 = too much current. */
  setLevel(level: number): void;
}

const glowTextures = new Map<string, THREE.Texture>();
function glowTex(color: string) {
  let t = glowTextures.get(color);
  if (!t) {
    t = canvasTex(128, 128, (c) => {
      const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.25, color + "cc");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = gr;
      c.fillRect(0, 0, 128, 128);
    });
    glowTextures.set(color, t);
  }
  return t;
}

/** A 5 mm LED standing on its legs: anode (long leg) at x −1.27, cathode at +1.27. */
export function makeLed(color: string): Led {
  const g = new THREE.Group();
  const body = std(color, { transparent: true, opacity: 0.92, roughness: 0.15, emissive: color, emissiveIntensity: 0 });
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-1.27, 1.27]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4), leg);
    l.position.set(x, 2, 0);
    g.add(l);
  }
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 1, 28), body);
  rim.position.set(0, 4.5, 0);
  const flat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.02, 6.2), body); // flat side marks the cathode
  flat.position.set(2.75, 4.5, 0);
  flat.visible = false;
  const cylb = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 5, 28), body);
  cylb.position.set(0, 7.5, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), body);
  dome.position.set(0, 10, 0);
  g.add(rim, cylb, dome);
  shadowed(g);
  const light = new THREE.PointLight(color, 0, 60, 2);
  light.position.set(0, 9, 0);
  g.add(light);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.set(0, 8.5, 0);
  glow.visible = false;
  glow.raycast = () => {};
  g.add(glow);
  return {
    group: g,
    setLevel(level) {
      const k = Math.min(level, 1.8);
      body.emissiveIntensity = k * 2.6;
      light.intensity = k * 900;
      glow.visible = k > 0.02;
      glow.scale.setScalar(18 + k * 10);
    },
  };
}

// ─── Push button (6 mm, straddles the middle channel) ─────────────────────────

export interface Button {
  group: THREE.Group;
  setPressed(down: boolean): void;
}

/** Legs at (±3.81, ±3.2): two columns three holes apart, rows e and f. */
export function makeButton(): Button {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const [x, z] of [[-3.81, -3.2], [-3.81, 3.2], [3.81, -3.2], [3.81, 3.2]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3, 0.3), leg);
    l.position.set(x, 1.5, z);
    g.add(l);
  }
  box(g, 6.2, 3.4, 6.2, std("#141619", { roughness: 0.5 }), 0, 3.2, 0, 0.3);
  const metalTop = box(g, 6.2, 0.3, 6.2, std("#C8CDD2", { metalness: 0.8, roughness: 0.35 }), 0, 5.05, 0);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.2, 24), std("#E04A4A", { roughness: 0.4 }));
  cap.position.set(0, 6.3, 0);
  g.add(cap);
  metalTop.castShadow = true;
  shadowed(g);
  return {
    group: g,
    setPressed(down) {
      cap.position.y = down ? 5.6 : 6.3;
    },
  };
}

// ─── Resistor (bands for 220 Ω: red red brown, gold) ───────────────────────────

export function makeResistor(a: THREE.Vector3, b: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  const y = a.y;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = y + 3.2;
  const curve = new THREE.CatmullRomCurve3([a.clone(), a.clone().setY(y + 3.2), mid, b.clone().setY(y + 3.2), b.clone()], false, "catmullrom", 0.05);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.28, 8), leg));
  const dir = b.clone().sub(a);
  dir.y = 0;
  const bodyTex = canvasTex(256, 64, (c) => {
    c.fillStyle = "#D8C39A"; c.fillRect(0, 0, 256, 64);
    for (const [col, x] of [["#B5462E", 60], ["#B5462E", 96], ["#6B3E1E", 132], ["#C9A227", 196]] as const) { c.fillStyle = col; c.fillRect(x, 0, 18, 64); }
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 5.2, 8, 20), std("#ffffff", { map: bodyTex, roughness: 0.5 }));
  body.position.copy(mid);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.add(body);
  return shadowed(g);
}

// ─── Jumper wire ────────────────────────────────────────────────────────────────

export function makeWire(points: THREE.Vector3[], color: string): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.75, 12), std(color, { roughness: 0.35 })));
  const tip = std("#2a2d31");
  for (const p of [points[0], points[points.length - 1]]) cyl(g, 0.85, 2.2, tip, p.x, p.y + 0.6, p.z, 12);
  return shadowed(g);
}

/** A wire arching from a header pin to a breadboard hole. */
export function arch(a: THREE.Vector3, b: THREE.Vector3, lift: number, bow = -22): THREE.Vector3[] {
  return [
    a,
    a.clone().add(new THREE.Vector3(0, lift * 0.55, -6)),
    new THREE.Vector3((a.x + b.x) / 2, Math.max(a.y, b.y) + lift, (a.z + b.z) / 2 + bow),
    b.clone().add(new THREE.Vector3(0, lift * 0.45, -5)),
    b,
  ];
}

/** A short jumper hopping over the board between two holes. */
export function hop(a: THREE.Vector3, b: THREE.Vector3, h = 2.5): THREE.Vector3[] {
  return [a, a.clone().setY(a.y + h), b.clone().setY(b.y + h), b];
}
