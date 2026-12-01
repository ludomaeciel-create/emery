// Chips the code talks to with fast pulses on its pins. The simulator hands
// every pin change straight to them (Uno.onEdge), so they work at full speed
// without the whole circuit being solved for each pulse; when what they show
// changes, the lab solves the circuit once (outputs) or redraws them (displays).
//
// Each one follows the real chip's datasheet, so code written for the real
// part (shiftOut, the TM1637 and LedControl libraries…) behaves the same here.

import type { Solved } from "./netlist";

type Bus = Solved["buses"][number];
type Level = (pin: number) => boolean;

/** Is an input HIGH: a pin's level, or what it is tied to. */
function read(v: number | "5V" | "GND" | null, level: Level): boolean {
  return v === "5V" ? true : v === "GND" || v === null ? false : level(v);
}

// ─── 74HC595: 8-bit shift register with an output latch ─────────────────────
//
// SHCP rising: every bit moves up one (Q7's old bit goes out on Q7S) and DS
// comes in at bit 0. STCP rising: the 8 bits are copied to the outputs Q0–Q7.
// MR LOW clears the shift stage (not the outputs). Several chips can share a
// clock: one's Q7S feeds the next one's DS.

export class ShiftRegisters {
  readonly state = new Map<string, { latch: number; stage: number }>();
  /** The outputs of some chip changed: the circuit needs solving. */
  onLatch: () => void = () => {};
  private chips: Bus[] = [];
  private clockOf = new Map<number, Bus[]>();
  private latchOf = new Map<number, Bus[]>();
  private resetOf = new Map<number, Bus[]>();
  private sig = "";

  constructor(private level: Level) {}

  /** Follow the circuit (after it is solved): which pins drive which chip. */
  configure(buses: Bus[]) {
    const chips = buses.filter((b) => b.chip === "595");
    const sig = JSON.stringify(chips);
    if (sig === this.sig) return;
    this.sig = sig;
    // Shift the chain's last chip first, so each one reads its neighbour's old Q7S.
    const depth = (b: Bus): number => (b.from ? 1 + depth(chips.find((x) => x.id === b.from) ?? { id: "", chip: "", pins: {} }) : 0);
    this.chips = [...chips].sort((a, b) => depth(b) - depth(a));
    for (const id of [...this.state.keys()]) if (!chips.some((c) => c.id === id)) this.state.delete(id);
    for (const c of chips) if (!this.state.has(c.id)) this.state.set(c.id, { latch: 0, stage: 0 });
    const index = (role: string) => {
      const m = new Map<number, Bus[]>();
      for (const c of this.chips) {
        const pin = c.pins[role];
        if (typeof pin === "number") m.set(pin, [...(m.get(pin) ?? []), c]);
      }
      return m;
    };
    this.clockOf = index("SHCP");
    this.latchOf = index("STCP");
    this.resetOf = index("MR");
  }

  reset() {
    for (const s of this.state.values()) (s.latch = 0), (s.stage = 0);
  }

  edge(pin: number, high: boolean) {
    if (high) {
      const clocked = this.clockOf.get(pin);
      if (clocked)
        for (const c of clocked) {
          const s = this.state.get(c.id)!;
          if (!read(c.pins.MR, this.level)) continue; // held in reset
          const bit = c.from ? (this.state.get(c.from)!.stage >> 7) & 1 : read(c.pins.DS, this.level) ? 1 : 0;
          s.stage = ((s.stage << 1) | bit) & 0xff;
        }
      const latched = this.latchOf.get(pin);
      if (latched) {
        let changed = false;
        for (const c of latched) {
          const s = this.state.get(c.id)!;
          if (s.latch !== s.stage) (s.latch = s.stage), (changed = true);
        }
        if (changed) this.onLatch();
      }
    } else {
      const cleared = this.resetOf.get(pin);
      if (cleared) for (const c of cleared) this.state.get(c.id)!.stage = 0;
    }
  }
}

