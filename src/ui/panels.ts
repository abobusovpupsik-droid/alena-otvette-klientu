/**
 * Шторки: разбор смены, досье оператора, галерея финалов, настройки, финал.
 *
 * Разбор последствий показывается ТОЛЬКО здесь, после ночи. Во время работы
 * игрок не видит пояснений к своим выборам — он их исследует.
 */
import { el, esc, rich } from './dom';
import { SCALE_META, SCALE_ORDER, formatScale, scaleMood } from '../narrative/scales';
import { store } from '../engine/state';
import { bus, EV } from '../engine/bus';
import { sfx } from '../engine/audio';
import { codex } from '../narrative/codex';
import { ENDINGS, AXIS_LABEL, AXIS_VALUE, TOTAL_ENDINGS } from '../narrative/endings';
import { COURSE_PRICE, RATE_PER_HOUR, freedomProgress, moneyVerdict, type ShiftPay } from '../sim/economy';
import { saveSettings } from '../engine/save';
import { notebook, CAT_COLOR, CAT_LABEL, type NoteCat } from '../sim/notebook';
import { habits, type Habit } from '../sim/habits';
import { cardfile } from '../sim/cardfile';
import { career, CHALLENGES, RANKS } from '../sim/career';
import { nightEvents } from '../sim/events';
import { specialsTonight } from '../sim/generator';
import { dial } from '../sim/stations';
import { approach, type Approach, type Duo } from '../sim/approach';
import type { ScaleId } from '../narrative/types';

function host(): HTMLElement {
  return (document.querySelector('.room') as HTMLElement) ?? document.body;
}

function sheet(
  title: string,
  build: (b: HTMLElement) => void,
  tabs?: { label: string; on?: boolean; go: () => void }[],
  closable = true,
): HTMLElement {
  const wrap = el('div', 'sheet');
  const box = el('div', 'sheet-box');
  const head = el('div', 'sheet-head');
  head.innerHTML = `<h2>${esc(title)}</h2>`;
  if (closable) {
    const x = el('button', 'x', '✕');
    x.onclick = () => {
      sfx.click();
      wrap.remove();
    };
    head.appendChild(x);
  }
  box.appendChild(head);
  if (tabs?.length) {
    const t = el('div', 'sheet-tabs');
    for (const tab of tabs) {
      const b = el('button', tab.on ? 'on' : '', esc(tab.label));
      b.onclick = () => {
        sfx.click();
        wrap.remove();
        tab.go();
      };
      t.appendChild(b);
    }
    box.appendChild(t);
  }
  const body = el('div', 'sheet-body');
  build(body);
  box.appendChild(body);
  wrap.appendChild(box);
  if (closable)
    wrap.onclick = (e) => {
      if (e.target === wrap) wrap.remove();
    };
  return wrap;
}

const TABS = (): { label: string; on?: boolean; go: () => void }[] => [
  { label: 'Досье', go: openDossier },
  { label: 'Блокнот', go: openNotebook },
  { label: 'Картотека', go: openCardFile },
  { label: 'Испытания', go: openChallenges },
  { label: 'Разбор решений', go: openLedger },
  { label: 'Финалы', go: openGallery },
  { label: 'Настройки', go: openSettings },
];

// ═══════════════════════ досье оператора

