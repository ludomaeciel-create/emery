// A ready project: its parts, the build steps, and the small circuit model that
// decides which LED lights (and how much current flows) from the pin levels the
// simulated chip produces.
//
// The model is deliberately simple and honest about it: an LED lights when its
// pin is HIGH and there is a full path back to GND. Current is worked out with
// Ohm's law: (5 V − 2 V across the LED) / resistance. Without a resistor only the
// pin's own resistance (≈ 25 Ω) limits it, which is far too much for an LED.

import * as THREE from "three";
import hexText from "./projects/traffic_light.hex?raw";
import inoText from "./projects/traffic_light.ino?raw";
import { arch, hop, makeBreadboard, makeLed, makeResistor, makeUno, makeWire, type Led } from "./parts";

export type Kind = "board" | "breadboard" | "led" | "resistor" | "wire";

export interface PartInfo {
  id: string;
  name: string;
  kind: Kind;
  /** The build step that places it (1-based). */
  step: number;
  /** One short sentence: what it is for here. */
  about: string;
  pin?: string;
  holes?: string;
  color?: string;
}

export interface Step {
  text: string;
  hint: string;
  /** The part "Show me" points at. */
  focus: string;
}

export interface Project {
  id: string;
  title: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  learn: string;
  hex: string;
  ino: string;
  steps: Step[];
  parts: PartInfo[];
}

export const TRAFFIC_LIGHT: Project = {
  id: "traffic_light",
  title: "Traffic light",
  level: "Beginner",
  learn: "Outputs, delay(), and why every LED needs a resistor.",
  hex: hexText,
  ino: inoText,
  steps: [
    { text: "Place the Arduino on the mat", hint: "The Arduino is the brain: it runs your code and switches its pins on and off.", focus: "uno" },
    { text: "Add the breadboard", hint: "A breadboard joins parts without soldering. The 5 holes in each short column are connected.", focus: "bb" },
    { text: "Put in the red, yellow and green LEDs", hint: "An LED only works one way round: the long leg (+) goes on the left here.", focus: "ledR" },
    { text: "Connect pins 13, 12 and 11 to the LEDs", hint: "Each wire goes from a pin on the Arduino to the long leg of one LED.", focus: "wR" },
    { text: "Add a 220 Ω resistor after each LED", hint: "The resistor limits the current. Without it, the LED gets too much and burns.", focus: "rR" },
    { text: "Connect GND to the blue rail, then press Run", hint: "GND closes the circle: current leaves a pin, goes through the LED and comes back here.", focus: "gnd" },
  ],
  parts: [
    { id: "uno", name: "Arduino Uno", kind: "board", step: 1, about: "The brain. It runs traffic_light.ino and drives pins 13, 12 and 11." },
    { id: "bb", name: "Breadboard", kind: "breadboard", step: 2, about: "Holds the LEDs and resistors and joins them without soldering." },
    { id: "ledR", name: "Red LED", kind: "led", step: 3, about: "Lights when pin 13 is HIGH.", pin: "13", holes: "e13–e14", color: "#FF3B4E" },
    { id: "ledY", name: "Yellow LED", kind: "led", step: 3, about: "Lights when pin 12 is HIGH.", pin: "12", holes: "e18–e19", color: "#FFC21A" },
    { id: "ledG", name: "Green LED", kind: "led", step: 3, about: "Lights when pin 11 is HIGH.", pin: "11", holes: "e23–e24", color: "#22D36F" },
    { id: "wR", name: "Red wire", kind: "wire", step: 4, about: "Pin 13 → red LED.", pin: "13", holes: "a13" },
    { id: "wY", name: "Yellow wire", kind: "wire", step: 4, about: "Pin 12 → yellow LED.", pin: "12", holes: "a18" },
    { id: "wG", name: "Green wire", kind: "wire", step: 4, about: "Pin 11 → green LED.", pin: "11", holes: "a23" },
    { id: "rR", name: "Resistor 220 Ω", kind: "resistor", step: 5, about: "Keeps the red LED's current safe.", holes: "f14 → blue rail" },
    { id: "rY", name: "Resistor 220 Ω", kind: "resistor", step: 5, about: "Keeps the yellow LED's current safe.", holes: "f19 → blue rail" },
    { id: "jG", name: "Black jumper", kind: "wire", step: 5, about: "Goes straight to GND: there is no resistor for the green LED.", holes: "f24 → blue rail" },
    { id: "rG", name: "Resistor 220 Ω", kind: "resistor", step: 99, about: "Keeps the green LED's current safe.", holes: "f24 → blue rail" },
    { id: "gnd", name: "GND wire", kind: "wire", step: 6, about: "Brings the current back to the Arduino's GND pin.", pin: "GND", holes: "blue rail" },
  ],
};

/** One LED's electrical situation in the traffic light. */
interface LedPath {
  led: string;
  pin: number;
  wire: string;
  resistor: string;
  jumper?: string;
}

