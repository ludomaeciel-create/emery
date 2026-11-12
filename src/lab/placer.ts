// From a Project Builder plan to a circuit on the lab's bench: Emery's plan
// lists parts and wires ("uno.D9" → "r1.1"), not places. This lays them out as
// a student would: the Uno on the left, the breadboard on the right, small
// parts plugged into the breadboard left to right, ground and 5 V on the
// rails, modules with their own pins (servo, LCD) beside the board, and short
// jumpers for everything else. It also cuts the build into steps for "Guide me".

import { moduleDef, moduleStart } from "./modules";
import { breadboardHoles, insertion, pluggable, snap, SIZE, type Circuit, type Linked, type Placed, type PlacedType } from "./model";
import { BB, UNO } from "./projects";

export interface PlanPart {
  id: string;
  name: string;
  why?: string;
}
export interface PlanWire {
  from: string;
  to: string;
  color?: string;
}
export interface Plan {
  title: string;
  summary?: string;
  parts: PlanPart[];
  wires: PlanWire[];
  code: string;
  libraries?: string[];
}

/** One step of the build: what it adds, and words for it. */
export interface PlacedStep {
  add: string[];
  focus: string;
  /** The plan part it adds (null: the board and breadboard). */
  part: PlanPart | null;
  /** "D9 (through the 220 Ω resistor)", "GND"… what each of its pins goes to. */
  pins: { pin: string; to: string[] }[];
}

export interface Placement {
  circuit: Circuit;
  steps: PlacedStep[];
  /** Plan parts the lab has no model for. */
  skipped: string[];
  /** Plan wire ends that couldn't be understood ("led1.X"). */
  loose: string[];
  /** Libraries the lab's compiler doesn't have. */
  missingLibs: string[];
  error?: "noboard" | "esp";
}

type Kind = PlacedType | "res" | "passive" | "piezo" | "dht11" | `mod:${string}`;

/** What a plan part is, from its id and name. */
export function labKind(part: { id: string; name: string }): Kind | "esp" | null {
  const s = `${part.id} ${part.name}`.toLowerCase();
  if (/breadboard|jumper|dupont|\bwires?\b|cable|usb/.test(s)) return "passive";
  if (/esp32|esp8266|pico|rp2040|micro:?bit|raspberry|stm32/.test(s)) return "esp";
  if (/\buno\b|arduino|nano\b|leonardo|mega/.test(s)) return "uno";
  if (/lcd|1602|16\s?x\s?2/.test(s)) return "lcd";
  // Kit modules (modules.ts), before the generic words below (switch, light sensor, led…).
  for (const [re, kind] of MOD_WORDS) if (re.test(s)) return `mod:${kind}`;
  if (/hc-?sr04|ultrason|sonar|distance sensor/.test(s)) return "sonar";
  if (/\bpir\b|hc-?sr501|motion/.test(s)) return "pir";
  if (/servo|sg90|mg90/.test(s)) return "servo";
  if (/dht\s?-?11/.test(s)) return "dht11";
  if (/dht|am2302/.test(s)) return "dht";
  if (/bmp\s?280|bme\s?280|pressure/.test(s)) return "bmp";
  if (/tmp\s?36|lm35|temperature sensor/.test(s)) return "tmp";
  if (/\bldr\b|photo\s?(resistor|cell)|light.?(dependent|sensor)/.test(s)) return "ldr";
  if (/microphone|\bmic\b|sound sensor|ky-?03[78]/.test(s)) return "mic";
  if (/potentiometer|\bpot\b|knob|trimmer/.test(s)) return "pot";
  if (/passive buzzer|piezo/.test(s)) return "piezo";
  if (/buzzer/.test(s)) return "buzzer";
  if (/button|push|tactile|switch/.test(s)) return "button";
  if (/transistor|2n2222|pn2222|bc547|\bnpn\b/.test(s)) return "npn";
  if (/resistor|\bohms?\b|Ω|\d\s?k\b/.test(s)) return "res";
  if (/rgb/.test(s)) return "rgb";
  if (/\bled\b|led\d/.test(s)) return "led";
  return null;
}

