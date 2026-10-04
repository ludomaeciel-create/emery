// Synthesises Emery's 28 sound effects into sounds/*.wav. No samples, no
// dependencies: every sound is built here from sine/triangle tones, bells and
// filtered noise, so the sounds belong to Emery.
//
//   node scripts/gen-sounds.mjs

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "sounds");
const SR = 44100;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Deterministic noise so the files are the same on every run.
let seed = 12345;
const rnd = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

function buffer(seconds) {
  return new Float32Array(Math.ceil(seconds * SR));
}

/** Exponential-ish envelope: quick attack, smooth decay to silence at `dur`. */
function env(t, attack, dur) {
  if (t < 0 || t > dur) return 0;
  if (t < attack) return t / attack;
  const k = (t - attack) / Math.max(1e-6, dur - attack);
  return Math.pow(1 - k, 2.4);
}

/** A tone with optional glide (f → f2) and vibrato. */
function tone(buf, o) {
  const { f, f2 = f, at = 0, dur, vol, type = "sine", attack = 0.005, glide = dur, vib = null } = o;
  const start = Math.floor(at * SR), n = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / SR;
    const k = Math.min(1, t / glide);
    let freq = f * Math.pow(f2 / f, k);
    if (vib) freq += Math.sin(2 * Math.PI * vib[0] * t) * vib[1];
    phase += (2 * Math.PI * freq) / SR;
    let s;
    if (type === "triangle") s = (2 / Math.PI) * Math.asin(Math.sin(phase));
    else s = Math.sin(phase);
    buf[start + i] += s * vol * env(t, attack, dur);
  }
}

/** Bell: fundamental plus two quickly decaying partials. */
function bell(buf, f, at, vol, dur = 1.2) {
  tone(buf, { f, at, dur, vol });
  tone(buf, { f: f * 2.01, at, dur: dur * 0.5, vol: vol * 0.3 });
  tone(buf, { f: f * 3.98, at, dur: dur * 0.22, vol: vol * 0.1 });
}

/** Filtered noise burst (one-pole low/high pass with a moving cutoff). */
function noise(buf, o) {
  const { at = 0, dur, vol, type = "low", freq, freq2 = freq } = o;
  const start = Math.floor(at * SR), n = Math.floor(dur * SR);
  let lp = 0, prev = 0;
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / SR;
    const fc = freq * Math.pow(freq2 / freq, t / dur);
    const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
    const w = rnd() * 2 - 1;
    lp += a * (w - lp);
    const s = type === "high" ? w - lp : type === "band" ? lp - prev : lp;
    prev = lp;
    buf[start + i] += s * vol * env(t, 0.004, dur);
  }
}

