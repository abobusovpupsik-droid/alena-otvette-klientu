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
import { QUIRKS, WEIRD_LINES } from '../src/data/archetypes';
import { PROBLEMS, SYMPTOMS } from '../src/data/problems';
import { TOOLS } from '../src/sim/tools';
import { career, CHALLENGES, RANKS } from '../src/sim/career';
import { BOSSES } from '../src/bosses/defs';
import { PATTERNS } from '../src/bosses/patterns';
import { HORROR_SCENES } from '../src/horror/triggers';
import { COMFORT_SCENES } from '../src/comfort/scenes';
import { CLIENTS } from '../src/data/clients';
import { SCALE_META, SCALE_ORDER, initialScales } from '../src/narrative/scales';
import { beginNightPool, generateTicket, ticketsForNight } from '../src/sim/generator';
import { roster } from '../src/sim/roster';
import { Bag } from '../src/sim/bag';
import { personaSpace } from '../src/sim/persona';
import { COMPS, CRACKS, gendered, hasGenderMarks, HOOKS, STAKES, TELLS, TEMPERS, VOICES } from '../src/data/personas';
import { SPECIALS, specialsForNight } from '../src/sim/specials';
import { APPROACHES, COMMIT, DUOS, approach, emptyTally } from '../src/sim/approach';
import { ADMIT_REPLY, EXPLAIN_REPLY, INTERJECTIONS, TALK_LABEL, TALK_POOLS, type TalkMode } from '../src/data/talk';
import { admitPower, explainPower, pickTalk } from '../src/sim/talkpick';
import { makePersona } from '../src/sim/persona';
import { STATIONS } from '../src/sim/stations';
import { IDEAS } from '../src/sim/ideas';
import { APPROACH_SCENES } from '../src/horror/approach-scenes';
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

beginNightPool(new Rng(4242), 3);
const a1 = generateTicket(new Rng(4242), 3, 1);
beginNightPool(new Rng(4242), 3);
const a2 = generateTicket(new Rng(4242), 3, 1);
check('генератор детерминирован по сиду', JSON.stringify(a1.opening) === JSON.stringify(a2.opening));

// ═══════════════════ 4b. состав смены не повторяется

group('4b. Состав смены');

check(`манер речи ≥ 12`, VOICES.length >= 12, String(VOICES.length));
check(`характеров ≥ 10`, TEMPERS.length >= 10, String(TEMPERS.length));
check(`обстоятельств ≥ 14`, STAKES.length >= 14, String(STAKES.length));
check(`уровней знаний ≥ 4`, COMPS.length >= 4, String(COMPS.length));
check(`присказок ≥ 12`, TELLS.length >= 12, String(TELLS.length));
check(`личных деталей ≥ 20`, HOOKS.length >= 20, String(HOOKS.length));
check(
  `различимых людей ≥ 8000`,
  personaSpace() >= 8000,
  personaSpace().toLocaleString('ru-RU'),
);
console.log(`  пространство персонажей: ${personaSpace().toLocaleString('ru-RU')} сочетаний осей`);

const PROBE_LINE = 'Интернет не работает уже третий час, я проверил роутер.';
for (const v of VOICES) {
  check(`манера ${v.id}: есть приветствие, благодарность и отказ`, v.greet.length >= 2 && v.thanks.length >= 2 && v.angry.length >= 2);
  const sample = v.apply(PROBE_LINE);
  check(`манера ${v.id}: преобразование не ломает строку`, sample.length > 10, sample.slice(0, 40));
}
// «закрой подписи»: если две манеры дают одну строку, одна из них лишняя
let voiceClashes = 0;
for (let a = 0; a < VOICES.length; a++)
  for (let b3 = a + 1; b3 < VOICES.length; b3++) {
    const sa = VOICES[a].apply(PROBE_LINE);
    const sb = VOICES[b3].apply(PROBE_LINE);
    const same = sa === sb && VOICES[a].greet[0] === VOICES[b3].greet[0];
    if (same) voiceClashes++;
    check(`${VOICES[a].id} ↔ ${VOICES[b3].id}: речь различима без подписи`, !same);
  }
