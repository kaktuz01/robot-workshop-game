import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/economy.js';
import { LINES, RESEARCH, GOALS } from '../js/data.js';
import { LineSim } from '../js/sim.js';

const rich = m => { const s = E.newState(0); s.money = m; return s; };
const finite = s => JSON.stringify(s).includes('null') === false;

test('новая игра: одна линия, сохранение переживает JSON', () => {
  const s = E.newState(5); assert.equal(s.lines.filter(l => l.open).length, 1);
  assert.deepEqual(E.sanitize(JSON.parse(JSON.stringify(s)), 5), s);
});
test('нельзя купить без денег, деньги не уходят в минус', () => {
  const s = rich(0); assert.equal(E.buyUpgrade(s, 0, 0), 0); assert.equal(E.hire(s, 0), false); assert.equal(E.openLine(s, 1), false); assert.equal(s.money, 0);
});
test('покупка пачкой стоит столько же, сколько по одной', () => {
  for (const k of [0, 1, 2, 3]) { let sum = 0; const s = rich(1e12); for (let n = 0; n < 10; n++) { const c = E.upgradeCost(s, 2, k); sum += c; if (k === 3) s.lines[2].bp++; else s.lines[2].st[k]++; } const one = E.upgradeCost(rich(0), 2, k, 10); assert.ok(Math.abs(sum - one) <= 10, `${sum} ${one}`); }
});
test('«Макс.» покупает ровно столько, на сколько хватает', () => {
  for (const m of [0, 7, 8, 9, 100, 12345, 1e9, 1e30, 1e280]) for (const k of [0, 3]) {
    const s = rich(m), n = E.affordable(s, 0, k); if (n) assert.ok(E.upgradeCost(s, 0, k, n) <= m); assert.ok(E.upgradeCost(s, 0, k, n + 1) > m, `m=${m} n=${n}`);
    s.bulk = 'max'; E.buyUpgrade(s, 0, k); assert.ok(s.money >= 0 && finite(s));
  }
});
test('линии открываются по порядку', () => { const s = rich(1e30); assert.equal(E.openLine(s, 2), false); assert.ok(E.openLine(s, 1)); assert.equal(E.openLine(s, 1), false); assert.ok(E.openLine(s, 2)); assert.equal(s.bestLine, 3); });
test('вехи согласованы', () => { for (let l = 1; l < 700; l++) { const a = E.prevMilestone(l), b = E.nextMilestone(l); assert.ok(a <= l && l < b, String(l)); assert.equal(E.milestonesPassed(b), E.milestonesPassed(l) + 1); } });

test('лента приносит столько, сколько обещает экран', () => {
  const cases = [[1, 1, 1], [5, 9, 3], [30, 30, 30], [60, 55, 58], [120, 20, 70], [300, 300, 300]];
  for (const i of [0, 4, 7]) for (const st of cases) {
    const s = E.newState(0); s.lines[i] = { open: true, auto: true, st: [...st], bp: 1 };
    const sim = new LineSim(), { cad, units } = E.lineCadence(s, i); sim.warm(cad); let n = 0; const T = 900;
    for (let t = 0; t < T; t += 1 / 60) sim.run(1 / 60, cad, true, () => false, () => {}, () => { n += units; });
    const ratio = n / T / E.lineRate(s, i); assert.ok(ratio > 0.95 && ratio < 1.04, `линия ${i} ${st}: ${ratio}`);
  }
});
test('роботы на ленте не налезают друг на друга и не теряются', () => {
  const sim = new LineSim(); let out = 0; for (let t = 0; t < 200; t += 1 / 60) {
    sim.jam = t > 50 && t < 90 ? 1 : -1; if (Math.random() < 0.2) sim.tap(0.3); sim.run(1 / 60, [0.6, 1.2, 0.95], true, () => true, () => {}, it => { out++; assert.equal(it.stage, 3); assert.equal(it.gold, true); });
    for (let k = 1; k < sim.items.length; k++) assert.ok(sim.items[k - 1].x - sim.items[k].x > 1.1); assert.ok(sim.items.length < 9);
  } assert.ok(out > 100);
});
test('без оператора линия стоит, пока её не нажмут', () => {
  const sim = new LineSim(); let out = 0; const run = () => { for (let t = 0; t < 20; t += 1 / 60) sim.run(1 / 60, [2, 2, 2], false, () => false, () => {}, () => out++); };
  run(); assert.equal(sim.items.length, 0); sim.tap(0.1); run(); assert.equal(out, 1); run(); assert.equal(out, 1);
});

