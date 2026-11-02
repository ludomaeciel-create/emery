// Records the microphone and hands back 16 kHz mono WAV as base64 — small,
// and a format Gemini reads directly. Nothing is kept: the stream is closed as
// soon as recording stops.

const RATE = 16_000;
/** Recording stops by itself after this long. */
export const MAX_SECONDS = 20;

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let autoStop: number | null = null;
let listenCtx: AudioContext | null = null;
let listenTimer: number | null = null;

/** Speech louder than this counts as talking (0–1 scale, after the browser's own gain control). */
const TALK_LEVEL = 0.035;
/** Stop this long after the person stops talking (long enough to think mid-sentence). */
const SILENCE_MS = 3000;
/** Give up if nothing is said at all for this long. */
const NOTHING_MS = 10_000;

/**
 * Hold to talk: while the shortcut keys are held down, silence never ends the
 * recording (letting go does). In case the "let go" never arrives, holding
 * ends by itself after 30 seconds.
 */
let holding = false;
let holdTimer: number | null = null;
export function setHolding(on: boolean) {
  holding = on;
  if (holdTimer != null) window.clearTimeout(holdTimer);
  holdTimer = on ? window.setTimeout(() => (holding = false), 30_000) : null;
}

/** Watches the microphone level and calls `done` once the person has spoken and then gone quiet. */
function watchSilence(s: MediaStream, done: () => void) {
  try {
    listenCtx = new AudioContext();
    const analyser = listenCtx.createAnalyser();
    analyser.fftSize = 1024;
    listenCtx.createMediaStreamSource(s).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const started = Date.now();
    let talked = false;
    let lastLoud = Date.now();
    listenTimer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const level = Math.sqrt(sum / buf.length);
      const now = Date.now();
      if (level > TALK_LEVEL) {
        talked = true;
        lastLoud = now;
      }
      // Keys held down: the person is still talking or thinking.
      if (holding) {
        lastLoud = now;
        return;
      }
      if ((talked && now - lastLoud > SILENCE_MS) || (!talked && now - started > NOTHING_MS)) {
        stopWatching();
        done();
      }
    }, 100);
  } catch {
    stopWatching(); // no level meter: the time limit and the stop button still work
  }
}

function stopWatching() {
  if (listenTimer != null) window.clearInterval(listenTimer);
  listenTimer = null;
  void listenCtx?.close().catch(() => {});
  listenCtx = null;
}

export function isRecording(): boolean {
  return recorder?.state === "recording";
}

/** Starts recording; `onAutoStop` fires if the time limit ends it. */
export async function startRecording(onAutoStop: () => void, maxSeconds = MAX_SECONDS): Promise<void> {
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  recorder.start();
  autoStop = window.setTimeout(onAutoStop, maxSeconds * 1000);
  watchSilence(stream, onAutoStop);
}

/** Stops and returns the recording as base64 WAV (null if nothing was heard). */
export async function stopRecording(): Promise<string | null> {
  stopWatching();
  if (autoStop != null) window.clearTimeout(autoStop);
  autoStop = null;
  const rec = recorder;
  recorder = null;
  if (!rec) return null;
  const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
  if (rec.state !== "inactive") rec.stop();
  await done;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
  chunks = [];
  if (blob.size < 1000) return null;
  return toWavBase64(await blob.arrayBuffer());
}

/** Cancels without returning anything. */
export function cancelRecording() {
  stopWatching();
  if (autoStop != null) window.clearTimeout(autoStop);
  autoStop = null;
  try {
    recorder?.stop();
  } catch {
    /* already stopped */
  }
  recorder = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  chunks = [];
}

/** Quiet voices (soft speaker, far or cheap mic) are raised so the loudest
 *  moment reaches ~90%, at most 8× so silence isn't turned into loud hiss. */
function louder(mono: Float32Array) {
  let peak = 0;
  for (let i = 0; i < mono.length; i++) peak = Math.max(peak, Math.abs(mono[i]));
  if (peak < 0.005 || peak >= 0.5) return;
  const gain = Math.min(8, 0.9 / peak);
  for (let i = 0; i < mono.length; i++) mono[i] *= gain;
}

async function toWavBase64(encoded: ArrayBuffer): Promise<string> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(encoded);
  } finally {
    void ctx.close();
  }
  // Mix down to mono at 16 kHz.
  const frames = Math.max(1, Math.ceil(decoded.duration * RATE));
  const offline = new OfflineAudioContext(1, frames, RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const mono = (await offline.startRendering()).getChannelData(0);
  louder(mono);

  const data = new DataView(new ArrayBuffer(44 + mono.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  data.setUint32(4, 36 + mono.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, RATE, true);
  data.setUint32(28, RATE * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  str(36, "data");
  data.setUint32(40, mono.length * 2, true);
  for (let i = 0; i < mono.length; i++) {
    const v = Math.max(-1, Math.min(1, mono[i]));
    data.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }

  // Base64 in slices: String.fromCharCode on the whole buffer overflows the stack.
  const bytes = new Uint8Array(data.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
