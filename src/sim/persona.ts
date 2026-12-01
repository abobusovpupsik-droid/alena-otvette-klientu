/**
 * Сборка человека на том конце линии.
 *
 * Берём по одному значению с каждой оси, следим, чтобы связка «голос +
 * нрав + ставка + уровень» не совпала ни с одной из прошлого прогона, и
 * собираем из этого речь и правила. Подпись (`key`) — то, что уходит в
 * память прогонов: пока есть хоть одна свободная связка, повтора не будет.
 */
import type { Rng } from '../engine/rng';
import { roster } from './roster';
import {
  COMPS,
  CRACKS,
  gendered,
  FIRST_F,
  FIRST_M,
  HANDLE_PARTS_A,
  HANDLE_PARTS_B,
  HOOKS,
  PATR_F,
  PATR_M,
  STAKES,
  SURNAMES,
  TELLS,
  TEMPERS,
  VOICES,
  type Comp,
  type Crack,
  type Stake,
  type Tell,
  type Temper,
  type Voice,
} from '../data/personas';

export interface Persona {
  /** связка осей — её и запоминаем между прогонами */
  key: string;
  name: string;
  handle: string;
  voice: Voice;
  temper: Temper;
  stake: Stake;
  comp: Comp;
  tell: Tell;
  hook: string;
  /** противоречие, которое вылезает под давлением — один раз за разговор */
  crack: Crack;
  /** от этого зависит род в репликах и форма имени */
  female: boolean;
  tag?: { text: string; cls?: 'hot' | 'vip' | 'sys' };
  /** применить манеру речи и присказку */
  say(s: string, rng: Rng): string;
  /** применить манеру речи и род, без присказки */
  voiced(s: string): string;
  greet(rng: Rng): string;
  filler(rng: Rng): string;
  thanks(rng: Rng): string;
  angry(rng: Rng): string;
  stakeLine(rng: Rng): string;
  confuse(rng: Rng): string;
}

interface Bans {
  personas: Set<string>;
  names: Set<string>;
  cooling: Set<string>;
}

export function currentBans(): Bans {
  return {
    personas: roster.banned('persona'),
    names: roster.banned('name'),
    cooling: roster.cooling('persona'),
  };
}

/** Выбор по оси с учётом отвода прошлых прогонов и уже занятого в этой ночи. */
function axis<T extends { id: string }>(
  rng: Rng,
  pool: T[],
  usedHere: Set<string>,
  soften: (id: string) => number,
): T {
  const bag: T[] = [];
  for (const it of pool) {
    // внутри одной ночи одна и та же ось повторяется реже
    const repeat = usedHere.has(it.id) ? 0.3 : 1;
    const w = Math.max(1, Math.round(10 * soften(it.id) * repeat));
    for (let i = 0; i < w; i++) bag.push(it);
  }
  return rng.pick(bag);
}

const usedVoices = new Set<string>();
const usedTempers = new Set<string>();
const usedStakes = new Set<string>();

/** Новая ночь — внутринощные счётчики обнуляются. */
export function resetPersonaNight(): void {
  usedVoices.clear();
  usedTempers.clear();
  usedStakes.clear();
}

export function makePersona(rng: Rng, night: number): Persona {
  const bans = currentBans();
  const softness = (kind: 'persona') => (id: string) => roster.weight(kind, id);
  void softness;

  let voice!: Voice;
  let temper!: Temper;
  let stake!: Stake;
  let comp!: Comp;
  let key = '';

  const stakePool = STAKES.filter((s) => (s.fromNight ?? 1) <= night);

  // до двадцати попыток собрать связку, которой не было в прошлый прогон
  for (let attempt = 0; attempt < 20; attempt++) {
    voice = axis(rng, VOICES, usedVoices, () => 1);
    temper = axis(rng, TEMPERS, usedTempers, () => 1);
    if ((voice.avoidTemper ?? []).includes(temper.id) && attempt < 16) continue;
    stake = axis(rng, stakePool, usedStakes, () => 1);
    comp = pickComp(rng);
    key = `${voice.id}/${temper.id}/${stake.id}/${comp.id}`;
    if (bans.personas.has(key)) continue;
    if (bans.cooling.has(key) && attempt < 12) continue;
    break;
  }

  usedVoices.add(voice.id);
  usedTempers.add(temper.id);
  usedStakes.add(stake.id);

  const tell = rng.pick(TELLS);
  const female = rng.chance(0.5);
  const hook = gendered(rng.pick(HOOKS), female);
  const fitting = CRACKS.filter((c) => c.forTemper.includes(temper.id));
  const crackSrc = fitting.length ? rng.pick(fitting) : rng.pick(CRACKS);
  const crack: Crack = { ...crackSrc, line: gendered(crackSrc.line, female) };
  const name = makeName(rng, voice, temper, comp, bans.names, female);
  const handle = makeHandle(rng);

  roster.mark('persona', key);
  roster.mark('name', name);

  const sayRaw = (s: string, r: Rng): string => {
    const base = gendered(s, female);
    // присказка цепляется не к каждой фразе, иначе человек звучит как заевшая
    // кассета, и только к одиночному предложению — иначе она повисает в конце
    // абзаца и выглядит как опечатка
    const single = !/[.!?…]\s+\S/.test(base.trim().replace(/[.!?…]+$/, ''));
    const withTell = single && r.chance(0.34) ? tell.apply(base) : base;
    return voice.apply(withTell);
  };
  const voiced = (s: string): string => voice.apply(gendered(s, female));

  return {
    key,
    name,
    handle,
    female,
    voice,
    temper,
    stake,
    comp,
    tell,
    hook,
    crack,
    tag: stake.tag ?? (voice.id === 'auto' ? { text: 'АВТО', cls: 'sys' } : undefined),
    say: sayRaw,
    voiced,
    greet: (r) => voiced(r.pick(voice.greet)),
    filler: (r) => sayRaw(r.pick(temper.filler), r),
    thanks: (r) => voiced(r.pick(voice.thanks)),
    angry: (r) => voiced(r.pick(voice.angry)),
    stakeLine: (r) => sayRaw(r.pick(stake.lines), r),
    confuse: (r) => voiced(r.pick(comp.confuse)),
  };
}

