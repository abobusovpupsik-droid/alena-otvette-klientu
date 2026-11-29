/**
 * Рендер чата в стиле Telegram.
 *
 * Геометрия и поведение — по разбору скриншотов пользователя (REFERENCES.md §8):
 * серии сообщений, «ближний» радиус, хвост только у последнего, время и галочки
 * внутри пузыря, реакции под пузырём, цитаты, форварды, inline-клавиатура.
 */
import { avatarHtml, clear, el, esc, fakePhoto, hhmm, ICON, peerColor, rich } from './dom';
import { bus, EV } from '../engine/bus';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';
import type { MessageKind } from '../narrative/types';

export interface Peer {
  id: string;
  name: string;
  initials: string;
  hue: number;
  emoji?: string;
  badge?: string;
  isSelf?: boolean;
  isBot?: boolean;
}

export interface Msg {
  id: string;
  peer: string;
  out: boolean;
  kind: MessageKind;
  text?: string;
  time: number; // minutes since 23:00
  sticker?: string;
  voiceSeconds?: number;
  file?: { name: string; size: string };
  photo?: string;
  photoLabel?: string;
  replyTo?: string;
  forwardFrom?: string;
  reactions?: { emoji: string; count: number; mine?: boolean }[];
  edited?: boolean;
  deleted?: boolean;
  read?: boolean;
  views?: number;
  buttons?: { label: string; icon?: string; external?: boolean; onClick?: () => void }[];
  glitch?: string;
  showForwardBtn?: boolean;
  /** сервисная строка по центру */
  service?: boolean;
  dateDivider?: string;
  unreadDivider?: boolean;
  channel?: boolean;
}

export class ChatView {
  root: HTMLElement;
  scroll: HTMLElement;
  private msgs: Msg[] = [];
  private peers = new Map<string, Peer>();
  private typingEl: HTMLElement | null = null;
  private jumpBtn: HTMLElement;
  private atBottom = true;
  private unseen = 0;

  constructor() {
    this.root = el('div', 'msg-wrap');
    this.root.style.cssText = 'flex:1 1 auto;min-height:0;position:relative;display:flex;flex-direction:column';
    this.scroll = el('div', 'msg-scroll');
    this.scroll.appendChild(el('div', 'msg-spacer'));
    this.root.appendChild(this.scroll);

    this.jumpBtn = el('button', 'jump-btn hidden', ICON.down);
    this.jumpBtn.onclick = () => this.scrollToBottom(true);
    this.root.appendChild(this.jumpBtn);

    this.scroll.addEventListener('scroll', () => {
      const d = this.scroll.scrollHeight - this.scroll.scrollTop - this.scroll.clientHeight;
      this.atBottom = d < 70;
      if (this.atBottom) {
        this.unseen = 0;
        this.jumpBtn.classList.add('hidden');
      }
    });
  }

  setPeers(list: Peer[]): void {
    for (const p of list) this.peers.set(p.id, p);
  }

  peer(id: string): Peer {
    return (
      this.peers.get(id) ?? {
        id,
        name: id,
        initials: id.slice(0, 2),
        hue: 0,
      }
    );
  }

  reset(): void {
    this.msgs = [];
    clear(this.scroll);
    this.scroll.appendChild(el('div', 'msg-spacer'));
    this.hideTyping();
    this.unseen = 0;
    this.jumpBtn.classList.add('hidden');
  }

  all(): Msg[] {
    return this.msgs;
  }

  find(id: string): Msg | undefined {
    return this.msgs.find((m) => m.id === id);
  }

  add(m: Msg, opts: { silent?: boolean } = {}): HTMLElement {
    this.msgs.push(m);
    const node = this.renderMsg(m);
    this.scroll.appendChild(node);
    this.regroupTail();
    if (!opts.silent) {
      if (m.out) sfx.outgoing();
      else if (!m.service && !m.dateDivider && !m.unreadDivider) sfx.incoming();
    }
    if (this.atBottom) this.scrollToBottom();
    else if (!m.out) {
      this.unseen++;
      this.jumpBtn.classList.remove('hidden');
      this.jumpBtn.innerHTML = ICON.down + `<span class="cnt">${this.unseen}</span>`;
    }
    bus.emit(EV.messageAdded, m);
    return node;
  }

