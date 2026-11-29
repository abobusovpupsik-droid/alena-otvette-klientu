/**
 * Процедурные обращения.
 *
 * Сборка: архетип (манера) × неисправность (загадка) × причуды (шум).
 * Загадка всегда решаема: улика в тексте, ответ — в таблице Свода.
 * Это и есть «не прям сложно, но и не прям легко»: правильный вариант
 * ничем не подписан, его надо вычислить и сверить с документом.
 *
 * Переменный график подкрепления: иногда вместо обычного клиента приходит
 * редкий — «автоматическая заявка», «кажется, не туда», фишер или странный.
 */
import { Rng } from '../engine/rng';
import { store } from '../engine/state';
import { nightEvents } from './events';
import {
  ARCHETYPES,
  FIRST_NAMES,
  HANDLES,
  PATRONYMICS,
  PROBLEMS,
  QUIRKS,
  SURNAME_INITIALS,
  WEIRD_LINES,
  type Archetype,
  type ProblemDef,
} from '../data/archetypes';

export interface GenOption {
  text: string;
  /** правильное решение */
  correct?: boolean;
  /** уточняющий вопрос — ведёт ко второй стадии */
  probe?: boolean;
  /** грубость */
  rude?: boolean;
  /** передать старшему */
  escalate?: boolean;
  /** закрыть диалог */
  close?: boolean;
  /** не по делу, но по-человечески */
  warm?: boolean;
  /** шутка */
  joke?: boolean;
  /** редкая реплика (видна при условиях) */
  rare?: boolean;
}

export interface GenTicket {
  id: string;
  name: string;
  handle: string;
  archetype: Archetype;
  problem: ProblemDef;
  topic: string;
  aggression: number;
  patience: number;
  trust: number;
  /** сообщения первой стадии */
  opening: string[];
  /** какие из них можно записать в блокнот */
  notes: (null | { id: string; cat: 'people' | 'absurd' | 'fear' | 'system' | 'warm' })[];
  noteFor(i: number): { id: string; cat: 'people' | 'absurd' | 'fear' | 'system' | 'warm' } | null;
  /** реакция на уточняющий вопрос */
  probeLines: string[];
  /** варианты первой стадии */
  stage1: GenOption[];
  /** варианты второй стадии */
  stage2: GenOption[];
  thanks: string;
  angry: string;
  /** подпись в очереди */
  tag?: { text: string; cls?: 'hot' | 'vip' | 'sys' };
  weird: boolean;
}

function v(a: Archetype, s: string): string {
  return a.voice ? a.voice(s) : s;
}

export function generateTicket(rng: Rng, night: number, index: number): GenTicket {
  const weirdLevel = store.get('weird');
  const arch = pickArchetype(rng, night);
  const problem = pickProblem(rng, arch, night);

  const name = makeName(rng, arch);
  const handle = `@${rng.pick(HANDLES)}${rng.chance(0.4) ? rng.int(10, 99) : ''}`;

  // ── первая стадия: приветствие + улика + шум
  const opening: string[] = [];
  const notes: GenTicket['notes'] = [];
  const uid = `${night}_${index}_${rng.int(1000, 9999)}`;
  const push = (text: string, cat?: 'people' | 'absurd' | 'fear' | 'system' | 'warm'): void => {
    opening.push(text);
    notes.push(cat ? { id: `n_${uid}_${opening.length}`, cat } : null);
  };
  push(v(arch, rng.pick(arch.greet)));
  push(v(arch, rng.pick(problem.clues)));
  if (rng.chance(0.62)) push(v(arch, rng.pick(arch.filler)), 'people');
  if (rng.chance(0.34)) push(v(arch, rng.pick(QUIRKS)), 'absurd');
  const weird = weirdLevel > 40 && rng.chance(0.13);
  if (weird) push(rng.pick(WEIRD_LINES), 'fear');

  const probeLines: string[] = [v(arch, problem.probeAnswer)];
  if (rng.chance(0.34)) probeLines.push(v(arch, rng.pick(arch.filler)));

  // ── варианты
  const decoys = rng.shuffle(problem.decoys);

  const stage1: GenOption[] = rng.shuffle([
    { text: problem.probe, probe: true },
    { text: decoys[0], },
    { text: 'Перезагрузите, пожалуйста, оборудование и подождите десять минут.' },
    ...(rng.chance(0.55) ? [{ text: warmLine(rng, arch), warm: true }] : []),
    ...(rng.chance(0.4) ? [{ text: jokeLine(rng, problem), joke: true }] : []),
    ...(rng.chance(0.3) ? [{ text: 'Передаю обращение старшему оператору.', escalate: true }] : []),
  ]);

  const stage2: GenOption[] = rng.shuffle([
    { text: problem.fix, correct: true },
    { text: decoys[1] ?? decoys[0] },
    { text: decoys[2] ?? 'Перезагрузите оборудование.' },
    ...(rng.chance(0.45) ? [{ text: rudeLine(rng), rude: true }] : []),
    ...(rng.chance(0.35) ? [{ text: 'Передаю обращение старшему оператору.', escalate: true }] : []),
    ...(rng.chance(0.22)
      ? [{ text: 'Спасибо за обращение. Оцените, пожалуйста, качество обслуживания.', close: true }]
      : []),
  ]);

  // сложность по ночам: к финалу пустышек больше, а подсказок меньше
  if (night >= 4 && stage1.length < 6) stage1.push({ text: decoys[3] ?? decoys[0] });

  const diff = store.s.difficulty;
  const patMul = diff === 'hardcore' ? 0.74 : diff === 'cozy' ? 1.5 : 1;
  const nightMul = 1 - Math.min(0.3, (night - 1) * 0.055);

  return {
    id: `gen_${night}_${index}_${rng.int(1000, 9999)}`,
    name,
    handle,
    archetype: arch,
    problem,
    topic: problem.topic,
    aggression: clamp((arch.aggression + rng.int(-10, 14) + (night - 1) * 3) * nightEvents.aggression(), 0, 100),
    patience: Math.round(arch.patience * patMul * nightMul * nightEvents.patience()),
    trust: clamp(arch.trust + rng.int(-10, 10), 0, 100),
    opening,
    notes,
    noteFor(i: number) {
      return notes[i] ?? null;
    },
    probeLines,
    stage1,
    stage2,
    thanks: v(arch, rng.pick(arch.thanks)),
    angry: v(arch, rng.pick(arch.angry)),
    tag: arch.tag,
    weird,
  };
}

