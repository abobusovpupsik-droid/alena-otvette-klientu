import { avatarHtml, clear, el, esc, ICON } from './dom';
import { sfx } from '../engine/audio';

export interface HeaderState {
  title: string;
  subtitle: string;
  subtitleKind?: 'online' | 'typing' | 'plain';
  avatar: { initials: string; hue: number; emoji?: string };
  unreadTotal: number;
  muted?: boolean;
  verified?: boolean;
  prefixEmoji?: string;
  onBack?: () => void;
  onAvatar?: () => void;
}

export class Header {
  root: HTMLElement;
  private st: HeaderState;

  constructor(st: HeaderState) {
    this.st = st;
    this.root = el('div', 'tg-header');
    this.render();
  }

  update(patch: Partial<HeaderState>): void {
    Object.assign(this.st, patch);
    this.render();
  }

  private render(): void {
    const s = this.st;
    clear(this.root);

    const back = el('button', 'hdr-back');
    back.innerHTML = `${ICON.chevronLeft}<span>${s.unreadTotal > 0 ? fmtCount(s.unreadTotal) : ''}</span>`;
    back.onclick = () => {
      sfx.tap();
      s.onBack?.();
    };
    this.root.appendChild(back);

    const title = el('div', 'hdr-title');
    const t1 = el('div', 't1');
    t1.innerHTML =
      (s.prefixEmoji ? `<span style="flex:0 0 auto">${esc(s.prefixEmoji)}</span>` : '') +
      `<span>${esc(s.title)}</span>` +
      (s.verified
        ? `<svg width="15" height="15" viewBox="0 0 16 16" style="flex:0 0 auto"><circle cx="8" cy="8" r="8" fill="var(--accent)"/><path d="M4.4 8.2L6.9 10.7 11.8 5.6" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        : '') +
      (s.muted ? `<span style="flex:0 0 auto;color:var(--text-2)">${ICON.mute}</span>` : '');
    const t2 = el('div', `t2 ${s.subtitleKind ?? 'plain'}`, esc(s.subtitle));
    title.appendChild(t1);
    title.appendChild(t2);
    this.root.appendChild(title);

    const ava = el('button', 'hdr-ava');
    ava.innerHTML = avatarHtml(s.avatar.initials, s.avatar.hue, s.avatar.emoji, 16);
    ava.onclick = () => {
      sfx.tap();
      s.onAvatar?.();
    };
    this.root.appendChild(ava);
  }
}

export interface PinnedState {
  index: number;
  total: number;
  title: string;
  text: string;
  thumbEmoji?: string;
  onClick?: () => void;
}

export class PinnedBar {
  root: HTMLElement;
  constructor() {
    this.root = el('div', 'pinned-bar hidden');
  }
  show(p: PinnedState): void {
    this.root.classList.remove('hidden');
    clear(this.root);
    const ticks = el('div', 'pinned-ticks');
    for (let i = 0; i < Math.min(p.total, 5); i++) {
      const t = el('i');
      if (i === p.index) t.classList.add('on');
      ticks.appendChild(t);
    }
    const thumb = el('div', 'pinned-thumb');
    thumb.innerHTML = `<div style="width:100%;height:100%;display:grid;place-items:center;font-size:19px;background:#000">${esc(
      p.thumbEmoji ?? '📌',
    )}</div>`;
    const body = el('div', 'pinned-body');
    body.innerHTML = `<div class="p1">${esc(p.title)}</div><div class="p2">${esc(p.text)}</div>`;
    const icon = el('div', 'pinned-icon', ICON.pinList);
    this.root.append(ticks, thumb, body, icon);
    this.root.onclick = () => {
      sfx.tap();
      p.onClick?.();
    };
  }
  hide(): void {
    this.root.classList.add('hidden');
  }
}

function fmtCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace('.0', '')}K` : String(n);
}
