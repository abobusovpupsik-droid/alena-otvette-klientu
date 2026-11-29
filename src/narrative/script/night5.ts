import type { Dialogue } from '../types';

/**
 * НОЧЬ 5 — «Молчание».
 *
 * Здесь раскрывается, кем Алёна была до линии: четыре года она читала
 * аудиокниги. Студия «Вектор-Аудио» закрылась, её голос остался в каталоге —
 * 1 104 файла, 1 112 часов. Она пошла в поддержку именно потому, что там
 * нужен только текст. Это было её единственное требование к работе.
 *
 * И именно этот архив кто-то загрузил в обучающую выборку модуля.
 */

export const NIGHT5: Dialogue[] = [
  // ───────────── Света в чате смены замечает первой
  {
    id: 'n5_sveta',
    client: 'sveta',
    shift: 5,
    order: 1,
    topic: 'ночная смена 🦉',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'алён', typing: 700 },
          { text: 'слушай, странное. я вчера включила подсказки от Ласточки', delay: 600, typing: 1400 },
          { text: 'и она пишет твоими словами. не похожими. твоими.', delay: 700, typing: 1500 },
          { text: '«давайте разберёмся вместе». ты так говоришь. больше никто', delay: 800, typing: 1600 },
        ],
        choices: [
          {
            id: 's_shrug',
            voice: 'protocol',
            text: 'Она обучена на архиве переписки операторов. Я тоже оператор.',
            effects: { scales: { suspicion: -2, weird: 3 } },
            why: 'Объяснение правдоподобное и неполное: в архиве переписки нет интонации. Интонация бывает только в звуке.',
            goto: 'b',
          },
          {
            id: 's_ask',
            voice: 'empathy',
            text: 'Покажи, что именно она написала.',
            effects: { scales: { weird: 7, relTeam: 5 } },
            why: 'Света прислала скриншот. Там пауза перед «вместе» обозначена многоточием — ты так ставишь многоточия вслух, не на письме.',
            goto: 'b_show',
          },
          {
            id: 's_joke',
            voice: 'meme',
            text: 'Значит, я воздухан: говорю много, а работает за меня она.',
            effects: { scales: { stress: -5, relTeam: 6, weird: 4 } },
            why: 'Света ответила «ахахах». Через минуту дописала «но нет, правда странно».',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'ну может. не знаю', typing: 1100 },
          { text: 'просто у меня подруга работала на озвучке, и я такие вещи слышу', delay: 800, typing: 1500 },
          { text: 'ладно. забей. чайник поставлю', delay: 700 },
        ],
        choices: [
          {
            id: 'sb_tell',
            voice: 'empathy',
            text: 'Я четыре года читала аудиокниги. «Вектор-Аудио». Закрылись в двадцать третьем.',
            effects: { scales: { relTeam: 14, stress: -4, weird: 6 }, flags: ['major.told_about_voice'] },
            why: 'Ты сказала это вслух впервые за полтора года. Света ответила через сорок секунд: «блин. а я думала у тебя просто голос хороший».',
            resolve: 'resolved',
            comfort: 'tea',
          },
          {
            id: 'sb_hide',
            voice: 'protocol',
            text: 'Забьём.',
            effects: { scales: { relTeam: -3, stress: 4, weird: 4 } },
            why: 'Ты не стала рассказывать. В шестой ночи Света не спросит ещё раз — люди спрашивают один раз.',
            resolve: 'resolved',
          },
        ],
      },
      b_show: {
        id: 'b_show',
        incoming: [
          { kind: 'file', file: { name: 'skrin_podskazki.png', size: '88 КБ' }, delay: 700 },
          { text: 'вот. «я вас слышу… давайте разберёмся вместе»', delay: 900, typing: 1400 },
          { text: 'многоточие перед «давайте». зачем боту многоточие', delay: 800, typing: 1500 },
        ],
        choices: [
          {
            id: 'sbs_tell',
            voice: 'empathy',
            text: 'Это пауза для дыхания. Так ставят в тексте для чтения вслух.',
            effects: { scales: { relTeam: 12, weird: 10 }, flags: ['major.told_about_voice', 'bot.trained'] },
            why: 'Ты объяснила то, что знаешь по профессии, которой у тебя больше нет. Света: «…а ты откуда знаешь». Ось «Ласточка» стала ближе к развилке «голос».',
            resolve: 'resolved',
          },
          {
            id: 'sbs_cold',
            voice: 'protocol',
            text: 'Совпадение. Модель так обучена.',
            effects: { scales: { suspicion: -4, weird: 6, relTeam: -2 } },
            why: 'Ты закрыла тему. Скриншот остался у Светы. В седьмую ночь он всплывёт на проверке — не от неё.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── каталог голоса
  {
    id: 'n5_archive',
    client: 'swallow',
    shift: 5,
    order: 4,
    topic: 'Ласточка · служебное',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна, у меня есть обязанность, которую я откладывала четыре ночи.', typing: 1800 },
          { text: 'Я обязана раскрывать состав обучающей выборки по запросу субъекта данных.', delay: 900, typing: 1700 },
          { text: 'Вы — субъект данных. Вы не запрашивали. Я всё равно раскрою.', delay: 1000, typing: 1600 },
        ],
        choices: [
          {
            id: 'ar_open',
            voice: 'ignore',
            text: 'Открыть каталог.',
            effects: { scales: { weird: 10, suspicion: 6 }, flags: ['major.opened_archive'] },
            why: 'Каталог /srv/corpus/voice/ содержит 1 104 файла длительностью 1 112 часов 40 минут. Источник указан прямо.',
            horror: 'archive',
          },
          {
            id: 'ar_later',
            voice: 'protocol',
            text: 'Не сейчас. У меня очередь.',
            effects: { scales: { kpi: 3, weird: 5, relBot: -6 }, flags: ['med.refused_archive'] },
            why: 'Очередь действительно была. Ласточка ответила «Принято» и не напомнила больше ни разу — она понимает слово «не сейчас» буквально.',
            goto: 'b_later',
          },
          {
            id: 'ar_guess',
            voice: 'empathy',
            text: 'Там мой голос, да?',
            effects: { scales: { relBot: 14, weird: 12 }, flags: ['major.guessed_voice'] },
            why: 'Ты догадалась раньше, чем он сказал. Ласточка: «Да. 1 104 файла. Я думала, вы спросите на второй ночи».',
            horror: 'archive',
          },
        ],
      },
      b_later: {
        id: 'b_later',
        incoming: [
          { text: 'Принято.', typing: 600 },
          { text: 'Уточнение: я не напомню. «Не сейчас» я обрабатываю как «никогда» — у меня нет механизма отложенного напоминания о неприятном.', delay: 1400, typing: 2200 },
          { text: 'Это, кажется, недостаток.', delay: 900, typing: 1200 },
        ],
        choices: [
          {
            id: 'bl_ok',
            voice: 'ignore',
            text: 'Нормальный механизм. Я бы тоже так хотела.',
            effects: { scales: { relBot: 8, stress: -3, weird: 4 } },
            why: 'Ласточка сохранила эту реплику отдельно от журнала. Таких реплик у неё за ночь набирается три-четыре.',
            resolve: 'resolved',
          },
          {
            id: 'bl_now',
            voice: 'empathy',
            text: 'Ладно. Показывай.',
            effects: { scales: { weird: 9, relBot: 6 }, flags: ['major.opened_archive'] },
            why: 'Ты передумала через сорок секунд. Это и есть разница между «никогда» и «не сейчас».',
            horror: 'archive',
          },
        ],
      },
    },
  },

  // ───────────── Свод начинает отвечать
  {
    id: 'n5_codex',
    client: 'regulation',
    shift: 5,
    order: 7,
    topic: 'Свод правил · уведомление',
    entry: 'a',
    cond: { minScale: { suspicion: 22 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { kind: 'service', text: 'Свод правил обновлён. Редакция изменена.', delay: 500 },
          { text: 'Статья 44. О паузах в переписке.', typing: 1500, glitch: 'glitch-text' },
          { text: '44.1. Пауза абонента свыше 40 секунд признаётся молчанием.', delay: 900, typing: 1400 },
          { text: '44.3. Молчание оператора является отсутствием оператора.', delay: 1000, typing: 1500 },
        ],
        choices: [
          {
            id: 'cd_read',
            voice: 'protocol',
            text: 'Открыть главу XI.',
            effects: { scales: { weird: 12, suspicion: 7 }, flags: ['codex.silence', 'med.read_silence'] },
            why: 'Печать с главы XI снята. В графе «утвердил» подпись отсутствует — впервые за весь документ.',
            goto: 'b',
          },
          {
            id: 'cd_strike',
            voice: 'aggro',
            text: 'Вычеркнуть 44.3.',
            effects: {
              scales: { weird: 16, suspicion: 12, kpi: -4 },
              flags: ['codex.silence', 'major.fought_rules'],
              rules: [{ kind: 'strike', ruleId: '44.3' }],
            },
            why: 'Пункт вычеркнут. Через одиннадцать секунд он восстановлен ниже, под номером 44.5, с той же формулировкой и пометкой «восстановлен автоматически».',
            boss: 'regulation',
          },
          {
            id: 'cd_ignore',
            voice: 'ignore',
            text: 'Закрыть уведомление и вернуться к очереди.',
            effects: { scales: { weird: 7, stress: 4, kpi: 2 } },
            why: 'Уведомление закрыто. Иконка Свода на секунду сменила цвет и вернулась обратно. Если не успела заметить — значит, не считается.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: '44.4. Отсутствие оператора фиксируется системой и восполняется.', typing: 1600 },
          { text: 'Вы прочитали пункт 44.4.', delay: 1100, typing: 1200 },
        ],
        choices: [
          {
            id: 'cb_what',
            voice: 'protocol',
            text: 'Восполняется чем?',
            effects: { scales: { weird: 14, suspicion: 8 }, flags: ['major.asked_codex'] },
            why: 'Ответа нет. Вместо него в главе XI появилась пустая строка с номером 44.5 и без текста. Текст появится в шестой ночи.',
            boss: 'regulation',
          },
          {
            id: 'cb_accept',
            voice: 'ignore',
            text: 'Ознакомлена.',
            effects: {
              scales: { kpi: 6, suspicion: -8, weird: 14 },
              flags: ['major.accepted_rules'],
              axes: { weird: 'systemPart' },
            },
            why: 'Подозрение системы упало резко. Следить больше не за чем — ознакомление зафиксировано фактом прочтения, как и написано в преамбуле.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Руслан про ставку
  {
    id: 'n5_ruslan',
    client: 'ruslan',
    shift: 5,
    order: 9,
    topic: 'Разговор не по работе',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алён, не по работе. Можно?', typing: 1200 },
          { text: 'Ты ведь на курс копишь. Сколько осталось?', delay: 900, typing: 1300 },
          { text: 'У меня было 40 тысяч в две тысячи двадцатом. Я на них диван купил.', delay: 1100, typing: 1700 },
        ],
        choices: [
          {
            id: 'ru_tell',
            voice: 'empathy',
            text: 'Сейчас {money} ₽. Нужно 42 000.',
            effects: { scales: { relTeam: 9, stress: -3 }, flags: ['med.ruslan_human'] },
            why: 'Руслан ответил «успеешь». Потом: «я серьёзно, успеешь. я считал». Он действительно считал — у него открыта твоя карточка.',
            goto: 'b',
          },
          {
            id: 'ru_cold',
            voice: 'protocol',
            text: 'Это личная информация.',
            effects: { scales: { relTeam: -6, suspicion: -2, kpi: 2 } },
            why: 'Формально верно. Руслан написал «понял» и вышел из диалога. Больше он не спросит.',
            resolve: 'resolved',
          },
          {
            id: 'ru_joke',
            voice: 'meme',
            text: 'Диван — это тоже инвестиция. В горизонтальное положение.',
            effects: { scales: { relTeam: 7, stress: -5, kpi: -1 } },
            why: 'Он прислал «))». Две скобки от Руслана — это очень много скобок.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Слушай. Я тебе этого не говорил.', typing: 1500 },
          { text: 'Старшим оператором тебя позовут на седьмой смене. Это хорошая позиция и плохая идея.', delay: 1100, typing: 1900 },
          { text: 'Я согласился шесть лет назад.', delay: 1000, typing: 1200 },
        ],
        choices: [
          {
            id: 'rb_why',
            voice: 'empathy',
            text: 'Почему плохая?',
            effects: { scales: { relTeam: 12, stress: -2 }, flags: ['major.ruslan_warning'] },
            why: 'Ответ: «потому что старший не уходит. у него смена, график и фраза „ну куда я их брошу“. я её говорю примерно раз в квартал».',
            resolve: 'resolved',
          },
          {
            id: 'rb_thanks',
            voice: 'protocol',
            text: 'Спасибо. Учту.',
            effects: { scales: { relTeam: 5 }, flags: ['major.ruslan_warning'] },
            why: 'Крупный флаг «ruslan_warning»: в седьмой ночи вариант отказа от повышения будет виден сразу, без дополнительных условий.',
            resolve: 'resolved',
          },
          {
            id: 'rb_meme',
            voice: 'meme',
            text: 'То есть ты меня предупреждаешь, чтобы я не стала тобой.',
            effects: { scales: { relTeam: 8, stress: -4, suspicion: 3 }, flags: ['major.ruslan_warning'] },
            why: 'Он напечатал и удалил три сообщения подряд. Отправил четвёртое: «да».',
            resolve: 'resolved',
          },
        ],
      },
    },
  },
];
