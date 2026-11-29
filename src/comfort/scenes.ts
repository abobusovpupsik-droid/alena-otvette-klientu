/**
 * Уютные сцены — передышка и награда за низкий стресс.
 *
 * Комфорт стоит показателей: перерыв бьёт по времени обработки, кот роняет
 * ответ клиенту. В игре про метрики доброта обязана иметь цену в метриках,
 * иначе она ничего не стоит.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx } from '../engine/audio';

export const COMFORT_SCENES: Record<string, Scene> = {
  // ── кот Пельмень
  async cat(api: SceneApi) {
    sfx.purr();
    api.cat(true);
    await api.wait(1000);
    api.note('Пельмень лёг на клавиатуру. Вес 7,4 кг. В штатном расписании не значится', 'good');
    await api.wait(1200);
    await api.me('жжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжж');
    await api.wait(800);
    await api.say('sveta', 'алён у тебя всё норм');
    await api.wait(600);
    await api.say('margo', 'Это кот. Абонент поставил 5 звёзд и написал «наконец-то честный ответ».');
    store.apply({ scales: { stress: -9, relCat: 7, relTeam: 4, kpi: -1, trust: 3 } });
    await api.wait(1500);
    api.cat(false);
  },

  // ── чайник в 04:00
  async tea(api: SceneApi) {
    sfx.cozy();
    await api.say('sveta', 'чайник');
    await api.wait(550);
    await api.say('arsen', '+');
    await api.wait(450);
    await api.say('margo', 'иду');
    await api.wait(800);
    api.note('04:00 · перерыв 15 минут зафиксирован в системе (п. 13.1)', 'good');
    await api.wait(1400);
    await api.say('sveta', 'я нашла пакетик ромашки за монитором. он там с сентября. рискнём?');
    await api.wait(800);
    await api.say('arsen', 'сентябрь это свежий');
    sfx.sip();
    await api.wait(900);
    store.apply({ scales: { stress: -11, relTeam: 7, kpi: -2 } });
    api.toast('Стресс −11. Больше, чем даёт любая премия', '☕', 'good');
  },

  // ── благодарность
  async thanks(api: SceneApi) {
    sfx.resolved();
    await api.say('dasha', 'Вы не представляете, как вы помогли. Правда.');
    await api.wait(700);
    await api.say('dasha', 'Я не умею нормально благодарить, поэтому просто: спасибо.');
    await api.wait(800);
    api.note('CSAT: 5 из 5 · комментарий сохранён в карточке оператора', 'good');
    store.apply({ scales: { stress: -8, trust: 6, kpi: 2 } });
  },

  // ── тишина
  async silence(api: SceneApi) {
    api.service('Очередь пуста');
    await api.wait(2300);
    api.service('Очередь пуста');
    await api.wait(2500);
    await api.say('swallow', 'Алёна, очередь пуста уже четыре минуты. Это редко.');
    await api.wait(800);
    await api.say('swallow', 'Я ничего не буду предлагать. Просто сообщаю.');
    store.apply({ scales: { stress: -7, relBot: 5 } });
  },

  // ── окно и промзона
  async window(api: SceneApi) {
    api.note('Вы подошли к окну. Это не фиксируется системой: камера 4 туда не достаёт', 'good');
    await api.wait(1400);
    await api.say('sveta', 'ты чего встала');
    await api.wait(700);
    await api.me('Снег пошёл.');
    await api.wait(900);
    await api.say('sveta', 'о');
    await api.wait(600);
    await api.say('arsen', 'подтверждаю. снег');
    await api.wait(700);
    await api.say('margo', 'Зафиксировала.');
    store.apply({ scales: { stress: -10, relTeam: 6, weird: -3 } });
  },
};
