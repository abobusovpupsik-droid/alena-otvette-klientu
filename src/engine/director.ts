/**
 * Режиссёр: игровой цикл смены.
 *
 * Петля (из §3 REFERENCES): сообщение клиента → давление таймера →
 * 4–6 реплик разных голосов → немедленная реакция → дельты шкал («почему») →
 * отложенный флаг → эхо в следующей смене.
 */
import { ChatView, mid, type Msg, type Peer } from '../ui/chat';
import { Header, PinnedBar } from '../ui/header';
import { Composer, availableChoices } from '../ui/composer';
import { ChatList, type ChatRow } from '../ui/chatlist';
import { Hud } from '../ui/hud';
import { el, hhmm, sleep } from '../ui/dom';
import { bus, EV } from './bus';
import { store } from './state';
import { sfx, setDread, startHum } from './audio';
import { saveGame, recordRun } from './save';
import { rulebook } from '../narrative/rules';
import { CLIENTS, TEAM } from '../data/clients';
import { ALL_DIALOGUES, dialoguesForShift } from '../narrative/script';
import { resolveEnding, buildEpilogue } from '../narrative/endings';
import { PatienceTimer, recordOutcome, spawnClient, reactToChoice, type LiveClient } from '../sim/client';
import { applyShiftPay, maybeChargeRent } from '../sim/economy';
import { BossFight } from '../bosses/boss';
import { BOSSES } from '../bosses/defs';
import { HORROR_SCENES } from '../horror/triggers';
import { COMFORT_SCENES } from '../comfort/scenes';
import { syncWeirdClass } from '../horror/glitch';
import { openShiftReport, showEnding, openGallery, openKpi, openRules, openWhy, openSettings } from '../ui/panels';
import { show as toast } from '../ui/toast';
import type { Choice, Dialogue, IncomingSpec, Node, ClientOutcome } from '../narrative/types';
import type { SceneApi } from './scene';

const SHIFT_TITLES = [
  '',
  'Ночь первая. Регламент',
  'Ночь вторая. KPI',
  'Ночь третья. Кирилл',
  'Ночь четвёртая. Волки',
  'Ночь инвентаризации',
];

export class Director {
  frame: HTMLElement;
  private chat = new ChatView();
  private hud = new Hud();
  private header: Header;
  private pinned = new PinnedBar();
  private composer: Composer;
  private list: ChatList;
  private chatScreen: HTMLElement;
  private timer = new PatienceTimer();
  private live: LiveClient | null = null;
  private clockTick: number | null = null;
  private done = new Set<string>();
  private catEl: HTMLElement | null = null;
  private currentDialogue: Dialogue | null = null;

  constructor(frame: HTMLElement) {
    this.frame = frame;

    this.header = new Header({
      title: 'Чиж',
      subtitle: '',
      avatar: { initials: 'ЛА', hue: 4, emoji: '🐦' },
      unreadTotal: 0,
      onBack: () => this.showList(),
      onAvatar: () => openKpi(),
    });

    this.composer = new Composer({
      onMenu: () => openRules(),
      onAttach: () => toast({ text: 'Вложения отключены политикой безопасности (п. 7.3)', icon: '📎' }),
      onMic: () => toast({ text: 'Голосовые операторам запрещены. П. 4.1 — только текст.', icon: '🎙' }),
      onCommands: () => openKpi(),
    });

    this.chatScreen = el('div', 'screen');
    this.chatScreen.append(this.header.root, this.pinned.root, this.chat.root, this.hud.root, this.composer.root);

    this.list = new ChatList({
      onContacts: () => openWhy(),
      onSettings: () => openSettings(),
    });

    this.registerPeers();
  }

  private registerPeers(): void {
    const peers: Peer[] = [{ id: 'me', name: 'Алёна', initials: 'АЛ', hue: 6, emoji: '🌙', isSelf: true }];
    for (const c of Object.values(CLIENTS)) {
      peers.push({
        id: c.id,
        name: c.name,
        initials: c.avatar.initials,
        hue: c.avatar.hue,
        emoji: c.avatar.emoji,
        isBot: c.presence === 'бот',
      });
    }
    for (const t of TEAM) {
      peers.push({ id: t.id, name: t.name, initials: t.initials, hue: t.hue, emoji: t.emoji, badge: t.badge });
    }
    peers.push({ id: 'system', name: 'Ласточка Телеком', initials: 'ЛТ', hue: 2, emoji: '📡' });
    this.chat.setPeers(peers);
  }

  // ───────────────────────────────── экраны

  mount(): void {
    this.frame.appendChild(this.list.root);
    this.frame.appendChild(this.chatScreen);
    this.chatScreen.classList.add('hidden');
  }

  private showList(): void {
    this.timer.stop();
    this.chatScreen.classList.add('hidden');
    this.list.root.classList.remove('hidden');
    store.s.activeChat = 'list';
    this.refreshList();
    void saveGame();
  }

  private showChat(): void {
    this.list.root.classList.add('hidden');
    this.chatScreen.classList.remove('hidden');
  }

