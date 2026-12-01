// The lab's 3D parts, built from simple shapes (no model files to download).
// Units are millimetres; the mat lies on the XZ plane, Y points up.
//
// Every part is a THREE.Group whose userData.id is the part's id in the
// project (see circuit.ts), so a click on any of its pieces selects it.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { KEYPAD_LABELS, KEYPAD_X, KEYPAD_Z } from "./modules";
import { boardTop } from "./sensormodels";
import type { BoardEl } from "./sensors";

export const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });

export function shadowed<T extends THREE.Object3D>(m: T): T {
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return m;
}

export function box(g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, r = 0) {
  const geo = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(shadowed(m));
  return m;
}

export function cyl(g: THREE.Group, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 24) {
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

export const FONT = "Segoe UI, Arial, sans-serif";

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

/** The Arduino board: an Uno, a Nano, or an Uno with a Sensor Shield v5.0 on top. */
export function makeUno(AX = 0, AZ = 0, kind?: string): Uno {
  if (kind === "nano") return makeNano(AX, AZ);
  if (kind === "shield") return makeShieldUno(AX, AZ);
  return makeUnoBoard(AX, AZ);
}

function makeUnoBoard(AX = 0, AZ = 0): Uno {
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

/** Pin names of an Arduino Nano, along its two rows (USB on the left). */
const NANO_NEAR = ["D13", "3V3", "AREF", "A0", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "5V", "RESET", "GND", "VIN"];
const NANO_FAR = ["D12", "D11", "D10", "D9", "D8", "D7", "D6", "D5", "D4", "D3", "D2", "GND2", "RST", "D0", "D1"];
/** Pins that the lab does not wire (A6/A7 read analog only; the second reset). */
const NANO_SKIP = new Set(["A6", "A7", "RST"]);

/**
 * Arduino Nano: the same chip as the Uno (ATmega328P), so the same code runs.
 * 43 × 18 mm, two rows of 15 pins; it stands on its pin headers and the wires
 * clip onto the pins from above.
 */
function makeNano(AX = 0, AZ = 0): Uno {
  const g = new THREE.Group();
  const BW = 43.2, BD = 18, PCB = 1.6, base = 7;
  const top = base + PCB;
  const px = (i: number) => AX - 17.78 + i * 2.54;
  const label = (n: string) => n.replace(/^D(\d)/, "D$1").replace("GND2", "GND").replace("RESET", "RST");
  const tex = canvasTex(864, 360, (c) => {
    c.fillStyle = "#1D5FB8"; c.fillRect(0, 0, 864, 360);
    c.strokeStyle = "rgba(200,225,255,0.18)"; c.lineWidth = 4;
    for (let i = 0; i < 8; i++) { const y = 120 + i * 16; c.beginPath(); c.moveTo(260, y); c.lineTo(420 + i * 12, y); c.lineTo(520 + i * 12, y - 40); c.stroke(); }
    c.fillStyle = "#EEF5FF"; c.textAlign = "center";
    c.font = `bold 22px ${FONT}`;
    // Each pin's name beside it (20 px per mm; the board's centre is 432, 180).
    NANO_NEAR.forEach((n, i) => c.fillText(label(n), 432 + (px(i) - AX) * 20, 180 + 4.2 * 20));
    NANO_FAR.forEach((n, i) => c.fillText(label(n), 432 + (px(i) - AX) * 20, 180 - 3.4 * 20));
    c.font = `bold 36px ${FONT}`; c.fillText("NANO", 780, 194);
    c.font = `bold 20px ${FONT}`; c.fillText("L", 250, 150); c.fillText("PWR", 250, 228);
    for (let i = 0; i < 15; i++) for (const zz of [-7.62, 7.62]) {
      const x = 432 + (px(i) - AX) * 20, y = 180 + zz * 20;
      c.fillStyle = "#E3C56A"; c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill();
      c.fillStyle = "#1A1A1A"; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill();
    }
  });
  const side = std("#174C93");
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(BW, PCB, BD), [side, side, std("#ffffff", { map: tex, roughness: 0.45 }), side, side, side]);
  pcb.position.set(AX, base + PCB / 2, AZ);
  g.add(shadowed(pcb));
  // The two black pin headers it stands on, with the pins' legs below.
  const hdr = std("#1A1C1F", { roughness: 0.55 });
  const gold = std("#D9B25A", { metalness: 0.85, roughness: 0.3 });
  for (const zz of [-7.62, 7.62]) {
    box(g, 15 * 2.54, 2.5, 2.54, hdr, AX, base - 1.25, AZ + zz);
    for (let i = 0; i < 15; i++) {
      box(g, 0.64, base - 2.5, 0.64, gold, px(i), (base - 2.5) / 2, AZ + zz);
      box(g, 0.64, 1.6, 0.64, gold, px(i), top + 0.8, AZ + zz);
    }
  }
  // Mini-USB socket, the chip (turned 45°), reset button, crystal.
  box(g, 9, 4, 7.6, std("#C8CDD2", { metalness: 0.9, roughness: 0.28 }), AX - BW / 2 + 3.5, top + 2, AZ, 0.5);
  const chip = box(g, 7, 1.2, 7, std("#17191C", { roughness: 0.5 }), AX + 3, top + 0.6, AZ);
  chip.rotation.y = Math.PI / 4;
  box(g, 4, 1.6, 3, std("#2A2D31"), AX - 6, top + 0.8, AZ - 1, 0.4);
  cyl(g, 1.1, 0.8, std("#F1F3F5"), AX - 6, top + 1.9, AZ - 1, 12);
  box(g, 3.2, 1.2, 1.6, std("#C8CDD2", { metalness: 0.9 }), AX + 10, top + 0.6, AZ + 0.5);
  const onMat = std("#2ECC71", { emissive: "#2ECC71", emissiveIntensity: 0 });
  box(g, 1.4, 0.7, 0.9, onMat, AX - 11.5, top + 0.35, AZ + 2.4);
  const lMat = std("#FFB13B", { emissive: "#FFB13B", emissiveIntensity: 0 });
  box(g, 1.4, 0.7, 0.9, lMat, AX - 11.5, top + 0.35, AZ - 1.6);
  const pin = (name: string) => {
    let i = NANO_NEAR.indexOf(name);
    if (i >= 0) return new THREE.Vector3(px(i), top + 1.7, AZ + 7.62);
    i = NANO_FAR.indexOf(name);
    if (i >= 0) return new THREE.Vector3(px(i), top + 1.7, AZ - 7.62);
    return new THREE.Vector3(AX, top, AZ);
  };
  return {
    group: g,
    pin,
    pins: [...NANO_NEAR, ...NANO_FAR].filter((n) => !NANO_SKIP.has(n)),
    setPowerLed: (on) => { onMat.emissiveIntensity = on ? 1.6 : 0; },
    setPin13Led: (on) => { lMat.emissiveIntensity = on ? 1.5 : 0; },
  };
}

/**
 * An Uno with a Sensor Shield v5.0 on top (the board in most robot car kits).
 * Every pin gets three: G (GND), V (5 V) and S (the signal), so a sensor or a
 * servo plugs straight in with its 3-wire cable. Pin names: S is "D7" or "A0"
 * (the same as the Uno), G is "G7" / "GA0", V is "V7" / "VA0".
 */
function makeShieldUno(AX = 0, AZ = 0): Uno {
  const uno = makeUnoBoard(AX, AZ);
  const g = uno.group;
  const BW = 68.6, BD = 53.4, PCB = 1.6;
  // It stands on long header pins, high enough to clear the Uno's USB socket.
  const y0 = 3 + 1.6 + 11.4;
  const top = y0 + PCB;
  // Column x of each digital pin: right above the Uno's own header.
  const dx = (n: number) => uno.pin(`D${n}`).x;
  const ax = (i: number) => AX - 13 + i * 2.54;
  const rowZ = { G: AZ - 20.3, V: AZ - 17.76, S: AZ - 15.22 };
  const aRowZ = { G: AZ - 1.5, V: AZ + 1.04, S: AZ + 3.58 };
  const powerX = (i: number) => AX - 17 + i * 2.54, powerZ = AZ + 20;
  const POWER = ["RESET", "3V3", "5V", "GND", "VIN"];
  const I2C = ["SCL", "SDA"];
  const i2cX = (i: number) => AX + 14 + i * 2.54, i2cZ = AZ + 1.04;
  const toTex = (x: number, z: number) => [(x - AX + BW / 2) * 20, (z - AZ + BD / 2) * 20] as const;
  const tex = canvasTex(1372, 1068, (c) => {
    c.fillStyle = "#F3F4F2"; c.fillRect(0, 0, 1372, 1068);
    c.fillStyle = "#3A3C3E"; c.textAlign = "center";
    c.font = `bold 30px ${FONT}`;
    for (let n = 0; n <= 13; n++) { const [x, y] = toTex(dx(n), rowZ.S + 3.4); c.fillText(String(n), x, y); }
    for (const [r, z] of Object.entries(rowZ)) { const [x, y] = toTex(dx(13) - 3.6, z + 0.6); c.fillText(r, x, y); }
    for (let i = 0; i < 6; i++) { const [x, y] = toTex(ax(i), aRowZ.S + 3.4); c.fillText(`A${i}`, x, y); }
    for (const [r, z] of Object.entries(aRowZ)) { const [x, y] = toTex(ax(0) - 3.6, z + 0.6); c.fillText(r, x, y); }
    POWER.forEach((n, i) => { const [x, y] = toTex(powerX(i), powerZ - 3); c.fillText(n, x, y); });
    I2C.forEach((n, i) => { const [x, y] = toTex(i2cX(i), i2cZ - 3); c.fillText(n, x, y); });
    c.font = `bold 44px ${FONT}`;
    { const [x, y] = toTex(AX, AZ - 7.5); c.fillText("Sensor Shield v5.0", x, y); }
    c.font = `bold 26px ${FONT}`;
    { const [x, y] = toTex(AX - 26, AZ + 10); c.fillText("PWR", x, y); }
    c.fillStyle = "#C9CCD0";
    for (const [x, y] of [[300, 40], [1310, 160], [1310, 900], [270, 1020]]) { c.beginPath(); c.arc(x, y, 34, 0, 7); c.fill(); }
  });
  const side = std("#DADCD8");
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(BW, PCB, BD), [side, side, std("#ffffff", { map: tex, roughness: 0.5 }), side, side, side]);
  pcb.position.set(AX, y0 + PCB / 2, AZ);
  // Its pins going down into the Uno's headers.
  for (let n = 0; n <= 13; n++) box(g, 0.64, 3, 0.64, std("#D9B25A", { metalness: 0.85 }), uno.pin(`D${n}`).x, y0 - 1.5, uno.pin(`D${n}`).z);
  for (let i = 0; i < 6; i++) box(g, 0.64, 3, 0.64, std("#D9B25A", { metalness: 0.85 }), uno.pin(`A${i}`).x, y0 - 1.5, uno.pin(`A${i}`).z);
  g.add(shadowed(pcb));
  // Male pins: a black strip with gold pins standing up.
  const hdr = std("#1A1C1F", { roughness: 0.55 });
  const gold = std("#D9B25A", { metalness: 0.85, roughness: 0.3 });
  const pins = new Map<string, THREE.Vector3>();
  const post = (name: string, x: number, z: number) => {
    box(g, 2.5, 2.5, 2.5, hdr, x, top + 1.25, z);
    box(g, 0.64, 6, 0.64, gold, x, top + 3, z);
    pins.set(name, new THREE.Vector3(x, top + 6, z));
  };
  for (let n = 0; n <= 13; n++) {
    post(`G${n}`, dx(n), rowZ.G);
    post(`V${n}`, dx(n), rowZ.V);
    post(`D${n}`, dx(n), rowZ.S);
  }
  for (let i = 0; i < 6; i++) {
    post(`GA${i}`, ax(i), aRowZ.G);
    post(`VA${i}`, ax(i), aRowZ.V);
    post(`A${i}`, ax(i), aRowZ.S);
  }
  POWER.forEach((n, i) => post(n, powerX(i), powerZ));
  I2C.forEach((n, i) => post(n, i2cX(i), i2cZ));
  // The blue screw terminal for a separate servo supply, and its green jumper.
  box(g, 10, 9, 8, std("#2F7FD8", { roughness: 0.5 }), AX - BW / 2 + 7, top + 4.5, AZ + 16, 0.6);
  for (const zz of [-2, 2]) cyl(g, 1.6, 0.6, std("#C8CDD2", { metalness: 0.9 }), AX - BW / 2 + 7, top + 9.1, AZ + 16 + zz, 12);
  box(g, 5, 3, 2.6, std("#2ECC71", { roughness: 0.5 }), AX - BW / 2 + 7, top + 1.5, AZ + 9);
  const onMat = std("#2ECC71", { emissive: "#2ECC71", emissiveIntensity: 0 });
  box(g, 1.6, 0.8, 0.9, onMat, AX - 26, top + 0.4, AZ + 12);
  return {
    group: g,
    pin: (name) => pins.get(name)?.clone() ?? new THREE.Vector3(AX, top, AZ),
    pins: [...pins.keys()],
    setPowerLed: (on) => { onMat.emissiveIntensity = on ? 1.6 : 0; uno.setPowerLed(on); },
    // The Uno's pin-13 light is under the shield.
    setPin13Led: (on) => uno.setPin13Led(on),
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
  /** Burnt out: blackened, cracked, and it won't light again. */
  setBurnt(burnt: boolean): void;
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
  const body = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.9, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.5, emissive: color, emissiveIntensity: 0 });
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  // The die and its little frame inside the clear epoxy.
  const die = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.5), std("#9AA0A6", { metalness: 0.8, roughness: 0.35 }));
  die.position.set(0.5, 6.4, 0);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), std("#9AA0A6", { metalness: 0.8, roughness: 0.35 }));
  post.position.set(-0.9, 6.2, 0);
  g.add(die, post);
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
  const fresh = { color: body.color.clone(), opacity: body.opacity };
  let burnt = false;
  return {
    group: g,
    setLevel(level) {
      const k = burnt ? 0 : Math.min(level, 1.8);
      body.emissiveIntensity = k * 2.6;
      light.intensity = k * 900;
      glow.visible = k > 0.02;
      glow.scale.setScalar(18 + k * 10);
    },
    setBurnt(b) {
      burnt = b;
      body.color.copy(b ? new THREE.Color("#2B1D15") : fresh.color);
      body.opacity = b ? 1 : fresh.opacity;
      body.roughness = b ? 0.8 : 0.08;
      body.clearcoat = b ? 0 : 1;
      if (b) {
        body.emissiveIntensity = 0;
        light.intensity = 0;
        glow.visible = false;
      }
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

// ─── Sensor modules (3 header pins: VCC, GND, OUT at x −2.54, 0, +2.54) ─────────

export interface Sensor {
  group: THREE.Group;
  /** The little LED on the module (signal or power). */
  setActive(on: boolean): void;
}

export function makeSensor(type: "ldr" | "pir" | "mic"): Sensor {
  const g = new THREE.Group();
  const pinMat = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-2.54, 0, 2.54]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.64, 8.5, 0.64), pinMat);
    pin.position.set(x, 4.25 - 2, 0);
    g.add(pin);
  }
  box(g, 7.8, 2.5, 2.5, std("#141619"), 0, 2.4, 0);
  const pcbColor = type === "pir" ? "#1F6B3A" : "#1D5FA8";
  const [w, d] = type === "pir" ? [24, 32] : [14, 30];
  const board = box(g, w, 1.6, d, std(pcbColor, { roughness: 0.5 }), 0, 6.5, d / 2 - 2);
  board.castShadow = true;
  const label = canvasTex(256, 64, (c) => {
    c.fillStyle = "rgba(0,0,0,0)";
    c.clearRect(0, 0, 256, 64);
    c.fillStyle = "#EAF2FF";
    c.font = `bold 34px ${FONT}`;
    c.fillText("VCC GND OUT", 6, 44);
  });
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.75), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
  lab.rotation.x = -Math.PI / 2;
  lab.position.set(0, 7.32, 1.8);
  g.add(lab);
  const statusMat = std("#FF3B30", { emissive: "#FF3B30", emissiveIntensity: 0 });
  box(g, 1.6, 0.8, 0.9, statusMat, w / 2 - 2.5, 7.7, 4);
  const top = 7.3;
  if (type === "ldr") {
    // Light-dependent resistor: an orange disc with a zig-zag track, on two legs.
    for (const x of [-1.2, 1.2]) cyl(g, 0.25, 4, std("#B8BEC4", { metalness: 0.9 }), x, top + 2, 20, 8);
    const disc = canvasTex(128, 128, (c) => {
      c.fillStyle = "#E8C07A"; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
      c.strokeStyle = "#9A3B12"; c.lineWidth = 7; c.beginPath();
      for (let i = 0; i < 7; i++) { const y = 22 + i * 14; c.moveTo(24, y); c.lineTo(104, y); if (i < 6) c.lineTo(i % 2 ? 24 : 104, y + 14); }
      c.stroke();
    });
    const head = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.6, 28), [std("#C9A45E"), std("#ffffff", { map: disc, roughness: 0.3 }), std("#C9A45E")]);
    head.position.set(0, top + 4.6, 20);
    g.add(head);
    cyl(g, 1.6, 2.4, std("#2E68C9"), -3, top + 1.2, 10, 16); // sensitivity trimmer
  } else if (type === "pir") {
    // Motion sensor: a white faceted dome (Fresnel lens) on a square base.
    box(g, 23, 2, 23, std("#F2F2EE", { roughness: 0.6 }), 0, top + 1, 14);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std("#FAFAF6", { roughness: 0.35, flatShading: true }));
    dome.position.set(0, top + 2, 14);
    g.add(dome);
  } else {
    // Sound sensor: an electret microphone capsule and a blue trimmer.
    const mic = cyl(g, 4.9, 5.2, std("#1A1B1E", { roughness: 0.45 }), 0, top + 2.6, 21, 28);
    mic.castShadow = true;
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(4.2, 28), std("#4A4D52", { roughness: 0.9 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, top + 5.25, 21);
    g.add(mesh);
    box(g, 6.5, 6.5, 6.5, std("#2E68C9"), -1, top + 3.3, 9);
    cyl(g, 1.2, 1, std("#E8E8E8"), -1, top + 7, 9, 12);
  }
  shadowed(g);
  return { group: g, setActive: (on) => { statusMat.emissiveIntensity = on ? 2.2 : 0; } };
}

