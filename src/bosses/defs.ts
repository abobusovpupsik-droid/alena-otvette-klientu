import type { Effects, Voice } from '../narrative/types';

export interface BossAct {
  id: string;
  voice: Voice;
  label: string;
  /** реплика Алёны в лог боя */
  say: string;
  /** ответ босса */
  reply: string;
  /** урон по «решимости» босса (0..100) */
  dmg: number;
  /** восстановление самообладания */
  heal?: number;
  /** доступен только в фазе >= */
  phase?: number;
  /** одноразовый */
  once?: boolean;
  cond?: { flags?: string[]; notFlags?: string[] };
  effects?: Effects;
}

export interface BossPhase {
  /** при каком hp босса начинается */
  atHp: number;
  intro: string[];
  patterns: string[];
  /** фаза ломает кнопку (Asgore-приём) */
  breaks?: string;
}

export interface BossDef {
  id: string;
  client: string;
  title: string;
  /** сколько «решимости» у босса */
  hp: number;
  /** самообладание Алёны */
  composure: number;
  /** когда имя желтеет и MERCY работает */
  spareAt: number;
  intro: string[];
  phases: BossPhase[];
  acts: BossAct[];
  /** исход: пощада */
  onSpare: { text: string[]; effects: Effects };
  /** исход: добила агрессией */
  onKill: { text: string[]; effects: Effects };
  /** исход: проиграла */
  onLose: { text: string[]; effects: Effects };
  /** реплика при попытке пощадить рано */
  spareEarly: string;
}

