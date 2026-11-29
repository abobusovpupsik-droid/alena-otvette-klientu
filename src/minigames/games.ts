/**
 * Банк микроигр. Каждая — один глагол, один тип ввода, 6–15 секунд.
 *
 * Темы взяты из настоящей работы оператора и из реальных баек техподдержки
 * (см. REFERENCES.md §17): кабель, который «вроде вставлен», капча, которая
 * спрашивает лишнее, кот на клавиатуре, перерасчёт в уме, фишинг.
 */
import { el, esc, clamp } from '../ui/dom';
import { sfx, keyClick } from '../engine/audio';
import { register, btn } from './core';

// ═══════════════ 1. Патч-корд
register({
  id: 'patch',
  verb: 'ВСТАВЬ!',
  brief: 'кабель в порт того же цвета',
  seconds: 7,
  win: { kpi: 3, stress: -1 },
  lose: { stress: 3 },
  build(host, ctx) {
    const colors = ['#ff2d78', '#19e3ff', '#c9ff2e', '#ffb02e', '#9d5cff'];
    const target = ctx.rng.pick(colors);
    const ports = ctx.rng.shuffle(colors).slice(0, 4);
    if (!ports.includes(target)) ports[ctx.rng.int(0, 3)] = target;
    const wrap = el('div', 'mg-patch');
    const plug = el('div', 'mg-plug');
    plug.style.background = target;
    plug.innerHTML = '<span></span>';
    const row = el('div', 'mg-ports');
    for (const c of ports) {
      const p = el('button', 'mg-port');
      p.style.borderColor = c;
      p.innerHTML = `<i style="background:${c}"></i>`;
      p.onclick = () => {
        sfx.click();
        if (c === target) {
          p.classList.add('hit');
          ctx.finish(true);
        } else {
          p.classList.add('miss');
          ctx.finish(false);
        }
      };
      row.appendChild(p);
    }
    wrap.append(plug, row);
    host.appendChild(wrap);
  },
});

// ═══════════════ 2. Найди код в таблице
const CODES: [string, string][] = [
  ['LOS', 'нет оптического сигнала'],
  ['E-651', 'сессия не поднимается'],
  ['E-691', 'заблокирован за неуплату'],
  ['0x19', 'петля в локальной сети'],
  ['DHCP-0', 'адрес не выдан'],
  ['CRC↑', 'ошибки на линии'],
  ['NTP-DRIFT', 'время разошлось'],
];
register({
  id: 'findcode',
  verb: 'НАЙДИ!',
  brief: 'строку в таблице неисправностей',
  seconds: 8,
  win: { kpi: 4, trust: 2 },
  lose: { kpi: -2, stress: 2 },
  build(host, ctx) {
    const rows = ctx.rng.shuffle(CODES).slice(0, 5);
    const target = ctx.rng.pick(rows);
    const q = el('div', 'mg-q', esc(target[1]));
    const tbl = el('div', 'mg-table');
    for (const [code, desc] of rows) {
      const r = el('button', 'mg-row');
      r.innerHTML = `<b>${esc(code)}</b><span>${esc(desc)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(code === target[0]);
      };
      tbl.appendChild(r);
    }
    host.append(q, tbl);
  },
});

// ═══════════════ 3. Перезагрузка — QTE
register({
  id: 'reboot',
  verb: 'ЖМИ!',
  brief: 'пробел, когда бегунок в зелёной зоне · 3 раза',
  seconds: 11,
  win: { kpi: 3, trust: 3 },
  lose: { stress: 4 },
  build(host, ctx) {
    let hits = 0;
    const track = el('div', 'mg-track');
    const zone = el('i', 'mg-zone');
    const cur = el('i', 'mg-cursor');
    track.append(zone, cur);
    const cnt = el('div', 'mg-q', 'попаданий: 0 / 3');
    host.append(cnt, track);

    let pos = 0;
    let dir = 1;
    let zs = 0.4;
    const place = (): void => {
      zs = ctx.rng.float(0.1, 0.72);
      zone.style.left = `${zs * 100}%`;
      zone.style.width = `${(0.18 - hits * 0.03) * 100}%`;
    };
    place();
    let raf = 0;
    let last = performance.now();
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      pos += dir * dt * (0.75 + hits * 0.22);
      if (pos > 1) {
        pos = 1;
        dir = -1;
      }
      if (pos < 0) {
        pos = 0;
        dir = 1;
      }
      cur.style.left = `${pos * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    loop();

    const press = (): void => {
      const w = 0.18 - hits * 0.03;
      if (pos >= zs && pos <= zs + w) {
        hits++;
        sfx.heal();
        cnt.textContent = `попаданий: ${hits} / 3`;
        if (hits >= 3) {
          ctx.finish(true);
          return;
        }
        place();
      } else {
        sfx.hit();
        ctx.finish(false);
      }
    };
    const key = (e: KeyboardEvent): void => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        press();
      }
    };
    window.addEventListener('keydown', key);
    host.onclick = press;
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
    };
  },
});

