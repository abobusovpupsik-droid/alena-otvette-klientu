/**
 * Нарративное и системное QA. Запуск: `npm test`.
 *
 * Проверяет обещания игры, а не наличие кода:
 *  • ни одна реплика не содержит мета-подписей и служебных пояснений;
 *  • каждый выбор что-то меняет, каждый узел достижим;
 *  • процедурные обращения решаемы: у каждой неисправности есть верный ответ
 *    и он подтверждается таблицей Свода;
 *  • Свод противоречит себе, но не решает игру за игрока;
 *  • боссфайты проходимы, хоррор не случаен;
 *  • экономика сходится: свобода достижима, долг возможен;
 *  • финалов не меньше 50 и каждый достижим.
 */
import { ALL_DIALOGUES, dialoguesForNight } from '../src/narrative/script/index';
import { ENDINGS, EPILOGUES, TOTAL_ENDINGS } from '../src/narrative/endings';
import { Codex } from '../src/narrative/codex';
import { CHAPTERS, ADVICE_MAP, SELF_WRITTEN } from '../src/data/codex';
import { ARCHETYPES, QUIRKS, WEIRD_LINES } from '../src/data/archetypes';
import { PROBLEMS, SYMPTOMS } from '../src/data/problems';
import { TOOLS } from '../src/sim/tools';
import { career, CHALLENGES, RANKS } from '../src/sim/career';
import { BOSSES } from '../src/bosses/defs';
import { PATTERNS } from '../src/bosses/patterns';
import { HORROR_SCENES } from '../src/horror/triggers';
import { COMFORT_SCENES } from '../src/comfort/scenes';
import { CLIENTS } from '../src/data/clients';
import { SCALE_META, SCALE_ORDER, initialScales } from '../src/narrative/scales';
import { generateTicket, ticketsForNight } from '../src/sim/generator';
import { Rng } from '../src/engine/rng';
import { store } from '../src/engine/state';
import { WIN_BANK, WIN_WEIRD } from '../src/ui/windows';
import { allGames } from '../src/minigames/core';
import '../src/minigames/games';
import '../src/minigames/games2';
import { notebook } from '../src/sim/notebook';
import { HABITS, habits } from '../src/sim/habits';
import { EVENTS, nightEvents } from '../src/sim/events';
import { RADIO } from '../src/data/radio';
import { REGULARS } from '../src/narrative/script/regulars';
import { cardfile } from '../src/sim/cardfile';
import type { Choice, EndingAxes } from '../src/narrative/types';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = ''): void {
  if (cond) pass++;
  else {
    fail++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function group(n: string): void {
  console.log(`\n\x1b[1m${n}\x1b[0m`);
}

const NIGHTS = 7;

// ═══════════════════ 1. граф диалогов

group('1. Сюжетный граф');
const ids = new Set<string>();
for (const d of ALL_DIALOGUES) {
  check(`уникальный id ${d.id}`, !ids.has(d.id));
  ids.add(d.id);
  check(`${d.id}: клиент существует`, !!CLIENTS[d.client], d.client);
  check(`${d.id}: ночь 1–${NIGHTS}`, d.shift >= 1 && d.shift <= NIGHTS, String(d.shift));
  check(`${d.id}: входной узел есть`, !!d.nodes[d.entry]);
  const seen = new Set([d.entry]);
  const stack = [d.entry];
  while (stack.length) {
    const nid = stack.pop()!;
    const node = d.nodes[nid];
    if (!node) continue;
    const t: string[] = [];
    for (const c of node.choices) if (c.goto) t.push(c.goto);
    if (node.onTimeout?.goto) t.push(node.onTimeout.goto);
    if (node.fallback) t.push(node.fallback);
    for (const x of t) {
      check(`${d.id}/${nid}: переход «${x}» существует`, !!d.nodes[x]);
      if (d.nodes[x] && !seen.has(x)) {
        seen.add(x);
        stack.push(x);
      }
    }
  }
  for (const nid of Object.keys(d.nodes)) check(`${d.id}: узел «${nid}» достижим`, seen.has(nid));
}
const nodeCount = ALL_DIALOGUES.reduce((a, d) => a + Object.keys(d.nodes).length, 0);
console.log(`  сюжетных обращений: ${ALL_DIALOGUES.length}, узлов: ${nodeCount}`);
for (let n = 1; n <= NIGHTS; n++) {
  const l = dialoguesForNight(n);
  check(`ночь ${n}: есть сюжетные обращения`, l.length >= 3, String(l.length));
  console.log(`  ночь ${n}: ${l.length} сюжетных + ${ticketsForNight(n)} процедурных`);
}

// ═══════════════════ 2. никаких мета-подписей в репликах

group('2. Реплики без мета-подписей');
const META = [
  /\bп\.\s?\d/i, // «п. 1.1» прямо в реплике
  /\bKPI\b|\bFCR\b|\bAHT\b|\bCSAT\b/, // служебные аббревиатуры в тексте выбора
  /\[(мем|агрессия|протокол|эмпатия|игнор|эскалация)\]/i,
  /^\(/, // пояснение в скобках в начале — допускаем только для скрытых
];
let metaHits = 0;
for (const d of ALL_DIALOGUES)
  for (const node of Object.values(d.nodes))
    for (const c of node.choices) {
      for (let i = 0; i < META.length; i++) {
        if (i === 3 && c.voice === 'secret') continue; // скрытая реплика может быть ремаркой
        if (META[i].test(c.text)) {
          metaHits++;
          failures.push(`мета в реплике ${d.id}/${c.id}: «${c.text.slice(0, 54)}…»`);
          fail++;
        }
      }
    }
check('в репликах нет служебных меток и ссылок на пункты', metaHits === 0, `${metaHits} шт.`);
// hint нигде не должен использоваться — поле осталось в типах, но контент его не задаёт
let hints = 0;
for (const d of ALL_DIALOGUES)
  for (const node of Object.values(d.nodes)) for (const c of node.choices) if (c.hint) hints++;
console.log(`  реплик с устаревшим полем hint: ${hints} (в интерфейс не выводится)`);

// ═══════════════════ 3. последствия выборов

group('3. Последствия');
let total = 0;
const w = { minor: 0, medium: 0, major: 0 };
function weightOf(c: Choice): 'minor' | 'medium' | 'major' {
  const f = c.effects?.flags ?? [];
  if (f.some((x) => x.startsWith('major.')) || c.effects?.axes) return 'major';
  const mag = Object.values(c.effects?.scales ?? {}).reduce((a: number, b) => a + Math.abs(b as number), 0);
  if (f.some((x) => x.startsWith('med.')) || mag >= 14) return 'medium';
  return 'minor';
}
for (const d of ALL_DIALOGUES)
  for (const node of Object.values(d.nodes)) {
    const seen = new Set<string>();
    for (const c of node.choices) {
      total++;
      check(`${d.id}/${node.id}: id реплики «${c.id}» уникален`, !seen.has(c.id));
      seen.add(c.id);
      const hasEffect =
        !!c.effects?.scales || !!c.effects?.flags?.length || !!c.effects?.axes || !!c.effects?.rules?.length;
      const hasScene = !!(c.boss || c.horror || c.comfort);
      check(`${d.id}/${c.id}: есть последствие`, hasEffect || hasScene);
      check(`${d.id}/${c.id}: есть ветвление или исход`, !!(c.goto || c.resolve || hasScene));
      check(`${d.id}/${c.id}: заполнен разбор`, c.why.length > 25);
      for (const k of Object.keys(c.effects?.scales ?? {}))
        check(`${d.id}/${c.id}: шкала «${k}» существует`, SCALE_ORDER.includes(k as never));
      w[weightOf(c)]++;
    }
    check(`${d.id}/${node.id}: 2–6 вариантов`, node.choices.length >= 2 && node.choices.length <= 6, String(node.choices.length));
  }
console.log(`  реплик: ${total} · крупных ${w.major}, средних ${w.medium}, мелких ${w.minor}`);
check('крупных последствий ≥ 30', w.major >= 30, String(w.major));
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) if (c.voice === 'secret') check(`${d.id}/${c.id}: скрытая реплика под условием`, !!c.cond);

// ═══════════════════ 4. процедурные обращения решаемы

group('4. Диагностика');
check(`архетипов ≥ 8`, ARCHETYPES.length >= 8, String(ARCHETYPES.length));
check(`неисправностей ≥ 20`, PROBLEMS.length >= 20, String(PROBLEMS.length));
check(`причуд ≥ 15`, QUIRKS.length >= 15, String(QUIRKS.length));
check(`странных реплик ≥ 5`, WEIRD_LINES.length >= 5, String(WEIRD_LINES.length));

const cx = new Codex();
const byGroup: Record<string, number> = {};
for (const pr of PROBLEMS) {
  byGroup[pr.group] = (byGroup[pr.group] ?? 0) + 1;
  check(`${pr.id}: есть решение`, pr.fix.length > 30);
  check(`${pr.id}: есть подсказка`, pr.hint.length > 15);
  check(`${pr.id}: ссылка на пункт Свода существует`, !!cx.clause(pr.codexRef), pr.codexRef);
  const sig = Object.keys(pr.signals);
  check(`${pr.id}: ≥ 4 инструмента что-то показывают`, sig.length >= 4, String(sig.length));
  for (const k of sig) check(`${pr.id}: инструмент «${k}» существует`, TOOLS.some((t) => t.id === k));
}
console.log('  групп жалоб: ' + Object.entries(byGroup).map(([k, v]) => `${k}:${v}`).join(' · '));
for (const [g, n] of Object.entries(byGroup))
  check(`в группе «${g}» ≥ 2 подозреваемых`, n >= 2, String(n));

// у каждой группы есть симптомы, не выдающие причину
for (const g of Object.keys(byGroup)) {
  const syms = SYMPTOMS[g as keyof typeof SYMPTOMS];
  check(`у группы «${g}» ≥ 3 формулировки жалобы`, syms && syms.length >= 3);
}

// КЛЮЧЕВОЕ: внутри каждой группы инструменты должны различать причины
for (const [g, n] of Object.entries(byGroup)) {
  if (n < 2) continue;
  const list = PROBLEMS.filter((p) => p.group === g);
  for (let a = 0; a < list.length; a++)
    for (let b2 = a + 1; b2 < list.length; b2++) {
      const A = list[a];
      const B = list[b2];
      const distinguishing = TOOLS.filter((t) => {
        const sa = A.signals[t.id];
        const sb = B.signals[t.id];
        return sa && sb && sa !== sb;
      });
      check(
        `${A.id} ↔ ${B.id}: есть инструмент, который их различает`,
        distinguishing.length >= 1,
        `${A.id}/${B.id}`,
      );
    }
}

check(`инструментов ≥ 6`, TOOLS.length >= 6, String(TOOLS.length));
for (const t of TOOLS) {
  check(`инструмент ${t.id}: есть название и подсказка`, t.name.length > 2 && t.hint.length > 10);
  check(`инструмент ${t.id}: цена 3–12 секунд`, t.cost >= 3 && t.cost <= 12, String(t.cost));
}

// генератор: 400 прогонов
store.s.difficulty = 'normal';
let gens = 0;
let badGens = 0;
for (let seed = 1; seed <= 400; seed++) {
  const rng = new Rng(seed * 7919);
  const night = (seed % NIGHTS) + 1;
  const t = generateTicket(rng, night, seed);
  gens++;
  const correct = t.fixes.filter((o) => o.correct).length;
  if (correct !== 1) badGens++;
  if (t.fixes.length < 2) badGens++;
  if (t.opening.length < 2) badGens++;
  if (t.patience < 25) badGens++;
  // в завязке не должно быть прямого указания на причину
  if (t.opening.some((l) => l.includes(t.problem.fix.slice(0, 20)))) badGens++;
}
check('в каждом обращении ровно одно верное решение и ≥ 2 варианта', badGens === 0, `${badGens} из ${gens}`);
console.log(`  проверено сгенерированных обращений: ${gens}`);

// инструмент действительно возвращает разное для разных причин
const probeDiff = PROBLEMS.filter((p) => p.signals.line).length;
check('у большинства неисправностей «ЛИНИЯ» что-то показывает', probeDiff >= PROBLEMS.length * 0.7, String(probeDiff));

const a1 = generateTicket(new Rng(4242), 3, 1);
const a2 = generateTicket(new Rng(4242), 3, 1);
check('генератор детерминирован по сиду', JSON.stringify(a1.opening) === JSON.stringify(a2.opening));

// ═══════════════════ 5. Свод правил

group('5. Свод правил');
const clauses = CHAPTERS.flatMap((c) => c.articles).flatMap((a) => a.clauses);
console.log(`  глав: ${CHAPTERS.length} · статей: ${CHAPTERS.flatMap((c) => c.articles).length} · пунктов: ${clauses.length}`);
check('глав ≥ 13', CHAPTERS.length >= 13, String(CHAPTERS.length));
check('пунктов ≥ 70', clauses.length >= 70, String(clauses.length));
const sealed = CHAPTERS.filter((c) => c.revealedBy);
check('есть опечатанные главы', sealed.length >= 4, String(sealed.length));
for (const c of sealed) check(`глава ${c.roman}: есть текст печати`, !!c.sealText);
const cxIds = new Set(clauses.map((c) => c.id));
for (const c of clauses) {
  check(`п. ${c.id}: уникален`, clauses.filter((x) => x.id === c.id).length === 1);
  for (const o of c.conflictsWith ?? []) check(`п. ${c.id}: конфликт с «${o}» существует`, cxIds.has(o));
  if (c.state === 'hidden') check(`п. ${c.id}: скрытый пункт имеет триггер`, !!c.revealedBy);
}
const conflicts = cx.conflicts();
check('Свод противоречит себе (≥ 6 пар)', conflicts.length >= 6, String(conflicts.length));
// советы неоднозначны — документ не решает игру за игрока
let ambiguous = 0;
for (const topic of Object.keys(ADVICE_MAP)) {
  const adv = cx.advise(topic);
  if (adv.length >= 2) ambiguous++;
}
check('по большинству тем Свод даёт более одного действующего пункта', ambiguous >= Object.keys(ADVICE_MAP).length - 3, `${ambiguous}/${Object.keys(ADVICE_MAP).length}`);
// мутации
const before = cx.totalClauses();
cx.apply([{ kind: 'strike', clause: '8.1' }]);
check('вычёркивание работает', cx.clause('8.1')?.state === 'struck');
check('вычеркнутый пункт выпадает из конфликтов', !cx.conflicts().some(([a, b]) => a.id === '8.1' || b.id === '8.1'));
cx.apply([{ kind: 'rewrite', clause: '5.2', text: 'Тест.' }]);
check('переписывание работает', cx.clause('5.2')?.text === 'Тест.' && cx.clause('5.2')?.state === 'rewritten');
check('история правок сохраняется', (cx.clause('5.2')?.history?.length ?? 0) > 0);
check('версия документа растёт', cx.version !== '4.2.1');
check(`самописных пунктов заготовлено ≥ 5`, SELF_WRITTEN.length >= 5, String(SELF_WRITTEN.length));
for (const sw of SELF_WRITTEN) {
  const ch = CHAPTERS.find((c) => c.id === sw.chapter);
  check(`самописный ${sw.clause.id}: глава существует`, !!ch, sw.chapter);
  check(`самописный ${sw.clause.id}: статья существует`, !!ch?.articles.find((a) => a.id === sw.article), sw.article);
}
cx.apply([{ kind: 'selfwrite', after: SELF_WRITTEN[0].after }]);
check('свод дописывает себя сам', cx.totalClauses() === before + 1, `${before} → ${cx.totalClauses()}`);

// ═══════════════════ 6. боссфайты

group('6. Боссфайты');
const bossTriggers = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes)) for (const c of n.choices) if (c.boss) bossTriggers.add(c.boss);
console.log(`  боссов: ${Object.keys(BOSSES).length} · вызовов из сюжета: ${bossTriggers.size}`);
for (const [id, b] of Object.entries(BOSSES)) {
  check(`${id}: ≥ 2 фазы`, b.phases.length >= 2);
  check(`${id}: фазы по убыванию`, b.phases.every((p, i) => i === 0 || p.atHp < b.phases[i - 1].atHp));
  check(`${id}: ≥ 4 хода`, b.acts.length >= 4, String(b.acts.length));
  check(`${id}: есть агрессивный ход`, b.acts.some((a) => a.voice === 'aggro'));
  check(`${id}: три исхода`, !!b.onSpare && !!b.onKill && !!b.onLose);
  for (const p of b.phases) for (const x of p.patterns) check(`${id}: паттерн «${x}» существует`, !!PATTERNS[x]);
  const best = b.acts.filter((a) => !a.cond).reduce((m, a) => Math.max(m, a.dmg), 0);
  check(`${id}: победа достижима без скрытых ходов`, best > 0 && b.hp / best <= 14, `${Math.ceil(b.hp / best)} ходов`);
  if (b.spareAt < 900) check(`${id}: порог пощады ниже запаса`, b.spareAt < b.hp);
}
for (const [id, p] of Object.entries(PATTERNS)) {
  check(`паттерн ${id}: есть подсказка`, p.tell.length > 15);
  check(`паттерн ${id}: длительность 3–8 с`, p.duration >= 3 && p.duration <= 8);
}
check('все боссы вызываются из сюжета', [...bossTriggers].every((x) => !!BOSSES[x]));

