/**
 * Карьера: то, что остаётся между прохождениями.
 *
 * Исследование роглайтов даёт два вывода, которые здесь и реализованы.
 * Первый: тяжёлая мета-прогрессия вредит — если каждый забег профильтрован
 * прокачкой, играть «как получится» уже нельзя. Поэтому разряды не делают
 * Алёну сильнее, они меняют условия. Второй: после того как разблокировки
 * кончились, игру держит лестница сложности. Поэтому разрядов шесть,
 * и шестой не кончается.
 *
 * Испытания — это цели, которые видно заранее. Они не дают бонусов,
 * они открывают новые способы играть.
 */
import { store } from '../engine/state';
import { bus, EV } from '../engine/bus';

const KEY = 'alena.career.v1';

// ───────────────────────────── разряды

export interface Rank {
  n: number;
  title: string;
  /** что меняется на этом разряде и выше */
  rule: string;
  apply?: () => void;
}

export const RANKS: Rank[] = [
  { n: 1, title: 'Оператор без категории', rule: 'Обычные условия. Как в первый выход.' },
  {
    n: 2,
    title: 'Оператор третьей категории',
    rule: 'План по решению с первого контакта — 86 %. Премию платят только за него.',
  },
  {
    n: 3,
    title: 'Оператор второй категории',
    rule: 'Терпения у абонентов на 15 % меньше. Проверки стоят столько же.',
  },
  {
    n: 4,
    title: 'Оператор первой категории',
    rule: 'Отдел качества правит Свод каждую ночь. Таблицы тоже.',
  },
  {
    n: 5,
    title: 'Старший оператор',
    rule: 'Каждую ночь по два происшествия. Очередь длиннее на треть.',
  },
  {
    n: 6,
    title: 'Ночной диспетчер',
    rule: 'Жалобы считаются вдвое. Ошибка в диагнозе закрывает обращение сразу.',
  },
];

// ───────────────────────────── испытания

export interface Challenge {
  id: string;
  title: string;
  desc: string;
  /** что открывает */
  unlocks?: string;
  /** проверка по состоянию */
  test: () => boolean;
}

