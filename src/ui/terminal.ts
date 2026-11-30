/**
 * Левый монитор: клиент оператора «ЛАСТОЧКА·ОПЕРАТОР v3.11».
 *
 * Очередь слева, диалог в центре, строка показателей сверху, поле ответа снизу.
 * Показатели диегетичны: это не HUD поверх игры, это панель программы,
 * которую видит сама Алёна. Поэтому они имеют право быть на экране всегда.
 */
import { clear, el, esc, initials, peerColor, rich, shiftClock } from './dom';
import { bus, EV } from '../engine/bus';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';
import { SCALE_META } from '../narrative/scales';
import { typeOut } from './typewriter';
import type { ScaleId } from '../narrative/types';
import { notebook, CAT_COLOR, type NoteCat } from '../sim/notebook';

export interface LineSpec {
  id: string;
  who: string;
  name: string;
  out?: boolean;
  text?: string;
  time: number;
  kind?: 'text' | 'sys' | 'beat' | 'file' | 'voice' | 'image';
  tone?: 'good' | 'bad' | 'weird';
  file?: { name: string; size: string };
  voiceSeconds?: number;
  glitch?: string;
  onAttach?: () => void;
  /** реплику можно записать в блокнот */
  note?: { id: string; cat: NoteCat };
}

export interface QueueRow {
  id: string;
  n: string;
  name: string;
  topic: string;
  /** 0..1 — сколько терпения осталось */
  wait: number;
  tag?: { text: string; cls?: 'hot' | 'vip' | 'sys' };
  done?: boolean;
  active?: boolean;
  onOpen?: () => void;
}

const SHOWN: ScaleId[] = ['kpi', 'trust', 'stress', 'suspicion', 'money'];

export class Terminal {
  root: HTMLElement;
  private statsEl: HTMLElement;
  private clockEl!: HTMLElement;
  private winEl!: HTMLElement;
  private noteEl!: HTMLElement;
  private queueList: HTMLElement;
  private queueCount: HTMLElement;
  private headEl: HTMLElement;
  private logEl: HTMLElement;
  private replyEl: HTMLElement;
  private replyHead: HTMLElement;
  private replyBody: HTMLElement;
  private chips = new Map<ScaleId, HTMLElement>();
  private lastWho = '';
  private typingEl: HTMLElement | null = null;
  private keyHandler: (e: KeyboardEvent) => void;
  private optionKeys: (() => void)[] = [];

  /** подпись программы: на подходе «Тихо» из неё пропадает оператор */
  private titleName!: HTMLElement;

