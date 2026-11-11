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
