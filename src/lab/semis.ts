// Semiconductors on the shelf: real part numbers, each with the numbers the
// simulator needs (netlist.ts) and the package it comes in (semimodels.ts).
//
// The families are written as series, the way they are sold: a Zener series is
// one line per voltage, a rectifier series one line per voltage rating. Values
// are typical datasheet figures, rounded; the lab is for learning, so always
// check the real datasheet before building something that matters.

export type SemiGroup =
  | "bridge" | "darlington" | "fast" | "igbt" | "jfet" | "nmos" | "npn" | "opto" | "pmos" | "pnp"
  | "rectifier" | "schottky" | "scr" | "signal" | "tvs" | "zener" | "cap" | "reg";

type T3 = [en: string, fr: string, sw: string];

export const SEMI_GROUPS: { id: SemiGroup; name: T3 }[] = [
  { id: "cap", name: ["Capacitors", "Condensateurs", "Kapasita"] },
  { id: "reg", name: ["Voltage regulators", "Régulateurs de tension", "Vidhibiti vya volti"] },
  { id: "bridge", name: ["Bridge rectifiers", "Ponts redresseurs", "Virekebishaji vya daraja"] },
  { id: "darlington", name: ["Darlington transistors", "Transistors Darlington", "Transista za Darlington"] },
  { id: "fast", name: ["Fast recovery diodes", "Diodes à récupération rapide", "Diodi za kurudi haraka"] },
  { id: "igbt", name: ["IGBTs", "IGBT", "IGBT"] },
  { id: "jfet", name: ["JFETs", "JFET", "JFET"] },
  { id: "nmos", name: ["N-channel MOSFETs", "MOSFET canal N", "MOSFET za chaneli N"] },
  { id: "npn", name: ["NPN transistors", "Transistors NPN", "Transista za NPN"] },
  { id: "opto", name: ["Optocouplers", "Optocoupleurs", "Optokapla"] },
  { id: "pmos", name: ["P-channel MOSFETs", "MOSFET canal P", "MOSFET za chaneli P"] },
  { id: "pnp", name: ["PNP transistors", "Transistors PNP", "Transista za PNP"] },
  { id: "rectifier", name: ["Rectifier diodes", "Diodes de redressement", "Diodi za kurekebisha"] },
  { id: "schottky", name: ["Schottky diodes", "Diodes Schottky", "Diodi za Schottky"] },
  { id: "scr", name: ["SCRs, triacs and diacs", "Thyristors, triacs et diacs", "SCR, triac na diac"] },
  { id: "signal", name: ["Signal diodes", "Diodes de signal", "Diodi za ishara"] },
  { id: "tvs", name: ["TVS diodes", "Diodes TVS", "Diodi za TVS"] },
  { id: "zener", name: ["Zener diodes", "Diodes Zener", "Diodi za Zener"] },
];

/** How a part behaves in the simulator. */
export type Model =
  | { t: "d"; vf: number; r: number }
  | { t: "z"; vz: number; r: number; bi?: boolean }
  | { t: "dd"; vf: number; r: number }
  | { t: "br"; vf: number; r: number }
  | { t: "bjt"; pol: 1 | -1; beta: number; vbe: number; vsat: number }
  | { t: "fet"; pol: 1 | -1; vth: number; vfull: number; ron: number }
  | { t: "igbt"; vth: number; vfull: number; vce: number }
  | { t: "jfet"; pol: 1 | -1; vp: number; ron: number }
  | { t: "opto"; vf: number; ctr: number; out: "bjt" | "darl" | "triac" | "logic" }
  | { t: "scr"; igt: number; ih: number; vt: number }
  | { t: "triac"; igt: number; ih: number; vt: number }
  | { t: "diac"; vbo: number }
  /** A capacitor: in a steady (DC) circuit it blocks current; charging over time is not simulated. */
  | { t: "cap"; uf: number; polar: boolean }
  /** A linear regulator: OUT holds vout while IN stays `drop` volts above it. */
  | { t: "reg"; vout: number; drop: number };

/** Packages (drawn by semimodels.ts). */
export type Pkg =
  | "DO35" | "DO41" | "DO15" | "DO201" | "R6"
  | "TO92" | "TO126" | "TO220" | "TO247" | "TO3" | "TO39"
  | "DIP4" | "DIP6" | "DIP8"
  | "KBP" | "GBU" | "KBPC" | "WROUND" | "DB"
  | "RADIAL" | "RADIAL5" | "DISC" | "FILM" | "SCAP";

export interface SemiDef {
  kind: string;
  /** The part number, as printed on it. */
  pn: string;
  group: SemiGroup;
  pkg: Pkg;
  /** Leg names in package order (left to right with the print toward you; DIPs by pin number). */
  pins: string[];
  m: Model;
  /** Most current it takes all the time, mA. */
  imax: number;
  /** Highest voltage it blocks, V. */
  vmax: number;
  price: number;
  /** Short facts, the same in every language. */
  spec: string;
}

