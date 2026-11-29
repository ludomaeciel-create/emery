// The everyday parts: batteries and supplies, LEDs in every colour and size,
// buttons, potentiometers, buzzers and speakers, and the classic DIP chips.
// Each is a "kind" of a part the lab already simulates (battery, led, button,
// pot, buzzer, mod) with its own real values: a coin cell's 15 Ω inside, an
// 8 Ω speaker, a 1 kΩ pot. Logic-gate chips compute; other chips are wiring checks.

import type { ModuleDef } from "./modules";

type T3 = [string, string, string];

// ─── Batteries and supplies ────────────────────────────────────────────────
export type PowerLook = "cell" | "pack" | "coin" | "pouch" | "sla" | "adapter" | "bank";
export type PowerGroup = "cells" | "coin" | "lithium" | "lead" | "supply" | "reg";
export interface Battery { kind: string; pn: string; v: number; r: number; look: PowerLook; group: PowerGroup; mah: number; price: number; dia?: number; len?: number; color?: string; n?: number }

export const POWER_GROUPS: { id: PowerGroup; name: T3 }[] = [
  { id: "cells", name: ["AA, AAA, C, D and packs", "AA, AAA, C, D et packs", "AA, AAA, C, D na vifurushi"] },
  { id: "coin", name: ["Coin and button cells", "Piles bouton", "Betri za sarafu"] },
  { id: "lithium", name: ["Li-ion, LiPo and LiFePO4", "Li-ion, LiPo et LiFePO4", "Li-ion, LiPo na LiFePO4"] },
  { id: "lead", name: ["Lead-acid", "Plomb-acide", "Asidi ya risasi"] },
  { id: "supply", name: ["Adapters and power banks", "Adaptateurs et batteries externes", "Adapta na power bank"] },
  { id: "reg", name: ["Voltage regulators", "Régulateurs de tension", "Vidhibiti vya volti"] },
];

const B: Battery[] = [];
const cell = (kind: string, pn: string, v: number, r: number, mah: number, dia: number, len: number, color: string, price: number, group: PowerGroup = "cells") => B.push({ kind, pn, v, r, look: "cell", group, mah, price, dia, len, color });
cell("aa_alk", "AA alkaline", 1.5, 0.15, 2500, 14.5, 50.5, "#D9A126", 0.4);
cell("aaa_alk", "AAA alkaline", 1.5, 0.2, 1100, 10.5, 44.5, "#D9A126", 0.4);
cell("c_alk", "C alkaline", 1.5, 0.15, 7800, 26.2, 50, "#C0392B", 1.2);
cell("d_alk", "D alkaline", 1.5, 0.15, 15000, 34.2, 61.5, "#C0392B", 1.5);
cell("aa_nimh", "AA NiMH rechargeable", 1.2, 0.03, 2000, 14.5, 50.5, "#2F6FB5", 2);
cell("aaa_nimh", "AAA NiMH rechargeable", 1.2, 0.05, 800, 10.5, 44.5, "#2F6FB5", 1.8);
cell("aa_lith", "AA lithium (L91)", 1.5, 0.1, 3000, 14.5, 50.5, "#7A7F86", 2.5);
cell("li18650_3500", "18650 Li-ion 3500 mAh", 3.7, 0.04, 3500, 18.5, 65, "#3A8C5C", 5, "lithium");
cell("li21700", "21700 Li-ion 5000 mAh", 3.7, 0.02, 5000, 21.5, 70, "#2E5C9E", 6, "lithium");
cell("li26650", "26650 Li-ion", 3.7, 0.03, 5000, 26.5, 65, "#2D2F33", 7, "lithium");
cell("li14500", "14500 Li-ion (AA size)", 3.7, 0.1, 800, 14.5, 50.5, "#7A3FA0", 3, "lithium");
cell("lifepo4_18650", "18650 LiFePO4", 3.2, 0.03, 1500, 18.5, 65, "#3A3D42", 4, "lithium");
cell("lifepo4_32700", "32700 LiFePO4 6 Ah", 3.2, 0.01, 6000, 32.5, 70, "#1F5FA8", 8, "lithium");
const pack = (kind: string, pn: string, n: number, cellV: number, r: number, mah: number, price: number) => B.push({ kind, pn, v: Math.round(n * cellV * 10) / 10, r: r * n, look: "pack", group: "cells", mah, price, n });
pack("pack_1aa", "1 × AA holder", 1, 1.5, 0.15, 2500, 0.8);
pack("pack_3aa", "3 × AA holder (4.5 V)", 3, 1.5, 0.15, 2500, 1.2);
pack("pack_6aa", "6 × AA holder (9 V)", 6, 1.5, 0.15, 2500, 1.6);
pack("pack_4aaa", "4 × AAA holder (6 V)", 4, 1.5, 0.2, 1100, 1.2);
pack("pack_4nimh", "4 × AA NiMH (4.8 V)", 4, 1.2, 0.03, 2000, 9);
pack("pack_6nimh", "NiMH 7.2 V RC pack", 6, 1.2, 0.03, 3000, 15);
pack("pack_8nimh", "NiMH 9.6 V pack", 8, 1.2, 0.03, 2000, 16);
B.push({ kind: "bat9v_lith", pn: "9 V lithium", v: 9, r: 1.5, look: "pack", group: "cells", mah: 1200, price: 6, n: 0 });
B.push({ kind: "bat9v_nimh", pn: "9 V NiMH rechargeable", v: 8.4, r: 1, look: "pack", group: "cells", mah: 250, price: 5, n: 0 });
const coin = (pn: string, v: number, r: number, mah: number, dia: number, price: number) => B.push({ kind: `coin_${pn.toLowerCase()}`, pn, v, r, look: "coin", group: "coin", mah, price, dia });
coin("CR2032", 3, 15, 225, 20, 0.4); coin("CR2025", 3, 18, 160, 20, 0.4); coin("CR2016", 3, 25, 90, 20, 0.4); coin("CR1220", 3, 40, 40, 12.5, 0.6); coin("CR2450", 3, 10, 600, 24.5, 0.8);
coin("CR123A", 3, 0.3, 1500, 17, 2.5); coin("LR44", 1.5, 10, 150, 11.6, 0.2); coin("LR41", 1.5, 15, 40, 7.9, 0.2); coin("LIR2032", 3.7, 20, 40, 20, 1.5);
const pouch = (s: number, mah: number, c: number, price: number) => B.push({ kind: `lipo${s}s_${mah}`, pn: `LiPo ${s}S ${mah} mAh${c ? ` ${c}C` : ""}`, v: Math.round(s * 3.7 * 10) / 10, r: s * (0.5 / (mah / 1000) / Math.max(1, c / 10)) * 0.1, look: "pouch", group: "lithium", mah, price, n: s });
pouch(1, 150, 0, 3); pouch(1, 500, 0, 4); pouch(1, 1000, 0, 5); pouch(1, 2000, 0, 7); pouch(1, 3000, 0, 9);
pouch(2, 1000, 25, 12); pouch(2, 2200, 30, 16); pouch(3, 1500, 45, 20); pouch(3, 2200, 30, 22); pouch(3, 5000, 50, 40);
pouch(4, 1500, 100, 28); pouch(4, 5000, 50, 60); pouch(6, 1300, 100, 45); pouch(6, 5000, 50, 90);
B.push({ kind: "lifepo4_4s", pn: "LiFePO4 12.8 V 6 Ah", v: 12.8, r: 0.05, look: "sla", group: "lithium", mah: 6000, price: 45, color: "#1F5FA8" });
const sla = (v: number, ah: number, price: number) => B.push({ kind: `sla${v}v_${String(ah).replace(".", "")}ah`, pn: `Lead-acid ${v} V ${ah} Ah`, v, r: 0.05 * (v / 6) / Math.max(1, ah / 4), look: "sla", group: "lead", mah: ah * 1000, price });
sla(6, 4.5, 8); sla(6, 12, 15); sla(12, 1.3, 12); sla(12, 7.2, 18); sla(12, 12, 28); sla(12, 18, 40);
const adapter = (v: number, a: number, price: number) => B.push({ kind: `adapter_${v}v${String(a).replace(".", "")}a`, pn: `Wall adapter ${v} V ${a} A`, v, r: 0.5 / a, look: "adapter", group: "supply", mah: 0, price });
adapter(5, 2, 4); adapter(6, 1, 4); adapter(9, 1, 5); adapter(9, 2, 6); adapter(12, 1, 5); adapter(12, 2, 7); adapter(12, 5, 12); adapter(24, 2, 12);
B.push({ kind: "powerbank", pn: "USB power bank 10000 mAh", v: 5, r: 0.15, look: "bank", group: "supply", mah: 10000, price: 15 });
B.push({ kind: "usb5v", pn: "USB 5 V cable (from a computer)", v: 5, r: 0.5, look: "adapter", group: "supply", mah: 0, price: 2 });
B.push({ kind: "solar6v", pn: "Solar panel 6 V 1 W", v: 6, r: 30, look: "sla", group: "supply", mah: 0, price: 5, color: "#1A2A55" });
export const BATTERIES = B;
const BAT_BY = new Map(B.map((b) => [b.kind, b]));
export const batteryDef = (kind: string | undefined) => (kind ? BAT_BY.get(kind) : undefined);

