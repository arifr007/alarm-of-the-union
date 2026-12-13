type Note = [freq: number, start: number, length: number];

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(value: boolean) {
  muted = value;
  if (value) ctx?.suspend();
  else unlock();
}

export function unlock() {
  if (muted || typeof window === "undefined") return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
}

export function canPlay() {
  return !muted && ctx?.state === "running";
}

function play(notes: Note[], wave: OscillatorType, volume: number) {
  if (!ctx || !canPlay()) return;
  const t0 = ctx.currentTime + 0.02;
  for (const [freq, start, length] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0 + start);
    gain.gain.linearRampToValueAtTime(volume, t0 + start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + length + 0.05);
  }
}

const repeat = (notes: Note[], times: number, every: number): Note[] =>
  Array.from({ length: times }, (_, i) => notes.map(([f, s, l]): Note => [f, s + i * every, l])).flat();

export const sounds = {
  gentleAlarm: () =>
    play(repeat([[523, 0, 0.5], [659, 0.18, 0.5], [784, 0.36, 0.5], [1047, 0.54, 0.8]], 3, 1.6), "sine", 0.25),
  drillAlarm: () =>
    play(
      repeat([[392, 0, 0.12], [523, 0.15, 0.12], [659, 0.3, 0.12], [784, 0.45, 0.3], [659, 0.8, 0.12], [784, 0.95, 0.4]], 2, 1.6),
      "square",
      0.12,
    ),
  knock: () => play([[180, 0, 0.08], [160, 0.14, 0.08]], "triangle", 0.5),
  sign: () => play([[659, 0, 0.15], [988, 0.1, 0.35]], "sine", 0.25),
  veto: () => play([[150, 0, 0.35], [110, 0.3, 0.5]], "sawtooth", 0.12),
  snow: () => play([[1568, 0, 0.3], [1319, 0.12, 0.3], [1047, 0.24, 0.3], [784, 0.36, 0.5]], "sine", 0.15),
  snooze: () => play([[330, 0, 0.12], [247, 0.08, 0.2]], "sine", 0.2),
  start: () => play([[523, 0, 0.12], [784, 0.12, 0.25]], "triangle", 0.25),
  up: () => play([[523, 0, 0.15], [659, 0.12, 0.15], [784, 0.24, 0.15], [1047, 0.36, 0.5]], "triangle", 0.25),
};
