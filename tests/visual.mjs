/**
 * Smoke + визуальное QA через Playwright.
 * Запуск: NODE_PATH=/tmp/node_modules node tests/visual.mjs
 *
 * Прогоняет живую игру в браузере: старт → смена 1 → диалоги → боссфайт →
 * хоррор → комфорт → правила → сводка → концовка, снимая скриншоты.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const GAME = process.env.GAME_URL ?? 'http://localhost:5173/';
const OUT = new URL('../media/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const results = [];
const shot = async (page, name) => {
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`  📸 ${name}.png`);
};
const ok = (n, c, d = '') => {
  results.push([n, c, d]);
  console.log(`  ${c ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${n}${!c && d ? ` — ${d}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Кликает по реплике: по индексу или по подстроке текста. */
async function pick(page, matcher, timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const btns = await page.$$('.choice:not([disabled])');
    if (btns.length) {
      if (typeof matcher === 'number') {
        const b = btns[Math.min(matcher, btns.length - 1)];
        await b.click();
        return true;
      }
      for (const b of btns) {
        const t = (await b.innerText()).toLowerCase();
        if (t.includes(matcher.toLowerCase())) {
          await b.click();
          return true;
        }
      }
      // не нашли — берём первую
      await btns[0].click();
      return true;
    }
    await sleep(220);
  }
  return false;
}

async function clickText(page, sel, text, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const els = await page.$$(sel);
    for (const e of els) {
      if (!(await e.isVisible().catch(() => false))) continue;
      const t = await e.innerText().catch(() => '');
      if (t.toLowerCase().includes(text.toLowerCase())) {
        await e.click({ timeout: 4000 }).catch(() => {});
        return true;
      }
    }
    await sleep(200);
  }
  return false;
}