// ─── Weather sensors: DHT22 module and BMP280 board, lying flat like modules ──

function headerPins(g: THREE.Group, xs: number[]) {
  const pinMat = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (const x of xs) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.64, 8.5, 0.64), pinMat);
    pin.position.set(x, 2.25, 0);
    g.add(pin);
  }
  box(g, xs.length * 2.54 + 0.2, 2.5, 2.5, std("#141619"), 0, 2.4, 0);
}

function silk(g: THREE.Group, text: string, w: number, y: number, z: number, color = "#EAF2FF") {
  const t = canvasTex(256, 64, (c) => {
    c.clearRect(0, 0, 256, 64);
    c.fillStyle = color;
    c.font = `bold 32px ${FONT}`;
    c.textAlign = "center";
    c.fillText(text, 128, 44);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, y, z);
  g.add(m);
}

/** DHT22 (AM2302) on a small board: the white body with its slotted grille. */
/** `dht11`: the cheaper blue DHT11 found in most kits (whole degrees, 0–50 °C). */
export function makeDht(dht11 = false): THREE.Group {
  const g = new THREE.Group();
  headerPins(g, [-2.54, 0, 2.54]);
  box(g, 16, 1.6, 22, std(dht11 ? "#202326" : "#1D5FA8", { roughness: 0.5 }), 0, 6.5, 9, 0.4);
  silk(g, "+  OUT  −", 11, 7.32, 1.8);
  const white = std(dht11 ? "#2F86D8" : "#F1F1EC", { roughness: 0.55 });
  box(g, 15, 7.6, 18, white, 0, 7.3 + 3.8, 11.5, 0.8);
  // The grille: dark slots across the top.
  const slot = std("#3A3D42", { roughness: 0.9 });
  for (let i = 0; i < 6; i++) box(g, 10, 0.3, 1, slot, 0, 15.05, 5.5 + i * 2.4, 0.1);
  for (let i = 0; i < 4; i++) box(g, 1.2, 0.3, 4, slot, -4.5 + i * 3, 15.05, 19, 0.1);
  return shadowed(g);
}

/** BMP280 board (purple), with the tiny metal-lidded sensor chip. */
export function makeBmp(): THREE.Group {
  const g = new THREE.Group();
  headerPins(g, [-3.81, -1.27, 1.27, 3.81]);
  box(g, 12, 1.6, 15, std("#5A2C88", { roughness: 0.45 }), 0, 6.5, 6.3, 0.4);
  silk(g, "VCC GND SCL SDA", 11, 7.32, 1.8);
  box(g, 2.6, 0.9, 2.2, std("#C8CDD2", { metalness: 0.85, roughness: 0.3 }), 0, 7.75, 8.5, 0.2);
  cyl(g, 0.3, 0.2, std("#222"), 0.6, 8.25, 8.0, 8); // the vent hole
  for (const [x, z] of [[-3.5, 10.5], [3.5, 10.5], [-3.5, 5], [3.5, 5]]) box(g, 1.6, 0.6, 0.8, std("#2B2B2B"), x, 7.6, z, 0.1);
  for (const x of [-4.2, 4.2]) cyl(g, 1.3, 1.7, std("#F2F2EE"), x, 6.5, 12, 14); // mounting holes
  return shadowed(g);
}

// ─── RGB LED (5 mm, diffused, four legs: R, common −, G, B) ───────────────────

export interface Rgb {
  group: THREE.Group;
  setLevels(r: number, g: number, b: number): void;
}

export function makeRgb(): Rgb {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-3.81, -1.27, 1.27, 3.81]) {
    // The legs bend in toward the 5 mm body.
    const pts = [new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, 2.2, 0), new THREE.Vector3(x * 0.32, 3.6, 0), new THREE.Vector3(x * 0.32, 4.6, 0)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.25, 6), leg));
  }
  // Milky (diffused) epoxy, so the three colours blend into one.
  const body = new THREE.MeshPhysicalMaterial({ color: "#F2F2F0", roughness: 0.35, transmission: 0, transparent: true, opacity: 0.93, clearcoat: 0.6, emissive: "#000000", emissiveIntensity: 1 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 1, 28), body);
  rim.position.set(0, 4.5, 0);
  const cylb = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 5, 28), body);
  cylb.position.set(0, 7.5, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), body);
  dome.position.set(0, 10, 0);
  g.add(rim, cylb, dome);
  shadowed(g);
  const light = new THREE.PointLight("#ffffff", 0, 60, 2);
  light.position.set(0, 9, 0);
  g.add(light);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex("#ffffff"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 8.5, 0);
  glow.visible = false;
  glow.raycast = () => {};
  g.add(glow);
  return {
    group: g,
    setLevels(r, gr, b) {
      const k = (v: number) => Math.min(v, 1.5);
      const col = new THREE.Color(k(r), k(gr), k(b));
      const sum = k(r) + k(gr) + k(b);
      body.emissive.copy(col).multiplyScalar(1.8);
      light.color.copy(col);
      light.intensity = sum * 500;
      glowMat.color.copy(col);
      glow.visible = sum > 0.02;
      glow.scale.setScalar(16 + Math.min(sum, 2) * 8);
    },
  };
}

// ─── Batteries: 9 V (PP3) and 12 V (8 × AA holder), with red and black leads ───

export function makeBattery(volts: number): THREE.Group {
  const g = new THREE.Group();
  const leadEnd = (x: number) => new THREE.Vector3(x, 1.2, 30);
  if (volts <= 6) {
    // A black 4 × AA holder (6 V) with its switch, two by two.
    box(g, 32, 15, 58, std("#141517", { roughness: 0.7 }), 0, 7.5, -3, 1.5);
    const cell = std("#D9A126", { roughness: 0.35, metalness: 0.25 });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 50, 22), cell);
      m.rotation.x = Math.PI / 2;
      m.position.set(-7.5 + i * 15, 13, -3);
      g.add(m);
    }
    const label = canvasTex(256, 64, (c) => {
      c.fillStyle = "#141517"; c.fillRect(0, 0, 256, 64);
      c.fillStyle = "#F4F4F4"; c.font = `bold 40px ${FONT}`; c.fillText("6V  4×AA", 30, 46);
    });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: label }));
    tag.position.set(0, 7.5, 26.05);
    g.add(tag);
    box(g, 8, 4, 4, std("#151618"), 0, 4, 26);
  } else if (volts > 7 && volts < 8) {
    // Two 18650 Li-ion cells (7.4 V) in a black holder.
    box(g, 42, 12, 78, std("#141517", { roughness: 0.7 }), 0, 6, -3, 1.5);
    const cell = std("#2F6FB5", { roughness: 0.35, metalness: 0.25 });
    for (let i = 0; i < 2; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 66, 24), cell);
      c.rotation.x = Math.PI / 2;
      c.position.set(-10 + i * 20, 13, -3);
      g.add(c);
    }
    for (let i = 0; i < 2; i++) box(g, 6, 2, 3, std("#C8CDD2", { metalness: 0.9, roughness: 0.3 }), -10 + i * 20, 13, 31, 0.5);
  } else if (volts > 9 && volts < 12) {
    // A 3S LiPo (11.1 V, 1300 mAh): a yellow soft pack with its leads in front.
    const wrap = canvasTex(512, 256, (c) => {
      c.fillStyle = "#F0C419"; c.fillRect(0, 0, 512, 256);
      c.fillStyle = "#161616"; c.fillRect(0, 170, 512, 86);
      c.fillStyle = "#161616"; c.font = `bold 64px ${FONT}`; c.fillText("3S LiPo", 40, 90);
      c.font = `bold 40px ${FONT}`; c.fillText("11.1V 1300mAh", 40, 150);
      c.fillStyle = "#F0C419"; c.font = `bold 34px ${FONT}`; c.fillText("75C  ⚠ never puncture", 40, 225);
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(34, 22, 70, 3, 4), std("#ffffff", { map: wrap, roughness: 0.55 }));
    body.position.set(0, 11, -6);
    g.add(body);
    box(g, 12, 6, 6, std("#E2C21A", { roughness: 0.4 }), 0, 4, 28, 1); // the XT60 plug
  } else if (volts <= 9) {
    // A PP3 9 V battery lying flat, terminals toward the front.
    const wrap = canvasTex(256, 512, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, "#1C1D20"); gr.addColorStop(0.55, "#1C1D20"); gr.addColorStop(0.56, "#E8A321"); gr.addColorStop(1, "#D18A12");
      c.fillStyle = gr; c.fillRect(0, 0, 256, 512);
      c.fillStyle = "#F4F4F4"; c.font = `bold 92px ${FONT}`; c.fillText("9V", 64, 200);
      c.font = `bold 30px ${FONT}`; c.fillText("ALKALINE", 56, 250);
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(26.5, 17.5, 48, 3, 2), std("#ffffff", { map: wrap, roughness: 0.4, metalness: 0.15 }));
    body.position.set(0, 8.75, -4);
    body.rotation.x = 0;
    g.add(body);
    // The snap: a black clip over the two terminals, leads coming out of it.
    box(g, 22, 6, 7, std("#151618", { roughness: 0.6 }), 0, 12, 22, 1);
  } else {
    // A black 8 × AA holder (12 V), the top four cells showing.
    box(g, 32, 15, 58, std("#141517", { roughness: 0.7 }), 0, 7.5, -3, 1.5);
    const cell = std("#2F6FB5", { roughness: 0.35, metalness: 0.2 });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 50, 20), cell);
      m.rotation.x = Math.PI / 2;
      m.position.set(-11.4 + i * 7.6, 14.5, -3);
      g.add(m);
    }
    const label = canvasTex(256, 64, (c) => {
      c.fillStyle = "#141517"; c.fillRect(0, 0, 256, 64);
      c.fillStyle = "#F4F4F4"; c.font = `bold 40px ${FONT}`; c.fillText("12V  8×AA", 22, 46);
    });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: label }));
    tag.position.set(0, 7.5, 26.05);
    g.add(tag);
    box(g, 8, 4, 4, std("#151618"), 0, 4, 26);
  }
  // Red (+) and black (−) leads, ending in tinned tips you can wire to.
  for (const [x, col] of [[-4, "#D62F3A"], [4, "#1B1C1F"]] as const) {
    const nine = volts <= 9 && volts >= 8;
    const from = new THREE.Vector3(x * 0.6, nine ? 12 : 4, nine ? 25 : volts > 9 && volts < 12 ? 30 : volts > 7 && volts < 8 ? 36 : 27);
    const to = leadEnd(x);
    const curve = new THREE.CatmullRomCurve3([from, from.clone().add(new THREE.Vector3(0, 1, 2)), to.clone().add(new THREE.Vector3(0, 2, -1.5)), to]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.65, 8), std(col, { roughness: 0.4 })));
    cyl(g, 0.45, 2.4, std("#C8CDD2", { metalness: 0.9, roughness: 0.3 }), to.x, to.y, to.z + 0.4, 8).rotation.x = Math.PI / 2;
  }
  return shadowed(g);
}

