/**
 * Проверка живой речи и починенных слабых мест в браузере.
 *
 * Автотест проверяет правила по отдельности. Здесь — то, что они реально
 * доходят до экрана: что один и тот же повод у разных людей звучит
 * по-разному, что абонент заговаривает сам, пока игрок думает, что
 * переаттестация и вторая ступень показываются, и что сверку показания
 * можно нажать.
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
const clickText = async (sel, text, t = 14000) => {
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
await page.waitForSelector('.habit-card', { timeout: 20000 }).catch(() => {});
await clickText('.habit-card', 'волна-2');
await page.waitForSelector('.qitem', { timeout: 20000 });
await sleep(1200);

// ── один повод, разные люди: реплики не должны совпадать
const spread = await page.evaluate(() => {
  const a = window.__alena;
  const seen = new Set();
  const samples = [];
  for (let i = 0; i < 24; i++) {
    a.gen.beginNightPool(a.store.s.rng, 4);
    const t = a.gen.generateTicket(a.store.s.rng, 4, i);
    const l = a.talk.line('wrong', t, { probes: 2, attempts: 1 });
    if (l) {
      seen.add(l);
      if (samples.length < 4) samples.push(`${t.persona.temper.id}: ${l}`);
    }
  }
  return { unique: seen.size, samples };
});
ok('один и тот же повод звучит по-разному', spread.unique >= 10, `${spread.unique} разных ответов из 24`);
for (const s of spread.samples) console.log(`    ${s.slice(0, 92)}`);

// ── контекст действительно учитывается
const ctxCheck = await page.evaluate(() => {
  const a = window.__alena;
  a.gen.beginNightPool(a.store.s.rng, 4);
  const t = a.gen.generateTicket(a.store.s.rng, 4, 1);
  t.persona.temper.id = 'hot';
  const first = a.talk.line('wrong', t, { probes: 1, attempts: 1 });
  const third = a.talk.line('wrong', t, { probes: 5, attempts: 3 });
  return { first, third, same: first === third };
});
ok('третья попытка звучит иначе, чем первая', !ctxCheck.same, `«${String(ctxCheck.third).slice(0, 50)}»`);

// ── абонент заговаривает сам, пока игрок думает
const q = await page.$$('.qitem');
if (q.length) await q[0].click();
await page.waitForSelector('.cons-tool', { timeout: 20000 }).catch(() => {});
const before = (await page.$$('.log .line')).length;
await sleep(15000);
const after = (await page.$$('.log .line')).length;
ok('абонент не молчит, пока вы думаете', after > before, `реплик стало ${after} вместо ${before}`);
await page.screenshot({ path: `${OUT}r26-barks.png` });
console.log('📸 r26-barks');

// ── сверка показания появляется, когда линия врёт
const verifyShown = await page.evaluate(async () => {
  const a = window.__alena;
  a.store.set('weird', 70);
  await new Promise((r) => setTimeout(r, 400));
  return true;
});
void verifyShown;
const tools = await page.$$('.cons-tool:not([disabled])');
if (tools[0]) await tools[0].click();
await sleep(2500);
const talkBtns = await page.$$eval('.console button', (ns) => ns.map((n) => n.innerText.trim()));
ok('после проверки можно сверить показание', talkBtns.some((b) => /Сверить/i.test(b)), talkBtns.join(' / ').slice(0, 90));

// ── переаттестация и вторая ступень
const branch = await page.evaluate(() => {
  const a = window.__alena;
  a.approach.reset();
  a.approach.tally = { ...a.approach.tally, handled: 14, codexOpens: 11, byBook: 7 };
  const set = a.approach.settle(2);
  a.approach.tally.handled += 14;
  a.approach.tally.cash += 6;
  const drift = a.approach.drift(4);
  a.approach.reset();
  a.approach.tally = { ...a.approach.tally, handled: 14, warm: 11, hooks: 8 };
  a.approach.settle(2);
  a.approach.tally.handled += 16;
  a.approach.tally.warm += 12;
  a.approach.tally.hooks += 8;
  const deep = a.approach.deepen(5);
  return { set: set?.id, drift: drift?.id, deep: deep?.name, rules: JSON.stringify(a.approach.rules()) };
});
ok('переаттестация предлагается при смене манеры', branch.drift === 'self', String(branch.drift));
ok('вторая ступень приходит и меняет правила', branch.deep === 'Своя', `${branch.deep} · ${branch.rules.slice(0, 60)}`);

// ── шестой подход виден на экране
await page.evaluate(() => {
  const a = window.__alena;
  a.approach.reset();
  a.approach.tally = { ...a.approach.tally, handled: 14, warm: 4, codexOpens: 4, snap: 4, dodge: 3 };
  const got = a.approach.settle(2);
  if (got) a.panels.showApproach(got, () => undefined);
});
await sleep(900);
const sheetText = await page.$eval('.sheet-box', (n) => n.innerText.replace(/\s+/g, ' ')).catch(() => '');
ok('смешанная манера получает свою ветку', /обстоятельствам/i.test(sheetText), sheetText.slice(0, 110));
await page.screenshot({ path: `${OUT}r27-flex.png` });
console.log('📸 r27-flex');

ok('ошибок в консоли нет', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const bad = results.filter((r) => !r.pass);
console.log(bad.length ? `\n\x1b[31mПРОВАЛЕНО: ${bad.length} из ${results.length}\x1b[0m` : `\n\x1b[32mВСЁ ПРОЙДЕНО: ${results.length}\x1b[0m`);
process.exit(bad.length ? 1 : 0);