function pickComp(rng: Rng): Comp {
  const bag: Comp[] = [];
  for (const c of COMPS) for (let i = 0; i < c.weight; i++) bag.push(c);
  return rng.pick(bag);
}

/**
 * Имя. Форма зависит от манеры и уровня: автоматика подписана номером,
 * «ничего не понимает» — по имени-отчеству, деловой регистр — фамилией.
 * Имена из прошлого прогона не выдаются.
 */
function makeName(
  rng: Rng,
  voice: Voice,
  temper: Temper,
  comp: Comp,
  banned: Set<string>,
  female: boolean,
): string {
  for (let i = 0; i < 24; i++) {
    const n = buildName(rng, voice, temper, comp, female);
    if (!banned.has(n) && !roster.seenThisRun('name', n)) return n;
  }
  return buildName(rng, voice, temper, comp, female);
}

function buildName(rng: Rng, voice: Voice, temper: Temper, comp: Comp, female: boolean): string {
  if (voice.id === 'auto') return `МОНИТОРИНГ-${rng.int(100, 999)}`;
  if (voice.id === 'lower' || voice.id === 'brackets') {
    if (rng.chance(0.5))
      return `${rng.pick(
        female ? ['соня', 'вика', 'катёна', 'настюха', 'ксю'] : ['кирюха', 'даня', 'мишап', 'тимыч', 'лёха', 'стас', 'руся'],
      )}_${rng.int(2004, 2013)}`;
  }
  const male = !female;
  const first = male ? rng.pick(FIRST_M) : rng.pick(FIRST_F);
  const patr = male ? rng.pick(PATR_M) : rng.pick(PATR_F);
  const surname = rng.pick(SURNAMES);
  const sf = male ? surname : feminize(surname);

  if (comp.id === 'zero' || voice.id === 'sweet') return `${first} ${patr}`;
  if (voice.id === 'clerk' || temper.id === 'pedant' || temper.id === 'demanding')
    return `${first} ${patr} ${sf}`;
  const r = rng.next();
  if (r < 0.34) return `${first} ${sf}`;
  if (r < 0.62) return `${first} ${patr}`;
  return `${first} ${sf[0]}.`;
}

function feminize(s: string): string {
  if (s.endsWith('ий') || s.endsWith('ый')) return s.slice(0, -2) + 'ая';
  if (s.endsWith('ь') || s.endsWith('я')) return s;
  if (/[аеёиоуыэюя]$/i.test(s)) return s;
  return s + 'а';
}

function makeHandle(rng: Rng): string {
  const a = rng.pick(HANDLE_PARTS_A);
  const b = rng.pick(HANDLE_PARTS_B);
  const tail = rng.chance(0.35) ? String(rng.int(2, 99)) : '';
  return `@${a}_${b}${tail}`;
}

const TEMPER_WORD: Record<string, string> = {
  patient: 'терпелив{ый|ая}',
  hot: 'вспыльчив{ый|ая}',
  anxious: 'тревожн{ый|ая}',
  numb: 'равнодушн{ый|ая}',
  pedant: 'дотошн{ый|ая}',
  guilty: 'извиняется за каждое слово',
  ironic: 'насмешлив{ый|ая}',
  demanding: 'требовательн{ый|ая}',
  chatty: 'разговорчив{ый|ая}',
  suspicious: 'недоверчив{ый|ая}',
  tired: 'уставш{ий|ая}',
};

/**
 * Одна строка про человека для картотеки.
 *
 * Не перечень свойств, а то единственное, что о нём можно пересказать:
 * какой он и что у него было на кону. Остальное — украшение.
 */
export function describePersona(p: Persona): string {
  const who = gendered(TEMPER_WORD[p.temper.id] ?? 'обычн{ый|ая}', p.female);
  const why = gendered(p.stake.lines[0], p.female);
  return `${who}, ${p.comp.label}. ${cap(why)}`;
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Сколько всего различимых людей умеет собрать генератор. */
export function personaSpace(): number {
  return VOICES.length * TEMPERS.length * STAKES.length * COMPS.length;
}

export type { Comp, Crack, Stake, Tell, Temper, Voice };
