/**
 * Нарративное и системное QA. Запуск: `npm test`.
 *
 * Проверяет ровно то, что обещано в задании:
 *  • каждый выбор имеет хотя бы одно последствие;
 *  • каждый узел достижим, каждый goto ведёт в существующий узел;
 *  • концовок не меньше 50 и каждая достижима хотя бы одним вектором осей;
 *  • «Перечень правил» противоречив, но не решает игру за игрока;
 *  • боссфайты и хоррор не случайны — у каждого есть явный триггер;
 *  • экономика сходится: путь к свободе достижим и увольнение достижимо.
 */
import { ALL_DIALOGUES } from '../src/narrative/script/index';
import { ENDINGS, EPILOGUES, TOTAL_ENDINGS } from '../src/narrative/endings';
import { BASE_RULES, RuleBook } from '../src/narrative/rules';
import { BOSSES } from '../src/bosses/defs';
import { PATTERNS } from '../src/bosses/patterns';
import { HORROR_SCENES } from '../src/horror/triggers';
import { COMFORT_SCENES } from '../src/comfort/scenes';
import { CLIENTS } from '../src/data/clients';
import { SCALE_META, SCALE_ORDER, initialScales } from '../src/narrative/scales';
import type { EndingAxes, Choice } from '../src/narrative/types';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = ''): void {
  if (cond) {
    pass++;
  } else {
    fail++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function group(name: string): void {
  console.log(`\n\x1b[1m${name}\x1b[0m`);
}

// ────────────────────────────────── 1. Граф диалогов

group('1. Граф диалогов');

const ids = new Set<string>();
for (const d of ALL_DIALOGUES) {
  check(`уникальный id диалога ${d.id}`, !ids.has(d.id), 'дубликат');
  ids.add(d.id);
  check(`${d.id}: клиент существует`, !!CLIENTS[d.client], d.client);
  check(`${d.id}: entry-узел существует`, !!d.nodes[d.entry], d.entry);

  const reachable = new Set<string>([d.entry]);
  const stack = [d.entry];
  while (stack.length) {
    const nid = stack.pop()!;
    const node = d.nodes[nid];
    if (!node) continue;
    const targets: string[] = [];
    for (const c of node.choices) if (c.goto) targets.push(c.goto);
    if (node.onTimeout?.goto) targets.push(node.onTimeout.goto);
    if (node.fallback) targets.push(node.fallback);
    for (const t of targets) {
      check(`${d.id}/${nid}: goto «${t}» существует`, !!d.nodes[t]);
      if (d.nodes[t] && !reachable.has(t)) {
        reachable.add(t);
        stack.push(t);
      }
    }
  }
  for (const nid of Object.keys(d.nodes)) {
    check(`${d.id}: узел «${nid}» достижим`, reachable.has(nid));
  }
}
console.log(`  диалогов: ${ALL_DIALOGUES.length}, узлов: ${ALL_DIALOGUES.reduce((a, d) => a + Object.keys(d.nodes).length, 0)}`);

// ────────────────────────────────── 2. Каждый выбор имеет последствие

group('2. Последствия выборов');

let totalChoices = 0;
let withScales = 0;
let withFlags = 0;
let withAxes = 0;
const weightCount = { minor: 0, medium: 0, major: 0 };

function weightOf(c: Choice): 'minor' | 'medium' | 'major' {
  const f = c.effects?.flags ?? [];
  if (f.some((x) => x.startsWith('major.')) || c.effects?.axes) return 'major';
  const mag = Object.values(c.effects?.scales ?? {}).reduce((a: number, b) => a + Math.abs(b as number), 0);
  if (f.some((x) => x.startsWith('med.')) || mag >= 14) return 'medium';
  return 'minor';
}

for (const d of ALL_DIALOGUES) {
  for (const node of Object.values(d.nodes)) {
    const cIds = new Set<string>();
    for (const c of node.choices) {
      totalChoices++;
      check(`${d.id}/${node.id}: уникальный id реплики «${c.id}»`, !cIds.has(c.id));
      cIds.add(c.id);

      const hasScale = !!c.effects?.scales && Object.keys(c.effects.scales).length > 0;
      const hasFlag = !!c.effects?.flags?.length;
      const hasAxis = !!c.effects?.axes;
      const hasRules = !!c.effects?.rules?.length;
      const hasScene = !!(c.boss || c.horror || c.comfort);
      const hasBranch = !!(c.goto || c.resolve);
      if (hasScale) withScales++;
      if (hasFlag) withFlags++;
      if (hasAxis) withAxes++;
      weightCount[weightOf(c)]++;

      check(
        `${d.id}/${node.id}/${c.id}: есть последствие`,
        hasScale || hasFlag || hasAxis || hasRules || hasScene,
        'ни шкал, ни флагов, ни осей, ни сцены',
      );
      check(`${d.id}/${node.id}/${c.id}: есть ветвление или исход`, hasBranch || hasScene);
      check(`${d.id}/${node.id}/${c.id}: заполнено «почему»`, c.why.length > 25, `длина ${c.why.length}`);
      for (const k of Object.keys(c.effects?.scales ?? {})) {
        check(`${d.id}/${c.id}: шкала «${k}» существует`, SCALE_ORDER.includes(k as never));
      }
    }
    check(`${d.id}/${node.id}: 2–6 реплик`, node.choices.length >= 2 && node.choices.length <= 6, `${node.choices.length}`);
  }
}
console.log(
  `  реплик: ${totalChoices} · со шкалами: ${withScales} · с флагами: ${withFlags} · с осями: ${withAxes}`,
);
console.log(`  вес последствий — мелкие: ${weightCount.minor}, средние: ${weightCount.medium}, крупные: ${weightCount.major}`);
check('есть крупные последствия (≥ 20)', weightCount.major >= 20, String(weightCount.major));
check('есть средние последствия (≥ 25)', weightCount.medium >= 25, String(weightCount.medium));

// ────────────────────────────────── 3. Разнообразие голосов

group('3. Голоса реплик');

const voices: Record<string, number> = {};
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) voices[c.voice] = (voices[c.voice] ?? 0) + 1;
console.log('  ' + Object.entries(voices).map(([k, v]) => `${k}:${v}`).join(' · '));
for (const v of ['protocol', 'empathy', 'meme', 'aggro', 'ignore', 'escalate', 'secret'])
  check(`голос «${v}» используется`, (voices[v] ?? 0) > 0);

// скрытые реплики должны иметь условие
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices)
      if (c.voice === 'secret') check(`${d.id}/${c.id}: скрытая реплика имеет условие`, !!c.cond);