// ─── TMP36 temperature sensor (TO-92: a little black half-cylinder) ───────────

export function makeTmp(): THREE.Group {
  return makeTo92(["TMP", "36"]);
}

/** NPN transistor 2N2222 in a TO-92 case. */
export function makeNpn(): THREE.Group {
  return makeTo92(["2N", "2222"]);
}

function makeTo92(lines: [string, string]): THREE.Group {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-2.54, 0, 2.54]) {
    const pts = [new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, 2.5, 0), new THREE.Vector3(x * 0.5, 4.2, 0), new THREE.Vector3(x * 0.5, 5.2, 0)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.22, 6), leg));
  }
  // Half a cylinder: round back, flat printed front (facing +z).
  const print = canvasTex(128, 128, (c) => {
    c.fillStyle = "#1A1B1E"; c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#D8DCE0"; c.font = `bold 26px ${FONT}`; c.textAlign = "center"; c.fillText(lines[0], 64, 56); c.fillText(lines[1], 64, 86);
  });
  const shell = std("#1A1B1E", { roughness: 0.5 });
  const half = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5, 24, 1, false, Math.PI / 2, Math.PI), shell);
  half.position.set(0, 7.7, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 5), std("#ffffff", { map: print, roughness: 0.5 }));
  face.position.set(0, 7.7, 0.01);
  g.add(half, face);
  return shadowed(g);
}

// ─── SG90 micro servo: blue box, white arm, three-wire cable to a connector ───

export interface Servo {
  group: THREE.Group;
  setAngle(deg: number): void;
}

/** How a servo looks and moves; the SG90 when left out. */
export interface ServoLook {
  scale: number;
  color: string;
  label: string;
  /** Seconds per 60° (or rpm at full speed for a 360° servo). */
  speed: number;
  continuous: boolean;
}

export function makeServo(head?: THREE.Object3D, look?: ServoLook): Servo {
  const g = new THREE.Group();
  const b = new THREE.Group(); // the servo itself; the cable stays full size
  g.add(b);
  const s = look?.scale ?? 1;
  b.scale.setScalar(s);
  const col = look?.color ?? "#2D63C8";
  const blue = look ? std(col, { roughness: 0.4, metalness: 0.1 }) : new THREE.MeshPhysicalMaterial({ color: "#2D63C8", roughness: 0.35, transparent: true, opacity: 0.9, clearcoat: 0.4 });
  // Body (23 × 12 × 22 mm for the SG90), standing, shaft up, like on a desk.
  box(b, 12.4, 22.5, 23, blue, 0, 11.25, 0, 1);
  box(b, 12.4, 2.4, 32.5, blue, 0, 16.5, 0, 0.6); // mounting tabs
  for (const z of [-14, 14]) cyl(b, 1, 2.6, std("#1A1B1E"), 0, 16.5, z, 12);
  box(b, 12.4, 4, 12, blue, 0, 24.5, -5.5, 1); // gear housing bump
  const text = look?.label ?? "SG90";
  const label = canvasTex(256, 128, (c) => {
    c.fillStyle = col; c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#F4F4F4"; c.font = `bold ${text.length > 6 ? 34 : 46}px ${FONT}`; c.textAlign = "center"; c.fillText(text, 128, 78);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({ map: label }));
  tag.rotation.y = Math.PI / 2;
  tag.position.set(6.25, 9, 0);
  b.add(tag);
  // Output shaft and the white arm.
  cyl(b, 2.4, 3, std(look?.continuous ? "#F2C230" : "#F2F2EE", { roughness: 0.5 }), 0, 28, -5.5, 20);
  const arm = new THREE.Group();
  arm.position.set(0, 29.6, -5.5);
  const armMat = std("#F4F4F2", { roughness: 0.45 });
  const blade = new THREE.Mesh(new RoundedBoxGeometry(5, 1.6, 20, 2, 0.7), armMat);
  blade.position.z = -7;
  arm.add(blade);
  for (let i = 0; i < 5; i++) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.7, 8), std("#BFC4C9"));
    hole.position.set(0, 0, -3 - i * 3);
    arm.add(hole);
  }
  if (head) arm.add(head);
  b.add(arm);
  // Cable: brown, red, orange, out the front-bottom, to a black 3-pin connector.
  for (const [x, c] of [[-2.54, "#5B3A21"], [0, "#D62F3A"], [2.54, "#F08A24"]] as const) {
    const pts = [new THREE.Vector3(x * 0.4 * s, 4 * s, 11.4 * s), new THREE.Vector3(x * 0.5, 2, Math.max(18, 11.4 * s + 4)), new THREE.Vector3(x, 1.4, Math.max(28, 11.4 * s + 10)), new THREE.Vector3(x, 1.4, 35)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.5, 6), std(c, { roughness: 0.5 })));
  }
  box(g, 8, 2.6, 5, std("#151618", { roughness: 0.6 }), 0, 1.3, 37.5, 0.4);
  shadowed(g);
  // A 360° servo spins: 90° means stop, 0° full speed one way, 180° the other.
  if (look?.continuous) {
    let rps = 0, raf = 0, last = 0;
    const spin = (t: number) => {
      const dt = last ? (t - last) / 1000 : 0;
      last = t;
      arm.rotation.y += rps * Math.PI * 2 * dt;
      raf = rps ? requestAnimationFrame(spin) : ((last = 0), 0);
    };
    return {
      group: g,
      setAngle(deg) {
        const k = (Math.max(0, Math.min(180, deg)) - 90) / 90;
        rps = Math.abs(k) < 0.04 ? 0 : (k * look.speed) / 60;
        if (rps && !raf) raf = requestAnimationFrame(spin);
      },
    };
  }
  // A real SG90 turns about 60° in 0.1 s: 10° a frame.
  const perFrame = 1 / (look?.speed ?? 0.1);
  let now = 90, target = 90, raf = 0;
  const step = () => {
    const d = target - now;
    now += Math.sign(d) * Math.min(Math.abs(d), perFrame);
    arm.rotation.y = ((now - 90) * Math.PI) / 180;
    raf = Math.abs(target - now) > 0.1 ? requestAnimationFrame(step) : 0;
  };
  arm.rotation.y = 0;
  return {
    group: g,
    setAngle(deg) {
      target = Math.max(0, Math.min(180, deg));
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}

// ─── Robot car parts: TT gear motor with its wheel, and the L298N driver ─────

/** A yellow TT gear motor with a 65 mm wheel on its shaft; the wheel turns with the volts across it. */
export function makeGear(): Motor {
  const g = new THREE.Group();
  const yellow = std("#F2C230", { roughness: 0.45 });
  // The gearbox lies along z, the shaft sticks out to +x, the wheel stands on the mat.
  box(g, 22, 19, 46, yellow, -6, 32.5, -6, 2);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 22, 22), std("#C7CDD3", { metalness: 0.8, roughness: 0.3 }));
  can.rotation.x = Math.PI / 2;
  can.position.set(-6, 32.5, 27);
  g.add(shadowed(can));
  box(g, 6, 4, 2, std("#E9E9E4"), -6, 32.5, 38.5); // the motor's end cap with its tabs
  const wheel = new THREE.Group();
  wheel.position.set(12, 32.5, -6);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(27.5, 5.2, 14, 40), std("#1A1B1E", { roughness: 0.9 }));
  tyre.rotation.y = Math.PI / 2;
  tyre.scale.set(1, 1, 2.3);
  wheel.add(tyre);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 7, 30), std("#F2C230", { roughness: 0.5 }));
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  // Spokes in a darker yellow so you can see it turn.
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3, 34), std("#C99A16", { roughness: 0.5 }));
    sp.rotation.x = (i * Math.PI) / 6;
    wheel.add(sp);
  }
  g.add(wheel);
  for (const [x, col] of [[-3, "#D62F3A"], [3, "#1B1C1F"]] as const) {
    const pts = [new THREE.Vector3(-6 + x, 32.5, 39.5), new THREE.Vector3(x, 22, 37), new THREE.Vector3(x, 4, 33), new THREE.Vector3(x, 1.2, 30)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.55, 6), std(col, { roughness: 0.45 })));
  }
  shadowed(g);
  let speed = 0, shown = 0, raf = 0, last = 0;
  const spin = (now: number) => {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    shown += (speed - shown) * Math.min(1, dt * 4);
    wheel.rotation.x -= shown * Math.PI * 2 * dt;
    if (Math.abs(speed) > 0.01 || Math.abs(shown) > 0.02) raf = requestAnimationFrame(spin);
    else (raf = 0), (last = 0);
  };
  return {
    group: g,
    setSpeed(rps) {
      speed = rps;
      if (Math.abs(rps) > 0.01 && !raf) raf = requestAnimationFrame(spin);
    },
  };
}

/** L298N dual H-bridge board: red PCB, black finned heatsink, blue screw terminals. */
export function makeDriver(): THREE.Group {
  const g = new THREE.Group();
  box(g, 43, 1.6, 43, std("#B3262E", { roughness: 0.5 }), 0, 4.8, 0, 0.6);
  for (const [x, z] of [[-18.5, -18.5], [18.5, -18.5], [-18.5, 18.5], [18.5, 18.5]]) cyl(g, 1.6, 4, std("#D9D9D2", { metalness: 0.6 }), x, 2, z, 12);
  // Heatsink at the back with its fins.
  const sink = std("#1D1F23", { roughness: 0.4, metalness: 0.5 });
  box(g, 24, 4, 16, sink, 0, 7.6, -13, 0.3);
  for (let i = 0; i < 7; i++) box(g, 1.3, 18, 16, sink, -10.5 + i * 3.5, 18, -13, 0.2);
  const blue = std("#2F78C4", { roughness: 0.45 }), screw = std("#C9CDD1", { metalness: 0.9, roughness: 0.25 });
  const block = (x: number, z: number, n: number, alongX: boolean) => {
    box(g, alongX ? n * 5 : 8, 9, alongX ? 8 : n * 5 * 2, blue, x, 10, z, 0.6);
    for (let i = 0; i < n; i++) {
      const sx = alongX ? x - ((n - 1) * 5) / 2 + i * 5 : x, sz = alongX ? z : z - ((n - 1) * 10) / 2 + i * 10;
      cyl(g, 1.6, 1, screw, sx, 15, sz, 12);
    }
  };
  block(-19, -4, 2, false); // OUT1 OUT2
  block(19, -4, 2, false); // OUT3 OUT4
  block(-7, 18, 3, true); // VS GND 5V
  // The logic header: six gold pins, and the two ENA/ENB jumpers (black caps).
  const gold = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.64, 7, 0.64), gold);
    pin.position.set(4.6 + i * 2.54, 8.5, 18);
    g.add(pin);
  }
  box(g, 15.6, 2.5, 2.5, std("#141619"), 10.95, 6.4, 18);
  const label = canvasTex(256, 64, (c) => {
    c.clearRect(0, 0, 256, 64);
    c.fillStyle = "#F4F0E8";
    c.font = `bold 34px ${FONT}`;
    c.fillText("L298N", 70, 44);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
  tag.rotation.x = -Math.PI / 2;
  tag.position.set(0, 5.65, 5);
  g.add(tag);
  return shadowed(g);
}

// ─── Drone motor test: ESC and the brushless motor on a thrust stand ─────────

/** A 30 A drone ESC in blue shrink wrap, with its wires. */
export function makeEsc(): THREE.Group {
  const g = new THREE.Group();
  box(g, 46, 7, 24, std("#2E6FD1", { roughness: 0.35, metalness: 0.05 }), 0, 3.5, 0, 2);
  const label = canvasTex(256, 128, (c) => {
    c.fillStyle = "#2E6FD1"; c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#FFFFFF"; c.font = `bold 46px ${FONT}`; c.fillText("30A ESC", 22, 62);
    c.font = `bold 26px ${FONT}`; c.fillText("BLHeli · 2-4S", 26, 104);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), new THREE.MeshBasicMaterial({ map: label }));
  tag.rotation.x = -Math.PI / 2;
  tag.position.set(0, 7.05, 0);
  g.add(tag);
  const wire = (pts: number[][], col: string, r = 0.9) => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 12, r, 8), std(col, { roughness: 0.45 })));
  for (const [z, col] of [[-6, "#1B1C1F"], [0, "#1B1C1F"], [6, "#1B1C1F"]] as const) wire([[-22, 3.5, z], [-28, 2.5, z], [-36, 1.2, z]], col);
  for (const [z, col] of [[-4, "#D62F3A"], [4, "#1B1C1F"]] as const) wire([[22, 3.5, z], [30, 2.5, z], [38, 1.2, z]], col, 1.2);
  for (const [x, col] of [[7.46, "#6B3E1F"], [10, "#D62F3A"], [12.54, "#F08A24"]] as const) wire([[x - 4, 6, 11], [x, 3, 20], [x, 1.2, 30]], col, 0.5);
  box(g, 8, 2.6, 3, std("#151618"), 10, 1.3, 30.5, 0.3);
  return shadowed(g);
}

