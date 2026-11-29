/**
 * Правый монитор: просмотрщик Свода правил.
 * Рендерит одну главу как лист бумаги; главы переключаются корешками сверху.
 */
import { el, clear, esc } from './dom';
import { codex } from '../narrative/codex';
import { bus, EV } from '../engine/bus';
import { sfx } from '../engine/audio';
import { CODEX_ORG, CODEX_SUB, CODEX_TITLE, type Chapter, type Clause } from '../data/codex';
import { store } from '../engine/state';

export class CodexView {
  root: HTMLElement;
  private nav: HTMLElement;
  private sheet: HTMLElement;
  private foot: HTMLElement;
  private searchInput!: HTMLInputElement;
  private current = 'ch1';
  private flagged = new Set<string>();

  constructor() {
    this.root = el('div', 'codex');

    const title = el('div', 'cx-title');
    title.innerHTML =
      `<span class="tt-dot"></span><span>ПРОСМОТР ДОКУМЕНТОВ · ОДО-2 · только чтение</span>` +
      `<span class="tt-spacer"></span><span id="cxrev">ред. ${codex.version}</span>`;

    this.nav = el('div', 'cx-nav');
    this.sheet = el('div', 'cx-sheet');
    this.foot = el('div', 'cx-foot');

    const inp = el('input') as HTMLInputElement;
    inp.placeholder = 'поиск по своду…';
    inp.spellcheck = false;
    inp.oninput = () => this.onSearch(inp.value);
    this.searchInput = inp;
    const info = el('div', 'cf-info');
    info.id = 'cxinfo';
    const jump = el('button', 'cf-btn', 'К НАЧАЛУ');
    jump.onclick = () => {
      sfx.click();
      this.sheet.scrollTo({ top: 0, behavior: 'smooth' });
    };
    this.foot.append(inp, info, jump);

    this.root.append(title, this.nav, this.sheet, this.foot);

    bus.on(EV.rulesChanged, () => this.render());
    this.render();
  }

  /** Подсветить и прокрутить к пункту — используется подсказками сюжета. */
  focusClause(id: string): void {
    const loc = codex.articleOf(id);
    if (!loc) return;
    if (!codex.chapterUnlocked(loc.ch)) return;
    this.current = loc.ch.id;
    this.flagged.add(id);
    this.render();
    requestAnimationFrame(() => {
      const n = this.sheet.querySelector<HTMLElement>(`[data-cl="${CSS.escape(id)}"]`);
      if (!n) return;
      n.scrollIntoView({ block: 'center', behavior: 'smooth' });
      n.classList.add('flash');
      setTimeout(() => n.classList.remove('flash'), 1700);
    });
  }

  openChapter(chId: string): void {
    this.current = chId;
    this.render();
    this.sheet.scrollTo({ top: 0 });
  }

  private onSearch(q: string): void {
    const res = codex.search(q);
    const info = this.foot.querySelector('#cxinfo')!;
    if (q.trim().length < 2) {
      info.textContent = '';
      this.render();
      return;
    }
    info.textContent = `найдено: ${res.length}`;
    clear(this.sheet);
    if (!res.length) {
      const n = el('div', 'cx-locked', 'По запросу ничего не найдено. Возможно, соответствующая глава ещё опечатана.');
      this.sheet.appendChild(n);
      return;
    }
    const head = el('div', 'cx-chapter');
    head.innerHTML = `<div class="num">результаты поиска</div><h2>«${esc(q)}»</h2><div class="dash"></div>`;
    this.sheet.appendChild(head);
    for (const r of res.slice(0, 40)) {
      const art = el('div', 'cx-art');
      art.innerHTML = `<h3>Глава ${esc(r.ch.roman)} · Статья <span class="an">${r.a.n}</span>. ${esc(r.a.title)}</h3>`;
      art.appendChild(this.clauseNode(r.cl, q));
      this.sheet.appendChild(art);
    }
  }

