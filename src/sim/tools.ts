/**
 * Инструменты оператора.
 *
 * Главная проблема прежней версии: жалоба однозначно указывала на
 * неисправность, и работа сводилась к поиску строки в таблице. Это
 * интересно три раза.
 *
 * Теперь жалобы общие — «интернета нет» подходит к пяти разным причинам.
 * Чтобы отличить одну от другой, надо пользоваться инструментами: каждый
 * показывает кусок правды и стоит секунд чужого терпения. Навык — это
 * знать, какие два инструмента отсекут лишнее быстрее всего.
 *
 * Это и есть «интересное решение» по Мейеру: не настолько сложно, чтобы
 * тыкать наугад, и не настолько просто, чтобы был один очевидный ход.
 */
import { store } from '../engine/state';
import { habits } from './habits';

export type ToolId = 'line' | 'account' | 'device' | 'net' | 'history' | 'reset' | 'codex' | 'swallow';

export interface Tool {
  id: ToolId;
  name: string;
  /** что это делает — коротко, в терминале */
  hint: string;
  /** сколько секунд терпения абонента съедает */
  cost: number;
  /** действие, а не запрос информации */
  action?: boolean;
  /** сколько раз за обращение */
  uses?: number;
  /** открывается не раньше этой ночи */
  fromNight?: number;
  /** требует привычки */
  needsHabit?: string;
}

export const TOOLS: Tool[] = [
  {
    id: 'line',
    name: 'ЛИНИЯ',
    hint: 'состояние канала: сигнал, ошибки, сессия',
    cost: 7,
  },
  {
    id: 'account',
    name: 'СЧЁТ',
    hint: 'баланс, тариф, последние списания',
    cost: 6,
  },
  {
    id: 'device',
    name: 'УСТРОЙСТВО',
    hint: 'спросить, что горит на корпусе и каким цветом',
    cost: 9,
  },
  {
    id: 'net',
    name: 'СЕТЬ',
    hint: 'к какой сети подключено, какой адрес получен',
    cost: 8,
  },
  {
    id: 'history',
    name: 'ИСТОРИЯ',
    hint: 'прошлые обращения этого абонента',
    cost: 5,
    fromNight: 2,
  },
  {
    id: 'reset',
    name: 'СБРОС',
    hint: 'перезапустить сессию со своей стороны',
    cost: 11,
    action: true,
    uses: 1,
    fromNight: 2,
  },
  {
    id: 'codex',
    name: 'СВОД',
    hint: 'открыть статью, которая к этому относится',
    cost: 4,
    action: true,
    fromNight: 1,
    needsHabit: 'bookmark',
  },
  {
    id: 'swallow',
    name: 'ЛАСТОЧКА',
    hint: 'спросить подсказку у модуля',
    cost: 3,
    uses: 1,
    fromNight: 2,
    needsHabit: 'hotline',
  },
];

export function toolById(id: ToolId): Tool | undefined {
  return TOOLS.find((t) => t.id === id);
}

export function availableTools(night: number): Tool[] {
  return TOOLS.filter(
    (t) => (t.fromNight ?? 1) <= night && (!t.needsHabit || habits.has(t.needsHabit)),
  );
}

/** Стоимость с учётом привычек: «список» делает проверки дешевле. */
export function toolCost(t: Tool): number {
  let c = t.cost;
  if (habits.has('list')) c *= 0.7;
  if (store.s.difficulty === 'cozy') c *= 0.75;
  if (store.s.difficulty === 'hardcore') c *= 1.3;
  return Math.round(c);
}
