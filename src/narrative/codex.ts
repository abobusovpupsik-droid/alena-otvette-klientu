/**
 * Состояние Свода правил: что открыто, что вычеркнуто, что дописалось само.
 * Рендер — в ui/codexview.ts.
 */
import { bus, EV } from '../engine/bus';
import { store } from '../engine/state';
import { CHAPTERS, SELF_WRITTEN, ADVICE_MAP, type Chapter, type Clause, type Article } from '../data/codex';

export type CodexMutation =
  | { kind: 'strike'; clause: string }
  | { kind: 'rewrite'; clause: string; text: string }
  | { kind: 'reveal'; clause: string }
  | { kind: 'unseal'; chapter: string }
  | { kind: 'selfwrite'; after: string };

function deepCopy(chs: Chapter[]): Chapter[] {
  return chs.map((ch) => ({
    ...ch,
    articles: ch.articles.map((a) => ({
      ...a,
      clauses: a.clauses.map((cl) => ({ ...cl, history: [] })),
      table: a.table ? { ...a.table, rows: a.table.rows.map((r) => r.slice()) } : undefined,
    })),
  }));
}

export class Codex {
  chapters: Chapter[] = [];
  revision = 1;
  /** сколько раз игрок открывал документ — влияет на мета-концовку */
  opens = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.chapters = deepCopy(CHAPTERS);
    this.revision = 1;
    this.opens = 0;
    bus.emit(EV.rulesChanged);
  }

  get version(): string {
    return `4.2.${this.revision}`;
  }

  chapterUnlocked(ch: Chapter): boolean {
    return !ch.revealedBy || store.has(ch.revealedBy);
  }

  unlockedChapters(): Chapter[] {
    return this.chapters.filter((ch) => this.chapterUnlocked(ch));
  }

  clause(id: string): Clause | undefined {
    for (const ch of this.chapters)
      for (const a of ch.articles) {
        const cl = a.clauses.find((x) => x.id === id);
        if (cl) return cl;
      }
    return undefined;
  }

  articleOf(clauseId: string): { ch: Chapter; a: Article } | undefined {
    for (const ch of this.chapters)
      for (const a of ch.articles) if (a.clauses.some((x) => x.id === clauseId)) return { ch, a };
    return undefined;
  }

  visibleClause(cl: Clause): boolean {
    if (cl.state === 'hidden') return !!cl.revealedBy && store.has(cl.revealedBy);
    return true;
  }

  /** Пары действующих пунктов, которые противоречат друг другу. */
  conflicts(): [Clause, Clause][] {
    const out: [Clause, Clause][] = [];
    const all: Clause[] = [];
    for (const ch of this.chapters) {
      if (!this.chapterUnlocked(ch)) continue;
      for (const a of ch.articles) for (const cl of a.clauses) if (this.visibleClause(cl)) all.push(cl);
    }
    for (const cl of all) {
      if (cl.state === 'struck') continue;
      for (const oid of cl.conflictsWith ?? []) {
        const o = all.find((x) => x.id === oid);
        if (o && o.state !== 'struck' && !out.some(([x, y]) => x.id === o.id && y.id === cl.id))
          out.push([cl, o]);
      }
    }
    return out;
  }

  conflictPartner(cl: Clause): Clause | null {
    for (const [a, b] of this.conflicts()) {
      if (a.id === cl.id) return b;
      if (b.id === cl.id) return a;
    }
    return null;
  }

  apply(muts: CodexMutation[] | undefined): void {
    if (!muts?.length) return;
    let changed = false;
    for (const m of muts) {
      switch (m.kind) {
        case 'strike': {
          const cl = this.clause(m.clause);
          if (cl && cl.state !== 'struck') {
            cl.history?.push({ at: stamp(), text: cl.text });
            cl.state = 'struck';
            changed = true;
            toast(`Пункт ${cl.id} вычеркнут`, '✂', 'rule');
          }
          break;
        }
        case 'rewrite': {
          const cl = this.clause(m.clause);
          if (cl && cl.text !== m.text) {
            cl.history?.push({ at: stamp(), text: cl.text });
            cl.text = m.text;
            cl.state = 'rewritten';
            cl.margin = `редакция от ${stamp()}, отдел качества`;
            changed = true;
            toast(`Пункт ${cl.id} изменён отделом качества`, '✎', 'rule');
          }
          break;
        }
        case 'reveal': {
          const cl = this.clause(m.clause);
          if (cl && cl.state === 'hidden') {
            cl.state = 'active';
            changed = true;
            toast(`В свод добавлен пункт ${cl.id}`, '§', 'rule');
          }
          break;
        }
        case 'unseal': {
          const ch = this.chapters.find((x) => x.id === m.chapter);
          if (ch?.revealedBy) {
            store.flag(ch.revealedBy);
            changed = true;
            toast(`Печать снята: глава ${ch.roman}. ${ch.title}`, '⚑', 'rule');
          }
          break;
        }
        case 'selfwrite': {
          const rec = SELF_WRITTEN.find((s) => s.after === m.after);
          if (!rec) break;
          const ch = this.chapters.find((x) => x.id === rec.chapter);
          const a = ch?.articles.find((x) => x.id === rec.article);
          if (!a || a.clauses.some((x) => x.id === rec.clause.id)) break;
          a.clauses.push({ ...rec.clause, history: [] });
          changed = true;
          store.add('weird', 5);
          toast(`Свод дописал себя: пункт ${rec.clause.id}`, '§', 'weird');
          bus.emit(EV.glitch, { level: 'light' });
          break;
        }
      }
    }
    if (changed) {
      this.revision++;
      bus.emit(EV.rulesChanged);
    }
  }

  /** Автоматические правки по окончании ночи. */
  nightlyDrift(night: number): void {
    this.apply([{ kind: 'selfwrite', after: `night${night}.end` }]);
    // отдел качества зажимает норматив
    if (night === 3) {
      this.apply([
        {
          kind: 'rewrite',
          clause: '5.2',
          text: 'Средняя длительность обработки одного обращения не должна превышать 3 минут 40 секунд.',
        },
      ]);
    }
    if (night === 5) {
      this.apply([{ kind: 'strike', clause: '8.2' }]);
    }
    // Глава XIII открывается только тем, кто действительно читал документ
    if (night >= 6 && this.readCount() >= 24 && !store.has('codex.final')) {
      store.flag('codex.final');
      this.apply([{ kind: 'unseal', chapter: 'ch13' }]);
      bus.emit(EV.toast, {
        text: 'В Своде снята печать с главы XIII. Названия у главы нет.',
        icon: '§',
        kind: 'weird',
      });
    }
  }

  markRead(id: string): void {
    store.s.rulesRead.add(id);
  }

  isRead(id: string): boolean {
    return store.s.rulesRead.has(id);
  }

  readCount(): number {
    return store.s.rulesRead.size;
  }

  totalClauses(): number {
    let n = 0;
    for (const ch of this.chapters) {
      if (!this.chapterUnlocked(ch)) continue;
      for (const a of ch.articles) for (const cl of a.clauses) if (this.visibleClause(cl)) n++;
    }
    return n;
  }

  /** Совет по теме: возвращает действующие пункты, включая противоречащие. */
  advise(topic: string): Clause[] {
    const ids = ADVICE_MAP[topic] ?? [];
    return ids
      .map((id) => this.clause(id))
      .filter((cl): cl is Clause => !!cl && cl.state !== 'struck' && this.visibleClause(cl));
  }

  /** Полнотекстовый поиск. */
  search(q: string): { ch: Chapter; a: Article; cl: Clause }[] {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out: { ch: Chapter; a: Article; cl: Clause }[] = [];
    for (const ch of this.chapters) {
      if (!this.chapterUnlocked(ch)) continue;
      for (const a of ch.articles)
        for (const cl of a.clauses)
          if (this.visibleClause(cl) && (cl.text.toLowerCase().includes(s) || cl.id.includes(s)))
            out.push({ ch, a, cl });
    }
    return out;
  }
}

function stamp(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(
    d.getHours(),
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function toast(text: string, icon: string, kind: string): void {
  bus.emit(EV.toast, { text, icon, kind });
}

export const codex = new Codex();
