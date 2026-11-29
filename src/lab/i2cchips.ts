// The I2C sensor chips the lab answers for (sensors.ts), each with the
// registers or commands of the real part, filled from the student's settings
// (or, for the INA219, from the current the circuit really carries). The
// Arduino code reads them through the Emery Lab libraries (lab-core) or raw Wire.

import type { I2cSlave } from "./sim";
import { CAL, pascalOf, solveRaw, tFineOf } from "./weather";

/** A chip with registers: the first byte of a write picks the register, then it counts up. */
class RegChip implements I2cSlave {
  protected regs = new Uint8Array(256);
  protected reg = 0;
  private first = true;
  begin() { this.first = true; }
  write(b: number) {
    if (this.first) {
      this.reg = b;
      this.first = false;
      this.picked(b);
    } else this.written(this.reg++ & 0xff, b);
  }
  read() { return this.regs[this.reg++ & 0xff]; }
  protected picked(_reg: number) {}
  protected written(reg: number, b: number) { this.regs[reg] = b; }
  protected put16(at: number, v: number, littleEndian = false) {
    const u = Math.round(v) & 0xffff;
    this.regs[at] = littleEndian ? u & 0xff : u >> 8;
    this.regs[at + 1] = littleEndian ? u >> 8 : u & 0xff;
  }
}

/** A chip that answers commands: what it says is queued and read out from the start of each read. */
class CmdChip implements I2cSlave {
  protected out: number[] = [];
  private at = 0;
  begin() {}
  write(b: number) { this.cmd(b); }
  startRead() { this.at = 0; this.refresh(); }
  read() { return this.out[this.at++] ?? 0xff; }
  protected cmd(_b: number) {}
  protected refresh() {}
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** BH1750 light meter: two bytes, lux × 1.2. */
export class Bh1750 extends CmdChip {
  lux = 300;
  protected override refresh() {
    const raw = clamp(Math.round(this.lux * 1.2), 0, 65535);
    this.out = [raw >> 8, raw & 0xff];
  }
}

/** MPU-6050: WHO_AM_I 0x68; accelerometer, temperature and gyro at 0x3B–0x48 (big-endian). */
export class Mpu6050 extends RegChip {
  /** Tilts in degrees (forward/back, left/right) and the chip's temperature. */
  pitch = 0;
  roll = 0;
  tempC = 25;
  constructor() {
    super();
    this.regs[0x75] = 0x68;
    this.regs[0x6b] = 0x40; // asleep until woken
  }
  protected override picked(reg: number) {
    if (reg >= 0x3b && reg <= 0x48) this.measure();
  }
  private measure() {
    const lsb = 16384 / (1 << ((this.regs[0x1c] >> 3) & 3));
    const p = (this.pitch * Math.PI) / 180, r = (this.roll * Math.PI) / 180;
    const g = [-Math.sin(p), Math.sin(r) * Math.cos(p), Math.cos(r) * Math.cos(p)];
    g.forEach((v, i) => this.put16(0x3b + i * 2, clamp(v * lsb, -32768, 32767)));
    this.put16(0x41, (this.tempC - 36.53) * 340);
    for (let i = 0; i < 3; i++) this.put16(0x43 + i * 2, 0); // still: no turning
  }
}

/** INA219: shunt voltage (10 µV steps) and bus voltage (4 mV steps, shifted by 3). */
export class Ina219 extends RegChip {
  amps = 0;
  busVolts = 0;
  protected override picked(reg: number) {
    if (reg === 1) this.put16(1, clamp((this.amps * 0.1) / 10e-6, -32000, 32000));
    if (reg === 2) this.put16(2, (clamp(Math.round(this.busVolts / 0.004), 0, 8191) << 3) | 2);
    if (reg === 0) this.put16(0, 0x399f);
  }
}

/** VL53L0X: model ID 0xEE at 0xC0; a range is ready at once (status 0x13), in mm at 0x1E. */
export class Vl53l0x extends RegChip {
  mm = 400;
  constructor() {
    super();
    this.regs[0xc0] = 0xee;
    this.regs[0xc1] = 0xaa;
    this.regs[0xc2] = 0x10;
  }
  protected override picked(reg: number) {
    if (reg === 0x13) this.regs[0x13] = 0x04;
    if (reg === 0x1e || reg === 0x14) this.put16(0x1e, this.mm >= 2000 ? 8190 : Math.max(20, this.mm));
  }
}

/** Sensirion CRC-8 (polynomial 0x31, start 0xFF), for SHT3x. */
function crc8(a: number, b: number) {
  let c = 0xff;
  for (const d of [a, b]) {
    c ^= d;
    for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 0x31) & 0xff : (c << 1) & 0xff;
  }
  return c;
}

