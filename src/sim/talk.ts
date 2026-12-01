/**
 * Что сказать прямо сейчас.
 *
 * Мост между банком правил и разговором: собирает контекст (кто на
 * линии, что уже случилось, какая ночь, что на приёмнике, какой подход)
 * и возвращает готовую реплику — уже в манере речи этого человека и в
 * его роде.
 *
 * Весь смысл в контексте. Чем больше фактов приносит запрос, тем точнее
 * находится фраза: уставшему вахтовику в четыре утра после второго
 * промаха достанется не та же строка, что бодрому студенту в полночь.
 */
import { store } from '../engine/state';
import type { Rng } from '../engine/rng';
import { LineBank } from './lines';
import { LINE_RULES } from '../data/lines';
import { approach } from './approach';
import { dial } from './stations';
import { nightEvents } from './events';
import type { GenTicket } from './generator';
import type { Persona } from './persona';
import type { Facts } from './lines';

export const bank = new LineBank(LINE_RULES);

/** Снимок обстоятельств разговора. */
export interface TalkCtx {
  /** сколько проверок уже потрачено */
  probes?: number;
  /** какая по счёту попытка ответить */
  attempts?: number;
  /** какой инструмент только что сработал */
  tool?: string;
  /** возвращался ли этот человек */
  repeat?: boolean;
}

function facts(t: GenTicket, c: TalkCtx): Facts {
  const ev = nightEvents.current[0];
  return {
    temper: t.persona.temper.id,
    voice: t.persona.voice.id,
    stake: t.persona.stake.id,
    comp: t.persona.comp.id,
    group: t.group,
    special: t.special?.id ?? 'none',
    night: store.s.shift,
    late: store.s.clockMin >= 240,
    app: approach.current?.id ?? 'none',
    station: dial.current.id,
    event: ev?.id ?? 'none',
    trust: Math.round(store.get('trust')),
    stress: Math.round(store.get('stress')),
    weird: Math.round(store.get('weird')),
    probes: c.probes ?? t.used.size,
    attempts: c.attempts ?? 0,
    tool: c.tool ?? 'none',
    repeat: c.repeat ?? false,
  };
}

/**
 * Реплика по теме. Возвращает null, если ничего не подошло, — вызывающий
 * код решает, промолчать или взять свою запасную строку.
 */
export function line(topic: string, t: GenTicket, c: TalkCtx = {}): string | null {
  const r = bank.speak(topic, facts(t, c), store.s.rng);
  if (!r) return null;
  return t.persona.say(r.text, store.s.rng);
}

/** То же, но с гарантией: если правил не нашлось, вернётся запасная строка. */
export function lineOr(topic: string, t: GenTicket, fallback: string, c: TalkCtx = {}): string {
  return line(topic, t, c) ?? fallback;
}

/**
 * Приветствие подбирается до того, как обращение существует, — поэтому
 * контекст собирается прямо из персоны.
 */
export function greetFor(p: Persona, night: number, rng: Rng, repeat = false): string | null {
  const ev = nightEvents.current[0];
  const r = bank.speak(
    'greet',
    {
      temper: p.temper.id,
      voice: p.voice.id,
      stake: p.stake.id,
      comp: p.comp.id,
      night,
      late: store.s.clockMin >= 240,
      app: approach.current?.id ?? 'none',
      station: dial.current.id,
      event: ev?.id ?? 'none',
      weird: Math.round(store.get('weird')),
      trust: Math.round(store.get('trust')),
      stress: Math.round(store.get('stress')),
      repeat,
      probes: 0,
      attempts: 0,
      tool: 'none',
      group: 'none',
      special: 'none',
    },
    rng,
  );
  return r ? p.say(r.text, rng) : null;
}

export function newNight(): void {
  bank.newNight();
}

export function newTicket(): void {
  bank.newTicket();
}