// ─── LEDs, buttons, pots, sound ────────────────────────────────────────────
/** New LED colours (the five first colours are on the shelf already) and their forward voltage. */
export const LED_EXTRA: { id: string; color: string; vf: number; name: T3 }[] = [
  { id: "orange", color: "#FF7A1A", vf: 2.0, name: ["orange", "orange", "chungwa"] },
  { id: "amber", color: "#FFB000", vf: 2.0, name: ["amber", "ambre", "kahawia-njano"] },
  { id: "pink", color: "#FF5FA8", vf: 3.0, name: ["pink", "rose", "waridi"] },
  { id: "purple", color: "#9A4DFF", vf: 3.1, name: ["purple", "violet", "zambarau"] },
  { id: "uv", color: "#6A3DFF", vf: 3.3, name: ["ultraviolet", "ultraviolet", "urujuani"] },
  { id: "warm", color: "#FFE0A8", vf: 3.0, name: ["warm white", "blanc chaud", "nyeupe ya joto"] },
  { id: "cyan", color: "#2FE0E0", vf: 3.0, name: ["cyan", "cyan", "samawati"] },
  { id: "ir", color: "#5A2030", vf: 1.3, name: ["infrared (invisible)", "infrarouge (invisible)", "infrared (haionekani)"] },
];
export const LED_SIZES: { id: string; mm: number; scale: number }[] = [{ id: "led3", mm: 3, scale: 0.62 }, { id: "led10", mm: 10, scale: 1.9 }];
export const ledScale = (kind: string | undefined) => LED_SIZES.find((s) => s.id === kind)?.scale ?? 1;

export const BUTTON_CAPS: { id: string; color: string; name: T3 }[] = [
  { id: "btn_red", color: "#D62F3A", name: ["red", "rouge", "nyekundu"] },
  { id: "btn_blue", color: "#2E68C9", name: ["blue", "bleu", "bluu"] },
  { id: "btn_yellow", color: "#F2C230", name: ["yellow", "jaune", "njano"] },
  { id: "btn_green", color: "#22A35A", name: ["green", "vert", "kijani"] },
  { id: "btn_white", color: "#EDEDE8", name: ["white", "blanc", "nyeupe"] },
  { id: "btn_black", color: "#1B1C1F", name: ["black", "noir", "nyeusi"] },
];
export const buttonCap = (kind: string | undefined) => BUTTON_CAPS.find((b) => b.id === kind)?.color;