  // ───────────────────────────────── смена

  async startShift(n: number): Promise<void> {
    store.s.shift = n;
    store.s.clockMin = 0;
    store.curStat();
    store.s.horrorBudget = Math.max(0, store.s.horrorBudget - 1);
    this.done.clear();
    syncWeirdClass();
    bus.emit(EV.shiftStarted, n);
    startHum();
    this.startClock();

    toast({ text: `Смена ${n}. ${SHIFT_TITLES[n]}`, icon: '🌙', ms: 4200 });
    this.showList();

    // «эхо» прошлых прохождений
    if (store.s.runs.length && n === 1 && store.s.ngPlus > 0) {
      store.add('weird', 4);
    }
  }

  private startClock(): void {
    if (this.clockTick !== null) clearInterval(this.clockTick);
    this.clockTick = window.setInterval(() => {
      store.s.clockMin = Math.min(480, store.s.clockMin + 1);
      setDread(Math.min(1, store.get('weird') / 100));
    }, 2600);
  }

  /** Диалоги текущей смены, которые ещё не пройдены и проходят по условиям. */
  private queue(): Dialogue[] {
    return dialoguesForShift(store.s.shift)
      .filter((d) => !this.done.has(d.id) && store.test(d.cond))
      .sort((a, b) => a.order - b.order);
  }

  private refreshList(): void {
    const q = this.queue();
    const rows: ChatRow[] = [];

    // эхо из прошлого прохождения
    if (store.s.ngPlus > 0 && store.s.shift >= 2 && !this.done.has('echo')) {
      const last = store.s.runs[0];
      rows.push({
        id: 'echo',
        name: 'Алёна',
        avatar: { initials: 'АЛ', hue: 6, emoji: '🕯' },
        time: '04:04',
        preview: last ? `…${last.endingTitle.toLowerCase()}` : 'сообщение',
        unread: 1,
        pinned: true,
        onOpen: () => void this.runEcho(),
      });
    }

    for (const d of q) {
      const c = CLIENTS[d.client];
      const prev = store.s.outcomes[d.client];
      rows.push({
        id: d.id,
        name: c.name,
        avatar: c.avatar,
        time: hhmm(store.s.clockMin + d.order * 3),
        sender: d.returnOf ? 'повторное обращение' : undefined,
        preview: d.topic || 'без темы',
        previewIcon: c.presence === 'бот' ? '🤖' : prev === 'complaint' ? '⚠️' : undefined,
        unread: 1 + (d.order % 3),
        online: c.presence === 'в сети' || c.presence === 'бот',
        muted: c.id === 'swallow',
        pinned: c.id === 'swallow' || d.order >= 9,
        onOpen: () => void this.runDialogue(d),
      });
    }

    // групповой чат смены — всегда доступен, но не обязателен
    rows.push({
      id: 'team',
      name: 'ночная смена 🦉',
      avatar: { initials: 'НС', hue: 3, emoji: '🦉' },
      time: hhmm(store.s.clockMin),
      sender: 'Света',
      preview: store.get('stress') > 60 ? 'алён ты живая' : 'чайник',
      muted: true,
      pinned: true,
      onOpen: () => void this.runTeamChat(),
    });

    // служебный канал
    rows.push({
      id: 'channel',
      name: 'Ласточка Телеком | Для сотрудников',
      avatar: { initials: 'ЛТ', hue: 2, emoji: '📡' },
      time: '21:40',
      preview: 'Напоминаем: план по FCR на декабрь — 86%',
      previewIcon: '📣',
      muted: true,
      onOpen: () => void this.runChannel(),
    });

    if (store.get('weird') >= 70) {
      rows.push({
        id: 'debug',
        name: '#ops-debug',
        avatar: { initials: '##', hue: 0, emoji: '⬛' },
        time: '03:47',
        preview: `seed=${store.s.seed}; operator=11; run=${store.s.ngPlus}`,
        unread: 1,
        onOpen: () => void this.runDebug(),
      });
    }

    this.list.render(rows);

    // когда очередь пуста — закрываем смену
    if (!q.length) {
      const btn = el('button', 'btn wide');
      btn.textContent = store.s.shift >= 5 ? 'Закрыть ночь инвентаризации' : 'Закрыть смену';
      btn.style.cssText = 'margin:14px 12px 100px;width:calc(100% - 24px)';
      btn.onclick = () => {
        sfx.tap();
        void this.endShift();
      };
      this.list.root.querySelector('.cl-rows')?.appendChild(btn);
    }
  }

  // ───────────────────────────────── SceneApi

