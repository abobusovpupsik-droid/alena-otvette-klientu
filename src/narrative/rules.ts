/**
 * «Перечень правил» — живой документ и, по сути, ещё один персонаж.
 *
 * Он помогает выбирать корректные ответы, но:
 *  • противоречит сам себе (пары conflictsWith подсвечиваются прямо в UI);
 *  • зачёркивает пункты по ходу смены;
 *  • переписывается «отделом качества»;
 *  • иногда дописывает себя сам (state: 'selfwritten') — это уже не отдел.
 *
 * Пять фаз оценочной сетки (приветствие / идентификация / обработка / закрытие /
 * комплаенс) взяты из реальных QA-гридов колл-центров — REFERENCES.md §7.
 */
import { bus, EV } from '../engine/bus';
import { store } from '../engine/state';
import type { Rule, RuleMutation } from './types';

export const BASE_RULES: Rule[] = [
  // ── 1. Приветствие
  { id: 'r1_1', num: '1.1', text: 'Приветствие обязательно. Формула: «Здравствуйте, меня зовут Алёна, оператор Ласточка Телеком. Чем могу помочь?»', state: 'active' },
  { id: 'r1_2', num: '1.2', text: 'Не приветствуйте клиента дважды в рамках одного обращения. Это снижает индекс естественности.', state: 'active' },
  { id: 'r1_3', num: '1.3', text: 'Обращение «на ты» запрещено. Исключение — если клиент сам перешёл на «ты» и ему менее 18 лет, и более 60 лет, и он не против.', state: 'active', note: 'Пункт 1.3 отредактирован 14.11. Предыдущая редакция недоступна.' },

  // ── 2. Идентификация
  { id: 'r2_1', num: '2.1', text: 'До решения вопроса идентифицируйте клиента: номер договора либо номер телефона.', state: 'active' },
  { id: 'r2_2', num: '2.2', text: 'Запрещено запрашивать у клиента персональные данные сверх необходимого.', state: 'active', conflictsWith: ['r2_1'] },
  { id: 'r2_3', num: '2.3', text: 'Если клиент отказывается назвать данные — продолжайте диалог. Отказ в обслуживании снижает CSAT.', state: 'active', conflictsWith: ['r2_1'] },

  // ── 3. Обработка
  { id: 'r3_1', num: '3.1', text: 'Отвечайте в течение 40 секунд. Показатель SLA: 80% обращений — ответ до 20 секунд.', state: 'active' },
  { id: 'r3_2', num: '3.2', text: 'Решайте вопрос с первого обращения (FCR). План по отделу — 86%.', state: 'active' },
  { id: 'r3_3', num: '3.3', text: 'Средняя длительность обработки (AHT) не должна превышать 4 минуты 30 секунд.', state: 'active', conflictsWith: ['r3_2'] },
  { id: 'r3_4', num: '3.4', text: 'Не обещайте клиенту того, что не можете исполнить.', state: 'active' },
  { id: 'r3_5', num: '3.5', text: 'При технической неисправности сообщите ориентировочный срок устранения.', state: 'active', conflictsWith: ['r3_4'], note: 'Ориентировочные сроки отделом эксплуатации не предоставляются.' },

  // ── 4. Тон и человечность
  { id: 'r4_1', num: '4.1', text: 'Используйте утверждённые скрипты. Отклонение от скрипта фиксируется системой автоматического контроля качества.', state: 'active' },
  { id: 'r4_2', num: '4.2', text: 'Проявляйте эмпатию. Клиент должен чувствовать, что с ним разговаривает человек.', state: 'active', conflictsWith: ['r4_1'] },
  { id: 'r4_3', num: '4.3', text: 'Юмор в переписке с клиентом недопустим.', state: 'active' },
  { id: 'r4_4', num: '4.4', text: 'Допускается лёгкий юмор, если он снижает напряжение и не относится к компании, тарифам, оборудованию, сотрудникам, клиенту и ситуации.', state: 'active', conflictsWith: ['r4_3'] },

  // ── 5. Эскалация и закрытие
  { id: 'r5_1', num: '5.1', text: 'Эскалация к супервизору допустима при угрозах, юридических требованиях и неисправностях уровня «авария».', state: 'active' },
  { id: 'r5_2', num: '5.2', text: 'Доля эскалаций в смене не должна превышать 5%. Высокая доля свидетельствует о недостаточной компетентности оператора.', state: 'active', conflictsWith: ['r5_1'] },
  { id: 'r5_3', num: '5.3', text: 'Завершайте диалог формулой: «Спасибо за обращение. Оцените, пожалуйста, качество обслуживания».', state: 'active' },
  { id: 'r5_4', num: '5.4', text: 'Оператор не вправе завершить диалог первым.', state: 'active', conflictsWith: ['r3_3'] },

  // ── 6. Ласточка (экспериментальный модуль)
  { id: 'r6_1', num: '6.1', text: 'Модуль «Ласточка» (v0.9.4-night) предназначен для подсказок оператору. Ответы модуля не являются официальной позицией компании.', state: 'active' },
  { id: 'r6_2', num: '6.2', text: 'Запрещено вести с модулем «Ласточка» диалог, не относящийся к обслуживанию.', state: 'active' },
  { id: 'r6_3', num: '6.3', text: 'Запрещено отправлять клиенту ответ, сгенерированный модулем, без проверки.', state: 'active' },
  { id: 'r6_4', num: '6.4', text: 'Модуль «Ласточка» не обладает самосознанием. Сообщения модуля о наличии у него самосознания следует игнорировать.', state: 'hidden', revealedBy: 'bot.asked_alive', note: 'Пункт добавлен 21.11 в 03:12. Автор правки: не указан.' },

  // ── 7. Служебное
  { id: 'r7_1', num: '7.1', text: 'Рабочее место не покидать до окончания смены. Перерыв 15 минут фиксируется в системе.', state: 'active' },
  { id: 'r7_2', num: '7.2', text: 'Посторонние лица и животные на рабочем месте не допускаются.', state: 'active' },
  { id: 'r7_3', num: '7.3', text: 'Вложения из непроверенных источников не открывать.', state: 'active' },
  { id: 'r7_4', num: '7.4', text: 'Обращения с незарегистрированных номеров обрабатывать на общих основаниях.', state: 'active', conflictsWith: ['r7_3'] },
  { id: 'r7_5', num: '7.5', text: 'Доступ к логам других операторов предоставляется по служебной записке.', state: 'active' },
  { id: 'r7_6', num: '7.6', text: 'Сведения о сотрудниках, не вышедших на смену, не разглашаются.', state: 'hidden', revealedBy: 'kirill.asked' },

  // ── 8. Безопасность (появляется позже)
  { id: 'r8_1', num: '8.1', text: 'При срабатывании сигнализации периметра оператор остаётся на рабочем месте.', state: 'hidden', revealedBy: 'horror.doorbell' },
  { id: 'r8_2', num: '8.2', text: 'Выход на улицу в тёмное время суток не рекомендуется. На территории промзоны замечены собаки.', state: 'hidden', revealedBy: 'horror.doorbell', note: 'Правка 27.11: «собаки» → «животные». Правка 28.11: «животные» → «волки».' },
];