test('доход без игрока: доля, предел, часы назад', () => {
  const s = E.newState(0); s.lines[0].auto = true; const inc = E.autoIncome(s);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * b, `${a} ${b}`);
  near(E.applyOffline(s, 3600).money, inc * 1800); const r = E.applyOffline(s, 1e7); near(r.money, inc * 0.5 * 4 * 3600); assert.ok(r.capped);
  const m = s.money; for (const bad of [-500, NaN, undefined, 0]) E.applyOffline(s, bad); assert.equal(s.money, m);
  s.lines[0].auto = false; assert.equal(E.applyOffline(s, 3600).money, 0);
});
test('заказы: выдаются, заполняются, сдаются один раз', () => {
  const s = E.newState(0); E.tickOrders(s, 1); assert.equal(s.orders.length, 0); s.built = 20;
  for (let k = 0; k < 60; k++) E.tickOrders(s, 1); assert.equal(s.orders.length, 3); assert.ok(s.orders.every(o => o.need >= 5 && o.money > 0 && o.who >= 0));
  assert.equal(E.claimOrder(s, 0), null); E.produce(s, 0, 1e6); assert.equal(s.orders[0].have, s.orders[0].need); const r = E.claimOrder(s, 0); assert.ok(r.pay > 0); assert.equal(s.chips, r.chips); assert.equal(E.claimOrder(s, 0), null);
});
test('лаборатория и цели', () => {
  const s = E.newState(0); assert.equal(E.buyResearch(s, 'sales'), false); s.chips = 1e6; for (const r of RESEARCH) { let n = 0; while (E.buyResearch(s, r.id)) n++; assert.equal(n, r.max); }
  assert.ok(E.offlineShare(s) <= 1 && E.offlineCap(s) === 24 * 3600); s.built = 25; const c = s.chips; assert.equal(E.claimGoal(s, 'b1'), 2); assert.equal(E.claimGoal(s, 'b1'), 0); assert.equal(s.chips, c + 2);
  assert.equal(new Set(GOALS.map(g => g.id)).size, GOALS.length);
});
test('переезд: патенты даются один раз за один и тот же заработок', () => {
  const s = rich(0); assert.equal(E.moveFactory(s), 0); E.earn(s, 15e9); assert.equal(E.patentGain(s), 10); s.lines[0].st = [50, 50, 50]; s.chips = 7;
  assert.equal(E.moveFactory(s), 10); assert.equal(s.money, 0); assert.equal(s.chips, 7); assert.deepEqual(s.lines[0].st, [1, 1, 1]); assert.equal(E.patentGain(s), 0);
  E.earn(s, E.patentGoal(s) - s.total); assert.equal(E.patentGain(s), 10);
});
test('битое сохранение не ломает игру', () => {
  for (const x of [null, 1, 'x', [], {}, { lines: 5 }]) assert.equal(E.sanitize(x), null);
  const junk = [null, undefined, NaN, Infinity, -5, 'abc', {}, [], true, 1e308, 0.5], pick = () => junk[Math.floor(Math.random() * junk.length)];
  for (let n = 0; n < 3000; n++) {
    const raw = E.newState(0); for (const k of Object.keys(raw)) if (Math.random() < 0.4) raw[k] = pick();
    raw.lines = LINES.map(() => Math.random() < 0.3 ? pick() : { open: pick(), auto: pick(), st: [pick(), pick(), pick()], bp: pick() }); raw.orders = [pick(), { line: pick(), need: pick(), have: pick(), who: pick(), money: pick(), wait: pick() }, {}];
    const s = E.sanitize(raw, 0); assert.ok(s); assert.ok(Number.isFinite(E.bestIncome(s)) && Number.isFinite(s.money) && s.money >= 0); E.applyOffline(s, 1e4); E.tickOrders(s, 1); assert.ok(finite(s)); assert.deepEqual(E.sanitize(JSON.parse(JSON.stringify(s)), 0), s);
  }
});
test('числа и время по-русски', () => {
  assert.equal(E.fmt(0), '0'); assert.equal(E.fmt(5), '5'); assert.equal(E.fmt(2.1), '2,1'); assert.equal(E.fmt(999.9), '999'); assert.equal(E.fmt(1000), '1 тыс'); assert.equal(E.fmt(1234), '1,23 тыс'); assert.equal(E.fmt(999999), '999 тыс'); assert.equal(E.fmt(1e6), '1 млн'); assert.equal(E.fmt(15e9), '15 млрд'); assert.equal(E.fmt(1e15), '1 квдр'); assert.match(E.fmt(1e40), /e40$/);
  for (let e = 0; e < 36; e++) for (const m of [1, 9.999, 9.9999999]) assert.match(E.fmt(m * 10 ** e), /^\d{1,3}(,\d{1,2})?( \S+)?$/);
  assert.equal(E.fmtTime(3600), '1 ч'); assert.equal(E.fmtTime(65), '1 мин 5 с'); assert.equal(E.plural(21, 'чип', 'чипа', 'чипов'), 'чип'); assert.equal(E.plural(12, 'чип', 'чипа', 'чипов'), 'чипов');
});
test('исправное состояние даже при предельных уровнях', () => { const s = rich(1e290); s.lines.forEach(l => { l.open = l.auto = true; l.st = [1500, 1500, 1500]; l.bp = 1500; }); E.applyOffline(s, 1e6); assert.ok(finite(s)); });
