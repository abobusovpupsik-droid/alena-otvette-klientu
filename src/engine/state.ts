import { bus, EV } from './bus';
import { Rng, randomSeed } from './rng';
import { clampScale, initialScales } from '../narrative/scales';
import type {
  AxisPatch,
  ClientOutcome,
  Condition,
  Difficulty,
  Effects,
  EndingAxes,
  RunRecord,
  ScaleId,
  Scales,
} from '../narrative/types';

export interface Settings {
  difficulty: Difficulty;
  sound: boolean;
  music: boolean;
  reduceScares: boolean;
  photosensitive: boolean;
  profanity: boolean;
  fontScale: number;
  fastText: boolean;
  /** эффект ЭЛТ: развёртка, блик, зерно */
  crt: boolean;
}

export function defaultSettings(): Settings {
  return {
    difficulty: 'normal',
    sound: true,
    music: true,
    reduceScares: false,
    photosensitive: false,
    profanity: true,
    fontScale: 1,
    fastText: false,
    crt: true,
  };
}

export interface WhyEntry {
  at: number;
  shift: number;
  choiceText: string;
  why: string;
  deltas: { id: ScaleId; d: number }[];
  flags: string[];
  weight: 'minor' | 'medium' | 'major';
}

export interface ShiftStat {
  shift: number;
  handled: number;
  resolved: number;
  escalated: number;
  abandoned: number;
  complaints: number;
  thanks: number;
  ahtSeconds: number;
  earned: number;
  fined: number;
}

export function emptyShiftStat(shift: number): ShiftStat {
  return {
    shift,
    handled: 0,
    resolved: 0,
    escalated: 0,
    abandoned: 0,
    complaints: 0,
    thanks: 0,
    ahtSeconds: 0,
    earned: 0,
    fined: 0,
  };
}

export interface GameState {
  seed: number;
  rng: Rng;
  difficulty: Difficulty;
  shift: number;
  /** внутриигровое время смены в минутах от 23:00 */
  clockMin: number;
  scales: Scales;
  flags: Set<string>;
  axes: EndingAxes;
  /** id клиентов, прошедших через смену, и их исход */
  outcomes: Record<string, ClientOutcome>;
  /** сколько раз клиент возвращался */
  returns: Record<string, number>;
  why: WhyEntry[];
  stats: ShiftStat[];
  rulesRead: Set<string>;
  /** эхо: прошлые прохождения */
  runs: RunRecord[];
  ngPlus: number;
  /** текущий открытый чат */
  activeChat: string;
  /** счётчик «странных» событий, чтобы не спамить хоррором */
  horrorBudget: number;
  startedAt: number;
  endingId?: string;
}

export function initialAxes(): EndingAxes {
  return {
    freedom: 'stuck',
    status: 'operator',
    swallow: 'ignored',
    kirill: 'notfound',
    weird: 'human',
    body: 'alive',
  };
}

export function newGameState(seed = randomSeed(), difficulty: Difficulty = 'normal'): GameState {
  const scales = initialScales();
  if (difficulty === 'cozy') {
    scales.money += 4200;
    scales.kpi += 6;
  } else if (difficulty === 'hardcore') {
    scales.money -= 5600;
    scales.kpi -= 8;
    scales.stress += 10;
  }
  return {
    seed,
    rng: new Rng(seed),
    difficulty,
    shift: 1,
    clockMin: 0,
    scales,
    flags: new Set(),
    axes: initialAxes(),
    outcomes: {},
    returns: {},
    why: [],
    stats: [emptyShiftStat(1)],
    rulesRead: new Set(),
    runs: [],
    ngPlus: 0,
    activeChat: 'list',
    horrorBudget: 0,
    startedAt: Date.now(),
  };
}

// ────────────────────────────────────────────── глобальный контейнер

class Store {
  s: GameState = newGameState();
  settings: Settings = defaultSettings();
  /**
   * Множители прироста шкал. Сюда подключаются привычки и ночные события,
   * чтобы state не знал о них напрямую и не возникало круговых зависимостей.
   */
  scaleMods: Partial<Record<ScaleId, () => number>> = {};

  reset(seed?: number, difficulty?: Difficulty, carry?: { runs: RunRecord[]; ngPlus: number }) {
    const prevRuns = carry?.runs ?? this.s.runs;
    const ng = carry?.ngPlus ?? this.s.ngPlus;
    this.s = newGameState(seed, difficulty ?? this.settings.difficulty);
    this.s.runs = prevRuns;
    this.s.ngPlus = ng;
    bus.emit(EV.stateChanged);
  }

  // ─────────── шкалы

  get(id: ScaleId): number {
    return this.s.scales[id];
  }

  add(id: ScaleId, d: number): number {
    const before = this.s.scales[id];
    const after = clampScale(id, before + d);
    this.s.scales[id] = after;
    this.markThresholds(id, after);
    if (after !== before) bus.emit(EV.scaleChanged, { id, before, after, d: after - before });
    return after - before;
  }

