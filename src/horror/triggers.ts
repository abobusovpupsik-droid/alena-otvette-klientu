/**
 * Хоррор-сцены.
 *
 * Все срабатывают «заслуженно»: либо от конкретного выбора
 * («открыть вложение», «посмотреть логи», «пойти открыть дверь»),
 * либо от накопленной шкалы weird. Ничего случайного.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx } from '../engine/audio';
import { fakeError, glitch, webcam, syncWeirdClass } from './glitch';
import { canScare, jumpscare, spendScare } from './scare';
import { rulebook } from '../narrative/rules';

const yes = (id: string, text: string, why: string) => ({
  id,
  voice: 'ignore' as const,
  text,
  why,
});

export const HORROR_SCENES: Record<string, Scene> = {
  // ── открыла вложение smena_14_11.log (4 байта)
  async attachment(api: SceneApi) {
    api.service('Файл открывается…');
    await api.wait(900);
    fakeError('smena_14_11.log\n\nразмер: 4 байта\nсодержимое:\n\nиди');
    await api.wait(2600);
    glitch('light');
    await api.say('anon', 'иди', { typing: 2200 });
    await api.wait(900);
    api.presence('печатает…', 'typing');
    await api.wait(4200);
    api.presence('был(а) в сети 14.11');
    const mid = await api.say('anon', 'извините. ошибка кодировки', { typing: 1600 });
    await api.wait(1400);
    api.chat.editMsg(mid, 'извините. ошибка кодировки. там было «иди спать»');
    await api.wait(1200);
    api.chat.deleteMsg(mid);
    sfx.dread(4);
    store.add('weird', 6);
    syncWeirdClass();
    const c = await api.choose([
      yes('att_sleep', 'Иди спать.', 'Ты ответила файлу. Файл прочитал — в чате появилась «✓✓», хотя у этого номера нет статуса прочтения.'),
      yes('att_close', 'Закрыть чат.', 'Чат закрыт. В списке он остался — на первой позиции, закреплённый. Ты его не закрепляла.'),
    ]);
    if (c.id === 'att_sleep') {
      await api.me('Иди спать.');
      await api.wait(900);
      api.chat.markRead();
      await api.say('anon', 'хорошо', { typing: 3400 });
      store.add('weird', 5);
      store.add('relKirill', 6);
    } else {
      api.toast('Чат закреплён', '📌', 'weird');
      store.add('weird', 3);
    }
    rulebook.apply([{ kind: 'reveal', ruleId: 'r7_6' }]);
    store.flag('kirill.asked');
  },

  // ── логи Кирилла
  async logs(api: SceneApi) {
    api.service('Открыт журнал смены 14.11 · рабочее место 7');
    await api.wait(800);
    for (const line of [
      '03:41 · исходящее · клиент 8814 · «Спасибо за обращение. Оцените, пожалуйста, качество обслуживания»',
      '03:43 · входящее · —',
      '03:44 · входящее · —',
      '03:47 · входящее · [отправитель не определён] · «выходи»',
      '03:47 · исходящее · «иду»',
      '03:47 · сессия завершена · причина: не указана',
    ]) {
      await api.say('kirill', line, { typing: 420, kind: 'text' });
      await api.wait(260);
    }
    await api.wait(900);
    glitch('strong');
    sfx.dread(5);
    store.add('weird', 8);
    syncWeirdClass();
    await api.say('swallow', 'Алёна, вы это видите?', { typing: 1400 });
    await api.wait(700);
    await api.say('swallow', 'Уточнение: вопрос некорректен. Я вижу то же, что и вы — у нас общий источник.', { typing: 1800 });
    const c = await api.choose([
      yes('lg_who', 'Кто такой «отправитель не определён»?', 'Ласточка: «Поле пустое. Пустое поле — это не отсутствие отправителя. Это отсутствие записи об отправителе».'),
      yes('lg_close', 'Закрыть журнал.', 'Журнал закрыт. Через 40 секунд он откроется снова, на три секунды, и закроется сам. Ты это увидишь.'),
    ]);
    if (c.id === 'lg_who') {
      await api.me('Кто такой «отправитель не определён»?');
      await api.say('swallow', 'Поле пустое. Пустое поле — это не отсутствие отправителя. Это отсутствие записи об отправителе.', { typing: 2200 });
      await api.wait(900);
      await api.say('swallow', 'Разница важная. Я проверяла её на себе.', { typing: 1700 });
      store.add('weird', 7);
      store.add('relBot', 6);
    } else {
      await api.wait(3200);
      api.service('Открыт журнал смены 14.11 · рабочее место 7');
      await api.wait(2800);
      api.service('Журнал закрыт');
      store.add('weird', 9);
      store.add('stress', 5);
    }
    store.axis({ kirill: 'notfound' });
  },

  // ── удвоенное сообщение
  async doubled(api: SceneApi) {
    const id = await api.me('Здравствуйте, меня зовут Алёна. Чем могу помочь?');
    await api.wait(1100);
    glitch('light');
    await api.say('anon', 'Здравствуйте, меня зовут Алёна. Чем могу помочь?', { typing: 300 });
    await api.wait(1400);
    api.chat.addReaction(id, '💀', 1);
    await api.wait(800);
    api.presence('печатает…', 'typing');
    await api.wait(6000);
    api.presence('был(а) в сети 14.11');
    store.add('weird', 8);
    syncWeirdClass();
    if (canScare() && !store.settings.reduceScares) {
      spendScare();
      await jumpscare('face', 780);
    } else {
      fakeError('CHAT_RENDER_ERROR: duplicate author id "operator_11"\nmerge conflict: operator_11 ↔ operator_11');
      await api.wait(2400);
      store.add('stress', 5);
    }
    await api.say('anon', 'не отвечайте себе', { typing: 2600 });
  },

  // ── дверь
  async door(api: SceneApi) {
    api.service('03:41 · датчик движения в коридоре: активен');
    await api.wait(1200);
    sfx.dread(5);
    api.presence('очень близко', 'plain');
    await api.wait(1800);
    webcam('CAM 4 · ОПЕРАТОРСКИЙ ЗАЛ', 7, '11 мест · 12 стульев');
    await api.wait(7400);
    store.add('weird', 9);
    syncWeirdClass();
    const c = await api.choose([
      yes('dr_back', 'Сесть обратно.', 'Ты села. Датчик движения в коридоре погас через девять минут — ровно столько ты смотрела в экран, не моргая.'),
      yes('dr_peek', 'Посмотреть в глазок.', 'В глазке коридор и рабочее место 7. С места 7 видно твою спину. Это физически невозможно: место 7 за стеной.'),
    ]);
    if (c.id === 'dr_peek') {
      glitch('strong');
      if (canScare()) {
        spendScare();
        await jumpscare('face', 900);
      }
      store.add('weird', 14);
      store.add('stress', 12);
      store.flag('major.looked_at_door');
    } else {
      store.add('stress', 6);
      store.add('weird', 4);
    }
  },

  // ── звонок в дверь
  async doorbell(api: SceneApi) {
    sfx.doorbell();
    api.service('🔔 03:40 · звонок служебного входа');
    await api.wait(2200);
    sfx.doorbell();
    api.service('🔔 03:40 · звонок служебного входа');
    await api.wait(2400);
    rulebook.apply([{ kind: 'reveal', ruleId: 'r8_1' }, { kind: 'reveal', ruleId: 'r8_2' }]);
    api.toast('В перечень добавлен раздел 8', '📕', 'rule');
    await api.wait(1200);
    sfx.doorbell();
    api.service('🔔 03:41 · звонок служебного входа');
    await api.wait(2600);
    api.service('03:44 · датчик движения в коридоре: погас');
    store.add('weird', 6);
    store.add('stress', 7);
    syncWeirdClass();
  },

  // ── камеры
  async webcam(api: SceneApi) {
    webcam('CAM 2 · СЛУЖЕБНЫЙ ВХОД', 4, 'СИГНАЛ ОТСУТСТВУЕТ');
    await api.wait(4600);
    webcam('CAM 4 · ОПЕРАТОРСКИЙ ЗАЛ', 8, '11 мест · 12 стульев');
    await api.wait(4000);
    store.add('weird', 10);
    store.add('stress', 9);
    syncWeirdClass();
    await api.say('swallow', 'Камера 2 не отвечает с 03:38.', { typing: 1200 });
    await api.wait(800);
    await api.say('swallow', 'Камера 4 отвечает. Я не рекомендую смотреть камеру 4.', { typing: 1700 });
    await api.wait(900);
    await api.say('swallow', 'Уточнение: рекомендация сформирована не по инструкции. Я не знаю, откуда она.', { typing: 2100 });
    if (canScare() && store.get('weird') > 55) {
      spendScare();
      await jumpscare('wolf', 820);
    }
  },

  // ── волки
  async wolves(api: SceneApi) {
    api.service('05:53 · служебный вход открыт · −8°');
    sfx.dread(6);
    await api.wait(1800);
    glitch('light');
    await api.say('swallow', 'Алёна, вернитесь.', { typing: 900 });
    await api.wait(700);
    await api.say('swallow', 'П. 8.2 действующей редакции: «На территории промзоны замечены волки».', { typing: 1600 });
    await api.wait(900);
    await api.say('swallow', 'Редакция от 28.11. Предыдущая формулировка — «животные». До неё — «собаки».', { typing: 1900 });
    await api.wait(1100);
    await api.say('swallow', 'Их четверо.', { typing: 1400 });
    store.add('weird', 16);
    syncWeirdClass();
    if (canScare()) {
      spendScare();
      await jumpscare('wolf', 900);
    }
  },
};