  private api(): SceneApi {
    const self = this;
    const api: SceneApi = {
      chat: this.chat,
      async say(peer, text, opts) {
        return self.push(peer, text, opts);
      },
      async me(text, opts) {
        return self.pushMe(text, opts);
      },
      service(text) {
        self.chat.add({ id: mid('s'), peer: 'system', out: false, kind: 'service', service: true, text, time: store.s.clockMin }, { silent: true });
      },
      wait: (ms) => sleep(ms),
      async choose(choices) {
        return self.ask(choices);
      },
      toast(text, icon, kind) {
        toast({ text, icon, kind });
      },
      presence(text, kind) {
        self.header.update({ subtitle: text, subtitleKind: kind ?? 'plain' });
      },
      pin(title, text, emoji) {
        self.pinned.show({ index: 0, total: 1, title, text, thumbEmoji: emoji });
      },
      unpin() {
        self.pinned.hide();
      },
      cat(on) {
        if (on && !self.catEl) {
          self.catEl = el('div', 'cat-sprite', '🐈');
          self.frame.appendChild(self.catEl);
        } else if (!on && self.catEl) {
          self.catEl.remove();
          self.catEl = null;
        }
      },
    };
    return api;
  }

  private async push(peer: string, text: string, opts?: Partial<Msg> & { typing?: number }): Promise<string> {
    const typing = opts?.typing ?? (text.length > 0 ? Math.min(2600, 380 + text.length * 22) : 0);
    if (typing > 0 && !store.settings.fastText) {
      this.chat.showTyping(peer);
      this.header.update({ subtitle: 'печатает…', subtitleKind: 'typing' });
      await sleep(store.settings.fastText ? typing * 0.3 : typing);
      this.chat.hideTyping();
      this.restorePresence();
    }
    const id = mid('i');
    const { typing: _t, ...rest } = opts ?? {};
    void _t;
    this.chat.add({
      id,
      peer,
      out: false,
      kind: 'text',
      text,
      time: store.s.clockMin,
      ...rest,
    } as Msg);
    return id;
  }

  private async pushMe(text: string, opts?: Partial<Msg>): Promise<string> {
    const id = mid('o');
    this.chat.add({ id, peer: 'me', out: true, kind: 'text', text, time: store.s.clockMin, read: false, ...opts } as Msg);
    await sleep(420);
    this.chat.markRead();
    return id;
  }

  private restorePresence(): void {
    const c = this.currentDialogue ? CLIENTS[this.currentDialogue.client] : null;
    this.header.update({
      subtitle: c?.presence ?? '',
      subtitleKind: c?.presence === 'в сети' ? 'online' : 'plain',
    });
  }

  private ask(choices: Choice[]): Promise<Choice> {
    return new Promise((res) => {
      this.composer.showChoices(choices, (c) => res(c));
    });
  }

  // ───────────────────────────────── диалог клиента

  async runDialogue(d: Dialogue): Promise<void> {
    this.currentDialogue = d;
    const persona = CLIENTS[d.client];
    this.live = spawnClient(persona);
    this.chat.reset();
    this.pinned.hide();
    this.showChat();
    store.s.activeChat = d.id;

    this.header.update({
      title: persona.name,
      subtitle: persona.presence,
      subtitleKind: persona.presence === 'в сети' ? 'online' : 'plain',
      avatar: persona.avatar,
      unreadTotal: this.queue().length * 7 + 1607,
      prefixEmoji: undefined,
      muted: false,
      verified: persona.id === 'swallow',
      onAvatar: () => openKpi(),
    });

    if (d.returnOf) {
      this.chat.add({
        id: mid('d'),
        peer: 'system',
        out: false,
        kind: 'service',
        service: true,
        text: 'Повторное обращение · предыдущий диалог закрыт как «решён»',
        time: store.s.clockMin,
        dateDivider: undefined,
      });
    }
    this.chat.add({
      id: mid('dd'),
      peer: 'system',
      out: false,
      kind: 'service',
      dateDivider: store.s.shift >= 4 ? 'Сегодня' : `${25 + store.s.shift} ноября`,
      time: store.s.clockMin,
    } as Msg);

    if (persona.id === 'swallow') {
      this.composer.showIdle('Сообщение', true);
      this.pinned.show({
        index: 0,
        total: 2,
        title: 'Закреплённое сообщение',
        text: 'Модуль «Ласточка» v0.9.4-night · подсказки оператору',
        thumbEmoji: '🐦',
      });
    } else {
      this.composer.showIdle();
    }

    let nodeId: string | undefined = d.entry;
    let guard = 0;
    while (nodeId && guard++ < 40) {
      const node: Node | undefined = d.nodes[nodeId];
      if (!node) break;
      if (node.cond && !store.test(node.cond)) {
        nodeId = node.fallback;
        continue;
      }
      const r = await this.runNode(d, node);
      if (r.kind === 'goto') {
        nodeId = r.id;
        continue;
      }
      if (r.kind === 'resolve') {
        await this.closeDialogue(d, r.outcome);
        return;
      }
      if (r.kind === 'scene') {
        await this.runScene(r.scene, r.id);
        await this.closeDialogue(d, 'resolved');
        return;
      }
      break;
    }
    await this.closeDialogue(d, 'resolved');
  }

