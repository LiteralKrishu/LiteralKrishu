'use client';
// Procedural sound: every sound is synthesized with the Web Audio API, no audio files.

let ctx: AudioContext | null = null;
let master: GainNode;
let humGain: GainNode;
let noise: AudioBuffer;
let enabled = false;

function build() {
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Ambient hum: two detuned saws through a slowly breathing low-pass, plus a little room tone.
  humGain = ctx.createGain();
  humGain.gain.value = 0;
  humGain.connect(master);
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 180;
  lowpass.connect(humGain);
  for (const f of [55, 55.35, 110.2]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = f > 100 ? 0.12 : 0.3;
    osc.connect(g).connect(lowpass);
    osc.start();
  }
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoDepth.gain.value = 60;
  lfo.connect(lfoDepth).connect(lowpass.frequency);
  lfo.start();
  const room = ctx.createBufferSource();
  room.buffer = noise;
  room.loop = true;
  const roomFilter = ctx.createBiquadFilter();
  roomFilter.type = 'bandpass';
  roomFilter.frequency.value = 420;
  roomFilter.Q.value = 0.6;
  const roomGain = ctx.createGain();
  roomGain.gain.value = 0.05;
  room.connect(roomFilter).connect(roomGain).connect(humGain);
  room.start();
}

/** Must be called from a user gesture (autoplay policy). Returns the real state. */
export async function setSound(on: boolean): Promise<boolean> {
  if (on && !ctx) {
    try { build(); } catch { return false; }
  }
  if (!ctx) return false;
  const now = ctx.currentTime;
  if (on) {
    await ctx.resume().catch(() => undefined);
    if (ctx.state !== 'running') return false;
    humGain.gain.cancelScheduledValues(now);
    humGain.gain.setTargetAtTime(0.16, now, 0.6);
  } else {
    humGain.gain.cancelScheduledValues(now);
    humGain.gain.setTargetAtTime(0, now, 0.15);
  }
  enabled = on;
  return on;
}

function burst(freq: number, q: number, dur: number, level: number, sweepTo?: number) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + Math.min(0.005, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

function tone(from: number, to: number, dur: number, level: number, type: OscillatorType = 'sine') {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sfx = {
  /** Tactile hover click: a tiny filtered tick with a pitched transient. */
  tick: () => { burst(3800, 6, 0.035, 0.35); tone(2200, 900, 0.03, 0.05, 'triangle'); },
  /** Pick up / put down a polaroid. */
  paper: () => burst(1600, 0.8, 0.12, 0.25, 700),
  /** Gust across the table. */
  whoosh: () => burst(300, 0.9, 0.7, 0.5, 1800),
  /** Polaroid lands in the well and the projector clicks on. */
  thunk: () => { tone(140, 55, 0.25, 0.4); burst(900, 2, 0.08, 0.3); },
  /** Light sweeping across the polaroid in the well. */
  scan: () => burst(900, 5, 1.4, 0.14, 4200),
  /** Steel ball dropped in the lab. */
  drop: () => tone(520, 380, 0.12, 0.12, 'triangle'),
};
