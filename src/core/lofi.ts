// Lofi — a relaxing beat generated live while an agent works.
//
// 72 bpm, swung hats, soft kick and snare, electric-piano 7th chords, a round
// bass, vinyl crackle and a little tape wobble. Nothing is downloaded: every
// note is synthesised here, and the melody notes are picked at random so it
// never loops exactly. It fades in when work starts and out when it stops, and
// shuts its audio thread down once silent so an idle Emery costs no CPU.

const BEAT = 60 / 72;
const S16 = BEAT / 4;
const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59, 62]];
const BASS = [41, 40, 38, 36];
const PENTA = [72, 74, 76, 79, 81];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class LofiEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private wobble: GainNode | null = null;
  private timer: number | null = null;
  private stopTimer: number | null = null;
  private step = 0;
  private nextT = 0;
  private playing = false;
  private level = 0.36;

  /** Turns the music on or off; safe to call on every state change. */
  set(on: boolean) {
    if (on === this.playing) return;
    this.playing = on;
    if (on) this.start();
    else this.stop();
  }

  /** Follows the sound volume (0–0.2) so music and effects stay balanced. */
  setVolume(v: number) {
    this.level = Math.max(0, Math.min(0.2, v)) * 3;
    if (this.out && this.ctx && this.playing) this.out.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.3);
  }

  private init(): boolean {
    if (this.ctx) return true;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    const ctx = new Ctor();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(comp);
    this.lp = ctx.createBiquadFilter();
    this.lp.type = "lowpass";
    this.lp.frequency.value = 2400;
    this.lp.Q.value = 0.4;
    this.lp.connect(this.out);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const wob = ctx.createOscillator();
    wob.frequency.value = 0.33;
    this.wobble = ctx.createGain();
    this.wobble.gain.value = 10;
    wob.connect(this.wobble);
    wob.start();

    // Vinyl crackle
    const cb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const c = cb.getChannelData(0);
    for (let i = 0; i < c.length; i++) c[i] = Math.random() < 0.0005 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.01;
    const cs = ctx.createBufferSource();
    cs.buffer = cb;
    cs.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 900;
    const cg = ctx.createGain();
    cg.gain.value = 0.4;
    cs.connect(hp);
    hp.connect(cg);
    cg.connect(this.lp);
    cs.start();
    return true;
  }

  private start() {
    if (!this.init() || !this.ctx || !this.out) return;
    const ctx = this.ctx;
    if (this.stopTimer != null) { window.clearTimeout(this.stopTimer); this.stopTimer = null; }
    void ctx.resume();
    if (this.timer == null) {
      this.nextT = ctx.currentTime + 0.08;
      this.step = 0;
      this.timer = window.setInterval(() => this.tick(), 30);
    }
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setTargetAtTime(this.level, ctx.currentTime, 0.9);
  }

  private stop() {
    if (!this.ctx || !this.out) return;
    const ctx = this.ctx;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.5);
    if (this.stopTimer != null) window.clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = null;
      if (this.timer != null) { window.clearInterval(this.timer); this.timer = null; }
      void ctx.suspend();
    }, 2800);
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.nextT < ctx.currentTime + 0.15) {
      this.stepAt(this.step, this.nextT);
      this.nextT += S16;
      this.step = (this.step + 1) % 64;
    }
  }

  private stepAt(s: number, t: number) {
    const bar = Math.floor(s / 16) % 4;
    const p = s % 16;
    const tt = t + (p % 4 === 2 ? S16 * 0.33 : 0);
    if (p === 0 || p === 10) this.kick(tt, p === 0 ? 1 : 0.7);
    if (p === 4 || p === 12) {
      this.noise(tt, 0.2, 0.14, "bandpass", 1700, 0.7);
      this.tone(tt, 190, 0.08, 0.05, "sine", 0.005);
    }
    if (p % 2 === 0) this.noise(tt, 0.045, p % 4 === 0 ? 0.06 : 0.04, "highpass", 7500, 1);
    if (p === 0) this.tone(tt, mtof(BASS[bar]), BEAT * 2.2, 0.2, "triangle", 0.02);
    if (p === 10) this.tone(tt, mtof(BASS[bar] + (Math.random() < 0.5 ? 7 : 12)), BEAT * 1.2, 0.14, "triangle", 0.02);
    if (p === 0) CHORDS[bar].forEach((m, i) => this.keys(m, tt + i * 0.025, 0.9, BEAT * 3.6));
    if (p === 10 && Math.random() < 0.6) CHORDS[bar].slice(1).forEach((m, i) => this.keys(m, tt + i * 0.02, 0.42, BEAT * 1.5));
    if (p % 2 === 0 && p > 2 && Math.random() < 0.17) this.keys(PENTA[Math.floor(Math.random() * PENTA.length)], tt, 0.5, BEAT * 1.4);
  }

  private tone(t: number, f: number, dur: number, vol: number, type: OscillatorType, attack: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.lp!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.lp!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private kick(t: number, v: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55 * v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g);
    g.connect(this.lp!);
    o.start(t);
    o.stop(t + 0.4);
  }

  /** Electric-piano voice: FM sine with a decaying bell-like attack. */
  private keys(m: number, t: number, vel: number, dur: number) {
    const ctx = this.ctx!;
    const f = mtof(m);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    this.wobble!.connect(car.detune);
    const mod = ctx.createOscillator();
    mod.frequency.value = f;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 1.3 * vel, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.04, t + 0.6);
    mod.connect(mg);
    mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.035 * vel, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g);
    g.connect(this.lp!);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.05);
    mod.stop(t + dur + 0.05);
    car.onended = () => { try { this.wobble?.disconnect(car.detune); } catch { /* already gone */ } };
  }
}

export const Lofi = new LofiEngine();
