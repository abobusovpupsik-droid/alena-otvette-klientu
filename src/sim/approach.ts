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

export type ApproachId = 'codex' | 'human' | 'fast' | 'quiet' | 'self' | 'flex';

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
  /** первая проверка в каждом обращении бесплатна */
  firstFree?: boolean;
  /** система не может вас отнести ни к одной категории */
  noProfile?: boolean;
}

/**
 * Вторая ступень.
 *
 * Запертый навсегда выбор наказывает за неосведомлённость: игрок не знал,
 * во что ввязывается, а переиграть нельзя. Лечится двумя способами сразу —
 * подход можно **углубить**, если вы продолжаете в том же духе, и можно
 * **сменить** через переаттестацию, но за деньги и показатели.
 */
export interface Deepening {
  id: string;
  name: string;
  said: string;
  perk: string;
  cost: string;
  rules: ApproachRules;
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
  /** во что подход превращается на пятой ночи, если вы не свернули */
  deeper?: Deepening;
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
    deeper: {
      id: 'd_codex',
      name: 'Толкователь',
      said: 'Ты уже не читаешь Свод. Ты им пользуешься. Это разные вещи, и вторую у нас не любят.',
      perk: 'противоречия Свода работают на вас: на любой спорный случай найдётся пункт в вашу пользу',
      cost: 'формулировки правят чаще — почти каждый третий ответ',
      rules: { freeHint: true, rewrite: 0.34, kpiMul: 1.28, trustMul: 0.8 },
    },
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
    deeper: {
      id: 'd_human',
      name: 'Своя',
      said: 'Тебя стали спрашивать по имени. Не «оператора» — тебя. Я такое видела один раз, и человек потом не уволился, а исчез.',
      perk: 'каждый второй доволен настолько, что чинит всё сам или благодарит деньгами',
      cost: 'половина решённых возвращается этой же ночью',
      rules: { trustMul: 1.7, patience: 30, selfSolve: 0.26, returns: 0.5, kpiMul: 0.78, stressMul: 1.2 },
    },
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
    deeper: {
      id: 'd_fast',
      name: 'Конвейер',
      said: 'Минута сорок. У тебя уже не работа, у тебя станок. Станку всё равно, что он штампует.',
      perk: 'деньги и план растут вдвое быстрее нормы, проверки почти бесплатны',
      cost: 'хвост приходит каждую ночь и больше не рассасывается сам',
      rules: { kpiMul: 1.5, payMul: 1.6, cheapProbes: 0.5, tail: true, trustMul: 0.68 },
    },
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
    deeper: {
      id: 'd_quiet',
      name: 'Никто',
      said: 'Я тебя сегодня искала по залу. Нашла. Но искала.',
      perk: 'напряжение почти не растёт, жалоб не бывает вовсе',
      cost: 'вас стирает быстрее: имя уходит из подписи, очередь перестаёт приходить',
      rules: { stressMul: 0.4, kpiMul: 0.7, payMul: 0.8, fade: true },
    },
  },
  {
    id: 'flex',
    name: 'По обстоятельствам',
    named:
      'Знаешь, что в тебе странное? Тебя не поймать. То по книжке, то по-живому, то молча. У нас так обычно не умеют — у нас либо одно, либо другое.',
    perk: 'первая проверка в каждом обращении бесплатна',
    cost: 'ни одна система тебя не узнаёт: ни Свод, ни люди, ни отчёт',
    rules: { firstFree: true, kpiMul: 0.95, trustMul: 1.05, payMul: 1.05, noProfile: true },
    horror: ['flex_unknown', 'flex_form'],
    clause: '34.6',
    flag: 'app.flex',
    // ровная манера: ни одна ось не перевесила, но человек работает много
    score: (t) => {
      const parts = [per(t.codexOpens, t), per(t.warm, t), per(t.snap, t), per(t.dodge, t)];
      const max = Math.max(...parts);
      const sum = parts.reduce((a, b) => a + b, 0);
      // чем ровнее распределение и чем выше общая активность, тем выше счёт
      return max > 0 ? Math.min(1, sum) * (1 - (max - sum / 4) / Math.max(0.001, max)) * 1.1 : 0;
    },
    deeper: {
      id: 'd_flex',
      name: 'Без лица',
      said: 'В отчёте тебя отнесли в графу «прочее». Там, кроме тебя, никого.',
      perk: 'первые две проверки бесплатны, и ни одно правило к вам не прилипает',
      cost: 'ни одна система вас не поддержит: ни Свод, ни люди, ни начальство',
      rules: { firstFree: true, cheapProbes: 0.4, noProfile: true, kpiMul: 0.9, trustMul: 1.1, payMul: 1.1 },
    },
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
    deeper: {
      id: 'd_self',
      name: 'Своя касса',
      said: 'Ты теперь не берёшь. Ты назначаешь. Я не осуждаю, я считаю.',
      perk: 'любой абонент готов заплатить лично, и платит больше',
      cost: 'ревизия, пресса и тот, кто ведёт за вами отдельный счёт',
      rules: { payMul: 2.1, audit: 3, kpiMul: 0.82, stressMul: 1.25 },
    },
  },
];

