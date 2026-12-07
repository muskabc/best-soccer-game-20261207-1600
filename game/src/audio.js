// Pocket Strikers — all sound is synthesised live with WebAudio.
// No audio files ship with the game; every effect is an oscillator or
// filtered noise shaped by a small envelope.

let ctx = null;
let crowdGain = null;
let crowdOn = false;

function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // A low bed of crowd noise that fades in and out with the match.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    src.connect(filter).connect(crowdGain).connect(ctx.destination);
    src.start();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  const ac = audioCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur + 0.02);
}

function noiseBurst(dur, vol, freq) {
  const ac = audioCtx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

export const sfx = {
  unlock() { audioCtx(); },
  click() { tone(660, 0.07, 'triangle', 0.12); },
  kick(power) {
    // power 0..1: harder kicks thump lower and louder.
    tone(150 + 60 * (1 - power), 0.09, 'sine', 0.25 + 0.35 * power, 60);
    noiseBurst(0.05, 0.10 + 0.15 * power, 900);
  },
  pass() { tone(420, 0.06, 'triangle', 0.10, 300); },
  whistle(times) {
    for (let i = 0; i < times; i++) {
      setTimeout(() => tone(2350, 0.22, 'square', 0.07), i * 300);
    }
  },
  goalCheer() {
    noiseBurst(1.4, 0.5, 700);
    tone(523, 0.5, 'triangle', 0.10, 784);
    tone(659, 0.5, 'triangle', 0.10, 988);
    setTimeout(() => { tone(784, 0.7, 'triangle', 0.12); }, 180);
  },
  post() { tone(190, 0.18, 'square', 0.16, 90); },
  crowd(on) {
    const ac = audioCtx();
    if (!ac || !crowdGain) return;
    crowdOn = on;
    crowdGain.gain.linearRampToValueAtTime(on ? 0.035 : 0.0, ac.currentTime + 0.8);
  },
};

export function crowdIsOn() { return crowdOn; }