  constructor() {
    this.root = el('div', 'term');

    // ── заголовок программы
    const title = el('div', 'term-title');
    this.titleName = el('span', '', 'ЛАСТОЧКА·ОПЕРАТОР v3.11 — раб. место 11 — Алёна');
    title.innerHTML = `<span class="tt-dot"></span>`;
    title.appendChild(this.titleName);
    const rest = el('span');
    rest.innerHTML =
      `<span class="tt-spacer"></span><span class="tt-btn">_</span><span class="tt-btn">□</span><span class="tt-btn">✕</span>`;
    title.appendChild(rest);

    // ── показатели
    this.statsEl = el('div', 'term-stats');
    this.buildStats();

    // ── тело
    const body = el('div', 'term-body');
    const queue = el('div', 'queue');
    const qh = el('div', 'queue-head');
    this.queueCount = el('b', '', '0');
    qh.append(document.createTextNode('ОЧЕРЕДЬ · '), this.queueCount);
    const qh2 = el('span', '', 'мин');
    qh.appendChild(qh2);
    this.queueList = el('div', 'queue-list');
    queue.append(qh, this.queueList);

    const convo = el('div', 'convo');
    this.headEl = el('div', 'convo-head');
    this.logEl = el('div', 'log');
    this.logEl.appendChild(el('div', 'log-spacer'));
    convo.append(this.headEl, this.logEl);
    body.append(queue, convo);

    // ── ответ
    this.replyEl = el('div', 'reply');
    this.replyHead = el('div', 'reply-head');
    this.replyBody = el('div', '');
    this.replyEl.append(this.replyHead, this.replyBody);

    this.root.append(title, this.statsEl, body, this.replyEl);

    bus.on(EV.scaleChanged, (p) => this.flashStat(p as { id: ScaleId; d: number }));
    bus.on(EV.stateChanged, () => this.syncStats());

    // цифровые клавиши выбирают ответ — так играют на клавиатуре
    this.keyHandler = (e) => {
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= this.optionKeys.length) {
        e.preventDefault();
        this.optionKeys[n - 1]();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  // ───────────────────────────── показатели

  private buildStats(): void {
    clear(this.statsEl);
    for (const id of SHOWN) {
      const m = SCALE_META[id];
      const s = el('button', 'stat');
      s.style.setProperty('--c', m.color);
      s.title = `${m.label} — ${m.rationale}`;
      s.innerHTML = `<span class="sk">${esc(m.short)}</span><span class="sv"></span><span class="sd"></span>`;
      s.onclick = () => bus.emit('ui:dossier');
      this.chips.set(id, s);
      this.statsEl.appendChild(s);
    }
    this.winEl = el('button', 'stat wins');
    this.winEl.title = 'открытых окон. Когда их четыре и больше, работать мешает';
    this.winEl.innerHTML = `<span class="sk">окна</span><span class="sv">0</span>`;
    this.statsEl.appendChild(this.winEl);

    this.noteEl = el('button', 'stat streak');
    this.noteEl.title = 'записано в блокнот';
    this.noteEl.innerHTML = `<span class="sk">блокнот</span><span class="sv">0</span>`;
    this.noteEl.onclick = () => bus.emit('ui:notebook');
    this.statsEl.appendChild(this.noteEl);

    this.clockEl = el('div', 'stat clock');
    this.clockEl.innerHTML = `<span class="sv">23:00</span>`;
    this.statsEl.appendChild(this.clockEl);
    this.syncStats();
  }

  syncStats(): void {
    for (const [id, node] of this.chips) {
      const m = SCALE_META[id];
      const v = store.get(id);
      const txt = id === 'money' ? `${Math.round(v).toLocaleString('ru-RU')}` : `${Math.round(v)}`;
      (node.querySelector('.sv') as HTMLElement).textContent = txt;
      const bad = m.inverted ? v >= 62 : id === 'money' ? v < 0 : v <= 34;
      node.classList.toggle('warn', bad);
    }
  }

  setWindows(n: number): void {
    (this.winEl.querySelector('.sv') as HTMLElement).textContent = String(n);
    this.winEl.classList.toggle('jam', n >= 4);
  }

  setNotes(n: number): void {
    (this.noteEl.querySelector('.sv') as HTMLElement).textContent = String(n);
  }

  /**
   * Сколько вас осталось в системе. На подходе «Тихо» имя оператора
   * стирается из подписи программы по шагу за сцену — молча, без toast.
   */
  setPresence(faded: number): void {
    const full = 'ЛАСТОЧКА·ОПЕРАТОР v3.11 — раб. место 11 — Алёна';
    const steps = [full, 'ЛАСТОЧКА·ОПЕРАТОР v3.11 — раб. место 11 — А…', 'ЛАСТОЧКА·ОПЕРАТОР v3.11 — раб. место 11 — ', 'ЛАСТОЧКА·ОПЕРАТОР v3.11 — раб. место —'];
    this.titleName.textContent = steps[Math.min(faded, steps.length - 1)];
    this.titleName.classList.toggle('faded', faded > 0);
  }

  setClock(min: number): void {
    (this.clockEl.querySelector('.sv') as HTMLElement).textContent = shiftClock(min);
  }

  /** В бессменке вместо часов — счёт подряд решённых. */
  setScore(n: number, best: number): void {
    (this.clockEl.querySelector('.sv') as HTMLElement).textContent = `${n} / ${best}`;
  }

  private flashStat(p: { id: ScaleId; d: number }): void {
    const node = this.chips.get(p.id);
    if (!node) return;
    const d = Math.round(p.d);
    if (!d) return;
    const dEl = node.querySelector('.sd') as HTMLElement;
    dEl.textContent = `${d > 0 ? '+' : ''}${d}`;
    dEl.className = `sd show ${d > 0 ? 'up' : 'down'}`;
    setTimeout(() => (dEl.className = 'sd'), 1750);
    this.syncStats();
  }

  // ───────────────────────────── очередь

  renderQueue(rows: QueueRow[]): void {
    clear(this.queueList);
    const live = rows.filter((r) => !r.done).length;
    this.queueCount.textContent = String(live);
    for (const r of rows) {
      const n = el(
        'button',
        `qitem${r.active ? ' active' : ''}${r.done ? ' done' : ''}${r.wait < 0.25 ? ' w2' : r.wait < 0.55 ? ' w1' : ''}`,
      );
      n.innerHTML =
        `<div class="qn">${esc(r.n)}</div>` +
        `<div class="qname">${esc(r.name)}</div>` +
        `<div class="qtopic">${esc(r.topic)}</div>` +
        (r.wait >= 0 ? `<div class="qwait"><i style="width:${Math.round(r.wait * 100)}%"></i></div>` : '') +
        (r.tag ? `<span class="qtag ${r.tag.cls ?? ''}">${esc(r.tag.text)}</span>` : '');
      n.onclick = () => {
        sfx.click();
        r.onOpen?.();
      };
      this.queueList.appendChild(n);
    }
  }

  /** Обновить только полоски ожидания — вызывается каждый кадр. */
  updateWaits(map: Record<string, number>): void {
    const items = Array.from(this.queueList.children) as HTMLElement[];
    let i = 0;
    for (const key of Object.keys(map)) {
      const node = items[i++];
      if (!node) break;
      const v = map[key];
      const bar = node.querySelector<HTMLElement>('.qwait > i');
      if (bar) bar.style.width = `${Math.max(0, Math.round(v * 100))}%`;
      node.classList.toggle('w1', v < 0.55 && v >= 0.25);
      node.classList.toggle('w2', v < 0.25);
    }
  }

  // ───────────────────────────── шапка диалога

  setHeader(o: { name: string; sub: string; live?: boolean; id?: string }): void {
    clear(this.headEl);
    const col = peerColor(o.name);
    const av = el('div', 'ava');
    av.style.background = col;
    av.textContent = initials(o.name);
    const main = el('div', 'ch-main');
    main.innerHTML = `<div class="ch-name">${esc(o.name)}</div><div class="ch-sub${o.live ? ' live' : ''}">${esc(o.sub)}</div>`;
    const id = el('div', 'ch-id', esc(o.id ?? ''));
    this.headEl.append(av, main, id);
  }

  setSub(sub: string, live = false): void {
    const n = this.headEl.querySelector('.ch-sub');
    if (!n) return;
    n.textContent = sub;
    n.className = `ch-sub${live ? ' live' : ''}`;
  }

  // ───────────────────────────── лента

  clearLog(): void {
    clear(this.logEl);
    this.logEl.appendChild(el('div', 'log-spacer'));
    this.lastWho = '';
    this.typingEl = null;
  }

  add(l: LineSpec): HTMLElement {
    this.hideTyping();
    let node: HTMLElement;
    if (l.kind === 'sys' || l.kind === 'beat') {
      node = el('div', `sysline${l.kind === 'beat' ? ' beat' : ''}${l.tone ? ' ' + l.tone : ''}`);
      node.innerHTML = rich(l.text ?? '');
      this.lastWho = '';
    } else {
      const cont = this.lastWho === l.who;
      node = el('div', `line ${l.out ? 'out' : 'in'}${cont ? ' cont' : ''}`);
      if (l.glitch) node.classList.add(l.glitch);
      node.style.setProperty('--peer', l.out ? 'var(--cyan)' : peerColor(l.who));
      const b = el('div', 'body');
      b.innerHTML =
        `<div class="who"><span>${esc(l.name)}</span><span class="t">${shiftClock(l.time)}</span></div>` +
        (l.text ? `<span>${rich(l.text)}</span>` : '');
      if (l.file) {
        const a = el('div', `att${l.onAttach ? ' clickable' : ''}`);
        a.innerHTML = `<span class="ai">▣</span><span class="an">${esc(l.file.name)}</span><span class="as">${esc(l.file.size)}</span>`;
        if (l.onAttach) a.onclick = l.onAttach;
        b.appendChild(a);
      }
      if (l.kind === 'voice') {
        const v = el('div', 'voicebar');
        const bars = Array.from({ length: 26 }, (_, i) => {
          const h = 3 + ((Math.sin(i * 1.9) + 1) / 2) * 15;
          return `<i style="height:${h.toFixed(0)}px"></i>`;
        }).join('');
        const sec = l.voiceSeconds ?? 12;
        v.innerHTML =
          `<button class="vb-play">▶</button><div class="vb-w">${bars}</div>` +
          `<span class="vb-d">${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</span>`;
        v.querySelector('.vb-play')!.addEventListener('click', () => {
          sfx.click();
          const bs = Array.from(v.querySelectorAll<HTMLElement>('.vb-w i'));
          bs.forEach((x, i) => setTimeout(() => x.classList.add('on'), (i * sec * 1000) / bs.length / 7));
        });
        b.appendChild(v);
      }
      node.appendChild(b);
      if (l.note && !notebook.has(l.note.id)) {
        const nb = el('button', 'note-btn', '✎');
        nb.title = 'записать в блокнот — пригодится для игры';
        nb.style.color = CAT_COLOR[l.note.cat];
        nb.onclick = (e) => {
          e.stopPropagation();
          if (notebook.add({ id: l.note!.id, text: l.text ?? '', cat: l.note!.cat, from: l.name })) {
            nb.classList.add('done');
            nb.textContent = '✓';
          }
        };
        node.appendChild(nb);
      }
      this.lastWho = l.who;
    }
    this.logEl.appendChild(node);
    this.scroll();
    if (!l.out && l.kind !== 'sys' && l.kind !== 'beat') sfx.incoming();
    bus.emit(EV.messageAdded, l);
    return node;
  }

  showTyping(who: string): void {
    this.hideTyping();
    const n = el('div', 'typing');
    n.style.setProperty('--peer', peerColor(who));
    n.innerHTML = `<div class="body"><i></i><i></i><i></i></div>`;
    this.typingEl = n;
    this.logEl.appendChild(n);
    this.scroll();
  }

  hideTyping(): void {
    this.typingEl?.remove();
    this.typingEl = null;
  }

  scroll(): void {
    requestAnimationFrame(() => {
      this.logEl.scrollTop = this.logEl.scrollHeight;
    });
  }

  // ───────────────────────────── поле ответа

  setReplyLabel(text: string, timer?: { left: number; total: number }): void {
    const p = timer && timer.total > 0 ? Math.max(0, Math.min(1, timer.left / timer.total)) : -1;
    this.replyHead.className = `reply-head${p >= 0 && p < 0.25 ? ' w2' : p >= 0 && p < 0.55 ? ' w1' : ''}`;
    this.replyHead.innerHTML =
      `<span>${esc(text)}</span>` +
      (p >= 0
        ? `<span class="rh-timer"><span>ждёт</span><span class="rh-bar"><i style="width:${(p * 100).toFixed(
            1,
          )}%"></i></span><span>${Math.ceil(timer!.left)}с</span></span>`
        : '');
  }

  /**
   * Пульт оператора: проверки, разговор и кнопка ответа по существу.
   * Проверки стоят секунд чужого терпения — это и есть главная валюта.
   */
  showConsole(o: {
    tools: { id: string; name: string; hint: string; cost: number; used?: boolean; disabled?: boolean; onUse: () => void }[];
    talk: { label: string; onUse: () => void }[];
    answer: { label: string; onUse: () => void };
    /** передать обращение старшему — тихий выход из разговора */
    pass?: { label: string; hint: string; onUse: () => void };
    suspects: number;
  }): void {
    clear(this.replyBody);
    this.replyBody.className = 'console';
    this.optionKeys = [];

    const head = el('div', 'cons-head');
    head.innerHTML =
      `<span>ПРОВЕРКИ</span><span class="cons-sus">подозреваемых: <b>${o.suspects}</b></span>`;
    const row = el('div', 'cons-tools');
    o.tools.forEach((t, i) => {
      const b = el('button', `cons-tool${t.used ? ' used' : ''}`);
      b.innerHTML =
        `<span class="ct-n">${esc(t.name)}</span>` +
        `<span class="ct-c">${t.used ? '✓' : `−${t.cost}с`}</span>` +
        `<span class="ct-h">${esc(t.hint)}</span>`;
      b.disabled = !!t.disabled || !!t.used;
      b.onclick = () => {
        sfx.click();
        t.onUse();
      };
      b.onmouseenter = () => sfx.hover();
      if (!t.used && !t.disabled) this.optionKeys[i] = () => t.onUse();
      row.appendChild(b);
    });

    const talkRow = el('div', 'cons-talk');
    for (const t of o.talk) {
      const b = el('button', 'cons-say', esc(t.label));
      b.onclick = () => {
        sfx.click();
        t.onUse();
      };
      talkRow.appendChild(b);
    }

    if (o.pass) {
      const p = el('button', 'cons-pass');
      p.innerHTML = `<span>${esc(o.pass.label)}</span><span class="cp-h">${esc(o.pass.hint)}</span>`;
      p.onclick = () => {
        sfx.click();
        o.pass?.onUse();
      };
      talkRow.appendChild(p);
    }

    const ans = el('button', 'cons-answer', esc(o.answer.label));
    ans.onclick = () => {
      sfx.click();
      o.answer.onUse();
    };

    this.replyBody.append(head, row, talkRow, ans);
  }

  /** Варианты ответа. Без меток, без пояснений — только реплика. */
  showOptions(opts: { text: string; rare?: boolean; onPick: () => void }[]): void {
    clear(this.replyBody);
    this.replyBody.className = 'options';
    this.optionKeys = [];
    let locked = false;
    opts.forEach((o, i) => {
      const b = el('button', `opt${o.rare ? ' rare' : ''}`);
      b.innerHTML = `<span class="num">${i + 1}</span><span>${esc(o.text)}</span>`;
      const pick = () => {
        if (locked) return;
        locked = true;
        sfx.click();
        Array.from(this.replyBody.children).forEach((n) => ((n as HTMLButtonElement).disabled = true));
        o.onPick();
      };
      b.onclick = pick;
      b.onmouseenter = () => sfx.hover();
      this.optionKeys.push(pick);
      this.replyBody.appendChild(b);
    });
  }

  /** Печать выбранной реплики с клавиатурным звуком. */
  async compose(text: string): Promise<void> {
    clear(this.replyBody);
    this.replyBody.className = 'composing';
    this.setReplyLabel('набор ответа');
    await typeOut({ host: this.replyBody, text });
  }

  message(text: string): void {
    clear(this.replyBody);
    this.replyBody.className = 'hintline';
    this.replyBody.innerHTML = rich(text);
  }

  action(label: string, onClick: () => void, ghost = false): void {
    clear(this.replyBody);
    this.replyBody.className = '';
    const b = el('button', `actbtn${ghost ? ' ghost' : ''}`, esc(label));
    b.onclick = () => {
      sfx.click();
      onClick();
    };
    this.replyBody.appendChild(b);
  }

  actions(items: { label: string; onClick: () => void; ghost?: boolean }[]): void {
    clear(this.replyBody);
    this.replyBody.className = '';
    for (const it of items) {
      const b = el('button', `actbtn${it.ghost ? ' ghost' : ''}`, esc(it.label));
      b.onclick = () => {
        sfx.click();
        it.onClick();
      };
      this.replyBody.appendChild(b);
    }
  }

  /** Отдать поле ответа под боссфайт. */
  takeOver(node: HTMLElement): void {
    clear(this.replyBody);
    this.replyBody.className = '';
    this.replyBody.appendChild(node);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }
}

let seq = 0;
export function lid(p = 'l'): string {
  return `${p}${++seq}`;
}