/** SHT30/31/35: after a measure command, 6 bytes: temperature, CRC, humidity, CRC. */
export class Sht31 extends CmdChip {
  tempC = 25;
  humidity = 50;
  protected override refresh() {
    const t = clamp(Math.round(((this.tempC + 45) / 175) * 65535), 0, 65535);
    const h = clamp(Math.round((this.humidity / 100) * 65535), 0, 65535);
    this.out = [t >> 8, t & 0xff, crc8(t >> 8, t & 0xff), h >> 8, h & 0xff, crc8(h >> 8, h & 0xff)];
  }
}

/** AHT10/20/21: status (calibrated), then 20-bit humidity and 20-bit temperature. */
export class Aht extends CmdChip {
  tempC = 25;
  humidity = 50;
  protected override refresh() {
    const h = clamp(Math.round((this.humidity / 100) * 1048576), 0, 1048575);
    const t = clamp(Math.round(((this.tempC + 50) / 200) * 1048576), 0, 1048575);
    this.out = [0x18, (h >> 12) & 0xff, (h >> 4) & 0xff, ((h & 0xf) << 4) | ((t >> 16) & 0xf), (t >> 8) & 0xff, t & 0xff, 0];
  }
}

/** MLX90614: RAM words 0x06 (air) and 0x07 (object), little-endian, 0.02 K per step, then a PEC byte. */
export class Mlx90614 extends RegChip {
  objectC = 30;
  ambientC = 25;
  protected override picked(reg: number) {
    const k = (c: number) => clamp(Math.round((c + 273.15) / 0.02), 0, 0x7fff);
    if (reg === 0x06) this.put16(0x06, k(this.ambientC), true);
    if (reg === 0x07) this.put16(0x07, k(this.objectC), true);
    this.regs[reg + 2] = 0; // PEC (not checked by the lab's library)
  }
}

/** BME280: the BMP280's registers and calibration, chip ID 0x60, and humidity at 0xFD. */
const HCAL = { H1: 75, H2: 362, H3: 0, H4: 313, H5: 50, H6: 30 };
function humidityOf(adc: number, tFine: number) {
  const sh = (x: number, n: number) => Math.floor(x / 2 ** n);
  let v = Math.round(tFine) - 76800;
  v = sh(((adc * 16384) - HCAL.H4 * 1048576 - HCAL.H5 * v) + 16384, 15) *
    sh((sh(sh(v * HCAL.H6, 10) * (sh(v * HCAL.H3, 11) + 32768), 10) + 2097152) * HCAL.H2 + 8192, 14);
  v = v - sh(sh(sh(v, 15) * sh(v, 15), 7) * HCAL.H1, 4);
  return clamp(v, 0, 419430400) / 4096 / 1024;
}
export class Bme280 extends RegChip {
  tempC = 25;
  humidity = 50;
  hPa = 1013.25;
  constructor() {
    super();
    this.regs[0xd0] = 0x60;
    const words = [CAL.T1, CAL.T2, CAL.T3, CAL.P1, CAL.P2, CAL.P3, CAL.P4, CAL.P5, CAL.P6, CAL.P7, CAL.P8, CAL.P9];
    words.forEach((w, i) => this.put16(0x88 + i * 2, w, true));
    this.regs[0xa1] = HCAL.H1;
    this.put16(0xe1, HCAL.H2, true);
    this.regs[0xe3] = HCAL.H3;
    this.regs[0xe4] = (HCAL.H4 >> 4) & 0xff;
    this.regs[0xe5] = (HCAL.H4 & 0xf) | ((HCAL.H5 & 0xf) << 4);
    this.regs[0xe6] = (HCAL.H5 >> 4) & 0xff;
    this.regs[0xe7] = HCAL.H6 & 0xff;
  }
  protected override picked(reg: number) {
    if (reg < 0xf7 || reg > 0xfe) return;
    const adcT = solveRaw((r) => tFineOf(r) / 5120, this.tempC, true);
    const tf = tFineOf(adcT);
    const adcP = solveRaw((r) => pascalOf(r, tf), this.hPa * 100, false);
    const put20 = (at: number, raw: number) => {
      this.regs[at] = (raw >> 12) & 0xff;
      this.regs[at + 1] = (raw >> 4) & 0xff;
      this.regs[at + 2] = (raw & 0xf) << 4;
    };
    put20(0xf7, adcP);
    put20(0xfa, adcT);
    let lo = 0, hi = 65535;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (humidityOf(mid, tf) < this.humidity) lo = mid + 1;
      else hi = mid;
    }
    this.put16(0xfd, lo);
  }
}

export type I2cChip = Bh1750 | Mpu6050 | Ina219 | Vl53l0x | Sht31 | Aht | Mlx90614 | Bme280;
export function makeI2cChip(model: string): I2cChip | null {
  switch (model) {
    case "bh1750": return new Bh1750();
    case "mpu6050": return new Mpu6050();
    case "ina219": return new Ina219();
    case "vl53l0x": return new Vl53l0x();
    case "sht31": return new Sht31();
    case "aht": return new Aht();
    case "mlx90614": return new Mlx90614();
    case "bme280": return new Bme280();
  }
  return null;
}