export interface Stand {
  group: THREE.Group;
  /** Turns per minute (negative: the other way) and the scale's reading. */
  set(rpm: number, grams: number): void;
}

/** A 2207 brushless motor pointing up on a thrust stand, with a 5-inch prop and a digital scale. */
export function makeStand(): Stand {
  const g = new THREE.Group();
  const alu = std("#B9C0C7", { metalness: 0.85, roughness: 0.3 });
  // The scale: a black base with its small display in front.
  box(g, 96, 10, 70, std("#202227", { roughness: 0.6 }), 0, 5, -2, 2);
  const screen = canvasTex(256, 96, () => {});
  const ctx = (screen.image as HTMLCanvasElement).getContext("2d")!;
  const show = (grams: number, rpm: number) => {
    ctx.fillStyle = "#9FD8A4"; ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = "#14261A"; ctx.font = `bold 48px Consolas, monospace`;
    ctx.fillText(`${Math.round(grams)} g`.padStart(7), 6, 52);
    ctx.font = `bold 26px Consolas, monospace`;
    ctx.fillText(`${Math.round(Math.abs(rpm))} rpm`.padStart(11), 60, 86);
    screen.needsUpdate = true;
  };
  show(0, 0);
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(36, 13.5), new THREE.MeshBasicMaterial({ map: screen }));
  lcd.rotation.x = -Math.PI / 2;
  lcd.position.set(0, 10.05, 24);
  g.add(lcd);
  // The upright and the motor on top of it.
  box(g, 10, 70, 10, alu, 0, 45, -10, 1);
  box(g, 30, 4, 30, alu, 0, 82, -10, 1);
  const bell = new THREE.Group();
  bell.position.set(0, 84, -10);
  const stator = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 14, 30), std("#141518", { metalness: 0.6, roughness: 0.35 }));
  stator.position.y = 7;
  bell.add(stator);
  for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(3, 10, 1), std("#C94A2B"));
    slot.position.set(Math.cos((i * Math.PI) / 3) * 13.6, 7, Math.sin((i * Math.PI) / 3) * 13.6);
    slot.rotation.y = -(i * Math.PI) / 3;
    bell.add(slot);
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 10, 12), alu);
  shaft.position.y = 18;
  bell.add(shaft);
  // A three-blade 5-inch prop (127 mm), and the blur you see when it spins fast.
  const prop = new THREE.Group();
  prop.position.y = 19;
  const bladeMat = std("#2C9BE0", { roughness: 0.35, transparent: true, opacity: 0.95 });
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(60, 1.4, 11), bladeMat);
    blade.position.x = 32;
    blade.rotation.x = 0.25;
    const arm = new THREE.Group();
    arm.rotation.y = (i * 2 * Math.PI) / 3;
    arm.add(blade);
    prop.add(arm);
  }
  const blur = new THREE.Mesh(new THREE.CircleGeometry(63, 48), new THREE.MeshBasicMaterial({ color: "#2C9BE0", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  blur.rotation.x = -Math.PI / 2;
  blur.position.y = 19;
  bell.add(prop, blur);
  g.add(bell);
  // Its three wires down the upright to the front.
  for (const [x, col] of [[-5, "#1B1C1F"], [0, "#1B1C1F"], [5, "#1B1C1F"]] as const) {
    const pts = [new THREE.Vector3(x * 0.6, 84, -4), new THREE.Vector3(x, 60, 0), new THREE.Vector3(x, 12, 30), new THREE.Vector3(x, 1.2, 46)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.8, 8), std(col, { roughness: 0.45 })));
  }
  shadowed(g);
  let rpm = 0, raf = 0, last = 0, lastShow = 0, grams = 0;
  const spin = (now: number) => {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    // Drawn slower than real (no screen shows 15 000 rpm), the blur shows the rest.
    const shown = Math.sign(rpm) * Math.min(Math.abs(rpm) / 60, 6);
    prop.rotation.y -= shown * Math.PI * 2 * dt;
    const fast = Math.min(1, Math.abs(rpm) / 4000);
    bladeMat.opacity = 0.95 - 0.75 * fast;
    (blur.material as THREE.MeshBasicMaterial).opacity = 0.35 * fast;
    if (now - lastShow > 200) {
      show(grams, rpm);
      lastShow = now;
    }
    if (Math.abs(rpm) > 1) raf = requestAnimationFrame(spin);
    else {
      raf = 0;
      last = 0;
      bladeMat.opacity = 0.95;
      (blur.material as THREE.MeshBasicMaterial).opacity = 0;
      show(0, 0);
    }
  };
  return {
    group: g,
    set(r, gr) {
      rpm = r;
      grams = gr;
      if (Math.abs(r) > 1 && !raf) raf = requestAnimationFrame(spin);
    },
  };
}

// ─── Quadcopter: F450 frame kit, flight controller, receiver ─────────────────

export interface Quadframe {
  group: THREE.Group;
  /** Prop turns per second for the arms FR, FL, RL, RR (shown slowed down, with a blur). */
  setSpins(rps: [number, number, number, number]): void;
}

/** Where each arm's motor sits, front = +x: FR, FL, RL, RR. */
export const ARM_XZ: Record<"FR" | "FL" | "RL" | "RR", [number, number]> = { FR: [159, 159], FL: [159, -159], RL: [-159, -159], RR: [-159, 159] };
/** Which way each prop turns, seen from above (quad X): FR and RL anticlockwise, FL and RR clockwise. */
export const ARM_CW: Record<"FR" | "FL" | "RL" | "RR", boolean> = { FR: false, RL: false, FL: true, RR: true };

/** The F450: two plates, four arms (red at the front), legs, motors, ESCs and 10-inch props. */
export function makeF450(): Quadframe {
  const g = new THREE.Group();
  const plate = std("#E9E6DF", { roughness: 0.55 }), pcb = std("#2E7D4F", { roughness: 0.5 });
  box(g, 100, 2, 100, pcb, 0, 61, 0, 6); // lower plate: the power board
  box(g, 92, 2, 92, plate, 0, 95, 0, 6); // top plate
  // Gold battery pads at the back of the power board.
  for (const z of [-5, 5]) box(g, 8, 0.6, 5, std("#D9B84A", { metalness: 0.9, roughness: 0.3 }), -42, 62.3, z, 0.2);
  // Landing legs.
  for (const [x, z] of [[40, 40], [40, -40], [-40, -40], [-40, 40]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 60, 10), std("#1E1F22"));
    leg.position.set(x * 1.1, 30, z * 1.1);
    g.add(shadowed(leg));
    cyl(g, 5, 3, std("#1E1F22"), x * 1.1, 1.5, z * 1.1, 14);
  }
  const props: THREE.Group[] = [], blurs: THREE.Mesh[] = [];
  for (const arm of ["FR", "FL", "RL", "RR"] as const) {
    const [x, z] = ARM_XZ[arm];
    const front = x > 0;
    const len = Math.hypot(x, z);
    const a = new THREE.Mesh(new THREE.BoxGeometry(len - 30, 28, 22), std(front ? "#C8312F" : "#EEECE6", { roughness: 0.5 }));
    a.position.set(x / 2 + Math.sign(x) * 8, 78, z / 2 + Math.sign(z) * 8);
    a.rotation.y = -Math.atan2(z, x);
    g.add(shadowed(a));
    // The ESC taped under the arm.
    const esc = new THREE.Mesh(new THREE.BoxGeometry(38, 7, 18), std("#2E6FD1", { roughness: 0.35 }));
    esc.position.set(x * 0.55, 60, z * 0.55);
    esc.rotation.y = -Math.atan2(z, x);
    g.add(shadowed(esc));
    // Motor and prop.
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 22, 26), std("#2A2C31", { metalness: 0.6, roughness: 0.35 }));
    motor.position.set(x, 103, z);
    g.add(shadowed(motor));
    const prop = new THREE.Group();
    prop.position.set(x, 118, z);
    const propMat = std(front ? "#E8792A" : "#1E1F22", { roughness: 0.4, transparent: true, opacity: 0.95 });
    for (let i = 0; i < 2; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(124, 2, 16), propMat);
      blade.position.x = 62;
      blade.rotation.x = ARM_CW[arm] ? 0.22 : -0.22;
      const holder = new THREE.Group();
      holder.rotation.y = i * Math.PI;
      holder.add(blade);
      prop.add(holder);
    }
    const blur = new THREE.Mesh(new THREE.CircleGeometry(127, 48), new THREE.MeshBasicMaterial({ color: front ? "#E8792A" : "#2A2C31", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    blur.rotation.x = -Math.PI / 2;
    blur.position.set(x, 118, z);
    g.add(prop, blur);
    props.push(prop);
    blurs.push(blur);
  }
  // Signal leads up to the top plate, and the BEC lead.
  for (const arm of ["FR", "FL", "RL", "RR"] as const) {
    const [x, z] = ARM_XZ[arm];
    const pts = [new THREE.Vector3(x * 0.55, 63, z * 0.55), new THREE.Vector3(x * 0.4, 90, z * 0.4), new THREE.Vector3(Math.sign(x) * 40, 97, Math.sign(z) * 40)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.6, 6), std("#F08A24", { roughness: 0.45 })));
  }
  for (const [z, col] of [[-5, "#D62F3A"], [5, "#1B1C1F"]] as const) {
    const pts = [new THREE.Vector3(-42, 62.5, z), new THREE.Vector3(-58, 62, z), new THREE.Vector3(-72, 61, z)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 1.4, 8), std(col, { roughness: 0.45 })));
  }
  shadowed(g);
  let spins: number[] = [0, 0, 0, 0], raf = 0, last = 0;
  const loop = (now: number) => {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    props.forEach((p, i) => {
      const r = spins[i];
      const shown = Math.sign(r) * Math.min(Math.abs(r), 5);
      p.rotation.y += shown * Math.PI * 2 * dt;
      const fast = Math.min(1, Math.abs(r) / 40);
      (blurs[i].material as THREE.MeshBasicMaterial).opacity = 0.3 * fast;
      p.visible = fast < 0.95;
    });
    if (spins.some((r) => Math.abs(r) > 0.01)) raf = requestAnimationFrame(loop);
    else {
      raf = 0;
      last = 0;
      props.forEach((p, i) => ((p.visible = true), ((blurs[i].material as THREE.MeshBasicMaterial).opacity = 0)));
    }
  };
  return {
    group: g,
    setSpins(r) {
      spins = r;
      if (r.some((x) => Math.abs(x) > 0.01) && !raf) raf = requestAnimationFrame(loop);
    },
  };
}

/** A flight controller in its grey case, the arrow showing the front, pins along the back. */
export function makeFc(): THREE.Group {
  const g = new THREE.Group();
  box(g, 50, 13, 40, std("#D7DADF", { roughness: 0.5 }), 0, 6.5, 0, 3);
  const face = canvasTex(256, 200, (c) => {
    c.fillStyle = "#D7DADF"; c.fillRect(0, 0, 256, 200);
    c.fillStyle = "#2B2F35"; c.font = `bold 34px ${FONT}`; c.fillText("FLIGHT", 70, 70); c.fillText("CTRL", 86, 110);
    c.beginPath(); c.moveTo(220, 100); c.lineTo(180, 70); c.lineTo(180, 130); c.closePath(); c.fill(); // front arrow
    c.fillStyle = "#1F9D55"; c.beginPath(); c.arc(40, 160, 12, 0, Math.PI * 2); c.fill();
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(48, 38), new THREE.MeshBasicMaterial({ map: face }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 13.05;
  g.add(top);
  const gold = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (const z of [-12.7, -10.16, -7.62, -5.08, 2.54, 7.62, 10.16]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(6, 0.64, 0.64), gold);
    pin.position.set(-26, 9, z);
    g.add(pin);
  }
  // Four soft dampers under it.
  for (const [x, z] of [[18, 14], [18, -14], [-18, 14], [-18, -14]]) cyl(g, 3, 3, std("#F2C230", { roughness: 0.8 }), x, -1, z, 12);
  return shadowed(g);
}

/** A small radio receiver with its two antenna wires. */
export function makeRx(): THREE.Group {
  const g = new THREE.Group();
  box(g, 30, 9, 20, std("#202226", { roughness: 0.5 }), 0, 4.5, 0, 1.5);
  const label = canvasTex(256, 128, (c) => {
    c.fillStyle = "#202226"; c.fillRect(0, 0, 256, 128);
    c.fillStyle = "#F4F4F4"; c.font = `bold 44px ${FONT}`; c.fillText("RX 2.4G", 30, 78);
  });
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: label }));
  tag.rotation.x = -Math.PI / 2;
  tag.position.y = 9.05;
  g.add(tag);
  for (const z of [-6, 6]) {
    const pts = [new THREE.Vector3(14, 6, z), new THREE.Vector3(30, 14, z * 3), new THREE.Vector3(45, 18, z * 6)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.5, 6), std("#111")));
  }
  const gold = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (const z of [-2.54, 0, 2.54]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(5, 0.64, 0.64), gold);
    pin.position.set(-15, 5, z);
    g.add(pin);
  }
  return shadowed(g);
}

