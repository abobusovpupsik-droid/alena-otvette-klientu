/**
 * Всплывающие окна — тот самый интернет, который «открой одно, закроются три».
 *
 * Это не декорация: окна перекрывают терминал и свод, у них есть кнопки,
 * и некоторые кнопки что-то делают. Закрывать их — часть работы.
 * Спавн по переменному графику подкрепления: нельзя предсказать, когда
 * и что вылезет, и именно поэтому хочется ещё одну смену.
 */
import { el, esc } from './dom';
import { sfx } from '../engine/audio';
import { store } from '../engine/state';
import { bus, EV } from '../engine/bus';
import type { Rng } from '../engine/rng';

export interface WinSpec {
  id: string;
  kind: 'ad' | 'alert' | 'sys' | 'banner' | 'helper' | 'task';
  title: string;
  icon?: string;
  html: string;
  buttons?: { label: string; primary?: boolean; act?: WinAction }[];
  /** окно нельзя закрыть крестиком */
  sticky?: boolean;
  /** при закрытии порождает ещё N окон */
  spawnOnClose?: number;
  /** сколько живёт само, мс */
  ttl?: number;
  w?: number;
  /** не раньше этой ночи */
  fromNight?: number;
}

export type WinAction =
  | { t: 'close' }
  | { t: 'spawn'; n: number }
  | { t: 'scales'; d: Partial<Record<string, number>>; toast?: string }
  | { t: 'flag'; f: string; toast?: string }
  | { t: 'event'; name: string };

export class WindowManager {
  layer: HTMLElement;
  private open = new Map<string, HTMLElement>();
  private z = 1;
  private seq = 0;

  constructor(private rng: () => number) {
    this.layer = el('div', 'winlayer');
  }

  count(): number {
    return this.open.size;
  }

  closeAll(): void {
    for (const [id] of this.open) this.close(id);
  }

  spawn(spec: WinSpec, at?: { x: number; y: number }): string {
    // одно и то же окно не должно плодиться — это раздражает, а не смешит
    for (const key of this.open.keys()) if (key.startsWith(`${spec.id}#`)) return key;
    const uid = `${spec.id}#${++this.seq}`;
    const w = el('div', `win ${spec.kind}`);
    const width = spec.w ?? (spec.kind === 'banner' ? 290 : 272);
    w.style.width = `${width}px`;

    const host = this.layer.getBoundingClientRect();
    const x = at?.x ?? 40 + this.rng() * Math.max(60, host.width - width - 80);
    const y = at?.y ?? 50 + this.rng() * Math.max(60, host.height - 230);
    w.style.left = `${Math.round(x)}px`;
    w.style.top = `${Math.round(y)}px`;
    w.style.zIndex = String(++this.z);

    const bar = el('div', 'win-bar');
    bar.innerHTML = `<span class="wt">${esc(spec.title)}</span>`;
    if (!spec.sticky) {
      const x1 = el('button', 'wb', '_');
      const x2 = el('button', 'wb', '□');
      const x3 = el('button', 'wb', '✕');
      x3.onclick = (e) => {
        e.stopPropagation();
        this.close(uid, spec);
      };
      x1.onclick = (e) => {
        e.stopPropagation();
        sfx.windowClose();
        w.style.transition = 'opacity .18s';
        w.style.opacity = '0.25';
        setTimeout(() => (w.style.opacity = '1'), 1400);
      };
      x2.onclick = (e) => e.stopPropagation();
      bar.append(x1, x2, x3);
    } else {
      const x3 = el('button', 'wb', '✕');
      x3.onclick = (e) => {
        e.stopPropagation();
        sfx.sysError();
        w.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(0)' }],
          { duration: 220 },
        );
      };
      bar.appendChild(x3);
    }
    w.appendChild(bar);

    const body = el('div', 'win-body');
    body.innerHTML =
      (spec.icon ? `<div class="wicon">${spec.icon}</div>` : '') + `<div class="wtext">${spec.html}</div>`;
    w.appendChild(body);

    if (spec.buttons?.length) {
      const f = el('div', 'win-foot');
      for (const b of spec.buttons) {
        const btn = el('button', `win-btn${b.primary ? ' pri' : ''}`, esc(b.label));
        btn.onclick = (e) => {
          e.stopPropagation();
          sfx.click();
          this.runAction(b.act ?? { t: 'close' }, uid, spec);
        };
        f.appendChild(btn);
      }
      w.appendChild(f);
    }

    this.makeDraggable(w, bar);
    w.addEventListener('pointerdown', () => (w.style.zIndex = String(++this.z)));

    this.layer.appendChild(w);
    this.open.set(uid, w);
    if (spec.kind === 'alert') sfx.sysError();
    else if (spec.kind === 'banner') sfx.bannerJingle();
    else sfx.windowOpen();