// ═══════════════ 4. Пакеты — уклонение
register({
  id: 'packets',
  verb: 'ВЕДИ!',
  brief: 'курсор между пакетами, не задень',
  seconds: 10,
  fromNight: 2,
  win: { kpi: 3, stress: -2 },
  lose: { stress: 5 },
  build(host, ctx) {
    const cv = document.createElement('canvas');
    cv.width = 300;
    cv.height = 150;
    cv.className = 'mg-canvas';
    host.appendChild(cv);
    const c = cv.getContext('2d')!;
    const me = { x: 150, y: 120 };
    const bullets: { x: number; y: number; vx: number; vy: number }[] = [];
    const move = (e: PointerEvent): void => {
      const r = cv.getBoundingClientRect();
      me.x = clamp(((e.clientX - r.left) / r.width) * 300, 6, 294);
      me.y = clamp(((e.clientY - r.top) / r.height) * 150, 6, 144);
    };
    cv.addEventListener('pointermove', move);
    let raf = 0;
    let last = performance.now();
    let spawn = 0;
    const loop = (): void => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      spawn -= dt;
      if (spawn <= 0) {
        spawn = 0.17;
        const side = ctx.rng.int(0, 2);
        const b =
          side === 0
            ? { x: ctx.rng.float(0, 300), y: -6, vx: 0, vy: 70 + ctx.rng.float(0, 50) }
            : side === 1
              ? { x: -6, y: ctx.rng.float(0, 150), vx: 90, vy: 0 }
              : { x: 306, y: ctx.rng.float(0, 150), vx: -90, vy: 0 };
        bullets.push(b);
      }
      c.fillStyle = '#05030a';
      c.fillRect(0, 0, 300, 150);
      c.fillStyle = '#19e3ff';
      c.font = 'bold 11px ui-monospace, monospace';
      for (const b of bullets) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        c.fillText('▮', b.x, b.y);
        if (Math.hypot(b.x - me.x, b.y - me.y) < 8) {
          ctx.finish(false);
          return;
        }
      }
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (b.x < -20 || b.x > 320 || b.y > 170) bullets.splice(i, 1);
      }
      c.fillStyle = '#ff2d78';
      c.beginPath();
      c.arc(me.x, me.y, 5, 0, Math.PI * 2);
      c.fill();
      if (ctx.timeLeft() <= 0.02) {
        ctx.finish(true);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      cv.removeEventListener('pointermove', move);
    };
  },
});

