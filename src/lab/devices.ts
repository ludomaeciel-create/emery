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