  private async runNode(
    d: Dialogue,
    node: Node,
  ): Promise<
    | { kind: 'goto'; id: string }
    | { kind: 'resolve'; outcome: ClientOutcome }
    | { kind: 'scene'; scene: 'boss' | 'horror' | 'comfort'; id: string }
    | { kind: 'end' }
  > {
    // входящие
    for (const spec of node.incoming) {
      if (spec.cond && !store.test(spec.cond)) continue;
      await this.emitIncoming(d, spec);
    }

    const choices = availableChoices(node.choices);
    if (!choices.length) return { kind: 'end' };

    // таймер терпения
    let expired = false;
    const live = this.live!;
    const picked = await new Promise<Choice | null>((res) => {
      let settled = false;
      this.composer.showChoices(choices, (c) => {
        if (settled) return;
        settled = true;
        this.timer.stop();
        this.composer.hidePatience();
        res(c);
      });
      if (live.patienceTotal > 0) {
        this.timer.start(
          live,
          (left, total) => this.composer.setPatience(left, total, `терпение: ${CLIENTS[d.client].name}`),
          () => {
            if (settled) return;
            settled = true;
            expired = true;
            this.composer.hidePatience();
            res(null);
          },
        );
      }
    });

    if (expired || !picked) {
      await this.pushMe('…');
      const t = node.onTimeout;
      store.apply(t, 'Молчание', 'Ты не ответила вовремя. Клиент ждал, сколько мог — и перестал.');
      toast({ text: 'Клиент не дождался ответа', icon: '⌛', kind: 'bad' });
      if (t?.goto) return { kind: 'goto', id: t.goto };
      return { kind: 'resolve', outcome: t?.resolve ?? 'abandoned' };
    }

    // отправка реплики
    await this.pushMe(picked.text);
    const entry = store.apply(picked.effects, picked.text, picked.why);
    const trustDelta = picked.effects?.scales?.trust ?? 0;
    reactToChoice(live, trustDelta);
    syncWeirdClass();

    if (entry && store.settings.showWhyPanel) {
      const deltas = entry.deltas
        .map((x) => `${x.d > 0 ? '+' : ''}${Math.round(x.d)} ${shortOf(x.id)}`)
        .join(' · ');
      toast({
        text: deltas ? `${deltas}` : picked.why.slice(0, 90),
        icon: entry.weight === 'major' ? '🔴' : entry.weight === 'medium' ? '🟡' : '⚪️',
        kind: entry.weight === 'major' ? 'bad' : '',
        ms: 2600,
      });
    }
    if (picked.effects?.rules?.length) {
      rulebook.apply(picked.effects.rules);
      this.hud.markRulesDirty();
    }

    if (picked.boss) return { kind: 'scene', scene: 'boss', id: picked.boss };
    if (picked.horror) return { kind: 'scene', scene: 'horror', id: picked.horror };
    if (picked.comfort && !picked.resolve) return { kind: 'scene', scene: 'comfort', id: picked.comfort };

    if (picked.resolve) {
      if (picked.comfort) await this.runScene('comfort', picked.comfort);
      return { kind: 'resolve', outcome: picked.resolve };
    }
    if (picked.goto) return { kind: 'goto', id: picked.goto };
    return { kind: 'end' };
  }

  private async emitIncoming(d: Dialogue, spec: IncomingSpec): Promise<void> {
    const peer = spec.from ?? d.client;
    if (spec.delay) await sleep(store.settings.fastText ? spec.delay * 0.35 : spec.delay);
    const text = interpolate(spec.text ?? '');
    const typing = spec.typing ?? (text ? Math.min(2800, 320 + text.length * 20) : 0);
    if (spec.kind !== 'service' && typing > 0) {
      this.chat.showTyping(peer);
      this.header.update({ subtitle: typingLabel(spec), subtitleKind: 'typing' });
      await sleep(store.settings.fastText ? Math.min(600, typing * 0.3) : typing);
      this.chat.hideTyping();
      this.restorePresence();
    }
    const m: Msg = {
      id: mid('i'),
      peer,
      out: false,
      kind: spec.kind ?? 'text',
      text,
      time: store.s.clockMin,
      sticker: spec.sticker,
      voiceSeconds: spec.voiceSeconds,
      file: spec.file,
      photoLabel: spec.photo,
      replyTo: spec.reply,
      forwardFrom: spec.forwardFrom,
      reactions: spec.reactions,
      deleted: spec.deleted || spec.kind === 'deleted',
      edited: spec.edited,
      glitch: spec.glitch,
      buttons: spec.buttons?.map((b) => ({ ...b, onClick: () => toast({ text: 'Кнопка нажата. Ответ всё равно выбираешь ты.', icon: '🔘' }) })),
    };
    if (spec.kind === 'photo') m.photoLabel = spec.photo ?? text;
    this.chat.add(m);
    if (spec.pinned) {
      this.pinned.show({ index: 0, total: 1, title: 'Закреплённое сообщение', text: text || 'вложение', thumbEmoji: '📌' });
    }
  }

  // ───────────────────────────────── сцены

