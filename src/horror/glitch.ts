/**
 * Порча интерфейса (приём DDLC/Petscop).
 *
 * Правило: тишина дороже визга. Основной инструмент — не скример, а
 * неправильное поведение знакомого UI. Всё уважает настройки доступности.
 */
import { store } from '../engine/state';
import { sfx } from '../engine/audio';
import { el } from '../ui/dom';

export type GlitchLevel = 'light' | 'strong' | 'text' | 'scanlines';

export function glitch(level: GlitchLevel, target?: HTMLElement): void {
  if (store.settings.photosensitive && level === 'strong') level = 'light';
  const node = target ?? document.querySelector<HTMLElement>('.room') ?? document.body;
  const cls = `glitch-${level}`;
  node.classList.add(cls);
  sfx.glitch();
  const dur = level === 'strong' ? 1900 : level === 'light' ? 700 : 2600;
  window.setTimeout(() => node.classList.remove(cls), dur);
}

export function scanlinesOn(on: boolean): void {
  const frame = document.querySelector<HTMLElement>('.room');
  if (!frame) return;
  frame.classList.toggle('scanlines', on && !store.settings.photosensitive);
}

/** Уровень «порчи» по шкале странности — подключается к <body>. */
export function syncWeirdClass(): void {
  const w = store.get('weird');
  document.body.classList.toggle('w1', w >= 20 && w < 45);
  document.body.classList.toggle('w2', w >= 45 && w < 70);
  document.body.classList.toggle('w3', w >= 70);
  scanlinesOn(w >= 55);
  // на этом уровне в Своде проступают пункты про недостоверные показания —
  // игра не подсказывает примету, но даёт место, где её можно прочитать
  if (w >= 50) store.flag('weird50');
}

/** Фейковая системная «ошибка» поверх чата. */
export function fakeError(text: string, ms = 2600): void {
  const n = el('div');
  n.style.cssText = `position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:150;
    background:#1a1a1a;border:1px solid #444;border-radius:10px;padding:14px 18px;max-width:84%;
    font-family:var(--font-mono);font-size:12.5px;line-height:1.5;color:#e8e8e8;
    box-shadow:0 14px 48px rgba(0,0,0,.7);white-space:pre-wrap`;
  n.textContent = text;
  (document.querySelector('.room') ?? document.body).appendChild(n);
  sfx.glitch();
  window.setTimeout(() => n.remove(), ms);
}

/** «Веб-камера»: шум на canvas, как в FNAF-мониторе. */
export function webcam(label = 'CAM 4 · ОПЕРАТОРСКИЙ ЗАЛ', seconds = 7, reveal?: string): void {
  const frame = document.querySelector('.room') ?? document.body;
  const panel = el('div', 'webcam');
  const cv = document.createElement('canvas');
  cv.width = 296;
  cv.height = 220;
  const lab = el('div', 'wl');
  lab.innerHTML = `<span>${label}</span><span class="rec">● REC</span>`;
  panel.append(cv, lab);
  frame.appendChild(panel);
  const c = cv.getContext('2d')!;
  const t0 = performance.now();
  let raf = 0;
  const tick = () => {
    const t = (performance.now() - t0) / 1000;
    const img = c.createImageData(cv.width, cv.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 14 + Math.random() * (store.settings.photosensitive ? 26 : 52);
      img.data[i] = v * 0.7;
      img.data[i + 1] = v;
      img.data[i + 2] = v * 0.7;
      img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // силуэты рабочих мест
    c.strokeStyle = 'rgba(140,220,140,.35)';
    c.lineWidth = 1;
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 4; col++) {
        c.strokeRect(22 + col * 68, 40 + r * 58, 46, 30);
      }
    }
    if (reveal && t > seconds * 0.55) {
      c.fillStyle = 'rgba(190,255,190,.9)';
      c.font = 'bold 13px ui-monospace, monospace';
      c.textAlign = 'center';
      c.fillText(reveal, cv.width / 2, cv.height - 26);
    }
    if (t < seconds) raf = requestAnimationFrame(tick);
    else {
      cancelAnimationFrame(raf);
      panel.style.transition = 'opacity .5s';
      panel.style.opacity = '0';
      setTimeout(() => panel.remove(), 600);
    }
  };
  tick();
  sfx.dread(seconds);
}
