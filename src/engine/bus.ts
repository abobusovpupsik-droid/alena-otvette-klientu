/** Минимальная шина событий — единственный способ связи между модулями. */

export type Handler<T = unknown> = (payload: T) => void;

export class Bus {
  private map = new Map<string, Set<Handler<any>>>();

  on<T = unknown>(evt: string, fn: Handler<T>): () => void {
    let set = this.map.get(evt);
    if (!set) {
      set = new Set();
      this.map.set(evt, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  once<T = unknown>(evt: string, fn: Handler<T>): () => void {
    const off = this.on<T>(evt, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  emit<T = unknown>(evt: string, payload?: T): void {
    const set = this.map.get(evt);
    if (!set) return;
    for (const fn of Array.from(set)) {
      try {
        fn(payload as T);
      } catch (e) {
        console.error('[bus]', evt, e);
      }
    }
  }

  clear(): void {
    this.map.clear();
  }
}

export const bus = new Bus();

/** Все события игры в одном месте — чтобы не разъезжались строки. */
export const EV = {
  stateChanged: 'state:changed',
  scaleChanged: 'scale:changed',
  flagSet: 'flag:set',
  messageAdded: 'chat:message',
  messagesCleared: 'chat:cleared',
  typing: 'chat:typing',
  chatSwitched: 'chat:switched',
  chatListChanged: 'chatlist:changed',
  choicesShown: 'choices:shown',
  choicePicked: 'choice:picked',
  whyShown: 'why:shown',
  rulesChanged: 'rules:changed',
  shiftStarted: 'shift:started',
  shiftEnded: 'shift:ended',
  clientResolved: 'client:resolved',
  bossStart: 'boss:start',
  bossEnd: 'boss:end',
  horrorStart: 'horror:start',
  horrorEnd: 'horror:end',
  comfortStart: 'comfort:start',
  ending: 'game:ending',
  toast: 'ui:toast',
  screen: 'ui:screen',
  glitch: 'ui:glitch',
  sfx: 'audio:sfx',
} as const;