// ═══════════════════ 7. хоррор, комфорт, окна

group('7. Хоррор, комфорт, окна');
const hT = new Set<string>();
const cT = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) {
      if (c.horror) hT.add(c.horror);
      if (c.comfort) cT.add(c.comfort);
    }
console.log(`  хоррор-сцен: ${Object.keys(HORROR_SCENES).length} (вызовов ${hT.size}) · комфорт: ${Object.keys(COMFORT_SCENES).length} (вызовов ${cT.size})`);
for (const x of hT) check(`хоррор-сцена «${x}» реализована`, !!HORROR_SCENES[x]);
for (const x of cT) check(`комфорт-сцена «${x}» реализована`, !!COMFORT_SCENES[x]);
check('хоррор вызывается явными выборами (≥ 5)', hT.size >= 5, String(hT.size));
check('комфорт доступен (≥ 2)', cT.size >= 2, String(cT.size));
check('все комфорт-сцены задействованы', Object.keys(COMFORT_SCENES).every((k) => cT.has(k) || ['window', 'thanks', 'silence'].includes(k)));

console.log(`  всплывающих окон: ${WIN_BANK.length} обычных + ${WIN_WEIRD.length} странных`);
check('окон достаточно для разнообразия (≥ 18)', WIN_BANK.length >= 18, String(WIN_BANK.length));
for (const win of [...WIN_BANK, ...WIN_WEIRD]) {
  check(`окно ${win.id}: есть заголовок и текст`, win.title.length > 3 && win.html.length >= 8);
  check(`окно ${win.id}: закрываемо или имеет кнопку`, !win.sticky || !!win.buttons?.length);
}
const winIds = new Set([...WIN_BANK, ...WIN_WEIRD].map((x) => x.id));
check('id окон уникальны', winIds.size === WIN_BANK.length + WIN_WEIRD.length);