export function openDossier(): void {
  const tabs = TABS();
  tabs[0].on = true;
  host().appendChild(
    sheet(
      'Досье оператора · таб. 11',
      (b) => {
        const intro = el('div');
        intro.style.cssText = 'font-size:13px;color:var(--ink-3);line-height:1.6;margin-bottom:14px';
        intro.innerHTML = rich(
          `Ночь **${store.s.shift}** из 7. Показатели в карточке — те же, что видит отдел качества. ` +
            'Нажмите на строку, чтобы прочитать, как считается показатель.',
        );
        b.appendChild(intro);

        for (const id of SCALE_ORDER) {
          const m = SCALE_META[id];
          const v = store.get(id);
          const bip = m.min < 0;
          const pct = bip
            ? 50 + (v / m.max) * 50
            : id === 'money'
              ? Math.max(0, Math.min(100, (v / COURSE_PRICE) * 100))
              : Math.max(0, Math.min(100, ((v - m.min) / (m.max - m.min)) * 100));
          const row = el('button', 'gauge');
          row.innerHTML =
            `<span class="gi">${m.icon}</span>` +
            `<span><span class="gn">${esc(m.label)} <span style="color:var(--ink-3);font-weight:400;font-size:12px">· ${esc(
              scaleMood(id, v),
            )}</span></span>` +
            `<span class="gb"><i style="width:${pct.toFixed(1)}%;background:${m.color}"></i></span></span>` +
            `<span class="gv" style="color:${m.color}">${esc(formatScale(id, v))}</span>`;
          const why = el('div', 'gauge-why hidden');
          why.textContent = m.rationale;
          row.onclick = () => {
            sfx.click();
            why.classList.toggle('hidden');
          };
          b.append(row, why);
        }

        const econ = el('div');
        econ.style.marginTop = '18px';
        econ.innerHTML =
          `<div style="font-size:12.5px;color:var(--ink-3)">Курс «Аналитик данных» — ${COURSE_PRICE.toLocaleString(
            'ru-RU',
          )} ₽ · ставка ${RATE_PER_HOUR} ₽/ч</div>` +
          `<div class="freedom"><i style="width:${(freedomProgress() * 100).toFixed(1)}%"></i></div>` +
          `<div style="font-size:12.5px;color:var(--ink-2);margin-top:5px">${esc(moneyVerdict())}</div>`;
        b.appendChild(econ);

        const taken = habits.list();
        if (taken.length) {
          const h3 = el('div');
          h3.style.cssText =
            'margin-top:20px;font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase';
          h3.textContent = 'привычки';
          b.appendChild(h3);
          for (const t of taken) {
            const r = el('div');
            r.style.cssText = `padding:8px 11px;margin-top:6px;background:var(--panel-2);border-left:3px solid ${KIND_COLOR[t.kind]}`;
            r.innerHTML =
              `<div style="font-size:13.5px;font-weight:700">${esc(t.name)}</div>` +
              `<div style="font-size:12.5px;color:var(--ink-2);line-height:1.45;margin-top:2px">${esc(t.effect)}</div>`;
            b.appendChild(r);
          }
        }
        if (nightEvents.current.length) {
          const h4 = el('div');
          h4.style.cssText =
            'margin-top:20px;font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase';
          h4.textContent = 'этой ночью';
          b.appendChild(h4);
          for (const e of nightEvents.current) {
            const r = el('div');
            r.style.cssText = 'padding:8px 11px;margin-top:6px;background:var(--panel-2);border-left:3px solid var(--blood)';
            r.innerHTML =
              `<div style="font-size:13.5px;font-weight:700">${esc(e.title)}</div>` +
              `<div style="font-size:12.5px;color:var(--ink-2);line-height:1.45;margin-top:2px">${esc(e.announce[0])}</div>`;
            b.appendChild(r);
          }
        }

        const conf = codex.conflicts().length;
        const note = el('div');
        note.style.cssText = 'margin-top:18px;font-size:12.5px;color:var(--amber);line-height:1.55';
        note.textContent =
          `В действующей редакции Свода ${conf} ${plural(conf, 'противоречие', 'противоречия', 'противоречий')}. ` +
          `Прочитано пунктов: ${codex.readCount()} из ${codex.totalClauses()}.`;
        b.appendChild(note);
      },
      tabs,
    ),
  );
}

// ═══════════════════════ разбор решений

