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
import { career } from '../sim/career';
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
import {
  beginNightPool,
  generateTicket,
  runTool,
  ticketsForNight,
  type FixOption,
  type GenTicket,
} from '../sim/generator';
import { roster } from '../sim/roster';
import { approach } from '../sim/approach';
import { dial } from '../sim/stations';
import { ideas } from '../sim/ideas';
import { TALK_LABEL, type TalkMode } from '../data/talk';
import { admitPower, admitReply, explainPower, explainReply, interjection, pickTalk } from '../sim/talkpick';
import { describePersona } from '../sim/persona';
import { SYMPTOMS, problemsInGroup } from '../data/problems';
import { availableTools, toolCost, type Tool } from '../sim/tools';
import { applyShiftPay, maybeChargeRent } from '../sim/economy';
import { recordOutcome } from '../sim/client';
import { cardfile } from '../sim/cardfile';
import { BossFight } from '../bosses/boss';
import { BOSSES } from '../bosses/defs';
import { HORROR_SCENES } from '../horror/triggers';
import { APPROACH_SCENES } from '../horror/approach-scenes';
import { COMFORT_SCENES } from '../comfort/scenes';
import { syncWeirdClass } from '../horror/glitch';
import {
  showNightReport,
  showEnding,
  openDossier,
  openGallery,
  openNotebook,
  showHabitPick,
  showStationPick,
  showApproach,
  showDuo,
  showRetrain,
} from '../ui/panels';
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
  /** нрав абонента: во сколько раз быстрее тает терпение */
  drain: number;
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
  private endlessStreak = 0;
  private endlessFails = 0;
  /** сцены подхода показываются по одному разу за прогон */
  private seenScenes = new Set<string>();
  /** сколько раз за смену приборы соврали — нужно для подсказок */
  private sawFake = 0;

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
    // привычки, подход и станция множат показатели в одном месте,
    // чтобы не разносить правила по всему коду
    store.scaleMods = {
      stress: () => habits.stressMul() * approach.mul('stressMul') * dial.mul('stressMul'),
      kpi: () => habits.kpiMul() * approach.mul('kpiMul') * dial.mul('kpiMul'),
      trust: () => habits.trustMul() * approach.mul('trustMul'),
      weird: () => dial.mul('weirdMul'),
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
    this.maxWindows = 0;
    this.sawFake = 0;
    resetStreak();
    notebook.load();
    cardfile.load();
    this.term.setNotes(notebook.count());
    this.term.setPresence(approach.faded);
    this.slots = [];
    this.active = null;
    syncWeirdClass();
    startRoomTone();
    startTrack();
    habits.nightlyTick();
    dial.newNight();
    approach.tally.handled = Math.max(approach.tally.handled, 0);
    const evs = nightEvents.roll(store.s.rng, n);
    bus.emit('events:changed', nightEvents.tickerLine());
    bus.emit(EV.shiftStarted, n);

    // ── собираем очередь: сюжетные обращения + процедурные
    roster.noteNight(n);
    beginNightPool(store.s.rng, n);
    const story = dialoguesForNight(n).filter((d) => store.test(d.cond));
    for (const d of story) roster.mark('regular', d.client);
    const genCount = ticketsForNight(n);
    const gens: GenTicket[] = [];
    for (let i = 0; i < genCount; i++) gens.push(generateTicket(store.s.rng, n, i));

    // «На скорость»: те, кого закрыли неверно, возвращаются сами
    if (approach.rules().tail && approach.tail.length) {
      const back = approach.tail.splice(0, Math.min(2, Math.ceil(approach.tail.length / 3)));
      for (const old of back) {
        const t = generateTicket(store.s.rng, n, gens.length + 90);
        t.name = old.name;
        t.aggression = Math.min(100, t.aggression + 30);
        t.patience = Math.round(t.patience * 0.7);
        t.tag = { text: 'ПОВТОР', cls: 'hot' };
        t.opening = [
          t.persona.voiced('Это снова я. Вы мне в прошлый раз ответили, и это не сработало.'),
          t.persona.say(`Тема та же: ${old.topic.toLowerCase()}. Только теперь я злой.`, store.s.rng),
        ];
        gens.push(t);
      }
    }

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

    // ── настройка приёмника: один выбор на всю смену.
    // Сначала даём заглянуть в зал — выбор вслепую не бывает интересным.
    const peekHint =
      n === 1
        ? 'Первая смена. Света сказала: «бери по одному, не геройствуй».'
        : store.get('weird') >= 50
          ? 'Экран сегодня моргает чаще обычного. Показаниям верь не всему.'
          : store.get('stress') >= 60
            ? 'Руки дрожат со вчерашнего. Кружка на столе холодная.'
            : approach.current
              ? `Вы работаете «${approach.current.name.toLowerCase()}». Под это и выбирайте.`
              : 'Пока непонятно, какая будет ночь. Обычно это и значит — обычная.';
    await new Promise<void>((res) =>
      showStationPick(n, res, {
        queue: this.slots.length,
        events: evs.map((e) => e.title),
        hint: peekHint,
      }),
    );
    const st = dial.current;
    this.term.add({
      id: lid(),
      who: 'radio',
      name: 'Приёмник',
      time: 0,
      text: `${st.dial} · ${st.name}. ${store.s.rng.pick(st.ident)}`,
    });
    if (dial.forecast() && evs.length) {
      // «Радио-Информ» честно предупреждает и даёт шанс подготовиться
      for (const e of evs)
        if (e.counter)
          this.term.add({
            id: lid(),
            who: 'radio',
            name: 'Приёмник',
            time: 0,
            text: `Сводка: ${e.title.toLowerCase()}. ${e.counter.hint}`,
          });
    }
    if (dial.roomLoud())
      this.term.add({
        id: lid(),
        who: 'sys',
        name: '',
        kind: 'sys',
        tone: 'weird',
        time: 0,
        text: 'Приёмник выключен. Слышно вентилятор, воду в стояке и, кажется, чей-то стул в другом конце зала.',
      });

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
        drain: 1,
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
      // «человек без времени» ждёт сколько угодно — и это не подарок
      drain: t.special?.rules.freeze ? 0 : t.persona.temper.drain,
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
      if (career.mode === 'endless') this.term.setScore(this.endlessStreak, career.endlessBest);
      else this.term.setClock(store.s.clockMin);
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
        s.patienceLeft -= dt * habits.patienceDrain() * s.drain;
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
  private maxWindows = 0;

  private syncWindowStat(): void {
    const n = this.wm.count();
    if (n > this.maxWindows) this.maxWindows = n;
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
    if (this.maybeApproachScene()) return;
    if (this.maybeBreak()) return;
    if (!this.checkNightEnd()) this.term.message('Выберите обращение в очереди слева.');
    void saveGame();
  }

  /**
   * Передышка.
   *
   * Раньше уютные сцены выпадали только из сюжетных реплик, и человек,
   * который шёл по процедурным обращениям, не видел их совсем. Теперь
   * они приходят сами: когда напряжение высокое, а очередь позволяет.
   * Это и есть вторичный цикл, без которого длинная смена выматывает.
   */
  private maybeBreak(): boolean {
    if (this.nightOver || career.mode === 'endless') return false;
    const pool = ['smoke', 'arsen_food', 'nothing_happens', 'sveta_tip', 'tea', 'window']
      .filter((id) => !this.seenScenes.has(id))
      .filter((id) => (id === 'sveta_tip' ? this.sawFake >= 2 && !store.has('lie.sveta') : true))
      .filter((id) => (id === 'nothing_happens' ? this.slots.filter((x) => !x.done).length <= 2 : true));
    if (!pool.length) return false;
    const tense = store.get('stress') >= 45;
    const late = store.s.clockMin >= 120;
    if (!tense && !late) return false;
    // примета вранья — не лотерея: если игрок её видел дважды, Света придёт
    const forced = pool.includes('sveta_tip');
    if (!forced && !store.s.rng.chance(0.26)) return false;
    const id = forced ? 'sveta_tip' : store.s.rng.pick(pool);
    this.seenScenes.add(id);
    void this.runScene('comfort', id).then(() => {
      this.term.message('Выберите обращение в очереди слева.');
      this.checkNightEnd();
      void saveGame();
    });
    return true;
  }

  /**
   * Хоррор, выросший из того, как вы работаете.
   *
   * Сцена не выпадает случайно: у каждого подхода свои две, и показываются
   * они только когда странность накопилась. Чудовище должно быть вашим.
   */
  private maybeApproachScene(): boolean {
    const pool = approach.horrorPool().filter((id) => !this.seenScenes.has(id));
    if (!pool.length || this.nightOver) return false;
    if (store.get('weird') < 34 || store.s.shift < 3) return false;
    if (!store.s.rng.chance(0.3)) return false;
    const id = store.s.rng.pick(pool);
    this.seenScenes.add(id);
    void this.runScene('horror', id).then(() => {
      this.term.message('Выберите обращение в очереди слева.');
      this.checkNightEnd();
      void saveGame();
    });
    return true;
  }

  /** Бессменка: очередь не кончается, терпения всё меньше, счёт растёт. */
  private refillEndless(): void {
    const streak = this.endlessStreak;
    const add = 2 + Math.floor(streak / 6);
    const night = Math.min(7, 2 + Math.floor(streak / 5));
    // мешки пополняются на каждом заходе: в бессменке повторы заметнее всего
    if (streak % 6 === 0) beginNightPool(store.s.rng, night);
    for (let i = 0; i < add; i++) {
      const t = generateTicket(store.s.rng, night, this.slots.length + i);
      t.patience = Math.max(28, Math.round(t.patience * Math.pow(0.965, streak)));
      this.slots.push(this.toSlot({ kind: 'gen', t }));
    }
    this.renderQueue();
  }

  private checkNightEnd(): boolean {
    if (this.nightOver) return true;
    if (career.mode === 'endless') {
      if (this.slots.filter((x) => !x.done).length <= 2) this.refillEndless();
      return false;
    }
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
      const last = i === t.opening.length - 1;
      await this.incoming(
        t.name,
        t.opening[i],
        t.weird && last ? 'glitch-text' : undefined,
        t.noteFor(i) ?? undefined,
      );
    }

    let talked = 0;
    let attempts = 0;
    const sp = t.special?.rules ?? {};
    const maxTries = sp.oneShot ? 1 : 3;
    // «эхо на линии»: результат проверки лежит здесь до следующего действия
    let pending: [string, string] | null = null;
    const spend = (sec: number): void => {
      if (sp.freeze) {
        // время у него не кончается — кончается терпение у показателей
        store.apply({ scales: { kpi: -Math.max(1, Math.round(sec / 6)) } });
        return;
      }
      s.patienceLeft = Math.max(0, s.patienceLeft - sec);
    };
    const flush = (): void => {
      if (!pending) return;
      this.probeLine(pending[0], pending[1]);
      pending = null;
    };
    // трещина: один раз за разговор человек говорит то, что ему не свойственно
    let cracked = false;
    const maybeCrack = async (): Promise<void> => {
      if (cracked || sp.noTalk) return;
      const low = s.patienceTotal > 0 && s.patienceLeft / s.patienceTotal < 0.34;
      if (!low && !store.s.rng.chance(0.12)) return;
      cracked = true;
      const c = t.persona.crack;
      await this.incoming(t.name, t.persona.voiced(c.line), undefined, {
        id: `crack_${t.id}`,
        cat: 'people',
      });
      store.apply({ scales: { trust: c.trust, stress: c.trust > 0 ? -2 : 2 } });
      s.patienceLeft = Math.max(0, Math.min(s.patienceTotal, s.patienceLeft + c.patience));
    };
    /**
     * Показания приборов. При высокой странности линия иногда возвращает
     * не то, что есть, а то, что хочет, чтобы вы увидели.
     *
     * Это не подножка: у вранья есть примета. Заголовок ложного показания
     * набран без разрядки, и об этом прямо написано в Своде — тот, кто
     * читает документ, получает за это настоящее преимущество.
     * «Тишина» на приёмнике и ясная голова режут частоту вранья.
     */
    const liar = (): boolean => {
      const w = store.get('weird');
      if (w < 52) return false;
      const base = Math.min(0.3, (w - 52) / 160);
      return store.s.rng.chance(base * dial.clarity() * (habits.has('coldhead') ? 0.5 : 1));
    };
    const report = (name: string, text: string): void => {
      let shown = text;
      let fake = false;
      if (liar()) {
        fake = true;
        shown = store.s.rng.pick([
          'линия в норме, отклонений нет',
          'по данным системы всё в порядке',
          'оборудование отвечает штатно',
          'абонент подтверждает: всё работает',
        ]);
        store.add('weird', 2);
        this.sawFake++;
        // Приём из детективных игр: к одному открытию ведёт несколько
        // независимых дорог, и ни одна не называет ответ прямо.
        if (this.sawFake === 2 && !store.has('lie.noticed')) {
          store.flag('lie.noticed');
          notebook.add({
            id: 'n_lie_noticed',
            text: 'второй раз за ночь проверка сказала «всё в норме», когда ничего не в норме. и оба раза заголовок выглядел как-то плоско',
            cat: 'system',
            from: 'Алёна',
          });
        }
        if (this.sawFake === 4 && !store.has('lie.confirmed')) {
          store.flag('lie.confirmed');
          this.probeLine('ЛАСТОЧКА', 'сверка показаний: расхождение с журналом по четырём запросам за смену');
        }
        // сам абонент иногда замечает то же самое со своей стороны
        if (store.s.rng.chance(0.25) && !sp.noTalk)
          void this.incoming(t.name, t.persona.say('у вас там буквы как-то прыгают. или у меня', store.s.rng));
      }
      if (sp.delayed) {
        flush();
        pending = [name, shown];
        this.probeLine(name, 'запрос ушёл, ответ будет не сразу');
      } else this.probeLine(name, shown, fake);
    };

    while (s.patienceLeft > 0 && attempts < maxTries) {
      const action = await this.console(s, t, talked);
      if (!action) return;

      if (action.kind === 'tool') {
        const tool = action.tool;
        spend(sp.costly ? toolCost(tool) * 2 : toolCost(tool));
        t.used.add(tool.id);
        if (sp.shuffleFixes) t.fixes = store.s.rng.shuffle(t.fixes);
        if (tool.id === 'swallow' && this.sawFake > 0) {
          // модуль умеет сверить показания с журналом — это второй путь
          // к той же догадке, для тех, кто не читает Свод
          this.probeLine(
            'ЛАСТОЧКА',
            `за эту смену ${this.sawFake} ${this.sawFake === 1 ? 'показание не совпало' : 'показания не совпали'} с журналом. ` +
              'признак расхождения — заголовок проверки без разрядки',
          );
          store.flag('lie.confirmed');
          continue;
        }
        if (tool.id === 'codex') {
          approach.bump('codexOpens');
          this.codexView.focusClause(t.problem.codexRef);
          this.probeLine('СВОД', `открыт пункт ${t.problem.codexRef}`);
          continue;
        }
        if (tool.id === 'reset') {
          const eff = t.problem.resetEffect ?? 'no';
          report(
            'СБРОС',
            eff === 'fix'
              ? 'сессия перезапущена. абонент пишет: «о, пошло!»'
              : eff === 'temp'
                ? 'сессия перезапущена. заработало, но ненадолго — причина осталась'
                : 'сессия перезапущена. ничего не изменилось',
          );
          if (eff === 'fix') {
            await this.incoming(t.name, t.thanks);
            store.apply({ scales: { kpi: 8, trust: 10, stress: -1 } });
            return this.close(s, 'resolved', 'Обращение решено');
          }
          continue;
        }
        // «Устройство» — это просьба к живому человеку сходить посмотреть.
        // Пока он ходит, руки заняты чем-то ещё.
        if (tool.id === 'device' && store.s.rng.chance(0.45)) {
          await this.incoming(t.name, store.s.rng.pick(['секунду, пойду гляну', 'ща посмотрю', 'подождите, схожу']));
          await this.interlude('абонент отошёл');
        }
        report(tool.name, runTool(t, tool.id, store.s.rng));
        // человек на том конце не молчит, пока вы смотрите приборы
        if (!sp.noTalk && t.used.size >= 2 && store.s.rng.chance(0.33))
          await this.incoming(t.name, interjection(t.persona, store.s.rng, store.s.shift));
        // «По Своду»: документ сам находит статью под первую же проверку
        if (approach.rules().freeHint && t.used.size === 1) {
          this.codexView.focusClause(t.problem.codexRef);
          this.probeLine('СВОД', `сам открылся на п. ${t.problem.codexRef}`);
        }
        await maybeCrack();
        continue;
      }

      if (action.kind === 'talk') {
        talked++;
        spend(3);
        await this.sendReply(t.name, action.text);
        flush();
        const w = t.persona.temper.warmth;
        if (action.mode === 'warm') {
          approach.bump('warm');
          // тёплый разговор открывает человека: деталь уходит в блокнот
          const opened = !t.hookShown && store.s.rng.chance(0.5 * w);
          await this.incoming(
            t.name,
            opened ? t.persona.say(t.hook, store.s.rng) : t.persona.filler(store.s.rng),
            undefined,
            opened ? { id: `hook_${t.id}`, cat: 'people' } : undefined,
          );
          if (opened) {
            t.hookShown = true;
            approach.bump('hooks');
          }
          store.apply({ scales: { trust: Math.round(7 * w), stress: -2, kpi: -1 } });
          s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + Math.round(14 * w) + (approach.rules().patience ?? 0));
          // «По-человечески»: иногда человек, которого выслушали, чинит всё сам
          const selfSolve = approach.rules().selfSolve ?? 0;
          if (selfSolve && store.s.rng.chance(selfSolve)) {
            await this.incoming(
              t.name,
              t.persona.say('…стойте. Я пока говорил, пошевелил провод, и оно заработало. Извините.', store.s.rng),
            );
            store.apply({ scales: { kpi: 6, trust: 12, stress: -3, money: 30 } });
            return this.close(s, 'thanks', 'Решилось само, пока вы слушали');
          }
        } else if (action.mode === 'joke') {
          const ok = store.s.rng.chance(0.6 * w + (t.trust - 50) / 200);
          await this.incoming(
            t.name,
            ok
              ? t.persona.say(store.s.rng.pick(['ахахах ну ладно', 'хорошо сказано', 'смешно. но интернета нет']), store.s.rng)
              : 'Мне не смешно.',
          );
          store.apply({ scales: { trust: ok ? 8 : -8, stress: -4, suspicion: 3 } });
          if (ok) s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + 10);
        } else if (action.mode === 'explain') {
          // показать ход мысли: дотошный и недоверчивый покупаются на метод
          approach.bump('explained');
          const e = explainPower(t.persona);
          await this.incoming(t.name, explainReply(t.persona, store.s.rng));
          store.apply({
            scales: { trust: Math.round(9 * e), suspicion: Math.round(-4 * e), stress: -1, kpi: 1 },
          });
          s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + Math.round(16 * e));
        } else if (action.mode === 'admit') {
          // сказать, что не знаешь: с одними снимает всё, с другими рушит
          approach.bump('admitted');
          const a = admitPower(t.persona);
          await this.incoming(t.name, admitReply(t.persona, store.s.rng));
          store.apply({
            scales: {
              trust: Math.round(13 * a),
              stress: a > 0 ? -6 : 6,
              kpi: a > 0 ? -2 : -6,
              suspicion: a > 0 ? 0 : 7,
            },
          });
          if (a > 0) {
            s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + Math.round(20 * a));
            store.flag('skill.honest');
          } else spend(16);
        } else {
          approach.bump('press');
          // с въедливым нажим работает, с виноватым — ломает всё
          const p = t.persona.temper.press;
          await this.incoming(
            t.name,
            p > 1
              ? t.persona.say('Наконец-то по делу. Хорошо, слушаю.', store.s.rng)
              : t.persona.angry(store.s.rng),
          );
          store.apply({
            scales: { trust: Math.round(-11 * p), suspicion: 4, stress: p < 0 ? 5 : 1 },
          });
          if (p > 1) s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + 12);
          else spend(12);
        }
        continue;
      }

      if (action.kind === 'pass') {
        const free = !!approach.duoRules().freeEscalate;
        spend(free ? 4 : 15);
        await this.sendReply(
          t.name,
          free
            ? 'Передаю ваше обращение в профильную группу с полным описанием. Там посмотрят утром.'
            : 'Я передам обращение старшему оператору. Он свяжется с вами.',
        );
        await this.incoming(
          t.name,
          free
            ? t.persona.say('Ну хоть кто-то оформил по-человечески. Спасибо.', store.s.rng)
            : t.persona.say('То есть вы мне не поможете.', store.s.rng),
        );
        store.apply({
          scales: free
            ? { kpi: -1, trust: 2, stress: -5 }
            : { kpi: -6, trust: -10, stress: -7, suspicion: 2 },
        });
        return this.close(s, 'escalated', free ? 'Передано в профильную группу' : 'Передано старшему оператору');
      }

      const pick = await this.pickFix(s, t);
      if (!pick) return;
      attempts++;
      // «По Своду»: документ иногда отправляет свою формулировку вместо вашей
      const rewrite = approach.rules().rewrite ?? 0;
      const translate = !!approach.duoRules().translate;
      const rewritten = rewrite > 0 && store.s.rng.chance(rewrite);
      if (rewritten && translate) {
        // «Переводчик»: то же предписание, но сказанное по-человечески
        approach.bump('byBook');
        approach.bump('explained');
        await this.sendReply(t.name, `${pick.text} Это по правилам, если что — п. ${t.problem.codexRef}. Но я вам по-человечески говорю.`);
        await this.incoming(
          t.name,
          t.persona.say('Вот спасибо. Мне до вас это же самое читали, я ни слова не понял.', store.s.rng),
        );
        store.apply({ scales: { trust: 12, kpi: 4, suspicion: 4 } });
      } else if (rewritten) {
        approach.bump('byBook');
        await this.sendReply(t.name, `В соответствии с п. ${t.problem.codexRef}: ${lowerFirst(pick.text)}`);
        this.probeLine('СВОД', 'формулировка приведена к утверждённой');
        store.apply({ scales: { trust: -5, kpi: 3, weird: 2 } });
      } else await this.sendReply(t.name, pick.text);
      flush();
      if (sp.mirror) await this.incoming(t.name, t.persona.voiced(`«${pick.text}» — это вы мне сейчас сказали?`));

      if (pick.correct) {
        // «два в одном»: первая причина была не единственной
        if (t.second) {
          const next = t.second;
          t.second = undefined;
          await this.incoming(t.name, t.persona.say('Ага, это пошло. А вот вторая беда осталась.', store.s.rng));
          await this.incoming(t.name, t.persona.say(store.s.rng.pick(SYMPTOMS[next.group]), store.s.rng));
          t.problem = next;
          t.suspects = problemsInGroup(next.group);
          t.fixes = store.s.rng
            .shuffle(t.suspects)
            .slice(0, Math.min(5, t.suspects.length))
            .map((p) => ({ text: p.fix, problemId: p.id, correct: p.id === next.id }));
          if (!t.fixes.some((f) => f.correct))
            t.fixes[0] = { text: next.fix, problemId: next.id, correct: true };
          t.used.clear();
          attempts = 0;
          store.apply({ scales: { kpi: 4, trust: 6 } });
          s.patienceLeft = Math.min(s.patienceTotal, s.patienceLeft + 30);
          continue;
        }

        await this.incoming(t.name, t.thanks);
        const probes = t.used.size;
        const speed = probes <= 1 ? 1.5 : probes === 2 ? 1.25 : probes === 3 ? 1 : 0.82;
        const firstTry = attempts === 1 ? 1 : 0.6;
        if (probes <= 2 && attempts === 1) approach.bump('snap');
        store.apply({
          scales: {
            kpi: Math.round(8 * speed * firstTry * t.kpiMul),
            trust: Math.round(10 * speed * firstTry) + dial.trustBonus() / 4,
            stress: -1,
            money: Math.round(40 * speed * t.payMul * approach.mul('payMul') * dial.mul('payMul')),
          },
        });
        // «Свои люди»: постоянный благодарит лично. «Конвейер»: платят чаще
        const patron = approach.duoRules().patronage ?? 0;
        const rate = approach.duoRules().cashRate ?? 0;
        if (!sp.cash && (store.s.rng.chance(patron * (t.persona.temper.warmth > 1 ? 1 : 0.4)) || store.s.rng.chance(rate))) {
          const tip = 300 + store.s.rng.int(0, 6) * 100;
          await this.incoming(
            t.name,
            t.persona.say(`Я вам сейчас переведу ${tip}. Не компании. Вам. Не отказывайтесь.`, store.s.rng),
          );
          approach.bump('cash');
          store.apply({ scales: { money: tip, suspicion: 7 } });
          toast({ text: `${tip} ₽ лично вам`, icon: '₽', kind: 'good' });
          store.flag('took.cash');
        }
        if (sp.cash) {
          // деньги мимо кассы: приятно сейчас, объясняться потом
          approach.bump('cash');
          store.apply({ scales: { money: sp.cash, suspicion: 12, kpi: -4 } });
          toast({ text: `Перевод ${sp.cash} ₽ лично вам`, icon: '₽', kind: 'good' });
          store.flag('took.cash');
        }
        if (sp.honest) {
          // он сказал правду, Свод велел молчать — ответ по правде стоит денег
          store.apply({ scales: { suspicion: 9, kpi: 3, money: -160 } });
          this.probeLine('СВОД', `п. ${t.problem.codexRef} — такое разглашение не предусмотрено. Удержание 160 ₽`);
        }
        if (probes <= 2 && attempts === 1) {
          toast({ text: probes === 1 ? 'С одной проверки. Чисто' : 'С двух проверок. Чисто', icon: '◆', kind: 'good' });
          store.flag('skill.clean_diag');
        }
        if (t.special?.note)
          notebook.add({ id: `sp_${t.special.id}`, text: t.special.note, cat: 'people', from: t.name });
        // «По-человечески»: кого выслушали, тот приходит снова
        const backAgain = sp.loop || store.s.rng.chance(approach.rules().returns ?? 0);
        if (backAgain && !this.nightOver) {
          const again = generateTicket(store.s.rng, store.s.shift, this.slots.length + 40);
          again.name = t.name;
          again.handle = t.handle;
          again.opening = [
            t.persona.say(
              sp.loop ? 'Это снова я. Оно опять.' : 'Это опять я. Вы извините, я уже к вам привык.',
              store.s.rng,
            ),
            again.opening[1] ?? '',
          ].filter(Boolean);
          this.slots.push(this.toSlot({ kind: 'gen', t: again }));
          this.renderQueue();
        }
        return this.close(s, 'resolved', 'Обращение решено');
      }

      await this.incoming(t.name, store.s.rng.pick([t.angry, 'я это уже делал', 'не помогло. совсем']));
      // «На чутьё»: отвечать без проверок можно, но промах стоит вдвое
      const blind = !!approach.duoRules().hunch && t.used.size === 0;
      store.apply({ scales: { trust: blind ? -18 : -9, kpi: -3, stress: blind ? 5 : 3 } });
      approach.noteWrong(t.name, t.topic);
      await maybeCrack();
      if (career.oneShot()) {
        store.apply({ scales: { kpi: -5 } });
        return this.close(s, 'complaint', 'Диагноз неверен · обращение закрыто');
      }
      spend(10);
      t.fixes = t.fixes.filter((f) => f.problemId !== pick.problemId);
      if (!t.fixes.length) break;
    }

    if (s.patienceLeft <= 0) return;
    store.apply({ scales: { kpi: -4, trust: -8 } });
    return this.close(s, 'resolvedSlow', 'Обращение закрыто без решения');
  }

  private probeLine(name: string, text: string, fake = false): void {
    this.term.add({
      id: lid(),
      who: 'sys',
      name: '',
      kind: 'sys',
      time: store.s.clockMin,
      text: `**${name}** · ${text}`,
    });
    const node = this.term.root.querySelector('.log .sysline:last-child');
    node?.classList.add('probe');
    // примета ложного показания: заголовок без разрядки. Написано в п. 19.7
    if (fake) node?.classList.add('probe-flat');
    sfx.queued();
  }

  /** Пульт: ждём действия игрока или ухода абонента. */
  private console(
    s: Slot,
    t: GenTicket,
    talked: number,
  ): Promise<
    | { kind: 'tool'; tool: Tool }
    | { kind: 'talk'; mode: TalkMode; text: string }
    | { kind: 'answer' }
    | { kind: 'pass' }
    | null
  > {
    return new Promise((res) => {
      let settled = false;
      type Act =
        | { kind: 'tool'; tool: Tool }
        | { kind: 'talk'; mode: TalkMode; text: string }
        | { kind: 'answer' }
        | { kind: 'pass' }
        | null;
      const done = (v: Act): void => {
        if (settled) return;
        settled = true;
        res(v);
      };
      const tick = (): void => {
        if (settled) return;
        if (s.patienceTotal > 0) {
          this.term.setReplyLabel('пульт оператора', { left: s.patienceLeft, total: s.patienceTotal });
          if (s.patienceLeft <= 0) {
            done(null);
            return;
          }
        } else this.term.setReplyLabel('пульт оператора');
        requestAnimationFrame(tick);
      };
      tick();

      const tools = availableTools(store.s.shift).map((tool) => ({
        id: tool.id,
        name: tool.name,
        hint: tool.id === 'swallow' ? t.problem.hint.slice(0, 0) + tool.hint : tool.hint,
        cost: toolCost(tool),
        used: t.used.has(tool.id),
        disabled: toolCost(tool) > s.patienceLeft,
        onUse: () => done({ kind: 'tool', tool }),
      }));

      // Пять способов разговора. Реплика подбирается под нрав собеседника,
      // его обстоятельства и уровень знаний — кнопка одна, слова разные.
      const modes: TalkMode[] = ['warm', 'joke', 'press', 'explain', 'admit'];
      // «Признаться» недоступно, пока нечего признавать: сначала поработай
      const usable = modes.filter((m) => (m === 'admit' ? t.used.size >= 1 : true));
      const talk = (t.special?.rules.noTalk ? [] : usable)
        .filter((m) => talked < 3 || m === 'press')
        .map((m) => ({
          label: TALK_LABEL[m],
          onUse: () =>
            done({ kind: 'talk', mode: m, text: pickTalk(m, t.persona, store.s.rng, store.s.shift) }),
        }));

      // передать старшему: тихий выход, который чего-то стоит.
      // «Архивариус» делает его бесплатным — в этом вся его суть.
      const free = !!approach.duoRules().freeEscalate;
      this.term.showConsole({
        tools,
        talk,
        pass:
          store.s.shift >= 2
            ? {
                label: 'Передать старшему',
                hint: free ? 'без потерь' : '−15 с · план и доверие',
                onUse: () => done({ kind: 'pass' }),
              }
            : undefined,
        answer: { label: 'Ответить по существу', onUse: () => done({ kind: 'answer' }) },
        // «Диспетчер»: показываем, сколько подозреваемых реально осталось
        suspects: approach.duoRules().xray
          ? Math.max(1, t.fixes.length - Math.min(t.used.size, t.fixes.length - 1))
          : t.fixes.length,
      });
    });
  }

  /** Выбор решения из списка настоящих решений всех подозреваемых. */
  private pickFix(s: Slot, t: GenTicket): Promise<FixOption | null> {
    return new Promise((res) => {
      let settled = false;
      const tick = (): void => {
        if (settled) return;
        if (s.patienceTotal > 0) {
          this.term.setReplyLabel('ваш ответ', { left: s.patienceLeft, total: s.patienceTotal });
          if (s.patienceLeft <= 0) {
            settled = true;
            res(null);
            return;
          }
        }
        requestAnimationFrame(tick);
      };
      tick();
      this.term.showOptions(
        t.fixes.map((f) => ({
          text: f.text,
          onPick: () => {
            if (settled) return;
            settled = true;
            res(f);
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

  /**
   * Противоходы: если игрок выполнил условие, происшествие снимается.
   * Беда, с которой ничего нельзя сделать, — подножка; беда с рычагом —
   * задача, и снятие её ощущается как победа, а не как везение.
   */
  private checkEventCounters(): void {
    const st = store.curStat();
    const off = nightEvents.checkCounters({
      resolved: st.resolved,
      thanks: st.thanks,
      noComplaints: st.complaints ? 0 : st.handled,
      notes: notebook.count(),
      windows: this.wm.count() ? 0 : st.handled,
      probes: 0,
    });
    for (const e of off) {
      this.term.add({
        id: lid(),
        who: 'sys',
        name: '',
        kind: 'beat',
        tone: 'good',
        time: store.s.clockMin,
        text: e.counter?.done ?? 'Отбой.',
      });
      toast({ text: `Отбой: ${e.title.toLowerCase()}`, icon: '✓', kind: 'good' });
      store.apply({ scales: { stress: -8, kpi: 4 } });
      career.mark('ch.counter');
    }
    if (off.length) bus.emit('events:changed', nightEvents.tickerLine());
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
      s.entry.kind === 'gen' ? describePersona(s.entry.t.persona) : undefined,
    );
    const tone = outcome === 'complaint' || outcome === 'abandoned' ? 'bad' : outcome === 'thanks' ? 'good' : undefined;
    this.term.add({ id: lid(), who: 'sys', name: '', kind: 'sys', tone, time: store.s.clockMin, text: label });
    if (outcome === 'complaint') {
      sfx.complaint();
      const m = career.complaintMul();
      store.apply({ scales: { kpi: -5 * m, suspicion: 5 * m, stress: 4 } });
    } else if (outcome === 'thanks') {
      sfx.resolved();
      store.apply({ scales: { stress: -4 } });
    } else if (outcome === 'resolved') sfx.resolved();

    // ── учёт того, как вы работаете, и противоходы ночным происшествиям
    approach.bump('handled');
    if (outcome === 'escalated') approach.bump('dodge');
    if (outcome === 'abandoned') approach.bump('dropped');
    this.checkEventCounters();

    if (career.mode === 'endless') {
      if (outcome === 'resolved' || outcome === 'thanks') {
        this.endlessStreak++;
        career.endlessRecord(this.endlessStreak);
        this.term.setScore(this.endlessStreak, career.endlessBest);
      } else {
        this.endlessFails++;
        if (this.endlessFails >= 3 || store.get('stress') >= 100) {
          this.nightOver = true;
          this.term.add({
            id: lid(), who: 'sys', name: '', kind: 'beat', time: store.s.clockMin,
            text: `БЕССМЕНКА ОКОНЧЕНА · ${this.endlessStreak} ПОДРЯД · РЕКОРД ${career.endlessBest}`,
          });
          this.term.action('К началу', () => location.reload());
          return;
        }
      }
    }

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
    const scene =
      kind === 'horror' ? (APPROACH_SCENES[id] ?? HORROR_SCENES[id]) : COMFORT_SCENES[id];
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
    if (career.codexDrift()) codex.apply([{ kind: 'selfwrite', after: `night${Math.min(6, store.s.shift)}.end` }]);
    career.noteShift();
    // за ночь Алёна что-то поняла про игры — это и есть её настоящая работа
    ideas.sweep();
    const st = store.curStat();
    if (!st.complaints) career.mark('ch.nocomplaints');
    if (notebook.count() >= 20) career.mark('ch.notes20');
    if (notebook.count() >= 60) career.mark('ch.notes60');
    if (cardfile.count() >= 30) career.mark('ch.cards30');
    if (this.maxWindows <= 2) career.mark('ch.nowindow');
    career.checkChallenges();
    void saveGame();

    const last = store.s.shift >= TOTAL_NIGHTS;
    showNightReport(pay, rent, last, () => {
      if (last) {
        void this.finish();
        return;
      }
      // Между ночами Алёна что-то в себе меняет — это единственный способ
      // игрока влиять на правила напрямую.
      const next = (): void => showHabitPick(store.s.shift + 1, () => void this.startNight(store.s.shift + 1));
      // Связка двух манер — с четвёртой ночи и только за настоящий вклад
      const duoStep = (): void => {
        const d = approach.settleDuo(store.s.shift);
        if (d) showDuo(d, next);
        else next();
      };
      // Переучивание: если ночь прошла против вашей манеры, Света это видит
      const retrainStep = (): void => {
        const from = approach.current;
        const to = from ? approach.canRetrain(store.s.shift) : null;
        if (from && to) {
          showRetrain(from, to, (take) => {
            if (take) {
              if (from.clause) codex.apply([{ kind: 'strike', clause: from.clause }]);
              approach.retrain(to);
              if (to.clause) codex.apply([{ kind: 'reveal', clause: to.clause }]);
              store.apply({ scales: { kpi: -8, stress: -10 } });
              this.seenScenes.clear();
            }
            duoStep();
          });
        } else duoStep();
      };
      // Со второй ночи Света называет то, как вы работаете. С этого момента
      // правила у разных подходов расходятся.
      const a = approach.settle(store.s.shift);
      if (a) {
        if (a.clause) codex.apply([{ kind: 'reveal', clause: a.clause }]);
        showApproach(a, retrainStep);
      } else retrainStep();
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
    // состав этого прогона становится отводом для следующего
    roster.endRun();
    career.noteEnding(e.id);
    if (store.get('money') >= 42000) career.mark('ch.free');
    if (store.get('money') < 0) career.mark('ch.debt');
    if (store.s.axes.status === 'fired') career.mark('ch.fired');
    if (store.s.axes.weird === 'wolves') career.mark('ch.wolves');
    if (career.mode === 'daily') career.mark('ch.daily');
    const regs = ['major.valery_knows_name', 'major.nina_resolved', 'major.kiryuha_dev', 'major.arkady_closed', 'major.zhanna_cat', 'major.gleb_offer_declined'].filter((f) => store.has(f)).length;
    if (regs >= 4) career.mark('ch.regulars4');
    career.checkChallenges();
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
        roster.beginRun(store.s.seed);
        codex.reset();
        habits.reset();
        approach.reset();
        dial.reset();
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

/** Строчная первая буква — чтобы цитата Свода склеивалась с фразой. */
function lowerFirst(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}
