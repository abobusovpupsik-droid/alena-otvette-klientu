/**
 * «Печать» выбранной реплики.
 *
 * Когда игрок выбирает ответ, он не отправляется мгновенно — Алёна его
 * набирает. Каждый символ = удар по механической клавише, пробел и Enter
 * звучат иначе, иногда проскакивает опечатка с возвратом на Backspace.
 *
 * Скорость зависит от стресса: чем выше, тем рваннее ритм и больше опечаток.
 */
import { keyClick, keyEnter, keySpace, backspaceKey } from '../engine/audio';
import { store } from '../engine/state';
import { habits } from '../sim/habits';
import { el } from './dom';

const NEAR: Record<string, string> = {
  а: 'вп', б: 'юь', в: 'ас', г: 'нш', д: 'лж', е: 'ку', ж: 'дэ', з: 'хщ', и: 'мт',
  й: 'цф', к: 'ае', л: 'од', м: 'си', н: 'ге', о: 'рл', п: 'ар', р: 'оп', с: 'чм',
  т: 'иь', у: 'цк', ф: 'йы', х: 'зъ', ц: 'йу', ч: 'яс', ш: 'гщ', щ: 'шз', ъ: 'хэ',
  ы: 'фв', ь: 'тб', э: 'жъ', ю: 'б.', я: 'чф',
};

export interface TypeOpts {
  /** куда печатать */
  host: HTMLElement;
  text: string;
  /** базовая задержка на символ, мс */
  cps?: number;
  onDone?: () => void;
  signal?: { cancelled: boolean };
}

export async function typeOut(o: TypeOpts): Promise<void> {
  const stress = store.get('stress') / 100;
  const base = (o.cps ?? (store.settings.fastText ? 7 : 26 - stress * 6)) * habits.typeSpeed();
  const typoChance = store.settings.fastText ? 0 : 0.016 + stress * 0.05;

  o.host.innerHTML = '';
  const span = el('span');
  const caret = el('span', 'caret');
  o.host.append(span, caret);

  let shown = '';
  const push = (ch: string) => {
    shown += ch;
    span.textContent = shown;
    o.host.scrollTop = o.host.scrollHeight;
  };
  const pop = () => {
    shown = shown.slice(0, -1);
    span.textContent = shown;
  };

  for (let i = 0; i < o.text.length; i++) {
    if (o.signal?.cancelled) break;
    const ch = o.text[i];

    // случайная опечатка с исправлением — делает набор живым
    if (ch !== ' ' && Math.random() < typoChance) {
      const low = ch.toLowerCase();
      const alt = NEAR[low];
      if (alt) {
        const wrong = alt[Math.floor(Math.random() * alt.length)];
        keyClick();
        push(ch === low ? wrong : wrong.toUpperCase());
        await wait(base * 1.4);
        backspaceKey();
        pop();
        await wait(base * 1.1);
      }
    }

    if (ch === ' ') keySpace();
    else if (ch !== '\n') keyClick();
    push(ch);

    // ритм: пауза после знаков препинания, микро-запинки
    let d = base * (0.72 + Math.random() * 0.62);
    if ('.,!?…'.includes(ch)) d += 110 + Math.random() * 140;
    if (ch === '\n') d += 90;
    if (Math.random() < 0.03) d += 160 + stress * 260; // задумалась
    await wait(d);
  }

  if (!o.signal?.cancelled) {
    await wait(140);
    keyEnter();
  }
  caret.remove();
  o.onDone?.();
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, Math.max(0, ms)));
}
