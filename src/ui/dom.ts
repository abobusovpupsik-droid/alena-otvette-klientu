/** Мини-хелперы DOM + иконки + обои. Никакого фреймворка: полный контроль над разметкой. */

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

/** Поддержка простой разметки в текстах: **жирный**, _курсив_, `код`, ~зачёркнуто~ */
export function rich(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])_(.+?)_(?=$|[\s.,!?)])/g, '$1<i>$2</i>')
    .replace(/`(.+?)`/g, '<code style="font-family:var(--font-mono);font-size:0.92em;background:rgba(255,255,255,.09);padding:1px 4px;border-radius:4px">$1</code>')
    .replace(/~(.+?)~/g, '<s>$1</s>')
    .replace(/\n/g, '<br>');
}

export const ICON = {
  chevronLeft:
    '<svg viewBox="0 0 12 20" fill="none"><path d="M10.5 1.5L2 10l8.5 8.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check:
    '<svg width="15" height="11" viewBox="0 0 15 11" fill="none"><path d="M1 5.6L4.9 9.5 13.4 1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  checks:
    '<svg width="19" height="11" viewBox="0 0 19 11" fill="none"><path d="M1 5.6L4.6 9.2 12.3 1.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.2 8.1L9.1 10 17 1.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  clock:
    '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.6"/><path d="M10 5.5V10l3 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  attach:
    '<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><path d="M15.5 6.2l-7 7a2.4 2.4 0 003.4 3.4l7.3-7.3a4.3 4.3 0 00-6.1-6.1L5 10.4a6.2 6.2 0 008.8 8.8l6.3-6.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  mic:
    '<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><rect x="8" y="2" width="6" height="11" rx="3" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 10a6.5 6.5 0 0013 0M11 16.5V20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  slash:
    '<svg width="19" height="19" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.5"/><path d="M12.2 6L7.8 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  menu:
    '<svg width="17" height="13" viewBox="0 0 17 13" fill="none"><path d="M1 1.5h15M1 6.5h15M1 11.5h15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pinList:
    '<svg width="21" height="21" viewBox="0 0 22 22" fill="none"><path d="M3 5h12M3 10h9M3 15h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M17.5 8v6l2.2-1.4z" fill="currentColor"/></svg>',
  pin:
    '<svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor"><path d="M9.3.9a1 1 0 011.7.7l-.1 2.6 1.9 1.9a1 1 0 01-.5 1.7l-3 .7-1.1 3.9a.6.6 0 01-1 .2L5 9.9 1.8 13a.6.6 0 01-.8-.8L4.1 9 1.4 6.3a.6.6 0 01.2-1l3.9-1.1.7-3a1 1 0 011.7-.5z"/></svg>',
  mute:
    '<svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M8 2.5L4.8 5.3H2.5v5.4h2.3L8 13.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M11 6l3.2 4M14.2 6L11 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  search:
    '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><circle cx="8.6" cy="8.6" r="6.2" stroke="currentColor" stroke-width="1.8"/><path d="M13.3 13.3L18 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  compose:
    '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M13.6 2.6l3.8 3.8L7 16.8l-4.6.8.8-4.6z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  play:
    '<svg width="14" height="16" viewBox="0 0 14 16" fill="currentColor"><path d="M1 1.4a.7.7 0 011.07-.6l10.6 6.6a.7.7 0 010 1.2L2.07 15.2A.7.7 0 011 14.6z"/></svg>',
  file:
    '<svg width="19" height="19" viewBox="0 0 20 20" fill="none"><path d="M11.5 2v5h5" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 7v10a1 1 0 01-1 1h-11a1 1 0 01-1-1V3a1 1 0 011-1h7z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  forward:
    '<svg width="19" height="19" viewBox="0 0 20 20" fill="none"><path d="M11 3l6 5.5-6 5.5V11C6.5 11 4 12.6 3 16c0-5.5 2.5-8 8-8z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  down:
    '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M10 3.5v12M4.5 10.5L10 16l5.5-5.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  eye:
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M1 8s2.6-4.4 7-4.4S15 8 15 8s-2.6 4.4-7 4.4S1 8 1 8z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="1.9" stroke="currentColor" stroke-width="1.4"/></svg>',
  bolt: '⚡',
};

const PEER_COLORS = [
  'var(--peer-0)',
  'var(--peer-1)',
  'var(--peer-2)',
  'var(--peer-3)',
  'var(--peer-4)',
  'var(--peer-5)',
  'var(--peer-6)',
];

export function peerColor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return PEER_COLORS[h % PEER_COLORS.length];
}

export function avatarHtml(initials: string, hue: number, emoji?: string, size = 16): string {
  const content = emoji ?? initials.slice(0, 2).toUpperCase();
  return `<div class="ava ava-${hue % 7}" style="font-size:${size}px">${esc(content)}</div>`;
}