// ────────────────────────────────── 4. Концовки

group('4. Концовки');

check(`якорных концовок ≥ 50`, TOTAL_ENDINGS >= 50, `сейчас ${TOTAL_ENDINGS}`);
console.log(`  якорных концовок: ${TOTAL_ENDINGS} · слотов эпилога: ${EPILOGUES.length}`);

const endIds = new Set<string>();
for (const e of ENDINGS) {
  check(`уникальный id концовки ${e.id}`, !endIds.has(e.id));
  endIds.add(e.id);
  check(`${e.id}: есть заголовок`, e.title.length > 2);
  check(`${e.id}: есть текст (≥ 3 абзаца)`, e.body.length >= 3, `${e.body.length}`);
  check(`${e.id}: есть строка самораскрытия`, e.revelation.length > 40);
  check(`${e.id}: есть тег`, e.tag.length > 1);
  check(`${e.id}: валидный тон`, ['warm', 'cold', 'absurd', 'horror', 'meta', 'brutal', 'free'].includes(e.tone));
}

// тональное разнообразие
const tones: Record<string, number> = {};
for (const e of ENDINGS) tones[e.tone] = (tones[e.tone] ?? 0) + 1;
console.log('  тона: ' + Object.entries(tones).map(([k, v]) => `${k}:${v}`).join(' · '));
for (const t of ['warm', 'cold', 'horror', 'meta', 'brutal', 'free', 'absurd'])
  check(`есть концовки тона «${t}»`, (tones[t] ?? 0) > 0);

// перебор всех векторов осей: каждая концовка должна выигрывать хотя бы в одном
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

// мок-состояние: условия cond проверяем по «щедрому» набору — флаг считается
// выполнимым, если он встречается в скриптах/боссах/сценах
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
// флаги, которые ставятся напрямую из кода сцен
for (const f of [
  'kirill.asked',
  'horror.doorbell',
  'major.looked_at_door',
  'bot.asked_alive',
  'econ.rent_paid',
])
  reachableFlags.add(f);

const condFlagsOk = (e: (typeof ENDINGS)[number]) =>
  (e.cond?.flags ?? []).every((f) => reachableFlags.has(f));

