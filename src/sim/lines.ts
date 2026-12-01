/**
 * Динамическая речь.
 *
 * До этого реплики выбирались из плоских списков: `rng.pick(angry)`. Такой
 * выбор не знает ничего о положении дел, поэтому абонент в третьем часу
 * после двух неудачных ответов говорит то же, что в первую минуту.
 *
 * Здесь работает схема, придуманная для живых диалогов в играх с высокой
 * повторяемостью: у каждой реплики есть набор условий, запрос приносит
 * **контекст** (кто говорит, что сейчас происходит, что уже было), и
 * побеждает самое **специфичное** правило из подошедших. Общая реплика
 * лежит внизу как подстраховка, а под конкретную ситуацию находится
 * конкретная фраза.
 *
 * Три добавки оттуда же, и все три важны:
 *  • правило может **записать факт обратно** — так появляется память, и
 *    следующая реплика знает, что было сказано в прошлый раз;
 *  • у строк есть **остывание**: одна и та же фраза не повторится, пока
 *    не пройдёт несколько запросов, даже если правило снова победило;
 *  • срабатывание **не стопроцентное** там, где это уместно, иначе игрок
 *    привыкает и перестаёт читать.
 */
import type { Rng } from '../engine/rng';

export type FactVal = string | number | boolean;
export type Facts = Record<string, FactVal>;

/** Условие по одному факту. */
export type Test =
  | FactVal
  | FactVal[]
  | { gt?: number; lt?: number; gte?: number; lte?: number; not?: FactVal };

export interface Rule {
  id: string;
  /** о чём спрашиваем: greet, probe, warm, press, thanks, wrong… */
  topic: string;
  /** условия; чем их больше, тем специфичнее правило */
  when?: Record<string, Test>;
  lines: string[];
  /** относительный вес при равной специфичности */
  weight?: number;
  /** сработает не более одного раза за смену */
  once?: boolean;
  /** не повторяется столько запросов подряд */
  cooldown?: number;
  /** что записать в память разговора */
  then?: Facts;
  /** короткий ответ Алёны, если игра хочет показать, что её услышали */
  echo?: string[];
}

function testOne(v: FactVal | undefined, t: Test): boolean {
  if (Array.isArray(t)) return v !== undefined && t.includes(v);
  if (t !== null && typeof t === 'object') {
    if (typeof t.not !== 'undefined') return v !== t.not;
    if (typeof v !== 'number') return false;
    if (typeof t.gt === 'number' && !(v > t.gt)) return false;
    if (typeof t.lt === 'number' && !(v < t.lt)) return false;
    if (typeof t.gte === 'number' && !(v >= t.gte)) return false;
    if (typeof t.lte === 'number' && !(v <= t.lte)) return false;
    return true;
  }
  return v === t;
}

export function matches(rule: Rule, facts: Facts): boolean {
  for (const [k, t] of Object.entries(rule.when ?? {})) if (!testOne(facts[k], t)) return false;
  return true;
}

export function specificity(rule: Rule): number {
  return Object.keys(rule.when ?? {}).length;
}

export interface SpeakResult {
  text: string;
  ruleId: string;
  echo?: string;
}

/**
 * Банк реплик с памятью и остыванием.
 *
 * Один банк живёт столько же, сколько смена: `newNight()` снимает
 * однократные срабатывания, `newTicket()` — память конкретного разговора.
 */
export class LineBank {
  private rules: Rule[] = [];
  private byTopic = new Map<string, Rule[]>();
  /** сколько запросов назад прозвучала конкретная строка */
  private cold = new Map<string, number>();
  private used = new Set<string>();
  /** память разговора: сюда правила пишут свои факты */
  memory: Facts = {};
  private clock = 0;

  constructor(rules: Rule[] = []) {
    this.add(rules);
  }

  add(rules: Rule[]): void {
    for (const r of rules) {
      this.rules.push(r);
      const list = this.byTopic.get(r.topic) ?? [];
      list.push(r);
      this.byTopic.set(r.topic, list);
    }
    // внутри темы держим правила от специфичных к общим
    for (const list of this.byTopic.values()) list.sort((a, b) => specificity(b) - specificity(a));
  }

  newNight(): void {
    this.used.clear();
    this.cold.clear();
    this.memory = {};
    this.clock = 0;
  }

  newTicket(): void {
    this.memory = {};
  }

  topics(): string[] {
    return [...this.byTopic.keys()];
  }

  all(): Rule[] {
    return this.rules;
  }

  /** Подошло бы хоть что-нибудь на такой запрос? */
  has(topic: string): boolean {
    return (this.byTopic.get(topic) ?? []).length > 0;
  }

  /**
   * Достать реплику. `facts` — что сейчас происходит; память разговора
   * подмешивается автоматически и имеет меньший приоритет.
   */
  speak(topic: string, facts: Facts, rng: Rng): SpeakResult | null {
    this.clock++;
    const ctx: Facts = { ...this.memory, ...facts, topic };
    const pool = this.byTopic.get(topic) ?? [];

    let best = -1;
    let winners: Rule[] = [];
    for (const r of pool) {
      if (r.once && this.used.has(r.id)) continue;
      const s = specificity(r);
      if (s < best) break; // список отсортирован — дальше только общее
      if (!matches(r, ctx)) continue;
      if (s > best) {
        best = s;
        winners = [r];
      } else winners.push(r);
    }
    if (!winners.length) return null;

    const bag: Rule[] = [];
    for (const r of winners) for (let i = 0; i < Math.max(1, Math.round(r.weight ?? 1)); i++) bag.push(r);
    const rule = rng.pick(bag);

    // внутри правила выбираем строку, не повторяя недавние
    const fresh = rule.lines.filter((l) => {
      const at = this.cold.get(`${rule.id}|${l}`);
      return at === undefined || this.clock - at > (rule.cooldown ?? 3);
    });
    const text = rng.pick(fresh.length ? fresh : rule.lines);
    this.cold.set(`${rule.id}|${text}`, this.clock);
    if (rule.once) this.used.add(rule.id);
    if (rule.then) Object.assign(this.memory, rule.then);

    return { text, ruleId: rule.id, echo: rule.echo ? rng.pick(rule.echo) : undefined };
  }

  /** Сколько различимых строк умеет выдать банк по теме. */
  countLines(topic?: string): number {
    const list = topic ? (this.byTopic.get(topic) ?? []) : this.rules;
    return list.reduce((n, r) => n + r.lines.length, 0);
  }
}