  private async runScene(kind: 'boss' | 'horror' | 'comfort', id: string): Promise<void> {
    this.timer.stop();
    this.composer.hidePatience();
    if (kind === 'boss') {
      const fight = new BossFight(id);
      this.composer.takeOver(fight.element);
      const res = await fight.start();
      this.chat.add({
        id: mid('b'),
        peer: 'system',
        out: false,
        kind: 'service',
        service: true,
        text:
          res === 'spare'
            ? '✦ Вы пощадили противника'
            : res === 'kill'
              ? '✦ Противник сломлен'
              : '✦ Самообладание кончилось',
        time: store.s.clockMin,
      });
      const def = BOSSES[id];
      const out = res === 'spare' ? def.onSpare : res === 'kill' ? def.onKill : def.onLose;
      for (const line of out.text) {
        if (!line) continue;
        await sleep(650);
        this.chat.add({
          id: mid('bt'),
          peer: 'system',
          out: false,
          kind: 'service',
          service: true,
          text: line,
          time: store.s.clockMin,
        });
      }
      this.composer.showIdle();
      await sleep(900);
      return;
    }
    const scene = kind === 'horror' ? HORROR_SCENES[id] : COMFORT_SCENES[id];
    if (!scene) return;
    this.composer.message(kind === 'horror' ? '…' : 'перерыв');
    await scene(this.api());
    syncWeirdClass();
    this.composer.showIdle();
    await sleep(700);
  }

  private async closeDialogue(d: Dialogue, outcome: ClientOutcome): Promise<void> {
    this.timer.stop();
    this.composer.hidePatience();
    this.done.add(d.id);
    recordOutcome(d.client, outcome);

    const label: Record<ClientOutcome, [string, string]> = {
      resolved: ['Обращение закрыто · решено', '✅'],
      resolvedSlow: ['Обращение закрыто · решено частично', '🟡'],
      escalated: ['Передано супервизору', '⬆️'],
      abandoned: ['Клиент покинул диалог', '🚪'],
      complaint: ['Зарегистрирована жалоба', '⚠️'],
      thanks: ['Благодарность · CSAT 5/5', '💛'],
    };
    const [txt, icon] = label[outcome];
    this.chat.add({
      id: mid('c'),
      peer: 'system',
      out: false,
      kind: 'service',
      service: true,
      text: `${icon} ${txt}`,
      time: store.s.clockMin,
    });
    if (outcome === 'complaint') sfx.complaint();
    else if (outcome === 'thanks') sfx.good();
    else sfx.tap();

    // мягкие пост-эффекты
    if (outcome === 'complaint') store.apply({ scales: { kpi: -5, suspicion: 5, stress: 4 } });
    if (outcome === 'abandoned') store.apply({ scales: { kpi: -3, trust: -3 } });
    if (outcome === 'thanks') store.apply({ scales: { stress: -4 } });

    this.composer.action(this.queue().length ? 'К списку чатов' : 'К списку чатов (очередь пуста)', () =>
      this.showList(),
    );
    await sleep(400);
  }

  // ───────────────────────────────── побочные чаты

  private async runTeamChat(): Promise<void> {
    this.currentDialogue = null;
    this.chat.reset();
    this.showChat();
    this.header.update({
      title: 'ночная смена 🦉',
      subtitle: '5 участников, 4 в сети',
      subtitleKind: 'plain',
      avatar: { initials: 'НС', hue: 3, emoji: '🦉' },
      muted: true,
      verified: false,
      unreadTotal: 1607,
    });
    this.pinned.show({
      index: 1,
      total: 3,
      title: 'Закреплённое сообщение',
      text: 'Марго: кто берёт Клиента-Легенду — тому чай с меня 💀',
      thumbEmoji: '💀',
    });
    this.composer.showIdle();

    const stressed = store.get('stress') > 55;
    const lines: [string, string][] = stressed
      ? [
          ['sveta', 'алён ты живая'],
          ['arsen', 'она не отвечает уже 40 минут'],
          ['margo', 'Алёна, если ты это читаешь — просто напиши точку.'],
          ['kursbot', 'USD 92,41 · EUR 100,12 · смена закончится через 2 ч 14 мин'],
        ]
      : [
          ['sveta', 'чайник'],
          ['arsen', '+'],
          ['margo', 'Пельмень опять отправил клиенту 400 букв «ж». Клиент поставил 5 звёзд.'],
          ['sveta', 'он профи'],
          ['kursbot', 'USD 92,41 · EUR 100,12 · смена закончится через 2 ч 14 мин'],
        ];
    for (const [p, t] of lines) {
      await this.push(p, t, { typing: 700 });
      await sleep(260);
    }
    const c = await this.ask([
      {
        id: 'tm_dot',
        voice: 'empathy',
        text: '.',
        why: 'Точка в чате смены — это код. Он значит «я тут, но не могу говорить». Все четверо его знают.',
        effects: { scales: { relTeam: 7, stress: -5 } },
      },
      {
        id: 'tm_joke',
        voice: 'meme',
        text: 'Пельмень — единственный сотрудник с положительным NPS. Повысьте его.',
        why: 'Марго поставила 💀, Арсен написал «+». Стресс падает, и это не метафора: смех реально снижает кортизол.',
        effects: { scales: { relTeam: 10, stress: -8, relCat: 6 } },
      },
      {
        id: 'tm_work',
        voice: 'protocol',
        text: 'Не могу, очередь.',
        why: 'Occupancy растёт, отношения — нет. В следующей смене Света напишет тебе на одно сообщение меньше.',
        effects: { scales: { relTeam: -5, kpi: 3, stress: 4 } },
      },
    ]);
    await this.pushMe(c.text);
    store.apply(c.effects, c.text, c.why);
    if (c.id === 'tm_joke') {
      await sleep(500);
      this.chat.addReaction(this.chat.all()[this.chat.all().length - 1].id, '💀', 2);
      await this.push('arsen', '+', { typing: 400 });
      await this.runScene('comfort', 'tea');
    } else if (c.id === 'tm_dot') {
      await this.push('sveta', 'поняла. чайник стоит, придёшь — налью', { typing: 1200 });
    } else {
      await this.push('margo', 'ок', { typing: 500 });
    }
    this.composer.action('К списку чатов', () => this.showList());
  }

