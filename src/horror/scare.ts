/**
 * Скример.
 *
 * Бюджет: не чаще одного раза в две смены, и только как следствие выбора.
 * Настройка reduceScares заменяет визг на «вдох», photosensitive убирает
 * вспышки. Лицо рисуется процедурно на canvas — никаких чужих ассетов.
 */
import { store } from '../engine/state';
import { sfx } from '../engine/audio';
import { el, sleep, vibrate } from '../ui/dom';

export function canScare(): boolean {
  return store.s.horrorBudget <= 0;
}

export function spendScare(): void {
  store.s.horrorBudget = 2; // «кулдаун» в сменах
}

export async function jumpscare(kind: 'swallow' | 'wolf' | 'face' = 'face', ms = 850): Promise<void> {
  const frame = (document.querySelector('.frame') as HTMLElement) ?? document.body;
  const ov = el('div', 'scare-overlay' + (store.settings.photosensitive ? '' : ' scare-flash'));
  const cv = document.createElement('canvas');
  const w = frame.clientWidth || window.innerWidth;
  const h = frame.clientHeight || window.innerHeight;
  cv.width = w;
  cv.height = h;
  ov.appendChild(cv);
  frame.appendChild(ov);
  sfx.scream();
  vibrate([60, 40, 120]);

  const c = cv.getContext('2d')!;
  const t0 = performance.now();
  const dur = store.settings.reduceScares ? ms * 0.55 : ms;
  let raf = 0;
  const draw = () => {
    const t = (performance.now() - t0) / dur;
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    const s = 0.5 + t * (store.settings.reduceScares ? 0.5 : 1.5);
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(s, s);
    if (kind === 'wolf') drawWolf(c, w, t);
    else if (kind === 'swallow') drawSwallow(c, w, t);
    else drawFace(c, w, t);
    c.restore();
    if (!store.settings.photosensitive) {
      // полосы помех
      c.fillStyle = 'rgba(255,255,255,.1)';
      for (let i = 0; i < 9; i++) {
        c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3);
      }
    }
    if (t < 1) raf = requestAnimationFrame(draw);
  };
  draw();
  await sleep(dur);
  cancelAnimationFrame(raf);
  ov.style.transition = 'opacity .22s';
  ov.style.opacity = '0';
  await sleep(240);
  ov.remove();
  store.add('stress', store.settings.reduceScares ? 4 : 8);
  store.add('weird', 4);
}

function drawFace(c: CanvasRenderingContext2D, w: number, t: number): void {
  const R = w * 0.33;
  c.fillStyle = '#d8d3c6';
  c.beginPath();
  c.ellipse(0, 0, R * 0.78, R, 0, 0, Math.PI * 2);
  c.fill();
  // глаза
  const open = 0.3 + t * 0.9;
  c.fillStyle = '#060606';
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.ellipse(sx * R * 0.33, -R * 0.18, R * 0.17, R * 0.21 * open, 0, 0, Math.PI * 2);
    c.fill();
  }
  // рот
  c.fillStyle = '#0a0a0a';
  c.beginPath();
  c.ellipse(0, R * 0.42, R * 0.26, R * 0.12 + R * 0.34 * t, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,.4)';
  c.lineWidth = 2;
  c.stroke();
}

function drawWolf(c: CanvasRenderingContext2D, w: number, t: number): void {
  const R = w * 0.34;
  c.fillStyle = '#121212';
  c.beginPath();
  c.moveTo(0, R * 0.9);
  c.lineTo(-R * 0.7, -R * 0.1);
  c.lineTo(-R * 0.55, -R * 0.85);
  c.lineTo(-R * 0.2, -R * 0.35);
  c.lineTo(R * 0.2, -R * 0.35);
  c.lineTo(R * 0.55, -R * 0.85);
  c.lineTo(R * 0.7, -R * 0.1);
  c.closePath();
  c.fill();
  c.fillStyle = `rgba(255,220,120,${0.7 + t * 0.3})`;
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.ellipse(sx * R * 0.28, -R * 0.1, R * 0.1, R * 0.055, sx * 0.3, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#fff';
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(i * R * 0.11, R * 0.34);
    c.lineTo(i * R * 0.11 + R * 0.045, R * 0.34);
    c.lineTo(i * R * 0.11 + R * 0.022, R * 0.34 + R * 0.16 * (0.6 + t * 0.6));
    c.closePath();
    c.fill();
  }
}

function drawSwallow(c: CanvasRenderingContext2D, w: number, t: number): void {
  const R = w * 0.3;
  c.fillStyle = '#1b2430';
  c.beginPath();
  c.moveTo(0, -R * 0.4);
  c.quadraticCurveTo(R * 1.1, -R * 0.9, R * 0.9, R * 0.2);
  c.quadraticCurveTo(R * 0.3, R * 0.1, 0, R * 0.8);
  c.quadraticCurveTo(-R * 0.3, R * 0.1, -R * 0.9, R * 0.2);
  c.quadraticCurveTo(-R * 1.1, -R * 0.9, 0, -R * 0.4);
  c.fill();
  c.fillStyle = `rgba(90,255,200,${0.6 + t * 0.4})`;
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.arc(sx * R * 0.17, -R * 0.18, R * 0.07 * (1 + t), 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(200,255,230,.85)';
  c.font = `bold ${Math.round(R * 0.16)}px ui-monospace, monospace`;
  c.textAlign = 'center';
  c.fillText('0.74', 0, R * 1.08);
}