export function openLedger(): void {
  const tabs = TABS();
  tabs[4].on = true;
  host().appendChild(
    sheet(
      'Разбор решений',
      (b) => {
        const intro = el('div');
        intro.style.cssText = 'font-size:13px;color:var(--ink-3);line-height:1.6;margin-bottom:14px';
        intro.innerHTML = rich(
          'Отдел качества разбирает смену постфактум. Во время работы вам этого не показывают — ' +
            'и правильно делают.',
        );
        b.appendChild(intro);
        const list = store.s.why.slice().reverse();
        if (!list.length) {
          b.appendChild(el('div', 'gauge-why', 'Разбирать пока нечего.'));
          return;
        }
        for (const w of list.slice(0, 120)) {
          const n = el('div');
          n.style.cssText = `padding:11px 13px;margin-bottom:7px;background:var(--panel-2);border-left:3px solid ${
            w.weight === 'major' ? 'var(--blood)' : w.weight === 'medium' ? 'var(--amber)' : 'var(--ink-3)'
          }`;
          n.innerHTML =
            `<div style="font-size:11px;font-family:var(--f-mono);color:var(--ink-3);letter-spacing:1px;text-transform:uppercase">ночь ${w.shift} · ${
              w.weight === 'major' ? 'крупное' : w.weight === 'medium' ? 'среднее' : 'мелкое'
            }</div>` +
            `<div style="font-size:13.5px;font-weight:600;margin:3px 0 4px">«${esc(w.choiceText)}»</div>` +
            `<div style="font-size:12.5px;color:var(--ink-2);line-height:1.5">${esc(w.why)}</div>` +
            (w.deltas.length
              ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px">${w.deltas
                  .map(
                    (d) =>
                      `<span style="font-family:var(--f-mono);font-size:11px;padding:1px 6px;background:rgba(255,255,255,.07);color:${
                        d.d > 0 ? 'var(--mint)' : 'var(--blood)'
                      }">${esc(SCALE_META[d.id].short)} ${d.d > 0 ? '+' : ''}${Math.round(d.d)}</span>`,
                  )
                  .join('')}</div>`
              : '');
          b.appendChild(n);
        }
      },
      tabs,
    ),
  );
}

// ═══════════════════════ блокнот

export function openNotebook(): void {
  const tabs = TABS();
  tabs[1].on = true;
  notebook.load();
  host().appendChild(
    sheet(
      'Блокнот',
      (b) => {
        const by = notebook.byCat();
        const v = notebook.verdict();
        const intro = el('div');
        intro.style.cssText = 'font-size:13px;color:var(--ink-3);line-height:1.6;margin-bottom:14px';
        intro.innerHTML = rich(
          'Реплики, которые вы сохранили значком **✎**. Из этого Алёна делает игру. ' +
            'Блокнот не стирается между прохождениями.',
        );
        b.appendChild(intro);

        const cats = el('div');
        cats.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px';
        for (const k of Object.keys(by) as NoteCat[]) {
          const c = el('span');
          c.style.cssText = `font-family:var(--f-mono);font-size:11px;padding:5px 10px;border:1px solid ${CAT_COLOR[k]};color:${CAT_COLOR[k]}`;
          c.textContent = `${CAT_LABEL[k]} · ${by[k]}`;
          cats.appendChild(c);
        }
        b.appendChild(cats);

        const verdict = el('div');
        verdict.style.cssText =
          'padding:14px 16px;background:var(--panel-2);border-left:3px solid var(--amber);margin-bottom:18px';
        verdict.innerHTML =
          `<div style="font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.6px;color:var(--ink-3);text-transform:uppercase">что получается</div>` +
          `<div style="font-family:var(--f-display);font-size:21px;letter-spacing:1.2px;margin:4px 0 6px">${esc(v.title)}</div>` +
          `<div style="font-size:13.5px;line-height:1.55;color:var(--ink-2)">${esc(v.line)}</div>`;
        b.appendChild(verdict);

        if (!notebook.count()) {
          b.appendChild(el('div', 'gauge-why', 'Пока пусто. Значок ✎ появляется у реплик, которые стоит сохранить.'));
          return;
        }
        const list = notebook.notes.slice().reverse();
        for (const n of list) {
          const row = el('div');
          row.style.cssText = `padding:9px 12px;margin-bottom:6px;background:var(--panel-2);border-left:3px solid ${CAT_COLOR[n.cat]}`;
          row.innerHTML =
            `<div style="font-family:var(--f-mono);font-size:10px;color:var(--ink-3);letter-spacing:0.8px;text-transform:uppercase">${esc(
              n.from,
            )} · ночь ${n.night} · ${esc(CAT_LABEL[n.cat])}</div>` +
            `<div style="font-size:13.5px;line-height:1.5;margin-top:3px">«${esc(n.text)}»</div>`;
          b.appendChild(row);
        }
      },
      tabs,
    ),
  );
}

// ═══════════════════════ картотека

const OUT_LABEL: Record<string, [string, string]> = {
  resolved: ['решено', 'var(--mint)'],
  resolvedSlow: ['частично', 'var(--amber)'],
  escalated: ['передано', 'var(--violet)'],
  abandoned: ['ушёл', 'var(--ink-3)'],
  complaint: ['жалоба', 'var(--blood)'],
  thanks: ['спасибо', 'var(--cyan)'],
};

export function openCardFile(): void {
  const tabs = TABS();
  tabs[2].on = true;
  cardfile.load();
  host().appendChild(
    sheet(
      'Картотека абонентов',
      (b) => {
        const st = cardfile.stats();
        const intro = el('div');
        intro.style.cssText = 'font-size:13px;color:var(--ink-3);line-height:1.6;margin-bottom:14px';
        intro.innerHTML = rich(
          `Через линию прошло **${cardfile.count()}** ${plural(cardfile.count(), 'человек', 'человека', 'человек')}. ` +
            'Постоянные возвращаются — помнить их выгодно и по-человечески. ' +
            'Остальные приходят по одному разу и больше не повторяются: ' +
            'в следующей смене будут другие люди, с другими манерами и другими ставками.',
        );
        b.appendChild(intro);

        const row = el('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:18px';
        for (const [k, n] of Object.entries(st)) {
          if (!n) continue;
          const [lab, col] = OUT_LABEL[k];
          const c = el('span');
          c.style.cssText = `font-family:var(--f-mono);font-size:11px;padding:4px 9px;border:1px solid ${col};color:${col}`;
          c.textContent = `${lab} · ${n}`;
          row.appendChild(c);
        }
        b.appendChild(row);

        const section = (title: string, list: ReturnType<typeof cardfile.regulars>): void => {
          if (!list.length) return;
          const h = el('div');
          h.style.cssText =
            'margin:16px 0 8px;font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase';
          h.textContent = title;
          b.appendChild(h);
          for (const c of list) {
            const [lab, col] = OUT_LABEL[c.lastOutcome];
            const r = el('div');
            r.style.cssText = `padding:8px 11px;margin-bottom:5px;background:var(--panel-2);border-left:3px solid ${col}`;
            r.innerHTML =
              `<div style="display:flex;gap:12px;align-items:baseline">` +
              `<span style="font-size:13.5px;font-weight:700;flex:0 0 auto;min-width:150px">${esc(c.name)}</span>` +
              `<span style="font-size:12.5px;color:var(--ink-2);flex:1 1 auto">${esc(c.topic)}</span>` +
              `<span style="font-family:var(--f-mono);font-size:10.5px;color:${col};flex:0 0 auto">${esc(lab)}</span>` +
              `<span style="font-family:var(--f-mono);font-size:10.5px;color:var(--ink-3);flex:0 0 auto">${c.visits > 1 ? `×${c.visits} · ` : ''}ночь ${c.lastNight}</span>` +
              `</div>` +
              (c.trait
                ? `<div style="font-size:12px;color:var(--ink-3);margin-top:3px;line-height:1.5">${esc(c.trait)}</div>`
                : '');
            b.appendChild(r);
          }
        };
        section(`постоянные · ${cardfile.regulars().length}`, cardfile.regulars());
        section(`остальные · ${cardfile.others().length}`, cardfile.others().slice(0, 60));

        if (!cardfile.count())
          b.appendChild(el('div', 'gauge-why', 'Пока пусто. Карточка заводится, когда обращение закрыто.'));
      },
      tabs,
    ),
  );
}

// ═══════════════════════ испытания

export function openChallenges(): void {
  const tabs = TABS();
  tabs[3].on = true;
  career.load();
  host().appendChild(
    sheet(
      'Личное дело',
      (b) => {
        const head = el('div');
        head.style.cssText =
          'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;font-family:var(--f-mono);font-size:11px';
        const chip = (t: string, c: string): string =>
          `<span style="padding:5px 10px;border:1px solid ${c};color:${c}">${esc(t)}</span>`;
        head.innerHTML =
          chip(`разряд ${career.rank} · ${career.rankTitle()}`, 'var(--magenta)') +
          chip(`смен сдано: ${career.shiftsDone}`, 'var(--cyan)') +
          chip(`недель пройдено: ${career.runsDone}`, 'var(--cyan)') +
          chip(`финалов открыто: ${career.endings.size}`, 'var(--amber)') +
          chip(`испытаний: ${career.doneCount()} / ${CHALLENGES.length}`, 'var(--mint)') +
          (career.endlessBest ? chip(`бессменка: ${career.endlessBest}`, 'var(--violet)') : '');
        b.appendChild(head);

        const rh = el('div');
        rh.style.cssText =
          'font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase;margin-bottom:8px';
        rh.textContent = 'разряды';
        b.appendChild(rh);
        for (const r of RANKS) {
          const open = r.n <= career.maxRank;
          const row = el('div');
          row.style.cssText = `padding:8px 11px;margin-bottom:5px;background:var(--panel-2);border-left:3px solid ${
            open ? (r.n === career.rank ? 'var(--magenta)' : 'var(--mint)') : 'var(--line-2)'
          };opacity:${open ? 1 : 0.4}`;
          row.innerHTML =
            `<div style="font-size:13.5px;font-weight:700">${r.n}. ${esc(r.title)}${r.n === career.rank ? ' · текущий' : ''}</div>` +
            `<div style="font-size:12.5px;color:var(--ink-2);line-height:1.45;margin-top:2px">${esc(r.rule)}</div>`;
          b.appendChild(row);
        }

        const ch = el('div');
        ch.style.cssText =
          'font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase;margin:18px 0 8px';
        ch.textContent = 'испытания';
        b.appendChild(ch);
        const grid = el('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:7px';
        for (const c of CHALLENGES) {
          const done = career.done(c.id);
          const card = el('div');
          card.style.cssText = `padding:9px 11px;background:var(--panel-2);border-left:3px solid ${
            done ? 'var(--mint)' : 'var(--line-2)'
          };opacity:${done ? 1 : 0.62}`;
          card.innerHTML =
            `<div style="font-size:13px;font-weight:700;display:flex;gap:6px;align-items:baseline">` +
            `<span style="color:${done ? 'var(--mint)' : 'var(--ink-3)'}">${done ? '★' : '☆'}</span>${esc(c.title)}</div>` +
            `<div style="font-size:12px;color:var(--ink-2);line-height:1.4;margin-top:2px">${esc(c.desc)}</div>` +
            (c.unlocks
              ? `<div style="font-family:var(--f-mono);font-size:10px;color:var(--amber);margin-top:4px">открывает: ${esc(c.unlocks)}</div>`
              : '');
          grid.appendChild(card);
        }
        b.appendChild(grid);
      },
      tabs,
    ),
  );
}

// ═══════════════════════ галерея финалов

export function openGallery(): void {
  const tabs = TABS();
  tabs[5].on = true;
  host().appendChild(
    sheet(
      'Финалы',
      (b) => {
        const seen = new Set(store.s.runs.map((r) => r.endingId));
        const intro = el('div');
        intro.style.cssText = 'font-size:13px;color:var(--ink-3);line-height:1.6;margin-bottom:14px';
        intro.innerHTML = rich(
          `Открыто **${seen.size}** из **${TOTAL_ENDINGS}** якорных финалов. Плюс эпилог, который ` +
            'собирается из шести слотов и почти никогда не повторяется.',
        );
        b.appendChild(intro);
        const grid = el('div', 'gallery');
        for (const e of ENDINGS) {
          const got = seen.has(e.id);
          const card = el('div', `gcard${got ? '' : ' locked'}`);
          card.style.borderLeftColor = TONE_COLOR[e.tone];
          card.innerHTML =
            `<span class="go" style="color:${TONE_COLOR[e.tone]}">${TONE_LABEL[e.tone]}</span>` +
            `<span class="gt">${got ? esc(e.title) : '— — —'}</span>` +
            `<span class="gg">${got ? esc(e.tag) : 'не открыт'}</span>`;
          grid.appendChild(card);
        }
        b.appendChild(grid);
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
  warm: '#ffb02e',
  cold: '#8a7fa0',
  absurd: '#c9ff2e',
  horror: '#9d5cff',
  meta: '#19e3ff',
  brutal: '#ff3b30',
  free: '#3ddc97',
};

// ═══════════════════════ настройки

export function openSettings(): void {
  const tabs = TABS();
  tabs[6].on = true;
  host().appendChild(
    sheet(
      'Настройки',
      (b) => {
        b.append(
          toggle('Звук', 'клавиатура, интерфейс, события', 'sound'),
          toggle('Музыка', 'синтвейв-петля, реагирует на стресс', 'music'),
          toggle('Меньше скримеров', 'резкие кадры заменяются на тихие', 'reduceScares'),
          toggle('Режим фоточувствительности', 'без вспышек, мерцания и развёртки', 'photosensitive'),
          toggle('Быстрый текст', 'печать ответа почти мгновенная', 'fastText'),
          toggle('Эффект ЭЛТ', 'развёртка, блик, зерно', 'crt'),
        );
        const sc = el('div', 'setrow');
        sc.innerHTML = `<span class="lab">Размер текста<small>масштаб интерфейса мониторов</small></span>`;
        const minus = el('button', 'bigbtn ghost', '−');
        const plus = el('button', 'bigbtn ghost', '+');
        minus.style.padding = plus.style.padding = '6px 14px';
        const val = el('span');
        val.style.cssText = 'font-family:var(--f-mono);width:44px;text-align:center';
        val.textContent = store.settings.fontScale.toFixed(2);
        const set = (d: number) => {
          store.settings.fontScale = Math.max(0.85, Math.min(1.35, +(store.settings.fontScale + d).toFixed(2)));
          val.textContent = store.settings.fontScale.toFixed(2);
          document.documentElement.style.setProperty('--scale', String(store.settings.fontScale));
          saveSettings(store.settings);
        };
        minus.onclick = () => set(-0.05);
        plus.onclick = () => set(0.05);
        sc.append(minus, val, plus);
        b.appendChild(sc);

        const info = el('div');
        info.style.cssText = 'margin-top:18px;font-family:var(--f-mono);font-size:11px;color:var(--ink-3);line-height:1.8';
        info.innerHTML = rich(
          `сид: \`${store.s.seed}\` · сложность: ${
            { cozy: 'спокойная', normal: 'обычная', hardcore: 'хардкор' }[store.s.difficulty]
          } · NG+${store.s.ngPlus}\n` +
            'вся графика и звук сгенерированы кодом · ООО «Ласточка Телеком» и НИИ-14 вымышлены',
        );
        b.appendChild(info);
      },
      tabs,
    ),
  );
}