  private async runChannel(): Promise<void> {
    this.currentDialogue = null;
    this.chat.reset();
    this.showChat();
    this.header.update({
      title: 'Ласточка Телеком | Для сотрудников',
      subtitle: '1 412 подписчиков',
      subtitleKind: 'plain',
      avatar: { initials: 'ЛТ', hue: 2, emoji: '📡' },
      muted: true,
      verified: true,
      unreadTotal: 1607,
    });
    this.pinned.hide();
    this.composer.message('Вы не можете писать в этот канал');

    const posts: Msg[] = [
      {
        id: mid('ch'),
        peer: 'system',
        out: false,
        channel: true,
        kind: 'text',
        text: '📣 **План по FCR на декабрь — 86%.**\n\nНапоминаем: показатель считается по обращениям, закрытым без повторного контакта в течение 7 дней.',
        time: 0,
        views: 1388,
        reactions: [
          { emoji: '👍', count: 4 },
          { emoji: '💀', count: 61 },
          { emoji: '🤡', count: 29 },
        ],
      },
      {
        id: mid('ch'),
        peer: 'system',
        out: false,
        channel: true,
        kind: 'photo',
        photoLabel: 'Оператор месяца',
        text: '🏆 Оператор месяца — Кирилл (место 7). Поздравляем!',
        time: 2,
        views: 1402,
        reactions: [{ emoji: '🕯', count: 47 }],
      },
      {
        id: mid('ch'),
        peer: 'system',
        out: false,
        channel: true,
        kind: 'text',
        text: '⚠️ Обновлён «Перечень правил». Редакция 4.2.1. Просьба ознакомиться до начала смены.',
        time: 4,
        views: 1411,
        buttons: [{ label: 'Открыть перечень', icon: '📕', onClick: () => openRules() }],
      },
      {
        id: mid('ch'),
        peer: 'system',
        out: false,
        channel: true,
        kind: 'text',
        text: '🎁 Пробный период корпоративного VPN всё ещё ждёт вас — 1 дн. бесплатно.',
        time: 6,
        views: 1390,
        buttons: [{ label: 'Активировать', icon: '✅' }],
      },
    ];
    for (const p of posts) {
      this.chat.add(p);
      await sleep(260);
    }
    if (store.get('weird') > 35) {
      await sleep(1200);
      this.chat.add({
        id: mid('ch'),
        peer: 'system',
        out: false,
        channel: true,
        kind: 'text',
        text: '🎁 Пробный период корпоративного VPN всё ещё ждёт вас — 1 дн. бесплатно.',
        time: 7,
        views: 1390,
        buttons: [{ label: 'Активировать', icon: '✅' }],
        glitch: 'glitch-text',
      });
      store.add('weird', 2);
    }
    this.composer.action('К списку чатов', () => this.showList());
  }

  private async runDebug(): Promise<void> {
    this.currentDialogue = null;
    this.chat.reset();
    this.showChat();
    this.header.update({
      title: '#ops-debug',
      subtitle: 'служебный канал · не для операторов',
      subtitleKind: 'plain',
      avatar: { initials: '##', hue: 0, emoji: '⬛' },
      muted: false,
      verified: false,
      unreadTotal: 1607,
    });
    this.composer.message('…');
    const lines = [
      `seed=${store.s.seed}; operator=11; run=${store.s.ngPlus}`,
      `flags=${store.s.flags.size}; weird=${Math.round(store.get('weird'))}; suspicion=${Math.round(store.get('suspicion'))}`,
      `predicted_choice: "${lastChoiceText()}" p=0.${60 + (store.s.flags.size % 38)}`,
      'note: оператор читает этот канал. это не предусмотрено.',
    ];
    for (const l of lines) {
      await this.push('system', l, { typing: 420, glitch: 'glitch-text' });
      await sleep(400);
    }
    store.add('weird', 5);
    syncWeirdClass();
    this.composer.action('Закрыть', () => this.showList());
  }