// ─── TM1637: 4-digit 7-segment display driver (two wires, CLK and DIO) ──────
//
// START: DIO falls while CLK is high. STOP: DIO rises while CLK is high.
// Bits are read when CLK rises, lowest bit first; the 9th clock is the
// chip's acknowledge. The first byte of a transfer is a command:
//   0x40 (bit 2: fixed address)  write data
//   0xC0 + address               the digits that follow start there
//   0x80 + 0x08 (on) + 0–7       display on/off and brightness

export interface Tm1637State {
  /** Segments of each digit (bit 0 = A … bit 6 = G, bit 7 = dot / colon). */
  digits: number[];
  on: boolean;
  /** 0–7. */
  brightness: number;
}

class Tm1637 {
  state: Tm1637State = { digits: [0, 0, 0, 0, 0, 0], on: false, brightness: 7 };
  private inFrame = false;
  private bits = 0;
  private byte = 0;
  private count = 0; // bytes in this transfer
  private addr = 0;
  private fixed = false;
  private writing = false;
  constructor(readonly id: string, readonly clk: number, readonly dio: number, private level: Level, private changed: () => void) {}

  edge(pin: number, high: boolean) {
    if (pin === this.dio && this.level(this.clk)) {
      // DIO changing while CLK is high: START or STOP.
      if (!high) {
        this.inFrame = true;
        this.bits = this.byte = this.count = 0;
      } else if (this.inFrame) this.inFrame = false;
      return;
    }
    if (pin !== this.clk || !high || !this.inFrame) return;
    if (this.bits === 8) {
      this.bits = 0; // the acknowledge clock
      this.take(this.byte);
      this.byte = 0;
      return;
    }
    if (this.level(this.dio)) this.byte |= 1 << this.bits;
    this.bits++;
  }

  private take(b: number) {
    const first = this.count++ === 0;
    if (first) {
      const kind = b & 0xc0;
      this.writing = false;
      if (kind === 0x40) this.fixed = !!(b & 0x04);
      else if (kind === 0xc0) {
        this.addr = b & 0x07;
        this.writing = true;
      } else if (kind === 0x80) {
        this.state.on = !!(b & 0x08);
        this.state.brightness = b & 0x07;
        this.changed();
      }
      return;
    }
    if (!this.writing) return;
    if (this.addr < this.state.digits.length && this.state.digits[this.addr] !== b) {
      this.state.digits[this.addr] = b;
      this.changed();
    }
    if (!this.fixed) this.addr++;
  }
}

/** All the TM1637 displays on the bench. */
export class Tm1637s {
  readonly state = new Map<string, Tm1637State>();
  /** A display shows something new (redraw it). */
  onShow: (id: string, s: Tm1637State) => void = () => {};
  private byPin = new Map<number, Tm1637[]>();
  private sig = "";
  constructor(private level: Level) {}

  configure(buses: Bus[]) {
    const list = buses.filter((b) => b.chip === "tm1637" && typeof b.pins.CLK === "number" && typeof b.pins.DIO === "number");
    const sig = JSON.stringify(list);
    if (sig === this.sig) return;
    this.sig = sig;
    this.byPin.clear();
    for (const id of [...this.state.keys()]) if (!list.some((b) => b.id === id)) this.state.delete(id);
    for (const b of list) {
      const t = new Tm1637(b.id, b.pins.CLK as number, b.pins.DIO as number, this.level, () => this.onShow(b.id, t.state));
      const old = this.state.get(b.id);
      if (old) t.state = old;
      this.state.set(b.id, t.state);
      for (const pin of [t.clk, t.dio]) this.byPin.set(pin, [...(this.byPin.get(pin) ?? []), t]);
    }
  }

  reset() {
    for (const [id, s] of this.state) {
      s.digits.fill(0);
      s.on = false;
      this.onShow(id, s);
    }
  }

  edge(pin: number, high: boolean) {
    const list = this.byPin.get(pin);
    if (list) for (const t of list) t.edge(pin, high);
  }
}

