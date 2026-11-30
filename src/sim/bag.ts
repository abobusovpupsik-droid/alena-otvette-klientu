/**
 * Мешок без возврата.
 *
 * Обычный rng.pick() даёт «полосы»: один и тот же тип абонента четыре раза
 * подряд, а другой не выпадает за всю ночь. Человек читает это как поломку,
 * а не как случайность. Классическое лекарство — тасовать мешок и доставать
 * без возврата (принцип семи фигур в тетрисе): засуха ограничена сверху,
 * порядок всё ещё непредсказуем.
 *
 * Сверху лежит отвод: ключи, которые «уже были» (в прошлом прогоне или в
 * этой ночи), уходят в конец мешка, а не исчезают совсем — иначе на малых
 * пулах мешок опустеет и выбора не останется вовсе.
 */
import type { Rng } from '../engine/rng';

export interface BagOpts<T> {
  /** ключ для сравнения и отвода */
  key: (item: T) => string;
  /** вес: сколько копий кладём в мешок */
  weight?: (item: T) => number;
  /** мешок пополняется, когда осталось меньше этой доли */
  refillAt?: number;
}

export class Bag<T> {
  private items: T[];
  private rest: T[] = [];
  private readonly key: (item: T) => string;
  private readonly weight: (item: T) => number;
  private readonly refillAt: number;
  /** ключи, которые стараемся не выдавать (мягкий отвод) */
  private avoid = new Set<string>();

  constructor(items: T[], opts: BagOpts<T>) {
    this.items = items.slice();
    this.key = opts.key;
    this.weight = opts.weight ?? (() => 1);
    this.refillAt = opts.refillAt ?? 0;
  }

  /** Мягкий отвод: эти ключи выдаются только если других не осталось. */
  setAvoid(keys: Iterable<string>): this {
    this.avoid = new Set(keys);
    return this;
  }

  addAvoid(key: string): void {
    this.avoid.add(key);
  }

  private refill(rng: Rng, pool: T[]): void {
    const bag: T[] = [];
    for (const it of pool) {
      const w = Math.max(1, Math.round(this.weight(it)));
      for (let i = 0; i < w; i++) bag.push(it);
    }
    this.rest = rng.shuffle(bag);
  }

  /**
   * Достать элемент. `filter` сужает пул под конкретный случай
   * (например «только неисправности этой группы»).
   */
  take(rng: Rng, filter?: (item: T) => boolean): T | null {
    const pool = filter ? this.items.filter(filter) : this.items;
    if (!pool.length) return null;

    const fresh = pool.filter((i) => !this.avoid.has(this.key(i)));
    // если всё отведено — отвод снимается: лучше повтор, чем пустая очередь
    const usable = fresh.length ? fresh : pool;
    const allowed = new Set(usable.map((i) => this.key(i)));

    const threshold = Math.floor(this.rest.length * this.refillAt);
    let guard = 0;
    while (guard++ < 4) {
      const idx = this.rest.findIndex((i) => allowed.has(this.key(i)));
      if (idx >= 0 && this.rest.length > threshold) {
        const [out] = this.rest.splice(idx, 1);
        // внутри одного мешка повтор невозможен: все копии уходят
        this.rest = this.rest.filter((i) => this.key(i) !== this.key(out));
        return out;
      }
      this.refill(rng, usable);
    }
    return usable[rng.int(0, usable.length - 1)];
  }

  /** Сколько разных ключей ещё лежит в текущем мешке. */
  left(): number {
    return new Set(this.rest.map((i) => this.key(i))).size;
  }
}

/**
 * Разовая выборка n различных элементов с отводом.
 * Для случаев, где мешок хранить негде (происшествия, привычки).
 */
export function pickDistinct<T>(
  rng: Rng,
  pool: T[],
  n: number,
  key: (t: T) => string,
  avoid: Set<string>,
  weight?: (t: T) => number,
): T[] {
  const out: T[] = [];
  const used = new Set<string>();
  const tiers = [pool.filter((p) => !avoid.has(key(p))), pool];
  for (const tier of tiers) {
    const bag: T[] = [];
    for (const it of tier) {
      const w = Math.max(1, Math.round(weight ? weight(it) : 1));
      for (let i = 0; i < w; i++) bag.push(it);
    }
    for (const it of rng.shuffle(bag)) {
      if (out.length >= n) return out;
      const k = key(it);
      if (used.has(k)) continue;
      used.add(k);
      out.push(it);
    }
    if (out.length >= n) return out;
  }
  return out;
}
