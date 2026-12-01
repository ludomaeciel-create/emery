// The parts shelf: every part a student can put on the bench, by category,
// with a typical price and words to find it by. Every item here is simulated:
// it plugs in, it shows up on the meter, the schematic and the shopping list.

import type { LinkedType, PlacedType } from "./model";
import { MODULES } from "./modules";
import { KIT_PARTS, type Group, type Kit } from "./kits";
import { SEMIS, type SemiGroup } from "./semis";
import { ALL_DC, SERVOS, type MotorGroup } from "./motors";
import { BATTERIES, BUTTON_CAPS, CHIP_MODULES, E12_OHMS, LED_EXTRA, LED_SIZES, POTS, SOUNDS } from "./everyday";

export type Category = "boards" | "power" | "lights" | "screens" | "inputs" | "sensors" | "modules" | "motors" | "passive" | "chips" | "sound" | "wires" | "objects" | "robots" | "legged" | "drones" | "semis";
export const CATEGORIES: Category[] = ["boards", "power", "lights", "screens", "inputs", "sensors", "modules", "motors", "chips", "passive", "sound", "wires", "objects", "semis", "robots", "legged", "drones"];

export interface CatalogItem {
  /** Stable id (used for "Recent"). */
  id: string;
  cat: Category;
  type: PlacedType | LinkedType;
  color?: string;
  ohms?: number;
  volts?: number;
  /** A variant of the part type (see Placed.kind). */
  kind?: string;
  /** Typical online price, US dollars. */
  price: number;
  /** Extra words to search by (any language). */
  tags: string;
  /** A robot kit this part belongs to (the Robots shelf filters by it). */
  kit?: Kit;
  /** Other kits that use this part too (a servo is in robot cars and legged robots). */
  also?: Kit[];
  /** Group on the Sensors or Modules shelf. */
  sgroup?: string;
  /** Group on the Motors shelf. */
  mgroup?: MotorGroup;
  /** Shelf group (legged robots, drones, semiconductors, motors). */
  group?: Group | SemiGroup | string;
}

const led = (id: string, color: string, tags: string): CatalogItem => ({ id, cat: "lights", type: "led", color, price: 0.05, tags: `led diode lumière taa light ${tags}` });
const res = (ohms: number, tags = ""): CatalogItem => ({ id: `r${ohms}`, cat: "passive", type: "resistor", ohms, price: 0.02, tags: `resistor résistance kipinga ohm ${ohms} ${ohms >= 1000 ? `${ohms / 1000}k` : ""} ${tags}` });