// ═══════════════ 5. Кот на клавиатуре
register({
  id: 'cat',
  verb: 'СГОНИ!',
  brief: 'держи до зелёного · отпустишь рано — проснётся',
  seconds: 9,
  win: { relCat: 4, stress: -4 },
  lose: { stress: 2, kpi: -1 },
  build(host, ctx) {
    const v = el('div', 'mg-cat', '🐈');
    const bar = el('div', 'mg-hold');
    bar.innerHTML = '<i></i>';
    const hint = el('div', 'mg-q', 'зажми и держи');
    host.append(hint, v, bar);
    const fill = bar.firstElementChild as HTMLElement;
    let held = false;
    let p = 0;
    let raf = 0;
    let last = performance.now();
    const need = ctx.rng.float(0.62, 0.9);
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (held) p += dt * 0.42;
      else p -= dt * 0.3;
      p = clamp(p, 0, 1.15);
      fill.style.width = `${Math.min(100, p * 100)}%`;
      fill.style.background = p > 1 ? 'var(--blood)' : p >= need ? 'var(--mint)' : 'var(--amber)';
      v.style.transform = `translateY(${-p * 16}px) rotate(${p * 9}deg)`;
      if (p > 1.08) {
        ctx.finish(false);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    const down = (): void => {
      held = true;
      sfx.purr();
    };
    const up = (): void => {
      held = false;
      ctx.finish(p >= need && p <= 1.05);
    };
    host.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  },
});

// ═══════════════ 6. Фишинг
const MAILS: { from: string; text: string; bad: boolean }[] = [
  { from: 'noreply@lastochka.corp', text: 'График смен на декабрь опубликован.', bad: false },
  { from: 'hr@lastochka.corp', text: 'Напоминаем про медосмотр до 15 числа.', bad: false },
  { from: 'security@lastochka-corp.ru', text: 'Подтвердите пароль по ссылке в течение 10 минут.', bad: true },
  { from: 'ops@lastochka.corp', text: 'Плановые работы на узле Северный, 04:00–05:00.', bad: false },
  { from: 'admin@lastoch ka.corp', text: 'Ваша учётная запись будет удалена. Войдите здесь.', bad: true },
  { from: 'bugalteria@lastochka.corp', text: 'Расчётный лист за ноябрь во вложении.', bad: false },
  { from: 'support@las-tochka.help', text: 'Служба безопасности: продиктуйте код из смс.', bad: true },
];
register({
  id: 'phish',
  verb: 'ОТСЕЙ!',
  brief: 'кликни письмо, которое написано не нами',
  seconds: 10,
  fromNight: 2,
  win: { kpi: 4, suspicion: -4 },
  lose: { suspicion: 6, money: -300 },
  build(host, ctx) {
    const bad = ctx.rng.pick(MAILS.filter((m) => m.bad));
    const good = ctx.rng.shuffle(MAILS.filter((m) => !m.bad)).slice(0, 3);
    const list = ctx.rng.shuffle([bad, ...good]);
    const box = el('div', 'mg-mail');
    for (const m of list) {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<b>${esc(m.from)}</b><span>${esc(m.text)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(m.bad);
      };
      box.appendChild(r);
    }
    host.appendChild(box);
  },
});

// ═══════════════ 7. Капча
const CAPTCHAS: [string, string[], number][] = [
  ['Выберите все квадраты с воздуханом', ['🫧', '🧱', '🪨', '🧊'], 0],
  ['Выберите изображение, на котором не кот', ['🐈', '🐈‍⬛', '🐕', '🐱'], 2],
  ['Выберите то, чего не бывает', ['📄', '📎', '🦄', '🖨'], 2],
  ['Подтвердите, что вы не оператор', ['👤', '🤖', '🧍', '🪑'], 3],
  ['Выберите светофор', ['🚦', '🚥', '🚧', '🚏'], 0],
  ['Выберите то, что вставляют до щелчка', ['🔌', '🍌', '🪥', '📻'], 0],
];
register({
  id: 'captcha',
  verb: 'ДОКАЖИ!',
  brief: 'что ты не робот',
  seconds: 9,
  win: { kpi: 2, stress: -2 },
  lose: { stress: 3 },
  build(host, ctx) {
    const [q, opts, right] = ctx.rng.pick(CAPTCHAS);
    host.appendChild(el('div', 'mg-q', esc(q)));
    const grid = el('div', 'mg-grid');
    opts.forEach((o, i) => {
      const b = el('button', 'mg-cell', o);
      b.onclick = () => {
        sfx.click();
        ctx.finish(i === right);
      };
      grid.appendChild(b);
    });
    host.appendChild(grid);
  },
});

// ═══════════════ 8. Печать по регламенту
const PHRASES = [
  'спасибо за обращение',
  'уточните номер договора',
  'проверяю вашу линию',
  'сейчас разберёмся',
  'заявка принята',
  'перерасчёт оформлен',
];
register({
  id: 'typing',
  verb: 'ПЕЧАТАЙ!',
  brief: 'фразу целиком, без ошибок',
  seconds: 12,
  win: { kpi: 3, trust: 2 },
  lose: { stress: 3, kpi: -1 },
  build(host, ctx) {
    const phrase = ctx.rng.pick(PHRASES);
    const view = el('div', 'mg-type');
    host.append(el('div', 'mg-q', 'набери текст'), view);
    let typed = '';
    const render = (): void => {
      view.innerHTML = phrase
        .split('')
        .map((ch, i) => {
          if (i < typed.length)
            return `<span class="${typed[i] === ch ? 'ok' : 'no'}">${esc(ch === ' ' ? '·' : ch)}</span>`;
          if (i === typed.length) return `<span class="cur">${esc(ch === ' ' ? '·' : ch)}</span>`;
          return `<span>${esc(ch === ' ' ? '·' : ch)}</span>`;
        })
        .join('');
    };
    render();
    const key = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        typed = typed.slice(0, -1);
        render();
        return;
      }
      if (e.key.length !== 1) return;
      e.preventDefault();
      keyClick();
      typed += e.key.toLowerCase();
      render();
      if (typed.length >= phrase.length) ctx.finish(typed === phrase);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  },
});

