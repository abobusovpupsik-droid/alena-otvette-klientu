/**
 * Проверка состава смены в живом браузере.
 *
 * Автотест доказывает неповторяемость на уровне генератора. Здесь проверяется
 * то, что он проверить не может: что память переживает перезагрузку страницы,
 * что экран запуска показывает обещание, и что в картотеке лежат люди, а не
 * одинаковые строки.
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
  results.push({ name, pass, note });
  console.log(`${pass ? '  \x1b[32m✓\x1b[0m' : '  \x1b[31m✗\x1b[0m'} ${name}${note ? ` — ${note}` : ''}`);
};

await page.goto(GAME, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem(
    'alena.settings.v1',
    JSON.stringify({ difficulty: 'normal', sound: false, music: false, reduceScares: true, photosensitive: true, profanity: true, fontScale: 1, fastText: true, crt: false }),
  );
});
await page.reload({ waitUntil: 'networkidle' });
await sleep(600);

/** Собрать состав смены, не играя её целиком: чистый прогон генератора. */
async function castOf(seed) {
  return page.evaluate((s) => {
    const a = window.__alena;
    a.roster.beginRun(s);
    const names = [];
    const people = [];
    const traits = [];
    for (let n = 1; n <= 4; n++) {
      a.store.reset(s + n, 'normal', { runs: [], ngPlus: 0 });
      a.gen.beginNightPool(a.store.s.rng, n);
      for (let i = 0; i < 6; i++) {
        const t = a.gen.generateTicket(a.store.s.rng, n, i);
        names.push(t.name);
        people.push(t.persona.key);
        traits.push(t.persona.temper.id + '/' + t.persona.stake.id);
      }
    }
    a.roster.endRun();
    return { names, people, traits };
  }, seed);
}

const runA = await castOf(11111);
const runB = await castOf(22222);

const samePeople = runB.people.filter((k) => runA.people.includes(k));
const sameNames = runB.names.filter((k) => runA.names.includes(k));
ok('второй прогон не повторил ни одного человека', samePeople.length === 0, samePeople.slice(0, 3).join(', ') || `${runA.people.length} против ${runB.people.length}`);
ok('второй прогон не повторил ни одного имени', sameNames.length === 0, sameNames.slice(0, 3).join(', '));
ok('внутри прогона имена не дублируются', new Set(runA.names).size === runA.names.length, `${new Set(runA.names).size}/${runA.names.length}`);
console.log('    прогон A:', runA.names.slice(0, 5).join(' · '));
console.log('    прогон B:', runB.names.slice(0, 5).join(' · '));

// память должна пережить перезагрузку вкладки
const stored = await page.evaluate(() => localStorage.getItem('alena.roster.v1'));
ok('состав записан в хранилище', !!stored && stored.length > 100, `${stored ? stored.length : 0} знаков`);
await page.reload({ waitUntil: 'networkidle' });
await sleep(700);
const memo = await page.$('.rostermemo');
ok('экран запуска показывает прошлый состав', !!memo);
if (memo) console.log('    ' + (await memo.innerText()).replace(/\s+/g, ' ').slice(0, 150));
await page.screenshot({ path: `${OUT}r20-roster-boot.png` });
console.log('📸 r20-roster-boot');

const afterReload = await page.evaluate(() => {
  const a = window.__alena;
  return { banned: a.roster.banned('persona').size, names: a.roster.banned('name').size };
});
ok('отвод жив после перезагрузки', afterReload.banned > 10 && afterReload.names > 10, `людей ${afterReload.banned}, имён ${afterReload.names}`);

// ── картотека: одна строка на человека, и эти строки разные
await page.evaluate(() => {
  const a = window.__alena;
  a.store.reset(999, 'normal', { runs: [], ngPlus: 0 });
  a.roster.beginRun(999);
  a.gen.beginNightPool(a.store.s.rng, 3);
  a.cardfile.load();
  for (let i = 0; i < 10; i++) {
    const t = a.gen.generateTicket(a.store.s.rng, 3, i);
    a.cardfile.note(`gen:${t.name}`, t.name, t.topic, 'resolved', false, a.gen.describePersona(t.persona));
  }
});
await page.evaluate(() => window.__alena.openCardFile());
await sleep(700);
const traits = await page.$$eval('.sheet div[style*="border-left"]', (ns) => ns.map((n) => n.innerText.replace(/\s+/g, ' ')));
ok('в картотеке появились карточки', traits.length >= 8, String(traits.length));
ok('описания людей не совпадают', new Set(traits).size === traits.length, `${new Set(traits).size} разных из ${traits.length}`);
if (traits.length) console.log('    ' + traits[0].slice(0, 130));
await page.screenshot({ path: `${OUT}r21-cardfile.png` });
console.log('📸 r21-cardfile');

ok('ошибок в консоли нет', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const bad = results.filter((r) => !r.pass);
console.log(bad.length ? `\n\x1b[31mПРОВАЛЕНО: ${bad.length} из ${results.length}\x1b[0m` : `\n\x1b[32mВСЁ ПРОЙДЕНО: ${results.length}\x1b[0m`);
process.exit(bad.length ? 1 : 0);
