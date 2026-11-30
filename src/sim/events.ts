/**
 * Ночные происшествия.
 *
 * Каждая ночь получает одно-два событие, которые меняют её правила целиком:
 * авария топит очередь, проверка удваивает штрафы, премия за скорость
 * обрезает терпение. Это верхний слой хаоса: ночь перестаёт быть «ещё одной»
 * и становится «той, где отрубили свет».
 *
 * Событие объявляется в ленте и живёт до конца ночи. Игрок не выбирает его,
 * но видит и может под него подстроиться — в этом вся разница между
 * случайностью и переменным подкреплением.
 */
import { store } from '../engine/state';
import type { Rng } from '../engine/rng';
import { career } from './career';
import { pickDistinct } from './bag';
import { roster } from './roster';
import { approach } from './approach';

export interface NightEvent {
  id: string;
  title: string;
  /** объявление в ленте */
  announce: string[];
  /** короткая строка для бегущей строки на столе */
  ticker: string;
  fromNight?: number;
  /** множитель количества процедурных обращений */
  tickets?: number;
  /** множитель терпения */
  patience?: number;
  /** множитель агрессии */
  aggression?: number;
  /** множитель денег за ночь */
  pay?: number;
  /** множитель штрафов */
  fines?: number;
  /** множитель частоты всплывающих окон (меньше = чаще) */
  popups?: number;
  /** разовые изменения в начале ночи */
  onStart?: Partial<Record<string, number>>;
  /** шанс выпадения относительно других */
  weight?: number;
  /**
   * Противоход: что игрок может сделать, чтобы происшествие отменилось.
   *
   * Неотменяемая беда читается как подножка, а не как правило. Если у
   * игрока есть рычаг — та же беда становится задачей и источником
   * настоящего облегчения, когда с ней справился.
   */
  counter?: {
    /** как об этом говорят в ленте */
    hint: string;
    /** что показать, когда справился */
    done: string;
    /** какой счётчик смотреть */
    kind: 'resolved' | 'noComplaints' | 'notes' | 'probes' | 'windows' | 'thanks';
    need: number;
  };
}

