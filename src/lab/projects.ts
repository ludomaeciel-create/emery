// Ready projects: a circuit built in steps, the program the chip runs, and
// (for the traffic light) a deliberate mistake the safety check catches.

import blinkHex from "./projects/blink.hex?raw";
import blinkIno from "./projects/blink.ino?raw";
import buttonHex from "./projects/button_led.hex?raw";
import buttonIno from "./projects/button_led.ino?raw";
import trafficHex from "./projects/traffic_light.hex?raw";
import trafficIno from "./projects/traffic_light.ino?raw";
import nightHex from "./projects/night_light.hex?raw";
import nightIno from "./projects/night_light.ino?raw";
import motionHex from "./projects/motion_alarm.hex?raw";
import motionIno from "./projects/motion_alarm.ino?raw";
import clapHex from "./projects/clap_light.hex?raw";
import clapIno from "./projects/clap_light.ino?raw";
import fadeHex from "./projects/fade.hex?raw";
import fadeIno from "./projects/fade.ino?raw";
import lcdHex from "./projects/lcd_hello.hex?raw";
import lcdIno from "./projects/lcd_hello.ino?raw";
import sonarHex from "./projects/distance_alarm.hex?raw";
import sonarIno from "./projects/distance_alarm.ino?raw";
import fanHex from "./projects/motor_fan.hex?raw";
import fanIno from "./projects/motor_fan.ino?raw";
import servoHex from "./projects/knob_servo.hex?raw";
import servoIno from "./projects/knob_servo.ino?raw";
import thermoHex from "./projects/thermometer.hex?raw";
import thermoIno from "./projects/thermometer.ino?raw";
import radarHex from "./projects/sonar_radar.hex?raw";
import radarIno from "./projects/sonar_radar.ino?raw";
import weatherHex from "./projects/weather_station.hex?raw";
import weatherIno from "./projects/weather_station.ino?raw";
import carHex from "./projects/robot_car.hex?raw";
import carIno from "./projects/robot_car.ino?raw";
import standHex from "./projects/motor_stand.hex?raw";
import standIno from "./projects/motor_stand.ino?raw";
import blink_twoHex from "./projects/blink_two.hex?raw";
import blink_twoIno from "./projects/blink_two.ino?raw";
import toggle_buttonHex from "./projects/toggle_button.hex?raw";
import toggle_buttonIno from "./projects/toggle_button.ino?raw";
import binary_counterHex from "./projects/binary_counter.hex?raw";
import binary_counterIno from "./projects/binary_counter.ino?raw";
import smooth_lightHex from "./projects/smooth_light.hex?raw";
import smooth_lightIno from "./projects/smooth_light.ino?raw";
import crossingHex from "./projects/crossing.hex?raw";
import crossingIno from "./projects/crossing.ino?raw";
import melodyHex from "./projects/melody.hex?raw";
import melodyIno from "./projects/melody.ino?raw";
import serialCmdHex from "./projects/serial_commands.hex?raw";
import serialCmdIno from "./projects/serial_commands.ino?raw";
import knob_dimmerHex from "./projects/knob_dimmer.hex?raw";
import knob_dimmerIno from "./projects/knob_dimmer.ino?raw";
import rgbHex from "./projects/rgb_colors.hex?raw";
import rgbIno from "./projects/rgb_colors.ino?raw";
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
  night_light: { id: "night_light", file: "night_light.ino", hex: nightHex, ino: nightIno, pins: [9] },
  motion_alarm: { id: "motion_alarm", file: "motion_alarm.ino", hex: motionHex, ino: motionIno, pins: [2, 13] },
  clap_light: { id: "clap_light", file: "clap_light.ino", hex: clapHex, ino: clapIno, pins: [3, 13] },
  fade: { id: "fade", file: "fade.ino", hex: fadeHex, ino: fadeIno, pins: [9] },
  lcd_hello: { id: "lcd_hello", file: "lcd_hello.ino", hex: lcdHex, ino: lcdIno, pins: [] },
  distance_alarm: { id: "distance_alarm", file: "distance_alarm.ino", hex: sonarHex, ino: sonarIno, pins: [9, 8] },
  motor_fan: { id: "motor_fan", file: "motor_fan.ino", hex: fanHex, ino: fanIno, pins: [3] },
  knob_servo: { id: "knob_servo", file: "knob_servo.ino", hex: servoHex, ino: servoIno, pins: [] },
  thermometer: { id: "thermometer", file: "thermometer.ino", hex: thermoHex, ino: thermoIno, pins: [13] },
  rgb_colors: { id: "rgb_colors", file: "rgb_colors.ino", hex: rgbHex, ino: rgbIno, pins: [9, 10, 11] },
  sonar_radar: { id: "sonar_radar", file: "sonar_radar.ino", hex: radarHex, ino: radarIno, pins: [7, 8] },
  weather_station: { id: "weather_station", file: "weather_station.ino", hex: weatherHex, ino: weatherIno, pins: [2] },
  robot_car: { id: "robot_car", file: "robot_car.ino", hex: carHex, ino: carIno, pins: [5, 6] },
  blink_two: { id: "blink_two", file: "blink_two.ino", hex: blink_twoHex, ino: blink_twoIno, pins: [12, 13] },
  toggle_button: { id: "toggle_button", file: "toggle_button.ino", hex: toggle_buttonHex, ino: toggle_buttonIno, pins: [2, 13] },
  binary_counter: { id: "binary_counter", file: "binary_counter.ino", hex: binary_counterHex, ino: binary_counterIno, pins: [2, 11, 12, 13] },
  smooth_light: { id: "smooth_light", file: "smooth_light.ino", hex: smooth_lightHex, ino: smooth_lightIno, pins: [9] },
  crossing: { id: "crossing", file: "crossing.ino", hex: crossingHex, ino: crossingIno, pins: [2, 11, 12, 13] },
  knob_dimmer: { id: "knob_dimmer", file: "knob_dimmer.ino", hex: knob_dimmerHex, ino: knob_dimmerIno, pins: [9] },
  melody: { id: "melody", file: "melody.ino", hex: melodyHex, ino: melodyIno, pins: [8] },
  serial_commands: { id: "serial_commands", file: "serial_commands.ino", hex: serialCmdHex, ino: serialCmdIno, pins: [9] },
  motor_stand: { id: "motor_stand", file: "motor_stand.ino", hex: standHex, ino: standIno, pins: [9] },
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
  /** Words written for this project (a plan from the Project Builder) instead of i18n keys. */
  texts?: { title: string; learn: string; steps: string[]; hints: string[] };
  /** Has a Build guide (parts laid out, parts flying into place, step by step). */
  film?: boolean;
  /** How the Build guide ends: the parts come together on a robot car that drives. */
  working?: "car" | "drone";
}

