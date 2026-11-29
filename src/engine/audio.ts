/**
 * Весь звук синтезируется в WebAudio — ни одного стороннего файла (см. §10 REFERENCES).
 *
 * Принцип хоррора отсюда же: тишина дороже визга. Поэтому «страшные» звуки
 * тихие и длинные, а громкий скример ровно один на две смены и глушится настройкой.
 */
import { store } from './state';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let hum: { osc: OscillatorNode[]; gain: GainNode } | null = null;

function ac(): AudioContext | null {
  if (typeof AudioContext === 'undefined' && typeof (globalThis as any).webkitAudioContext === 'undefined')
    return null;
  if (!ctx) {
    const C = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
    ctx = new C();
    master = ctx!.createGain();
    master.gain.value = 0.5;
    master.connect(ctx!.destination);
    musicGain = ctx!.createGain();
    musicGain.gain.value = 0.22;
    musicGain.connect(master);
  }
  return ctx;
}

export function unlockAudio(): void {
  const c = ac();
  if (c && c.state === 'suspended') void c.resume();
}

function on(): boolean {
  return store.settings.sound;
}

interface ToneOpts {
  freq: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  at?: number;
  sweepTo?: number;
  attack?: number;
  release?: number;
  detune?: number;
}

function tone(o: ToneOpts): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.sweepTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.sweepTo), t0 + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  const peak = o.gain ?? 0.2;
  const atk = o.attack ?? 0.006;
  const rel = o.release ?? Math.max(0.03, o.dur * 0.6);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur + rel);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + o.dur + rel + 0.05);
}

function noise(dur: number, gain = 0.15, filter = 1200, at = 0, type: BiquadFilterType = 'lowpass'): void {
  const c = ac();
  if (!c || !master) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bq = c.createBiquadFilter();
  bq.type = type;
  bq.frequency.value = filter;
  const g = c.createGain();
  const t0 = c.currentTime + at;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bq).connect(g).connect(master);
  src.start(t0);
}

// ─────────────────────────────────────── библиотека звуков

