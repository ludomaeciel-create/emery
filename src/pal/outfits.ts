// Emery's wardrobe: twenty outfits, all drawn in code, all Emery's own.
//
// Four everyday pieces and four for each season. Every piece is drawn in one or
// more layers so it sits right on the octopus:
//   "back"  — behind the head (wings, ears), character coordinates;
//   "head"  — on the head, after the face (hats, glasses), head coordinates;
//   "front" — in front of everything (bow tie, lei, a mug held up), character
//             coordinates.
// Character coordinates: (0, 0) is the middle of the octopus, the head centre is
// (0, hy). Head coordinates: (0, 0) is the head centre. The head top is at about
// -1.08·ry, the eyes at about (±0.36·rx, 0.1·ry), the chin at 0.74·ry.

export type OutfitId =
  | "none"
  | "auto"
  // everyday
  | "headphones" | "captain" | "bowtie" | "tophat"
  // spring
  | "flowercrown" | "sprout" | "butterfly" | "bunny"
  // summer
  | "snorkel" | "strawhat" | "lei" | "heartshades"
  // autumn
  | "mapleleaf" | "mushroom" | "umbrella" | "batwings"
  // winter
  | "earmuffs" | "goggles" | "antlers" | "cocoa";

export const OUTFIT_GROUPS: { id: "everyday" | "spring" | "summer" | "autumn" | "winter"; items: OutfitId[] }[] = [
  { id: "everyday", items: ["headphones", "captain", "bowtie", "tophat"] },
  { id: "spring", items: ["flowercrown", "sprout", "butterfly", "bunny"] },
  { id: "summer", items: ["snorkel", "strawhat", "lei", "heartshades"] },
  { id: "autumn", items: ["mapleleaf", "mushroom", "umbrella", "batwings"] },
  { id: "winter", items: ["earmuffs", "goggles", "antlers", "cocoa"] },
];

export type Layer = "back" | "head" | "front";

export interface OutfitPose {
  R: number;
  rx: number;
  ry: number;
  /** Head centre in character coordinates. */
  hy: number;
  /** Head turn, radians-ish (same yaw the face uses). */
  yaw: number;
  pitch: number;
  /** Seconds, for anything that moves. */
  t: number;
}

const TAU = Math.PI * 2;

let current: OutfitId = "none";

/** The outfit the main Emery wears ("auto" follows the calendar). */
export function setOutfit(id: string | undefined) {
  current = (id as OutfitId) || "none";
}

/** "auto" → the piece for today's date (northern-hemisphere seasons). */
export function resolveOutfit(id: OutfitId, date = new Date()): OutfitId {
  if (id !== "auto") return id;
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if (m === 10 && d >= 24) return "batwings";
  if (m === 12 && d <= 26) return "antlers";
  if (m >= 3 && m <= 5) return "flowercrown";
  if (m >= 6 && m <= 8) return "strawhat";
  if (m >= 9 && m <= 11) return "mapleleaf";
  return "earmuffs";
}

export function activeOutfit(): OutfitId {
  return resolveOutfit(current);
}

/** Draws one layer of an outfit (the active one unless `id` is given). */
export function drawOutfit(x: CanvasRenderingContext2D, layer: Layer, p: OutfitPose, id: OutfitId = activeOutfit()) {
  const piece = PIECES[resolveOutfit(id)];
  const fn = piece?.[layer];
  if (!fn) return;
  x.save();
  fn(x, p);
  x.restore();
}

// ── Little helpers ──────────────────────────────────────────────────────────

type Draw = (x: CanvasRenderingContext2D, p: OutfitPose) => void;

/** Horizontal offset of something centred on the head, following the turn. */
const sway = (p: OutfitPose, k = 0.3) => Math.sin(p.yaw) * p.rx * k;

