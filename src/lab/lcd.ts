// A 16×2 character screen (HD44780) behind a PCF8574 I2C backpack, as the
// simulated chip sees it: every byte the code sends over I2C sets the eight
// backpack pins (RS, RW, EN, backlight, D4–D7); the screen reads a nibble each
// time EN goes from HIGH to LOW.

export class Hd44780 {
  /** 80 bytes of display memory: row 0 at 0x00–0x27, row 1 at 0x40–0x67. */
  private ram = new Uint8Array(0x68).fill(0x20);
  private addr = 0;
  private fourBit = false;
  private high: number | null = null;
  private lastPins = 0;
  backlight = false;
  displayOn = false;
  /** Bumped on every visible change, so the 3D screen knows to redraw. */
  version = 0;

  /** The backpack's eight pins after an I2C byte. */
  pins(v: number) {
    const bl = (v & 0x08) !== 0;
    if (bl !== this.backlight) (this.backlight = bl), this.version++;
    const fell = (this.lastPins & 0x04) !== 0 && (v & 0x04) === 0;
    this.lastPins = v;
    if (!fell) return;
    const rs = v & 0x01, nib = v >> 4;
    if (!this.fourBit) {
      // Waking up in 8-bit mode: only the "go 4-bit" instruction matters.
      if (nib === 0x2) this.fourBit = true;
      return;
    }
    if (this.high === null) {
      this.high = nib;
      return;
    }
    const byte = (this.high << 4) | nib;
    this.high = null;
    if (rs) this.data(byte);
    else this.command(byte);
  }

  private command(c: number) {
    if (c === 0x01) {
      this.ram.fill(0x20);
      this.addr = 0;
      this.version++;
    } else if ((c & 0xfe) === 0x02) this.addr = 0;
    else if (c & 0x80) this.addr = c & 0x7f;
    else if ((c & 0xf8) === 0x08) {
      this.displayOn = (c & 0x04) !== 0;
      this.version++;
    }
  }

  private data(b: number) {
    if (this.addr < this.ram.length) this.ram[this.addr] = b;
    this.addr = (this.addr + 1) & 0x7f;
    this.version++;
  }

  /** The two lines you see (16 characters each). */
  lines(): [string, string] {
    // The HD44780's own symbols students use: 223 is the degree sign, 0xE4 µ, 0xF4 Ω, 0x7E →, 0x7F ←.
    const SPECIAL: Record<number, string> = { 0xdf: "°", 0xe4: "µ", 0xf4: "Ω", 0x7e: "→", 0x7f: "←", 0xa5: "·" };
    const row = (start: number) => [...this.ram.slice(start, start + 16)].map((c) => SPECIAL[c] ?? (c >= 0x20 && c < 0x7e ? String.fromCharCode(c) : " ")).join("");
    return [row(0), row(0x40)];
  }
}
