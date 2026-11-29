import type { ChatView, Msg } from '../ui/chat';
import type { Choice } from '../narrative/types';

/**
 * Контракт между режиссёром (main.ts) и сценами (horror/, comfort/).
 * Сцены не знают о UI — они знают только про этот интерфейс.
 */
export interface SceneApi {
  chat: ChatView;
  /** реплика от персонажа; возвращает id сообщения */
  say(peer: string, text: string, opts?: Partial<Msg> & { typing?: number }): Promise<string>;
  /** реплика Алёны */
  me(text: string, opts?: Partial<Msg>): Promise<string>;
  /** сервисная строка по центру */
  service(text: string): void;
  wait(ms: number): Promise<void>;
  /** показать выбор и дождаться ответа */
  choose(choices: Choice[]): Promise<Choice>;
  /** короткое системное уведомление */
  toast(text: string, icon?: string, kind?: string): void;
  /** сменить подзаголовок в шапке */
  presence(text: string, kind?: 'online' | 'typing' | 'plain'): void;
  /** закрепить сообщение */
  pin(title: string, text: string, emoji?: string): void;
  unpin(): void;
  /** добавить/снять «кота» на экране */
  cat(on: boolean): void;
}

export type Scene = (api: SceneApi) => Promise<void>;
