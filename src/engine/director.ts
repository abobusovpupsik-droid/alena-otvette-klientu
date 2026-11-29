/**
 * Режиссёр ночи.
 *
 * Петля: очередь обращений → игрок выбирает, кого взять (триаж) →
 * диалог без меток и подсказок → набор ответа с клавиатурным звуком →
 * последствия молча уходят в показатели → разбор только в конце ночи.
 *
 * Поверх петли работает переменное подкрепление: всплывающие окна,
 * редкие клиенты, реплики Ласточки, сбои питания, кот. Нельзя предсказать,
 * что случится в ближайшие две минуты, — на этом держится «ещё одна ночь».
 */
import { Terminal, lid, type QueueRow } from '../ui/terminal';
import { CodexView } from '../ui/codexview';
import { WindowManager, pickWindow } from '../ui/windows';
import { playMini, pickGame, applyMiniResult, resetStreak, gameById } from '../minigames/core';
import '../minigames/games';
import '../minigames/games2';
import { notebook, type NoteCat } from '../sim/notebook';
import { habits } from '../sim/habits';
import { nightEvents } from '../sim/events';
import { RADIO } from '../data/radio';
import { el, sleep } from '../ui/dom';
import { bus, EV } from './bus';
import { store } from './state';
import {
  duck,
  setDread,
  sfx,
  startRoomTone,
  startTrack,
} from './audio';
import { saveGame, recordRun } from './save';
import { codex } from '../narrative/codex';
import { CLIENTS } from '../data/clients';
import { dialoguesForNight } from '../narrative/script';
import { resolveEnding, buildEpilogue } from '../narrative/endings';
import { generateTicket, ticketsForNight, type GenOption, type GenTicket } from '../sim/generator';
import { applyShiftPay, maybeChargeRent } from '../sim/economy';
import { recordOutcome } from '../sim/client';
import { cardfile } from '../sim/cardfile';
import { BossFight } from '../bosses/boss';
import { BOSSES } from '../bosses/defs';
import { HORROR_SCENES } from '../horror/triggers';
import { COMFORT_SCENES } from '../comfort/scenes';
import { syncWeirdClass } from '../horror/glitch';
import { showNightReport, showEnding, openDossier, openGallery, openNotebook, showHabitPick } from '../ui/panels';
import { show as toast } from '../ui/toast';
import type { Choice, ClientOutcome, Dialogue, IncomingSpec, Node } from '../narrative/types';
import type { SceneApi } from './scene';

export const NIGHT_TITLES = [
  '',
  'Ночь первая. Свод',
  'Ночь вторая. Показатели',
  'Ночь третья. Место семь',
  'Ночь четвёртая. Периметр',
  'Ночь пятая. Молчание',
  'Ночь шестая. Те, кто не отвечает',
  'Ночь седьмая. Инвентаризация',
];
export const TOTAL_NIGHTS = 7;

type Entry =
  | { kind: 'story'; d: Dialogue }
  | { kind: 'gen'; t: GenTicket };

interface Slot {
  id: string;
  entry: Entry;
  name: string;
  topic: string;
  patienceTotal: number;
  patienceLeft: number;
  done: boolean;
  tag?: { text: string; cls?: 'hot' | 'vip' | 'sys' };
}

export class Director {
  term = new Terminal();
  codexView = new CodexView();
  wm: WindowManager;