/** Eye centres in head coordinates, as the face draws them. */
function eyes(p: OutfitPose): Array<[number, number, number]> {
  return [-1, 1].map((sd) => {
    const a = 0.37 * sd + p.yaw;
    return [Math.sin(a) * p.rx, -Math.sin(0.02 + p.pitch) * p.ry + p.ry * 0.12, Math.max(0.2, Math.cos(a))];
  });
}

function circle(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
  x.beginPath();
  x.arc(cx, cy, r, 0, TAU);
  x.fillStyle = fill;
  x.fill();
}

function flower(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, petal: string, centre: string, rot = 0) {
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * TAU;
    x.beginPath();
    x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.5, r * 0.34, a, 0, TAU);
    x.fillStyle = petal;
    x.fill();
  }
  circle(x, cx, cy, r * 0.32, centre);
}

function heart(x: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  x.beginPath();
  x.moveTo(cx, cy + s * 0.75);
  x.bezierCurveTo(cx - s * 1.1, cy + s * 0.05, cx - s * 0.75, cy - s * 0.8, cx, cy - s * 0.32);
  x.bezierCurveTo(cx + s * 0.75, cy - s * 0.8, cx + s * 1.1, cy + s * 0.05, cx, cy + s * 0.75);
  x.closePath();
}

function leaf(x: CanvasRenderingContext2D, cx: number, cy: number, len: number, wid: number, rot: number, fill: string) {
  x.save();
  x.translate(cx, cy);
  x.rotate(rot);
  x.beginPath();
  x.moveTo(0, 0);
  x.quadraticCurveTo(wid, -len * 0.5, 0, -len);
  x.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
  x.fillStyle = fill;
  x.fill();
  x.restore();
}

// ── The pieces ──────────────────────────────────────────────────────────────

