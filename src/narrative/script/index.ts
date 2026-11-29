import type { Dialogue } from '../types';
import { SHIFT1 } from './shift1';
import { SHIFT2 } from './shift2';
import { SHIFT3 } from './shift3';
import { SHIFT4 } from './shift4';
import { SHIFT5 } from './shift5';

export const ALL_DIALOGUES: Dialogue[] = [...SHIFT1, ...SHIFT2, ...SHIFT3, ...SHIFT4, ...SHIFT5];

export function dialoguesForShift(n: number): Dialogue[] {
  return ALL_DIALOGUES.filter((d) => d.shift === n);
}

export function dialogueById(id: string): Dialogue | undefined {
  return ALL_DIALOGUES.find((d) => d.id === id);
}
