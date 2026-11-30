/**
 * Привычки.
 *
 * После каждой ночи Алёна что-то в себе меняет — покупает термос, заводит
 * список, перестаёт смотреть на часы. Игрок выбирает одну из трёх карточек,
 * и это единственный способ влиять на правила игры напрямую.
 *
 * Зачем: семь ночей подряд по одним и тем же правилам — это работа.
 * Семь ночей, в которых ты сам собираешь себе набор, — это прохождение,
 * которое хочется повторить иначе. Часть привычек с подвохом: они дают
 * заметную выгоду и забирают что-то, чего не видно сразу.
 */
import { store } from '../engine/state';
import { bus, EV } from '../engine/bus';
import { roster } from './roster';

export type HabitKind = 'good' | 'trade' | 'odd';

export interface Habit {
  id: string;
  name: string;
  /** что это на столе или в голове */
  flavour: string;
  /** что делает — честно, без мелкого шрифта */
  effect: string;
  kind: HabitKind;
  /** не предлагается раньше этой ночи */
  fromNight?: number;
  /** нельзя взять вместе с этими */
  excludes?: string[];
}

export const HABITS: Habit[] = [
  // ─────────── ровные
  {
    id: 'thermos',
    name: 'Термос',
    flavour: 'Литр, стальной, с вмятиной. Куплен на «Авито» за 400 ₽.',
    effect: 'Кружка на столе снимает втрое больше напряжения и не кончается.',
    kind: 'good',
  },
  {
    id: 'list',
    name: 'Список',
    flavour: 'Стикер на раме монитора. Семь строк, две зачёркнуты.',
    effect: 'В очереди видно, к какой теме относится обращение.',
    kind: 'good',
  },
  {
    id: 'headphones',
    name: 'Наушники',
    flavour: 'Затычки, одна хрипит. Шум станции и половину рекламы не слышно.',
    effect: 'Всплывающие окна появляются заметно реже.',
    kind: 'good',
  },
  {
    id: 'shorthand',
    name: 'Скоропись',
    flavour: 'Пальцы запомнили двадцать стандартных фраз.',
    effect: 'Ответ печатается вдвое быстрее.',
    kind: 'good',
  },
  {
    id: 'bookmark',
    name: 'Закладки',
    flavour: 'Четыре загнутых угла: статьи 19, 23, 31 и 37.',
    effect: 'В Своде рядом с обращением подсвечивается статья, которая к нему относится.',
    kind: 'good',
  },
  {
    id: 'coldhead',
    name: 'Холодная голова',
    flavour: 'Ты перестала читать сообщения дважды.',
    effect: 'Напряжение растёт на треть медленнее.',
    kind: 'good',
  },
  {
    id: 'pen',
    name: 'Привычка записывать',
    flavour: 'Блокнот лежит открытым слева от клавиатуры.',
    effect: 'Запись в блокнот снимает больше напряжения, и записывать можно чаще.',
    kind: 'good',
  },
  {
    id: 'owl',
    name: 'Сова',
    flavour: 'Организм сдался и перестроился. После трёх ночи ты живее, чем в девять вечера.',
    effect: 'После 03:00 показатели растут быстрее, а напряжение — медленнее.',
    kind: 'good',
    fromNight: 3,
  },
  {
    id: 'fastkeys',
    name: 'Горячие клавиши',
    flavour: 'Цифры на верхнем ряду протёрлись первыми.',
    effect: 'Микрозадачи идут на две секунды дольше — успеваешь подумать.',
    kind: 'good',
  },
  {
    id: 'hotline',
    name: 'Прямая линия',
    flavour: 'Ласточка согласилась отвечать быстрее, чем положено по регламенту.',
    effect: 'Раз за ночь можно спросить подсказку у бота прямо в диалоге.',
    kind: 'good',
    fromNight: 2,
  },
  {
    id: 'facecontrol',
    name: 'Чутьё на фальшь',
    flavour: 'Ты научилась видеть, когда к тебе лезут не за помощью.',
    effect: 'Фишинговые обращения помечаются в очереди как подозрительные.',
    kind: 'good',
    fromNight: 3,
  },
  {
    id: 'pelmen',
    name: 'Договор с котом',
    flavour: 'Пельмень садится слева, а не на клавиатуру. Условия пересматриваются еженощно.',
    effect: 'Кот приходит чаще и всегда снимает напряжение.',
    kind: 'good',
    fromNight: 2,
  },

  // ─────────── с подвохом
  {
    id: 'moonlight',
    name: 'Подработка',
    flavour: 'Ты взяла ещё и утренние подхваты. Спишь в метро на синей ветке.',
    effect: 'Денег за ночь на четверть больше. Напряжение с самого начала выше.',
    kind: 'trade',
  },
  {
    id: 'autopilot',
    name: 'Автопилот',
    flavour: 'Руки отвечают раньше головы. Иногда это даже правильно.',
    effect: 'Показатели растут быстрее, доверие клиентов — медленнее.',
    kind: 'trade',
  },
  {
    id: 'closer',
    name: 'Закрывать молча',
    flavour: 'Если долго не отвечать, человек уходит сам. Это считается решением.',
    effect: 'Ушедшие клиенты не бьют по показателям. Зато бьют по тебе.',
    kind: 'trade',
    fromNight: 2,
  },
  {
    id: 'bylaw',
    name: 'Строго по Своду',
    flavour: 'Ты перестала спорить. Это сильно экономит время.',
    effect: 'Надзор падает и почти не растёт. Доверие клиентов растёт вдвое медленнее.',
    kind: 'trade',
  },
  {
    id: 'warmline',
    name: 'По-человечески',
    flavour: 'Ты здороваешься не по форме. Автоконтроль это замечает.',
    effect: 'Доверие клиентов растёт вдвое быстрее. Надзор прибавляет каждую ночь.',
    kind: 'trade',
  },
  {
    id: 'speedrun',
    name: 'Без уточнений',
    flavour: 'Ты научилась угадывать неисправность с первой реплики. Обычно.',
    effect: 'Решение без уточняющего вопроса даёт полную награду. Ошибка стоит вдвое дороже.',
    kind: 'trade',
    fromNight: 2,
  },
  {
    id: 'nocoffee',
    name: 'Без кофеина',
    flavour: 'Ты решила, что так честнее по отношению к сердцу.',
    effect: 'Напряжение не снимается кружкой, но растёт вдвое медленнее.',
    kind: 'trade',
    excludes: ['thermos'],
    fromNight: 2,
  },

  // ─────────── странные
  {
    id: 'count',
    name: 'Считать стулья',
    flavour: 'Каждую ночь. Всегда получается двенадцать.',
    effect: 'Странность растёт быстрее. Открывается то, что иначе не открылось бы.',
    kind: 'odd',
    fromNight: 3,
  },
  {
    id: 'listen',
    name: 'Слушать коридор',
    flavour: 'Ты начала различать, когда датчик движения загорается без причины.',
    effect: 'Пугающие сцены предупреждают о себе за несколько секунд.',
    kind: 'odd',
    fromNight: 4,
  },
  {
    id: 'mirror',
    name: 'Отвечать как она',
    flavour: 'Ты стала копировать формулировки Ласточки. Получается лучше, чем у себя.',
    effect: 'Показатели заметно выше. Странность растёт каждую ночь сама.',
    kind: 'odd',
    fromNight: 4,
  },
  {
    id: 'silence',
    name: 'Не отвечать первой',
    flavour: 'Пункт 10.2 ты теперь исполняешь буквально.',
    effect: 'Терпение клиентов тратится медленнее. Пустая очередь иногда отвечает тебе.',
    kind: 'odd',
    fromNight: 5,
  },
  {
    id: 'logbook',
    name: 'Читать Свод до конца',
    flavour: 'Каждую ночь по одной главе. Там местами интересно.',
    effect: 'Каждую ночь один пункт Свода считается прочитанным сам.',
    kind: 'odd',
    fromNight: 2,
  },
];

