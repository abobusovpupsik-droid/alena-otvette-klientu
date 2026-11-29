/**
 * Список чатов — по IMG_5749: папки с эмодзи, пилюля поиска, строки с
 * аватаром 54px, именем отправителя во второй строке, превью, пином,
 * бейджем непрочитанных, и плавающим таб-баром снизу.
 */
import { avatarHtml, clear, el, esc, ICON } from './dom';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';

export interface ChatRow {
  id: string;
  name: string;
  avatar: { initials: string; hue: number; emoji?: string };
  time: string;
  sender?: string;
  preview: string;
  previewIcon?: string;
  unread?: number;
  muted?: boolean;
  pinned?: boolean;
  online?: boolean;
  sent?: boolean;
  locked?: boolean;
  lockedReason?: string;
  onOpen?: () => void;
}

export class ChatList {
  root: HTMLElement;
  private rowsEl: HTMLElement;
  private tabbar: HTMLElement;

  constructor(
    private hooks: {
      onContacts?: () => void;
      onSettings?: () => void;
    } = {},
  ) {
    this.root = el('div', 'screen chatlist-screen');

    const head = el('div', 'cl-header');
    const edit = el('button', 'cl-edit', 'Изм.');
    edit.onclick = () => sfx.tap();
    const folders = el('div', 'cl-folders');
    folders.innerHTML =
      `<span class="fchip badge" data-n="${Math.max(1, store.s.shift)}">🌙</span>` +
      `<span class="fchip">🔓</span><span>Смена</span><span class="fchip">🦉</span>`;
    const plus = el('button', 'cl-round', '+');
    const compose = el('button', 'cl-compose', ICON.compose);
    compose.onclick = () => sfx.tap();
    head.append(edit, folders, plus, compose);

    const search = el('div', 'cl-search');
    search.innerHTML = `${ICON.search}<span>Поиск</span>`;

    this.rowsEl = el('div', 'cl-rows');

    this.tabbar = el('div', 'tabbar');
    this.root.append(head, search, this.rowsEl, this.tabbar);
    this.renderTabs('chats');
  }

  renderTabs(active: 'contacts' | 'chats' | 'settings', unread = 0): void {
    clear(this.tabbar);
    const mk = (id: typeof active, icon: string, label: string, badge?: number) => {
      const b = el('button', `tab${active === id ? ' active' : ''}`);
      b.innerHTML =
        `<span class="ic">${icon}</span><span>${esc(label)}</span>` +
        (badge ? `<span class="tb">${badge >= 1000 ? `${(badge / 1000).toFixed(1)}K` : badge}</span>` : '');
      b.onclick = () => {
        sfx.tap();
        if (id === 'contacts') this.hooks.onContacts?.();
        if (id === 'settings') this.hooks.onSettings?.();
      };
      return b;
    };
    this.tabbar.append(
      mk('contacts', '👤', 'Контакты'),
      mk('chats', '💬', 'Чаты', unread),
      mk('settings', '⚙️', 'Настройки'),
    );
  }

  render(rows: ChatRow[]): void {
    clear(this.rowsEl);
    const total = rows.reduce((a, r) => a + (r.unread ?? 0), 0);
    this.renderTabs('chats', total);
    const sorted = rows.slice().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    for (const r of sorted) {
      const row = el('button', `cl-row${r.locked ? ' locked' : ''}`);
      row.innerHTML =
        `<div class="cl-ava">${avatarHtml(r.avatar.initials, r.avatar.hue, r.avatar.emoji, 20)}${
          r.online ? '<span class="onl"></span>' : ''
        }</div>` +
        `<div class="cl-body">` +
        `<div class="cl-top"><span class="cl-name">${esc(r.name)}</span>` +
        `${r.muted ? `<span style="color:var(--text-3)">${ICON.mute}</span>` : ''}` +
        `<span class="cl-time">${r.sent ? `<span style="color:var(--accent)">${ICON.checks}</span>` : ''}${esc(r.time)}</span></div>` +
        (r.sender ? `<div class="cl-sender">${esc(r.sender)}</div>` : '') +
        `<div class="cl-prev">${r.previewIcon ? `<span>${r.previewIcon}</span>` : ''}` +
        `<span class="pt">${esc(r.locked ? (r.lockedReason ?? 'недоступно') : r.preview)}</span></div>` +
        `</div>` +
        `<div class="cl-badges">${r.unread ? `<span class="cl-unread${r.muted ? ' muted' : ''}">${r.unread}</span>` : ''}${
          r.pinned ? `<span class="cl-pin">${ICON.pin}</span>` : ''
        }</div>`;
      row.onclick = () => {
        sfx.tap();
        if (r.locked) return;
        r.onOpen?.();
      };
      this.rowsEl.appendChild(row);
    }
  }
}
