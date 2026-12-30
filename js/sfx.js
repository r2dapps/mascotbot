// Tiny synthesised robot sounds, so touches feel alive without any audio files.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }

// Call from a tap or click; browsers only allow sound after one.
export function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

function tone({ from, to = from, time = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + time);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + time + 0.03);
}

function noise({ time = 0.35, gain = 0.08, from = 400, to = 2400 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * time), ctx.sampleRate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + time);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + time * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

const SOUNDS = {
  boop: () => tone({ from: 620, to: 930, time: 0.09 }),
  giggle: () => [0, 0.08, 0.16, 0.24].forEach((d, i) => tone({ from: 760 + i * 130, to: 980 + i * 130, time: 0.07, delay: d, gain: 0.1 })),
  wow: () => tone({ from: 380, to: 1150, time: 0.26 }),
  sad: () => tone({ from: 520, to: 240, time: 0.45, type: 'triangle' }),
  angry: () => { tone({ from: 210, to: 170, time: 0.22, type: 'sawtooth', gain: 0.07 }); tone({ from: 190, to: 150, time: 0.22, type: 'sawtooth', gain: 0.07, delay: 0.24 }); },
  purr: () => tone({ from: 300, to: 380, time: 0.3, type: 'triangle', gain: 0.07 }),
  yawn: () => tone({ from: 480, to: 230, time: 0.7, type: 'sine', gain: 0.08 }),
  whoosh: () => noise({}),
  slam: () => { noise({ time: 0.4, from: 520, to: 60, gain: 0.24 }); tone({ from: 150, to: 38, time: 0.34, type: 'sine', gain: 0.26 }); },
  thrust: () => noise({ time: 0.5, from: 900, to: 180, gain: 0.1 }),
  pop: () => tone({ from: 880, to: 1320, time: 0.05, gain: 0.07 }),
  // One soft blip per word, used when the device has no voice.
  blip: () => tone({ from: 520 + Math.random() * 380, to: 640 + Math.random() * 380, time: 0.055, type: 'triangle', gain: 0.06 }),
  cheer: () => [0, 0.1, 0.2].forEach((d, i) => tone({ from: [523, 659, 784][i], to: [523, 659, 784][i] * 1.02, time: 0.14, delay: d, type: 'triangle', gain: 0.1 })),
};

export function play(name) {
  SOUNDS[name]?.();
}
