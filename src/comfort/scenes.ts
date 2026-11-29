/**
 * Комфортные сцены — передышка и награда за низкий стресс.
 *
 * Правило: комфорт не бесплатный. Он стоит AHT и чуть-чуть KPI.
 * Это сознательно: в игре про метрики доброта должна иметь цену в метриках.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx } from '../engine/audio';
import { el } from '../ui/dom';

export const COMFORT_SCENES: Record<string, Scene> = {
  // ── кот Пельмень
  async cat(api: SceneApi) {
    sfx.purr();
    api.cat(true);
    glow();
    await api.wait(1100);
    api.service('Пельмень лёг на клавиатуру. Вес 7.4 кг. Штатным расписанием не предусмотрен');
    await api.wait(1400);
    await api.me('жжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжж');
    await api.wait(900);
    await api.say('sveta', 'алён у тебя всё норм', { typing: 900 });
    await api.wait(700);
    await api.say('margo', 'Это кот. Клиент поставил 5 звёзд.', { typing: 1300 });
    await api.wait(900);
    api.chat.addReaction(api.chat.all()[api.chat.all().length - 2]?.id ?? '', '🐈', 3);
    store.add('stress', -9);
    store.add('relCat', 7);
    store.add('relTeam', 4);
    store.add('kpi', -1);
    await api.wait(1600);
    api.cat(false);
  },

  // ── чайник в 04:00
  async tea(api: SceneApi) {
    glow();
    sfx.cozy();
    await api.say('sveta', 'чайник', { typing: 600 });
    await api.wait(600);
    await api.say('arsen', '+', { typing: 400 });
    await api.wait(500);
    await api.say('margo', 'иду', { typing: 500 });
    await api.wait(900);
    api.service('04:00 · перерыв 15 минут зафиксирован в системе (п. 7.1)');
    await api.wait(1600);
    await api.say('sveta', 'я нашла пакетик с ромашкой за монитором. он там с сентября. рискнём?', {
      typing: 1700,
    });
    await api.wait(900);
    await api.say('arsen', 'сентябрь это свежий', { typing: 800 });
    await api.wait(1100);
    store.add('stress', -11);
    store.add('relTeam', 7);
    store.add('kpi', -2);
    api.toast('Стресс −11. Это больше, чем даёт любая премия', '🍵', 'good');
  },

  // ── благодарность клиента
  async thanks(api: SceneApi) {
    sfx.good();
    glow();
    await api.say('dasha', 'Вы не представляете, как вы помогли. Правда.', { typing: 1400 });
    await api.wait(800);
    await api.say('dasha', '', { kind: 'sticker', sticker: '🧸' });
    await api.wait(900);
    api.service('CSAT: 5 из 5 · комментарий сохранён в карточке оператора');
    store.add('stress', -8);
    store.add('trust', 6);
    store.add('kpi', 2);
  },

  // ── тишина (самая дешёвая и самая редкая награда)
  async silence(api: SceneApi) {
    api.service('Очередь пуста');
    await api.wait(2400);
    api.service('Очередь пуста');
    await api.wait(2600);
    await api.say('swallow', 'Алёна, очередь пуста уже 4 минуты. Это редко.', { typing: 1500 });
    await api.wait(900);
    await api.say('swallow', 'Я не буду ничего предлагать. Просто сообщаю.', { typing: 1400 });
    store.add('stress', -7);
    store.add('relBot', 5);
  },
};

function glow(): void {
  const frame = document.querySelector('.frame') ?? document.body;
  const g = el('div', 'comfort-glow');
  frame.appendChild(g);
  setTimeout(() => {
    g.style.transition = 'opacity 1.2s';
    g.style.opacity = '0';
    setTimeout(() => g.remove(), 1300);
  }, 4200);
}
