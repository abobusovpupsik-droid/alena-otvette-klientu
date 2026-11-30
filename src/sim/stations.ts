/**
 * Ночной эфир: на что настроен приёмник.
 *
 * Выбор делается один раз за смену и держится до утра. Это ровно тот тип
 * решения, который держит интерес: обмен (что получаешь — чем платишь),
 * ситуативность (под аварию выгодна одна станция, под ревизию другая),
 * выражение манеры (кто-то всегда ставит тишину) и видимость последствий.
 *
 * Отдельно важно: ни одна станция не «лучшая». Самая выгодная по деньгам
 * быстрее всех разгоняет странность, самая спокойная глушит предупреждения,
 * а выключенный приёмник даёт точность ценой того, что комнату слышно.
 */
import { store } from '../engine/state';

export interface Station {
  id: string;
  /** как подписана на шкале */
  dial: string;
  name: string;
  /** что говорит приёмник, когда на неё встаёшь */
  ident: string[];
  /** короткое описание обмена — честное, без цифр */
  trade: string;
  mods: {
    stressMul?: number;
    trustBonus?: number;
    typeSpeed?: number;
    weirdMul?: number;
    payMul?: number;
    kpiMul?: number;
    /** предупреждает о ночном происшествии заранее */
    forecast?: boolean;
    /** глушит звуковые предупреждения перед хоррором */
    muffle?: boolean;
    /** точность проверок: ниже шанс ложных показаний */
    clarity?: number;
    /** комната слышна: чаще фоновые события */
    roomLoud?: boolean;
  };
  fromNight?: number;
}

export const STATIONS: Station[] = [
  {
    id: 'wave2',
    dial: '70,4 FM',
    name: 'Волна-2',
    ident: [
      'Волна-2, ночной блок. Следующие три часа без слов.',
      'Сегодня у нас минская школа: барабанная машина, бас и человек, которому всё равно.',
      'Тем, кто работает ночью, — держитесь. Дальше по плану что-то про панельки.',
    ],
    trade: 'спокойнее работать, но хуже слышно комнату',
    mods: { stressMul: 0.62, muffle: true, weirdMul: 1.1 },
  },
  {
    id: 'retro',
    dial: '88,1 FM',
    name: 'Ретро-Волга',
    ident: [
      'Ретро-Волга. Передаём для тех, кто помнит, как это было в первый раз.',
      'По заявке с проходной завода — «Звезда по имени Солнце». Я знаю, что вы её слышали. Послушайте ещё.',
      'Следующий час — только то, что ваши родители слушали на кассетах, заедавших на втором куплете.',
    ],
    trade: 'люди теплее, но печатать приходится дольше',
    mods: { trustBonus: 14, typeSpeed: 1.3, stressMul: 0.85 },
  },
  {
    id: 'info',
    dial: '101,2 FM',
    name: 'Радио-Информ',
    ident: [
      'Радио-Информ, круглосуточно. Сводка по городу каждые пятнадцать минут.',
      'Обстановка на сетях: отдельные районы, работы ведутся. Подробности — в ближайшем выпуске.',
      'Оставайтесь с нами, мы скажем, что происходит, раньше, чем это скажет начальство.',
    ],
    trade: 'заранее знаешь, чем обернётся ночь, но никакого покоя',
    mods: { forecast: true, stressMul: 1.05, clarity: 0.5 },
  },
  {
    id: 'noise',
    dial: '——— ',
    name: 'Между станциями',
    ident: [
      'шшшшш',
      '…надцать… вас… слыши…',
      'шшш —— шшшшшш',
      '…не отвечайте на четвёртый…',
    ],
    trade: 'платят больше, но ночь уходит в сторону',
    mods: { payMul: 1.28, kpiMul: 1.12, weirdMul: 1.55, stressMul: 1.1 },
    fromNight: 2,
  },
  {
    id: 'off',
    dial: '· off ·',
    name: 'Выключено',
    ident: [
      'Щелчок. Тишина.',
      'Слышно гудение монитора, вентилятор в корпусе и, кажется, воду в стояке.',
    ],
    trade: 'лучше соображаешь, но слышно всё остальное',
    mods: { clarity: 0.15, roomLoud: true, stressMul: 1.12 },
  },
];

class StationDial {
  current: Station = STATIONS[0];
  /** выбрана ли станция в этой ночи */
  chosen = false;

  reset(): void {
    this.current = STATIONS[0];
    this.chosen = false;
  }

  /** Начало ночи: выбор снова открыт. */
  newNight(): void {
    this.chosen = false;
  }

  set(id: string): Station {
    const s = STATIONS.find((x) => x.id === id) ?? STATIONS[0];
    this.current = s;
    this.chosen = true;
    store.flag(`radio.station.${s.id}`);
    return s;
  }

  available(night: number): Station[] {
    return STATIONS.filter((s) => (s.fromNight ?? 1) <= night);
  }

  mul(k: 'stressMul' | 'weirdMul' | 'payMul' | 'kpiMul' | 'typeSpeed'): number {
    return this.current.mods[k] ?? 1;
  }

  trustBonus(): number {
    return this.current.mods.trustBonus ?? 0;
  }

  forecast(): boolean {
    return !!this.current.mods.forecast;
  }

  muffle(): boolean {
    return !!this.current.mods.muffle;
  }

  roomLoud(): boolean {
    return !!this.current.mods.roomLoud;
  }

  /** Во сколько раз реже врут показания приборов. */
  clarity(): number {
    return this.current.mods.clarity ?? 1;
  }
}

export const dial = new StationDial();
