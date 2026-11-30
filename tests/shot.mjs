/** Быстрые скриншоты рабочего места для визуальной проверки. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const GAME = process.env.GAME_URL ?? 'http://localhost:5173/';
const OUT = new URL('../media/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: 'ru-RU' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

async function shot(n) {
  await page.screenshot({ path: `${OUT}${n}.png` });
  console.log('📸', n);
}
async function clickText(sel, text, t = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < t) {
    for (const e of await page.$$(sel)) {
      if (!(await e.isVisible().catch(() => false))) continue;
      const s = (await e.innerText().catch(() => '')).toLowerCase();
      if (s.includes(text.toLowerCase())) {
        await e.click({ timeout: 3000 }).catch(() => {});
        return true;
      }
    }
    await sleep(180);
  }
  return false;
}

await page.goto(GAME, { waitUntil: 'networkidle' });
await sleep(900);
await shot('r01-boot');

await page.evaluate(() =>
  localStorage.setItem(
    'alena.settings.v1',
    JSON.stringify({ difficulty: 'normal', sound: false, music: false, reduceScares: false, photosensitive: false, profanity: true, fontScale: 1, fastText: true, crt: true }),
  ),
);
await page.reload({ waitUntil: 'networkidle' });
await sleep(700);
await clickText('.bigbtn', 'Выйти в смену');
// смена теперь начинается с настройки приёмника
await page.waitForSelector('.habit-card', { timeout: 15000 }).catch(() => {});
await sleep(500);
await shot('r02a-station');
await clickText('.habit-card', 'Волна-2');
await page.waitForSelector('.qitem', { timeout: 15000 });
await sleep(1600);
await shot('r02-desk');

// открываем первое обращение — теперь здесь пульт оператора
const q = await page.$$('.qitem');
if (q.length) await q[0].click();
await page.waitForSelector('.cons-tool', { timeout: 20000 }).catch(() => {});
await sleep(1400);
await shot('r03-dialog');

// пользуемся проверками: линия и устройство
for (const name of ['ЛИНИЯ', 'СЧЁТ']) {
  const btns = await page.$$('.cons-tool');
  for (const bt of btns) {
    const t = await bt.innerText().catch(() => '');
    if (t.includes(name)) { await bt.click().catch(() => {}); break; }
  }
  await sleep(1200);
}
await shot('r03b-probes');

// открываем список решений
await clickText('.cons-answer', 'Ответить', 6000);
await sleep(900);
await shot('r03c-fixes');

// свод правил: таблица кодов
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('.cx-nav button')];
  const b = btns.find((x) => x.textContent.trim().startsWith('III'));
  b?.click();
});
await sleep(700);
await page.evaluate(() => {
  const s = document.querySelector('.cx-sheet');
  if (s) s.scrollTop = 900;
});
await sleep(400);
await shot('r04-codex-table');

// отвечаем — видно печать
const o = await page.$$('.opt');
if (o.length) await o[0].click();
await sleep(900);
await shot('r05-typing');
await sleep(3500);
await shot('r06-answered');

// всплывающие окна
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => window.__alena.director.debugJump({ popup: 'x' }));
  await sleep(500);
}
await sleep(500);
await shot('r07-popups');
await page.evaluate(() => window.__alena.director.wm.closeAll());
await sleep(400);

// личное дело
await page.evaluate(() => {
  const c = window.__alena.career;
  c.shiftsDone = 9; c.runsDone = 2; c.maxRank = 4; c.rank = 2;
  c.endlessBest = 14;
  ['c_first','c_week','c_clean','c_nocomplaints','c_notes20','c_endings5','c_radio'].forEach((x) => c.flags.add('done.' + x));
  c.endings = new Set(['a','b','c','d','e','f']);
  window.__alena.openChallenges();
});
await sleep(800);
await shot('r15-career');
await page.evaluate(() => document.querySelectorAll('.sheet').forEach((x) => x.remove()));
await sleep(300);

// микроигры: заставка и сама игра
for (const id of ['patch', 'findcode', 'reboot', 'captcha', 'typing', 'cat', 'phish', 'tune']) {
  await page.evaluate((g) => { window.__alena.director.debugJump({ mini: g }); }, id);
  await sleep(650);
  await shot(`m-${id}-card`);
  await sleep(1000);
  await shot(`m-${id}`);
  await sleep(700);
  await page.evaluate(() => window.__alena.director.wm.closeAll());
  await sleep(250);
}

// блокнот
await page.evaluate(() => {
  const n = window.__alena.notebook;
  n.add({ id: 'demo1', text: 'у меня сломался подстаканник на системном блоке, он по гарантии?', cat: 'absurd', from: 'Валерий П.' });
  n.add({ id: 'demo2', text: 'и не открывай дверь', cat: 'fear', from: 'Арсен' });
  n.add({ id: 'demo3', text: 'ты поешь там, я знаю, как это', cat: 'warm', from: 'Нина Степановна' });
  n.add({ id: 'demo4', text: 'не спорь со Сводом, он всё равно победит', cat: 'system', from: 'Света' });
  window.__alena.openNotebook();
});
await sleep(800);
await shot('r11-notebook');
await page.evaluate(() => document.querySelector('.sheet .x')?.click());
await sleep(300);


// выбор привычки
await page.evaluate(() => { window.__alena.habits.reset(); });
await page.evaluate(() => {
  const mod = window.__alena;
  mod.store.s.shift = 2;
  document.querySelectorAll('.sheet').forEach((x) => x.remove());
});
await page.evaluate(() => { window.__alena.showHabitPick?.(3, () => {}); });
await sleep(700);
await shot('r12-habits');
await page.evaluate(() => document.querySelectorAll('.sheet').forEach((x) => x.remove()));
await sleep(300);

// радио
await page.evaluate(() => { window.__alena.director.debugJump({ night: 4 }); });
await sleep(900);
await page.evaluate(() => { window.__alena.bus.emit('ui:radio'); });
await sleep(5200);
await shot('r13-radio');

// ночное происшествие
await page.evaluate(() => { window.__alena.director.debugJump({ night: 5 }); });
await sleep(2200);
await shot('r14-event');

// боссфайт
await page.evaluate(() => {
  window.__alena.director.debugJump({ night: 2, scene: ['boss', 'legend'] });
});
await page.waitForSelector('.fight-box', { timeout: 12000 }).catch(() => {});
await sleep(1200);
await shot('r08-boss');

// хоррор
await page.evaluate(() => {
  window.__alena.director.debugJump({ night: 5, scales: { weird: 70 }, scene: ['horror', 'archive'] });
});
await sleep(5000);
await shot('r09-horror');

// финал
await page.evaluate(() => { window.__alena.director.debugJump({ night: 7, ending: true }); });
await page.waitForSelector('.ending', { timeout: 12000 }).catch(() => {});
await sleep(1600);
await shot('r10-ending');

console.log(errors.length ? `ОШИБКИ: ${errors.slice(0, 5).join(' | ')}` : 'ошибок в консоли нет');
await browser.close();
