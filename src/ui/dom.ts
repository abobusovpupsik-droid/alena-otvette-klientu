/** Мини-хелперы DOM. Никакого фреймворка — полный контроль над разметкой. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  html?: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

export function clear(n: HTMLElement): void {
  while (n.firstChild) n.removeChild(n.firstChild);
}

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** **жирный**, _курсив_, `моно`, ~зачёркнуто~ */
export function rich(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(—])_(.+?)_(?=$|[\s.,!?)—])/g, '$1<i>$2</i>')
    .replace(
      /`(.+?)`/g,
      '<code style="font-family:var(--f-mono);font-size:.92em;background:rgba(255,255,255,.1);padding:0 3px">$1</code>',
    )
    .replace(/~(.+?)~/g, '<s>$1</s>')
    .replace(/\n/g, '<br>');
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function vibrate(ms: number | number[]): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

/** Время смены: 23:00 + N минут. */
export function shiftClock(min: number): string {
  const total = (23 * 60 + min) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Цвет собеседника — стабильный хеш в неоновую палитру. */
const PEER_COLORS = [
  '#ff2d78',
  '#19e3ff',
  '#c9ff2e',
  '#ffb02e',
  '#9d5cff',
  '#3ddc97',
  '#ff6b6b',
  '#4ecdc4',
];
export function peerColor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 33 + key.charCodeAt(i)) >>> 0;
  return PEER_COLORS[h % PEER_COLORS.length];
}

export function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().split(/[\s_-]+/).filter(Boolean);
  if (!parts.length) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Процедурная плёночная зернистость — одна текстура на всю игру. */
export function installGrain(): void {
  const S = 180;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 90;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.random() < 0.55 ? 22 : 0;
  }
  c.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--grain-url', `url("${cv.toDataURL()}")`);
}

/** Простой «скриншот» для вложений — без внешних ассетов. */
export function fakeImage(seed: string, w = 300, h = 170, label?: string): string {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const shapes = Array.from({ length: 6 }, () => {
    const hh = Math.floor(r() * 360);
    return `<rect x="${(r() * w).toFixed(0)}" y="${(r() * h).toFixed(0)}" width="${(
      30 + r() * 120
    ).toFixed(0)}" height="${(10 + r() * 50).toFixed(0)}" fill="hsl(${hh},70%,${
      30 + r() * 30
    }%)" opacity="${(0.2 + r() * 0.35).toFixed(2)}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#120a1e"/>${shapes}
  ${label ? `<text x="${w / 2}" y="${h / 2 + 5}" font-family="monospace" font-size="15" fill="#e8e2f0" text-anchor="middle">${esc(label)}</text>` : ''}
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