  /**
   * Пороги, после которых в Своде проступают пункты. Живут здесь, а не в
   * слое отрисовки: открытие документа не должно зависеть от того,
   * обновился ли экран.
   */
  private markThresholds(id: ScaleId, v: number): void {
    if (id === 'weird' && v >= 50) this.flag('weird50');
  }

  set(id: ScaleId, v: number) {
    const before = this.s.scales[id];
    const after = clampScale(id, v);
    this.s.scales[id] = after;
    this.markThresholds(id, after);
    if (after !== before) bus.emit(EV.scaleChanged, { id, before, after, d: after - before });
  }

  // ─────────── флаги

  has(f: string): boolean {
    return this.s.flags.has(f);
  }

  flag(f: string) {
    if (!this.s.flags.has(f)) {
      this.s.flags.add(f);
      bus.emit(EV.flagSet, f);
    }
  }

  unflag(f: string) {
    this.s.flags.delete(f);
  }

  countFlags(prefix: string): number {
    let n = 0;
    for (const f of this.s.flags) if (f.startsWith(prefix)) n++;
    return n;
  }

  // ─────────── оси

  axis(p: AxisPatch) {
    Object.assign(this.s.axes, p);
  }

  // ─────────── применение эффектов

  apply(e: Effects | undefined, label = '', why = ''): WhyEntry | null {
    if (!e) return null;
    const deltas: { id: ScaleId; d: number }[] = [];
    if (e.scales) {
      for (const k of Object.keys(e.scales) as ScaleId[]) {
        const raw = e.scales[k]!;
        const d = this.scaled(k, raw);
        const applied = this.add(k, d);
        if (applied !== 0) deltas.push({ id: k, d: applied });
      }
    }
    const added: string[] = [];
    if (e.flags) for (const f of e.flags) { if (!this.has(f)) added.push(f); this.flag(f); }
    if (e.unflags) for (const f of e.unflags) this.unflag(f);
    if (e.axes) this.axis(e.axes);
    if (e.aht) this.curStat().ahtSeconds += e.aht;

    const weight = this.weighOf(deltas, added);
    const entry: WhyEntry = {
      at: Date.now(),
      shift: this.s.shift,
      choiceText: label,
      why,
      deltas,
      flags: added,
      weight,
    };
    if (label || why) {
      this.s.why.push(entry);
      if (this.s.why.length > 400) this.s.why.shift();
    }
    bus.emit(EV.stateChanged);
    return entry;
  }

  /** Сложность масштабирует наказания, но не награды — как в жизни. */
  private scaled(id: ScaleId, d: number): number {
    const mod = this.scaleMods[id]?.() ?? 1;
    d *= mod;
    const diff = this.s.difficulty;
    const bad =
      (id === 'stress' || id === 'suspicion' || id === 'weird') ? d > 0 : d < 0;
    if (!bad) return d;
    if (diff === 'cozy') return d * 0.6;
    if (diff === 'hardcore') return d * 1.45;
    return d;
  }

  private weighOf(deltas: { id: ScaleId; d: number }[], flags: string[]): 'minor' | 'medium' | 'major' {
    if (flags.some((f) => f.startsWith('major.'))) return 'major';
    const mag = deltas.reduce((a, b) => a + Math.abs(b.d), 0);
    if (flags.some((f) => f.startsWith('med.')) || mag >= 14) return 'medium';
    return 'minor';
  }

  // ─────────── условия

  test(c: Condition | undefined): boolean {
    if (!c) return true;
    if (c.flags && !c.flags.every((f) => this.has(f))) return false;
    if (c.notFlags && c.notFlags.some((f) => this.has(f))) return false;
    if (c.shiftAtLeast !== undefined && this.s.shift < c.shiftAtLeast) return false;
    if (c.ngPlusAtLeast !== undefined && this.s.ngPlus < c.ngPlusAtLeast) return false;
    if (c.difficulty && !c.difficulty.includes(this.s.difficulty)) return false;
    if (c.minScale) {
      for (const k of Object.keys(c.minScale) as ScaleId[]) {
        if (this.s.scales[k] < c.minScale[k]!) return false;
      }
    }
    if (c.maxScale) {
      for (const k of Object.keys(c.maxScale) as ScaleId[]) {
        if (this.s.scales[k] > c.maxScale[k]!) return false;
      }
    }
    if (c.rulesRead && !c.rulesRead.every((r) => this.s.rulesRead.has(r))) return false;
    if (c.echoEndings && !c.echoEndings.some((e) => this.s.runs.some((r) => r.endingId === e)))
      return false;
    return true;
  }

  // ─────────── статистика смены

  curStat(): ShiftStat {
    let st = this.s.stats.find((x) => x.shift === this.s.shift);
    if (!st) {
      st = emptyShiftStat(this.s.shift);
      this.s.stats.push(st);
    }
    return st;
  }

  totalEarned(): number {
    return this.s.stats.reduce((a, b) => a + b.earned - b.fined, 0);
  }
}

export const store = new Store();
