/**
 * Уютные сцены — передышка и награда за низкий стресс.
 *
 * Комфорт стоит показателей: перерыв бьёт по времени обработки, кот роняет
 * ответ клиенту. В игре про метрики доброта обязана иметь цену в метриках,
 * иначе она ничего не стоит.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx } from '../engine/audio';
import { notebook } from '../sim/notebook';

export const COMFORT_SCENES: Record<string, Scene> = {
  // ── кот Пельмень
  async cat(api: SceneApi) {
    sfx.purr();
    api.cat(true);
    await api.wait(1000);
    api.note('Пельмень лёг на клавиатуру. Вес 7,4 кг. В штатном расписании не значится', 'good');
    await api.wait(1200);
    await api.me('жжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжжж');
    await api.wait(800);
    await api.say('sveta', 'алён у тебя всё норм');
    await api.wait(600);
    await api.say('margo', 'Это кот. Абонент поставил 5 звёзд и написал «наконец-то честный ответ».');
    store.apply({ scales: { stress: -9, relCat: 7, relTeam: 4, kpi: -1, trust: 3 } });
    await api.wait(1500);
    api.cat(false);
  },

  // ── чайник в 04:00
  async tea(api: SceneApi) {
    sfx.cozy();
    await api.say('sveta', 'чайник');
    await api.wait(550);
    await api.say('arsen', '+');
    await api.wait(450);
    await api.say('margo', 'иду');
    await api.wait(800);
    api.note('04:00 · перерыв 15 минут зафиксирован в системе (п. 13.1)', 'good');
    await api.wait(1400);
    await api.say('sveta', 'я нашла пакетик ромашки за монитором. он там с сентября. рискнём?');
    await api.wait(800);
    await api.say('arsen', 'сентябрь это свежий');
    sfx.sip();
    await api.wait(900);
    store.apply({ scales: { stress: -11, relTeam: 7, kpi: -2 } });
    api.toast('Стресс −11. Больше, чем даёт любая премия', '☕', 'good');
  },

  // ── благодарность
  async thanks(api: SceneApi) {
    sfx.resolved();
    await api.say('dasha', 'Вы не представляете, как вы помогли. Правда.');
    await api.wait(700);
    await api.say('dasha', 'Я не умею нормально благодарить, поэтому просто: спасибо.');
    await api.wait(800);
    api.note('CSAT: 5 из 5 · комментарий сохранён в карточке оператора', 'good');
    store.apply({ scales: { stress: -8, trust: 6, kpi: 2 } });
  },

  // ── тишина
  async silence(api: SceneApi) {
    api.service('Очередь пуста');
    await api.wait(2300);
    api.service('Очередь пуста');
    await api.wait(2500);
    await api.say('swallow', 'Алёна, очередь пуста уже четыре минуты. Это редко.');
    await api.wait(800);
    await api.say('swallow', 'Я ничего не буду предлагать. Просто сообщаю.');
    store.apply({ scales: { stress: -7, relBot: 5 } });
  },

  // ── окно и промзона
  async window(api: SceneApi) {
    api.note('Вы подошли к окну. Это не фиксируется системой: камера 4 туда не достаёт', 'good');
    await api.wait(1400);
    await api.say('sveta', 'ты чего встала');
    await api.wait(700);
    await api.me('Снег пошёл.');
    await api.wait(900);
    await api.say('sveta', 'о');
    await api.wait(600);
    await api.say('arsen', 'подтверждаю. снег');
    await api.wait(700);
    await api.say('margo', 'Зафиксировала.');
    store.apply({ scales: { stress: -10, relTeam: 6, weird: -3 } });
  },

  // ── курилка: коллеги говорят о чём угодно, кроме работы
  async smoke(api: SceneApi) {
    sfx.cozy();
    await api.say('arsen', 'Так. Пока все тут. Вопрос.');
    await api.wait(700);
    await api.say('arsen', 'Если игра выходит незаконченной, а потом её три года чинят — это игра или подписка?');
    await api.wait(900);
    await api.say('sveta', 'Это брак, Арсен. Просто с красивым трейлером.');
    await api.wait(800);
    await api.say('arsen', 'А я вот купил. И прошёл. И мне понравилось. Что мне с этим делать.');
    await api.wait(900);
    await api.say('margo', 'Жить с этим.');
    await api.wait(800);
    await api.say('sveta', 'Алён, а ты во что играешь?');
    const c = await api.choose([
      {
        id: 'sm_make',
        voice: 'empathy',
        text: 'Я не играю. Я пытаюсь делать.',
        why: 'Арсен присвистнул. Света сказала «ого». Марго, не поднимая головы: «покажешь, когда будет». Это прозвучало не как вежливость.',
      },
      {
        id: 'sm_old',
        voice: 'empathy',
        text: 'Старое. То, что грузилось с кассеты двадцать минут.',
        why: 'Арсен немедленно начал спорить, что двадцать минут — это преувеличение. Спор занял весь перерыв и был лучшей его частью.',
      },
      {
        id: 'sm_none',
        voice: 'ignore',
        text: 'Сплю я. В свободное время я сплю.',
        why: 'Никто не стал уточнять. Света подвинула вам кружку. Это был правильный ответ, просто грустный.',
      },
    ]);
    if (c.id === 'sm_make') {
      store.flag('team.knows_dream');
      store.apply({ scales: { relTeam: 9, stress: -7 } });
    } else if (c.id === 'sm_old') store.apply({ scales: { relTeam: 11, stress: -8 } });
    else store.apply({ scales: { stress: -11, relTeam: 2 } });
    api.toast('Перерыв 15 минут зафиксирован', '☕', 'good');
  },

  // ── Света между делом роняет то, что стоит знать
  async sveta_tip(api: SceneApi) {
    await api.say('sveta', 'Слушай, глупость спрошу. У тебя проверки не врали сегодня?');
    await api.wait(900);
    await api.say('sveta', 'Ну, пишет «всё в норме», а у человека ничего не работает.');
    await api.wait(1000);
    const c = await api.choose([
      { id: 'st_yes', voice: 'empathy', text: 'Было. Дважды.', why: 'Света кивнула так, будто ждала этого ответа. «Ага. Значит, не одна я».' },
      { id: 'st_no', voice: 'ignore', text: 'Вроде нет.', why: 'Света пожала плечами. «Ну, значит, повезло. Ты приглядывайся».' },
    ]);
    await api.wait(800);
    await api.say('sveta', 'В общем. Есть примета.');
    await api.wait(900);
    await api.say('sveta', 'Когда показание липовое — заголовок проверки набран плотно. Без разрядки. Я год думала, что у меня глаза.');
    await api.wait(1100);
    await api.say('sveta', 'Потом нашла в своде пункт про это. Девятнадцать семь. Он там всегда был, просто не открывался, пока не станет совсем весело.');
    store.flag('lie.sveta');
    store.flag('weird50');
    if (c.id === 'st_yes') store.apply({ scales: { relTeam: 6, stress: -5 } });
    notebook.add({
      id: 'n_sveta_tip',
      text: 'света сказала: липовое показание видно по заголовку, он набран плотно. п. 19.7. она год думала, что это у неё глаза',
      cat: 'system',
      from: 'Света',
    });
    api.toast('Записано в блокнот', '✎', 'good');
  },

  // ── Арсен приносит еду и разговор ни о чём
  async arsen_food(api: SceneApi) {
    sfx.cozy();
    await api.say('arsen', 'Я принёс. Не спрашивай что.');
    await api.wait(800);
    await api.say('arsen', 'Это называется «бенто». Я собрал его сам в два часа ночи из того, что было.');
    await api.wait(900);
    await api.say('sveta', 'Арсен, там сосиска и гречка.');
    await api.wait(700);
    await api.say('arsen', 'Это бенто в русской традиции.');
    await api.wait(900);
    await api.say('arsen', 'Алён, бери. У тебя лицо человека, который ужинал вчера.');
    await api.wait(800);
    store.apply({ scales: { stress: -13, relTeam: 8 } });
    api.toast('Стресс −13. Гречка с сосиской в 02:40', '🍱', 'good');
  },

  // ── пять минут, когда никто ничего не хочет
  async nothing_happens(api: SceneApi) {
    api.presence('', false);
    await api.wait(1500);
    api.note('03:20 · очередь пуста', 'good');
    await api.wait(2200);
    api.note('03:21 · очередь пуста', 'good');
    await api.wait(2600);
    api.note('03:24 · очередь пуста', 'good');
    await api.wait(1800);
    await api.say('sveta', 'Такое бывает раз в месяц. Не трать на работу.');
    await api.wait(1400);
    const c = await api.choose([
      {
        id: 'nh_window',
        voice: 'empathy',
        text: 'Посмотреть в окно.',
        why: 'За окном промзона, фонарь и снег, который синоптики четвёртый день обещают не сыпать. Четыре минуты ни о чём. Этого хватило.',
      },
      {
        id: 'nh_notes',
        voice: 'empathy',
        text: 'Открыть блокнот и записать мысль.',
        why: 'Вы записали полторы строки про игру, которую сделаете. Полторы строки за четыре минуты — это, вообще-то, нормальная скорость.',
      },
      {
        id: 'nh_queue',
        voice: 'ignore',
        text: 'Подготовить шаблоны на следующую волну.',
        why: 'Вы потратили тишину на работу. Волна пришла в 03:27 и шаблоны не пригодились: у людей было не то, что вы заготовили.',
      },
    ]);
    if (c.id === 'nh_window') store.apply({ scales: { stress: -14 } });
    else if (c.id === 'nh_notes') {
      store.apply({ scales: { stress: -9 } });
      notebook.add({
        id: 'n_quiet_idea',
        text: 'замысел: уровень, где ничего не происходит, и это не баг. игроку надо дать место, где от него ничего не требуют',
        cat: 'system',
        from: 'Алёна',
      });
    } else store.apply({ scales: { stress: -3, kpi: 3 } });
  },
};