function toggle(label: string, sub: string, key: keyof typeof store.settings): HTMLElement {
  const r = el('button', 'setrow');
  const v = store.settings[key] as boolean;
  r.innerHTML = `<span class="lab">${esc(label)}<small>${esc(sub)}</small></span><span class="sw${v ? ' on' : ''}"></span>`;
  r.onclick = () => {
    sfx.click();
    (store.settings as any)[key] = !(store.settings as any)[key];
    const nv = (store.settings as any)[key] as boolean;
    r.querySelector('.sw')!.className = `sw${nv ? ' on' : ''}`;
    document.documentElement.dataset.photosensitive = store.settings.photosensitive ? '1' : '0';
    document.documentElement.dataset.crt = store.settings.crt ? 'on' : 'off';
    saveSettings(store.settings);
    bus.emit(EV.stateChanged);
  };
  return r;
}

// ═══════════════════════ выбор привычки

const KIND_LABEL: Record<Habit['kind'], string> = {
  good: 'ровно',
  trade: 'обмен',
  odd: 'странно',
};
const KIND_COLOR: Record<Habit['kind'], string> = {
  good: 'var(--mint)',
  trade: 'var(--amber)',
  odd: 'var(--violet)',
};

// ═══════════════════════ ночной эфир

/** Настройка приёмника на ночь: один выбор, который держится до утра. */
export function showStationPick(
  night: number,
  onPick: () => void,
  peek?: { queue: number; events: string[]; hint: string },
): void {
  const list = dial.available(night);
  const n = sheet(
    'На что настроить приёмник',
    (b) => {
      const intro = el('div');
      intro.style.cssText = 'font-size:13.5px;color:var(--ink-2);line-height:1.6;margin-bottom:14px';
      intro.innerHTML = rich(
        'Приёмник на столе ловит четыре с половиной станции. **До утра менять нельзя** — ' +
          'ручка разболтана, тронешь и потеряешь. Выбирайте, под что работать.',
      );
      b.appendChild(intro);

      // выбор вслепую — плохой выбор. Сначала даём заглянуть в зал
      if (peek) {
        const pk = el('div');
        pk.style.cssText =
          'font-size:12.5px;color:var(--ink-2);line-height:1.65;border-left:3px solid var(--cyan);' +
          'background:rgba(25,227,255,.05);padding:9px 13px;margin-bottom:16px';
        const ev = peek.events.length
          ? `В ленте уже висит: <b>${esc(peek.events.join(' · ').toLowerCase())}</b>. `
          : 'В ленте пока пусто. ';
        pk.innerHTML =
          `<b style="font-family:var(--f-mono);font-size:10.5px;letter-spacing:1px;color:var(--cyan)">ВЗГЛЯД В ЗАЛ</b><br>` +
          `В очереди <b>${peek.queue}</b>. ${ev}${esc(peek.hint)}`;
        b.appendChild(pk);
      }

      const grid = el('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px';
      for (const s of list) {
        const card = el('button', 'habit-card');
        card.style.setProperty('--hc', s.id === 'noise' ? 'var(--blood)' : s.id === 'off' ? 'var(--ink-3)' : 'var(--cyan)');
        card.innerHTML =
          `<span class="hk">${esc(s.dial)}</span>` +
          `<span class="hn">${esc(s.name)}</span>` +
          `<span class="hf">${esc(s.ident[0])}</span>` +
          `<span class="he">${esc(s.trade)}</span>`;
        card.onclick = () => {
          sfx.click();
          dial.set(s.id);
          n.remove();
          onPick();
        };
        grid.appendChild(card);
      }
      b.appendChild(grid);
    },
    [{ label: 'эфир', on: true, go: () => undefined }],
    false,
  );
  host().appendChild(n);
}

/** Света называет то, как вы работаете. Один раз за прогон. */
export function showApproach(a: Approach, onDone: () => void): void {
  const n = sheet(
    'Света, перекур',
    (b) => {
      const quote = el('div');
      quote.style.cssText =
        'font-size:15px;line-height:1.7;color:var(--ink);border-left:3px solid var(--cyan);padding:12px 16px;background:var(--panel-2);margin-bottom:18px';
      quote.textContent = a.named;
      b.appendChild(quote);

      const head = el('div');
      head.style.cssText =
        'font-family:var(--f-mono);font-size:10.5px;letter-spacing:2px;color:var(--ink-3);text-transform:uppercase;margin-bottom:6px';
      head.textContent = 'с этой ночи';
      b.appendChild(head);

      const nm = el('div');
      nm.style.cssText = 'font-size:26px;font-weight:800;letter-spacing:-0.5px;margin-bottom:14px';
      nm.textContent = `«${a.name}»`;
      b.appendChild(nm);

      for (const [k, v, col] of [
        ['+', a.perk, 'var(--mint)'],
        ['−', a.cost, 'var(--blood)'],
      ] as [string, string, string][]) {
        const r = el('div');
        r.style.cssText = `display:flex;gap:10px;font-size:13.5px;line-height:1.6;color:var(--ink-2);margin-bottom:7px`;
        r.innerHTML = `<span style="color:${col};font-family:var(--f-mono);font-weight:700">${k}</span><span>${esc(v)}</span>`;
        b.appendChild(r);
      }

      const tail = el('div');
      tail.style.cssText = 'margin-top:16px;font-size:12.5px;color:var(--ink-3);line-height:1.6';
      tail.textContent =
        'Это не назначение и не класс. Так сложилось из того, как вы отвечали первые две ночи. Поменять нельзя — можно только дойти до конца и посмотреть, куда это приведёт.';
      b.appendChild(tail);

      const go = el('button', 'bigbtn');
      go.textContent = 'Дальше';
      go.style.marginTop = '18px';
      go.onclick = () => {
        sfx.resolved();
        n.remove();
        onDone();
      };
      b.appendChild(go);
    },
    [{ label: 'перекур', on: true, go: () => undefined }],
    false,
  );
  host().appendChild(n);
}

/** Связка двух манер: отдельная редкая награда за вклад сразу в две стороны. */
export function showDuo(d: Duo, onDone: () => void): void {
  const n = sheet(
    'Света, половина пятого',
    (b) => {
      const quote = el('div');
      quote.style.cssText =
        'font-size:15px;line-height:1.7;color:var(--ink);border-left:3px solid var(--mint);padding:12px 16px;background:var(--panel-2);margin-bottom:18px';
      quote.textContent = d.named;
      b.appendChild(quote);

      const head = el('div');
      head.style.cssText =
        'font-family:var(--f-mono);font-size:10.5px;letter-spacing:2px;color:var(--mint);text-transform:uppercase;margin-bottom:6px';
      head.textContent = 'сошлось';
      b.appendChild(head);

      const nm = el('div');
      nm.style.cssText = 'font-size:26px;font-weight:800;letter-spacing:-0.5px;margin-bottom:14px';
      nm.textContent = `«${d.name}»`;
      b.appendChild(nm);

      for (const [k, v, col] of [
        ['+', d.gift, 'var(--mint)'],
        ['−', d.cost, 'var(--blood)'],
      ] as [string, string, string][]) {
        const r = el('div');
        r.style.cssText = 'display:flex;gap:10px;font-size:13.5px;line-height:1.6;color:var(--ink-2);margin-bottom:7px';
        r.innerHTML = `<span style="color:${col};font-family:var(--f-mono);font-weight:700">${k}</span><span>${esc(v)}</span>`;
        b.appendChild(r);
      }

      const tail = el('div');
      tail.style.cssText = 'margin-top:16px;font-size:12.5px;color:var(--ink-3);line-height:1.6';
      tail.textContent =
        'Связка не складывается из «понемногу отовсюду» — нужен настоящий вклад в обе стороны. Поэтому у большинства её не бывает.';
      b.appendChild(tail);

      const go = el('button', 'bigbtn');
      go.textContent = 'Дальше';
      go.style.marginTop = '18px';
      go.onclick = () => {
        sfx.resolved();
        n.remove();
        onDone();
      };
      b.appendChild(go);
    },
    [{ label: 'связка', on: true, go: () => undefined }],
    false,
  );
  host().appendChild(n);
}

/**
 * Переучивание. Если последняя ночь прошла против вашей манеры, Света
 * это замечает и предлагает снять подход. Один раз за прогон и не даром:
 * вся накопленная репутация манеры обнуляется.
 */
export function showRetrain(from: Approach, to: Approach, onDone: (take: boolean) => void): void {
  const n = sheet(
    'Света, у автомата',
    (b) => {
      const quote = el('div');
      quote.style.cssText =
        'font-size:15px;line-height:1.7;color:var(--ink);border-left:3px solid var(--amber,#ffb02e);padding:12px 16px;background:var(--panel-2);margin-bottom:18px';
      quote.textContent =
        `Слушай. Ты всю неделю работала «${from.name.toLowerCase()}», а эту ночь — совсем иначе. ` +
        'Я такое видела. Либо ты устала, либо поняла что-то. Если второе — я могу переписать тебе карточку в графике. Один раз. Больше не приду с этим.';
      b.appendChild(quote);

      const rows: [string, string][] = [
        ['было', from.name],
        ['станет', to.name],
      ];
      for (const [k, v] of rows) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>`;
        b.appendChild(r);
      }

      const warn = el('div');
      warn.style.cssText =
        'margin-top:14px;font-size:13px;color:var(--ink-2);line-height:1.6;border:1px solid rgba(255,45,120,.35);background:rgba(255,45,120,.06);padding:10px 13px';
      warn.innerHTML = rich(
        '**Чем платите.** Всё, что вы наработали прежней манерой, обнуляется: счёт начинается заново, ' +
          'накопленный хвост ошибок списывается вместе с ним, а пункт Свода, который вам открылся, ' +
          'вычёркивается — и на место него не придёт новый до конца недели. Связка двух манер после ' +
          'переучивания уже не сложится.',
      );
      b.appendChild(warn);

      const row = el('div', 'boot-row');
      row.style.marginTop = '18px';
      const yes = el('button', 'bigbtn');
      yes.textContent = `Переписать на «${to.name}»`;
      yes.onclick = () => {
        sfx.resolved();
        n.remove();
        onDone(true);
      };
      const no = el('button', 'bigbtn ghost');
      no.textContent = 'Оставить как есть';
      no.onclick = () => {
        sfx.click();
        n.remove();
        onDone(false);
      };
      row.append(yes, no);
      b.appendChild(row);
    },
    [{ label: 'переучивание', on: true, go: () => undefined }],
    false,
  );
  host().appendChild(n);
}

export function showHabitPick(night: number, onPick: () => void): void {
  const offer = habits.offer(night);
  if (!offer.length) {
    onPick();
    return;
  }
  const n = sheet(
    'Что-то в себе поменять',
    (b) => {
      const intro = el('div');
      intro.style.cssText = 'font-size:13.5px;color:var(--ink-2);line-height:1.6;margin-bottom:16px';
      intro.innerHTML = rich(
        'Семь ночей подряд одинаковыми не бывают — что-то меняешь. ' +
          'Купила термос, завела список, перестала пить кофе. **Выберите одно.**',
      );
      b.appendChild(intro);

      const grid = el('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px';
      for (const h of offer) {
        const card = el('button', 'habit-card');
        card.style.setProperty('--hc', KIND_COLOR[h.kind]);
        card.innerHTML =
          `<span class="hk">${KIND_LABEL[h.kind]}</span>` +
          `<span class="hn">${esc(h.name)}</span>` +
          `<span class="hf">${esc(h.flavour)}</span>` +
          `<span class="he">${esc(h.effect)}</span>`;
        card.onclick = () => {
          sfx.resolved();
          habits.take(h.id);
          n.remove();
          onPick();
        };
        grid.appendChild(card);
      }
      b.appendChild(grid);

      const taken = habits.list();
      if (taken.length) {
        const h3 = el('div');
        h3.style.cssText =
          'margin-top:20px;font-family:var(--f-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--ink-3);text-transform:uppercase';
        h3.textContent = 'уже есть';
        b.appendChild(h3);
        const row = el('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
        for (const t of taken) {
          const c = el('span');
          c.style.cssText = `font-family:var(--f-mono);font-size:11px;padding:4px 9px;border:1px solid ${KIND_COLOR[t.kind]};color:${KIND_COLOR[t.kind]}`;
          c.textContent = t.name;
          c.title = t.effect;
          row.appendChild(c);
        }
        b.appendChild(row);
      }
    },
    undefined,
    false,
  );
  host().appendChild(n);
  sfx.stinger();
}

// ═══════════════════════ разбор смены

export function showNightReport(pay: ShiftPay, rent: number, last: boolean, next: () => void): void {
  const st = store.curStat();
  const aht = st.handled ? Math.round(st.ahtSeconds / st.handled) : 0;
  const fcr = st.handled ? Math.round((st.resolved / st.handled) * 100) : 0;
  const n = sheet(
    `Смена сдана · ночь ${store.s.shift} из 7`,
    (b) => {
      const rows: [string, string, string?][] = [
        ['Обработано обращений', String(st.handled)],
        ['Решено с первого контакта', `${st.resolved} · ${fcr}%`, fcr >= 86 ? 'pos' : fcr < 60 ? 'neg' : ''],
        ['Передано старшему', `${st.escalated}${st.handled ? ` · ${Math.round((st.escalated / st.handled) * 100)}%` : ''}`],
        ['Ушли, не дождавшись', String(st.abandoned), st.abandoned ? 'neg' : ''],
        ['Жалоб', String(st.complaints), st.complaints ? 'neg' : ''],
        ['Благодарностей', String(st.thanks), st.thanks ? 'pos' : ''],
        ['Среднее время обработки', `${Math.floor(aht / 60)}:${String(aht % 60).padStart(2, '0')}`],
      ];
      for (const [k, v, cls] of rows) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k">${esc(k)}</span><span class="v ${cls ?? ''}">${esc(v)}</span>`;
        b.appendChild(r);
      }
      const how = approach.label();
      if (how) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k">Как вы работали</span><span class="v">${esc(how)}</span>`;
        b.appendChild(r);
      }
      {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k">Приёмник</span><span class="v">${esc(dial.current.name)}</span>`;
        b.appendChild(r);
      }
      const spec = specialsTonight();
      if (spec.length) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k">Чем запомнится</span><span class="v">${esc(
          spec.map((s) => s.title).join(', '),
        )}</span>`;
        b.appendChild(r);
      }
      const gap = el('div');
      gap.style.height = '12px';
      b.appendChild(gap);
      for (const l of pay.lines) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k" style="font-size:13px">${esc(l.label)}</span><span class="v ${
          l.value < 0 ? 'neg' : 'pos'
        }">${l.value > 0 ? '+' : ''}${l.value.toLocaleString('ru-RU')} ₽</span>`;
        b.appendChild(r);
      }
      if (rent > 0) {
        const r = el('div', 'srow');
        r.innerHTML = `<span class="k" style="color:var(--blood)">Аренда, 30-е число</span><span class="v neg">−${rent.toLocaleString(
          'ru-RU',
        )} ₽</span>`;
        b.appendChild(r);
      }
      const tot = el('div', 'stotal');
      tot.innerHTML = `<span>За ночь</span><span style="color:${
        pay.total >= 0 ? 'var(--mint)' : 'var(--blood)'
      }">${pay.total > 0 ? '+' : ''}${pay.total.toLocaleString('ru-RU')} ₽</span>`;
      b.appendChild(tot);

      const fb = el('div');
      fb.innerHTML =
        `<div style="font-size:12.5px;color:var(--ink-3);margin-top:14px">Путь к свободе</div>` +
        `<div class="freedom"><i style="width:${(freedomProgress() * 100).toFixed(1)}%"></i></div>` +
        `<div style="font-size:12.5px;color:var(--ink-2);margin-top:5px">${esc(moneyVerdict())}</div>`;
      b.appendChild(fb);

      const acts = el('div');
      acts.style.cssText = 'display:flex;gap:9px;margin-top:22px;flex-wrap:wrap';
      const go = el('button', 'bigbtn', last ? 'Закрыть ночь инвентаризации' : `Ночь ${store.s.shift + 1}`);
      go.onclick = () => {
        sfx.click();
        n.remove();
        next();
      };
      const led = el('button', 'bigbtn ghost', 'Разбор решений');
      led.onclick = () => {
        sfx.click();
        openLedger();
      };
      acts.append(go, led);
      b.appendChild(acts);
    },
    undefined,
    false,
  );
  host().appendChild(n);
  sfx.shiftEnd();
}

