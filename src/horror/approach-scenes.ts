/**
 * Хоррор, собранный из того, как вы работаете.
 *
 * В сильной психологической школе чудовище — не внешняя тварь, а то, что
 * герой о себе не признаёт. Поэтому эти десять сцен не выпадают случайно:
 * каждая принадлежит своему подходу и показывает его изнанку.
 *
 * Приём один и тот же: не визг, а знакомый интерфейс, который ведёт себя
 * чуть-чуть неправильно, и тишина там, где её не ждали. Страшнее всего
 * моменты, в которых как будто ничего не происходит.
 */
import type { Scene, SceneApi } from '../engine/scene';
import { store } from '../engine/state';
import { sfx, duck } from '../engine/audio';
import { fakeError, glitch, syncWeirdClass } from './glitch';
import { approach } from '../sim/approach';
import { cardfile } from '../sim/cardfile';
import { notebook } from '../sim/notebook';

const opt = (id: string, text: string, why: string) => ({
  id,
  voice: 'ignore' as const,
  text,
  why,
});

/** Короткая пауза, в которой ничего не происходит. Это и есть приём. */
async function nothing(api: SceneApi, ms = 2600): Promise<void> {
  api.presence('', false);
  await api.wait(ms);
}

export const APPROACH_SCENES: Record<string, Scene> = {
  // ─────────────────────────────── «По Своду»: кто пишет твои слова

  async codex_authorship(api) {
    api.service('Свод правил · автоматическая сверка редакций');
    await api.wait(900);
    api.note('найдено расхождение: п. 9.4 отличается от эталона', 'weird');
    await api.wait(1200);
    api.service('п. 9.4 — «Оператор не обязан объяснять абоненту причину. Оператор обязан объяснить её себе.»');
    await api.wait(1800);
    api.note('автор правки: раб. место 11', 'weird');
    await nothing(api, 2400);
    api.note('дата правки: завтра, 04:12', 'weird');
    sfx.dread(5);
    glitch('light');
    store.add('weird', 9);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'ca_read',
        'Прочитать пункт ещё раз.',
        'Во второй раз формулировка другая. Не сильно. Так, как сказала бы ты, если бы подумала об этом подольше.',
      ),
      opt(
        'ca_delete',
        'Удалить правку.',
        'Кнопки «удалить» в просмотрщике нет — документ только для чтения. Правка исчезает сама, через четыре секунды. Как будто её сняли, потому что ты попросила.',
      ),
      opt(
        'ca_sign',
        'Поставить подпись.',
        'Ты не ставила. Подпись появилась. Твоя фамилия, написанная твоим почерком, которого в этой системе нет.',
      ),
    ]);
    if (c.id === 'ca_read') {
      await api.wait(1000);
      api.service('п. 9.4 — «Оператор обязан объяснить её себе. Иначе объяснит кто-то другой.»');
      store.flag('codex.coauthor');
      notebook.add({
        id: 'n_codex_author',
        text: 'в Своде появился пункт, написанный моими словами. я его не писала. пока',
        cat: 'system',
        from: 'Свод',
      });
    } else if (c.id === 'ca_delete') {
      store.add('suspicion', 6);
      store.flag('codex.erased');
    } else {
      store.add('weird', 10);
      store.flag('codex.signed');
    }
    await api.wait(900);
  },

  async codex_roster(api) {
    api.service('Открыт раздел без номера');
    await api.wait(1100);
    api.note('в разделе нет пунктов. только список.', 'weird');
    await api.wait(1200);
    for (const line of [
      'оператор 3 — Кудряшов П. — до 11.03',
      'оператор 5 — Белых Т. — до 02.07',
      'оператор 7 — ——————— — до 14.11',
      'оператор 11 — Алёна — до',
    ]) {
      api.service(line);
      await api.wait(850);
    }
    await nothing(api, 3000);
    api.service('оператор 12 — ——————— — до');
    await api.wait(700);
    api.service('оператор 13 — ——————— — до');
    sfx.dread(6);
    duck(0.5, 1.4);
    glitch('strong');
    store.add('weird', 11);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'cr_fill',
        'Дописать дату себе.',
        'Поле принимает ввод. Ты набираешь дату через неделю. Поле округляет её до «14.11» и перестаёт редактироваться.',
      ),
      opt(
        'cr_seven',
        'Найти оператора 7.',
        'Поиск по фамилии ничего не даёт — фамилии нет. Поиск по дате даёт одну запись: заявка, закрытая в 04:12, формулировка слово в слово как у тебя.',
      ),
      opt('cr_close', 'Закрыть раздел.', 'Он закрывается. В оглавлении его больше нет. Ты помнишь, что он был, и это единственное доказательство.'),
    ]);
    if (c.id === 'cr_seven') store.flag('op7.traced');
    if (c.id === 'cr_fill') store.flag('codex.dated');
    notebook.add({
      id: 'n_roster',
      text: 'список операторов идёт дальше, чем нас есть. две строки под моей уже готовы',
      cat: 'fear',
      from: 'Свод',
    });
  },

  // ─────────────────────────────── «По-человечески»: их не отпустить

  async human_queue(api) {
    api.service('03:58 · очередь обновлена');
    await api.wait(900);
    const names = cardfile
      .others()
      .slice(0, 6)
      .map((c) => c.name);
    const list = names.length ? names : ['Валерий Петрович', 'Нина Степановна', 'Даша Егоровна'];
    for (const n of list) {
      api.service(`${n} · просто поговорить`);
      await api.wait(560);
    }
    await api.wait(900);
    api.note(`и ещё ${Math.max(9, cardfile.count())} с той же темой`, 'weird');
    await nothing(api, 2800);
    await api.say('anon', 'мы не по поломке');
    await api.wait(900);
    await api.say('anon', 'ты единственная, кто спрашивал, как дела');
    sfx.dread(4);
    store.add('weird', 8);
    store.add('stress', 9);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'hq_all',
        'Взять всех.',
        'Ты берёшь всех. Часы показывают 03:58 ещё двадцать минут. Ты успеваешь поговорить с каждым, и ни один не кладёт трубку первым.',
      ),
      opt(
        'hq_one',
        'Взять одного.',
        'Ты берёшь первого. Остальные остаются в очереди до утра и уходят по одному, без жалоб. В картотеке у каждого появляется отметка «ждал».',
      ),
      opt(
        'hq_none',
        'Закрыть очередь.',
        'Очередь закрывается. Тишина в зале становится такой, что слышно, как на соседнем столе остывает чайник, которым никто не пользовался.',
      ),
    ]);
    if (c.id === 'hq_all') {
      store.apply({ scales: { trust: 18, stress: 14, kpi: -10 } });
      store.flag('human.tookall');
    } else if (c.id === 'hq_none') {
      store.apply({ scales: { stress: -6, trust: -14 } });
      store.flag('human.shut');
    } else store.apply({ scales: { trust: 7, stress: 4 } });
    notebook.add({
      id: 'n_hq',
      text: 'они приходят не чинить. они приходят, потому что я спросила, как дела',
      cat: 'warm',
      from: 'очередь',
    });
  },

  async human_voice(api) {
    await api.say('anon', '[голосовое 0:06]');
    await api.wait(1400);
    api.note('воспроизведение', 'weird');
    await api.wait(1700);
    api.service('«Я с вами, пока не разберёмся. Давайте по шагам.»');
    await api.wait(1500);
    api.note('это твой голос', 'weird');
    await nothing(api, 3000);
    await api.say('anon', 'извините, я не знаю, как это получилось');
    await api.wait(900);
    await api.say('anon', 'я просто нажал «ответить» и там уже было записано');
    sfx.dread(5);
    glitch('light');
    store.add('weird', 10);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'hv_again',
        'Попросить прислать ещё раз.',
        'Он присылает. Теперь там фраза, которую ты скажешь через сорок минут, слово в слово, с той же паузой посередине.',
      ),
      opt(
        'hv_type',
        'Написать то же самое текстом.',
        'Ты набираешь — и набор идёт сам, на два слова вперёд твоих пальцев. Ты останавливаешься. Строка дописывается без тебя.',
      ),
      opt(
        'hv_ignore',
        'Не отвечать на это.',
        'Ты молчишь. Через минуту он пишет: «ну, тогда до завтра». Завтра у тебя выходной, и ты никому об этом не говорила.',
      ),
    ]);
    if (c.id === 'hv_again') store.flag('voice.ahead');
    if (c.id === 'hv_type') store.flag('voice.typed');
    notebook.add({
      id: 'n_hv',
      text: 'мой голос пришёл мне в голосовом. я такого не записывала. фраза моя, пауза моя',
      cat: 'fear',
      from: 'линия',
    });
  },

  // ─────────────────────────────── «На скорость»: те, кого сломала

  async fast_tail(api) {
    api.service('журнал · прокрутка');
    await api.wait(700);
    const tail = approach.tail.length
      ? approach.tail
      : [
          { name: 'Егор С.', topic: 'Нет связи' },
          { name: 'Тамара Ильинична', topic: 'Списание' },
          { name: 'МОНИТОРИНГ-402', topic: 'Падает сессия' },
        ];
    for (const t of tail.slice(-7)) {
      api.service(`${t.name} · ${t.topic} · закрыто за 1:12 · неверно`);
      await api.wait(420);
    }
    await api.wait(900);
    api.note('прокрутка не останавливается', 'weird');
    await api.wait(1500);
    for (let i = 0; i < 3; i++) {
      api.service('— — — · — — — · закрыто за 0:00 · неверно');
      await api.wait(300);
    }
    await nothing(api, 2600);
    api.note('это те, кого ты ещё не приняла', 'weird');
    sfx.dread(6);
    duck(0.45, 1.2);
    glitch('strong');
    store.add('weird', 10);
    store.add('stress', 11);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'ft_read',
        'Дочитать до конца.',
        'Список кончается на записи с твоим именем. Время обработки — восемь часов. Результат — неверно.',
      ),
      opt(
        'ft_fix',
        'Открыть первую и переделать.',
        'Заявка открывается. Абонент в сети. Он пишет: «это было полгода назад». Полгода назад ты ещё не работала здесь.',
      ),
      opt('ft_close', 'Закрыть журнал.', 'Журнал закрывается. Счётчик обработанных за ночь уменьшился на семь. Ты их не отменяла.'),
    ]);
    if (c.id === 'ft_fix') {
      store.flag('tail.reopened');
      store.apply({ scales: { stress: 8, trust: 6 } });
    }
    if (c.id === 'ft_close') store.apply({ scales: { kpi: -7 } });
    notebook.add({
      id: 'n_tail',
      text: 'я быстрая. это написано в отчёте. в журнале написано другое',
      cat: 'fear',
      from: 'журнал',
    });
  },

  async fast_counter(api) {
    api.service('строка показателей · добавлен счётчик');
    await api.wait(1100);
    api.note('у счётчика нет названия', 'weird');
    await api.wait(1300);
    const n = Math.max(3, approach.tally.wrong);
    for (let i = 1; i <= Math.min(n, 6); i++) {
      api.service(`· · · ${i}`);
      await api.wait(380);
    }
    await nothing(api, 2800);
    api.note('он совпадает', 'weird');
    sfx.dread(4);
    store.add('weird', 8);
    syncWeirdClass();
    const c = await api.choose([
      opt('fc_hover', 'Навести курсор.', 'Всплывает подсказка. В ней одно слово: «люди». Подсказка не исчезает, когда курсор уходит.'),
      opt('fc_zero', 'Попробовать обнулить.', 'Счётчик обнуляется. Через секунду возвращается к прежнему значению и прибавляет единицу — за попытку.'),
      opt('fc_ignore', 'Не смотреть туда.', 'Ты работаешь дальше. Боковым зрением видно, что он растёт быстрее, чем ты закрываешь заявки.'),
    ]);
    if (c.id === 'fc_zero') store.add('weird', 6);
    if (c.id === 'fc_hover') store.flag('counter.people');
  },

  // ─────────────────────────────── «Тихо»: вас перестают замечать

  async quiet_fade(api) {
    api.presence('', false);
    await api.wait(1400);
    api.service('шапка диалога обновлена');
    await api.wait(900);
    api.note('поле «оператор» пустое', 'weird');
    await api.wait(1600);
    await api.say('sveta', 'Слушай, а кто сейчас на одиннадцатом?');
    await api.wait(1200);
    const c0 = await api.choose([
      opt('qf_me', 'Я.', 'Ты отправила. Сообщение ушло. Отметки «доставлено» нет.'),
      opt('qf_wait', 'Ничего не писать.', 'Ты ждёшь. Света ждёт тоже. Потом пишет: «ладно, значит никто».'),
    ]);
    await api.wait(1600);
    if (c0.id === 'qf_me') {
      await api.say('sveta', 'Там никого. Я мимо шла, стул задвинут.');
      await api.wait(1100);
      await api.say('sveta', 'Ты вообще где?');
    } else {
      await api.say('sveta', 'ладно, значит никто');
    }
    await nothing(api, 3200);
    sfx.dread(5);
    glitch('light');
    approach.faded++;
    store.add('weird', 9);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'qf_stand',
        'Встать и помахать камере.',
        'В углу экрана включается окно наблюдения. В кадре рабочее место 11. Стул задвинут. Ты видишь своё отражение в тёмной части кадра и больше ничего.',
      ),
      opt(
        'qf_call',
        'Набрать Свету по внутреннему.',
        'Гудки. На третьем в трубке её голос: «абонент не найден». Голос Светы. Фраза не её.',
      ),
      opt('qf_work', 'Продолжить работать.', 'Следующие три заявки закрываются сами, едва ты их открываешь. В графе «оператор» — прочерк.'),
    ]);
    if (c.id === 'qf_stand') store.flag('fade.saw');
    if (c.id === 'qf_work') {
      approach.faded++;
      store.apply({ scales: { kpi: 6, trust: -10 } });
    }
    notebook.add({
      id: 'n_fade',
      text: 'света спросила, кто на одиннадцатом. я ответила. она не увидела ответ',
      cat: 'fear',
      from: 'Света',
    });
  },

  async quiet_unread(api) {
    api.service('синхронизация переписки');
    await api.wait(1200);
    api.note('отметки прочтения пересчитаны', 'weird');
    await api.wait(1400);
    api.service('сегодня: отправлено 0');
    await api.wait(900);
    api.service('вчера: отправлено 0');
    await api.wait(900);
    api.service('всего: отправлено 0');
    await nothing(api, 3000);
    api.note('получено: 1 184', 'weird');
    sfx.dread(6);
    duck(0.5, 1.3);
    store.add('weird', 10);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'qu_send',
        'Отправить что-нибудь прямо сейчас.',
        'Ты пишешь «я здесь» и жмёшь ввод. Строка появляется в ленте. Счётчик отправленных остаётся на нуле.',
      ),
      opt(
        'qu_scroll',
        'Пролистать переписку наверх.',
        'Твоих реплик нет. Ни одной. Вопросы абонентов идут подряд, и между ними ровно столько пустоты, сколько ты печатала.',
      ),
      opt('qu_off', 'Выключить синхронизацию.', 'Пункта «выключить» нет. Есть «подтвердить». Ты не нажимаешь. Через четыре секунды он нажимается.'),
    ]);
    if (c.id === 'qu_scroll') store.flag('unread.gap');
    approach.faded++;
    notebook.add({
      id: 'n_unread',
      text: 'отправлено: ноль. получено: тысяча сто восемьдесят четыре. значит, я только слушаю',
      cat: 'system',
      from: 'система',
    });
  },

  // ─────────────────────────────── «По обстоятельствам»: вас не опознать

  async flex_unknown(api) {
    api.service('Отдел кадров · запрос характеристики');
    await api.wait(1200);
    api.note('графа «манера ведения смены»: не определена', 'weird');
    await api.wait(1300);
    await api.say('margo', 'Алёна, тут система третий раз возвращает вашу карточку.');
    await api.wait(1500);
    await api.say('margo', 'Ей нужно поставить вам один признак. Любой. Она не может поставить «разное».');
    await nothing(api, 2800);
    await api.say('margo', 'Выберите сами, мне всё равно. Но выберите.');
    sfx.dread(4);
    store.add('weird', 8);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'fu_pick',
        'Назвать любой признак.',
        'Вы называете первый попавшийся. Карточка принимает. Через минуту приходит уведомление: признак применён задним числом ко всем вашим сменам. Все отчёты пересчитаны.',
      ),
      opt(
        'fu_refuse',
        'Отказаться выбирать.',
        'Марго пишет «ладно». Карточка возвращается в четвёртый раз. В графе теперь стоит прочерк, и он подсвечен красным, как ошибка ввода.',
      ),
      opt(
        'fu_ask',
        'Спросить, что будет, если признака не будет.',
        'Ответ приходит не от Марго. С того же адреса, но другим шрифтом: «тогда признак назначат по результатам наблюдения».',
      ),
    ]);
    if (c.id === 'fu_pick') {
      store.flag('flex.labeled');
      store.apply({ scales: { kpi: 6, trust: -6 } });
    } else if (c.id === 'fu_ask') {
      store.flag('flex.watched');
      store.add('suspicion', 10);
    } else store.flag('flex.blank');
    notebook.add({
      id: 'n_flex_card',
      text: 'системе нужен один признак. любой. «разное» она не принимает',
      cat: 'system',
      from: 'Марго',
    });
  },

  async flex_form(api) {
    api.service('Анкета оператора · автозаполнение');
    await api.wait(1000);
    for (const l of [
      'фамилия: заполнено',
      'табельный номер: заполнено',
      'рабочее место: заполнено',
      'манера: — — —',
    ]) {
      api.service(l);
      await api.wait(650);
    }
    await api.wait(1200);
    api.note('поле заполняется автоматически на основании поведения', 'weird');
    await api.wait(1400);
    api.service('манера: по Своду');
    await api.wait(700);
    api.service('манера: по-человечески');
    await api.wait(560);
    api.service('манера: на скорость');
    await api.wait(430);
    api.service('манера: тихо');
    await api.wait(320);
    api.service('манера: себе');
    await api.wait(260);
    api.service('манера: по Своду');
    await nothing(api, 2600);
    api.note('поле продолжает заполняться', 'weird');
    sfx.dread(6);
    duck(0.45, 1.3);
    glitch('strong');
    store.add('weird', 11);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'ff_watch',
        'Смотреть, пока не остановится.',
        'Оно не останавливается. Через четыре минуты вы замечаете, что порядок повторяется, и что в нём шесть пунктов, а подходов пять.',
      ),
      opt(
        'ff_close',
        'Закрыть анкету.',
        'Закрывается. В списке файлов появляется «анкета (копия)». В копии поле заполнено одним словом, и это слово вы прочитать не успеваете.',
      ),
      opt(
        'ff_write',
        'Вписать своё слово.',
        'Поле принимает текст. Вы пишете «по-разному». Система подчёркивает это красным и подставляет вариант исправления: «никак».',
      ),
    ]);
    if (c.id === 'ff_watch') store.flag('flex.sixth');
    if (c.id === 'ff_write') store.flag('flex.nohow');
    notebook.add({
      id: 'n_flex_form',
      text: 'в анкете шесть манер, а нас учили пяти. шестую я не разглядела',
      cat: 'fear',
      from: 'анкета',
    });
  },

  // ─────────────────────────────── «Себе»: за вами считают

  async self_mirror(api) {
    await api.say('anon', 'скинул скрин, гляньте');
    await api.wait(1300);
    api.service('вложение: screen_0347.png');
    await api.wait(1500);
    api.note('на скриншоте твой экран', 'weird');
    await api.wait(1400);
    api.note('снято сверху и чуть слева', 'weird');
    await nothing(api, 2900);
    fakeError('screen_0347.png\n\nразрешение: 1600×900\nкамера: отсутствует\nисточник: раб. место 11');
    sfx.dread(6);
    glitch('strong');
    store.add('weird', 11);
    store.add('suspicion', 8);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'sm_look',
        'Посмотреть наверх и влево.',
        'Там вентиляционная решётка и пятно от протечки. Ты смотришь восемь секунд. Пятно за это время не меняется, и это почему-то хуже всего.',
      ),
      opt(
        'sm_ask',
        'Спросить, откуда это у него.',
        'Он отвечает: «мне прислали». Кто — не говорит. Говорит: «тот, кто считает».',
      ),
      opt(
        'sm_delete',
        'Удалить вложение.',
        'Удалено. В папке «загрузки» теперь screen_0348.png. На нём ты удаляешь screen_0347.png.',
      ),
    ]);
    if (c.id === 'sm_ask') store.flag('counted.who');
    if (c.id === 'sm_delete') store.add('weird', 7);
    notebook.add({
      id: 'n_mirror',
      text: 'мне прислали мой экран, снятый сверху. камеры над столом нет. я проверила дважды',
      cat: 'fear',
      from: 'линия',
    });
  },

  async self_price(api) {
    await api.say('margo', 'Алёна, зайдите после смены.');
    await api.wait(1500);
    await api.say('margo', 'Нет, не пугайтесь. Вопрос денежный.');
    await api.wait(1700);
    const took = Math.max(900, Math.round(approach.tally.cash * 900));
    await api.say('margo', `${took.toLocaleString('ru-RU')}.`);
    await api.wait(1900);
    api.note('это ровно столько, сколько вы взяли', 'weird');
    await nothing(api, 3000);
    await api.say('margo', 'Я не спрашиваю, откуда я знаю сумму. Вы тоже не спрашивайте.');
    sfx.dread(5);
    store.add('suspicion', 12);
    store.add('weird', 7);
    syncWeirdClass();
    const c = await api.choose([
      opt(
        'sp_pay',
        'Вернуть всё.',
        'Перевод уходит. Через минуту приходит обратно с пометкой «отказ получателя». Марго больше не в сети.',
      ),
      opt(
        'sp_deny',
        'Сказать, что не понимаете, о чём речь.',
        'Она пишет: «хорошо». И через паузу: «тогда я округлю в большую сторону». Сумма в сообщении меняется на ваших глазах.',
      ),
      opt(
        'sp_more',
        'Спросить, сколько будет стоить молчание.',
        'Она отвечает одним словом: «ещё». Не сумма. Направление.',
      ),
    ]);
    if (c.id === 'sp_pay') {
      store.apply({ scales: { money: -took, suspicion: -8 } });
      store.flag('cash.returned');
    } else if (c.id === 'sp_more') {
      store.flag('cash.deal');
      store.apply({ scales: { money: 1200, suspicion: 14 } });
    } else store.add('suspicion', 6);
    notebook.add({
      id: 'n_price',
      text: 'марго назвала сумму до рубля. я её нигде не записывала',
      cat: 'system',
      from: 'Марго',
    });
  },
};