// ─── Sonar turret: an HC-SR04 on a bracket screwed to an SG90's arm ──────────

export function makeTurret(): Servo {
  const head = new THREE.Group();
  const acrylic = std("#1C1F24", { roughness: 0.35 });
  // L-bracket: a plate on the arm and a short back wall behind the sensor.
  box(head, 26, 1.6, 16, acrylic, 0, 1.6, -2, 0.4);
  box(head, 30, 10, 1.6, acrylic, 0, 7, 5.2, 0.4);
  for (const x of [-9, 9]) cyl(head, 0.9, 2.4, std("#BFC4C9", { metalness: 0.8 }), x, 2.8, 1, 10);
  // The sensor faces forward (−z) at 90°, standing on the plate.
  const sonar = makeSonar();
  sonar.rotation.y = Math.PI;
  sonar.position.set(0, 4.4, -2);
  head.add(sonar);
  const t = makeServo(head);
  // The sensor's lead runs down the servo's side to a 4-pin connector.
  for (const [x, col] of [[10.19, "#D62F3A"], [12.73, "#F2C230"], [15.27, "#2FA35C"], [17.81, "#1B1C1F"]] as const) {
    const pts = [new THREE.Vector3(5 + (x - 10) * 0.25, 30, 2), new THREE.Vector3(7 + (x - 10) * 0.3, 18, 6), new THREE.Vector3(x - 1, 4, 18), new THREE.Vector3(x, 1.4, 28), new THREE.Vector3(x, 1.4, 35)];
    t.group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.45, 6), std(col, { roughness: 0.5 })));
  }
  box(t.group, 11, 2.6, 5, std("#151618", { roughness: 0.6 }), 14, 1.3, 37.5, 0.4);
  shadowed(t.group);
  return t;
}

// ─── A cardboard box: something for the sensors to see ───────────────────────

export function makeBlock(): THREE.Group {
  const g = new THREE.Group();
  const card = std("#C49A6C", { roughness: 0.9 });
  box(g, 40, 40, 40, card, 0, 20, 0, 0.8);
  const tape = std("#D8C7A4", { roughness: 0.55 });
  box(g, 8, 0.4, 40.6, tape, 0, 40.1, 0, 0.1);
  box(g, 8, 6, 0.4, tape, 0, 37, 20.3, 0.1);
  box(g, 8, 6, 0.4, tape, 0, 37, -20.3, 0.1);
  return shadowed(g);
}

// ─── Small DC motor (130 size) with a fan, two leads ──────────────────────────

export interface Motor {
  group: THREE.Group;
  /** Turns per second of the fan (0 = still). */
  setSpeed(rps: number): void;
}

export function makeMotor(): Motor {
  const g = new THREE.Group();
  // A cradle holds the silver can on its side, shaft pointing back (−z).
  box(g, 22, 4, 26, std("#2B2F35", { roughness: 0.6 }), 0, 2, 0, 1);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 25, 32), std("#C9CED4", { metalness: 0.85, roughness: 0.28 }));
  can.rotation.x = Math.PI / 2;
  can.position.set(0, 13, 0);
  const capMat = std("#E8E1D4", { roughness: 0.6 });
  const back = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 2, 32), capMat);
  back.rotation.x = Math.PI / 2;
  back.position.set(0, 13, 13);
  g.add(can, back);
  for (const x of [-3, 3]) box(g, 1.6, 3, 0.4, std("#C8A443", { metalness: 0.9, roughness: 0.3 }), x, 13, 14.2);
  // Shaft and a three-blade fan that spins.
  cyl(g, 1, 6, std("#B8BEC4", { metalness: 0.9 }), 0, 13, -15.5, 10).rotation.x = Math.PI / 2;
  const fan = new THREE.Group();
  fan.position.set(0, 13, -18.5);
  const bladeMat = std("#E2464F", { roughness: 0.45, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(5.5, 13, 0.8), bladeMat);
    blade.position.y = 7.5;
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    blade.rotation.y = 0.45;
    arm.add(blade);
    fan.add(arm);
  }
  fan.add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 16).rotateX(Math.PI / 2), bladeMat));
  g.add(fan);
  // Leads from the tabs to the front.
  for (const [x, col] of [[-3, "#D62F3A"], [3, "#1B1C1F"]] as const) {
    const pts = [new THREE.Vector3(x, 13, 14.6), new THREE.Vector3(x, 11, 18), new THREE.Vector3(x, 2, 22), new THREE.Vector3(x, 1.2, 26)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.55, 6), std(col, { roughness: 0.45 })));
  }
  shadowed(g);
  let speed = 0, shown = 0, raf = 0, last = 0;
  const spin = (now: number) => {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    shown += (speed - shown) * Math.min(1, dt * 3); // spins up and down like a real motor
    fan.rotation.z -= shown * Math.PI * 2 * dt;
    if (speed > 0 || shown > 0.05) raf = requestAnimationFrame(spin);
    else (raf = 0), (last = 0);
  };
  return {
    group: g,
    setSpeed(rps) {
      speed = rps;
      if (rps > 0 && !raf) raf = requestAnimationFrame(spin);
    },
  };
}

// ─── HC-SR04 ultrasonic sensor: blue board standing up, two silver "eyes" ────

export function makeSonar(): THREE.Group {
  const g = new THREE.Group();
  const pinMat = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-3.81, -1.27, 1.27, 3.81]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.64, 9, 0.64), pinMat);
    pin.position.set(x, 2.5, 0);
    g.add(pin);
  }
  box(g, 10.2, 2.5, 2.5, std("#141619"), 0, 5.6, 0);
  // The board stands upright, facing +z (the eyes look toward you).
  const board = canvasTex(512, 256, (c) => {
    c.fillStyle = "#1D5FA8"; c.fillRect(0, 0, 512, 256);
    c.fillStyle = "#EAF2FF"; c.font = `bold 30px ${FONT}`; c.textAlign = "center";
    c.fillText("HC-SR04", 256, 140);
    c.font = `bold 20px ${FONT}`; c.fillText("Vcc   Trig   Echo   Gnd", 256, 236);
  });
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(45, 20, 1.6), [std("#1D5FA8"), std("#1D5FA8"), std("#1D5FA8"), std("#1D5FA8"), std("#ffffff", { map: board, roughness: 0.5 }), std("#1D5FA8")]);
  pcb.position.set(0, 17, -0.8);
  g.add(pcb);
  const can = std("#C9CED4", { metalness: 0.85, roughness: 0.3 });
  const mesh = std("#2B2E33", { roughness: 0.95 });
  for (const x of [-13, 13]) {
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 12, 32, 1, true), can);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(x, 18, 6);
    const net = new THREE.Mesh(new THREE.CircleGeometry(7.6, 32), mesh);
    net.position.set(x, 18, 11.9);
    g.add(eye, net);
  }
  box(g, 5, 4, 3, std("#C8CDD2", { metalness: 0.8 }), 0, 25, 0.8); // crystal
  return shadowed(g);
}

// ─── 16×2 character screen with an I2C backpack ───────────────────────────────

export interface Screen {
  group: THREE.Group;
  show(lines: [string, string], backlight: boolean): void;
}

export function makeScreen(): Screen {
  const g = new THREE.Group();
  // Green board 80 × 36 mm, black frame, the glass on top facing up.
  box(g, 80, 1.6, 36, std("#1F6B3A", { roughness: 0.55 }), 0, 9, 0, 0.5);
  for (const [x, z] of [[-37, -15.5], [37, -15.5], [-37, 15.5], [37, 15.5]]) cyl(g, 1.6, 1.8, std("#C8CDD2", { metalness: 0.8 }), x, 9, z, 14);
  box(g, 71, 7, 26, std("#121316", { roughness: 0.5 }), 2, 13.3, 0, 0.6);
  const W = 640, H = 160;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const glassMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.9 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(64.5, 16.1), glassMat);
  glass.rotation.x = -Math.PI / 2;
  glass.position.set(2, 16.82, 0);
  g.add(glass);
  // The backpack under the board, its four-pin header pointing left.
  box(g, 42, 1.6, 19, std("#1A1B1E"), -4, 5.5, 0, 0.3);
  box(g, 6, 9, 9, std("#2E68C9"), 10, 3.8, 3, 0.3); // contrast trimmer
  box(g, 2.5, 2.5, 10.2, std("#141619"), -42, 2.5, 0);
  for (const z of [-3.81, -1.27, 1.27, 3.81]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(6, 0.64, 0.64), std("#D9B84A", { metalness: 0.9, roughness: 0.3 }));
    pin.position.set(-44, 1.2, z);
    g.add(pin);
  }
  const draw = (lines: [string, string], light: boolean) => {
    const c = canvas.getContext("2d")!;
    c.fillStyle = light ? "#2456D6" : "#0D1A3D";
    c.fillRect(0, 0, W, H);
    // The 5×8-dot cells, faintly visible like on a real screen.
    const cw = W / 16, ch = H / 2;
    c.fillStyle = light ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.03)";
    for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) c.fillRect(i * cw + 3, r * ch + 8, cw - 6, ch - 16);
    c.fillStyle = light ? "#EAF2FF" : "#5A6A8F";
    c.font = `bold ${Math.round(ch * 0.62)}px Consolas, "Courier New", monospace`;
    c.textBaseline = "middle";
    c.textAlign = "center";
    for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) c.fillText(lines[r][i] ?? " ", i * cw + cw / 2, r * ch + ch / 2 + 2);
    glassMat.emissiveIntensity = light ? 0.9 : 0.15;
    tex.needsUpdate = true;
  };
  draw(["                ", "                "], false);
  shadowed(g);
  glass.castShadow = false;
  return { group: g, show: draw };
}

// ─── Active buzzer (12 mm, + and − legs three holes apart) ─────────────────────

export interface Buzzer {
  group: THREE.Group;
  setOn(on: boolean): void;
}

/** `piezo`: the passive kind (no oscillator inside — the code makes the note), with its green board showing underneath. */
export function makeBuzzer(piezo = false): Buzzer {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-3.81, 3.81]) cyl(g, 0.3, 4, leg, x, 2, 0, 8);
  const shell = std("#151618", { roughness: 0.55 });
  if (piezo) cyl(g, 5.6, 1.2, std("#1F7A3A", { roughness: 0.6 }), 0, 4.6, 0, 40);
  const body = cyl(g, 6, 8.5, shell, 0, 4 + 4.25 + (piezo ? 0.6 : 0), 0, 40);
  body.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.9, 0.25, 8, 40), std("#26282B", { roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 12.5, 0);
  g.add(ring);
  // Top: the sound hole and a white "+" printed by the + leg.
  const top = canvasTex(128, 128, (c) => {
    c.fillStyle = "#1C1D20"; c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#050506"; c.beginPath(); c.arc(64, 64, 11, 0, 7); c.fill();
    c.fillStyle = "#E8E8E8"; c.fillRect(18, 60, 18, 6); c.fillRect(24, 54, 6, 18);
  });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(5.95, 40), std("#ffffff", { map: top, roughness: 0.5 }));
  cap.rotation.x = -Math.PI / 2;
  cap.position.set(0, 12.51, 0);
  g.add(cap);
  // A sound ring that pulses while it buzzes.
  const waveMat = new THREE.MeshBasicMaterial({ color: "#FFD36B", transparent: true, opacity: 0, depthWrite: false });
  const wave = new THREE.Mesh(new THREE.RingGeometry(7, 7.8, 40), waveMat);
  wave.rotation.x = -Math.PI / 2;
  wave.position.set(0, 12.6, 0);
  wave.raycast = () => {};
  g.add(wave);
  shadowed(g);
  let on = false;
  const tick = () => {
    if (!on) return;
    const k = (performance.now() / 500) % 1;
    wave.scale.setScalar(1 + k * 0.9);
    waveMat.opacity = 0.7 * (1 - k);
    requestAnimationFrame(tick);
  };
  return {
    group: g,
    setOn(v) {
      if (v === on) return;
      on = v;
      waveMat.opacity = 0;
      if (on) requestAnimationFrame(tick);
    },
  };
}

// ─── Potentiometer (10 kΩ, three legs in a row, a knob on top) ────────────────

export interface Pot {
  group: THREE.Group;
  setValue(v: number): void;
}