/** Potentiometers and trimmers: their total resistance. */
export const POTS: { kind: string; ohms: number; trim: boolean; price: number }[] = [
  ...[1e3, 2e3, 5e3, 20e3, 50e3, 100e3, 250e3, 500e3, 1e6].map((o) => ({ kind: `pot_${short(o)}`, ohms: o, trim: false, price: 0.6 })),
  ...[100, 1e3, 5e3, 10e3, 50e3, 100e3, 1e6].map((o) => ({ kind: `trim_${short(o)}`, ohms: o, trim: true, price: 0.3 })),
];
function short(o: number) { return o >= 1e6 ? `${o / 1e6}M` : o >= 1e3 ? `${o / 1e3}k` : `${o}`; }
export const potOhms = (kind: string | undefined) => POTS.find((p) => p.kind === kind)?.ohms ?? 10_000;
export const isTrimmer = (kind: string | undefined) => !!POTS.find((p) => p.kind === kind)?.trim;

/** Buzzers and speakers: active ones beep by themselves, passive ones play tone(). */
export const SOUNDS: { kind: string; pn: string; passive: boolean; ohms: number; look: "buzzer" | "disc" | "speaker"; dia: number; price: number }[] = [
  { kind: "bz_active3v", pn: "Active buzzer 3 V", passive: false, ohms: 120, look: "buzzer", dia: 12, price: 0.4 },
  { kind: "bz_active12v", pn: "Active buzzer 12 V", passive: false, ohms: 500, look: "buzzer", dia: 12, price: 0.5 },
  { kind: "bz_passive_mag", pn: "Passive magnetic buzzer 16 Ω", passive: true, ohms: 16, look: "buzzer", dia: 12, price: 0.4 },
  { kind: "bz_alarm", pn: "Loud alarm buzzer 12 V (95 dB)", passive: false, ohms: 400, look: "buzzer", dia: 23, price: 1.5 },
  { kind: "pz_disc20", pn: "Piezo disc 20 mm", passive: true, ohms: 50_000, look: "disc", dia: 20, price: 0.2 },
  { kind: "pz_disc27", pn: "Piezo disc 27 mm", passive: true, ohms: 50_000, look: "disc", dia: 27, price: 0.2 },
  { kind: "pz_disc35", pn: "Piezo disc 35 mm", passive: true, ohms: 50_000, look: "disc", dia: 35, price: 0.3 },
  { kind: "spk_8r_25", pn: "Speaker 8 Ω 0.25 W 28 mm", passive: true, ohms: 8, look: "speaker", dia: 28, price: 0.6 },
  { kind: "spk_8r_05", pn: "Speaker 8 Ω 0.5 W 40 mm", passive: true, ohms: 8, look: "speaker", dia: 40, price: 0.8 },
  { kind: "spk_8r_1", pn: "Speaker 8 Ω 1 W 40 mm", passive: true, ohms: 8, look: "speaker", dia: 40, price: 1 },
  { kind: "spk_8r_2", pn: "Speaker 8 Ω 2 W 40 mm", passive: true, ohms: 8, look: "speaker", dia: 40, price: 1.5 },
  { kind: "spk_4r_3", pn: "Speaker 4 Ω 3 W 40 mm", passive: true, ohms: 4, look: "speaker", dia: 40, price: 1.8 },
  { kind: "spk_8r_3", pn: "Speaker 8 Ω 3 W 52 mm", passive: true, ohms: 8, look: "speaker", dia: 52, price: 2.5 },
  { kind: "spk_8r_5", pn: "Speaker 8 Ω 5 W 78 mm", passive: true, ohms: 8, look: "speaker", dia: 78, price: 4 },
];
export const soundDef = (kind: string | undefined) => SOUNDS.find((s) => s.kind === kind);

/** E12 resistors from 1 Ω to 10 MΩ (the first fourteen are on the shelf already). */
export const E12_OHMS: number[] = [];
for (let dec = 1; dec <= 1e6; dec *= 10) for (const m of [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]) E12_OHMS.push(Math.round(m * dec * 10) / 10);
E12_OHMS.push(1e7);

// ─── Chips (DIP) ───────────────────────────────────────────────────────────
export type ChipGroup = "logic" | "timer" | "opamp" | "counter" | "driver" | "mcu" | "interface";
export const CHIP_GROUPS: { id: ChipGroup; name: T3 }[] = [
  { id: "logic", name: ["Logic gates (74HC, 74LS, CD4000)", "Portes logiques (74HC, 74LS, CD4000)", "Milango ya mantiki (74HC, 74LS, CD4000)"] },
  { id: "timer", name: ["Timers (555)", "Temporisateurs (555)", "Vipima muda (555)"] },
  { id: "opamp", name: ["Op-amps and comparators", "Amplis op et comparateurs", "Op-amp na vilinganishi"] },
  { id: "counter", name: ["Counters, latches and shift registers", "Compteurs, bascules et registres", "Vihesabu, latch na rejista"] },
  { id: "driver", name: ["Motor, LED and audio drivers", "Drivers moteur, LED et audio", "Viendeshaji vya mota, LED na sauti"] },
  { id: "mcu", name: ["Microcontrollers", "Microcontrôleurs", "Vidhibiti vidogo"] },
  { id: "interface", name: ["Interface, memory and converters", "Interface, mémoire et convertisseurs", "Kiolesura, kumbukumbu na vibadilishaji"] },
];

export type GateFn = "nand" | "nor" | "not" | "and" | "or" | "xor" | "xnor";
const GATE: Record<GateFn, (x: boolean[]) => boolean> = {
  nand: (x) => !x.every(Boolean), nor: (x) => !x.some(Boolean), not: (x) => !x[0], and: (x) => x.every(Boolean), or: (x) => x.some(Boolean), xor: (x) => x[0] !== x[1], xnor: (x) => x[0] === x[1],
};
export const gateOut = (fn: GateFn, inputs: boolean[]) => GATE[fn](inputs);

