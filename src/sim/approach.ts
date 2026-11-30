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
  /** объяснила ход мысли */
  explained: number;
  /** призналась, что не знает */
  admitted: number;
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
    explained: 0,
    admitted: 0,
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
    score: (t) => per(t.codexOpens, t) * 1.4 + per(t.byBook, t) * 1.1 + per(t.explained, t) * 0.6,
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
    score: (t) => per(t.warm, t) * 1.2 + per(t.hooks, t) * 1.6 + per(t.admitted, t) * 0.9 + per(t.explained, t) * 0.4,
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


// ─────────────────────────────────────────── сдвоенные подходы

/**
 * Связка двух манер.
 *
 * Приём из роглайтов: отдельная редкая награда, которая появляется только
 * если игрок всерьёз вложился сразу в две стороны. Смысл её не в том,
 * чтобы сложить два бонуса, а в том, чтобы **связать две механики в одну
 * новую** и тем самым завершить сборку. Случайное смешивание по-прежнему
 * не даёт ничего — связка требует настоящего вклада в обе оси.
 *
 * Связка открывается на четвёртой ночи поверх основного подхода.
 */
export interface Duo {
  id: string;
  name: string;
  /** какие две манеры должны сойтись */
  pair: [ApproachId, ApproachId];
  /** как это замечает Света */
  named: string;
  /** одно новое правило, а не два старых */
  gift: string;
  cost: string;
  rules: ApproachRules & {
    /** «Переводчик»: регламент уходит человеческими словами */
    translate?: boolean;
    /** «На чутьё»: можно отвечать без проверок, если доверие высокое */
    hunch?: number;
    /** «Архивариус»: передача старшему ничего не стоит */
    freeEscalate?: boolean;
    /** «Конвейер»: деньги предлагают чаще */
    cashRate?: number;
    /** «Свои люди»: постоянные платят лично */
    patronage?: number;
    /** «Диспетчер»: видно, сколько подозреваемых осталось на самом деле */
    xray?: boolean;
  };
  flag: string;
}

/**
 * Насколько человек вложился в каждую манеру. Одна мера на подход —
 * иначе связка начинает считать вклад не в ту сторону.
 */
export const COMMIT: Record<ApproachId, (t: Tally) => number> = {
  codex: (t) => per(t.codexOpens + t.byBook, t),
  human: (t) => per(t.warm + t.hooks + t.admitted + t.explained * 0.5, t),
  fast: (t) => per(t.snap, t),
  quiet: (t) => per(t.dodge + t.dropped * 0.5, t),
  self: (t) => per(t.cash * 4, t),
};

export const DUOS: Duo[] = [
  {
    id: 'translator',
    name: 'Переводчик',
    pair: ['codex', 'human'],
    named:
      'Ты единственная тут, кто читает свод и при этом разговаривает как человек. Обычно или одно, или другое. Из тебя вышел бы хороший переводчик — с канцелярского на русский.',
    gift: 'регламент уходит абоненту твоими словами, и за это благодарят',
    cost: 'отдел качества видит отклонение от формулировок в каждом ответе',
    rules: { translate: true, trustMul: 1.3, kpiMul: 1.1, audit: 1.6 },
    flag: 'duo.translator',
  },
  {
    id: 'hunch',
    name: 'На чутьё',
    pair: ['fast', 'human'],
    named:
      'Ты перестала проверять. Ты просто смотришь на человека и понимаешь, что у него. Я видела такое один раз, и тот оператор продержался полгода.',
    gift: 'при высоком доверии можно отвечать без единой проверки',
    cost: 'ошибка по чутью бьёт по доверию вдвое',
    rules: { hunch: 0.62, payMul: 1.25, trustMul: 1.2 },
    flag: 'duo.hunch',
  },
  {
    id: 'archivist',
    name: 'Архивариус',
    pair: ['quiet', 'codex'],
    named:
      'Ты не отвечаешь. Ты подшиваешь. Каждое обращение у тебя куда-то уходит, и всегда по правилам. Знаешь, в архиве на минус первом тоже один такой сидел.',
    gift: 'передача старшему не стоит ничего и не считается уходом',
    cost: 'ты исчезаешь вдвое быстрее',
    rules: { freeEscalate: true, stressMul: 0.6, kpiMul: 0.92, fade: true },
    flag: 'duo.archivist',
  },
  {
    id: 'conveyor',
    name: 'Конвейер',
    pair: ['fast', 'self'],
    named:
      'Быстро и мимо кассы. Это, вообще-то, бизнес-модель. Только у нас так уже пробовали, и это плохо кончилось для всех, кроме того, кто придумал.',
    gift: 'каждое четвёртое обращение приходит с предложением заплатить лично',
    cost: 'ревизия каждую ночь, без исключений',
    rules: { cashRate: 0.25, payMul: 1.45, audit: 3, kpiMul: 1.1 },
    flag: 'duo.conveyor',
  },
  {
    id: 'patron',
    name: 'Свои люди',
    pair: ['human', 'self'],
    named:
      'У тебя появились свои. Они приходят к тебе и платят тебе. Это называется клиентская база, и это очень хорошо ровно до того дня, когда кого-то из них спросят, кому он платил.',
    gift: 'постоянные платят лично и щедро',
    cost: 'когда одного поймают, он назовёт твоё имя',
    rules: { patronage: 0.4, payMul: 1.5, returns: 0.35, trustMul: 1.2 },
    flag: 'duo.patron',
  },
  {
    id: 'dispatcher',
    name: 'Диспетчер',
    pair: ['codex', 'fast'],
    named:
      'Ты за три недели выучила свод наизусть и теперь не читаешь его, а вспоминаешь. Среднее время у тебя как у бота, а ошибок меньше. Это странно, и мне это нравится.',
    gift: 'видно, сколько подозреваемых осталось на самом деле',
    cost: 'разговаривать больше нельзя — регламент не предусматривает',
    rules: { xray: true, freeHint: true, kpiMul: 1.25, trustMul: 0.7 },
    flag: 'duo.dispatcher',
  },
];