check('ни одна пара манер не звучит одинаково', voiceClashes === 0, String(voiceClashes));

// трещина обязана существовать для каждого нрава и противоречить ему
check(`трещин ≥ 10`, CRACKS.length >= 10, String(CRACKS.length));
for (const tp of TEMPERS) {
  const fit = CRACKS.filter((c) => c.forTemper.includes(tp.id));
  check(`нрав ${tp.id}: есть противоречие под давлением`, fit.length >= 1, String(fit.length));
}
for (const c of CRACKS) {
  check(`трещина ${c.id}: реплика длиннее тридцати знаков`, c.line.length > 30);
  check(`трещина ${c.id}: что-то меняет`, c.trust !== 0 || c.patience !== 0);
}
for (const tp of TEMPERS) {
  check(`нрав ${tp.id}: ≥ 3 реплики`, tp.filler.length >= 3);
  check(`нрав ${tp.id}: терпение в разумных рамках`, tp.patience >= 50 && tp.patience <= 160, String(tp.patience));
  check(`нрав ${tp.id}: расход терпения 0.5–2`, tp.drain >= 0.5 && tp.drain <= 2, String(tp.drain));
}
// нажим должен работать по-разному: иначе ось ничего не меняет
check('есть нравы, на которых нажим помогает', TEMPERS.filter((t2) => t2.press > 1).length >= 2);
check('есть нравы, на которых нажим всё рушит', TEMPERS.filter((t2) => t2.press < 0).length >= 3);
check('есть нравы, с которыми тепло окупается', TEMPERS.filter((t2) => t2.warmth >= 1.2).length >= 4);
for (const st2 of STAKES) {
  check(`ставка ${st2.id}: ≥ 2 формулировки`, st2.lines.length >= 2);
  check(`ставка ${st2.id}: множители в рамках`, st2.patienceMul >= 0.5 && st2.patienceMul <= 2 && st2.payMul >= 0.5 && st2.payMul <= 2);
}
// уровень знаний обязан менять правила, а не только слова
check('есть абонент, чьим показаниям нельзя верить', COMPS.some((c2) => c2.fog >= 0.7));
check('есть абонент, чьим показаниям можно верить', COMPS.some((c2) => c2.fog <= 0.1));

// ── род: женщина не должна говорить о себе в мужском роде
check('разметка рода разворачивается в мужскую форму', gendered('я переехал{|а} сюда', false) === 'я переехал сюда');
check('разметка рода разворачивается в женскую форму', gendered('я переехал{|а} сюда', true) === 'я переехала сюда');
check('разметка с заменой корня работает', gendered('я вы{шел|шла} на пенсию', true) === 'я вышла на пенсию');
check('строка без разметки не меняется', gendered('интернета нет', true) === 'интернета нет');

const GENDER_CORPUS: [string, string[]][] = [
  ['привычки нрава', TEMPERS.flatMap((t3) => t3.filler)],
  ['обстоятельства', STAKES.flatMap((s3) => s3.lines)],
  ['непонимание', COMPS.flatMap((c3) => c3.confuse.concat(c3.tip ?? []))],
  ['трещины', CRACKS.map((c3) => c3.line)],
  ['детали жизни', HOOKS],
  ['приветствия', VOICES.flatMap((v2) => v2.greet.concat(v2.thanks, v2.angry))],
  ['причуды', QUIRKS],
  ['особые звонки', SPECIALS.flatMap((s3) => s3.intro)],
];
for (const [label, lines] of GENDER_CORPUS) {
  for (const l of lines) {
    for (const f of [false, true]) {
      const out = gendered(l, f);
      check(`${label}: разметка снята полностью`, !hasGenderMarks(out), out.slice(0, 50));
    }
  }
}
// и ни одна реплика, уходящая игроку, не содержит фигурных скобок
let markLeaks = 0;
roster.wipe();
roster.beginRun(90210);
for (let seed = 1; seed <= 150; seed++) {
  const rng = new Rng(seed * 2654435761);
  const night = (seed % NIGHTS) + 1;
  beginNightPool(rng, night);
  const t3 = generateTicket(rng, night, seed);
  const all = t3.opening.concat(t3.thanks, t3.angry, t3.shrug, t3.hook, t3.persona.crack.line);
  for (const line of all) if (line.includes('{') || line.includes('}')) markLeaks++;
}
roster.endRun();
roster.wipe();
check('ни в одной сгенерированной реплике не осталось разметки', markLeaks === 0, String(markLeaks));

