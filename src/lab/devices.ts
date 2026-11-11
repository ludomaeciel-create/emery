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