// ═══════════════════ 7b. микроигры

group('7b. Микроигры');
const games = allGames();
console.log(`  микроигр: ${games.length}`);
check('микроигр ≥ 12', games.length >= 12, String(games.length));
const gids = new Set<string>();
for (const g of games) {
  check(`${g.id}: уникален`, !gids.has(g.id));
  gids.add(g.id);
  check(`${g.id}: глагол на заставке — одно-два слова с «!»`, /^[А-ЯЁ]+( [А-ЯЁ]+)?!$/.test(g.verb), g.verb);
  check(`${g.id}: пояснение короткое`, g.brief.length > 5 && g.brief.length <= 60, `${g.brief.length}`);
  check(`${g.id}: длительность 5–16 с`, g.seconds >= 5 && g.seconds <= 16, String(g.seconds));
  check(`${g.id}: есть награда или штраф`, !!g.win || !!g.lose);
  if (g.fromNight) check(`${g.id}: порог ночи в пределах игры`, g.fromNight >= 1 && g.fromNight <= 7);
}
const early = games.filter((g) => (g.fromNight ?? 1) <= 1);
check('в первую ночь доступно ≥ 5 микроигр', early.length >= 5, String(early.length));
const avg = games.reduce((a, g) => a + g.seconds, 0) / games.length;
console.log(`  средняя длительность: ${avg.toFixed(1)} с · доступно в первую ночь: ${early.length}`);
check('средняя длительность микроигры ≤ 12 с', avg <= 12, avg.toFixed(1));

