import type { Dialogue } from '../types';
import { NIGHT0 } from './night0';
import { SHIFT1 } from './night1';
import { SHIFT2 } from './night2';
import { SHIFT3 } from './night3';
import { SHIFT4 } from './night4';
import { NIGHT5 } from './night5';
import { NIGHT6 } from './night6';
import { SHIFT5 as NIGHT7 } from './night7';
import { REGULARS } from './regulars';

/** Сюжетный костяк: семь ночей. Между якорями режиссёр вставляет процедурные обращения. */
export const ALL_DIALOGUES: Dialogue[] = [
  ...NIGHT0,
  ...SHIFT1,
  ...SHIFT2,
  ...SHIFT3,
  ...SHIFT4,
  ...NIGHT5,
  ...NIGHT6,
  ...NIGHT7,
  ...REGULARS,
];

export function dialoguesForNight(n: number): Dialogue[] {
  return ALL_DIALOGUES.filter((d) => d.shift === n);
}

export function dialogueById(id: string): Dialogue | undefined {
  return ALL_DIALOGUES.find((d) => d.id === id);
}
