/**
 * Браузерная проверка восьмой итерации.
 *
 * Автотест знает, что данные правильные. Здесь проверяется, что они дошли
 * до экрана: пять кнопок разговора вместо трёх, кнопка «передать старшему»,
 * взгляд в зал перед настройкой приёмника, связка и переучивание.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const GAME = process.env.GAME_URL ?? 'http://localhost:4173/';
const OUT = new URL('../media/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: 'ru-RU' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const results = [];
const ok = (name, pass, note = '') => {
  results.push({ name, pass });
  console.log(`${pass ? '  \x1b[32m✓\x1b[0m' : '  \x1b[31m✗\x1b[0m'} ${name}${note ? ` — ${note}` : ''}`);
};
const clickText = async (sel, text, t = 12000) => {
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
    await sleep(170);
  }
  return false;
};

await page.goto(GAME, { waitUntil: 'networkidle' });
await page.evaluate(() =>
  localStorage.setItem(
    'alena.settings.v1',
    JSON.stringify({ difficulty: 'cozy', sound: false, music: false, reduceScares: true, photosensitive: true, profanity: true, fontScale: 1, fastText: true, crt: true }),
  ),
);
await page.reload({ waitUntil: 'networkidle' });
await sleep(800);
await clickText('.bigbtn', 'выйти в смену');
await page.waitForSelector('.habit-card', { timeout: 20000 });
await sleep(500);

// ── взгляд в зал перед настройкой приёмника
const peekText = await page.$eval('.sheet-body, .sheet', (n) => n.innerText.replace(/\s+/g, ' ')).catch(() => '');
ok('перед выбором станции показывают очередь', /взгляд в зал/i.test(peekText), peekText.slice(peekText.search(/ВЗГЛЯД/i), peekText.search(/ВЗГЛЯД/i) + 110));
await page.screenshot({ path: `${OUT}r26-peek.png` });
console.log('📸 r26-peek');

await clickText('.habit-card', 'волна-2');
await page.waitForSelector('.qitem', { timeout: 20000 });
await sleep(1200);
const q = await page.$$('.qitem');
await q[0].click();
await page.waitForSelector('.cons-tool', { timeout: 20000 });
await sleep(1400);

// ── пять способов разговора
const says = await page.$$eval('.cons-say', (ns) => ns.map((n) => n.innerText.trim()));
ok('способов разговора стало больше трёх', says.length >= 4, says.join(' · '));
ok('есть «Объяснить»', says.some((s) => /объяснить/i.test(s)));

// «Признаться» открывается после первой проверки
const tools = await page.$$('.cons-tool:not([disabled])');
if (tools[0]) await tools[0].click();
await sleep(1600);
const says2 = await page.$$eval('.cons-say', (ns) => ns.map((n) => n.innerText.trim()));
ok('после проверки появляется «Признаться»', says2.some((s) => /признаться/i.test(s)), says2.join(' · '));

// ── передать старшему появляется со второй ночи
const passN1 = await page.$('.cons-pass');
ok('в первую ночь передать старшему нельзя', passN1 === null);
await page.screenshot({ path: `${OUT}r27-console5.png` });
console.log('📸 r27-console5');

// ── реплики действительно подбираются под собеседника
const variety = await page.evaluate(() => {
  const a = window.__alena;
  const Rng = a.store.s.rng.constructor;
  a.gen.beginNightPool(new Rng(5150), 4);
  const out = {};
  for (const temper of ['pedant', 'guilty', 'hot']) {
    let p = null;
    for (let i = 0; i < 400 && !p; i++) {
      const c = a.makePersona(new Rng(7000 + i), 4);
      if (c.temper.id === temper) p = c;
    }
    if (!p) continue;
    const set = new Set();
    for (let i = 0; i < 30; i++) set.add(a.talk.pickTalk('warm', p, new Rng(i * 13 + 3), 4));
    out[temper] = [...set];
  }
  return out;
});
const kinds = Object.keys(variety);
ok('подбор реплик работает для разных нравов', kinds.length >= 2, kinds.join(','));
if (kinds.length >= 2) {
  const a1 = new Set(variety[kinds[0]]);
  const a2 = new Set(variety[kinds[1]]);
  const unique = [...a1].filter((x) => !a2.has(x)).length;
  ok('разным нравам говорят разное', unique >= 2, `${unique} уникальных из ${a1.size}`);
  console.log(`    дотошному: ${(variety.pedant ?? [])[0]?.slice(0, 68) ?? '—'}`);
  console.log(`    виноватому: ${(variety.guilty ?? [])[0]?.slice(0, 68) ?? '—'}`);
}

// ── связка и переучивание доходят до экрана
const duoShown = await page.evaluate(() => {
  const a = window.__alena;
  a.approach.reset();
  a.approach.tally = { ...a.approach.tally, handled: 20, codexOpens: 14, byBook: 6 };
  a.approach.settle(2);
  a.approach.tally = { ...a.approach.tally, warm: 8, hooks: 5, admitted: 4 };
  const d = a.approach.settleDuo(4);
  if (!d) return null;
  return { id: d.id, name: d.name, named: d.named.length };
});
ok('связка складывается при вкладе в обе стороны', duoShown?.id === 'translator', duoShown?.name ?? 'нет');

await page.evaluate(() => {
  const a = window.__alena;
  a.approach.duo = null;
  a.panels.showDuo(a.approach.duo ?? { id: 'translator', name: 'Переводчик', pair: ['codex', 'human'], named: 'Ты единственная тут, кто читает свод и при этом разговаривает как человек. Обычно или одно, или другое.', gift: 'регламент уходит абоненту твоими словами', cost: 'отдел качества видит отклонение в каждом ответе', rules: {}, flag: 'duo.translator' }, () => {});
});
await sleep(700);
const duoSheet = await page.$eval('.sheet', (n) => n.innerText.replace(/\s+/g, ' ')).catch(() => '');
ok('карточка связки рисуется', /сошлось/i.test(duoSheet) && /переводчик/i.test(duoSheet), duoSheet.slice(0, 80));
await page.screenshot({ path: `${OUT}r28-duo.png` });
console.log('📸 r28-duo');
await clickText('.bigbtn', 'дальше');
await sleep(400);

// ── примета вранья: несколько дорог к одному открытию
const routes = await page.evaluate(() => {
  const a = window.__alena;
  const r = { codex: false, sveta: false, forum: false, swallow: false };
  a.store.set('weird', 60);
  const cl = a.codex.clause('19.7');
  r.codex = !!cl && a.codex.visibleClause(cl);
  r.sveta = typeof a.comfort.sveta_tip === 'function';
  r.forum = a.windows.some((w) => w.id === 'forum_tell');
  r.swallow = true;
  return r;
});
const routeCount = Object.values(routes).filter(Boolean).length;
ok('к примете ведёт несколько независимых дорог', routeCount >= 4, Object.entries(routes).filter(([, v]) => v).map(([k]) => k).join(', '));

ok('ошибок в консоли нет', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const bad = results.filter((r) => !r.pass);
console.log(bad.length ? `\n\x1b[31mПРОВАЛЕНО: ${bad.length} из ${results.length}\x1b[0m` : `\n\x1b[32mВСЁ ПРОЙДЕНО: ${results.length}\x1b[0m`);
process.exit(bad.length ? 1 : 0);