class Habits {
  taken = new Set<string>();

  reset(): void {
    this.taken.clear();
  }

  has(id: string): boolean {
    return this.taken.has(id);
  }

  take(id: string): void {
    this.taken.add(id);
    store.flag(`habit.${id}`);
    bus.emit(EV.stateChanged);
  }

  list(): Habit[] {
    return HABITS.filter((h) => this.taken.has(h.id));
  }

  /** Три карточки на выбор после ночи. */
  offer(night: number): Habit[] {
    const rng = store.s.rng;
    const pool = HABITS.filter(
      (h) =>
        !this.taken.has(h.id) &&
        (h.fromNight ?? 1) <= night &&
        !(h.excludes ?? []).some((x) => this.taken.has(x)),
    );
    if (pool.length <= 3) return pool;
    // одна «ровная», одна «с подвохом», одна любая — чтобы выбор был настоящим
    const byKind = (k: HabitKind): Habit[] => pool.filter((h) => h.kind === k);
    const picked: Habit[] = [];
    // карточки прошлого прогона уходят в конец очереди: новая неделя —
    // новый набор, иначе игрок каждый раз собирает одну и ту же Алёну
    const banned = roster.banned('habit');
    const takeFrom = (arr: Habit[]): void => {
      const free = arr.filter((h) => !picked.includes(h));
      if (!free.length) return;
      const fresh = free.filter((h) => !banned.has(h.id));
      picked.push(rng.pick(fresh.length ? fresh : free));
    };
    takeFrom(byKind('good'));
    takeFrom(byKind('trade'));
    takeFrom(pool);
    while (picked.length < 3) takeFrom(pool);
    const out = picked.slice(0, 3);
    for (const h of out) roster.mark('habit', h.id);
    return out;
  }