export const CATALOG: CatalogItem[] = [
  { id: "uno", cat: "boards", type: "uno", price: 8, tags: "arduino uno r3 atmega328p board carte bodi microcontroller" },
  { id: "nano", cat: "boards", type: "uno", kind: "nano", price: 4, tags: "arduino nano atmega328p small petite ndogo board carte bodi microcontroller mini usb" },
  { id: "shield", cat: "boards", type: "uno", kind: "shield", price: 11, kit: "car", tags: "arduino uno sensor shield v5 v5.0 g v s servo robot car voiture gari expansion board carte d'extension ngao vihisi capteurs" },
  { id: "breadboard", cat: "boards", type: "breadboard", price: 2.5, tags: "breadboard plaque d'essai ubao 400 points" },
  { id: "battery6", cat: "power", type: "battery", volts: 6, price: 1.5, tags: "battery pile betri 6v 4 aa pack holder robot car voiture gari power alimentation", kit: "car" },
  { id: "lipo3s", cat: "power", type: "battery", volts: 11.1, price: 12, tags: "lipo 3s 11.1v 1300mah drone battery batterie betri xt60" },
  { id: "li18650x2", cat: "power", type: "battery", volts: 7.4, price: 7, kit: "car", tags: "2s 18650 7.4v li-ion lithium battery holder robot car voiture gari batterie betri" },
  { id: "battery9", cat: "power", type: "battery", volts: 9, price: 2, tags: "battery pile betri 9v pp3 power alimentation" },
  { id: "battery3", cat: "power", type: "battery", volts: 3, price: 1, tags: "battery pile betri 3v 2 aa pack holder power alimentation" },
  { id: "li18650", cat: "power", type: "battery", volts: 3.7, price: 3, tags: "18650 li-ion lithium 3.7v battery batterie betri rechargeable", kit: "car" },
  { id: "battery12", cat: "power", type: "battery", volts: 12, price: 4, tags: "battery pile betri 12v 8 aa pack holder power alimentation" },
  led("led-red", "#FF3B4E", "red rouge nyekundu"),
  led("led-yellow", "#FFC21A", "yellow jaune njano"),
  led("led-green", "#22D36F", "green vert kijani"),
  led("led-blue", "#3A8DDE", "blue bleu bluu"),
  led("led-white", "#F4F4F4", "white blanc nyeupe"),
  { id: "rgb", cat: "lights", type: "rgb", price: 0.15, tags: "rgb led colour color couleur rangi common cathode multicolor" },
  { id: "lcd", cat: "screens", type: "lcd", price: 4, tags: "lcd screen écran skrini display 16x2 1602 i2c pcf8574 text texte" },
  { id: "button", cat: "inputs", type: "button", price: 0.1, tags: "push button bouton poussoir kitufe switch tactile" },
  { id: "pot", cat: "inputs", type: "pot", price: 0.6, tags: "potentiometer potentiomètre knob bouton rotatif 10k variable resistor" },
  { id: "ldr", cat: "sensors", type: "ldr", price: 1, tags: "light sensor ldr photoresistor capteur lumière kihisi mwanga" },
  { id: "pir", cat: "sensors", type: "pir", price: 2, tags: "motion sensor pir hc-sr501 mouvement mwendo infrared" },
  { id: "sonar", cat: "sensors", type: "sonar", price: 1.5, tags: "ultrasonic distance sensor hc-sr04 sonar distance umbali echo", kit: "car" },
  { id: "tmp", cat: "sensors", type: "tmp", price: 1.5, tags: "temperature sensor tmp36 thermometer température joto analog" },
  { id: "dht", cat: "sensors", type: "dht", price: 3, tags: "dht22 am2302 temperature humidity humidité unyevu joto weather météo hali ya hewa sensor" },
  { id: "dht11", cat: "sensors", type: "dht", kind: "dht11", price: 1.5, tags: "dht11 blue bleu temperature humidity humidité unyevu joto weather météo sensor kit" },
  { id: "bmp", cat: "sensors", type: "bmp", price: 1.5, tags: "bmp280 pressure pression shinikizo barometer altitude weather météo i2c sensor" },
  { id: "mic", cat: "sensors", type: "mic", price: 1.5, tags: "sound sensor microphone ky-038 son sauti clap" },
  { id: "servo", cat: "motors", type: "servo", price: 2, tags: "servo sg90 motor moteur arm bras angle injini", kit: "car" },
  { id: "turret", cat: "motors", type: "turret", price: 4.5, tags: "sonar radar turret servo sg90 hc-sr04 ultrasonic bracket pan tourelle rada", kit: "car" },
  { id: "gear", cat: "motors", type: "gear", price: 1.8, tags: "tt gear motor wheel roue gurudumu robot car voiture gari dc yellow jaune 65mm", kit: "car" },
  { id: "driver", cat: "motors", type: "driver", price: 2.5, tags: "l298n motor driver h-bridge pont en h pilote moteur dereva robot car voiture", kit: "car" },
  { id: "f450", cat: "motors", type: "f450", price: 70, tags: "drone quadcopter quadricoptère f450 frame châssis kit motors esc pdb ndege nyuki" },
  { id: "fc", cat: "boards", type: "fc", price: 35, tags: "flight controller contrôleur de vol pixhawk betaflight ardupilot drone fc" },
  { id: "rx", cat: "inputs", type: "rx", price: 12, tags: "radio receiver récepteur rx 2.4ghz sbus ppm drone remote télécommande" },
  { id: "esc", cat: "motors", type: "esc", price: 9, tags: "esc 30a blheli drone brushless speed controller variateur contrôleur" },
  { id: "bldc", cat: "motors", type: "bldc", price: 25, tags: "brushless motor 2207 drone thrust stand banc de poussée propeller hélice propela moteur sans balais" },
  { id: "motor", cat: "motors", type: "motor", price: 1, tags: "dc motor moteur fan ventilateur 130 injini feni", kit: "car" },
  { id: "npn", cat: "passive", type: "npn", price: 0.1, tags: "transistor npn 2n2222 pn2222 switch interrupteur", group: "npn" },
  res(10),
  res(47),
  res(100),
  res(220, "led"),
  res(330),
  res(470),
  res(1000),
  res(2200),
  res(4700),
  res(10000, "pull-up pullup"),
  res(47000),
  res(100000),
  res(1000000, "1m mega"),
  { id: "buzzer", cat: "sound", type: "buzzer", price: 0.5, tags: "active buzzer beeper buzzer sonnerie kengele sound son alarm" },
  { id: "piezo", cat: "sound", type: "buzzer", kind: "piezo", price: 0.5, tags: "passive buzzer piezo speaker tone melody music musique mélodie haut-parleur muziki wimbo note" },
  { id: "block", cat: "objects", type: "block", price: 0, tags: "box obstacle object cardboard target boîte carton objet sanduku kitu" },
  { id: "wire", cat: "wires", type: "wire", price: 0.05, tags: "jumper wire fil câble waya dupont male" },
];