// ─── MAX7219: LED matrix / 7-segment driver (DIN, CLK, CS) ───────────────────
//
// While CS is LOW, each rising CLK shifts DIN into a 16-bit register (most
// significant bit first); chained chips pass their oldest bit on to the next.
// CS rising: every chip takes the word it holds, 4 bits of register and 8 of
// data. Registers: 1–8 rows (digits), 9 decode, 10 intensity, 11 scan limit,
// 12 shutdown (1 = on), 15 display test. A chip starts asleep (shutdown).

export interface Max7219State {
  /** 8 rows per chip, chip 0 (nearest the Arduino) first; bit 7 = column 0. */
  rows: number[];
  on: boolean[];
  /** 0–15 per chip. */
  intensity: number[];
  test: boolean[];
  /** Rows scanned per chip (scan limit + 1). */
  scan: number[];
}

class Max7219 {
  state: Max7219State;
  private words: number[];
  private selected = false;
  constructor(readonly id: string, readonly din: number, readonly clk: number, readonly cs: number, n: number, private level: Level, private changed: () => void) {
    this.words = new Array(n).fill(0);
    this.state = { rows: new Array(n * 8).fill(0), on: new Array(n).fill(false), intensity: new Array(n).fill(0), test: new Array(n).fill(false), scan: new Array(n).fill(8) };
  }

  edge(pin: number, high: boolean) {
    if (pin === this.cs) {
      if (!high) {
        this.selected = true;
        return;
      }
      if (this.selected) this.latch();
      this.selected = false;
      return;
    }
    if (pin !== this.clk || !high || !this.selected) return;
    let carry = this.level(this.din) ? 1 : 0;
    for (let i = 0; i < this.words.length; i++) {
      const out = (this.words[i] >> 15) & 1;
      this.words[i] = ((this.words[i] << 1) | carry) & 0xffff;
      carry = out;
    }
  }

  private latch() {
    const s = this.state;
    let changed = false;
    this.words.forEach((w, i) => {
      const reg = (w >> 8) & 0x0f, data = w & 0xff;
      const set = <T>(arr: T[], k: number, v: T) => {
        if (arr[k] !== v) (arr[k] = v), (changed = true);
      };
      if (reg >= 1 && reg <= 8) set(s.rows, i * 8 + reg - 1, data);
      else if (reg === 10) set(s.intensity, i, data & 0x0f);
      else if (reg === 11) set(s.scan, i, (data & 0x07) + 1);
      else if (reg === 12) set(s.on, i, !!(data & 1));
      else if (reg === 15) set(s.test, i, !!(data & 1));
    });
    if (changed) this.changed();
  }
}

/** All the MAX7219 modules on the bench. */
export class Max7219s {
  readonly state = new Map<string, Max7219State>();
  onShow: (id: string, s: Max7219State) => void = () => {};
  private byPin = new Map<number, Max7219[]>();
  private sig = "";
  constructor(private level: Level, private chipsIn: (id: string) => number) {}

  configure(buses: Bus[]) {
    const list = buses.filter((b) => b.chip === "max7219" && ["DIN", "CLK", "CS"].every((k) => typeof b.pins[k] === "number"));
    const sig = JSON.stringify(list);
    if (sig === this.sig) return;
    this.sig = sig;
    this.byPin.clear();
    for (const id of [...this.state.keys()]) if (!list.some((b) => b.id === id)) this.state.delete(id);
    for (const b of list) {
      const m = new Max7219(b.id, b.pins.DIN as number, b.pins.CLK as number, b.pins.CS as number, this.chipsIn(b.id), this.level, () => this.onShow(b.id, m.state));
      const old = this.state.get(b.id);
      if (old && old.on.length === m.state.on.length) m.state = old;
      this.state.set(b.id, m.state);
      for (const pin of [m.din, m.clk, m.cs]) this.byPin.set(pin, [...(this.byPin.get(pin) ?? []), m]);
    }
  }