    if (spec.ttl) setTimeout(() => this.close(uid), spec.ttl);
    return uid;
  }

  private runAction(a: WinAction, uid: string, spec: WinSpec): void {
    switch (a.t) {
      case 'close':
        this.close(uid, spec);
        break;
      case 'spawn':
        this.close(uid);
        for (let i = 0; i < a.n; i++) setTimeout(() => bus.emit('win:more'), i * 160);
        break;
      case 'scales': {
        for (const [k, v] of Object.entries(a.d)) store.add(k as never, v as number);
        if (a.toast) bus.emit(EV.toast, { text: a.toast, icon: '◆', kind: 'weird' });
        this.close(uid);
        break;
      }
      case 'flag':
        store.flag(a.f);
        if (a.toast) bus.emit(EV.toast, { text: a.toast, icon: '◆', kind: 'weird' });
        this.close(uid);
        break;
      case 'event':
        bus.emit(`win:${a.name}`);
        this.close(uid);
        break;
    }
  }

  /**
   * Окно-задача: внутри живёт микроигра. Это и есть ответ на вопрос
   * «зачем здесь всплывашки» — они доставляют работу, а не только шум.
   */
  spawnTask(title: string, build: (body: HTMLElement) => void, w = 330): string {
    const uid = `task#${++this.seq}`;
    const win = el('div', 'win task');
    win.style.width = `${w}px`;
    const host = this.layer.getBoundingClientRect();
    win.style.left = `${Math.round(30 + this.rng() * Math.max(60, host.width - w - 60))}px`;
    win.style.top = `${Math.round(40 + this.rng() * Math.max(60, host.height - 300))}px`;
    win.style.zIndex = String(++this.z);
    const bar = el('div', 'win-bar');
    bar.innerHTML = `<span class="wt">${esc(title)}</span>`;
    win.appendChild(bar);
    const body = el('div', 'win-body');
    win.appendChild(body);
    this.makeDraggable(win, bar);
    win.addEventListener('pointerdown', () => (win.style.zIndex = String(++this.z)));
    this.layer.appendChild(win);
    this.open.set(uid, win);
    sfx.windowOpen();
    build(body);
    return uid;
  }

  close(uid: string, spec?: WinSpec): void {
    const w = this.open.get(uid);
    if (!w) return;
    this.open.delete(uid);
    w.classList.add('closing');
    sfx.windowClose();
    setTimeout(() => w.remove(), 140);
    if (spec?.spawnOnClose) {
      for (let i = 0; i < spec.spawnOnClose; i++) setTimeout(() => bus.emit('win:more'), 120 + i * 190);
    }
  }

  private makeDraggable(w: HTMLElement, handle: HTMLElement): void {
    let sx = 0,
      sy = 0,
      ox = 0,
      oy = 0,
      drag = false;
    handle.addEventListener('pointerdown', (e) => {
      drag = true;
      handle.classList.add('dragging');
      sx = e.clientX;
      sy = e.clientY;
      ox = w.offsetLeft;
      oy = w.offsetTop;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const host = this.layer.getBoundingClientRect();
      w.style.left = `${Math.max(-40, Math.min(host.width - 60, ox + e.clientX - sx))}px`;
      w.style.top = `${Math.max(0, Math.min(host.height - 30, oy + e.clientY - sy))}px`;
    });
    const up = () => {
      drag = false;
      handle.classList.remove('dragging');
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }
}

// ═════════════════════════════ банк окон ═════════════════════════════
// Содержание — срез интернета 2026-го, пропущенный через корпоративный ад.