// ── главное: два прогона подряд не дают одних и тех же людей
function simulateRun(seedBase: number, nights = 4): { personas: Set<string>; names: Set<string>; problems: Set<string> } {
  const personas = new Set<string>();
  const names = new Set<string>();
  const problems = new Set<string>();
  roster.beginRun(seedBase);
  for (let n = 1; n <= nights; n++) {
    const rng = new Rng(seedBase + n * 104729);
    beginNightPool(rng, n);
    for (let i = 0; i < 6; i++) {
      const t2 = generateTicket(rng, n, i);
      personas.add(t2.persona.key);
      names.add(t2.name);
      problems.add(t2.problem.id);
    }
  }
  roster.endRun();
  return { personas, names, problems };
}

const runA = simulateRun(1001);
const runB = simulateRun(2002);
const runC = simulateRun(3003);

const sharedPersona = [...runB.personas].filter((k) => runA.personas.has(k));
const sharedNames = [...runB.names].filter((k) => runA.names.has(k));
check(
  'второй прогон не повторяет ни одного человека первого',
  sharedPersona.length === 0,
  sharedPersona.slice(0, 3).join(', ') || 'совпадений нет',
);
check(
  'второй прогон не повторяет ни одного имени первого',
  sharedNames.length === 0,
  sharedNames.slice(0, 3).join(', ') || 'совпадений нет',
);
const sharedBC = [...runC.personas].filter((k) => runB.personas.has(k));
check(
  'третий прогон не повторяет второй',
  sharedBC.length === 0,
  sharedBC.slice(0, 3).join(', ') || 'совпадений нет',
);
console.log(
  `  прогон A: ${runA.personas.size} человек · B: ${runB.personas.size} · C: ${runC.personas.size}; ` +
    `пересечение A∩B: ${sharedPersona.length}, B∩C: ${sharedBC.length}`,
);
// неисправности тоже должны смениться, но тут пул конечный — требуем сдвиг, не ноль
const probOverlap = [...runB.problems].filter((p) => runA.problems.has(p)).length;
check(
  'набор неисправностей второго прогона заметно другой',
  probOverlap <= Math.ceil(runA.problems.size * 0.5),
  `${probOverlap} из ${runA.problems.size}`,
);

// внутри одной ночи люди тоже не повторяются
roster.wipe();
roster.beginRun(777);
const oneNight = new Set<string>();
const rngN = new Rng(555);
beginNightPool(rngN, 5);
for (let i = 0; i < 8; i++) oneNight.add(generateTicket(rngN, 5, i).persona.key);
check('в одной ночи 8 обращений дают 8 разных людей', oneNight.size === 8, String(oneNight.size));
roster.endRun();
roster.wipe();

// мешок без возврата: 7 заходов по 7 элементов не дают засух
const testBag = new Bag([1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: String(n) })), { key: (x) => x.id });
const drawn: string[] = [];
const bagRng = new Rng(31337);
for (let i = 0; i < 7; i++) drawn.push(testBag.take(bagRng)!.id);
check('мешок без возврата выдаёт все 7 значений за 7 заходов', new Set(drawn).size === 7, drawn.join(''));

