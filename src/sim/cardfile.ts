/**
 * Картотека абонентов.
 *
 * Кого Алёна встретила за ночь, с чем приходили и чем кончилось. Для неё
 * это рабочая память: постоянные возвращаются, и помнить их выгодно.
 * Для игрока — коллекция, которая заполняется сама и показывает, сколько
 * людей прошло через линию, пока он смотрел на показатели.
 */
import { store } from '../engine/state';
import type { ClientOutcome } from '../narrative/types';

export interface CardEntry {
  id: string;
  name: string;
  topic: string;
  visits: number;
  lastOutcome: ClientOutcome;
  lastNight: number;
  regular: boolean;
  /** одна строка про человека: какой он и что было на кону */
  trait?: string;
}

const KEY = 'alena.cardfile.v1';

class CardFile {
  cards: CardEntry[] = [];

  load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      this.cards = raw ? (JSON.parse(raw) as CardEntry[]) : [];
    } catch {
      this.cards = [];
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.cards.slice(-250)));
    } catch {
      /* ignore */
    }
  }

  note(
    id: string,
    name: string,
    topic: string,
    outcome: ClientOutcome,
    regular: boolean,
    trait?: string,
  ): void {
    const ex = this.cards.find((c) => c.id === id);
    if (ex) {
      ex.visits++;
      ex.lastOutcome = outcome;
      ex.lastNight = store.s.shift;
      ex.topic = topic;
      if (trait) ex.trait = trait;
    } else {
      this.cards.push({
        id,
        name,
        topic,
        visits: 1,
        lastOutcome: outcome,
        lastNight: store.s.shift,
        regular,
        trait,
      });
    }
    this.save();
  }

  count(): number {
    return this.cards.length;
  }

  regulars(): CardEntry[] {
    return this.cards.filter((c) => c.regular).sort((a, b) => b.visits - a.visits);
  }

  others(): CardEntry[] {
    return this.cards.filter((c) => !c.regular).sort((a, b) => b.lastNight - a.lastNight);
  }

  stats(): Record<ClientOutcome, number> {
    const r = {
      resolved: 0,
      resolvedSlow: 0,
      escalated: 0,
      abandoned: 0,
      complaint: 0,
      thanks: 0,
    } as Record<ClientOutcome, number>;
    for (const c of this.cards) r[c.lastOutcome]++;
    return r;
  }

  wipe(): void {
    this.cards = [];
    this.save();
  }
}

export const cardfile = new CardFile();
