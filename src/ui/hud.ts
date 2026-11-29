/**
 * Тонкая полоса показателей над композером.
 *
 * Требование «игрок видит, как выборы влияют на шкалы» — буквально: чипы
 * подсвечиваются и показывают дельту в момент изменения. Справа — постоянная
 * кнопка «Перечень правил», он нужен в любой момент смены.
 */
import { el } from './dom';
import { bus, EV } from '../engine/bus';
import { store } from '../engine/state';
import { SCALE_META } from '../narrative/scales';
import { rulebook } from '../narrative/rules';
import { openKpi, openRules } from './panels';
import { sfx } from '../engine/audio';
import type { ScaleId } from '../narrative/types';

const SHOWN: ScaleId[] = ['kpi', 'trust', 'stress', 'money', 'suspicion', 'weird'];

export class Hud {
  root: HTMLElement;
  private chips = new Map<ScaleId, HTMLElement>();
  private rulesBtn: HTMLElement;

  constructor() {
    this.root = el('div', 'hud');
    const strip = el('div', 'hud-strip');
    for (const id of SHOWN) {
      const m = SCALE_META[id];
      const c = el('button', 'hud-chip');
      c.style.setProperty('--c', m.color);
      c.innerHTML = `<span class="hi">${m.icon}</span><span class="hv"></span><span class="hd"></span>`;
      c.title = m.label;
      c.onclick = () => {
        sfx.tap();
        openKpi();
      };
      this.chips.set(id, c);
      strip.appendChild(c);
    }
    this.rulesBtn = el('button', 'hud-rules');
    this.rulesBtn.innerHTML = `<span>📕</span><span class="rl">Правила</span><span class="rc"></span>`;
    this.rulesBtn.onclick = () => {
      sfx.tap();
      openRules();
    };
    this.root.append(strip, this.rulesBtn);

    bus.on(EV.scaleChanged, (p) => this.flash(p as { id: ScaleId; d: number }));
    bus.on(EV.stateChanged, () => this.sync());
    bus.on(EV.rulesChanged, () => this.sync());
    this.sync();
  }

  sync(): void {
    for (const [id, c] of this.chips) {
      const v = store.get(id);
      const m = SCALE_META[id];
      const label =
        id === 'money'
          ? `${Math.round(v / 1000)}к`
          : `${Math.round(v)}${m.unit === '%' ? '' : ''}`;
      (c.querySelector('.hv') as HTMLElement).textContent = label;
      const bad = m.inverted ? v >= 60 : v <= 35;
      c.classList.toggle('warn', bad);
    }
    const conf = rulebook.conflicts().length;
    const rc = this.rulesBtn.querySelector('.rc') as HTMLElement;
    rc.textContent = conf ? String(conf) : '';
    rc.classList.toggle('on', conf > 0);
  }

  private flash(p: { id: ScaleId; d: number }): void {
    const c = this.chips.get(p.id);
    if (!c) return;
    const d = Math.round(p.d);
    if (d === 0) return;
    const dEl = c.querySelector('.hd') as HTMLElement;
    dEl.textContent = `${d > 0 ? '+' : ''}${p.id === 'money' ? Math.round(p.d) : d}`;
    dEl.className = `hd show ${d > 0 ? 'up' : 'down'}`;
    c.classList.remove('pulse');
    void c.offsetWidth;
    c.classList.add('pulse');
    window.setTimeout(() => {
      dEl.className = 'hd';
    }, 1900);
    this.sync();
  }

  /** Поменять надпись кнопки правил, когда перечень «дописал себя». */
  markRulesDirty(): void {
    this.rulesBtn.classList.add('dirty');
    window.setTimeout(() => this.rulesBtn.classList.remove('dirty'), 6000);
  }
}