// особые звонки
check(`особых звонков ≥ 10`, SPECIALS.length >= 10, String(SPECIALS.length));
for (const sp2 of SPECIALS) {
  check(`особый ${sp2.id}: меняет хотя бы одно правило`, Object.keys(sp2.rules).length >= 1);
  check(`особый ${sp2.id}: есть реплики завязки`, sp2.intro.length >= 2);
  check(`особый ${sp2.id}: название для разбора`, sp2.title.length >= 4);
}
const ruleKeys = new Set(SPECIALS.flatMap((s2) => Object.keys(s2.rules)));
check('особые звонки ломают ≥ 8 разных правил', ruleKeys.size >= 8, String(ruleKeys.size));
check('первая ночь без особых звонков', specialsForNight(1) === 0);
check('к седьмой ночи особых больше', specialsForNight(7) >= 2, String(specialsForNight(7)));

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
// часть сцен приходит не из реплик, а сама — когда напряжение высокое
const SELF_TRIGGERED = ['window', 'thanks', 'silence', 'smoke', 'arsen_food', 'nothing_happens', 'sveta_tip', 'tea'];
check('все комфорт-сцены задействованы', Object.keys(COMFORT_SCENES).every((k) => cT.has(k) || SELF_TRIGGERED.includes(k)));
check('передышек, приходящих самих, ≥ 5', SELF_TRIGGERED.filter((k) => !!COMFORT_SCENES[k]).length >= 5);
check('комфорт-сцен всего ≥ 9', Object.keys(COMFORT_SCENES).length >= 9, String(Object.keys(COMFORT_SCENES).length));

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

// ═══════════════════ 7f1. Подходы, эфир и замыслы

group('7f1. Подходы к работе');
check(`подходов 5`, APPROACHES.length === 5, String(APPROACHES.length));
const appIds = new Set<string>();
for (const a of APPROACHES) {
  check(`подход ${a.id}: id уникален`, !appIds.has(a.id));
  appIds.add(a.id);
  check(`подход ${a.id}: Света называет его живой фразой`, a.named.length > 60, String(a.named.length));
  check(`подход ${a.id}: есть выгода и есть цена`, a.perk.length > 20 && a.cost.length > 20);
  check(`подход ${a.id}: правила что-то меняют`, Object.keys(a.rules).length >= 3, String(Object.keys(a.rules).length));
  check(`подход ${a.id}: две свои хоррор-сцены`, a.horror.length === 2);
  for (const h of a.horror) check(`сцена ${h} существует`, typeof APPROACH_SCENES[h] === 'function');
  check(`подход ${a.id}: открывает пункт Свода`, !!a.clause && !!cx.clause(a.clause), a.clause ?? '—');
  check(`подход ${a.id}: ставит флаг`, a.flag.startsWith('app.'));
}
// у каждого подхода есть и плюс, и минус в числах — иначе один будет лучшим
for (const a of APPROACHES) {
  const r = a.rules;
  const up = [r.kpiMul, r.trustMul, r.payMul].filter((x) => x !== undefined && x > 1).length;
  const down = [r.kpiMul, r.trustMul, r.payMul, r.stressMul].filter((x) => x !== undefined && x < 1).length;
  const special = [r.freeHint, r.tail, r.fade, r.selfSolve, r.rewrite, r.audit, r.returns].filter(Boolean).length;
  check(`подход ${a.id}: обмен, а не чистая выгода`, (up > 0 || special > 0) && (down > 0 || special > 0));
}
// подход выводится из поведения, а не выбирается
{
  const t = emptyTally();
  t.handled = 10;
  t.codexOpens = 8;
  t.byBook = 4;
  const best = APPROACHES.reduce((a2, b2) => (b2.score(t) > a2.score(t) ? b2 : a2));
  check('десять обращений со Сводом дают «По Своду»', best.id === 'codex', best.id);
}
{
  const t = emptyTally();
  t.handled = 10;
  t.warm = 7;
  t.hooks = 5;
  const best = APPROACHES.reduce((a2, b2) => (b2.score(t) > a2.score(t) ? b2 : a2));
  check('разговоры по душам дают «По-человечески»', best.id === 'human', best.id);
}
{
  const t = emptyTally();
  t.handled = 10;
  t.snap = 8;
  const best = APPROACHES.reduce((a2, b2) => (b2.score(t) > a2.score(t) ? b2 : a2));
  check('ответы с двух проверок дают «На скорость»', best.id === 'fast', best.id);
}
{
  const t = emptyTally();
  t.handled = 10;
  t.dodge = 6;
  t.dropped = 3;
  const best = APPROACHES.reduce((a2, b2) => (b2.score(t) > a2.score(t) ? b2 : a2));
  check('эскалации и уходы дают «Тихо»', best.id === 'quiet', best.id);
}
{
  const t = emptyTally();
  t.handled = 10;
  t.cash = 2;
  const best = APPROACHES.reduce((a2, b2) => (b2.score(t) > a2.score(t) ? b2 : a2));
  check('взятые деньги дают «Себе»', best.id === 'self', best.id);
}
// ровная игра не должна вешать ярлык
{
  approach.reset();
  approach.tally = { ...emptyTally(), handled: 12, warm: 1, codexOpens: 1, snap: 1, dodge: 1 };
  const got = approach.settle(2);
  check('ровная игра не присваивает подход насильно', got === null, got ? got.id : 'нет');
  approach.reset();
}
// сцены подхода должны существовать все и быть разными
const sceneIds = Object.keys(APPROACH_SCENES);
check(`сцен подходов ${sceneIds.length}`, sceneIds.length === 10, String(sceneIds.length));
check('каждая сцена принадлежит ровно одному подходу', new Set(APPROACHES.flatMap((a) => a.horror)).size === 10);

