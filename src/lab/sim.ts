// The simulated Arduino Uno: a real ATmega328P emulator (avr8js, MIT) running
// the project's compiled program. Nothing here is faked: the LEDs follow the
// chip's real pin registers and the serial monitor shows what the code prints.

import { AVRADC, AVRIOPort, AVRTimer, AVRTWI, AVRUSART, CPU, PinState, adcConfig, avrInstruction, portBConfig, portCConfig, portDConfig, timer0Config, timer1Config, timer2Config, twiConfig, usart0Config } from "avr8js";

const CLOCK = 16_000_000;

/** Phones and tablets get a smaller slice of each frame for the chip. */
const PHONE = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
/** Chip time per frame to start with, and its limits (it adapts, see start()). */
const BUDGET_MS = PHONE ? 6 : 12;
const BUDGET_MIN = PHONE ? 4 : 8;
const BUDGET_MAX = PHONE ? 13 : 14;

export function parseHex(text: string): Uint16Array {
  const program = new Uint16Array(0x8000 / 2);
  const bytes = new Uint8Array(program.buffer);
  for (const line of text.split(/\r?\n/)) {
    if (line[0] !== ":") continue;
    const n = parseInt(line.substr(1, 2), 16);
    const addr = parseInt(line.substr(3, 4), 16);
    const type = parseInt(line.substr(7, 2), 16);
    if (type !== 0) continue;
    for (let i = 0; i < n; i++) bytes[addr + i] = parseInt(line.substr(9 + i * 2, 2), 16);
  }
  return program;
}

export interface PinChange {
  pin: number;
  high: boolean;
  /** Simulated time in seconds. */
  t: number;
}

/** A device on the I2C bus that the code can write to and read from. */
export interface I2cSlave {
  /** A new write transaction starts (the next byte is usually a register number). */
  begin?(): void;
  write(byte: number): void;
  read(): number;
  /** A read transaction starts (chips that answer a command count their bytes from here). */
  startRead?(): void;
}

export class Uno {
  private cpu!: CPU;
  private ports!: { b: AVRIOPort; c: AVRIOPort; d: AVRIOPort };
  private adc!: AVRADC;
  private analog = new Float64Array(8);
  private raf = 0;
  private last = 0;
  private levels = new Uint8Array(20);
  private lineBuf = "";
  running = false;
  speed = 1;
  onPin: (c: PinChange) => void = () => {};
  onSerial: (line: string) => void = () => {};
  onTick: () => void = () => {};
  /**
   * Every change of an output pin, the moment it happens (chips like a shift
   * register or a display listen here: their clock pins change thousands of
   * times a second, too fast for the circuit to be solved each time).
   */
  onEdge: (pin: number, high: boolean) => void = () => {};
  /** A short HIGH pulse just ended on `pin` (µs long). */
  onPulse: (pin: number, us: number) => void = () => {};
  private rise = new Float64Array(20);
  private pulse = new Float64Array(20);
  private pulseAt = new Float64Array(20).fill(-1);
  private period = new Float64Array(20);

  /** Share of the time `pin` is HIGH while the code sends PWM (0–1), or null. */
  duty(pin: number): number | null {
    if (!this.isPulsing(pin) || !this.period[pin]) return null;
    return Math.max(0, Math.min(1, this.pulse[pin] / 1e6 / this.period[pin]));
  }

  /** The frequency of the square wave on `pin` (tone(), PWM), Hz, or 0. */
  freq(pin: number) {
    return this.isPulsing(pin) && this.period[pin] > 0 ? 1 / this.period[pin] : 0;
  }

  private usart: AVRUSART | null = null;
  private rxQueue: number[] = [];
  private rxSending = false;

  /** Type `text` into the serial monitor: it reaches the chip one byte at a time, as at 9600 baud. */
  send(text: string) {
    for (const ch of text) this.rxQueue.push(ch.charCodeAt(0) & 0xff);
    if (this.rxSending) return;
    this.rxSending = true;
    const next = () => {
      const b = this.rxQueue.shift();
      if (b === undefined || !this.usart) {
        this.rxSending = false;
        return;
      }
      this.usart.writeByte(b, true);
      this.cpu.addClockEvent(next, Math.round(CLOCK / 960));
    };
    this.cpu.addClockEvent(next, 1000);
  }

  /** Is the code sending short pulses on this pin (a servo signal)? */
  isPulsing(pin: number) {
    return this.pulseAt[pin] >= 0 && this.time - this.pulseAt[pin] < 0.05;
  }