const PATHS: LedPath[] = [
  { led: "ledR", pin: 13, wire: "wR", resistor: "rR" },
  { led: "ledY", pin: 12, wire: "wY", resistor: "rY" },
  { led: "ledG", pin: 11, wire: "wG", resistor: "rG", jumper: "jG" },
];

export interface LedState {
  id: string;
  level: 0 | 1 | 2;
  /** Milliamps through the LED right now. */
  mA: number;
  /** Is anything missing for it to ever light? (shown in "This part") */
  missing: string | null;
}

export interface Warning {
  id: string;
  title: string;
  text: string;
  /** A part to point at, and whether a one-click fix exists. */
  part: string;
  fix?: "greenResistor";
}

/** Which LED is lit, from the placed parts and the chip's pin levels. */
export function solve(placed: Set<string>, pinHigh: (pin: number) => boolean): LedState[] {
  return PATHS.map((p) => {
    const hasLimiter = placed.has(p.resistor);
    const hasJumper = !!p.jumper && placed.has(p.jumper) && !hasLimiter;
    let missing: string | null = null;
    if (!placed.has(p.led)) missing = "not placed yet";
    else if (!placed.has(p.wire)) missing = `no wire from pin ${p.pin}`;
    else if (!hasLimiter && !hasJumper) missing = "no way back to GND (add the resistor)";
    else if (!placed.has("gnd")) missing = "GND is not connected";
    const on = !missing && pinHigh(p.pin);
    const mA = !on ? 0 : hasLimiter ? (5 - 2) / 220 * 1000 : (5 - 2) / 25 * 1000;
    return { id: p.led, level: !on ? 0 : hasLimiter ? 1 : 2, mA: Math.round(mA * 10) / 10, missing };
  });
}

/** The safety check: problems in plain words. */
export function check(placed: Set<string>): Warning[] {
  const out: Warning[] = [];
  for (const p of PATHS) {
    if (p.jumper && placed.has(p.jumper) && !placed.has(p.resistor) && placed.has(p.led)) {
      out.push({
        id: `${p.led}-nores`,
        title: "The green LED would burn",
        text: "It has no resistor. When pin 11 turns on, about 120 mA flows. An LED can take about 20 mA.",
        part: p.jumper,
        fix: "greenResistor",
      });
    }
  }
  return out;
}

/** The 3D objects of the project, by part id. */
export interface Built {
  objects: Map<string, THREE.Group>;
  leds: Map<string, Led>;
  uno: ReturnType<typeof makeUno>;
}

export function build(): Built {
  const uno = makeUno();
  const bb = makeBreadboard();
  const objects = new Map<string, THREE.Group>();
  const leds = new Map<string, Led>();
  objects.set("uno", uno.group);
  objects.set("bb", bb.group);
  const cols: Record<string, number> = { ledR: 13, ledY: 18, ledG: 23 };
  const colors: Record<string, string> = { ledR: "#FF3B4E", ledY: "#FFC21A", ledG: "#22D36F" };
  for (const id of ["ledR", "ledY", "ledG"]) {
    const led = makeLed(colors[id], bb.hole(cols[id], "e"), bb.hole(cols[id] + 1, "e"));
    leds.set(id, led);
    objects.set(id, led.group);
  }
  const wires: [string, string, string, number][] = [["wR", "13", "#E2464F", 26], ["wY", "12", "#F2C230", 32], ["wG", "11", "#33C27A", 38]];
  const ledOf: Record<string, string> = { wR: "ledR", wY: "ledY", wG: "ledG" };
  for (const [id, pin, color, lift] of wires) objects.set(id, makeWire(arch(uno.pin(pin), bb.hole(cols[ledOf[id]], "a"), lift), color));
  objects.set("rR", makeResistor(bb.hole(cols.ledR + 1, "f"), bb.rail(cols.ledR + 2, "bot-")));
  objects.set("rY", makeResistor(bb.hole(cols.ledY + 1, "f"), bb.rail(cols.ledY + 2, "bot-")));
  objects.set("rG", makeResistor(bb.hole(cols.ledG + 1, "f"), bb.rail(cols.ledG + 2, "bot-")));
  objects.set("jG", makeWire(hop(bb.hole(cols.ledG + 1, "f"), bb.rail(cols.ledG + 2, "bot-")), "#2B2F35"));
  const g0 = uno.pin("GND");
  const g1 = bb.rail(2, "bot-");
  objects.set("gnd", makeWire([g0, g0.clone().add(new THREE.Vector3(0, 12, -6)), new THREE.Vector3(-6, 24, -16), new THREE.Vector3(g1.x - 9, 16, g1.z + 10), new THREE.Vector3(g1.x, 6, g1.z + 4), g1], "#2B2F35"));
  for (const [id, o] of objects) o.userData.id = id;
  return { objects, leds, uno };
}