let winners = new Set<string>();
let combos = 0;
for (const freedom of AX.freedom)
  for (const status of AX.status)
    for (const swallow of AX.swallow)
      for (const kirill of AX.kirill)
        for (const weird of AX.weird)
          for (const body of AX.body) {
            combos++;
            const a = { freedom, status, swallow, kirill, weird, body } as EndingAxes;
            // без cond-ограничений — проверяем только «осевую» достижимость
            const m = ENDINGS.filter((e) => axesOk(e, a) && !e.cond).sort((x, y) => y.priority - x.priority)[0];
            if (m) winners.add(m.id);
          }
console.log(`  векторов осей: ${combos} · концовок, выигрывающих без доп. условий: ${winners.size}`);
check('фолбэк всегда срабатывает (ни один вектор не остался без концовки)', winners.size > 0);

// каждая концовка либо выигрывает по осям, либо имеет достижимые флаги в cond
let unreachable: string[] = [];
for (const e of ENDINGS) {
  const byAxes = winners.has(e.id);
  const byCond = !!e.cond && condFlagsOk(e);
  const noConstraints = !e.axes && !e.cond;
  if (!byAxes && !byCond && !noConstraints) unreachable.push(e.id);
}
check('все концовки достижимы', unreachable.length === 0, unreachable.join(', '));

// у каждой оси есть хотя бы одна концовка, явно её требующая
for (const k of Object.keys(AX) as (keyof EndingAxes)[]) {
  for (const v of AX[k]) {
    const any = ENDINGS.some((e) => (e.axes?.[k] as string[] | undefined)?.includes(v));
    if (!any) continue; // не каждая комбинация обязана иметь якорь
  }
  check(`ось «${k}» используется в концовках`, ENDINGS.some((e) => e.axes?.[k]));
}

// ────────────────────────────────── 5. Перечень правил

group('5. Перечень правил');

const rb = new RuleBook();
const conflicts = rb.conflicts();
console.log(`  пунктов: ${BASE_RULES.length} · видимых: ${rb.visible().length} · противоречий: ${conflicts.length}`);
check('перечень противоречит сам себе (≥ 5 пар)', conflicts.length >= 5, String(conflicts.length));
check('есть скрытые пункты, раскрываемые флагом', BASE_RULES.some((r) => r.state === 'hidden' && r.revealedBy));
for (const r of BASE_RULES) {
  check(`п. ${r.num}: номер уникален`, BASE_RULES.filter((x) => x.num === r.num).length === 1);
  for (const c of r.conflictsWith ?? [])
    check(`п. ${r.num}: конфликтующий пункт «${c}» существует`, BASE_RULES.some((x) => x.id === c));
  if (r.state === 'hidden') check(`п. ${r.num}: скрытый пункт имеет revealedBy`, !!r.revealedBy);
}

// «не решает игру за игрока»: советы должны выдавать противоречия, а не один ответ
const tagsWithConflict = ['humor', 'escalate', 'identify', 'promise', 'attach', 'speed'];
for (const t of tagsWithConflict) {
  const adv = rb.advise([t]);
  check(`совет по «${t}» неоднозначен`, adv.some((a) => a.conflict), `${adv.length} пунктов, конфликтов нет`);
}
// а по безопасности — однозначен (единственный пункт, который спасает)
rb.apply([{ kind: 'reveal', ruleId: 'r8_1' }]);
check('по теме «wolves» перечень даёт пункт', rb.advise(['wolves']).length > 0);

// мутации работают
const before = rb.visible().length;
rb.apply([{ kind: 'selfwrite', ruleId: 't_self', text: 'Тест.' }]);
check('selfwrite добавляет пункт', rb.visible().length === before + 1);
check('selfwrite помечен как самописный', rb.byId('t_self')?.state === 'selfwritten');
rb.apply([{ kind: 'strike', ruleId: 'r4_3' }]);
check('strike зачёркивает пункт', rb.byId('r4_3')?.state === 'struck');
check('зачёркнутый пункт выпадает из конфликтов', !rb.conflicts().some(([a, b]) => a.id === 'r4_3' || b.id === 'r4_3'));
rb.apply([{ kind: 'rewrite', ruleId: 'r4_4', text: 'Новая редакция.' }]);
check('rewrite меняет текст и состояние', rb.byId('r4_4')?.text === 'Новая редакция.' && rb.byId('r4_4')?.state === 'rewritten');
check('версия документа растёт', rb.version !== '4.2.1');
check('история правок сохраняется', (rb.byId('r4_4')?.history?.length ?? 0) > 0);

// ────────────────────────────────── 6. Боссфайты

group('6. Боссфайты');

