/**
 * Микроигры.
 *
 * Устройство по разбору WarioWare: крошечное поле, один глагол, простой ввод,
 * 6–15 секунд, и — главное — **громкая граница**. Между микроиграми должно
 * происходить больше шума, чем внутри них: заставка с глаголом, полоса времени,
 * резкий итог. Это то, что позволяет мозгу «выпрыгнуть» из одной задачи
 * и «впрыгнуть» в другую, не теряя понимания.
 *
 * Зачем они здесь: диалоги — это голова, а руки у оператора ночью всё время
 * заняты чем-то ещё. Микроигры и есть эти руки. Они же дают всплывающим окнам
 * смысл: окно — не декорация, а способ доставки задачи.
 */
import { el, clear, esc } from '../ui/dom';
import { sfx } from '../engine/audio';
import { Rng } from '../engine/rng';
import { store } from '../engine/state';
import { habits } from '../sim/habits';
import { career } from '../sim/career';

export interface MiniCtx {
  rng: Rng;
  /** сколько секунд осталось (0..1) — можно подсматривать для сложности */
  timeLeft: () => number;
  /** досрочно завершить с результатом */
  finish: (ok: boolean) => void;
}

export interface MiniGame {
  id: string;
  /** глагол на заставке — одно слово с восклицательным знаком */
  verb: string;
  /** одна строка пояснения, читается за полсекунды */
  brief: string;
  seconds: number;
  /** минимальная ночь, с которой встречается */
  fromNight?: number;
  /** награда при победе */
  win?: Partial<Record<string, number>>;
  /** штраф при провале */
  lose?: Partial<Record<string, number>>;
  build(host: HTMLElement, ctx: MiniCtx): void | (() => void);
}

const REG: MiniGame[] = [];
export function register(g: MiniGame): void {
  REG.push(g);
}
export function allGames(): MiniGame[] {
  return REG;
}
export function pickGame(rng: Rng, night: number): MiniGame {
  const pool = REG.filter((g) => (g.fromNight ?? 1) <= night);
  return rng.pick(pool.length ? pool : REG);
}
export function gameById(id: string): MiniGame | undefined {
  return REG.find((g) => g.id === id);
}

/** Серия успехов подряд — маленький накопитель азарта. */
let streak = 0;
export function getStreak(): number {
  return streak;
}
export function resetStreak(): void {
  streak = 0;
}

export interface MiniResult {
  ok: boolean;
  id: string;
  streak: number;
}

/**
 * Запускает микроигру в контейнере. Возвращает результат.
 * Контейнер должен быть не меньше 260×150.
 */
export function playMini(host: HTMLElement, game: MiniGame): Promise<MiniResult> {
  return new Promise((resolve) => {
    const diff = store.s.difficulty;
    const seconds =
      game.seconds * (diff === 'cozy' ? 1.45 : diff === 'hardcore' ? 0.82 : 1) + habits.miniBonus();
    const rng = store.s.rng.fork(Math.floor(Math.random() * 1e6));

    clear(host);
    host.classList.add('mini');

    // ── громкая заставка
    const card = el('div', 'mini-card');
    card.innerHTML =
      `<div class="mv" data-t="${esc(game.verb)}">${esc(game.verb)}</div>` +
      `<div class="mb">${esc(game.brief)}</div>`;
    host.appendChild(card);
    sfx.stinger();

    let settled = false;
    let raf = 0;
    let cleanup: (() => void) | void;
    let t0 = 0;

    const stage = el('div', 'mini-stage');
    const bar = el('div', 'mini-bar');
    bar.innerHTML = '<i></i>';

    const end = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(raf);
      try {
        cleanup?.();
      } catch {
        /* игнорируем */
      }
      streak = ok ? streak + 1 : 0;
      career.noteMini(game.id, ok);
      if (streak >= 10) career.mark('ch.mini10');
      if (ok) sfx.resolved();
      else sfx.bad();

      const res = el('div', `mini-res ${ok ? 'ok' : 'no'}`);
      res.innerHTML =
        `<div class="mr">${ok ? 'ГОТОВО' : 'МИМО'}</div>` +
        (ok && streak > 1 ? `<div class="ms">серия ×${streak}</div>` : '');
      host.appendChild(res);
      window.setTimeout(() => resolve({ ok, id: game.id, streak }), 680);
    };

    const ctx: MiniCtx = {
      rng,
      timeLeft: () => Math.max(0, 1 - (performance.now() - t0) / (seconds * 1000)),
      finish: end,
    };

    window.setTimeout(() => {
      if (settled) return;
      card.classList.add('out');
      host.appendChild(stage);
      host.appendChild(bar);
      t0 = performance.now();
      cleanup = game.build(stage, ctx);
      const fill = bar.firstElementChild as HTMLElement;
      const tick = (): void => {
        if (settled) return;
        const p = ctx.timeLeft();
        fill.style.width = `${(p * 100).toFixed(1)}%`;
        fill.style.background = p > 0.5 ? 'var(--mint)' : p > 0.22 ? 'var(--amber)' : 'var(--blood)';
        if (p <= 0) {
          end(false);
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    }, 950);
  });
}

// ─────────────────────────── вспомогательное для самих игр

export function btn(label: string, onClick: () => void, cls = ''): HTMLElement {
  const b = el('button', `mg-btn ${cls}`, esc(label));
  b.onclick = (e) => {
    e.stopPropagation();
    sfx.click();
    onClick();
  };
  return b;
}

export function shuffle<T>(rng: Rng, a: T[]): T[] {
  return rng.shuffle(a);
}

/** Применить итог микроигры к состоянию. */
export function applyMiniResult(g: MiniGame, ok: boolean, st = streak): void {
  const d = ok ? (g.win ?? { kpi: 2, stress: -1 }) : (g.lose ?? { stress: 3, kpi: -1 });
  for (const [k, v] of Object.entries(d)) store.add(k as never, v as number);
  if (ok && st >= 3) {
    store.add('money', 120);
    store.add('stress', -2);
  }
}
