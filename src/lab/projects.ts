// Ready projects: a circuit built in steps, the program the chip runs, and
// (for the traffic light) a deliberate mistake the safety check catches.

import blinkHex from "./projects/blink.hex?raw";
import blinkIno from "./projects/blink.ino?raw";
import buttonHex from "./projects/button_led.hex?raw";
import buttonIno from "./projects/button_led.ino?raw";
import trafficHex from "./projects/traffic_light.hex?raw";
import trafficIno from "./projects/traffic_light.ino?raw";
import { breadboardHoles, type Circuit, type Linked, type Placed } from "./model";

export interface Program {
  id: string;
  file: string;
  hex: string;
  ino: string;
  /** Pins worth drawing on the timeline. */
  pins: number[];
}

export const PROGRAMS: Record<string, Program> = {
  blink: { id: "blink", file: "blink.ino", hex: blinkHex, ino: blinkIno, pins: [13] },
  traffic_light: { id: "traffic_light", file: "traffic_light.ino", hex: trafficHex, ino: trafficIno, pins: [13, 12, 11] },
  button_led: { id: "button_led", file: "button_led.ino", hex: buttonHex, ino: buttonIno, pins: [2, 13] },
};

export interface ReadyProject {
  id: string;
  /** i18n keys: lab.p.<id>.title / .learn / .s1… */
  level: "beginner" | "intermediate";
  program: string;
  /** Part and link ids added at each step. */
  steps: { add: string[]; focus: string }[];
  circuit: Circuit;
  /** A mistake built in on purpose, and its fix. */
  mistake?: { led: string; remove: string; add: Linked };
}

// The Arduino and breadboard always sit in the same spots in ready projects.
const UNO: Placed = { id: "uno", type: "uno", x: -62, z: 4, rot: 0 };
const BB: Placed = { id: "bb", type: "breadboard", x: 58, z: 4, rot: 0 };

const hole = (name: string) => {
  const h = breadboardHoles().get(name)!;
  return { x: BB.x + h.x, z: BB.z + h.z };
};
/** An LED whose long leg (anode) sits in `anode`, the short leg one hole right. */
const led = (id: string, anode: string, color: string): Placed => {
  const h = hole(anode);
  return { id, type: "led", x: h.x + 1.27, z: h.z, rot: 0, color };
};
/** A button whose left legs sit in column `col` (rows e and f). */
const button = (id: string, col: number): Placed => {
  const h = hole(`e${col}`);
  return { id, type: "button", x: h.x + 3.81, z: h.z + 3.2, rot: 0 };
};
const wire = (id: string, a: [string, string], b: [string, string], color: string): Linked => ({ id, type: "wire", a: { part: a[0], pin: a[1] }, b: { part: b[0], pin: b[1] }, color });
const res = (id: string, a: string, b: string): Linked => ({ id, type: "resistor", a: { part: "bb", pin: a }, b: { part: "bb", pin: b }, ohms: 220 });

export const READY: ReadyProject[] = [
  {
    id: "traffic_light",
    level: "beginner",
    program: "traffic_light",
    steps: [
      { add: ["uno"], focus: "uno" },
      { add: ["bb"], focus: "bb" },
      { add: ["ledR", "ledY", "ledG"], focus: "ledR" },
      { add: ["wR", "wY", "wG"], focus: "wR" },
      { add: ["rR", "rY", "jG"], focus: "rR" },
      { add: ["gnd"], focus: "gnd" },
    ],
    circuit: {
      program: "traffic_light",
      parts: [UNO, BB, led("ledR", "e13", "#FF3B4E"), led("ledY", "e18", "#FFC21A"), led("ledG", "e23", "#22D36F")],
      links: [
        wire("wR", ["uno", "D13"], ["bb", "c13"], "#E2464F"),
        wire("wY", ["uno", "D12"], ["bb", "c18"], "#F2C230"),
        wire("wG", ["uno", "D11"], ["bb", "c23"], "#33C27A"),
        res("rR", "a14", "tn14"),
        res("rY", "a19", "tn19"),
        wire("jG", ["bb", "a24"], ["bb", "tn25"], "#2B2F35"),
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      ],
    },
    mistake: { led: "ledG", remove: "jG", add: res("rG", "a24", "tn25") },
  },
  {
    id: "blink",
    level: "beginner",
    program: "blink",
    steps: [
      { add: ["uno", "bb"], focus: "uno" },
      { add: ["led1"], focus: "led1" },
      { add: ["w13"], focus: "w13" },
      { add: ["r1"], focus: "r1" },
      { add: ["gnd"], focus: "gnd" },
    ],
    circuit: {
      program: "blink",
      parts: [UNO, BB, led("led1", "e10", "#FF3B4E")],
      links: [wire("w13", ["uno", "D13"], ["bb", "c10"], "#E2464F"), res("r1", "a11", "tn11"), wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35")],
    },
  },
  {
    id: "button_led",
    level: "beginner",
    program: "button_led",
    steps: [
      { add: ["uno", "bb"], focus: "uno" },
      { add: ["led1", "w13", "r1", "gnd"], focus: "led1" },
      { add: ["btn"], focus: "btn" },
      { add: ["w2"], focus: "w2" },
      { add: ["wb", "gnd2"], focus: "wb" },
    ],
    circuit: {
      program: "button_led",
      parts: [UNO, BB, led("led1", "e10", "#FF3B4E"), button("btn", 20)],
      links: [
        wire("w13", ["uno", "D13"], ["bb", "c10"], "#E2464F"),
        res("r1", "a11", "tn11"),
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
        wire("w2", ["uno", "D2"], ["bb", "c20"], "#3A8DDE"),
        wire("wb", ["bb", "h23"], ["bb", "bn23"], "#2B2F35"),
        wire("gnd2", ["uno", "GND2"], ["bb", "bn2"], "#2B2F35"),
      ],
    },
  },
];

/** The circuit as it stands after `step` steps (0 = empty mat). */
export function circuitAt(p: ReadyProject, step: number, fixed: boolean): Circuit {
  const ids = new Set(p.steps.slice(0, step).flatMap((s) => s.add));
  const c: Circuit = {
    program: p.program,
    parts: p.circuit.parts.filter((x) => ids.has(x.id)),
    links: p.circuit.links.filter((x) => ids.has(x.id)),
  };
  if (fixed && p.mistake && ids.has(p.mistake.remove)) {
    c.links = c.links.filter((l) => l.id !== p.mistake!.remove);
    c.links.push(p.mistake.add);
  }
  return JSON.parse(JSON.stringify(c)) as Circuit;
}