const GATE_WHAT: Record<GateFn, T3> = {
  nand: ["4 NAND gates: Y is LOW only when A and B are both HIGH", "4 portes NAND : Y est LOW seulement si A et B sont HIGH", "Milango 4 ya NAND: Y ni LOW pale tu A na B zote ni HIGH"],
  nor: ["4 NOR gates: Y is HIGH only when A and B are both LOW", "4 portes NOR : Y est HIGH seulement si A et B sont LOW", "Milango 4 ya NOR: Y ni HIGH pale tu A na B zote ni LOW"],
  not: ["6 inverters (NOT): Y is the opposite of A", "6 inverseurs (NON) : Y est l'inverse de A", "Vigeuzi 6 (NOT): Y ni kinyume cha A"],
  and: ["4 AND gates: Y is HIGH when A and B are both HIGH", "4 portes ET : Y est HIGH quand A et B sont HIGH", "Milango 4 ya AND: Y ni HIGH A na B zote zikiwa HIGH"],
  or: ["4 OR gates: Y is HIGH when A or B is HIGH", "4 portes OU : Y est HIGH quand A ou B est HIGH", "Milango 4 ya OR: Y ni HIGH A au B ikiwa HIGH"],
  xor: ["4 XOR gates: Y is HIGH when A and B are different", "4 portes OU exclusif : Y est HIGH quand A et B sont différents", "Milango 4 ya XOR: Y ni HIGH A na B zikiwa tofauti"],
  xnor: ["4 XNOR gates: Y is HIGH when A and B are the same", "4 portes XNOR : Y est HIGH quand A et B sont pareils", "Milango 4 ya XNOR: Y ni HIGH A na B zikiwa sawa"],
};
const SIM_NOTE: T3 = ["Simulated: wire VCC and GND, drive the inputs from Arduino pins and read Y (an unconnected input counts as LOW).", "Simulé : branche VCC et GND, pilote les entrées avec l'Arduino et lis Y (une entrée non branchée compte comme LOW).", "Imeigwa: unganisha VCC na GND, endesha pembejeo kwa pini za Arduino na usome Y (pembejeo isiyounganishwa ni LOW)."];
const WIRE_NOTE: T3 = ["In the lab its wiring and power are checked; what it does inside is not simulated yet.", "Dans le labo, son câblage et son alimentation sont vérifiés ; son fonctionnement interne n'est pas encore simulé.", "Kwenye maabara nyaya na umeme wake hukaguliwa; kazi yake ya ndani bado haijaigwa."];

// 14-pin gate pinouts, pin 1 to 14.
const QUAD = ["1A", "1B", "1Y", "2A", "2B", "2Y", "GND", "3Y", "3A", "3B", "4Y", "4A", "4B", "VCC"];
const QUAD_NOR = ["1Y", "1A", "1B", "2Y", "2A", "2B", "GND", "3A", "3B", "3Y", "4A", "4B", "4Y", "VCC"];
const HEX = ["1A", "1Y", "2A", "2Y", "3A", "3Y", "GND", "4Y", "4A", "5Y", "5A", "6Y", "6A", "VDD"];
const CD = ["1A", "1B", "1Y", "2Y", "2A", "2B", "GND", "3A", "3B", "3Y", "4Y", "4A", "4B", "VDD"];

export type ChipDef = ModuleDef & { chipGroup: ChipGroup };
const chips: ChipDef[] = [];
function chip(kind: string, pn: string, group: ChipGroup, pins: string[], price: number, what: T3, extra: Partial<ModuleDef> = {}) {
  const n = pins.length;
  const sim = !!extra.logic;
  chips.push({
    kind, look: "dip", dip: true, marking: pn, pcb: "#16181B", w: (n / 2) * 2.54 + 1, d: 6.5, pins, price,
    powered: pins.includes("GND") && pins.some((p) => ["VCC", "VDD", "VS", "V+"].includes(p)),
    search: `${pn} DIP-${n}`, tags: `${pn} ${group} chip puce ic dip ${n}`.toLowerCase(),
    name: [pn, pn, pn], about: [0, 1, 2].map((i) => `${what[i]}. ${(sim ? SIM_NOTE : WIRE_NOTE)[i]}`) as T3,
    wiringOnly: !sim && !extra.i2c, chipGroup: group, board: undefined, ...extra,
  } as ChipDef);
}
const gateChip = (kind: string, pn: string, fn: GateFn, pins: string[], price: number) => {
  const outs = pins.filter((p) => /Y$/.test(p));
  const gates = outs.map((y) => [...pins.filter((p) => p !== y && p.startsWith(y[0]) && !/Y$/.test(p)), y]);
  chip(kind, pn, "logic", pins, price, GATE_WHAT[fn], { logic: { fn, gates } });
};
for (const fam of ["74HC", "74LS", "74HCT"]) {
  const pr = fam === "74LS" ? 0.5 : 0.3;
  gateChip(`ic_${fam.toLowerCase()}00`, `${fam}00`, "nand", QUAD, pr);
  gateChip(`ic_${fam.toLowerCase()}02`, `${fam}02`, "nor", QUAD_NOR, pr);
  gateChip(`ic_${fam.toLowerCase()}04`, `${fam}04`, "not", HEX.map((p) => (p === "VDD" ? "VCC" : p)), pr);
  gateChip(`ic_${fam.toLowerCase()}08`, `${fam}08`, "and", QUAD, pr);
  gateChip(`ic_${fam.toLowerCase()}14`, `${fam}14 (Schmitt)`, "not", HEX.map((p) => (p === "VDD" ? "VCC" : p)), pr);
  gateChip(`ic_${fam.toLowerCase()}32`, `${fam}32`, "or", QUAD, pr);
  gateChip(`ic_${fam.toLowerCase()}86`, `${fam}86`, "xor", QUAD, pr);
}
gateChip("ic_74hc7266", "74HC7266", "xnor", QUAD, 0.5);
gateChip("ic_cd4001", "CD4001", "nor", CD, 0.3);
gateChip("ic_cd4011", "CD4011", "nand", CD, 0.3);
gateChip("ic_cd4069", "CD4069", "not", HEX, 0.3);
gateChip("ic_cd4070", "CD4070", "xor", CD, 0.3);
gateChip("ic_cd4071", "CD4071", "or", CD, 0.3);
gateChip("ic_cd4077", "CD4077", "xnor", CD, 0.4);
gateChip("ic_cd4081", "CD4081", "and", CD, 0.3);
gateChip("ic_cd4093", "CD4093 (Schmitt)", "nand", CD, 0.3);
gateChip("ic_cd40106", "CD40106 (Schmitt)", "not", HEX, 0.3);

