/**
 * Звук. Всё синтезируется в WebAudio — ни одного стороннего файла.
 *
 * Три слоя:
 *  1. Рабочее место: механическая клавиатура, щелчки мыши, гудение ЭЛТ,
 *     лампа дневного света, модемный писк, системные окна Windows-98-ного вида.
 *  2. Саундтрек: синтвейв-петля в духе Hotline Miami — бас-арпеджио,
 *     ударные из шума, свип-лид. Темп и фильтр реагируют на состояние смены.
 *  3. Сюжет: хоррор-дроны, скримеры, уютные аккорды, боссфайт.
 */
import { store } from './state';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let hum: { osc: OscillatorNode[]; gain: GainNode } | null = null;

function ac(): AudioContext | null {
  const C = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
  if (!C) return null;
  if (!ctx) {
    ctx = new C() as AudioContext;
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.3;
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(master);
  }
  return ctx;
}

export function unlockAudio(): void {
  const c = ac();
  if (c && c.state === 'suspended') void c.resume();
}

const on = () => store.settings.sound;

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
  bus?: GainNode | null;
  pan?: number;
}

function tone(o: ToneOpts): void {
  const c = ac();
  if (!c) return;
  const dest = o.bus ?? sfxBus!;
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
  let node: AudioNode = g;
  if (o.pan !== undefined && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = o.pan;
    g.connect(p);
    node = p;
  }
  osc.connect(g);
  node.connect(dest);
  osc.start(t0);
  osc.stop(t0 + o.dur + rel + 0.05);
}

function noise(
  dur: number,
  gain = 0.15,
  filter = 1200,
  at = 0,
  type: BiquadFilterType = 'lowpass',
  q = 1,
  pan = 0,
): void {
  const c = ac();
  if (!c) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bq = c.createBiquadFilter();
  bq.type = type;
  bq.frequency.value = filter;
  bq.Q.value = q;
  const g = c.createGain();
  const t0 = c.currentTime + at;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node: AudioNode = g;
  if (c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    node = p;
  }
  src.connect(bq).connect(g);
  node.connect(sfxBus!);
  src.start(t0);
}

// ═══════════════════════════════════ 1. рабочее место

/** Один удар по механической клавише: щелчок свитча + стук дна + призвук корпуса. */
export function keyClick(variant = Math.random()): void {
  if (!on()) return;
  const pan = (variant - 0.5) * 0.5;
  // щелчок свитча
  noise(0.012, 0.09 + variant * 0.05, 3400 + variant * 2600, 0, 'highpass', 1, pan);
  // стук дна о пластину
  noise(0.045, 0.055, 520 + variant * 260, 0.004, 'bandpass', 2.2, pan);
  // резонанс корпуса
  tone({
    freq: 128 + variant * 70,
    dur: 0.028,
    type: 'triangle',
    gain: 0.035,
    at: 0.003,
    release: 0.04,
    pan,
  });
}

/** Пробел — глубже и тише. */
export function keySpace(): void {
  if (!on()) return;
  noise(0.016, 0.075, 1900, 0, 'highpass', 1, 0);
  noise(0.06, 0.06, 300, 0.005, 'bandpass', 1.6, 0);
  tone({ freq: 96, dur: 0.04, type: 'triangle', gain: 0.045, release: 0.06 });
}

/** Enter — тяжёлый, с металлическим стабилизатором. */
export function keyEnter(): void {
  if (!on()) return;
  noise(0.02, 0.12, 2600, 0, 'highpass', 1, 0.12);
  noise(0.09, 0.08, 420, 0.006, 'bandpass', 1.4, 0.12);
  tone({ freq: 150, dur: 0.05, type: 'square', gain: 0.05, sweepTo: 90, release: 0.08 });
  tone({ freq: 2800, dur: 0.02, type: 'sine', gain: 0.02, at: 0.01 });
}

export function backspaceKey(): void {
  if (!on()) return;
  noise(0.014, 0.07, 2200, 0, 'highpass', 1, -0.2);
  tone({ freq: 190, dur: 0.03, type: 'triangle', gain: 0.03, sweepTo: 120 });
}