/** Время в формате чата */
export function hhmm(min: number): string {
  // смена начинается в 23:00
  const total = (23 * 60 + min) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Дудл-обои. Нарисованы заново по мотивам скриншота (фрукты/звери/листья
 * тонкой линией). SVG → data-url → CSS-переменная.
 */
export function installWallpaper(): void {
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--wallpaper-ink').trim() || '#0c2a07';
  const ink2 = getComputedStyle(document.documentElement).getPropertyValue('--wallpaper-ink2').trim() || '#16360d';
  const g = (d: string, s = ink, w = 1.6) =>
    `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="310" height="310" viewBox="0 0 310 310">
  <g opacity="0.95">
    <!-- лист -->
    ${g('M20 36c14-18 36-20 46-8 10 12-2 32-20 36-14 3-28-10-26-28z', ink)}
    ${g('M24 56c10-12 24-18 40-20', ink2, 1.2)}
    <!-- сова -->
    ${g('M104 26c0-10 8-16 18-16s18 6 18 16v20c0 12-8 20-18 20s-18-8-18-20z', ink)}
    <circle cx="115" cy="30" r="5" fill="none" stroke="${ink2}" stroke-width="1.4"/>
    <circle cx="131" cy="30" r="5" fill="none" stroke="${ink2}" stroke-width="1.4"/>
    ${g('M119 40l4 5 4-5', ink2, 1.3)}
    <!-- клубника -->
    ${g('M206 24c10-4 22 2 22 14s-10 22-20 26c-10-4-20-14-20-26s8-18 18-14z', ink)}
    ${g('M198 20h20M208 14v8', ink2, 1.2)}
    <!-- жираф -->
    ${g('M268 18c6 0 8 6 8 12l-2 26c0 6 6 8 10 12l4 14', ink)}
    ${g('M266 14l2-6M274 14l3-6', ink2, 1.2)}
    <!-- пингвин -->
    ${g('M44 120c0-14 8-24 18-24s18 10 18 24-6 30-18 30-18-16-18-30z', ink)}
    ${g('M54 118c0-8 4-12 8-12s8 4 8 12-4 20-8 20-8-12-8-20z', ink2, 1.2)}
    ${g('M46 148l-8 8M78 148l8 8', ink2, 1.3)}
    <!-- лимон -->
    ${g('M136 118c16-8 36 2 36 18s-18 26-34 20c-10-4-14-14-12-22 1-6 4-12 10-16z', ink)}
    ${g('M142 128l22 18M164 128l-22 18', ink2, 1.1)}
    <!-- рыба -->
    ${g('M214 132c16-10 38-6 46 8-8 14-30 18-46 8-6-4-6-12 0-16z', ink)}
    ${g('M260 128l10-8v28l-10-8', ink)}
    <circle cx="226" cy="138" r="2.4" fill="${ink2}"/>
    <!-- цветок -->
    ${g('M64 214c-8-8-4-20 6-20s14 12 6 20c8-8 20-4 20 6s-12 14-20 6c8 8 4 20-6 20s-14-12-6-20c-8 8-20 4-20-6s12-14 20-6z', ink)}
    <!-- банан -->
    ${g('M142 206c18 2 30 16 30 30-14 6-32-2-38-16-2-6 2-14 8-14z', ink)}
    <!-- краб/паук -->
    ${g('M228 212c10 0 16 6 16 14s-6 14-16 14-16-6-16-14 6-14 16-14z', ink)}
    ${g('M212 214l-10-8M244 214l10-8M212 234l-10 8M244 234l10 8', ink2, 1.3)}
    <!-- бабочка -->
    ${g('M40 286c-10-12-2-26 10-22 6 2 8 8 8 14 0-6 2-12 8-14 12-4 20 10 10 22-6 8-14 10-18 10s-12-2-18-10z', ink)}
    <!-- гриб -->
    ${g('M140 276c0-12 10-20 22-20s22 8 22 20z', ink)}
    ${g('M152 276v18c0 6 4 10 10 10s10-4 10-10v-18', ink2, 1.3)}
    <!-- улитка -->
    ${g('M232 296c-12 0-20-8-20-18s8-16 16-16 14 6 14 12-4 10-9 10-8-3-8-7', ink)}
    ${g('M212 296h30', ink2, 1.3)}
    <!-- мелкие точки -->
    <circle cx="96" cy="176" r="2" fill="${ink2}"/>
    <circle cx="290" cy="176" r="2" fill="${ink2}"/>
    <circle cx="178" cy="68" r="2" fill="${ink2}"/>
    <circle cx="20" cy="178" r="2" fill="${ink2}"/>
    <circle cx="112" cy="252" r="2" fill="${ink2}"/>
  </g>
</svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  document.documentElement.style.setProperty('--doodle-url', url);
}

/** Маленькая «фотография» — генерируем градиентный canvas, чтобы не тянуть ассеты. */
export function fakePhoto(seed: string, w = 300, h = 170, label?: string): string {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const h1 = Math.floor(r() * 360);
  const h2 = (h1 + 40 + Math.floor(r() * 120)) % 360;
  const shapes = Array.from({ length: 7 }, () => {
    const cx = r() * w;
    const cy = r() * h;
    const rad = 16 + r() * 70;
    const hh = Math.floor(r() * 360);
    return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${rad.toFixed(0)}" fill="hsl(${hh},55%,${
      30 + r() * 35
    }%)" opacity="${(0.18 + r() * 0.3).toFixed(2)}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="hsl(${h1},50%,28%)"/><stop offset="1" stop-color="hsl(${h2},55%,18%)"/>
  </linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>${shapes}
  ${label ? `<text x="${w / 2}" y="${h / 2 + 6}" font-family="sans-serif" font-size="17" font-weight="700" fill="rgba(255,255,255,.88)" text-anchor="middle">${esc(label)}</text>` : ''}
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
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
