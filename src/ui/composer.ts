/**
 * Композер: в покое — настоящая панель ввода Telegram (скрепка, «Сообщение»,
 * «/», часы, микрофон, «☰ Меню» для ботов). Когда ход игрока — тот же блок
 * превращается в список реплик, и геометрия панели сохраняется.
 */
import { el, esc, ICON, clear } from './dom';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';
import type { Choice, Voice } from '../narrative/types';

const VOICE_LABEL: Record<Voice, string> = {
  protocol: 'Протокол',
  empathy: 'Эмпатия',
  meme: 'Мем',
  aggro: 'Агрессия',
  ignore: 'Игнор',
  escalate: 'Эскалация',
  secret: '???',
};

export class Composer {
  root: HTMLElement;
  private patienceEl: HTMLElement;
  private body: HTMLElement;
  private onPick: ((c: Choice) => void) | null = null;
  private locked = false;

  constructor(
    private hooks: {
      onMenu?: () => void;
      onAttach?: () => void;
      onMic?: () => void;
      onCommands?: () => void;
    } = {},
  ) {
    this.root = el('div', 'composer');
    this.patienceEl = el('div', 'patience hidden');
    this.body = el('div', 'composer-body');
    this.root.append(this.patienceEl, this.body);
    this.showIdle();
  }

  /** Панель ввода «как в мессенджере» — пока ход не наш. */
  showIdle(placeholder = 'Сообщение', withMenu = false): void {
    this.onPick = null;
    clear(this.body);
    const row = el('div', 'composer-idle');
    if (withMenu) {
      const menu = el('button', 'comp-btn menu');
      menu.innerHTML = `${ICON.menu}<span>Меню</span>`;
      menu.onclick = () => {
        sfx.tap();
        this.hooks.onMenu?.();
      };
      row.appendChild(menu);
    }
    const attach = el('button', 'comp-btn', ICON.attach);
    attach.onclick = () => {
      sfx.tap();
      this.hooks.onAttach?.();
    };
    row.appendChild(attach);

    const pill = el('div', 'comp-pill');
    pill.innerHTML =
      `<span style="flex:1 1 auto">${esc(placeholder)}</span>` +
      `<span style="opacity:.75">${ICON.slash}</span>` +
      `<span style="opacity:.75">${ICON.clock}</span>`;
    pill.onclick = () => {
      sfx.tap();
      this.hooks.onCommands?.();
    };
    row.appendChild(pill);

    const mic = el('button', 'comp-btn', ICON.mic);
    mic.onclick = () => {
      sfx.tap();
      this.hooks.onMic?.();
    };
    row.appendChild(mic);
    this.body.appendChild(row);
  }

  /** Ход игрока: показать реплики. */
  showChoices(choices: Choice[], onPick: (c: Choice) => void): void {
    this.onPick = onPick;
    this.locked = false;
    clear(this.body);
    const list = el('div', 'choices');
    for (const c of choices) {
      const b = el('button', `choice v-${c.voice}${c.voice === 'secret' ? ' secret' : ''}`);
      b.innerHTML =
        `<span class="vtag">${esc(VOICE_LABEL[c.voice])}</span>` +
        `<span class="ctext">${esc(c.text)}${c.hint ? `<span class="chint">${esc(c.hint)}</span>` : ''}</span>`;
      b.onclick = () => {
        if (this.locked) return;
        this.locked = true;
        sfx.tap();
        Array.from(list.children).forEach((n) => ((n as HTMLButtonElement).disabled = true));
        this.onPick?.(c);
      };
      list.appendChild(b);
    }
    this.body.appendChild(list);
  }

  /** Полоса терпения клиента. */
  setPatience(left: number, total: number, label = 'терпение клиента'): void {
    if (total <= 0) {
      this.patienceEl.classList.add('hidden');
      return;
    }
    const p = Math.max(0, Math.min(1, left / total));
    this.patienceEl.classList.remove('hidden');
    this.patienceEl.className = `patience${p < 0.22 ? ' crit' : p < 0.5 ? ' warn' : ''}`;
    this.patienceEl.innerHTML =
      `<span>${esc(label)}</span><span class="bar"><i style="width:${(p * 100).toFixed(1)}%"></i></span>` +
      `<span style="font-variant-numeric:tabular-nums">${Math.ceil(left)}с</span>`;
  }

  hidePatience(): void {
    this.patienceEl.classList.add('hidden');
  }

  /** Полностью заменить содержимое (боссфайт берёт композер под себя). */
  takeOver(node: HTMLElement): void {
    clear(this.body);
    this.body.appendChild(node);
  }

  message(text: string): void {
    clear(this.body);
    const n = el('div');
    n.style.cssText =
      'padding:14px 12px;text-align:center;color:var(--text-2);font-size:14px;line-height:1.45';
    n.innerHTML = esc(text);
    this.body.appendChild(n);
  }

  /** Кнопка-действие во всю ширину (например, «Следующий диалог»). */
  action(label: string, onClick: () => void, cls = ''): void {
    clear(this.body);
    const b = el('button', `btn wide ${cls}`, esc(label));
    b.onclick = () => {
      sfx.tap();
      onClick();
    };
    this.body.appendChild(b);
  }

  actions(items: { label: string; onClick: () => void; cls?: string }[]): void {
    clear(this.body);
    const wrap = el('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px';
    for (const it of items) {
      const b = el('button', `btn wide ${it.cls ?? ''}`, esc(it.label));
      b.onclick = () => {
        sfx.tap();
        it.onClick();
      };
      wrap.appendChild(b);
    }
    this.body.appendChild(wrap);
  }
}

/** Фильтрация реплик по условиям (скрытые варианты «при определённых состояниях»). */
export function availableChoices(all: Choice[]): Choice[] {
  return all.filter((c) => store.test(c.cond));
}
