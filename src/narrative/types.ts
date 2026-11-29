/**
 * Типы нарративного ядра.
 *
 * Базовая идея (из разбора «Зайчика», REFERENCES.md §1.2): вариативность живёт
 * на пяти уровнях, и финал считается не по последней кнопке, а по сумме.
 * Поэтому Choice умеет: двигать шкалы, ставить флаги трёх весов, двигать оси
 * концовки и объяснять себя игроку («панель почему»).
 */

// ─────────────────────────────────────────────────────────────── шкалы

export type ScaleId =
  | 'kpi' // рейтинг Алёны в системе, 0..100
  | 'trust' // доверие клиентов (агрегат CSAT), 0..100
  | 'stress' // стресс Алёны, 0..100 (чем выше — тем хуже)
  | 'suspicion' // подозрение системы, 0..100
  | 'money' // рубли, может уходить в минус (долг)
  | 'weird' // странность, 0..100 — топливо хоррора
  | 'relBot' // отношения с Ласточкой, -100..100
  | 'relKirill' // отношения с Кириллом, -100..100
  | 'relTeam' // отношения с коллегами, -100..100
  | 'relCat'; // отношения с котом Пельменем, -100..100

export type Scales = Record<ScaleId, number>;

export interface ScaleMeta {
  id: ScaleId;
  label: string;
  short: string;
  min: number;
  max: number;
  /** true — рост это плохо (стресс, подозрение) */
  inverted: boolean;
  /** «объяснение через регламент» — почему эта шкала вообще существует */
  rationale: string;
  color: string;
  icon: string;
  /** деньги показываем в рублях, остальное в процентах */
  unit?: '₽' | '%' | '';
}

// ─────────────────────────────────────────────────────────── флаги

/** Три веса последствий: мелкие шуршат, средние меняют сцены, крупные двигают финал. */
export type FlagWeight = 'minor' | 'medium' | 'major';

export interface FlagDef {
  id: string;
  weight: FlagWeight;
  /** человекочитаемо — попадает в «Хронику смены» и в разбор концовки */
  label: string;
}

// ─────────────────────────────────────────────── оси концовок

/** Свобода: долг / ни то ни сё / выкупила себя */
export type AxisFreedom = 'debt' | 'stuck' | 'free';
/** Статус в компании */
export type AxisStatus = 'fired' | 'operator' | 'supervisor' | 'promoted' | 'vanished';
/** Что стало с Ласточкой */
export type AxisSwallow = 'ignored' | 'deleted' | 'saved' | 'merged' | 'becameVoice';
/** Что стало с Кириллом */
export type AxisKirill = 'notfound' | 'betrayed' | 'saved' | 'replaced';
/** Насколько Алёна осталась человеком */
export type AxisWeird = 'human' | 'cracked' | 'systemPart' | 'wolves';
/** Физический исход */
export type AxisBody = 'alive' | 'hurt' | 'gone';

export interface EndingAxes {
  freedom: AxisFreedom;
  status: AxisStatus;
  swallow: AxisSwallow;
  kirill: AxisKirill;
  weird: AxisWeird;
  body: AxisBody;
}

export type AxisPatch = Partial<EndingAxes>;

// ─────────────────────────────────────────────── реплики и узлы

/** Шесть «голосов» Алёны (по Disco Elysium: не добро/зло, а кто в тебе говорит). */
export type Voice =
  | 'protocol' // регламент, скрипт, канцелярит
  | 'empathy' // человеческое
  | 'meme' // шутка, абсурд
  | 'aggro' // нахамить, продавить
  | 'ignore' // промолчать / закрыть диалог
  | 'escalate' // позвать супервизора
  | 'secret'; // скрытая реплика, видна только при условии

export interface Effects {
  scales?: Partial<Scales>;
  flags?: string[];
  /** снять флаг */
  unflags?: string[];
  axes?: AxisPatch;
  /** правки «Перечня правил»: id правила -> действие */
  rules?: RuleMutation[];
  /** секунды к AHT (время обработки); влияет на KPI в конце смены */
  aht?: number;
}

export interface RuleMutation {
  kind: 'add' | 'strike' | 'rewrite' | 'reveal' | 'selfwrite';
  ruleId: string;
  text?: string;
}

/** Условие доступности реплики/узла. Всё опционально — всё AND. */
export interface Condition {
  flags?: string[]; // все должны быть
  notFlags?: string[]; // ни одного
  minScale?: Partial<Scales>;
  maxScale?: Partial<Scales>;
  shiftAtLeast?: number;
  /** прошлые прохождения: концовка с таким id уже получена */
  echoEndings?: string[];
  ngPlusAtLeast?: number;
  /** правило прочитано игроком (открывал «Перечень правил» на этом пункте) */
  rulesRead?: string[];
  difficulty?: Difficulty[];
}

