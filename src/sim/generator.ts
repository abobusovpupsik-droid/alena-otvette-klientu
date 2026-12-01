/**
 * Процедурные обращения.
 *
 * Жалоба общая, подозреваемых несколько, отличить их можно только
 * инструментами. В финальном списке лежат настоящие решения всех
 * подозреваемых — ни одной выдуманной пустышки.
 *
 * Человек на том конце собирается из осей (см. sim/persona), неисправности
 * достаются из мешка без возврата, а всё выпавшее записывается в память
 * прогонов. Из-за этого вторая смена не повторяет первую: ни людей, ни
 * поломок, ни особых звонков.
 *
 * Уровень знаний абонента решает, врут ли показания с его стороны: у того,
 * кто «не разбирается», проверки устройства и сети часто возвращают туман,
 * и приходится идти другим путём. Это не штраф, а ещё одна развилка.
 */
import { Rng } from '../engine/rng';
import { store } from '../engine/state';
import { nightEvents } from './events';
import { career } from './career';
import { Bag, pickDistinct } from './bag';
import { roster } from './roster';
import { makePersona, resetPersonaNight, type Persona } from './persona';
import { greetFor, newNight as talkNewNight } from './talk';
import { SPECIALS, specialsForNight, type Special } from './specials';
import { QUIRKS, WEIRD_LINES } from '../data/archetypes';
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
  persona: Persona;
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
  /** особый звонок: ломает одно правило разговора */
  special?: Special;
  /** вторая неисправность — только у «двух в одном» */
  second?: ProblemDef;
  /** личная деталь, которая открывается тёплым разговором */
  hook: string;
  hookShown?: boolean;
  /** ставка: почему человек не спит */
  stakeLine: string;
  /** во сколько раз щедрее/скупее благодарность */
  payMul: number;
  kpiMul: number;
}

const GROUPS: SymptomGroup[] = ['nolink', 'slow', 'unstable', 'money', 'device', 'human'];

/** Мешки живут на протяжении ночи: внутри смены ничто не повторяется дважды. */
let problemBag: Bag<ProblemDef> | null = null;
let groupBag: Bag<{ id: SymptomGroup }> | null = null;
let specialQueue: Special[] = [];
let specialsIssued: Special[] = [];

/** Начало смены: новые мешки с отводом по прошлому прогону. */
export function beginNightPool(rng: Rng, night: number): void {
  resetPersonaNight();
  talkNewNight();
  problemBag = new Bag(PROBLEMS.slice(), {
    key: (p) => p.id,
    weight: (p) => Math.max(1, Math.round(10 * roster.weight('problem', p.id))),
  }).setAvoid(roster.banned('problem'));

  groupBag = new Bag(
    GROUPS.concat(night >= 3 ? (['weird'] as SymptomGroup[]) : []).map((id) => ({ id })),
    { key: (g) => g.id },
  );

  const n = specialsForNight(night);
  specialQueue = n
    ? pickDistinct(
        rng,
        SPECIALS.filter((s) => s.fromNight <= night),
        n,
        (s) => s.id,
        roster.banned('special'),
        (s) => Math.round(s.weight * (roster.cooling('special').has(s.id) ? 0.4 : 1) * 2),
      )
    : [];
  for (const s of specialQueue) roster.mark('special', s.id);
  specialsIssued = [];
}

/** Какие особые звонки сегодня дошли до линии — строка в разбор смены. */
export function specialsTonight(): Special[] {
  return specialsIssued.slice();
}

export function generateTicket(rng: Rng, night: number, index: number): GenTicket {
  if (!problemBag || !groupBag) beginNightPool(rng, night);
  const weirdLevel = store.get('weird');
  const persona = makePersona(rng, night);

  // ── группа жалобы → список подозреваемых → настоящая причина
  const g = groupBag!.take(rng, (x) => (x.id === 'weird' ? night >= 3 : true));
  const group: SymptomGroup = g?.id ?? 'nolink';
  const suspects = problemsInGroup(group).filter((p) => (p.id === 'phish' ? night >= 2 : true));
  const problem =
    problemBag!.take(rng, (p) => suspects.some((s) => s.id === p.id)) ?? rng.pick(suspects);
  roster.mark('problem', problem.id);

  // ── особый звонок достаётся не первому и не последнему обращению
  let special: Special | undefined;
  if (specialQueue.length && index > 0 && rng.chance(0.42)) {
    special = specialQueue.shift();
    if (special) specialsIssued.push(special);
  }

  let second: ProblemDef | undefined;
  if (special?.rules.doubleFault) {
    const other = GROUPS.filter((x) => x !== group);
    const pool = problemsInGroup(rng.pick(other));
    second = rng.pick(pool);
    roster.mark('problem', second.id);
  }

  const name = persona.name;
  const handle = persona.handle;

  // ── завязка: общая жалоба, которая подходит ко всем подозреваемым
  const opening: string[] = [];
  const notes: (NoteSpec | null)[] = [];
  const uid = `${night}_${index}_${rng.int(1000, 9999)}`;
  const push = (text: string, cat?: NoteSpec['cat']): void => {
    opening.push(text);
    notes.push(cat ? { id: `n_${uid}_${opening.length}`, cat } : null);
  };

  push(greetFor(persona, night, rng) ?? persona.greet(rng));
  if (special) for (const line of special.intro) push(persona.voiced(line), 'absurd');
  push(persona.say(rng.pick(SYMPTOMS[group]), rng));
  // ставка — главный источник давления: человек объясняет, что теряет
  if (rng.chance(0.72)) push(persona.stakeLine(rng), 'people');
  if (rng.chance(0.4)) push(persona.filler(rng), 'people');
  if (rng.chance(0.22)) push(persona.say(rng.pick(QUIRKS), rng), 'absurd');
  if (persona.comp.tip && rng.chance(0.65)) push(persona.say(rng.pick(persona.comp.tip), rng));
  if (special?.rules.honest) push(persona.voiced(`Дело в том, что ${lower(problem.fix)}`), 'system');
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
  const basePatience = Math.max(55, persona.temper.patience * persona.stake.patienceMul);

  return {
    id: `gen_${uid}`,
    name,
    handle,
    persona,
    problem,
    suspects,
    group,
    topic: problem.topic,
    aggression: clamp(
      (persona.temper.aggression + rng.int(-10, 14) + (night - 1) * 3) * nightEvents.aggression(),
      0,
      100,
    ),
    patience: Math.round(basePatience * patMul * nightMul * nightEvents.patience() * career.patienceMul()),
    trust: clamp(persona.temper.trust + rng.int(-10, 10), 0, 100),
    opening,
    notes,
    noteFor(i: number) {
      return notes[i] ?? null;
    },
    fixes,
    shrug: persona.confuse(rng),
    thanks: persona.thanks(rng),
    angry: persona.angry(rng),
    tag: persona.tag,
    weird,
    used: new Set<ToolId>(),
    special,
    second,
    hook: persona.hook,
    stakeLine: persona.stake.lines[0],
    payMul: persona.stake.payMul,
    kpiMul: persona.stake.kpiMul,
  };
}

/**
 * Что покажет инструмент на этом обращении.
 *
 * Показания устройства и сети идут через человека — значит, зависят от
 * того, что он умеет посмотреть. Линия, счёт и история приходят из системы
 * и всегда точны: в этом и смысл выбора, каким путём идти.
 */
export function runTool(t: GenTicket, id: ToolId, rng?: Rng): string {
  const viaHuman = id === 'device' || id === 'net';
  if (viaHuman && rng && rng.next() < t.persona.comp.fog) return t.persona.confuse(rng);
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

function lower(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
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
