// The weather sensors' side of the conversation, so the chip's code talks to
// them exactly as it would to the real parts:
//   • DHT22: after the chip holds the line LOW and lets go, it answers with
//     80 µs LOW, 80 µs HIGH, then 40 bits (50 µs LOW + 26 µs HIGH = 0, 70 µs = 1).
//   • BMP280: an I2C chip at 0x76 with its ID, calibration and raw readings in
//     registers; the raw numbers are worked out backwards from Bosch's formulas.

import type { I2cSlave } from "./sim";

/** The DHT22's answer for a temperature (°C) and humidity (%), as [HIGH?, µs] steps. */
/** A DHT11 sends whole-% humidity and °C with one decimal, 0–50 °C and 20–90 % only. */
export function dhtAnswer(tempC: number, humidity: number, dht11 = false): [boolean, number][] {
  let bytes: number[];
  if (dht11) {
    const t = Math.max(0, Math.min(50, tempC));
    const h = Math.round(Math.max(20, Math.min(90, humidity)));
    bytes = [h, 0, Math.floor(t), Math.round((t - Math.floor(t)) * 10) % 10];
  } else {
    const h = Math.round(Math.max(0, Math.min(100, humidity)) * 10);
    const t = Math.round(Math.abs(Math.max(-40, Math.min(80, tempC))) * 10) | (tempC < 0 ? 0x8000 : 0);
    bytes = [h >> 8, h & 0xff, t >> 8, t & 0xff];
  }
  bytes.push((bytes[0] + bytes[1] + bytes[2] + bytes[3]) & 0xff);
  const steps: [boolean, number][] = [[false, 80], [true, 80]];
  for (const b of bytes)
    for (let i = 7; i >= 0; i--) steps.push([false, 50], [true, (b >> i) & 1 ? 70 : 26]);
  steps.push([false, 50]);
  return steps;
}

// The calibration from the BMP280 datasheet's worked example (a real chip's numbers).
export const CAL = { T1: 27504, T2: 26435, T3: -1000, P1: 36477, P2: -10685, P3: 3024, P4: 2855, P5: 140, P6: -7, P7: 15500, P8: -14600, P9: 6000 };

export function tFineOf(adcT: number) {
  const v1 = (adcT / 16384 - CAL.T1 / 1024) * CAL.T2;
  const d = adcT / 131072 - CAL.T1 / 8192;
  return v1 + d * d * CAL.T3;
}

export function pascalOf(adcP: number, tFine: number) {
  let v1 = tFine / 2 - 64000;
  let v2 = (v1 * v1 * CAL.P6) / 32768;
  v2 += v1 * CAL.P5 * 2;
  v2 = v2 / 4 + CAL.P4 * 65536;
  v1 = ((CAL.P3 * v1 * v1) / 524288 + CAL.P2 * v1) / 524288;
  v1 = (1 + v1 / 32768) * CAL.P1;
  let p = 1048576 - adcP;
  p = ((p - v2 / 4096) * 6250) / v1;
  return p + ((CAL.P9 * p * p) / 2147483648 + (p * CAL.P8) / 32768 + CAL.P7) / 16;
}

/** The 20-bit raw number whose formula gives `target` (the formula goes up or down with it). */
export function solveRaw(f: (raw: number) => number, target: number, rising: boolean) {
  let lo = 0, hi = (1 << 20) - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (f(mid) < target === rising) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export class Bmp280 implements I2cSlave {
  private reg = 0;
  private first = true;
  private regs = new Uint8Array(256);
  tempC = 25;
  hPa = 1013.25;

  constructor() {
    this.regs[0xd0] = 0x58; // chip ID
    const words = [CAL.T1, CAL.T2, CAL.T3, CAL.P1, CAL.P2, CAL.P3, CAL.P4, CAL.P5, CAL.P6, CAL.P7, CAL.P8, CAL.P9];
    words.forEach((w, i) => {
      const u = w & 0xffff;
      this.regs[0x88 + i * 2] = u & 0xff;
      this.regs[0x89 + i * 2] = u >> 8;
    });
  }

  /** Put this moment's readings into the data registers (as the chip does after each measurement). */
  private measure() {
    const adcT = solveRaw((r) => tFineOf(r) / 5120, this.tempC, true);
    const adcP = solveRaw((r) => pascalOf(r, tFineOf(adcT)), this.hPa * 100, false);
    const put = (at: number, raw: number) => {
      this.regs[at] = (raw >> 12) & 0xff;
      this.regs[at + 1] = (raw >> 4) & 0xff;
      this.regs[at + 2] = (raw & 0xf) << 4;
    };
    put(0xf7, adcP);
    put(0xfa, adcT);
  }

  begin() {
    this.first = true;
  }

  write(byte: number) {
    if (this.first) {
      this.reg = byte;
      this.first = false;
      if (byte >= 0xf7 && byte <= 0xfc) this.measure();
    } else this.regs[this.reg++ & 0xff] = byte;
  }

  read() {
    return this.regs[this.reg++ & 0xff];
  }
}
