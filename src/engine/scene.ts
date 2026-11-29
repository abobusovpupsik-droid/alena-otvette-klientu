import type { Choice } from '../narrative/types';

/**
 * Контракт между режиссёром и сценами (horror/, comfort/).
 * Сцены не знают ни про DOM, ни про терминал — только про этот интерфейс.
 */
export interface SceneApi {
  /** реплика персонажа */
  say(peer: string, text: string): Promise<string>;
  /** реплика Алёны (печатается с клавиатурным звуком) */
  me(text: string): Promise<string>;
  /** системная строка в ленте */
  service(text: string): void;
  /** системная строка с тоном */
  note(text: string, tone?: 'good' | 'bad' | 'weird'): void;
  wait(ms: number): Promise<void>;
  choose(choices: Choice[]): Promise<Choice>;
  toast(text: string, icon?: string, kind?: string): void;
  /** подзаголовок шапки диалога */
  presence(text: string, live?: boolean): void;
  /** кот на столе */
  cat(on: boolean): void;
  /** заменить последнюю строку — «сообщение удалено» и прочие приёмы */
  replaceLast(text: string): void;
}

export type Scene = (api: SceneApi) => Promise<void>;