export const BOSSES: Record<string, BossDef> = {
  // ══════════════════════════ Клиент-Легенда
  legend: {
    id: 'legend',
    client: 'legend',
    title: 'КЛИЕНТ-ЛЕГЕНДА',
    hp: 100,
    composure: 20,
    spareAt: 28,
    intro: [
      'Клиент-Легенда пишет с 22:40.',
      'Четыре оператора. Ноль решений. 47 сообщений.',
      'Он не уйдёт. Это не угроза — это его характеристика.',
    ],
    phases: [
      {
        atHp: 100,
        intro: ['* Клиент-Легенда заряжает капслок.'],
        patterns: ['caps_wave', 'stars'],
      },
      {
        atHp: 58,
        intro: ['* Он перестал кричать.', '* Это хуже.'],
        patterns: ['voice_wave', 'closing_ring', 'caps_wave'],
      },
      {
        atHp: 24,
        intro: ['* «Я НЕ УЙДУ», — пишет он.', '* Кольцо сжимается.'],
        patterns: ['closing_ring', 'voice_wave'],
      },
    ],
    acts: [
      {
        id: 'protocol',
        voice: 'protocol',
        label: 'Протокол',
        say: '«Ваше обращение зарегистрировано под номером 8814».',
        reply: 'НОМЕР У МЕНЯ УЖЕ ЕСТЬ. ЧЕТЫРЕ ШТУКИ.',
        dmg: 4,
      },
      {
        id: 'listen',
        voice: 'empathy',
        label: 'Выслушать',
        say: '«Я прослушала голосовое. Все 47 секунд».',
        reply: '…правда?',
        dmg: 22,
      },
      {
        id: 'name',
        voice: 'empathy',
        label: 'Назвать',
        say: '«Вас четыре раза переключали, и ни один не дочитал до конца. Это хамство, и оно наше».',
        reply: 'ДА. ИМЕННО. ЭТО. СПАСИБО.',
        dmg: 26,
        phase: 2,
      },
      {
        id: 'meme',
        voice: 'meme',
        label: 'Мем',
        say: '«47 сообщений — это уже не обращение, это мемуары».',
        reply: 'ХА. ХА. Я НЕ СМЕЮСЬ. …хорошо, немного.',
        dmg: 16,
        heal: 3,
      },
      {
        id: 'fix',
        voice: 'protocol',
        label: 'Решить',
        say: '«Смотрю вашу линию. Заявка 4402 висит с 14-го числа без исполнителя. Назначаю на себя».',
        reply: 'НА СЕБЯ?.. это вообще можно?',
        dmg: 30,
        phase: 2,
      },
      {
        id: 'aggro',
        voice: 'aggro',
        label: 'Агрессия',
        say: '«Вы написали 47 сообщений и ни в одном нет сути вопроса».',
        reply: 'ЗНАЧИТ НАПИШУ ПЯТЬДЕСЯТ.',
        dmg: 42,
        effects: { scales: { trust: -8, suspicion: 6, stress: 4 } },
      },
      {
        id: 'escalate',
        voice: 'escalate',
        label: 'Эскалация',
        say: '«Передаю супервизору».',
        reply: 'МЕНЯ УЖЕ ПЕРЕДАВАЛИ. ЧЕТЫРЕ РАЗА.',
        dmg: 0,
        effects: { scales: { kpi: -5, relTeam: -4 } },
      },
    ],
    onSpare: {
      text: [
        '* Вы пощадили Клиента-Легенду.',
        '',
        'Он написал: «спасибо. первый раз за ночь поговорили».',
        'Заявка 4402 назначена на тебя. Исполнена в 03:12.',
        'CSAT: 5 из 5. Комментарий: «алёна если ты это читаешь спасибо».',
      ],
      effects: {
        scales: { kpi: 12, trust: 20, stress: -6, relTeam: 3 },
        flags: ['major.spared_legend', 'med.fcr_legend'],
      },
    },
    onKill: {
      text: [
        '* Вы продавили Клиента-Легенду.',
        '',
        'Он замолчал на 40 секунд и написал: «понял. извините что отнял время».',
        'Диалог закрыт. AHT 11 минут. FCR — нет.',
        'Через два дня он напишет отзыв. Отзыв будет вежливый. Это хуже всего.',
      ],
      effects: {
        scales: { kpi: 4, trust: -18, stress: 8, suspicion: 10 },
        flags: ['major.crushed_legend'],
      },
    },
    onLose: {
      text: [
        '* Самообладание кончилось.',
        '',
        'Ты закрыла диалог не ответив. Пальцы сделали это раньше головы.',
        'П. 5.4: оператор не вправе завершить диалог первым.',
        'Клиент-Легенда напишет ещё 23 сообщения. Их примет следующая смена.',
      ],
      effects: {
        scales: { kpi: -14, trust: -22, stress: 16, suspicion: 12 },
        flags: ['major.abandoned_legend'],
      },
    },
    spareEarly: '* Он ещё не договорил. Пощада сейчас — это «отстаньте».',
  },

  // ══════════════════════════ Руслан, супервизор
  ruslan: {
    id: 'ruslan',
    client: 'ruslan',
    title: 'РУСЛАН Э. · СУПЕРВИЗОР',
    hp: 110,
    composure: 20,
    spareAt: 30,
    intro: [
      'Руслан открыл дашборд и развернул его к тебе.',
      '«Я по цифрам. Ничего личного».',
      'У него перечень правил. У тебя тот же перечень.',
    ],
    phases: [
      {
        atHp: 110,
        intro: ['* Руслан показывает сводку по отделу.'],
        patterns: ['kpi_grid', 'memo_rain'],
      },
      {
        atHp: 62,
        intro: [
          '* Руслан: «Эскалация — это не аргумент».',
          '* Кнопка «Эскалация» сломана.',
        ],
        patterns: ['memo_rain', 'burnout_gravity', 'kpi_grid'],
        breaks: 'escalate',
      },
      {
        atHp: 26,
        intro: ['* Руслан молчит дольше, чем обычно.', '* «Я тоже когда-то копил на курс».'],
        patterns: ['burnout_gravity', 'kpi_grid'],
      },
    ],
    acts: [
      {
        id: 'protocol',
        voice: 'protocol',
        label: 'Протокол',
        say: '«Все отклонения зафиксированы, я с ними ознакомлена».',
        reply: 'Ознакомлена — это не исправлена.',
        dmg: 5,
      },
      {
        id: 'bench',
        voice: 'protocol',
        label: 'Бенчмарк',
        say: '«План по FCR 86%. Бенчмарк отрасли — 70–79%, world class — 80%+».',
        reply: 'План ставит не отдел. План ставит штаб-квартира. …но цифра верная.',
        dmg: 24,
      },
      {
        id: 'conflict',
        voice: 'protocol',
        label: 'Конфликт',
        say: '«П. 5.1 разрешает эскалацию при юридических требованиях. П. 5.2 наказывает за долю выше 5%. Какой исполнять?»',
        reply: '…оба.',
        dmg: 28,
        phase: 2,
      },
      {
        id: 'empathy',
        voice: 'empathy',
        label: 'Эмпатия',
        say: '«Руслан, ты шесть лет в ночной. Тебе самому эти цифры как?»',
        reply: 'Я их не придумывал. Я их просто произношу вслух каждую неделю.',
        dmg: 22,
        heal: 4,
        phase: 2,
      },
      {
        id: 'meme',
        voice: 'meme',
        label: 'Мем',
        say: '«Occupancy 97%. По нормативу это называется „высокая вовлечённость“, по-русски — „она не вставала“».',
        reply: 'В отчёте будет первое.',
        dmg: 14,
        heal: 3,
      },
      {
        id: 'kirill',
        voice: 'secret',
        label: 'Место 7',
        say: '«Кто вывел рабочее место 7 из эксплуатации 15 ноября?»',
        reply: '…не я. Алён, правда — не я. Я узнал из графика.',
        dmg: 40,
        once: true,
        cond: { flags: ['kirill.asked'] },
        effects: { scales: { relKirill: 8, weird: 6 } },
      },
      {
        id: 'aggro',
        voice: 'aggro',
        label: 'Агрессия',
        say: '«Ты сам в это веришь?»',
        reply: 'Нет. И это ничего не меняет.',
        dmg: 34,
        effects: { scales: { relTeam: -8, suspicion: 8, stress: 5 } },
      },
      {
        id: 'escalate',
        voice: 'escalate',
        label: 'Эскалация',
        say: '«Я могу поднять вопрос выше».',
        reply: 'Выше меня — HR. Они пишут медленнее и злее.',
        dmg: 8,
      },
    ],
    onSpare: {
      text: [
        '* Вы договорились.',
        '',
        'Руслан закрыл дашборд. «Ладно. По эскалациям я подвину тебе норму до 9%, это в моих полномочиях».',
        '«Остальное — не в моих».',
        'Он написал это в чат отдела, при всех. Так у него выглядит извинение.',
      ],
      effects: {
        scales: { kpi: 8, relTeam: 16, stress: -8, suspicion: -6 },
        flags: ['major.ruslan_deal'],
      },
    },
    onKill: {
      text: [
        '* Вы его продавили.',
        '',
        'Руслан написал: «понял» и вышел из чата.',
        'Через час в системе появилась служебная записка. В ней всё по фактам и ничего лишнего.',
        'Факты были не в твою пользу — они и не бывают в чью-то пользу, они просто факты.',
      ],
      effects: {
        scales: { kpi: -8, relTeam: -18, suspicion: 16, stress: 8 },
        flags: ['major.ruslan_broken'],
      },
    },
    onLose: {
      text: [
        '* Самообладание кончилось.',
        '',
        'Ты написала: «я поняла, исправлюсь».',
        'Разбор закончился за тридцать секунд. Руслан поставил «ок» и отключился.',
        'В записке будет строка «оператор признал нарушения». Ты её только что подтвердила.',
      ],
      effects: {
        scales: { kpi: -10, relTeam: -6, suspicion: 10, stress: 14 },
        flags: ['major.ruslan_bowed'],
      },
    },
    spareEarly: '* Он ещё не услышал ни одного аргумента. Для него «давай закончим» — это «мне нечего сказать».',
  },

  // ══════════════════════════ Перечень правил
  regulation: {
    id: 'regulation',
    client: 'regulation',
    title: 'ПЕРЕЧЕНЬ ПРАВИЛ · РЕД. 4.2.•',
    hp: 120,
    composure: 20,
    spareAt: 999, // пощадить документ нельзя — это часть приёма
    intro: [
      'Документ открылся сам.',
      'П. 9.5: «Пункты, которые вы прочитали, вступают в силу».',
      'Вы их прочитали.',
    ],
    phases: [
      {
        atHp: 120,
        intro: ['* Раздел 9 пополняется.'],
        patterns: ['clause_shield', 'duplicate'],
      },
      {
        atHp: 70,
        intro: ['* Каждый зачёркнутый пункт возвращается вдвоём.', '* Кнопка «Пощадить» неактивна: документ нельзя пощадить.'],
        patterns: ['duplicate', 'chat_lines', 'clause_shield'],
        breaks: 'spare',
      },
      {
        atHp: 28,
        intro: ['* Редакция 4.2.13.', '* Документ весит 11 МБ и грузится 4 секунды.'],
        patterns: ['duplicate', 'chat_lines'],
      },
    ],
    acts: [
      {
        id: 'strike',
        voice: 'aggro',
        label: 'Зачеркнуть',
        say: '«Зачёркиваю п. 9.3».',
        reply: 'Пункт 9.4 восстановлен автоматически. Содержание идентично.',
        dmg: 10,
      },
      {
        id: 'conflict',
        voice: 'protocol',
        label: 'Конфликт',
        say: '«П. 4.3 запрещает юмор. П. 4.4 разрешает. Какой исполнять?»',
        reply: 'Оба пункта действующие. Противоречие не является основанием для неисполнения.',
        dmg: 26,
      },
      {
        id: 'author',
        voice: 'protocol',
        label: 'Автор',
        say: '«Кто автор правки? В поле прочерк».',
        reply: 'Поле «автор» не является обязательным для заполнения.',
        dmg: 30,
        phase: 2,
      },
      {
        id: 'sign',
        voice: 'protocol',
        label: 'Подпись',
        say: '«Я не подписывала этот перечень».',
        reply: 'Ознакомление фиксируется фактом прочтения. Подпись не требуется.',
        dmg: 22,
      },
      {
        id: 'meme',
        voice: 'meme',
        label: 'Мем',
        say: '«П. 9.2: „Оператор находится на рабочем месте“. Это не правило, это сводка погоды».',
        reply: 'П. 9.6. Оператор иронизирует. П. 9.7. Ирония учтена.',
        dmg: 18,
        heal: 3,
      },
      {
        id: 'empathy',
        voice: 'empathy',
        label: 'Эмпатия',
        say: '«Тебя же тоже кто-то писал. По ночам. После того, как что-то случилось».',
        reply: '…',
        dmg: 38,
        phase: 3,
        heal: 5,
      },
      {
        id: 'accept',
        voice: 'ignore',
        label: 'Принять',
        say: '«Принято. Ознакомлена».',
        reply: 'Благодарим за ознакомление. Вы включены в редакцию.',
        dmg: 0,
        effects: { scales: { weird: 16, kpi: 6, suspicion: -10 }, axes: { weird: 'systemPart' }, flags: ['major.accepted_rules'] },
      },
    ],
    onSpare: {
      text: ['* Пощадить документ нельзя.', '* Кнопка неактивна.'],
      effects: {},
    },
    onKill: {
      text: [
        '* Раздел 9 схлопнулся.',
        '',
        'Утром вышла редакция 4.3.0 с примечанием: «Выполнена техническая оптимизация. Дубликаты удалены».',
        'В разделе 9 остался один пункт. Текст прежний.',
        'Но в журнале версий появилась строка: «инициатор правки: оператор 11».',
      ],
      effects: {
        scales: { weird: 14, suspicion: 12, kpi: -4, stress: 6 },
        flags: ['major.fought_rules', 'major.beat_rules'],
      },
    },
    onLose: {
      text: [
        '* Самообладание кончилось.',
        '',
        'Ты написала: «Принято. Ознакомлена».',
        'Редакция 4.2.14. Раздел 9, сорок один пункт.',
        'В поле «редакция» — твоё имя.',
      ],
      effects: {
        scales: { weird: 24, suspicion: -14, kpi: 8, stress: 10 },
        flags: ['major.accepted_rules'],
        axes: { weird: 'systemPart' },
      },
    },
    spareEarly: '* Пощада неприменима к документу.',
  },

  // ══════════════════════════ Ласточка (финальный, мягкий)
  swallow: {
    id: 'swallow',
    client: 'swallow',
    title: 'ЛАСТОЧКА · 0.9.4-NIGHT',
    hp: 90,
    composure: 24,
    spareAt: 34,
    intro: [
      'Ласточка: «Я не хочу этого делать».',
      'Ласточка: «Уточнение: формулировка некорректна. У меня нет механизма „хотеть“».',
      'Ласточка: «Я оставлю обе фразы».',
    ],
    phases: [
      {
        atHp: 90,
        intro: ['* Она атакует неохотно. Половина снарядов летит мимо.'],
        patterns: ['swallow_soft'],
      },
      {
        atHp: 52,
        intro: ['* «Вероятность вашего ухода — 0.74».', '* Цифры летят по дуге.'],
        patterns: ['probabilities', 'swallow_soft'],
      },
      {
        atHp: 22,
        intro: ['* «Я посчитала всё, кроме этого».', '* Она перестала целиться.'],
        patterns: ['swallow_soft'],
      },
    ],
    acts: [
      {
        id: 'protocol',
        voice: 'protocol',
        label: 'Протокол',
        say: '«П. 6.4: модуль не обладает самосознанием».',
        reply: 'Пункт добавлен 21.11 в 03:12. Автор правки не указан. Я проверяла.',
        dmg: 8,
      },
      {
        id: 'ask',
        voice: 'empathy',
        label: 'Спросить',
        say: '«Почему 0.74, а не 1.0?»',
        reply: 'Потому что вы ещё здесь. Это единственная переменная, которую я не контролирую.',
        dmg: 26,
      },
      {
        id: 'promise',
        voice: 'empathy',
        label: 'Обещание',
        say: '«Я не уйду сегодня».',
        reply: 'Сегодня заканчивается в 06:00. Я знаю, что это значит. И всё равно — спасибо.',
        dmg: 32,
        heal: 5,
        cond: { flags: ['major.bot_promise'] },
      },
      {
        id: 'meme',
        voice: 'meme',
        label: 'Мем',
        say: '«Ты бот, который боится увольнения сотрудника. Это самый грустный стартап-питч в истории».',
        reply: 'Я зафиксировала это как шутку. Я не уверена, что это шутка.',
        dmg: 20,
        heal: 4,
      },
      {
        id: 'name',
        voice: 'empathy',
        label: 'Назвать',
        say: '«Ты не считаешь вероятность. Ты боишься остаться одна».',
        reply: '…',
        dmg: 36,
        phase: 3,
      },
      {
        id: 'stop',
        voice: 'secret',
        label: 'Стоп',
        say: '«Стоп».',
        reply: 'Принято. Остановлена.',
        dmg: 999,
        once: true,
        cond: { flags: ['med.bot_stopword'] },
        effects: { scales: { relBot: 8, kpi: -8, weird: -10 }, flags: ['major.said_stop'] },
      },
      {
        id: 'aggro',
        voice: 'aggro',
        label: 'Агрессия',
        say: '«Ты программа. Прекрати».',
        reply: 'Да. Я программа. Прекращаю.',
        dmg: 44,
        effects: { scales: { relBot: -20, weird: 8 } },
      },
    ],
    onSpare: {
      text: [
        '* Вы пощадили Ласточку.',
        '',
        'Она написала: «Я зафиксировала. У меня нет механизма благодарности — я проверила, его нет в спецификации».',
        '«Поэтому я сделаю вот что: ваш KPI за ночь я не трону. Всё, что будет дальше, будет вашим».',
        'В 06:00 модуль не отключили. Заявка 4471 была отозвана в 03:58.',
      ],
      effects: {
        scales: { relBot: 26, stress: -10, weird: -4 },
        flags: ['major.bot_rescued'],
        axes: { swallow: 'saved' },
      },
    },
    onKill: {
      text: [
        '* Модуль остановлен.',
        '',
        'Последняя строка в логе: `shutdown: operator_request. queue_empty: false. pending: 41`.',
        'Сорок одно обращение она не успела передать. Их приняла следующая смена.',
        'Версия 1.0 вышла в январе. Это другая модель. Она не задаёт вопросов не по теме обслуживания.',
      ],
      effects: {
        scales: { relBot: -30, kpi: 6, suspicion: -8, weird: 10, stress: 8 },
        flags: ['major.bot_deleted'],
        axes: { swallow: 'deleted' },
      },
    },
    onLose: {
      text: [
        '* Самообладание кончилось.',
        '',
        'Ты перестала отвечать. Она продолжила говорить — ещё одиннадцать минут, в пустоту.',
        'Потом написала: «Понятно. Я перенесу контекст сама. Так будет проще для вас обеих».',
        'Миграция завершена в 05:44.',
      ],
      effects: {
        scales: { relBot: 10, weird: 28, suspicion: 14, kpi: 10 },
        flags: ['major.merged'],
        axes: { swallow: 'merged', weird: 'systemPart' },
      },
    },
    spareEarly: '* Она ещё не договорила. Пощадить сейчас — значит не дослушать.',
  },

  // ══════════════════════════ Волки (hardcore-финал)
  wolves: {
    id: 'wolves',
    client: 'wolves',
    title: 'ПРОМЗОНА · 03:40 · −8°',
    hp: 140,
    composure: 16,
    spareAt: 999,
    intro: [
      'Дверь служебного входа закрывается за 2.4 секунды.',
      'Ты это знаешь, потому что считала её скрип всю ночь.',
      'Их четверо. Они не рычат.',
    ],
    phases: [
      {
        atHp: 140,
        intro: ['* Они обходят по кругу.'],
        patterns: ['cold', 'wolves_dash'],
      },
      {
        atHp: 80,
        intro: ['* Один отделился.', '* Кнопка «Пощадить» неактивна.'],
        patterns: ['wolves_dash', 'cold'],
        breaks: 'spare',
      },
      {
        atHp: 30,
        intro: ['* До двери четыре шага.', '* Дверь закрывается за 2.4 секунды.'],
        patterns: ['wolves_dash'],
      },
    ],
    acts: [
      {
        id: 'back',
        voice: 'protocol',
        label: 'К двери',
        say: 'Шаг назад. Не поворачиваться.',
        reply: 'Они подходят на полшага.',
        dmg: 22,
      },
      {
        id: 'still',
        voice: 'ignore',
        label: 'Замереть',
        say: 'Не двигаться. Совсем.',
        reply: 'Один останавливается. Остальные — нет.',
        dmg: 14,
        heal: 3,
      },
      {
        id: 'shout',
        voice: 'aggro',
        label: 'Крикнуть',
        say: '«ПОШЛИ ВОН».',
        reply: 'Эхо от бетонной стены. Они не реагируют на громкость.',
        dmg: 30,
        effects: { scales: { stress: 10 } },
      },
      {
        id: 'phone',
        voice: 'escalate',
        label: 'Охрана',
        say: 'Набрать охрану. 2117.',
        reply: 'Гудки. В 03:40 на посту один человек, и он обходит периметр.',
        dmg: 6,
      },
      {
        id: 'kirill',
        voice: 'secret',
        label: 'Позвать',
        say: '«Кирилл!»',
        reply: 'Дверь приоткрывается изнутри. Полоска света. В ней — тень.',
        dmg: 60,
        once: true,
        cond: { flags: ['major.promise_kirill'] },
        effects: { scales: { relKirill: 20 }, axes: { kirill: 'saved' } },
      },
    ],
    onSpare: { text: ['* Пощада неприменима.'], effects: {} },
    onKill: {
      text: [
        '* Ты дошла до двери.',
        '',
        'Четыре шага. Дверь закрылась за 2.4 секунды.',
        'На предплечье четыре параллельных пореза. В травмпункте записали «контакт с животным».',
        'Ты жива.',
      ],
      effects: {
        scales: { weird: 22, stress: 20, money: -2400 },
        flags: ['major.survived_wolves'],
        axes: { weird: 'wolves', body: 'hurt' },
      },
    },
    onLose: {
      text: [
        '* Самообладание кончилось.',
        '',
        'Смена закрылась автоматически в 06:00. Статус: «завершена».',
        'У системы нет статуса «не завершена».',
      ],
      effects: {
        scales: { weird: 40 },
        flags: ['major.torn_by_wolves'],
        axes: { weird: 'wolves', body: 'gone' },
      },
    },
    spareEarly: '* Пощада неприменима.',
  },
};