/** Words that name a kit module in a plan. */
const MOD_WORDS: [RegExp, string][] = [
  [/joystick|ky-?023|thumb ?stick/, "joystick"],
  [/74hc595|\b595\b|shift register/, "hc595"],
  [/keypad|key ?pad|membrane|4.?x.?4 keys/, "keypad"],
  [/stepper|28byj|uln-?2003/, "stepper"],
  [/oled|ssd1306|sh1106|0\.96|128 ?x ?64 (screen|display)/, "oled"],
  [/\bir\b.*(receiver|remote)|infrared (receiver|remote)|vs1838|ky-?022|tsop|1838/, "irrecv"],
  [/4.?in.?1|32.?x.?8|fc-?16|max7219.*(x ?4|4)/, "max7219x4"],
  [/max7219|8.?x.?8|dot matrix|led matrix/, "max7219"],
  [/tm1637|4.?digit|four.?digit|clock display/, "tm1637"],
  [/7.?seg|seven.?seg|5161/, "seg7"],
  [/relay|ky-?019|srd-?05/, "relay"],
  [/laser|ky-?008/, "laser"],
  [/tilt|sw-?520|ky-?020|ball switch/, "tilt"],
  [/reed|ky-?021/, "reed"],
  [/hall|a3144|ky-?003|magnetic sensor/, "hall"],
  [/flame|fire sensor|ky-?026/, "flame"],
  [/obstacle|fc-?51|ir (proximity|avoid)/, "irobst"],
  [/line (track|sensor|follow)|tcrt-?5000|tracking sensor/, "line"],
  [/touch|ttp-?223|capacitive/, "touch"],
  [/knock|ky-?031/, "knock"],
  [/vibration motor|coin motor|vibrat(ing|or) motor/, "vmotor"],
  [/vibration|sw-?420|shake/, "shake"],
  [/thermistor|\bntc\b|ky-?013/, "thermistor"],
  [/water (level|sensor)|liquid level/, "water"],
  [/soil|moisture|fc-?28|yl-?69/, "soil"],
  [/rain|raindrop|fc-?37|yl-?83/, "rain"],
  [/mq-?135|air quality/, "mq135"],
  [/mq-?\d|\bgas\b|smoke/, "mq2"],
  [/ky-?018|photoresistor module|light module/, "lightmod"],
  [/\bfsr\b|force (sensitive|sensor)|pressure pad/, "fsr"],
  [/two.?colou?r led|bi-?colou?r|ky-?011/, "led2"],
  [/7.?colou?r|seven.?colou?r|flash(ing)? led|ky-?034/, "led7"],
  [/traffic.?light module|traffic light led module/, "traffic"],
  [/buzzer module|ky-?012/, "buzzmod"],
];

const LED_COLORS: [RegExp, string][] = [[/red/, "#FF3B30"], [/green/, "#22D36F"], [/yellow|amber/, "#FFD60A"], [/blue/, "#3A8DDE"], [/white/, "#F5F5F0"], [/orange/, "#FF9500"]];
const ledColor = (name: string) => LED_COLORS.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? "#FF3B30";

export function ohmsOf(name: string): number {
  const m = name.toLowerCase().replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(k|m)?\s*(?:Ω|ohm|r\b)?/);
  if (!m) return 220;
  const v = Math.round(parseFloat(m[1]) * (m[2] === "k" ? 1000 : m[2] === "m" ? 1_000_000 : 1));
  return v >= 1 ? v : 220;
}

/** Libraries the lab's compiler knows. */
const LIBS = ["servo", "wire", "liquidcrystal_i2c", "liquidcrystal i2c", "dht", "dht sensor library", "adafruit_bmp280", "adafruit bmp280", "pitches", "spi", "tm1637display", "ledcontrol", "keypad", "stepper", "irremote", "adafruit_ssd1306", "adafruit ssd1306", "adafruit_gfx", "adafruit gfx", "adafruit gfx library"];

