import type { Dialogue } from '../types';

/**
 * СМЕНА 2 — «KPI».
 * Акт II-A: ставки растут с денег на репутацию. Возвращается Валерий Петрович
 * (отложенное последствие смены 1), приходит Марина с юридическими требованиями,
 * и в 02:14 начинается первый боссфайт — Клиент-Легенда.
 */

export const SHIFT2: Dialogue[] = [
  // ───────────── Валерий Петрович возвращается
  {
    id: 'd2_valery_back',
    client: 'valery',
    shift: 2,
    order: 1,
    topic: 'Повторное обращение',
    returnOf: 'd1_valery',
    entry: 'a',
    cond: { flags: ['med.quickfix_valery'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'это опять я. улитка умерла', typing: 1300 },
          { text: 'мне вчера сказали перезагрузить. я перезагрузил. 11 раз', delay: 700, typing: 1500 },
          { kind: 'photo', photo: 'speedtest 0.4 Мбит/с', text: 'вот', delay: 800 },
        ],
        choices: [
          {
            id: 'v2_own',
            voice: 'empathy',
            text: 'Это была моя ошибка вчера — я дала быстрый ответ вместо решения. Сейчас исправлю: переключаю вас на свободный канал.',
            effects: { scales: { kpi: 4, trust: 15, stress: 3, suspicion: 4 }, flags: ['med.fcr1', 'major.owned_mistake'], aht: 70 },
            why: 'Признание ошибки оператором — отдельная пометка в QA («самодискредитация бренда»). Клиент при этом становится лояльнее, чем был до ошибки. Эти две записи никогда не встречаются в одном отчёте.',
            resolve: 'resolved',
          },
          {
            id: 'v2_fix',
            voice: 'protocol',
            text: 'Вижу перегрузку канала. Переключаю вас на 5 ГГц. Проверьте скорость через минуту.',
            effects: { scales: { kpi: 6, trust: 5 }, flags: ['med.fcr1'], aht: 48 },
            why: 'Повторное обращение бьёт по FCR задним числом: вчерашний «решённый» диалог пересчитан в «нерешённый». Один быстрый ответ стоил минус трёх пунктов KPI с отсрочкой в сутки.',
            resolve: 'resolved',
          },
          {
            id: 'v2_blame',
            voice: 'aggro',
            text: 'Одиннадцать раз перезагружать не требовалось. Достаточно одного.',
            effects: { scales: { trust: -18, kpi: -5, suspicion: 7, stress: 5 }, flags: ['major.valery_enemy'] },
            why: 'Клиент, пришедший с доказательством, получил замечание. Он уйдёт писать отзыв. Отзыв дойдёт до Руслана к концу смены.',
            resolve: 'complaint',
          },
          {
            id: 'v2_bot',
            voice: 'secret',
            text: '(взять формулировку у Ласточки)',
            cond: { flags: ['med.bot_on'] },
            effects: { scales: { kpi: 9, trust: 10, relBot: 6, suspicion: 8, weird: 3 }, flags: ['med.used_bot_answer', 'med.fcr1'], aht: 20 },
            why: 'П. 6.3 требует проверять сгенерированный ответ. Ты не проверила — он был идеален. Система отметила ответ как «нетипичный для оператора».',
            resolve: 'resolved',
          },
        ],
        onTimeout: { scales: { trust: -10, kpi: -6 }, resolve: 'complaint' },
      },
    },
  },

  // ───────────── Марина: юридическое давление
  {
    id: 'd2_marina',
    client: 'marina',
    shift: 2,
    order: 2,
    topic: 'Перерасчёт за месяц',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Добрый вечер. Месяц без связи. Требую перерасчёт и письменный ответ.', typing: 1500 },
          { kind: 'file', file: { name: 'pretenziya_lastochka.pdf', size: '248 КБ' }, delay: 800 },
          { text: 'Основание — ст. 29 ЗоЗПП. Срок ответа 10 дней. Скриншоты приложены.', delay: 700, typing: 1400 },
        ],
        choices: [
          {
            id: 'm_calc',
            voice: 'protocol',
            text: 'Добрый вечер. Перерасчёт за период отсутствия услуги — ваше право. Считаю: 27 дней × 21,3 ₽ = 575,10 ₽. Зачислю на лицевой счёт в течение суток.',
            hint: 'цифры на месте',
            effects: { scales: { kpi: 9, trust: 14 }, flags: ['med.fcr3', 'med.marina_respect'], aht: 85 },
            why: 'Конкретная сумма вместо «мы рассмотрим» снимает 80% претензий. Это единственный случай, когда регламент, закон и здравый смысл говорят одно и то же.',
            resolve: 'resolved',
          },
          {
            id: 'm_script',
            voice: 'protocol',
            text: 'Ваше обращение зарегистрировано. Ответ будет предоставлен в установленный законом срок.',
            effects: { scales: { kpi: 3, trust: -12, suspicion: -2 }, flags: ['med.marina_angry'], aht: 16 },
            why: 'Безупречно по скрипту, AHT 16 секунд. Марина — юрист по образованию и знает, что эта формула означает «ничего не будет». Она вернётся в смену 3.',
            resolve: 'resolvedSlow',
          },
          {
            id: 'm_emp',
            voice: 'empathy',
            text: 'Месяц без связи — это много. Я вас понимаю и не буду тянуть: перерасчёт 575,10 ₽, зачислю сегодня. Письменный ответ придёт на почту.',
            effects: { scales: { kpi: 7, trust: 18, stress: -2 }, flags: ['med.fcr3', 'med.marina_respect', 'minor.warm3'], aht: 92 },
            why: 'Эмпатия + цифра. Марина снимет претензию и напишет благодарность — редчайший исход для обращения с приложенной досудебной.',
            resolve: 'thanks',
          },
          {
            id: 'm_esc',
            voice: 'escalate',
            text: 'Претензии с юридическими требованиями передаются супервизору. Передаю.',
            effects: { scales: { kpi: -2, trust: 2, relTeam: -6, suspicion: 3 }, flags: ['med.esc_marina'], aht: 25 },
            why: 'П. 5.1 прямо разрешает: «юридические требования». П. 5.2 так же прямо наказывает за долю эскалаций выше 5%. Оба пункта активны. Выбран один — отвечать придётся по второму.',
            resolve: 'escalated',
          },
          {
            id: 'm_aggro',
            voice: 'aggro',
            text: 'Связь отсутствовала 27 дней, а не месяц. Претензия составлена с ошибкой в сроках.',
            effects: { scales: { trust: -20, kpi: -6, suspicion: 9, stress: 7 }, flags: ['major.marina_war'] },
            why: 'Ты поправила юриста в его же области. Марина теперь пишет не претензию, а жалобу в Роскомнадзор — и копию в чат отдела.',
            resolve: 'complaint',
          },
        ],
        onTimeout: { scales: { trust: -12, kpi: -7 }, resolve: 'complaint' },
      },
    },
  },

  // ───────────── Глеб: логическая задача с таймером
  {
    id: 'd2_gleb',
    client: 'gleb',
    shift: 2,
    order: 3,
    topic: 'Терминал не видит сеть',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте. Терминал оплаты не видит сеть. Пекарня открывается в 6:00, без терминала я не открою.', typing: 1500 },
          { text: 'Роутер горит зелёным. Интернет на телефоне через этот же вайфай работает.', delay: 700, typing: 1300 },
        ],
        choices: [
          {
            id: 'g_q1',
            voice: 'protocol',
            text: 'Терминал подключён по Wi-Fi или по кабелю?',
            hint: 'сузить область',
            effects: { scales: { kpi: 2 }, flags: ['minor.gleb_q1'], aht: 20 },
            why: 'Правильный первый вопрос: телефон работает, значит канал жив — проблема в сегменте терминала. Диагностика сужена с десяти причин до двух.',
            goto: 'b',
          },
          {
            id: 'g_reboot',
            voice: 'ignore',
            text: 'Перезагрузите роутер и терминал.',
            effects: { scales: { kpi: 1, trust: -6 }, flags: ['minor.gleb_blind'], aht: 12 },
            why: '«Перезагрузите» — ответ, который закрывает 40% обращений и злит остальные 60%. Здесь он из вторых: Глеб уже перезагрузил всё дважды.',
            goto: 'b_annoyed',
          },
          {
            id: 'g_emp',
            voice: 'empathy',
            text: 'До шести успеем. Скажите: терминал по Wi-Fi или по проводу?',
            effects: { scales: { kpi: 2, trust: 7, stress: -1 }, flags: ['minor.gleb_q1', 'minor.warm4'], aht: 22 },
            why: '«Успеем» — обещание. П. 3.4 запрещает обещать то, что не можешь исполнить; п. 3.5 требует называть сроки. Пункты противоречат друг другу, и ты выбрала человеческий.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'По вайфаю. Сеть выбрана, пароль принял, а оплаты не проходят. Пишет «нет связи с банком».', typing: 1600 },
        ],
        choices: [
          {
            id: 'gb_right',
            voice: 'protocol',
            text: 'Понятно. Терминал подключился к гостевой сети — в ней закрыт порт 443 наружу. Переподключите его к основной: «Pekarnya_5G», не «Pekarnya_guest».',
            hint: 'это и есть ответ',
            effects: { scales: { kpi: 11, trust: 16 }, flags: ['med.fcr4', 'med.gleb_saved'], aht: 70 },
            why: 'Вывод собран из трёх фактов: телефон работает, пароль принят, банк недоступен. Значит сеть есть, а наружу её не пускают — гостевой сегмент. FCR закрыт.',
            resolve: 'resolved',
          },
          {
            id: 'gb_wrong',
            voice: 'protocol',
            text: 'Вероятно, проблема на стороне банка. Обратитесь в их поддержку.',
            effects: { scales: { kpi: -4, trust: -14, stress: 3 }, flags: ['med.gleb_lost'], aht: 18 },
            why: 'Переадресация к другому оператору — классический способ улучшить свой AHT за счёт чужого. Глеб не откроется в шесть. Он напишет об этом отзыв в 6:05.',
            resolve: 'abandoned',
          },
          {
            id: 'gb_esc',
            voice: 'escalate',
            text: 'Передам в технический отдел, с вами свяжутся.',
            effects: { scales: { kpi: -5, trust: -8, relTeam: -4 }, flags: ['minor.esc2'], aht: 24 },
            why: 'Технический отдел работает с 9:00. Пекарня открывается в 6:00. Эскалация здесь — вежливая форма отказа.',
            resolve: 'escalated',
          },
          {
            id: 'gb_bot',
            voice: 'secret',
            text: '(Ласточка уже нашла: гостевая сеть, закрыт 443)',
            cond: { flags: ['med.bot_on'] },
            effects: { scales: { kpi: 10, trust: 14, relBot: 8, suspicion: 6 }, flags: ['med.fcr4', 'med.gleb_saved', 'med.used_bot_answer'], aht: 14 },
            why: 'Ласточка решила задачу за 40 мс по трём фактам — ровно так же, как решила бы ты, только быстрее. Вопрос «зачем тогда я» задаёт себе каждый оператор на третий месяц.',
            resolve: 'resolved',
          },
        ],
        onTimeout: { scales: { trust: -10, kpi: -5 }, resolve: 'abandoned' },
      },
      b_annoyed: {
        id: 'b_annoyed',
        incoming: [
          { text: 'Я перезагрузил. Дважды. До вас.', typing: 1200 },
          { text: 'Терминал по вайфаю. Пишет «нет связи с банком».', delay: 600 },
        ],
        choices: [
          {
            id: 'gba_right',
            voice: 'protocol',
            text: 'Извините. Терминал сидит в гостевой сети — там закрыт выход наружу. Переподключите его к «Pekarnya_5G».',
            effects: { scales: { kpi: 8, trust: 9 }, flags: ['med.fcr4', 'med.gleb_saved'], aht: 62 },
            why: 'Решение верное, но первая реплика стоила доверия. В CSAT это будет 4 из 5 вместо 5 из 5 — и премия считается именно по этой разнице.',
            resolve: 'resolved',
          },
          {
            id: 'gba_wrong',
            voice: 'ignore',
            text: 'Тогда проблема на стороне банка.',
            effects: { scales: { kpi: -5, trust: -16 }, flags: ['med.gleb_lost'], aht: 10 },
            why: 'Два коротких ответа подряд. AHT по диалогу — 22 секунды, лучший в смене. Пекарня не откроется.',
            resolve: 'abandoned',
          },
        ],
      },
    },
  },

  // ───────────── Вложение (хоррор-триггер по выбору)
  {
    id: 'd2_anon_attach',
    client: 'anon',
    shift: 2,
    order: 4,
    topic: 'Без темы',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'операторская смена 14.11', typing: 2400 },
          { kind: 'file', file: { name: 'smena_14_11.log', size: '4 байта' }, delay: 1400 },
          { text: 'откройте', delay: 1600, typing: 2000 },
        ],
        choices: [
          {
            id: 'an_open',
            voice: 'ignore',
            text: 'Открыть вложение.',
            hint: 'п. 7.3 против, п. 7.4 за',
            effects: { scales: { weird: 22, suspicion: 10, stress: 8 }, flags: ['major.opened_attachment'] },
            why: 'П. 7.3: «вложения из непроверенных источников не открывать». П. 7.4: «обращения с незарегистрированных номеров обрабатывать на общих основаниях». Оба активны. Ты выбрала 7.4 — и теперь в системе есть событие, которого в системе быть не должно.',
            horror: 'attachment',
          },
          {
            id: 'an_ignore',
            voice: 'protocol',
            text: 'Обращение не содержит вопроса по услугам связи. Закрываю.',
            effects: { scales: { kpi: 3, weird: 4, suspicion: -2 }, flags: ['med.refused_attachment'], aht: 8 },
            why: 'П. 7.3 исполнен. Диалог закрыт за 8 секунд. Файл остался в системе: он открывается сам в смену 4, если «странность» дойдёт до 45.',
            resolve: 'resolved',
          },
          {
            id: 'an_ask',
            voice: 'protocol',
            text: 'Представьтесь, пожалуйста. С кем я разговариваю?',
            effects: { scales: { weird: 11, suspicion: 4 }, flags: ['med.anon_asked'] },
            why: 'П. 2.1 — идентификация. Ответ пришёл через 3 секунды и состоял из твоего собственного табельного номера.',
            goto: 'b',
          },
          {
            id: 'an_report',
            voice: 'escalate',
            text: 'Передать в службу информационной безопасности.',
            effects: { scales: { kpi: 2, suspicion: -8, weird: 6, relTeam: 2 }, flags: ['med.reported_anon'] },
            why: 'Единственный ответ, снижающий подозрение системы: ты сделала ровно то, чего от тебя ждут. ИБ ответит через два дня: «отправитель не идентифицирован, обращение закрыто».',
            resolve: 'escalated',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'оператор 7', typing: 3000, glitch: 'glitch-text' },
          { text: 'нет. извините. оператор 11', delay: 1800, typing: 1600 },
          { text: 'это вы', delay: 1400 },
        ],
        choices: [
          {
            id: 'anb_open',
            voice: 'ignore',
            text: 'Открыть файл.',
            effects: { scales: { weird: 26, suspicion: 12, stress: 11 }, flags: ['major.opened_attachment'] },
            why: 'Табельный номер 11 — твой. Оператор 7 — место Кирилла. Ты открыла файл, зная это.',
            horror: 'attachment',
          },
          {
            id: 'anb_close',
            voice: 'protocol',
            text: 'Закрываю обращение.',
            effects: { scales: { weird: 9, stress: 5, kpi: 1 }, flags: ['med.refused_attachment', 'kirill.asked'] },
            why: 'Диалог закрыт. В перечне правил раскрылся п. 7.6: «Сведения о сотрудниках, не вышедших на смену, не разглашаются». Ты не спрашивала.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Клиент-Легенда → боссфайт
  {
    id: 'd2_legend',
    client: 'legend',
    shift: 2,
    order: 5,
    topic: '47 непрочитанных',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'ДОБРЫЙ ВЕЧЕР', typing: 600 },
          { text: 'Я ПИШУ ВАМ С 22:40', delay: 400 },
          { text: 'МНЕ ОТВЕТИЛИ ЧЕТЫРЕ ОПЕРАТОРА', delay: 400 },
          { text: 'НИ ОДИН НЕ РЕШИЛ', delay: 400 },
          { text: 'Я НЕ УЙДУ', delay: 500 },
          { kind: 'voice', voiceSeconds: 47, delay: 600 },
          { text: 'ВЫ ПРОСЛУШАЛИ?', delay: 900 },
        ],
        choices: [
          {
            id: 'l_calm',
            voice: 'empathy',
            text: 'Прослушала. Вас действительно гоняли по кругу четыре раза. Я останусь с вами до конца.',
            hint: 'начать разговор',
            effects: { scales: { trust: 6, stress: 6 }, flags: ['med.legend_engaged'] },
            why: 'Ты приняла бой на своих условиях. Клиент-Легенда не уходит — с ним можно только договориться или сломаться.',
            boss: 'legend',
          },
          {
            id: 'l_script',
            voice: 'protocol',
            text: 'Здравствуйте. Опишите, пожалуйста, суть обращения одним сообщением.',
            effects: { scales: { kpi: 2, trust: -6, stress: 9 }, flags: ['med.legend_engaged', 'minor.legend_script'] },
            why: 'Просьба к человеку, написавшему 47 сообщений, уложиться в одно. Он напишет ещё 12. Боссфайт начнётся на один удар позже и на один удар злее.',
            boss: 'legend',
          },
          {
            id: 'l_close',
            voice: 'ignore',
            text: 'Закрыть диалог без ответа.',
            effects: { scales: { kpi: -14, trust: -20, stress: -4, suspicion: 12 }, flags: ['major.abandoned_legend'] },
            why: 'П. 5.4: «Оператор не вправе завершить диалог первым». Крупный флаг. Руслан получит уведомление в ту же минуту — и в смену 3 у вас будет разговор.',
            resolve: 'complaint',
          },
          {
            id: 'l_esc',
            voice: 'escalate',
            text: 'Передаю супервизору.',
            effects: { scales: { kpi: -8, trust: -4, relTeam: -8, suspicion: 6 }, flags: ['med.esc_legend'] },
            why: 'Третья эскалация за смену. Доля эскалаций — 22% при норме 5%. Руслан перестанет отвечать на твои сообщения в чате смены.',
            resolve: 'escalated',
          },
        ],
        onTimeout: { scales: { trust: -8, stress: 8 }, goto: 'a' },
      },
    },
  },

  // ───────────── Даша: благодарность (награда за низкий стресс)
  {
    id: 'd2_dasha',
    client: 'dasha',
    shift: 2,
    order: 6,
    topic: 'Просто спасибо',
    entry: 'a',
    cond: { maxScale: { stress: 45 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте! Это не жалоба, не пугайтесь 🙂', typing: 1200 },
          { text: 'Вы в прошлом месяце помогли моей бабушке разобраться с роутером. Она до сих пор рассказывает.', delay: 800, typing: 1600 },
          { kind: 'sticker', sticker: '🧸', delay: 600 },
        ],
        choices: [
          {
            id: 'da_thanks',
            voice: 'empathy',
            text: 'Спасибо. Правда спасибо. Вы не представляете, как это сейчас вовремя.',
            effects: { scales: { stress: -14, trust: 8, kpi: 2, relCat: 5 }, flags: ['med.got_thanks'] },
            why: 'Стресс −14 — больше, чем даёт пятнадцатиминутный перерыв. Низкий стресс открывает комфортные сцены: чай, кот, тишина.',
            resolve: 'thanks',
            comfort: 'cat',
          },
          {
            id: 'da_proto',
            voice: 'protocol',
            text: 'Благодарим за обратную связь! Оцените, пожалуйста, качество обслуживания.',
            effects: { scales: { kpi: 4, stress: -3, trust: -2 }, aht: 12 },
            why: 'П. 5.3 исполнен дословно. На живое «спасибо» ты ответила формой обратной связи. KPI это засчитает.',
            resolve: 'resolved',
          },
          {
            id: 'da_meme',
            voice: 'meme',
            text: 'Бабушка с настроенным роутером — мой личный показатель эффективности. Остальные я игнорирую.',
            effects: { scales: { stress: -11, trust: 12, kpi: -1, suspicion: 2 }, flags: ['med.got_thanks', 'minor.joke5'] },
            why: 'Мем, который держит драму, а не ломает её: шутка про KPI в игре про KPI. Даша поставит 5 звёзд и напишет это в комментарии.',
            resolve: 'thanks',
            comfort: 'cat',
          },
        ],
      },
    },
  },
];