  reset() {
    for (const [id, s] of this.state) {
      s.rows.fill(0);
      s.on.fill(false);
      s.test.fill(false);
      this.onShow(id, s);
    }
  }

  edge(pin: number, high: boolean) {
    const list = this.byPin.get(pin);
    if (list) for (const m of list) m.edge(pin, high);
  }
}

// ─── Matrix keypad (4 rows × 4 columns of switches) ──────────────────────────
//
// No chip: each key joins one row wire to one column wire. The code makes one
// column LOW at a time and reads the rows (pulled up): a pressed key on that
// column pulls its row LOW. The rows are answered here the moment a column
// changes, so scanning code sees the key within the same microsecond.

interface PadBus {
  id: string;
  rows: (number | null)[];
  cols: (number | null)[];
}

export class Keypads {
  /** Keys held down: "partId#rc" (row, column from 0). */
  readonly down = new Set<string>();
  private pads: PadBus[] = [];
  private byCol = new Map<number, PadBus[]>();
  private sig = "";
  constructor(private mode: (pin: number) => string, private setInput: (pin: number, high: boolean) => void) {}

  configure(buses: Bus[]) {
    const pads = buses
      .filter((b) => b.chip === "keypad")
      .map((b) => ({ id: b.id, rows: ["R1", "R2", "R3", "R4"].map((k) => (typeof b.pins[k] === "number" ? (b.pins[k] as number) : null)), cols: ["C1", "C2", "C3", "C4"].map((k) => (typeof b.pins[k] === "number" ? (b.pins[k] as number) : null)) }));
    const sig = JSON.stringify(pads);
    if (sig === this.sig) return;
    this.sig = sig;
    this.pads = pads;
    this.byCol.clear();
    for (const p of pads) for (const c of p.cols) if (c !== null) this.byCol.set(c, [...(this.byCol.get(c) ?? []), p]);
    for (const p of pads) this.answer(p);
  }

  /** A key went down or up (a click on the keypad). */
  press(id: string, row: number, col: number, isDown: boolean) {
    const key = `${id}#${row}${col}`;
    if (isDown) this.down.add(key);
    else this.down.delete(key);
    const p = this.pads.find((x) => x.id === id);
    if (p) this.answer(p);
  }

  edge(pin: number) {
    const list = this.byCol.get(pin);
    if (list) for (const p of list) this.answer(p);
  }

  /** Each row reads LOW when a pressed key joins it to a column the code holds LOW. */
  private answer(p: PadBus) {
    p.rows.forEach((rowPin, r) => {
      if (rowPin === null) return;
      let low = false;
      p.cols.forEach((colPin, c) => {
        if (colPin !== null && this.down.has(`${p.id}#${r}${c}`) && this.mode(colPin) === "out-low") low = true;
      });
      this.setInput(rowPin, !low);
    });
  }
}

// ─── Stepper motor 28BYJ-48 on a ULN2003 board ──────────────────────────────
//
// IN1–IN4 switch the motor's four coils (A, B, C, D, a quarter turn of the
// magnetic field apart). The rotor follows the field: two coils on point
// between them, one coil points straight at it. Each quarter turn of the field
// is one full step; the gearbox makes 2048 full steps one turn of the shaft.
// Like the real motor: coils switched in the wrong order (the field jumping
// half a turn) only make it shake, and steps faster than it can follow
// (more than about 18 turns a minute) are lost.

export interface StepperState {
  /** Shaft angle in degrees (keeps counting past 360). */
  angle: number;
  /** Full steps moved so far (+ forward, − back). */
  steps: number;
  /** Which coils are on: A, B, C, D. */
  coils: boolean[];
  /** Turns per minute over the last moves (0 standing). */
  rpm: number;
  /** The last change could not turn it (wrong order or too fast). */
  stuck: "" | "order" | "fast";
  /** A STEP/DIR driver (A4988) instead of four coils: the way it last turned (1 or −1). */
  dir?: number;
}