export const EVENTS: NightEvent[] = [
  {
    id: 'outage',
    title: 'Авария на Северном узле',
    announce: [
      '⚠ 23:04 · Массовая авария, узел «Северный». Затронуто 14 200 абонентов.',
      'Ориентировочный срок устранения не предоставлен.',
      'Все обращения по теме «нет интернета» считать аварийными.',
    ],
    ticker: 'АВАРИЯ · УЗЕЛ СЕВЕРНЫЙ · 14 200 АБОНЕНТОВ',
    tickets: 1.6,
    aggression: 1.35,
    patience: 0.8,
    weight: 10,
    counter: {
      hint: 'Бригада выедет, если из диспетчерской подтвердят адрес. Подтверждение собирается из обращений: нужно шесть закрытых.',
      done: 'Бригада выехала. По «Северному» идёт восстановление, абоненты успокоились.',
      kind: 'resolved',
      need: 6,
    },
  },
  {
    id: 'audit',
    title: 'Выборочный контроль качества',
    announce: [
      '⚠ 23:02 · Отдел качества проводит выборочный контроль ночной смены.',
      'Все исходящие сообщения прослушиваются в полном объёме.',
      'Отклонения от утверждённых формулировок фиксируются автоматически.',
    ],
    ticker: 'КОНТРОЛЬ КАЧЕСТВА · ПРОСЛУШИВАНИЕ 100 %',
    fines: 1.8,
    onStart: { suspicion: 12 },
    fromNight: 2,
    weight: 8,
    counter: {
      hint: 'Контролёр слушает первый час. Если за это время не будет ни одной жалобы, выборку закроют досрочно.',
      done: 'Выборка закрыта досрочно. Отдел качества отключился.',
      kind: 'noComplaints',
      need: 5,
    },
  },
  {
    id: 'bonus',
    title: 'Премия за скорость',
    announce: [
      '★ 23:01 · Объявлена ночная премия за скорость обработки.',
      'Коэффициент к выплате — 1,5. Условие: среднее время ответа ниже нормы.',
      'Абоненты об условиях акции не уведомлены.',
    ],
    ticker: 'ПРЕМИЯ ЗА СКОРОСТЬ · КОЭФФИЦИЕНТ 1,5',
    pay: 1.5,
    patience: 0.72,
    weight: 8,
  },
  {
    id: 'blackout',
    title: 'Перебой питания',
    announce: [
      '⚠ 01:12 · Кратковременный перебой питания в здании.',
      'Резервная линия подхватила через 4 секунды. Очередь сброшена и собирается заново.',
      'Лампа над местом 7 не включилась.',
    ],
    ticker: 'ПЕРЕБОЙ ПИТАНИЯ · РЕЗЕРВ АКТИВЕН',
    popups: 0.7,
    onStart: { weird: 8, stress: 5 },
    fromNight: 3,
    weight: 7,
  },
  {
    id: 'mailing',
    title: 'Ошибка массовой рассылки',
    announce: [
      '⚠ 23:06 · Отдел маркетинга отправил рассылку с некорректной ссылкой.',
      'Получателей: 1 240 000. Тема письма: «Ваш тариф изменён».',
      'Тарифы не изменялись.',
    ],
    ticker: 'РАССЫЛКА · 1 240 000 ПОЛУЧАТЕЛЕЙ · ТАРИФЫ НЕ МЕНЯЛИСЬ',
    tickets: 1.5,
    aggression: 1.25,
    popups: 0.6,
    weight: 9,
    counter: {
      hint: 'Рассылку остановят, если показать, что операторы читают: семь закрытых обращений.',
      done: 'Рассылка остановлена на середине.',
      kind: 'resolved',
      need: 7,
    },
  },
  {
    id: 'quiet',
    title: 'Тихая ночь',
    announce: [
      '· 23:00 · Нагрузка на линию ниже обычной на 40 %.',
      'Причина не установлена. Такое бывает раз в месяц.',
      'Света написала в чат: «не привыкай».',
    ],
    ticker: 'НАГРУЗКА −40 % · ПРИЧИНА НЕ УСТАНОВЛЕНА',
    tickets: 0.6,
    patience: 1.3,
    popups: 1.6,
    onStart: { stress: -8 },
    weight: 7,
  },
  {
    id: 'shortstaff',
    title: 'Смена неполная',
    announce: [
      '⚠ 22:58 · На смену не вышли два оператора. Замена не предусмотрена.',
      'Нагрузка распределена между присутствующими.',
      'Марго: «я беру первую линию, ты вторую, Арсен молчит и работает».',
    ],
    ticker: 'СМЕНА НЕПОЛНАЯ · 2 ОПЕРАТОРА ОТСУТСТВУЮТ',
    tickets: 1.45,
    pay: 1.2,
    onStart: { relTeam: 6, stress: 6 },
    fromNight: 2,
    weight: 8,
  },
  {
    id: 'botstorm',
    title: 'Поток автозаявок',
    announce: [
      '⚠ 02:20 · Система мониторинга формирует заявки пачками.',
      'Фильтр дубликатов отключён на время обновления.',
      'Часть заявок не содержит текста.',
    ],
    ticker: 'АВТОЗАЯВКИ · ФИЛЬТР ДУБЛИКАТОВ ОТКЛЮЧЁН',
    tickets: 1.4,
    patience: 1.5,
    onStart: { weird: 6 },
    fromNight: 3,
    weight: 7,
    counter: {
      hint: 'Автоматика успокаивается, когда очередь разгребают: восемь закрытых подряд — и поток уйдёт на дневную смену.',
      done: 'Поток уведомлений переведён на дневную смену.',
      kind: 'resolved',
      need: 8,
    },
  },
  {
    id: 'frost',
    title: 'Минус двадцать два',
    announce: [
      '· 23:00 · На улице −22. В здании работает одна батарея из трёх.',
      'Охрана выдала обогреватель на весь этаж. Он один.',
      'Арсен принёс плед. Арсен молодец.',
    ],
    ticker: '−22 °C · ОДНА БАТАРЕЯ НА ЭТАЖ',
    patience: 0.9,
    onStart: { stress: 7, relTeam: 5 },
    weight: 6,
  },
  {
    id: 'holiday',
    title: 'Ночь перед выходными',
    announce: [
      '· 23:00 · Пятница. Нагрузка обычная, настроение абонентов — нет.',
      'По статистике отдела в эту ночь жалоб меньше на 30 %.',
      'Благодарностей — больше на 50 %.',
    ],
    ticker: 'ПЯТНИЦА · ЖАЛОБ −30 % · БЛАГОДАРНОСТЕЙ +50 %',
    aggression: 0.72,
    patience: 1.2,
    weight: 7,
  },
  {
    id: 'newplan',
    title: 'План пересмотрен',
    announce: [
      '⚠ 23:03 · Плановый показатель решения с первого контакта повышен до 91 %.',
      'Повышение действует с текущей смены.',
      'Среднеотраслевой показатель — 70–79 %.',
    ],
    ticker: 'ПЛАН ПОВЫШЕН ДО 91 % · С ТЕКУЩЕЙ СМЕНЫ',
    fines: 1.4,
    pay: 1.15,
    onStart: { stress: 8, suspicion: 5 },
    fromNight: 4,
    weight: 7,
  },
  {
    id: 'ghostqueue',
    title: 'Очередь считается неверно',
    announce: [
      '⚠ 03:47 · Счётчик очереди показывает значение больше фактического.',
      'Заявка в эксплуатацию зарегистрирована. Исполнитель: оператор 7.',
      'Исполнитель не подтвердил принятие.',
    ],
    ticker: 'СЧЁТЧИК ОЧЕРЕДИ · РАСХОЖДЕНИЕ · ИСПОЛНИТЕЛЬ 7',
    onStart: { weird: 14, stress: 4 },
    popups: 0.75,
    fromNight: 4,
    weight: 6,
    counter: {
      hint: 'Пустые заявки уходят сами, если их не трогать и закрыть четыре настоящих.',
      done: 'Пустые заявки исчезли из очереди. Ни одна не была открыта.',
      kind: 'resolved',
      need: 4,
    },
  },
  {
    id: 'press',
    title: 'Про нас написали',
    announce: [
      '· 23:10 · В городском паблике вышел пост о ночной поддержке «Ласточки».',
      'Тональность положительная. Упомянут «оператор, который разговаривает по-человечески».',
      'Отдел качества запросил стенограммы за неделю.',
    ],
    ticker: 'ПУБЛИКАЦИЯ В СМИ · ЗАПРОШЕНЫ СТЕНОГРАММЫ ЗА НЕДЕЛЮ',
    aggression: 0.85,
    onStart: { suspicion: 10, trust: 8 },
    fromNight: 5,
    weight: 6,
    counter: {
      hint: 'Журналисту нужен один живой разговор. Три благодарности в смену — и материал выйдет про другое.',
      done: 'Материал переписан. В нём теперь про оператора, который разговаривает.',
      kind: 'thanks',
      need: 3,
    },
  },
  {
    id: 'inventory',
    title: 'Инвентаризация имущества',
    announce: [
      '· 23:00 · В зале проводится инвентаризация. Не обращайте внимания.',
      'Позиция 04-11: стулья офисные. По документам — одиннадцать.',
      'Пересчёт назначен на 04:00.',
    ],
    ticker: 'ИНВЕНТАРИЗАЦИЯ · ПОЗИЦИЯ 04-11 · ПЕРЕСЧЁТ В 04:00',
    onStart: { weird: 10 },
    fromNight: 5,
    weight: 6,
  },
];

