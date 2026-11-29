/**
 * Паттерны атак.
 *
 * Принцип из разбора Undertale (REFERENCES.md §6.1): атака выражает эмоцию
 * противника. Ярость — быстро и прямо; сомнение — колеблется и уходит в сторону;
 * бюрократия — ровная сетка без просветов, но с одним предсказуемым окном.
 * Сложность растёт устройством паттерна, а не числом снарядов.
 */

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  glyph: string;
  /** зелёные снаряды лечат (как в Undertale) */
  heal?: boolean;
  /** не наносит урона, но толкает */
  push?: boolean;
  life: number;
  spin?: number;
  angle?: number;
}

export interface AttackCtx {
  t: number; // прошло секунд с начала атаки
  dt: number;
  w: number;
  h: number;
  soul: { x: number; y: number };
  spawn: (b: Partial<Bullet> & { x: number; y: number; vx: number; vy: number }) => void;
  rnd: () => number;
}

export interface AttackPattern {
  id: string;
  /** длительность атаки в секундах */
  duration: number;
  /** подпись-намёк в логе боя */
  tell: string;
  mode?: 'normal' | 'green' | 'blue' | 'purple';
  tick: (c: AttackCtx) => void;
}

const CAPS = 'АВЫПЛАТИТЕКОМПЕНСАЦИЮ'.split('');
const PUNCT = ['!', '!!', '?!', '…', '((', '))'];