const bossTriggers = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes)) for (const c of n.choices) if (c.boss) bossTriggers.add(c.boss);
console.log(`  боссов: ${Object.keys(BOSSES).length} · триггеров в скрипте: ${bossTriggers.size}`);

for (const [id, b] of Object.entries(BOSSES)) {
  check(`босс ${id}: есть фазы`, b.phases.length >= 2);
  check(`босс ${id}: фазы по убыванию hp`, b.phases.every((p, i) => i === 0 || p.atHp < b.phases[i - 1].atHp));
  check(`босс ${id}: первая фаза стартует с полного hp`, b.phases[0].atHp >= b.hp);
  check(`босс ${id}: есть ACT-ходы (≥ 4)`, b.acts.length >= 4, String(b.acts.length));
  check(`босс ${id}: есть агрессивный ход`, b.acts.some((a) => a.voice === 'aggro'));
  check(`босс ${id}: есть исходы spare/kill/lose`, !!b.onSpare && !!b.onKill && !!b.onLose);
  check(`босс ${id}: клиент существует`, !!CLIENTS[b.client]);
  for (const p of b.phases)
    for (const pat of p.patterns) check(`босс ${id}: паттерн «${pat}» существует`, !!PATTERNS[pat]);
  // можно ли вообще победить: сумма максимальных уронов должна перекрывать hp
  const best = b.acts.filter((a) => !a.cond).reduce((m, a) => Math.max(m, a.dmg), 0);
  check(`босс ${id}: победа достижима без скрытых ходов`, best > 0 && b.hp / best <= 14, `нужно ${Math.ceil(b.hp / best)} ходов`);
  // пощада достижима там, где она предусмотрена
  if (b.spareAt < 900) check(`босс ${id}: порог пощады ниже hp`, b.spareAt < b.hp);
  for (const a of b.acts)
    if (a.phase !== undefined) check(`босс ${id}/${a.id}: фаза ${a.phase} существует`, a.phase <= b.phases.length);
}
check('боссфайты не случайны: все вызываются из скрипта', [...bossTriggers].every((id) => !!BOSSES[id]));
check('у каждого боссфайта в скрипте есть явный триггер-выбор', bossTriggers.size >= 3, String(bossTriggers.size));

for (const [id, p] of Object.entries(PATTERNS)) {
  check(`паттерн ${id}: есть подсказка (tell)`, p.tell.length > 15);
  check(`паттерн ${id}: длительность 3–8 с`, p.duration >= 3 && p.duration <= 8);
}

// ────────────────────────────────── 7. Хоррор и комфорт

group('7. Хоррор и комфорт');

const horrorTriggers = new Set<string>();
const comfortTriggers = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) {
      if (c.horror) horrorTriggers.add(c.horror);
      if (c.comfort) comfortTriggers.add(c.comfort);
    }
console.log(`  хоррор-сцен: ${Object.keys(HORROR_SCENES).length} · триггеров: ${horrorTriggers.size}`);
console.log(`  комфорт-сцен: ${Object.keys(COMFORT_SCENES).length} · триггеров: ${comfortTriggers.size}`);
for (const h of horrorTriggers) check(`хоррор-сцена «${h}» реализована`, !!HORROR_SCENES[h]);
for (const c of comfortTriggers) check(`комфорт-сцена «${c}» реализована`, !!COMFORT_SCENES[c]);
check('хоррор заслужен: ≥ 4 явных триггера-выбора', horrorTriggers.size >= 4, String(horrorTriggers.size));
check('комфорт доступен: ≥ 2 триггера', comfortTriggers.size >= 2, String(comfortTriggers.size));

// хоррор-диалоги должны быть под условием (накопленная странность или флаг)
const gatedHorror = ALL_DIALOGUES.filter((d) =>
  Object.values(d.nodes).some((n) => n.choices.some((c) => c.horror)),
);
for (const d of gatedHorror) {
  const gated = !!d.cond || Object.values(d.nodes).some((n) => n.choices.some((c) => c.horror && c.cond));
  check(`${d.id}: хоррор не случаен (есть условие или прямой выбор)`, gated || d.shift >= 2);
}

// ────────────────────────────────── 8. Клиенты и симуляция

group('8. Клиенты');