group('7f1a. Связки и переучивание');
check(`связок ≥ 6`, DUOS.length >= 6, String(DUOS.length));
const duoIds = new Set<string>();
const duoPairs = new Set<string>();
for (const d of DUOS) {
  check(`связка ${d.id}: id уникален`, !duoIds.has(d.id));
  duoIds.add(d.id);
  const key = [...d.pair].sort().join('+');
  check(`связка ${d.id}: пара уникальна`, !duoPairs.has(key), key);
  duoPairs.add(key);
  check(`связка ${d.id}: обе половины — существующие подходы`, d.pair.every((x) => APPROACHES.some((a) => a.id === x)));
  check(`связка ${d.id}: Света объясняет живой фразой`, d.named.length > 80, String(d.named.length));
  check(`связка ${d.id}: есть дар и есть цена`, d.gift.length > 20 && d.cost.length > 20);
  check(`связка ${d.id}: даёт новое правило, а не два старых`, Object.keys(d.rules).length >= 2);
  check(`связка ${d.id}: ставит флаг`, d.flag.startsWith('duo.'));
}
// вклад меряется в каждую манеру своей меркой
for (const a of APPROACHES) check(`у манеры ${a.id} есть мера вклада`, typeof COMMIT[a.id] === 'function');
{
  const pure = { ...emptyTally(), handled: 10, codexOpens: 8 };
  check('мера вклада видит свою сторону', COMMIT.codex(pure) > 0.5, String(COMMIT.codex(pure).toFixed(2)));
  check('мера вклада не засчитывает чужую сторону', COMMIT.human(pure) < 0.1, String(COMMIT.human(pure).toFixed(2)));
}

// у связки должно быть собственное правило, которого нет у одиночных подходов
const SOLO_KEYS = new Set(APPROACHES.flatMap((a) => Object.keys(a.rules)));
for (const d of DUOS) {
  const fresh = Object.keys(d.rules).filter((k) => !SOLO_KEYS.has(k));
  check(`связка ${d.id}: приносит механику, которой нет поодиночке`, fresh.length >= 1, fresh.join(','));
}
// связка не складывается из «понемногу отовсюду»
{
  approach.reset();
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14, byBook: 6 };
  approach.settle(2);
  check('основной подход определился', approach.current?.id === 'codex', approach.current?.id ?? '—');
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14, byBook: 6, warm: 1, explained: 1 };
  check('слабый вклад во вторую ось связку не даёт', approach.settleDuo(4) === null);
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14, byBook: 6, warm: 7, hooks: 5, admitted: 3 };
  const d = approach.settleDuo(4);
  check('настоящий вклад в обе оси даёт связку', d?.id === 'translator', d?.id ?? 'нет');
  approach.reset();
}
// связка не открывается раньше четвёртой ночи
{
  approach.reset();
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14, warm: 9, hooks: 6, admitted: 5 };
  approach.settle(2);
  check('до четвёртой ночи связки нет', approach.settleDuo(3) === null);
  approach.reset();
}
// переучивание: предлагается только при явном развороте и только раз
{
  approach.reset();
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14 };
  approach.settle(2);
  check('без разворота переучивание не предлагают', approach.canRetrain(4) === null);
  approach.tally = { ...emptyTally(), handled: 20, cash: 7 };
  const to = approach.canRetrain(4);
  check('при явном развороте переучивание предлагают', to?.id === 'self', to?.id ?? 'нет');
  if (to) approach.retrain(to);
  check('после переучивания счётчики обнулены', approach.tally.cash === 0, String(approach.tally.cash));
  approach.tally = { ...emptyTally(), handled: 20, codexOpens: 14 };
  check('переучивание даётся один раз', approach.canRetrain(5) === null);
  approach.reset();
}