export function duoById(id: string): Duo | undefined {
  return DUOS.find((d) => d.id === id);
}

class ApproachTracker {
  tally: Tally = emptyTally();
  /** выбранный подход; null, пока игра не определилась */
  current: Approach | null = null;
  /** «хвост»: неверные диагнозы, которые копятся на подходе «На скорость» */
  tail: { name: string; topic: string }[] = [];
  /** насколько вы растворились (подход «Тихо») */
  faded = 0;
  /** связка двух манер, если сложилась */
  duo: Duo | null = null;
  /** переучивание доступно один раз за прогон */
  retrainUsed = false;

  reset(): void {
    this.tally = emptyTally();
    this.current = null;
    this.tail = [];
    this.faded = 0;
    this.duo = null;
    this.retrainUsed = false;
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

  /**
   * Связка: открывается с четвёртой ночи, если к основной манере
   * добавился настоящий вклад во вторую. Порог высокий нарочно —
   * случайное смешивание ничего не даёт.
   */
  settleDuo(night: number): Duo | null {
    if (this.duo || !this.current || night < 4) return null;
    const here = this.current.id;
    const options = DUOS.filter((d) => d.pair.includes(here));
    let best: Duo | null = null;
    let bestScore = 0.3;
    for (const d of options) {
      // мерить надо вклад во ВТОРУЮ половину пары, а не в ту, что уже есть
      const other = d.pair[0] === here ? d.pair[1] : d.pair[0];
      const sc = COMMIT[other](this.tally);
      if (sc > bestScore) {
        bestScore = sc;
        best = d;
      }
    }
    if (!best) return null;
    this.duo = best;
    store.flag(best.flag);
    bus.emit('approach:duo', best.id);
    return best;
  }

  /**
   * Переучивание. Если последняя ночь прошла явно против вашей манеры,
   * Света предлагает снять подход. Один раз за прогон и не бесплатно:
   * весь накопленный счёт обнуляется, и пункт Свода вычёркивается.
   */
  canRetrain(night: number): Approach | null {
    if (!this.current || this.retrainUsed || this.duo || night < 3) return null;
    const here = this.current;
    let best: Approach | null = null;
    let bestScore = here.score(this.tally) * 1.5 + 0.12;
    for (const a of APPROACHES) {
      if (a.id === here.id) continue;
      const sc = a.score(this.tally);
      if (sc > bestScore) {
        bestScore = sc;
        best = a;
      }
    }
    return best;
  }

  retrain(to: Approach): void {
    this.retrainUsed = true;
    this.current = to;
    this.tally = { ...emptyTally(), handled: Math.min(6, this.tally.handled) };
    this.tail = [];
    store.flag(to.flag);
    store.flag('app.retrained');
    bus.emit('approach:set', to.id);
  }

  is(id: ApproachId): boolean {
    return this.current?.id === id;
  }

  rules(): ApproachRules {
    return { ...(this.current?.rules ?? {}), ...(this.duo?.rules ?? {}) };
  }

  /** Правила связки отдельно — у них свои поля. */
  duoRules(): Duo['rules'] {
    return this.duo?.rules ?? {};
  }

  /** Множитель к шкале с учётом подхода. */
  mul(k: 'kpiMul' | 'trustMul' | 'payMul' | 'stressMul'): number {
    return this.rules()[k] ?? 1;
  }

  /** Строка для разбора смены — без ярлыков, так, как это назвала бы Света. */
  label(): string | null {
    if (!this.current) return null;
    return this.duo ? `${this.current.name} · ${this.duo.name}` : this.current.name;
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
