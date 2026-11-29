/**
 * Второй банк микроигр. Те же правила: один глагол, простой ввод,
 * 6–15 секунд, громкая граница. Эти сложнее на пару шагов и открываются
 * ближе к середине недели.
 */
import { el, esc, clamp } from '../ui/dom';
import { sfx, keyClick } from '../engine/audio';
import { register, btn } from './core';

// ═══════════════ 17. Собрать номер договора на слух
register({
  id: 'dictate',
  verb: 'ЗАПИШИ!',
  brief: 'номер договора, который диктуют',
  seconds: 13,
  fromNight: 2,
  win: { kpi: 3, trust: 3 },
  lose: { trust: -3, stress: 2 },
  build(host, ctx) {
    const num = Array.from({ length: 6 }, () => ctx.rng.int(0, 9)).join('');
    const say = el('div', 'mg-dict');
    host.appendChild(el('div', 'mg-q', 'абонент диктует'));
    host.appendChild(say);
    let i = 0;
    const show = (): void => {
      if (i >= num.length) {
        say.textContent = '—';
        return;
      }
      say.textContent = num[i];
      sfx.tap();
      i++;
      window.setTimeout(show, 620);
    };
    show();
    const grid = el('div', 'mg-grid4');
    const wrongs = new Set<string>();
    while (wrongs.size < 3) {
      const arr = num.split('');
      const a = ctx.rng.int(0, 5);
      arr[a] = String((Number(arr[a]) + ctx.rng.int(1, 9)) % 10);
      const w = arr.join('');
      if (w !== num) wrongs.add(w);
    }
    window.setTimeout(() => {
      for (const v of ctx.rng.shuffle([num, ...wrongs])) {
        grid.appendChild(btn(v, () => ctx.finish(v === num), 'wide'));
      }
      host.appendChild(grid);
    }, 620 * 6 + 200);
  },
});