// ═══════════════════ 7c. блокнот

group('7c. Блокнот');
let notable = 0;
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const sp of n.incoming) if (sp.note) notable++;
console.log(`  сюжетных реплик, помеченных для блокнота: ${notable}`);
check('в сюжете есть что записывать', notable >= 5, String(notable));
const noteIds = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const sp of n.incoming)
      if (sp.note) {
        check(`заметка ${sp.note.id} уникальна`, !noteIds.has(sp.note.id));
        noteIds.add(sp.note.id);
      }
notebook.wipe();
check('пустой блокнот даёт свой вердикт', notebook.verdict().title === 'ничего');
for (let i = 0; i < 9; i++)
  notebook.add({ id: `t${i}`, text: 'тест', cat: 'absurd', from: 'тест' });
check('наполненный блокнот меняет вердикт', notebook.verdict().title !== 'ничего');
check('вердикт учитывает доминирующую тему', notebook.dominant() === 'absurd');
notebook.wipe();

// ═══════════════════ 7d. привычки, происшествия, радио, постоянные

group('7d. Привычки');
console.log(`  привычек: ${HABITS.length}`);
check('привычек ≥ 20', HABITS.length >= 20, String(HABITS.length));
const hid = new Set<string>();
for (const h of HABITS) {
  check(`${h.id}: уникальна`, !hid.has(h.id));
  hid.add(h.id);
  check(`${h.id}: есть название, описание и эффект`, h.name.length > 2 && h.flavour.length > 20 && h.effect.length > 20);
  check(`${h.id}: валидный тип`, ['good', 'trade', 'odd'].includes(h.kind));
  if (h.fromNight) check(`${h.id}: порог ночи в пределах игры`, h.fromNight >= 1 && h.fromNight <= 7);
  for (const x of h.excludes ?? []) check(`${h.id}: исключение «${x}» существует`, HABITS.some((y) => y.id === x));
}
const kinds = { good: 0, trade: 0, odd: 0 };
for (const h of HABITS) kinds[h.kind]++;
console.log(`  ровных ${kinds.good} · с обменом ${kinds.trade} · странных ${kinds.odd}`);
check('есть привычки всех трёх типов', kinds.good > 0 && kinds.trade > 0 && kinds.odd > 0);
// на каждой ночи есть что предложить
habits.reset();
for (let n = 2; n <= 7; n++) {
  const o = habits.offer(n);
  check(`ночь ${n}: предложено 3 привычки`, o.length === 3, String(o.length));
  check(`ночь ${n}: варианты различны`, new Set(o.map((x) => x.id)).size === o.length);
  habits.take(o[0].id);
}
habits.reset();