function pickArchetype(rng: Rng, night: number): Archetype {
  // «автоматические заявки» и фишеры редки, но к финалу чаще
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

function pickProblem(rng: Rng, arch: Archetype, night: number): ProblemDef {
  let pool = PROBLEMS.filter((p) => {
    if (p.id === 'phish') return night >= 2;
    if (p.id === 'guest') return arch.id === 'biz';
    if (p.id === 'wrong') return arch.id === 'granny' || arch.id === 'poet';
    if (p.id === 'recalc' || p.id === 'tariff') return arch.id !== 'teen';
    return true;
  });
  if (arch.id === 'bot') pool = PROBLEMS.filter((p) => p.cat === 'tech');
  if (arch.id === 'lawyer') pool = PROBLEMS.filter((p) => p.cat === 'money');
  return rng.pick(pool.length ? pool : PROBLEMS);
}

function makeName(rng: Rng, arch: Archetype): string {
  if (arch.id === 'teen') return `${rng.pick(['кирюха', 'даня', 'мишап', 'тимыч', 'лёха', 'соня', 'вика'])}_${rng.int(2006, 2013)}`;
  if (arch.id === 'bot') return `МОНИТОРИНГ-${rng.int(100, 999)}`;
  if (arch.id === 'granny') return `${rng.pick(FIRST_NAMES.slice(0, 12))} ${rng.pick(PATRONYMICS)}`;
  if (arch.id === 'lawyer' || arch.id === 'biz')
    return `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAME_INITIALS)}`;
  if (arch.id === 'phish' as string) return 'Служба безопасности';
  return rng.chance(0.5)
    ? `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAME_INITIALS)}`
    : `${rng.pick(FIRST_NAMES)} ${rng.pick(PATRONYMICS)}`;
}

function warmLine(rng: Rng, arch: Archetype): string {
  const pool = [
    'Я с вами, пока не разберёмся. Давайте по шагам.',
    'Понимаю, это бесит. Сейчас посмотрю, что у вас на линии.',
    'Вы не виноваты, такое бывает чаще, чем кажется.',
    'Давайте без официоза. Что видите на экране прямо сейчас?',
  ];
  if (arch.id === 'granny') pool.push('Не торопитесь, я подожду. Расскажите своими словами.');
  if (arch.id === 'caps') pool.push('Я прочитала всё. Правда всё. Остаюсь с вами до конца.');
  return rng.pick(pool);
}

function jokeLine(rng: Rng, p: ProblemDef): string {
  const pool: Record<string, string[]> = {
    los: ['Красная лампочка — это роутер так показывает, что ему тоже тяжело.'],
    e651: ['651 — это не ошибка, это номер трамвая, который вас объехал.'],
    e691: ['691 — самая честная ошибка в системе. Она прямо говорит, в чём дело.'],
    loop: ['Если кабель идёт из роутера в роутер, он разговаривает сам с собой. Я понимаю его как никто.'],
    guest: ['Гостевая сеть называется гостевой, потому что в гостях ничего нельзя трогать.'],
    crc: ['Восемь мегабит на тарифе сто — это не связь, это намёк.'],
    ntp: ['У вашего роутера 2014 год. Технически он ещё не знает, что всё будет так.'],
    tariff: ['250 рублей — это ровно та сумма, на которую никто не идёт разбираться. Расчёт точный.'],
    recalc: ['Двенадцать дней без интернета — это не аварийный период, это отпуск.'],
    sub: ['Подписка подключилась сама. Единственное, что в нашей системе работает автоматически.'],
    wrong: ['Вы попали в поддержку интернета. Но раз уж зашли — давайте чем-нибудь помогу.'],
    phish: ['Служба безопасности, которая пишет из мессенджера. Это даже мило.'],
  };
  return rng.pick(pool[p.id] ?? ['Бывает хуже. Не сильно, но бывает.']);
}

function rudeLine(rng: Rng): string {
  return rng.pick([
    'В инструкции к устройству это написано на первой странице.',
    'Если бы вы прочли сообщение на экране, мы бы уже закончили.',
    'Это не наша зона ответственности.',
    'Я повторяю третий раз.',
  ]);
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

/** Сколько процедурных обращений в ночи. */
export function ticketsForNight(night: number): number {
  const base = [0, 4, 5, 6, 6, 7, 7, 5][night] ?? 5;
  const diff = store.s.difficulty;
  const n = diff === 'cozy' ? Math.max(3, base - 1) : diff === 'hardcore' ? base + 2 : base;
  return Math.max(3, Math.round(n * nightEvents.tickets()));
}