  /** I2C addresses that answer (devices wired to A4/A5), and what they receive. */
  i2cDevices = new Set<number>();
  onI2c: (addr: number, byte: number) => void = () => {};
  /** Devices that also answer reads (sensors), by address. */
  i2cSlaves = new Map<number, I2cSlave>();
  /** The code held `pin` LOW for `lowUs` and let go (a sensor's wake-up call). */
  onRelease: (pin: number, lowUs: number) => void = () => {};
  private fallAt = new Float64Array(20).fill(-1);

  /** Drive an input pin through levels: [high?, µs] steps, then let it float HIGH. */
  wave(pin: number, afterUs: number, steps: [boolean, number][]) {
    const cyc = (us: number) => Math.max(1, Math.round((us * CLOCK) / 1e6));
    let i = 0;
    const next = () => {
      if (i >= steps.length) return this.setInput(pin, true);
      const [high, us] = steps[i++];
      this.setInput(pin, high);
      this.cpu.addClockEvent(next, cyc(us));
    };
    this.cpu.addClockEvent(next, cyc(afterUs));
  }

  /** Drive `pin` HIGH for `widthUs`, starting `afterUs` from now (an ultrasonic echo). */
  echo(pin: number, afterUs: number, widthUs: number) {
    const cyc = (us: number) => Math.max(1, Math.round((us * CLOCK) / 1e6));
    this.cpu.addClockEvent(() => {
      this.setInput(pin, true);
      this.cpu.addClockEvent(() => this.setInput(pin, false), cyc(widthUs));
    }, cyc(afterUs));
  }

  /** Length of the last short HIGH pulse on `pin`, in µs (0 if none lately). */
  pulseUs(pin: number) {
    return this.isPulsing(pin) ? this.pulse[pin] : 0;
  }

  constructor(private program: Uint16Array) {
    this.reset();
  }

  /** Put another program on the chip (it starts from the beginning). */
  load(program: Uint16Array) {
    this.program = program;
    this.reset();
  }

  /** Chip time per frame now (ms): adapts to the device. */
  private budget = BUDGET_MS;
  /** How fast the chip runs compared to a real Arduino: 1 = real time. */
  realtime = 1;

  /** Simulated seconds since the program started. */
  get time() {
    return this.cpu.cycles / CLOCK;
  }

  isHigh(pin: number) {
    return this.levels[pin] === 1;
  }

  private where(pin: number): [AVRIOPort, number] {
    return pin < 8 ? [this.ports.d, pin] : pin < 14 ? [this.ports.b, pin - 8] : [this.ports.c, pin - 14];
  }

  /** How the code set this pin up: output (high/low) or input (with pull-up?). */
  mode(pin: number): "out-high" | "out-low" | "in" | "in-pullup" {
    const [port, bit] = this.where(pin);
    const s = port.pinState(bit);
    return s === PinState.High ? "out-high" : s === PinState.Low ? "out-low" : s === PinState.InputPullUp ? "in-pullup" : "in";
  }

  /** The voltage on analog input A0–A5 (what analogRead() measures). */
  setAnalog(channel: number, volts: number) {
    this.analog[channel] = volts;
    if (this.adc) this.adc.channelValues[channel] = volts;
  }

  /** What the outside world drives onto an input pin (a button, a wire to 5 V…). */
  setInput(pin: number, high: boolean) {
    const [port, bit] = this.where(pin);
    port.setPin(bit, high);
  }