  private async runEcho(): Promise<void> {
    this.done.add('echo');
    this.currentDialogue = null;
    this.chat.reset();
    this.showChat();
    const last = store.s.runs[0];
    this.header.update({
      title: 'Алёна',
      subtitle: 'был(а) в сети очень давно',
      subtitleKind: 'plain',
      avatar: { initials: 'АЛ', hue: 6, emoji: '🕯' },
      muted: false,
      verified: false,
      unreadTotal: 1607,
    });
    this.composer.showIdle();
    await this.push('echoAlena', 'привет', { typing: 2600 });
    await this.push(
      'echoAlena',
      last
        ? `я — та, у которой получилось «${last.endingTitle.toLowerCase()}». ${new Date(last.at).toLocaleDateString('ru-RU')}.`
        : 'я уже была здесь.',
      { typing: 2200 },
    );
    await this.push('echoAlena', 'я не буду советовать. советы отсюда не работают.', { typing: 1900 });
    const c = await this.ask([
      {
        id: 'ec_ask',
        voice: 'empathy',
        text: 'Что ты сделала не так?',
        why: 'Она ответит: «ничего. я сделала всё как надо. это и было не так». Странность растёт, но растёт и шанс увидеть мета-концовку.',
        effects: { scales: { weird: 10, relBot: 4 } },
      },
      {
        id: 'ec_close',
        voice: 'protocol',
        text: 'Это не относится к обслуживанию.',
        why: 'П. 6.2 применён к самой себе. Чат исчез из списка. Странность не выросла — и ветка «эхо» в этом забеге закрыта.',
        effects: { scales: { weird: -4, suspicion: -3 } },
      },
      {
        id: 'ec_warn',
        voice: 'secret',
        text: 'Не открывай дверь.',
        cond: { echoEndings: ['e_wolves_torn', 'e_wolves_hurt', 'e_door_opened_survived'] },
        why: 'Ты предупредила саму себя из прошлого забега. Она ответила «поздно». В этом прохождении обещание Кириллу будет держать на один звонок дольше.',
        effects: { scales: { weird: 8, relKirill: 10 }, flags: ['major.echo_warning'] },
      },
    ]);
    await this.pushMe(c.text);
    store.apply(c.effects, c.text, c.why);
    if (c.id === 'ec_ask') {
      await this.push('echoAlena', 'ничего. я сделала всё как надо.', { typing: 2400 });
      await this.push('echoAlena', 'это и было не так.', { typing: 1600 });
    } else if (c.id === 'ec_warn') {
      await this.push('echoAlena', 'поздно', { typing: 3400 });
    } else {
      await sleep(900);
      this.chat.deleteMsg(this.chat.all()[1].id);
    }
    syncWeirdClass();
    this.composer.action('К списку чатов', () => this.showList());
  }

  // ───────────────────────────────── конец смены / игры

  private async endShift(): Promise<void> {
    if (this.clockTick !== null) clearInterval(this.clockTick);
    bus.emit(EV.shiftEnded, store.s.shift);
    const rent = maybeChargeRent();
    const pay = applyShiftPay();
    void saveGame();

    const isLast = store.s.shift >= 5;
    openShiftReport(pay, rent, () => {
      if (isLast) void this.finishGame();
      else void this.startShift(store.s.shift + 1);
    }, isLast);
  }

  /** Отладочный мост для QA и для перехода по ссылке вида #shift=4 */
  async debugJump(opts: { shift?: number; flags?: string[]; scales?: Record<string, number>; scene?: [('horror' | 'comfort' | 'boss'), string]; endShift?: boolean; ending?: boolean }): Promise<void> {
    if (opts.shift) {
      store.s.shift = opts.shift;
      store.curStat();
    }
    for (const f of opts.flags ?? []) store.flag(f);
    for (const [k, v] of Object.entries(opts.scales ?? {})) store.set(k as never, v);
    syncWeirdClass();
    if (opts.scene) {
      this.currentDialogue = null;
      this.chat.reset();
      this.showChat();
      this.header.update({
        title: opts.scene[0] === 'boss' ? 'Боссфайт' : opts.scene[1],
        subtitle: 'отладка',
        subtitleKind: 'plain',
        avatar: { initials: '??', hue: 0, emoji: '🧪' },
        unreadTotal: 1607,
      });
      await this.runScene(opts.scene[0], opts.scene[1]);
      this.composer.action('К списку чатов', () => this.showList());
      return;
    }
    if (opts.endShift) {
      await this.endShift();
      return;
    }
    if (opts.ending) {
      await this.finishGame();
      return;
    }
    this.refreshList();
  }