const SOUNDS = {
  // UI
  peek: (b) => { tone(b, { f: 520, f2: 880, dur: 0.14, vol: 0.35 }); },
  open: (b) => { tone(b, { f: 440, f2: 720, dur: 0.16, vol: 0.3 }); tone(b, { f: 880, at: 0.05, dur: 0.12, vol: 0.12 }); },
  close: (b) => { tone(b, { f: 700, f2: 380, dur: 0.16, vol: 0.3 }); },
  hover: (b) => { tone(b, { f: 1200, dur: 0.05, vol: 0.12 }); },
  blip: (b) => { tone(b, { f: 880, dur: 0.1, vol: 0.3 }); },
  tick: (b) => { tone(b, { f: 1500, dur: 0.035, vol: 0.2 }); },
  pop: (b) => { tone(b, { f: 300, f2: 900, dur: 0.09, glide: 0.04, vol: 0.4 }); },
  attach: (b) => { tone(b, { f: 660, dur: 0.07, vol: 0.28 }); tone(b, { f: 990, at: 0.07, dur: 0.1, vol: 0.24 }); },
  send: (b) => { noise(b, { dur: 0.35, vol: 0.25, type: "band", freq: 600, freq2: 4000 }); tone(b, { f: 500, f2: 1100, dur: 0.25, vol: 0.18 }); },
  approve: (b) => { tone(b, { f: 880, dur: 0.08, vol: 0.32 }); tone(b, { f: 1320, at: 0.06, dur: 0.14, vol: 0.26 }); },

  // Character
  greet: (b) => { tone(b, { f: 620, f2: 820, dur: 0.14, vol: 0.3 }); tone(b, { f: 820, f2: 1040, at: 0.13, dur: 0.22, vol: 0.28, vib: [7, 12] }); },
  slap: (b) => { const f = 330; tone(b, { f, f2: f * 2.3, dur: 0.16, glide: 0.08, vol: 0.4 }); tone(b, { f: f * 0.5, dur: 0.1, vol: 0.22 }); },
  annoyed: (b) => { tone(b, { f: 220, dur: 0.12, vol: 0.3, type: "triangle" }); tone(b, { f: 196, at: 0.11, dur: 0.18, vol: 0.28, type: "triangle", vib: [18, 6] }); },
  dizzy: (b) => { tone(b, { f: 900, f2: 300, dur: 0.9, vol: 0.3, vib: [9, 60] }); tone(b, { f: 450, f2: 150, at: 0.1, dur: 0.9, vol: 0.14, type: "triangle", vib: [7, 40] }); },
  love: (b) => { [72, 76, 79].forEach((m, i) => bell(b, mtof(m), i * 0.1, 0.22, 0.8)); },
  proud: (b) => { [67, 71, 74, 79].forEach((m, i) => bell(b, mtof(m), i * 0.07, 0.2, 0.7)); noise(b, { at: 0.28, dur: 0.4, vol: 0.05, type: "high", freq: 6000 }); },
  wink: (b) => { tone(b, { f: 1100, f2: 1500, dur: 0.08, vol: 0.25 }); },
  yawn: (b) => { tone(b, { f: 520, f2: 260, dur: 1.1, vol: 0.24, attack: 0.15, vib: [5, 6] }); },
  gulp: (b) => { tone(b, { f: 420, f2: 140, dur: 0.22, vol: 0.4 }); tone(b, { f: 260, f2: 520, at: 0.2, dur: 0.12, vol: 0.2 }); },

  // Agent states
  work: (b) => { tone(b, { f: 520, f2: 780, dur: 0.16, vol: 0.32 }); tone(b, { f: 780, f2: 1040, at: 0.07, dur: 0.14, vol: 0.14, type: "triangle" }); },
  think: (b) => { tone(b, { f: mtof(69), dur: 0.18, vol: 0.2 }); tone(b, { f: mtof(72), at: 0.14, dur: 0.3, vol: 0.18 }); },
  search: (b) => { noise(b, { dur: 0.45, vol: 0.18, type: "band", freq: 900, freq2: 2600 }); tone(b, { f: 700, f2: 950, dur: 0.4, vol: 0.08 }); },
  approval: (b) => { bell(b, mtof(76), 0, 0.42); bell(b, mtof(81), 0.17, 0.4, 1.5); },
  question: (b) => { bell(b, mtof(74), 0, 0.3, 0.8); bell(b, mtof(79), 0.14, 0.3, 1.1); },
  finish: (b) => { [72, 76, 79, 84].forEach((m, i) => bell(b, mtof(m), i * 0.085, 0.28, 0.9)); tone(b, { f: mtof(91), at: 0.36, dur: 0.7, vol: 0.07 }); noise(b, { at: 0.34, dur: 0.5, vol: 0.05, type: "high", freq: 6500 }); },
  error: (b) => { tone(b, { f: 330, f2: 220, dur: 0.28, vol: 0.36, type: "triangle" }); tone(b, { f: 262, f2: 150, at: 0.2, dur: 0.45, vol: 0.34, type: "triangle" }); noise(b, { at: 0.1, dur: 0.45, vol: 0.2, freq: 1800, freq2: 180 }); },
  rate: (b) => { tone(b, { f: 392, f2: 370, dur: 0.3, vol: 0.28, type: "triangle" }); tone(b, { f: 330, f2: 300, at: 0.28, dur: 0.5, vol: 0.26, type: "triangle" }); },
  sleep: (b) => { tone(b, { f: 440, f2: 330, dur: 0.9, vol: 0.2, attack: 0.2, vib: [4, 5] }); },
};

function wav(samples) {
  // Normalise to −3 dBFS peak so every sound sits at the same loudness.
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const g = peak > 0 ? 0.7 / peak : 0;
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i] * g)) * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  const buf = buffer(2.2);
  make(buf);
  // Trim trailing silence.
  let end = buf.length;
  while (end > 1 && Math.abs(buf[end - 1]) < 1e-4) end--;
  const file = join(OUT, `${name}.wav`);
  writeFileSync(file, wav(buf.subarray(0, Math.min(buf.length, end + 441))));
  console.log(`${name}.wav`);
}