export const sfx = {
  /** мышь: щелчок вниз/вверх */
  click() {
    if (!on()) return;
    noise(0.008, 0.07, 4200, 0, 'highpass');
    noise(0.012, 0.045, 2600, 0.035, 'highpass');
  },
  hover() {
    if (!on()) return;
    tone({ freq: 2100, dur: 0.012, type: 'sine', gain: 0.018 });
  },
  /** синоним click — используется боссфайтом */
  tap() {
    if (!on()) return;
    noise(0.008, 0.06, 4000, 0, 'highpass');
  },
  /** отказ, неверный ход */
  bad() {
    if (!on()) return;
    tone({ freq: 220, dur: 0.16, type: 'sawtooth', gain: 0.1, sweepTo: 110 });
  },

  /** входящее обращение — короткий корпоративный «бип-бип» */
  incoming() {
    if (!on()) return;
    tone({ freq: 988, dur: 0.055, type: 'square', gain: 0.07 });
    tone({ freq: 1319, dur: 0.07, type: 'square', gain: 0.06, at: 0.07 });
  },
  /** новое обращение встало в очередь */
  queued() {
    if (!on()) return;
    tone({ freq: 660, dur: 0.04, type: 'triangle', gain: 0.055 });
    tone({ freq: 880, dur: 0.05, type: 'triangle', gain: 0.04, at: 0.045 });
  },
  sent() {
    if (!on()) return;
    tone({ freq: 1480, dur: 0.03, type: 'sine', gain: 0.05 });
    tone({ freq: 1976, dur: 0.04, type: 'sine', gain: 0.03, at: 0.025 });
  },
  typingTick() {
    if (!on()) return;
    noise(0.008, 0.02, 3000, 0, 'highpass');
  },

  /** системное окно открылось / закрылось (олдскульный Windows) */
  windowOpen() {
    if (!on()) return;
    tone({ freq: 440, dur: 0.05, type: 'square', gain: 0.05 });
    tone({ freq: 660, dur: 0.05, type: 'square', gain: 0.04, at: 0.05 });
    tone({ freq: 880, dur: 0.07, type: 'square', gain: 0.035, at: 0.1 });
  },
  windowClose() {
    if (!on()) return;
    tone({ freq: 740, dur: 0.04, type: 'square', gain: 0.045 });
    tone({ freq: 440, dur: 0.06, type: 'square', gain: 0.035, at: 0.04 });
  },
  /** критическая ошибка Windows — тот самый «дзынь» */
  sysError() {
    if (!on()) return;
    tone({ freq: 622, dur: 0.12, type: 'square', gain: 0.07 });
    tone({ freq: 466, dur: 0.22, type: 'square', gain: 0.06, at: 0.13 });
  },
  /** баннер «ВЫ ПОБЕДИЛИ» из древнего интернета */
  bannerJingle() {
    if (!on()) return;
    [784, 988, 1175, 1568].forEach((f, i) =>
      tone({ freq: f, dur: 0.075, type: 'square', gain: 0.05, at: i * 0.075 }),
    );
  },
  /** модем / факс — для «сюрпризов» */
  modem() {
    if (!on()) return;
    tone({ freq: 1200, dur: 0.22, type: 'sine', gain: 0.055 });
    tone({ freq: 2400, dur: 0.18, type: 'sine', gain: 0.045, at: 0.24 });
    noise(0.7, 0.05, 2800, 0.44, 'bandpass', 0.6);
    tone({ freq: 1800, dur: 0.4, type: 'sawtooth', gain: 0.03, at: 0.5, sweepTo: 900 });
  },
  /** служебный телефон на столе */
  deskPhone() {
    if (!on()) return;
    for (let i = 0; i < 2; i++) {
      tone({ freq: 440, dur: 0.38, type: 'sine', gain: 0.09, at: i * 0.9 });
      tone({ freq: 480, dur: 0.38, type: 'sine', gain: 0.09, at: i * 0.9, detune: 6 });
    }
  },
  /** моргнула лампа */
  lampFlicker() {
    if (!on()) return;
    noise(0.06, 0.05, 6000, 0, 'highpass');
    tone({ freq: 100, dur: 0.1, type: 'sawtooth', gain: 0.03 });
  },

  // ─── результаты
  resolved() {
    if (!on()) return;
    [659, 880, 1109].forEach((f, i) => tone({ freq: f, dur: 0.08, type: 'triangle', gain: 0.07, at: i * 0.06 }));
  },
  money() {
    if (!on()) return;
    [1318, 1760, 2093].forEach((f, i) => tone({ freq: f, dur: 0.055, type: 'sine', gain: 0.07, at: i * 0.045 }));
  },
  complaint() {
    if (!on()) return;
    tone({ freq: 200, dur: 0.28, type: 'square', gain: 0.08, sweepTo: 92 });
    noise(0.22, 0.05, 700);
  },
  churn() {
    if (!on()) return;
    tone({ freq: 330, dur: 0.1, type: 'triangle', gain: 0.06, sweepTo: 180 });
    noise(0.14, 0.035, 900);
  },

  // ─── уют
  cozy() {
    if (!on()) return;
    [261.6, 329.6, 392, 523.3].forEach((f, i) =>
      tone({ freq: f, dur: 0.9, type: 'sine', gain: 0.04, at: i * 0.05, release: 0.9 }),
    );
  },
  purr() {
    if (!on()) return;
    for (let i = 0; i < 18; i++) noise(0.05, 0.022, 200, i * 0.055, 'lowpass', 1, 0.1);
  },
  sip() {
    if (!on()) return;
    noise(0.22, 0.03, 900, 0, 'bandpass', 2.5);
  },

  // ─── боссфайт
  hit() {
    if (!on()) return;
    tone({ freq: 170, dur: 0.09, type: 'square', gain: 0.14, sweepTo: 70 });
    noise(0.08, 0.09, 1000);
  },
  heal() {
    if (!on()) return;
    tone({ freq: 660, dur: 0.09, type: 'sine', gain: 0.08 });
    tone({ freq: 990, dur: 0.12, type: 'sine', gain: 0.06, at: 0.07 });
  },
  bossTurn() {
    if (!on()) return;
    tone({ freq: 110, dur: 0.2, type: 'sawtooth', gain: 0.08 });
    noise(0.3, 0.03, 300);
  },
  spare() {
    if (!on()) return;
    [523, 622, 784, 1046].forEach((f, i) =>
      tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.08, at: i * 0.1, release: 0.3 }),
    );
  },
  shatter() {
    if (!on()) return;
    noise(0.5, 0.15, 4200, 0, 'highpass');
    tone({ freq: 90, dur: 0.45, type: 'sawtooth', gain: 0.11, sweepTo: 40 });
  },

  // ─── хоррор
  dread(sec = 3) {
    if (!on()) return;
    tone({ freq: 55, dur: sec, type: 'sine', gain: 0.055, release: 1.2 });
    tone({ freq: 56.7, dur: sec, type: 'sine', gain: 0.045, release: 1.2 });
  },
  doorbell() {
    if (!on()) return;
    tone({ freq: 659, dur: 0.35, type: 'sine', gain: 0.11, release: 0.5 });
    tone({ freq: 523, dur: 0.6, type: 'sine', gain: 0.1, at: 0.36, release: 0.9 });
  },
  glitch() {
    if (!on()) return;
    for (let i = 0; i < 7; i++)
      tone({ freq: 200 + Math.random() * 2800, dur: 0.018, type: 'square', gain: 0.045, at: i * 0.026 });
    noise(0.12, 0.04, 3200, 0, 'highpass');
  },
  scream() {
    if (!on()) return;
    if (store.settings.reduceScares) {
      noise(0.35, 0.07, 1600, 0, 'bandpass');
      tone({ freq: 300, dur: 0.3, type: 'sine', gain: 0.06, sweepTo: 120 });
      return;
    }
    noise(0.7, 0.32, 5200, 0, 'highpass');
    tone({ freq: 1800, dur: 0.55, type: 'sawtooth', gain: 0.24, sweepTo: 200 });
    tone({ freq: 90, dur: 0.8, type: 'square', gain: 0.2, sweepTo: 35 });
  },
  heartbeat() {
    if (!on()) return;
    tone({ freq: 62, dur: 0.1, type: 'sine', gain: 0.16, release: 0.1 });
    tone({ freq: 55, dur: 0.13, type: 'sine', gain: 0.12, at: 0.2, release: 0.14 });
  },

  // ─── структура
  shiftEnd() {
    if (!on()) return;
    [392, 523, 659, 784, 1046].forEach((f, i) =>
      tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.07, at: i * 0.09 }),
    );
  },
  ending() {
    if (!on()) return;
    [174.6, 261.6, 349.2].forEach((f, i) =>
      tone({ freq: f, dur: 1.6, type: 'sine', gain: 0.055, at: i * 0.18, release: 1.4 }),
    );
  },
  /** вспышка палитры в духе Hotline Miami */
  stinger() {
    if (!on()) return;
    tone({ freq: 880, dur: 0.07, type: 'sawtooth', gain: 0.07, sweepTo: 220 });
    noise(0.18, 0.05, 2600, 0, 'bandpass', 0.8);
  },
};

