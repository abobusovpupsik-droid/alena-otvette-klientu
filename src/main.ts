import './styles/theme.css';
import './styles/terminal.css';
import './styles/codex.css';
import './styles/minigames.css';
import './styles/ui.css';

import { el, esc, installGrain } from './ui/dom';
import { installToasts } from './ui/toast';
import { store } from './engine/state';
import { loadSettings, saveSettings, loadRuns, loadGame, hasSave, clearSave } from './engine/save';
import { unlockAudio, startRoomTone, startTrack, sfx } from './engine/audio';
import { Director, NIGHT_TITLES, TOTAL_NIGHTS } from './engine/director';
import { codex } from './narrative/codex';
import { syncWeirdClass } from './horror/glitch';
import { randomSeed, dailySeed, seedFromString } from './engine/rng';
import { openGallery, openDossier, openSettings, openLedger, openNotebook, openCardFile, openChallenges, showHabitPick, showDuo, showRetrain, showApproach } from './ui/panels';
import { TOTAL_ENDINGS } from './narrative/endings';
import { notebook } from './sim/notebook';
import { habits } from './sim/habits';
import { career, RANKS } from './sim/career';
import { roster } from './sim/roster';
import { approach } from './sim/approach';
import { dial } from './sim/stations';
import { ideas } from './sim/ideas';
import { describePersona, makePersona, personaSpace } from './sim/persona';
import { pickTalk } from './sim/talkpick';
import { COMFORT_SCENES } from './comfort/scenes';
import { WIN_BANK } from './ui/windows';
import { beginNightPool, generateTicket } from './sim/generator';
import { cardfile } from './sim/cardfile';
import { bus } from './engine/bus';
import type { Difficulty } from './narrative/types';

// ════════════════════════════ комната

const app = document.getElementById('app')!;
const room = el('div', 'room');
const desk = el('div', 'desk');

// ── монитор A: терминал оператора
const monA = el('div', 'monitor term-monitor');
monA.dataset.label = 'ЭЛТ-14  ·  НИИ-14  ·  раб. место 11';
const bezelA = el('div', 'bezel');
monA.append(bezelA, el('div', 'led'));

// ── монитор B: свод правил
const monB = el('div', 'monitor codex-monitor');
monB.dataset.label = 'ЭЛТ-9  ·  документооборот';
const bezelB = el('div', 'bezel');
monB.append(bezelB, el('div', 'led'));

desk.append(monA, monB);

// ── столешница
const plate = el('div', 'deskplate');
room.append(desk, plate);
app.appendChild(room);

store.settings = loadSettings();
document.documentElement.dataset.photosensitive = store.settings.photosensitive ? '1' : '0';
document.documentElement.dataset.crt = store.settings.crt ? 'on' : 'off';
document.documentElement.style.setProperty('--scale', String(store.settings.fontScale));
installGrain();
installToasts(room);

const director = new Director(room);

// стекло/развёртка поверх обоих экранов
for (const [bez, node] of [
  [bezelA, director.term.root],
  [bezelB, director.codexView.root],
] as [HTMLElement, HTMLElement][]) {
  bez.appendChild(node);
  bez.append(el('div', 'rollbar'), el('div', 'scan'), el('div', 'glass'));
}

room.appendChild(director.wm.layer);

// ── предметы на столе
function deskItem(icon: string, cap: string, onClick: () => void, cls = ''): HTMLElement {
  const n = el('button', `deskitem ${cls}`);
  n.innerHTML = `<span class="ico">${icon}</span><span class="cap">${esc(cap)}</span>`;
  n.onclick = () => {
    sfx.click();
    onClick();
  };
  return n;
}
const mug = deskItem('☕', 'кружка', () => {
  const relief = habits.mugRelief();
  if (relief <= 0) {
    sfx.tap();
    bus.emit('ui:toast', { text: 'Ты больше не пьёшь кофе. Так честнее по отношению к сердцу', icon: '☕' });
    return;
  }
  sfx.sip();
  store.add('stress', -relief);
});
const radio = deskItem('📻', 'радио', () => bus.emit('ui:radio'));
const dossier = deskItem('🗂', 'досье', () => openDossier());
const cards = deskItem('🗃', 'картотека', () => openCardFile());
const badge = deskItem('🎖', 'личное дело', () => openChallenges());
const note = deskItem('📓', 'блокнот', () => openNotebook());
const ledger = deskItem('📋', 'разбор', () => openLedger());
const gear = deskItem('⚙', 'настройки', () => openSettings());
const ticker = el('div', 'desk-ticker');
ticker.innerHTML =
  `<span><b>ЛАСТОЧКА ТЕЛЕКОМ</b> · план по решению с первого контакта на декабрь — 86 % · ` +
  `перерыв 15 минут фиксируется в системе · рабочее место 7 выведено из эксплуатации 15.11 · ` +
  `на территории промзоны замечены волки · спасибо за вашу работу · <b>ЛАСТОЧКА ТЕЛЕКОМ</b> · ` +
  `оцените, пожалуйста, качество обслуживания · </span>`;
plate.append(mug, radio, note, cards, badge, dossier, ledger, ticker, gear);