const PIECES: Partial<Record<OutfitId, Partial<Record<Layer, Draw>>>> = {
  // ── Everyday ──────────────────────────────────────────────────────────────

  /** Lofi headphones: Emery's music, with a note that drifts up. */
  headphones: {
    head(x, p) {
      const { R, rx, ry } = p;
      x.lineCap = "round";
      x.strokeStyle = "#2B2E36";
      x.lineWidth = R * 0.12;
      x.beginPath();
      x.ellipse(0, -ry * 0.05, rx * 1.02, ry * 1.12, 0, Math.PI * 1.05, Math.PI * 1.95);
      x.stroke();
      for (const sd of [-1, 1]) {
        const cx = sd * rx * 0.98;
        x.beginPath();
        x.roundRect(cx - R * 0.15, -ry * 0.12, R * 0.3, R * 0.5, R * 0.12);
        x.fillStyle = "#2B2E36";
        x.fill();
        x.beginPath();
        x.roundRect(cx - R * 0.1 + sd * R * 0.04, -ry * 0.05, R * 0.16, R * 0.36, R * 0.07);
        x.fillStyle = "#3DDBB0";
        x.fill();
      }
      const k = (p.t * 0.5) % 1;
      x.globalAlpha = Math.sin(Math.PI * k) * 0.9;
      x.fillStyle = "#3DDBB0";
      x.font = `700 ${R * 0.4}px system-ui, sans-serif`;
      x.textAlign = "center";
      x.fillText("♪", rx * 1.25 + k * R * 0.2, -ry * 0.4 - k * R * 0.7);
    },
  },

  /** A sea captain's cap: white crown, navy band, black visor, gold anchor. */
  captain: {
    head(x, p) {
      const { R, rx, ry } = p;
      const cx = sway(p, 0.25);
      const top = -ry * 1.02;
      x.beginPath();
      x.moveTo(cx - rx * 0.72, top + R * 0.12);
      x.quadraticCurveTo(cx - rx * 1.05, top - R * 0.55, cx, top - R * 0.58);
      x.quadraticCurveTo(cx + rx * 1.05, top - R * 0.55, cx + rx * 0.72, top + R * 0.12);
      x.closePath();
      x.fillStyle = "#F7F7F9";
      x.fill();
      x.beginPath();
      x.roundRect(cx - rx * 0.74, top - R * 0.02, rx * 1.48, R * 0.16, R * 0.05);
      x.fillStyle = "#1F2A55";
      x.fill();
      x.beginPath();
      x.ellipse(cx + sway(p, 0.2), top + R * 0.16, rx * 0.62, R * 0.1, 0, 0, Math.PI);
      x.fillStyle = "#15161B";
      x.fill();
      // Anchor badge.
      const ay = top - R * 0.24;
      circle(x, cx, ay, R * 0.1, "#F2C14E");
      x.strokeStyle = "#1F2A55";
      x.lineWidth = R * 0.025;
      x.beginPath();
      x.moveTo(cx, ay - R * 0.06);
      x.lineTo(cx, ay + R * 0.06);
      x.moveTo(cx - R * 0.05, ay + R * 0.02);
      x.quadraticCurveTo(cx, ay + R * 0.09, cx + R * 0.05, ay + R * 0.02);
      x.stroke();
    },
  },

  /** A polka-dot bow tie under the chin. */
  bowtie: {
    front(x, p) {
      const { R, ry, hy } = p;
      const cx = sway(p, 0.35);
      const cy = hy + ry * 0.78;
      const w = R * 0.42;
      const h = R * 0.25;
      x.fillStyle = "#E23D5F";
      for (const sd of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx, cy);
        x.quadraticCurveTo(cx + sd * w * 0.6, cy - h * 1.1, cx + sd * w, cy - h * 0.8);
        x.lineTo(cx + sd * w, cy + h * 0.8);
        x.quadraticCurveTo(cx + sd * w * 0.6, cy + h * 1.1, cx, cy);
        x.fill();
      }
      for (const [dx, dy] of [[-0.6, -0.2], [-0.75, 0.35], [0.62, -0.25], [0.72, 0.3]]) {
        circle(x, cx + dx * w, cy + dy * h, R * 0.03, "rgba(255,255,255,0.85)");
      }
      x.beginPath();
      x.roundRect(cx - R * 0.07, cy - R * 0.08, R * 0.14, R * 0.16, R * 0.04);
      x.fillStyle = "#B92A49";
      x.fill();
    },
  },

  /** A tall top hat with a violet band, worn at a jaunty angle. */
  tophat: {
    head(x, p) {
      const { R, rx, ry } = p;
      x.translate(sway(p, 0.25) + rx * 0.12, -ry * 0.98);
      x.rotate(0.14);
      x.beginPath();
      x.ellipse(0, 0, rx * 0.78, R * 0.12, 0, 0, TAU);
      x.fillStyle = "#17171D";
      x.fill();
      x.beginPath();
      x.roundRect(-rx * 0.48, -R * 0.82, rx * 0.96, R * 0.82, [R * 0.06, R * 0.06, 0, 0]);
      x.fillStyle = "#1E1E26";
      x.fill();
      x.fillStyle = "#8C6CF2";
      x.fillRect(-rx * 0.48, -R * 0.24, rx * 0.96, R * 0.14);
      x.fillStyle = "rgba(255,255,255,0.1)";
      x.fillRect(-rx * 0.38, -R * 0.78, rx * 0.12, R * 0.5);
    },
  },

  // ── Spring ────────────────────────────────────────────────────────────────

  /** Five little flowers and leaves across the top of the head. */
  flowercrown: {
    head(x, p) {
      const { R, rx, ry } = p;
      const colours: Array<[string, string]> = [
        ["#FFB3C7", "#FFD84D"], ["#FFFFFF", "#FFC23D"], ["#B9A6FF", "#FFE07A"],
        ["#FFFFFF", "#FFC23D"], ["#FFB3C7", "#FFD84D"],
      ];
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.18 + i * 0.16);
        const fx = Math.cos(a) * rx * 0.86 + sway(p, 0.15);
        const fy = Math.sin(a) * ry * 0.98 - ry * 0.06;
        leaf(x, fx, fy, R * 0.22, R * 0.09, a + Math.PI / 2 + 0.9, "#5CC46B");
      }
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.18 + i * 0.16);
        const fx = Math.cos(a) * rx * 0.86 + sway(p, 0.15);
        const fy = Math.sin(a) * ry * 0.98 - ry * 0.06;
        flower(x, fx, fy, R * 0.15, colours[i][0], colours[i][1], i);
      }
    },
  },

  /** A sprout growing out of the top, swaying. */
  sprout: {
    head(x, p) {
      const { R, ry } = p;
      const bx = sway(p, 0.2);
      const by = -ry * 1.04;
      const s = Math.sin(p.t * 1.6) * 0.12;
      x.save();
      x.translate(bx, by);
      x.rotate(s);
      x.scale(1.4, 1.4);
      x.strokeStyle = "#4FAF5C";
      x.lineWidth = R * 0.06;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(0, 0);
      x.quadraticCurveTo(R * 0.06, -R * 0.2, 0, -R * 0.38);
      x.stroke();
      leaf(x, 0, -R * 0.34, R * 0.32, R * 0.14, -1.0, "#6CD07A");
      leaf(x, 0, -R * 0.34, R * 0.28, R * 0.12, 1.05, "#58BE67");
      x.restore();
    },
  },

  /** A butterfly resting on the side of the head, wings opening and closing. */
  butterfly: {
    head(x, p) {
      const { R, rx, ry } = p;
      x.translate(rx * 0.62 + sway(p, 0.2), -ry * 0.78);
      x.rotate(0.35);
      x.scale(1.35, 1.35);
      const open = 0.35 + 0.65 * Math.abs(Math.sin(p.t * 3.2));
      for (const sd of [-1, 1]) {
        x.save();
        x.scale(sd * open, 1);
        x.beginPath();
        x.ellipse(R * 0.15, -R * 0.09, R * 0.17, R * 0.12, -0.4, 0, TAU);
        x.fillStyle = "#57B8FF";
        x.fill();
        x.beginPath();
        x.ellipse(R * 0.12, R * 0.1, R * 0.11, R * 0.08, 0.5, 0, TAU);
        x.fillStyle = "#FF9AC8";
        x.fill();
        circle(x, R * 0.18, -R * 0.11, R * 0.04, "rgba(255,255,255,0.8)");
        x.restore();
      }
      x.beginPath();
      x.ellipse(0, 0, R * 0.035, R * 0.15, 0, 0, TAU);
      x.fillStyle = "#2B2E36";
      x.fill();
    },
  },

  /** Bunny ears, one a little floppy. */
  bunny: {
    back(x, p) {
      const { R, rx, ry, hy } = p;
      for (const sd of [-1, 1]) {
        x.save();
        x.translate(sd * rx * 0.36 + sway(p, 0.2), hy - ry * 0.85);
        const flop = sd > 0 ? 0.35 + 0.08 * Math.sin(p.t * 2) : 0;
        x.rotate(sd * 0.22 + flop);
        x.beginPath();
        x.ellipse(0, -R * 0.42, R * 0.17, R * 0.48, 0, 0, TAU);
        x.fillStyle = "#F8F4F8";
        x.fill();
        x.beginPath();
        x.ellipse(0, -R * 0.42, R * 0.09, R * 0.36, 0, 0, TAU);
        x.fillStyle = "#FFB8CB";
        x.fill();
        x.restore();
      }
    },
  },

  // ── Summer ────────────────────────────────────────────────────────────────

  /** A diving mask over both eyes and a snorkel up the side. Very octopus. */
  snorkel: {
    head(x, p) {
      const { R, rx, ry } = p;
      const [l, r] = eyes(p);
      const cy = (l[1] + r[1]) / 2;
      // Strap.
      x.strokeStyle = "#20242E";
      x.lineWidth = R * 0.08;
      x.beginPath();
      x.moveTo(-rx * 0.98, cy - R * 0.02);
      x.lineTo(rx * 0.98, cy - R * 0.02);
      x.stroke();
      // Snorkel tube.
      x.strokeStyle = "#FF8A3D";
      x.lineWidth = R * 0.1;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(rx * 0.92, cy + R * 0.12);
      x.quadraticCurveTo(rx * 1.12, cy, rx * 1.08, -ry * 1.15);
      x.stroke();
      circle(x, rx * 1.08, -ry * 1.18, R * 0.07, "#20242E");
      // Mask.
      const w = Math.abs(r[0] - l[0]) + R * 0.5;
      const mx = (l[0] + r[0]) / 2;
      x.beginPath();
      x.roundRect(mx - w / 2, cy - R * 0.26, w, R * 0.46, R * 0.2);
      x.fillStyle = "rgba(140,220,255,0.38)";
      x.fill();
      x.lineWidth = R * 0.07;
      x.strokeStyle = "#2E7DD6";
      x.stroke();
      x.beginPath();
      x.moveTo(mx - w * 0.32, cy - R * 0.16);
      x.lineTo(mx - w * 0.18, cy - R * 0.16);
      x.strokeStyle = "rgba(255,255,255,0.8)";
      x.lineWidth = R * 0.04;
      x.stroke();
    },
  },

  /** A wide straw hat with a red ribbon. */
  strawhat: {
    head(x, p) {
      const { R, rx, ry } = p;
      const cx = sway(p, 0.25);
      const by = -ry * 0.86;
      x.beginPath();
      x.ellipse(cx, by, rx * 1.45, R * 0.2, 0, 0, TAU);
      x.fillStyle = "#E9C77B";
      x.fill();
      x.strokeStyle = "rgba(160,110,40,0.35)";
      x.lineWidth = R * 0.025;
      for (const k of [0.75, 1.1]) {
        x.beginPath();
        x.ellipse(cx, by, rx * k, R * 0.2 * (k / 1.45), 0, 0, TAU);
        x.stroke();
      }
      x.beginPath();
      x.ellipse(cx, by - R * 0.12, rx * 0.68, R * 0.36, 0, Math.PI, TAU);
      x.fillStyle = "#F0D18D";
      x.fill();
      x.fillStyle = "#E2483F";
      x.fillRect(cx - rx * 0.68, by - R * 0.2, rx * 1.36, R * 0.11);
    },
  },

  /** A lei of flowers round the neck. */
  lei: {
    front(x, p) {
      const { R, rx, ry, hy } = p;
      const cols = ["#FF6F91", "#FFD166", "#FF9F43", "#C780FA", "#FF6F91", "#FFD166", "#FF9F43"];
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.12 + i * (0.76 / 6));
        const fx = Math.cos(a) * rx * 0.86 + sway(p, 0.2);
        const fy = hy + ry * 0.62 + Math.sin(a) * R * 0.2;
        flower(x, fx, fy, R * 0.16, cols[i], "#FFF4D6", i * 0.7);
      }
    },
  },

  /** Heart-shaped sunglasses. */
  heartshades: {
    head(x, p) {
      const { R } = p;
      const [l, r] = eyes(p);
      x.strokeStyle = "#20242E";
      x.lineWidth = R * 0.05;
      x.beginPath();
      x.moveTo(l[0] + R * 0.16, l[1] - R * 0.04);
      x.quadraticCurveTo((l[0] + r[0]) / 2, l[1] - R * 0.12, r[0] - R * 0.16, r[1] - R * 0.04);
      x.stroke();
      for (const [ex, ey, f] of [l, r]) {
        x.save();
        x.translate(ex, ey);
        x.scale(f, 1);
        heart(x, 0, 0, R * 0.3);
        x.fillStyle = "#E23D6E";
        x.fill();
        x.lineWidth = R * 0.04;
        x.strokeStyle = "#9E1C45";
        x.stroke();
        x.beginPath();
        x.ellipse(-R * 0.08, -R * 0.06, R * 0.06, R * 0.035, -0.6, 0, TAU);
        x.fillStyle = "rgba(255,255,255,0.7)";
        x.fill();
        x.restore();
      }
    },
  },

  // ── Autumn ────────────────────────────────────────────────────────────────

  /** A maple leaf that has landed on Emery's head. */
  mapleleaf: {
    head(x, p) {
      const { R, rx, ry } = p;
      x.translate(rx * 0.25 + sway(p, 0.25), -ry * 1.0);
      x.rotate(0.35 + Math.sin(p.t * 1.3) * 0.05);
      const s = R * 0.42;
      x.beginPath();
      const pts: Array<[number, number]> = [
        [0, -1], [0.18, -0.55], [0.5, -0.7], [0.4, -0.3], [0.85, -0.25], [0.55, 0.05],
        [0.7, 0.3], [0.2, 0.2], [0.08, 0.55], [-0.08, 0.55], [-0.2, 0.2], [-0.7, 0.3],
        [-0.55, 0.05], [-0.85, -0.25], [-0.4, -0.3], [-0.5, -0.7], [-0.18, -0.55],
      ];
      pts.forEach(([px, py], i) => (i ? x.lineTo(px * s, py * s) : x.moveTo(px * s, py * s)));
      x.closePath();
      const g = x.createLinearGradient(0, -s, 0, s);
      g.addColorStop(0, "#FF7A2F");
      g.addColorStop(1, "#D9381E");
      x.fillStyle = g;
      x.fill();
      x.strokeStyle = "rgba(120,30,10,0.45)";
      x.lineWidth = R * 0.025;
      x.beginPath();
      x.moveTo(0, s * 0.85);
      x.lineTo(0, -s * 0.8);
      x.moveTo(0, 0);
      x.lineTo(s * 0.6, -s * 0.2);
      x.moveTo(0, 0);
      x.lineTo(-s * 0.6, -s * 0.2);
      x.stroke();
    },
  },

  /** A red mushroom cap with white spots. */
  mushroom: {
    head(x, p) {
      const { R, rx, ry } = p;
      const cx = sway(p, 0.25);
      const by = -ry * 0.72;
      x.beginPath();
      x.moveTo(cx - rx * 1.08, by);
      x.bezierCurveTo(cx - rx * 1.0, by - R * 0.85, cx + rx * 1.0, by - R * 0.85, cx + rx * 1.08, by);
      x.quadraticCurveTo(cx, by + R * 0.12, cx - rx * 1.08, by);
      x.closePath();
      const g = x.createLinearGradient(0, by - R * 0.7, 0, by);
      g.addColorStop(0, "#F2584A");
      g.addColorStop(1, "#C93A31");
      x.fillStyle = g;
      x.fill();
      for (const [dx, dy, r] of [[-0.55, -0.32, 0.12], [0.05, -0.55, 0.14], [0.6, -0.3, 0.11], [-0.15, -0.18, 0.08], [0.35, -0.1, 0.07]]) {
        circle(x, cx + dx * rx, by + dy * R, r * R, "#FFF6EE");
      }
    },
  },

  /** An umbrella held up in the right tentacle. */
  umbrella: {
    front(x, p) {
      const { R, rx, ry, hy } = p;
      const hx = rx * 1.05;
      x.strokeStyle = "#5B3A22";
      x.lineWidth = R * 0.06;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(hx, hy - ry * 1.3);
      x.lineTo(hx, hy + ry * 0.75);
      x.arc(hx - R * 0.1, hy + ry * 0.75, R * 0.1, 0, Math.PI * 0.9);
      x.stroke();
      const cy = hy - ry * 1.3;
      const r = R * 0.78;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a0 = Math.PI + (i / n) * Math.PI;
        const a1 = Math.PI + ((i + 1) / n) * Math.PI;
        x.beginPath();
        x.moveTo(hx, cy);
        x.arc(hx, cy, r, a0, a1);
        x.closePath();
        x.fillStyle = i % 2 ? "#FFB830" : "#F2683C";
        x.fill();
        // Scalloped hem.
        const mx = hx + Math.cos((a0 + a1) / 2) * r * 0.97;
        const my = cy + Math.sin((a0 + a1) / 2) * r * 0.97;
        x.beginPath();
        x.moveTo(hx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
        x.quadraticCurveTo(mx + (hx - mx) * 0.12, my + (cy - my) * 0.12, hx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
        x.lineTo(hx + Math.cos(a1) * r * 1.02, cy + Math.sin(a1) * r * 1.02);
        x.fillStyle = "rgba(0,0,0,0.12)";
        x.fill();
      }
      x.fillStyle = "rgba(0,0,0,0.14)";
      x.fillRect(hx - r, cy - R * 0.02, r * 2, R * 0.04);
      circle(x, hx, cy - r - R * 0.04, R * 0.05, "#5B3A22");
    },
  },

  /** Little bat wings for Halloween, flapping. */
  batwings: {
    back(x, p) {
      const { R, rx, hy } = p;
      const flap = Math.sin(p.t * 5) * 0.18;
      for (const sd of [-1, 1]) {
        x.save();
        x.translate(sd * rx * 0.7, hy - R * 0.1);
        x.rotate(sd * (-0.25 + flap));
        x.scale(sd, 1);
        x.beginPath();
        x.moveTo(0, 0);
        x.quadraticCurveTo(R * 0.45, -R * 0.65, R * 1.0, -R * 0.45);
        x.quadraticCurveTo(R * 0.85, -R * 0.2, R * 0.92, R * 0.05);
        x.quadraticCurveTo(R * 0.7, -R * 0.05, R * 0.62, R * 0.15);
        x.quadraticCurveTo(R * 0.45, R * 0.0, R * 0.32, R * 0.18);
        x.quadraticCurveTo(R * 0.2, R * 0.05, 0, 0);
        x.closePath();
        x.fillStyle = "#3A2457";
        x.fill();
        x.strokeStyle = "rgba(170,130,230,0.5)";
        x.lineWidth = R * 0.025;
        x.stroke();
        x.restore();
      }
    },
  },

  // ── Winter ────────────────────────────────────────────────────────────────

  /** Fluffy earmuffs. */
  earmuffs: {
    head(x, p) {
      const { R, rx, ry } = p;
      x.strokeStyle = "#E8E4EE";
      x.lineWidth = R * 0.09;
      x.lineCap = "round";
      x.beginPath();
      x.ellipse(0, -ry * 0.02, rx * 1.0, ry * 1.1, 0, Math.PI * 1.08, Math.PI * 1.92);
      x.stroke();
      for (const sd of [-1, 1]) {
        const cx = sd * rx * 0.98;
        const cy = ry * 0.02;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          circle(x, cx + Math.cos(a) * R * 0.17, cy + Math.sin(a) * R * 0.17, R * 0.12, "#F7B7CE");
        }
        circle(x, cx, cy, R * 0.2, "#FFC9DA");
        circle(x, cx - R * 0.06, cy - R * 0.06, R * 0.06, "rgba(255,255,255,0.7)");
      }
    },
  },

  /** Ski goggles pushed up on the forehead. */
  goggles: {
    head(x, p) {
      const { R, rx, ry } = p;
      const gy = -ry * 0.55;
      x.strokeStyle = "#2F6BEF";
      x.lineWidth = R * 0.1;
      x.beginPath();
      x.ellipse(0, gy + R * 0.25, rx * 1.0, R * 0.35, 0, Math.PI * 1.02, Math.PI * 1.98);
      x.stroke();
      const cx = sway(p, 0.35);
      x.beginPath();
      x.roundRect(cx - rx * 0.62, gy - R * 0.18, rx * 1.24, R * 0.38, R * 0.17);
      x.fillStyle = "#20242E";
      x.fill();
      x.beginPath();
      x.roundRect(cx - rx * 0.55, gy - R * 0.13, rx * 1.1, R * 0.28, R * 0.13);
      const g = x.createLinearGradient(cx - rx * 0.55, 0, cx + rx * 0.55, 0);
      g.addColorStop(0, "#FFB547");
      g.addColorStop(0.5, "#FF5E8A");
      g.addColorStop(1, "#8A5CFF");
      x.fillStyle = g;
      x.fill();
      x.beginPath();
      x.moveTo(cx - rx * 0.4, gy - R * 0.06);
      x.lineTo(cx - rx * 0.15, gy - R * 0.06);
      x.strokeStyle = "rgba(255,255,255,0.75)";
      x.lineWidth = R * 0.04;
      x.stroke();
    },
  },

  /** Reindeer antlers and a shiny red nose. */
  antlers: {
    back(x, p) {
      const { R, rx, ry, hy } = p;
      x.strokeStyle = "#8A5A33";
      x.lineCap = "round";
      x.lineJoin = "round";
      x.lineWidth = R * 0.08;
      for (const sd of [-1, 1]) {
        const bx = sd * rx * 0.42 + sway(p, 0.2);
        const by = hy - ry * 0.95;
        x.beginPath();
        x.moveTo(bx, by);
        x.quadraticCurveTo(bx + sd * R * 0.1, by - R * 0.4, bx + sd * R * 0.42, by - R * 0.62);
        x.moveTo(bx + sd * R * 0.08, by - R * 0.3);
        x.lineTo(bx - sd * R * 0.08, by - R * 0.52);
        x.moveTo(bx + sd * R * 0.22, by - R * 0.48);
        x.lineTo(bx + sd * R * 0.3, by - R * 0.72);
        x.stroke();
      }
    },
    head(x, p) {
      const { R, ry } = p;
      const nx = sway(p, 0.6);
      const ny = ry * 0.3;
      circle(x, nx, ny, R * 0.1, "#E8302F");
      circle(x, nx - R * 0.03, ny - R * 0.035, R * 0.03, "rgba(255,255,255,0.8)");
    },
  },

  /** A mug of hot cocoa, with steam. */
  cocoa: {
    front(x, p) {
      const { R, ry, hy } = p;
      const cx = sway(p, 0.3) + R * 0.05;
      const cy = hy + ry * 0.98;
      const w = R * 0.55;
      const h = R * 0.52;
      x.strokeStyle = "#F4F1EC";
      x.lineWidth = R * 0.06;
      x.beginPath();
      x.arc(cx + w / 2, cy, R * 0.1, -Math.PI / 2, Math.PI / 2);
      x.stroke();
      x.beginPath();
      x.roundRect(cx - w / 2, cy - h / 2, w, h, [R * 0.03, R * 0.03, R * 0.1, R * 0.1]);
      x.fillStyle = "#F4F1EC";
      x.fill();
      x.fillStyle = "#E2483F";
      x.fillRect(cx - w / 2, cy - h * 0.05, w, h * 0.18);
      x.beginPath();
      x.ellipse(cx, cy - h / 2 + R * 0.02, w * 0.42, R * 0.04, 0, 0, TAU);
      x.fillStyle = "#6B3E26";
      x.fill();
      // Steam.
      x.strokeStyle = "rgba(255,255,255,0.55)";
      x.lineWidth = R * 0.035;
      for (const sd of [-1, 1]) {
        const k = (p.t * 0.7 + (sd > 0 ? 0.5 : 0)) % 1;
        x.globalAlpha = Math.sin(Math.PI * k);
        const sx = cx + sd * R * 0.08;
        const sy = cy - h / 2 - R * 0.05 - k * R * 0.3;
        x.beginPath();
        x.moveTo(sx, sy);
        x.quadraticCurveTo(sx + R * 0.07, sy - R * 0.1, sx, sy - R * 0.2);
        x.stroke();
      }
      x.globalAlpha = 1;
    },
  },
};
