import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/economy.js';
import { BOTS, PLACES, RESEARCH } from '../js/data.js';
import * as art from '../js/art.js';

const rich = (m, step = 0) => { const s = E.newState(0); s.money = m; s.step = step; return s; };
const finite = s => !JSON.stringify(s).includes('null'), again = s => E.sanitize(JSON.parse(JSON.stringify(s)), 0);

test('новая игра переживает сохранение', () => { const s = E.newState(0); assert.deepEqual(again(s), s); assert.equal(s.benches.filter(b => b.open).length, 1); });
test('без денег ничего не купить', () => { const s = rich(0, 3); assert.equal(E.upgrade(s, 0), 0); assert.equal(E.hire(s, 0), false); assert.equal(E.openBench(s, 1), false); assert.equal(s.money, 0); });
test('пачка стоит столько же, сколько по одной', () => { let sum = 0; const s = rich(1e12); for (let n = 0; n < 10; n++) { sum += E.upgradeCost(s, 0); s.benches[0].lvl++; } assert.ok(Math.abs(sum - E.upgradeCost(rich(0), 0, 10)) <= 10); });
test('«Макс.» покупает ровно на все деньги', () => { for (const m of [0, 4, 5, 6, 100, 12345, 1e9, 1e30, 1e280]) { const s = rich(m), n = E.affordable(s, 0); if (n) assert.ok(E.upgradeCost(s, 0, n) <= m); assert.ok(E.upgradeCost(s, 0, n + 1) > m); s.bulk = 'max'; E.upgrade(s, 0); assert.ok(s.money >= 0 && finite(s)); } });
test('вехи: каждая удваивает то, что обещано', () => {
  for (let l = 1; l < 600; l++) { const a = E.prevMilestone(l), b = E.nextMilestone(l); assert.ok(a <= l && l < b); assert.equal(E.milestonesPassed(b), E.milestonesPassed(l) + 1); }
  for (const m of [10, 25, 50, 75, 100, 150, 200, 250]) { const s = rich(0), g = E.milestoneGift(m - 1), r = E.cycle(s, 0, m - 1) / E.cycle(s, 0, m), p = E.price(s, 0, m) / E.price(s, 0, m - 1); assert.ok(g === 'скорость' ? r === 2 && p < 1.3 : r === 1 && p > 1.99, `${m} ${g} ${r} ${p}`); }
});
test('новый стол открывается только после места в городе и по порядку', () => { const s = rich(1e30); assert.equal(E.openBench(s, 1), false); s.step = 3; assert.equal(E.openBench(s, 2), false); assert.ok(E.openBench(s, 1)); assert.equal(E.openBench(s, 1), false); s.step = 6; assert.ok(E.openBench(s, 2)); });