class ApproachTracker {
  tally: Tally = emptyTally();
  /** выбранный подход; null, пока игра не определилась */
  current: Approach | null = null;
  /** вторая ступень, если вы не свернули */
  deep: Deepening | null = null;
  /** «хвост»: неверные диагнозы, которые копятся на подходе «На скорость» */
  tail: { name: string; topic: string }[] = [];
  /** насколько вы растворились (подход «Тихо») */
  faded = 0;
  /** срез счётчиков на момент закрепления подхода — чтобы видеть, что поменялось */
  private mark0: Tally = emptyTally();
  /** сколько раз игрок уже переучивался */
  retrains = 0;
  /** первая проверка в обращении ещё не потрачена */
  firstProbeFree = true;

  reset(): void {
    this.tally = emptyTally();
    this.current = null;
    this.deep = null;
    this.tail = [];
    this.faded = 0;
    this.mark0 = emptyTally();
    this.retrains = 0;
    this.firstProbeFree = true;
  }

  newTicket(): void {
    this.firstProbeFree = true;
  }

  bump(k: keyof Tally, n = 1): void {
    this.tally[k] += n;
  }

  /** Поведение с момента закрепления подхода — на чём считается переаттестация. */
  private since(): Tally {
    const d = emptyTally();
    for (const k of Object.keys(d) as (keyof Tally)[]) d[k] = this.tally[k] - this.mark0[k];
    return d;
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
    this.mark0 = { ...this.tally };
    store.flag(best.flag);
    bus.emit('approach:set', best.id);
    return best;
  }

  /**
   * Переаттестация. Если после закрепления подхода вы устойчиво работаете
   * иначе — Света это замечает и предлагает переписать характеристику.
   * Возвращает подход, на который можно перейти, или null.
   */
  drift(night: number): Approach | null {
    if (!this.current || night < 4 || this.retrains >= 2) return null;
    const d = this.since();
    if (d.handled < 8) return null;
    let best: Approach | null = null;
    let bestScore = 0;
    for (const a of APPROACHES) {
      if (a.id === this.current.id) continue;
      const s = a.score(d);
      if (s > bestScore) {
        bestScore = s;
        best = a;
      }
    }
    // чужая манера должна заметно обгонять нынешнюю, иначе это просто шум
    const mine = this.current.score(d);
    return best && bestScore > Math.max(0.22, mine * 1.6) ? best : null;
  }

  /** Принять переаттестацию. Цена платится вызывающим кодом. */
  retrain(a: Approach): void {
    this.current = a;
    this.deep = null;
    this.mark0 = { ...this.tally };
    this.retrains++;
    store.flag(a.flag);
    store.flag('app.retrained');
    bus.emit('approach:set', a.id);
  }

  /**
   * Вторая ступень: с пятой ночи подход углубляется, если вы не сворачивали.
   * Это награда за последовательность — и усиление не только выгоды, но и цены.
   */
  deepen(night: number): Deepening | null {
    if (!this.current || this.deep || night < 5) return null;
    if (this.retrains > 0 && night < 6) return null;
    const d = this.since();
    if (d.handled < 10) return null;
    if (this.current.score(d) < 0.14) return null;
    this.deep = this.current.deeper ?? null;
    if (this.deep) {
      store.flag(`deep.${this.deep.id}`);
      bus.emit('approach:deep', this.deep.id);
    }
    return this.deep;
  }

  is(id: ApproachId): boolean {
    return this.current?.id === id;
  }

  /** Вторая ступень переписывает правила подхода целиком. */
  rules(): ApproachRules {
    return this.deep?.rules ?? this.current?.rules ?? {};
  }

  /** Потратить бесплатную первую проверку. Вернёт true, если она была. */
  takeFreeProbe(): boolean {
    if (!this.rules().firstFree || !this.firstProbeFree) return false;
    this.firstProbeFree = false;
    return true;
  }

  /** Множитель к шкале с учётом подхода. */
  mul(k: 'kpiMul' | 'trustMul' | 'payMul' | 'stressMul'): number {
    return this.rules()[k] ?? 1;
  }

  /** Строка для разбора смены — без ярлыков, так, как это назвала бы Света. */
  label(): string | null {
    if (!this.current) return null;
    return this.deep ? `${this.current.name} · ${this.deep.name}` : this.current.name;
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