// Kit modules (modules.ts) go on the shelf by what they do.
const MOD_CAT: Record<string, Category> = { hc595: "chips", seg7: "screens", tm1637: "screens", max7219: "screens", max7219x4: "screens", keypad: "inputs", stepper: "motors", nema17: "motors", irrecv: "inputs", oled: "lights", joystick: "inputs", touch: "inputs", fsr: "inputs", relay: "motors", vmotor: "motors", laser: "lights", led2: "lights", led7: "lights", traffic: "lights", buzzmod: "sound" };
const CAR_MODS = new Set(["line", "irobst"]);
for (const m of MODULES) CATALOG.push({ id: m.kind, cat: (m as { chipGroup?: string }).chipGroup ? "chips" : m.board?.shelf ?? MOD_CAT[m.kind] ?? "sensors", type: "mod", kind: m.kind, price: m.price, tags: m.tags, kit: CAR_MODS.has(m.kind) ? "car" : undefined, sgroup: m.board?.group });
// The sensors that were on the shelf before the type menu, sorted into it.
const SGROUP: Record<string, string> = { ldr: "light", pir: "distance", sonar: "distance", tmp: "temp", dht: "temp", dht11: "temp", bmp: "pressure", mic: "sound", tilt: "motion", reed: "magnetic", hall: "magnetic", touch: "touch", knock: "motion", shake: "motion", irobst: "distance", line: "distance", flame: "light", thermistor: "temp", water: "soil", soil: "soil", rain: "soil", mq2: "gas", mq135: "gas", lightmod: "light", fsr: "touch" };
// Robot kit parts (kits.ts): 3D models for planning a robot.
for (const k of KIT_PARTS) CATALOG.push({ id: k.kind, cat: k.kit === "legs" ? "legged" : k.kit === "drone" ? "drones" : "robots", type: "kit", kind: k.kind, price: k.price, tags: `robot kit ${k.kit} ${k.search} ${k.tags ?? ""}`.toLowerCase(), kit: k.kit, group: k.group });
// The simulated parts these robots use, on their shelves too.
const ALSO: Record<string, [Kit, Group][]> = {
  servo: [["legs", "leg"]], uno: [["legs", "ctl"]], lipo3s: [["drone", "power"]], f450: [["drone", "frame"]], fc: [["drone", "elec"]], rx: [["drone", "radio"]], esc: [["drone", "elec"]], bldc: [["drone", "motor"]], li18650x2: [["legs", "power"]],
};
for (const it of CATALOG) for (const [kit, group] of ALSO[it.id] ?? []) { (it.also ??= []).push(kit); it.group ??= group; }

export function findItem(id: string): CatalogItem | undefined {
  return CATALOG.find((i) => i.id === id);
}

// Semiconductors (semis.ts): every part number, simulated, sorted by family.
for (const d of SEMIS) CATALOG.push({ id: d.kind, cat: d.group === "cap" ? "passive" : d.group === "reg" ? "power" : "semis", sgroup: d.group === "cap" ? "cap" : d.group === "reg" ? "reg" : undefined, type: "semi", kind: d.kind, price: d.price, tags: `${d.pn} ${d.group} ${d.spec} ${d.group === "cap" ? "capacitor condensateur kapasita capacité" : d.group === "reg" ? "voltage regulator régulateur de tension kidhibiti volti" : "semiconductor semi-conducteur"}`.toLowerCase(), group: d.group });

