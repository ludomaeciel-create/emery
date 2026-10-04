// Draws Emery into the PNG/ICO set Tauri needs. No dependencies: the icons are
// rasterised here and encoded with node:zlib, so the app icon stays "drawn in
// code" like the character itself.
//
//   node scripts/gen-icons.mjs

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "icons");

// ── Emery ─────────────────────────────────────────────────────────────────────
// The octopus at rest, rasterised with 4×4 supersampling. Shapes are polygons
// built with the same maths as src/pal/octopus.ts.

const TOP = [255, 208, 196]; // #FFD0C4
const MID = [255, 142, 146]; // #FF8E92
const BOT = [229, 88, 124]; // #E5587C
const DEEP = [168, 50, 90]; // #A8325A
const INK = [43, 11, 29]; // #2B0B1D
const RIM = [20, 6, 14];

const SS = 4;

function headPoly(cx, cy, rx, ry) {
  const pts = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const ee = sa < 0 ? 0.94 : 0.8;
    let px = rx * Math.sign(ca) * Math.pow(Math.abs(ca), ee);
    let py = Math.sign(sa) * Math.pow(Math.abs(sa), ee);
    py *= sa > 0 ? ry * 0.74 : ry * 1.08;
    px *= 1 + 0.07 * Math.max(0, sa);
    pts.push([cx + px, cy + py]);
  }
  return pts;
}

function tentaclePolys(R, cx, hy, rx, ry, grow) {
  const polys = [];
  for (let i = 0; i < 6; i++) {
    const back = i === 1 || i === 4;
    const side = i < 2.5 ? -1 : 1;
    const tn = (i - 2.5) / 2.5;
    const bx = cx + tn * rx * 0.66, by = hy + ry * 0.48;
    const L = R * 1.02 * (back ? 0.85 : 1) * (1 - 0.1 * Math.abs(tn)) * grow;
    const a0 = Math.PI / 2 - tn * 0.62;
    const segs = 16;
    const pts = [[bx, by, a0]];
    let x = bx, y = by;
    for (let k = 1; k <= segs; k++) {
      const s = k / segs;
      let a = a0 - side * 1.25 * s * s - side * 0.9 * Math.max(0, Math.min(1, (s - 0.6) / 0.4)) ** 2 * 1.4;
      x += Math.cos(a) * (L / segs); y += Math.sin(a) * (L / segs);
      pts.push([x, y, a]);
    }
    const wid = (s) => R * (back ? 0.19 : 0.21) * (1 - 0.75 * s);
    const left = [], right = [];
    pts.forEach(([qx, qy, a], k) => {
      const w = wid(k / segs), nx = -Math.sin(a), ny = Math.cos(a);
      left.push([qx + nx * w, qy + ny * w]);
      right.push([qx - nx * w, qy - ny * w]);
    });
    const tip = pts[segs], tw = wid(1);
    const cap = [];
    for (let j = 0; j <= 8; j++) {
      const ang = tip[2] + Math.PI / 2 - (j / 8) * Math.PI;
      cap.push([tip[0] + Math.cos(ang) * tw, tip[1] + Math.sin(ang) * tw]);
    }
    polys.push({ back, pts: [...left, ...cap, ...right.reverse()] });
  }
  return polys;
}

function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function bodyColor(y, top, bottom) {
  const t = Math.min(1, Math.max(0, (y - top) / (bottom - top)));
  if (t < 0.36) return mix(TOP, MID, t / 0.36);
  if (t < 0.7) return mix(MID, BOT, (t - 0.36) / 0.34);
  return mix(BOT, DEEP, (t - 0.7) / 0.3);
}

function renderEmery(size) {
  const px = new Uint8Array(size * size * 4);
  // Small icons get a bigger head and shorter tentacles so they stay readable.
  const small = size <= 32;
  const R = size * (small ? 0.36 : 0.3);
  const cx = size / 2;
  const hy = size * (small ? 0.4 : 0.38);
  const rx = R * 0.92, ry = R * 0.84;
  const head = headPoly(cx, hy, rx, ry);
  const rimPad = Math.max(0.6, size / 64);
  const headRim = headPoly(cx, hy, rx + rimPad, ry + rimPad);
  const tents = tentaclePolys(R, cx, hy, rx, ry, small ? 0.78 : 1);
  const top = hy - ry * 1.08, bottom = hy + ry + R * 1.2;
  // Eyes: glossy ovals, slightly below the middle of the head.
  const ey = hy + ry * 0.12, ex = Math.sin(0.37) * rx;
  const ew = R * 0.22 * Math.cos(0.37) / 2, eh = R * 0.31 / 2;
  const inEye = (x, y) => [-1, 1].some((sd) => ((x - (cx + sd * ex)) / ew) ** 2 + ((y - ey) / eh) ** 2 <= 1);
  const inShine = (x, y) => [-1, 1].some((sd) => {
    const sx = cx + sd * ex - ew * 0.3, sy = ey - eh * 0.4, r = ew * 0.42;
    return (x - sx) ** 2 + (y - sy) ** 2 <= r * r;
  });

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0], a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const X = x + (sx + 0.5) / SS, Y = y + (sy + 0.5) / SS;
          let col = null;
          if (inPoly(X, Y, head)) {
            col = bodyColor(Y, top, bottom);
            // glossy highlight, upper left
            const hx = cx - rx * 0.34, hY = hy - ry * 0.5;
            const d = Math.hypot(X - hx, Y - hY) / (R * 0.55);
            if (d < 1) col = mix(col, [255, 255, 255], 0.55 * (1 - d));
            if (inEye(X, Y)) col = inShine(X, Y) && size >= 32 ? [255, 255, 255] : INK;
          } else if (inPoly(X, Y, headRim)) {
            col = RIM;
          } else {
            for (const tp of tents) {
              if (inPoly(X, Y, tp.pts)) {
                col = bodyColor(Y, top, bottom);
                if (tp.back) col = mix(col, [20, 4, 24], 0.28);
              }
            }
          }
          if (col) { acc = acc.map((v, i) => v + col[i]); a++; }
        }
      }
      if (!a) continue;
      const o = (y * size + x) * 4;
      px[o] = Math.round(acc[0] / a);
      px[o + 1] = Math.round(acc[1] / a);
      px[o + 2] = Math.round(acc[2] / a);
      px[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return px;
}

// ── PNG ───────────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ── ICO (PNG-in-ICO, Vista and later) ─────────────────────────────────────────

function encodeICO(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = header.length + dir.length;
  entries.forEach((e, i) => {
    const o = i * 16;
    dir[o] = e.size >= 256 ? 0 : e.size;
    dir[o + 1] = e.size >= 256 ? 0 : e.size;
    dir[o + 2] = 0;
    dir[o + 3] = 0;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(e.png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += e.png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

// ── Go ────────────────────────────────────────────────────────────────────────

mkdirSync(OUT, { recursive: true });

const png = (size) => encodePNG(size, renderEmery(size));

const files = {
  "32x32.png": png(32),
  "128x128.png": png(128),
  "128x128@2x.png": png(256),
  "icon.png": png(512),
};
for (const [name, data] of Object.entries(files)) {
  writeFileSync(join(OUT, name), data);
  console.log(`${name} — ${data.length} bytes`);
}

const ico = encodeICO([16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, png: png(size) })));
writeFileSync(join(OUT, "icon.ico"), ico);
console.log(`icon.ico — ${ico.length} bytes`);