  private async finishGame(): Promise<void> {
    // доводим оси до финального состояния по шкалам и флагам
    this.settleAxes();
    const e = resolveEnding();
    store.s.endingId = e.id;
    const epi = buildEpilogue();
    await recordRun({
      endingId: e.id,
      endingTitle: e.title,
      at: Date.now(),
      shift: store.s.shift,
      scales: { ...store.s.scales },
      axes: { ...store.s.axes },
      seed: store.s.seed,
      difficulty: store.s.difficulty,
      flags: Array.from(store.s.flags),
    });
    store.s.runs.unshift({
      endingId: e.id,
      endingTitle: e.title,
      at: Date.now(),
      shift: store.s.shift,
      scales: { ...store.s.scales },
      axes: { ...store.s.axes },
      seed: store.s.seed,
      difficulty: store.s.difficulty,
      flags: Array.from(store.s.flags),
    });
    bus.emit(EV.ending, e.id);
    showEnding({
      title: e.title,
      tone: e.tone,
      body: e.body,
      revelation: e.revelation,
      tag: e.tag,
      epilogue: epi,
      onRestart: () => {
        const runs = store.s.runs;
        const ng = store.s.ngPlus + 1;
        store.reset(undefined, store.s.difficulty, { runs, ngPlus: ng });
        rulebook.reset();
        document.body.className = '';
        void this.startShift(1);
      },
      onGallery: () => openGallery(),
    });
  }

  /** Финальная «усадка» осей: шкалы и флаги дотягивают то, что не выставили выборы. */
  private settleAxes(): void {
    const s = store.s;
    const a = s.axes;

    if (store.get('money') >= 42000 && a.freedom !== 'debt') a.freedom = a.freedom === 'free' ? 'free' : 'stuck';
    if (store.get('money') < 0) a.freedom = 'debt';

    if (a.status === 'operator') {
      if (store.get('kpi') < 35 || store.get('suspicion') >= 78 || store.curStat().complaints >= 3)
        a.status = 'fired';
      else if (store.has('major.took_promotion')) a.status = 'supervisor';
      else if (store.has('major.clean_audit') && store.get('kpi') >= 88) a.status = 'promoted';
    }
    if (store.has('major.phished')) a.status = 'fired';
    if (store.has('major.quit_free')) a.status = 'vanished';

    if (a.weird === 'human') {
      if (store.get('weird') >= 80) a.weird = 'systemPart';
      else if (store.get('weird') >= 45) a.weird = 'cracked';
    }
    if (store.has('major.merged') || store.has('major.accepted_rules')) a.weird = 'systemPart';
    if (store.has('major.torn_by_wolves')) {
      a.weird = 'wolves';
      a.body = 'gone';
    }
    if (store.has('major.survived_wolves') || store.has('major.opened_door')) {
      a.weird = 'wolves';
      if (a.body === 'alive') a.body = 'hurt';
    }

    if (a.kirill === 'notfound') {
      if (store.has('major.erased_kirill')) a.kirill = 'betrayed';
      else if (store.has('major.promise_kirill') || store.has('major.kept_promise')) a.kirill = 'saved';
      else if (store.has('med.kirill_in_schedule')) a.kirill = 'replaced';
    }

    if (a.swallow === 'ignored') {
      if (store.has('major.bot_rescued') || store.has('major.defended_bot')) a.swallow = 'saved';
      else if (store.has('major.bot_deleted') || store.has('major.reported_bot')) a.swallow = 'deleted';
      else if (store.has('major.merged') || store.has('major.bot_answers')) a.swallow = 'merged';
    }
    // «стала голосом»: слияние + высокий KPI + ушла
    if (a.swallow === 'merged' && store.get('kpi') >= 88 && (a.status === 'vanished' || a.status === 'fired'))
      a.swallow = 'becameVoice';
  }
}

// ───────────────────────────────── утилиты

function interpolate(s: string): string {
  const st = store.curStat();
  return s
    .replace('{handled}', String(st.handled))
    .replace('{esc}', String(st.escalated))
    .replace('{complaints}', String(st.complaints))
    .replace('{money}', Math.round(store.get('money')).toLocaleString('ru-RU'))
    .replace('{kpi}', String(Math.round(store.get('kpi'))));
}

function typingLabel(spec: IncomingSpec): string {
  if (spec.kind === 'voice') return 'записывает голосовое…';
  if (spec.kind === 'photo') return 'отправляет фото…';
  if (spec.kind === 'file') return 'отправляет файл…';
  return 'печатает…';
}

function shortOf(id: string): string {
  const map: Record<string, string> = {
    kpi: 'KPI',
    trust: 'CSAT',
    stress: 'стресс',
    suspicion: 'надзор',
    money: '₽',
    weird: 'странность',
    relBot: 'Ласточка',
    relKirill: 'Кирилл',
    relTeam: 'смена',
    relCat: 'кот',
  };
  return map[id] ?? id;
}

function lastChoiceText(): string {
  const w = store.s.why[store.s.why.length - 1];
  return w ? w.choiceText.slice(0, 40) : '—';
}

export { ALL_DIALOGUES };
