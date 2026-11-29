/**
 * Шторки: KPI («панель почему»), «Перечень правил», хроника решений,
 * галерея концовок, настройки/профиль, сводка смены.
 */
import { avatarHtml, el, esc, rich } from './dom';
import { SCALE_META, SCALE_ORDER, formatScale, scaleMood } from '../narrative/scales';
import { store } from '../engine/state';
import { rulebook } from '../narrative/rules';
import { bus, EV } from '../engine/bus';
import { sfx } from '../engine/audio';
import { ENDINGS, AXIS_LABEL, AXIS_VALUE, TOTAL_ENDINGS } from '../narrative/endings';
import { COURSE_PRICE, RATE_PER_HOUR, freedomProgress, moneyVerdict, type ShiftPay } from '../sim/economy';
import { saveSettings } from '../engine/save';
import { installWallpaper } from './dom';
import type { ScaleId } from '../narrative/types';

function sheet(title: string, build: (body: HTMLElement) => void, tabs?: { label: string; on: boolean; go: () => void }[]): HTMLElement {
  const wrap = el('div', 'sheet');
  const card = el('div', 'sheet-card');
  const grab = el('div', 'sheet-grab');
  const head = el('div', 'sheet-head');
  head.innerHTML = `<h2>${esc(title)}</h2>`;
  const close = el('button', 'sheet-close', '✕');
  close.onclick = () => {
    sfx.tap();
    wrap.remove();
  };
  head.appendChild(close);
  card.append(grab, head);
  if (tabs?.length) {
    const t = el('div', 'sheet-tabs');
    for (const tab of tabs) {
      const b = el('button', tab.on ? 'on' : '', esc(tab.label));
      b.onclick = () => {
        sfx.tap();
        wrap.remove();
        tab.go();
      };
      t.appendChild(b);
    }
    card.appendChild(t);
  }
  const body = el('div', 'sheet-body');
  build(body);
  card.appendChild(body);
  wrap.appendChild(card);
  wrap.onclick = (e) => {
    if (e.target === wrap) wrap.remove();
  };
  return wrap;
}

function mount(n: HTMLElement): void {
  (document.querySelector('.frame') ?? document.body).appendChild(n);
}

const TABS = () => [
  { label: '📊 Показатели', on: false, go: openKpi },
  { label: '📕 Перечень правил', on: false, go: openRules },
  { label: '🧾 Почему так вышло', on: false, go: openWhy },
  { label: '🏁 Концовки', on: false, go: openGallery },
  { label: '⚙️ Настройки', on: false, go: openSettings },
];

// ─────────────────────────────── показатели

export function openKpi(): void {
  const tabs = TABS();
  tabs[0].on = true;
  mount(
    sheet(
      'Показатели смены',
      (b) => {
        const intro = el('div', 'rules-intro');
        intro.innerHTML = rich(
          `Смена **${store.s.shift}** из 5. Это не «магические шкалы» — у каждой есть ` +
            `объяснение через реальную метрику поддержки. Нажми на строку, чтобы прочитать.`,
        );
        b.appendChild(intro);

        for (const id of SCALE_ORDER) {
          const m = SCALE_META[id];
          const v = store.get(id);
          const row = el('button', 'scale-row');
          const bip = m.min < 0;
          const pct = bip
            ? Math.abs(v) / m.max * 50
            : id === 'money'
              ? Math.max(0, Math.min(100, (v / COURSE_PRICE) * 100))
              : Math.max(0, Math.min(100, ((v - m.min) / (m.max - m.min)) * 100));
          row.innerHTML =
            `<span class="scale-ic" style="background:${m.color}22;color:${m.color}">${m.icon}</span>` +
            `<span class="scale-main"><span class="scale-name">${esc(m.label)}` +
            `<span class="scale-mood">· ${esc(scaleMood(id, v))}</span></span>` +
            `<span class="scale-bar${bip ? ' bip' : ''}"><i style="width:${pct.toFixed(1)}%;background:${m.color};${
              bip && v < 0 ? `margin-left:${(50 - pct).toFixed(1)}%` : ''
            }"></i></span></span>` +
            `<span class="scale-val" style="color:${m.color}">${esc(formatScale(id, v))}</span>`;
          const why = el('div', 'scale-why hidden');
          why.innerHTML = rich(m.rationale);
          row.onclick = () => {
            sfx.tap();
            why.classList.toggle('hidden');
          };
          b.append(row, why);
        }

        const econ = el('div');
        econ.style.cssText = 'margin-top:16px';
        econ.innerHTML =
          `<div style="font-size:13px;color:var(--text-2);margin-bottom:6px">Путь к свободе — курс «Аналитик данных», ${COURSE_PRICE.toLocaleString('ru-RU')} ₽</div>` +
          `<div class="freedom-bar"><i style="width:${(freedomProgress() * 100).toFixed(1)}%"></i></div>` +
          `<div style="font-size:13px;color:var(--text-2);margin-top:6px">${esc(moneyVerdict())} · ставка ${RATE_PER_HOUR} ₽/ч</div>`;
        b.appendChild(econ);

        const conflicts = rulebook.conflicts();
        if (conflicts.length) {
          const c = el('div');
          c.style.cssText = 'margin-top:18px;font-size:13px;color:var(--warn);line-height:1.5';
          c.innerHTML = `⚠️ В действующем перечне ${conflicts.length} ${plural(
            conflicts.length,
            'противоречие',
            'противоречия',
            'противоречий',
          )}. Это влияет на оценку: автоконтроль проверяет оба пункта.`;
          b.appendChild(c);
        }
      },
      tabs,
    ),
  );
}

