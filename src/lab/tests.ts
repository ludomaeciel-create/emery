// The Test Bench: automatic checks of a circuit, like a teacher would do.
// The program runs on its own simulated chip as fast as the PC allows (not in
// real time), the circuit solver says what is lit at each moment, and the
// buttons are pressed for you. Each test passes or fails with a plain reason.

import type { Circuit } from "./model";
import { solve, type SensorWorld } from "./netlist";
import { PROGRAMS } from "./projects";
import { Uno, parseHex } from "./sim";
import type { LabKey } from "./i18n";

export interface TestResult {
  /** i18n key of the test name, and of the hint when it fails. */
  name: LabKey;
  ok: boolean;
  hint?: LabKey;
  vars?: Record<string, string | number>;
}

/** Let the page breathe between test steps. */
const tick = () => new Promise((r) => setTimeout(r, 0));

export async function runTests(c: Circuit, label: (id: string) => string): Promise<TestResult[]> {
  const prog = PROGRAMS[c.program] ?? PROGRAMS.blink;
  const chip = new Uno(parseHex(prog.hex));
  const pressed = new Set<string>();
  const buttons = c.parts.filter((p) => p.type === "button").map((p) => p.id);
  // What the sensors feel; the tests change it like a hand would.
  const env = { light: 0.6, motion: false, loud: false };
  const world: SensorWorld = { light: () => env.light, motion: () => env.motion, loud: () => env.loud };
  const sensors = (t: string) => c.parts.filter((p) => p.type === t);
  const feed = () => {
    const s = solve(c, chip, pressed, world);
    for (const [pin, high] of s.inputs) chip.setInput(pin, high);
    for (const [ch, v] of s.analog) chip.setAnalog(ch, v);
    return s;
  };
  chip.onPin = () => void feed();
  feed();
  /** Which LEDs are lit at simulated time t. */
  const litAt = async (t: number): Promise<string[]> => {
    chip.runUntil(t);
    await tick();
    return [...feed().leds.values()].filter((l) => l.level > 0.05).map((l) => l.id);
  };

  const out: TestResult[] = [];
  const problems = solve(c, null, new Set()).problems;
  out.push(problems.length ? { name: "lab.t.safe", ok: false, hint: "lab.t.safe.no" } : { name: "lab.t.safe", ok: true });
  if (!c.parts.some((p) => p.type === "uno")) {
    out.push({ name: "lab.t.board", ok: false, hint: "lab.t.board.no" });
    return out;
  }
  const names = (ids: string[]) => ids.map(label).join(", ");

  if (prog.id === "blink") {
    const a = await litAt(0.5), b = await litAt(1.5), c2 = await litAt(2.5), d = await litAt(3.5);
    const blinker = a.find((id) => !b.includes(id) && c2.includes(id) && !d.includes(id));
    out.push(a.length ? { name: "lab.t.blink.on", ok: true, vars: { what: names(a) } } : { name: "lab.t.blink.on", ok: false, hint: "lab.t.noLight" });
    out.push(a.length && a.some((id) => !b.includes(id)) ? { name: "lab.t.blink.off", ok: true } : { name: "lab.t.blink.off", ok: false, hint: "lab.t.blink.off.no" });
    out.push(blinker ? { name: "lab.t.blink.again", ok: true } : { name: "lab.t.blink.again", ok: false, hint: "lab.t.blink.off.no" });
  } else if (prog.id === "traffic_light") {
    // Red 0–3 s, yellow 3–4 s, green 4–7 s, then red again.
    const red = await litAt(1.5), yellow = await litAt(3.5), green = await litAt(5.5), again = await litAt(8.5);
    const one = (x: string[]) => x.length === 1;
    out.push(one(red) ? { name: "lab.t.tl.red", ok: true, vars: { what: names(red) } } : { name: "lab.t.tl.red", ok: false, hint: red.length ? "lab.t.oneOnly" : "lab.t.noLight", vars: { pin: 13 } });
    out.push(one(yellow) && yellow[0] !== red[0] ? { name: "lab.t.tl.yellow", ok: true, vars: { what: names(yellow) } } : { name: "lab.t.tl.yellow", ok: false, hint: yellow.length ? "lab.t.oneOnly" : "lab.t.noLight", vars: { pin: 12 } });
    out.push(one(green) && green[0] !== red[0] && green[0] !== yellow[0] ? { name: "lab.t.tl.green", ok: true, vars: { what: names(green) } } : { name: "lab.t.tl.green", ok: false, hint: green.length ? "lab.t.oneOnly" : "lab.t.noLight", vars: { pin: 11 } });
    out.push(one(again) && again[0] === red[0] ? { name: "lab.t.tl.again", ok: true } : { name: "lab.t.tl.again", ok: false, hint: "lab.t.tl.again.no" });
  } else if (prog.id === "button_led") {
    const up = await litAt(0.5);
    for (const b of buttons) pressed.add(b);
    feed();
    const down = await litAt(0.9);
    pressed.clear();
    feed();
    const after = await litAt(1.3);
    if (!buttons.length) out.push({ name: "lab.t.btn.press", ok: false, hint: "lab.t.btn.none" });
    else {
      out.push(!up.length ? { name: "lab.t.btn.up", ok: true } : { name: "lab.t.btn.up", ok: false, hint: "lab.t.btn.up.no" });
      out.push(down.length ? { name: "lab.t.btn.press", ok: true, vars: { what: names(down) } } : { name: "lab.t.btn.press", ok: false, hint: "lab.t.btn.press.no" });
      out.push(down.length && !after.length ? { name: "lab.t.btn.release", ok: true } : { name: "lab.t.btn.release", ok: false, hint: "lab.t.btn.up.no" });
    }
  } else if (prog.id === "night_light") {
    if (!sensors("ldr").length) out.push({ name: "lab.t.sensor.add", ok: false, hint: "lab.t.sensor.none", vars: { what: "ldr" } });
    else {
      env.light = 1;
      feed();
      const bright = await litAt(1);
      env.light = 0.05;
      feed();
      const dark = await litAt(2);
      env.light = 1;
      feed();
      const back = await litAt(3);
      out.push(!bright.length ? { name: "lab.t.night.day", ok: true } : { name: "lab.t.night.day", ok: false, hint: "lab.t.night.day.no" });
      out.push(dark.length ? { name: "lab.t.night.dark", ok: true, vars: { what: names(dark) } } : { name: "lab.t.night.dark", ok: false, hint: "lab.t.sensor.wire" });
      out.push(dark.length && !back.length ? { name: "lab.t.night.back", ok: true } : { name: "lab.t.night.back", ok: false, hint: "lab.t.night.day.no" });
    }
  } else if (prog.id === "motion_alarm") {
    if (!sensors("pir").length) out.push({ name: "lab.t.sensor.add", ok: false, hint: "lab.t.sensor.none", vars: { what: "pir" } });
    else {
      const still = await litAt(0.5);
      env.motion = true;
      feed();
      const moving = await litAt(1);
      env.motion = false;
      feed();
      const after = await litAt(1.5);
      out.push(!still.length ? { name: "lab.t.motion.still", ok: true } : { name: "lab.t.motion.still", ok: false, hint: "lab.t.motion.still.no" });
      out.push(moving.length ? { name: "lab.t.motion.move", ok: true, vars: { what: names(moving) } } : { name: "lab.t.motion.move", ok: false, hint: "lab.t.sensor.wire" });
      out.push(moving.length && !after.length ? { name: "lab.t.motion.stop", ok: true } : { name: "lab.t.motion.stop", ok: false, hint: "lab.t.motion.still.no" });
    }
  } else if (prog.id === "clap_light") {
    if (!sensors("mic").length) out.push({ name: "lab.t.sensor.add", ok: false, hint: "lab.t.sensor.none", vars: { what: "mic" } });
    else {
      const quiet = await litAt(0.5);
      const clapAt = async (t: number) => {
        env.loud = true;
        feed();
        await litAt(t + 0.1);
        env.loud = false;
        feed();
        return litAt(t + 0.8);
      };
      const one = await clapAt(0.6);
      const two = await clapAt(1.6);
      out.push(!quiet.length ? { name: "lab.t.clap.quiet", ok: true } : { name: "lab.t.clap.quiet", ok: false, hint: "lab.t.clap.quiet.no" });
      out.push(one.length ? { name: "lab.t.clap.on", ok: true, vars: { what: names(one) } } : { name: "lab.t.clap.on", ok: false, hint: "lab.t.sensor.wire" });
      out.push(one.length && !two.length ? { name: "lab.t.clap.off", ok: true } : { name: "lab.t.clap.off", ok: false, hint: "lab.t.clap.quiet.no" });
    }
  }
  return out;
}
