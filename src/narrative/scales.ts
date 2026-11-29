import type { ScaleId, ScaleMeta, Scales } from './types';

/**
 * Шкалы не «магические»: у каждой есть объяснение через реальную метрику поддержки
 * (REFERENCES.md §7) — это и есть «панель почему» на уровне самой шкалы.
 */
export const SCALE_META: Record<ScaleId, ScaleMeta> = {
  kpi: {
    id: 'kpi',
    label: 'KPI оператора',
    short: 'KPI',
    min: 0,
    max: 100,
    inverted: false,
    color: '#55b14a',
    icon: '📈',
    unit: '%',
    rationale:
      'Сводный балл качества: FCR (решено с первого обращения), AHT (время обработки), ' +
      'compliance (соблюдение скрипта). В индустрии FCR 70–79% — норма, 80%+ — world class. ' +
      'У «Ласточка Телеком» план — 86%. План ставят люди, которые в чате не сидят.',
  },
  trust: {
    id: 'trust',
    label: 'Доверие клиентов',
    short: 'CSAT',
    min: 0,
    max: 100,
    inverted: false,
    color: '#4aa3e8',
    icon: '⭐',
    unit: '%',
    rationale:
      'CSAT — оценка после диалога. Отвечают 5–15% клиентов, и недовольные отвечают реже, ' +
      'чем кажется: поэтому цифра всегда немного врёт. Но премию считают по ней.',
  },
  stress: {
    id: 'stress',
    label: 'Стресс Алёны',
    short: 'Стресс',
    min: 0,
    max: 100,
    inverted: true,
    color: '#e05a4a',
    icon: '🫀',
    unit: '%',
    rationale:
      'Не метрика компании. Компания меряет occupancy — долю времени «на живой работе», ' +
      'потолок 85–90%. Всё, что выше, в отчёте называется «эффективность», ' +
      'а в теле — вот этим. На 100 Алёна ломается.',
  },
  suspicion: {
    id: 'suspicion',
    label: 'Подозрение системы',
    short: 'Надзор',
    min: 0,
    max: 100,
    inverted: true,
    color: '#b06ae0',
    icon: '👁',
    unit: '%',
    rationale:
      'Автоматический QA слушает 100% диалогов и считает «отклонение от скрипта». ' +
      'Формально — для коучинга. Фактически — для служебных записок. ' +
      'На 100 за тобой приходят.',
  },
  money: {
    id: 'money',
    label: 'Деньги',
    short: '₽',
    min: -99999,
    max: 999999,
    inverted: false,
    color: '#e0b24a',
    icon: '💎',
    unit: '₽',
    rationale:
      'Копится с сентября. Ночная ставка 230 ₽/час — это базовые 135 плюс 70 % за ночь, ' +
      'поэтому смена и ночная. Плюс 110 ₽ за решённое обращение и 2 400 ₽ премии, если ' +
      'показатель решения дотянет до плана в 86 %. Минус 850 ₽ за жалобу. Комната в Люблино — ' +
      '18 000 ₽ 30-го числа. Цель — 42 000 ₽: три месяца без смен, чтобы доделать игру ' +
      'к приёму заявок на фестиваль. Приём закрывается 1 марта.',
  },
  weird: {
    id: 'weird',
    label: 'Странность',
    short: 'Странность',
    min: 0,
    max: 100,
    inverted: true,
    color: '#8a7ae0',
    icon: '🌀',
    unit: '%',
    rationale:
      'Этой шкалы нет ни в одном регламенте. Она считает, сколько раз ты видела то, ' +
      'чего в логах не осталось. Чем выше — тем чаще ночь отвечает тебе первой.',
  },
  relBot: {
    id: 'relBot',
    label: 'Ласточка',
    short: 'Ласточка',
    min: -100,
    max: 100,
    inverted: false,
    color: '#4ad0c0',
    icon: '🐦',
    unit: '',
    rationale:
      'Экспериментальный бот-помощник, версия 0.9.4-night. Формально — инструмент. ' +
      'Инструменты не спрашивают, как ты себя чувствуешь. Этот спрашивает.',
  },
  relKirill: {
    id: 'relKirill',
    label: 'Кирилл',
    short: 'Кирилл',
    min: -100,
    max: 100,
    inverted: false,
    color: '#e8805a',
    icon: '🧩',
    unit: '',
    rationale:
      'Оператор ночной смены, рабочее место 7. Последний раз отметился в графике ' +
      '14 ноября. В графике на декабрь он всё ещё есть.',
  },
  relTeam: {
    id: 'relTeam',
    label: 'Коллеги',
    short: 'Смена',
    min: -100,
    max: 100,
    inverted: false,
    color: '#8fbf5a',
    icon: '👥',
    unit: '',
    rationale:
      'Чат «ночная смена 🦉» — Света, Арсен, Марго и бот с курсами валют. ' +
      'Единственное место, где «я не могу» — это приемлемый ответ.',
  },
  relCat: {
    id: 'relCat',
    label: 'Пельмень',
    short: 'Кот',
    min: -100,
    max: 100,
    inverted: false,
    color: '#e0a05a',
    icon: '🐈',
    unit: '',
    rationale:
      'Кот. 7.4 кг. Не входит в штатное расписание. Тем не менее является ' +
      'единственным участником ночной смены с положительным NPS.',
  },
};

export const SCALE_ORDER: ScaleId[] = [
  'kpi',
  'trust',
  'stress',
  'suspicion',
  'weird',
  'money',
  'relBot',
  'relKirill',
  'relTeam',
  'relCat',
];

export function initialScales(): Scales {
  return {
    kpi: 72,
    trust: 64,
    stress: 18,
    suspicion: 4,
    money: 31000,
    weird: 0,
    relBot: 0,
    relKirill: 0,
    relTeam: 10,
    relCat: 25,
  };
}

export function clampScale(id: ScaleId, v: number): number {
  const m = SCALE_META[id];
  return Math.max(m.min, Math.min(m.max, Math.round(v * 100) / 100));
}

export function formatScale(id: ScaleId, v: number): string {
  const m = SCALE_META[id];
  if (m.unit === '₽') return `${Math.round(v).toLocaleString('ru-RU')} ₽`;
  if (m.unit === '%') return `${Math.round(v)}%`;
  const sign = v > 0 ? '+' : '';
  return `${sign}${Math.round(v)}`;
}

/** Короткая характеристика уровня — для панели и для финала. */
export function scaleMood(id: ScaleId, v: number): string {
  const m = SCALE_META[id];
  if (id === 'money') {
    if (v < 0) return 'долг';
    if (v < 3000) return 'впритык';
    if (v < 20000) return 'копится';
    if (v < 42000) return 'почти';
    return 'хватает на три месяца';
  }
  if (m.min < 0) {
    if (v <= -60) return 'враждебно';
    if (v <= -20) return 'холодно';
    if (v < 20) return 'никак';
    if (v < 60) return 'тепло';
    return 'близко';
  }
  if (m.inverted) {
    if (v < 20) return 'спокойно';
    if (v < 45) return 'заметно';
    if (v < 70) return 'тяжело';
    if (v < 90) return 'на грани';
    return 'за гранью';
  }
  if (v < 25) return 'провал';
  if (v < 50) return 'ниже плана';
  if (v < 75) return 'норма';
  if (v < 90) return 'хорошо';
  return 'образцово';
}