// ═══════════════════════════════════ 2. саундтрек

interface Track {
  stop: () => void;
}
let track: Track | null = null;
let trackTimer: number | null = null;

/**
 * Синтвейв-петля: басовое арпеджио по минорной гамме, шумовой бит,
 * ленивый лид сверху. Темп растёт со стрессом, фильтр закрывается
 * со странностью — музыка «портится» вместе с ночью.
 */
export function startTrack(): void {
  const c = ac();
  if (!c || track || !store.settings.music) return;

  const bus = c.createGain();
  bus.gain.value = 0;
  bus.gain.linearRampToValueAtTime(1, c.currentTime + 3);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  lp.Q.value = 0.8;
  bus.connect(lp).connect(musicBus!);

  // ля-минор: A C D E G
  const SCALE = [110, 130.81, 146.83, 164.81, 196];
  const PATTERN = [0, 2, 4, 2, 1, 3, 4, 3];
  let step = 0;

  const kick = (t: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.2);
  };
  const hat = (t: number, open = false) => {
    const len = open ? 0.12 : 0.035;
    const n = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource();
    s.buffer = n;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7200;
    const g = c.createGain();
    g.gain.value = open ? 0.1 : 0.07;
    s.connect(f).connect(g).connect(bus);
    s.start(t);
  };
  const bass = (t: number, f: number, len: number) => {
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(900, t);
    fl.frequency.exponentialRampToValueAtTime(260, t + len);
    o.type = 'sawtooth';
    o2.type = 'square';
    o.frequency.value = f;
    o2.frequency.value = f / 2;
    o2.detune.value = 7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.19, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(fl);
    o2.connect(fl);
    fl.connect(g).connect(bus);
    o.start(t);
    o2.start(t);
    o.stop(t + len + 0.05);
    o2.stop(t + len + 0.05);
  };
  const lead = (t: number, f: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.055, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    if (p) {
      p.pan.value = Math.random() * 0.8 - 0.4;
      o.connect(g).connect(p).connect(bus);
    } else o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 1.1);
  };

  const schedule = () => {
    if (!ctx) return;
    const stress = store.get('stress') / 100;
    const weird = store.get('weird') / 100;
    const bpm = 96 + stress * 34;
    const beat = 60 / bpm / 2; // восьмая
    const t = ctx.currentTime + 0.06;

    lp.frequency.setTargetAtTime(2500 - weird * 1500, ctx.currentTime, 1.5);

    const idx = step % 8;
    const note = SCALE[PATTERN[idx]];
    bass(t, note, beat * 0.92);
    if (idx % 4 === 0) kick(t);
    if (idx % 2 === 1) hat(t, idx === 7);
    if (idx === 0 && Math.random() < 0.4 + weird * 0.3) lead(t, note * 4);
    if (idx === 6 && Math.random() < 0.25) lead(t, note * 3);
    step++;
    trackTimer = window.setTimeout(schedule, beat * 1000);
  };
  schedule();

  track = {
    stop: () => {
      if (trackTimer !== null) clearTimeout(trackTimer);
      trackTimer = null;
      bus.gain.linearRampToValueAtTime(0.0001, c.currentTime + 1.2);
      setTimeout(() => bus.disconnect(), 1500);
    },
  };
}

