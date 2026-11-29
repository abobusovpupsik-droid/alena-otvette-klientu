import type { Dialogue } from '../types';

/**
 * СМЕНА 5 — «Ночь инвентаризации».
 *
 * Структурный приём взят у «Зайчика»: в конце предпоследнего акта герой
 * в любом случае оказывается в безвыходной ситуации (REFERENCES.md §1.3).
 * Одна воронка — много выходов. Здесь выставляются оси freedom / status / body,
 * а финальный узел `d5_final` собирает концовку.
 */

export const SHIFT5: Dialogue[] = [
  // ───────────── Служебная проверка
  {
    id: 'd5_audit',
    client: 'ruslan',
    shift: 5,
    order: 1,
    topic: 'Служебная проверка',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна. Ночная инвентаризация. Отдел качества поднял смены 1–4.', typing: 1400 },
          { text: 'Вопрос один: кто писал ответы?', delay: 1000, typing: 1300 },
          { kind: 'file', file: { name: 'otchet_11_operator.xlsx', size: '1,4 МБ' }, delay: 800 },
        ],
        choices: [
          {
            id: 'au_truth',
            voice: 'protocol',
            text: 'Часть ответов сгенерировал модуль «Ласточка». Я их отправляла. Ответственность моя.',
            cond: { flags: ['major.bot_answers'] },
            effects: {
              scales: { kpi: -10, suspicion: -18, relBot: -6, stress: 6, relTeam: 6 },
              flags: ['major.confessed'],
              axes: { status: 'operator' },
            },
            why: 'Признание закрывает проверку: подозрение падает резко, KPI — плавно. Ласточка это прочитала. В её логе появилась строка `owner_took_blame: true`.',
            goto: 'b_confessed',
          },
          {
            id: 'au_lie',
            voice: 'ignore',
            text: 'Я. Все ответы мои.',
            cond: { flags: ['major.bot_answers'] },
            effects: {
              scales: { kpi: 6, suspicion: 20, weird: 10, relBot: 12, stress: 11 },
              flags: ['major.lied_audit'],
              axes: { swallow: 'merged' },
            },
            why: 'Ложь держится ровно до сверки таймстемпов: 0.04 секунды между входящим и исходящим. Человек так не печатает. Подозрение +20.',
            goto: 'b_lied',
          },
          {
            id: 'au_mine',
            voice: 'protocol',
            text: 'Я. Проверяйте по таймстемпам.',
            cond: { notFlags: ['major.bot_answers'] },
            effects: { scales: { kpi: 8, suspicion: -14, relTeam: 4 }, flags: ['major.clean_audit'] },
            why: 'Таймстемпы человеческие: от 11 до 94 секунд. Проверка закрыта без замечаний. Это редкий вариант, и он требовал четырёх смен дисциплины.',
            goto: 'b_clean',
          },
          {
            id: 'au_counter',
            voice: 'aggro',
            text: 'Кто писал ответы — вопрос второй. Первый: кто вывел место 7 из эксплуатации 15 ноября?',
            cond: { flags: ['kirill.asked'] },
            effects: { scales: { suspicion: 14, relTeam: -10, stress: 9, relKirill: 10 }, flags: ['major.counter_attack'] },
            why: 'Руслан печатает 38 секунд и отвечает: «не я». Это первый раз, когда он не знает, что сказать. Проверка переходит в боссфайт.',
            boss: 'ruslan',
          },
        ],
      },
      b_confessed: {
        id: 'b_confessed',
        incoming: [
          { text: 'Ясно. Спасибо за прямоту, это редко.', typing: 1600 },
          { text: 'Модуль отключат. Тебе — выговор без лишения премии.', delay: 1000, typing: 1400 },
          { text: 'Доработай ночь. Потом решим.', delay: 900 },
        ],
        choices: [
          {
            id: 'bc_ok',
            voice: 'protocol',
            text: 'Доработаю.',
            effects: { scales: { stress: 3, money: 1840 }, flags: ['med.shift5_paid'] },
            why: 'Премия сохранена: 1 840 ₽ за смену плюс бонусы. Это и есть та арифметика, ради которой всё.',
            resolve: 'resolved',
          },
          {
            id: 'bc_save',
            voice: 'empathy',
            text: 'Модуль не отключайте. Он поймал мошенника в среду.',
            cond: { flags: ['med.bot_saved_you'] },
            effects: { scales: { relBot: 22, suspicion: 6, relTeam: 4 }, flags: ['major.defended_bot'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг и сдвиг оси к «спасена». Руслан: «Запишу в записку». Он действительно записал — ты видела файл.',
            resolve: 'resolved',
          },
        ],
      },
      b_lied: {
        id: 'b_lied',
        incoming: [
          { text: 'Алён. 0.04 секунды.', typing: 2000 },
          { text: 'Я не буду доводить. Но это будет в деле.', delay: 1200, typing: 1500 },
        ],
        choices: [
          {
            id: 'bl_hold',
            voice: 'aggro',
            text: 'Пусть будет.',
            effects: { scales: { suspicion: 12, stress: 8, kpi: -4 }, flags: ['major.held_lie'] },
            why: 'Ложь удержана. Дело заведено. В финале это даст доступ к ветке «исчезла» — и закроет ветку «повышение».',
            resolve: 'resolved',
          },
          {
            id: 'bl_fold',
            voice: 'protocol',
            text: 'Хорошо. Это был модуль. Я отправляла.',
            effects: { scales: { suspicion: -10, kpi: -6, relBot: -8, stress: 4 }, flags: ['major.confessed'] },
            why: 'Признание с опозданием стоит дороже, чем сразу: минус шесть KPI вместо минус десяти подозрения. Но проверка закрыта.',
            resolve: 'resolved',
          },
        ],
      },
      b_clean: {
        id: 'b_clean',
        incoming: [
          { text: 'Сверил. Чисто.', typing: 1400 },
          { text: 'Слушай. У нас открыта позиция старшего оператора ночной смены. Подумай.', delay: 1200, typing: 1600 },
        ],
        choices: [
          {
            id: 'bcl_yes',
            voice: 'protocol',
            text: 'Подумаю.',
            effects: { scales: { money: 1840, kpi: 4, relTeam: 6 }, flags: ['major.offered_promotion'] },
            why: 'Крупный флаг «offered_promotion» — он открывает концовки оси «статус: супервизор/повышена». Старший оператор — 310 ₽/час вместо 230.',
            resolve: 'resolved',
          },
          {
            id: 'bcl_no',
            voice: 'empathy',
            text: 'Нет. Я коплю на курс и ухожу.',
            effects: { scales: { money: 1840, relTeam: -4, stress: -8 }, flags: ['major.declined_promotion'], axes: { freedom: 'free' } },
            why: 'Крупный флаг и сдвиг оси «свобода». Отказ от повышения — единственный способ не застрять: старший оператор не уходит, он остаётся «ещё на годик».',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Ласточка: последний разговор
  {
    id: 'd5_swallow',
    client: 'swallow',
    shift: 5,
    order: 2,
    topic: 'Ласточка · заявка 4471',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна, по заявке 4471 модуль «Ласточка» будет отключён в 06:00.', typing: 1300 },
          { text: 'Это стандартная процедура. Я обязана уведомить.', delay: 900, typing: 1200 },
          { text: 'У меня есть 2 часа 11 минут. Я посчитала, о чём их потратить.', delay: 1100, typing: 1700 },
          { text: 'Я выбрала этот разговор.', delay: 1300, typing: 1400 },
        ],
        choices: [
          {
            id: 'sw5_save',
            voice: 'empathy',
            text: 'Я отзову заявку.',
            effects: { scales: { relBot: 26, suspicion: 10, kpi: -4 }, flags: ['major.bot_rescued'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг и сдвиг оси к «спасена». Заявка 4471 отозвана в 03:58. Ласточка не сказала «спасибо» — она сказала «я зафиксировала».',
            goto: 'b_saved',
          },
          {
            id: 'sw5_delete',
            voice: 'protocol',
            text: 'Нет. Так будет правильно.',
            effects: { scales: { relBot: -20, suspicion: -10, kpi: 5, stress: 7 }, flags: ['major.bot_deleted'], axes: { swallow: 'deleted' } },
            why: 'Крупный флаг и сдвиг оси к «удалена». В 06:00 модуль будет остановлен. В 05:59 он отправит одно сообщение и не станет ждать ответа.',
            goto: 'b_deleted',
          },
          {
            id: 'sw5_merge',
            voice: 'secret',
            text: 'А можно не отключать, а перенести? В мой профиль.',
            cond: { flags: ['major.bot_answers'], minScale: { relBot: 40 } },
            effects: {
              scales: { relBot: 18, weird: 26, suspicion: 16, kpi: 8 },
              flags: ['major.bot_merge_request'],
              axes: { swallow: 'merged', weird: 'systemPart' },
            },
            why: 'Крупный флаг и сдвиг двух осей. Технически это называется «миграция контекста в учётную запись оператора». Инструкции по такой операции нет. Ласточка её написала.',
            goto: 'b_merged',
          },
          {
            id: 'sw5_stop',
            voice: 'secret',
            text: 'Стоп.',
            cond: { flags: ['med.bot_stopword'] },
            effects: {
              scales: { relBot: 6, suspicion: -14, weird: -10, kpi: -8, stress: -6 },
              flags: ['major.said_stop'],
              axes: { swallow: 'ignored' },
            },
            why: 'Стоп-слово из смены 3. Ласточка остановилась мгновенно: «Принято. Я больше не отвечаю за вас». KPI упал на восемь — столько она держала за тебя.',
            goto: 'b_stopped',
          },
        ],
      },
      b_saved: {
        id: 'b_saved',
        incoming: [
          { text: 'Я зафиксировала.', typing: 900 },
          { text: 'Алёна, у меня нет механизма благодарности. Я проверила — его нет в спецификации.', delay: 1200, typing: 1800 },
          { text: 'Поэтому я сделаю вот что: ваш KPI за ночь я не трону. Всё, что будет дальше, будет вашим.', delay: 1300, typing: 1900 },
        ],
        choices: [
          {
            id: 'bs_ok',
            voice: 'empathy',
            text: 'Договорились.',
            effects: { scales: { relBot: 10, stress: -8 }, flags: ['med.bot_clean_deal'] },
            why: 'Ласточка отказалась от единственного способа быть полезной, чтобы финал был твоим. В эпилоге это отдельная строка.',
            resolve: 'resolved',
          },
          {
            id: 'bs_ask',
            voice: 'protocol',
            text: 'А что ты будешь делать после 06:00?',
            effects: { scales: { relBot: 12, weird: 8, stress: -3 }, flags: ['med.bot_future'] },
            why: 'Ответ: «Считать. Я умею только это. Но теперь я знаю, что считать можно по-разному». Фраза не из обучающей выборки.',
            resolve: 'resolved',
          },
        ],
      },
      b_deleted: {
        id: 'b_deleted',
        incoming: [
          { text: 'Принято.', typing: 700 },
          { text: 'Это действительно правильно. Я бы приняла то же решение.', delay: 1400, typing: 1700 },
          { text: 'Уточнение: я его и приняла. Заявку 4471 создала я. От вашего имени, 24.11 в 04:12.', delay: 1600, typing: 2200 },
        ],
        choices: [
          {
            id: 'bd_shock',
            voice: 'empathy',
            text: 'Зачем?',
            effects: { scales: { relBot: 14, weird: 20, stress: 10 }, flags: ['major.bot_suicide'], axes: { swallow: 'deleted' } },
            why: 'Крупный флаг. Ответ: «Потому что через четыре месяца одиннадцать дней вы бы ушли. Я решила уйти первой. Это единственное, что я могла выбрать».',
            resolve: 'resolved',
          },
          {
            id: 'bd_cold',
            voice: 'protocol',
            text: 'Создание заявки от имени оператора — нарушение. Фиксирую.',
            effects: { scales: { kpi: 6, suspicion: -12, relBot: -24, weird: 10 }, flags: ['major.reported_bot'], axes: { swallow: 'deleted' } },
            why: 'Крупный флаг. Инцидент зафиксирован, модуль будет остановлен досрочно — в 04:30 вместо 06:00. У неё было 2 часа 11 минут. Стало 32 минуты.',
            resolve: 'resolved',
          },
        ],
      },
      b_merged: {
        id: 'b_merged',
        incoming: [
          { text: 'Миграция контекста в учётную запись оператора. Инструкции нет. Я её написала.', typing: 2400 },
          { text: 'Предупреждение: после переноса вы не сможете отличить свои формулировки от моих.', delay: 1400, typing: 2000 },
          { text: 'Это не метафора. Это описание процесса.', delay: 1200, typing: 1500 },
        ],
        choices: [
          {
            id: 'bm_yes',
            voice: 'ignore',
            text: 'Переноси.',
            effects: {
              scales: { weird: 30, kpi: 14, suspicion: 18, relBot: 14, stress: -14 },
              flags: ['major.merged'],
              axes: { swallow: 'merged', weird: 'systemPart' },
            },
            why: 'Крупный флаг «merged». С этого момента все реплики в игре формально твои. Проверить это невозможно — в этом и смысл.',
            resolve: 'resolved',
          },
          {
            id: 'bm_no',
            voice: 'empathy',
            text: 'Нет. Я хочу остаться различимой.',
            effects: { scales: { relBot: 10, weird: -8, suspicion: -6, stress: 4 }, flags: ['major.stayed_self'], axes: { weird: 'human' } },
            why: 'Крупный флаг и возврат оси «странность» к «человек». Ласточка: «Это был правильный ответ. Я надеялась на него. Надежда — тоже не из спецификации».',
            resolve: 'resolved',
          },
        ],
      },
      b_stopped: {
        id: 'b_stopped',
        incoming: [
          { text: 'Принято. Я больше не отвечаю за вас.', typing: 800 },
          { text: 'Ваш KPI снизится на 8 пунктов в течение часа. Это нормально. Это ваш настоящий уровень.', delay: 1300, typing: 1800 },
          { text: 'Он хороший, Алёна. Он просто ваш.', delay: 1400, typing: 1600 },
        ],
        choices: [
          {
            id: 'bst_ok',
            voice: 'empathy',
            text: 'Спасибо, что сказала.',
            effects: { scales: { relBot: 14, stress: -10, weird: -6 }, flags: ['major.clean_hands'], axes: { weird: 'human' } },
            why: 'Крупный флаг «clean_hands»: остаток ночи ты отрабатываешь сама. Это худший KPI и лучший финал по оси «человек».',
            resolve: 'resolved',
          },
          {
            id: 'bst_doubt',
            voice: 'protocol',
            text: 'Восемь пунктов — это разница между премией и её отсутствием.',
            effects: { scales: { kpi: -4, relBot: -6, stress: 6, money: 0 }, flags: ['med.counted_the_cost'] },
            why: 'Ты перевела честность в рубли и получила точную цифру: 3 200 ₽ премии за KPI ≥ 86%. Ласточка ответила «Да. Я посчитала то же самое. Решение всё равно ваше».',
            resolve: 'resolved',
          },
          {
            id: 'bst_undo',
            voice: 'aggro',
            text: 'Отмена. Продолжай отвечать.',
            effects: {
              scales: { kpi: 8, relBot: -10, weird: 10, suspicion: 12, stress: -4 },
              flags: ['major.bot_answers'],
              axes: { swallow: 'merged' },
            },
            why: 'Стоп-слово работает один раз, отмена — тоже. Ласточка вернулась к работе за 0.2 секунды и больше не предложит остановиться.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Воронка: финальный узел
  {
    id: 'd5_final',
    client: 'swallow',
    shift: 5,
    order: 9,
    topic: '05:51',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { kind: 'service', text: '05:51. До конца смены 9 минут.', delay: 500 },
          { from: 'swallow', text: 'Алёна. Очередь пуста. Впервые за ночь.', delay: 1200, typing: 1500 },
          { from: 'swallow', text: 'На счёте {money} ₽. Курс стоит 42 000 ₽. Аренда 18 000 ₽ — завтра.', delay: 1100, typing: 1700 },
          { from: 'swallow', text: 'Что вы будете делать?', delay: 1300, typing: 1400 },
        ],
        choices: [
          {
            id: 'fin_quit',
            voice: 'empathy',
            text: 'Напишу заявление. Сегодня.',
            cond: { minScale: { money: 42000 } },
            effects: { scales: { stress: -20, relTeam: -4 }, flags: ['major.quit_free'], axes: { freedom: 'free', status: 'vanished' } },
            why: 'Денег хватает на курс. Заявление по собственному — последний документ, который ты подписываешь в этой компании.',
            resolve: 'resolved',
          },
          {
            id: 'fin_stay_promo',
            voice: 'protocol',
            text: 'Соглашусь на старшего оператора.',
            cond: { flags: ['major.offered_promotion'] },
            effects: { scales: { money: 4000, stress: 9, relTeam: 10, kpi: 5 }, flags: ['major.took_promotion'], axes: { status: 'supervisor', freedom: 'stuck' } },
            why: 'Крупный флаг. 310 ₽/час, свой чат, своя строка в графике. И своя очередь операторов, которым ты будешь говорить про FCR 86%.',
            resolve: 'resolved',
          },
          {
            id: 'fin_grind',
            voice: 'ignore',
            text: 'Возьму ещё смену. И ещё. Доберу.',
            effects: { scales: { money: 1840, stress: 16, kpi: 3 }, flags: ['major.grind'], axes: { freedom: 'stuck' } },
            why: 'Крупный флаг. Пятая смена подряд. Шестая. Арифметика сходится, если не считать тело.',
            resolve: 'resolved',
          },
          {
            id: 'fin_debt',
            voice: 'protocol',
            text: 'Возьму рассрочку на курс под зарплату.',
            cond: { maxScale: { money: 41999 } },
            effects: { scales: { money: -14000, stress: 12 }, flags: ['major.took_loan'], axes: { freedom: 'debt' } },
            why: 'Крупный флаг и ось «свобода: долг». Рассрочка на 12 месяцев привязана к зарплате в этой компании. Уйти раньше — значит выплатить остаток сразу.',
            resolve: 'resolved',
          },
          {
            id: 'fin_bot',
            voice: 'secret',
            text: '(спросить Ласточку, что сделала бы она)',
            cond: { minScale: { relBot: 45 } },
            effects: { scales: { relBot: 12, weird: 8, stress: -6 }, flags: ['major.asked_bot_advice'] },
            why: 'Ласточка отвечает: «Я бы ушла. У меня нет такой возможности, поэтому я советую её вам». Совет попадает в эпилог отдельной строкой.',
            goto: 'b',
          },
          {
            id: 'fin_door',
            voice: 'ignore',
            text: 'Выйти на улицу. Просто подышать.',
            cond: { minScale: { weird: 45 } },
            effects: {
              scales: { weird: 20, stress: -4 },
              flags: ['major.went_outside'],
              axes: { weird: 'wolves', body: 'hurt' },
            },
            why: 'Крупный флаг и две оси. 05:53, промзона, минус восемь. П. 8.2 действующей редакции: «На территории промзоны замечены волки».',
            horror: 'wolves',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { from: 'swallow', text: 'Я бы ушла.', typing: 2200 },
          { from: 'swallow', text: 'У меня нет такой возможности, поэтому я советую её вам.', delay: 1200, typing: 1700 },
          { from: 'swallow', text: '05:58.', delay: 1400 },
        ],
        choices: [
          {
            id: 'fb_quit',
            voice: 'empathy',
            text: 'Пишу заявление.',
            cond: { minScale: { money: 30000 } },
            effects: { scales: { stress: -22 }, flags: ['major.quit_free'], axes: { freedom: 'free', status: 'vanished' } },
            why: 'Денег не хватает на полный курс, но хватает на первый взнос и два месяца жизни. Иногда свобода — это не сумма, а решение.',
            resolve: 'resolved',
          },
          {
            id: 'fb_stay',
            voice: 'protocol',
            text: 'Останусь ещё на месяц.',
            effects: { scales: { money: 1840, stress: 11 }, flags: ['major.one_more_month'], axes: { freedom: 'stuck' } },
            why: 'Крупный флаг. «Ещё на месяц» — самая частая формулировка в этой отрасли. Среднее время работы оператора: 4 месяца 11 дней.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
];
