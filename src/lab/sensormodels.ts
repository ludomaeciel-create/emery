// The top side of the sensor and module boards (sensors.ts): what sits on the
// PCB, so each kind is recognisable (a white PIR dome, two sonar eyes, an MQ
// gas can, an antenna, a screw terminal…), and the part's name printed on it.

import * as THREE from "three";
import { box, canvasTex, cyl, FONT, std } from "./parts";
import type { BoardEl } from "./sensors";

const metal = () => std("#C8CDD2", { metalness: 0.85, roughness: 0.3 });
const black = () => std("#16181B", { roughness: 0.5 });

/** The name, printed in white near the far edge of the board. */
function nameOn(g: THREE.Group, text: string, w: number, top: number, z: number) {
  const t = canvasTex(512, 96, (c) => {
    c.clearRect(0, 0, 512, 96);
    c.fillStyle = "#F2F5FA";
    const size = Math.min(64, 900 / Math.max(6, text.length));
    c.font = `bold ${size}px ${FONT}`;
    c.textAlign = "center";
    c.fillText(text, 256, 48 + size * 0.36);
  });
  const width = Math.max(10, w - 2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.19), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, top + 0.04, z);
  m.raycast = () => {};
  g.add(m);
}

/** Builds the part on top of the board; returns an animation if it has one. */
export function boardTop(g: THREE.Group, el: BoardEl, label: string, w: number, d: number, top: number): ((active: boolean) => void) | null {
  const zt = Math.min(d - 7, Math.max(9, d * 0.55)); // where the main part sits
  nameOn(g, label, w, top, d - 4.5);
  const chip = (s = 4, x = 0, z = zt) => box(g, s, 0.9, s, black(), x, top + 0.45, z);
  switch (el) {
    case "chip": case "sensor": chip(); box(g, 3, 0.7, 2, std("#8A6A3A"), w / 2 - 4, top + 0.35, zt + 4); return null;
    case "dome": {
      // White Fresnel dome (PIR).
      const r = Math.min(w, d) * 0.36;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), std("#F4F2EC", { roughness: 0.85 }));
      dome.position.set(0, top, zt);
      g.add(dome);
      return null;
    }
    case "eyes":
      for (const x of [-w * 0.26, w * 0.26]) {
        cyl(g, 8, 12, metal(), x, top + 6, zt, 28);
        cyl(g, 6.8, 0.3, std("#2B2F35", { roughness: 0.95 }), x, top + 12.1, zt, 28);
      }
      return null;
    case "can":
      cyl(g, 9, 4, std("#C9A45E", { roughness: 0.5 }), 0, top + 2, zt, 28);
      cyl(g, 7.5, 8, std("#9DA3AA", { metalness: 0.7, roughness: 0.6 }), 0, top + 8, zt, 28);
      box(g, 6, 5, 6, std("#2E68C9"), -w / 2 + 4.5, top + 2.5, 8);
      return null;
    case "irpair":
      cyl(g, 2.5, 6, std("#1E2A52", { roughness: 0.2 }), -3.2, top + 3, zt, 20);
      cyl(g, 2.5, 6, std("#E8EEF4", { roughness: 0.2, transparent: true, opacity: 0.85 }), 3.2, top + 3, zt, 20);
      return null;
    case "window":
      chip(3.4);
      box(g, 1.6, 0.2, 1, std("#3A2A55", { roughness: 0.05, metalness: 0.4 }), 0, top + 0.95, zt);
      return null;
    case "mic":
      cyl(g, 4.9, 6.5, black(), 0, top + 3.25, zt, 24);
      cyl(g, 4.2, 0.2, std("#55595F", { roughness: 0.95 }), 0, top + 6.55, zt, 24);
      return null;
    case "terminal":
      box(g, Math.min(w - 2, 12), 9, 7, std("#2E68C9", { roughness: 0.5 }), 0, top + 4.5, d - 8);
      chip(4, 0, zt * 0.6);
      return null;
    case "fork":
      return null; // the long board is the fork
    case "pad": {
      const r = Math.min(w, d) * 0.32;
      cyl(g, r, 0.3, std("#D9B84A", { metalness: 0.6, roughness: 0.4 }), 0, top + 0.15, zt, 32);
      return null;
    }
    case "led": chip(3); for (const x of [-4, 4]) cyl(g, 1.6, 1.4, std("#FFF7D6", { emissive: "#FFF4C2", emissiveIntensity: 0.6 }), x, top + 0.7, zt, 16); return null;
    case "coil":
      cyl(g, Math.min(w, d) * 0.22, 6, std("#2B2F35", { roughness: 0.4 }), w * 0.18, top + 3, zt, 24);
      chip(4, -w * 0.2, zt);
      return null;
    case "probe": {
      // A stainless probe on its cable.
      const tube = cyl(g, 2.4, Math.max(10, d * 0.5), std("#C7CDD3", { metalness: 0.85, roughness: 0.25 }), 0, top + 2.4, zt, 18);
      tube.rotation.x = Math.PI / 2;
      return null;
    }
    case "lens": {
      cyl(g, 2.5, 5, std("#1B1C1F", { roughness: 0.15 }), 0, top + 2.5, zt, 20);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std("#1B1C1F", { roughness: 0.15 }));
      dome.position.set(0, top + 5, zt);
      g.add(dome);
      return null;
    }
    case "disc": cyl(g, Math.min(w, d) * 0.3, 1.4, std("#C9A45E"), 0, top + 0.7, zt, 24); return null;
    case "antenna": {
      chip(5, -w * 0.15, zt * 0.7);
      // A zig-zag copper antenna printed at the far end.
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(-w * 0.35 + (i * w * 0.7) / 8, top + 0.05, d - 9 + (i % 2 ? 2.5 : 0)));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0), 32, 0.35, 4), std("#D9A441", { metalness: 0.8, roughness: 0.3 })));
      return null;
    }
    case "sd": box(g, Math.min(w - 4, 26), 2.2, Math.min(d - 10, 28), metal(), 0, top + 1.1, zt); return null;
    case "plate":
      for (let i = 0; i < 6; i++) box(g, w - 6, 0.06, 0.8, std("#D9B84A", { metalness: 0.6 }), 0, top + 0.03, 10 + i * ((d - 16) / 6));
      return null;
    case "box": box(g, w - 4, 7, Math.min(d - 8, d * 0.7), std("#2B2F35", { roughness: 0.55 }), 0, top + 3.5, zt, 0.5); return null;
    case "button": box(g, 10, 6, 5, black(), 0, top + 3, zt); box(g, 2, 2, 8, metal(), 0, top + 7, zt - 2); return null;
    case "knob": cyl(g, 4, 6, std("#2B2F35"), 0, top + 3, zt, 20); cyl(g, 3.2, 8, std("#C8CDD2", { metalness: 0.6 }), 0, top + 10, zt, 20); return null;
    case "keys":
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) box(g, (w - 8) / 4 - 2, 1, (d - 14) / 3 - 2, std("#E9E6DF"), -w / 2 + 4 + (c + 0.5) * ((w - 8) / 4), top + 0.5, 6 + (r + 0.5) * ((d - 14) / 3));
      return null;
    case "ring": { const t = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.3, 1.2, 12, 32), metal()); t.rotation.x = Math.PI / 2; t.position.set(0, top + 1.2, zt); g.add(t); return null; }
    case "pipe": { const p = cyl(g, 2.5, Math.min(w - 2, 14), metal(), 0, top + 2.5, zt, 18); p.rotation.z = Math.PI / 2; return null; }
    case "clamp": { const t = new THREE.Mesh(new THREE.TorusGeometry(8, 3, 12, 28), std("#2B2F35")); t.position.set(0, top + 11, zt); g.add(t); return null; }
    case "blank": return null;
    case "screen": {
      // The glass and its dark display area, over most of the board.
      box(g, w * 0.86, 1.6, d * 0.62, std("#2B2F35", { metalness: 0.4, roughness: 0.5 }), 0, top + 0.8, d * 0.52);
      box(g, w * 0.78, 0.1, d * 0.5, std("#0E1A2E", { roughness: 0.08, metalness: 0.3 }), 0, top + 1.65, d * 0.52);
      return null;
    }
    case "strip": {
      const n = Math.max(3, Math.min(30, Math.round(w / 7)));
      for (let i = 0; i < n; i++) box(g, 4, 1.4, 4, std("#F4F2EC", { emissive: "#FFFFFF", emissiveIntensity: 0.1 }), -w / 2 + (i + 0.5) * (w / n), top + 0.7, d * 0.5);
      return null;
    }
  }
  return null;
}
