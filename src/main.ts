import './styles/theme.css';
import './styles/chat.css';
import './styles/ui.css';

import { el, esc, installWallpaper } from './ui/dom';
import { installToasts } from './ui/toast';
import { store } from './engine/state';
import { loadSettings, saveSettings, loadRuns, loadGame, hasSave, clearSave } from './engine/save';
import { unlockAudio, startHum } from './engine/audio';
import { Director } from './engine/director';
import { rulebook } from './narrative/rules';
import { syncWeirdClass } from './horror/glitch';
import { randomSeed, dailySeed, seedFromString } from './engine/rng';
import { openGallery } from './ui/panels';
import { TOTAL_ENDINGS } from './narrative/endings';
import type { Difficulty } from './narrative/types';

const app = document.getElementById('app')!;
const frame = el('div', 'frame');
const wall = el('div', 'wallpaper');
frame.appendChild(wall);
app.appendChild(frame);

store.settings = loadSettings();
document.documentElement.dataset.theme = store.settings.theme;
document.documentElement.dataset.photosensitive = store.settings.photosensitive ? '1' : '0';
document.documentElement.style.setProperty('--font-scale', String(store.settings.fontScale));
installWallpaper();
installToasts(frame);

const director = new Director(frame);
director.mount();

// ───────────────────────────────────────────── стартовый экран

async function boot(): Promise<void> {
  const runs = await loadRuns();
  store.s.runs = runs;
  store.s.ngPlus = runs.length;

  const screen = el('div', 'boot');
  let diff: Difficulty = store.settings.difficulty;
  let seed = randomSeed();
  const canContinue = await hasSave();

  const render = () => {
    screen.innerHTML = '';
    const bird = el('div', 'bird', '🐦');
    const h1 = el('h1');
    h1.innerHTML = 'Алёна,<br>ответьте клиенту';
    const sub = el('div', 'sub');
    sub.innerHTML =
      'Симулятор ночной смены в чате поддержки «Ласточка Телеком». Пять ночей, одиннадцать рабочих мест, ' +
      'один экспериментальный бот и перечень правил, который иногда дописывает себя сам.<br><br>' +
      '<b>Каждый выбор что-то двигает.</b> KPI, доверие, стресс, подозрение, деньги, странность и отношения — ' +
      `и всё это сходится в одну из <b>${TOTAL_ENDINGS} якорных концовок</b> плюс вариативный эпилог.`;
    screen.append(bird, h1, sub);

    const diffs: [Difficulty, string, string][] = [
      ['cozy', 'Уютная', 'Меньше наказаний, больше терпения у клиентов. Хоррор мягче.'],
      ['normal', 'Обычная', 'Как в жизни: план выше нормы отрасли, а смена всё равно восемь часов.'],
      ['hardcore', 'Хардкор', 'Всё, что бьёт, бьёт в полтора раза сильнее. Увольнение и волки — настоящие.'],
    ];
    const row = el('div', 'boot-row');
    for (const [id, name, desc] of diffs) {
      const b = el('button', `diff-btn${diff === id ? ' on' : ''}`);
      b.innerHTML = `<b>${esc(name)}</b><span>${esc(desc)}</span>`;
      b.onclick = () => {
        diff = id;
        store.settings.difficulty = id;
        saveSettings(store.settings);
        render();
      };
      row.appendChild(b);
    }
    screen.appendChild(row);

    const seedLine = el('div', 'seedline');
    const input = el('input');
    input.value = String(seed);
    input.oninput = () => {
      const v = input.value.trim();
      seed = /^\d+$/.test(v) ? Number(v) >>> 0 : seedFromString(v);
    };
    const daily = el('button', 'btn ghost');
    daily.textContent = 'Ежедневная смена';
    daily.style.padding = '7px 12px';
    daily.style.fontSize = '13px';
    daily.onclick = () => {
      seed = dailySeed();
      input.value = String(seed);
    };
    const rnd = el('button', 'btn ghost');
    rnd.textContent = 'Случайный';
    rnd.style.padding = '7px 12px';
    rnd.style.fontSize = '13px';
    rnd.onclick = () => {
      seed = randomSeed();
      input.value = String(seed);
    };
    seedLine.append(document.createTextNode('сид смены:'), input, daily, rnd);
    screen.appendChild(seedLine);

    const warn = el('div', 'warnbox');
    warn.innerHTML =
      '⚠️ <b>Предупреждение.</b> В игре есть резкие звуки, короткие скримеры и глитчи интерфейса. ' +
      'Их можно смягчить или отключить в настройках в любой момент: «Меньше скримеров» и ' +
      '«Режим фоточувствительности». Тема 16+: выгорание, давление начальства, тревожные сцены.';
    screen.appendChild(warn);

    const actions = el('div', 'boot-row');
    const start = el('button', 'btn');
    start.textContent = runs.length ? `Новая ночь (NG+${runs.length})` : 'Выйти в смену';
    start.onclick = async () => {
      unlockAudio();
      startHum();
      await clearSave();
      store.reset(seed, diff, { runs, ngPlus: runs.length });
      rulebook.reset();
      syncWeirdClass();
      screen.remove();
      void director.startShift(1);
    };
    actions.appendChild(start);

    if (canContinue) {
      const cont = el('button', 'btn ghost');
      cont.textContent = 'Продолжить смену';
      cont.onclick = async () => {
        unlockAudio();
        startHum();
        const ok = await loadGame();
        if (!ok) return;
        store.s.runs = runs;
        store.s.ngPlus = runs.length;
        rulebook.reset();
        syncWeirdClass();
        screen.remove();
        void director.startShift(store.s.shift);
      };
      actions.appendChild(cont);
    }

    if (runs.length) {
      const gal = el('button', 'btn ghost');
      gal.textContent = `Галерея (${new Set(runs.map((r) => r.endingId)).size})`;
      gal.onclick = () => {
        store.s.runs = runs;
        openGallery();
      };
      actions.appendChild(gal);
    }
    screen.appendChild(actions);

    const foot = el('div');
    foot.style.cssText = 'font-size:11.5px;color:var(--text-3);line-height:1.6;margin-top:6px';
    foot.innerHTML =
      'Управление в боссфайтах: <b>стрелки</b> или <b>WASD</b> (на телефоне — кнопки под сердечком).<br>' +
      'Вся графика и звук сгенерированы кодом. Мессенджер «Чиж» и ООО «Ласточка Телеком» вымышлены.';
    screen.appendChild(foot);
  };

  render();
  frame.appendChild(screen);
}

void boot();

// Отладочный мост: используется визуальным QA и ссылками вида #scene=horror:door
(window as unknown as Record<string, unknown>).__alena = { store, director, rulebook };
if (location.hash.startsWith('#scene=')) {
  const [kind, id] = location.hash.slice(7).split(':');
  window.setTimeout(() => {
    document.querySelector('.boot')?.remove();
    void director.debugJump({ shift: 4, scene: [kind as 'horror' | 'comfort' | 'boss', id] });
  }, 400);
}

// разблокировка аудио по первому касанию (политика браузеров)
const unlock = () => {
  unlockAudio();
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

// PWA
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* офлайн-режим необязателен */
    });
  });
}