/** A plan's pin name → the lab's, for each kind. null = not understood. */
function pinFor(kind: Kind, raw: string, legs: Map<string, string>): string | null {
  const p = raw.trim().toLowerCase().replace(/^pin\s*/, "").replace(/\s+/g, "");
  const two = (names: [string, string]) => {
    const known = legs.get(p);
    if (known) return known;
    if (/^(1|a|left|in|\+|pos)$/.test(p) && ![...legs.values()].includes(names[0])) return legs.set(p, names[0]), names[0];
    if (/^(2|b|right|out|-|−|neg)$/.test(p) && ![...legs.values()].includes(names[1])) return legs.set(p, names[1]), names[1];
    if (legs.size >= 2) return null;
    const leg = legs.size === 0 ? names[0] : names[1];
    legs.set(p, leg);
    return leg;
  };
  const vcc = /^(vcc|v\+|\+|5v|\+5v|vin|power|red|\+vs|vdd)$/, gnd = /^(gnd|-|−|ground|black|brown|vss)$/;
  if (kind.startsWith("mod:")) {
    const def = moduleDef(kind.slice(4));
    if (!def) return null;
    const names = [...def.pins, ...Object.keys(def.terms ?? {})];
    const exact = names.find((n) => n.toLowerCase() === p);
    if (exact) return exact;
    if (vcc.test(p) && names.includes("VCC")) return "VCC";
    if (gnd.test(p) && names.includes("GND")) return "GND";
    // The signal: whatever the plan calls it (S, SIG, OUT, DO, AO, IN, DATA).
    const sig = names.filter((n) => !["VCC", "GND"].includes(n));
    if (/^(ao|a0|analog|aout)$/.test(p)) return sig.find((n) => n === "AO" || n === "S") ?? sig[0] ?? null;
    if (/^(do|d0|digital|dout)$/.test(p)) return sig.find((n) => n === "DO" || n === "OUT" || n === "S") ?? sig[0] ?? null;
    if (/^(s|sig(nal)?|out(put)?|data|in(put)?|i\/?o|ctrl|control|trig)$/.test(p)) return sig.find((n) => !["COM", "NO", "NC"].includes(n)) ?? null;
    if (/^(x|vrx|xout|x-?axis)$/.test(p)) return names.includes("VRX") ? "VRX" : null;
    if (/^(y|vry|yout|y-?axis)$/.test(p)) return names.includes("VRY") ? "VRY" : null;
    if (/^(sw|button|key|btn)$/.test(p)) return names.includes("SW") ? "SW" : null;
    if (/^(normally ?open|n\.?o\.?)$/.test(p)) return names.includes("NO") ? "NO" : null;
    if (/^(normally ?closed|n\.?c\.?)$/.test(p)) return names.includes("NC") ? "NC" : null;
    if (/^(common|c)$/.test(p)) return names.includes("COM") ? "COM" : null;
    if (def.variable) return two([def.variable.a, def.variable.b]);
    return null;
  }
  switch (kind) {
    case "uno": {
      let m = p.match(/^(?:d|digital)?(\d{1,2})$/);
      if (m && +m[1] <= 13) return `D${+m[1]}`;
      m = p.match(/^a(\d)$/);
      if (m && +m[1] <= 5) return `A${m[1]}`;
      if (/^(\+?5v|vcc|\+5)$/.test(p)) return "5V";
      if (/^(3\.?3v|3v3)$/.test(p)) return "3V3";
      if (/^(gnd\d?|ground|-|−)$/.test(p)) return "GND";
      if (p === "vin") return "VIN";
      if (p === "sda") return "A4";
      if (p === "scl") return "A5";
      return null;
    }
    case "led":
      if (/^(a|anode|\+|long|pos(itive)?|in)$/.test(p)) return "A";
      if (/^(k|c|cathode|-|−|short|neg(ative)?|gnd|out)$/.test(p)) return "K";
      return null;
    case "rgb":
      if (/^(r|red)$/.test(p)) return "R";
      if (/^(g|green)$/.test(p)) return "G";
      if (/^(b|blue)$/.test(p)) return "B";
      if (/^(k|c|common|cathode|-|−|gnd)$/.test(p)) return "K";
      return null;
    case "buzzer":
    case "piezo":
      if (/^(\+|pos(itive)?|sig(nal)?|i\/?o|s|vcc|in|long)$/.test(p)) return "P";
      if (/^(-|−|neg(ative)?|gnd|ground|short)$/.test(p)) return "N";
      return two(["P", "N"]);
    case "servo":
      if (/^(sig(nal)?|s|pwm|data|in|orange|yellow|white|control)$/.test(p)) return "SIG";
      if (vcc.test(p)) return "V+";
      if (gnd.test(p)) return "GND";
      return null;
    case "sonar":
      if (vcc.test(p)) return "VCC";
      if (/^trig(ger)?$/.test(p)) return "TRIG";
      if (p === "echo") return "ECHO";
      if (gnd.test(p)) return "GND";
      return null;
    case "pir":
    case "ldr":
    case "mic":
      if (vcc.test(p)) return "VCC";
      if (gnd.test(p)) return "GND";
      if (/^(out(put)?|sig(nal)?|data|o|ao|a0|do|d0|s|analog)$/.test(p)) return "OUT";
      // A bare photoresistor's two legs: the power side and the signal side.
      if (kind === "ldr") return two(["VCC", "OUT"]);
      return null;
    case "tmp":
      if (vcc.test(p)) return "VCC";
      if (gnd.test(p)) return "GND";
      if (/^(out|vout|sig(nal)?|middle|data)$/.test(p)) return "OUT";
      return null;
    case "dht":
    case "dht11":
      if (vcc.test(p)) return "VCC";
      if (gnd.test(p)) return "GND";
      if (/^(data|out|sig(nal)?|s|dat)$/.test(p)) return "DATA";
      return null;
    case "bmp":
    case "lcd":
      if (vcc.test(p)) return "VCC";
      if (gnd.test(p)) return "GND";
      if (p === "sda" || p === "sdi") return "SDA";
      if (p === "scl" || p === "sck") return "SCL";
      return null;
    case "pot":
      if (/^(w|wiper|middle|mid|sig(nal)?|out|2|center|centre)$/.test(p) && p !== "2") return "W";
      if (p === "2" && !legs.has("2")) return legs.set("2", "W"), "W";
      if (vcc.test(p) || p === "1" || p === "end1" || p === "left") return "1";
      if (gnd.test(p) || p === "3" || p === "end2" || p === "right") return "2";
      return null;
    case "npn":
      if (/^(e|emitter)$/.test(p)) return "E";
      if (/^(b|base)$/.test(p)) return "B";
      if (/^(c|collector)$/.test(p)) return "C";
      return null;
    case "button":
      return two(["1a", "2a"]);
    case "res":
      return two(["1", "2"]);
    default:
      return null;
  }
}