group('7e. Ночные происшествия');
console.log(`  происшествий: ${EVENTS.length}`);
check('происшествий ≥ 10', EVENTS.length >= 10, String(EVENTS.length));
const eid = new Set<string>();
for (const e of EVENTS) {
  check(`${e.id}: уникально`, !eid.has(e.id));
  eid.add(e.id);
  check(`${e.id}: есть объявление (≥ 2 строки)`, e.announce.length >= 2);
  check(`${e.id}: есть строка для бегущей строки`, e.ticker.length > 8);
  for (const k of ['tickets', 'patience', 'aggression', 'pay', 'fines', 'popups'] as const) {
    const v = e[k];
    if (v !== undefined) check(`${e.id}: множитель ${k} в разумных пределах`, v > 0.3 && v < 2.5, String(v));
  }
}
nightEvents.clear();
check('первая ночь без происшествий', nightEvents.roll(new Rng(1), 1).length === 0);
for (let n = 2; n <= 7; n++) {
  const r = nightEvents.roll(new Rng(n * 31), n);
  check(`ночь ${n}: выпало происшествие`, r.length >= 1);
}
nightEvents.clear();
check('после сброса множители нейтральны', nightEvents.tickets() === 1 && nightEvents.pay() === 1);

group('7f. Радио');
console.log(`  фрагментов эфира: ${RADIO.length}`);
check('фрагментов ≥ 15', RADIO.length >= 15, String(RADIO.length));
const rid = new Set<string>();
for (const r of RADIO) {
  check(`${r.id}: уникален`, !rid.has(r.id));
  rid.add(r.id);
  check(`${r.id}: есть текст (≥ 2 строки)`, r.text.length >= 2);
  if (r.fromNight) check(`${r.id}: порог ночи корректен`, r.fromNight >= 1 && r.fromNight <= 7);
}
const day1 = RADIO.filter((r) => (r.fromNight ?? 1) <= 1 && !r.needs);
check('в первую ночь есть что послушать (≥ 5)', day1.length >= 5, String(day1.length));