  reset() {
    this.cpu = new CPU(this.program);
    new AVRTimer(this.cpu, timer0Config);
    new AVRTimer(this.cpu, timer1Config);
    new AVRTimer(this.cpu, timer2Config);
    this.rxQueue = [];
    this.rxSending = false;
    this.rise.fill(0);
    this.pulse.fill(0);
    this.pulseAt.fill(-1);
    this.period.fill(0);
    this.fallAt.fill(-1);
    this.adc = new AVRADC(this.cpu, adcConfig);
    this.analog.forEach((v, i) => (this.adc.channelValues[i] = v));
    const twi = new AVRTWI(this.cpu, twiConfig, CLOCK);
    let target = -1;
    let slave: I2cSlave | null = null;
    twi.eventHandler = {
      start: () => twi.completeStart(),
      stop: () => {
        target = -1;
        slave = null;
        twi.completeStop();
      },
      connectToSlave: (addr, write) => {
        slave = this.i2cSlaves.get(addr) ?? null;
        if (slave && write) slave.begin?.();
        if (slave && !write) slave.startRead?.();
        const ok = !!slave || (write && this.i2cDevices.has(addr));
        target = ok ? addr : -1;
        twi.completeConnect(ok);
      },
      writeByte: (value) => {
        if (slave) slave.write(value);
        else if (target >= 0) this.onI2c(target, value);
        twi.completeWrite(target >= 0);
      },
      readByte: () => twi.completeRead(slave ? slave.read() & 0xff : 0xff),
    };
    const usart = new AVRUSART(this.cpu, usart0Config, CLOCK);
    this.usart = usart;
    usart.onByteTransmit = (b) => {
      if (b === 10) {
        this.onSerial(this.lineBuf.replace(/\r$/, ""));
        this.lineBuf = "";
      } else if (this.lineBuf.length < 500) this.lineBuf += String.fromCharCode(b);
    };
    const watch = (port: AVRIOPort, first: number, count: number) => {
      port.addListener((value) => {
        for (let i = 0; i < count; i++) {
          const pin = first + i;
          const high = (value >> i) & 1;
          if (high !== this.levels[pin]) {
            this.levels[pin] = high;
            this.onEdge(pin, !!high);
            const t = this.time;
            const wasPulsing = this.isPulsing(pin);
            // Short HIGH pulses (servo signals, ultrasonic triggers) are measured
            // here instead of being reported one by one.
            if (high) {
              if (t - this.rise[pin] < 0.05) this.period[pin] = t - this.rise[pin];
              this.rise[pin] = t;
              const low = this.fallAt[pin] >= 0 ? t - this.fallAt[pin] : -1;
              if (low > 0.0005 && low < 0.03) this.onRelease(pin, low * 1e6);
            } else {
              this.fallAt[pin] = t;
              if (t - this.rise[pin] < 0.003) {
                this.pulse[pin] = (t - this.rise[pin]) * 1e6;
                this.pulseAt[pin] = t;
                this.onPulse(pin, this.pulse[pin]);
              }
            }
            if (!wasPulsing) this.onPin({ pin, high: !!high, t });
          }
        }
      });
    };
    this.ports = { b: new AVRIOPort(this.cpu, portBConfig), c: new AVRIOPort(this.cpu, portCConfig), d: new AVRIOPort(this.cpu, portDConfig) };
    // Uno pins: D0–7 = PORTD, D8–13 = PORTB 0–5, A0–A5 (14–19) = PORTC.
    for (let p = 0; p < 20; p++) if (this.levels[p]) { this.levels[p] = 0; this.onPin({ pin: p, high: false, t: 0 }); }
    watch(this.ports.d, 0, 8);
    watch(this.ports.b, 8, 6);
    watch(this.ports.c, 14, 6);
    this.lineBuf = "";
  }

  /** Run ahead as fast as possible until `seconds` of simulated time (for tests). */
  runUntil(seconds: number) {
    const until = seconds * CLOCK;
    while (this.cpu.cycles < until) {
      avrInstruction(this.cpu);
      this.cpu.tick();
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      // Never try to catch up more than 100 ms (a hidden window, a slow PC).
      const dt = Math.min(now - this.last, 100) / 1000;
      this.last = now;
      const start = this.cpu.cycles;
      const until = start + dt * CLOCK * this.speed;
      // The chip gets a time budget per frame, so the screen stays responsive. The
      // budget adapts: while the chip falls behind real time and frames still come
      // fast (under ~26 ms apart), it gets more; when frames slow past ~34 ms, less.
      // A phone with spare time then runs the code at real speed, not in slow motion.
      const deadline = performance.now() + this.budget;
      while (this.cpu.cycles < until) {
        for (let i = 0; i < 5000; i++) {
          avrInstruction(this.cpu);
          this.cpu.tick();
        }
        if (performance.now() > deadline) break;
      }
      const behind = this.cpu.cycles < until;
      const gap = dt * 1000;
      if (behind && gap < 26) this.budget = Math.min(BUDGET_MAX, this.budget + 0.5);
      else if (gap > 34) this.budget = Math.max(BUDGET_MIN, this.budget - 1);
      else if (!behind && this.budget > BUDGET_MS) this.budget -= 0.25;
      // How fast the chip runs compared to a real one (1 = real time), smoothed.
      if (dt > 0) this.realtime = this.realtime * 0.9 + 0.1 * Math.min(1, (this.cpu.cycles - start) / (dt * CLOCK * this.speed));
      this.onTick();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