// The Arduino and breadboard always sit in the same spots in ready projects.
export const UNO: Placed = { id: "uno", type: "uno", x: -62, z: 4, rot: 0 };
export const BB: Placed = { id: "bb", type: "breadboard", x: 58, z: 4, rot: 0 };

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
/** A sensor module whose middle pin (GND) sits in `mid`; VCC left, OUT right. */
const sensor = (id: string, type: "ldr" | "pir" | "mic", mid: string): Placed => {
  const h = hole(mid);
  return { id, type, x: h.x, z: h.z, rot: 0 };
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

/** A sensor project: sensor on c4–c6 powered from 5 V and GND, OUT to `pin`, LED on 13. */
function sensorProject(id: string, type: "ldr" | "pir" | "mic", pin: string, color: string, ledPin = "D13"): ReadyProject {
  return {
    id,
    level: "beginner",
    program: id,
    steps: [
      { add: ["uno", "bb"], focus: "uno" },
      { add: ["sens", "w5v", "wsg"], focus: "sens" },
      { add: ["wout"], focus: "wout" },
      { add: ["led1", "w13", "r1", "gnd"], focus: "led1" },
    ],
    circuit: {
      program: id,
      parts: [UNO, BB, sensor("sens", type, "c5"), led("led1", "e14", "#FFC21A")],
      links: [
        wire("w5v", ["uno", "5V"], ["bb", "a4"], "#E2464F"),
        wire("wsg", ["bb", "a5"], ["bb", "tn5"], "#2B2F35"),
        wire("wout", ["uno", pin], ["bb", "a6"], color),
        wire("w13", ["uno", ledPin], ["bb", "c14"], "#E2464F"),
        res("r1", "a15", "tn15"),
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      ],
    },
  };
}

READY.push(sensorProject("night_light", "ldr", "A0", "#3A8DDE", "D9"), sensorProject("motion_alarm", "pir", "D2", "#33C27A"), sensorProject("clap_light", "mic", "D3", "#F08A24"));
// The night light opens at dusk (35 % room light), so the LED already glows a
// little when you press Run; darker or lighter changes it right away.
for (const p of READY[READY.length - 3].circuit.parts) if (p.type === "ldr") p.value = 0.35;

// RGB LED in g14–g17 (R, −, G, B); a 220 Ω resistor across the gap on each colour.
const rgbPart = (id: string, first: string): Placed => {
  const h = hole(first);
  return { id, type: "rgb", x: h.x + 3.81, z: h.z, rot: 0 };
};
READY.push({
  id: "rgb_colors",
  level: "beginner",
  program: "rgb_colors",
  steps: [
    { add: ["uno", "bb"], focus: "uno" },
    { add: ["rgb"], focus: "rgb" },
    { add: ["rR", "rG", "rB"], focus: "rR" },
    { add: ["wR", "wG", "wB"], focus: "wR" },
    { add: ["wK", "gnd"], focus: "wK" },
  ],
  circuit: {
    program: "rgb_colors",
    parts: [UNO, BB, rgbPart("rgb", "g14")],
    links: [
      { id: "rR", type: "resistor", a: { part: "bb", pin: "d14" }, b: { part: "bb", pin: "f14" }, ohms: 220 },
      { id: "rG", type: "resistor", a: { part: "bb", pin: "d16" }, b: { part: "bb", pin: "f16" }, ohms: 220 },
      { id: "rB", type: "resistor", a: { part: "bb", pin: "d17" }, b: { part: "bb", pin: "f17" }, ohms: 220 },
      wire("wR", ["uno", "D9"], ["bb", "a14"], "#E2464F"),
      wire("wG", ["uno", "D10"], ["bb", "a16"], "#33C27A"),
      wire("wB", ["uno", "D11"], ["bb", "a17"], "#3A8DDE"),
      wire("wK", ["bb", "j15"], ["bb", "bn15"], "#2B2F35"),
      wire("gnd", ["uno", "GND2"], ["bb", "bn2"], "#2B2F35"),
    ],
  },
});

// A 9 V battery, a 1 kΩ resistor and an LED: no Arduino, no code.
READY.push({
  id: "battery_led",
  level: "beginner",
  program: "blink",
  steps: [
    { add: ["bb", "bat"], focus: "bat" },
    { add: ["led1"], focus: "led1" },
    { add: ["r1", "wk"], focus: "r1" },
    { add: ["wp", "wn"], focus: "wp" },
  ],
  circuit: {
    program: "blink",
    parts: [BB, { id: "bat", type: "battery", x: -20, z: 10, rot: 0, volts: 9 }, led("led1", "e14", "#22D36F")],
    links: [
      res("r1", "a14", "tp14"),
      wire("wk", ["bb", "a15"], ["bb", "tn15"], "#2B2F35"),
      wire("wp", ["bat", "+"], ["bb", "tp2"], "#E2464F"),
      wire("wn", ["bat", "-"], ["bb", "tn2"], "#2B2F35"),
    ],
  },
});
READY[READY.length - 1].circuit.links[0].ohms = 1000;

// TMP36 in c4–c6 (+, out, GND): 5V → a4, A0 → a5, a6 → − rail; red LED on 13.
READY.push({
  id: "thermometer",
  level: "beginner",
  program: "thermometer",
  steps: [
    { add: ["uno", "bb"], focus: "uno" },
    { add: ["tmp", "w5v", "wsg"], focus: "tmp" },
    { add: ["wout"], focus: "wout" },
    { add: ["led1", "w13", "r1", "gnd"], focus: "led1" },
  ],
  circuit: {
    program: "thermometer",
    parts: [UNO, BB, { id: "tmp", type: "tmp", x: hole("c5").x, z: hole("c5").z, rot: 0, value: 25 }, led("led1", "e14", "#FF3B4E")],
    links: [
      wire("w5v", ["uno", "5V"], ["bb", "a4"], "#E2464F"),
      wire("wsg", ["bb", "a6"], ["bb", "tn6"], "#2B2F35"),
      wire("wout", ["uno", "A0"], ["bb", "a5"], "#F08A24"),
      wire("w13", ["uno", "D13"], ["bb", "c14"], "#E2464F"),
      res("r1", "a15", "tn15"),
      wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
    ],
  },
});

// Knob → servo: the pot in f9–f11 between the bottom rails (5 V and GND), its
// middle to A0; the servo in front of the breadboard, wired to the rails and D9.
READY.push({
  id: "knob_servo",
  level: "intermediate",
  program: "knob_servo",
  steps: [
    { add: ["uno", "bb", "w5", "wg"], focus: "uno" },
    { add: ["pot", "wp1", "wp2", "wa0"], focus: "pot" },
    { add: ["servo"], focus: "servo" },
    { add: ["sv", "sg", "ss"], focus: "servo" },
  ],
  circuit: {
    program: "knob_servo",
    parts: [UNO, BB, { id: "pot", type: "pot", x: hole("f10").x, z: hole("f10").z, rot: 0, value: 0.5 }, { id: "servo", type: "servo", x: 70, z: 92, rot: 2 }],
    links: [
      wire("w5", ["uno", "5V"], ["bb", "bp2"], "#E2464F"),
      wire("wg", ["uno", "GND"], ["bb", "bn2"], "#2B2F35"),
      wire("wp1", ["bb", "j9"], ["bb", "bn9"], "#2B2F35"),
      wire("wp2", ["bb", "j11"], ["bb", "bp11"], "#E2464F"),
      wire("wa0", ["uno", "A0"], ["bb", "h10"], "#3A8DDE"),
      wire("sv", ["servo", "V+"], ["bb", "bp20"], "#E2464F"),
      wire("sg", ["servo", "GND"], ["bb", "bn21"], "#5B3A21"),
      wire("ss", ["servo", "SIG"], ["uno", "D9"], "#F08A24"),
    ],
  },
});

// Motor fan: D3 → 1 kΩ → base of a 2N2222 in f14–f16 (E, B, C). The motor
// runs from the 9 V battery: + → motor → collector; emitter → GND, shared
// with the Arduino.
READY.push({
  id: "motor_fan",
  level: "intermediate",
  program: "motor_fan",
  steps: [
    { add: ["uno", "bb", "bat", "wbp", "wbn", "gnd"], focus: "bat" },
    { add: ["q1", "we"], focus: "q1" },
    { add: ["rb", "wd3"], focus: "rb" },
    { add: ["motor", "wmp", "wmn"], focus: "motor" },
  ],
  circuit: {
    program: "motor_fan",
    parts: [UNO, BB, { id: "bat", type: "battery", x: 20, z: -62, rot: 0, volts: 9 }, { id: "q1", type: "npn", x: hole("f15").x, z: hole("f15").z, rot: 0 }, { id: "motor", type: "motor", x: 30, z: 80, rot: 2 }],
    links: [
      wire("wbp", ["bat", "+"], ["bb", "tp20"], "#E2464F"),
      wire("wbn", ["bat", "-"], ["bb", "tn20"], "#2B2F35"),
      wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("we", ["bb", "j14"], ["bb", "bn14"], "#2B2F35"),
      wire("bnl", ["bb", "bn2"], ["bb", "tn3"], "#2B2F35"),
      { id: "rb", type: "resistor", a: { part: "bb", pin: "h15" }, b: { part: "bb", pin: "h10" }, ohms: 1000 },
      wire("wd3", ["uno", "D3"], ["bb", "j10"], "#F08A24"),
      wire("wmp", ["motor", "+"], ["bb", "tp26"], "#E2464F"),
      wire("wmn", ["motor", "-"], ["bb", "j16"], "#1B1C1F"),
    ],
  },
});
READY[READY.length - 1].steps[0].add.push("bnl");

// Distance alarm: HC-SR04 in c4–c7 (VCC, Trig, Echo, GND) facing you; buzzer
// in e20/e23 on pin 8.
READY.push({
  id: "distance_alarm",
  level: "intermediate",
  program: "distance_alarm",
  steps: [
    { add: ["uno", "bb", "gnd"], focus: "uno" },
    { add: ["sonar", "w5v", "wsg"], focus: "sonar" },
    { add: ["wt", "we"], focus: "sonar" },
    { add: ["bz", "wb", "wbn"], focus: "bz" },
  ],
  circuit: {
    program: "distance_alarm",
    parts: [UNO, BB, { id: "sonar", type: "sonar", x: hole("c5").x + 1.27, z: hole("c5").z, rot: 0, value: 100 }, { id: "bz", type: "buzzer", x: hole("e20").x + 3.81, z: hole("e20").z, rot: 0 }],
    links: [
      wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("w5v", ["uno", "5V"], ["bb", "a4"], "#E2464F"),
      wire("wsg", ["bb", "a7"], ["bb", "tn7"], "#2B2F35"),
      wire("wt", ["uno", "D9"], ["bb", "a5"], "#F2C230"),
      wire("we", ["uno", "D10"], ["bb", "a6"], "#3A8DDE"),
      wire("wb", ["uno", "D8"], ["bb", "a20"], "#F08A24"),
      wire("wbn", ["bb", "a23"], ["bb", "tn23"], "#2B2F35"),
    ],
  },
});

// The 16×2 screen on the mat in front of the Arduino, wired straight to the
// Uno's 5V, GND, A4 (SDA) and A5 (SCL).
READY.push({
  id: "lcd_hello",
  level: "beginner",
  program: "lcd_hello",
  steps: [
    { add: ["uno"], focus: "uno" },
    { add: ["lcd"], focus: "lcd" },
    { add: ["wg", "wv"], focus: "lcd" },
    { add: ["wd", "wc"], focus: "lcd" },
  ],
  circuit: {
    program: "lcd_hello",
    parts: [UNO, { id: "lcd", type: "lcd", x: 40, z: 74, rot: 0 }],
    links: [
      wire("wg", ["lcd", "GND"], ["uno", "GND2"], "#2B2F35"),
      wire("wv", ["lcd", "VCC"], ["uno", "5V"], "#E2464F"),
      wire("wd", ["lcd", "SDA"], ["uno", "A4"], "#3A8DDE"),
      wire("wc", ["lcd", "SCL"], ["uno", "A5"], "#F2C230"),
    ],
  },
});

// Fade: the Blink circuit, but the LED on pin 9 (a PWM pin).
READY.push({
  id: "fade",
  level: "beginner",
  program: "fade",
  steps: [
    { add: ["uno", "bb"], focus: "uno" },
    { add: ["led1"], focus: "led1" },
    { add: ["w9"], focus: "w9" },
    { add: ["r1", "gnd"], focus: "r1" },
  ],
  circuit: {
    program: "fade",
    parts: [UNO, BB, led("led1", "e10", "#3A8DDE")],
    links: [wire("w9", ["uno", "D9"], ["bb", "c10"], "#3A8DDE"), res("r1", "a11", "tn11"), wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35")],
  },
});

// Sonar radar: the turret stands behind the boards looking away from you, so
// 0° is on your right and 180° on your left, like on the radar screen. Its
// power comes from the breadboard's top rails; TRIG D7, ECHO D8, servo D9.
// Two boxes on the desk give it something to find.
READY.push({
  id: "sonar_radar",
  level: "intermediate",
  program: "sonar_radar",
  steps: [
    { add: ["uno", "bb", "w5", "wg"], focus: "uno" },
    { add: ["turret"], focus: "turret" },
    { add: ["sv", "sg", "pv", "pg"], focus: "turret" },
    { add: ["ss", "st", "se"], focus: "turret" },
    { add: ["box1", "box2"], focus: "box1" },
  ],
  circuit: {
    program: "sonar_radar",
    parts: [UNO, BB, { id: "turret", type: "turret", x: -6, z: -66, rot: 0 }, { id: "box1", type: "block", x: 62, z: -168, rot: 0 }, { id: "box2", type: "block", x: -92, z: -196, rot: 0 }],
    links: [
      wire("w5", ["uno", "5V"], ["bb", "tp2"], "#E2464F"),
      wire("wg", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("sv", ["turret", "S5V"], ["bb", "tp4"], "#E2464F"),
      wire("sg", ["turret", "SGND"], ["bb", "tn4"], "#5B3A21"),
      wire("pv", ["turret", "VCC"], ["bb", "tp7"], "#E2464F"),
      wire("pg", ["turret", "GND"], ["bb", "tn8"], "#2B2F35"),
      wire("ss", ["turret", "SIG"], ["uno", "D9"], "#F08A24"),
      wire("st", ["turret", "TRIG"], ["uno", "D7"], "#F2C230"),
      wire("se", ["turret", "ECHO"], ["uno", "D8"], "#2FA35C"),
    ],
  },
});

// Weather station: DHT22 in c4–c6 (+, DATA, −) with DATA to D2; BMP280 in
// c12–c15 (VCC, GND, SCL, SDA) on the I2C pins; the 16×2 screen shares SDA and
// SCL through the same breadboard columns. Top rails from the Arduino, bottom
// rails joined to them for the screen.
READY.push({
  id: "weather_station",
  level: "intermediate",
  program: "weather_station",
  steps: [
    { add: ["uno", "bb", "w5", "wg"], focus: "uno" },
    { add: ["dht", "d5v", "dg", "dd"], focus: "dht" },
    { add: ["bmp", "b5v", "bg", "bscl", "bsda"], focus: "bmp" },
    { add: ["lcd", "jp", "jn", "lv", "lg", "lsda", "lscl"], focus: "lcd" },
  ],
  circuit: {
    program: "weather_station",
    parts: [
      UNO, BB,
      { id: "dht", type: "dht", x: hole("c5").x, z: hole("c5").z, rot: 0, value: 24, humid: 60 },
      { id: "bmp", type: "bmp", x: hole("c13").x + 1.27, z: hole("c13").z, rot: 0, value: 1013 },
      { id: "lcd", type: "lcd", x: -12, z: 88, rot: 0 },
    ],
    links: [
      wire("w5", ["uno", "5V"], ["bb", "tp2"], "#E2464F"),
      wire("wg", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("d5v", ["bb", "a4"], ["bb", "tp4"], "#E2464F"),
      wire("dg", ["bb", "a6"], ["bb", "tn7"], "#2B2F35"),
      wire("dd", ["uno", "D2"], ["bb", "a5"], "#33C27A"),
      wire("b5v", ["bb", "a12"], ["bb", "tp11"], "#E2464F"),
      wire("bg", ["bb", "a13"], ["bb", "tn13"], "#2B2F35"),
      wire("bscl", ["uno", "A5"], ["bb", "a14"], "#F2C230"),
      wire("bsda", ["uno", "A4"], ["bb", "a15"], "#3A8DDE"),
      wire("jp", ["bb", "tp26"], ["bb", "bp26"], "#E2464F"),
      wire("jn", ["bb", "tn27"], ["bb", "bn27"], "#2B2F35"),
      wire("lv", ["lcd", "VCC"], ["bb", "bp20"], "#E2464F"),
      wire("lg", ["lcd", "GND"], ["bb", "bn21"], "#2B2F35"),
      wire("lsda", ["lcd", "SDA"], ["bb", "e15"], "#3A8DDE"),
      wire("lscl", ["lcd", "SCL"], ["bb", "e14"], "#F2C230"),
    ],
  },
});

// Robot car: the parts laid out on the bench the way they sit on the car — left
// wheel on the left, right wheel on the right (that is how the test room knows
// which is which). L298N in front of the Arduino, 4 × AA pack on the right,
// the distance sensor on the breadboard.
READY.push({
  id: "robot_car",
  level: "intermediate",
  program: "robot_car",
  film: true,
  working: "car",
  steps: [
    { add: ["uno", "bb", "wg"], focus: "uno" },
    { add: ["sonar", "w5v", "wsg", "wt", "we"], focus: "sonar" },
    { add: ["drv", "bat", "bv", "bg", "dg"], focus: "drv" },
    { add: ["left", "right", "o1", "o2", "o3", "o4"], focus: "drv" },
    { add: ["ena", "in1", "in2", "in3", "in4", "enb"], focus: "drv" },
  ],
  circuit: {
    program: "robot_car",
    parts: [
      UNO, BB,
      { id: "sonar", type: "sonar", x: hole("c5").x + 1.27, z: hole("c5").z, rot: 0, value: 100 },
      { id: "drv", type: "driver", x: -40, z: 84, rot: 0 },
      { id: "left", type: "gear", x: -140, z: 52, rot: 0 },
      { id: "right", type: "gear", x: 44, z: 74, rot: 0 },
      { id: "bat", type: "battery", x: 120, z: 66, rot: 0, volts: 6 },
    ],
    links: [
      wire("wg", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("w5v", ["uno", "5V"], ["bb", "a4"], "#E2464F"),
      wire("wsg", ["bb", "a7"], ["bb", "tn7"], "#2B2F35"),
      wire("wt", ["uno", "D12"], ["bb", "a5"], "#F2C230"),
      wire("we", ["uno", "D11"], ["bb", "a6"], "#3A8DDE"),
      wire("bv", ["bat", "+"], ["drv", "VS"], "#E2464F"),
      wire("bg", ["bat", "-"], ["drv", "GND"], "#2B2F35"),
      wire("dg", ["drv", "GND"], ["uno", "GND2"], "#2B2F35"),
      wire("o1", ["drv", "OUT1"], ["left", "+"], "#E2464F"),
      wire("o2", ["drv", "OUT2"], ["left", "-"], "#2B2F35"),
      wire("o3", ["drv", "OUT3"], ["right", "+"], "#E2464F"),
      wire("o4", ["drv", "OUT4"], ["right", "-"], "#2B2F35"),
      wire("ena", ["uno", "D5"], ["drv", "ENA"], "#F08A24"),
      wire("in1", ["uno", "D7"], ["drv", "IN1"], "#F2C230"),
      wire("in2", ["uno", "D8"], ["drv", "IN2"], "#33C27A"),
      wire("in3", ["uno", "D9"], ["drv", "IN3"], "#3A8DDE"),
      wire("in4", ["uno", "D10"], ["drv", "IN4"], "#9B59D0"),
      wire("enb", ["uno", "D6"], ["drv", "ENB"], "#F08A24"),
    ],
  },
});

// Drone motor test stand: the knob on the breadboard (A0) sets the throttle;
// the ESC listens on D9 like a servo, takes its power from a 3S LiPo and turns
// the brushless motor on the thrust stand. Its GND joins the Arduino's; its 5 V
// (BEC) stays unconnected while the Arduino is on USB.
READY.push({
  id: "motor_stand",
  level: "intermediate",
  program: "motor_stand",
  steps: [
    { add: ["uno", "bb", "w5", "wg"], focus: "uno" },
    { add: ["pot", "wp1", "wp2", "wa0"], focus: "pot" },
    { add: ["esc", "lipo", "eb1", "eb2"], focus: "esc" },
    { add: ["stand", "pa", "pb", "pc"], focus: "stand" },
    { add: ["sg", "ss"], focus: "esc" },
  ],
  circuit: {
    program: "motor_stand",
    parts: [
      UNO, BB,
      { id: "pot", type: "pot", x: hole("f10").x, z: hole("f10").z, rot: 0, value: 0 },
      { id: "esc", type: "esc", x: 40, z: 80, rot: 0 },
      { id: "lipo", type: "battery", x: 130, z: 66, rot: 0, volts: 11.1 },
      { id: "stand", type: "bldc", x: -112, z: 112, rot: 0 },
    ],
    links: [
      wire("w5", ["uno", "5V"], ["bb", "bp2"], "#E2464F"),
      wire("wg", ["uno", "GND"], ["bb", "bn2"], "#2B2F35"),
      wire("wp1", ["bb", "j9"], ["bb", "bn9"], "#2B2F35"),
      wire("wp2", ["bb", "j11"], ["bb", "bp11"], "#E2464F"),
      wire("wa0", ["uno", "A0"], ["bb", "h10"], "#3A8DDE"),
      wire("eb1", ["esc", "BAT+"], ["lipo", "+"], "#E2464F"),
      wire("eb2", ["esc", "BAT-"], ["lipo", "-"], "#2B2F35"),
      wire("pa", ["esc", "A"], ["stand", "A"], "#1B1C1F"),
      wire("pb", ["esc", "B"], ["stand", "B"], "#1B1C1F"),
      wire("pc", ["esc", "C"], ["stand", "C"], "#1B1C1F"),
      wire("sg", ["esc", "SGND"], ["uno", "GND2"], "#5B3A21"),
      wire("ss", ["esc", "SIG"], ["uno", "D9"], "#F08A24"),
    ],
  },
});

// Quadcopter: an F450 kit (motors, ESCs and power board already on the frame),
// the flight controller and the receiver on the top plate, the LiPo under it.
// No Arduino: the flight controller has its own program; you fly it with the
// keyboard in the test room. The motor order is the standard quad X one.
READY.push({
  id: "quad_f450",
  level: "intermediate",
  program: "blink",
  film: true,
  working: "drone",
  steps: [
    { add: ["frame", "lipo", "b1", "b2"], focus: "frame" },
    { add: ["fc", "p5", "pg"], focus: "fc" },
    { add: ["rx", "r5", "rg", "rs"], focus: "rx" },
    { add: ["m1", "m2", "m3", "m4"], focus: "fc" },
  ],
  circuit: {
    program: "blink",
    parts: [
      { id: "frame", type: "f450", x: 0, z: 0, rot: 0 },
      { id: "lipo", type: "battery", x: 0, z: 0, rot: 3, volts: 11.1 },
      { id: "fc", type: "fc", x: 10, z: -10, rot: 0, y: 96 },
      { id: "rx", type: "rx", x: -10, z: 32, rot: 0, y: 96 },
    ],
    links: [
      wire("b1", ["lipo", "+"], ["frame", "BAT+"], "#E2464F"),
      wire("b2", ["lipo", "-"], ["frame", "BAT-"], "#2B2F35"),
      wire("p5", ["frame", "5V"], ["fc", "5V"], "#E2464F"),
      wire("pg", ["frame", "GND"], ["fc", "GND"], "#2B2F35"),
      wire("r5", ["rx", "5V"], ["fc", "5V"], "#E2464F"),
      wire("rg", ["rx", "GND"], ["fc", "GND"], "#2B2F35"),
      wire("rs", ["rx", "SIG"], ["fc", "RC"], "#F2C230"),
      wire("m1", ["frame", "FR"], ["fc", "M1"], "#F08A24"),
      wire("m2", ["frame", "RL"], ["fc", "M2"], "#F08A24"),
      wire("m3", ["frame", "FL"], ["fc", "M3"], "#F08A24"),
      wire("m4", ["frame", "RR"], ["fc", "M4"], "#F08A24"),
    ],
  },
});

// ─── The everyday Arduino lessons: timing, buttons, counting, smoothing ──────

READY.push(
  {
    id: "blink_two",
    level: "beginner",
    program: "blink_two",
    steps: [
      { add: ["uno", "bb"], focus: "uno" },
      { add: ["led1", "w13", "r1", "gnd"], focus: "led1" },
      { add: ["led2", "w12", "r2"], focus: "led2" },
    ],
    circuit: {
      program: "blink_two",
      parts: [UNO, BB, led("led1", "e10", "#FF3B4E"), led("led2", "e16", "#22D36F")],
      links: [
        wire("w13", ["uno", "D13"], ["bb", "c10"], "#E2464F"),
        res("r1", "a11", "tn11"),
        wire("w12", ["uno", "D12"], ["bb", "c16"], "#33C27A"),
        res("r2", "a17", "tn17"),
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      ],
    },
  },
  {
    id: "toggle_button",
    level: "beginner",
    program: "toggle_button",
    steps: [
      { add: ["uno", "bb"], focus: "uno" },
      { add: ["led1", "w13", "r1", "gnd"], focus: "led1" },
      { add: ["btn", "w2", "wb", "gnd2"], focus: "btn" },
    ],
    circuit: {
      program: "toggle_button",
      parts: [UNO, BB, led("led1", "e10", "#3A8DDE"), button("btn", 20)],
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
  {
    id: "binary_counter",
    level: "beginner",
    program: "binary_counter",
    steps: [
      { add: ["uno", "bb", "gnd"], focus: "uno" },
      { add: ["led4", "w13", "r4"], focus: "led4" },
      { add: ["led2", "w12", "r2"], focus: "led2" },
      { add: ["led1", "w11", "r1"], focus: "led1" },
      { add: ["btn", "w2", "wb", "gnd2"], focus: "btn" },
    ],
    circuit: {
      program: "binary_counter",
      parts: [UNO, BB, led("led4", "e10", "#FF3B4E"), led("led2", "e15", "#FFC21A"), led("led1", "e20", "#22D36F"), button("btn", 25)],
      links: [
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
        wire("w13", ["uno", "D13"], ["bb", "c10"], "#E2464F"),
        res("r4", "a11", "tn11"),
        wire("w12", ["uno", "D12"], ["bb", "c15"], "#F2C230"),
        res("r2", "a16", "tn16"),
        wire("w11", ["uno", "D11"], ["bb", "c20"], "#33C27A"),
        res("r1", "a21", "tn21"),
        wire("w2", ["uno", "D2"], ["bb", "c25"], "#3A8DDE"),
        wire("wb", ["bb", "h28"], ["bb", "bn28"], "#2B2F35"),
        wire("gnd2", ["uno", "GND2"], ["bb", "bn2"], "#2B2F35"),
      ],
    },
  },
  {
    id: "crossing",
    level: "intermediate",
    program: "crossing",
    steps: [
      { add: ["uno", "bb", "gnd"], focus: "uno" },
      { add: ["ledR", "ledY", "ledG", "rR", "rY", "rG"], focus: "ledR" },
      { add: ["wR", "wY", "wG"], focus: "wR" },
      { add: ["btn", "w2", "wb", "gnd2"], focus: "btn" },
    ],
    circuit: {
      program: "crossing",
      parts: [UNO, BB, led("ledR", "e10", "#FF3B4E"), led("ledY", "e14", "#FFC21A"), led("ledG", "e18", "#22D36F"), button("btn", 24)],
      links: [
        wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
        res("rR", "a11", "tn11"),
        res("rY", "a15", "tn15"),
        res("rG", "a19", "tn19"),
        wire("wR", ["uno", "D13"], ["bb", "c10"], "#E2464F"),
        wire("wY", ["uno", "D12"], ["bb", "c14"], "#F2C230"),
        wire("wG", ["uno", "D11"], ["bb", "c18"], "#33C27A"),
        wire("w2", ["uno", "D2"], ["bb", "c24"], "#3A8DDE"),
        wire("wb", ["bb", "h27"], ["bb", "bn27"], "#2B2F35"),
        wire("gnd2", ["uno", "GND2"], ["bb", "bn2"], "#2B2F35"),
      ],
    },
  },
  {
    id: "knob_dimmer",
    level: "beginner",
    program: "knob_dimmer",
    steps: [
      { add: ["uno", "bb", "w5", "wg"], focus: "uno" },
      { add: ["pot", "wp1", "wp2", "wa0"], focus: "pot" },
      { add: ["led1", "w9", "r1", "gt"], focus: "led1" },
    ],
    circuit: {
      program: "knob_dimmer",
      parts: [UNO, BB, { id: "pot", type: "pot", x: hole("f10").x, z: hole("f10").z, rot: 0, value: 0.5 }, led("led1", "e20", "#FFC21A")],
      links: [
        wire("w5", ["uno", "5V"], ["bb", "bp2"], "#E2464F"),
        wire("wg", ["uno", "GND"], ["bb", "bn2"], "#2B2F35"),
        wire("wp1", ["bb", "j9"], ["bb", "bn9"], "#2B2F35"),
        wire("wp2", ["bb", "j11"], ["bb", "bp11"], "#E2464F"),
        wire("wa0", ["uno", "A0"], ["bb", "h10"], "#3A8DDE"),
        wire("w9", ["uno", "D9"], ["bb", "c20"], "#F08A24"),
        res("r1", "a21", "tn21"),
        wire("gt", ["uno", "GND2"], ["bb", "tn2"], "#2B2F35"),
      ],
    },
  },
);
{
  const smooth = sensorProject("smooth_light", "ldr", "A0", "#3A8DDE", "D9");
  smooth.level = "intermediate";
  for (const p of smooth.circuit.parts) if (p.type === "ldr") p.value = 0.35;
  READY.push(smooth);
}

// Melody: a passive buzzer in e20/e23, + leg on pin 8, − leg to GND.
READY.push({
  id: "melody",
  level: "beginner",
  program: "melody",
  steps: [
    { add: ["uno", "bb", "gnd"], focus: "uno" },
    { add: ["bz", "wb", "wbn"], focus: "bz" },
  ],
  circuit: {
    program: "melody",
    parts: [UNO, BB, { id: "bz", type: "buzzer", kind: "piezo", x: hole("e20").x + 3.81, z: hole("e20").z, rot: 0 }],
    links: [
      wire("gnd", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("wb", ["uno", "D8"], ["bb", "a20"], "#F08A24"),
      wire("wbn", ["bb", "a23"], ["bb", "tn23"], "#2B2F35"),
    ],
  },
});

// Serial commands: an LED on pin 9 that obeys what you type.
READY.push({
  id: "serial_commands",
  level: "beginner",
  program: "serial_commands",
  steps: [
    { add: ["uno", "bb", "gt"], focus: "uno" },
    { add: ["led1", "w9", "r1"], focus: "led1" },
  ],
  circuit: {
    program: "serial_commands",
    parts: [UNO, BB, led("led1", "e20", "#22D36F")],
    links: [
      wire("gt", ["uno", "GND"], ["bb", "tn2"], "#2B2F35"),
      wire("w9", ["uno", "D9"], ["bb", "c20"], "#F08A24"),
      res("r1", "a21", "tn21"),
    ],
  },
});

/** The program a circuit runs: a ready one, or the student's own build. */
export function programOf(c: Circuit): Program {
  if (c.program === "custom" && c.code) return customProgram(c.code.ino, c.code.hex ?? "");
  return PROGRAMS[c.program] ?? PROGRAMS.blink;
}

/** The student's sketch as a Program; the timeline shows the pins it sets as OUTPUT. */
export function customProgram(ino: string, hex: string): Program {
  const pins = [...ino.matchAll(/pinMode\s*\(\s*(\d+)\s*,\s*OUTPUT/g)].map((m) => Number(m[1])).filter((n) => n < 14);
  return { id: "custom", file: "my_code.ino", hex, ino, pins: [...new Set(pins)].slice(0, 4) };
}

/** The circuit as it stands after `step` steps (0 = empty mat). */
export function circuitAt(p: ReadyProject, step: number, fixed: boolean): Circuit {
  const ids = new Set(p.steps.slice(0, step).flatMap((s) => s.add));
  const c: Circuit = {
    program: p.program,
    parts: p.circuit.parts.filter((x) => ids.has(x.id)),
    links: p.circuit.links.filter((x) => ids.has(x.id)),
    ...(p.program === "custom" && p.circuit.code ? { code: p.circuit.code } : {}),
  };
  if (fixed && p.mistake && ids.has(p.mistake.remove)) {
    c.links = c.links.filter((l) => l.id !== p.mistake!.remove);
    c.links.push(p.mistake.add);
  }
  return JSON.parse(JSON.stringify(c)) as Circuit;
}

/** Helpers for building benches elsewhere (the course's lab tests). */
export const kit = { hole, led, button, wire, res };