group('7f2. Карьера');
console.log(`  разрядов: ${RANKS.length} · испытаний: ${CHALLENGES.length}`);
check('разрядов ≥ 6', RANKS.length >= 6, String(RANKS.length));
check('испытаний ≥ 25', CHALLENGES.length >= 25, String(CHALLENGES.length));
const chid = new Set<string>();
for (const c of CHALLENGES) {
  check(`${c.id}: уникально`, !chid.has(c.id));
  chid.add(c.id);
  check(`${c.id}: есть название и описание`, c.title.length > 3 && c.desc.length > 10);
}
for (const r of RANKS) {
  check(`разряд ${r.n}: есть название и правило`, r.title.length > 5 && r.rule.length > 15);
}
career.wipe();
check('на старте доступен только первый разряд', career.maxRank === 1);
career.rank = 1;
career.noteEnding('e_test');
check('пройденная неделя открывает следующий разряд', career.maxRank === 2);
check('финал записан', career.endings.size === 1);
career.rank = 6;
check('шестой разряд удваивает жалобы', career.complaintMul() === 2);
check('шестой разряд закрывает обращение с первой ошибки', career.oneShot());
career.rank = 3;
check('третий разряд режет терпение', career.patienceMul() < 1);
career.rank = 5;
check('пятый разряд удлиняет очередь', career.ticketsMul() > 1);
career.wipe();

group('7g. Картотека');
cardfile.wipe();
cardfile.note('valery', 'Валерий Петрович', 'Интернет «ползает»', 'resolved', true);
cardfile.note('valery', 'Валерий Петрович', 'Опять я', 'thanks', true);
cardfile.note('gen:Жанна В.', 'Жанна В.', 'Скорость упала', 'complaint', false);
check('карточка заводится и обновляется', cardfile.count() === 2, String(cardfile.count()));
check('повторный визит увеличивает счётчик', cardfile.regulars()[0].visits === 2);
check('постоянные и остальные разделены', cardfile.regulars().length === 1 && cardfile.others().length === 1);
check('статистика исходов считается', cardfile.stats().thanks === 1 && cardfile.stats().complaint === 1);
cardfile.wipe();
check('картотека очищается', cardfile.count() === 0);