const list: SemiDef[] = [];
const id = (pn: string) => `s_${pn.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
const add = (pn: string, group: SemiGroup, pkg: Pkg, pins: string[], m: Model, imax: number, vmax: number, price: number, spec: string) => {
  const kind = id(pn);
  if (!list.some((x) => x.kind === kind)) list.push({ kind, pn, group, pkg, pins, m, imax, vmax, price, spec });
};
const AK = ["A", "K"];
const fmtV = (v: number) => (Number.isInteger(v) ? `${v}` : `${v}`.replace(".", "V"));

// ─── Zener diodes ──────────────────────────────────────────────────────────────
const E24Z = [2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1, 10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91, 100];
// 1N4728A … 1N4764A: 1 W, DO-41, 3.3 V to 100 V.
E24Z.filter((v) => v >= 3.3).forEach((v, i) => add(`1N${4728 + i}A`, "zener", "DO41", AK, { t: "z", vz: v, r: 2 }, Math.round(1000 / v), v, 0.06, `${v} V Zener, 1 W`));
// 1N5221B … 1N5267B: 0.5 W, DO-35 glass.
const Z52 = [2.4, 2.5, 2.7, 2.8, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.0, 6.2, 6.8, 7.5, 8.2, 8.7, 9.1, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 25, 27, 28, 30, 33, 36, 39, 43, 47, 51, 56, 60, 62, 68, 75];
Z52.forEach((v, i) => add(`1N${5221 + i}B`, "zener", "DO35", AK, { t: "z", vz: v, r: 5 }, Math.round(500 / v), v, 0.04, `${v} V Zener, 0.5 W`));
// BZX55C: 0.5 W glass; BZX85C: 1.3 W.
E24Z.filter((v) => v <= 75).forEach((v) => add(`BZX55C${fmtV(v)}`, "zener", "DO35", AK, { t: "z", vz: v, r: 5 }, Math.round(500 / v), v, 0.04, `${v} V Zener, 0.5 W`));
E24Z.filter((v) => v >= 3.3).forEach((v) => add(`BZX85C${fmtV(v)}`, "zener", "DO41", AK, { t: "z", vz: v, r: 2 }, Math.round(1300 / v), v, 0.07, `${v} V Zener, 1.3 W`));
// 1N5333B … 1N5388B: 5 W.
const Z53 = [3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.0, 6.2, 6.8, 7.5, 8.2, 8.7, 9.1, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 25, 27, 28, 30, 33, 36, 39, 43, 47, 51, 56, 60, 62, 68, 75, 82, 87, 91, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200];
Z53.forEach((v, i) => add(`1N${5333 + i}B`, "zener", "DO201", AK, { t: "z", vz: v, r: 0.5 }, Math.round(5000 / v), v, 0.25, `${v} V Zener, 5 W`));

// ─── TVS diodes (surge protection): breakdown voltage in the name ─────────────
const TVS = [6.8, 7.5, 8.2, 9.1, 10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91, 100, 110, 120, 130, 150, 160, 180, 200, 220, 250, 300, 350, 400, 440];
for (const v of TVS) {
  add(`P6KE${fmtV(v)}A`, "tvs", "DO15", AK, { t: "z", vz: v, r: 0.5 }, 1000, v, 0.12, `600 W surge, ${v} V, one-way`);
  add(`P6KE${fmtV(v)}CA`, "tvs", "DO15", ["T1", "T2"], { t: "z", vz: v, r: 0.5, bi: true }, 1000, v, 0.14, `600 W surge, ${v} V, both ways`);
  add(`1.5KE${fmtV(v)}A`, "tvs", "DO201", AK, { t: "z", vz: v, r: 0.2 }, 2000, v, 0.25, `1500 W surge, ${v} V, one-way`);
}

// ─── Rectifier diodes ─────────────────────────────────────────────────────────
const V7 = [50, 100, 200, 400, 600, 800, 1000];
V7.forEach((v, i) => add(`1N400${i + 1}`, "rectifier", "DO41", AK, { t: "d", vf: 0.75, r: 0.1 }, 1000, v, 0.03, `1 A, ${v} V`));
[50, 100, 200, 300, 400, 500, 600, 800, 1000].forEach((v, i) => add(`1N540${i}`, "rectifier", "DO201", AK, { t: "d", vf: 0.8, r: 0.05 }, 3000, v, 0.08, `3 A, ${v} V`));
[["6A05", 50], ["6A1", 100], ["6A2", 200], ["6A4", 400], ["6A6", 600], ["6A8", 800], ["6A10", 1000]].forEach(([pn, v]) => add(pn as string, "rectifier", "R6", AK, { t: "d", vf: 0.85, r: 0.03 }, 6000, v as number, 0.2, `6 A, ${v} V`));
[["10A05", 50], ["10A1", 100], ["10A2", 200], ["10A4", 400], ["10A6", 600], ["10A8", 800], ["10A10", 1000]].forEach(([pn, v]) => add(pn as string, "rectifier", "R6", AK, { t: "d", vf: 0.9, r: 0.02 }, 10000, v as number, 0.3, `10 A, ${v} V`));
add("BY127", "rectifier", "DO201", AK, { t: "d", vf: 0.9, r: 0.1 }, 1000, 1250, 0.1, "1 A, 1250 V");
add("BY255", "rectifier", "DO201", AK, { t: "d", vf: 0.9, r: 0.05 }, 3000, 1300, 0.15, "3 A, 1300 V");
add("RL207", "rectifier", "DO15", AK, { t: "d", vf: 0.9, r: 0.08 }, 2000, 1000, 0.06, "2 A, 1000 V");

// ─── Fast recovery diodes ─────────────────────────────────────────────────────
const fastSeries = (pre: string, first: number, n: number, pkg: Pkg, amps: number, vf: number, trr: string, volts: number[]) =>
  volts.slice(0, n).forEach((v, i) => add(`${pre}${first + i}`, "fast", pkg, AK, { t: "d", vf, r: 0.1 / amps }, amps * 1000, v, 0.05 * Math.max(1, amps), `${amps} A, ${v} V, ${trr}`));
fastSeries("FR10", 1, 7, "DO41", 1, 1.2, "150–500 ns", V7);
fastSeries("FR15", 1, 7, "DO15", 1.5, 1.2, "150–500 ns", V7);
fastSeries("FR20", 1, 7, "DO15", 2, 1.2, "150–500 ns", V7);
fastSeries("FR30", 1, 7, "DO201", 3, 1.2, "150–500 ns", V7);
fastSeries("UF400", 1, 7, "DO41", 1, 1.4, "50–75 ns", V7);
fastSeries("UF540", 0, 9, "DO201", 3, 1.4, "50–75 ns", [50, 100, 200, 300, 400, 500, 600, 800, 1000]);
fastSeries("HER10", 1, 8, "DO41", 1, 1.3, "50–75 ns", [50, 100, 200, 300, 400, 600, 800, 1000]);
fastSeries("HER20", 1, 8, "DO15", 2, 1.3, "50–75 ns", [50, 100, 200, 300, 400, 600, 800, 1000]);
fastSeries("HER30", 1, 8, "DO201", 3, 1.3, "50–75 ns", [50, 100, 200, 300, 400, 600, 800, 1000]);
[["MUR120", 1, 200], ["MUR140", 1, 400], ["MUR160", 1, 600], ["MUR410", 4, 100], ["MUR420", 4, 200], ["MUR440", 4, 400], ["MUR460", 4, 600]].forEach(([pn, a, v]) => add(pn as string, "fast", (a as number) > 1 ? "DO201" : "DO41", AK, { t: "d", vf: 1.0, r: 0.05 }, (a as number) * 1000, v as number, 0.15, `${a} A, ${v} V, ultrafast 35–75 ns`));
[["1N4933", 50], ["1N4934", 100], ["1N4935", 200], ["1N4936", 400], ["1N4937", 600]].forEach(([pn, v]) => add(pn as string, "fast", "DO41", AK, { t: "d", vf: 1.2, r: 0.1 }, 1000, v as number, 0.05, `1 A, ${v} V, 200 ns`));
add("BYV26C", "fast", "DO41", AK, { t: "d", vf: 1.3, r: 0.1 }, 1000, 600, 0.12, "1 A, 600 V, 30 ns");
add("BYV26E", "fast", "DO41", AK, { t: "d", vf: 1.3, r: 0.1 }, 1000, 1000, 0.14, "1 A, 1000 V, 75 ns");

// ─── Schottky diodes: low drop, fast ───────────────────────────────────────────
[["1N5817", 1, 20], ["1N5818", 1, 30], ["1N5819", 1, 40], ["1N5820", 3, 20], ["1N5821", 3, 30], ["1N5822", 3, 40]].forEach(([pn, a, v]) => add(pn as string, "schottky", (a as number) > 1 ? "DO201" : "DO41", AK, { t: "d", vf: 0.4, r: 0.08 / (a as number) }, (a as number) * 1000, v as number, 0.06, `${a} A, ${v} V, ≈ 0.4 V drop`));
[20, 30, 40, 50, 60, 80, 100].forEach((v) => add(`SB1${v === 100 ? "100" : v / 10 + "0"}`, "schottky", "DO41", AK, { t: "d", vf: v > 40 ? 0.7 : 0.5, r: 0.08 }, 1000, v, 0.06, `1 A, ${v} V`));
[20, 30, 40, 50, 60, 80, 100].forEach((v) => add(`SB3${v === 100 ? "100" : v / 10 + "0"}`, "schottky", "DO201", AK, { t: "d", vf: v > 40 ? 0.7 : 0.5, r: 0.03 }, 3000, v, 0.1, `3 A, ${v} V`));
[20, 30, 40, 50, 60].forEach((v) => add(`SB5${v / 10}0`, "schottky", "DO201", AK, { t: "d", vf: 0.55, r: 0.02 }, 5000, v, 0.15, `5 A, ${v} V`));
[["SR160", 1], ["SR260", 2], ["SR360", 3], ["SR560", 5]].forEach(([pn, a]) => add(pn as string, "schottky", (a as number) > 1 ? "DO201" : "DO41", AK, { t: "d", vf: 0.7, r: 0.05 }, (a as number) * 1000, 60, 0.1, `${a} A, 60 V`));
[["BAT85", 200, 30], ["BAT43", 200, 30], ["BAT46", 150, 100], ["BAT41", 100, 100], ["BAT42", 200, 30], ["BAT48", 350, 40], ["BAT86", 200, 50]].forEach(([pn, ma, v]) => add(pn as string, "schottky", "DO35", AK, { t: "d", vf: 0.35, r: 2 }, ma as number, v as number, 0.05, `${ma} mA, ${v} V, small signal`));
[["MBR1045", 10, 45], ["MBR1060", 10, 60], ["MBR1545CT", 15, 45], ["MBR1645", 16, 45], ["MBR2045CT", 20, 45], ["MBR20100CT", 20, 100], ["MBR30100CT", 30, 100], ["MBR3045PT", 30, 45], ["MBR40250", 40, 250]].forEach(([pn, a, v]) => {
  const dual = (pn as string).endsWith("CT") || (pn as string).endsWith("PT");
  add(pn as string, "schottky", (pn as string).endsWith("PT") ? "TO247" : "TO220", dual ? ["A1", "K", "A2"] : ["K", "NC", "A"], dual ? { t: "dd", vf: 0.6, r: 0.02 } : { t: "d", vf: 0.6, r: 0.02 }, (a as number) * 1000, v as number, 0.6, `${a} A, ${v} V${dual ? ", two diodes, common cathode" : ""}`);
});

// ─── Signal diodes ────────────────────────────────────────────────────────────
[["1N4148", 300, 100], ["1N914", 200, 100], ["1N4448", 300, 100], ["1N4150", 300, 50], ["1N4151", 200, 75], ["1N916", 200, 100], ["1N4446", 200, 100], ["1N4449", 200, 100], ["1N3064", 75, 75], ["1N3600", 200, 75], ["BAV19", 250, 120], ["BAV20", 250, 200], ["BAV21", 250, 250], ["BAW62", 200, 75], ["FDH400", 200, 200], ["BAX16", 200, 150]].forEach(([pn, ma, v]) => add(pn as string, "signal", "DO35", AK, { t: "d", vf: 0.7, r: 3 }, ma as number, v as number, 0.02, `${ma} mA, ${v} V, 4 ns`));

// ─── Bridge rectifiers: two AC legs in, + and − out ───────────────────────────
const BR_V: [string, number][] = [["005", 50], ["01", 100], ["02", 200], ["04", 400], ["06", 600], ["08", 800], ["10", 1000]];
const inline = ["+", "AC1", "AC2", "-"];
BR_V.forEach(([s, v]) => add(`KBP${s}`, "bridge", "KBP", inline, { t: "br", vf: 1.0, r: 0.1 }, 1500, v, 0.2, `1.5 A, ${v} V`));
BR_V.forEach(([s, v]) => add(`W${s}M`, "bridge", "WROUND", ["+", "AC1", "-", "AC2"], { t: "br", vf: 1.0, r: 0.1 }, 1500, v, 0.15, `1.5 A, ${v} V, round`));
BR_V.forEach(([s, v]) => add(`2W${s}`, "bridge", "WROUND", ["+", "AC1", "-", "AC2"], { t: "br", vf: 1.0, r: 0.08 }, 2000, v, 0.18, `2 A, ${v} V, round`));
BR_V.forEach(([, v], i) => add(`DB10${i + 1}`, "bridge", "DB", ["AC1", "AC2", "-", "+"], { t: "br", vf: 1.0, r: 0.1 }, 1000, v, 0.12, `1 A, ${v} V, DIP-4`));
BR_V.forEach(([, v], i) => add(`RS20${i + 1}`, "bridge", "KBP", inline, { t: "br", vf: 1.0, r: 0.08 }, 2000, v, 0.2, `2 A, ${v} V`));
BR_V.forEach(([s, v]) => add(`KBL${s}`, "bridge", "GBU", inline, { t: "br", vf: 1.0, r: 0.05 }, 4000, v, 0.35, `4 A, ${v} V`));
const GBU_L: [string, number][] = [["A", 50], ["B", 100], ["D", 200], ["G", 400], ["J", 600], ["K", 800], ["M", 1000]];
for (const a of [4, 6, 8]) GBU_L.forEach(([l, v]) => add(`GBU${a}${l}`, "bridge", "GBU", inline, { t: "br", vf: 1.0, r: 0.03 }, a * 1000, v, 0.3 + a * 0.05, `${a} A, ${v} V`));
for (const a of [10, 25, 35]) BR_V.forEach(([s, v]) => add(`KBPC${a}${s.replace(/^0/, "")}`, "bridge", "KBPC", ["+", "AC1", "-", "AC2"], { t: "br", vf: 1.1, r: 0.01 }, a * 1000, v, a / 8, `${a} A, ${v} V, metal case, bolt it to a heatsink`));

// ─── Bipolar transistors ──────────────────────────────────────────────────────
const bjt = (pn: string, group: SemiGroup, pkg: Pkg, order: string, pol: 1 | -1, beta: number, imax: number, vmax: number, price: number, extra = "") => {
  const darl = group === "darlington";
  add(pn, group, pkg, order.split(""), { t: "bjt", pol, beta, vbe: darl ? 1.3 : 0.65, vsat: darl ? 0.9 : 0.2 }, imax, vmax, price, `${imax >= 1000 ? `${imax / 1000} A` : `${imax} mA`}, ${vmax} V, gain ≈ ${beta}${extra}`);
};
// NPN, small signal (TO-92). Legs as seen with the flat, printed side toward you.
for (const [pn, o, b, i, v] of [
  ["2N2222A", "EBC", 150, 600, 40], ["PN2222A", "EBC", 150, 600, 40], ["2N3904", "EBC", 150, 200, 40], ["2N3903", "EBC", 80, 200, 40], ["2N4401", "EBC", 150, 600, 40],
  ["2N5551", "EBC", 120, 600, 160], ["2N4124", "EBC", 200, 200, 25], ["2N5088", "EBC", 400, 50, 30], ["2N5089", "EBC", 500, 50, 25], ["KSP2222A", "EBC", 150, 600, 40],
  ["MPSA06", "EBC", 100, 500, 80], ["MPSA42", "EBC", 60, 500, 300], ["BC546B", "CBE", 290, 100, 65], ["BC547", "CBE", 200, 100, 45], ["BC547A", "CBE", 180, 100, 45],
  ["BC547B", "CBE", 290, 100, 45], ["BC547C", "CBE", 520, 100, 45], ["BC548", "CBE", 200, 100, 30], ["BC548B", "CBE", 290, 100, 30], ["BC548C", "CBE", 520, 100, 30],
  ["BC549C", "CBE", 520, 100, 30], ["BC550C", "CBE", 520, 100, 45], ["BC337", "CBE", 250, 800, 45], ["BC337-25", "CBE", 250, 800, 45], ["BC337-40", "CBE", 400, 800, 45],
  ["BC338", "CBE", 250, 800, 25], ["BC639", "ECB", 100, 1000, 80], ["S8050", "EBC", 200, 500, 25], ["S9013", "EBC", 120, 500, 25], ["S9014", "EBC", 300, 100, 45],
  ["S9018", "EBC", 100, 50, 15], ["2SC945", "ECB", 200, 150, 50], ["2SC1815", "ECB", 200, 150, 50], ["2N2219A", "EBC", 150, 800, 40], ["2N1711", "EBC", 150, 500, 50],
] as [string, string, number, number, number][]) bjt(pn, "npn", pn.startsWith("2N2219") || pn === "2N1711" ? "TO39" : "TO92", o, 1, b, i, v, 0.05);
// NPN, power.
for (const [pn, pkg, o, b, i, v, pr] of [
  ["TIP31A", "TO220", "BCE", 50, 3000, 60, 0.3], ["TIP31B", "TO220", "BCE", 50, 3000, 80, 0.3], ["TIP31C", "TO220", "BCE", 50, 3000, 100, 0.3],
  ["TIP41A", "TO220", "BCE", 50, 6000, 60, 0.35], ["TIP41B", "TO220", "BCE", 50, 6000, 80, 0.35], ["TIP41C", "TO220", "BCE", 50, 6000, 100, 0.35],
  ["TIP29C", "TO220", "BCE", 40, 1000, 100, 0.3], ["TIP47", "TO220", "BCE", 40, 1000, 250, 0.4], ["TIP50", "TO220", "BCE", 40, 1000, 400, 0.45],
  ["BD243C", "TO220", "BCE", 30, 6000, 100, 0.4], ["TIP3055", "TO247", "BCE", 40, 15000, 60, 0.9], ["2N3055", "TO3", "BEC", 40, 15000, 60, 1.5],
  ["MJ15003", "TO3", "BEC", 40, 20000, 140, 3.5], ["2SC5200", "TO247", "BCE", 80, 15000, 230, 2], ["BD135", "TO126", "ECB", 100, 1500, 45, 0.2],
  ["BD137", "TO126", "ECB", 100, 1500, 60, 0.2], ["BD139", "TO126", "ECB", 100, 1500, 80, 0.2], ["2SD882", "TO126", "ECB", 150, 3000, 30, 0.2],
  ["MJE340", "TO126", "ECB", 50, 500, 300, 0.3], ["MJE13003", "TO126", "BCE", 20, 1500, 400, 0.25], ["MJE13005", "TO220", "BCE", 20, 4000, 400, 0.4],
  ["MJE13007", "TO220", "BCE", 20, 8000, 400, 0.5], ["MJE13009", "TO220", "BCE", 20, 12000, 400, 0.8],
] as [string, Pkg, string, number, number, number, number][]) bjt(pn, "npn", pkg, o, 1, b, i, v, pr);
// PNP, small signal.
for (const [pn, o, b, i, v] of [
  ["2N2907A", "EBC", 150, 600, 60], ["PN2907A", "EBC", 150, 600, 60], ["2N3906", "EBC", 150, 200, 40], ["2N3905", "EBC", 80, 200, 40], ["2N4403", "EBC", 150, 600, 40],
  ["2N5401", "EBC", 120, 600, 150], ["2N4126", "EBC", 200, 200, 25], ["MPSA56", "EBC", 100, 500, 80], ["MPSA92", "EBC", 60, 500, 300], ["BC556B", "CBE", 290, 100, 65],
  ["BC557", "CBE", 200, 100, 45], ["BC557A", "CBE", 180, 100, 45], ["BC557B", "CBE", 290, 100, 45], ["BC557C", "CBE", 520, 100, 45], ["BC558", "CBE", 200, 100, 30],
  ["BC558B", "CBE", 290, 100, 30], ["BC558C", "CBE", 520, 100, 30], ["BC559C", "CBE", 520, 100, 30], ["BC560C", "CBE", 520, 100, 45], ["BC327", "CBE", 250, 800, 45],
  ["BC327-25", "CBE", 250, 800, 45], ["BC327-40", "CBE", 400, 800, 45], ["BC328", "CBE", 250, 800, 25], ["BC640", "ECB", 100, 1000, 80], ["S8550", "EBC", 200, 500, 25],
  ["S9012", "EBC", 120, 500, 25], ["S9015", "EBC", 300, 100, 45], ["2SA1015", "ECB", 200, 150, 50], ["2SA733", "ECB", 200, 150, 50], ["2N2905A", "EBC", 150, 600, 60],
] as [string, string, number, number, number][]) bjt(pn, "pnp", pn === "2N2905A" ? "TO39" : "TO92", o, -1, b, i, v, 0.05);
// PNP, power.
for (const [pn, pkg, o, b, i, v, pr] of [
  ["TIP32A", "TO220", "BCE", 50, 3000, 60, 0.3], ["TIP32B", "TO220", "BCE", 50, 3000, 80, 0.3], ["TIP32C", "TO220", "BCE", 50, 3000, 100, 0.3],
  ["TIP42A", "TO220", "BCE", 50, 6000, 60, 0.35], ["TIP42B", "TO220", "BCE", 50, 6000, 80, 0.35], ["TIP42C", "TO220", "BCE", 50, 6000, 100, 0.35],
  ["TIP30C", "TO220", "BCE", 40, 1000, 100, 0.3], ["BD244C", "TO220", "BCE", 30, 6000, 100, 0.4], ["TIP2955", "TO247", "BCE", 40, 15000, 60, 0.9],
  ["MJ2955", "TO3", "BEC", 40, 15000, 60, 1.6], ["2SA1943", "TO247", "BCE", 80, 15000, 230, 2], ["BD136", "TO126", "ECB", 100, 1500, 45, 0.2],
  ["BD138", "TO126", "ECB", 100, 1500, 60, 0.2], ["BD140", "TO126", "ECB", 100, 1500, 80, 0.2], ["2SB772", "TO126", "ECB", 150, 3000, 30, 0.2],
  ["MJE350", "TO126", "ECB", 50, 500, 300, 0.3],
] as [string, Pkg, string, number, number, number, number][]) bjt(pn, "pnp", pkg, o, -1, b, i, v, pr);
// Darlingtons: two transistors in one, gain ≈ 1000, but they lose ≈ 1 V.
for (const [pn, pkg, o, pol, i, v, pr] of [
  ["TIP120", "TO220", "BCE", 1, 5000, 60, 0.35], ["TIP121", "TO220", "BCE", 1, 5000, 80, 0.35], ["TIP122", "TO220", "BCE", 1, 5000, 100, 0.35],
  ["TIP125", "TO220", "BCE", -1, 5000, 60, 0.35], ["TIP126", "TO220", "BCE", -1, 5000, 80, 0.35], ["TIP127", "TO220", "BCE", -1, 5000, 100, 0.35],
  ["TIP140", "TO247", "BCE", 1, 10000, 60, 0.9], ["TIP141", "TO247", "BCE", 1, 10000, 80, 0.9], ["TIP142", "TO247", "BCE", 1, 10000, 100, 0.9],
  ["TIP145", "TO247", "BCE", -1, 10000, 60, 0.9], ["TIP146", "TO247", "BCE", -1, 10000, 80, 0.9], ["TIP147", "TO247", "BCE", -1, 10000, 100, 0.9],
  ["TIP110", "TO220", "BCE", 1, 2000, 60, 0.3], ["TIP112", "TO220", "BCE", 1, 2000, 100, 0.3], ["TIP115", "TO220", "BCE", -1, 2000, 60, 0.3],
  ["TIP117", "TO220", "BCE", -1, 2000, 100, 0.3], ["BD679", "TO126", "ECB", 1, 4000, 80, 0.3], ["BD681", "TO126", "ECB", 1, 4000, 100, 0.3],
  ["BD680", "TO126", "ECB", -1, 4000, 80, 0.3], ["BD682", "TO126", "ECB", -1, 4000, 100, 0.3], ["BDX53C", "TO220", "BCE", 1, 8000, 100, 0.4],
  ["BDX54C", "TO220", "BCE", -1, 8000, 100, 0.4], ["2N6043", "TO220", "BCE", 1, 8000, 60, 0.6], ["2N6045", "TO220", "BCE", 1, 8000, 100, 0.6],
  ["2N6040", "TO220", "BCE", -1, 8000, 60, 0.6], ["MPSA13", "TO92", "EBC", 1, 500, 30, 0.08], ["MPSA14", "TO92", "EBC", 1, 500, 30, 0.08],
  ["MPSA63", "TO92", "EBC", -1, 500, 30, 0.08], ["MPSA64", "TO92", "EBC", -1, 500, 30, 0.08], ["BC517", "TO92", "CBE", 1, 1000, 30, 0.08],
  ["BC516", "TO92", "CBE", -1, 1000, 30, 0.08], ["MJ11016", "TO3", "BEC", 1, 30000, 120, 4], ["MJ11015", "TO3", "BEC", -1, 30000, 120, 4],
] as [string, Pkg, string, 1 | -1, number, number, number][]) bjt(pn, "darlington", pkg, o, pol, pkg === "TO92" ? 10000 : 1000, i, v, pr, pol === 1 ? ", NPN" : ", PNP");

// ─── MOSFETs ──────────────────────────────────────────────────────────────────
// vth: where it starts to turn on; vfull: where it is fully on (≈ 10 V for
// standard parts, 4–5 V for "logic level" ones an Arduino pin can drive).
const fet = (pn: string, group: SemiGroup, pkg: Pkg, pol: 1 | -1, vth: number, vfull: number, ronMilli: number, amps: number, volts: number, price: number, order = "GDS") => {
  const logic = vfull <= 5;
  add(pn, group, pkg, order.split(""), { t: "fet", pol, vth, vfull, ron: ronMilli / 1000 }, amps * 1000, volts, price, `${amps} A, ${volts} V, ${ronMilli >= 1000 ? `${ronMilli / 1000} Ω` : `${ronMilli} mΩ`}${logic ? ", logic level (an Arduino pin turns it fully on)" : ", needs ≈ 10 V on the gate to turn fully on"}`);
};
for (const [pn, vth, vf, r, a, v, pr, pkg] of [
  ["IRFZ44N", 3, 10, 17.5, 49, 55, 0.5, "TO220"], ["IRF540N", 3, 10, 44, 33, 100, 0.6, "TO220"], ["IRF530N", 3, 10, 90, 17, 100, 0.5, "TO220"],
  ["IRF520N", 3, 10, 200, 9.7, 100, 0.4, "TO220"], ["IRF510", 3, 10, 540, 5.6, 100, 0.4, "TO220"], ["IRF3205", 3, 10, 8, 110, 55, 0.8, "TO220"],
  ["IRF1405", 3, 10, 5.3, 169, 55, 1.2, "TO220"], ["IRF1404", 3, 10, 4, 202, 40, 1.2, "TO220"], ["IRF1010E", 3, 10, 12, 84, 60, 0.8, "TO220"],
  ["IRF2807", 3, 10, 13, 82, 75, 0.9, "TO220"], ["IRF3710", 3, 10, 23, 57, 100, 0.9, "TO220"], ["IRF630", 3, 10, 400, 9, 200, 0.5, "TO220"],
  ["IRF640N", 3, 10, 150, 18, 200, 0.6, "TO220"], ["IRF730", 3, 10, 1000, 5.5, 400, 0.5, "TO220"], ["IRF740", 3, 10, 550, 10, 400, 0.6, "TO220"],
  ["IRF830", 3, 10, 1500, 4.5, 500, 0.5, "TO220"], ["IRF840", 3, 10, 850, 8, 500, 0.6, "TO220"], ["IRFB4110", 3, 10, 4.5, 180, 100, 2, "TO220"],
  ["IRFB3607", 3, 10, 9, 80, 75, 1.2, "TO220"], ["STP55NF06", 3, 10, 18, 50, 60, 0.5, "TO220"], ["STP75NF75", 3, 10, 11, 80, 75, 0.9, "TO220"],
  ["STP80NF70", 3, 10, 9.8, 98, 68, 1, "TO220"], ["STP36NF06L", 1.5, 5, 40, 30, 60, 0.6, "TO220"], ["IRLZ44N", 1.5, 5, 22, 47, 55, 0.8, "TO220"],
  ["IRLZ34N", 1.5, 5, 35, 30, 55, 0.6, "TO220"], ["IRL540N", 1.5, 5, 44, 36, 100, 0.9, "TO220"], ["IRL520N", 1.5, 5, 180, 10, 100, 0.6, "TO220"],
  ["IRL3705N", 1.5, 5, 10, 89, 55, 1.2, "TO220"], ["IRL2203N", 1.5, 5, 7, 116, 30, 1.2, "TO220"], ["IRLB8721", 1.8, 4.5, 8.7, 62, 30, 0.8, "TO220"],
  ["IRLB3034", 1.8, 4.5, 1.7, 195, 40, 2.5, "TO220"], ["IRF3708", 1.5, 4.5, 12, 62, 30, 0.8, "TO220"], ["FQP30N06L", 1.5, 5, 35, 32, 60, 0.7, "TO220"],
  ["RFP30N06LE", 1.5, 5, 47, 30, 60, 0.8, "TO220"], ["IRFP250N", 3, 10, 75, 30, 200, 1.5, "TO247"], ["IRFP260N", 3, 10, 40, 50, 200, 2, "TO247"],
  ["IRFP460", 3, 10, 270, 20, 500, 2, "TO247"], ["IRFP064N", 3, 10, 8, 110, 55, 2, "TO247"], ["IRFP2907", 3, 10, 4.5, 209, 75, 3.5, "TO247"],
] as [string, number, number, number, number, number, number, Pkg][]) fet(pn, "nmos", pkg, 1, vth, vf, r, a, v, pr);
fet("2N7000", "nmos", "TO92", 1, 1.5, 4.5, 5000, 0.2, 60, 0.05, "SGD");
fet("BS170", "nmos", "TO92", 1, 1.5, 4.5, 5000, 0.5, 60, 0.06, "DGS");
fet("VN2222LL", "nmos", "TO92", 1, 1.5, 5, 7500, 0.15, 60, 0.1, "SGD");
for (const [pn, vth, vf, r, a, v, pr, pkg] of [
  ["IRF9540N", 3, 10, 117, 23, 100, 0.6, "TO220"], ["IRF9530N", 3, 10, 200, 14, 100, 0.5, "TO220"], ["IRF9520N", 3, 10, 480, 6.8, 100, 0.5, "TO220"],
  ["IRF4905", 3, 10, 20, 74, 55, 1, "TO220"], ["IRF5305", 3, 10, 60, 31, 55, 0.6, "TO220"], ["IRF5210", 3, 10, 60, 40, 100, 1, "TO220"],
  ["IRF9Z34N", 3, 10, 100, 19, 55, 0.5, "TO220"], ["IRF9Z24N", 3, 10, 175, 12, 55, 0.5, "TO220"], ["FQP27P06", 3, 10, 70, 27, 60, 0.7, "TO220"],
  ["FQP47P06", 3, 10, 26, 47, 60, 1, "TO220"], ["NDP6020P", 0.8, 4.5, 50, 24, 20, 0.9, "TO220"], ["IRFP9240", 3, 10, 500, 12, 200, 1.5, "TO247"],
  ["SUP75P03-07", 1.5, 4.5, 7, 75, 30, 1.5, "TO220"],
] as [string, number, number, number, number, number, number, Pkg][]) fet(pn, "pmos", pkg, -1, vth, vf, r, a, v, pr);
fet("BS250", "pmos", "TO92", -1, 2, 10, 14000, 0.18, 45, 0.15, "DGS");
fet("ZVP2106A", "pmos", "TO92", -1, 2, 10, 5000, 0.28, 60, 0.4, "SGD");

// ─── IGBTs: like a MOSFET for high voltage, but need ≈ 15 V on the gate ───────
for (const [pn, a, v, pkg, pr] of [
  ["IRG4BC20UD", 13, 600, "TO220", 1.2], ["IRG4BC30UD", 23, 600, "TO220", 1.6], ["STGP10NC60KD", 10, 600, "TO220", 1.2], ["IRG4PC50UD", 55, 600, "TO247", 4],
  ["IRGP4063D", 96, 600, "TO247", 5], ["FGA25N120ANTD", 50, 1200, "TO247", 3], ["FGA15N120", 30, 1200, "TO247", 2.5], ["FGA60N65SMD", 120, 650, "TO247", 4],
  ["FGH40N60SFD", 80, 600, "TO247", 3], ["GT50J325", 50, 600, "TO247", 4], ["IKW40N120H3", 80, 1200, "TO247", 6], ["IKW25N120H3", 50, 1200, "TO247", 5],
  ["STGW30NC60W", 60, 600, "TO247", 3.5], ["HGTG30N60A4D", 75, 600, "TO247", 5], ["IRG4PH50U", 45, 1200, "TO247", 5], ["IXGH30N60", 60, 600, "TO247", 5],
  ["IRGB4062D", 48, 600, "TO220", 2],
] as [string, number, number, Pkg, number][]) add(pn, "igbt", pkg, ["G", "C", "E"], { t: "igbt", vth: 5.5, vfull: 15, vce: 1.8 }, a * 1000, v, pr, `${a} A, ${v} V, ≈ 1.8 V drop, needs 15 V on the gate`);

// ─── JFETs: on by themselves; a negative gate (N) turns them off ──────────────
for (const [pn, vp, idss, pol] of [
  ["J201", -0.8, 0.6, 1], ["J111", -6, 20, 1], ["J112", -3, 5, 1], ["J113", -1.5, 2, 1], ["J310", -4, 40, 1], ["2N5457", -2, 3, 1], ["2N5458", -3.5, 6, 1],
  ["2N5459", -5, 12, 1], ["2N3819", -4, 10, 1], ["BF245A", -1.5, 4, 1], ["BF245B", -3, 10, 1], ["BF245C", -5, 18, 1], ["MPF102", -4, 10, 1],
  ["2SK30A", -1.5, 3, 1], ["2SK170", -0.5, 8, 1], ["J175", 4, 30, -1], ["J176", 2, 10, -1], ["J177", 1.5, 5, -1], ["2N5460", 3, 3, -1], ["2N5461", 4, 5, -1],
] as [string, number, number, 1 | -1][]) {
  const order = pn.startsWith("BF245") ? "DSG" : pn.startsWith("2SK") ? "SGD" : pn.startsWith("2N54") || pn.startsWith("2N38") || pn === "MPF102" ? "DSG" : "DSG";
  add(pn, "jfet", "TO92", order.split(""), { t: "jfet", pol, vp, ron: Math.abs(vp) / (idss / 1000) / 2 }, idss * 2, 25, 0.3, `${pol === 1 ? "N" : "P"}-channel, Idss ≈ ${idss} mA, off at ${vp > 0 ? "+" : ""}${vp} V`);
}

// ─── Optocouplers: an LED and a light sensor in one box ────────────────────────
const opto = (pn: string, pkg: Pkg, pins: string[], ctr: number, out: "bjt" | "darl" | "triac" | "logic", price: number, spec: string, imax = 50) =>
  add(pn, "opto", pkg, pins, { t: "opto", vf: 1.2, ctr, out }, imax, out === "triac" ? 400 : 35, price, spec);
const D4 = ["A", "K", "E", "C"], D6 = ["A", "K", "NC", "E", "C", "B"];
for (const [pn, ctr] of [["PC817", 1.3], ["PC817C", 2.6], ["LTV817", 1.3], ["EL817", 1.3], ["PS2501", 1.5], ["TLP521-1", 1.3], ["TLP621", 1.3], ["PC123", 1.3], ["CNY17-2", 1.0], ["CNY17-3", 1.6]] as [string, number][])
  opto(pn, pn.startsWith("CNY") ? "DIP6" : "DIP4", pn.startsWith("CNY") ? D6 : D4, ctr, "bjt", 0.1, `transistor output, CTR ≈ ${Math.round(ctr * 100)} %, 5 kV isolation`);
for (const [pn, ctr] of [["4N25", 0.2], ["4N26", 0.2], ["4N28", 0.1], ["4N35", 1.0], ["4N36", 1.0], ["4N37", 1.0], ["H11A1", 0.5], ["TIL111", 0.5]] as [string, number][])
  opto(pn, "DIP6", D6, ctr, "bjt", 0.2, `transistor output, CTR ≈ ${Math.round(ctr * 100)} %`);
opto("4N33", "DIP6", D6, 5, "darl", 0.3, "Darlington output, CTR ≈ 500 %");
opto("H11AA1", "DIP6", ["A", "K", "NC", "E", "C", "B"], 0.2, "bjt", 0.4, "AC input (two LEDs back to back)");
for (const pn of ["MOC3021", "MOC3022", "MOC3023", "MOC3041", "MOC3043", "MOC3061", "MOC3063"]) opto(pn, "DIP6", ["A", "K", "NC", "T1", "NC2", "T2"], 1, "triac", 0.35, `triac driver for mains${pn.startsWith("MOC304") || pn.startsWith("MOC306") ? ", switches at zero crossing" : ", random phase"}`, 100);
opto("H11L1", "DIP6", ["A", "K", "NC", "VO", "GND", "VCC"], 1, "logic", 0.5, "Schmitt-trigger logic output, 1 MHz");
for (const pn of ["6N137", "HCPL-2601"]) opto(pn, "DIP8", ["NC1", "A", "K", "NC2", "GND", "VO", "VE", "VCC"], 1, "logic", 0.8, "logic output, 10 Mbit/s");
for (const pn of ["6N135", "6N136"]) opto(pn, "DIP8", ["NC1", "A", "K", "NC2", "E", "C", "B", "VCC"], pn === "6N136" ? 0.3 : 0.1, "bjt", 0.7, "fast transistor output, 1 Mbit/s");
opto("TLP250", "DIP8", ["NC1", "A", "K", "NC2", "GND", "VO", "VO2", "VCC"], 1, "logic", 1.2, "IGBT/MOSFET gate driver, 1.5 A output");

// ─── SCRs, triacs and diacs ───────────────────────────────────────────────────
const scr = (pn: string, pkg: Pkg, order: string[], amps: number, volts: number, igt: number, price: number) =>
  add(pn, "scr", pkg, order, { t: "scr", igt, ih: igt * 5, vt: 1.2 }, amps * 1000, volts, price, `SCR, ${amps} A, ${volts} V, gate ${igt} mA, stays on once triggered`);
scr("2N5060", "TO92", ["K", "G", "A"], 0.8, 30, 0.2, 0.15);
scr("MCR100-6", "TO92", ["K", "G", "A"], 0.8, 400, 0.2, 0.12);
scr("MCR100-8", "TO92", ["K", "G", "A"], 0.8, 600, 0.2, 0.12);
scr("BT169D", "TO92", ["K", "G", "A"], 0.8, 400, 0.2, 0.15);
scr("C106D", "TO126", ["K", "A", "G"], 4, 400, 0.2, 0.3);
for (const [pn, a, v, g] of [["TIC106D", 5, 400, 0.2], ["TIC126D", 12, 400, 20], ["BT151-500R", 12, 500, 2], ["BT151-650R", 12, 650, 2], ["BT151-800R", 12, 800, 2], ["BT152-600R", 20, 600, 32], ["TYN612", 12, 600, 15], ["TYN616", 16, 600, 25], ["S8015L", 15, 800, 15]] as [string, number, number, number][]) scr(pn, "TO220", ["K", "A", "G"], a, v, g, 0.5);
[["2N6504", 50], ["2N6505", 100], ["2N6506", 200], ["2N6507", 400], ["2N6508", 600], ["2N6509", 800]].forEach(([pn, v]) => scr(pn as string, "TO220", ["K", "A", "G"], 25, v as number, 30, 0.8));
const triac = (pn: string, pkg: Pkg, order: string[], amps: number, volts: number, igt: number, price: number, extra = "") =>
  add(pn, "scr", pkg, order, { t: "triac", igt, ih: igt * 2, vt: 1.5 }, amps * 1000, volts, price, `triac, ${amps} A, ${volts} V, gate ${igt} mA${extra}, switches AC both ways`);
for (const [pn, a, v, g] of [
  ["BT136-600", 4, 600, 35], ["BT136-800", 4, 800, 35], ["BT137-600", 8, 600, 35], ["BT138-600", 12, 600, 35], ["BT139-600", 16, 600, 35],
  ["BTA06-600", 6, 600, 50], ["BTA08-600", 8, 600, 50], ["BTA12-600B", 12, 600, 50], ["BTA16-600B", 16, 600, 50], ["BTA16-800B", 16, 800, 50],
  ["BTA24-600", 25, 600, 50], ["BTB16-600", 16, 600, 50], ["BTA26-600", 25, 600, 50], ["BTA41-600", 40, 600, 50],
] as [string, number, number, number][]) triac(pn, pn === "BTA41-600" ? "TO247" : "TO220", ["T1", "T2", "G"], a, v, g, a > 20 ? 1.5 : 0.5, pn.startsWith("BTA") ? ", insulated tab" : "");
triac("MAC97A6", "TO92", ["T1", "G", "T2"], 0.6, 400, 5, 0.1);
triac("MAC97A8", "TO92", ["T1", "G", "T2"], 0.6, 600, 5, 0.1);
triac("Z0103MA", "TO92", ["T1", "G", "T2"], 1, 600, 3, 0.15);
triac("Z0607MA", "TO92", ["T1", "G", "T2"], 1, 600, 5, 0.15);
add("DB3", "scr", "DO35", ["T1", "T2"], { t: "diac", vbo: 32 }, 2000, 32, 0.05, "diac, fires at ≈ 32 V both ways (triggers triacs)");
add("DB4", "scr", "DO35", ["T1", "T2"], { t: "diac", vbo: 40 }, 2000, 40, 0.06, "diac, fires at ≈ 40 V both ways");


// ─── Capacitors ────────────────────────────────────────────────────────────
const capName = (uf: number) => uf >= 1 ? `${uf} µF` : uf >= 0.001 ? `${+(uf * 1000).toPrecision(3)} nF` : `${+(uf * 1e6).toPrecision(3)} pF`;
const capCode = (uf: number) => { const pf = Math.round(uf * 1e6); const e = Math.max(0, String(pf).length - 2); return pf < 100 ? String(pf) : `${String(pf).slice(0, 2)}${e}`; };
for (const uf of [10e-6, 22e-6, 33e-6, 47e-6, 100e-6, 220e-6, 470e-6, 0.001, 0.0022, 0.0047, 0.01, 0.022, 0.047, 0.1, 0.22, 0.47, 1])
  add(`Ceramic ${capName(uf)} (${capCode(uf)})`, "cap", "DISC", ["1", "2"], { t: "cap", uf, polar: false }, 0, 50, 0.03, `${capName(uf)}, 50 V, no polarity, code ${capCode(uf)}`);
for (const [uf, v] of [[0.47, 50], [1, 50], [2.2, 50], [4.7, 50], [10, 25], [10, 50], [22, 25], [47, 25], [47, 50], [100, 16], [100, 25], [100, 50], [220, 16], [220, 25], [330, 25], [470, 16], [470, 25], [470, 50], [1000, 16], [1000, 25], [1000, 35], [2200, 16], [2200, 25], [3300, 16], [4700, 16], [4700, 25]] as const)
  add(`Electrolytic ${uf} µF ${v} V`, "cap", uf >= 470 ? "RADIAL5" : "RADIAL", ["+", "-"], { t: "cap", uf, polar: true }, 0, v, uf >= 1000 ? 0.3 : 0.08, `${uf} µF, ${v} V, polarised: long leg +, stripe −`);
for (const uf of [0.001, 0.01, 0.047, 0.1, 0.22, 0.47, 1, 2.2])
  add(`Film ${capName(uf)}`, "cap", "FILM", ["1", "2"], { t: "cap", uf, polar: false }, 0, 100, 0.15, `${capName(uf)}, 100 V polyester box, for audio and timing`);
for (const [f, v] of [[0.47, 5.5], [1, 5.5], [10, 2.7], [100, 2.7]] as const)
  add(`Supercapacitor ${f} F ${v} V`, "cap", "SCAP", ["+", "-"], { t: "cap", uf: f * 1e6, polar: true }, 0, v, f >= 10 ? 3 : 1.5, `${f} F, ${v} V: keeps a small circuit running for seconds to minutes`);

// ─── Voltage regulators ────────────────────────────────────────────────────
for (const v of [5, 6, 8, 9, 12, 15, 24])
  add(`L78${String(v).padStart(2, "0")}CV`, "reg", "TO220", ["IN", "GND", "OUT"], { t: "reg", vout: v, drop: 2 }, 1500, 35, 0.4, `${v} V, 1.5 A, needs about ${v + 2} V on IN`);
add("L78L05", "reg", "TO92", ["OUT", "GND", "IN"], { t: "reg", vout: 5, drop: 1.7 }, 100, 30, 0.2, "5 V, 100 mA, small");
add("L78L33", "reg", "TO92", ["OUT", "GND", "IN"], { t: "reg", vout: 3.3, drop: 1.7 }, 100, 30, 0.2, "3.3 V, 100 mA, small");
add("LM2940CT-5.0", "reg", "TO220", ["IN", "GND", "OUT"], { t: "reg", vout: 5, drop: 0.5 }, 1000, 26, 1.5, "5 V low-dropout (LDO), 1 A: works from 6 V");
add("LD1117V33", "reg", "TO220", ["GND", "OUT", "IN"], { t: "reg", vout: 3.3, drop: 1.1 }, 800, 15, 0.5, "3.3 V LDO, 800 mA: for ESP8266 and 3.3 V sensors");
add("LD1117V50", "reg", "TO220", ["GND", "OUT", "IN"], { t: "reg", vout: 5, drop: 1.1 }, 800, 15, 0.5, "5 V LDO, 800 mA");
add("MCP1700-3302E", "reg", "TO92", ["GND", "IN", "OUT"], { t: "reg", vout: 3.3, drop: 0.18 }, 250, 6, 0.4, "3.3 V, 250 mA, tiny dropout and 2 µA idle: for batteries");
add("LP2950CZ-5.0", "reg", "TO92", ["OUT", "GND", "IN"], { t: "reg", vout: 5, drop: 0.4 }, 100, 30, 0.6, "5 V, 100 mA, low dropout");
add("L4940V5", "reg", "TO220", ["IN", "GND", "OUT"], { t: "reg", vout: 5, drop: 0.5 }, 1500, 17, 1.2, "5 V LDO, 1.5 A");

export const SEMIS: SemiDef[] = list;
const BY_KIND = new Map(list.map((s) => [s.kind, s]));
export function semiDef(kind: string | undefined): SemiDef | undefined {
  return kind ? BY_KIND.get(kind) : undefined;
}

/** Where each leg sits (mm, part origin, no turn), from the package. */
export function semiLegs(def: SemiDef): Record<string, [number, number]> {
  const n = def.pins.length;
  const row = (pitch: number): Record<string, [number, number]> => Object.fromEntries(def.pins.map((p, i) => [p, [(i - (n - 1) / 2) * pitch, 0] as [number, number]]));
  switch (def.pkg) {
    case "DO35": return { [def.pins[0]]: [-3.81, 0], [def.pins[1]]: [3.81, 0] };
    case "DO41": case "DO15": return { [def.pins[0]]: [-5.08, 0], [def.pins[1]]: [5.08, 0] };
    case "DO201": case "R6": return { [def.pins[0]]: [-7.62, 0], [def.pins[1]]: [7.62, 0] };
    case "RADIAL": case "DISC": case "SCAP": return { [def.pins[0]]: [-1.27, 0], [def.pins[1]]: [1.27, 0] };
    case "RADIAL5": case "FILM": return { [def.pins[0]]: [-2.54, 0], [def.pins[1]]: [2.54, 0] };
    case "TO247": return row(5.08);
    case "TO3": return { [def.pins[0]]: [-5.08, 0], [def.pins[1]]: [5.08, 0], [def.pins[2]]: [0, 5.08] };
    case "KBP": case "GBU": return row(2.54);
    case "WROUND": return { [def.pins[0]]: [-1.27, 0], [def.pins[1]]: [1.27, 0], [def.pins[2]]: [1.27, 2.54], [def.pins[3]]: [-1.27, 2.54] };
    case "KBPC": return { [def.pins[0]]: [-7.62, 0], [def.pins[1]]: [7.62, 0], [def.pins[2]]: [7.62, 15.24], [def.pins[3]]: [-7.62, 15.24] };
    case "DIP4": case "DIP6": case "DIP8": case "DB": {
      const half = n / 2;
      return Object.fromEntries(def.pins.map((p, i) => [p, [i < half ? (i - (half - 1) / 2) * 2.54 : ((half - 1) / 2 - (i - half)) * 2.54, i < half ? 3.2 : -3.2] as [number, number]]));
    }
    default: return row(2.54);
  }
}

/** Footprint on the mat. */
/** A capacitor's body: diameter and height, mm (from its value). */
export function capBody(def: SemiDef): [number, number] {
  const uf = def.m.t === "cap" ? def.m.uf : 1;
  if (def.pkg === "DISC") return [uf >= 0.1 ? 5 : 4, 4];
  if (def.pkg === "FILM") return [uf >= 1 ? 10 : 7, uf >= 1 ? 11 : 8];
  if (def.pkg === "SCAP") return uf >= 1e7 ? [22, 45] : uf >= 5e6 ? [10, 30] : [12, 8];
  const d = uf <= 10 ? 5 : uf <= 47 ? 6.3 : uf <= 100 ? 8 : uf <= 470 ? 10 : uf <= 1000 ? 13 : 16;
  return [d, d * 1.7 + (def.vmax >= 50 ? 2 : 0)];
}

export function semiSize(def: SemiDef): [number, number] {
  switch (def.pkg) {
    case "RADIAL": case "RADIAL5": case "DISC": case "FILM": case "SCAP": { const [d] = capBody(def); return [Math.max(6, d), Math.max(4, def.pkg === "DISC" || def.pkg === "FILM" ? 4 : d)]; }
    case "DO35": return [11, 3];
    case "DO41": case "DO15": return [14, 4];
    case "DO201": case "R6": return [20, 7];
    case "TO92": return [6, 5];
    case "TO126": return [8, 4];
    case "TO220": return [10.5, 5];
    case "TO247": return [16, 6];
    case "TO3": return [39, 26];
    case "TO39": return [9, 9];
    case "DIP4": case "DB": return [6.5, 8];
    case "DIP6": return [9, 8];
    case "DIP8": return [10, 8];
    case "KBP": return [15, 4];
    case "GBU": return [22, 4];
    case "KBPC": return [29, 29];
    case "WROUND": return [9, 9];
  }
}

const ROLE: Record<SemiGroup, T3> = {
  cap: ["A capacitor stores a little charge. Electrolytic ones have a + and a − leg (the stripe is −). In the lab it blocks steady current, as in real life; how it charges over time is not simulated.", "Un condensateur stocke un peu de charge. Les électrolytiques ont une patte + et une patte − (la bande est le −). Dans le labo, il bloque le courant continu, comme en vrai ; sa charge dans le temps n'est pas simulée.", "Kapasita huhifadhi chaji kidogo. Za electrolytic zina mguu + na − (mstari ni −). Kwenye maabara inazuia mkondo wa kudumu, kama kweli; jinsi inavyochaji kwa muda haijaigwa."],
  reg: ["A voltage regulator: give IN a higher voltage and OUT gives a steady lower one (78xx: about 2 V more on IN; LDOs need less). Put a 10 µF capacitor on IN and OUT in real circuits.", "Un régulateur de tension : donne une tension plus haute sur IN, OUT donne une tension basse et stable (78xx : environ 2 V de plus sur IN ; les LDO en demandent moins). En vrai, mets un condensateur de 10 µF sur IN et OUT.", "Kidhibiti volti: ipe IN volti kubwa zaidi, na OUT inatoa volti ndogo thabiti (78xx: takriban 2 V zaidi kwenye IN; LDO zinahitaji kidogo). Kwenye saketi halisi weka kapasita ya 10 µF kwenye IN na OUT."],
  zener: ["A Zener diode: backwards, it holds the voltage at its rating. Put a resistor in series to make a simple voltage reference.", "Une diode Zener : à l'envers, elle maintient la tension à sa valeur. Avec une résistance en série, on obtient une tension de référence.", "Diodi ya Zener: ikiwa nyuma, inashikilia volti kwenye thamani yake. Weka kipinga mfululizo kupata volti ya marejeo."],
  tvs: ["A TVS diode: it does nothing until a voltage spike comes, then it swallows the spike to protect the circuit.", "Une diode TVS : elle ne fait rien jusqu'à un pic de tension, puis elle l'absorbe pour protéger le circuit.", "Diodi ya TVS: haifanyi kitu hadi mwiba wa volti uje, kisha inaumeza kulinda saketi."],
  rectifier: ["A rectifier diode: current flows one way only (from A to the K side with the band). It turns AC into DC and protects against a battery put in backwards.", "Une diode de redressement : le courant ne passe que dans un sens (de A vers K, le côté à bande). Elle transforme l'alternatif en continu et protège contre une pile à l'envers.", "Diodi ya kurekebisha: mkondo unapita upande mmoja tu (kutoka A hadi K, upande wenye mstari). Inageuza AC kuwa DC na kulinda dhidi ya betri iliyowekwa vibaya."],
  fast: ["A fast recovery diode: a rectifier that stops conducting very quickly, for switching power supplies and motor drivers.", "Une diode rapide : un redresseur qui s'arrête de conduire très vite, pour les alimentations à découpage et les commandes de moteurs.", "Diodi ya kurudi haraka: kirekebishaji kinachoacha kupitisha mkondo haraka sana, kwa vifaa vya umeme na viendeshaji vya mota."],
  schottky: ["A Schottky diode: one way only, but it loses less voltage (≈ 0.4 V) and switches very fast. Good across a motor or in a battery circuit.", "Une diode Schottky : un seul sens, mais elle perd moins de tension (≈ 0,4 V) et commute très vite. Idéale sur un moteur ou une batterie.", "Diodi ya Schottky: upande mmoja tu, lakini inapoteza volti kidogo (≈ 0.4 V) na inabadilika haraka sana. Nzuri kwa mota au betri."],
  signal: ["A small signal diode (like the 1N4148): one way only, for logic, small currents and protecting pins.", "Une petite diode de signal (comme la 1N4148) : un seul sens, pour la logique, les petits courants et protéger les broches.", "Diodi ndogo ya ishara (kama 1N4148): upande mmoja tu, kwa mantiki, mikondo midogo na kulinda pini."],
  bridge: ["A bridge rectifier: four diodes in one. Any AC (or DC either way) on the two ~ legs comes out as DC on + and −.", "Un pont redresseur : quatre diodes en une. L'alternatif (ou le continu dans n'importe quel sens) sur les deux pattes ~ sort en continu sur + et −.", "Kirekebishaji cha daraja: diodi nne kwa moja. AC (au DC upande wowote) kwenye miguu miwili ~ inatoka kama DC kwenye + na −."],
  npn: ["An NPN transistor: a small current into the base (B) lets a much bigger current flow from collector (C) to emitter (E). Always use a base resistor (≈ 1 kΩ).", "Un transistor NPN : un petit courant dans la base (B) laisse passer un courant bien plus grand du collecteur (C) à l'émetteur (E). Toujours une résistance de base (≈ 1 kΩ).", "Transista ya NPN: mkondo mdogo kwenye base (B) unaruhusu mkondo mkubwa zaidi kutoka collector (C) hadi emitter (E). Tumia kipinga cha base (≈ 1 kΩ) kila wakati."],
  pnp: ["A PNP transistor: the mirror of NPN. Pull the base (B) lower than the emitter (E) and current flows from E to C. It switches the + side of a load.", "Un transistor PNP : le miroir du NPN. Tire la base (B) plus bas que l'émetteur (E) et le courant passe de E à C. Il commute le côté + d'une charge.", "Transista ya PNP: kioo cha NPN. Shusha base (B) chini ya emitter (E) na mkondo unapita kutoka E hadi C. Inawasha upande wa + wa mzigo."],
  darlington: ["A Darlington: two transistors in one, so a tiny base current drives a big load. It loses about 1 V, so it gets warmer than a MOSFET.", "Un Darlington : deux transistors en un, un minuscule courant de base pilote une grosse charge. Il perd environ 1 V, donc chauffe plus qu'un MOSFET.", "Darlington: transista mbili kwa moja, mkondo mdogo sana wa base unaendesha mzigo mkubwa. Inapoteza takriban 1 V, kwa hiyo inapata joto zaidi kuliko MOSFET."],
  nmos: ["An N-channel MOSFET: voltage on the gate (G) opens a low-resistance path from drain (D) to source (S). It switches motors, LED strips and heaters on the − side.", "Un MOSFET canal N : une tension sur la grille (G) ouvre un chemin peu résistant du drain (D) à la source (S). Il commute moteurs, rubans LED et chauffages côté −.", "MOSFET ya chaneli N: volti kwenye gate (G) inafungua njia ya upinzani mdogo kutoka drain (D) hadi source (S). Inawasha mota, mikanda ya LED na hita upande wa −."],
  pmos: ["A P-channel MOSFET: pull the gate (G) below the source (S) to turn it on. It switches the + side of a load (high-side switch).", "Un MOSFET canal P : tire la grille (G) sous la source (S) pour l'allumer. Il commute le côté + d'une charge.", "MOSFET ya chaneli P: shusha gate (G) chini ya source (S) kuiwasha. Inawasha upande wa + wa mzigo."],
  igbt: ["An IGBT: a power switch for high voltages (inverters, induction heaters, welders). Its gate needs about 15 V: an Arduino pin alone cannot turn it on.", "Un IGBT : un interrupteur de puissance pour hautes tensions (onduleurs, plaques à induction, soudeuses). Sa grille veut environ 15 V : une broche d'Arduino seule ne suffit pas.", "IGBT: swichi ya nguvu kwa volti za juu (inverta, hita za induction, mashine za kuchomelea). Gate yake inahitaji takriban 15 V: pini ya Arduino peke yake haiwezi kuiwasha."],
  jfet: ["A JFET: already on by itself; a voltage on the gate (G) closes it. Used in quiet audio preamps and simple current sources.", "Un JFET : déjà passant tout seul ; une tension sur la grille (G) le ferme. Utilisé dans les préamplis audio silencieux et les sources de courant.", "JFET: imewashwa yenyewe; volti kwenye gate (G) inaifunga. Inatumika kwenye preamp za sauti tulivu na vyanzo rahisi vya mkondo."],
  opto: ["An optocoupler: an LED inside shines on a light sensor. The two sides share no wire, so a safe 5 V circuit can switch another circuit (even mains) without touching it.", "Un optocoupleur : une LED à l'intérieur éclaire un capteur de lumière. Les deux côtés ne partagent aucun fil : un circuit 5 V sûr peut en commander un autre (même le secteur) sans le toucher.", "Optokapla: LED ndani inamulika kihisi cha mwanga. Pande mbili hazishiriki waya, kwa hiyo saketi salama ya 5 V inaweza kuwasha nyingine (hata umeme wa nyumbani) bila kuigusa."],
  scr: ["A thyristor family part: a short pulse on the gate (G) turns it on, and it stays on until the current stops. Triacs do it both ways (AC dimmers); a diac fires a triac.", "Une pièce de la famille des thyristors : une courte impulsion sur la gâchette (G) l'allume, et il reste allumé jusqu'à ce que le courant s'arrête. Les triacs le font dans les deux sens (variateurs) ; un diac déclenche un triac.", "Kipande cha familia ya thyristor: mpigo mfupi kwenye gate (G) unaiwasha, na inabaki imewaka hadi mkondo usimame. Triac zinafanya hivyo pande zote (vipunguza mwanga); diac inawasha triac."],
};

/** Names and descriptions for the dictionaries. */
export function semiTexts(lang: 0 | 1 | 2): Record<string, string> {
  const out: Record<string, string> = {};
  const word = Object.fromEntries(SEMI_GROUPS.map((g) => [g.id, g.name[lang].replace(/s$/, "").replace(/^Diodes /, "Diode ").replace(/^Transistors /, "Transistor ")])) as Record<SemiGroup, string>;
  for (const s of SEMIS) {
    out[`lab.part.${s.kind}`] = `${s.pn}`;
    out[`lab.about.${s.kind}`] = `${word[s.group]} · ${s.spec}. ${ROLE[s.group][lang]}`;
  }
  return out;
}