// ─────────────────────────────── перечень правил

export function openRules(highlight?: string[]): void {
  const tabs = TABS();
  tabs[1].on = true;
  mount(
    sheet(
      'Перечень правил',
      (b) => {
        const intro = el('div', 'rules-intro');
        intro.innerHTML = rich(
          `Внутренний документ ООО «Ласточка Телеком». Редакция **${rulebook.version}**. ` +
            `Документ обновляется в процессе смены. Отдельные пункты противоречат друг другу — ` +
            `это не ошибка отображения.`,
        );
        b.appendChild(intro);

        const conflicts = rulebook.conflicts();
        const vis = rulebook.visible();
        let section = '';
        for (const r of vis) {
          const sec = r.num.split('.')[0];
          if (sec !== section) {
            section = sec;
            const h = el('div');
            h.style.cssText =
              'font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:var(--text-3);font-weight:800;margin:14px 0 6px';
            h.textContent = SECTION_NAMES[sec] ?? `Раздел ${sec}`;
            b.appendChild(h);
          }
          const node = el('button', `rule ${r.state}`);
          if (highlight?.includes(r.id)) node.style.outline = '2px solid var(--accent)';
          const conf = conflicts.find(([a, o]) => a.id === r.id || o.id === r.id);
          const other = conf ? (conf[0].id === r.id ? conf[1] : conf[0]) : null;
          node.innerHTML =
            `<span class="rnum">${esc(r.num)}</span>` +
            `<span class="rtext">${esc(r.text)}` +
            (other ? `<span class="conflict">⚠️ противоречит п. ${esc(other.num)}</span>` : '') +
            (r.note ? `<span class="rnote">${esc(r.note)}</span>` : '') +
            `</span>` +
            (store.s.rulesRead.has(r.id) ? `<span class="rread">прочитано</span>` : '');
          node.onclick = () => {
            sfx.tap();
            rulebook.markRead(r.id);
            node.querySelector('.rread')?.remove();
            const tag = el('span', 'rread', 'прочитано');
            node.appendChild(tag);
            if (other) {
              bus.emit(EV.toast, {
                text: `П. ${r.num} и п. ${other.num} действуют одновременно. Исполнить можно только один.`,
                icon: '⚠️',
                kind: 'rule',
              });
            }
          };
          b.appendChild(node);
        }

        const ver = el('div', 'rules-ver');
        ver.textContent = `редакция ${rulebook.version} · пунктов: ${vis.length} · противоречий: ${conflicts.length}`;
        b.appendChild(ver);
      },
      tabs,
    ),
  );
}

const SECTION_NAMES: Record<string, string> = {
  '1': 'Раздел 1. Приветствие',
  '2': 'Раздел 2. Идентификация',
  '3': 'Раздел 3. Обработка',
  '4': 'Раздел 4. Тон',
  '5': 'Раздел 5. Эскалация и закрытие',
  '6': 'Раздел 6. Модуль «Ласточка»',
  '7': 'Раздел 7. Служебное',
  '8': 'Раздел 8. Безопасность',
  '9': 'Раздел 9. —',
};

// ─────────────────────────────── почему так вышло