group('7h. Постоянные клиенты');
const byClient: Record<string, number> = {};
for (const d of REGULARS) byClient[d.client] = (byClient[d.client] ?? 0) + 1;
console.log(`  возвратов постоянных: ${REGULARS.length} у ${Object.keys(byClient).length} человек`);
check('постоянных ≥ 6 человек', Object.keys(byClient).length >= 6, String(Object.keys(byClient).length));
check('возвратов ≥ 12', REGULARS.length >= 12, String(REGULARS.length));
for (const d of REGULARS) {
  check(`${d.id}: клиент существует`, !!CLIENTS[d.client], d.client);
  check(`${d.id}: помечен как возврат`, !!d.returnOf || d.shift <= 3, d.id);
}
// арки идут по возрастанию ночей
for (const c of Object.keys(byClient)) {
  const nights = REGULARS.filter((d) => d.client === c).map((d) => d.shift);
  check(`${c}: визиты в разные ночи`, new Set(nights).size === nights.length, nights.join(','));
}

// ═══════════════════ 8. клиенты

group('8. Клиенты');
for (const [id, c] of Object.entries(CLIENTS)) {
  check(`${id}: есть цель`, c.goal.length > 0);
  check(`${id}: агрессия 0–100`, c.aggression >= 0 && c.aggression <= 100);
  check(`${id}: терпение задано`, c.patience > 0);
}
const ret = ALL_DIALOGUES.filter((d) => d.returnOf);
check('есть возвращающиеся клиенты', ret.length >= 2, String(ret.length));
for (const d of ret) check(`${d.id}: ссылка на прошлое обращение верна`, ALL_DIALOGUES.some((x) => x.id === d.returnOf));

// ═══════════════════ 9. экономика

group('9. Экономика');
const { COURSE_PRICE, RATE_PER_HOUR, SHIFT_HOURS, BONUS_RESOLVED, FINE_COMPLAINT, RENT } = await import(
  '../src/sim/economy'
);
const start = initialScales().money;
let bestTickets = 0;
for (let n = 1; n <= NIGHTS; n++) bestTickets += ticketsForNight(n) + 3;
const best = start + NIGHTS * (RATE_PER_HOUR * SHIFT_HOURS + 2400) + bestTickets * BONUS_RESOLVED - RENT;
const idle = start + NIGHTS * RATE_PER_HOUR * SHIFT_HOURS - RENT;
const worst = start + NIGHTS * (RATE_PER_HOUR * SHIFT_HOURS - 6 * FINE_COMPLAINT) - RENT;
console.log(`  старт ${start} ₽ · максимум ≈ ${best} ₽ · «просто отсидеть» ≈ ${idle} ₽ · худшее ≈ ${worst} ₽`);
console.log(`  курс ${COURSE_PRICE} ₽ · аренда ${RENT} ₽`);
check('свобода достижима при хорошей игре', best >= COURSE_PRICE, `${best}`);
check('долг достижим при плохой игре', worst < 0, `${worst}`);
check('свобода не достаётся даром', idle < COURSE_PRICE, `${idle}`);
check('запас сверх курса умеренный (< 35 %)', best < COURSE_PRICE * 1.35, `${best}`);

// ═══════════════════ 10. шкалы

group('10. Шкалы');
for (const id of SCALE_ORDER) {
  const m = SCALE_META[id];
  check(`${id}: есть объяснение`, m.rationale.length > 60);
  check(`${id}: min < max`, m.min < m.max);
}
const moved = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) for (const k of Object.keys(c.effects?.scales ?? {})) moved.add(k);
for (const id of SCALE_ORDER) check(`шкала ${id} используется в сюжете`, moved.has(id));

// ═══════════════════ 11. финалы