group('7f1b. Ночной эфир');
check(`станций ≥ 5`, STATIONS.length >= 5, String(STATIONS.length));
const stIds = new Set<string>();
for (const s2 of STATIONS) {
  check(`станция ${s2.id}: id уникален`, !stIds.has(s2.id));
  stIds.add(s2.id);
  check(`станция ${s2.id}: есть частота и название`, s2.dial.length >= 4 && s2.name.length >= 5);
  check(`станция ${s2.id}: ≥ 2 реплики эфира`, s2.ident.length >= 2);
  check(`станция ${s2.id}: обмен описан словами`, s2.trade.includes(' но ') || s2.trade.includes(', а '), s2.trade);
  check(`станция ${s2.id}: что-то меняет`, Object.keys(s2.mods).length >= 1);
}
// ни одна станция не должна быть бесплатно лучшей
for (const s2 of STATIONS) {
  const m = s2.mods;
  const good =
    (m.stressMul !== undefined && m.stressMul < 1) ||
    (m.payMul ?? 1) > 1 ||
    (m.kpiMul ?? 1) > 1 ||
    (m.trustBonus ?? 0) > 0 ||
    !!m.forecast ||
    (m.clarity !== undefined && m.clarity < 1);
  const bad =
    (m.weirdMul ?? 1) > 1 ||
    (m.stressMul ?? 1) > 1 ||
    (m.typeSpeed ?? 1) > 1 ||
    !!m.muffle ||
    !!m.roomLoud;
  check(`станция ${s2.id}: даёт и отнимает`, good && bad, `+${good} −${bad}`);
}
check('«между станциями» открывается не с первой ночи', (STATIONS.find((s2) => s2.id === 'noise')?.fromNight ?? 1) >= 2);