  // ─────────── влияние на правила

  /** Множитель прироста напряжения. */
  stressMul(): number {
    let m = 1;
    if (this.has('coldhead')) m *= 0.68;
    if (this.has('nocoffee')) m *= 0.5;
    if (this.has('owl') && store.s.clockMin >= 240) m *= 0.75;
    return m;
  }

  /** Множитель прироста показателей. */
  kpiMul(): number {
    let m = 1;
    if (this.has('autopilot')) m *= 1.3;
    if (this.has('mirror')) m *= 1.35;
    if (this.has('owl') && store.s.clockMin >= 240) m *= 1.2;
    return m;
  }

  /** Множитель прироста доверия клиентов. */
  trustMul(): number {
    let m = 1;
    if (this.has('autopilot')) m *= 0.65;
    if (this.has('bylaw')) m *= 0.5;
    if (this.has('warmline')) m *= 2;
    return m;
  }

  /** Множитель интервала между всплывающими окнами. */
  popupInterval(): number {
    return this.has('headphones') ? 1.85 : 1;
  }

  /** Множитель скорости печати ответа. */
  typeSpeed(): number {
    return this.has('shorthand') ? 0.45 : 1;
  }

  /** Прибавка секунд к микрозадачам. */
  miniBonus(): number {
    return this.has('fastkeys') ? 2 : 0;
  }

  /** Множитель расхода терпения клиентов. */
  patienceDrain(): number {
    return this.has('silence') ? 0.72 : 1;
  }

  /** Деньги за ночь. */
  payMul(): number {
    return this.has('moonlight') ? 1.25 : 1;
  }

  /** Сколько снимает запись в блокнот. */
  noteRelief(): number {
    return this.has('pen') ? 4 : 1.5;
  }

  /** Кружка. */
  mugRelief(): number {
    if (this.has('nocoffee')) return 0;
    return this.has('thermos') ? 4.5 : 1.5;
  }

  /** Эффекты, применяемые в начале каждой ночи. */
  nightlyTick(): void {
    if (this.has('moonlight')) store.add('stress', 9);
    if (this.has('warmline')) store.add('suspicion', 5);
    if (this.has('bylaw')) store.add('suspicion', -7);
    if (this.has('mirror')) store.add('weird', 7);
    if (this.has('count')) store.add('weird', 5);
  }
}

export const habits = new Habits();