test('город проходится от начала до конца, нужный робот всегда доступен', () => {
  const s = rich(1e30); let guard = 0;
  while (E.task(s)) {
    assert.ok(guard++ < 100); const t = E.task(s); if (t.locked) { assert.ok(E.canOpen(s, t.bot), `шаг ${s.step}`); assert.ok(E.openBench(s, t.bot)); s.money = 1e30; }
    assert.equal(E.finishTask(s), null); E.produce(s, (t.bot + 1) % 8, 1e9); assert.equal(s.have, 0); E.produce(s, t.bot, t.n / 2); assert.equal(E.task(s).ready, false); E.produce(s, t.bot, 1e9); assert.equal(s.have, t.n);
    const c = s.chips, r = E.finishTask(s); assert.equal(s.chips, c + r.chips); assert.equal(s.have, 0); assert.equal(E.finishTask(s), null);
  }
  assert.equal(E.placesDone(s), 8); const p = E.price(s, 0); assert.ok(E.newTown(s)); assert.equal(s.step, 0); assert.equal(s.towns, 1); assert.equal(s.money, 0); assert.equal(E.newTown(s), false); assert.ok(p > 0 && E.price(s, 0) === 2 * E.price(E.newState(0), 0)); assert.equal(E.task(s).n, 10);
});
test('доход без игрока: доля, предел, часы назад', () => {
  const s = E.newState(0); s.benches[0].auto = true; const inc = E.autoIncome(s), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * b, `${a} ${b}`);
  near(E.applyOffline(s, 3600).money, inc * 1800); const r = E.applyOffline(s, 1e7); near(r.money, inc * 0.5 * 4 * 3600); assert.ok(r.capped); assert.ok(E.task(s).ready);
  const m = s.money; for (const x of [-500, NaN, undefined, 0]) E.applyOffline(s, x); assert.equal(s.money, m); s.benches[0].auto = false; assert.equal(E.applyOffline(s, 3600).money, 0);
});
test('лаборатория', () => { const s = E.newState(0); assert.equal(E.study(s, 'sales'), false); s.chips = 1e6; for (const r of RESEARCH) { let n = 0; while (E.study(s, r.id)) n++; assert.equal(n, r.max); } assert.ok(E.offlineShare(s) === 1 && E.offlineCap(s) === 86400); });
test('показ партиями не меняет доход', () => { const s = rich(0); for (const l of [1, 9, 60, 150, 500]) { s.benches[0].lvl = l; const c = E.shown(s, 0); assert.ok(c.time >= 0.94); assert.ok(Math.abs(c.units / c.time * E.cycle(s, 0) - 1) < 1e-9); } });
test('сохранение первой версии переносится', () => {
  const v1 = { v: 1, t: 5, money: 5e6, total: 9e6, chips: 3, patents: 20, built: 640, tut: 4, lines: [{ open: true, auto: true, st: [26, 31, 28], bp: 27 }, { open: true, auto: true, st: [14, 19, 16], bp: 18 }, { open: true, auto: false, st: [2, 2, 2], bp: 2 }], research: { sales: 3, belt: 2, night: 1, bulk: 2, drone: 1, orders: 0, gold: 1 } };
  const s = E.sanitize(v1, 0); assert.equal(s.money, 5e6); assert.equal(s.chips, 3 + 4 + 7 + 4); assert.deepEqual(s.benches.slice(0, 4).map(b => [b.open, b.auto, b.lvl]), [[true, true, 28], [true, true, 17], [true, false, 2], [false, false, 1]]);
  assert.equal(s.step, 6); assert.equal(s.research.sales, 3); assert.equal(s.fame, 0.6); assert.equal(s.intro, false); assert.deepEqual(again(s), s);
});
test('битое сохранение не ломает игру', () => {
  for (const x of [null, 1, 'x', [], {}, { benches: 5 }, { lines: 5 }]) assert.equal(E.sanitize(x), null);
  const junk = [null, undefined, NaN, Infinity, -5, 'abc', {}, [], true, 1e308, 0.5, 7], pick = () => junk[Math.floor(Math.random() * junk.length)];
  for (let n = 0; n < 4000; n++) {
    const raw = E.newState(0); for (const k of Object.keys(raw)) if (Math.random() < 0.4) raw[k] = pick(); const old = n % 2;
    if (old) { delete raw.benches; raw.lines = Array.from({ length: 8 }, () => Math.random() < 0.3 ? pick() : { open: pick(), auto: pick(), st: [pick(), pick(), pick()], bp: pick() }); raw.patents = pick(); raw.research = { bulk: pick(), drone: pick(), sales: pick() }; } else raw.benches = Array.from({ length: 8 }, () => Math.random() < 0.3 ? pick() : { open: pick(), auto: pick(), lvl: pick() });
    const s = E.sanitize(raw, 0); assert.ok(s); assert.ok(Number.isFinite(E.bestIncome(s)) && s.money >= 0); E.applyOffline(s, 1e4); assert.ok(finite(s)); assert.deepEqual(again(s), s);
  }
});
test('числа и время по-русски', () => {
  for (const [x, t] of [[0, '0'], [5, '5'], [2.1, '2,1'], [9.99, '9,9'], [999.9, '999'], [1000, '1 тыс'], [1234, '1,23 тыс'], [999999, '999 тыс'], [1e6, '1 млн'], [15e9, '15 млрд'], [1e15, '1 квдр']]) assert.equal(E.fmt(x), t);
  for (let e = 0; e < 36; e++) for (const m of [1, 9.999, 9.9999999]) assert.match(E.fmt(m * 10 ** e), /^\d{1,3}(,\d{1,2})?( \S+)?$/); assert.equal(E.fmtTime(3600), '1 ч'); assert.equal(E.fmtTime(65), '1 мин 5 с'); assert.equal(E.plural(12, 'чип', 'чипа', 'чипов'), 'чипов');
});
test('рисунки собираются без ошибок', () => { const all = [...BOTS.flatMap((_, i) => [art.bot(i), art.goldBot(i), art.ghostBot(i), art.master(i), art.table(i)]), ...PLACES.flatMap((_, i) => [0, 1, 2, 3].map(n => art.scene(i, n, n))), art.covered(), art.wall(0), art.wall(8)]; for (const x of all) { assert.ok(!/undefined|NaN|\[object/.test(x)); assert.equal((x.match(/<g[ >]/g) || []).length, (x.match(/<\/g>/g) || []).length); } });