  private clauseNode(cl: Clause, highlight = ''): HTMLElement {
    const n = el('div', `cx-clause ${cl.state}${codex.isRead(cl.id) ? ' read' : ''}`);
    n.dataset.cl = cl.id;
    let text = esc(cl.text);
    // ~~текст~~ рисуем как ручное вычёркивание внутри пункта
    text = text.replace(/~~(.+?)~~/g, '<s style="text-decoration-color:#a8201a">$1</s>');
    if (highlight.trim().length >= 2) {
      const re = new RegExp(`(${highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      text = text.replace(re, '<mark class="cx-hit">$1</mark>');
    }
    const partner = codex.conflictPartner(cl);
    n.innerHTML =
      `<span class="cn">${esc(cl.id)}.</span>` +
      `<span class="ct">${text}` +
      (partner ? `<span class="cx-conflict">противоречит п. ${esc(partner.id)}</span>` : '') +
      `</span>`;
    n.onclick = () => {
      sfx.click();
      codex.markRead(cl.id);
      n.classList.add('read');
      if (partner) {
        bus.emit(EV.toast, {
          text: `П. ${cl.id} и п. ${partner.id} действуют одновременно. Исполнить можно только один.`,
          icon: '§',
          kind: 'rule',
        });
      }
      bus.emit('codex:read', cl.id);
    };
    return n;
  }

  private render(): void {
    // ── корешки глав
    clear(this.nav);
    for (const ch of codex.chapters) {
      const open = codex.chapterUnlocked(ch);
      const b = el('button', `${open ? '' : 'locked '}${this.current === ch.id ? 'on' : ''}`);
      b.innerHTML = open ? `${esc(ch.roman)}` : `${esc(ch.roman)} <span style="opacity:.6">⊘</span>`;
      b.title = open ? `${ch.roman}. ${ch.title}` : 'опечатано';
      b.onclick = () => {
        sfx.click();
        this.searchInput.value = '';
        this.openChapter(ch.id);
      };
      this.nav.appendChild(b);
    }

    const ch = codex.chapters.find((x) => x.id === this.current) ?? codex.chapters[0];
    clear(this.sheet);

    // ── преамбула только в первой главе
    if (ch.id === 'ch1') {
      const p = el('div', 'cx-preamble');
      p.innerHTML =
        `<div class="org">${esc(CODEX_ORG)}</div>` +
        `<h1>${esc(CODEX_TITLE)}</h1>` +
        `<div class="sub">${esc(CODEX_SUB)}</div>` +
        `<div class="rev">редакция ${codex.version} · пунктов ${codex.totalClauses()} · ` +
        `прочитано ${codex.readCount()} · противоречий ${codex.conflicts().length}</div>` +
        `<div class="cx-stamp">УТВ.<br>14-ОД<br>НИИ-14</div>`;
      this.sheet.appendChild(p);
    }

    const h = el('div', 'cx-chapter');
    h.innerHTML = `<div class="num">Глава ${esc(ch.roman)}</div><h2>${esc(ch.title)}</h2><div class="dash"></div>`;
    this.sheet.appendChild(h);

    if (!codex.chapterUnlocked(ch)) {
      const lock = el('div', 'cx-locked');
      lock.innerHTML =
        `<div class="seal">ОПЕЧАТАНО</div><br>${esc(ch.sealText ?? 'Доступ ограничен.')}`;
      this.sheet.appendChild(lock);
      this.updateFoot(ch);
      return;
    }

    for (const a of ch.articles) {
      if (a.revealedBy && !store.has(a.revealedBy)) continue;
      const art = el('div', 'cx-art');
      art.id = `art-${a.n}`;
      art.innerHTML = `<h3>Статья <span class="an">${a.n}</span>. ${esc(a.title)}</h3>`;
      for (const cl of a.clauses) {
        if (!codex.visibleClause(cl)) continue;
        art.appendChild(this.clauseNode(cl));
        if (cl.margin) {
          const m = el('div', 'cx-margin', esc(cl.margin));
          art.appendChild(m);
        }
        if (cl.marginRed) {
          const m = el('div', 'cx-margin red', esc(cl.marginRed));
          art.appendChild(m);
        }
      }
      if (a.table) {
        const t = el('table', 'cx-table');
        t.innerHTML =
          `<caption style="caption-side:top;text-align:left;font-size:11px;font-family:var(--f-mono);padding-bottom:4px">${esc(
            a.table.caption,
          )}</caption>` +
          `<thead><tr>${a.table.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead>` +
          `<tbody>${a.table.rows
            .map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`)
            .join('')}</tbody>`;
        art.appendChild(t);
      }
      if (a.note) {
        const nn = el('div', 'cx-note', esc(a.note));
        art.appendChild(nn);
      }
      this.sheet.appendChild(art);
    }

    const page = el('div', 'cx-page');
    const idx = codex.chapters.findIndex((x) => x.id === ch.id) + 1;
    page.textContent = `— ${idx * 4 - 1} —`;
    this.sheet.appendChild(page);

    this.updateFoot(ch);
  }

  private updateFoot(ch: Chapter): void {
    const rev = this.root.querySelector('#cxrev');
    if (rev) rev.textContent = `ред. ${codex.version}`;
    const info = this.foot.querySelector('#cxinfo');
    if (info)
      info.textContent = `гл. ${ch.roman} · прочитано ${codex.readCount()}/${codex.totalClauses()}`;
  }

  noteOpened(): void {
    codex.opens++;
  }
}
