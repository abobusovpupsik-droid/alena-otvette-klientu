/**
 * Проверка ветвления в живом браузере.
 *
 * Автотест доказывает, что подход правильно выводится из цифр. Здесь
 * проверяется то, что он проверить не может: что выбор станции появляется
 * в начале смены, что эфир попадает в ленту, что Света действительно
 * называет подход, что сцены подхода проигрываются без ошибок и что
 * недостоверное показание отличимо на экране.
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

// ── станция выбирается в начале смены
const picked = await page.waitForSelector('.habit-card', { timeout: 20000 }).catch(() => null);
const cards = await page.$$('.habit-card');
ok('в начале смены предлагают настроить приёмник', !!picked && cards.length >= 4, `${cards.length} станций`);
await page.screenshot({ path: `${OUT}r24-station.png` });
console.log('📸 r24-station');
const labels = await Promise.all(cards.map((c) => c.innerText()));
ok('у каждой станции написан обмен', labels.every((l) => /но|, а /i.test(l)), labels.length ? labels[0].replace(/\n/g, ' · ').slice(0, 70) : '');

await clickText('.habit-card', 'радио-информ');
await page.waitForSelector('.qitem', { timeout: 20000 });
await sleep(1400);
const log = await page.$$eval('.log .line, .log .sysline', (ns) => ns.map((n) => n.innerText.replace(/\s+/g, ' ')));
ok('эфир попал в ленту', log.some((l) => l.includes('Радио-Информ')), log.find((l) => l.includes('Радио-Информ'))?.slice(0, 80) ?? '');
ok(
  'станция с прогнозом объясняет, как снять происшествие',
  log.some((l) => l.includes('Сводка:')) || log.every((l) => !l.includes('⚠')),
  log.find((l) => l.includes('Сводка:'))?.slice(0, 90) ?? 'происшествий этой ночью нет',
);

// ── подход: прогоняем счётчики напрямую и проверяем, что Света его называет
const named = await page.evaluate(() => {
  const a = window.__alena;
  a.approach.reset();
  a.approach.tally = { ...a.approach.tally, handled: 12, warm: 9, hooks: 6 };
  const got = a.approach.settle(2);
  return got ? { id: got.id, name: got.name, named: got.named, clause: got.clause } : null;
});
ok('подход выводится из поведения', named?.id === 'human', named ? `${named.name}` : 'не определился');
ok('у подхода есть фраза Светы', (named?.named?.length ?? 0) > 60, named?.named?.slice(0, 70) ?? '');

const clauseShown = await page.evaluate((cl) => {
  const a = window.__alena;
  a.codex.apply([{ kind: 'reveal', clause: cl }]);
  const c = a.codex.clause(cl);
  return c ? a.codex.visibleClause(c) : false;
}, named?.clause ?? '34.2');
ok('подход открывает скрытый пункт Свода', clauseShown === true);

// ── сцена подхода проигрывается
await page.evaluate(() => {
  window.__alena.director.runScene('horror', 'human_voice');
});
await sleep(4200);
const sceneLog = await page.$$eval('.log .line, .log .sysline', (ns) => ns.slice(-8).map((n) => n.innerText.replace(/\s+/g, ' ')));
ok('сцена подхода отыгрывается', sceneLog.some((l) => l.includes('голосовое') || l.includes('это твой голос')), sceneLog.slice(-2).join(' | ').slice(0, 100));
await page.screenshot({ path: `${OUT}r25-approach-scene.png` });
console.log('📸 r25-approach-scene');

// ── недостоверное показание отличается на экране
const flat = await page.evaluate(() => {
  const d = window.__alena.director;
  d.probeLine('ЛИНИЯ', 'сигнал в норме, канал свободен', false);
  d.probeLine('ЛИНИЯ', 'линия в норме, отклонений нет', true);
  const ns = [...document.querySelectorAll('.log .sysline.probe')].slice(-2);
  const sp = ns.map((n) => getComputedStyle(n.querySelector('b')).letterSpacing);
  return { real: sp[0], fake: sp[1], marked: ns[1]?.classList.contains('probe-flat') };
});
ok('у ложного показания другая разрядка заголовка', flat.marked === true && flat.real !== flat.fake, `честное ${flat.real} / ложное ${flat.fake}`);

// ── замыслы копятся
const ideaCount = await page.evaluate(() => {
  const a = window.__alena;
  a.store.add('weird', 70);
  a.store.s.shift = 6;
  return { added: a.ideas.sweep(), total: a.ideas.total(), got: a.ideas.count() };
});
ok('замыслы записываются в блокнот', ideaCount.got >= 4, `${ideaCount.got} из ${ideaCount.total}`);

ok('ошибок в консоли нет', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const bad = results.filter((r) => !r.pass);
console.log(bad.length ? `\n\x1b[31mПРОВАЛЕНО: ${bad.length} из ${results.length}\x1b[0m` : `\n\x1b[32mВСЁ ПРОЙДЕНО: ${results.length}\x1b[0m`);
process.exit(bad.length ? 1 : 0);
