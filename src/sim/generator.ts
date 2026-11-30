/**
 * Процедурные обращения.
 *
 * Новая схема: жалоба общая, подозреваемых несколько, отличить их можно
 * только инструментами. В финальном списке лежат настоящие решения всех
 * подозреваемых — ни одной выдуманной пустышки. Ошибиться легко, угадать
 * тяжело, вычислить — ровно настолько сложно, чтобы было интересно.
 *
 * Награда зависит от того, сколько инструментов потрачено: решить с одной
 * проверки дороже, чем перебрать все. Но и промахнуться так проще.
 */
import { Rng } from '../engine/rng';
import { store } from '../engine/state';
import { nightEvents } from './events';
import { career } from './career';
import {
  ARCHETYPES,
  FIRST_NAMES,
  HANDLES,
  PATRONYMICS,
  QUIRKS,
  SURNAME_INITIALS,
  WEIRD_LINES,
  type Archetype,
} from '../data/archetypes';
import { PROBLEMS, SYMPTOMS, problemsInGroup, type ProblemDef, type SymptomGroup } from '../data/problems';
import type { ToolId } from './tools';

export type NoteSpec = { id: string; cat: 'people' | 'absurd' | 'fear' | 'system' | 'warm' };

export interface FixOption {
  text: string;
  /** какому подозреваемому принадлежит это решение */
  problemId: string;
  correct: boolean;
}

export interface GenTicket {
  id: string;
  name: string;
  handle: string;
  archetype: Archetype;
  /** настоящая причина */
  problem: ProblemDef;
  /** кого ещё можно заподозрить по той же жалобе */
  suspects: ProblemDef[];
  group: SymptomGroup;
  topic: string;
  aggression: number;
  patience: number;
  trust: number;
  opening: string[];
  notes: (NoteSpec | null)[];
  noteFor(i: number): NoteSpec | null;
  /** решения всех подозреваемых, перемешанные */
  fixes: FixOption[];
  /** что говорит абонент, когда инструмент ничего не дал */
  shrug: string;
  thanks: string;
  angry: string;
  tag?: { text: string; cls?: 'hot' | 'vip' | 'sys' };
  weird: boolean;
  /** какие инструменты уже использованы */
  used: Set<ToolId>;
}

function v(a: Archetype, s: string): string {
  return a.voice ? a.voice(s) : s;
}

const GROUP_BY_ARCH: Partial<Record<string, SymptomGroup[]>> = {
  lawyer: ['money'],
  biz: ['device', 'nolink', 'slow'],
  granny: ['human', 'nolink', 'device'],
  teen: ['slow', 'unstable', 'money'],
  bot: ['nolink', 'unstable', 'slow'],
  conspiracy: ['weird', 'unstable', 'nolink'],
  typer: ['human', 'nolink', 'device'],
};

export function generateTicket(rng: Rng, night: number, index: number): GenTicket {
  const weirdLevel = store.get('weird');
  const arch = pickArchetype(rng, night);

  // группа жалобы → список подозреваемых → настоящая причина
  const allowed = GROUP_BY_ARCH[arch.id] ?? (['nolink', 'slow', 'unstable', 'money', 'device', 'human'] as SymptomGroup[]);
  let group = rng.pick(allowed.filter((g) => (g !== 'weird' ? true : night >= 3)));
  if (group === 'weird' && night < 3) group = 'nolink';
  const suspects = problemsInGroup(group).filter((p) => (p.id === 'phish' ? night >= 2 : true));
  const problem = rng.pick(suspects);

  const name = makeName(rng, arch, problem);
  const handle = `@${rng.pick(HANDLES)}${rng.chance(0.4) ? rng.int(10, 99) : ''}`;

  // ── завязка: общая жалоба, которая подходит ко всем подозреваемым
  const opening: string[] = [];
  const notes: (NoteSpec | null)[] = [];
  const uid = `${night}_${index}_${rng.int(1000, 9999)}`;
  const push = (text: string, cat?: NoteSpec['cat']): void => {
    opening.push(text);
    notes.push(cat ? { id: `n_${uid}_${opening.length}`, cat } : null);
  };
  push(v(arch, rng.pick(arch.greet)));
  push(v(arch, rng.pick(SYMPTOMS[group])));
  if (rng.chance(0.55)) push(v(arch, rng.pick(arch.filler)), 'people');
  if (rng.chance(0.3)) push(v(arch, rng.pick(QUIRKS)), 'absurd');
  const weird = weirdLevel > 40 && rng.chance(0.13);
  if (weird) push(rng.pick(WEIRD_LINES), 'fear');

  // ── финальный список: настоящие решения всех подозреваемых
  const fixes: FixOption[] = rng
    .shuffle(suspects)
    .slice(0, Math.min(5, suspects.length))
    .map((p) => ({ text: p.fix, problemId: p.id, correct: p.id === problem.id }));
  if (!fixes.some((f) => f.correct))
    fixes[rng.int(0, fixes.length - 1)] = { text: problem.fix, problemId: problem.id, correct: true };

  const diff = store.s.difficulty;
  const patMul = diff === 'hardcore' ? 0.74 : diff === 'cozy' ? 1.5 : 1;
  const nightMul = 1 - Math.min(0.3, (night - 1) * 0.045);
  // терпения должно хватать примерно на три проверки и ответ
  const basePatience = Math.max(55, arch.patience);

  return {
    id: `gen_${uid}`,
    name,
    handle,
    archetype: arch,
    problem,
    suspects,
    group,
    topic: problem.topic,
    aggression: clamp((arch.aggression + rng.int(-10, 14) + (night - 1) * 3) * nightEvents.aggression(), 0, 100),
    patience: Math.round(basePatience * patMul * nightMul * nightEvents.patience() * career.patienceMul()),
    trust: clamp(arch.trust + rng.int(-10, 10), 0, 100),
    opening,
    notes,
    noteFor(i: number) {
      return notes[i] ?? null;
    },
    fixes,
    shrug: v(arch, rng.pick(['не знаю, я не смотрел', 'сейчас гляну… вроде ничего', 'а это важно?'])),
    thanks: v(arch, rng.pick(arch.thanks)),
    angry: v(arch, rng.pick(arch.angry)),
    tag: arch.tag,
    weird,
    used: new Set<ToolId>(),
  };
}