export function stopTrack(): void {
  track?.stop();
  track = null;
}

export function setMusicEnabled(v: boolean): void {
  if (v) startTrack();
  else stopTrack();
}

// ═══════════════════════════════════ 3. фон рабочего места

/** Гудение ЭЛТ (15.7 кГц строчная развёртка) + сеть 50 Гц + вентилятор. */
export function startRoomTone(): void {
  const c = ac();
  if (!c || hum) return;
  const g = c.createGain();
  g.gain.value = 0;
  g.gain.linearRampToValueAtTime(0.1, c.currentTime + 4);
  const oscs: OscillatorNode[] = [];
  for (const [f, v] of [
    [49.8, 0.45],
    [100.2, 0.16],
    [150, 0.07],
    [15625, 0.016], // тот самый писк кинескопа
  ] as [number, number][]) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const og = c.createGain();
    og.gain.value = v;
    o.connect(og).connect(g);
    o.start();
    oscs.push(o);
  }
  // вентилятор системника
  const len = Math.floor(c.sampleRate * 2);
  const nb = c.createBuffer(1, len, c.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
  const ns = c.createBufferSource();
  ns.buffer = nb;
  ns.loop = true;
  const nf = c.createBiquadFilter();
  nf.type = 'lowpass';
  nf.frequency.value = 420;
  const ng = c.createGain();
  ng.gain.value = 0.07;
  ns.connect(nf).connect(ng).connect(g);
  ns.start();

  g.connect(master!);
  hum = { osc: oscs, gain: g };
}

export function stopRoomTone(): void {
  const c = ac();
  if (!hum || !c) return;
  hum.gain.gain.linearRampToValueAtTime(0.0001, c.currentTime + 1);
  const h = hum;
  hum = null;
  setTimeout(() => h.osc.forEach((o) => { try { o.stop(); } catch { /* */ } }), 1200);
}

/** Тревожность фона растёт вместе со шкалой «странность». */
export function setDread(level01: number): void {
  const c = ac();
  if (!hum || !c) return;
  hum.gain.gain.linearRampToValueAtTime(0.1 + level01 * 0.1, c.currentTime + 2);
  hum.osc.forEach((o, i) => o.detune.linearRampToValueAtTime(level01 * (i % 2 ? 26 : -32), c.currentTime + 2));
}

/** Громкость мастера для «приглушить всё» во время скримера/финала. */
export function duck(to: number, seconds = 0.4): void {
  const c = ac();
  if (!c || !master) return;
  master.gain.linearRampToValueAtTime(to, c.currentTime + seconds);
}
