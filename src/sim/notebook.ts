/**
 * Блокнот.
 *
 * Алёна делает свою игру. Поэтому всё, что ночью говорят люди, для неё —
 * одновременно проблема и материал. Записанная реплика идёт в блокнот,
 * блокнот переживает перезапуск, и от того, что в нём накопилось,
 * зависит, какая игра у неё в итоге получится.
 *
 * Механически это слой «награда за исследование»: быстро закрыть обращение
 * выгодно по показателям, но тогда реплику не услышишь и не запишешь.
 */
import { store } from '../engine/state';
import { bus, EV } from '../engine/bus';
import { habits } from './habits';

export type NoteCat = 'people' | 'absurd' | 'fear' | 'system' | 'warm';

export interface Note {
  id: string;
  text: string;
  cat: NoteCat;
  /** кто сказал */
  from: string;
  night: number;
}

export const CAT_LABEL: Record<NoteCat, string> = {
  people: 'про людей',
  absurd: 'абсурд',
  fear: 'страх',
  system: 'система',
  warm: 'тепло',
};

export const CAT_COLOR: Record<NoteCat, string> = {
  people: '#19e3ff',
  absurd: '#c9ff2e',
  fear: '#9d5cff',
  system: '#ff2d78',
  warm: '#ffb02e',
};

const KEY = 'alena.notebook.v1';

class Notebook {
  notes: Note[] = [];

  load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      this.notes = raw ? (JSON.parse(raw) as Note[]) : [];
    } catch {
      this.notes = [];
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.notes.slice(-400)));
    } catch {
      /* ignore */
    }
  }

  has(id: string): boolean {
    return this.notes.some((n) => n.id === id);
  }

  add(n: Omit<Note, 'night'>): boolean {
    if (this.has(n.id)) return false;
    this.notes.push({ ...n, night: store.s.shift });
    this.save();
    store.add('stress', -habits.noteRelief());
    store.flag(`note.${n.cat}`);
    bus.emit(EV.toast, { text: `Записано в блокнот · ${CAT_LABEL[n.cat]}`, icon: '✎', kind: 'good' });
    bus.emit('notebook:changed');
    return true;
  }

  count(): number {
    return this.notes.length;
  }

  byCat(): Record<NoteCat, number> {
    const r: Record<NoteCat, number> = { people: 0, absurd: 0, fear: 0, system: 0, warm: 0 };
    for (const n of this.notes) r[n.cat]++;
    return r;
  }

  dominant(): NoteCat | null {
    const b = this.byCat();
    let best: NoteCat | null = null;
    let v = 0;
    for (const k of Object.keys(b) as NoteCat[]) if (b[k] > v) ((v = b[k]), (best = k));
    return v >= 3 ? best : null;
  }

  /** Какая игра получилась у Алёны — зависит от того, что она слушала. */
  verdict(): { title: string; line: string } {
    const n = this.count();
    if (n === 0)
      return {
        title: 'ничего',
        line: 'Блокнот пустой. Прототип так и остался папкой с названием «новый проект».',
      };
    const d = this.dominant();
    if (n < 8)
      return {
        title: 'заготовка',
        line: `В блокноте ${n} ${plural(n, 'реплика', 'реплики', 'реплик')}. Хватило на вертикальный срез: одна сцена, один клиент, одна кнопка «отправить».`,
      };
    const by: Record<NoteCat, { title: string; line: string }> = {
      people: {
        title: '«Линия»',
        line: 'Игра получилась про людей: сорок коротких разговоров, в каждом человек говорит не то, что имеет в виду. Её хвалят за диалоги и ругают за то, что в ней нечего делать.',
      },
      absurd: {
        title: '«Опаньки»',
        line: 'Игра получилась смешной: абонент просит починить подстаканник, кот отправляет четыреста букв «ж», мужик тянет телефонный провод через шоссе. Её разбирают на клипы.',
      },
      fear: {
        title: '«Смена»',
        line: 'Игра получилась страшной: пустая очередь, двенадцатый стул, индикатор «печатает…», который горит с твоей стороны. Её проходят ночью и потом не могут объяснить, что это было.',
      },
      system: {
        title: '«Свод»',
        line: 'Игра получилась про устройство: сто двадцать правил, которые противоречат друг другу, и ни одного способа исполнить все. Её называют душной и переигрывают по четыре раза.',
      },
      warm: {
        title: '«Чайник»',
        line: 'Игра получилась тёплой: ночь, четыре человека, кот и чайник в четыре утра. Ничего не происходит. Её ставят в подборки «во что поиграть, когда плохо».',
      },
    };
    return d ? by[d] : {
      title: '«Ночная»,',
      line: `Игра получилась разной — в блокноте ${n} реплик из всех ночей, и ни одна тема не перевесила. Получилось сбивчиво и живо.`,
    };
  }

  wipe(): void {
    this.notes = [];
    this.save();
  }
}

function plural(n: number, a: string, b: string, c: string): string {
  const x = n % 10;
  const y = n % 100;
  if (x === 1 && y !== 11) return a;
  if (x >= 2 && x <= 4 && (y < 10 || y >= 20)) return b;
  return c;
}

export const notebook = new Notebook();