/** Where a pluggable part's legs sit, left to right (x offsets), from the model. */
const SPAN: Partial<Record<PlacedType, number>> = { led: 2, rgb: 4, button: 4, buzzer: 4, pot: 3, ldr: 3, pir: 3, mic: 3, tmp: 3, npn: 3, sonar: 4, dht: 3, bmp: 4 };
/** Modules with their own pins beside the board: where they go. */
const SPOTS: [number, number][] = [[40, 64], [100, 64], [-40, 66], [140, 4], [40, -58], [110, -58]];

interface Member {
  kind: "uno" | "col" | "term" | "res";
  /** Uno pin; "bb" column hole name prefix; part terminal; resistor id + leg. */
  part: string;
  pin: string;
  /** Column (for "col"), and the half (rows a–e or f–j). */
  col?: number;
  half?: "top" | "bot";
  /** Which plan part this end belongs to (−1: the board). */
  owner: number;
}

export function placePlan(plan: Plan): Placement {
  const kinds = new Map<string, Kind>();
  const skipped: string[] = [];
  const loose: string[] = [];
  let esp = false;
  for (const part of plan.parts) {
    const k = labKind(part);
    if (k === "esp") esp = true;
    else if (k) kinds.set(part.id, k);
    else skipped.push(part.name);
  }
  const libs = (plan.libraries ?? []).concat([...plan.code.matchAll(/#include\s*[<"]([^>"]+)\.h[>"]/g)].map((m) => m[1]));
  const missingLibs = [...new Set(libs.filter((l) => !LIBS.includes(l.toLowerCase().replace(/\.h$/, "")) && !/^arduino$/i.test(l)))];
  const empty: Placement = { circuit: { parts: [], links: [], program: "blink" }, steps: [], skipped, loose, missingLibs };
  const board = plan.parts.find((p) => kinds.get(p.id) === "uno");
  if (!board) return { ...empty, error: esp ? "esp" : "noboard" };
  for (const p of plan.parts) if (kinds.get(p.id) === "uno" && p !== board) (kinds.delete(p.id), skipped.push(p.name));

  const parts: Placed[] = [{ ...UNO }, { ...BB }];
  const links: Linked[] = [];
  const order = plan.parts.filter((p) => kinds.has(p.id) && kinds.get(p.id) !== "passive" && kinds.get(p.id) !== "uno");
  const idx = new Map(order.map((p, i) => [p.id, i]));
  const labId = new Map<string, string>(); // plan id → lab part id
  const circ = (): Circuit => ({ parts, links, program: "custom" });

  // ─ Place the parts: pluggable ones into the breadboard, left to right; others beside it ─
  const holes = breadboardHoles();
  const at = (name: string) => {
    const h = holes.get(name)!;
    return { x: BB.x + h.x, z: BB.z + h.z };
  };
  let nextCol = { top: 2, bot: 2 };
  let spot = 0;
  const colsOf = new Map<string, Record<string, { col: number; half: "top" | "bot" }>>();
  const safeId = (s: string) => s.replace(/[^a-z0-9_]/gi, "_").slice(0, 24) || "p";
  for (const p of order) {
    const k = kinds.get(p.id)!;
    if (k === "res") continue;
    const type: PlacedType = k === "piezo" ? "buzzer" : k === "dht11" ? "dht" : k.startsWith("mod:") ? "mod" : (k as PlacedType);
    const id = `p_${safeId(p.id)}`;
    labId.set(p.id, id);
    const extra: Partial<Placed> = k === "led" ? { color: ledColor(p.name) } : k === "piezo" ? { kind: "piezo" } : k === "dht11" ? { kind: "dht11" } : k.startsWith("mod:") ? { kind: k.slice(4), value: moduleStart(moduleDef(k.slice(4))!), value2: k === "mod:joystick" ? 0.5 : undefined } : {};
    const mdef = type === "mod" ? moduleDef(extra.kind) : undefined;
    if (pluggable(type) && !mdef?.wired) {
      // Chips and 7-segment displays straddle the middle like buttons, their legs in two rows.
      const straddle = type === "button" || !!mdef?.dip;
      const span = mdef ? (mdef.dip ? mdef.pins.length / 2 : mdef.pins.length) : SPAN[type] ?? 3;
      // Flat modules take the room of their board; upright ones (sensor, LEDs) only their legs.
      const width = mdef ? (mdef.dip ? span : Math.max(span, Math.ceil(mdef.w / 2.54))) : ["pir", "mic", "ldr", "bmp"].includes(type) ? Math.max(span, Math.ceil((SIZE[type]?.[0] ?? 6) / 2.54)) : span;
      // Buttons straddle the middle; everything else sits in the top half, then the bottom.
      const half: "top" | "bot" = straddle ? "top" : nextCol.top + width <= 31 ? "top" : "bot";
      const start = straddle ? Math.max(nextCol.top, nextCol.bot) : half === "top" ? nextCol.top : nextCol.bot;
      const first = start + Math.floor((width - span) / 2);
      const row = half === "top" ? "e" : "f";
      if (first + span - 1 > 30) {
        skipped.push(p.name);
        labId.delete(p.id);
        continue;
      }
      const left = at(`${row}${first}`), right = at(`${row}${first + span - 1}`);
      const z = straddle ? (at(`e${first}`).z + at(`f${first}`).z) / 2 : left.z;
      let placed: Placed = { id, type, x: (left.x + right.x) / 2, z, rot: 0, ...extra };
      placed = snap(circ(), placed);
      if (!insertion(circ(), placed)) {
        // No room left on the breadboard: beside it (it won't be connected).
        skipped.push(p.name);
        labId.delete(p.id);
        continue;
      }
      parts.push(placed);
      const ins = insertion(circ(), placed)!;
      const cols: Record<string, { col: number; half: "top" | "bot" }> = {};
      for (const [leg, ref] of Object.entries(ins)) {
        const col = +ref.pin.slice(1);
        cols[leg] = { col, half: "abcde".includes(ref.pin[0]) ? "top" : "bot" };
      }
      colsOf.set(id, cols);
      const end = start + width + 1;
      if (half === "top" || straddle) nextCol.top = end;
      if (half === "bot" || straddle) nextCol.bot = end;
    } else {
      const [x, z] = SPOTS[spot++ % SPOTS.length];
      parts.push({ id, type, x, z, rot: 0, ...extra });
    }
  }

  // ─ Nets: every wire end is a node; wires and the breadboard (see-through) join them ─
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let r = a;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    parent.set(a, r);
    return r;
  };
  const join = (a: string, b: string) => {
    for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const legNames = new Map<string, Map<string, string>>();
  const member = new Map<string, Member>();
  const node = (end: string): string => {
    const dot = end.indexOf(".");
    const pid = dot > 0 ? end.slice(0, dot) : end;
    const pin = dot > 0 ? end.slice(dot + 1) : "";
    const key = `${pid}.${pin.toLowerCase().trim()}`;
    if (!parent.has(key)) parent.set(key, key);
    const k = kinds.get(pid);
    if (!k || k === "passive") return key;
    if (!legNames.has(pid)) legNames.set(pid, new Map());
    const lp = pinFor(k, pin, legNames.get(pid)!);
    if (!lp) {
      loose.push(end);
      return key;
    }
    const owner = idx.get(pid) ?? -1;
    if (k === "uno") member.set(key, { kind: "uno", part: "uno", pin: lp, owner: -1 });
    else if (k === "res") member.set(key, { kind: "res", part: pid, pin: lp, owner });
    else {
      const id = labId.get(pid);
      if (!id) return key;
      const cols = colsOf.get(id);
      if (cols) {
        const c = cols[lp];
        if (c) member.set(key, { kind: "col", part: id, pin: lp, col: c.col, half: c.half, owner });
        // A relay's screw terminals: wired directly.
        else if (k.startsWith("mod:") && moduleDef(k.slice(4))?.terms?.[lp]) member.set(key, { kind: "term", part: id, pin: lp, owner });
      } else member.set(key, { kind: "term", part: id, pin: lp, owner });
    }
    return key;
  };
  for (const w of plan.wires) join(node(w.from), node(w.to));
  // Modules always get power if the plan forgot it: their VCC to 5 V, GND to ground.
  const nets = new Map<string, Member[]>();
  for (const [key, m] of member) {
    const r = find(key);
    if (!nets.has(r)) nets.set(r, []);
    if (!nets.get(r)!.some((x) => x.part === m.part && x.pin === m.pin)) nets.get(r)!.push(m);
  }
  const unoNet = (pin: string) => [...nets.values()].find((ms) => ms.some((m) => m.kind === "uno" && m.pin === pin));
  for (const p of parts) {
    if (p.type === "uno" || p.type === "breadboard") continue;
    for (const [pin, power] of [["VCC", "5V"], ["GND", "GND"], ["V+", "5V"]] as const) {
      const cols = colsOf.get(p.id);
      const has = [...nets.values()].some((ms) => ms.some((m) => m.part === p.id && m.pin === pin));
      const wiredMod = p.type === "mod" && moduleDef(p.kind)?.wired ? moduleDef(p.kind)! : null;
      const exists = cols ? !!cols[pin] : wiredMod ? wiredMod.pins.includes(pin) : ["servo", "lcd"].includes(p.type) && (pin !== "V+" || p.type === "servo") && (pin !== "VCC" || p.type === "lcd");
      if (has || !exists) continue;
      const owner = order.findIndex((o) => labId.get(o.id) === p.id);
      const m: Member = cols ? { kind: "col", part: p.id, pin, col: cols[pin].col, half: cols[pin].half, owner } : { kind: "term", part: p.id, pin, owner };
      let net = unoNet(power);
      if (!net) {
        net = [{ kind: "uno", part: "uno", pin: power, owner: -1 }];
        nets.set(`power:${power}`, net);
      }
      net.push(m);
    }
  }

  // ─ Wires and resistors on the breadboard ─
  const used = new Set<string>();
  const freeHole = (col: number, half: "top" | "bot"): string | null => {
    const rows = half === "top" ? "abcde" : "jihgf";
    for (const r of rows) {
      const n = `${r}${col}`;
      if (!used.has(n) && holes.has(n)) {
        // A leg already sits here? Then it's taken.
        used.add(n);
        return n;
      }
    }
    return null;
  };
  // Mark the holes the legs are in.
  for (const p of parts) {
    const ins = insertion(circ(), p);
    if (ins) for (const ref of Object.values(ins)) used.add(ref.pin);
  }
  const railHole = (rail: string, col: number): string => {
    for (let d = 0; d < 30; d++)
      for (const c of [col + d, col - d]) {
        const n = `${rail}${c}`;
        if (c >= 1 && c <= 30 && holes.has(n) && !used.has(n)) {
          used.add(n);
          return n;
        }
      }
    return `${rail}1`;
  };
  const SIG = ["#F08A24", "#3A8DDE", "#F2C230", "#2FA35C", "#9B59D0", "#22C1D6", "#E9579D"];
  let sig = 0, wn = 0;
  const ownerOf = new Map<string, number>();
  const addWire = (a: { part: string; pin: string }, b: { part: string; pin: string }, color: string, owner: number) => {
    const id = `w${++wn}`;
    links.push({ id, type: "wire", a, b, color });
    ownerOf.set(id, owner);
  };
  // Free columns for nets that need a meeting point (a pin and a resistor): top half first, then the bottom.
  const junctions: { col: number; half: "top" | "bot" }[] = [];
  for (let c = 30; c >= Math.max(1, nextCol.top); c--) junctions.push({ col: c, half: "top" });
  for (let c = 30; c >= Math.max(1, nextCol.bot); c--) junctions.push({ col: c, half: "bot" });
  const resEnds = new Map<string, { a?: string; b?: string; owner: number }>();
  const describe = new Map<string, Member[]>(); // "part.pin" → the rest of its net

  for (const [, ms] of nets) {
    if (ms.length < 2) continue;
    for (const m of ms) describe.set(`${m.part}.${m.pin}`, ms.filter((x) => x !== m));
    const power = ms.find((m) => m.kind === "uno" && /^(GND|5V)$/.test(m.pin))?.pin;
    const rail = power === "GND" ? "n" : power === "5V" ? "p" : null;
    const color = power === "GND" ? "#2B2F35" : power === "5V" ? "#E2464F" : SIG[sig++ % SIG.length];
    const unos = ms.filter((m) => m.kind === "uno");
    const cols = ms.filter((m) => m.kind === "col");
    const terms = ms.filter((m) => m.kind === "term");
    const ress = ms.filter((m) => m.kind === "res");
    if (rail) {
      // Ground or 5 V: on the rails. The Uno feeds the top rail, and the bottom one if needed.
      const halves = new Set(cols.map((c) => c.half!));
      if (ress.length) halves.add("top");
      if (!halves.size) halves.add("top");
      const unoPin = power === "GND" ? ["GND", "GND2", "GND3"] : ["5V"];
      let gi = 0;
      for (const h of halves) {
        const r = `${h === "top" ? "t" : "b"}${rail}`;
        addWire({ part: "uno", pin: unoPin[gi++ % unoPin.length] }, { part: "bb", pin: railHole(r, 1) }, color, -1);
      }
      for (const c of cols) {
        const hole = freeHole(c.col!, c.half!);
        if (hole) addWire({ part: "bb", pin: hole }, { part: "bb", pin: railHole(`${c.half === "top" ? "t" : "b"}${rail}`, c.col!) }, color, c.owner);
      }
      for (const t of terms) addWire({ part: t.part, pin: t.pin }, { part: "bb", pin: railHole(`t${rail}`, 28) }, color, t.owner);
      for (const r of ress) {
        const e = resEnds.get(r.part) ?? { owner: r.owner };
        e[r.pin === "1" ? "a" : "b"] = `RAIL:t${rail}`;
        resEnds.set(r.part, e);
      }
      continue;
    }
    // A signal: gather it in one breadboard column (a leg's, or a free one).
    let anchor = cols[0];
    if (!anchor && ress.length) {
      const j = junctions.shift();
      if (!j) {
        loose.push(...ress.map((r) => r.part));
        continue;
      }
      anchor = { kind: "col", part: "bb", pin: "", col: j.col, half: j.half, owner: ress[0].owner };
    }
    if (!anchor) {
      // Only pins with their own wires (Uno, servo, LCD): wire them straight together.
      const [first, ...rest] = [...unos, ...terms];
      for (const m of rest) addWire({ part: first.part, pin: first.pin }, { part: m.part, pin: m.pin }, color, Math.max(first.owner, m.owner));
      continue;
    }
    const hubHole = () => freeHole(anchor.col!, anchor.half!) ?? `${anchor.half === "top" ? "a" : "j"}${anchor.col}`;
    for (const m of [...unos, ...terms]) addWire({ part: m.part, pin: m.pin }, { part: "bb", pin: hubHole() }, color, Math.max(m.owner, anchor.owner));
    for (const c of cols) {
      if (c === anchor) continue;
      const from = freeHole(c.col!, c.half!);
      if (from) addWire({ part: "bb", pin: from }, { part: "bb", pin: hubHole() }, color, Math.max(c.owner, anchor.owner));
    }
    for (const r of ress) {
      const e = resEnds.get(r.part) ?? { owner: r.owner };
      e[r.pin === "1" ? "a" : "b"] = hubHole();
      resEnds.set(r.part, e);
    }
  }
  // Resistors: from one end's hole to the other's (a rail end lands near the other end).
  for (const p of order) {
    if (kinds.get(p.id) !== "res") continue;
    const e = resEnds.get(p.id);
    if (!e?.a || !e?.b) {
      loose.push(p.name);
      continue;
    }
    const col = (h: string) => +h.replace(/\D/g, "") || 1;
    const a = e.a.startsWith("RAIL:") ? railHole(e.a.slice(5), col(e.b)) : e.a;
    const b = e.b.startsWith("RAIL:") ? railHole(e.b.slice(5), col(e.a)) : e.b;
    const id = `r_${safeId(p.id)}`;
    labId.set(p.id, id);
    links.push({ id, type: "resistor", a: { part: "bb", pin: a }, b: { part: "bb", pin: b }, ohms: ohmsOf(p.name) });
    ownerOf.set(id, idx.get(p.id) ?? -1);
  }

  // ─ Steps: the board first, then each part with the wires that connect it ─
  const named = (m: Member) => {
    if (m.kind === "uno") return m.pin;
    const pp = plan.parts.find((p) => labId.get(p.id) === m.part || p.id === m.part);
    return pp ? `${pp.name} (${m.pin})` : m.pin;
  };
  const steps: PlacedStep[] = [{ add: ["uno", "bb", ...links.filter((l) => ownerOf.get(l.id) === -1).map((l) => l.id)], focus: "uno", part: null, pins: [] }];
  for (const [i, p] of order.entries()) {
    const id = labId.get(p.id);
    if (!id) continue;
    const add = [id, ...links.filter((l) => ownerOf.get(l.id) === i && l.id !== id).map((l) => l.id)];
    const pins: { pin: string; to: string[] }[] = [];
    for (const [key, rest] of describe) {
      const [part, pin] = [key.slice(0, key.lastIndexOf(".")), key.slice(key.lastIndexOf(".") + 1)];
      if (part !== id && part !== p.id) continue;
      pins.push({ pin, to: rest.map(named) });
    }
    steps.push({ add, focus: id, part: p, pins });
  }
  // Anything not in a step yet (a wire between two earlier parts) goes in the last step.
  const inSteps = new Set(steps.flatMap((s) => s.add));
  const left = links.filter((l) => !inSteps.has(l.id)).map((l) => l.id);
  if (left.length) steps[steps.length - 1].add.push(...left);

  return {
    circuit: { parts, links, program: "custom", code: { ino: plan.code } },
    steps,
    skipped,
    loose: [...new Set(loose)],
    missingLibs,
  };
}

/** For checks: is every leg in a hole and every link end a real pin? */
export function placementProblems(c: Circuit): string[] {
  const out: string[] = [];
  for (const p of c.parts) if (pluggable(p.type) && !insertion(c, p)) out.push(`${p.id} not plugged in`);
  const holes = breadboardHoles();
  for (const l of c.links)
    for (const end of [l.a, l.b]) if (end.part === "bb" && !holes.has(end.pin)) out.push(`${l.id} → ${end.pin}`);
  return out;
}