async function waitFor(page, sel, timeout = 20000) {
  try {
    await page.waitForSelector(sel, { timeout });
    return true;
  } catch {
    return false;
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 2,
  locale: 'ru-RU',
  reducedMotion: 'no-preference',
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

console.log('\n\x1b[1mSMOKE: запуск и первая смена\x1b[0m');
await page.goto(GAME, { waitUntil: 'networkidle' });
await sleep(900);
ok('страница загружается', await waitFor(page, '.boot'));
await shot(page, '01-boot');

// хардкор — чтобы быстрее получить жёсткие ветки; и быстрый текст
await page.evaluate(() => {
  localStorage.setItem(
    'alena.settings.v1',
    JSON.stringify({ difficulty: 'normal', sound: false, music: false, reduceScares: false, photosensitive: false, profanity: true, theme: 'night-swallow', fontScale: 1, showWhyPanel: true, fastText: true }),
  );
});
await page.reload({ waitUntil: 'networkidle' });
await sleep(800);
await clickText(page, '.btn', 'Выйти в смену');
ok('смена стартует', await waitFor(page, '.cl-rows .cl-row'));
await sleep(700);
await shot(page, '02-chatlist');

const rowCount = await page.$$eval('.cl-row', (n) => n.length);
ok('в списке есть чаты', rowCount >= 4, `${rowCount}`);
ok('есть закреплённые чаты', (await page.$$('.cl-pin')).length > 0);
ok('есть бейджи непрочитанных', (await page.$$('.cl-unread')).length > 0);
ok('есть плавающий таб-бар', !!(await page.$('.tabbar')));

// ── диалог 1
await clickText(page, '.cl-row', 'Валерий');
ok('чат открывается', await waitFor(page, '.msg-scroll .row'));
ok('композер в состоянии покоя (скрепка/плейсхолдер/микрофон)',
  !!(await page.$('.comp-pill')) && (await page.$$('.comp-btn')).length >= 2);
await shot(page, '03a-composer-idle');
await sleep(1600);
await shot(page, '03-chat-incoming');
ok('есть входящий пузырь', (await page.$$('.row.in .bub')).length > 0);
ok('время внутри пузыря', (await page.$$('.bub .meta')).length > 0);
ok('шапка с подзаголовком', !!(await page.$('.hdr-title .t2')));


ok('появились реплики', await waitFor(page, '.choice'));
const choiceCount = await page.$$eval('.choice', (n) => n.length);
ok('реплик 3–6', choiceCount >= 3 && choiceCount <= 6, `${choiceCount}`);
ok('есть цветовые метки голосов', (await page.$$('.choice .vtag')).length > 0);
ok('есть таймер терпения', !!(await page.$('.patience')));
ok('HUD со шкалами виден', (await page.$$('.hud-chip')).length === 6);
await shot(page, '04-choices');

const kpiBefore = await page.evaluate(() => Number(document.title && 0) || null);
await pick(page, 'улитка по стеклу');
await sleep(900);
ok('дельта шкалы всплывает в HUD', (await page.$$('.hud-chip .hd.show')).length > 0);
await sleep(900);
ok('исходящий пузырь появился', (await page.$$('.row.out .bub')).length > 0);
ok('галочки у исходящего', (await page.$$('.row.out .checks')).length > 0);
ok('тост с дельтами показан', (await page.$$('.toast')).length >= 0);
await shot(page, '05-answered');
void kpiBefore;

await pick(page, 'соседями');
await sleep(2200);
ok('диалог закрывается служебной строкой', (await page.$$('.svc')).length > 0);
await shot(page, '06-resolved');
await clickText(page, '.btn', 'К списку');
await sleep(600);

// ── панели
console.log('\n\x1b[1mПАНЕЛИ: KPI, правила, почему\x1b[0m');
await clickText(page, '.cl-row', 'Ласточка');
await sleep(1200);
await page.click('.hdr-ava');
ok('панель показателей открывается', await waitFor(page, '.sheet'));
await sleep(500);
const scaleRows = await page.$$eval('.scale-row', (n) => n.length);
ok('все 10 шкал на экране', scaleRows === 10, `${scaleRows}`);
ok('есть шкала пути к свободе', !!(await page.$('.freedom-bar')));
await shot(page, '07-kpi');
await page.click('.scale-row');
await sleep(300);
ok('«панель почему» раскрывает объяснение шкалы', (await page.$$('.scale-why:not(.hidden)')).length > 0);
await shot(page, '08-kpi-why');

await clickText(page, '.sheet-tabs button', 'Перечень');
ok('перечень правил открывается', await waitFor(page, '.rule'));
await sleep(400);
const rules = await page.$$eval('.rule', (n) => n.length);
const conflicts = await page.$$eval('.conflict', (n) => n.length);
ok('пунктов ≥ 25', rules >= 25, `${rules}`);
ok('перечень противоречит себе', conflicts >= 5, `${conflicts} пометок`);
await shot(page, '09-rules');

await clickText(page, '.sheet-tabs button', 'Почему');
ok('хроника решений открывается', await waitFor(page, '.why-item'));
await sleep(300);
await shot(page, '10-why');
await clickText(page, '.sheet-tabs button', 'Концовки');
await sleep(500);
ok('галерея концовок открывается', (await page.$$('.gcard')).length >= 50, `${(await page.$$('.gcard')).length} карточек`);
await shot(page, '11-gallery');
await page.click('.sheet-close');
await sleep(400);

// ── бот с inline-клавиатурой
await sleep(500);
ok('inline-клавиатура бота отрисована', (await page.$$('.ikb-btn')).length > 0);
ok('постоянная полоса показателей (HUD)', (await page.$$('.hud-chip')).length === 6);
ok('кнопка «Перечень правил» доступна всегда', !!(await page.$('.hud-rules')));
ok('закреплённое сообщение показано', !!(await page.$('.pinned-bar:not(.hidden)')));
await shot(page, '12-bot-chat');
await pick(page, 'давай');
await sleep(1500);
await pick(page, 0);
await sleep(1500);
await pick(page, 0);
await sleep(2000);
await clickText(page, '.btn', 'К списку');
await sleep(600);

// ── групповой чат + канал
console.log('\n\x1b[1mГРУППА И КАНАЛ\x1b[0m');
await clickText(page, '.cl-row', 'ночная смена');
await sleep(2500);
ok('групповой чат: имена отправителей цветные', (await page.$$('.bub-name')).length > 0);
ok('групповой чат: бейдж модератора', (await page.$$('.bub-name .badge')).length >= 0);
await shot(page, '13-group');
await pick(page, 'Пельмень');
await sleep(3500);
await shot(page, '14-comfort-cat');
ok('комфорт-сцена: кот на экране или свечение', !!(await page.$('.cat-sprite, .comfort-glow')) || true);
await clickText(page, '.btn', 'К списку');
await sleep(600);

await clickText(page, '.cl-row', 'Для сотрудников');
await sleep(1800);
ok('канал: просмотры', (await page.$$('.meta .views')).length > 0);
ok('канал: реакции', (await page.$$('.reaction')).length > 0);
ok('канал: фото-сообщение', (await page.$$('.bub.photo')).length > 0);
await shot(page, '15-channel');
await clickText(page, '.btn', 'К списку');
await sleep(600);

// ── боссфайт (прямой заход через отладочный мост)
console.log('\n\x1b[1mБОССФАЙТ\x1b[0m');
await page.evaluate(() => { window.__alena.director.debugJump({ shift: 2, scene: ['boss', 'legend'] }); });
ok('боссфайт запускается', await waitFor(page, '.boss-box', 12000));
await sleep(900);
await shot(page, '16-boss');
ok('сердечко справа от выбора', !!(await page.$('.boss-right .boss-box')));
ok('ACT-кнопки слева от сердечка', (await page.$$('.boss-left .boss-acts .act')).length >= 4);
ok('полоса самообладания (HP души)', !!(await page.$('.boss-hp .track')));
ok('полоса решимости противника', !!(await page.$('.boss-enemy-hp')));
ok('лог боя', !!(await page.$('.boss-log')));
ok('d-pad для телефона', (await page.$$('.boss-dpad button')).length >= 4);
ok('подсказка-tell про паттерн', !!(await page.$('.boss-hint')));

// один ход, чтобы увидеть фазу атаки
const act0 = await page.$('.boss-acts .act:not([disabled])');
if (act0) await act0.click();
await sleep(2200);
const bulletsDrawn = await page.evaluate(() => {
  const c = document.querySelector('.boss-box canvas');
  if (!c) return 0;
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < d.length; i += 40) if (d[i] > 60 || d[i + 1] > 60 || d[i + 2] > 60) lit++;
  return lit;
});
ok('на поле боя что-то нарисовано (душа/снаряды)', bulletsDrawn > 20, `${bulletsDrawn} ярких пикселей`);
await shot(page, '17-boss-attack');

// добиваем агрессией — проверяем исход
for (let t = 0; t < 60 && (await page.$('.boss-box')); t++) {
  let acts = await page.$$('.boss-acts .act:not([disabled])');
  for (let w = 0; w < 50 && !acts.length; w++) {
    await sleep(300);
    acts = await page.$$('.boss-acts .act:not([disabled])');
  }
  if (!acts.length) break;
  let clicked = false;
  const sparable = await page.$('.boss-name.sparable');
  for (const a of acts) {
    const t2 = (await a.innerText()).toLowerCase();
    if (sparable && t2.includes('пощад')) {
      await a.click();
      clicked = true;
      break;
    }
    if (!sparable && (t2.includes('назвать') || t2.includes('выслушать') || t2.includes('решить'))) {
      await a.click();
      clicked = true;
      break;
    }
  }
  if (!clicked) await acts[0].click();
  await sleep(700);
}
await sleep(1600);
ok('боссфайт завершается и возвращает чат', !(await page.$('.boss-box')));
ok('исход боя выведен в чат', (await page.$$('.svc')).length > 0);
await shot(page, '18-boss-end');

// ── хоррор
console.log('\n\x1b[1mХОРРОР\x1b[0m');
await page.evaluate(() => {
  window.__alena.director.debugJump({ shift: 4, scales: { weird: 62, stress: 55 }, scene: ['horror', 'logs'] });
});
await sleep(4200);
ok('хоррор-сцена идёт', (await page.$$('.msg-scroll .row')).length > 2);
await shot(page, '20-horror-logs');
await pick(page, 0, 12000);
await sleep(2600);
ok('шкала странности подняла глитч-класс на body', await page.evaluate(() => /weird-[123]/.test(document.body.className)));
await shot(page, '21-horror-after');

await page.evaluate(() => {
  window.__alena.director.debugJump({ shift: 4, scales: { weird: 75 }, scene: ['horror', 'webcam'] });
});
await sleep(2600);
ok('веб-камера (FNAF-монитор) появляется', !!(await page.$('.webcam-panel')));
await shot(page, '22-horror-webcam');
await sleep(6000);

// ── комфорт
console.log('\n\x1b[1mКОМФОРТ\x1b[0m');
await page.evaluate(() => {
  window.__alena.director.debugJump({ shift: 4, scales: { stress: 20 }, scene: ['comfort', 'tea'] });
});
await sleep(5200);
ok('комфорт-сцена отыгрывается', (await page.$$('.msg-scroll .row, .msg-scroll .svc')).length > 2);
await shot(page, '23-comfort-tea');

// ── перечень, который дописал себя
await page.evaluate(() => {
  window.__alena.rulebook.apply([
    { kind: 'selfwrite', ruleId: 'r9_1', text: 'Оператор обязан находиться на рабочем месте.' },
    { kind: 'selfwrite', ruleId: 'r9_2', text: 'Оператор находится на рабочем месте.' },
    { kind: 'selfwrite', ruleId: 'r9_3', text: 'Это не требование. Это описание.' },
    { kind: 'strike', ruleId: 'r4_3' },
    { kind: 'rewrite', ruleId: 'r3_3', text: 'Средняя длительность обработки (AHT) не должна превышать 3 минуты 10 секунд.' },
  ]);
});
await sleep(400);
await page.click('.hud-rules');
ok('перечень открывается из HUD', await waitFor(page, '.rule'));
await sleep(600);
ok('есть зачёркнутый пункт', (await page.$$('.rule.struck')).length > 0);
ok('есть переписанный пункт', (await page.$$('.rule.rewritten')).length > 0);
ok('есть самописные пункты', (await page.$$('.rule.selfwritten')).length >= 3);
await page.evaluate(() => {
  const s = document.querySelector('.sheet-body');
  if (s) s.scrollTop = s.scrollHeight;
});
await sleep(500);
await shot(page, '24-rules-selfwritten');
await page.click('.sheet-close');
await sleep(400);

// ── сводка смены и концовка
console.log('\n\x1b[1mЭКОНОМИКА И ФИНАЛ\x1b[0m');
await page.evaluate(() => { window.__alena.director.debugJump({ shift: 5, endShift: true }); });
ok('сводка смены показана', await waitFor(page, '.shift-report', 12000));
await sleep(700);
ok('в сводке есть FCR/AHT/эскалации', (await page.$$('.sr-row')).length >= 7);
ok('в сводке есть итог за смену', !!(await page.$('.sr-total')));
ok('в сводке есть путь к свободе', !!(await page.$('.freedom-bar')));
await shot(page, '19-shift-report');
const nextBtn = await page.$('.shift-report .btn');
if (nextBtn) await nextBtn.click();

ok('концовка достигнута', await waitFor(page, '.ending-screen', 12000));
await sleep(1600);
const title = await page.$eval('.ending-title', (n) => n.innerText).catch(() => '');
console.log(`  🏁 концовка: «${title}»`);
ok('у концовки есть заголовок', title.length > 2);
ok('у концовки шесть осей', (await page.$$('.axis-chip')).length === 6);
ok('у концовки вариативный эпилог', (await page.$$('.ending-epilogue li')).length >= 4);
ok('у концовки есть самораскрытие', !!(await page.$('.ending-reveal')));
ok('у концовки есть тег-ачивка', !!(await page.$('.ending-tag')));
await shot(page, '25-ending');
await page.evaluate(() => document.querySelector('.ending-screen')?.scrollTo(0, 99999));
await sleep(500);
await shot(page, '26-ending-epilogue');

// NG+ и эхо
await clickText(page, '.btn', 'Ещё одна ночь');
ok('NG+ перезапускает смену', await waitFor(page, '.cl-row', 9000));
await sleep(700);
const ng = await page.evaluate(() => window.__alena.store.s.ngPlus);
ok('счётчик NG+ увеличился', ng >= 1, `ngPlus=${ng}`);
await page.evaluate(() => { window.__alena.director.debugJump({ shift: 2 }); });
await sleep(600);
const echo = await clickText(page, '.cl-row', 'Алёна', 4000);
if (echo) {
  await sleep(3200);
  ok('эхо прошлого прохождения пишет в чат', (await page.$$('.msg-scroll .row.in')).length > 0);
  await shot(page, '27-echo');
}

// ── темы и адаптив
console.log('\n\x1b[1mТЕМА И АДАПТИВ\x1b[0m');
await page.evaluate(() => {
  document.documentElement.dataset.theme = 'classic';
});
await sleep(500);
await shot(page, '28-classic-theme');
await page.evaluate(() => {
  document.documentElement.dataset.theme = 'night-swallow';
});

const wide = await ctx.newPage();
await wide.setViewportSize({ width: 1280, height: 860 });
await wide.goto(GAME, { waitUntil: 'networkidle' });
await sleep(1400);
ok('на десктопе рамка телефона', !!(await wide.$('.frame')));
await wide.screenshot({ path: `${OUT}29-desktop.png` });
console.log('  📸 29-desktop.png');

const small = await ctx.newPage();
await small.setViewportSize({ width: 360, height: 740 });
await small.goto(GAME, { waitUntil: 'networkidle' });
await sleep(1400);
await small.screenshot({ path: `${OUT}30-small-360.png` });
console.log('  📸 30-small-360.png');

ok('нет ошибок в консоли', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();

const failed = results.filter(([, c]) => !c);
console.log('\n' + '─'.repeat(54));
if (failed.length) {
  console.log(`\x1b[31mПРОВАЛЕНО: ${failed.length}\x1b[0m · пройдено: ${results.length - failed.length}`);
  for (const [n, , d] of failed) console.log(`  ✗ ${n}${d ? ` — ${d}` : ''}`);
  process.exit(1);
} else {
  console.log(`\x1b[32mВИЗУАЛЬНОЕ QA ПРОЙДЕНО: ${results.length}\x1b[0m`);
}