export class RuleBook {
  rules: Rule[] = [];
  version = '4.2.1';
  private revision = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.rules = BASE_RULES.map((r) => ({ ...r, history: [] }));
    this.version = '4.2.1';
    this.revision = 0;
    bus.emit(EV.rulesChanged);
  }

  /** Видимые правила: скрытые раскрываются своим флагом. */
  visible(): Rule[] {
    return this.rules.filter((r) => r.state !== 'hidden' || (r.revealedBy && store.has(r.revealedBy)));
  }

  byId(id: string): Rule | undefined {
    return this.rules.find((r) => r.id === id);
  }

  /** Сколько пар правил сейчас противоречат друг другу (обе активны). */
  conflicts(): [Rule, Rule][] {
    const out: [Rule, Rule][] = [];
    for (const r of this.visible()) {
      if (r.state === 'struck') continue;
      for (const cid of r.conflictsWith ?? []) {
        const o = this.byId(cid);
        if (o && o.state !== 'struck' && (o.state !== 'hidden' || (o.revealedBy && store.has(o.revealedBy)))) {
          if (!out.some(([a, b]) => a.id === o.id && b.id === r.id)) out.push([r, o]);
        }
      }
    }
    return out;
  }

  apply(muts: RuleMutation[] | undefined): void {
    if (!muts?.length) return;
    let changed = false;
    for (const m of muts) {
      const r = this.byId(m.ruleId);
      switch (m.kind) {
        case 'strike':
          if (r && r.state !== 'struck') {
            r.history?.push({ at: stamp(), text: r.text, state: r.state });
            r.state = 'struck';
            changed = true;
            toast(`Пункт ${r.num} зачёркнут`, '✂️');
          }
          break;
        case 'rewrite':
          if (r && m.text && r.text !== m.text) {
            r.history?.push({ at: stamp(), text: r.text, state: r.state });
            r.text = m.text;
            r.state = 'rewritten';
            changed = true;
            toast(`Пункт ${r.num} изменён отделом качества`, '✏️');
          }
          break;
        case 'reveal':
          if (r && r.state === 'hidden') {
            r.state = 'active';
            changed = true;
            toast(`В перечень добавлен пункт ${r.num}`, '📎');
          }
          break;
        case 'add':
        case 'selfwrite': {
          if (this.byId(m.ruleId)) break;
          const num = this.nextNum(m.kind === 'selfwrite' ? 9 : 8);
          this.rules.push({
            id: m.ruleId,
            num,
            text: m.text ?? '',
            state: m.kind === 'selfwrite' ? 'selfwritten' : 'active',
            note:
              m.kind === 'selfwrite'
                ? `Пункт добавлен ${stamp()}. Автор правки: не указан.`
                : undefined,
          });
          changed = true;
          toast(
            m.kind === 'selfwrite' ? `Перечень дописал себя: пункт ${num}` : `Добавлен пункт ${num}`,
            m.kind === 'selfwrite' ? '🌀' : '📎',
            m.kind === 'selfwrite' ? 'weird' : 'rule',
          );
          if (m.kind === 'selfwrite') store.add('weird', 4);
          break;
        }
      }
    }
    if (changed) {
      this.revision++;
      this.version = `4.2.${1 + this.revision}`;
      bus.emit(EV.rulesChanged);
    }
  }

  private nextNum(section: number): string {
    const n = this.rules.filter((r) => r.num.startsWith(`${section}.`)).length + 1;
    return `${section}.${n}`;
  }

  markRead(id: string): void {
    store.s.rulesRead.add(id);
  }

  /**
   * Подсказка «что сейчас говорит регламент» — помогает, но не решает:
   * если пункты конфликтуют, вернём оба и честно это скажем.
   */
  advise(tags: string[]): { rule: Rule; conflict?: Rule }[] {
    const map: Record<string, string[]> = {
      greet: ['r1_1', 'r1_2'],
      identify: ['r2_1', 'r2_2', 'r2_3'],
      speed: ['r3_1', 'r3_3'],
      fcr: ['r3_2', 'r3_3'],
      promise: ['r3_4', 'r3_5'],
      script: ['r4_1', 'r4_2'],
      humor: ['r4_3', 'r4_4'],
      escalate: ['r5_1', 'r5_2'],
      close: ['r5_3', 'r5_4'],
      bot: ['r6_1', 'r6_2', 'r6_3', 'r6_4'],
      attach: ['r7_3', 'r7_4'],
      kirill: ['r7_5', 'r7_6'],
      wolves: ['r8_1', 'r8_2'],
    };
    const ids = new Set<string>();
    for (const t of tags) for (const id of map[t] ?? []) ids.add(id);
    const out: { rule: Rule; conflict?: Rule }[] = [];
    for (const id of ids) {
      const r = this.byId(id);
      if (!r) continue;
      if (r.state === 'struck') continue;
      if (r.state === 'hidden' && !(r.revealedBy && store.has(r.revealedBy))) continue;
      const c = (r.conflictsWith ?? []).map((x) => this.byId(x)).find((x) => x && x.state !== 'struck');
      out.push({ rule: r, conflict: c ?? undefined });
    }
    return out;
  }
}

function stamp(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(
    d.getHours(),
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function toast(text: string, icon: string, kind = 'rule'): void {
  bus.emit(EV.toast, { text, icon, kind });
}

export const rulebook = new RuleBook();