// бегущая строка подхватывает происшествия текущей ночи
const BASE_TICKER =
  '<b>ЛАСТОЧКА ТЕЛЕКОМ</b> · план по решению с первого контакта на декабрь — 86 % · ' +
  'перерыв 15 минут фиксируется в системе · рабочее место 7 выведено из эксплуатации 15.11 · ' +
  'на территории промзоны замечены волки · спасибо за вашу работу · ' +
  'оцените, пожалуйста, качество обслуживания · ';
bus.on<string>('events:changed', (line) => {
  ticker.innerHTML = `<span>${line ? `<b>${line}</b> · ` : ''}${BASE_TICKER}</span>`;
});

// предупреждение на узких экранах
const narrow = el('div', 'narrow-warning');
narrow.innerHTML =
  `<h2>Это игра для компьютера</h2>` +
  `<p>Нужен экран шириной хотя бы 760 пикселей: на столе два монитора, и оба придётся читать. ` +
  `Разверните окно или откройте с ноутбука.</p>`;
room.appendChild(narrow);

// ════════════════════════════ стартовый экран

async function boot(): Promise<void> {
  const runs = await loadRuns();
  store.s.runs = runs;
  store.s.ngPlus = runs.length;
  career.load();
  notebook.load();
  roster.load();

  const screen = el('div', 'boot');
  let diff: Difficulty = store.settings.difficulty;
  let seed = randomSeed();
  let rank = career.maxRank;
  let mode: 'career' | 'endless' | 'daily' = 'career';
  const endlessOpen = career.done('c_endings5');
  const canContinue = await hasSave();

  const render = (): void => {
    screen.innerHTML = '';
    const inner = el('div', 'boot-inner');

    const h1 = el('h1');
    h1.innerHTML = `Алёна,<br>ответьте клиенту`;
    const tag = el('div', 'tagline', 'ночная смена · линия поддержки · 23:00—07:00');
    const lead = el('div', 'lead');
    lead.innerHTML =
      'Семь ночей на линии «Ласточка Телеком». Слева — рабочий терминал и очередь. ' +
      'Справа — <b>Свод правил внутреннего распорядка</b>: 13 глав, 21 статья, 75 пунктов, несколько опечатанных разделов ' +
      'и таблицы, без которых половину обращений не решить. Свод противоречит сам себе. ' +
      'К пятой ночи он начинает дописывать себя.<br><br>' +
      `Вам никто не подскажет, какой ответ правильный. <b>${TOTAL_ENDINGS} финалов</b> ` +
      'собираются из того, что вы сделали, а не из того, что выбрали в конце.';
    inner.append(h1, tag, lead);

    // игра помнит прошлый заход и обещает не повторяться
    const memo = roster.summary();
    if (memo) {
      const m = el('div', 'rostermemo');
      m.innerHTML = `<b>Состав смены.</b> ${esc(memo)}. Люди на линии собираются заново: манера речи, нрав, что у них стоит на кону и насколько они разбираются — ${personaSpace().toLocaleString('ru-RU')} различимых сочетаний.`;
      inner.appendChild(m);
    }

    const diffs: [Difficulty, string, string][] = [
      ['cozy', 'Спокойная', 'Люди терпеливее, наказания мягче, ночь длиннее на ошибку.'],
      ['normal', 'Обычная', 'План выше нормы отрасли. Смена всё равно восемь часов.'],
      ['hardcore', 'Хардкор', 'Очередь длиннее, терпения меньше, всё бьёт в полтора раза.'],
    ];
    const row = el('div', 'boot-row');
    for (const [id, name, desc] of diffs) {
      const b = el('button', `diff${diff === id ? ' on' : ''}`);
      b.innerHTML = `<b>${esc(name)}</b><span>${esc(desc)}</span>`;
      b.onclick = () => {
        sfx.click();
        diff = id;
        store.settings.difficulty = id;
        saveSettings(store.settings);
        render();
      };
      row.appendChild(b);
    }
    inner.appendChild(row);

    // ── режим
    if (career.runsDone > 0) {
      const modeRow = el('div', 'boot-row');
      const modes: [typeof mode, string, string, boolean][] = [
        ['career', 'Карьера', 'Семь ночей, сюжет, финал.', true],
        ['endless', 'Бессменка', 'Очередь не кончается. Три промаха — конец. Рекорд сохраняется.', endlessOpen],
        ['daily', 'Смена дня', 'Один заход на сегодняшнем сиде. У всех одинаковая ночь.', true],
      ];
      for (const [id, name, desc, open] of modes) {
        const b = el('button', `diff${mode === id ? ' on' : ''}`);
        b.innerHTML =
          `<b>${esc(name)}</b><span>${esc(open ? desc : 'откроется после пяти разных финалов')}</span>`;
        if (!open) b.style.opacity = '0.4';
        b.onclick = () => {
          if (!open) return;
          sfx.click();
          mode = id;
          if (id === 'daily') seed = dailySeed();
          render();
        };
        modeRow.appendChild(b);
      }
      inner.appendChild(modeRow);

      // ── разряд
      const rr = el('div', 'seedrow');
      rr.appendChild(document.createTextNode('разряд:'));
      for (const r of RANKS) {
        if (r.n > career.maxRank) continue;
        const b = el('button', 'minibtn');
        b.textContent = String(r.n);
        if (rank === r.n) {
          b.style.borderColor = 'var(--magenta)';
          b.style.color = 'var(--magenta)';
        }
        b.title = `${r.title} — ${r.rule}`;
        b.onclick = () => {
          sfx.click();
          rank = r.n;
          render();
        };
        rr.appendChild(b);
      }
      const rname = el('span');
      rname.style.cssText = 'color:var(--ink-2)';
      rname.textContent = `${career.rankTitle(rank)} · ${RANKS[rank - 1].rule}`;
      rr.appendChild(rname);
      inner.appendChild(rr);
    }

    const sr = el('div', 'seedrow');
    const input = el('input') as HTMLInputElement;
    input.value = String(seed);
    input.spellcheck = false;
    input.oninput = () => {
      const v = input.value.trim();
      seed = /^\d+$/.test(v) ? Number(v) >>> 0 : seedFromString(v);
    };
    const daily = el('button', 'minibtn', 'СМЕНА ДНЯ');
    daily.onclick = () => {
      sfx.click();
      seed = dailySeed();
      input.value = String(seed);
    };
    const rnd = el('button', 'minibtn', 'СЛУЧАЙНЫЙ');
    rnd.onclick = () => {
      sfx.click();
      seed = randomSeed();
      input.value = String(seed);
    };
    sr.append(document.createTextNode('сид смены:'), input, daily, rnd);
    inner.appendChild(sr);

    const warn = el('div', 'warn');
    warn.innerHTML =
      '<b>Предупреждение.</b> Резкие звуки, короткие пугающие кадры, мерцание и глитчи интерфейса. ' +
      'Смягчается в настройках: «Меньше скримеров», «Режим фоточувствительности», «Эффект ЭЛТ». ' +
      'Темы 16+: выгорание, давление на работе, тревожные сцены.';
    inner.appendChild(warn);

    const acts = el('div', 'boot-row');
    const start = el('button', 'bigbtn', runs.length ? `Выйти в смену · NG+${runs.length}` : 'Выйти в смену');
    start.onclick = async () => {
      unlockAudio();
      startRoomTone();
      startTrack();
      await clearSave();
      career.rank = rank;
      career.mode = mode;
      const useSeed = mode === 'daily' ? dailySeed() : seed;
      // смена дня у всех одинаковая — отвод прошлого прогона её бы сломал
      if (mode !== 'daily') roster.beginRun(useSeed);
      store.reset(useSeed, diff, { runs, ngPlus: runs.length });
      codex.reset();
      habits.reset();
      approach.reset();
      dial.reset();
      syncWeirdClass();
      screen.remove();
      void director.startNight(1);
    };
    acts.appendChild(start);

    if (canContinue) {
      const cont = el('button', 'bigbtn ghost', 'Продолжить');
      cont.onclick = async () => {
        unlockAudio();
        startRoomTone();
        startTrack();
        const ok = await loadGame();
        if (!ok) return;
        roster.beginRun(store.s.seed);
        store.s.runs = runs;
        store.s.ngPlus = runs.length;
        codex.reset();
        syncWeirdClass();
        screen.remove();
        void director.startNight(store.s.shift);
      };
      acts.appendChild(cont);
    }
    if (career.shiftsDone > 0) {
      const ch = el('button', 'bigbtn ghost', `Личное дело · ${career.doneCount()}/${30}`);
      ch.onclick = () => openChallenges();
      acts.appendChild(ch);
    }
    if (runs.length) {
      const gal = el('button', 'bigbtn ghost', `Финалы · ${new Set(runs.map((r) => r.endingId)).size}`);
      gal.onclick = () => {
        store.s.runs = runs;
        openGallery();
      };
      acts.appendChild(gal);
    }
    inner.appendChild(acts);

    const foot = el('div', 'foot');
    foot.innerHTML =
      'ответы выбираются мышью или цифрами 1–6 · в боссфайтах — стрелки или WASD<br>' +
      'вся графика и звук сгенерированы кодом · ООО «Ласточка Телеком» и НИИ-14 вымышлены';
    inner.appendChild(foot);

    screen.appendChild(inner);
  };

  render();
  room.appendChild(screen);
}

void boot();

// разблокировка звука по первому действию
const unlock = (): void => {
  unlockAudio();
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

// отладочный мост (используется визуальным QA)
(window as unknown as Record<string, unknown>).__alena = {
  store, director, codex, notebook, habits, career, bus, roster, cardfile,
  gen: { beginNightPool, generateTicket, describePersona },
  approach, dial, ideas, makePersona,
  talk: { pickTalk },
  panels: { showDuo, showRetrain, showApproach },
  comfort: COMFORT_SCENES,
  windows: WIN_BANK,
  openNotebook, openChallenges, openCardFile, showHabitPick, NIGHT_TITLES, TOTAL_NIGHTS,
};

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* офлайн необязателен */
    });
  });
}