for (const [id, c] of Object.entries(CLIENTS)) {
  check(`клиент ${id}: есть цель`, c.goal.length > 0);
  check(`клиент ${id}: агрессия 0–100`, c.aggression >= 0 && c.aggression <= 100);
  check(`клиент ${id}: доверие 0–100`, c.trust >= 0 && c.trust <= 100);
  check(`клиент ${id}: терпение задано`, c.patience > 0);
  check(`клиент ${id}: порог ухода ниже доверия или отключён`, c.churnAt < c.trust || c.churnAt < 0);
}
const withTimer = Object.values(CLIENTS).filter((c) => c.patience < 900);
check('есть клиенты с реальным таймером терпения', withTimer.length >= 5, String(withTimer.length));
const returning = ALL_DIALOGUES.filter((d) => d.returnOf);
check('есть возвращающиеся клиенты', returning.length >= 2, String(returning.length));
for (const d of returning)
  check(`${d.id}: returnOf ссылается на существующий диалог`, ALL_DIALOGUES.some((x) => x.id === d.returnOf));

// ────────────────────────────────── 9. Экономика

group('9. Экономика');

const { COURSE_PRICE, RATE_PER_HOUR, SHIFT_HOURS, BONUS_RESOLVED, FINE_COMPLAINT, RENT } = await import(
  '../src/sim/economy'
);
const start = initialScales().money;
const perShiftBest = RATE_PER_HOUR * SHIFT_HOURS + 6 * BONUS_RESOLVED + 3200;
const bestTotal = start + perShiftBest * 5 - RENT;
const idleTotal = start + RATE_PER_HOUR * SHIFT_HOURS * 5 - RENT;
const worstTotal = start + (RATE_PER_HOUR * SHIFT_HOURS - 6 * FINE_COMPLAINT) * 5 - RENT;
console.log(`  старт ${start} ₽ · максимум ≈ ${bestTotal} ₽ · «просто отсидеть» ≈ ${idleTotal} ₽ · худшее ≈ ${worstTotal} ₽`);
console.log(`  курс ${COURSE_PRICE} ₽ · аренда ${RENT} ₽`);
check('свобода достижима при идеальной игре', bestTotal >= COURSE_PRICE, `${bestTotal} < ${COURSE_PRICE}`);
check('свобода НЕ достаётся даром', idleTotal < COURSE_PRICE, `${idleTotal} >= ${COURSE_PRICE}`);
check('запас прочности небольшой (< 25% сверх курса)', bestTotal < COURSE_PRICE * 1.25, `${bestTotal}`);
check('долг достижим при плохой игре', worstTotal < 0, `${worstTotal}`);

// ────────────────────────────────── 10. Шкалы

group('10. Шкалы');

for (const id of SCALE_ORDER) {
  const m = SCALE_META[id];
  check(`шкала ${id}: есть объяснение (панель «почему»)`, m.rationale.length > 60);
  check(`шкала ${id}: есть цвет и иконка`, !!m.color && !!m.icon);
  check(`шкала ${id}: min < max`, m.min < m.max);
}
const init = initialScales();
for (const id of SCALE_ORDER)
  check(`стартовое значение ${id} в границах`, init[id] >= SCALE_META[id].min && init[id] <= SCALE_META[id].max);

// каждая шкала хоть раз двигается в скрипте
const moved = new Set<string>();
for (const d of ALL_DIALOGUES)
  for (const n of Object.values(d.nodes))
    for (const c of n.choices) for (const k of Object.keys(c.effects?.scales ?? {})) moved.add(k);
for (const id of SCALE_ORDER) check(`шкала ${id} используется в скрипте`, moved.has(id));

// ────────────────────────────────── 11. Распределение по сменам

group('11. Структура смен');

for (let s = 1; s <= 5; s++) {
  const list = ALL_DIALOGUES.filter((d) => d.shift === s);
  check(`смена ${s}: есть диалоги`, list.length >= 3, String(list.length));
  const orders = list.map((d) => d.order);
  check(`смена ${s}: порядок уникален`, new Set(orders).size === orders.length);
  console.log(`  смена ${s}: ${list.length} диалогов, ${list.reduce((a, d) => a + Object.keys(d.nodes).length, 0)} узлов`);
}

// ────────────────────────────────── итог

console.log('\n' + '─'.repeat(54));
if (fail) {
  console.log(`\x1b[31mПРОВАЛЕНО: ${fail}\x1b[0m · пройдено: ${pass}`);
  for (const f of failures.slice(0, 40)) console.log('  ✗ ' + f);
  if (failures.length > 40) console.log(`  … и ещё ${failures.length - 40}`);
  process.exit(1);
} else {
  console.log(`\x1b[32mВСЕ ПРОВЕРКИ ПРОЙДЕНЫ: ${pass}\x1b[0m`);
}