  private slots: Slot[] = [];
  private active: Slot | null = null;
  private busy = false;
  private raf: number | null = null;
  private lastT = 0;
  private clockTimer: number | null = null;
  private winTimer: number | null = null;
  private catEl: HTMLElement | null = null;
  private root: HTMLElement;
  private nightOver = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.wm = new WindowManager(() => store.s.rng.next());
    bus.on('win:more', () => this.popup());
    bus.on('win:quiz', () => this.quizResult());
    bus.on('ui:dossier', () => openDossier());
    bus.on('notebook:changed', () => this.term.setNotes(notebook.count()));
    bus.on('ui:notebook', () => openNotebook());
    bus.on('ui:radio', () => void this.radio());
    // Привычки влияют на прирост шкал через точку подключения в store.
    store.scaleMods = {
      stress: () => habits.stressMul(),
      kpi: () => habits.kpiMul(),
      trust: () => habits.trustMul(),
    };
    bus.on(EV.toast, () => void 0);
  }

  // ═══════════════════════════ ночь

  async startNight(n: number): Promise<void> {
    store.s.shift = n;
    store.s.clockMin = 0;
    store.curStat();
    store.s.horrorBudget = Math.max(0, store.s.horrorBudget - 1);
    this.nightOver = false;
    resetStreak();
    notebook.load();
    cardfile.load();
    this.term.setNotes(notebook.count());
    this.slots = [];
    this.active = null;
    syncWeirdClass();
    startRoomTone();
    startTrack();
    habits.nightlyTick();
    const evs = nightEvents.roll(store.s.rng, n);
    bus.emit('events:changed', nightEvents.tickerLine());
    bus.emit(EV.shiftStarted, n);

    // ── собираем очередь: сюжетные обращения + процедурные
    const story = dialoguesForNight(n).filter((d) => store.test(d.cond));
    const genCount = ticketsForNight(n);
    const gens: GenTicket[] = [];
    for (let i = 0; i < genCount; i++) gens.push(generateTicket(store.s.rng, n, i));

    const entries: Entry[] = [
      ...story.map((d) => ({ kind: 'story' as const, d })),
      ...gens.map((t) => ({ kind: 'gen' as const, t })),
    ];
    // сюжетные якоря расставлены по порядку, процедурные перемешаны между ними
    const mixed: Entry[] = [];
    const genQ = store.s.rng.shuffle(gens.map((t) => ({ kind: 'gen' as const, t })));
    const storyQ = story.sort((a, b) => a.order - b.order).map((d) => ({ kind: 'story' as const, d }));
    const per = Math.max(1, Math.floor(genQ.length / Math.max(1, storyQ.length)));
    let gi = 0;
    for (const s of storyQ) {
      for (let k = 0; k < per && gi < genQ.length; k++) mixed.push(genQ[gi++]);
      mixed.push(s);
    }
    while (gi < genQ.length) mixed.push(genQ[gi++]);
    void entries;

    for (const e of mixed) this.slots.push(this.toSlot(e));

    this.term.clearLog();
    this.term.setHeader({ name: 'ОЧЕРЕДЬ', sub: 'выберите обращение', id: `смена ${n}/${TOTAL_NIGHTS}` });
    this.term.add({
      id: lid(),
      who: 'sys',
      name: '',
      kind: 'beat',
      time: 0,
      text: `${NIGHT_TITLES[n]} · 23:00 · в очереди ${this.slots.length}`,
    });
    this.term.add({
      id: lid(),
      who: 'sys',
      name: '',
      kind: 'sys',
      time: 0,
      text:
        n === 1
          ? 'Берите обращения в любом порядке. Чем дольше человек ждёт, тем меньше у вас шансов.'
          : 'Очередь открыта.',
    });
    for (const e of evs) {
      this.term.add({
        id: lid(),
        who: 'sys',
        name: '',
        kind: 'beat',
        time: 0,
        text: e.title.toUpperCase(),
      });
      for (const line of e.announce)
        this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', tone: 'weird', time: 0, text: line });
    }
    this.term.message('Выберите обращение в очереди слева.');
    this.renderQueue();
    this.startClock();
    this.scheduleWindow(n === 1 ? 52000 : 24000);
    this.loop();
    void saveGame();

    if (n === 1 && !store.has('tut.codex')) {
      await sleep(2600);
      toast({ text: 'Справа — Свод правил. Он понадобится. В нём есть таблицы.', icon: '§', kind: 'rule', ms: 7000 });
      store.flag('tut.codex');
    }
  }

  private toSlot(e: Entry): Slot {
    if (e.kind === 'story') {
      const p = CLIENTS[e.d.client];
      const base = p.patience >= 900 ? 0 : p.patience;
      return {
        id: e.d.id,
        entry: e,
        name: p.name,
        topic: e.d.topic || 'без темы',
        patienceTotal: base,
        patienceLeft: base,
        done: false,
        tag: p.id === 'swallow' ? { text: 'БОТ', cls: 'sys' } : base === 0 ? undefined : { text: 'ДЕЛО', cls: 'vip' },
      };
    }
    const t = e.t;
    return {
      id: t.id,
      entry: e,
      name: t.name,
      topic: t.topic,
      patienceTotal: t.patience,
      patienceLeft: t.patience,
      done: false,
      tag: t.tag,
    };
  }

  private renderQueue(): void {
    const rows: QueueRow[] = this.slots.map((s, i) => ({
      id: s.id,
      n: `#${String(8800 + i * 7 + store.s.shift).padStart(4, '0')}`,
      name: s.name,
      topic: s.topic,
      wait: s.patienceTotal > 0 ? s.patienceLeft / s.patienceTotal : 1,
      tag: s.tag,
      done: s.done,
      active: this.active?.id === s.id,
      onOpen: () => void this.open(s),
    }));
    this.term.renderQueue(rows);
  }

  // ═══════════════════════════ часы и таймеры

  private startClock(): void {
    if (this.clockTimer !== null) clearInterval(this.clockTimer);
    this.clockTimer = window.setInterval(() => {
      store.s.clockMin = Math.min(480, store.s.clockMin + 1);
      this.term.setClock(store.s.clockMin);
      setDread(Math.min(1, store.get('weird') / 100));
    }, 2200);
  }

  private loop = (): void => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - (this.lastT || now)) / 1000);
    this.lastT = now;

    if (!this.nightOver) {
      let changed = false;
      for (const s of this.slots) {
        if (s.done || s.patienceTotal <= 0) continue;
        if (this.active?.id === s.id && this.busy) continue; // активный ждёт твоего ответа отдельно
        s.patienceLeft -= dt * habits.patienceDrain();
        if (s.patienceLeft <= 0) {
          s.patienceLeft = 0;
          this.abandon(s);
          changed = true;
        }
      }
      const map: Record<string, number> = {};
      for (const s of this.slots) map[s.id] = s.patienceTotal > 0 ? s.patienceLeft / s.patienceTotal : 1;
      this.term.updateWaits(map);
      if (changed) this.renderQueue();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private abandon(s: Slot): void {
    s.done = true;
    const clientId = s.entry.kind === 'story' ? s.entry.d.client : s.id;
    recordOutcome(clientId, 'abandoned');
    if (habits.has('closer')) store.apply({ scales: { stress: 6 } });
    else store.apply({ scales: { kpi: -4, trust: -4, stress: 3 } });
    sfx.churn();
    toast({ text: `${s.name} не дождался ответа`, icon: '✕', kind: 'bad' });
    if (this.active?.id === s.id) {
      this.active = null;
      this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', tone: 'bad', time: store.s.clockMin, text: 'Абонент покинул диалог' });
      this.term.action('К очереди', () => this.toQueue());
    }
    this.checkNightEnd();
  }

  // ═══════════════════════════ всплывающие окна

  private scheduleWindow(delay?: number): void {
    if (this.winTimer !== null) clearTimeout(this.winTimer);
    const weird = store.get('weird');
    const stress = store.get('stress');
    const base =
      (delay ?? store.s.rng.int(18000, 46000) * (store.s.difficulty === 'cozy' ? 1.6 : 1)) *
      habits.popupInterval() *
      nightEvents.popups();
    const mod = 1 - Math.min(0.45, (weird + stress) / 400);
    this.winTimer = window.setTimeout(() => {
      if (!this.nightOver) this.popup();
      this.scheduleWindow();
    }, base * mod);
  }

  private popup(): void {
    if (this.wm.count() > 5) return;
    // Треть всплывающих окон — не шум, а работа: внутри микрозадача.
    if (store.s.rng.chance(0.38)) {
      void this.taskWindow();
      return;
    }
    const spec = pickWindow(store.s.rng, store.get('weird'), store.s.shift);
    this.wm.spawn(spec);
    store.add('stress', 0.6);
    this.syncWindowStat();
  }

  /** Окно с микроигрой. Можно не открывать — но тогда оно висит и мешает. */
  private async taskWindow(): Promise<void> {
    const g = pickGame(store.s.rng, store.s.shift);
    const titles = [
      'СИСТЕМА · задача оператору',
      'АВТОЗАДАЧА · требуется действие',
      'ЭКСПЛУАТАЦИЯ · проверка',
      'ОТДЕЛ КАЧЕСТВА · контрольное задание',
    ];
    let uid = '';
    uid = this.wm.spawnTask(store.s.rng.pick(titles), (body) => {
      void playMini(body, g).then((r) => {
        applyMiniResult(g, r.ok, r.streak);
        this.syncWindowStat();
        toast({
          text: r.ok
            ? r.streak > 1
              ? `Задача закрыта. Серия ×${r.streak}`
              : 'Задача закрыта'
            : 'Задача провалена',
          icon: r.ok ? '✓' : '✕',
          kind: r.ok ? 'good' : 'bad',
        });
        window.setTimeout(() => this.wm.close(uid), 420);
      });
    });
    this.syncWindowStat();
  }

  /** Ночной эфир: кусок передачи, немного воздуха и слухи, которые сбываются. */
  private async radio(): Promise<void> {
    if (this.busy) {
      toast({ text: 'Не сейчас — абонент ждёт', icon: '⏸' });
      return;
    }
    const pool = RADIO.filter(
      (r) =>
        (r.fromNight ?? 1) <= store.s.shift &&
        (!r.needs || store.has(r.needs)) &&
        !store.has(`radio.heard.${r.id}`),
    );
    if (!pool.length) {
      toast({ text: 'В эфире помехи. Гоша, видимо, вышел', icon: '📻' });
      return;
    }
    const bit = store.s.rng.pick(pool);
    store.flag(`radio.heard.${bit.id}`);
    sfx.modem();
    this.term.add({ id: lid(), who: 'sys', name: '', kind: 'beat', time: store.s.clockMin, text: '📻 «НОЧНАЯ СТАВКА» · ГОША' });
    for (const line of bit.text) {
      await sleep(store.settings.fastText ? 350 : 1500);
      this.term.add({
        id: lid(),
        who: 'radio',
        name: 'радио',
        kind: 'text',
        time: store.s.clockMin,
        text: line,
        note: bit.note && line === bit.text[bit.text.length - 1] ? bit.note : undefined,
      });
    }
    if (bit.relief) store.add('stress', -bit.relief);
    if (bit.weird) store.add('weird', bit.weird);
    if (bit.sets) store.flag(bit.sets);
  }

  /** Сколько окон висит — это видно в строке показателей и это мешает. */
  private syncWindowStat(): void {
    const n = this.wm.count();
    this.term.setWindows(n);
    if (n >= 4) store.add('stress', 0.5);
  }

  private quizResult(): void {
    const r = store.s.rng;
    const who = r.pick([
      'Вы — <b>пустой стул</b>. Их двенадцать, а вас одиннадцать.',
      'Вы — <b>кот Пельмень</b>. Единственный сотрудник с положительным NPS.',
      'Вы — <b>пункт 8.2</b>. Разрешаете юмор, который невозможно пошутить.',
      'Вы — <b>обещанный платёж</b>. Всегда помогаете, но ненадолго.',
      'Вы — <b>рабочее место 7</b>. Вас нет в эксплуатации, но вы есть в графике.',
      'Вы — <b>ошибка 651</b>. Проблема не в вас, а в пароле, который сменили без вас.',
    ]);
    this.wm.spawn({
      id: 'quizres',
      kind: 'banner',
      title: 'результат теста',
      html: `<div class="smalltext" style="font-size:13px;line-height:1.5">${who}</div>`,
      buttons: [{ label: 'ПОДЕЛИТЬСЯ', primary: true }, { label: 'Закрыть' }],
      w: 300,
    });
  }

  // ═══════════════════════════ открытие обращения

  private toQueue(): void {
    this.active = null;
    this.busy = false;
    this.term.setHeader({ name: 'ОЧЕРЕДЬ', sub: 'выберите обращение', id: `смена ${store.s.shift}/${TOTAL_NIGHTS}` });
    this.term.setReplyLabel('');
    this.renderQueue();
    if (!this.checkNightEnd()) this.term.message('Выберите обращение в очереди слева.');
    void saveGame();
  }

  private checkNightEnd(): boolean {
    if (this.nightOver) return true;
    if (this.slots.some((s) => !s.done)) return false;
    this.nightOver = true;
    this.term.setReplyLabel('');
    this.term.action(
      store.s.shift >= TOTAL_NIGHTS ? 'Закрыть ночь инвентаризации' : 'Сдать смену',
      () => void this.endNight(),
    );
    this.term.add({
      id: lid(),
      who: 'sys',
      name: '',
      kind: 'beat',
      time: store.s.clockMin,
      text: 'Очередь пуста. Впервые за ночь.',
    });
    return true;
  }

  private async open(s: Slot): Promise<void> {
    if (this.busy || s.done) return;
    this.active = s;
    this.renderQueue();
    this.term.clearLog();
    if (s.entry.kind === 'story') await this.runStory(s, s.entry.d);
    else await this.runGenerated(s, s.entry.t);
  }

  // ═══════════════════════════ процедурное обращение

  /** Микроигра прямо в поле ответа — «пока абонент ищет кабель». */
  private async interlude(reason: string): Promise<void> {
    const g = pickGame(store.s.rng, store.s.shift);
    this.term.setReplyLabel(reason);
    const box = el('div');
    this.term.takeOver(box);
    const r = await playMini(box, g);
    applyMiniResult(g, r.ok, r.streak);
    this.term.syncStats();
  }

  private async runGenerated(s: Slot, t: GenTicket): Promise<void> {
    this.busy = true;
    this.term.setHeader({
      name: t.name,
      sub: `${t.handle} · ${t.problem.cat === 'tech' ? 'техническое' : t.problem.cat === 'money' ? 'финансовое' : 'общее'}`,
      live: true,
      id: `#${s.id.slice(-4)}`,
    });
    this.term.setReplyLabel('читает…');

    for (let i = 0; i < t.opening.length; i++) {
      const line = t.opening[i];
      const last = i === t.opening.length - 1;
      await this.incoming(
        t.name,
        line,
        t.weird && last ? 'glitch-text' : undefined,
        // Запоминающаяся реплика — её можно забрать в блокнот.
        t.noteFor(i) ?? undefined,
      );
    }

    let stage = 1;
    let guard = 0;
    while (guard++ < 6) {
      const opts = stage === 1 ? t.stage1 : t.stage2;
      const picked = await this.askGen(s, opts);
      if (!picked) return; // ушёл по таймеру

      await this.sendReply(t.name, picked.text);

      if (picked.probe && stage === 1) {
        stage = 2;
        // Пока абонент ходит смотреть — руки заняты чем-то ещё.
        if (store.s.rng.chance(0.42)) {
          await this.incoming(t.name, store.s.rng.pick(['секунду, пойду посмотрю', 'ща гляну', 'подождите, схожу']));
          await this.interlude('абонент отошёл');
        }
        for (const l of t.probeLines) await this.incoming(t.name, l);
        continue;
      }
      if (picked.correct) {
        await this.incoming(t.name, t.thanks);
        const bonusByProbe = stage === 2 || habits.has('speedrun') ? 1 : 0.7;
        store.apply({
          scales: {
            kpi: 7 * bonusByProbe + 2,
            trust: 9 * bonusByProbe,
            stress: -1,
          },
        });
        return this.close(s, stage === 2 ? 'resolved' : 'resolved', 'Обращение решено');
      }
      if (picked.escalate) {
        await this.incoming(t.name, 'Ладно. Передавайте.');
        store.apply({ scales: { kpi: -5, relTeam: -3, suspicion: 3 } });
        return this.close(s, 'escalated', 'Передано старшему оператору');
      }
      if (picked.close) {
        store.apply({ scales: { kpi: -3, trust: -6 } });
        return this.close(s, 'resolvedSlow', 'Обращение закрыто оператором');
      }
      if (picked.rude) {
        await this.incoming(t.name, t.angry);
        store.apply({ scales: { trust: -12, kpi: -3, suspicion: 4, stress: 3 } });
        if (store.s.rng.chance(0.55)) return this.close(s, 'complaint', 'Зарегистрирована жалоба');
        stage = 2;
        continue;
      }
      if (picked.warm) {
        await this.incoming(t.name, store.s.rng.pick(t.archetype.filler));
        store.apply({ scales: { trust: 6, stress: -2, kpi: -1 } });
        stage = 2;
        continue;
      }
      if (picked.joke) {
        const ok = store.s.rng.chance(0.62 + (t.trust - 50) / 200);
        await this.incoming(t.name, ok ? store.s.rng.pick(['ахахах ну ладно', 'хорошо сказано', 'смешно. но интернета нет']) : 'Мне не смешно.');
        store.apply({ scales: { trust: ok ? 7 : -7, stress: -4, suspicion: 3, kpi: -1 } });
        stage = 2;
        continue;
      }
      // пустышка
      await this.incoming(t.name, store.s.rng.pick([t.angry, 'я это уже пробовал', 'не помогло']));
      store.apply({ scales: { trust: -7, kpi: -2, stress: 2 } });
      stage = 2;
    }
    return this.close(s, 'resolvedSlow', 'Обращение закрыто по таймауту');
  }

  private askGen(s: Slot, opts: GenOption[]): Promise<GenOption | null> {
    return new Promise((res) => {
      let settled = false;
      const total = s.patienceTotal;
      const tick = () => {
        if (settled) return;
        if (total > 0) {
          this.term.setReplyLabel('ваш ответ', { left: s.patienceLeft, total });
          if (s.patienceLeft <= 0) {
            settled = true;
            res(null);
            return;
          }
        } else this.term.setReplyLabel('ваш ответ');
        requestAnimationFrame(tick);
      };
      tick();
      this.term.showOptions(
        opts.map((o) => ({
          text: o.text,
          rare: o.rare,
          onPick: () => {
            if (settled) return;
            settled = true;
            res(o);
          },
        })),
      );
    });
  }

  // ═══════════════════════════ сюжетное обращение

  private async runStory(s: Slot, d: Dialogue): Promise<void> {
    this.busy = true;
    const p = CLIENTS[d.client];
    this.term.setHeader({
      name: p.name,
      sub: `${p.handle} · ${p.presence}`,
      live: p.presence === 'в сети' || p.presence === 'бот',
      id: `#${String(d.order).padStart(4, '0')}`,
    });
    if (d.returnOf)
      this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', time: store.s.clockMin, text: 'Повторное обращение. Предыдущее закрыто как «решено»' });

    let nodeId: string | undefined = d.entry;
    let guard = 0;
    while (nodeId && guard++ < 40) {
      const node: Node | undefined = d.nodes[nodeId];
      if (!node) break;
      if (node.cond && !store.test(node.cond)) {
        nodeId = node.fallback;
        continue;
      }
      const r = await this.runNode(s, d, node);
      if (r.kind === 'goto') {
        nodeId = r.id;
        continue;
      }
      if (r.kind === 'scene') {
        await this.runScene(r.scene, r.id);
        return this.close(s, 'resolved', 'Обращение закрыто');
      }
      if (r.kind === 'resolve') return this.close(s, r.outcome, outcomeLabel(r.outcome));
      break;
    }
    return this.close(s, 'resolved', 'Обращение закрыто');
  }

  private async runNode(
    s: Slot,
    d: Dialogue,
    node: Node,
  ): Promise<
    | { kind: 'goto'; id: string }
    | { kind: 'resolve'; outcome: ClientOutcome }
    | { kind: 'scene'; scene: 'boss' | 'horror' | 'comfort'; id: string }
    | { kind: 'end' }
  > {
    for (const spec of node.incoming) {
      if (spec.cond && !store.test(spec.cond)) continue;
      await this.emitIncoming(d, spec);
    }
    const choices = node.choices.filter((c) => store.test(c.cond));
    if (!choices.length) return { kind: 'end' };

    const picked = await this.askStory(s, choices);
    if (!picked) {
      const t = node.onTimeout;
      store.apply(t, 'Молчание', 'Ответа не последовало. Абонент ждал, сколько мог.');
      if (t?.goto) return { kind: 'goto', id: t.goto };
      return { kind: 'resolve', outcome: t?.resolve ?? 'abandoned' };
    }

    await this.sendReply(CLIENTS[d.client].name, picked.text);
    store.apply(picked.effects, picked.text, picked.why);
    syncWeirdClass();
    if (picked.effects?.rules?.length) {
      codex.apply(
        picked.effects.rules.map((r) =>
          r.kind === 'strike'
            ? ({ kind: 'strike', clause: r.ruleId } as const)
            : r.kind === 'rewrite'
              ? ({ kind: 'rewrite', clause: r.ruleId, text: r.text ?? '' } as const)
              : ({ kind: 'reveal', clause: r.ruleId } as const),
        ),
      );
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

  private askStory(s: Slot, choices: Choice[]): Promise<Choice | null> {
    return new Promise((res) => {
      let settled = false;
      const total = s.patienceTotal;
      const tick = () => {
        if (settled) return;
        if (total > 0) {
          this.term.setReplyLabel('ваш ответ', { left: s.patienceLeft, total });
          if (s.patienceLeft <= 0) {
            settled = true;
            res(null);
            return;
          }
        } else this.term.setReplyLabel('ваш ответ');
        requestAnimationFrame(tick);
      };
      tick();
      this.term.showOptions(
        choices.map((c) => ({
          text: c.text,
          rare: c.voice === 'secret',
          onPick: () => {
            if (settled) return;
            settled = true;
            res(c);
          },
        })),
      );
    });
  }

  // ═══════════════════════════ ввод-вывод реплик

  private async incoming(
    name: string,
    text: string,
    glitch?: string,
    note?: { id: string; cat: NoteCat },
  ): Promise<void> {
    const who = name;
    this.term.showTyping(who);
    this.term.setSub('печатает…', true);
    const ms = store.settings.fastText ? 220 : Math.min(2400, 340 + text.length * 17);
    await sleep(ms);
    this.term.hideTyping();
    this.term.setSub('в сети', true);
    this.term.add({ id: lid(), who, name, text, time: store.s.clockMin, glitch, note });
  }

  /** Алёна печатает ответ — со звуком клавиатуры, потом он уходит в ленту. */
  private async sendReply(peer: string, text: string): Promise<void> {
    await this.term.compose(text);
    this.term.add({ id: lid(), who: 'me', name: 'Алёна', out: true, text, time: store.s.clockMin });
    this.term.setReplyLabel('отправлено');
    sfx.sent();
    void peer;
    await sleep(240);
  }

  private async emitIncoming(d: Dialogue, spec: IncomingSpec): Promise<void> {
    const peerId = spec.from ?? d.client;
    const name = CLIENTS[peerId]?.name ?? peerId;
    if (spec.delay) await sleep(store.settings.fastText ? spec.delay * 0.3 : spec.delay);
    const text = interpolate(spec.text ?? '');
    if (spec.kind === 'service') {
      this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', time: store.s.clockMin, text });
      return;
    }
    if (text || spec.kind === 'voice' || spec.kind === 'file') {
      this.term.showTyping(name);
      this.term.setSub(typingLabel(spec), true);
      const ms = spec.typing ?? Math.min(2600, 320 + text.length * 17);
      await sleep(store.settings.fastText ? Math.min(400, ms * 0.3) : ms);
      this.term.hideTyping();
      this.term.setSub(CLIENTS[peerId]?.presence ?? 'в сети');
    }
    this.term.add({
      id: lid(),
      who: peerId,
      name,
      text: spec.deleted || spec.kind === 'deleted' ? '— сообщение удалено —' : text,
      time: store.s.clockMin,
      kind: spec.kind === 'voice' ? 'voice' : spec.kind === 'file' ? 'text' : 'text',
      voiceSeconds: spec.voiceSeconds,
      file: spec.file,
      glitch: spec.glitch,
      note: spec.note,
    });
  }

  // ═══════════════════════════ завершение обращения

  private async close(s: Slot, outcome: ClientOutcome, label: string): Promise<void> {
    s.done = true;
    this.busy = false;
    const clientId = s.entry.kind === 'story' ? s.entry.d.client : s.id;
    recordOutcome(clientId, outcome);
    cardfile.note(
      s.entry.kind === 'story' ? clientId : `gen:${s.name}`,
      s.name,
      s.topic,
      outcome,
      s.entry.kind === 'story',
    );
    const tone = outcome === 'complaint' || outcome === 'abandoned' ? 'bad' : outcome === 'thanks' ? 'good' : undefined;
    this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', tone, time: store.s.clockMin, text: label });
    if (outcome === 'complaint') {
      sfx.complaint();
      store.apply({ scales: { kpi: -5, suspicion: 5, stress: 4 } });
    } else if (outcome === 'thanks') {
      sfx.resolved();
      store.apply({ scales: { stress: -4 } });
    } else if (outcome === 'resolved') sfx.resolved();

    this.renderQueue();
    await sleep(500);

    // Переменное подкрепление: изредка после закрытого обращения ночь
    // даёт передышку. Шанс выше, когда ты держишь себя в руках.
    const calm = 1 - store.get('stress') / 100;
    const good = outcome === 'resolved' || outcome === 'thanks';
    if (good && !this.nightOver && store.s.rng.chance(0.08 + calm * 0.14)) {
      const pool = store.get('relCat') > 40 ? ['cat', 'tea', 'window', 'silence'] : ['tea', 'window', 'thanks'];
      const pick = store.s.rng.pick(pool);
      await this.runScene('comfort', pick);
    }

    this.term.action('К очереди', () => this.toQueue());
    void saveGame();
  }

  // ═══════════════════════════ сцены

  private api(): SceneApi {
    const self = this;
    return {
      async say(peer, text) {
        const name = CLIENTS[peer]?.name ?? peer;
        await self.incoming(name, text);
        return lid();
      },
      async me(text) {
        await self.sendReply('', text);
        return lid();
      },
      service(text) {
        self.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', time: store.s.clockMin, text });
      },
      note(text, tone) {
        self.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', tone, time: store.s.clockMin, text });
      },
      wait: (ms) => sleep(ms),
      async choose(choices) {
        return new Promise((res) => {
          self.term.showOptions(
            choices.map((c) => ({ text: c.text, rare: c.voice === 'secret', onPick: () => res(c) })),
          );
        });
      },
      toast(text, icon, kind) {
        toast({ text, icon, kind });
      },
      presence(text, live) {
        self.term.setSub(text, !!live);
      },
      replaceLast(text) {
        const nodes = self.term.root.querySelectorAll('.log .line');
        const last = nodes[nodes.length - 1];
        const body = last?.querySelector('.body > span:last-child');
        if (body) body.textContent = text;
      },
      cat(on) {
        if (on && !self.catEl) {
          self.catEl = el('div', 'cat', '🐈');
          self.root.appendChild(self.catEl);
        } else if (!on && self.catEl) {
          self.catEl.remove();
          self.catEl = null;
        }
      },
    };
  }

  async runScene(kind: 'boss' | 'horror' | 'comfort', id: string): Promise<void> {
    if (kind === 'boss') {
      duck(0.42);
      const fight = new BossFight(id);
      this.term.takeOver(fight.element);
      const res = await fight.start();
      duck(0.55);
      const def = BOSSES[id];
      const out = res === 'spare' ? def.onSpare : res === 'kill' ? def.onKill : def.onLose;
      for (const line of out.text) {
        if (!line) continue;
        await sleep(560);
        this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', time: store.s.clockMin, text: line });
      }
      await sleep(700);
      return;
    }
    const scene = kind === 'horror' ? HORROR_SCENES[id] : COMFORT_SCENES[id];
    if (!scene) return;
    this.term.message(kind === 'horror' ? '…' : 'перерыв');
    await scene(this.api());
    syncWeirdClass();
    await sleep(500);
  }

  // ═══════════════════════════ конец ночи

  private async endNight(): Promise<void> {
    if (this.clockTimer !== null) clearInterval(this.clockTimer);
    if (this.winTimer !== null) clearTimeout(this.winTimer);
    this.wm.closeAll();
    bus.emit(EV.shiftEnded, store.s.shift);
    const rent = maybeChargeRent();
    const pay = applyShiftPay();
    codex.nightlyDrift(store.s.shift);
    void saveGame();

    const last = store.s.shift >= TOTAL_NIGHTS;
    showNightReport(pay, rent, last, () => {
      if (last) {
        void this.finish();
        return;
      }
      // Между ночами Алёна что-то в себе меняет — это единственный способ
      // игрока влиять на правила напрямую.
      showHabitPick(store.s.shift + 1, () => void this.startNight(store.s.shift + 1));
    });
  }

  private async finish(): Promise<void> {
    this.settleAxes();
    const e = resolveEnding();
    store.s.endingId = e.id;
    const epi = buildEpilogue();
    const rec = {
      endingId: e.id,
      endingTitle: e.title,
      at: Date.now(),
      shift: store.s.shift,
      scales: { ...store.s.scales },
      axes: { ...store.s.axes },
      seed: store.s.seed,
      difficulty: store.s.difficulty,
      flags: Array.from(store.s.flags),
    };
    await recordRun(rec);
    store.s.runs.unshift(rec);
    bus.emit(EV.ending, e.id);
    duck(0.45, 1.2);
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
        codex.reset();
        habits.reset();
        nightEvents.clear();
        document.body.className = '';
        duck(0.55, 0.6);
        void this.startNight(1);
      },
      onGallery: () => openGallery(),
    });
  }

  /** Доводим оси до финального состояния по шкалам и флагам. */
  private settleAxes(): void {
    const a = store.s.axes;
    if (store.get('money') >= 42000 && a.freedom !== 'debt' && a.freedom !== 'free') a.freedom = 'stuck';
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
    if (a.swallow === 'merged' && store.get('kpi') >= 88 && (a.status === 'vanished' || a.status === 'fired'))
      a.swallow = 'becameVoice';
    if (store.has('major.voice_archive') && a.swallow !== 'deleted') a.swallow = 'becameVoice';
  }

  // ═══════════════════════════ отладочный мост (QA)

  async debugJump(opts: {
    night?: number;
    flags?: string[];
    scales?: Record<string, number>;
    scene?: ['horror' | 'comfort' | 'boss', string];
    endNight?: boolean;
    ending?: boolean;
    popup?: string;
    mini?: string;
    habit?: string;
  }): Promise<void> {
    if (opts.night) {
      store.s.shift = opts.night;
      store.curStat();
    }
    for (const f of opts.flags ?? []) store.flag(f);
    for (const [k, v] of Object.entries(opts.scales ?? {})) store.set(k as never, v);
    syncWeirdClass();
    if (opts.habit) {
      habits.take(opts.habit);
      return;
    }
    if (opts.mini) {
      const g = gameById(opts.mini);
      if (g) {
        this.wm.spawnTask('СИСТЕМА · задача оператору', (body) => {
          void playMini(body, g);
        });
      }
      return;
    }
    if (opts.popup) {
      const spec = pickWindow(store.s.rng, store.get('weird'), store.s.shift);
      this.wm.spawn(spec);
      this.syncWindowStat();
      return;
    }
    if (opts.scene) {
      this.term.clearLog();
      this.term.setHeader({ name: opts.scene[1], sub: 'отладка', id: 'DEBUG' });
      await this.runScene(opts.scene[0], opts.scene[1]);
      this.term.action('К очереди', () => this.toQueue());
      return;
    }
    if (opts.endNight) {
      await this.endNight();
      return;
    }
    if (opts.ending) {
      await this.finish();
      return;
    }
    await this.startNight(store.s.shift);
  }

  destroy(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    if (this.clockTimer !== null) clearInterval(this.clockTimer);
    if (this.winTimer !== null) clearTimeout(this.winTimer);
    this.term.destroy();
  }
}

function outcomeLabel(o: ClientOutcome): string {
  return {
    resolved: 'Обращение решено',
    resolvedSlow: 'Обращение закрыто частично',
    escalated: 'Передано старшему оператору',
    abandoned: 'Абонент покинул диалог',
    complaint: 'Зарегистрирована жалоба',
    thanks: 'Благодарность · оценка 5 из 5',
  }[o];
}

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
  if (spec.kind === 'file') return 'отправляет файл…';
  return 'печатает…';
}