// ═══════════════════════ финал

export function showEnding(o: {
  title: string;
  tone: string;
  body: string[];
  revelation: string;
  tag: string;
  epilogue: string[];
  onRestart: () => void;
  onGallery: () => void;
}): void {
  const n = el('div', 'ending');
  n.style.setProperty('--tone', TONE_GLOW[o.tone] ?? 'rgba(255,45,120,.2)');
  const inner = el('div', 'ending-inner');
  const axes = store.s.axes;
  inner.innerHTML =
    `<div class="kick">ночь ${store.s.shift} · 06:00 · смена завершена</div>` +
    `<h1>${esc(o.title)}</h1>` +
    o.body.map((p) => `<p>${rich(p)}</p>`).join('') +
    `<div class="reveal">${rich(o.revelation)}</div>` +
    `<div class="axes">${(Object.keys(axes) as (keyof typeof axes)[])
      .map((k) => `<span class="axis">${esc(AXIS_LABEL[k])}: <b>${esc(AXIS_VALUE[axes[k] as string] ?? '')}</b></span>`)
      .join('')}</div>` +
    `<span class="tag">${esc(o.tag)}</span>` +
    `<h3>Эпилог</h3><ul>${o.epilogue.map((t) => `<li>${rich(t)}</li>`).join('')}</ul>`;
  const acts = el('div', 'acts');
  const again = el('button', 'bigbtn', 'Ещё одна ночь');
  again.onclick = () => {
    sfx.click();
    n.remove();
    o.onRestart();
  };
  const gal = el('button', 'bigbtn ghost', 'Все финалы');
  gal.onclick = () => {
    sfx.click();
    o.onGallery();
  };
  acts.append(again, gal);
  inner.appendChild(acts);
  n.appendChild(inner);
  host().appendChild(n);
  sfx.ending();
}

const TONE_GLOW: Record<string, string> = {
  warm: 'rgba(255,176,46,.22)',
  cold: 'rgba(120,130,160,.16)',
  absurd: 'rgba(201,255,46,.18)',
  horror: 'rgba(157,92,255,.24)',
  meta: 'rgba(25,227,255,.2)',
  brutal: 'rgba(255,59,48,.26)',
  free: 'rgba(61,220,151,.2)',
};

function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return few;
  return many;
}

export function scaleShort(id: ScaleId): string {
  return SCALE_META[id].short;
}