export const CHALLENGES: Challenge[] = [
  { id: 'c_first', title: 'Первая смена', desc: 'Доработать до 06:00 хотя бы раз', test: () => career.shiftsDone >= 1 },
  { id: 'c_week', title: 'Неделя', desc: 'Пройти все семь ночей', unlocks: 'разряд 2', test: () => career.runsDone >= 1 },
  { id: 'c_clean', title: 'Чистый диагноз', desc: 'Решить обращение с одной проверки', test: () => store.has('skill.clean_diag') },
  { id: 'c_nocomplaints', title: 'Без единой жалобы', desc: 'Пройти ночь, не получив ни одной жалобы', test: () => career.flags.has('ch.nocomplaints') },
  { id: 'c_allcodex', title: 'Прочитала всё', desc: 'Открыть главу XIII Свода', unlocks: 'привычка «Читать Свод до конца»', test: () => store.has('codex.final') },
  { id: 'c_notes20', title: 'Материал', desc: 'Собрать 20 реплик в блокнот', unlocks: 'блокнот в финале', test: () => career.flags.has('ch.notes20') },
  { id: 'c_notes60', title: 'Сценарий', desc: 'Собрать 60 реплик в блокнот', test: () => career.flags.has('ch.notes60') },
  { id: 'c_free', title: 'Три месяца', desc: 'Закончить неделю, собрав 42 000 ₽', test: () => career.flags.has('ch.free') },
  { id: 'c_debt', title: 'Минус', desc: 'Закончить неделю в долгу', test: () => career.flags.has('ch.debt') },
  { id: 'c_fired', title: 'По статье', desc: 'Получить финал с увольнением', test: () => career.flags.has('ch.fired') },
  { id: 'c_wolves', title: 'Промзона', desc: 'Выйти на улицу в четвёртом часу', test: () => career.flags.has('ch.wolves') },
  { id: 'c_bot', title: 'Один раз', desc: 'Спросить у Ласточки, как у неё дела', test: () => store.has('major.asked_twice') },
  { id: 'c_kirill', title: 'Место семь', desc: 'Довести линию Кирилла до конца', test: () => store.has('major.promise_kirill') },
  { id: 'c_arkady', title: 'Таблица', desc: 'Передать карту Аркадия дальше', test: () => store.has('major.arkady_map') },
  { id: 'c_all_regulars', title: 'Все свои', desc: 'Довести до конца четыре линии постоянных', test: () => career.flags.has('ch.regulars4') },
  { id: 'c_mini10', title: 'Руки помнят', desc: 'Закрыть 10 микрозадач подряд', unlocks: 'привычка «Горячие клавиши» с первой ночи', test: () => career.flags.has('ch.mini10') },
  { id: 'c_mini_all', title: 'Все задачи', desc: 'Хотя бы раз выиграть в каждой микрозадаче', test: () => career.miniWon.size >= 20 },
  { id: 'c_boss_spare', title: 'Договориться', desc: 'Пощадить противника в разборе', test: () => store.has('major.spared_legend') || store.has('major.ruslan_deal') },
  { id: 'c_boss_all', title: 'Все разборы', desc: 'Пройти все пять разборов', test: () => career.bosses.size >= 5 },
  { id: 'c_endings5', title: 'Пять финалов', desc: 'Открыть пять разных финалов', unlocks: 'режим «Бессменка»', test: () => career.endings.size >= 5 },
  { id: 'c_endings20', title: 'Двадцать финалов', desc: 'Открыть двадцать разных финалов', test: () => career.endings.size >= 20 },
  { id: 'c_endings40', title: 'Сорок финалов', desc: 'Открыть сорок разных финалов', test: () => career.endings.size >= 40 },
  { id: 'c_rank3', title: 'Вторая категория', desc: 'Пройти неделю на третьем разряде', test: () => career.maxRank >= 4 },
  { id: 'c_rank6', title: 'Ночной диспетчер', desc: 'Пройти неделю на шестом разряде', test: () => career.flags.has('ch.rank6') },
  { id: 'c_radio', title: 'Нас как минимум двое', desc: 'Дослушать ночной эфир до конца', test: () => store.has('radio.heard.r_last') },
  { id: 'c_cards30', title: 'Картотека', desc: 'Завести тридцать карточек абонентов', test: () => career.flags.has('ch.cards30') },
  { id: 'c_nowindow', title: 'Тишина на столе', desc: 'Пройти ночь, не дав окнам накопиться', test: () => career.flags.has('ch.nowindow') },
  { id: 'c_endless10', title: 'Бессменка: десять', desc: 'Удержать десять обращений подряд в бессменке', test: () => career.endlessBest >= 10 },
  { id: 'c_endless30', title: 'Бессменка: тридцать', desc: 'Удержать тридцать обращений подряд', unlocks: 'разряд 6 сразу', test: () => career.endlessBest >= 30 },
  { id: 'c_daily', title: 'Смена дня', desc: 'Пройти ночь на ежедневном сиде', test: () => career.flags.has('ch.daily') },
];

// ───────────────────────────── состояние карьеры

interface Saved {
  shiftsDone: number;
  runsDone: number;
  maxRank: number;
  endings: string[];
  bosses: string[];
  miniWon: string[];
  flags: string[];
  endlessBest: number;
  totalMinutes: number;
}

class Career {
  shiftsDone = 0;
  runsDone = 0;
  maxRank = 1;
  endings = new Set<string>();
  bosses = new Set<string>();
  miniWon = new Set<string>();
  flags = new Set<string>();
  endlessBest = 0;
  totalMinutes = 0;
  /** разряд текущего забега */
  rank = 1;
  /** режим текущего забега */
  mode: 'career' | 'endless' | 'daily' = 'career';