group('11. Финалы');
console.log(`  якорных финалов: ${TOTAL_ENDINGS} · слотов эпилога: ${EPILOGUES.length}`);
check('финалов ≥ 50', TOTAL_ENDINGS >= 50, String(TOTAL_ENDINGS));
const eIds = new Set<string>();
for (const e of ENDINGS) {
  check(`${e.id}: уникален`, !eIds.has(e.id));
  eIds.add(e.id);
  check(`${e.id}: ≥ 3 абзаца`, e.body.length >= 3);
  check(`${e.id}: есть самораскрытие`, e.revelation.length > 40);
  check(`${e.id}: есть тег`, e.tag.length > 1);
}
const tones: Record<string, number> = {};
for (const e of ENDINGS) tones[e.tone] = (tones[e.tone] ?? 0) + 1;
console.log('  тона: ' + Object.entries(tones).map(([k, v]) => `${k}:${v}`).join(' · '));
for (const t of ['warm', 'cold', 'horror', 'meta', 'brutal', 'free', 'absurd'])
  check(`есть финалы тона «${t}»`, (tones[t] ?? 0) > 0);

const AX: Record<keyof EndingAxes, string[]> = {
  freedom: ['debt', 'stuck', 'free'],
  status: ['fired', 'operator', 'supervisor', 'promoted', 'vanished'],
  swallow: ['ignored', 'deleted', 'saved', 'merged', 'becameVoice'],
  kirill: ['notfound', 'betrayed', 'saved', 'replaced'],
  weird: ['human', 'cracked', 'systemPart', 'wolves'],
  body: ['alive', 'hurt', 'gone'],
};
function axesOk(e: (typeof ENDINGS)[number], a: EndingAxes): boolean {
  if (!e.axes) return true;
  for (const k of Object.keys(e.axes) as (keyof EndingAxes)[]) {
    const allowed = e.axes[k] as string[] | undefined;
    if (allowed && !allowed.includes(a[k] as string)) return false;
  }
  return true;
}
const reachableFlags = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes)) {
    for (const c of n.choices) for (const f of c.effects?.flags ?? []) reachableFlags.add(f);
    for (const f of n.onTimeout?.flags ?? []) reachableFlags.add(f);
  }
for (const b of Object.values(BOSSES)) {
  for (const o of [b.onSpare, b.onKill, b.onLose]) for (const f of o.effects.flags ?? []) reachableFlags.add(f);
  for (const a of b.acts) for (const f of a.effects?.flags ?? []) reachableFlags.add(f);
}
// флаги, которые ставятся напрямую из сцен и систем
for (const h of HABITS) reachableFlags.add(`habit.${h.id}`);
for (const r of RADIO) {
  reachableFlags.add(`radio.heard.${r.id}`);
  if (r.sets) reachableFlags.add(r.sets);
}
for (const f of [
  'kirill.asked', 'kirill.contact', 'horror.doorbell', 'major.looked_at_door',
  'bot.asked_alive', 'bot.trained', 'econ.rent_paid', 'codex.silence', 'codex.unanswered',
  'codex.final', 'codex.chairs', 'major.voice_found', 'major.voice_shared', 'major.voice_archive',
  'major.answered_silent', 'major.closed_silent', 'sys.updated', 'tut.codex',
])
  reachableFlags.add(f);

let combos = 0;
const winners = new Set<string>();
for (const freedom of AX.freedom)
  for (const status of AX.status)
    for (const swallow of AX.swallow)
      for (const kirill of AX.kirill)
        for (const weird of AX.weird)
          for (const body of AX.body) {
            combos++;
            const a = { freedom, status, swallow, kirill, weird, body } as EndingAxes;
            const m = ENDINGS.filter((e) => axesOk(e, a) && !e.cond).sort((x, y) => y.priority - x.priority)[0];
            if (m) winners.add(m.id);
          }
console.log(`  векторов осей: ${combos} · безусловных победителей: ${winners.size}`);
check('фолбэк срабатывает всегда', winners.size > 0);
const unreachable: string[] = [];
for (const e of ENDINGS) {
  const byAxes = winners.has(e.id);
  const byCond = !!e.cond && (e.cond.flags ?? []).every((f) => reachableFlags.has(f));
  const free = !e.axes && !e.cond;
  if (!byAxes && !byCond && !free) unreachable.push(e.id);
}
check('все финалы достижимы', unreachable.length === 0, unreachable.join(', '));
for (const k of Object.keys(AX) as (keyof EndingAxes)[])
  check(`ось «${k}» используется`, ENDINGS.some((e) => e.axes?.[k]));

// ═══════════════════ итог

console.log('\n' + '─'.repeat(56));
if (fail) {
  console.log(`\x1b[31mПРОВАЛЕНО: ${fail}\x1b[0m · пройдено: ${pass}`);
  for (const f of failures.slice(0, 40)) console.log('  ✗ ' + f);
  if (failures.length > 40) console.log(`  … и ещё ${failures.length - 40}`);
  process.exit(1);
} else {
  console.log(`\x1b[32mВСЕ ПРОВЕРКИ ПРОЙДЕНЫ: ${pass}\x1b[0m`);
}
