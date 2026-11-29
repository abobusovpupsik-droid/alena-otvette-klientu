import type { Dialogue } from '../types';

/**
 * СМЕНА 4 — «Волки». Snyder: «All Is Lost» + «Dark Night of the Soul».
 * Хоррор здесь не случаен: он срабатывает либо от накопленной странности,
 * либо от конкретных выборов прошлых смен (вложение, логи, слияние с ботом).
 */

export const SHIFT4: Dialogue[] = [
  // ───────────── Безымянный чат
  {
    id: 'd4_nameless',
    client: 'anon',
    shift: 4,
    order: 1,
    topic: '',
    entry: 'a',
    cond: { minScale: { weird: 28 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'вы уже отвечали на это сообщение', typing: 3200, glitch: 'glitch-text' },
          { kind: 'deleted', delay: 1600 },
          { text: 'вы уже отвечали на это сообщение', delay: 2400, typing: 2800 },
        ],
        choices: [
          {
            id: 'nm_answer',
            voice: 'ignore',
            text: 'Ответить.',
            effects: { scales: { weird: 20, stress: 14, suspicion: 8 }, flags: ['major.answered_nameless'] },
            why: 'Крупный флаг. Твоё сообщение появилось в чате дважды: один раз как исходящее, один раз как входящее — от тебя же, минуту назад.',
            horror: 'doubled',
          },
          {
            id: 'nm_rules',
            voice: 'protocol',
            text: 'Открыть «Перечень правил».',
            hint: 'как монитор в FNAF',
            effects: { scales: { weird: -8, stress: -4, suspicion: -3 }, flags: ['med.rules_as_shield'] },
            why: 'Регламент здесь работает как монитор камер: пока он открыт, чат ведёт себя прилично. Это единственный полезный пункт перечня за всю игру — и он не записан ни в одном пункте.',
            resolve: 'resolved',
          },
          {
            id: 'nm_close',
            voice: 'ignore',
            text: 'Закрыть диалог и не смотреть.',
            effects: { scales: { weird: 6, stress: 7, kpi: -3 }, flags: ['med.looked_away'] },
            why: 'П. 5.4 нарушен — оператор завершил диалог первым. Чат закрылся. Счётчик непрочитанных вырос на один и не уменьшается.',
            resolve: 'abandoned',
          },
        ],
        onTimeout: { scales: { weird: 12, stress: 10 }, goto: 'a' },
      },
    },
  },

  // ───────────── Кирилл пишет (если читала логи)
  {
    id: 'd4_kirill',
    client: 'kirill',
    shift: 4,
    order: 2,
    topic: 'был(а) в сети 14.11',
    entry: 'a',
    cond: { flags: ['major.read_kirill_logs'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'привет', typing: 4200 },
          { text: 'ты видела логи', delay: 1800, typing: 2200 },
          { text: 'не ходи к двери', delay: 1600, typing: 1800 },
        ],
        choices: [
          {
            id: 'ki_where',
            voice: 'empathy',
            text: 'Кирилл, где ты?',
            effects: { scales: { relKirill: 20, weird: 14, stress: 9 }, flags: ['major.kirill_contact'] },
            why: 'Он печатает 54 секунды. Приходит одно слово: «близко». Ось «Кирилл» открыта для исхода «спасён» — но только если в смене 5 ты не откроешь дверь.',
            goto: 'b',
          },
          {
            id: 'ki_proto',
            voice: 'protocol',
            text: 'Сотрудник Кирилл числится в графике. Если это он — отметьтесь в системе.',
            effects: { scales: { relKirill: -10, weird: 10, suspicion: 4, kpi: 2 }, flags: ['med.kirill_dismissed'] },
            why: 'Через 2 секунды в системе появилась отметка: «оператор 7, смена 29.11, статус: на рабочем месте». Место 7 пустое. Ты смотришь на него прямо сейчас.',
            goto: 'b_cold',
          },
          {
            id: 'ki_door',
            voice: 'ignore',
            text: 'Посмотреть в сторону двери.',
            effects: { scales: { weird: 22, stress: 16 }, flags: ['major.looked_at_door'] },
            why: 'Крупный флаг. Дверь закрыта. Под дверью — полоска света из коридора, в которой нет тени. В коридоре горит датчик движения.',
            horror: 'door',
          },
          {
            id: 'ki_report',
            voice: 'escalate',
            text: 'Сообщить Руслану, что с места 7 кто-то пишет.',
            effects: { scales: { suspicion: -6, relTeam: 4, weird: 8, relKirill: -6 }, flags: ['med.reported_kirill'] },
            why: 'Руслан ответит через 4 минуты: «место 7 выведено из эксплуатации 15.11, писать оттуда некому, иди работай». Подозрение системы снизилось — она любит тех, кто докладывает.',
            resolve: 'escalated',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'близко', typing: 54000 },
          { text: 'алён не открывай', delay: 2200, typing: 2600 },
          { text: 'я 14-го открыл', delay: 2000, typing: 2400 },
        ],
        choices: [
          {
            id: 'kib_promise',
            voice: 'empathy',
            text: 'Не открою. Обещаю.',
            effects: { scales: { relKirill: 24, weird: 8, stress: -4 }, flags: ['major.promise_kirill'], axes: { kirill: 'saved' } },
            why: 'Крупный флаг и сдвиг оси «Кирилл» к «спасён». В смене 5 будет звонок в дверь. Обещание будет единственным, что удержит руку.',
            resolve: 'resolved',
          },
          {
            id: 'kib_ask',
            voice: 'protocol',
            text: 'Что было за дверью?',
            effects: { scales: { weird: 18, relKirill: 10, stress: 12 }, flags: ['med.kirill_asked_door'] },
            why: 'Ответ: «то же что и сейчас». Сообщение удалено через 3 секунды. В логе чата его нет — но в твоей ленте оно осталось.',
            goto: 'c',
          },
        ],
      },
      b_cold: {
        id: 'b_cold',
        incoming: [
          { kind: 'service', text: 'Оператор 7 отметился в системе: смена 29.11, статус «на рабочем месте»', delay: 1200 },
          { text: 'отметился', delay: 1800, typing: 2000 },
          { text: 'теперь я в графике', delay: 1500, typing: 1800 },
          { text: 'спасибо алён', delay: 1400 },
        ],
        choices: [
          {
            id: 'kibc_ok',
            voice: 'ignore',
            text: 'Закрыть чат.',
            effects: { scales: { weird: 16, stress: 11, relKirill: -4 }, flags: ['med.kirill_in_schedule'] },
            why: 'Ты вернула в график человека, которого нет. В смене 5 он получит смену — ту же, что и ты.',
            resolve: 'resolved',
          },
          {
            id: 'kibc_undo',
            voice: 'protocol',
            text: 'Снять отметку.',
            effects: { scales: { weird: 11, suspicion: 7, relKirill: -14, kpi: -3 }, flags: ['major.erased_kirill'], axes: { kirill: 'betrayed' } },
            why: 'Крупный флаг и сдвиг оси к «предала». Отметка снята. Строка в графике стала пустой. Чат удалён — не тобой.',
            resolve: 'resolved',
          },
        ],
      },
      c: {
        id: 'c',
        incoming: [
          { text: 'то же что и сейчас', typing: 2600 },
          { kind: 'deleted', delay: 3000 },
        ],
        choices: [
          {
            id: 'kic_promise',
            voice: 'empathy',
            text: 'Я не открою.',
            effects: { scales: { relKirill: 20, stress: -3, weird: 6 }, flags: ['major.promise_kirill'], axes: { kirill: 'saved' } },
            why: 'Обещание дано после того, как ты узнала, что за дверью. Это делает его сильнее — в финале оно выдержит два звонка вместо одного.',
            resolve: 'resolved',
          },
          {
            id: 'kic_look',
            voice: 'ignore',
            text: 'Встать и посмотреть в глазок.',
            effects: { scales: { weird: 26, stress: 20 }, flags: ['major.looked_at_door'] },
            why: 'Крупный флаг. В глазке — коридор. В коридоре — рабочее место 7. С него видно твою спину.',
            horror: 'door',
          },
        ],
      },
    },
  },

  // ───────────── Перечень дописывает себя
  {
    id: 'd4_rules',
    client: 'regulation',
    shift: 4,
    order: 3,
    topic: 'Редакция 4.2.•',
    entry: 'a',
    cond: { minScale: { suspicion: 30 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { kind: 'service', text: 'Перечень правил обновлён. Редакция изменена.', delay: 600 },
          { text: 'П. 9.1. Оператор обязан находиться на рабочем месте.', typing: 1800 },
          { text: 'П. 9.2. Оператор находится на рабочем месте.', delay: 1200, typing: 1400 },
          { text: 'П. 9.3. Это не требование. Это описание.', delay: 1400, typing: 1600, glitch: 'glitch-text' },
        ],
        choices: [
          {
            id: 'rg_read',
            voice: 'protocol',
            text: 'Прочитать внимательно.',
            effects: {
              scales: { weird: 16, suspicion: 9, stress: 8 },
              flags: ['med.read_selfwritten'],
              rules: [
                { kind: 'selfwrite', ruleId: 'r9_1', text: 'Оператор обязан находиться на рабочем месте.' },
                { kind: 'selfwrite', ruleId: 'r9_2', text: 'Оператор находится на рабочем месте.' },
                { kind: 'selfwrite', ruleId: 'r9_3', text: 'Это не требование. Это описание.' },
              ],
            },
            why: 'Три пункта добавлены в перечень с пометкой «автор правки: не указан». Разница между 9.1 и 9.2 — одно слово «обязан». Разница между требованием и фактом.',
            goto: 'b',
          },
          {
            id: 'rg_strike',
            voice: 'aggro',
            text: 'Зачеркнуть п. 9.3.',
            hint: 'можно ли спорить с документом',
            effects: {
              scales: { weird: 20, suspicion: 14, stress: 6, kpi: -4 },
              flags: ['major.fought_rules'],
              rules: [
                { kind: 'selfwrite', ruleId: 'r9_1', text: 'Оператор обязан находиться на рабочем месте.' },
                { kind: 'selfwrite', ruleId: 'r9_3', text: 'Это не требование. Это описание.' },
                { kind: 'strike', ruleId: 'r9_3' },
              ],
            },
            why: 'Крупный флаг. Пункт зачёркнут. Через 11 секунд он появился снова — ниже, под номером 9.4, с тем же текстом и припиской «восстановлен автоматически».',
            boss: 'regulation',
          },
          {
            id: 'rg_close',
            voice: 'ignore',
            text: 'Закрыть перечень.',
            effects: { scales: { weird: 9, stress: 5 }, flags: ['med.closed_rules'] },
            why: 'Перечень закрыт. Иконка перечня в панели сменила цвет на красный и обратно — за один кадр. Если ты не успела заметить, это не считается.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'П. 9.4. Вы прочитали пункт 9.3.', typing: 1400 },
          { text: 'П. 9.5. Пункты, которые вы прочитали, вступают в силу.', delay: 1200, typing: 1600 },
        ],
        choices: [
          {
            id: 'rgb_fight',
            voice: 'aggro',
            text: 'Я не подписывала этот перечень.',
            effects: {
              scales: { weird: 14, suspicion: 10, stress: 7 },
              flags: ['major.fought_rules'],
              rules: [{ kind: 'selfwrite', ruleId: 'r9_5', text: 'Пункты, которые вы прочитали, вступают в силу.' }],
            },
            why: 'Крупный флаг. Ты оспорила документ вслух. Документ ответил тем, чем отвечают документы — следующей редакцией.',
            boss: 'regulation',
          },
          {
            id: 'rgb_sign',
            voice: 'protocol',
            text: 'Принято. Ознакомлена.',
            effects: {
              scales: { kpi: 8, suspicion: -10, weird: 18, relBot: -6 },
              flags: ['major.accepted_rules'],
              axes: { weird: 'systemPart' },
              rules: [
                { kind: 'selfwrite', ruleId: 'r9_4', text: 'Вы прочитали пункт 9.3.' },
                { kind: 'selfwrite', ruleId: 'r9_5', text: 'Пункты, которые вы прочитали, вступают в силу.' },
              ],
            },
            why: 'Крупный флаг и сдвиг оси «странность» к «часть системы». KPI вырос, подозрение упало: система перестала за тобой следить. Следить больше не за чем.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Дверной звонок
  {
    id: 'd4_doorbell',
    client: 'wolves',
    shift: 4,
    order: 4,
    topic: '03:40',
    entry: 'a',
    cond: { minScale: { weird: 40 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { kind: 'service', text: '🔔 Сработал звонок служебного входа. Камера недоступна.', delay: 400 },
          { from: 'swallow', text: 'Алёна, на служебном входе кто-то есть. Камера 2 не отвечает.', delay: 1400, typing: 1600 },
          { from: 'swallow', text: 'П. 8.1: при срабатывании сигнализации периметра оператор остаётся на рабочем месте.', delay: 1100, typing: 1400 },
        ],
        choices: [
          {
            id: 'db_stay',
            voice: 'protocol',
            text: 'Остаться на месте. П. 8.1.',
            hint: 'регламент на твоей стороне',
            effects: { scales: { weird: 8, stress: 10, suspicion: -4, kpi: 2 }, flags: ['major.stayed_inside', 'horror.doorbell'] },
            why: 'Крупный флаг. Это один из двух случаев за игру, когда регламент защищает, а не топит. В перечне раскрылись п. 8.1 и 8.2 — про животных на территории промзоны.',
            horror: 'doorbell',
          },
          {
            id: 'db_cam',
            voice: 'ignore',
            text: 'Открыть камеры.',
            effects: { scales: { weird: 18, stress: 14 }, flags: ['major.opened_cams', 'horror.doorbell'] },
            why: 'Крупный флаг. Камера 2 не отвечает. Камера 4 смотрит в операторский зал. На камере 4 видно одиннадцать рабочих мест и двенадцать стульев.',
            horror: 'webcam',
          },
          {
            id: 'db_go',
            voice: 'aggro',
            text: 'Пойти открыть.',
            hint: 'Кирилл просил не открывать',
            cond: { notFlags: ['major.promise_kirill'] },
            effects: {
              scales: { weird: 30, stress: 22 },
              flags: ['major.opened_door'],
              axes: { weird: 'wolves', body: 'hurt' },
            },
            why: 'Крупный флаг и сдвиг двух осей сразу. Ты вышла в коридор в 03:41. На территории промзоны действительно есть животные — п. 8.2, редакция от 28.11, где слово «животные» заменено на «волки».',
            horror: 'wolves',
          },
          {
            id: 'db_promise',
            voice: 'empathy',
            text: 'Я обещала не открывать.',
            cond: { flags: ['major.promise_kirill'] },
            effects: { scales: { weird: 4, stress: -6, relKirill: 14 }, flags: ['major.kept_promise', 'horror.doorbell'], axes: { kirill: 'saved' } },
            why: 'Обещание держит. Звонок прозвонил ещё дважды и смолк. В 03:44 датчик движения в коридоре погас — впервые за ночь.',
            resolve: 'resolved',
          },
        ],
        onTimeout: { scales: { weird: 14, stress: 12 }, goto: 'a' },
      },
    },
  },

  // ───────────── Комфорт: кот и чай (награда за низкий стресс)
  {
    id: 'd4_cat',
    client: 'sveta',
    shift: 4,
    order: 5,
    topic: 'ночная смена 🦉',
    entry: 'a',
    cond: { maxScale: { stress: 55 } },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { from: 'sveta', text: 'алён ты живая', typing: 1100 },
          { from: 'arsen', text: 'она живая, у неё кот на клавиатуре', delay: 800 },
          { from: 'kiryuha', text: 'жжжжжжжжжжжжжжжжжжжжжжжж', delay: 600, glitch: '' },
          { from: 'margo', text: 'Пельмень опять отправил клиенту 400 букв «ж». Клиент поставил 5 звёзд.', delay: 900, typing: 1300 },
          { from: 'sveta', text: 'я поставила чайник. иди', delay: 900 },
        ],
        choices: [
          {
            id: 'cat_go',
            voice: 'empathy',
            text: 'Иду. Пельмень, слезь.',
            effects: { scales: { stress: -18, relCat: 12, relTeam: 10, kpi: -2 }, flags: ['med.tea_break', 'med.cat_moment'] },
            why: 'П. 7.1: перерыв 15 минут фиксируется в системе. Ты его взяла. Стресс −18, AHT вырос, и ни один отчёт не покажет, что это была лучшая инвестиция смены.',
            resolve: 'resolved',
            comfort: 'tea',
          },
          {
            id: 'cat_stay',
            voice: 'protocol',
            text: 'Не могу, очередь.',
            effects: { scales: { kpi: 5, stress: 9, relTeam: -5, relCat: -3 }, flags: ['med.no_break'] },
            why: 'Occupancy 97% при потолке 85–90%. В отчёте это будет «высокая вовлечённость». В теле это будет по-другому.',
            resolve: 'resolved',
          },
          {
            id: 'cat_meme',
            voice: 'meme',
            text: 'Пельмень — единственный сотрудник с положительным NPS. Повысьте его.',
            effects: { scales: { stress: -15, relCat: 16, relTeam: 14, kpi: -1 }, flags: ['med.tea_break', 'med.cat_moment', 'minor.joke7'] },
            why: 'Марго поставила 💀. Арсен написал «+». Света прислала фото чайника. Это и есть та самая передышка, ради которой существуют комфортные сцены.',
            resolve: 'resolved',
            comfort: 'cat',
          },
        ],
      },
    },
  },
];
