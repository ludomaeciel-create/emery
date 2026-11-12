// The SSD1306 OLED screen chip (128×64), as an I2C device on the simulated bus.
//
// It holds the picture as 8 pages of 128 bytes; each byte is a column of 8
// pixels (lowest bit at the top). Every I2C message starts with a control byte:
// bit 6 says what follows (0: commands, 1: picture bytes), bit 7 "continuation"
// says only one byte follows before the next control byte. The commands are
// the datasheet's: where to write (three addressing modes), on/off, contrast,
// inverse, the mirror settings, the charge pump (without it the screen stays
// dark), and so on. Any library that speaks SSD1306 works, not only Adafruit's.

import type { I2cSlave } from "./sim";

/** How many parameter bytes follow each command (the rest take none). */
const PARAMS: Record<number, number> = {
  0x20: 1, 0x21: 2, 0x22: 2, 0x81: 1, 0x8d: 1, 0xa8: 1, 0xd3: 1, 0xd5: 1, 0xd9: 1, 0xda: 1, 0xdb: 1,
  0x26: 6, 0x27: 6, 0x29: 5, 0x2a: 5, 0xa3: 2,
};

export class Ssd1306 implements I2cSlave {
  readonly ram = new Uint8Array(128 * 8);
  on = false;
  invert = false;
  allOn = false;
  contrast = 0x7f;
  pump = false;
  /** A0/A1: columns mirrored; C0/C8: rows mirrored (Adafruit sets A1 and C8: upright). */
  segRemap = false;
  comScanDec = false;
  startLine = 0;
  /** Something arrived since the lab started (to tell "wrong address" from "never sent"). */
  spoken = false;
  /** Bumped on every change, so the bench redraws only when needed. */
  version = 0;

  private mode = 2; // 0 horizontal, 1 vertical, 2 page (the chip's power-on mode)
  private col = 0;
  private page = 0;
  private colStart = 0;
  private colEnd = 127;
  private pageStart = 0;
  private pageEnd = 7;
  private control = true; // the next byte is a control byte
  private data = false; // the bytes that follow are picture bytes
  private single = false; // continuation bit: one byte, then a control byte again
  private cmd: number[] = [];
  private need = 0;

  begin() {
    this.control = true;
    this.cmd = [];
    this.need = 0;
  }

  read() {
    return 0x43; // status byte: display on, nothing busy (what the real chip answers)
  }

  write(b: number) {
    this.spoken = true;
    if (this.control) {
      this.data = (b & 0x40) !== 0;
      this.single = (b & 0x80) !== 0;
      this.control = false;
      return;
    }
    if (this.data) this.pixels(b);
    else this.command(b);
    if (this.single) this.control = true;
  }

  private command(b: number) {
    if (this.need > 0) {
      this.cmd.push(b);
      if (--this.need === 0) this.run(this.cmd);
      return;
    }
    const n = PARAMS[b] ?? 0;
    if (n) {
      this.cmd = [b];
      this.need = n;
    } else this.run([b]);
  }

  private run([c, a = 0, b = 0]: number[]) {
    const before = this.version;
    if (c === 0xae) this.on = false;
    else if (c === 0xaf) this.on = true;
    else if (c === 0xa6) this.invert = false;
    else if (c === 0xa7) this.invert = true;
    else if (c === 0xa4) this.allOn = false;
    else if (c === 0xa5) this.allOn = true;
    else if (c === 0x81) this.contrast = a;
    else if (c === 0x8d) this.pump = (a & 0x04) !== 0;
    else if (c === 0xa0 || c === 0xa1) this.segRemap = c === 0xa1;
    else if (c === 0xc0 || c === 0xc8) this.comScanDec = c === 0xc8;
    else if (c >= 0x40 && c <= 0x7f) this.startLine = c & 0x3f;
    else if (c === 0x20) this.mode = a & 3;
    else if (c === 0x21) (this.colStart = a & 127), (this.colEnd = b & 127), (this.col = this.colStart);
    else if (c === 0x22) (this.pageStart = a & 7), (this.pageEnd = b & 7), (this.page = this.pageStart);
    else if (c >= 0xb0 && c <= 0xb7) this.page = c & 7; // page mode: which page
    else if (c <= 0x0f) this.col = (this.col & 0xf0) | c; // page mode: column, low half
    else if (c >= 0x10 && c <= 0x1f) this.col = ((c & 0x0f) << 4) | (this.col & 0x0f);
    else return; // scrolling and timing settings: kept as the real chip, not drawn
    if (this.version === before) this.version++;
  }

  private pixels(b: number) {
    this.ram[this.page * 128 + this.col] = b;
    this.version++;
    if (this.mode === 0) {
      // Horizontal: along the row, then the next page.
      if (++this.col > this.colEnd) {
        this.col = this.colStart;
        if (++this.page > this.pageEnd) this.page = this.pageStart;
      }
    } else if (this.mode === 1) {
      // Vertical: down the pages, then the next column.
      if (++this.page > this.pageEnd) {
        this.page = this.pageStart;
        if (++this.col > this.colEnd) this.col = this.colStart;
      }
    } else if (this.col < 127) this.col++; // page mode: along the page, stopping at its end
  }

  /** Is the pixel at (x, y), as seen on the glass (0,0 top-left, header pins at the top), lit? */
  lit(x: number, y: number): boolean {
    if (!this.on || !this.pump) return false;
    if (this.allOn) return true;
    const col = this.segRemap ? x : 127 - x;
    const row = ((this.comScanDec ? y : 63 - y) + this.startLine) & 63;
    const on = (this.ram[(row >> 3) * 128 + col] >> (row & 7)) & 1;
    return (on === 1) !== this.invert;
  }

  /** How bright lit pixels look (contrast), 0.35–1. */
  brightness() {
    return 0.35 + 0.65 * (this.contrast / 255);
  }

  reset() {
    this.ram.fill(0);
    this.on = this.invert = this.allOn = this.pump = this.segRemap = this.comScanDec = this.spoken = false;
    this.contrast = 0x7f;
    this.startLine = 0;
    this.mode = 2;
    this.col = this.page = this.colStart = this.pageStart = 0;
    this.colEnd = 127;
    this.pageEnd = 7;
    this.control = true;
    this.cmd = [];
    this.need = 0;
    this.version++;
  }
}
