import { el, esc } from './dom';
import { bus, EV } from '../engine/bus';

export interface ToastPayload {
  text: string;
  icon?: string;
  kind?: string;
  ms?: number;
}

let host: HTMLElement | null = null;

export function installToasts(parent: HTMLElement): void {
  host = el('div', 'toasts');
  parent.appendChild(host);
  bus.on<ToastPayload>(EV.toast, (p) => show(p));
}

export function show(p: ToastPayload): void {
  if (!host) return;
  const n = el('div', `toast ${p.kind ?? ''}`);
  n.innerHTML = `<span class="ti">${esc(p.icon ?? 'ℹ️')}</span><span>${esc(p.text)}</span>`;
  host.appendChild(n);
  const ms = p.ms ?? 3400;
  setTimeout(() => {
    n.classList.add('out');
    setTimeout(() => n.remove(), 280);
  }, ms);
  while (host.children.length > 4) host.firstElementChild?.remove();
}