const W = (en: string, fr: string, sw: string): T3 => [en, fr, sw];
const P555 = ["GND", "TRIG", "OUT", "RESET", "CTRL", "THR", "DIS", "VCC"];
chip("ic_ne555", "NE555", "timer", P555, 0.2, W("The famous 555 timer: blinks, beeps and makes delays with two resistors and a capacitor", "Le célèbre temporisateur 555 : clignote, bipe et fait des délais avec deux résistances et un condensateur", "Kipima muda maarufu 555: huwaka-zima, hulia na kuchelewesha kwa vipinga viwili na kapasita"));
chip("ic_tlc555", "TLC555 (CMOS)", "timer", P555, 0.6, W("CMOS 555 timer: same pins, much less current, works from 2 V", "Temporisateur 555 CMOS : mêmes broches, beaucoup moins de courant, dès 2 V", "Kipima muda 555 cha CMOS: pini zile zile, mkondo mdogo sana, kuanzia 2 V"));
chip("ic_icm7555", "ICM7555", "timer", P555, 0.8, W("CMOS 555 timer", "Temporisateur 555 CMOS", "Kipima muda 555 cha CMOS"));
chip("ic_ne556", "NE556 (dual 555)", "timer", ["DIS1", "THR1", "CTRL1", "RESET1", "OUT1", "TRIG1", "GND", "TRIG2", "OUT2", "RESET2", "CTRL2", "THR2", "DIS2", "VCC"], 0.4, W("Two 555 timers in one chip", "Deux temporisateurs 555 dans une puce", "Vipima muda viwili vya 555 kwenye chipu moja"));
const DUAL = ["OUT1", "IN1-", "IN1+", "GND", "IN2+", "IN2-", "OUT2", "VCC"];
const SINGLE = ["NULL1", "IN-", "IN+", "GND", "NULL2", "OUT", "VCC", "NC"];
const QUADOA = ["OUT1", "IN1-", "IN1+", "VCC", "IN2+", "IN2-", "OUT2", "OUT3", "IN3-", "IN3+", "GND", "IN4+", "IN4-", "OUT4"];
const OA = W("Op-amp: amplifies the difference between its + and − inputs", "Ampli op : amplifie la différence entre ses entrées + et −", "Op-amp: hukuza tofauti kati ya pembejeo zake + na −");
const CMP = W("Comparator: its output switches when IN+ goes above IN− (open collector: add a pull-up)", "Comparateur : sa sortie bascule quand IN+ passe au-dessus de IN− (collecteur ouvert : ajoute une résistance de rappel)", "Kilinganishi: matokeo yake hubadilika IN+ ikipita IN− (open collector: ongeza kipinga cha pull-up)");
for (const [k, pn, pins, w, pr] of [["lm358", "LM358", DUAL, OA, 0.2], ["lm2904", "LM2904", DUAL, OA, 0.2], ["tl072", "TL072", DUAL, OA, 0.3], ["tl082", "TL082", DUAL, OA, 0.3], ["ne5532", "NE5532", DUAL, OA, 0.4], ["mcp6002", "MCP6002 (rail-to-rail)", DUAL, OA, 0.5], ["opa2134", "OPA2134 (audio)", DUAL, OA, 3], ["lm393", "LM393", DUAL, CMP, 0.2], ["lm741", "LM741", SINGLE, OA, 0.3], ["tl071", "TL071", SINGLE, OA, 0.3], ["op07", "OP07 (precision)", SINGLE, OA, 0.6], ["ca3140", "CA3140", SINGLE, OA, 0.8], ["lm311", "LM311", SINGLE, CMP, 0.4], ["lm324", "LM324", QUADOA, OA, 0.3], ["tl074", "TL074", QUADOA, OA, 0.4], ["tl084", "TL084", QUADOA, OA, 0.4], ["mcp6004", "MCP6004", QUADOA, OA, 0.6]] as const)
  chip(`ic_${k}`, pn, "opamp", [...pins], pr, w);
