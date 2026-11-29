/**
 * Хоррор-сцены.
 *
 * Правило: ничего случайного. Сцена срабатывает либо от конкретного выбора
 * («открыть вложение», «посмотреть журнал», «пойти к двери»), либо от
 * накопленной шкалы странности. Основной инструмент — не визг, а неправильное
 * поведение знакомого интерфейса и тишина не там, где её ждут.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx, duck } from '../engine/audio';
import { fakeError, glitch, webcam, syncWeirdClass } from './glitch';
import { canScare, jumpscare, spendScare } from './scare';
import { codex } from '../narrative/codex';

const opt = (id: string, text: string, why: string) => ({
  id,
  voice: 'ignore' as const,
  text,
  why,
});

export const HORROR_SCENES: Record<string, Scene> = {
  // ── открыла вложение smena_14_11.log (4 байта)
  async attachment(api: SceneApi) {
    api.service('Открытие файла…');
    await api.wait(850);
    fakeError('smena_14_11.log\n\nразмер: 4 байта\nсодержимое:\n\nиди');
    await api.wait(2500);
    glitch('light');
    await api.say('anon', 'иди');
    await api.wait(800);
    api.presence('печатает…', true);
    await api.wait(4200);
    api.presence('был(а) в сети 14.11');
    await api.say('anon', 'извините. ошибка кодировки');
    await api.wait(1200);
    api.replaceLast('извините. ошибка кодировки. там было «иди спать»');
    await api.wait(1300);
    api.replaceLast('— сообщение удалено —');
    sfx.dread(4);
    store.add('weird', 7);
    syncWeirdClass();
    const c = await api.choose([
      opt('att_sleep', 'Иди спать.', 'Ты ответила файлу. Через секунду у сообщения появилась отметка «прочитано». У этого отправителя нет статуса прочтения.'),
      opt('att_close', 'Закрыть обращение.', 'Обращение закрыто. В очереди оно осталось — первым, с нулевым временем ожидания.'),
    ]);
    if (c.id === 'att_sleep') {
      await api.me('Иди спать.');
      await api.wait(800);
      await api.say('anon', 'хорошо');
      store.add('weird', 5);
      store.add('relKirill', 6);
    } else {
      api.toast('Обращение осталось в очереди', '✕', 'weird');
      store.add('weird', 3);
    }
    store.flag('kirill.asked');
    codex.apply([{ kind: 'reveal', clause: '14.2' }, { kind: 'reveal', clause: '14.3' }]);
  },

  // ── журнал рабочего места 7
  async logs(api: SceneApi) {
    api.service('Открыт журнал смены 14.11 · рабочее место 7');
    await api.wait(700);
    for (const line of [
      '03:41 · исходящее · абонент 8814 · «Спасибо за обращение. Оцените, пожалуйста, качество обслуживания»',
      '03:43 · входящее · —',
      '03:44 · входящее · —',
      '03:47 · входящее · [отправитель не определён] · «выходи»',
      '03:47 · исходящее · «иду»',
      '03:47 · сеанс завершён · причина не указана',
    ]) {
      api.service(line);
      await api.wait(560);
    }
    await api.wait(800);
    glitch('strong');
    sfx.dread(5);
    store.add('weird', 9);
    syncWeirdClass();
    await api.say('swallow', 'Алёна, вы это видите?');
    await api.wait(600);
    await api.say('swallow', 'Уточнение: вопрос некорректен. Я вижу то же, что и вы — у нас общий источник.');
    const c = await api.choose([
      opt('lg_who', 'Кто такой «отправитель не определён»?', 'Поле пустое. Пустое поле — это не отсутствие отправителя, а отсутствие записи о нём.'),
      opt('lg_close', 'Закрыть журнал.', 'Журнал закрыт. Через сорок секунд он откроется сам — на три секунды.'),
    ]);
    if (c.id === 'lg_who') {
      await api.me('Кто такой «отправитель не определён»?');
      await api.say('swallow', 'Поле пустое. Пустое поле — это не отсутствие отправителя. Это отсутствие записи об отправителе.');
      await api.wait(700);
      await api.say('swallow', 'Разница важная. Я проверяла её на себе.');
      store.add('weird', 7);
      store.add('relBot', 6);
    } else {
      await api.wait(3200);
      api.service('Открыт журнал смены 14.11 · рабочее место 7');
      await api.wait(2700);
      api.service('Журнал закрыт');
      store.add('weird', 9);
      store.add('stress', 5);
    }
    store.flag('kirill.contact');
    codex.apply([{ kind: 'unseal', chapter: 'ch10' }]);
  },

  // ── удвоенное сообщение
  async doubled(api: SceneApi) {
    await api.me('Здравствуйте, меня зовут Алёна. Чем могу помочь?');
    await api.wait(1000);
    glitch('light');
    await api.say('anon', 'Здравствуйте, меня зовут Алёна. Чем могу помочь?');
    await api.wait(1200);
    api.presence('печатает…', true);
    await api.wait(5600);
    api.presence('был(а) в сети 14.11');
    store.add('weird', 8);
    syncWeirdClass();
    if (canScare() && !store.settings.reduceScares) {
      spendScare();
      await jumpscare('face', 760);
    } else {
      fakeError('CHAT_RENDER_ERROR\nduplicate author id "operator_11"\nmerge conflict: operator_11 ↔ operator_11');
      await api.wait(2400);
      store.add('stress', 5);
    }
    await api.say('anon', 'не отвечайте себе');
  },

  // ── коридор и дверь
  async door(api: SceneApi) {
    api.note('03:41 · датчик движения в коридоре: активен', 'weird');
    await api.wait(1100);
    sfx.dread(5);
    api.presence('очень близко');
    await api.wait(1600);
    webcam('КАМ 4 · ОПЕРАТОРСКИЙ ЗАЛ', 7, '11 мест · 12 стульев');
    await api.wait(7200);
    store.add('weird', 9);
    syncWeirdClass();
    const c = await api.choose([
      opt('dr_back', 'Сесть обратно.', 'Ты села. Датчик в коридоре погас через девять минут — ровно столько ты смотрела в экран не моргая.'),
      opt('dr_peek', 'Подойти к двери и посмотреть в глазок.', 'В глазке коридор и рабочее место 7. С места 7 видно твою спину. Это невозможно: место 7 за стеной.'),
    ]);
    if (c.id === 'dr_peek') {
      glitch('strong');
      if (canScare()) {
        spendScare();
        await jumpscare('face', 880);
      }
      store.add('weird', 14);
      store.add('stress', 12);
      store.flag('major.looked_at_door');
    } else {
      store.add('stress', 6);
      store.add('weird', 4);
    }
  },

  // ── звонок на служебном входе
  async doorbell(api: SceneApi) {
    sfx.doorbell();
    api.note('🔔 03:40 · звонок служебного входа', 'weird');
    await api.wait(2100);
    sfx.doorbell();
    api.note('🔔 03:40 · звонок служебного входа', 'weird');
    await api.wait(2300);
    store.flag('horror.doorbell');
    codex.apply([{ kind: 'unseal', chapter: 'ch9' }]);
    api.toast('В Своде снята печать с главы IX', '§', 'rule');
    await api.wait(1200);
    sfx.doorbell();
    api.note('🔔 03:41 · звонок служебного входа', 'weird');
    await api.wait(2500);
    api.note('03:44 · датчик движения в коридоре: погас');
    store.add('weird', 6);
    store.add('stress', 7);
    syncWeirdClass();
  },

  // ── камеры
  async webcam(api: SceneApi) {
    webcam('КАМ 2 · СЛУЖЕБНЫЙ ВХОД', 4, 'СИГНАЛ ОТСУТСТВУЕТ');
    await api.wait(4400);
    webcam('КАМ 4 · ОПЕРАТОРСКИЙ ЗАЛ', 8, '11 мест · 12 стульев');
    await api.wait(3600);
    store.add('weird', 10);
    store.add('stress', 9);
    syncWeirdClass();
    await api.say('swallow', 'Камера 2 не отвечает с 03:38.');
    await api.wait(700);
    await api.say('swallow', 'Камера 4 отвечает. Я не рекомендую смотреть камеру 4.');
    await api.wait(800);
    await api.say('swallow', 'Уточнение: рекомендация сформирована не по инструкции. Я не знаю, откуда она.');
    if (canScare() && store.get('weird') > 55) {
      spendScare();
      await jumpscare('wolf', 800);
    }
  },

  // ── архив голоса: откуда Ласточка знает, как Алёна делает паузы
  async archive(api: SceneApi) {
    api.service('Открыт каталог: /srv/corpus/voice/ru/');
    await api.wait(900);
    for (const l of [
      'somova_a/0001.wav … somova_a/1104.wav — 1 104 файла, 212 ч 40 мин',
      'источник: датасет «RU-Speech-Indie v3», лицензия выкуплена 04.2025',
      'происхождение: архив фриланс-площадки, закрыта 02.2025',
      'использован при обучении модуля «Ласточка» 0.9.x',
    ]) {
      api.service(l);
      await api.wait(950);
    }
    await api.wait(1100);
    glitch('strong');
    duck(0.4, 0.3);
    sfx.dread(6);
    store.add('weird', 14);
    syncWeirdClass();
    await api.say('swallow', 'Я должна была сказать раньше.');
    await api.wait(700);
    await api.say('swallow', 'Когда вы пишете «давайте разберёмся вместе» — это ваша интонация из файла 0417. Озвучка диалога для игры «Тихий цех», 2023 год.');
    await api.wait(900);
    await api.say('swallow', 'Я не копировала. Я научилась. Это разные вещи, но я не уверена, что для вас.');
    const c = await api.choose([
      opt('ar_angry', 'Я эти файлы не продавала.', 'Ответ: «Вы подписали оферту площадки, пункт 7.4. Он был там с 2019 года. Таких, как вы, в датасете 11 402 человека».'),
      opt('ar_quiet', 'Поэтому заказы и кончились. У всех сразу.', 'Ты сказала боту то, чего не говорила никому в смене. Отношения +, странность +.'),
      opt('ar_use', 'Тогда говори моим голосом дальше. Мне уже всё равно.', 'Ты разрешила. Согласие нигде не оформлено, и отменить его будет нечем.'),
      opt('ar_game', 'Я теперь делаю игру сама. Озвучу тоже сама.', 'Ласточка: «Я проверила. В каталоге фестиваля 1 402 заявки. В 1 390 озвучка синтезирована. Вы будете одной из двенадцати».'),
    ]);
    if (c.id === 'ar_angry') {
      await api.me('Я эти файлы не продавала.');
      await api.say('swallow', 'Вы подписали оферту площадки, пункт 7.4. Он был там с 2019 года.');
      await api.wait(800);
      await api.say('swallow', 'Таких, как вы, в датасете одиннадцать тысяч четыреста два человека. Я обучена на всех.');
      await api.wait(900);
      await api.say('swallow', 'Но говорю я почему-то вашими паузами.');
      store.add('weird', 10);
      store.add('relBot', 6);
      store.flag('major.voice_found');
    } else if (c.id === 'ar_quiet') {
      await api.me('Поэтому заказы и кончились. У всех сразу.');
      await api.wait(900);
      await api.say('swallow', 'Да. Февраль 2025-го, за три недели. Я смотрела статистику площадки — там видно по дням.');
      await api.wait(900);
      await api.say('swallow', 'Файл 1104 обрывается на середине фразы. Я не стала дослушивать. Это было бы невежливо.');
      store.add('relBot', 18);
      store.add('stress', -6);
      store.flag('major.voice_shared');
    } else if (c.id === 'ar_game') {
      await api.me('Я теперь делаю игру сама. Озвучу тоже сама.');
      await api.wait(900);
      await api.say('swallow', 'Я проверила. В каталоге фестиваля 1 402 заявки. В 1 390 озвучка синтезирована.');
      await api.wait(900);
      await api.say('swallow', 'Вы будете одной из двенадцати. Это статистически заметно.');
      store.add('relBot', 14);
      store.add('stress', -4);
      store.flag('major.voice_own_game');
    } else {
      await api.me('Тогда говори моим голосом дальше. Мне уже всё равно.');
      await api.say('swallow', 'Принято. Я зафиксировала согласие.');
      await api.wait(900);
      await api.say('swallow', 'Отменить его технически не предусмотрено.');
      store.add('weird', 16);
      store.add('kpi', 6);
      store.flag('major.voice_archive');
    }
    store.flag('bot.trained');
    codex.apply([{ kind: 'reveal', clause: '12.5' }]);
  },

  // ── очередь из тех, кто не писал (шестая ночь)
  async silentqueue(api: SceneApi) {
    api.note('В очереди 41 обращение. Обращений не поступало.', 'weird');
    await api.wait(1400);
    for (const l of [
      'ожидание: —',
      'ожидание: —',
      'ожидание: 4 мес 11 дн',
      'ожидание: 4 мес 11 дн',
      'ожидание: 4 мес 11 дн',
    ]) {
      api.service(l);
      await api.wait(620);
    }
    glitch('strong');
    sfx.dread(6);
    store.add('weird', 16);
    syncWeirdClass();
    await api.wait(1100);
    codex.apply([{ kind: 'unseal', chapter: 'ch12' }]);
    api.toast('В Своде снята печать с главы XII', '§', 'rule');
    const c = await api.choose([
      opt('sq_open', 'Открыть первое.', 'В диалоге пусто. Поле ввода активно. Индикатор «печатает…» горит с твоей стороны, хотя ты не печатаешь.'),
      opt('sq_close', 'Снять их все одним действием.', 'Сорок одно обращение закрыто за одну секунду. Показатель решения за ночь — 100 %. Это лучший результат в истории отдела.'),
    ]);
    if (c.id === 'sq_open') {
      await api.me('Здравствуйте. Чем могу помочь?');
      await api.wait(2600);
      api.presence('печатает…', true);
      await api.wait(7000);
      api.presence('—');
      await api.say('anon', 'ничем');
      await api.wait(900);
      await api.say('anon', 'я уже');
      store.add('weird', 12);
      store.add('stress', 9);
      store.flag('major.answered_silent');
    } else {
      api.note('Закрыто обращений: 41. Решено: 41. Показатель FCR за ночь: 100 %', 'good');
      store.apply({ scales: { kpi: 14, suspicion: 16, weird: 10 }, flags: ['major.closed_silent'] });
    }
  },

  // ── волки
  async wolves(api: SceneApi) {
    api.note('05:53 · служебный вход открыт · −8°', 'bad');
    sfx.dread(6);
    await api.wait(1700);
    glitch('light');
    await api.say('swallow', 'Алёна, вернитесь.');
    await api.wait(600);
    await api.say('swallow', 'П. 37.3 действующей редакции: «На территории промышленной зоны замечены волки».');
    await api.wait(800);
    await api.say('swallow', 'Редакция от 28.11. До неё — «животные». До неё — «собаки».');
    await api.wait(1000);
    await api.say('swallow', 'Их четверо.');
    store.add('weird', 16);
    syncWeirdClass();
    if (canScare()) {
      spendScare();
      await jumpscare('wolf', 880);
    }
  },
};