// ═══════════════ 9. Сортировка очереди
register({
  id: 'triage',
  verb: 'ВЫБЕРИ!',
  brief: 'кого брать первым',
  seconds: 9,
  fromNight: 2,
  win: { kpi: 3, trust: 3 },
  lose: { trust: -4, kpi: -1 },
  build(host, ctx) {
    const pool = [
      { t: 'юрлицо, касса не работает, открытие в 6:00', p: 3 },
      { t: 'ждёт 41 минуту, молчит', p: 2 },
      { t: 'спрашивает, что за музыка на линии ожидания', p: 0 },
      { t: 'ошибся номером, хотел такси', p: 0 },
      { t: 'досудебная претензия, срок ответа завтра', p: 3 },
      { t: 'интернета нет третий день, пожилой человек', p: 2 },
      { t: 'хочет узнать баланс', p: 1 },
      { t: 'жалуется, что оператор «не такой тёплый»', p: 1 },
    ];
    const four = ctx.rng.shuffle(pool).slice(0, 4);
    const best = four.reduce((a, b) => (b.p > a.p ? b : a));
    host.appendChild(el('div', 'mg-q', 'четыре в очереди'));
    const list = el('div', 'mg-mail');
    for (const x of four) {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<span>${esc(x.t)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(x.p === best.p);
      };
      list.appendChild(r);
    }
    host.appendChild(list);
  },
});