export function makePot(): Pot {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  for (const x of [-2.54, 0, 2.54]) box(g, 0.8, 4, 0.4, leg, x, 2, 0);
  // Blue body with a metal shaft and a ribbed black knob.
  box(g, 9.6, 5, 9.6, std("#2457B5", { roughness: 0.45 }), 0, 6.5, 2.5, 0.6);
  cyl(g, 3.2, 1.2, std("#C8CDD2", { metalness: 0.9, roughness: 0.3 }), 0, 9.6, 2.5, 28);
  const knob = new THREE.Group();
  knob.position.set(0, 10.2, 2.5);
  const ribs = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 6, 18), std("#1B1C1F", { roughness: 0.6, flatShading: true }));
  ribs.position.y = 3;
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 2.6), std("#F4F4F4", { roughness: 0.4 }));
  mark.position.set(0, 6.05, -1.6);
  knob.add(ribs, mark);
  g.add(knob);
  shadowed(g);
  return {
    group: g,
    // 0 → turned fully left (−135°), 1 → fully right (+135°).
    setValue(v) {
      knob.rotation.y = -(v - 0.5) * (Math.PI * 1.5);
    },
  };
}

// ─── The Hand tool: a hand, and a flashlight ───────────────────────────────────

/** A friendly flat hand, palm down, fingers pointing away (−z). About 18 cm long. */
export function makeHand(): THREE.Group {
  const g = new THREE.Group();
  const skin = std("#E3AF8C", { roughness: 0.7 });
  const palm = new THREE.Mesh(new RoundedBoxGeometry(80, 18, 86, 4, 8), skin);
  palm.position.set(0, 0, 20);
  g.add(palm);
  const finger = (x: number, len: number, z0: number) => {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(8.2, len, 6, 14), skin);
    f.rotation.x = Math.PI / 2;
    f.position.set(x, 0, z0 - len / 2 - 8);
    g.add(f);
  };
  finger(-28.5, 44, -18);
  finger(-9.5, 54, -20);
  finger(9.5, 50, -20);
  finger(28.5, 38, -16);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(9, 38, 6, 14), skin);
  thumb.rotation.set(Math.PI / 2, 0, -0.75);
  thumb.position.set(-52, 0, 30);
  g.add(thumb);
  g.traverse((o) => {
    o.castShadow = true;
    o.raycast = () => {};
  });
  return g;
}

export interface Flashlight {
  group: THREE.Group;
}

/** A flashlight pointing straight down, with a visible beam. */
export function makeFlashlight(): Flashlight {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 70, 24), std("#2A2D31", { roughness: 0.4, metalness: 0.3 }));
  body.position.y = 40;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(14, 10, 18, 24), std("#3A3E44", { roughness: 0.35, metalness: 0.5 }));
  head.position.y = 2;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(12.5, 24), new THREE.MeshBasicMaterial({ color: "#FFF6CC" }));
  lens.rotation.x = Math.PI / 2;
  lens.position.y = -7.1;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(48, 140, 32, 1, true), new THREE.MeshBasicMaterial({ color: "#FFF1A8", transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = -77;
  const spot = new THREE.SpotLight("#FFF4CF", 60000, 400, 0.45, 0.5, 2);
  spot.position.y = -6;
  spot.target.position.set(0, -200, 0);
  g.add(body, head, lens, beam, spot, spot.target);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o !== beam && o !== lens) o.castShadow = true;
    o.raycast = () => {};
  });
  return { group: g };
}

// ─── Resistor (bands for 220 Ω: red red brown, gold) ───────────────────────────

/** Colour bands of a resistor value: digit, digit, multiplier, gold (5 %). */
export function resistorBands(ohms: number): string[] {
  const COL = ["#1A1A1A", "#6B3E1E", "#D12F2F", "#E8731A", "#F2C230", "#2E9E4A", "#2F6FD1", "#7B3FB3", "#8A8F96", "#F4F4F4"];
  const e = Math.max(0, Math.floor(Math.log10(Math.max(ohms, 10))) - 1);
  const two = Math.round(ohms / 10 ** e);
  return [COL[Math.floor(two / 10) % 10], COL[two % 10], COL[Math.min(e, 9)], "#C9A227"];
}

export function makeResistor(a: THREE.Vector3, b: THREE.Vector3, ohms = 220): THREE.Group {
  const g = new THREE.Group();
  const leg = std("#B8BEC4", { metalness: 0.9, roughness: 0.3 });
  const y = a.y;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = y + 3.2;
  const curve = new THREE.CatmullRomCurve3([a.clone(), a.clone().setY(y + 3.2), mid, b.clone().setY(y + 3.2), b.clone()], false, "catmullrom", 0.05);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.28, 8), leg));
  const dir = b.clone().sub(a);
  dir.y = 0;
  const bands = resistorBands(ohms);
  // The capsule's texture runs along its length (top of the canvas = one end),
  // so the bands are rows: digit, digit, multiplier, then a gap and gold.
  const bodyTex = canvasTex(64, 256, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#D2B98C"); gr.addColorStop(0.5, "#DCC69C"); gr.addColorStop(1, "#D2B98C");
    c.fillStyle = gr; c.fillRect(0, 0, 64, 256);
    [0.16, 0.32, 0.48, 0.8].forEach((f, i) => { c.fillStyle = bands[i]; c.fillRect(0, f * 256 - 13, 64, 26); });
  });
  // A carbon-film body: a banded cylinder between two rounded, slightly fatter ends.
  const body = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 4.4, 24, 1, true), std("#ffffff", { map: bodyTex, roughness: 0.55 }));
  body.add(tube);
  const endMat = std("#D2B98C", { roughness: 0.55 });
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.SphereGeometry(1.32, 24, 12), endMat);
    end.scale.set(1, 1.05, 1);
    end.position.y = s * 2.35;
    body.add(end);
  }
  body.position.copy(mid);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.add(body);
  shadowed(g);
  g.add(grabZone(curve, 2.4));
  return g;
}

// ─── Jumper wire ────────────────────────────────────────────────────────────────

export function makeWire(points: THREE.Vector3[], color: string): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.75, 12), std(color, { roughness: 0.35 })));
  const tip = std("#2a2d31");
  for (const p of [points[0], points[points.length - 1]]) cyl(g, 0.85, 2.2, tip, p.x, p.y + 0.6, p.z, 12);
  shadowed(g);
  g.add(grabZone(curve, 2.6));
  return g;
}

/** An invisible fat tube round a wire or a resistor, so it's easy to click (and to tap). */
const GRAB = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
export function grabZone(curve: THREE.Curve<THREE.Vector3>, r: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, r, 6), GRAB);
  m.castShadow = m.receiveShadow = false;
  m.userData.grab = true;
  return m;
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

// ─── Kit modules (modules.ts): one board builder for all of them ──────────────

export interface ModulePart {
  group: THREE.Group;
  /** Board light (sensor detects / output on), and each output's level 0–1. */
  set(active: boolean, levels: number[]): void;
  /** Animations (a colour-changing LED, a shaking motor); t in ms. */
  tick?(t: number): void;
}

/** A 5 mm LED dome standing on the board, with a glow; returns its brightness setter. */
function domeLed(g: THREE.Group, color: string, x: number, y: number, z: number, r = 2.5): (k: number, c?: string) => void {
  const body = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.85, roughness: 0.1, clearcoat: 1, emissive: color, emissiveIntensity: 0 });
  cyl(g, r, r * 1.6, body, x, y + r * 0.8, z, 24);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), body);
  dome.position.set(x, y + r * 1.6, z);
  g.add(dome);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.set(x, y + r * 1.6, z);
  glow.scale.setScalar(r * 7);
  glow.visible = false;
  glow.raycast = () => {};
  g.add(glow);
  return (k, c) => {
    if (c) {
      body.color.set(c);
      body.emissive.set(c);
      (glow.material as THREE.SpriteMaterial).color.set(c);
    }
    body.emissiveIntensity = k * 2.4;
    glow.visible = k > 0.05;
    (glow.material as THREE.SpriteMaterial).opacity = Math.min(1, k);
  };
}

/**
 * The segments of one 7-segment digit, lying flat at (x, y, z), `h` mm tall.
 * Returns their materials in bit order: A B C D E F G, then the dot.
 */
function digitSegments(g: THREE.Group, x: number, y: number, z: number, h: number, dot = true): THREE.MeshStandardMaterial[] {
  // A digit is about 0.6 as wide as it is tall, like on a real display.
  const k = h / 13, kx = k * 0.72;
  // [x, z, width, depth] for A–G and DP, digit centred, z grows downwards.
  const shapes: [number, number, number, number][] = [
    [0.4, -6.4, 5.2, 1.1], [3.6, -3.2, 1.1, 5.4], [3.2, 3.2, 1.1, 5.4], [-0.4, 6.4, 5.2, 1.1],
    [-3.6, 3.2, 1.1, 5.4], [-3.2, -3.2, 1.1, 5.4], [0, 0, 5.2, 1.1], [5.2, 6.6, 1.2, 1.2],
  ];
  const mats: THREE.MeshStandardMaterial[] = [];
  shapes.forEach(([sx, sz, w, d], i) => {
    if (i === 7 && !dot) return;
    const m = std(SEG_OFF, { emissive: SEG_GLOW, emissiveIntensity: 0, roughness: 0.4 });
    const seg = new THREE.Mesh(new THREE.BoxGeometry(w * kx, 0.15, d * k), m);
    seg.position.set(x + sx * kx, y, z + sz * k);
    seg.rotation.y = 0.08;
    g.add(seg);
    mats.push(m);
  });
  return mats;
}

// A segment's colours: off it is a dark red you can just see; on, a saturated red.
const SEG_OFF = "#2B1416", SEG_ON = "#FF1F2E", SEG_GLOW = "#FF1426";

/** Light a segment: 0 off, 1 full. */
function glowSeg(m: THREE.MeshStandardMaterial, k: number) {
  m.emissiveIntensity = Math.min(1.6, k) * 1.1;
  m.color.set(k > 0.05 ? SEG_ON : SEG_OFF);
}

/** A chip or display with two rows of legs across the breadboard's middle gap. */
function makeDipPart(def: { look: string; w: number; d: number; pins: string[]; marking?: string }): ModulePart {
  const g = new THREE.Group();
  const n = def.pins.length, half = n / 2;
  const legMat = std("#C8CDD2", { metalness: 0.9, roughness: 0.3 });
  for (let i = 0; i < n; i++) {
    const x = i < half ? (i - (half - 1) / 2) * 2.54 : ((half - 1) / 2 - (i - half)) * 2.54;
    const z = i < half ? 3.2 : -3.2;
    box(g, 0.5, 2.6, 0.3, legMat, x, 1.3, z);
    box(g, 0.9, 0.3, 1.6, legMat, x, 2.6, z * 0.82);
  }
  if (def.look === "seg7") {
    // A 1-digit display: black case, grey face, eight red segments that glow.
    box(g, def.w, 7, def.d, std("#1A1B1E", { roughness: 0.6 }), 0, 6, 0, 0.3);
    box(g, def.w - 1, 0.2, def.d - 1, std("#3A3D42", { roughness: 0.8 }), 0, 9.55, 0);
    const segs: Record<string, [number, number, number, number]> = {
      A: [0.4, -6.4, 5.2, 1.1], G: [0, 0, 5.2, 1.1], D: [-0.4, 6.4, 5.2, 1.1],
      F: [-3.2, -3.2, 1.1, 5.4], B: [3.6, -3.2, 1.1, 5.4], E: [-3.6, 3.2, 1.1, 5.4], C: [3.2, 3.2, 1.1, 5.4],
      DP: [5.2, 6.6, 1.2, 1.2],
    };
    void segs;
    // levels come in the order A G D F B E C DP; the segments are in bit order A B C D E F G DP.
    const mats = digitSegments(g, -0.6, 9.72, 0, 15.5, true);
    const order = [0, 6, 3, 5, 1, 4, 2, 7];
    shadowed(g);
    return { group: g, set: (_a, levels) => order.forEach((bit, i) => glowSeg(mats[bit], levels[i] ?? 0)) };
  }
  // A DIP chip: black body, the notch at pin 1's end, the part number printed on top.
  const body = box(g, def.w, 3.4, 6.2, std("#16181B", { roughness: 0.45 }), 0, 4.3, 0, 0.3);
  body.castShadow = true;
  const notch = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 16, 1, false, 0, Math.PI), std("#2A2D31"));
  notch.position.set(-def.w / 2 + 0.01, 6.02, 0);
  notch.rotation.y = -Math.PI / 2;
  g.add(notch);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), std("#2A2D31"));
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(-def.w / 2 + 1.6, 6.02, 1.8);
  g.add(dot);
  if (def.marking) silk(g, def.marking, Math.min(def.w - 3, 14), 6.03, -0.2, "#C8CDD2");
  shadowed(g);
  return { group: g, set: () => {} };
}