// Motors: every DC, gear, vibration and coreless motor, and every servo.
for (const d of ALL_DC) CATALOG.push({ id: d.kind, cat: "motors", type: "motor", kind: d.kind, price: d.price, tags: `${d.pn} ${d.group} motor moteur injini ${d.box ?? ""} ${d.vib ?? ""}`.toLowerCase(), mgroup: d.group });
for (const d of SERVOS) CATALOG.push({ id: d.kind, cat: "motors", type: "servo", kind: d.kind, price: d.price, tags: `${d.pn} servo ${d.group === "servo360" ? "360 continuous continu" : ""} ${d.metal ? "metal gear" : ""} moteur injini`.toLowerCase(), mgroup: d.group });
const MGROUP: Record<string, MotorGroup> = { servo: "servo", turret: "servo", gear: "gear", driver: "drive", relay: "drive", f450: "bldc", esc: "bldc", bldc: "bldc", motor: "dc", stepper: "stepper", nema17: "stepper", vmotor: "vib" };
for (const it of CATALOG) if (it.cat === "motors" && !it.mgroup) it.mgroup = MGROUP[it.id] ?? "drive";
for (const it of CATALOG) if (it.cat === "sensors" && !it.sgroup) it.sgroup = SGROUP[it.id] ?? "touch";

// ─── Everyday parts (everyday.ts) ──────────────────────────────────────────
for (const o of E12_OHMS) if (!CATALOG.some((i) => i.id === `r${o}`)) CATALOG.push({ ...res(o), sgroup: "res" });
for (const i of CATALOG) if (i.type === "resistor") i.sgroup = "res";
for (const l of LED_EXTRA) CATALOG.push({ ...led(`led-${l.id}`, l.color, `${l.id} ${l.name.join(" ")}`), sgroup: "led5" });
const ALL_LED = CATALOG.filter((i) => i.type === "led" && !i.kind).map((i) => ({ id: i.id, color: i.color!, tags: i.tags }));
for (const sz of LED_SIZES) for (const l of ALL_LED) CATALOG.push({ id: `${l.id}-${sz.mm}mm`, cat: "lights", type: "led", color: l.color, kind: sz.id, price: sz.mm === 10 ? 0.15 : 0.04, tags: `${l.tags} ${sz.mm}mm ${sz.mm} mm`, sgroup: sz.id });
for (const i of CATALOG) if (i.cat === "lights" && i.type === "mod" && /^(ring_|strip_|stick|matrix(8|16)|bar10)/.test(i.id)) i.sgroup = "strip";
for (const i of CATALOG) if (i.cat === "lights" && !i.sgroup) i.sgroup = i.type === "led" ? "led5" : "other";
for (const b of BATTERIES) CATALOG.push({ id: b.kind, cat: "power", type: "battery", volts: b.v, kind: b.kind, price: b.price, tags: `${b.pn} battery batterie betri pile ${b.v}v ${b.look}`.toLowerCase(), sgroup: b.group });
const OLD_BAT: Record<string, string> = { battery6: "cells", battery3: "cells", battery12: "cells", battery9: "cells", lipo3s: "lithium", li18650x2: "lithium", li18650: "lithium" };
for (const i of CATALOG) if (i.cat === "power" && !i.sgroup) i.sgroup = OLD_BAT[i.id] ?? "cells";
for (const p of POTS) CATALOG.push({ id: p.kind, cat: "inputs", type: "pot", kind: p.kind, price: p.price, tags: `potentiometer potentiomètre ${p.trim ? "trimmer trimpot ajustable" : "knob"} ${p.kind.split("_")[1]}`, sgroup: "pot" });
for (const b of BUTTON_CAPS) CATALOG.push({ id: b.id, cat: "inputs", type: "button", kind: b.id, price: 0.15, tags: `push button bouton kitufe 12mm tactile ${b.name.join(" ")}`, sgroup: "button" });
for (const i of CATALOG) if (i.cat === "inputs" && !i.sgroup) i.sgroup = i.type === "pot" ? "pot" : i.type === "button" ? "button" : "other";
for (const s of SOUNDS) CATALOG.push({ id: s.kind, cat: "sound", type: "buzzer", kind: s.kind, price: s.price, tags: `${s.pn} buzzer speaker haut-parleur spika sound son sauti`.toLowerCase() });
for (const i of CATALOG) if (i.cat === "chips" && !i.sgroup) i.sgroup = (CHIP_MODULES.find((c) => c.kind === i.kind)?.chipGroup) ?? "counter";
for (const i of CATALOG) if (i.cat === "passive" && !i.sgroup) i.sgroup = "other";
