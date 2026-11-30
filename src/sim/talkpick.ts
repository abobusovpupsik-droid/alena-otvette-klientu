/**
 * Подбор реплики под собеседника.
 *
 * Кнопка одна, а слова разные: сперва ищем то, что написано именно под
 * этот нрав, эти обстоятельства или этот уровень знаний, и только если
 * ничего нет — берём общую фразу. Из-за этого «Поддержать» с бабушкой и
 * «Поддержать» с юристом звучат по-разному, хотя кнопка та же.
 */
import type { Rng } from '../engine/rng';
import type { Persona } from './persona';
import {
  ADMIT_REPLY,
  EXPLAIN_REPLY,
  INTERJECTIONS,
  TALK_POOLS,
  type TalkLine,
  type TalkMode,
} from '../data/talk';

/** Насколько реплика «про этого человека». 0 — не подходит вовсе. */
function fit(l: TalkLine, p: Persona, night: number): number {
  if ((l.fromNight ?? 1) > night) return 0;
  let score = 1;
  const targeted = !!(l.temper || l.stake || l.comp);
  if (l.temper) {
    if (!l.temper.includes(p.temper.id)) return 0;
    score += 4;
  }
  if (l.stake) {
    if (!l.stake.includes(p.stake.id)) return 0;
    score += 4;
  }
  if (l.comp) {
    if (!l.comp.includes(p.comp.id)) return 0;
    score += 3;
  }
  // общие фразы не должны вытесняться совсем — иначе исчезнет разнообразие
  return targeted ? score : 1.6;
}

function weighted(pool: TalkLine[], p: Persona, rng: Rng, night: number): string {
  const bag: string[] = [];
  for (const l of pool) {
    const w = Math.round(fit(l, p, night) * 2);
    for (let i = 0; i < w; i++) bag.push(l.text);
  }
  if (!bag.length) return pool[0]?.text ?? '…';
  return rng.pick(bag);
}

export function pickTalk(mode: TalkMode, p: Persona, rng: Rng, night: number): string {
  return weighted(TALK_POOLS[mode], p, rng, night);
}

/** Чем абонент отвечает на «Объяснить». */
export function explainReply(p: Persona, rng: Rng): string {
  const pool = EXPLAIN_REPLY[p.temper.id] ?? ['Понял.', 'Ладно, слушаю.'];
  return p.say(rng.pick(pool), rng);
}

/** Чем абонент отвечает на «Признаться». */
export function admitReply(p: Persona, rng: Rng): string {
  const pool = ADMIT_REPLY[p.temper.id] ?? ['Ясно.', 'Ну хорошо.'];
  return p.say(rng.pick(pool), rng);
}

/** Короткая вставка между проверками. */
export function interjection(p: Persona, rng: Rng, night: number): string {
  return p.say(weighted(INTERJECTIONS, p, rng, night), rng);
}

/**
 * Насколько сильно сработает «Объяснить» на этом нраве.
 * Дотошный и недоверчивый покупаются на метод, требовательный — нет.
 */
export function explainPower(p: Persona): number {
  const strong = ['pedant', 'suspicious', 'anxious', 'chatty'];
  const weak = ['demanding', 'hot', 'numb'];
  if (strong.includes(p.temper.id)) return 1.7;
  if (weak.includes(p.temper.id)) return 0.35;
  return 1;
}

/**
 * Насколько рискованно «Признаться». Больше единицы — выигрыш,
 * меньше нуля — разговор рушится.
 */
export function admitPower(p: Persona): number {
  const forgiving = ['guilty', 'anxious', 'pedant', 'suspicious', 'patient', 'chatty', 'tired'];
  const brutal = ['demanding', 'hot'];
  if (forgiving.includes(p.temper.id)) return 1.8;
  if (brutal.includes(p.temper.id)) return -1.4;
  return 0.5;
}

export type { TalkMode };