  load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Saved;
      this.shiftsDone = d.shiftsDone ?? 0;
      this.runsDone = d.runsDone ?? 0;
      this.maxRank = d.maxRank ?? 1;
      this.endings = new Set(d.endings ?? []);
      this.bosses = new Set(d.bosses ?? []);
      this.miniWon = new Set(d.miniWon ?? []);
      this.flags = new Set(d.flags ?? []);
      this.endlessBest = d.endlessBest ?? 0;
      this.totalMinutes = d.totalMinutes ?? 0;
    } catch {
      /* ignore */
    }
  }

  save(): void {
    try {
      const d: Saved = {
        shiftsDone: this.shiftsDone,
        runsDone: this.runsDone,
        maxRank: this.maxRank,
        endings: [...this.endings],
        bosses: [...this.bosses],
        miniWon: [...this.miniWon],
        flags: [...this.flags],
        endlessBest: this.endlessBest,
        totalMinutes: this.totalMinutes,
      };
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  }

  mark(f: string): void {
    if (this.flags.has(f)) return;
    this.flags.add(f);
    this.save();
    this.checkChallenges();
  }

  noteMini(id: string, ok: boolean): void {
    if (ok) {
      this.miniWon.add(id);
      this.save();
    }
  }

  noteBoss(id: string): void {
    this.bosses.add(id);
    this.save();
  }

  noteEnding(id: string): void {
    this.endings.add(id);
    this.runsDone++;
    if (this.rank >= this.maxRank && this.maxRank < RANKS.length) this.maxRank = this.rank + 1;
    if (this.rank >= 6) this.mark('ch.rank6');
    this.save();
    this.checkChallenges();
  }

  noteShift(): void {
    this.shiftsDone++;
    this.save();
  }

  done(id: string): boolean {
    return this.flags.has(`done.${id}`);
  }

  checkChallenges(): string[] {
    const fresh: string[] = [];
    for (const c of CHALLENGES) {
      if (this.done(c.id)) continue;
      let ok = false;
      try {
        ok = c.test();
      } catch {
        ok = false;
      }
      if (ok) {
        this.flags.add(`done.${c.id}`);
        fresh.push(c.id);
      }
    }
    if (fresh.length) {
      this.save();
      for (const id of fresh) {
        const c = CHALLENGES.find((x) => x.id === id)!;
        bus.emit(EV.toast, {
          text: `Испытание: ${c.title}${c.unlocks ? ` · открыто: ${c.unlocks}` : ''}`,
          icon: '★',
          kind: 'good',
          ms: 5200,
        });
      }
    }
    return fresh;
  }

  doneCount(): number {
    return CHALLENGES.filter((c) => this.done(c.id)).length;
  }

  // ─────────── влияние разряда на правила

  patienceMul(): number {
    return this.rank >= 3 ? 0.85 : 1;
  }
  ticketsMul(): number {
    return this.rank >= 5 ? 1.33 : 1;
  }
  complaintMul(): number {
    return this.rank >= 6 ? 2 : 1;
  }
  /** на шестом промах в диагнозе закрывает обращение сразу */
  oneShot(): boolean {
    return this.rank >= 6;
  }
  /** правки Свода каждую ночь */
  codexDrift(): boolean {
    return this.rank >= 4;
  }
  /** два происшествия за ночь */
  doubleEvents(): boolean {
    return this.rank >= 5;
  }

  rankTitle(n = this.rank): string {
    return RANKS[Math.min(RANKS.length, Math.max(1, n)) - 1].title;
  }

  endlessRecord(n: number): void {
    if (n > this.endlessBest) {
      this.endlessBest = n;
      this.save();
      this.checkChallenges();
    }
  }

  wipe(): void {
    this.shiftsDone = 0;
    this.runsDone = 0;
    this.maxRank = 1;
    this.endings.clear();
    this.bosses.clear();
    this.miniWon.clear();
    this.flags.clear();
    this.endlessBest = 0;
    this.totalMinutes = 0;
    this.save();
  }
}

export const career = new Career();