const FULL_STEPS_PER_TURN = 2048;
/** NEMA 17 on an A4988 (full steps: its MS pins left open): 200 steps a turn. */
const NEMA_STEPS_PER_TURN = 200;
/** Steps closer together than this are lost (about 1,000 steps a second unloaded). */
const NEMA_FASTEST = 1 / 1000;
/** Shortest time between full steps the motor still follows (s). */
const FASTEST_STEP = 60 / FULL_STEPS_PER_TURN / 18;
/**
 * A coil pattern must last this long to move the rotor (s). digitalWrite
 * changes the pins one by one, so between two steps there are in-between
 * patterns for a few microseconds; the rotor is far too heavy to feel them.
 */
const GLITCH = 50e-6;

interface Motor {
  id: string;
  pins: (number | null)[];
  /** The field the rotor last followed (degrees), null before the first. */
  field: number | null;
  /** The latest pattern, not yet followed (it may be an in-between one). */
  pending: { field: number | null; t: number } | null;
  /** When the rotor last moved a step (s). */
  last: number;
  recent: [number, number][];
}

export class Steppers {
  readonly state = new Map<string, StepperState>();
  onMove: (id: string, s: StepperState) => void = () => {};
  private motors: Motor[] = [];
  private byPin = new Map<number, Motor[]>();
  /** STEP/DIR drivers: a rising edge on STEP moves one step, DIR says which way. */
  private drivers: { id: string; step: number | null; dir: number | null; was: boolean; last: number; recent: [number, number][] }[] = [];
  private sig = "";
  constructor(private level: Level, private now: () => number) {}