export const WIN_BANK: WinSpec[] = [
  {
    id: 'festival',
    kind: 'ad',
    title: 'indiefest.ru · приём заявок',
    icon: '🎮',
    html:
      '<b>До закрытия приёма заявок — 92 дня</b><br>Фестиваль независимых игр. Любой жанр, любой движок, демо от 15 минут.<br>' +
      '<span style="font-size:10.5px;opacity:.75">В прошлом году подали 1 402 заявки. Взяли 60.</span>',
    buttons: [
      { label: 'Подробнее', act: { t: 'scales', d: { stress: -3 }, toast: 'Вы прочитали требования дважды. Во второй раз внимательнее' } },
      { label: 'Потом', act: { t: 'close' } },
    ],
  },
  {
    id: 'engine',
    kind: 'sys',
    title: 'Обновление движка',
    icon: '⚙',
    html:
      'Доступна новая версия. Размер 14,2 ГБ. Изменения несовместимы с вашим проектом.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Откат к предыдущей версии после установки невозможен.</span>',
    buttons: [
      { label: 'Не сейчас', primary: true, act: { t: 'close' } },
      { label: 'Установить', act: { t: 'scales', d: { stress: 6 }, toast: 'Качается. 14,2 ГБ на ноутбук, который греется' } },
    ],
  },
  {
    id: 'rent',
    kind: 'alert',
    title: 'Сообщение от хозяйки',
    icon: '🏠',
    html: '<b>«Алёночка, с января 19 500. Всё дорожает, ты же понимаешь»</b><br>Комната в Люблино, оплата до 30-го.',
    buttons: [{ label: 'Понимаю', primary: true, act: { t: 'scales', d: { stress: 7 } } }],
    fromNight: 3,
  },
  {
    id: 'uni',
    kind: 'sys',
    title: 'Учебный портал',
    icon: '🎓',
    html:
      '<b>Задолженность: 2 работы</b><br>Дисциплина «Информационные системы», срок сдачи истёк 4 дня назад.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Преподаватель оставил комментарий: «жду».</span>',
    buttons: [
      { label: 'Сдам в выходные', primary: true, act: { t: 'scales', d: { stress: 5 } } },
      { label: 'Открыть', act: { t: 'scales', d: { stress: 9, kpi: -2 }, toast: 'Вы открыли методичку между двумя обращениями. Это был плохой план' } },
    ],
  },
  {
    id: 'mom',
    kind: 'helper',
    title: 'Мама',
    icon: '💬',
    html: '<b>«ты поела? как учёба? когда домой приедешь»</b><br>три сообщения, 23:41',
    buttons: [
      { label: 'Ответить', primary: true, act: { t: 'scales', d: { stress: -6 }, toast: '«поела. всё норм. на каникулах». Два из трёх — правда' } },
      { label: 'Потом', act: { t: 'scales', d: { stress: 3 } } },
    ],
  },
  {
    id: 'cloud',
    kind: 'alert',
    title: 'Облако переполнено',
    icon: '☁',
    html: '<b>Места нет. Автосохранение проекта отключено.</b><br>Последняя резервная копия: 11 дней назад.',
    buttons: [
      { label: 'Купить место', act: { t: 'scales', d: { money: -299, stress: -5 }, toast: '−299 ₽. Копии снова идут' } },
      { label: 'Разберусь', primary: true, act: { t: 'scales', d: { stress: 6 } } },
    ],
    fromNight: 2,
  },
  {
    id: 'jam',
    kind: 'banner',
    title: 'game-jam · 48 часов',
    html: '<div class="bigtext">ДЖЕМ<br>НА ВЫХОДНЫХ</div><div class="smalltext">48 часов · тема объявят в пятницу · бесплатно</div>',
    buttons: [
      { label: 'УЧАСТВУЮ', primary: true, act: { t: 'scales', d: { stress: 4 }, toast: 'Вы записались. У вас в выходные две смены' } },
      { label: 'Не в этот раз', act: { t: 'close' } },
    ],
    w: 288,
  },
  {
    id: 'scam2',
    kind: 'alert',
    title: 'ВАША КАРТА ЗАБЛОКИРОВАНА',
    icon: '🛡',
    html:
      '<b>Операция на 41 000 ₽ приостановлена.</b><br>Для отмены подтвердите код из СМС на странице банка.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Отправитель: bank-security-ru.online</span>',
    buttons: [
      { label: 'Отменить операцию', act: { t: 'scales', d: { money: -4000, suspicion: 10 }, toast: 'Это был фишинг. −4 000 ₽' } },
      { label: 'Закрыть', primary: true, act: { t: 'scales', d: { kpi: 2 }, toast: 'Правильно. Домен зарегистрирован 4 дня назад' } },
    ],
  },
  {
    id: 'metro',
    kind: 'sys',
    title: 'Транспорт',
    icon: '🚇',
    html: 'Метро закрывается в 01:00, открывается в 05:30.<br>Ночной автобус Н1 — раз в 30 минут, остановка в 400 метрах через промзону.',
    buttons: [{ label: 'Понятно', primary: true, act: { t: 'close' } }],
  },
  {
    id: 'oldproject',
    kind: 'ad',
    title: 'Напоминание',
    icon: '🗃',
    html: '<b>Проект «новый проект (2)» не открывался 19 дней.</b><br>Хотите продолжить с места остановки?',
    buttons: [
      { label: 'Продолжить', primary: true, act: { t: 'scales', d: { stress: -4, weird: 2 }, toast: 'Вы открыли папку на две секунды и закрыли' } },
      { label: 'Нет', act: { t: 'scales', d: { stress: 4 } } },
    ],
    fromNight: 3,
  },
  {
    id: 'sale',
    kind: 'banner',
    title: 'распродажа · −90 %',
    html: '<div class="bigtext">−90 %</div><div class="smalltext">на всё, во что вы не будете играть</div><div class="marquee"><span>в вашей библиотеке 214 игр · пройдено 11 · куплено на распродажах 189 · вы знаете, что делаете · </span></div>',
    buttons: [{ label: 'В БИБЛИОТЕКУ', primary: true, act: { t: 'scales', d: { stress: -3, money: -890 }, toast: '−890 ₽. Теперь их 217' } }, { label: 'Нет', act: { t: 'close' } }],
    w: 294,
  },
  {
    id: 'tutorial',
    kind: 'helper',
    title: 'Помощник',
    icon: '📎',
    html: '<b>Кажется, вы собираете материал для своей игры прямо на рабочем месте.</b><br>Хотите, я сообщу об этом в отдел качества?',
    buttons: [
      { label: 'Нет', primary: true, act: { t: 'scales', d: { suspicion: 3 } } },
      { label: 'Нет!!', act: { t: 'scales', d: { suspicion: 3, stress: 3 } } },
    ],
    fromNight: 4,
  },
  {
    id: 'nii',
    kind: 'sys',
    title: 'Архив НИИ-14',
    icon: '🗄',
    html:
      'Документ 14-ОД-1961, страница 2 из 48. Доступ: только чтение.<br>' +
      '<span style="font-size:10.5px;opacity:.75">«Операторский зал рассчитан на двенадцать рабочих мест».</span>',
    buttons: [{ label: 'Закрыть', primary: true, act: { t: 'scales', d: { weird: 8 }, toast: 'Двенадцать' } }],
    fromNight: 5,
  },

  {
    id: 'vpn',
    kind: 'ad',
    title: 'kolnix-vpn.special-offer.ru',
    icon: '🛡',
    html:
      '<b>ПРОБНЫЙ ПЕРИОД ВСЁ ЕЩЁ ЖДЁТ ВАС — 1 дн.</b><br>' +
      'Вы получали это уведомление 14 дней подряд. Пробный период всё ещё 1 дн.',
    buttons: [
      { label: 'Активировать', primary: true, act: { t: 'spawn', n: 2 } },
      { label: 'Напомнить', act: { t: 'close' } },
    ],
    spawnOnClose: 1,
  },
  {
    id: 'sixseven',
    kind: 'banner',
    title: '◆ sixseven.click ◆',
    html:
      '<div class="bigtext">6—7</div><div class="smalltext">вы 1 000 000-й посетитель этой смены</div>' +
      '<div class="marquee"><span>нажмите чтобы узнать что это значит · никто не знает что это значит · в этом и смысл · 6—7 · 6—7 · 6—7 · папа римский тоже повторил</span></div>',
    buttons: [{ label: 'ЗАБРАТЬ ПРИЗ', primary: true, act: { t: 'spawn', n: 3 } }],
    spawnOnClose: 1,
    w: 300,
  },
  {
    id: 'vozduhan',
    kind: 'ad',
    title: 'Личный бренд за 7 дней',
    icon: '◌',
    html:
      '<b>Хватит быть воздуханом!</b><br>Запишись на интенсив «Говори меньше — делай больше».<br>' +
      '<span style="font-size:10.5px;opacity:.75">Интенсив состоит из 14 вебинаров о том, как перестать говорить.</span>',
    buttons: [
      { label: 'Записаться', primary: true, act: { t: 'spawn', n: 1 } },
      { label: 'Я и так делаю', act: { t: 'close' } },
    ],
  },
  {
    id: 'cheremsha',
    kind: 'ad',
    title: 'НИИ-14 · архив',
    icon: '📼',
    html:
      '<b>жили тихо, не спеша</b><br>Нейросетевая хроника нашего НИИ, 1961–1989.<br>' +
      '<span style="font-size:10.5px;opacity:.75">В ролике присутствует заяц-лев. Это архивная особенность.</span>',
    buttons: [
      { label: 'Смотреть', act: { t: 'scales', d: { stress: -3, weird: 4 }, toast: 'Вы посмотрели 40 секунд и не смогли объяснить, что это было' } },
      { label: 'Закрыть', act: { t: 'close' } },
    ],
  },
  {
    id: 'err0x19',
    kind: 'alert',
    title: 'Ошибка приложения',
    icon: '⛔',
    html:
      '<b>LASTOCHKA.EXE</b><br>Инструкция по адресу 0x00000007 обратилась к памяти по адресу 0x00000007.<br>' +
      'Память не может быть <i>written</i>.',
    buttons: [
      { label: 'ОК', primary: true, act: { t: 'close' } },
      { label: 'Отмена', act: { t: 'close' } },
    ],
  },
  {
    id: 'defrag',
    kind: 'sys',
    title: 'Дефрагментация диска C:',
    icon: '💾',
    html:
      'Выполняется оптимизация. Не выключайте рабочую станцию.<div class="win-prog"><i style="width:34%"></i></div>' +
      '<span style="font-size:10.5px;opacity:.7">Осталось: 4 месяца 11 дней</span>',
    buttons: [{ label: 'Свернуть', act: { t: 'close' } }],
    ttl: 26000,
  },
  {
    id: 'helper',
    kind: 'helper',
    title: 'Помощник',
    icon: '📎',
    html:
      '<b>Кажется, вы отвечаете клиенту.</b><br>Хотите, я напомню, что вы отвечаете клиенту?',
    buttons: [
      { label: 'Нет', act: { t: 'close' } },
      { label: 'Да', act: { t: 'spawn', n: 1 } },
    ],
  },
  {
    id: 'helper2',
    kind: 'helper',
    title: 'Помощник',
    icon: '📎',
    html:
      '<b>Кажется, вы работаете седьмую ночь подряд.</b><br>Хотите, я ничего не буду с этим делать?',
    buttons: [{ label: 'Да', primary: true, act: { t: 'scales', d: { stress: 3 } } }],
  },
  {
    id: 'ponchik',
    kind: 'ad',
    title: 'ДОСТАВКА 24/7',
    icon: '🍜',
    html:
      '<b>Ночью хочется горячего.</b><br>Лапша «Птица» — 10 минут до промзоны.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Курьер не заходит на территорию после 23:00. Причина не указана.</span>',
    buttons: [
      { label: 'Заказать', primary: true, act: { t: 'scales', d: { money: -340, stress: -8 }, toast: 'Лапшу оставили у шлагбаума. −340 ₽, −8 стресса' } },
      { label: 'Потерплю', act: { t: 'close' } },
    ],
  },
  {
    id: 'bento',
    kind: 'ad',
    title: 'bento-shop.market',
    icon: '🍰',
    html: '<b>Я сделала фейковый бенто</b><br>Декоративный тортик, который нельзя есть. 1 490 ₽.<br><span style="font-size:10.5px;opacity:.75">Можно поставить на стол. Будет стоять.</span>',
    buttons: [{ label: 'В корзину', act: { t: 'close' } }, { label: 'Зачем', primary: true, act: { t: 'close' } }],
  },
  {
    id: 'kviz',
    kind: 'banner',
    title: 'ТЕСТ · 1 вопрос',
    html:
      '<div class="bigtext">КТО ТЫ<br>ИЗ НОЧНОЙ СМЕНЫ?</div><div class="smalltext">ответь и узнай (ответ один)</div>',
    buttons: [{ label: 'ПРОЙТИ', primary: true, act: { t: 'event', name: 'quiz' } }],
    w: 282,
  },
  {
    id: 'update',
    kind: 'sys',
    title: 'Центр обновления',
    icon: '🔄',
    html:
      'Доступно обновление <b>ЛАСТОЧКА·ОПЕРАТОР 3.12</b>.<br>В этой версии: исправлена ошибка, при которой оператор видел журнал рабочего места № 7.',
    buttons: [
      { label: 'Позже', primary: true, act: { t: 'close' } },
      { label: 'Установить', act: { t: 'flag', f: 'sys.updated', toast: 'Установка отложена до 06:00' } },
    ],
  },
  {
    id: 'antivirus',
    kind: 'alert',
    title: 'ЗАЩИТНИК СИСТЕМЫ 2026',
    icon: '☢',
    html:
      '<b>НАЙДЕНО УГРОЗ: 1 471</b><br>Ваша рабочая станция заражена. Основной источник: <i>рабочее место 7</i>.',
    buttons: [
      { label: 'ОЧИСТИТЬ', primary: true, act: { t: 'spawn', n: 2 } },
      { label: 'Игнорировать', act: { t: 'scales', d: { weird: 3 } } },
    ],
    spawnOnClose: 2,
  },
  {
    id: 'hoa',
    kind: 'ad',
    title: 'плейлист: осень, дождь, промзона',
    icon: '🎧',
    html:
      '<b>хоа хоа хоа</b><br>62 трека для тех, кто не спит.<br><span style="font-size:10.5px;opacity:.75">Первый трек начинается через 4 секунды и не заканчивается.</span>',
    buttons: [
      { label: 'Включить', act: { t: 'scales', d: { stress: -5, weird: 2 }, toast: 'Где-то за стеной заиграло. Колонок в зале нет' } },
      { label: 'Нет', act: { t: 'close' } },
    ],
  },
  {
    id: 'mogna',
    kind: 'banner',
    title: 'kadry.lastochka.corp',
    html:
      '<div class="bigtext">Я ТЕБЯ МОГНУ</div><div class="smalltext">корпоративный тимбилдинг · суббота · явка обязательна</div>',
    buttons: [
      { label: 'НЕ МОГУ', primary: true, act: { t: 'scales', d: { relTeam: -2 } } },
      { label: 'МОГНУ', act: { t: 'scales', d: { relTeam: 3, stress: 4 } } },
    ],
    w: 296,
  },
  {
    id: 'clippy7',
    kind: 'helper',
    title: 'Помощник',
    icon: '📎',
    html: '<b>Кажется, вы считаете стулья.</b><br>Их одиннадцать.',
    buttons: [{ label: 'Их двенадцать', primary: true, act: { t: 'flag', f: 'codex.chairs', toast: 'Помощник закрылся сам' } }],
  },
  {
    id: 'kolobok',
    kind: 'ad',
    title: 'кинопоиск-промзона',
    icon: '🟤',
    html: '<b>Сегодня в 03:00 — «Колобок»</b><br>Единственный сеанс. Зал пустой. Вход со служебного.',
    buttons: [{ label: 'Не пойду', primary: true, act: { t: 'close' } }],
  },
  {
    id: 'nishevo',
    kind: 'ad',
    title: 'подборка · нишевое',
    icon: '✦',
    html:
      '<b>14 нишевых способов не уснуть</b><br>Способ №7: смотреть на монитор, который развёрнут к стене.',
    buttons: [{ label: 'Читать', act: { t: 'scales', d: { weird: 3 } } }, { label: 'Закрыть', act: { t: 'close' } }],
  },
  {
    id: 'bank',
    kind: 'sys',
    title: 'Банк · уведомление',
    icon: '💳',
    html: '<b>Списание 18 000,00 ₽</b><br>Назначение: аренда. Остаток вы знаете.',
    buttons: [{ label: 'Понятно', primary: true, act: { t: 'close' } }],
  },
  {
    id: 'sova',
    kind: 'banner',
    title: 'колесо смены',
    html: '<div class="bigtext">СОВА<br>НА СКАКАЛКЕ</div><div class="smalltext">худший из возможных результатов</div>',
    buttons: [{ label: 'ЕЩЁ РАЗ', primary: true, act: { t: 'spawn', n: 1 } }, { label: 'Хватит', act: { t: 'close' } }],
    w: 276,
  },
  {
    id: 'muha',
    kind: 'sys',
    title: 'Научный дайджест',
    icon: '🪰',
    html:
      'Полностью смоделирован мозг дрозофилы (139 255 нейронов).<br>' +
      '<span style="font-size:10.5px;opacity:.75">В комментариях спрашивают, запустят ли на нём Doom. Уже запустили.</span>',
    buttons: [{ label: 'Закрыть', primary: true, act: { t: 'close' } }],
  },
  {
    id: 'place7win',
    kind: 'alert',
    title: 'Запрос доступа · источник не указан',
    icon: '▣',
    html: '<b>Рабочее место 7 запрашивает доступ к вашему экрану.</b><br>Разрешить?',
    buttons: [
      { label: 'Разрешить', act: { t: 'flag', f: 'kirill.asked', toast: 'Доступ выдан. Отозвать нельзя' } },
      { label: 'Запретить', primary: true, act: { t: 'scales', d: { weird: 5 }, toast: 'Запрос повторится' } },
    ],
    sticky: true,
  },

  // ── то, что реально висит на экране у человека, который хочет в геймдев
  {
    id: 'wishlist',
    kind: 'ad',
    title: 'Ваш список желаемого · 214 позиций',
    icon: '🛒',
    html:
      '<b>Скидки заканчиваются через 9 часов</b><br>В вашем списке 214 игр. Куплено за всё время: 37. Пройдено: 4.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Самая старая позиция в списке добавлена 6 лет назад и до сих пор не вышла.</span>',
    buttons: [
      { label: 'Открыть список', act: { t: 'scales', d: { stress: 4 }, toast: 'Вы листали четыре минуты и ничего не купили' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
  },
  {
    id: 'coop',
    kind: 'alert',
    title: 'Приглашение в группу',
    icon: '🎧',
    html:
      '<b>Антон приглашает вас в отряд</b><br>«мы вчетвером лезем на завод за металлоломом, ты пятая, у нас один фонарь»<br>' +
      '<span style="font-size:10.5px;opacity:.75">Сейчас 02:14. Смена до 07:00.</span>',
    buttons: [
      { label: 'Не могу, работаю', primary: true, act: { t: 'scales', d: { stress: 3 }, toast: 'Вы написали «работаю». Он ответил «ну ты даёшь»' } },
      { label: 'Свернуть игру?', act: { t: 'scales', d: { kpi: -4, stress: -7 }, toast: 'Одна вылазка. Вас съели через полторы минуты' } },
    ],
  },
  {
    id: 'deckbuilder',
    kind: 'banner',
    title: 'Ежедневный забег',
    icon: '🃏',
    html:
      'Сегодняшний сид доступен ещё 4 ч 11 мин. Ваш лучший результат: 3 этаж.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Средний результат по всем игрокам: 7 этаж.</span>',
    buttons: [{ label: 'Не сегодня', primary: true, act: { t: 'close' } }],
    ttl: 14000,
  },
  {
    id: 'enginejam',
    kind: 'ad',
    title: 'Джем выходного дня · 48 часов',
    icon: '⏱',
    html:
      '<b>Тема объявлена: «ОДИН НА ОДИН»</b><br>Участников: 1 284. Сдать билд до воскресенья, 23:59.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Вы участвовали четыре раза. Сдали один.</span>',
    buttons: [
      { label: 'Записаться', act: { t: 'flag', f: 'jam.signed', toast: 'Записались. Выходные заняты' } },
      { label: 'Пропустить', primary: true, act: { t: 'close' } },
    ],
  },
  {
    id: 'cassette',
    kind: 'ad',
    title: 'baraholka.ru · для вас',
    icon: '📼',
    html:
      'Кассетный плеер, рабочий, 900 ₽. Самовывоз, промзона, после 22:00.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Продавец на сайте с 2009 года. Отзывов: 0.</span>',
    buttons: [
      { label: 'Написать', act: { t: 'scales', d: { weird: 6 }, toast: 'Ответ пришёл мгновенно: «приходи одна»' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
    fromNight: 3,
  },
  {
    id: 'soundtrack',
    kind: 'banner',
    title: 'Плеер · сейчас играет',
    icon: '♪',
    html:
      '<b>«Судно» · 2:21</b><br>Воспроизведено за эту неделю: 61 раз.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Рекомендуем: то же самое.</span>',
    buttons: [{ label: 'Ещё раз', act: { t: 'scales', d: { stress: -5, weird: 2 }, toast: '62' } }],
    ttl: 12000,
  },
  {
    id: 'antivirus_doom',
    kind: 'sys',
    title: 'Защитник рабочего места',
    icon: '🛡',
    html:
      'Обнаружен файл <b>doom.exe</b> в папке «Документы».<br>Файл создан 11.12.1993. Последнее открытие: сегодня, 01:40.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Вы не открывали этот файл.</span>',
    buttons: [
      { label: 'В карантин', primary: true, act: { t: 'close' } },
      { label: 'Разрешить', act: { t: 'scales', d: { stress: -8, kpi: -3 }, toast: 'Двенадцать минут первого уровня. Вам стало легче' } },
    ],
    fromNight: 2,
  },
  {
    id: 'streamchat',
    kind: 'alert',
    title: 'Вас упомянули в эфире',
    icon: '📡',
    html:
      '<b>«операторша с ласточки опять онлайн, го её затестим»</b><br>Зрителей: 214.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Три обращения в очереди созданы за последнюю минуту.</span>',
    buttons: [
      { label: 'Ясно', primary: true, act: { t: 'scales', d: { stress: 7, suspicion: 4 } } },
    ],
    fromNight: 4,
  },
  {
    id: 'anime',
    kind: 'ad',
    title: 'Вы остановились на 7 серии',
    icon: '▶',
    html:
      'Продолжить просмотр? Осталось 19 серий.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Подросток в кабине, ему говорят «садись и делай», он не хочет. Вам это очень знакомо.</span>',
    buttons: [
      { label: 'Продолжить', act: { t: 'scales', d: { stress: -6, kpi: -4 }, toast: 'Одна серия. Двадцать четыре минуты' } },
      { label: 'Потом', primary: true, act: { t: 'close' } },
    ],
  },
  {
    id: 'forum',
    kind: 'helper',
    title: 'Форум разработчиков · ответ в вашей теме',
    icon: '💬',
    html:
      '<b>Тема: «Как сделать, чтобы выбор игрока что-то значил»</b><br>' +
      'Ответ от пользователя <i>op_7</i>: «Сделай так, чтобы игра запоминала не выбор, а привычку. Выбор врут, привычку — нет.»<br>' +
      '<span style="font-size:10.5px;opacity:.75">Пользователь не заходил на форум с 14.11.</span>',
    buttons: [
      { label: 'Ответить', act: { t: 'flag', f: 'forum.replied', toast: 'Отправлено. Статус: не доставлено' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
    fromNight: 3,
  },
  {
    id: 'retroshop',
    kind: 'ad',
    title: 'Картриджи, приставки, ремонт',
    icon: '🕹',
    html:
      'Чистка контактов — 300 ₽. Дуть в картридж бесполезно, но мы понимаем, почему вы это делали.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Работаем с 10:00 до 19:00. То есть когда вы спите.</span>',
    buttons: [{ label: 'Закрыть', primary: true, act: { t: 'scales', d: { stress: -3 } } }],
  },
  {
    id: 'cloudsave',
    kind: 'sys',
    title: 'Конфликт облачного сохранения',
    icon: '☁',
    html:
      'Локальная версия: сегодня, 03:12.<br>Облачная версия: сегодня, 03:12.<br>Версии различаются.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Выберите, какую оставить.</span>',
    buttons: [
      { label: 'Локальную', act: { t: 'scales', d: { weird: 5 }, toast: 'Оставлена локальная. Облачная тоже осталась' } },
      { label: 'Облачную', act: { t: 'scales', d: { weird: 7 }, toast: 'Оставлена облачная. В ней на одно сообщение больше' } },
    ],
    fromNight: 4,
  },
  {
    id: 'achievement',
    kind: 'banner',
    title: 'Достижение получено',
    icon: '🏆',
    html:
      '<b>«Восемь часов подряд»</b><br>Получено у 0,4 % игроков.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Это не игра.</span>',
    buttons: [{ label: 'Спасибо', primary: true, act: { t: 'scales', d: { weird: 4, stress: -2 } } }],
    fromNight: 5,
  },
  {
    id: 'tabletop',
    kind: 'ad',
    title: 'Настольный клуб «Кубик» · ночные игры',
    icon: '🎲',
    html:
      'Каждую пятницу с 22:00 до утра. Новичкам объясняем правила.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Пятница у вас рабочая. Все пятницы у вас рабочие.</span>',
    buttons: [{ label: 'Закрыть', primary: true, act: { t: 'scales', d: { stress: 3 } } }],
  },
  {
    id: 'forum_tell',
    kind: 'helper',
    title: 'Форум операторов · закреплённая тема',
    icon: '📌',
    html:
      '<b>«Глюк или не глюк? Читаем заголовки проверок»</b><br>' +
      '<i>op_7:</i> «Если заголовок набран плотно, без разрядки — показанию верить нельзя. Проверено на 40 случаях.»<br>' +
      '<i>оператор_3:</i> «У меня тоже. Думал, монитор.»<br>' +
      '<span style="font-size:10.5px;opacity:.75">Тема закреплена модератором. Последнее сообщение: 14.11.</span>',
    buttons: [
      { label: 'Сохранить', act: { t: 'flag', f: 'lie.forum', toast: 'Сохранено. Вы перечитали дважды' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
    fromNight: 3,
  },
  {
    id: 'tetris_bag',
    kind: 'banner',
    title: 'Пасьянс · свёрнуто',
    icon: '🀄',
    html:
      'Партия не завершена. Ходов сделано: 1 204.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Свёрнуто 11 дней назад.</span>',
    buttons: [{ label: 'Свернуть обратно', primary: true, act: { t: 'scales', d: { stress: -3 } } }],
    ttl: 10000,
  },
  {
    id: 'speedrun',
    kind: 'ad',
    title: 'Вы смотрели это 4 раза',
    icon: '⏭',
    html:
      '<b>«Прохождение за 6 минут 11 секунд (новый рекорд)»</b><br>' +
      'Игра, которую вы проходили 40 часов.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Человек в описании пишет, что потратил на эти 6 минут два года.</span>',
    buttons: [{ label: 'Закрыть', primary: true, act: { t: 'scales', d: { stress: 2 } } }],
  },
  {
    id: 'oldsite',
    kind: 'ad',
    title: 'Сайт не обновлялся с 2011 года',
    icon: '🕸',
    html:
      'Счётчик посещений: <b>014 882</b><br>Гостевая книга · Мои фотки · Напиши мне!<br>' +
      '<span style="font-size:10.5px;opacity:.75">Последняя запись в гостевой: «ты тут ещё?»</span>',
    buttons: [
      { label: 'Написать в гостевую', act: { t: 'scales', d: { weird: 7, stress: -4 }, toast: 'Отправлено. Счётчик стал 014 883' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
    fromNight: 2,
  },
  {
    id: 'vhs',
    kind: 'sys',
    title: 'Найдено устройство',
    icon: '📹',
    html:
      'Подключён видеомагнитофон. Драйвер не требуется.<br>' +
      '<span style="font-size:10.5px;opacity:.75">К рабочему месту 11 видеомагнитофон не подключён.</span>',
    buttons: [
      { label: 'Отключить', primary: true, act: { t: 'scales', d: { weird: 6 } } },
      { label: 'Открыть содержимое', act: { t: 'scales', d: { weird: 11, stress: 6 }, toast: 'Одна запись. Длительность 08:00:00. Дата: сегодня' } },
    ],
    fromNight: 5,
  },
  {
    id: 'playlist',
    kind: 'banner',
    title: 'Ваш плейлист года',
    icon: '🎵',
    html:
      '<b>Вы слушали 1 исполнителя 94 % времени</b><br>Жанр года: постпанк. Самый активный час: 03:00–04:00.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Вы в 0,1 % самых преданных слушателей. Поздравляем.</span>',
    buttons: [{ label: 'Поделиться', act: { t: 'scales', d: { stress: -5 }, toast: 'Никому не отправили. Просто посмотрели' } }],
    fromNight: 4,
  },
  {
    id: 'courses',
    kind: 'ad',
    title: 'Геймдизайн с нуля · набор открыт',
    icon: '🎓',
    html:
      '<b>42 000 ₽ · 6 месяцев · диплом</b><br>«Первый проект в портфолио уже через месяц».<br>' +
      '<span style="font-size:10.5px;opacity:.75">Вы открывали эту страницу 31 раз.</span>',
    buttons: [
      { label: 'Посмотреть программу', act: { t: 'scales', d: { stress: -2 }, toast: 'Программа та же, что и в прошлый раз' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
  },
  {
    id: 'kino_quote',
    kind: 'banner',
    title: 'Цитата дня',
    icon: '❝',
    html:
      '<b>«Мы ждём перемен»</b><br>Песня 1986 года.<br>' +
      '<span style="font-size:10.5px;opacity:.75">Показывается вам ежедневно с 2019 года.</span>',
    buttons: [{ label: 'Хватит', primary: true, act: { t: 'scales', d: { stress: -4 } } }],
    ttl: 11000,
  },
  {
    id: 'ticket_system',
    kind: 'sys',
    title: 'Система задач · ваши тикеты',
    icon: '🎫',
    html:
      'Назначено вам: 4<br>Из них просрочено: 4<br>Создано вами: 0<br>' +
      '<span style="font-size:10.5px;opacity:.75">Ваша роль в системе: «Наблюдатель». Изменить роль нельзя.</span>',
    buttons: [{ label: 'Понятно', primary: true, act: { t: 'scales', d: { stress: 4, weird: 3 } } }],
    fromNight: 2,
  },
  {
    id: 'patchnotes',
    kind: 'sys',
    title: 'Список изменений · 4.2.1',
    icon: '§',
    html:
      '• Исправлена опечатка в п. 3.3<br>• Улучшена стабильность<br>• Прочее<br>' +
      '<span style="font-size:10.5px;opacity:.75">«Прочее» занимает 36 страниц.</span>',
    buttons: [
      { label: 'Читать «Прочее»', act: { t: 'scales', d: { weird: 6, kpi: 2 }, toast: 'Страница 12: ваше имя в списке рассылки' } },
      { label: 'Закрыть', primary: true, act: { t: 'close' } },
    ],
    fromNight: 2,
  },
];

/** Редкие «странные» окна — только при высокой шкале странности. */
export const WIN_WEIRD: WinSpec[] = [
  {
    id: 'w_you',
    kind: 'alert',
    title: 'ЛАСТОЧКА·ОПЕРАТОР',
    icon: '▣',
    html: '<b>Оператор 11 уже отвечает на это обращение.</b><br>Открыть второй сеанс?',
    buttons: [
      { label: 'Открыть', act: { t: 'scales', d: { weird: 8 }, toast: 'Открылся. В нём вы печатаете то же самое' } },
      { label: 'Отмена', primary: true, act: { t: 'close' } },
    ],
  },
  {
    id: 'w_chairs',
    kind: 'sys',
    title: 'Инвентаризация',
    icon: '🪑',
    html: 'Позиция 04-11: стулья офисные. По документам — 11. Фактически — 12.<br>Расхождение: +1.',
    buttons: [{ label: 'Принять', primary: true, act: { t: 'scales', d: { weird: 5 } } }],
  },
  {
    id: 'w_log',
    kind: 'alert',
    title: 'smena_14_11.log',
    icon: '📄',
    html: '<b>иди</b><br><span style="font-size:10.5px;opacity:.7">размер файла: 4 байта</span>',
    buttons: [{ label: 'закрыть', primary: true, act: { t: 'scales', d: { weird: 6 } } }],
  },
  {
    id: 'w_mirror',
    kind: 'sys',
    title: 'Веб-камера',
    icon: '◎',
    html: 'Приложение «ЛАСТОЧКА·ОПЕРАТОР» получило доступ к камере.<br><span style="font-size:10.5px;opacity:.75">Камеры в этой модели нет.</span>',
    buttons: [{ label: 'Хорошо', primary: true, act: { t: 'scales', d: { weird: 7 } } }],
  },
  {
    id: 'w_4m11d',
    kind: 'banner',
    title: 'отдел кадров',
    html: '<div class="bigtext">4 МЕС 11 ДН</div><div class="smalltext">среднее время работы оператора на линии</div>',
    buttons: [{ label: 'У МЕНЯ 3 МЕС 29 ДН', primary: true, act: { t: 'scales', d: { weird: 6, stress: 4 } } }],
    w: 290,
  },
];

export function pickWindow(rng: Rng, weird: number, night = 1): WinSpec {
  if (weird > 45 && rng.chance(0.3)) return rng.pick(WIN_WEIRD);
  const pool = WIN_BANK.filter((w) => (w.fromNight ?? 1) <= night);
  return rng.pick(pool.length ? pool : WIN_BANK);
}