export function openWhy(): void {
  const tabs = TABS();
  tabs[2].on = true;
  mount(
    sheet(
      'Почему так вышло',
      (b) => {
        const intro = el('div', 'rules-intro');
        intro.innerHTML = rich(
          'Хроника решений этого прохождения. Для каждого выбора — что он сдвинул и почему. ' +
            '**Мелкие** последствия шуршат, **средние** меняют сцены, **крупные** двигают финал.',
        );
        b.appendChild(intro);
        const list = store.s.why.slice().reverse();
        if (!list.length) {
          b.appendChild(el('div', 'scale-why', 'Пока ничего. Смена только началась.'));
          return;
        }
        for (const w of list) {
          const n = el('div', `why-item ${w.weight}`);
          n.innerHTML =
            `<span class="why-weight">${w.weight === 'major' ? 'крупное' : w.weight === 'medium' ? 'среднее' : 'мелкое'}</span>` +
            `<div class="why-choice">${esc(w.choiceText)}</div>` +
            `<div class="why-text">${esc(w.why)}</div>` +
            (w.deltas.length || w.flags.length
              ? `<div class="why-deltas">${w.deltas
                  .map(
                    (d) =>
                      `<span class="delta-chip ${d.d > 0 ? 'delta-up' : 'delta-down'}">${esc(
                        SCALE_META[d.id].short,
                      )} ${d.d > 0 ? '+' : ''}${Math.round(d.d)}</span>`,
                  )
                  .join('')}${w.flags
                  .map((f) => `<span class="delta-chip">флаг · ${esc(f.replace(/^(minor|med|major)\./, ''))}</span>`)
                  .join('')}</div>`
              : '');
          b.appendChild(n);
        }
      },
      tabs,
    ),
  );
}

// ─────────────────────────────── галерея концовок

export function openGallery(): void {
  const tabs = TABS();
  tabs[3].on = true;
  mount(
    sheet(
      'Галерея концовок',
      (b) => {
        const seen = new Set(store.s.runs.map((r) => r.endingId));
        const intro = el('div', 'rules-intro');
        intro.innerHTML = rich(
          `Открыто **${seen.size}** из **${TOTAL_ENDINGS}** якорных концовок. ` +
            `Плюс вариативные эпилоги — они собираются из шести слотов и почти никогда не повторяются.`,
        );
        b.appendChild(intro);
        const grid = el('div', 'gallery-grid');
        for (const e of ENDINGS) {
          const got = seen.has(e.id);
          const card = el('div', `gcard${got ? '' : ' locked'}`);
          card.innerHTML =
            `<span class="gtone" style="color:${TONE_COLOR[e.tone]}">${TONE_LABEL[e.tone]}</span>` +
            `<span class="gt">${got ? esc(e.title) : '— — —'}</span>` +
            `<span class="gtag">${got ? esc(e.tag) : 'не открыта'}</span>`;
          grid.appendChild(card);
        }
        b.appendChild(grid);

        if (store.s.runs.length) {
          const h = el('div');
          h.style.cssText = 'margin-top:18px;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:var(--text-3);font-weight:800';
          h.textContent = 'Прошлые смены';
          b.appendChild(h);
          for (const r of store.s.runs.slice(0, 12)) {
            const n = el('div', 'why-item');
            const d = new Date(r.at);
            n.innerHTML =
              `<div class="why-choice">${esc(r.endingTitle)}</div>` +
              `<div class="why-text">${d.toLocaleDateString('ru-RU')} ${d.toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
              })} · смена ${r.shift} · сид ${r.seed} · ${r.difficulty}</div>`;
            b.appendChild(n);
          }
        }
      },
      tabs,
    ),
  );
}

const TONE_LABEL: Record<string, string> = {
  warm: 'тепло',
  cold: 'холодно',
  absurd: 'абсурд',
  horror: 'хоррор',
  meta: 'мета',
  brutal: 'жестоко',
  free: 'свобода',
};
const TONE_COLOR: Record<string, string> = {
  warm: '#e0b24a',
  cold: '#7f8b99',
  absurd: '#7bc862',
  horror: '#b86fdb',
  meta: '#62a8ea',
  brutal: '#e0574a',
  free: '#4dcd5e',
};

// ─────────────────────────────── настройки / профиль