  configure(buses: Bus[]) {
    const list = buses.filter((b) => b.chip === "stepper");
    const sd = buses.filter((b) => b.chip === "stepdir");
    const sig = JSON.stringify([list, sd]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.byPin.clear();
    for (const id of [...this.state.keys()]) if (!list.some((b) => b.id === id) && !sd.some((b) => b.id === id)) this.state.delete(id);
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    this.drivers = sd.map((b) => ({ id: b.id, step: num(b.pins.STEP), dir: num(b.pins.DIR), was: false, last: -1, recent: [] }));
    for (const d of this.drivers) {
      if (!this.state.has(d.id)) this.state.set(d.id, { angle: 0, steps: 0, coils: [false, false, false, false], rpm: 0, stuck: "", dir: 1 });
      d.was = d.step !== null && this.level(d.step);
    }
    this.motors = list.map((b) => ({ id: b.id, pins: ["IN1", "IN2", "IN3", "IN4"].map((k) => (typeof b.pins[k] === "number" ? (b.pins[k] as number) : null)), field: null, pending: null, last: -1, recent: [] }));
    for (const m of this.motors) {
      if (!this.state.has(m.id)) this.state.set(m.id, { angle: 0, steps: 0, coils: [false, false, false, false], rpm: 0, stuck: "" });
      for (const pin of m.pins) if (pin !== null) this.byPin.set(pin, [...(this.byPin.get(pin) ?? []), m]);
      this.read(m);
    }
  }

  reset() {
    for (const m of this.motors) (m.field = null), (m.pending = null), (m.last = -1), (m.recent = []);
    for (const d of this.drivers) (d.was = false), (d.last = -1), (d.recent = []);
    for (const [id, s] of this.state) {
      s.coils = [false, false, false, false];
      s.rpm = 0;
      s.stuck = "";
      this.onMove(id, s);
    }
  }

  edge(pin: number) {
    const list = this.byPin.get(pin);
    if (list) for (const m of list) this.read(m);
    for (const d of this.drivers) if (d.step === pin) this.pulse(d);
  }

  /** A STEP pin changed: on its rising edge the motor moves one step (if it can keep up). */
  private pulse(d: (typeof this.drivers)[number]) {
    const high = this.level(d.step!);
    const rising = high && !d.was;
    d.was = high;
    if (!rising) return;
    const s = this.state.get(d.id)!;
    const t = this.now();
    const way = d.dir !== null && this.level(d.dir) ? 1 : -1;
    if (d.last >= 0 && t - d.last < NEMA_FASTEST) {
      s.stuck = "fast";
      d.last = t;
      this.onMove(d.id, s);
      return;
    }
    s.stuck = "";
    s.dir = way;
    s.steps += way;
    s.angle += (way * 360) / NEMA_STEPS_PER_TURN;
    d.recent.push([t, way]);
    while (d.recent.length && t - d.recent[0][0] > 0.5) d.recent.shift();
    const span = t - d.recent[0][0];
    if (d.recent.length > 2 && span > 0) s.rpm = (d.recent.slice(1).reduce((a, r) => a + r[1], 0) / NEMA_STEPS_PER_TURN / span) * 60;
    d.last = t;
    this.onMove(d.id, s);
  }

  /** Called each frame: a pattern that has stayed is followed; speed falls to 0 when it stops. */
  settle() {
    const t = this.now();
    for (const m of this.motors) {
      const s = this.state.get(m.id)!;
      if (m.pending && t - m.pending.t >= GLITCH) this.follow(m, m.pending.field, m.pending.t);
      if (s.rpm && t - m.last > 0.25) {
        s.rpm = 0;
        if (s.stuck === "fast") s.stuck = "";
        this.onMove(m.id, s);
      }
    }
    for (const d of this.drivers) {
      const s = this.state.get(d.id)!;
      if ((s.rpm || s.stuck) && t - d.last > 0.25) {
        s.rpm = 0;
        s.stuck = "";
        this.onMove(d.id, s);
      }
    }
  }

  private read(m: Motor) {
    const s = this.state.get(m.id)!;
    const coils = m.pins.map((p) => p !== null && this.level(p));
    if (coils.every((c, i) => c === s.coils[i])) return;
    s.coils = coils;
    // The field's direction: the sum of the coils that are on (A at 0°, B 90°, C 180°, D 270°).
    let x = 0, y = 0;
    coils.forEach((on, i) => {
      if (on) (x += Math.cos((i * Math.PI) / 2)), (y += Math.sin((i * Math.PI) / 2));
    });
    const field = Math.hypot(x, y) < 0.5 ? null : (Math.atan2(y, x) * 180) / Math.PI;
    const t = this.now();
    // The pattern before this one lasted long enough: the rotor followed it.
    if (m.pending && t - m.pending.t >= GLITCH) this.follow(m, m.pending.field, m.pending.t);
    m.pending = { field, t };
    this.onMove(m.id, s);
  }

  /** The rotor turns toward a field that held, if it can. */
  private follow(m: Motor, field: number | null, t: number) {
    m.pending = null;
    if (field === null) return; // no coil, or two opposite ones: no pull, it stays
    const s = this.state.get(m.id)!;
    if (m.field === null) {
      m.field = field;
      return;
    }
    let d = field - m.field;
    d = ((((d + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(d) < 0.5) return;
    if (Math.abs(Math.abs(d) - 180) < 1) {
      // Half a turn: it can't tell which way to go, so it shakes in place.
      s.stuck = "order";
      m.field = field;
      this.onMove(m.id, s);
      return;
    }
    if (m.last >= 0 && t - m.last < (FASTEST_STEP * Math.abs(d)) / 90) {
      // Too soon after the last step: the rotor can't keep up and this step is lost.
      s.stuck = "fast";
      m.last = t;
      this.onMove(m.id, s);
      return;
    }
    s.stuck = "";
    const full = d / 90;
    s.steps += full;
    s.angle += (full * 360) / FULL_STEPS_PER_TURN;
    m.recent.push([t, full]);
    while (m.recent.length && t - m.recent[0][0] > 0.5) m.recent.shift();
    const span = t - m.recent[0][0];
    if (m.recent.length > 2 && span > 0) s.rpm = (m.recent.slice(1).reduce((a, r) => a + r[1], 0) / FULL_STEPS_PER_TURN / span) * 60;
    m.field = field;
    m.last = t;
    this.onMove(m.id, s);
  }
}