export interface Choice {
  id: string;
  voice: Voice;
  text: string;
  /** подпись под репликой в UI — что это за ход, без спойлера последствий */
  hint?: string;
  cond?: Condition;
  effects?: Effects;
  /** объяснение для «панели почему» — показывается ПОСЛЕ выбора */
  why: string;
  /** переход */
  goto?: string;
  /** мгновенно завершить диалог клиента с таким исходом */
  resolve?: ClientOutcome;
  /** реплика запускает боссфайт */
  boss?: string;
  /** реплика запускает хоррор-сцену */
  horror?: string;
  /** реплика запускает комфорт-сцену */
  comfort?: string;
}

export type ClientOutcome =
  | 'resolved' // решено, FCR+
  | 'resolvedSlow' // решено, но долго
  | 'escalated' // передано супервизору
  | 'abandoned' // клиент ушёл сам
  | 'complaint' // жалоба
  | 'thanks'; // благодарность + подарок

/** Одна «ступень» диалога: что приходит в чат и что можно ответить. */
export interface Node {
  id: string;
  /** сообщения, которые падают в чат перед выбором */
  incoming: IncomingSpec[];
  choices: Choice[];
  /** если игрок молчит дольше терпения клиента */
  onTimeout?: Effects & { goto?: string; resolve?: ClientOutcome };
  /** узел доступен только при условии; иначе берётся fallback */
  cond?: Condition;
  fallback?: string;
}

export interface IncomingSpec {
  /** кто пишет: id персонажа или 'system' */
  from?: string;
  text?: string;
  kind?: MessageKind;
  /** задержка перед показом, мс (поверх «печатает…») */
  delay?: number;
  typing?: number;
  sticker?: string;
  voiceSeconds?: number;
  file?: { name: string; size: string };
  photo?: string;
  reply?: string; // id сообщения, на которое отвечают
  forwardFrom?: string;
  reactions?: { emoji: string; count: number }[];
  deleted?: boolean;
  edited?: boolean;
  pinned?: boolean;
  /** инлайн-клавиатура бота */
  buttons?: { label: string; icon?: string; external?: boolean }[];
  cond?: Condition;
  /** глитч-класс для хоррора */
  glitch?: string;
  /** реплику можно записать в блокнот Алёны */
  note?: { id: string; cat: 'people' | 'absurd' | 'fear' | 'system' | 'warm' };
}

export type MessageKind =
  | 'text'
  | 'sticker'
  | 'voice'
  | 'file'
  | 'photo'
  | 'service'
  | 'deleted'
  | 'system';

// ─────────────────────────────────────────────── клиенты

export interface ClientPersona {
  id: string;
  name: string;
  /** @username или номер */
  handle: string;
  avatar: AvatarSpec;
  /** подзаголовок в шапке чата */
  presence: string;
  /** что клиенту на самом деле нужно */
  goal: string;
  aggression: number; // 0..100
  patience: number; // секунд до ухода
  trust: number; // 0..100
  /** порог доверия, ниже которого уходит немедленно */
  churnAt: number;
  tags: string[];
}

export interface AvatarSpec {
  /** две буквы */
  initials: string;
  /** индекс градиента 0..6 (как у Telegram) */
  hue: number;
  /** эмодзи вместо букв */
  emoji?: string;
}

export interface Dialogue {
  id: string;
  client: string; // ClientPersona.id
  /** в какую смену появляется */
  shift: number;
  /** заголовок в списке чатов */
  topic: string;
  /** порядок в очереди */
  order: number;
  entry: string; // id первого узла
  nodes: Record<string, Node>;
  cond?: Condition;
  /** клиент возвращался — реплики меняются */
  returnOf?: string;
}

// ─────────────────────────────────────────────── правила

export type RuleState = 'active' | 'struck' | 'rewritten' | 'hidden' | 'selfwritten';

export interface Rule {
  id: string;
  num: string; // «4.1»
  text: string;
  state: RuleState;
  /** с каким пунктом противоречит */
  conflictsWith?: string[];
  /** история правок */
  history?: { at: string; text: string; state: RuleState }[];
  /** появляется только после флага */
  revealedBy?: string;
  note?: string;
}

// ─────────────────────────────────────────────── концовки

export interface EndingDef {
  id: string;
  title: string;
  /** тон: как показать карточку */
  tone: 'warm' | 'cold' | 'absurd' | 'horror' | 'meta' | 'brutal' | 'free';
  /** приоритет: чем больше, тем раньше проверяется */
  priority: number;
  /** требования к осям; массив = любое из */
  axes?: { [K in keyof EndingAxes]?: EndingAxes[K][] };
  cond?: Condition;
  /** основной текст финала */
  body: string[];
  /** строка самораскрытия (Труби) */
  revelation: string;
  /** подпись-ачивка */
  tag: string;
}

/** Вариативный эпилог — собирается из слотов. */
export interface EpilogueSlot {
  id: string;
  slot: 'cat' | 'team' | 'money' | 'rules' | 'bot' | 'meta';
  cond?: Condition;
  text: string;
  priority: number;
}

// ─────────────────────────────────────────────── прочее

export type Difficulty = 'cozy' | 'normal' | 'hardcore';

export interface RunRecord {
  endingId: string;
  endingTitle: string;
  at: number;
  shift: number;
  scales: Scales;
  axes: EndingAxes;
  seed: number;
  difficulty: Difficulty;
  flags: string[];
}