export const sfx = {
  /** короткое «дзинь» входящего — две ноты вверх, как у мессенджеров */
  incoming() {
    if (!on()) return;
    tone({ freq: 740, dur: 0.05, type: 'sine', gain: 0.16 });
    tone({ freq: 1108, dur: 0.07, type: 'sine', gain: 0.13, at: 0.055 });
  },
  outgoing() {
    if (!on()) return;
    tone({ freq: 1180, dur: 0.045, type: 'sine', gain: 0.1 });
    tone({ freq: 880, dur: 0.06, type: 'sine', gain: 0.08, at: 0.04 });
  },
  tap() {
    if (!on()) return;
    tone({ freq: 420, dur: 0.02, type: 'triangle', gain: 0.07 });
  },
  typingTick() {
    if (!on()) return;
    tone({ freq: 260 + Math.random() * 90, dur: 0.012, type: 'square', gain: 0.018 });
  },
  reaction() {
    if (!on()) return;
    tone({ freq: 900, dur: 0.04, type: 'sine', gain: 0.1 });
    tone({ freq: 1400, dur: 0.05, type: 'sine', gain: 0.07, at: 0.03 });
  },
  good() {
    if (!on()) return;
    [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.09, type: 'triangle', gain: 0.12, at: i * 0.07 }));
  },
  bad() {
    if (!on()) return;
    tone({ freq: 220, dur: 0.18, type: 'sawtooth', gain: 0.13, sweepTo: 110 });
  },
  complaint() {
    if (!on()) return;
    tone({ freq: 180, dur: 0.3, type: 'square', gain: 0.1, sweepTo: 90 });
    noise(0.22, 0.06, 700);
  },
  money() {
    if (!on()) return;
    [1318, 1760, 2093].forEach((f, i) =>
      tone({ freq: f, dur: 0.06, type: 'sine', gain: 0.1, at: i * 0.05 }),
    );
  },
  /** мемный джингл — нарочито дешёвый */
  meme() {
    if (!on()) return;
    const seq = [392, 440, 523, 440, 587];
    seq.forEach((f, i) => tone({ freq: f, dur: 0.07, type: 'square', gain: 0.075, at: i * 0.065 }));
  },
  /** уют: тёплый аккорд */
  cozy() {
    if (!on()) return;
    [261.6, 329.6, 392, 523.3].forEach((f, i) =>
      tone({ freq: f, dur: 0.9, type: 'sine', gain: 0.055, at: i * 0.045, release: 0.8 }),
    );
  },
  purr() {
    if (!on()) return;
    const c = ac();
    if (!c || !master) return;
    for (let i = 0; i < 14; i++) noise(0.045, 0.028, 220, i * 0.055);
  },
  /** боссфайт: удар по сердцу */
  hit() {
    if (!on()) return;
    tone({ freq: 160, dur: 0.1, type: 'square', gain: 0.17, sweepTo: 70 });
    noise(0.08, 0.1, 900);
  },
  heal() {
    if (!on()) return;
    tone({ freq: 660, dur: 0.1, type: 'sine', gain: 0.1 });
    tone({ freq: 990, dur: 0.14, type: 'sine', gain: 0.08, at: 0.08 });
  },
  bossTurn() {
    if (!on()) return;
    tone({ freq: 110, dur: 0.22, type: 'sawtooth', gain: 0.1 });
  },
  spare() {
    if (!on()) return;
    [523, 622, 784, 1046].forEach((f, i) =>
      tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.1, at: i * 0.1, release: 0.3 }),
    );
  },
  shatter() {
    if (!on()) return;
    noise(0.5, 0.18, 4200, 0, 'highpass');
    tone({ freq: 90, dur: 0.45, type: 'sawtooth', gain: 0.14, sweepTo: 40 });
  },
  /** хоррор: длинный тихий дрон */
  dread(sec = 3) {
    if (!on()) return;
    tone({ freq: 55, dur: sec, type: 'sine', gain: 0.07, release: 1.2 });
    tone({ freq: 56.7, dur: sec, type: 'sine', gain: 0.055, release: 1.2 });
  },
  doorbell() {
    if (!on()) return;
    tone({ freq: 659, dur: 0.35, type: 'sine', gain: 0.14, release: 0.5 });
    tone({ freq: 523, dur: 0.6, type: 'sine', gain: 0.13, at: 0.36, release: 0.9 });
  },
  glitch() {
    if (!on()) return;
    for (let i = 0; i < 6; i++)
      tone({
        freq: 200 + Math.random() * 2400,
        dur: 0.02,
        type: 'square',
        gain: 0.06,
        at: i * 0.028,
      });
    noise(0.12, 0.05, 3000, 0, 'highpass');
  },
  /** скример — громкий, но ограниченный настройками */
  scream() {
    if (!on() || store.settings.reduceScares) {
      // «мягкий» вариант: резкий вдох вместо визга
      noise(0.35, 0.09, 1600, 0, 'bandpass');
      tone({ freq: 300, dur: 0.3, type: 'sine', gain: 0.08, sweepTo: 120 });
      return;
    }
    noise(0.7, 0.4, 5200, 0, 'highpass');
    tone({ freq: 1800, dur: 0.55, type: 'sawtooth', gain: 0.3, sweepTo: 200 });
    tone({ freq: 90, dur: 0.8, type: 'square', gain: 0.25, sweepTo: 35 });
  },
  heartbeat() {
    if (!on()) return;
    tone({ freq: 62, dur: 0.11, type: 'sine', gain: 0.2, release: 0.1 });
    tone({ freq: 55, dur: 0.14, type: 'sine', gain: 0.15, at: 0.2, release: 0.14 });
  },
  shiftEnd() {
    if (!on()) return;
    [392, 523, 659, 784, 1046].forEach((f, i) =>
      tone({ freq: f, dur: 0.13, type: 'triangle', gain: 0.1, at: i * 0.1 }),
    );
  },
  ending() {
    if (!on()) return;
    [174.6, 261.6, 349.2].forEach((f, i) =>
      tone({ freq: f, dur: 1.6, type: 'sine', gain: 0.07, at: i * 0.18, release: 1.4 }),
    );
  },
};

// ─────────────────────────────────────── фон (гудение ночного офиса)

export function startHum(): void {
  const c = ac();
  if (!c || !musicGain || hum || !store.settings.music) return;
  const g = c.createGain();
  g.gain.value = 0.0;
  g.gain.linearRampToValueAtTime(0.09, c.currentTime + 4);
  const oscs: OscillatorNode[] = [];
  for (const f of [49.5, 50, 100.3, 150]) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const og = c.createGain();
    og.gain.value = f > 100 ? 0.12 : 0.4;
    o.connect(og).connect(g);
    o.start();
    oscs.push(o);
  }
  g.connect(musicGain);
  hum = { osc: oscs, gain: g };
}

export function stopHum(): void {
  const c = ac();
  if (!hum || !c) return;
  hum.gain.gain.linearRampToValueAtTime(0.0001, c.currentTime + 1);
  const h = hum;
  hum = null;
  setTimeout(() => h.osc.forEach((o) => { try { o.stop(); } catch { /* */ } }), 1200);
}

/** Повышаем «тревожность» фона вместе со шкалой weird. */
export function setDread(level01: number): void {
  const c = ac();
  if (!hum || !c) return;
  const v = 0.07 + level01 * 0.11;
  hum.gain.gain.linearRampToValueAtTime(v, c.currentTime + 2);
  hum.osc.forEach((o, i) => {
    o.detune.linearRampToValueAtTime(level01 * (i % 2 ? 28 : -34), c.currentTime + 2);
  });
}
