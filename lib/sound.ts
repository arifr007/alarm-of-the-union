let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
const live = new Set<AudioScheduledSourceNode>();

export function setMuted(value: boolean) {
  muted = value;
  if (value) {
    stop();
    ctx?.suspend();
  } else unlock();
}

export function unlock() {
  if (muted || typeof window === "undefined") return;
  if (!ctx) {
    ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 6;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume();
}

export function canPlay() {
  return !muted && ctx?.state === "running";
}

export function stop() {
  for (const s of live) s.stop();
  live.clear();
}

const n = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function env(at: number, length: number, volume: number, attack = 0.005) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(volume, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(out!);
  return g;
}

function run(src: AudioScheduledSourceNode, at: number, length: number) {
  live.add(src);
  src.onended = () => live.delete(src);
  src.start(at);
  src.stop(at + length + 0.05);
}

function tone(at: number, freq: number, length: number, wave: OscillatorType, volume: number, to?: number, cutoff?: number) {
  const osc = ctx!.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  let node: AudioNode = osc;
  if (cutoff) {
    const f = ctx!.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(cutoff, at);
    f.frequency.exponentialRampToValueAtTime(cutoff * 4, at + 0.06);
    node = osc.connect(f);
  }
  node.connect(env(at, length, volume));
  run(osc, at, length);
}

function hiss(at: number, length: number, volume: number, type: BiquadFilterType, freq: number) {
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  src.connect(f).connect(env(at, length, volume, 0.002));
  run(src, at, length);
}

const kick = (at: number, v = 0.9) => tone(at, 160, 0.35, "sine", v, 40);
const snare = (at: number, v = 0.5) => {
  hiss(at, 0.18, v, "highpass", 1800);
  tone(at, 220, 0.1, "triangle", v * 0.6, 150);
};
const hat = (at: number, v = 0.2) => hiss(at, 0.05, v, "highpass", 8000);
const clap = (at: number, v = 0.45) => [0, 0.012, 0.025].forEach((d) => hiss(at + d, 0.12, v, "bandpass", 1400));
const crash = (at: number, v = 0.35) => hiss(at, 1.4, v, "highpass", 5000);
const brass = (at: number, midi: number, length: number, v = 0.22) => {
  tone(at, n(midi), length, "sawtooth", v, undefined, 600);
  tone(at, n(midi) * 1.007, length, "sawtooth", v * 0.7, undefined, 600);
};
const marimba = (at: number, midi: number, v = 0.4) => {
  tone(at, n(midi), 0.45, "sine", v);
  tone(at, n(midi) * 4, 0.12, "sine", v * 0.3);
};
const bell = (at: number, midi: number, length = 1, v = 0.25) => {
  tone(at, n(midi), length, "sine", v);
  tone(at, n(midi) * 2.76, length * 0.4, "sine", v * 0.3);
};
const knockOnce = (at: number) => {
  tone(at, 140, 0.09, "triangle", 0.9, 80);
  hiss(at, 0.05, 0.4, "lowpass", 900);
};

function go(build: (t: number) => void, takeover = false) {
  if (!ctx || !canPlay()) return;
  if (takeover) stop();
  build(ctx.currentTime + 0.03);
}

export const sounds = {
  gentleAlarm: () =>
    go((t) => {
      const tune = [72, 76, 79, 81, 79, 76, 77, 81, 84, 84];
      for (let r = 0; r < 2; r++) {
        const s = t + r * 3.2;
        tune.forEach((m, i) => marimba(s + i * 0.2, m));
        for (let b = 0; b < 8; b++) {
          hat(s + b * 0.25 + 0.125);
          if (b % 2 === 0) kick(s + b * 0.25, 0.5);
          if (b % 4 === 2) clap(s + b * 0.25, 0.3);
        }
        [84, 88, 91].forEach((m) => bell(s + 2.1, m, 1.1));
      }
      crash(t + 6.4, 0.25);
    }, true),
  drillAlarm: () =>
    go((t) => {
      for (let i = 0; i < 12; i++) snare(t + i * 0.06, 0.15 + i * 0.03);
      const s0 = t + 0.75;
      crash(s0);
      const call: [number, number, number][] = [[67, 0, 0.15], [72, 0.2, 0.15], [76, 0.4, 0.15], [79, 0.6, 0.35], [76, 1, 0.15], [79, 1.2, 0.15], [84, 1.4, 0.7]];
      for (let r = 0; r < 2; r++) {
        const s = s0 + r * 2.4;
        call.forEach(([m, at, len]) => brass(s + at, m, len));
        for (let b = 0; b < 8; b++) {
          if (b % 2 === 0) kick(s + b * 0.3);
          else snare(s + b * 0.3);
        }
      }
      crash(s0 + 4.8);
      kick(s0 + 4.8);
    }, true),
  knock: () =>
    go((t) => {
      [0, 0.16, 0.32].forEach((d) => knockOnce(t + d));
      bell(t + 0.55, 88, 0.5, 0.15);
    }),
  sign: () =>
    go((t) => {
      kick(t, 0.8);
      hiss(t, 0.08, 0.5, "lowpass", 1200);
      [88, 95].forEach((m) => bell(t + 0.12, m, 0.7, 0.2));
      clap(t + 0.12, 0.3);
    }),
  veto: () =>
    go((t) => {
      knockOnce(t);
      knockOnce(t + 0.18);
      tone(t + 0.35, 110, 0.7, "sawtooth", 0.3, undefined, 500);
      tone(t + 0.35, 116, 0.7, "sawtooth", 0.3, undefined, 500);
    }, true),
  snow: () =>
    go((t) => {
      for (let i = 0; i < 16; i++) hiss(t + i * 0.1, 0.07, i % 2 ? 0.15 : 0.3, "bandpass", 7000);
      [96, 91, 88, 84].forEach((m, i) => bell(t + 0.2 + i * 0.18, m, 0.8, 0.22));
      bell(t + 1, 84, 1.5, 0.2);
    }, true),
  snooze: () =>
    go((t) => {
      const f = 700 + Math.random() * 300;
      tone(t, f, 0.25, "sine", 0.35, f / 3);
      tone(t + 0.22, 220, 0.18, "triangle", 0.3, 330);
    }),
  start: () =>
    go((t) => {
      for (let i = 0; i < 10; i++) snare(t + i * 0.05, 0.1 + i * 0.04);
      crash(t + 0.5);
      kick(t + 0.5);
      [60, 64, 67].forEach((m) => brass(t + 0.5, m, 0.6, 0.15));
    }),
  cheer: () =>
    go((t) => {
      brass(t, 79, 0.12, 0.15);
      brass(t + 0.12, 84, 0.3, 0.15);
      clap(t + 0.12, 0.25);
    }),
  up: () =>
    go((t) => {
      [[72, 0], [72, 0.12], [72, 0.24], [76, 0.36], [79, 0.6], [84, 0.84]].forEach(([m, at]) => brass(t + at, m, at > 0.8 ? 0.9 : 0.2));
      crash(t + 0.84, 0.45);
      kick(t + 0.84);
      tone(t + 1, 400, 0.5, "sawtooth", 0.15, 800, 900);
      for (let i = 0; i < 24; i++) clap(t + 1 + Math.random() * 1.6, 0.12 + Math.random() * 0.15);
    }, true),
};