export function openSettings(): void {
  const tabs = TABS();
  tabs[4].on = true;
  mount(
    sheet(
      'Настройки',
      (b) => {
        const hero = el('div', 'prof-hero');
        hero.innerHTML =
          `<div class="pat"></div>` +
          `<div class="pava">${avatarHtml('АЛ', 6, '🌙', 34)}</div>` +
          `<h3>Алёна 🌙</h3>` +
          `<div class="pmeta">табельный 11 · @alena_op11 · ночная смена</div>`;
        b.appendChild(hero);

        const money = el('div', 'settings-card');
        money.innerHTML =
          `<div class="set-row"><span class="set-ic" style="background:#3b82f6">💎</span>` +
          `<span class="lab">Деньги <span class="set-badge">СМЕНА ${store.s.shift}</span></span>` +
          `<span class="val">${formatScale('money', store.get('money'))}</span></div>` +
          `<div class="set-row"><span class="set-ic" style="background:#ef4444">📈</span>` +
          `<span class="lab">KPI</span><span class="val">${Math.round(store.get('kpi'))}%</span></div>` +
          `<div class="set-row"><span class="set-ic" style="background:#f59e0b">🎓</span>` +
          `<span class="lab">До курса</span><span class="val">${esc(moneyVerdict())}</span></div>`;
        b.appendChild(money);

        const card = el('div', 'settings-card');
        card.append(
          toggle('🔊', 'Звук', 'sound'),
          toggle('🎵', 'Фоновое гудение офиса', 'music'),
          toggle('😱', 'Меньше скримеров', 'reduceScares'),
          toggle('⚡', 'Режим фоточувствительности', 'photosensitive'),
          toggle('🤬', 'Крепкие выражения клиентов', 'profanity'),
          toggle('🧾', 'Показывать «панель почему»', 'showWhyPanel'),
          toggle('⏩', 'Быстрый текст', 'fastText'),
        );
        b.appendChild(card);

        const theme = el('div', 'settings-card');
        const mkTheme = (id: 'night-swallow' | 'classic', label: string, sub: string) => {
          const r = el('button', 'set-row');
          r.innerHTML =
            `<span class="set-ic" style="background:${id === 'night-swallow' ? '#458428' : '#2b5278'}">🎨</span>` +
            `<span class="lab">${esc(label)}<span style="display:block;font-size:12px;color:var(--text-2)">${esc(sub)}</span></span>` +
            `<span class="val">${store.settings.theme === id ? '✓' : ''}</span>`;
          r.onclick = () => {
            sfx.tap();
            store.settings.theme = id;
            document.documentElement.dataset.theme = id;
            installWallpaper();
            saveSettings(store.settings);
            bus.emit(EV.stateChanged);
            r.closest('.sheet')?.remove();
            openSettings();
          };
          return r;
        };
        theme.append(
          mkTheme('night-swallow', 'Ночная Ласточка', 'зелёная тема на чёрном, дудл-обои'),
          mkTheme('classic', 'Классическая тёмная', 'сине-серая палитра мессенджера'),
        );
        b.appendChild(theme);

        const info = el('div');
        info.style.cssText = 'font-size:12px;color:var(--text-3);line-height:1.55;padding-top:6px';
        info.innerHTML = rich(
          `Сид смены: \`${store.s.seed}\` · сложность: **${
            { cozy: 'уютная', normal: 'обычная', hardcore: 'хардкор' }[store.s.difficulty]
          }** · NG+${store.s.ngPlus}\n\n` +
            'Игра — сатира на работу поддержки. Все совпадения с конкретными компаниями случайны. ' +
            'Мессенджер «Чиж» и ООО «Ласточка Телеком» вымышлены.',
        );
        b.appendChild(info);
      },
      tabs,
    ),
  );
}

function toggle(icon: string, label: string, key: keyof typeof store.settings): HTMLElement {
  const r = el('button', 'set-row');
  const val = store.settings[key] as boolean;
  r.innerHTML =
    `<span class="set-ic" style="background:#3a3a3c">${icon}</span>` +
    `<span class="lab">${esc(label)}</span>` +
    `<span class="switch${val ? ' on' : ''}"></span>`;
  r.onclick = () => {
    sfx.tap();
    (store.settings as any)[key] = !(store.settings as any)[key];
    r.querySelector('.switch')!.className = `switch${(store.settings as any)[key] ? ' on' : ''}`;
    document.documentElement.dataset.photosensitive = store.settings.photosensitive ? '1' : '0';
    saveSettings(store.settings);
  };
  return r;
}

// ─────────────────────────────── сводка смены