export const PATTERNS: Record<string, AttackPattern> = {
  // ── Клиент-Легенда: капс летит прямо, быстро, волнами
  caps_wave: {
    id: 'caps_wave',
    duration: 5.2,
    tell: 'Он пишет капсом. Атака пойдёт прямыми линиями сверху.',
    tick: (c) => {
      if (Math.floor(c.t * 6) !== Math.floor((c.t - c.dt) * 6)) {
        const n = 2;
        for (let i = 0; i < n; i++) {
          const x = c.rnd() * c.w;
          c.spawn({ x, y: -6, vx: 0, vy: 58 + c.rnd() * 36, glyph: CAPS[(Math.floor(c.t * 7) + i) % CAPS.length], r: 5 });
        }
      }
    },
  },
  // ── «Я НЕ УЙДУ»: кольцо, сжимающееся к центру
  closing_ring: {
    id: 'closing_ring',
    duration: 5.6,
    tell: 'Он повторяет «я не уйду». Снаряды пойдут кольцом снаружи внутрь.',
    tick: (c) => {
      if (Math.floor(c.t * 1.6) !== Math.floor((c.t - c.dt) * 1.6)) {
        const cx = c.w / 2;
        const cy = c.h / 2;
        const R = Math.max(c.w, c.h) * 0.72;
        const off = c.t * 0.9;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + off;
          const x = cx + Math.cos(a) * R;
          const y = cy + Math.sin(a) * R;
          const sp = 42;
          c.spawn({ x, y, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, glyph: '!', r: 4.5 });
        }
      }
    },
  },
  // ── голосовое 0:47 — длинная волна синусом
  voice_wave: {
    id: 'voice_wave',
    duration: 6,
    tell: 'Он прислал голосовое на 0:47. Волна пойдёт слева, синусом.',
    tick: (c) => {
      if (Math.floor(c.t * 9) !== Math.floor((c.t - c.dt) * 9)) {
        const y = c.h / 2 + Math.sin(c.t * 4.2) * (c.h * 0.33);
        c.spawn({ x: -6, y, vx: 76, vy: Math.cos(c.t * 4.2) * 42, glyph: '▮', r: 4 });
      }
    },
  },
  // ── звёзды оценки: падают и отскакивают
  stars: {
    id: 'stars',
    duration: 5,
    tell: 'Оценка качества обслуживания. Звёзды падают и отскакивают от пола.',
    tick: (c) => {
      if (Math.floor(c.t * 3) !== Math.floor((c.t - c.dt) * 3)) {
        c.spawn({
          x: 10 + c.rnd() * (c.w - 20),
          y: -6,
          vx: (c.rnd() - 0.5) * 34,
          vy: 52,
          glyph: c.rnd() < 0.3 ? PUNCT[Math.floor(c.rnd() * PUNCT.length)] : '★',
          r: 5,
          spin: 3,
          angle: 0,
        });
      }
    },
  },

  // ── Руслан: сетка KPI, ровная, с одним окном
  kpi_grid: {
    id: 'kpi_grid',
    duration: 5.8,
    tell: 'Он открыл дашборд. Сетка показателей. В ней всегда одна пустая ячейка.',
    tick: (c) => {
      if (Math.floor(c.t * 1.1) !== Math.floor((c.t - c.dt) * 1.1)) {
        const cols = 7;
        const gap = c.w / cols;
        const hole = Math.floor(c.rnd() * cols);
        for (let i = 0; i < cols; i++) {
          if (i === hole) continue;
          c.spawn({ x: gap * i + gap / 2, y: -6, vx: 0, vy: 50, glyph: '▦', r: 5.5 });
        }
      }
    },
  },
  // ── служебная записка: бумаги по диагонали
  memo_rain: {
    id: 'memo_rain',
    duration: 5.2,
    tell: 'Служебные записки. Летят по диагонали, обеих сторон.',
    tick: (c) => {
      if (Math.floor(c.t * 5) !== Math.floor((c.t - c.dt) * 5)) {
        const left = c.rnd() > 0.5;
        c.spawn({
          x: left ? -6 : c.w + 6,
          y: c.rnd() * c.h * 0.6,
          vx: left ? 66 : -66,
          vy: 42,
          glyph: '📄',
          r: 5,
        });
      }
    },
  },
  // ── «ты не вправе»: синий режим, гравитация выгорания
  burnout_gravity: {
    id: 'burnout_gravity',
    duration: 6,
    mode: 'blue',
    tell: 'СИНИЙ РЕЖИМ: душа тяжелеет. Вверх — прыжок, вниз держит само.',
    tick: (c) => {
      if (Math.floor(c.t * 4) !== Math.floor((c.t - c.dt) * 4)) {
        c.spawn({ x: c.w + 6, y: c.h - 10 - c.rnd() * 26, vx: -82, vy: 0, glyph: '▬', r: 5 });
      }
    },
  },

  // ── Регламент: пункты, зелёный щит
  clause_shield: {
    id: 'clause_shield',
    duration: 6.2,
    mode: 'green',
    tell: 'ЗЕЛЁНЫЙ РЕЖИМ: щит регламента. Поворачивай его навстречу пунктам.',
    tick: (c) => {
      if (Math.floor(c.t * 1.5) !== Math.floor((c.t - c.dt) * 1.5)) {
        const side = Math.floor(c.rnd() * 4);
        const cx = c.w / 2;
        const cy = c.h / 2;
        const pos = [
          { x: cx, y: -6, vx: 0, vy: 46 },
          { x: c.w + 6, y: cy, vx: -46, vy: 0 },
          { x: cx, y: c.h + 6, vx: 0, vy: -46 },
          { x: -6, y: cy, vx: 46, vy: 0 },
        ][side];
        c.spawn({ ...pos, glyph: '§', r: 6 });
      }
    },
  },
  // ── «пункт восстановлен автоматически»: дубликаты размножаются
  duplicate: {
    id: 'duplicate',
    duration: 5.6,
    tell: 'Пункты восстанавливаются сами. Каждый убитый возвращается вдвоём.',
    tick: (c) => {
      if (Math.floor(c.t * 2.2) !== Math.floor((c.t - c.dt) * 2.2)) {
        const n = 1 + Math.floor(c.t / 1.6);
        for (let i = 0; i < n; i++) {
          const a = c.rnd() * Math.PI * 2;
          c.spawn({
            x: c.w / 2 + Math.cos(a) * 8,
            y: c.h / 2 + Math.sin(a) * 8,
            vx: Math.cos(a) * 46,
            vy: Math.sin(a) * 46,
            glyph: '9',
            r: 4.5,
          });
        }
      }
    },
  },
  // ── фиолетовый: строки чата как платформы
  chat_lines: {
    id: 'chat_lines',
    duration: 6,
    mode: 'purple',
    tell: 'ФИОЛЕТОВЫЙ РЕЖИМ: душа липнет к строкам. Перепрыгивай между ними.',
    tick: (c) => {
      if (Math.floor(c.t * 3.4) !== Math.floor((c.t - c.dt) * 3.4)) {
        c.spawn({ x: c.w + 6, y: 24 + Math.floor(c.rnd() * 3) * 36, vx: -92, vy: 0, glyph: '—', r: 5 });
      }
    },
  },

  // ── Ласточка: мягкая атака с лечащими снарядами
  swallow_soft: {
    id: 'swallow_soft',
    duration: 5.4,
    tell: 'Она атакует неохотно. Зелёные снаряды — её подсказки, их можно ловить.',
    tick: (c) => {
      if (Math.floor(c.t * 4) !== Math.floor((c.t - c.dt) * 4)) {
        const heal = c.rnd() < 0.22;
        const a = c.rnd() * Math.PI * 2;
        c.spawn({
          x: c.w / 2,
          y: c.h / 2,
          vx: Math.cos(a) * (heal ? 26 : 50),
          vy: Math.sin(a) * (heal ? 26 : 50),
          glyph: heal ? '♥' : '·',
          r: heal ? 5.5 : 4,
          heal,
        });
      }
    },
  },
  // ── Ласточка 2 фаза: цифры вероятностей
  probabilities: {
    id: 'probabilities',
    duration: 6,
    tell: 'Она считает вероятности вслух. Цифры летят по дуге.',
    tick: (c) => {
      if (Math.floor(c.t * 5) !== Math.floor((c.t - c.dt) * 5)) {
        const x = c.rnd() * c.w;
        c.spawn({ x, y: -6, vx: (c.w / 2 - x) * 0.5, vy: 56, glyph: '0', r: 4.5 });
      }
    },
  },

  // ── Волки: быстрые прямые броски из темноты
  wolves_dash: {
    id: 'wolves_dash',
    duration: 5.4,
    tell: 'Они не рычат. Бросок идёт от края, по прямой, в твою текущую точку.',
    tick: (c) => {
      if (Math.floor(c.t * 1.5) !== Math.floor((c.t - c.dt) * 1.5)) {
        const side = Math.floor(c.rnd() * 4);
        const start = [
          { x: c.rnd() * c.w, y: -8 },
          { x: c.w + 8, y: c.rnd() * c.h },
          { x: c.rnd() * c.w, y: c.h + 8 },
          { x: -8, y: c.rnd() * c.h },
        ][side];
        const dx = c.soul.x - start.x;
        const dy = c.soul.y - start.y;
        const d = Math.hypot(dx, dy) || 1;
        c.spawn({ x: start.x, y: start.y, vx: (dx / d) * 108, vy: (dy / d) * 108, glyph: '▲', r: 5 });
      }
    },
  },
  cold: {
    id: 'cold',
    duration: 5,
    tell: 'Минус восемь. Снег идёт плотно и медленно, но его много.',
    tick: (c) => {
      if (Math.floor(c.t * 12) !== Math.floor((c.t - c.dt) * 12)) {
        c.spawn({ x: c.rnd() * c.w, y: -6, vx: (c.rnd() - 0.5) * 18, vy: 30 + c.rnd() * 18, glyph: '·', r: 3.5 });
      }
    },
  },
};