class NightEvents {
  current: NightEvent[] = [];

  roll(rng: Rng, night: number): NightEvent[] {
    this.current = [];
    if (night === 1) return this.current; // первая ночь без сюрпризов
    const pool = EVENTS.filter((e) => (e.fromNight ?? 1) <= night);
    // происшествия прошлого прогона в отводе: вторая неделя не повторяет первую
    const want = (night >= 5 && rng.chance(0.38)) || career.doubleEvents() ? 2 : 1;
    // на подходе «Себе» проверяющие ходят чаще — это и есть цена
    const auditMul = approach.rules().audit ?? 1;
    const picked = pickDistinct(rng, pool, want, (e) => e.id, roster.banned('event'), (e) =>
      Math.round(
        (e.weight ?? 5) *
          (roster.cooling('event').has(e.id) ? 0.4 : 1) *
          (e.id === 'audit' || e.id === 'press' ? auditMul : 1) *
          2,
      ),
    );
    for (const e of picked) {
      this.current.push(e);
      roster.mark('event', e.id);
    }
    for (const e of this.current) {
      for (const [k, v] of Object.entries(e.onStart ?? {}))
        if (typeof v === 'number') store.add(k as never, v);
    }
    return this.current;
  }

  private mul(key: keyof NightEvent): number {
    let m = 1;
    for (const e of this.current) {
      const v = e[key];
      if (typeof v === 'number') m *= v;
    }
    return m;
  }

  tickets(): number {
    return this.mul('tickets');
  }
  patience(): number {
    return this.mul('patience');
  }
  aggression(): number {
    return this.mul('aggression');
  }
  pay(): number {
    return this.mul('pay');
  }
  fines(): number {
    return this.mul('fines');
  }
  popups(): number {
    return this.mul('popups');
  }

  /**
   * Проверить противоходы. Возвращает отменённые происшествия, чтобы
   * режиссёр мог объявить об этом в ленте.
   */
  checkCounters(counts: Record<string, number>): NightEvent[] {
    const off: NightEvent[] = [];
    for (const e of this.current.slice()) {
      const c = e.counter;
      if (!c) continue;
      if ((counts[c.kind] ?? 0) >= c.need) {
        off.push(e);
        this.current = this.current.filter((x) => x.id !== e.id);
      }
    }
    return off;
  }

  tickerLine(): string {
    if (!this.current.length) return '';
    return this.current.map((e) => e.ticker).join(' · ');
  }

  clear(): void {
    this.current = [];
  }
}

export const nightEvents = new NightEvents();
