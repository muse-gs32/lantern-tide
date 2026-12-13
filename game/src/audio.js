// Lantern Tide — tiny synthesized soundscape. No audio files: every splash,
// click and chime is built from oscillators and filtered noise at runtime.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startLakeBed();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// A soft, slow-breathing wash of filtered noise: water against the dock piles.
function startLakeBed() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.018;
  lfo.connect(lfoGain).connect(gain.gain);
  src.connect(filter).connect(gain).connect(master);
  src.start();
  lfo.start();
}

function tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { freq = 900, q = 0.8, vol = 0.25, type = 'bandpass', delay = 0, sweepTo = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t0);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.1);
}

export const sfx = {
  cast() { noiseBurst(0.45, { freq: 500, sweepTo: 2400, vol: 0.16, q: 1.6 }); },
  splash(big = false) {
    noiseBurst(big ? 0.55 : 0.35, { freq: 1100, sweepTo: 300, vol: big ? 0.4 : 0.26, type: 'lowpass' });
    tone(210, 0.22, { slideTo: 90, vol: 0.12 });
  },
  nibble() { tone(880, 0.09, { type: 'triangle', vol: 0.1 }); },
  bite() {
    tone(1320, 0.16, { type: 'triangle', vol: 0.24 });
    tone(1760, 0.22, { type: 'triangle', vol: 0.2, delay: 0.09 });
    noiseBurst(0.3, { freq: 1400, sweepTo: 400, vol: 0.3, type: 'lowpass' });
  },
  hook() { tone(520, 0.18, { slideTo: 980, type: 'triangle', vol: 0.22 }); },
  reelClick() { noiseBurst(0.03, { freq: 3200, vol: 0.07, q: 4 }); },
  strain() { tone(140, 0.3, { type: 'sawtooth', vol: 0.05, slideTo: 190 }); },
  snap() {
    noiseBurst(0.12, { freq: 2600, vol: 0.35, q: 2 });
    tone(900, 0.3, { slideTo: 160, type: 'triangle', vol: 0.18 });
  },
  escape() { tone(660, 0.35, { slideTo: 330, type: 'triangle', vol: 0.16 }); },
  coin() {
    tone(1568, 0.12, { type: 'triangle', vol: 0.16 });
    tone(2093, 0.2, { type: 'triangle', vol: 0.14, delay: 0.07 });
  },
  catchJingle(rarity = 1) {
    const base = [523, 659, 784, 1047, 1319];
    const n = Math.min(base.length, 2 + rarity);
    for (let i = 0; i < n; i++) tone(base[i], 0.34, { type: 'triangle', vol: 0.2, delay: i * 0.11 });
  },
  buy() { sfx.coin(); tone(784, 0.25, { type: 'triangle', vol: 0.16, delay: 0.16 }); },
  denied() { tone(220, 0.2, { type: 'square', vol: 0.07 }); },
  dayEnd() {
    [392, 494, 587, 784].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.16, delay: i * 0.16 }));
  },
};
