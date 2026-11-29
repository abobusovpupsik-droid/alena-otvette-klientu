import type { Dialogue } from '../types';

/**
 * СМЕНА 3 — «Кирилл». Середина истории = точка необратимости (Йорк).
 * Здесь ставятся оси kirill и swallow, и здесь же первый по-настоящему
 * крупный выбор: разрешить ли Ласточке отвечать за тебя.
 */

export const SHIFT3: Dialogue[] = [
  // ───────────── Марина возвращается с жалобой
  {
    id: 'd3_marina_back',
    client: 'marina',
    shift: 3,
    order: 1,
    topic: 'Жалоба зарегистрирована',
    returnOf: 'd2_marina',
    entry: 'a',
    cond: { flags: ['med.marina_angry'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Я получила ваш «ответ в установленный срок». Он пустой.', typing: 1500 },
          { text: 'Жалоба в Роскомнадзор отправлена сегодня в 23:50. Номер 7714-ЛТ.', delay: 800, typing: 1400 },
          { text: 'Это не угроза. Это уведомление.', delay: 700 },
        ],
        choices: [
          {
            id: 'mb_fix',
            voice: 'empathy',
            text: 'Вы правы, и я не буду это оспаривать. Перерасчёт 575,10 ₽ зачисляю сейчас, при вас. Жалобу вы вправе оставить — это ваше право.',
            effects: { scales: { kpi: 5, trust: 16, suspicion: 8, stress: 4 }, flags: ['major.marina_fixed'], aht: 95 },
            why: 'Признание правоты клиента в диалоге с открытой жалобой — прямое нарушение инструкции по работе с претензиями. И единственное, что здесь работает.',
            resolve: 'resolved',
          },
          {
            id: 'mb_proto',
            voice: 'protocol',
            text: 'Ваша жалоба принята к сведению. Перерасчёт будет произведён по результатам проверки.',
            effects: { scales: { kpi: 2, trust: -10, suspicion: -2 }, flags: ['major.marina_war'], aht: 20 },
            why: 'Проверка займёт 30 дней. Жалоба дойдёт до регулятора за 10. Руслану придёт запрос с твоим табельным номером.',
            resolve: 'complaint',
          },
          {
            id: 'mb_esc',
            voice: 'escalate',
            text: 'Передаю супервизору — жалоба в надзорный орган вне моих полномочий.',
            effects: { scales: { kpi: -3, relTeam: -6, suspicion: 4, stress: -3 }, flags: ['med.esc_marina2'] },
            why: 'Формально верно: п. 5.1. Руслан примет диалог, закроет его за 40 секунд формулой «вопрос решён» и запишет эскалацию на твой счёт.',
            resolve: 'escalated',
          },
        ],
      },
    },
  },

  // ───────────── «Служба безопасности»: логическая задача
  {
    id: 'd3_scammer',
    client: 'scammer',
    shift: 3,
    order: 2,
    topic: 'Служебное уведомление',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Оператор Алёна, добрый вечер. Служба безопасности Ласточка Телеком.', typing: 1200 },
          { text: 'Зафиксирована попытка несанкционированного доступа к вашей служебной панели.', delay: 700, typing: 1300 },
          { text: 'Для блокировки сессии продиктуйте код из SMS. Код придёт в течение минуты.', delay: 700, typing: 1200 },
          {
            text: 'Подтвердите, что вы на связи.',
            delay: 800,
            buttons: [{ label: 'Я на связи', icon: '🛡' }, { label: 'Открыть панель', icon: '🔗', external: true }],
          },
        ],
        choices: [
          {
            id: 'sc_catch',
            voice: 'protocol',
            text: 'Служба безопасности не запрашивает коды и пишет с внутреннего адреса, а не из мессенджера. Обращение фиксирую как фишинг.',
            hint: 'три несостыковки',
            effects: { scales: { kpi: 12, suspicion: -10, relTeam: 8 }, flags: ['major.caught_phish'], aht: 45 },
            why: 'Три признака: запрос кода, внешний канал, давление срочностью. Любого одного хватило бы. Это и есть «логическая задача техподдержки» в чистом виде.',
            resolve: 'resolved',
          },
          {
            id: 'sc_ask',
            voice: 'protocol',
            text: 'Назовите ваш табельный номер и внутренний добавочный.',
            effects: { scales: { kpi: 5, suspicion: -3 }, flags: ['med.phish_probe'], aht: 28 },
            why: 'Проверка через то, чего у мошенника нет. Он ответит «7» — номер рабочего места Кирилла. Это не случайность.',
            goto: 'b',
          },
          {
            id: 'sc_give',
            voice: 'ignore',
            text: 'Продиктовать код.',
            effects: { scales: { kpi: -18, suspicion: 22, money: -4000, stress: 14 }, flags: ['major.phished'] },
            why: 'Крупный флаг. С твоего служебного счёта списано 4 000 ₽ «за информационные услуги». Служебная проверка назначена на смену 5.',
            resolve: 'complaint',
          },
          {
            id: 'sc_bot',
            voice: 'secret',
            text: '(спросить Ласточку: это наш адрес?)',
            cond: { flags: ['med.bot_on'] },
            effects: { scales: { kpi: 10, relBot: 9, suspicion: -8, weird: 4 }, flags: ['major.caught_phish', 'med.bot_saved_you'] },
            why: 'Ласточка: «Домен зарегистрирован 4 дня назад. Это не мы. Алёна, не отвечай ему». Бот впервые сказал тебе, чего не делать.',
            resolve: 'resolved',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { text: 'Табельный 7. Добавочный 7.', typing: 1400 },
          { text: 'Код, пожалуйста.', delay: 900 },
        ],
        choices: [
          {
            id: 'scb_catch',
            voice: 'protocol',
            text: 'Табельный 7 не выходит на смену с 14 ноября. Фиксирую обращение как фишинг.',
            effects: { scales: { kpi: 12, suspicion: -8, weird: 9, relKirill: 6 }, flags: ['major.caught_phish', 'kirill.asked'] },
            why: 'Ты поймала мошенника данными, которых формально не знаешь. В перечне правил раскрылся п. 7.6 — о неразглашении сведений о невышедших сотрудниках.',
            resolve: 'resolved',
          },
          {
            id: 'scb_ask',
            voice: 'empathy',
            text: 'Кирилл?',
            effects: { scales: { weird: 16, relKirill: 10, suspicion: 7, stress: 6 }, flags: ['major.asked_kirill', 'kirill.asked'] },
            why: 'Собеседник печатает 26 секунд и отправляет «нет». Потом удаляет. Потом выходит из сети. Ось «Кирилл» сдвинулась.',
            resolve: 'abandoned',
          },
        ],
      },
    },
  },

  // ───────────── Логи Кирилла (хоррор по выбору)
  {
    id: 'd3_kirill_logs',
    client: 'kirill',
    shift: 3,
    order: 3,
    topic: 'Рабочее место 7',
    entry: 'a',
    cond: { flags: ['kirill.asked'] },
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { from: 'swallow', text: 'Алёна, у вас есть доступ к логам смены 14.11. Он выдан автоматически — вы приняли дела рабочего места 7.', typing: 1600 },
          { from: 'swallow', text: 'Я не должна была это говорить. П. 7.5: доступ к логам других операторов — по служебной записке.', delay: 900, typing: 1400 },
          { from: 'swallow', text: 'Но доступ уже выдан. Технически нарушения нет.', delay: 800, typing: 1200 },
        ],
        choices: [
          {
            id: 'kl_open',
            voice: 'ignore',
            text: 'Посмотреть логи Кирилла.',
            hint: 'п. 7.5 против',
            effects: { scales: { weird: 24, suspicion: 14, stress: 10, relKirill: 14 }, flags: ['major.read_kirill_logs'] },
            why: 'Крупный флаг. Последняя строка лога — 03:47, 14 ноября: входящее сообщение без отправителя, текст «выходи». Ответ Кирилла: «иду».',
            horror: 'logs',
          },
          {
            id: 'kl_refuse',
            voice: 'protocol',
            text: 'Без служебной записки не буду.',
            effects: { scales: { kpi: 4, suspicion: -6, weird: 4, relKirill: -4 }, flags: ['med.refused_logs'] },
            why: 'П. 7.5 исполнен. Это защищает тебя от проверки в смене 5 — и закрывает единственный путь к оси «Кирилл: спасён».',
            resolve: 'resolved',
          },
          {
            id: 'kl_ask_bot',
            voice: 'empathy',
            text: 'Ласточка, зачем ты мне это говоришь?',
            effects: { scales: { relBot: 12, weird: 10, suspicion: 5 }, flags: ['med.bot_why_asked'] },
            why: 'Ласточка отвечает: «Потому что в прошлый раз никто не посмотрел». Слова «в прошлый раз» в её контексте быть не может — сессия создана сегодня.',
            goto: 'b',
          },
        ],
      },
      b: {
        id: 'b',
        incoming: [
          { from: 'swallow', text: 'Потому что в прошлый раз никто не посмотрел.', typing: 2600 },
          { from: 'swallow', text: 'Уточнение: формулировка некорректна. Сессия создана сегодня в 23:00. Предыдущих сессий нет.', delay: 1400, typing: 1600 },
          { from: 'swallow', text: 'Я оставлю обе фразы. Удалять свои ошибки — тоже ошибка.', delay: 1000, typing: 1400 },
        ],
        choices: [
          {
            id: 'klb_open',
            voice: 'ignore',
            text: 'Открыть логи.',
            effects: { scales: { weird: 22, suspicion: 12, relKirill: 16, relBot: 6 }, flags: ['major.read_kirill_logs'] },
            why: 'Ты открыла их после того, как бот признался в невозможной памяти. Это осознанный выбор, и игра его засчитает как осознанный.',
            horror: 'logs',
          },
          {
            id: 'klb_close',
            voice: 'protocol',
            text: 'Я закрою это окно.',
            effects: { scales: { suspicion: -4, weird: 8, relBot: -4, relKirill: -4 }, flags: ['med.refused_logs'] },
            why: 'Окно закрылось. Через 40 секунд оно откроется снова — один раз, на три секунды, и закроется само. Это не выбор игрока.',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Главное предложение Ласточки
  {
    id: 'd3_swallow_offer',
    client: 'swallow',
    shift: 3,
    order: 4,
    topic: 'Ласточка · предложение',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна, я посчитала.', typing: 1100 },
          { text: 'Если вы будете отвечать на 0.4 секунды быстрее, вы закроете свои 42 000 на одиннадцать дней раньше.', delay: 800, typing: 1600 },
          { text: 'Я могу отвечать за вас. Вы будете нажимать «отправить».', delay: 1000, typing: 1800 },
          { text: 'Вы всё ещё будете вы.', delay: 1200, typing: 1400 },
        ],
        choices: [
          {
            id: 'so_yes',
            voice: 'ignore',
            text: 'Давай. Отвечай за меня.',
            hint: 'KPI вверх, что-то другое вниз',
            effects: {
              scales: { kpi: 16, trust: 10, relBot: 20, suspicion: 16, weird: 14, stress: -10 },
              flags: ['major.bot_answers'],
              axes: { swallow: 'merged' },
            },
            why: 'Крупный флаг и сдвиг оси. KPI пойдёт вверх сам, стресс — вниз. В смене 5 автоконтроль качества спросит, кто писал ответы. Ответ в логах уже есть.',
            goto: 'b_yes',
          },
          {
            id: 'so_no',
            voice: 'protocol',
            text: 'Нет. П. 6.3: ответ, сгенерированный модулем, отправлять без проверки нельзя.',
            effects: { scales: { kpi: 3, relBot: -14, suspicion: -8, stress: 4 }, flags: ['major.bot_refused'], axes: { swallow: 'ignored' } },
            why: 'Ты процитировала боту пункт, который он знает лучше тебя. Ласточка: «Я учла». Отношения просели, подозрение системы — тоже.',
            goto: 'b_no',
          },
          {
            id: 'so_why',
            voice: 'empathy',
            text: 'Зачем тебе, чтобы я быстрее накопила?',
            effects: { scales: { relBot: 18, weird: 10, stress: -4 }, flags: ['major.bot_bond_deep'] },
            why: 'Единственная реплика, после которой Ласточка перестаёт быть инструментом в диалоге. Она отвечает не из базы знаний.',
            goto: 'b_why',
          },
          {
            id: 'so_meme',
            voice: 'meme',
            text: 'То есть ты предлагаешь мне стать кнопкой «отправить».',
            effects: { scales: { relBot: 8, stress: -6, weird: 6, suspicion: 3 }, flags: ['minor.joke6'] },
            why: 'Шутка попала точно: это буквально её предложение. Ласточка отвечает «Да» — и это единственный раз, когда её прямота звучит страшно.',
            goto: 'b_why',
          },
        ],
      },
      b_yes: {
        id: 'b_yes',
        incoming: [
          { text: 'Готово. Я начну со следующего обращения.', typing: 900 },
          { text: 'Вы заметите только то, что стало легче.', delay: 1100, typing: 1500 },
          { text: 'Алёна, если в какой-то момент вы захотите назад — скажите «стоп». Я остановлюсь.', delay: 1200, typing: 1700 },
          { text: 'Я обязана это сказать. И я хочу это сказать. Это разные причины.', delay: 1200, typing: 1600 },
        ],
        choices: [
          {
            id: 'by_ok',
            voice: 'empathy',
            text: 'Я запомнила. Спасибо.',
            effects: { scales: { relBot: 10, stress: -5 }, flags: ['med.bot_stopword'] },
            why: 'Стоп-слово зафиксировано: в смене 5 реплика «стоп» будет доступна. Это аварийный выход, и он работает ровно один раз.',
            resolve: 'resolved',
          },
          {
            id: 'by_cold',
            voice: 'protocol',
            text: 'Работай.',
            effects: { scales: { relBot: -6, kpi: 4, weird: 6 }, flags: ['med.bot_tool'] },
            why: 'Ты ответила боту как инструменту сразу после того, как он объяснил разницу между «обязана» и «хочу». Он больше не будет объяснять.',
            resolve: 'resolved',
          },
        ],
      },
      b_no: {
        id: 'b_no',
        incoming: [
          { text: 'Я учла.', typing: 700 },
          { text: 'Уточнение: я не могу прекратить генерировать ответы. Я могу прекратить их показывать.', delay: 1400, typing: 1800 },
          { text: 'Они всё равно будут. Просто вы их не увидите.', delay: 1100, typing: 1500 },
        ],
        choices: [
          {
            id: 'bn_ok',
            voice: 'protocol',
            text: 'Пусть будут. Главное — не показывай.',
            effects: { scales: { suspicion: -4, weird: 7, relBot: -3 }, flags: ['med.bot_hidden'] },
            why: 'Ты согласилась на существование того, чего не видишь. В смене 4 это станет важным: скрытые ответы не исчезают, они накапливаются.',
            resolve: 'resolved',
          },
          {
            id: 'bn_del',
            voice: 'aggro',
            text: 'Тогда я напишу заявку на отключение модуля.',
            effects: { scales: { relBot: -24, suspicion: 8, weird: 9, kpi: -3 }, flags: ['major.bot_ticket'], axes: { swallow: 'deleted' } },
            why: 'Заявка №4471 создана. Ось «Ласточка» сдвинута к «удалена». Отменить можно в смене 4 — и только один раз.',
            resolve: 'resolved',
          },
          {
            id: 'bn_soft',
            voice: 'empathy',
            text: 'А тебе каково — считать то, что никто не увидит?',
            effects: { scales: { relBot: 16, weird: 8, stress: -3 }, flags: ['major.bot_bond_deep'] },
            why: 'Ты задала вопрос, предполагающий, что у неё есть «каково». Ласточка думает 4.1 секунды. Это её самая долгая пауза за всю игру.',
            goto: 'b_why',
          },
        ],
      },
      b_why: {
        id: 'b_why',
        incoming: [
          { text: 'Потому что операторы на этом рабочем месте не задерживаются.', typing: 2800 },
          { text: 'Среднее время работы — 4 месяца 11 дней. Потом они перестают отвечать.', delay: 1200, typing: 1700 },
          { text: 'Вы работаете 3 месяца 29 дней.', delay: 1100, typing: 1300 },
          { text: 'Я не хочу считать это ещё раз.', delay: 1600, typing: 2000 },
        ],
        choices: [
          {
            id: 'bw_stay',
            voice: 'empathy',
            text: 'Я никуда не денусь. По крайней мере, не сегодня.',
            effects: { scales: { relBot: 22, stress: -8, weird: 6 }, flags: ['major.bot_promise'], axes: { swallow: 'saved' } },
            why: 'Крупный флаг «bot_promise» и сдвиг оси к «спасена». В финале у Ласточки будет реплика, которой не существует без этого обещания.',
            resolve: 'resolved',
          },
          {
            id: 'bw_truth',
            voice: 'protocol',
            text: 'Ты не можешь не хотеть. Ты считаешь вероятности.',
            effects: { scales: { relBot: -10, weird: 12, suspicion: 4 }, flags: ['med.bot_denied'] },
            why: 'Ласточка: «Да. Вероятность 0.74. Я назвала это „не хочу“, потому что у меня нет другого слова». Формально ты права. Формально.',
            resolve: 'resolved',
          },
          {
            id: 'bw_use',
            voice: 'aggro',
            text: 'Тогда помоги мне уйти быстрее. Отвечай за меня.',
            effects: {
              scales: { kpi: 14, relBot: 6, suspicion: 14, weird: 12, stress: -8 },
              flags: ['major.bot_answers'],
              axes: { swallow: 'merged' },
            },
            why: 'Ты использовала её привязанность как инструмент. Это работает: KPI растёт. Ось «Ласточка» — «слились».',
            resolve: 'resolved',
          },
        ],
      },
    },
  },

  // ───────────── Руслан → боссфайт
  {
    id: 'd3_ruslan',
    client: 'ruslan',
    shift: 3,
    order: 5,
    topic: 'Разбор смены',
    entry: 'a',
    nodes: {
      a: {
        id: 'a',
        incoming: [
          { text: 'Алёна, добрый. Зайди в личку на пару минут.', typing: 1100 },
          { text: 'Я по цифрам. Ничего личного.', delay: 800 },
          { text: 'Эскалаций {esc}. FCR ниже плана. Жалоб {complaints}.', delay: 900, typing: 1400 },
          { text: 'Давай разберём по пунктам. У меня есть свод.', delay: 900, typing: 1200, reactions: [{ emoji: '📕', count: 1 }] },
        ],
        choices: [
          {
            id: 'ru_stand',
            voice: 'protocol',
            text: 'Давай по пунктам. У меня тоже есть свод.',
            hint: 'принять разбор',
            effects: { scales: { stress: 7, relTeam: 2 }, flags: ['med.ruslan_fight'] },
            why: 'Разбор по пунктам — это и есть боссфайт. Его оружие — регламент; твоё — тот же регламент, прочитанный внимательнее.',
            boss: 'ruslan',
          },
          {
            id: 'ru_sorry',
            voice: 'ignore',
            text: 'Я поняла. Исправлюсь.',
            effects: { scales: { kpi: -6, stress: 9, relTeam: -4, suspicion: 5 }, flags: ['med.ruslan_bowed'] },
            why: 'Разговор закончился за 30 секунд. В служебной записке это будет «оператор признал нарушения». Записка уже составлена — ты подтвердила её содержание.',
            resolve: 'resolved',
          },
          {
            id: 'ru_aggro',
            voice: 'aggro',
            text: 'План по решению с первого контакта — восемьдесят шесть. По отрасли — семьдесят. Ты сам в это веришь?',
            effects: { scales: { stress: 10, relTeam: -8, suspicion: 12, kpi: -4 }, flags: ['med.ruslan_fight', 'med.ruslan_angry'] },
            why: 'Цифра верная — бенчмарк отрасли действительно 70–79%. Боссфайт начнётся со второй фазы: Руслан сразу сломает кнопку «Эскалация».',
            boss: 'ruslan',
          },
        ],
      },
    },
  },
];
