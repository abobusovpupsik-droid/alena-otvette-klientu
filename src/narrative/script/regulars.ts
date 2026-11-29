import type { Dialogue } from '../types';

/**
 * ПОСТОЯННЫЕ.
 *
 * Восемь человек, которые возвращаются через всю неделю. Каждый приходит
 * три-четыре раза, и каждый раз помнит, чем кончился прошлый разговор.
 * Это главный источник привязанности: процедурные обращения дают объём,
 * а постоянные — ощущение, что по ту сторону линии живут люди.
 *
 * Память реализована флагами `reg.<имя>.<исход>`: следующий визит выбирает
 * узел по тому, что было в прошлый раз.
 */

export const REGULARS: Dialogue[] = [
  // ══════════════════════════════════════════ ВАЛЕРИЙ ПЕТРОВИЧ
  // Ночи 1 · 3 · 5 · 7. От «вы все там роботы» до «внук тоже в компьютеры пошёл».
  {
    id: 'reg_valery_2',
    client: 'valery',
    shift: 3,
    order: 3,
    topic: 'Опять я',
    returnOf: 'd1_valery',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'здравствуйте. это опять я, Валерий Петрович, гараж на Кетовской', typing: 1400 },
          { text: 'я не жаловаться. у меня работает всё', delay: 700, typing: 1100 },
          { text: 'я хотел спросить: а вы одна там ночью сидите?', delay: 900, typing: 1400, note: { id: 'n_val_alone', cat: 'people' } },
        ],
        choices: [
          {
            id: 'v2_true',
            voice: 'empathy',
            text: 'Нас четверо. И кот. Кот неофициально.',
            effects: { scales: { trust: 9, stress: -4, relTeam: 3 }, flags: ['reg.valery.warm'] },
            why: 'Он ответил: «ну хоть кот». Через минуту: «у меня тоже кот. рыжий, сволочь». С этого момента он будет писать вам, а не «в поддержку».',
            goto: 'b',
          },
          {
            id: 'v2_script',
            voice: 'protocol',
            text: 'Информация о составе смены не разглашается. Есть вопрос по услугам связи?',
            effects: { scales: { kpi: 3, trust: -8 }, flags: ['reg.valery.cold'] },
            why: 'Он написал «понял, извините» и отключился. В следующий раз он не будет спрашивать ничего, кроме дела.',
            resolve: 'resolved',
          },
          {
            id: 'v2_joke',
            voice: 'meme',
            text: 'Одна. Остальные — галлюцинации от недосыпа, но они хорошо работают.',
            effects: { scales: { trust: 11, stress: -6, suspicion: 3 }, flags: ['reg.valery.warm', 'minor.joke_valery'] },
            why: 'Он смеялся так, что было слышно через текст: «хахаха. держитесь там». Эта фраза вернётся в седьмую ночь.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'слушайте. а вы вообще кто по жизни? не в смысле обидеть', typing: 1500 },
          { text: 'просто вы отвечаете не как они обычно', delay: 800, typing: 1300 },
        ],
        choices: [
          {
            id: 'v2b_game',
            voice: 'empathy',
            text: 'Я игру делаю. Это временно, чтобы было на что доделать.',
            effects: { scales: { trust: 14, relTeam: 2, stress: -3 }, flags: ['reg.valery.knows_game'] },
            why: 'Он долго печатал и прислал: «игру. надо же. а я думал их роботы делают». Это запомнится обоим.',
            resolve: 'thanks',
          },
          {
            id: 'v2b_dodge',
            voice: 'protocol',
            text: 'Оператор линии поддержки.',
            effects: { scales: { kpi: 2, trust: -2 } },
            why: 'Честный и пустой ответ. Он больше не спросит — такие вопросы задают один раз.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_valery_3',
    client: 'valery',
    shift: 5,
    order: 5,
    topic: 'Вопрос не по связи',
    returnOf: 'reg_valery_2',
    entry: 'a',
    cond: { flags: ['reg.valery.warm'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'добрый вечер. у меня всё работает, я по другому поводу', typing: 1300 },
          { text: 'внук сказал, что хочет в это ваше. в разработку игр', delay: 900, typing: 1600 },
          { text: 'я ему говорю — иди на нормальную специальность. а он мне — дед, ты в девяностые модем настраивал, ты поймёшь', delay: 1000, typing: 2000, note: { id: 'n_val_grandson', cat: 'people' } },
          { text: 'я не понимаю. но я не хочу ему мешать. что ему сказать?', delay: 900, typing: 1500 },
        ],
        choices: [
          {
            id: 'v3_support',
            voice: 'empathy',
            text: 'Скажите, что это долго и чаще всего бесплатно. И что вы всё равно за него.',
            effects: { scales: { trust: 16, stress: -7, relTeam: 2 }, flags: ['reg.valery.grandson_yes'] },
            why: 'Он ответил: «так и скажу». Потом добавил: «а вы почему знаете про бесплатно». Вы не стали объяснять.',
            resolve: 'thanks',
          },
          {
            id: 'v3_honest',
            voice: 'empathy',
            text: 'Я сама этим занимаюсь. Денег нет, времени нет, бросить не могу. Пусть пробует.',
            effects: { scales: { trust: 20, stress: -9 }, flags: ['reg.valery.grandson_yes', 'reg.valery.knows_game'] },
            why: 'Валерий Петрович: «вот оно что». И через минуту: «я его к вам не пришлю, не бойтесь. но спасибо».',
            resolve: 'thanks',
          },
          {
            id: 'v3_off',
            voice: 'protocol',
            text: 'Это не входит в компетенцию поддержки. Если по связи вопросов нет, я закрою обращение.',
            effects: { scales: { kpi: 4, trust: -14 }, flags: ['reg.valery.cold'] },
            why: 'Он написал «конечно, извините» — третий раз за неделю. Больше он ни о чём не спросит.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_valery_4',
    client: 'valery',
    shift: 7,
    order: 4,
    topic: 'Последний раз',
    returnOf: 'reg_valery_3',
    entry: 'a',
    cond: { flags: ['reg.valery.warm'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'здравствуйте. у меня ничего не сломалось', typing: 1200 },
          { text: 'я просто посмотрел — у вас сегодня последняя ночь в этом месяце?', delay: 900, typing: 1400 },
          { text: 'я к тому, что если вы уйдёте, я не узнаю', delay: 1000, typing: 1500, note: { id: 'n_val_last', cat: 'warm' } },
        ],
        choices: [
          {
            id: 'v4_tell',
            voice: 'empathy',
            text: 'Если уйду — доделаю игру. Если доделаю — выложу. Найдёте по фамилии: Сомова.',
            effects: { scales: { trust: 18, stress: -8 }, flags: ['major.valery_knows_name', 'reg.valery.goodbye'] },
            why: 'Крупный флаг. Он записал. Буквально: «записал на бумажке, у меня тут всегда бумажка». Это попадёт в эпилог.',
            resolve: 'thanks',
          },
          {
            id: 'v4_stay',
            voice: 'protocol',
            text: 'Я никуда не ухожу.',
            effects: { scales: { trust: 6, stress: 4 }, flags: ['reg.valery.goodbye'] },
            why: 'Он ответил «вот и хорошо». Вы не знали, правда это или нет, когда писали.',
            resolve: 'resolved',
          },
          {
            id: 'v4_quiet',
            voice: 'empathy',
            text: 'Я тоже не узнаю, как у вас. Так это и работает.',
            effects: { scales: { trust: 14, stress: -5, weird: 3 }, flags: ['reg.valery.goodbye'] },
            why: 'Он долго не отвечал, потом прислал: «держитесь там». Ровно те же слова, что и в третью ночь.',
            resolve: 'thanks',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ НИНА СТЕПАНОВНА
  // Ночи 1 · 4 · 6. Тёплая линия, которая не про интернет.
  {
    id: 'reg_nina_2',
    client: 'nina',
    shift: 4,
    order: 6,
    topic: 'Телевизор показывает полосы',
    returnOf: 'd1_nina',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёночка, это Нина Степановна. Ты меня помнишь?', typing: 1900 },
          { text: 'У меня телевизор полосами пошёл. Но я не из-за этого', delay: 1000, typing: 1700 },
          { text: 'Я узнать хотела, поела ли ты', delay: 900, typing: 1200, note: { id: 'n_nina_eat', cat: 'warm' } },
        ],
        choices: [
          {
            id: 'n2_yes',
            voice: 'empathy',
            text: 'Поела. Правда поела. Давайте полосы посмотрим.',
            effects: { scales: { trust: 14, stress: -10, relCat: 3 }, flags: ['reg.nina.warm'] },
            why: 'Она ответила «вот и умница» и только потом стала рассказывать про телевизор. Порядок важен именно такой.',
            goto: 'b',
          },
          {
            id: 'n2_no',
            voice: 'empathy',
            text: 'Нет. С шести вечера ничего.',
            effects: { scales: { trust: 18, stress: -12 }, flags: ['reg.nina.warm', 'reg.nina.honest'] },
            why: 'Она отругала вас три сообщения подряд, по-настоящему, с «ну куда это годится». Это самое тёплое, что случится за ночь.',
            goto: 'b',
          },
          {
            id: 'n2_work',
            voice: 'protocol',
            text: 'Спасибо за беспокойство. Опишите, пожалуйста, что именно с телевизором.',
            effects: { scales: { kpi: 3, trust: -4, stress: 2 } },
            why: 'Вежливо и ровно. Она поняла, что вы на работе, и больше не спросит про еду.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Полосы такие, разноцветные, и звук есть', typing: 1700 },
          { text: 'Я ничего не трогала. Хотя нет. Я пылесосила', delay: 900, typing: 1400 },
        ],
        choices: [
          {
            id: 'n2b_fix',
            voice: 'protocol',
            text: 'Значит, кабель от приставки отошёл при уборке. Посмотрите сзади — толстый провод с квадратным разъёмом. Вставьте плотно.',
            effects: { scales: { kpi: 8, trust: 14 }, flags: ['reg.nina.fixed'] },
            why: 'Через четыре минуты: «Заработало! Алёночка, ты волшебница». Это обращение закрыто правильно и по делу.',
            resolve: 'thanks',
          },
          {
            id: 'n2b_master',
            voice: 'escalate',
            text: 'Оформлю заявку на мастера, он придёт и посмотрит.',
            effects: { scales: { kpi: -4, trust: 4 } },
            why: 'Мастер придёт в четверг с 14 до 18 и вставит кабель обратно. Это будет стоить ей дня ожидания, а компании — выезда.',
            resolve: 'escalated',
          },
        ],
      },
    },
  },
  {
    id: 'reg_nina_3',
    client: 'nina',
    shift: 6,
    order: 4,
    topic: 'Серёженька',
    returnOf: 'reg_nina_2',
    entry: 'a',
    cond: { flags: ['reg.nina.warm'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёночка. Он позвонил', typing: 2100 },
          { text: 'Серёженька. Сам. В воскресенье', delay: 1000, typing: 1300 },
          { text: 'Я ничего ему не говорила, как мы договаривались', delay: 900, typing: 1500, note: { id: 'n_nina_called', cat: 'warm' } },
          { text: 'Я просто хотела, чтобы ты знала', delay: 900, typing: 1200 },
        ],
        choices: [
          {
            id: 'n3_glad',
            voice: 'empathy',
            text: 'Я рада. Правда рада.',
            effects: { scales: { trust: 16, stress: -14 }, flags: ['major.nina_resolved'] },
            why: 'Крупный флаг. Это единственное обращение за семь ночей, в котором клиенту ничего не нужно.',
            resolve: 'thanks',
            comfort: 'window',
          },
          {
            id: 'n3_ask',
            voice: 'empathy',
            text: 'А вы ему про полосы на телевизоре рассказали?',
            effects: { scales: { trust: 20, stress: -16 }, flags: ['major.nina_resolved', 'reg.nina.joke'] },
            why: 'Она: «Рассказала! И про тебя рассказала. Он говорит — мама, ты в поддержку как в собес ходишь». Вы смеялись вслух, в пустом зале.',
            resolve: 'thanks',
            comfort: 'window',
          },
          {
            id: 'n3_proto',
            voice: 'protocol',
            text: 'Рада за вас. Есть вопросы по услугам связи?',
            effects: { scales: { kpi: 3, trust: -10, stress: 3 } },
            why: 'Она написала «нет, деточка, извини, что отвлекла». Это обращение закрыто за 40 секунд с отличным временем обработки.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ КИРЮХА
  // Ночи 1 · 3 · 6. Подросток, который к концу недели начинает делать своё.
  {
    id: 'reg_kiryuha_2',
    client: 'kiryuha',
    shift: 3,
    order: 6,
    topic: 'лагает',
    returnOf: 'd1_kiryuha',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'здрасьте это опять я', typing: 900 },
          { text: 'у меня пинг двести в катке а вчера был сорок', delay: 600, typing: 1100 },
          { text: 'мама говорит это потому что я много сижу. это же не так работает да', delay: 800, typing: 1500, note: { id: 'n_kir_mama', cat: 'absurd' } },
        ],
        choices: [
          {
            id: 'k2_tech',
            voice: 'protocol',
            text: 'Не так. Посмотри: кто-то дома сейчас качает что-то большое? Фильм, обновление?',
            effects: { scales: { kpi: 4, trust: 7 }, flags: ['reg.kiryuha.tech'] },
            why: 'Через минуту: «брат торрент качает ААААА». Вопрос решён без выезда, без заявки и без маминой теории.',
            goto: 'b',
          },
          {
            id: 'k2_joke',
            voice: 'meme',
            text: 'Технически не так. Но маме это лучше не сообщать — у неё данные из другого источника.',
            effects: { scales: { trust: 12, stress: -5, kpi: -1 }, flags: ['reg.kiryuha.friend'] },
            why: 'Он прислал 🗿 и «вы база». С этого момента он будет писать именно в вашу смену и спрашивать про что угодно.',
            goto: 'b',
          },
          {
            id: 'k2_cold',
            voice: 'protocol',
            text: 'Качество игрового трафика не гарантируется тарифом.',
            effects: { scales: { kpi: 3, trust: -11 }, flags: ['reg.kiryuha.cold'] },
            why: 'Формально верно и бесполезно. Четырнадцатилетний человек запомнил, что поддержка — это стена. Он больше не напишет.',
            resolve: 'resolvedSlow',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'брат торрент качает АААА', typing: 900 },
          { text: 'всё, выключил ему. спасибо', delay: 700 },
          { text: 'а вы правда ночью работаете? это как', delay: 800, typing: 1200 },
        ],
        choices: [
          {
            id: 'k2b_real',
            voice: 'empathy',
            text: 'Днём учусь, ночью тут. Это временно.',
            effects: { scales: { trust: 10, stress: -3 }, flags: ['reg.kiryuha.friend'] },
            why: '«временно» он не прокомментировал. Зато написал «уважение». От четырнадцатилетнего это много.',
            resolve: 'thanks',
          },
          {
            id: 'k2b_short',
            voice: 'protocol',
            text: 'Обычная смена. Спасибо за обращение.',
            effects: { scales: { kpi: 3, trust: 1 } },
            why: 'Закрыто аккуратно. Он поставил четвёрку — честная оценка ровного разговора.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_kiryuha_3',
    client: 'kiryuha',
    shift: 6,
    order: 7,
    topic: 'не по интернету',
    returnOf: 'reg_kiryuha_2',
    entry: 'a',
    cond: { flags: ['reg.kiryuha.friend'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'здрасьте. у меня всё работает', typing: 900 },
          { text: 'я короче игру начал делать. маленькую', delay: 800, typing: 1300 },
          { text: 'про то как чел работает в поддержке и ему пишут всякое', delay: 900, typing: 1600, note: { id: 'n_kir_game', cat: 'people' } },
          { text: 'я у вас идею украл. извините', delay: 800, typing: 1200 },
        ],
        choices: [
          {
            id: 'k3_bless',
            voice: 'empathy',
            text: 'Идея не моя и не твоя. Делай. Только не бросай на середине — середина самая скучная.',
            effects: { scales: { trust: 16, stress: -8, relTeam: 2 }, flags: ['major.kiryuha_dev'] },
            why: 'Крупный флаг. Он ответил «ок». Через две минуты: «а вы свою доделали?». Вы не ответили.',
            goto: 'b',
          },
          {
            id: 'k3_truth',
            voice: 'empathy',
            text: 'Я тоже такую делаю. Серьёзно. Давай ты доделаешь первым, мне будет стыдно и я поднажму.',
            effects: { scales: { trust: 20, stress: -10 }, flags: ['major.kiryuha_dev', 'major.kiryuha_race'] },
            why: 'Крупный флаг. Он согласился на спор. В эпилоге выяснится, кто из вас двоих дошёл до конца.',
            goto: 'b',
          },
          {
            id: 'k3_proto',
            voice: 'protocol',
            text: 'Обращение не относится к услугам связи. Закрываю.',
            effects: { scales: { kpi: 4, trust: -16 }, flags: ['reg.kiryuha.cold'] },
            why: 'Он написал «понял извините» и вышел. Четырнадцатилетний человек показал вам то, что делает, и получил регламент.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'а как вы придумываете что они говорят', typing: 1300 },
          { text: 'у меня они все одинаково говорят. скучно', delay: 800, typing: 1200 },
        ],
        choices: [
          {
            id: 'k3b_note',
            voice: 'empathy',
            text: 'Я записываю. Прямо на работе, за людьми. Потом перечитываю — и они сами начинают говорить по-разному.',
            effects: { scales: { trust: 14, stress: -6 }, flags: ['major.taught_kiryuha'] },
            why: 'Крупный флаг. Вы объяснили подростку собственный метод и впервые назвали его методом, а не привычкой.',
            resolve: 'thanks',
          },
          {
            id: 'k3b_idk',
            voice: 'protocol',
            text: 'Не знаю. Само как-то.',
            effects: { scales: { trust: 5, stress: -2 } },
            why: 'Самый честный ответ, который ничему не учит. Он написал «ну лан».',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ ГЛЕБ · пекарня
  // Ночи 2 · 4 · 7. Маленький бизнес, который может не дожить до февраля.
  {
    id: 'reg_gleb_2',
    client: 'gleb',
    shift: 4,
    order: 3,
    topic: 'Опять касса',
    returnOf: 'd2_gleb',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Добрый вечер. Касса снова не видит банк.', typing: 1300 },
          { text: 'Я проверил сеть — на этот раз всё правильно, основная, не гостевая. Я научился.', delay: 900, typing: 1600 },
          { text: 'Открываемся через четыре часа. Если не пробьёт — третий день подряд в минус.', delay: 900, typing: 1600, note: { id: 'n_gleb_minus', cat: 'people' } },
        ],
        choices: [
          {
            id: 'g2_deep',
            voice: 'protocol',
            text: 'Вижу вашу линию. Сессия терминала висит с 19:40 и не переподключается. Сброшу её со своей стороны — проверьте через минуту.',
            effects: { scales: { kpi: 9, trust: 14 }, flags: ['reg.gleb.saved2'] },
            why: 'Через минуту: «Пробило. Вы вообще понимаете, что вы сейчас сделали». Для него это выручка одного дня.',
            goto: 'b',
          },
          {
            id: 'g2_reboot',
            voice: 'ignore',
            text: 'Перезагрузите терминал и роутер, подождите десять минут.',
            effects: { scales: { kpi: 1, trust: -10, stress: 3 }, flags: ['reg.gleb.failed'] },
            why: 'Он перезагрузил. Не помогло. Он написал «ладно» и отключился — у него оставалось три часа и ни одной идеи.',
            resolve: 'resolvedSlow',
          },
          {
            id: 'g2_esc',
            voice: 'escalate',
            text: 'Передаю в технический отдел, они свяжутся с вами.',
            effects: { scales: { kpi: -5, trust: -8 }, flags: ['reg.gleb.failed'] },
            why: 'Технический отдел работает с девяти. Пекарня открывается в шесть. Эскалация здесь — вежливая форма отказа.',
            resolve: 'escalated',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Пробило. Вы вообще понимаете, что вы сейчас сделали.', typing: 1500 },
          { text: 'Слушайте. У меня к вам вопрос не как к оператору.', delay: 1000, typing: 1400 },
          { text: 'Вам сколько платят за ночь? Просто интересно, сколько стоит то, что вы делаете.', delay: 1000, typing: 1900, note: { id: 'n_gleb_pay', cat: 'system' } },
        ],
        choices: [
          {
            id: 'g2b_tell',
            voice: 'empathy',
            text: '1 840 ₽ за смену. Плюс сто десять за каждое решённое обращение.',
            effects: { scales: { trust: 12, stress: -3, suspicion: 3 }, flags: ['reg.gleb.knows_pay'] },
            why: 'Он не ответил почти минуту. Потом: «понятно». В седьмую ночь он вернётся с предложением.',
            resolve: 'thanks',
          },
          {
            id: 'g2b_dodge',
            voice: 'protocol',
            text: 'Достаточно, чтобы оставаться до утра.',
            effects: { scales: { trust: 8, stress: -2 } },
            why: 'Уклончиво и с достоинством. Он написал «уважаю» и больше не спрашивал.',
            resolve: 'thanks',
          },
        ],
      },
    },
  },
  {
    id: 'reg_gleb_3',
    client: 'gleb',
    shift: 7,
    order: 3,
    topic: 'Предложение',
    returnOf: 'reg_gleb_2',
    entry: 'a',
    cond: { flags: ['reg.gleb.saved2'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Добрый вечер. Техники нет, всё работает.', typing: 1200 },
          { text: 'Я к вам с предложением и заранее извиняюсь, если глупость.', delay: 900, typing: 1500 },
          { text: 'Мне нужен человек на утро в пекарню. Касса, зал, кофе. 2 400 за смену, с восьми до четырёх.', delay: 1000, typing: 1900 },
          { text: 'Вы умеете разговаривать с людьми лучше всех, кого я знаю. Подумайте.', delay: 1000, typing: 1700, note: { id: 'n_gleb_offer', cat: 'people' } },
        ],
        choices: [
          {
            id: 'g3_no',
            voice: 'empathy',
            text: 'Спасибо. Правда спасибо. Но мне нужны именно ночи — днём пары.',
            effects: { scales: { trust: 12, stress: -6 }, flags: ['major.gleb_offer_declined'] },
            why: 'Крупный флаг. Он ответил: «так я и думал. но предложить был обязан». Предложение останется в силе — это будет в эпилоге.',
            resolve: 'thanks',
          },
          {
            id: 'g3_maybe',
            voice: 'protocol',
            text: 'А можно подумать до марта?',
            effects: { scales: { trust: 14, money: 0, stress: -4 }, flags: ['major.gleb_offer_held'] },
            why: 'Крупный флаг. «До марта так до марта. Я вам место придержу». В эпилоге от этого зависит, куда вы пойдёте после.',
            resolve: 'thanks',
          },
          {
            id: 'g3_yes',
            voice: 'empathy',
            text: 'Да. Я согласна.',
            effects: {
              scales: { trust: 16, stress: -12, money: 2400 },
              flags: ['major.gleb_offer_taken'],
              axes: { status: 'vanished', freedom: 'stuck' },
            },
            why: 'Крупный флаг и сдвиг двух осей. 2 400 днём вместо 1 840 ночью, живые люди вместо очереди. И ни одного часа на игру.',
            resolve: 'thanks',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ МАРИНА Л. · юрист
  // Ночи 2 · 5 · 7. Война, перемирие, и неожиданная сторона.
  {
    id: 'reg_marina_3',
    client: 'marina',
    shift: 5,
    order: 6,
    topic: 'Отзыв жалобы',
    returnOf: 'd3_marina_back',
    entry: 'a',
    cond: { flags: ['major.marina_fixed'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Добрый вечер. Жалобу 7714-ЛТ я отозвала сегодня.', typing: 1400 },
          { text: 'Не потому, что вы её закрыли. Потому что вы единственная за три недели сказали цифру.', delay: 1000, typing: 1900, note: { id: 'n_marina_number', cat: 'system' } },
          { text: 'Я юрист. Я знаю, сколько стоит сказать конкретную цифру человеку, у которого её нет в полномочиях.', delay: 1000, typing: 2000 },
        ],
        choices: [
          {
            id: 'm3_ok',
            voice: 'protocol',
            text: 'Она была в полномочиях. До двух тысяч я считаю сама.',
            effects: { scales: { kpi: 5, trust: 12, suspicion: -4 }, flags: ['reg.marina.peace'] },
            why: 'Она ответила: «тем хуже для тех, кто этого не делает». Это самый близкий к комплименту текст, который она способна написать.',
            goto: 'b',
          },
          {
            id: 'm3_thanks',
            voice: 'empathy',
            text: 'Спасибо, что написали. Обычно отзыв жалобы приходит молча.',
            effects: { scales: { trust: 16, stress: -6, suspicion: -3 }, flags: ['reg.marina.peace'] },
            why: 'Марина: «Я не делаю молча ничего». Это правда — и впервые за неделю это звучит не как угроза.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'У меня к вам вопрос, и я прошу ответить честно.', typing: 1400 },
          { text: 'У вас в компании переписка операторов идёт в обучение моделей?', delay: 1000, typing: 1800 },
          { text: 'Я спрашиваю не как клиент. Я веду дело по смежной теме.', delay: 900, typing: 1500, note: { id: 'n_marina_dataset', cat: 'system' } },
        ],
        choices: [
          {
            id: 'm3b_truth',
            voice: 'empathy',
            text: 'Идёт. И не только переписка.',
            effects: {
              scales: { suspicion: 18, trust: 14, weird: 6 },
              flags: ['major.told_lawyer'],
            },
            why: 'Крупный флаг. Надзор подскочил на восемнадцать: исходящие операторов читают выборочно, а это сообщение прочитают точно. Она ответила «спасибо» и больше ничего.',
            resolve: 'thanks',
          },
          {
            id: 'm3b_cant',
            voice: 'protocol',
            text: 'Я не вправе комментировать внутренние процессы.',
            effects: { scales: { kpi: 4, suspicion: -6, trust: -4 }, flags: ['reg.marina.silent'] },
            why: 'Безупречный ответ. Она написала «понимаю» — и это слово означало ровно то, что означало.',
            resolve: 'resolved',
          },
          {
            id: 'm3b_ask',
            voice: 'secret',
            text: 'А если человек сам попал в датасет — у него есть что-то?',
            cond: { flags: ['bot.trained'] },
            effects: { scales: { suspicion: 12, trust: 10, weird: 5 }, flags: ['major.marina_knows_voice'] },
            why: 'Крупный флаг. Она: «Зависит от оферты. Пришлите мне её текст, я посмотрю бесплатно». Это предложение попадёт в эпилог.',
            resolve: 'thanks',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ ЖАННА Ф. · из поезда
  // Ночи 2 · 4 · 6. Она всё время едет и никогда не приезжает.
  {
    id: 'reg_zhanna_1',
    client: 'zhanna',
    shift: 2,
    order: 7,
    topic: 'Дома интернета нет',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте. Дома интернет не работает, перезагрузите мне роутер удалённо.', typing: 1300 },
          { text: 'Я не могу подойти, я в поезде. Еду в Адлер.', delay: 900, typing: 1300, note: { id: 'n_zhanna_train', cat: 'absurd' } },
        ],
        choices: [
          {
            id: 'z1_fix',
            voice: 'protocol',
            text: 'Понял. Перезагружу вашу сессию со своей стороны — результат тот же. Дома кто-нибудь есть?',
            effects: { scales: { kpi: 8, trust: 12 }, flags: ['reg.zhanna.good'] },
            why: 'Она: «Никого. Я одна живу. Но пусть будет, я вернусь — а там интернет». Обращение закрыто за полторы минуты.',
            goto: 'b',
          },
          {
            id: 'z1_later',
            voice: 'ignore',
            text: 'Перезвоните, пожалуйста, когда будете дома.',
            effects: { scales: { kpi: 2, trust: -9 }, flags: ['reg.zhanna.cold'] },
            why: 'Она ответила «хорошо» и положила. Когда она будет дома — отдельный вопрос, которым вы не задались.',
            resolve: 'resolvedSlow',
          },
          {
            id: 'z1_why',
            voice: 'empathy',
            text: 'Сделаю. А зачем вам интернет дома, если вы в Адлере?',
            effects: { scales: { kpi: 6, trust: 14, stress: -4 }, flags: ['reg.zhanna.good', 'reg.zhanna.talk'] },
            why: '«Там камера. Я на кота смотрю». Пауза. «Кот старый. Я поэтому и проверяю».',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Спасибо. Хорошо, что вы ночью работаете, в поезде больше нечем заняться.', typing: 1500 },
          { text: 'Я часто езжу. Увидимся, наверное.', delay: 900, typing: 1200 },
        ],
        choices: [
          {
            id: 'z1b_bye',
            voice: 'empathy',
            text: 'Увидимся. Хорошей дороги.',
            effects: { scales: { trust: 8, stress: -3 }, flags: ['reg.zhanna.good'] },
            why: 'Она действительно вернётся — в четвёртую ночь и в шестую. И каждый раз будет ехать.',
            resolve: 'thanks',
          },
          {
            id: 'z1b_proto',
            voice: 'protocol',
            text: 'Спасибо за обращение. Оцените, пожалуйста, качество обслуживания.',
            effects: { scales: { kpi: 4, trust: -2 } },
            why: 'Формула исполнена. Оценку она поставила — четыре.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_zhanna_2',
    client: 'zhanna',
    shift: 4,
    order: 7,
    topic: 'Камера не показывает',
    returnOf: 'reg_zhanna_1',
    entry: 'a',
    cond: { flags: ['reg.zhanna.good'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте, это снова я. Камера дома не показывает.', typing: 1300 },
          { text: 'Я в поезде. Еду в Адлер.', delay: 800, typing: 1000 },
          { text: 'Да, опять. Не спрашивайте.', delay: 800, typing: 1100, note: { id: 'n_zhanna_again', cat: 'fear' } },
        ],
        choices: [
          {
            id: 'z2_fix',
            voice: 'protocol',
            text: 'Смотрю линию. Камера в сети, но поток не идёт — переподключу. Минуту.',
            effects: { scales: { kpi: 8, trust: 10 }, flags: ['reg.zhanna.good'] },
            why: 'Поток пошёл. Она написала: «вижу его. спит». И ничего больше за три минуты.',
            goto: 'b',
          },
          {
            id: 'z2_ask',
            voice: 'empathy',
            text: 'Вы в прошлый раз тоже ехали в Адлер.',
            effects: { scales: { weird: 8, trust: 6, stress: 4 }, flags: ['reg.zhanna.noticed'] },
            why: 'Пауза в сорок секунд. «Ну да. Я часто езжу». Ещё пауза. «Давайте камеру».',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Вижу его. Спит.', typing: 2200 },
          { text: 'Спасибо.', delay: 2600, typing: 900 },
        ],
        choices: [
          {
            id: 'z2b_ok',
            voice: 'empathy',
            text: 'Пожалуйста. Доедете — напишите, что всё хорошо.',
            effects: { scales: { trust: 10, stress: -4, weird: 4 }, flags: ['reg.zhanna.promise'] },
            why: 'Она написала «напишу». В шестую ночь она напишет — но не то, что вы ждали.',
            resolve: 'thanks',
          },
          {
            id: 'z2b_close',
            voice: 'protocol',
            text: 'Обращение закрываю. Хорошей дороги.',
            effects: { scales: { kpi: 4, trust: 2 } },
            why: 'Аккуратно и ровно. Ничего не осталось висеть — ни у неё, ни у вас.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_zhanna_3',
    client: 'zhanna',
    shift: 6,
    order: 6,
    topic: 'Доехала',
    returnOf: 'reg_zhanna_2',
    entry: 'a',
    cond: { flags: ['reg.zhanna.promise'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте. Я обещала написать, когда доеду.', typing: 1600 },
          { text: 'Я не доехала. Я возвращаюсь.', delay: 1100, typing: 1400 },
          { text: 'Кота усыпили в среду. Я ехала проститься и не успела на четыре часа.', delay: 1200, typing: 2100, note: { id: 'n_zhanna_cat', cat: 'warm' } },
          { text: 'Отключите, пожалуйста, камеру. Я не могу сама, там пароль, который он ставил.', delay: 1100, typing: 1800 },
        ],
        choices: [
          {
            id: 'z3_do',
            voice: 'empathy',
            text: 'Отключила. Если захотите включить обратно — напишите в любую ночь, я или кто-то из наших сделает.',
            effects: { scales: { trust: 20, stress: -6, relCat: 5 }, flags: ['major.zhanna_cat'] },
            why: 'Крупный флаг. Она ответила: «Спасибо. Я, наверное, не захочу». Это обращение попадёт в блокнот, даже если вы его не запишете.',
            resolve: 'thanks',
            comfort: 'window',
          },
          {
            id: 'z3_wait',
            voice: 'empathy',
            text: 'Я отключу. Но давайте не сейчас — давайте завтра. Сегодня вы в поезде.',
            effects: { scales: { trust: 24, stress: -4, weird: 3 }, flags: ['major.zhanna_cat', 'major.zhanna_waited'] },
            why: 'Крупный флаг. Долгая пауза. «Хорошо». На следующий день заявка пришла через форму — она справилась сама.',
            resolve: 'thanks',
            comfort: 'window',
          },
          {
            id: 'z3_proto',
            voice: 'protocol',
            text: 'Для отключения услуги нужна заявка от владельца договора через личный кабинет.',
            effects: { scales: { kpi: 5, trust: -18, stress: 6 }, flags: ['reg.zhanna.cold'] },
            why: 'Безупречно по регламенту. Она написала «поняла» и отключилась. Камера работала ещё одиннадцать дней.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ АРКАДИЙ · 03:47
  // Ночи 3 · 5 · 7. Человек, который оказался прав.
  {
    id: 'reg_arkady_1',
    client: 'arkady',
    shift: 3,
    order: 7,
    topic: 'Падает ровно в 03:47',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте. Вопрос деликатный, прошу отнестись серьёзно.', typing: 1400 },
          { text: 'У меня связь пропадает каждую ночь. Ровно в 03:47. Четырнадцать ночей подряд.', delay: 1000, typing: 1800 },
          { text: 'Я веду таблицу. Могу прислать. Отклонение — плюс-минус шесть секунд.', delay: 1000, typing: 1700, note: { id: 'n_ark_table', cat: 'system' } },
        ],
        choices: [
          {
            id: 'a1_serious',
            voice: 'protocol',
            text: 'Присылайте таблицу. Четырнадцать ночей с точностью до секунд — это не совпадение.',
            effects: { scales: { kpi: 5, trust: 16, weird: 6 }, flags: ['reg.arkady.respect'] },
            why: 'Он не поверил, что его восприняли всерьёз, и переспросил дважды. Таблица пришла в формате .ods и была безупречна.',
            goto: 'b',
          },
          {
            id: 'a1_brush',
            voice: 'protocol',
            text: 'Ночью проводятся плановые работы. Это нормально.',
            effects: { scales: { kpi: 3, trust: -12, weird: 3 }, flags: ['reg.arkady.dismissed'] },
            why: 'Плановые работы проводятся с 04:00 до 05:00 и не каждую ночь. Он это знает — он ведёт таблицу.',
            resolve: 'resolvedSlow',
          },
          {
            id: 'a1_joke',
            voice: 'meme',
            text: 'В 03:47 у нас тут тоже многое происходит. Присылайте таблицу.',
            effects: { scales: { trust: 12, weird: 10, suspicion: 3 }, flags: ['reg.arkady.respect', 'reg.arkady.spooked'] },
            why: 'Он ответил: «ТОЖЕ?». Капсом. Вы пошутили, а он услышал подтверждение — и теперь не отстанет.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { kind: 'file', file: { name: 'otkluchenia_03_47.ods', size: '41 КБ' }, delay: 900 },
          { text: 'Там же есть вторая вкладка. Я опрашивал соседей. У четверых из шести то же самое.', delay: 1000, typing: 1800 },
          { text: 'И ещё. В вашем доме на Кетовской тоже. Я проверял через знакомого.', delay: 1000, typing: 1700 },
        ],
        choices: [
          {
            id: 'a1b_check',
            voice: 'protocol',
            text: 'Заведу обращение в эксплуатацию с вашей таблицей. Это уже не частный случай.',
            effects: { scales: { kpi: 7, trust: 14, suspicion: 6, weird: 8 }, flags: ['major.arkady_ticket'] },
            why: 'Крупный флаг. Обращение №4471-Э зарегистрировано. В пятую ночь по нему придёт ответ, и ответ будет странный.',
            resolve: 'resolved',
          },
          {
            id: 'a1b_bank',
            voice: 'protocol',
            text: 'Проверьте: что у вас включается по таймеру около 03:45? Бойлер, отопление, насос?',
            effects: { scales: { kpi: 9, trust: 10 }, flags: ['reg.arkady.boiler'] },
            why: 'Разумная версия, и для одной квартиры она бы сработала. Но у соседей таймеры не синхронизированы.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_arkady_2',
    client: 'arkady',
    shift: 5,
    order: 7,
    topic: 'Ответ по обращению 4471-Э',
    returnOf: 'reg_arkady_1',
    entry: 'a',
    cond: { flags: ['major.arkady_ticket'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Мне пришёл ответ по моему обращению. Зачитываю дословно.', typing: 1400 },
          { text: '«Технических работ в указанное время не проводится. Оборудование исправно. Обращение закрыто».', delay: 1000, typing: 1900 },
          { text: 'И подпись. Угадайте, чья.', delay: 900, typing: 1100 },
          { text: 'Оператор 7.', delay: 1200, typing: 900, glitch: 'glitch-text', note: { id: 'n_ark_op7', cat: 'fear' } },
        ],
        choices: [
          {
            id: 'a2_know',
            voice: 'empathy',
            text: 'Рабочее место 7 выведено из эксплуатации пятнадцатого ноября.',
            effects: { scales: { weird: 16, trust: 12, suspicion: 8, relKirill: 6 }, flags: ['major.arkady_knows', 'kirill.asked'] },
            why: 'Крупный флаг. Он молчал полторы минуты и написал: «То есть я не сумасшедший». Вы не смогли подтвердить и не смогли опровергнуть.',
            goto: 'b',
          },
          {
            id: 'a2_calm',
            voice: 'protocol',
            text: 'Подпись формируется автоматически. Это не значит, что отвечал человек.',
            effects: { scales: { kpi: 4, trust: 2, weird: 6 }, flags: ['reg.arkady.calmed'] },
            why: 'Технически правда: шаблон подставляет последний активный табельный номер по участку. Почему активен седьмой — вопрос без ответа.',
            goto: 'b',
          },
          {
            id: 'a2_off',
            voice: 'ignore',
            text: 'Обращение закрыто. Повторное рассмотрение возможно через тридцать дней.',
            effects: { scales: { kpi: 5, trust: -16, weird: 4 }, flags: ['reg.arkady.dismissed'] },
            why: 'Он написал «ясно». Через тридцать дней его уже не будет в абонентской базе: он расторгнет договор двадцатого декабря.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Я проверил ещё одну вещь. Не знаю, зачем говорю это вам.', typing: 1700 },
          { text: 'Отключения идут не по району. Они идут по списку абонентов.', delay: 1100, typing: 1800 },
          { text: 'В списке сорок один адрес. Я построил карту — они не рядом.', delay: 1100, typing: 1700, note: { id: 'n_ark_41', cat: 'fear' } },
        ],
        choices: [
          {
            id: 'a2b_41',
            voice: 'secret',
            text: 'Сорок один.',
            cond: { flags: ['major.saw_silent'] },
            effects: { scales: { weird: 22, trust: 10, stress: 8 }, flags: ['major.arkady_41'] },
            why: 'Крупный флаг. Ровно столько пустых обращений стоит у вас в очереди. Вы не стали ему это говорить, и он всё равно спросил: «Вам эта цифра что-то говорит?»',
            resolve: 'resolved',
          },
          {
            id: 'a2b_stop',
            voice: 'empathy',
            text: 'Аркадий. Перестаньте это считать. Серьёзно.',
            effects: { scales: { trust: 14, weird: 10, stress: 5 }, flags: ['major.arkady_warned'] },
            why: 'Крупный флаг. Он ответил: «Поздно». И потом, через минуту: «Но спасибо, что сказали по-человечески».',
            resolve: 'thanks',
          },
          {
            id: 'a2b_take',
            voice: 'protocol',
            text: 'Пришлите карту. Я передам её дальше.',
            effects: { scales: { kpi: 4, suspicion: 14, weird: 12 }, flags: ['major.arkady_map'] },
            why: 'Крупный флаг. Карту вы передали в эксплуатацию в 04:02. В 04:09 ваш доступ к обращению 4471-Э был отозван.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
  {
    id: 'reg_arkady_3',
    client: 'arkady',
    shift: 7,
    order: 6,
    topic: 'Расторжение договора',
    returnOf: 'reg_arkady_2',
    entry: 'a',
    cond: { flags: ['major.arkady_knows'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте. Я расторгаю договор. Это не из-за вас.', typing: 1500 },
          { text: 'Я уезжаю из города. Насовсем. Так тоже бывает.', delay: 1000, typing: 1400 },
          { text: 'Хотел сказать одну вещь напоследок, раз вы единственная, кто не смеялся.', delay: 1000, typing: 1800 },
          { text: 'Отключения прекратились. Девятого числа. Ровно в ту ночь, когда вы передали карту.', delay: 1100, typing: 2000, note: { id: 'n_ark_stopped', cat: 'system' } },
        ],
        choices: [
          {
            id: 'a3_good',
            voice: 'empathy',
            text: 'Значит, кто-то наверху прочитал. Иногда это работает.',
            effects: { scales: { trust: 16, stress: -6, weird: 6 }, flags: ['major.arkady_closed'] },
            why: 'Крупный флаг. Он: «Иногда работает». И потом: «Вы будете хорошим инженером или кем вы там будете». Это попадёт в эпилог.',
            resolve: 'thanks',
          },
          {
            id: 'a3_truth',
            voice: 'protocol',
            text: 'Я передала карту, и у меня в ту же ночь забрали доступ к обращению. Я не знаю, что это значит.',
            effects: { scales: { trust: 20, suspicion: 10, weird: 12 }, flags: ['major.arkady_closed', 'major.told_arkady'] },
            why: 'Крупный флаг. «Вот теперь я спокоен, — написал он. — Значит, я не выдумал». Человеку четырнадцать ночей нужно было именно это.',
            resolve: 'thanks',
          },
          {
            id: 'a3_bye',
            voice: 'empathy',
            text: 'Хорошей дороги, Аркадий.',
            effects: { scales: { trust: 10, stress: -4 }, flags: ['major.arkady_closed'] },
            why: 'Он прислал «и вам». Через неделю его номер исчезнет из базы, а таблица останется у вас во вложениях.',
            resolve: 'thanks',
          },
        ],
      },
    },
  },

  // ══════════════════════════════════════════ ДАША
  // Ночи 2 · 6. Короткая линия: человек, которому ничего не нужно.
  {
    id: 'reg_dasha_2',
    client: 'dasha',
    shift: 6,
    order: 3,
    topic: 'Снова не жалоба',
    returnOf: 'd2_dasha',
    entry: 'a',
    cond: { flags: ['med.got_thanks'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Здравствуйте! Опять не жалоба, опять простите 🙂', typing: 1300 },
          { text: 'Я узнала, что у вас оценку качества считают по пятибалльной, а комментарии почти не читают.', delay: 1000, typing: 1800 },
          { text: 'Поэтому я написала в отзывы на картах. Там читают.', delay: 900, typing: 1400, note: { id: 'n_dasha_review', cat: 'warm' } },
          { text: 'Там теперь ваше имя. Надеюсь, это не навредит.', delay: 1000, typing: 1500 },
        ],
        choices: [
          {
            id: 'd2_thanks',
            voice: 'empathy',
            text: 'Не навредит. Спасибо — это правда редко.',
            effects: { scales: { trust: 14, stress: -10, suspicion: 5 }, flags: ['major.public_review'] },
            why: 'Крупный флаг. Отзыв действительно есть, и его действительно читают — в том числе отдел качества. Надзор +5.',
            resolve: 'thanks',
            comfort: 'thanks',
          },
          {
            id: 'd2_worry',
            voice: 'protocol',
            text: 'Лучше без имени. У нас за публичную узнаваемость оператора бывают вопросы.',
            effects: { scales: { suspicion: -6, trust: 6, stress: 3 }, flags: ['reg.dasha.quiet'] },
            why: 'Она удалила имя через минуту и извинилась четыре раза. Отзыв остался, в нём теперь «девушка из ночной смены».',
            resolve: 'thanks',
          },
          {
            id: 'd2_joke',
            voice: 'meme',
            text: 'Теперь у меня есть публика. Придётся держать марку.',
            effects: { scales: { trust: 12, stress: -12, suspicion: 4 }, flags: ['major.public_review', 'minor.joke_dasha'] },
            why: 'Она прислала скриншот отзыва. Четыре абзаца. Вы прочитали их дважды и один раз вслух.',
            resolve: 'thanks',
            comfort: 'thanks',
          },
        ],
      },
    },
  },
];
