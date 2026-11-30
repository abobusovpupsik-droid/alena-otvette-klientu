/**
 * Подход к работе.
 *
 * Самая честная претензия к ветвлению в играх: «статичные ветки» дают один
 * и тот же опыт в каждом прохождении, а чтобы увидеть другую ветку, игрока
 * просят предать собственный способ думать. Поэтому здесь ветка не
 * выбирается в меню — она **выводится из того, как человек реально играл**,
 * а внутри ветки содержимое каждый раз разное.
 *
 * Пять подходов. К концу второй ночи игра называет тот, который сложился,
 * и с этого момента правила у всех пяти разные: другой пульт, другая
 * выгода, другая цена, свои хоррор-сцены, свои финалы.
 *
 * Хоррор здесь — не отдельный аттракцион, а отражение способа работать.
 * Сильнейшая школа жанра строит чудовищ из того, что герой вытесняет:
 * кто прячется за регламентом — теряет авторство своих слов; кто спасает
 * всех — не может никого отпустить; кто торопится — встречает тех, кого
 * сломал.
 */
import { store } from '../engine/state';
import { bus } from '../engine/bus';

export type ApproachId = 'codex' | 'human' | 'fast' | 'quiet' | 'self';

/** Что игра про вас считает. Накапливается молча, игроку не показывается. */
export interface Tally {
  /** открывала Свод во время разговора */
  codexOpens: number;
  /** отвечала словами регламента */
  byBook: number;
  /** тёплые реплики */
  warm: number;
  /** открытые личные детали */
  hooks: number;
  /** ответов с одной-двух проверок */
  snap: number;
  /** неверных диагнозов */
  wrong: number;
  /** передано старшему или отдано боту */
  dodge: number;
  /** ушли, не дождавшись */
  dropped: number;
  /** взятые деньги и сделки мимо кассы */
  cash: number;
  /** нажим на абонента */
  press: number;
  /** всего обращений */
  handled: number;
}

export function emptyTally(): Tally {
  return {
    codexOpens: 0,
    byBook: 0,
    warm: 0,
    hooks: 0,
    snap: 0,
    wrong: 0,
    dodge: 0,
    dropped: 0,
    cash: 0,
    press: 0,
    handled: 0,
  };
}

export interface ApproachRules {
  kpiMul?: number;
  trustMul?: number;
  payMul?: number;
  stressMul?: number;
  /** прибавка к терпению абонента, секунды */
  patience?: number;
  /** Свод сам подсвечивает нужный пункт при первой проверке */
  freeHint?: boolean;
  /** вероятность, что отправленный ответ заменят формулировкой регламента */
  rewrite?: number;
  /** вероятность, что абонент решит вопрос сам, пока вы говорите */
  selfSolve?: number;
  /** вероятность, что благодарный вернётся этой же ночью */
  returns?: number;
  /** каждый неверный диагноз копится в «хвост» */
  tail?: boolean;
  /** вы постепенно исчезаете из системы */
  fade?: boolean;
  /** ревизии приходят чаще */
  audit?: number;
  /** проверки дешевле на долю */
  cheapProbes?: number;
}

export interface Approach {
  id: ApproachId;
  name: string;
  /** как это называет Света, когда замечает */
  named: string;
  /** что это даёт */
  perk: string;
  /** чем за это платят */
  cost: string;
  rules: ApproachRules;
  /** хоррор-сцены, которые бывают только на этом подходе */
  horror: string[];
  /** пункт Свода, который открывается вместе с подходом */
  clause?: string;
  /** флаг для финалов */
  flag: string;
  score(t: Tally): number;
}

const per = (n: number, t: Tally): number => (t.handled ? n / t.handled : 0);