  /** Пересобрать классы first/mid/last/only у последних сообщений серии. */
  private regroupTail(): void {
    const nodes = Array.from(this.scroll.querySelectorAll<HTMLElement>('.row'));
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const id = n.dataset.id!;
      const m = this.msgs.find((x) => x.id === id);
      if (!m) continue;
      const prev = this.prevBubble(m);
      const next = this.nextBubble(m);
      const samePrev = !!prev && prev.peer === m.peer && prev.out === m.out && m.time - prev.time < 6;
      const sameNext = !!next && next.peer === m.peer && next.out === m.out && next.time - m.time < 6;
      n.classList.remove('first', 'mid', 'last', 'only');
      n.classList.add(samePrev && sameNext ? 'mid' : samePrev ? 'last' : sameNext ? 'first' : 'only');
      // аватар — только у последнего в серии, имя — только у первого
      const ava = n.querySelector<HTMLElement>('.row-ava');
      if (ava) ava.classList.toggle('spacer', sameNext);
      const nameEl = n.querySelector<HTMLElement>('.bub-name');
      if (nameEl) {
        nameEl.style.display = samePrev ? 'none' : '';
        nameEl.closest('.bub')?.classList.toggle('named', !samePrev);
      }
    }
  }

  private prevBubble(m: Msg): Msg | undefined {
    const i = this.msgs.indexOf(m);
    for (let k = i - 1; k >= 0; k--) {
      const x = this.msgs[k];
      if (!x.service && !x.dateDivider && !x.unreadDivider) return x;
      return undefined;
    }
    return undefined;
  }

  private nextBubble(m: Msg): Msg | undefined {
    const i = this.msgs.indexOf(m);
    for (let k = i + 1; k < this.msgs.length; k++) {
      const x = this.msgs[k];
      if (!x.service && !x.dateDivider && !x.unreadDivider) return x;
      return undefined;
    }
    return undefined;
  }

  // ───────────────────────────────────────── рендер

  private renderMsg(m: Msg): HTMLElement {
    if (m.dateDivider) {
      const d = el('div', 'date-div', esc(m.dateDivider));
      d.dataset.id = m.id;
      return d;
    }
    if (m.unreadDivider) {
      const d = el('div', 'unread-div', 'Непрочитанные сообщения');
      d.dataset.id = m.id;
      return d;
    }
    if (m.service) {
      const d = el('div', 'svc', rich(m.text ?? ''));
      d.dataset.id = m.id;
      return d;
    }

    const p = this.peer(m.peer);
    const wrapCol = el('div');
    wrapCol.style.cssText = 'display:flex;flex-direction:column;width:100%';

    const row = el('div', `row ${m.out ? 'out' : 'in'}${m.channel ? ' channel' : ''}`);
    row.dataset.id = m.id;
    if (m.glitch) row.classList.add(m.glitch);

    // аватар слева (только входящие, не канал)
    if (!m.out) {
      const a = el('div', 'row-ava');
      a.innerHTML = avatarHtml(p.initials, p.hue, p.emoji, m.channel ? 17 : 14);
      row.appendChild(a);
    }

    if (m.kind === 'sticker') {
      const s = el('div', 'sticker', m.sticker ?? '🙂');
      const sm = el('div', 'sticker-meta', hhmm(m.time));
      row.appendChild(s);
      row.appendChild(sm);
      wrapCol.appendChild(row);
      return wrapCol;
    }

    const bub = el('div', `bub${m.kind === 'photo' ? ' photo' : ''}`);

    // имя отправителя + бейдж (входящие групповые)
    if (!m.out && !p.isSelf && m.kind !== 'service') {
      const nm = el('div', 'bub-name');
      nm.style.color = peerColor(p.id);
      nm.innerHTML = `<span class="nm">${esc(p.name)}</span>`;
      if (p.badge) {
        nm.innerHTML += `<span class="badge">${esc(p.badge)} ${ICON.bolt}</span>`;
      }
      bub.appendChild(nm);
    }

    if (m.forwardFrom) {
      const f = el('div', 'fwd', `Переслано от <b>${esc(m.forwardFrom)}</b>`);
      bub.appendChild(f);
    }

    if (m.replyTo) {
      const src = this.find(m.replyTo);
      const sp = src ? this.peer(src.peer) : undefined;
      const q = el('div', 'quote');
      q.style.color = sp ? peerColor(sp.id) : 'var(--accent)';
      const prev = src ? previewOf(src) : 'сообщение';
      q.innerHTML =
        `<div class="bar"></div>` +
        (src && (src.kind === 'photo' || src.kind === 'sticker')
          ? `<div class="qthumb">${
              src.kind === 'sticker'
                ? `<div style="font-size:22px;text-align:center;line-height:30px">${esc(src.sticker ?? '')}</div>`
                : `<img src="${src.photo ?? fakePhoto(src.id)}" style="width:100%;height:100%;object-fit:cover">`
            }</div>`
          : '') +
        `<div class="qbody"><div class="qname">${esc(sp?.name ?? 'Сообщение')}</div>` +
        `<div class="qtext">${esc(prev)}</div></div>`;
      q.onclick = () => this.highlight(m.replyTo!);
      bub.appendChild(q);
    }

    if (m.deleted) {
      const d = el('span', 'deleted-msg', 'Сообщение удалено');
      bub.appendChild(d);
    } else {
      switch (m.kind) {
        case 'voice': {
          const v = el('div', 'voice');
          const bars = Array.from({ length: 28 }, (_, i) => {
            const h = 5 + ((Math.sin(i * 1.7) + 1) / 2) * 17;
            return `<i style="height:${h.toFixed(0)}px"></i>`;
          }).join('');
          v.innerHTML =
            `<div class="voice-play">${ICON.play}</div>` +
            `<div style="flex:1 1 auto;min-width:0"><div class="voice-wave">${bars}</div>` +
            `<div class="voice-dur">${fmtDur(m.voiceSeconds ?? 7)}<span class="voice-dot"></span></div></div>`;
          const wave = v.querySelector('.voice-wave') as HTMLElement;
          v.querySelector('.voice-play')!.addEventListener('click', () => {
            sfx.tap();
            const bs = Array.from(wave.children) as HTMLElement[];
            bs.forEach((b, i) =>
              setTimeout(() => b.classList.add('played'), (i * ((m.voiceSeconds ?? 7) * 1000)) / bs.length / 6),
            );
          });
          bub.appendChild(v);
          break;
        }
        case 'file': {
          const f = el('div', 'file');
          f.innerHTML =
            `<div class="file-ico">${ICON.file}</div>` +
            `<div style="min-width:0"><div class="file-name">${esc(m.file?.name ?? 'файл')}</div>` +
            `<div class="file-size">${esc(m.file?.size ?? '—')}</div></div>`;
          bub.appendChild(f);
          break;
        }
        case 'photo': {
          const ph = el('div', 'ph');
          ph.innerHTML =
            `<img src="${m.photo ?? fakePhoto(m.id, 300, 170, m.photoLabel)}" style="display:block;width:100%">` +
            `<div class="ph-time">${hhmm(m.time)}</div>`;
          bub.appendChild(ph);
          if (m.text) {
            const c = el('div', 'cap');
            c.innerHTML = rich(m.text);
            bub.appendChild(c);
          }
          break;
        }
        default: {
          const t = el('span');
          t.innerHTML = rich(m.text ?? '');
          bub.appendChild(t);
        }
      }
    }

    // мета
    if (m.kind !== 'photo' || m.text) {
      const meta = el('span', 'meta');
      let h = '';
      if (m.edited) h += `<span class="edited">изменено</span>`;
      if (m.views !== undefined) h += `<span class="views">${ICON.eye}${fmtViews(m.views)}</span>`;
      h += `<span>${hhmm(m.time)}</span>`;
      if (m.out) h += `<span class="checks">${m.read ? ICON.checks : ICON.check}</span>`;
      meta.innerHTML = h;
      bub.appendChild(meta);
    }

    // реакции
    if (m.reactions?.length) {
      const rs = el('div', 'reactions');
      for (const r of m.reactions) {
        const b = el('button', `reaction${r.mine ? ' mine' : ''} new`, `${r.emoji} ${r.count}`);
        b.onclick = () => {
          sfx.reaction();
          r.mine = !r.mine;
          r.count += r.mine ? 1 : -1;
          b.className = `reaction${r.mine ? ' mine' : ''} new`;
          b.textContent = `${r.emoji} ${r.count}`;
        };
        rs.appendChild(b);
      }
      bub.appendChild(rs);
    }

    row.appendChild(bub);

    if (m.showForwardBtn) {
      const fb = el('button', 'fwd-btn', ICON.forward);
      fb.onclick = () => bus.emit(EV.toast, { text: 'Переслать некуда. Это рабочий аккаунт.', icon: '🤷' });
      row.appendChild(fb);
    }

    wrapCol.appendChild(row);

    // inline-клавиатура бота
    if (m.buttons?.length) {
      const kb = el('div', 'inline-kb');
      if (!m.out) kb.style.marginLeft = '40px';
      for (const b of m.buttons) {
        const btn = el('button', 'ikb-btn');
        btn.innerHTML =
          (b.icon ? `<span>${b.icon}</span>` : '') +
          `<span>${esc(b.label)}</span>` +
          (b.external ? `<span class="ext">↗</span>` : '');
        btn.onclick = () => {
          sfx.tap();
          b.onClick?.();
        };
        kb.appendChild(btn);
      }
      const holder = el('div');
      holder.style.cssText = `display:flex;${m.out ? 'justify-content:flex-end' : ''}`;
      holder.appendChild(kb);
      wrapCol.appendChild(holder);
    }

    return wrapCol;
  }

  highlight(id: string): void {
    const n = this.scroll.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"]`);
    if (!n) return;
    n.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const b = n.querySelector<HTMLElement>('.bub');
    if (!b) return;
    b.animate(
      [
        { boxShadow: '0 0 0 0 rgba(255,255,255,0)' },
        { boxShadow: '0 0 0 4px rgba(255,255,255,.26)' },
        { boxShadow: '0 0 0 0 rgba(255,255,255,0)' },
      ],
      { duration: 900, easing: 'ease-out' },
    );
  }

  /** Пометить все исходящие прочитанными (✓✓) */
  markRead(): void {
    for (const m of this.msgs) {
      if (m.out && !m.read) {
        m.read = true;
        const n = this.scroll.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(m.id)}"] .checks`);
        if (n) n.innerHTML = ICON.checks;
      }
    }
  }

  /** Превратить сообщение в «удалённое» — хоррор-приём. */
  deleteMsg(id: string): void {
    const m = this.find(id);
    if (!m) return;
    m.deleted = true;
    const n = this.scroll.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"] .bub`);
    if (!n) return;
    const meta = n.querySelector('.meta');
    clear(n);
    n.appendChild(el('span', 'deleted-msg', 'Сообщение удалено'));
    if (meta) n.appendChild(meta);
  }

  editMsg(id: string, text: string): void {
    const m = this.find(id);
    if (!m) return;
    m.text = text;
    m.edited = true;
    const n = this.scroll.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"] .bub`);
    if (!n) return;
    const meta = n.querySelector('.meta');
    const name = n.querySelector('.bub-name');
    clear(n);
    if (name) n.appendChild(name);
    const t = el('span');
    t.innerHTML = rich(text);
    n.appendChild(t);
    if (meta) {
      meta.innerHTML = `<span class="edited">изменено</span><span>${hhmm(m.time)}</span>` +
        (m.out ? `<span class="checks">${m.read ? ICON.checks : ICON.check}</span>` : '');
      n.appendChild(meta);
    }
  }

  addReaction(id: string, emoji: string, count = 1, mine = false): void {
    const m = this.find(id);
    if (!m) return;
    m.reactions = m.reactions ?? [];
    const ex = m.reactions.find((r) => r.emoji === emoji);
    if (ex) ex.count += count;
    else m.reactions.push({ emoji, count, mine });
    const n = this.scroll.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(id)}"] .bub`);
    if (!n) return;
    n.querySelector('.reactions')?.remove();
    const rs = el('div', 'reactions');
    for (const r of m.reactions) {
      const b = el('button', `reaction${r.mine ? ' mine' : ''} new`, `${r.emoji} ${r.count}`);
      rs.appendChild(b);
    }
    n.appendChild(rs);
    sfx.reaction();
  }

  // ───────────────────────────────────────── «печатает…»

  showTyping(peerId: string, label = 'печатает'): void {
    this.hideTyping();
    const p = this.peer(peerId);
    const row = el('div', 'typing-row');
    row.innerHTML =
      `<div class="row-ava">${avatarHtml(p.initials, p.hue, p.emoji, 14)}</div>` +
      `<div class="typing-bub"><i></i><i></i><i></i></div>`;
    this.typingEl = row;
    this.scroll.appendChild(row);
    if (this.atBottom) this.scrollToBottom();
    bus.emit(EV.typing, { peer: peerId, label, on: true });
  }

  hideTyping(): void {
    if (this.typingEl) {
      this.typingEl.remove();
      this.typingEl = null;
      bus.emit(EV.typing, { on: false });
    }
  }

  isTyping(): boolean {
    return !!this.typingEl;
  }

  scrollToBottom(smooth = false): void {
    this.atBottom = true;
    this.unseen = 0;
    this.jumpBtn.classList.add('hidden');
    requestAnimationFrame(() => {
      this.scroll.scrollTo({ top: this.scroll.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }
}

// ───────────────────────────────────────── утилиты

export function previewOf(m: Msg): string {
  if (m.deleted) return 'Сообщение удалено';
  switch (m.kind) {
    case 'sticker':
      return `Стикер ${m.sticker ?? ''}`;
    case 'voice':
      return 'Голосовое сообщение';
    case 'file':
      return m.file?.name ?? 'Файл';
    case 'photo':
      return m.text ? `🖼 ${m.text}` : 'Фотография';
    default:
      return (m.text ?? '').replace(/\n/g, ' ').slice(0, 90);
  }
}

function fmtDur(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function fmtViews(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace('.0', '')}K`;
  return String(v);
}

let seq = 0;
export function mid(prefix = 'm'): string {
  return `${prefix}${++seq}_${store.s.shift}`;
}