// ═══════════════ 18. Разобрать завал в очереди
register({
  id: 'sort',
  verb: 'РАЗГРЕБИ!',
  brief: 'жми по обращениям, у которых кончается терпение',
  seconds: 12,
  fromNight: 3,
  win: { kpi: 4, stress: -3 },
  lose: { kpi: -3, stress: 4 },
  build(host, ctx) {
    const field = el('div', 'mg-queue');
    host.append(el('div', 'mg-q', 'красные уходят через секунду'), field);
    let ok = 0;
    let bad = 0;
    const rows: HTMLElement[] = [];
    for (let i = 0; i < 6; i++) {
      const r = el('div', 'mg-qrow');
      r.innerHTML = `<span>#${8800 + ctx.rng.int(1, 99)}</span><i></i>`;
      field.appendChild(r);
      rows.push(r);
    }
    const state = rows.map(() => ({ hot: false, t: ctx.rng.float(0.8, 4.2) }));
    let raf = 0;
    let last = performance.now();
    rows.forEach((r, i) => {
      r.onclick = () => {
        if (state[i].hot) {
          ok++;
          sfx.heal();
          state[i].hot = false;
          state[i].t = ctx.rng.float(1.4, 3.4);
          r.classList.remove('hot');
          r.classList.add('done');
          window.setTimeout(() => r.classList.remove('done'), 220);
          if (ok >= 5) ctx.finish(true);
        } else {
          bad++;
          sfx.tap();
          if (bad >= 3) ctx.finish(false);
        }
      };
    });
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      state.forEach((st, i) => {
        st.t -= dt;
        if (st.t <= 0) {
          if (st.hot) {
            ctx.finish(false);
            return;
          }
          st.hot = true;
          st.t = 1.15;
          rows[i].classList.add('hot');
        }
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  },
});

// ═══════════════ 19. Вспомнить, кто это
register({
  id: 'recall',
  verb: 'ВСПОМНИ!',
  brief: 'с чем этот абонент обращался в прошлый раз',
  seconds: 11,
  fromNight: 3,
  win: { trust: 5, kpi: 2 },
  lose: { trust: -4 },
  build(host, ctx) {
    const people: [string, string][] = [
      ['Валерий Петрович', 'интернет «ползал», канал был перегружен'],
      ['Нина Степановна', 'искала внука Серёженьку'],
      ['кирюха_2008', 'списали 149 ₽ за подписку'],
      ['Глеб (пекарня)', 'терминал сидел в гостевой сети'],
      ['Марина Л.', 'требовала перерасчёт за месяц'],
      ['Жанна Ф.', 'просила перезагрузить роутер из поезда'],
      ['Аркадий С.', 'связь падает ровно в 03:47'],
    ];
    const four = ctx.rng.shuffle(people).slice(0, 4);
    const target = ctx.rng.pick(four);
    host.appendChild(el('div', 'mg-q', `снова на линии: ${esc(target[0])}`));
    const list = el('div', 'mg-mail');
    for (const [, what] of ctx.rng.shuffle(four)) {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<span>${esc(what)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(what === target[1]);
      };
      list.appendChild(r);
    }
    host.appendChild(list);
  },
});

// ═══════════════ 20. Удержать равновесие
register({
  id: 'balance',
  verb: 'ДЕРЖИ!',
  brief: 'стрелками · не дай показателям уехать в край',
  seconds: 12,
  fromNight: 2,
  win: { kpi: 3, trust: 3, stress: -2 },
  lose: { stress: 4 },
  build(host, ctx) {
    const bar = el('div', 'mg-balance');
    bar.innerHTML = '<i class="zone"></i><i class="mark"></i>';
    host.append(el('div', 'mg-q', 'KPI ← → доверие'), bar);
    const mark = bar.querySelector('.mark') as HTMLElement;
    let p = 0.5;
    let v = ctx.rng.float(-0.12, 0.12);
    let raf = 0;
    let last = performance.now();
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent): void => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) {
        e.preventDefault();
        keys.add(k);
      }
    };
    const ku = (e: KeyboardEvent): void => {
      keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    const loop = (): void => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      v += (ctx.rng.next() - 0.5) * dt * 1.5;
      if (keys.has('arrowleft') || keys.has('a')) v -= dt * 0.55;
      if (keys.has('arrowright') || keys.has('d')) v += dt * 0.55;
      v *= 0.985;
      p = clamp(p + v * dt, -0.05, 1.05);
      mark.style.left = `${p * 100}%`;
      mark.style.background = p > 0.3 && p < 0.7 ? 'var(--mint)' : 'var(--blood)';
      if (p <= 0 || p >= 1) {
        ctx.finish(false);
        return;
      }
      if (ctx.timeLeft() <= 0.02) {
        ctx.finish(true);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  },
});

// ═══════════════ 21. Прочитать неразборчивое
register({
  id: 'decode',
  verb: 'ПОЙМИ!',
  brief: 'что абонент имел в виду',
  seconds: 11,
  win: { trust: 5, kpi: 2 },
  lose: { trust: -4 },
  build(host, ctx) {
    const cases: [string, string[], number][] = [
      ['у меня ничего не рабоатет интрнет пропол совсем', ['интернет пропал', 'не работает принтер', 'пропал звук', 'не включается'], 0],
      ['пишит ашипка шесот питсят один', ['ошибка 651', 'ошибка 691', 'код LOS', 'ошибка 601'], 0],
      ['висит кружочик и ничиго', ['страница не грузится', 'нет звука', 'сломан монитор', 'не включается роутер'], 0],
      ['я нажал на красную и всё пропало', ['сбросил настройки кнопкой', 'выключил питание', 'удалил файл', 'отключил кабель'], 0],
      ['скорасть как в двухтыщепятом', ['скорость очень низкая', 'скорость нормальная', 'нет подключения', 'высокий пинг'], 0],
      ['у миня мигает синим и пищит', ['индикатор сигнализирует о сбое', 'работает нормально', 'заряжается', 'обновляется'], 0],
    ];
    const [raw, opts, right] = ctx.rng.pick(cases);
    host.appendChild(el('div', 'mg-quote', esc(raw)));
    const list = el('div', 'mg-mail');
    for (const o of ctx.rng.shuffle(opts)) {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<span>${esc(o)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(o === opts[right]);
      };
      list.appendChild(r);
    }
    host.appendChild(list);
  },
});

// ═══════════════ 22. Не нажать
register({
  id: 'dontpress',
  verb: 'НЕ ЖМИ!',
  brief: 'жми только зелёное · красное не трогай',
  seconds: 11,
  fromNight: 3,
  win: { kpi: 3, suspicion: -3 },
  lose: { suspicion: 6, stress: 3 },
  build(host, ctx) {
    const field = el('div', 'mg-field');
    host.append(el('div', 'mg-q', 'подтверди только безопасное'), field);
    let got = 0;
    const labels = ['ОК', 'ДАЛЕЕ', 'СОГЛАСЕН', 'ЗАКРЫТЬ', 'ПРИНЯТЬ', 'ОТМЕНА'];
    const spawn = (): void => {
      const good = ctx.rng.chance(0.55);
      const b = el('button', `mg-flash ${good ? 'g' : 'r'}`);
      b.textContent = ctx.rng.pick(labels);
      b.style.left = `${ctx.rng.int(3, 68)}%`;
      b.style.top = `${ctx.rng.int(5, 68)}%`;
      b.onclick = () => {
        if (good) {
          got++;
          sfx.heal();
          b.remove();
          if (got >= 5) ctx.finish(true);
        } else {
          sfx.hit();
          ctx.finish(false);
        }
      };
      field.appendChild(b);
      window.setTimeout(() => b.remove(), 1450);
    };
    const iv = window.setInterval(spawn, 480);
    spawn();
    return () => clearInterval(iv);
  },
});

// ═══════════════ 23. Найти пункт в Своде
register({
  id: 'clause',
  verb: 'СОШЛИСЬ!',
  brief: 'на пункт, который к этому относится',
  seconds: 12,
  fromNight: 2,
  win: { kpi: 4, suspicion: -3 },
  lose: { suspicion: 4, kpi: -2 },
  build(host, ctx) {
    const pairs: [string, string][] = [
      ['абонент просит назвать состав смены', '13.1 — рабочее место не покидать'],
      ['перерасчёт за 12 суток без услуги', '31.2 — плата ÷ 30 × дни'],
      ['абонент отказывается назвать договор', '4.3 — отказ не основание для отказа'],
      ['пришло письмо с просьбой назвать код', '4.2 — не запрашивать лишние данные'],
      ['звонок на служебном входе', '37.1 — оставаться на рабочем месте'],
      ['обращение висит 11 минут без ответа', '10.3 — закрывается автоматически'],
      ['абонент шутит и ждёт ответной шутки', '8.2 — лёгкий юмор допускается'],
    ];
    const four = ctx.rng.shuffle(pairs).slice(0, 4);
    const target = ctx.rng.pick(four);
    host.appendChild(el('div', 'mg-q', esc(target[0])));
    const list = el('div', 'mg-mail');
    for (const [, cl] of ctx.rng.shuffle(four)) {
      const r = el('button', 'mg-mailrow');
      r.innerHTML = `<span>${esc(cl)}</span>`;
      r.onclick = () => {
        sfx.click();
        ctx.finish(cl === target[1]);
      };
      list.appendChild(r);
    }
    host.appendChild(list);
  },
});

// ═══════════════ 24. Успеть до шести
register({
  id: 'sprint',
  verb: 'ДОЖМИ!',
  brief: 'щёлкай по курсору, пока бежит',
  seconds: 10,
  fromNight: 4,
  win: { kpi: 4, money: 150 },
  lose: { stress: 4 },
  build(host, ctx) {
    let hits = 0;
    const need = 8;
    const q = el('div', 'mg-q', `0 / ${need}`);
    const track = el('div', 'mg-track');
    const cur = el('i', 'mg-cursor');
    track.appendChild(cur);
    host.append(q, track);
    let pos = ctx.rng.float(0.1, 0.9);
    let dir = ctx.rng.chance(0.5) ? 1 : -1;
    let speed = 0.85;
    let raf = 0;
    let last = performance.now();
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      pos += dir * dt * speed;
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
    const hit = (e: PointerEvent): void => {
      const r = track.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if (Math.abs(x - pos) < 0.075) {
        hits++;
        speed += 0.16;
        sfx.heal();
        q.textContent = `${hits} / ${need}`;
        if (hits >= need) ctx.finish(true);
      } else {
        sfx.tap();
      }
    };
    track.addEventListener('pointerdown', hit);
    return () => {
      cancelAnimationFrame(raf);
      track.removeEventListener('pointerdown', hit);
    };
  },
});

// ═══════════════ 25. Не уснуть
register({
  id: 'awake',
  verb: 'НЕ СПИ!',
  brief: 'держи глаза открытыми · пробел, когда темнеет',
  seconds: 13,
  fromNight: 4,
  win: { stress: -6, kpi: 2 },
  lose: { stress: 6, kpi: -2 },
  build(host, ctx) {
    const lid = el('div', 'mg-lid');
    const q = el('div', 'mg-q', 'пробел');
    host.append(q, lid);
    let close = 0;
    let saves = 0;
    let raf = 0;
    let last = performance.now();
    const loop = (): void => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      close += dt * (0.3 + saves * 0.07);
      lid.style.setProperty('--c', String(clamp(close, 0, 1)));
      if (close >= 1) {
        ctx.finish(false);
        return;
      }
      if (ctx.timeLeft() <= 0.02) {
        ctx.finish(true);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    const press = (): void => {
      if (close < 0.12) return;
      close = 0;
      saves++;
      q.textContent = `держишься · ${saves}`;
      keyClick();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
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