chip("ic_lm339", "LM339", "opamp", ["OUT2", "OUT1", "VCC", "IN1-", "IN1+", "IN2-", "IN2+", "IN3-", "IN3+", "IN4-", "IN4+", "GND", "OUT4", "OUT3"], 0.3, CMP);
chip("ic_lm386", "LM386", "driver", ["GAIN1", "IN-", "IN+", "GND", "VOUT", "VS", "BYPASS", "GAIN8"], 0.3, W("Small audio amplifier: drives an 8 Ω speaker (about 0.5 W)", "Petit amplificateur audio : pilote un haut-parleur 8 Ω (environ 0,5 W)", "Amplifaya ndogo ya sauti: huendesha spika ya 8 Ω (takriban 0.5 W)"));
chip("ic_l293d", "L293D", "driver", ["EN1", "IN1", "OUT1", "GND", "GND2", "OUT2", "IN2", "VS", "EN2", "IN3", "OUT3", "GND3", "GND4", "OUT4", "IN4", "VCC"], 1.5, W("Two H-bridges: 2 DC motors forward and back, 600 mA each", "Deux ponts en H : 2 moteurs DC en avant et en arrière, 600 mA chacun", "H-bridge mbili: mota 2 za DC mbele na nyuma, 600 mA kila moja"));
chip("ic_sn754410", "SN754410", "driver", ["EN1", "IN1", "OUT1", "GND", "GND2", "OUT2", "IN2", "VS", "EN2", "IN3", "OUT3", "GND3", "GND4", "OUT4", "IN4", "VCC"], 2, W("Two H-bridges, 1 A each (L293D's stronger twin)", "Deux ponts en H, 1 A chacun (le jumeau plus fort du L293D)", "H-bridge mbili, 1 A kila moja (pacha mwenye nguvu wa L293D)"));
chip("ic_uln2003", "ULN2003A", "driver", ["IN1", "IN2", "IN3", "IN4", "IN5", "IN6", "IN7", "GND", "COM", "OUT7", "OUT6", "OUT5", "OUT4", "OUT3", "OUT2", "OUT1"], 0.3, W("7 Darlington switches to GND, 500 mA each: relays, steppers, lamps", "7 interrupteurs Darlington vers GND, 500 mA chacun : relais, moteurs pas à pas, lampes", "Swichi 7 za Darlington kwenda GND, 500 mA kila moja: releji, mota za hatua, taa"));
chip("ic_uln2803", "ULN2803A", "driver", ["IN1", "IN2", "IN3", "IN4", "IN5", "IN6", "IN7", "IN8", "GND", "COM", "OUT8", "OUT7", "OUT6", "OUT5", "OUT4", "OUT3", "OUT2", "OUT1"], 0.5, W("8 Darlington switches to GND", "8 interrupteurs Darlington vers GND", "Swichi 8 za Darlington kwenda GND"));
chip("ic_max7219", "MAX7219", "driver", ["DIN", "DIG0", "DIG4", "GND", "DIG6", "DIG2", "DIG3", "DIG7", "GND2", "DIG5", "DIG1", "LOAD", "CLK", "SEGA", "SEGF", "SEGB", "SEGG", "ISET", "VCC", "SEGC", "SEGE", "SEGDP", "SEGD", "DOUT"], 2, W("Drives 64 LEDs or 8 digits from 3 pins", "Pilote 64 LED ou 8 chiffres avec 3 broches", "Huendesha LED 64 au tarakimu 8 kwa pini 3"));
chip("ic_74hc165", "74HC165", "counter", ["SH/LD", "CLK", "E", "F", "G", "H", "QH'", "GND", "QH", "SER", "A", "B", "C", "D", "CLKINH", "VCC"], 0.3, W("8 more inputs into 3 Arduino pins (parallel in, serial out)", "8 entrées de plus sur 3 broches Arduino (entrée parallèle, sortie série)", "Pembejeo 8 zaidi kwenye pini 3 za Arduino"));
chip("ic_74hc138", "74HC138", "counter", ["A", "B", "C", "G2A", "G2B", "G1", "Y7", "GND", "Y6", "Y5", "Y4", "Y3", "Y2", "Y1", "Y0", "VCC"], 0.3, W("3-to-8 decoder: picks one of 8 outputs", "Décodeur 3 vers 8 : choisit une sortie parmi 8", "Kifasiri 3 hadi 8: huchagua tokeo moja kati ya 8"));
chip("ic_74hc161", "74HC161", "counter", ["CLR", "CLK", "A", "B", "C", "D", "ENP", "GND", "LOAD", "ENT", "QD", "QC", "QB", "QA", "RCO", "VCC"], 0.4, W("4-bit binary counter", "Compteur binaire 4 bits", "Kihesabu cha biti 4"));
chip("ic_74hc74", "74HC74", "counter", ["1CLR", "1D", "1CLK", "1PRE", "1Q", "1Q'", "GND", "2Q'", "2Q", "2PRE", "2CLK", "2D", "2CLR", "VCC"], 0.3, W("Two D flip-flops: remember one bit each", "Deux bascules D : retiennent un bit chacune", "Flip-flop mbili za D: kila moja hukumbuka biti moja"));
chip("ic_74hc125", "74HC125", "counter", ["1OE", "1A", "1Y", "2OE", "2A", "2Y", "GND", "3Y", "3A", "3OE", "4Y", "4A", "4OE", "VCC"], 0.3, W("4 buffers with enable (tri-state)", "4 tampons avec validation (trois états)", "Bafa 4 zenye kuwezesha (hali-tatu)"));
chip("ic_74hc245", "74HC245", "counter", ["DIR", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "GND", "B8", "B7", "B6", "B5", "B4", "B3", "B2", "B1", "OE", "VCC"], 0.4, W("8-bit bus transceiver", "Émetteur-récepteur de bus 8 bits", "Kipitishi cha basi ya biti 8"));
chip("ic_74hc573", "74HC573", "counter", ["OE", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "GND", "LE", "Q7", "Q6", "Q5", "Q4", "Q3", "Q2", "Q1", "Q0", "VCC"], 0.4, W("8-bit latch: holds 8 outputs", "Verrou 8 bits : garde 8 sorties", "Latch ya biti 8: hushikilia matokeo 8"));
chip("ic_cd4017", "CD4017", "counter", ["Q5", "Q1", "Q0", "Q2", "Q6", "Q7", "Q3", "GND", "Q8", "Q4", "Q9", "CO", "CLK", "EN", "RST", "VDD"], 0.3, W("Decade counter: lights 10 outputs one after another (LED chaser with a 555)", "Compteur décimal : allume 10 sorties l'une après l'autre (chenillard avec un 555)", "Kihesabu cha kumi: huwasha matokeo 10 moja baada ya jingine (pamoja na 555)"));
chip("ic_cd4013", "CD4013", "counter", ["Q1", "Q1'", "CLK1", "RST1", "D1", "SET1", "GND", "SET2", "D2", "CLK2", "RST2", "Q2'", "Q2", "VDD"], 0.3, W("Two D flip-flops (toggle a lamp with one button)", "Deux bascules D (allume/éteint une lampe avec un bouton)", "Flip-flop mbili za D (washa/zima taa kwa kitufe kimoja)"));
chip("ic_cd4511", "CD4511", "counter", ["B", "C", "LT", "BL", "LE", "D", "A", "GND", "e", "d", "c", "b", "a", "g", "f", "VDD"], 0.3, W("BCD to 7-segment decoder: 4 pins show a digit", "Décodeur BCD vers 7 segments : 4 broches affichent un chiffre", "Kifasiri BCD kwa sehemu 7: pini 4 zinaonyesha tarakimu"));
chip("ic_cd4051", "CD4051", "interface", ["X4", "X6", "X", "X7", "X5", "INH", "VEE", "GND", "C", "B", "A", "X3", "X0", "X1", "X2", "VDD"], 0.3, W("8-channel analog switch: one Arduino pin reads 8 sensors", "Commutateur analogique 8 voies : une broche lit 8 capteurs", "Swichi ya analogi ya njia 8: pini moja husoma vihisi 8"));
chip("ic_74hc4051", "74HC4051", "interface", ["Y4", "Y6", "Z", "Y7", "Y5", "E", "VEE", "GND", "S2", "S1", "S0", "Y3", "Y0", "Y1", "Y2", "VCC"], 0.3, W("8-channel analog multiplexer", "Multiplexeur analogique 8 voies", "Multiplexer ya analogi ya njia 8"));
chip("ic_cd4066", "CD4066", "interface", ["1A", "1B", "2B", "2A", "2C", "3C", "GND", "3A", "3B", "4B", "4A", "4C", "1C", "VDD"], 0.3, W("4 analog switches the Arduino can open and close", "4 interrupteurs analogiques pilotés par l'Arduino", "Swichi 4 za analogi ambazo Arduino inaweza kufungua na kufunga"));
chip("ic_max232", "MAX232", "interface", ["C1+", "V+", "C1-", "C2+", "C2-", "V-", "T2OUT", "R2IN", "R2OUT", "T2IN", "T1IN", "R1OUT", "R1IN", "T1OUT", "GND", "VCC"], 0.5, W("RS-232 level converter (old serial ports)", "Convertisseur de niveaux RS-232 (anciens ports série)", "Kibadilishaji kiwango cha RS-232 (porti za zamani)"));
chip("ic_mcp3008", "MCP3008", "interface", ["CH0", "CH1", "CH2", "CH3", "CH4", "CH5", "CH6", "CH7", "GND", "CS", "DIN", "DOUT", "CLK", "AGND", "VREF", "VDD"], 2.5, W("8-channel 10-bit ADC over SPI (analog inputs for a Raspberry Pi)", "CAN 10 bits 8 voies en SPI (entrées analogiques pour Raspberry Pi)", "ADC ya biti 10 ya njia 8 kwa SPI"));
chip("ic_pcf8574", "PCF8574 (DIP)", "interface", ["A0", "A1", "A2", "P0", "P1", "P2", "P3", "GND", "P4", "P5", "P6", "P7", "INT", "SCL", "SDA", "VDD"], 1, W("8 I/O pins over I2C (address 0x20)", "8 broches d'E/S en I2C (adresse 0x20)", "Pini 8 za I/O kwa I2C (anwani 0x20)"), { i2c: { addr: 0x20 } });
chip("ic_24lc256", "24LC256", "interface", ["A0", "A1", "A2", "GND", "SDA", "SCL", "WP", "VCC"], 0.6, W("32 KB EEPROM memory over I2C (address 0x50)", "Mémoire EEPROM 32 Ko en I2C (adresse 0x50)", "Kumbukumbu ya EEPROM 32 KB kwa I2C (anwani 0x50)"), { i2c: { addr: 0x50 } });
chip("ic_ds1307", "DS1307 (DIP)", "interface", ["X1", "X2", "VBAT", "GND", "SDA", "SCL", "SQW", "VCC"], 1.2, W("Real-time clock chip over I2C (add a 32.768 kHz crystal)", "Puce horloge temps réel en I2C (ajoute un quartz 32,768 kHz)", "Chipu ya saa halisi kwa I2C (ongeza kristali 32.768 kHz)"), { i2c: { addr: 0x68 } });
chip("ic_mc34063", "MC34063", "interface", ["SWC", "SWE", "CT", "GND", "CMP", "VCC", "IPK", "DRC"], 0.3, W("Switching regulator chip: step-up, step-down or inverting", "Puce de régulateur à découpage : élévateur, abaisseur ou inverseur", "Chipu ya kidhibiti cha kubadilisha: kupandisha, kushusha au kugeuza"));
chip("ic_atmega328p", "ATmega328P-PU", "mcu", ["RESET", "D0", "D1", "D2", "D3", "D4", "VCC", "GND", "XTAL1", "XTAL2", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13", "AVCC", "AREF", "GND2", "A0", "A1", "A2", "A3", "A4", "A5"], 3, W("The Arduino Uno's own brain: build an Arduino on a breadboard (16 MHz crystal + two 22 pF)", "Le cerveau de l'Arduino Uno : fais un Arduino sur une plaque (quartz 16 MHz + deux 22 pF)", "Ubongo wa Arduino Uno: jenga Arduino kwenye ubao (kristali 16 MHz + 22 pF mbili)"));
chip("ic_attiny85", "ATtiny85", "mcu", ["PB5", "PB3", "PB4", "GND", "PB0", "PB1", "PB2", "VCC"], 1.5, W("Tiny 8-pin microcontroller, programmable with an Arduino as ISP", "Mini microcontrôleur 8 broches, programmable avec un Arduino comme ISP", "Kidhibiti kidogo cha pini 8, kinapangwa kwa Arduino kama ISP"));
chip("ic_attiny84", "ATtiny84", "mcu", ["VCC", "PB0", "PB1", "PB3", "PB2", "PA7", "PA6", "PA5", "PA4", "PA3", "PA2", "PA1", "PA0", "GND"], 1.8, W("14-pin microcontroller with 11 I/O pins", "Microcontrôleur 14 broches avec 11 E/S", "Kidhibiti cha pini 14 chenye I/O 11"));
chip("ic_atmega1284p", "ATmega1284P", "mcu", Array.from({ length: 40 }, (_, i) => (i === 9 ? "VCC" : i === 10 ? "GND" : i === 30 ? "GND2" : `P${i + 1}`)), 6, W("Big 40-pin AVR: 128 KB flash, 32 I/O", "Gros AVR 40 broches : 128 Ko de flash, 32 E/S", "AVR kubwa ya pini 40: flash 128 KB, I/O 32"));

export const CHIP_MODULES: ChipDef[] = chips;

/** Names and "about" texts for the shelf, in English, French and Swahili. */
export function everydayTexts(lang: 0 | 1 | 2): Record<string, string> {
  const o: Record<string, string> = {};
  const V = (v: number) => (lang === 1 ? String(v).replace(".", ",") : String(v));
  const BW: Record<PowerLook, T3> = {
    cell: ["A single cell: use it in a holder", "Un seul élément : à mettre dans un support", "Seli moja: itumie kwenye kishikio"],
    pack: ["A battery pack with its holder and leads", "Un pack de piles avec son support et ses fils", "Kifurushi cha betri na kishikio na nyaya zake"],
    coin: ["Coin cell: a tiny battery for clocks and small LEDs; about 15 Ω inside, so it cannot drive a motor", "Pile bouton : minuscule pile pour horloges et petites LED ; environ 15 Ω interne, elle ne peut pas faire tourner un moteur", "Betri ya sarafu: betri ndogo kwa saa na LED ndogo; takriban 15 Ω ndani, haiwezi kuendesha mota"],
    pouch: ["Lithium-polymer pack: light and strong (drones, robots). Never short it or let it run flat", "Pack lithium-polymère : léger et puissant (drones, robots). Ne le court-circuite jamais, ne le vide pas à fond", "Kifurushi cha lithium-polymer: nyepesi na nguvu (droni, roboti). Usiifupishe wala kuimaliza kabisa"],
    sla: ["Sealed rechargeable battery: heavy, cheap and strong", "Batterie rechargeable étanche : lourde, bon marché et puissante", "Betri iliyofungwa inayochajika: nzito, rahisi na yenye nguvu"],
    adapter: ["Plugs into the wall (or a computer) and gives a steady voltage", "Se branche au mur (ou à un ordinateur) et donne une tension stable", "Huchomekwa ukutani (au kompyuta) na kutoa volti thabiti"],
    bank: ["USB power bank: 5 V for hours", "Batterie externe USB : 5 V pendant des heures", "Power bank ya USB: 5 V kwa saa nyingi"],
  };
  const inside: T3 = ["inside", "interne", "ndani"];
  for (const b of B) {
    o[`lab.part.${b.kind}`] = b.pn;
    o[`lab.about.${b.kind}`] = `${V(b.v)} V${b.mah ? ` · ${b.mah} mAh` : ""} · ${V(Math.round(b.r * 100) / 100)} Ω ${inside[lang]}. ${BW[b.look][lang]}.`;
  }
  const potW: T3 = ["Potentiometer", "Potentiomètre", "Potentiometa"], trimW: T3 = ["Trimmer potentiometer", "Potentiomètre d'ajustage", "Potentiometa ya kurekebisha"];
  for (const p of POTS) {
    o[`lab.part.${p.kind}`] = `${(p.trim ? trimW : potW)[lang]} ${short(p.ohms)}Ω`;
    o[`lab.about.${p.kind}`] = [`Turn the knob: the middle leg (W) slides from one end to the other of ${short(p.ohms)}Ω. Ends to 5V and GND, W to an analog pin.`, `Tourne le bouton : la patte du milieu (W) glisse d'un bout à l'autre de ${short(p.ohms)}Ω. Les bouts sur 5V et GND, W sur une entrée analogique.`, `Zungusha kifundo: mguu wa kati (W) huteleza kati ya ncha za ${short(p.ohms)}Ω. Ncha kwa 5V na GND, W kwa pini ya analogi.`][lang];
  }
  const btnW: T3 = ["Push button", "Bouton poussoir", "Kitufe"];
  for (const c of BUTTON_CAPS) {
    o[`lab.part.${c.id}`] = `${btnW[lang]} 12 mm (${c.name[lang]})`;
    o[`lab.about.${c.id}`] = ["A 12 mm tactile button with a coloured cap: the two legs on each side are joined; pressing joins the sides.", "Bouton tactile 12 mm avec capuchon coloré : les deux pattes d'un même côté sont reliées ; appuyer relie les côtés.", "Kitufe cha 12 mm chenye kofia ya rangi: miguu miwili ya upande mmoja imeunganishwa; kubonyeza huunganisha pande."][lang];
  }
  const passive: T3 = ["Passive: play notes with tone(pin, frequency).", "Passif : joue des notes avec tone(broche, fréquence).", "Tulivu: cheza noti kwa tone(pini, masafa)."];
  const active: T3 = ["Active: it beeps by itself when powered (digitalWrite HIGH).", "Actif : il bipe tout seul quand il est alimenté (digitalWrite HIGH).", "Hai: inalia yenyewe ikipata umeme (digitalWrite HIGH)."];
  const spk: T3 = ["Only 8 Ω (or 4 Ω): straight on a pin it pulls far too much current. Use a transistor or an amplifier (PAM8403, LM386).", "Seulement 8 Ω (ou 4 Ω) : directement sur une broche, il tire beaucoup trop de courant. Utilise un transistor ou un ampli (PAM8403, LM386).", "Ni 8 Ω tu (au 4 Ω): moja kwa moja kwenye pini huvuta mkondo mwingi mno. Tumia transista au amplifaya (PAM8403, LM386)."];
  for (const s of SOUNDS) {
    o[`lab.part.${s.kind}`] = s.pn;
    o[`lab.about.${s.kind}`] = `${(s.passive ? passive : active)[lang]}${s.look === "speaker" ? ` ${spk[lang]}` : ""}`;
  }
  for (const l of LED_EXTRA) o[`lab.c.${l.id}`] = l.name[lang];
  for (const z of LED_SIZES) o[`lab.part.${z.id}`] = `LED ${z.mm} mm`;
  return o;
}
