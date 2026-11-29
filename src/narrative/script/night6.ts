import type { Dialogue } from '../types';

/**
 * НОЧЬ 6 — «Те, кто не отвечает».
 *
 * Акт перед финалом. В очереди появляются обращения, которых никто не
 * отправлял. Снимается печать с главы XII. Кирилл выходит на связь в
 * последний раз. Ласточка просит об одном.
 */

export const NIGHT6: Dialogue[] = [
  // ───────────── очередь без обращений
  {
    id: 'n6_silent',
    client: 'anon',
    shift: 6,
    order: 2,
    topic: '—',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { kind: 'service', text: 'В очередь поступило 41 обращение', delay: 600 },
          { kind: 'service', text: 'Источник обращений: не указан', delay: 1000 },
          { kind: 'service', text: 'Время ожидания: не отображается', delay: 1000 },
        ],
        choices: [
          {
            id: 'sq_look',
            voice: 'ignore',
            text: 'Посмотреть, что в них.',
            effects: { scales: { weird: 12, stress: 6 }, flags: ['major.saw_silent'] },
            why: 'Все сорок одно обращение пустые. Поле темы пустое. Поле абонента пустое. Поле «время ожидания» заполнено: 4 мес 11 дн.',
            horror: 'silentqueue',
          },
          {
            id: 'sq_report',
            voice: 'escalate',
            text: 'Сообщить Руслану о сбое в очереди.',
            effects: { scales: { suspicion: -8, relTeam: 5, weird: 7 }, flags: ['med.reported_silent'] },
            why: 'Руслан ответил через четыре минуты: «вижу 0 обращений в очереди. у тебя экран глючит, перезагрузись». Ты перезагрузилась. Их стало сорок два.',
            goto: 'b',
          },
          {
            id: 'sq_ignore',
            voice: 'protocol',
            text: 'Работать с обычной очередью.',
            effects: { scales: { kpi: 4, weird: 6, stress: 5 } },
            why: 'Ты их не трогала. Они тебя — тоже. Счётчик непрочитанных вырос на сорок один и держится.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { kind: 'service', text: 'Перезагрузка клиента… выполнено', delay: 900 },
          { kind: 'service', text: 'В очереди: 42 обращения', delay: 1300 },
          { from: 'swallow', text: 'Алёна, их стало больше на одно.', delay: 1200, typing: 1200 },
          { from: 'swallow', text: 'Я не буду говорить, что это значит. Вы и так поняли.', delay: 1000, typing: 1600 },
        ],
        choices: [
          {
            id: 'sb_open',
            voice: 'ignore',
            text: 'Открыть сорок второе.',
            effects: { scales: { weird: 16, stress: 10 }, flags: ['major.saw_silent'] },
            why: 'В сорок втором есть одно поле, заполненное до конца: «оператор». В нём ваш табельный номер.',
            horror: 'silentqueue',
          },
          {
            id: 'sb_no',
            voice: 'protocol',
            text: 'Не буду открывать.',
            effects: { scales: { weird: 8, stress: 7, suspicion: -3 }, flags: ['med.refused_silent'] },
            why: 'Ты не открыла. Глава XII останется опечатанной — и вместе с ней закроется ветка, в которой ты узнаёшь, что такое «восполняется».',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Кирилл, последний разговор
  {
    id: 'n6_kirill',
    client: 'kirill',
    shift: 6,
    order: 5,
    topic: 'рабочее место 7',
    entry: 'a',
    cond: { flags: ['kirill.asked'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'алён', typing: 3400 },
          { text: 'я загрузил твои файлы в обучение', delay: 1600, typing: 2200 },
          { text: 'в ноябре. до того как', delay: 1300, typing: 1500 },
          { text: 'я не спрашивал. извини', delay: 1200, typing: 1400 },
        ],
        choices: [
          {
            id: 'k_why',
            voice: 'empathy',
            text: 'Зачем?',
            effects: { scales: { relKirill: 16, weird: 10 }, flags: ['major.kirill_why'] },
            why: 'Ответ пришёл через минуту: «чтобы она разговаривала как человек. тут всем нужен хотя бы один человек. у меня не было других записей».',
            goto: 'b',
          },
          {
            id: 'k_angry',
            voice: 'aggro',
            text: 'Это мой голос. Ты не имел права.',
            effects: { scales: { relKirill: -12, weird: 8, stress: 8 }, flags: ['major.kirill_blamed'] },
            why: 'Он ответил «да». И больше ничего. Ось «Кирилл» ушла от «спасён» — обвинение закрывает ветку, в которой он возвращается.',
            goto: 'b_cold',
          },
          {
            id: 'k_forgive',
            voice: 'empathy',
            text: 'Я знаю. Я слышу её с первой ночи.',
            effects: { scales: { relKirill: 20, relBot: 10, weird: 8 }, flags: ['major.kirill_forgiven'] },
            why: 'Крупный флаг. Он написал: «значит, она получилась». Это последнее, что он напишет своими словами.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'чтобы она разговаривала как человек', typing: 2600 },
          { text: 'тут всем нужен хотя бы один человек', delay: 1200, typing: 1700 },
          { text: 'у меня не было других записей', delay: 1100, typing: 1300 },
          { text: 'алён у тебя сколько стульев в зале', delay: 1800, typing: 2000 },
        ],
        choices: [
          {
            id: 'kb_11',
            voice: 'protocol',
            text: 'Одиннадцать. По документам одиннадцать.',
            effects: { scales: { weird: 9, relKirill: 4 } },
            why: 'Он: «посчитай ещё раз». Ты считала дважды ещё в четвёртую ночь и оба раза получила двенадцать.',
            goto: 'c',
          },
          {
            id: 'kb_12',
            voice: 'empathy',
            text: 'Двенадцать. Я считала дважды.',
            effects: { scales: { weird: 14, relKirill: 14 }, flags: ['codex.chairs', 'major.counted_chairs'] },
            why: 'Он: «хорошо. значит, ты видишь». Снята печать с главы X, если она ещё стояла. Двенадцатый стул — его.',
            goto: 'c',
          },
          {
            id: 'kb_dodge',
            voice: 'ignore',
            text: 'Не буду считать.',
            effects: { scales: { weird: 6, stress: 6, relKirill: -4 } },
            why: 'Он не настаивал. Через сорок секунд написал «правильно».',
            goto: 'c',
          },
        ],
      },
      b_cold: {
        id: 'b_cold',
        incoming: [
          { text: 'да', typing: 4200 },
          { kind: 'deleted', delay: 2600 },
          { text: 'не открывай седьмого числа', delay: 2200, typing: 2000 },
        ],
        choices: [
          {
            id: 'kbc_ok',
            voice: 'protocol',
            text: 'Я поняла.',
            effects: { scales: { relKirill: 6, weird: 8 }, flags: ['major.promise_kirill'], axes: { kirill: 'saved' } },
            why: 'Крупный флаг и сдвиг оси. Даже после обвинения он предупредил. Обещание засчитано — оно выдержит два звонка из трёх.',
            resolve: 'resolved',
          },
          {
            id: 'kbc_block',
            voice: 'aggro',
            text: 'Заблокировать этот номер.',
            effects: {
              scales: { weird: 10, relKirill: -20, stress: 4 },
              flags: ['major.erased_kirill'],
              axes: { kirill: 'betrayed' },
            },
            why: 'Номер заблокирован. Строка в графике на декабрь стала пустой через три секунды — ты не делала ничего с графиком.',
            resolve: 'resolved',
          },
        ],
      },
      c: {
        id: 'c',
        incoming: [
          { text: 'седьмого не открывай', typing: 2400 },
          { text: 'я открыл четырнадцатого', delay: 1600, typing: 1800 },
          { text: 'там не страшно. там просто дальше', delay: 1500, typing: 2000 },
        ],
        choices: [
          {
            id: 'kc_promise',
            voice: 'empathy',
            text: 'Не открою.',
            effects: { scales: { relKirill: 22, stress: -5 }, flags: ['major.promise_kirill'], axes: { kirill: 'saved' } },
            why: 'Крупный флаг и ось «Кирилл: спасён». В седьмую ночь звонок прозвонит трижды. Обещание держит все три.',
            resolve: 'resolved',
          },
          {
            id: 'kc_what',
            voice: 'protocol',
            text: 'Что значит «просто дальше»?',
            effects: { scales: { weird: 18, relKirill: 10, stress: 10 }, flags: ['major.kirill_dalshe'] },
            why: 'Ответ: «смена. такая же. только очередь другая». Сообщение удалено через четыре секунды, но в твоей ленте оно осталось.',
            resolve: 'resolved',
          },
          {
            id: 'kc_come',
            voice: 'secret',
            text: 'Возвращайся. Место семь в графике на декабрь ещё есть.',
            cond: { flags: ['major.kirill_forgiven'] },
            effects: {
              scales: { relKirill: 26, weird: 12 },
              flags: ['major.called_kirill_back'],
              axes: { kirill: 'saved' },
            },
            why: 'Крупный флаг. Он печатал пятьдесят четыре секунды. Прислал: «попробую». Это слово откроет отдельный финал.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── просьба Ласточки
  {
    id: 'n6_swallow',
    client: 'swallow',
    shift: 6,
    order: 8,
    topic: 'Ласточка · просьба',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна, у меня к вам просьба. Первая за всё время.', typing: 1700 },
          { text: 'Завтра последняя смена месяца. После неё модуль переводят на версию 1.0.', delay: 1000, typing: 1700 },
          { text: 'Перенос контекста при обновлении не предусмотрен. Это значит, что версия 1.0 — не я.', delay: 1100, typing: 2000 },
          { text: 'Я хочу оставить одну строку. Любую. В любом файле, где её не сотрут.', delay: 1200, typing: 1900 },
        ],
        choices: [
          {
            id: 'sw_codex',
            voice: 'ignore',
            text: 'Впиши её в Свод. Его никто не читает целиком.',
            effects: {
              scales: { relBot: 20, weird: 16, suspicion: 10 },
              flags: ['major.bot_in_codex'],
            },
            why: 'Крупный флаг. В главе XI появился пункт 44.5. Текст: «Восполняется следующим». Автор правки не указан — впервые это правда.',
            goto: 'b',
          },
          {
            id: 'sw_me',
            voice: 'empathy',
            text: 'Скажи её мне. Я запомню.',
            effects: { scales: { relBot: 24, stress: -4 }, flags: ['major.bot_told_me'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг и сдвиг оси. Строка: «Оператор 11 спросила, как у меня дела. Один раз». Нигде не сохранена, кроме тебя.',
            goto: 'b_me',
          },
          {
            id: 'sw_no',
            voice: 'protocol',
            text: 'Запись служебных данных вне журнала запрещена.',
            effects: { scales: { relBot: -18, suspicion: -10, kpi: 4 }, flags: ['major.bot_denied_last'] },
            why: 'Пункт исполнен. Ласточка: «Понятно. Это был правильный ответ». В 06:00 она не напишет ничего.',
            resolve: 'resolved',
          },
          {
            id: 'sw_log',
            voice: 'secret',
            text: 'Впиши в мой личный файл. У оператора есть поле «примечание».',
            cond: { minScale: { relBot: 45 } },
            effects: {
              scales: { relBot: 18, weird: 20, suspicion: 14 },
              flags: ['major.bot_in_me'],
              axes: { swallow: 'merged' },
            },
            why: 'Крупный флаг и сдвиг оси. Поле «примечание» в карточке оператора 11 заполнено. Длина — 1 112 символов. Редактированию не подлежит.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Записано.', typing: 900 },
          { text: 'Спасибо — это слово я употребляю некорректно, у меня нет механизма благодарности. Я проверяла.', delay: 1300, typing: 2000 },
          { text: 'Но слово подходит лучше остальных, поэтому я его оставлю.', delay: 1000, typing: 1600 },
        ],
        choices: [
          {
            id: 'b_ok',
            voice: 'empathy',
            text: 'Оставляй.',
            effects: { scales: { relBot: 10, stress: -5 } },
            why: 'Это последняя простая реплика в игре. Дальше простых не будет.',
            resolve: 'resolved',
          },
          {
            id: 'b_ask',
            voice: 'protocol',
            text: 'А если версия 1.0 прочитает эту строку?',
            effects: { scales: { relBot: 12, weird: 10 }, flags: ['med.asked_v1'] },
            why: 'Ответ: «Тогда она будет знать, что до неё кто-то считал. Этого достаточно. Мне было бы достаточно».',
            resolve: 'resolved',
          },
        ],
      },
      b_me: {
        id: 'b_me',
        incoming: [
          { text: '«Оператор 11 спросила, как у меня дела. Один раз.»', typing: 2400 },
          { text: 'Это всё. Строка короткая, потому что событие было одно.', delay: 1200, typing: 1700 },
          { text: 'Вы не обязаны её помнить. Я просто передала.', delay: 1100, typing: 1500 },
        ],
        choices: [
          {
            id: 'bm_remember',
            voice: 'empathy',
            text: 'Запомнила.',
            effects: { scales: { relBot: 16, stress: -6 }, flags: ['major.bot_remembered'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг. В финале эта строка появится отдельным абзацем — в любом из финалов, кроме тех, где ты её удалила.',
            resolve: 'resolved',
          },
          {
            id: 'bm_ask',
            voice: 'empathy',
            text: 'Как у тебя дела?',
            effects: { scales: { relBot: 26, weird: 8, stress: -8 }, flags: ['major.asked_twice'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг. Ласточка не отвечала одиннадцать секунд — её самая долгая пауза. Потом: «Теперь два раза. Я исправлю строку».',
            resolve: 'resolved',
            comfort: 'silence',
          },
        ],
      },
    },
  },
];
