/**
 * Симуляция клиента: таймер терпения, доверие, готовность уйти, память о прошлом.
 *
 * Терпение тикает быстрее при высокой агрессии и при низком доверии — так
 * ведут себя реальные очереди: злой клиент «сгорает» за половину нормы.
 */
import { bus, EV } from '../engine/bus';
import { store } from '../engine/state';
import type { ClientPersona, ClientOutcome } from '../narrative/types';

export interface LiveClient {
  persona: ClientPersona;
  trust: number;
  aggression: number;
  patienceLeft: number;
  patienceTotal: number;
  /** клиент уже уходил/жаловался раньше */
  memory: ClientOutcome[];
  ticking: boolean;
}

export function spawnClient(p: ClientPersona): LiveClient {
  const prev = store.s.outcomes[p.id];
  let trust = p.trust;
  let aggression = p.aggression;
  // память: если в прошлый раз ушёл или пожаловался — приходит хуже
  if (prev === 'complaint') {
    trust -= 22;
    aggression += 25;
  } else if (prev === 'abandoned' || prev === 'resolvedSlow') {
    trust -= 12;
    aggression += 14;
  } else if (prev === 'thanks') {
    trust += 14;
    aggression -= 10;
  }
  // сложность
  if (store.s.difficulty === 'hardcore') {
    aggression += 12;
    trust -= 8;
  } else if (store.s.difficulty === 'cozy') {
    aggression -= 12;
    trust += 8;
  }
  trust = clamp(trust, 0, 100);
  aggression = clamp(aggression, 0, 100);

  const total = patienceFor(p, aggression, trust);
  return {
    persona: p,
    trust,
    aggression,
    patienceLeft: total,
    patienceTotal: total,
    memory: prev ? [prev] : [],
    ticking: false,
  };
}

export function patienceFor(p: ClientPersona, aggression: number, trust: number): number {
  if (p.patience >= 900) return 0; // «не уходит никогда» (боссы, боты, коллеги)
  const aggMul = 1 - (aggression / 100) * 0.55;
  const trustMul = 0.72 + (trust / 100) * 0.5;
  const diffMul = store.s.difficulty === 'hardcore' ? 0.75 : store.s.difficulty === 'cozy' ? 1.45 : 1;
  return Math.max(12, Math.round(p.patience * aggMul * trustMul * diffMul));
}

/** Обновить терпение после реплики: тёплый ответ возвращает немного времени. */
export function reactToChoice(c: LiveClient, trustDelta: number): void {
  c.trust = clamp(c.trust + trustDelta, 0, 100);
  if (c.patienceTotal <= 0) return;
  if (trustDelta > 0) c.patienceLeft = Math.min(c.patienceTotal, c.patienceLeft + trustDelta * 0.9);
  else c.patienceLeft = Math.max(0, c.patienceLeft + trustDelta * 1.4);
}

export function willChurn(c: LiveClient): boolean {
  if (c.persona.churnAt < 0) return false;
  return c.trust <= c.persona.churnAt;
}

export class PatienceTimer {
  private handle: number | null = null;
  private last = 0;

  start(c: LiveClient, onTick: (left: number, total: number) => void, onExpire: () => void): void {
    this.stop();
    if (c.patienceTotal <= 0) {
      onTick(0, 0);
      return;
    }
    c.ticking = true;
    this.last = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = (now - this.last) / 1000;
      this.last = now;
      c.patienceLeft = Math.max(0, c.patienceLeft - dt);
      onTick(c.patienceLeft, c.patienceTotal);
      if (c.patienceLeft <= 0) {
        this.stop();
        c.ticking = false;
        onExpire();
        return;
      }
      this.handle = requestAnimationFrame(step);
    };
    this.handle = requestAnimationFrame(step);
  }

  pause(): void {
    if (this.handle !== null) {
      cancelAnimationFrame(this.handle);
      this.handle = null;
    }
  }

  resume(): void {
    this.last = performance.now();
  }

  stop(): void {
    if (this.handle !== null) {
      cancelAnimationFrame(this.handle);
      this.handle = null;
    }
  }
}

export function recordOutcome(clientId: string, outcome: ClientOutcome): void {
  store.s.outcomes[clientId] = outcome;
  const st = store.curStat();
  st.handled++;
  switch (outcome) {
    case 'resolved':
      st.resolved++;
      break;
    case 'resolvedSlow':
      st.resolved++;
      break;
    case 'escalated':
      st.escalated++;
      break;
    case 'abandoned':
      st.abandoned++;
      break;
    case 'complaint':
      st.complaints++;
      break;
    case 'thanks':
      st.resolved++;
      st.thanks++;
      break;
  }
  bus.emit(EV.clientResolved, { clientId, outcome });
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