/** Что покажет инструмент на этом обращении. */
export function runTool(t: GenTicket, id: ToolId): string {
  const s = t.problem.signals[id];
  if (s) return s;
  return {
    line: 'линия в норме: сигнал есть, ошибок нет',
    account: 'по счёту без особенностей, задолженности нет',
    device: 'абонент говорит, что всё выглядит как обычно',
    net: 'сеть в норме, адрес получен',
    history: 'обращений по этому номеру раньше не было',
    reset: 'сессия перезапущена',
    codex: 'подходящей статьи не нашлось',
    swallow: 'у меня недостаточно данных',
  }[id];
}

/** Сколько подозреваемых ещё не отсеяно — для подсчёта награды. */
export function suspectsLeft(t: GenTicket): number {
  return Math.max(1, t.suspects.length - t.used.size);
}

function pickArchetype(rng: Rng, night: number): Archetype {
  const pool: Archetype[] = [];
  for (const a of ARCHETYPES) {
    let w = 10;
    if (a.id === 'bot') w = night >= 3 ? 4 : 1;
    if (a.id === 'caps') w = 5 + night;
    if (a.id === 'lawyer') w = 4 + night;
    if (a.id === 'granny') w = 7;
    if (a.id === 'conspiracy') w = 3 + Math.floor(store.get('weird') / 20);
    if (a.id === 'poet') w = 6;
    for (let i = 0; i < w; i++) pool.push(a);
  }
  return rng.pick(pool);
}

function makeName(rng: Rng, arch: Archetype, p: ProblemDef): string {
  if (p.id === 'phish') return 'Служба безопасности';
  if (arch.id === 'teen')
    return `${rng.pick(['кирюха', 'даня', 'мишап', 'тимыч', 'лёха', 'соня', 'вика'])}_${rng.int(2006, 2013)}`;
  if (arch.id === 'bot') return `МОНИТОРИНГ-${rng.int(100, 999)}`;
  if (arch.id === 'granny') return `${rng.pick(FIRST_NAMES.slice(0, 12))} ${rng.pick(PATRONYMICS)}`;
  if (arch.id === 'lawyer' || arch.id === 'biz')
    return `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAME_INITIALS)}`;
  return rng.chance(0.5)
    ? `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAME_INITIALS)}`
    : `${rng.pick(FIRST_NAMES)} ${rng.pick(PATRONYMICS)}`;
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

/** Сколько процедурных обращений в ночи. */
export function ticketsForNight(night: number): number {
  const base = [0, 4, 5, 6, 6, 7, 7, 5][night] ?? 5;
  const diff = store.s.difficulty;
  const n = diff === 'cozy' ? Math.max(3, base - 1) : diff === 'hardcore' ? base + 2 : base;
  return Math.max(3, Math.round(n * nightEvents.tickets() * career.ticketsMul()));
}

export { PROBLEMS };