export const APPROACHES: Approach[] = [
  {
    id: 'codex',
    name: 'По Своду',
    named:
      'Я за тобой смотрю. Ты сначала читаешь, потом отвечаешь. Это, кстати, редкость. Таких тут двое было, и оба дослужились.',
    perk: 'Свод сам находит нужный пункт с первой проверки',
    cost: 'иногда твой ответ уходит в формулировке регламента, а не в твоей',
    rules: { freeHint: true, rewrite: 0.22, kpiMul: 1.15, trustMul: 0.85, stressMul: 0.9 },
    horror: ['codex_authorship', 'codex_roster'],
    clause: '34.1',
    flag: 'app.codex',
    score: (t) => per(t.codexOpens, t) * 1.4 + per(t.byBook, t) * 1.1,
  },
  {
    id: 'human',
    name: 'По-человечески',
    named:
      'Ты с ними разговариваешь. Не по скрипту — по-настоящему. Слушай, это хорошо, но ты же понимаешь, что они это запоминают.',
    perk: 'люди дают тебе больше времени, а иногда чинят всё сами',
    cost: 'они возвращаются. И просят именно тебя',
    rules: { trustMul: 1.5, patience: 22, selfSolve: 0.14, returns: 0.3, kpiMul: 0.85, stressMul: 1.1 },
    horror: ['human_queue', 'human_voice'],
    clause: '34.2',
    flag: 'app.human',
    score: (t) => per(t.warm, t) * 1.2 + per(t.hooks, t) * 1.6,
  },
  {
    id: 'fast',
    name: 'На скорость',
    named:
      'У тебя среднее время две минуты. Это… много быстрее нормы. Только знаешь, по скорости у нас никого не помнят. По ошибкам помнят.',
    perk: 'деньги и план растут быстрее, проверки дешевле',
    cost: 'каждый неверный диагноз копится. И однажды приходит',
    rules: { kpiMul: 1.3, payMul: 1.35, cheapProbes: 0.3, tail: true, trustMul: 0.8 },
    horror: ['fast_tail', 'fast_counter'],
    clause: '34.3',
    flag: 'app.fast',
    score: (t) => per(t.snap, t) * 1.5 + per(t.press, t) * 0.5,
  },
  {
    id: 'quiet',
    name: 'Тихо',
    named:
      'Ты почти не отсвечиваешь. Ни жалоб, ни благодарностей. Знаешь, как это называется в отчёте? Никак. Тебя там просто нет.',
    perk: 'напряжение почти не растёт, жалобы проходят мимо',
    cost: 'система перестаёт тебя замечать',
    rules: { stressMul: 0.55, kpiMul: 0.8, payMul: 0.85, fade: true },
    horror: ['quiet_fade', 'quiet_unread'],
    clause: '34.4',
    flag: 'app.quiet',
    score: (t) => per(t.dodge, t) * 1.5 + per(t.dropped, t) * 0.7,
  },
  {
    id: 'self',
    name: 'Себе',
    named:
      'Я не спрашиваю, откуда. Я просто вижу, что у тебя в ведомости одно, а живёшь ты на другое. Это твоё дело. Пока.',
    perk: 'деньги идут мимо ведомости и приходят сразу',
    cost: 'надзор, ревизии и тот, кто считает за тобой',
    rules: { payMul: 1.6, audit: 2, kpiMul: 0.9, stressMul: 1.15 },
    horror: ['self_mirror', 'self_price'],
    clause: '34.5',
    flag: 'app.self',
    score: (t) => per(t.cash, t) * 3,
  },
];

class ApproachTracker {
  tally: Tally = emptyTally();
  /** выбранный подход; null, пока игра не определилась */
  current: Approach | null = null;
  /** «хвост»: неверные диагнозы, которые копятся на подходе «На скорость» */
  tail: { name: string; topic: string }[] = [];
  /** насколько вы растворились (подход «Тихо») */
  faded = 0;

  reset(): void {
    this.tally = emptyTally();
    this.current = null;
    this.tail = [];
    this.faded = 0;
  }

  bump(k: keyof Tally, n = 1): void {
    this.tally[k] += n;
  }

  noteWrong(name: string, topic: string): void {
    this.tally.wrong++;
    if (this.current?.rules.tail) {
      this.tail.push({ name, topic });
      if (this.tail.length > 24) this.tail.shift();
    }
  }

  /**
   * Подвести итог ночи. Со второй ночи подход закрепляется и больше не
   * меняется — иначе ветка перестаёт быть веткой.
   */
  settle(night: number): Approach | null {
    if (this.current || night < 2 || this.tally.handled < 5) return null;
    let best: Approach | null = null;
    let bestScore = 0.16; // ниже порога — человек ещё не выбрал, как работать
    for (const a of APPROACHES) {
      const s = a.score(this.tally);
      if (s > bestScore) {
        bestScore = s;
        best = a;
      }
    }
    if (!best) return null;
    this.current = best;
    store.flag(best.flag);
    bus.emit('approach:set', best.id);
    return best;
  }

  is(id: ApproachId): boolean {
    return this.current?.id === id;
  }

  rules(): ApproachRules {
    return this.current?.rules ?? {};
  }

  /** Множитель к шкале с учётом подхода. */
  mul(k: 'kpiMul' | 'trustMul' | 'payMul' | 'stressMul'): number {
    return this.rules()[k] ?? 1;
  }

  /** Строка для разбора смены — без ярлыков, так, как это назвала бы Света. */
  label(): string | null {
    return this.current ? this.current.name : null;
  }

  /** Сцены, доступные только на этом подходе. */
  horrorPool(): string[] {
    return this.current?.horror ?? [];
  }
}

export const approach = new ApproachTracker();

export function approachById(id: string): Approach | undefined {
  return APPROACHES.find((a) => a.id === id);
}