export function makeModule(def: { look: string; pcb: string; w: number; d: number; pins: string[]; terms?: Record<string, [number, number]>; dip?: boolean; marking?: string; chips?: number; headerX?: number; wired?: boolean; board?: { el: BoardEl; label: string } }): ModulePart {
  if (def.dip) return makeDipPart(def);
  const g = new THREE.Group();
  const n = def.pins.length;
  const hx = def.headerX ?? 0;
  const xs = def.pins.map((_, i) => hx + (i - (n - 1) / 2) * 2.54);
  headerPins(g, xs);
  if (hx) g.children[g.children.length - 1].position.x = hx; // the header's black plastic strip
  if (def.wired) {
    // Not for the breadboard: the pins point up from the board for jumper wires,
    // and the board stands on short feet.
    const header = g.children.slice(-(xs.length + 1));
    for (const o of header) o.position.y += 8.4;
    for (const [fx, fz] of [[-def.w / 2 + 3, 1], [def.w / 2 - 3, 1], [-def.w / 2 + 3, def.d - 5], [def.w / 2 - 3, def.d - 5]]) cyl(g, 1.2, 5.7, std("#C8CDD2", { metalness: 0.8 }), fx, 2.85, fz, 10);
  }
  const { w, d } = def;
  const zc = d / 2 - 2;
  box(g, w, 1.6, d, std(def.pcb, { roughness: 0.5 }), 0, 6.5, zc, 0.4);
  // Pin names printed on the board, at the header.
  const t = canvasTex(256, 64, (c) => {
    c.clearRect(0, 0, 256, 64);
    c.fillStyle = "#EAF2FF";
    c.font = `bold ${n > 4 ? 20 : 26}px ${FONT}`;
    c.textAlign = "center";
    const span = 256 / Math.max(n, 3);
    def.pins.forEach((p, i) => c.fillText(p, 128 + (i - (n - 1) / 2) * span * (n > 3 ? 1 : 0.8), 44));
  });
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(9, n * 2.9), Math.max(9, n * 2.9) / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  lab.rotation.x = -Math.PI / 2;
  lab.position.set(hx, 7.32, 2);
  lab.raycast = () => {};
  g.add(lab);
  const top = 7.3;
  const zt = Math.min(d - 6, Math.max(9, d * 0.6));
  // The small red board light (power / detect).
  const statusMat = std("#FF3B30", { emissive: "#FF3B30", emissiveIntensity: 0 });
  box(g, 1.6, 0.8, 0.9, statusMat, w / 2 - 2.2, top + 0.4, 4.5);
  const metal = std("#C8CDD2", { metalness: 0.85, roughness: 0.3 });
  const black = std("#16181B", { roughness: 0.5 });
  const trimmer = () => {
    box(g, 6, 5, 6, std("#2E68C9"), -w / 2 + 4.5, top + 2.5, 8);
    cyl(g, 1.3, 1, std("#E8E8E8"), -w / 2 + 4.5, top + 5.4, 8, 12);
  };
  const lm393 = () => box(g, 4, 1.4, 5, black, w / 2 - 4, top + 0.7, 10);
  let set: ModulePart["set"] = (active) => { statusMat.emissiveIntensity = active ? 2.2 : 0; };
  let tick: ModulePart["tick"];
  switch (def.look) {
    case "tilt": {
      // SW-520D: a metal can lying across the board.
      const can = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 10, 20), metal);
      can.rotation.z = Math.PI / 2;
      can.position.set(0, top + 2.4, zt);
      g.add(shadowed(can));
      break;
    }
    case "reed": {
      const glass = new THREE.MeshPhysicalMaterial({ color: "#D8F0E8", transparent: true, opacity: 0.45, roughness: 0.05, transmission: 0.6 });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 14, 16), glass);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(0, top + 1.6, zt);
      g.add(tube);
      box(g, 12, 0.3, 0.5, std("#C9A45E", { metalness: 0.8 }), 0, top + 1.6, zt);
      break;
    }
    case "hall": {
      box(g, 4, 3, 1.6, black, 0, top + 4, zt, 0.2);
      for (const x of [-1.27, 0, 1.27]) box(g, 0.4, 3, 0.4, metal, x, top + 1.5, zt);
      break;
    }
    case "touch": {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 0.4, 32), std("#E8D9A8", { metalness: 0.6, roughness: 0.3 }));
      pad.position.set(0, top + 0.2, zt);
      g.add(pad);
      break;
    }
    case "knock": {
      cyl(g, 3, 6, std("#2B2E33"), 0, top + 3, zt, 20);
      const spring = new THREE.Mesh(new THREE.TorusKnotGeometry(1.2, 0.25, 40, 6, 1, 8), metal);
      spring.position.set(0, top + 8, zt);
      g.add(spring);
      break;
    }
    case "shake": {
      cyl(g, 2.4, 9, std("#2E68C9"), 0, top + 2.4, zt + 4, 16).rotation.z = Math.PI / 2;
      trimmer();
      lm393();
      break;
    }
    case "ir":
    case "line": {
      // An IR LED (clear) and a receiver (black), side by side at the far end.
      const clear = new THREE.MeshPhysicalMaterial({ color: "#E8F2FF", transparent: true, opacity: 0.8, roughness: 0.1 });
      const far = d - 5;
      if (def.look === "ir") {
        for (const [x, m] of [[-2.8, clear], [2.8, black]] as const) {
          const led = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 6, 20), m);
          led.rotation.x = Math.PI / 2;
          led.position.set(x, top + 2.6, far + 3);
          g.add(shadowed(led));
        }
        trimmer();
      } else {
        // TCRT5000: a black block with both eyes, looking down from under the board.
        box(g, 10, 6, 6, black, 0, 3.5, far);
      }
      lm393();
      break;
    }
    case "flame": {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 6, 20), std("#0B0C0F", { roughness: 0.15 }));
      led.rotation.x = Math.PI / 2;
      led.position.set(0, top + 2.6, d - 2);
      g.add(shadowed(led));
      trimmer();
      lm393();
      break;
    }
    case "thermistor": {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 10), black);
      bead.position.set(0, top + 6, zt);
      g.add(bead);
      for (const x of [-0.8, 0.8]) cyl(g, 0.2, 5, metal, x, top + 2.6, zt, 6);
      break;
    }
    case "water":
    case "soil":
    case "rain": {
      // Copper lines on a board that goes into the water / soil / rain.
      const lines = canvasTex(128, 256, (c) => {
        c.fillStyle = def.pcb;
        c.fillRect(0, 0, 128, 256);
        c.fillStyle = "#D8A24A";
        if (def.look === "water") for (let i = 0; i < 10; i++) c.fillRect(14 + i * 10.5, 30, 6, 220);
        else if (def.look === "soil") { c.fillRect(10, 40, 40, 216); c.fillRect(78, 40, 40, 216); }
        else for (let i = 0; i < 9; i++) c.fillRect(10, 14 + i * 26, 108, 10);
      });
      const zf = def.look === "rain" ? zc : zc + 6;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, def.look === "rain" ? d - 4 : d - 14), new THREE.MeshStandardMaterial({ map: lines, roughness: 0.4, metalness: 0.3 }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(0, top + 0.03, zf);
      plane.raycast = () => {};
      g.add(plane);
      if (def.look !== "water") lm393();
      break;
    }
    case "gas": {
      // MQ sensor: a metal-mesh cap on a bakelite base.
      cyl(g, 9, 4, std("#C9A45E", { roughness: 0.5 }), 0, top + 2, zt, 28);
      const mesh = cyl(g, 7.5, 8, std("#9DA3AA", { metalness: 0.7, roughness: 0.6, wireframe: false }), 0, top + 8, zt, 28);
      mesh.castShadow = true;
      trimmer();
      lm393();
      break;
    }
    case "ldr": {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.6, 24), std("#C9A45E"));
      disc.position.set(0, top + 4.6, zt);
      g.add(disc);
      for (const x of [-1.2, 1.2]) cyl(g, 0.25, 4, metal, x, top + 2, zt, 8);
      break;
    }
    case "fsr": {
      // A round pad on a thin tail; no header board (its two legs are the pins).
      g.clear();
      for (const x of xs) cyl(g, 0.3, 8, metal, x, 4, 0, 8);
      box(g, 6, 0.4, d - 12, std("#2B2E33"), 0, 8.2, d / 2 - 6);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.6, 32), std("#2B2E33", { roughness: 0.4 }));
      pad.position.set(0, 8.3, d - 10);
      g.add(shadowed(pad));
      const ring = new THREE.Mesh(new THREE.RingGeometry(3, 7.5, 32), std("#8A8F96", { metalness: 0.6 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 8.62, d - 10);
      g.add(ring);
      set = () => {};
      break;
    }
    case "joystick": {
      box(g, 18, 9, 18, std("#3A3D42", { metalness: 0.3 }), 0, top + 4.5, zt, 1);
      const stick = cyl(g, 1.2, 7, metal, 0, top + 12, zt, 12);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std("#16181B", { roughness: 0.7 }));
      cap.position.set(0, top + 15, zt);
      g.add(shadowed(cap));
      set = (active, levels) => {
        statusMat.emissiveIntensity = 1.6;
        const [x, y] = [levels[0] ?? 0.5, levels[1] ?? 0.5];
        const tx = (x - 0.5) * 6, tz = (0.5 - y) * 6;
        cap.position.set(tx, top + 15 - (active ? 1.2 : 0), zt + tz);
        stick.position.set(tx / 2, top + 12 - (active ? 1.2 : 0), zt + tz / 2);
      };
      break;
    }
    case "relay": {
      // The blue relay box, and the green screw block (NC, COM, NO) at the far end.
      box(g, 15, 15, 19, std("#2A6FD6", { roughness: 0.35 }), 0, top + 7.5, 20, 0.6);
      silk(g, "SRD-05VDC", 12, top + 15.05, 20, "#FFFFFF");
      const terminal = std("#2E9E4E", { roughness: 0.5 });
      box(g, 20, 10, 8, terminal, 0, top + 5, 44);
      for (const [x, z] of Object.values(def.terms ?? {})) cyl(g, 1.6, 0.8, metal, x, top + 10.4, z, 16);
      const ledOn = domeLed(g, "#FF3B30", w / 2 - 3.5, top, 8, 1.2);
      set = (active) => {
        statusMat.emissiveIntensity = 2.2;
        ledOn(active ? 1 : 0);
      };
      break;
    }
    case "laser": {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 10, 20), std("#C9A45E", { metalness: 0.85, roughness: 0.25 }));
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, top + 3.2, d - 4);
      g.add(shadowed(tube));
      const beamMat = new THREE.MeshBasicMaterial({ color: "#FF2A2A", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 300, 8), beamMat);
      beam.rotation.x = Math.PI / 2;
      beam.position.set(0, top + 3.2, d + 1 + 150);
      beam.visible = false;
      beam.raycast = () => {};
      g.add(beam);
      const dot = domeLed(g, "#FF2A2A", 0, top + 0.5, d + 0.6, 1.4);
      set = (_a, levels) => {
        const k = levels[0] ?? 0;
        beam.visible = k > 0.5;
        dot(k > 0.5 ? 1.4 : 0);
      };
      break;
    }
    case "led2":
    case "led7":
    case "traffic": {
      if (def.look === "traffic") {
        box(g, 9, 0.4, 26, std("#101214"), 0, top + 0.2, zt + 2);
        const lamps = ["#FF3B4E", "#FFC21A", "#22D36F"].map((c, i) => domeLed(g, c, 0, top + 0.4, 10 + i * 8, 2.5));
        set = (_a, levels) => lamps.forEach((l, i) => l(levels[i] ?? 0));
      } else {
        const lamp = domeLed(g, def.look === "led2" ? "#FFFFFF" : "#F4F4F4", 0, top, zt, 2.5);
        if (def.look === "led2") {
          set = (_a, levels) => {
            const [r, gr] = [levels[0] ?? 0, levels[1] ?? 0];
            const c = new THREE.Color(r, gr * 0.85, 0.1 * Math.min(r, gr));
            lamp(Math.max(r, gr), r || gr ? `#${c.getHexString()}` : "#EDEDED");
          };
        } else {
          let on = 0;
          set = (_a, levels) => { on = levels[0] ?? 0; if (on < 0.5) lamp(0, "#F4F4F4"); };
          const rainbow = ["#FF3B4E", "#FF8A1A", "#FFE21A", "#22D36F", "#1AC8FF", "#3A5BFF", "#C03AFF"];
          tick = (tm) => { if (on > 0.5) lamp(1, rainbow[Math.floor(tm / 400) % rainbow.length]); };
        }
      }
      break;
    }
    case "buzzer": {
      cyl(g, 6, 8, black, 0, top + 4, zt, 28);
      cyl(g, 1, 0.2, std("#3A3D42"), 0, top + 8.1, zt, 12);
      set = (active) => { statusMat.emissiveIntensity = active ? 2.2 : 0; };
      break;
    }
    case "tm1637": {
      // The display: a black face with four digits and the clock colon between the 2nd and 3rd.
      box(g, 32, 6, 16, std("#141518", { roughness: 0.55 }), 2, top + 3, zc + 1, 0.4);
      const ys = top + 6.08;
      const digits = [-10.5, -3.8, 5.8, 12.5].map((x) => digitSegments(g, x + 2, ys, zc + 1, 11, false));
      const colon = [-2.2, 2.2].map((dz) => {
        const m = std(SEG_OFF, { emissive: SEG_GLOW, emissiveIntensity: 0 });
        const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 1.1), m);
        c.position.set(3, ys, zc + 1 + dz);
        g.add(c);
        return m;
      });
      // levels: [brightness 0–1 (0 = off), then each digit's segment bits].
      set = (_a, levels) => {
        statusMat.emissiveIntensity = 0;
        const k = levels[0] ?? 0;
        digits.forEach((mats, i) => mats.forEach((m, b) => glowSeg(m, ((levels[i + 1] ?? 0) >> b) & 1 ? k : 0)));
        // The colon is the 2nd digit's dot bit.
        colon.forEach((m) => glowSeg(m, ((levels[2] ?? 0) >> 7) & 1 ? k : 0));
      };
      break;
    }
    case "matrix": {
      // One 32 × 32 mm block of 8 × 8 red dots per chip; chip 0 is the one by the pins (right).
      const nChips = def.chips ?? 1;
      const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 14), new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: "#ffffff", emissiveIntensity: 0 }), nChips * 64);
      const cz = def.d - 18;
      const m4 = new THREE.Matrix4();
      for (let c = 0; c < nChips; c++) {
        const bx = (nChips - 1 - c - (nChips - 1) / 2) * 32;
        box(g, 31.6, 6.5, 31.6, std("#141518", { roughness: 0.6 }), bx, top + 3.25, cz, 0.3);
        for (let r = 0; r < 8; r++)
          for (let col = 0; col < 8; col++) {
            m4.makeTranslation(bx - 14 + col * 4, top + 6.62, cz - 14 + r * 4);
            dots.setMatrixAt(c * 64 + r * 8 + col, m4);
          }
      }
      const off = new THREE.Color("#3A1A1C"), on = new THREE.Color("#FF2233");
      const paint = (levels: number[]) => {
        // levels: [on/intensity for each chip…, then 8 row bytes per chip].
        for (let c = 0; c < nChips; c++) {
          const k = levels[c] ?? 0;
          for (let r = 0; r < 8; r++) {
            const row = levels[nChips + c * 8 + r] ?? 0;
            for (let col = 0; col < 8; col++) {
              const lit = k > 0 && (row >> (7 - col)) & 1;
              dots.setColorAt(c * 64 + r * 8 + col, lit ? on.clone().multiplyScalar(0.55 + 0.45 * k) : off);
            }
          }
        }
        dots.instanceColor!.needsUpdate = true;
      };
      // The glow: a lit dot's colour is bright and unshaded (emissive follows the instance colour).
      (dots.material as THREE.MeshStandardMaterial).onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance = max(vec3(0.0), (vColor.rgb - vec3(0.25)) * 1.6);");
      };
      paint([]);
      g.add(dots);
      set = (_a, levels) => { statusMat.emissiveIntensity = 0; paint(levels); };
      break;
    }
    case "keypad": {
      // A membrane keypad: the 8-pin connector, a flat ribbon, the pad with 16 keys.
      g.clear();
      const pinMat = std("#D9B84A", { metalness: 0.9, roughness: 0.3 });
      box(g, 21, 5, 4, std("#141619"), 0, 8.5, 0, 0.3);
      for (const x of xs) box(g, 0.64, 4, 0.64, pinMat, x, 12, 0);
      box(g, 20, 0.3, 26, std("#C9A86A", { roughness: 0.5 }), 0, 0.2, 14);
      box(g, def.w, 1.2, 80, std("#1A1C20", { roughness: 0.7 }), 0, 0.6, 64, 0.8);
      const keys: THREE.Mesh[] = [];
      KEYPAD_LABELS.forEach((row, r) => [...row].forEach((ch, c) => {
        const letter = /[A-D]/.test(ch), sym = ch === "*" || ch === "#";
        const bg = letter ? "#D33A3A" : sym ? "#2E68C9" : "#F2F2EE", fg = letter || sym ? "#FFFFFF" : "#1A1C20";
        const tex = canvasTex(64, 64, (cx) => {
          cx.fillStyle = bg;
          cx.fillRect(0, 0, 64, 64);
          cx.fillStyle = fg;
          cx.font = `bold 40px ${FONT}`;
          cx.textAlign = "center";
          cx.textBaseline = "middle";
          cx.fillText(ch, 32, 35);
        });
        const k = new THREE.Mesh(new RoundedBoxGeometry(13, 1.2, 14, 2, 0.8), [std(bg), std(bg), std("#ffffff", { map: tex, roughness: 0.5 }), std(bg), std(bg), std(bg)]);
        k.position.set(KEYPAD_X[c], 1.8, KEYPAD_Z[r]);
        g.add(k);
        keys.push(k);
      }));
      // A pressed key sinks and glows pink, so you can see what the code is reading.
      set = (_a, levels) => keys.forEach((k, i) => {
        k.position.y = levels[i] ? 1.0 : 1.8;
        k.scale.set(levels[i] ? 0.92 : 1, 1, levels[i] ? 0.92 : 1);
        for (const m of k.material as THREE.MeshStandardMaterial[]) m.emissive.set(levels[i] ? "#FF4F79" : "#000000"), (m.emissiveIntensity = levels[i] ? 0.5 : 0);
      });
      break;
    }
    case "oled": {
      // The glass: a black panel with the 128×64 picture drawn on a canvas.
      box(g, 27, 1.4, 19, std("#0B0C0E", { roughness: 0.15, metalness: 0.2 }), 0, top + 0.7, 15.5, 0.3);
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 64;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#020304";
      ctx.fillRect(0, 0, 128, 64);
      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      glass.rotation.x = -Math.PI / 2;
      glass.position.set(0, top + 1.42, 15);
      glass.userData.screen = { canvas, ctx, tex };
      g.add(glass);
      set = (active) => { statusMat.emissiveIntensity = 0; void active; };
      break;
    }
    case "irrecv": {
      // The VS1838B: a black block standing up, with a round window (dome) facing out.
      const body = std("#1B1D21", { roughness: 0.35 });
      box(g, 6.5, 7.5, 4.6, body, 0, top + 7.4, zt + 2, 0.6);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), std("#25282E", { roughness: 0.15, metalness: 0.2 }));
      dome.rotation.x = Math.PI / 2;
      dome.position.set(0, top + 7.6, zt + 4.3);
      g.add(dome);
      for (const x of [-1.27, 0, 1.27]) box(g, 0.5, 3.6, 0.5, metal, x, top + 1.8, zt + 2);
      // A soft red glow on the dome while a signal comes in (the board light flickers too).
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex("#FF5A5A"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.position.set(0, top + 7.6, zt + 5.5);
      glow.scale.setScalar(14);
      glow.visible = false;
      glow.raycast = () => {};
      g.add(glow);
      set = (active) => {
        statusMat.emissiveIntensity = active ? 2.6 : 0;
        glow.visible = active;
      };
      break;
    }
    case "stepper": {
      // The ULN2003 board: the chip, four red lights A–D, the white motor plug;
      // the 28BYJ-48 beside it with a pointer on its shaft, so every step shows.
      box(g, 19.5, 4, 6.5, black, -3, top + 2, 13, 0.3);
      silk(g, "ULN2003", 16, top + 4.05, 13, "#E8E8E8");
      const lamps = [0, 1, 2, 3].map((i) => domeLed(g, "#FF3B30", -12 + i * 4.2, top, 22, 1.2));
      const marks = canvasTex(128, 32, (c) => {
        c.clearRect(0, 0, 128, 32);
        c.fillStyle = "#EAF2FF";
        c.font = `bold 22px ${FONT}`;
        c.textAlign = "center";
        "ABCD".split("").forEach((ch, i) => c.fillText(ch, 18 + i * 31, 26));
      });
      const ml = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.2), new THREE.MeshBasicMaterial({ map: marks, transparent: true }));
      ml.rotation.x = -Math.PI / 2;
      ml.position.set(-6, top + 0.03, 26.5);
      ml.raycast = () => {};
      g.add(ml);
      box(g, 12, 6, 6, std("#F2F2EE"), 11, top + 3, 25, 0.4); // the motor's plug
      // The cable to the motor (blue, pink, yellow, orange, red).
      const mx = def.w / 2 + 24, mz = 14;
      ["#2F6FE0", "#F06FA8", "#F2C230", "#F08A2A", "#E0323A"].forEach((col, i) => {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(9 + i * 1, top + 4, 28), new THREE.Vector3(14 + i, top + 6, 36), new THREE.Vector3(mx - 6, 10, 34 - i), new THREE.Vector3(mx - 3, 12, mz + 13)]);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.55, 6), std(col, { roughness: 0.5 }));
        g.add(tube);
      });
      // The motor: a silver can standing on its back, two mounting ears, the blue cap.
      const can = std("#C9CDD2", { metalness: 0.8, roughness: 0.35 });
      cyl(g, 14, 19, can, mx, 9.5, mz, 40);
      box(g, 42, 1, 7, can, mx, 18.6, mz, 0.5);
      for (const ex of [-17.5, 17.5]) cyl(g, 1.8, 1.2, std("#3A3D42"), mx + ex, 18.8, mz, 12);
      box(g, 15, 15, 6, std("#2F6FE0", { roughness: 0.5 }), mx, 7.5, mz + 14, 1);
      // The shaft (8 mm off centre, like the real one) and its pointer.
      const sx = mx, sz = mz - 8;
      cyl(g, 4.5, 2, std("#C9A45E", { metalness: 0.8 }), sx, 20, sz, 24);
      cyl(g, 1.5, 6, std("#C9A45E", { metalness: 0.9, roughness: 0.25 }), sx, 23, sz, 16);
      const arm = new THREE.Group();
      arm.position.set(sx, 25.5, sz);
      const hand = new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.4, 24, 2, 0.6), std("#FFFFFF", { roughness: 0.4 }));
      hand.position.z = -8;
      arm.add(hand);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 16), std("#FF4F79", { roughness: 0.4 }));
      tip.rotation.x = -Math.PI / 2;
      tip.position.z = -21.5;
      arm.add(tip);
      g.add(arm);
      let shake = 0;
      set = (_a, levels) => {
        statusMat.emissiveIntensity = 2.2;
        lamps.forEach((l, i) => l(levels[i] ? 1 : 0));
        arm.rotation.y = -((levels[4] ?? 0) * Math.PI) / 180;
        shake = levels[5] ?? 0;
      };
      tick = (tm) => {
        // Wrong coil order or too fast: the motor buzzes in place.
        arm.position.x = sx + (shake ? Math.sin(tm * 0.9) * 0.35 : 0);
      };
      break;
    }
    case "nema": {
      // The A4988 driver (purple, with its small heatsink and the current knob),
      // and a NEMA 17 beside it: a 42 mm black and silver block, the shaft on top
      // with a pointer, so every 1.8° step shows.
      box(g, 9, 4, 9, std("#C8CDD2", { metalness: 0.8, roughness: 0.35 }), -3, top + 2, 11);
      for (let i = 0; i < 4; i++) box(g, 9, 1.2, 0.8, std("#AEB4BA", { metalness: 0.8 }), -3, top + 4.6, 7.6 + i * 2.2);
      cyl(g, 1.4, 1.2, std("#D9B84A", { metalness: 0.8 }), 6, top + 0.6, 6, 12);
      silk(g, "A4988", 12, top + 0.03, 19, "#E8E8E8");
      const mx = def.w / 2 + 30, mz = 12;
      const blackM = std("#1E2023", { roughness: 0.55 }), silver = std("#C9CDD2", { metalness: 0.8, roughness: 0.35 });
      box(g, 42, 8, 42, silver, mx, 4, mz, 1.5);
      box(g, 42, 24, 42, blackM, mx, 20, mz, 1.5);
      box(g, 42, 8, 42, silver, mx, 36, mz, 1.5);
      cyl(g, 11, 2, silver, mx, 41, mz, 32);
      for (const [ex, ez] of [[-15.5, -15.5], [15.5, -15.5], [15.5, 15.5], [-15.5, 15.5]]) cyl(g, 1.6, 0.4, std("#3A3D42"), mx + ex, 40.2, mz + ez, 12);
      cyl(g, 2.5, 22, std("#D8DCE0", { metalness: 0.9, roughness: 0.2 }), mx, 47, mz, 16);
      // The motor's 4 wires to the driver.
      ["#1A1A1A", "#2ECC71", "#E0323A", "#2F6FE0"].forEach((col, i) => {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(mx - 21, 6 + i * 1.2, mz + 10), new THREE.Vector3(mx - 28, 3, mz + 16), new THREE.Vector3(def.w / 2 + 2, top + 2, 20 + i), new THREE.Vector3(def.w / 2 - 3, top + 2, 18 + i)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.55, 6), std(col, { roughness: 0.5 })));
      });
      const arm = new THREE.Group();
      arm.position.set(mx, 56.5, mz);
      const hand = new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.4, 28, 2, 0.6), std("#FFFFFF", { roughness: 0.4 }));
      hand.position.z = -10;
      arm.add(hand);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 16), std("#FF4F79", { roughness: 0.4 }));
      tip.rotation.x = -Math.PI / 2;
      tip.position.z = -25.5;
      arm.add(tip);
      g.add(arm);
      let shake = 0;
      set = (_a, levels) => {
        statusMat.emissiveIntensity = 2.2;
        arm.rotation.y = -((levels[4] ?? 0) * Math.PI) / 180;
        shake = levels[5] ?? 0;
      };
      tick = (tm) => { arm.position.x = mx + (shake ? Math.sin(tm * 0.9) * 0.35 : 0); };
      break;
    }
    case "board": {
      boardTop(g, def.board?.el ?? "chip", def.board?.label ?? "", w, d, top);
      // Screw terminals for the measured wires (current and voltage sensors).
      for (const [x, z] of Object.values(def.terms ?? {})) {
        box(g, 6, 8, 7, std("#2E68C9", { roughness: 0.5 }), x, top + 4, z);
        cyl(g, 1.6, 0.8, metal, x, top + 8.4, z, 16);
      }
      break;
    }
    case "vmotor": {
      const disc = cyl(g, 5, 2.6, metal, 0, top + 1.3, zt, 28);
      let on = false;
      set = (active) => { on = active; statusMat.emissiveIntensity = active ? 2.2 : 0; if (!on) disc.position.x = 0; };
      tick = (tm) => { if (on) disc.position.x = Math.sin(tm * 0.25) * 0.35; };
      break;
    }
  }
  shadowed(g);
  // Glows and beams cast no shadow.
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) o.castShadow = o.receiveShadow = false; });
  return { group: g, set, tick };
}