group('7f1b2. Способы разговора');
const MODES: TalkMode[] = ['warm', 'joke', 'press', 'explain', 'admit'];
check(`способов разговора ${MODES.length}`, MODES.length === 5);
for (const m of MODES) {
  const pool = TALK_POOLS[m];
  check(`«${TALK_LABEL[m]}»: ≥ 10 реплик`, pool.length >= 10, String(pool.length));
  check(`«${TALK_LABEL[m]}»: есть реплики под конкретный нрав`, pool.some((l) => l.temper), '');
  const seen = new Set<string>();
  for (const l of pool) {
    check(`«${TALK_LABEL[m]}»: реплика не дублируется`, !seen.has(l.text), l.text.slice(0, 30));
    seen.add(l.text);
    check(`«${TALK_LABEL[m]}»: реплика длиннее 20 знаков`, l.text.length > 20, l.text);
    if (l.temper) for (const t4 of l.temper) check(`нрав «${t4}» существует`, TEMPERS.some((x) => x.id === t4), t4);
    if (l.stake) for (const s4 of l.stake) check(`обстоятельство «${s4}» существует`, STAKES.some((x) => x.id === s4), s4);
    if (l.comp) for (const c4 of l.comp) check(`уровень «${c4}» существует`, COMPS.some((x) => x.id === c4), c4);
  }
}
console.log(`  реплик Алёны: ${MODES.reduce((n2, m) => n2 + TALK_POOLS[m].length, 0)} · вставок абонента: ${INTERJECTIONS.length}`);
// у каждого нрава должен быть свой ответ на «Объяснить» и «Признаться»
for (const tp2 of TEMPERS) {
  check(`нрав ${tp2.id}: отвечает на «Объяснить»`, (EXPLAIN_REPLY[tp2.id]?.length ?? 0) >= 2, tp2.id);
  check(`нрав ${tp2.id}: отвечает на «Признаться»`, (ADMIT_REPLY[tp2.id]?.length ?? 0) >= 2, tp2.id);
}
// «Признаться» обязано быть настоящим риском
{
  const dummy = (id: string) => ({ temper: { id } }) as never;
  const good = TEMPERS.filter((t4) => admitPower(dummy(t4.id)) > 1).length;
  const bad = TEMPERS.filter((t4) => admitPower(dummy(t4.id)) < 0).length;
  check('«Признаться» на одних работает, на других рушит', good >= 5 && bad >= 2, `+${good} −${bad}`);
  const strong = TEMPERS.filter((t4) => explainPower(dummy(t4.id)) > 1).length;
  const weak = TEMPERS.filter((t4) => explainPower(dummy(t4.id)) < 1).length;
  check('«Объяснить» тоже не универсально', strong >= 3 && weak >= 2, `+${strong} −${weak}`);
}
// подбор реплики действительно зависит от собеседника
{
  const rngA = new Rng(10203);
  beginNightPool(rngA, 4);
  const p1 = makePersona(rngA, 4);
  const p2 = makePersona(rngA, 4);
  const lines1 = new Set<string>();
  const lines2 = new Set<string>();
  for (let i = 0; i < 40; i++) {
    lines1.add(pickTalk('warm', p1, new Rng(i * 7 + 1), 4));
    lines2.add(pickTalk('warm', p2, new Rng(i * 7 + 1), 4));
  }
  check('у «Поддержать» широкий разброс', lines1.size >= 6, String(lines1.size));
  check('разным людям говорят разное', [...lines1].some((l) => !lines2.has(l)) || p1.temper.id === p2.temper.id);
}

group('7f1c. Замыслы');
check(`замыслов ≥ 20`, IDEAS.length >= 20, String(IDEAS.length));
const ideaIds = new Set<string>();
for (const i of IDEAS) {
  check(`замысел ${i.id}: уникален`, !ideaIds.has(i.id));
  ideaIds.add(i.id);
  check(`замысел ${i.id}: записан как мысль, а не как пункт`, i.text.startsWith('замысел:'), i.text.slice(0, 20));
  check(`замысел ${i.id}: длиннее 60 знаков`, i.text.length > 60, String(i.text.length));
  check(`замысел ${i.id}: условие не падает`, (() => { try { i.when(); return true; } catch { return false; } })());
}

group('7f1d. Противоходы происшествиям');
const withCounter = EVENTS.filter((e) => e.counter);
check(`у происшествий есть рычаги (≥ 5)`, withCounter.length >= 5, String(withCounter.length));
for (const e of withCounter) {
  const c = e.counter!;
  check(`${e.id}: условие объяснено по-человечески`, c.hint.length > 40, String(c.hint.length));
  check(`${e.id}: есть текст отбоя`, c.done.length > 15);
  check(`${e.id}: порог достижим за ночь`, c.need >= 2 && c.need <= 9, String(c.need));
}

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
// подходы и их сцены ставят свои флаги
for (const a of APPROACHES) {
  reachableFlags.add(a.flag);
  for (const h of a.horror) reachableFlags.add(`scene.${h}`);
}
for (const f of [
  'human.tookall', 'human.shut', 'codex.signed', 'codex.coauthor', 'codex.erased',
  'codex.dated', 'op7.traced', 'voice.ahead', 'voice.typed', 'tail.reopened',
  'counter.people', 'fade.saw', 'unread.gap', 'counted.who', 'cash.returned',
  'cash.deal', 'weird50',
])
  reachableFlags.add(f);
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
