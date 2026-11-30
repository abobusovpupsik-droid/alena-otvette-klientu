/**
 * Состав смены: память о том, кто уже был.
 *
 * Жалоба на любой игре с процедурной генерацией всегда одна и та же —
 * «вторая попытка выглядит как первая». Лечится не количеством контента,
 * а памятью: игра обязана помнить предыдущий прогон и не выдавать его
 * заново. Поэтому здесь ведётся список всего, что выпало: люди, их
 * характеры, неисправности, происшествия, привычки, особые звонки.
 *
 * Правило жёсткое для прошлого прогона (ничего из него не повторяется,
 * пока есть альтернативы) и мягкое для позапрошлого (выпадает реже).
 * Абсолютного запрета нет: когда пул исчерпан, лучше повтор, чем пустая
 * ночь, — но до этого на нынешних объёмах дойти практически невозможно.
 */

export type RosterKind =
  | 'persona' // характер целиком (голос/нрав/ставка/уровень)
  | 'name' // как человек подписан
  | 'problem' // неисправность
  | 'event' // ночное происшествие
  | 'habit' // предложенная привычка
  | 'special' // особый звонок
  | 'regular' // постоянный клиент
  | 'window' // всплывашка
  | 'mini'; // микроигра

const KINDS: RosterKind[] = [
  'persona',
  'name',
  'problem',
  'event',
  'habit',
  'special',
  'regular',
  'window',
  'mini',
];

export type RunCast = Partial<Record<RosterKind, string[]>> & {
  seed?: number;
  ts?: number;
  nights?: number;
};

interface RosterData {
  /** прошлый прогон — жёсткий отвод */
  last: RunCast | null;
  /** позапрошлый — мягкий */
  prev: RunCast | null;
  /** сколько прогонов всего */
  runs: number;
}

const KEY = 'alena.roster.v1';
const CAP = 160;

class Roster {
  private data: RosterData = { last: null, prev: null, runs: 0 };
  private cur: RunCast = {};
  private started = false;

  load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as RosterData;
        this.data = { last: d.last ?? null, prev: d.prev ?? null, runs: d.runs ?? 0 };
      }
    } catch {
      this.data = { last: null, prev: null, runs: 0 };
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* приват-режим — просто живём без памяти */
    }
  }

  /** Новый прогон: прошлый состав уходит в отвод, начинаем собирать свой. */
  beginRun(seed: number): void {
    this.cur = { seed, ts: Date.now(), nights: 0 };
    this.started = true;
  }

  /** Записать, что это уже выпадало. */
  mark(kind: RosterKind, id: string): void {
    if (!this.started || !id) return;
    const arr = (this.cur[kind] ??= []);
    if (arr.includes(id)) return;
    arr.push(id);
    if (arr.length > CAP) arr.shift();
  }

  markAll(kind: RosterKind, ids: Iterable<string>): void {
    for (const id of ids) this.mark(kind, id);
  }

  noteNight(n: number): void {
    this.cur.nights = n;
  }

  /** Конец прогона: состав становится отводом для следующего. */
  endRun(): void {
    if (!this.started) return;
    // пустой прогон (вышли на первой минуте) не должен стирать память
    const filled = KINDS.some((k) => (this.cur[k] ?? []).length > 0);
    if (filled) {
      this.data.prev = this.data.last;
      this.data.last = this.cur;
      this.data.runs++;
      this.persist();
    }
    this.started = false;
    this.cur = {};
  }

  /** Жёсткий отвод: всё из прошлого прогона. */
  banned(kind: RosterKind): Set<string> {
    return new Set(this.data.last?.[kind] ?? []);
  }

  /** Мягкий отвод: позапрошлый прогон, вес режется, но выпасть может. */
  cooling(kind: RosterKind): Set<string> {
    return new Set(this.data.prev?.[kind] ?? []);
  }

  /** Множитель веса с учётом обоих отводов. */
  weight(kind: RosterKind, id: string): number {
    if (this.banned(kind).has(id)) return 0.02;
    if (this.cooling(kind).has(id)) return 0.35;
    return 1;
  }

  /** Уже встречалось в этом прогоне? Для вещей, уникальных внутри смены. */
  seenThisRun(kind: RosterKind, id: string): boolean {
    return (this.cur[kind] ?? []).includes(id);
  }

  thisRun(kind: RosterKind): string[] {
    return (this.cur[kind] ?? []).slice();
  }

  runs(): number {
    return this.data.runs;
  }

  /** Строка для экрана запуска: что именно не повторится. */
  summary(): string | null {
    const l = this.data.last;
    if (!l) return null;
    const people = (l.name ?? []).length;
    const faults = (l.problem ?? []).length;
    if (!people) return null;
    return `прошлая смена: ${people} ${plural(people, 'человек', 'человека', 'человек')}, ${faults} ${plural(
      faults,
      'неисправность',
      'неисправности',
      'неисправностей',
    )} — сегодня их не будет`;
  }

  /** Имена прошлого прогона — показываем в картотеке серым. */
  lastNames(): string[] {
    return (this.data.last?.name ?? []).slice();
  }

  wipe(): void {
    this.data = { last: null, prev: null, runs: 0 };
    this.cur = {};
    this.persist();
  }
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const roster = new Roster();