// ═══════════════ 10. Поймать частоту
register({
  id: 'tune',
  verb: 'ЛОВИ!',
  brief: 'сведи сигнал, пока не позеленеет',
  seconds: 10,
  fromNight: 2,
  win: { kpi: 3, trust: 2 },
  lose: { stress: 3 },
  build(host, ctx) {
    const target = ctx.rng.float(0.2, 0.8);
    const cv = document.createElement('canvas');
    cv.width = 300;
    cv.height = 90;
    cv.className = 'mg-canvas';
    const slider = el('input') as HTMLInputElement;
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1000';
    slider.value = String(ctx.rng.int(50, 950));
    slider.className = 'mg-slider';
    const q = el('div', 'mg-q', 'сигнал не пойман');
    host.append(q, cv, slider);
    const c = cv.getContext('2d')!;
    let raf = 0;
    let inZone = 0;
    let last = performance.now();
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const v = Number(slider.value) / 1000;
      const d = Math.abs(v - target);
      const ok = d < 0.045;
      inZone = ok ? inZone + dt : 0;
      q.textContent = ok ? `держи… ${(1.2 - inZone).toFixed(1)}` : 'сигнал не пойман';
      q.style.color = ok ? 'var(--mint)' : 'var(--ink-2)';
      c.fillStyle = '#05030a';
      c.fillRect(0, 0, 300, 90);
      c.strokeStyle = ok ? '#3ddc97' : '#ff2d78';
      c.lineWidth = 1.6;
      c.beginPath();
      const noise = clamp(d * 9, 0.04, 1);
      for (let x = 0; x < 300; x++) {
        const y =
          45 +
          Math.sin(x * 0.09 + now / 160) * 16 * (1 - noise) +
          (Math.random() - 0.5) * 42 * noise;
        x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
      if (inZone > 1.2) {
        ctx.finish(true);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  },
});

// ═══════════════ 11. Что изменилось в своде
const CLAUSE_PAIRS: [string, string][] = [
  ['Оператор обязан находиться на рабочем месте.', 'Оператор находится на рабочем месте.'],
  ['Юмор в переписке недопустим.', 'Юмор в переписке недопустим.'],
  ['Перерыв 15 минут фиксируется в системе.', 'Перерыв 15 минут фиксируется системой.'],
  ['На территории замечены животные.', 'На территории замечены волки.'],
  ['Ответ предоставляется в течение 40 секунд.', 'Ответ предоставляется в течение 30 секунд.'],
  ['Оператор не вправе завершить обращение первым.', 'Оператор не вправе завершить обращение.'],
];
register({
  id: 'diff',
  verb: 'СРАВНИ!',
  brief: 'что поменялось в редакции',
  seconds: 11,
  fromNight: 3,
  win: { kpi: 3, suspicion: -3 },
  lose: { stress: 3 },
  build(host, ctx) {
    const pairs = ctx.rng.shuffle(CLAUSE_PAIRS).slice(0, 4);
    const changedIdx = pairs.findIndex(([a, b]) => a !== b);
    const idx = changedIdx >= 0 ? changedIdx : 0;
    host.appendChild(el('div', 'mg-q', 'слева вчера · справа сегодня'));
    const t = el('div', 'mg-diff');
    pairs.forEach(([a, b], i) => {
      const r = el('button', 'mg-diffrow');
      r.innerHTML = `<span>${esc(a)}</span><span>${esc(b)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(i === idx);
      };
      t.appendChild(r);
    });
    host.appendChild(t);
  },
});

// ═══════════════ 12. Внутренний телефон
register({
  id: 'phone',
  verb: 'СОЕДИНИ!',
  brief: 'набери добавочный нужного отдела',
  seconds: 10,
  fromNight: 2,
  win: { kpi: 2, relTeam: 3 },
  lose: { relTeam: -3, stress: 2 },
  build(host, ctx) {
    const dirs: [string, string][] = [
      ['эксплуатация', '2101'],
      ['безопасность', '2117'],
      ['бухгалтерия', '2140'],
      ['отдел качества', '2155'],
      ['склад', '2163'],
    ];
    const target = ctx.rng.pick(dirs);
    host.appendChild(el('div', 'mg-q', `нужен отдел: ${esc(target[0])}`));
    const memo = el('div', 'mg-memo');
    memo.innerHTML = ctx.rng
      .shuffle(dirs)
      .map(([n, x]) => `<span>${esc(n)} — ${esc(x)}</span>`)
      .join('');
    const grid = el('div', 'mg-grid4');
    for (const [, x] of ctx.rng.shuffle(dirs)) {
      const b = btn(x, () => ctx.finish(x === target[1]), 'wide');
      grid.appendChild(b);
    }
    host.append(memo, grid);
    sfx.deskPhone();
  },
});

// ═══════════════ 13. Посчитать перерасчёт
register({
  id: 'math',
  verb: 'СОСЧИТАЙ!',
  brief: 'перерасчёт: плата ÷ 30 × дни',
  seconds: 13,
  fromNight: 2,
  win: { kpi: 4, trust: 4 },
  lose: { trust: -4, kpi: -2 },
  build(host, ctx) {
    const fee = ctx.rng.pick([600, 390, 850, 240, 1900]);
    const days = ctx.rng.int(3, 24);
    const right = Math.round(((fee / 30) * days + Number.EPSILON) * 100) / 100;
    const mk = (v: number): string => v.toFixed(2).replace('.', ',');
    const wrongs = new Set<number>();
    while (wrongs.size < 3) {
      const w = Math.round(((fee / 30) * (days + ctx.rng.int(-6, 6)) + ctx.rng.int(-40, 40)) * 100) / 100;
      if (Math.abs(w - right) > 0.5 && w > 0) wrongs.add(w);
    }
    host.appendChild(el('div', 'mg-q', `${fee} ₽ в месяц · без услуги ${days} сут.`));
    const grid = el('div', 'mg-grid4');
    for (const v of ctx.rng.shuffle([right, ...wrongs])) {
      grid.appendChild(btn(`${mk(v)} ₽`, () => ctx.finish(v === right), 'wide'));
    }
    host.appendChild(grid);
  },
});

// ═══════════════ 14. Дыхание
register({
  id: 'breathe',
  verb: 'ДЫШИ!',
  brief: 'жми в такт кругу · четыре раза',
  seconds: 14,
  win: { stress: -12 },
  lose: { stress: 2 },
  build(host, ctx) {
    let hits = 0;
    const q = el('div', 'mg-q', 'вдох… выдох… 0 / 4');
    const ring = el('div', 'mg-ring');
    host.append(q, ring);
    let raf = 0;
    const t0 = performance.now();
    const period = 1700;
    const loop = (): void => {
      const t = ((performance.now() - t0) % period) / period;
      const s = 0.55 + Math.sin(t * Math.PI * 2) * 0.35;
      ring.style.transform = `scale(${s.toFixed(3)})`;
      ring.style.borderColor = s > 0.84 ? 'var(--mint)' : 'var(--cyan)';
      raf = requestAnimationFrame(loop);
    };
    loop();
    const press = (): void => {
      const t = ((performance.now() - t0) % period) / period;
      const s = 0.55 + Math.sin(t * Math.PI * 2) * 0.35;
      if (s > 0.84) {
        hits++;
        sfx.heal();
        q.textContent = `вдох… выдох… ${hits} / 4`;
        if (hits >= 4) ctx.finish(true);
      } else {
        sfx.tap();
      }
    };
    const key = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        e.preventDefault();
        press();
      }
    };
    host.onclick = press;
    window.addEventListener('keydown', key);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
    };
  },
});

// ═══════════════ 15. Отсеки лишнее из жалобы
register({
  id: 'gist',
  verb: 'ВЫДЕЛИ!',
  brief: 'в чём суть обращения',
  seconds: 11,
  fromNight: 3,
  win: { kpi: 3, trust: 3 },
  lose: { trust: -3 },
  build(host, ctx) {
    const cases: [string, string[], number][] = [
      [
        'Здравствуйте я вам писал в среду потом в четверг потом ещё раз у меня кот болеет и интернет не работает с понедельника я заплатил',
        ['кот болеет', 'писал в среду', 'интернета нет с понедельника', 'заплатил'],
        2,
      ],
      [
        'Я не жалуюсь просто ваш мастер приходил в ботинках а ещё у меня скорость восемь мегабит вместо ста это вообще нормально',
        ['мастер в ботинках', 'скорость 8 вместо 100', 'не жалуется', 'приходил мастер'],
        1,
      ],
      [
        'ало это поддержка у меня катка идёт и лагает всё я в душе не знаю что это но вчера работало а сегодня пинг двести',
        ['идёт катка', 'пинг 200 со вчера', 'не знает что это', 'вчера работало'],
        1,
      ],
      [
        'Добрый вечер я звоню из машины подождите сейчас припаркуюсь так вот у меня списали дважды за один месяц',
        ['звонит из машины', 'паркуется', 'двойное списание за месяц', 'добрый вечер'],
        2,
      ],
    ];
    const [text, opts, right] = ctx.rng.pick(cases);
    host.appendChild(el('div', 'mg-quote', esc(text)));
    const list = el('div', 'mg-mail');
    opts.forEach((o, i) => {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<span>${esc(o)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(i === right);
      };
      list.appendChild(r);
    });
    host.appendChild(list);
  },
});

// ═══════════════ 16. Закрой окна
register({
  id: 'popups',
  verb: 'ЗАКРОЙ!',
  brief: 'все окна, пока не расплодились',
  seconds: 10,
  fromNight: 2,
  win: { stress: -4, kpi: 2 },
  lose: { stress: 6 },
  build(host, ctx) {
    const field = el('div', 'mg-field');
    host.appendChild(field);
    let alive = 0;
    let spawned = 0;
    const MAX = 9;
    const add = (): void => {
      if (spawned >= MAX) return;
      spawned++;
      alive++;
      const w = el('div', 'mg-pop');
      w.style.left = `${ctx.rng.int(2, 72)}%`;
      w.style.top = `${ctx.rng.int(2, 64)}%`;
      w.innerHTML = `<span>${ctx.rng.pick(['АКЦИЯ', 'ВНИМАНИЕ', 'ОШИБКА', 'БОНУС', '1 ДН.'])}</span><b>✕</b>`;
      (w.querySelector('b') as HTMLElement).onclick = (e) => {
        e.stopPropagation();
        sfx.windowClose();
        w.remove();
        alive--;
        if (alive <= 0 && spawned >= MAX) ctx.finish(true);
      };
      field.appendChild(w);
      if (alive > 6) ctx.finish(false);
    };
    for (let i = 0; i < 3; i++) add();
    const iv = window.setInterval(add, 850);
    return () => clearInterval(iv);
  },
});