export function openShiftReport(pay: ShiftPay, rent: number, onNext: () => void, isLast: boolean): void {
  const st = store.curStat();
  const n = sheet('Смена закрыта', (b) => {
    const wrap = el('div', 'shift-report');
    const aht = st.handled ? Math.round(st.ahtSeconds / st.handled) : 0;
    const fcr = st.handled ? Math.round((st.resolved / st.handled) * 100) : 0;
    const rows: [string, string][] = [
      ['Обработано обращений', String(st.handled)],
      ['Решено (FCR)', `${st.resolved} · ${fcr}% ${fcr >= 86 ? '✅ план' : fcr >= 70 ? '≈ норма отрасли' : '❌ ниже нормы'}`],
      ['Эскалаций', `${st.escalated}${st.handled ? ` · ${Math.round((st.escalated / st.handled) * 100)}% (норма 5%)` : ''}`],
      ['Ушли без ответа', String(st.abandoned)],
      ['Жалоб', String(st.complaints)],
      ['Благодарностей', String(st.thanks)],
      ['AHT (среднее)', `${Math.floor(aht / 60)}:${String(aht % 60).padStart(2, '0')} (норма 4:30)`],
    ];
    for (const [k, v] of rows) {
      const r = el('div', 'sr-row');
      r.innerHTML = `<span>${esc(k)}</span><b>${esc(v)}</b>`;
      wrap.appendChild(r);
    }
    const sep = el('div');
    sep.style.cssText = 'height:10px';
    wrap.appendChild(sep);
    for (const l of pay.lines) {
      const r = el('div', 'sr-row');
      r.innerHTML = `<span style="color:var(--text-2);font-size:13.5px">${esc(l.label)}</span><b style="color:${
        l.value < 0 ? 'var(--danger)' : 'var(--online)'
      }">${l.value > 0 ? '+' : ''}${l.value.toLocaleString('ru-RU')} ₽</b>`;
      wrap.appendChild(r);
    }
    if (rent > 0) {
      const r = el('div', 'sr-row');
      r.innerHTML = `<span style="color:var(--danger)">Аренда (30-е число)</span><b style="color:var(--danger)">−${rent.toLocaleString(
        'ru-RU',
      )} ₽</b>`;
      wrap.appendChild(r);
    }
    const tot = el('div', 'sr-total');
    tot.innerHTML = `<span>За смену</span><span style="color:${pay.total >= 0 ? 'var(--online)' : 'var(--danger)'}">${
      pay.total > 0 ? '+' : ''
    }${pay.total.toLocaleString('ru-RU')} ₽</span>`;
    wrap.appendChild(tot);

    const fb = el('div');
    fb.innerHTML =
      `<div style="font-size:13px;color:var(--text-2);margin:14px 0 6px">Путь к свободе</div>` +
      `<div class="freedom-bar"><i style="width:${(freedomProgress() * 100).toFixed(1)}%"></i></div>` +
      `<div style="font-size:13px;color:var(--text-2);margin-top:6px">${esc(moneyVerdict())}</div>`;
    wrap.appendChild(fb);

    const btn = el('button', 'btn wide', isLast ? 'Ночь инвентаризации окончена' : `Смена ${store.s.shift + 1} →`);
    btn.style.marginTop = '18px';
    btn.onclick = () => {
      sfx.tap();
      n.remove();
      onNext();
    };
    wrap.appendChild(btn);
    b.appendChild(wrap);
  });
  (n.querySelector('.sheet-close') as HTMLElement).style.display = 'none';
  n.onclick = null;
  mount(n);
  sfx.shiftEnd();
}

// ─────────────────────────────── финальный экран

export function showEnding(opts: {
  title: string;
  tone: string;
  body: string[];
  revelation: string;
  tag: string;
  epilogue: string[];
  onRestart: () => void;
  onGallery: () => void;
}): void {
  const n = el('div', `ending-screen tone-${opts.tone}`);
  const axes = store.s.axes;
  n.innerHTML =
    `<div class="ending-kicker">смена ${store.s.shift} · 06:00 · конец</div>` +
    `<h1 class="ending-title">${esc(opts.title)}</h1>` +
    `<div class="ending-body">${opts.body.map((p) => `<p>${rich(p)}</p>`).join('')}</div>` +
    `<div class="ending-reveal">${rich(opts.revelation)}</div>` +
    `<div class="ending-axes">${(Object.keys(axes) as (keyof typeof axes)[])
      .map(
        (k) =>
          `<span class="axis-chip">${esc(AXIS_LABEL[k])}: <b>${esc(AXIS_VALUE[axes[k] as string] ?? String(axes[k]))}</b></span>`,
      )
      .join('')}</div>` +
    `<span class="ending-tag">${esc(opts.tag)}</span>` +
    `<div class="ending-epilogue"><h3>Эпилог</h3><ul>${opts.epilogue
      .map((t) => `<li>${rich(t)}</li>`)
      .join('')}</ul></div>`;

  const acts = el('div', 'ending-actions');
  const again = el('button', 'btn', 'Ещё одна ночь (NG+)');
  again.onclick = () => {
    sfx.tap();
    n.remove();
    opts.onRestart();
  };
  const gal = el('button', 'btn ghost', 'Галерея концовок');
  gal.onclick = () => {
    sfx.tap();
    opts.onGallery();
  };
  acts.append(again, gal);
  n.appendChild(acts);
  mount(n);
  sfx.ending();
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

export function scaleShort(id: ScaleId): string {
  return SCALE_META[id].short;
}
