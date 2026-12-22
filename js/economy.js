// Правила игры: чистые функции над состоянием. Не знают про экран, поэтому проверяются тестами в Node.
import { LINES, STATIONS, MILESTONES, RESEARCH, GOALS, CLIENTS, THEMES } from './data.js';

export const SAVE_VERSION = 1;
export const MAX_MONEY = 1e290;
const UP_GROWTH = 1.16;
const MIN_CADENCE = 0.95;          // чаще этого роботы на ленте не сходят: дальше один робот изображает партию
const PATENT_BASE = 15e9;
const ORDER_SLOTS = 3;

export const newLine = i => ({ open: i === 0, auto: false, st: [1, 1, 1], bp: 1 });

export function newState(now = Date.now()) {
  return {
    v: SAVE_VERSION, t: now, money: 0, run: 0, total: 0, chips: 0, patents: 0, factories: 0, theme: 0,
    lines: LINES.map((_, i) => newLine(i)),
    built: 0, golds: 0, hired: 0, bestLine: 1, bestLvl: 1, ups: 0, ordersDone: 0, drones: 0, repairs: 0, play: 0,
    orders: [], research: Object.fromEntries(RESEARCH.map(r => [r.id, 0])), goals: {}, tut: 0, tapSold: 0,
    bulk: 1, sound: true, quality: 'auto', installHint: false,
  };
}

// ---------- множители ----------
export const milestonesPassed = l => {
  let n = 0;
  for (const m of MILESTONES) if (l >= m) n++;
  return n + (l > 100 ? Math.floor((l - 100) / 50) : 0);
};
export const nextMilestone = l => MILESTONES.find(m => m > l) ?? 100 + (Math.floor((l - 100) / 50) + 1) * 50;
export const prevMilestone = l => l < 10 ? 0 : l >= 100 ? 100 + Math.floor((l - 100) / 50) * 50 : MILESTONES.filter(m => m <= l).pop();

const speed = l => (1 + 0.06 * (l - 1)) * 1.5 ** milestonesPassed(l);
const worth = l => (1 + 0.12 * (l - 1)) * 2 ** milestonesPassed(l);

export const patentBonus = s => 1 + 0.03 * s.patents;
export const salesMult = s => (1 + 0.1 * s.research.sales) * patentBonus(s);
export const goldChance = s => 0.01 * s.research.gold;
export const goldAverage = s => 1 + 9 * goldChance(s);
export const tapPower = s => 0.06 + 0.02 * s.research.tap;
export const offlineShare = s => 0.5 + 0.1 * s.research.night;
export const offlineCap = s => (4 + 2 * s.research.store) * 3600;
export const droneFactor = s => 1 / (1 + 0.12 * s.research.drone);

// ---------- линия ----------
export const stationTime = (s, i, j, l = s.lines[i].st[j]) => LINES[i].t * STATIONS[j].w / (speed(l) * (1 + 0.05 * s.research.belt));
export const stationTimes = (s, i) => [0, 1, 2].map(j => stationTime(s, i, j));
export const bottleneck = (s, i) => { const t = stationTimes(s, i); return t.indexOf(Math.max(...t)); };
export const robotValue = (s, i, l = s.lines[i].bp) => LINES[i].v * worth(l) * salesMult(s);
export const lineRate = (s, i) => 1 / Math.max(...stationTimes(s, i));                    // роботов в секунду
export const lineIncome = (s, i) => lineRate(s, i) * robotValue(s, i) * goldAverage(s);   // монет в секунду
export const autoIncome = s => s.lines.reduce((a, l, i) => a + (l.open && l.auto ? lineIncome(s, i) : 0), 0);
export const bestIncome = s => s.lines.reduce((a, l, i) => a + (l.open ? lineIncome(s, i) * (l.auto ? 1 : 0.5) : 0), 0);

// Как показать линию: время между роботами на каждой станции и сколько настоящих роботов в одном нарисованном.
export function lineCadence(s, i) {
  const t = stationTimes(s, i), slow = Math.max(...t), k = slow < MIN_CADENCE ? MIN_CADENCE / slow : 1;
  return { cad: t.map(x => Math.max(0.5, x * k)), units: k };
}

// ---------- цены ----------
const discount = s => 1 - 0.03 * s.research.bulk;
const upBase = (i, k) => (i === 0 ? 9 : LINES[i].v * 7) * (k === 3 ? 2 : STATIONS[k].w);
export const levelOf = (s, i, k) => k === 3 ? s.lines[i].bp : s.lines[i].st[k];
export function upgradeCost(s, i, k, n = 1) {
  return Math.ceil(upBase(i, k) * discount(s) * UP_GROWTH ** (levelOf(s, i, k) - 1) * (UP_GROWTH ** n - 1) / (UP_GROWTH - 1));
}
export function affordable(s, i, k) {
  const first = upBase(i, k) * discount(s) * UP_GROWTH ** (levelOf(s, i, k) - 1);
  let n = Math.max(0, Math.floor(Math.log1p(s.money * (UP_GROWTH - 1) / first) / Math.log(UP_GROWTH)) + 1);
  while (n > 0 && upgradeCost(s, i, k, n) > s.money) n--;
  return n;
}
export const bulkCount = (s, i, k) => s.bulk === 'max' ? Math.max(1, affordable(s, i, k)) : s.bulk;
export const hireCost = i => i === 0 ? 120 : LINES[i].open * 1.5;
export const openCost = i => LINES[i].open;

// ---------- действия (возвращают false, если нельзя) ----------
const spend = (s, c) => { if (!(s.money >= c)) return false; s.money -= c; return true; };
export function earn(s, x) {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  s.money = Math.min(MAX_MONEY, s.money + x); s.run = Math.min(MAX_MONEY, s.run + x); s.total = Math.min(MAX_MONEY, s.total + x);
  return x;
}
export function buyUpgrade(s, i, k) {
  const l = s.lines[i]; if (!l?.open) return 0;
  const n = bulkCount(s, i, k); if (!spend(s, upgradeCost(s, i, k, n))) return 0;
  if (k === 3) l.bp += n; else l.st[k] += n;
  s.ups += n; s.bestLvl = Math.max(s.bestLvl, levelOf(s, i, k));
  return n;
}
export const canOpen = (s, i) => !s.lines[i].open && (i === 0 || s.lines[i - 1].open);
export function openLine(s, i) {
  if (!canOpen(s, i) || !spend(s, openCost(i))) return false;
  s.lines[i].open = true; s.bestLine = Math.max(s.bestLine, s.lines.filter(l => l.open).length);
  return true;
}
export function hire(s, i) {
  const l = s.lines[i]; if (!l.open || l.auto || !spend(s, hireCost(i))) return false;
  l.auto = true; s.hired++; return true;
}
export function produce(s, i, units) {
  s.built += units;
  for (const o of s.orders) if (o.need && o.line === i && o.have < o.need) o.have = Math.min(o.need, o.have + units);
}

// ---------- заказы ----------
const nice = n => { if (n < 20) return Math.max(5, Math.round(n)); const p = 10 ** Math.floor(Math.log10(n)) / 2; return Math.round(n / p) * p; };
export function makeOrder(s, rnd = Math.random) {
  const open = s.lines.map((l, i) => l.open ? i : -1).filter(i => i >= 0);
  // чаще просят роботов с новых линий, но не двух одинаковых подряд
  const busy = new Set(s.orders.filter(o => o.need).map(o => o.line)), free = open.filter(i => !busy.has(i));
  const pool = (free.length ? free : open).slice(-4), line = pool[Math.floor(rnd() * pool.length)];
  const size = Math.floor(rnd() * 3), secs = [90, 200, 420][size];
  const need = nice(lineRate(s, line) * secs * (0.85 + rnd() * 0.3));
  const used = new Set(s.orders.map(o => o.who)), who = CLIENTS.map((_, i) => i).filter(i => !used.has(i));
  return {
    line, need, have: 0, chips: size + 1, who: who[Math.floor(rnd() * who.length)],
    money: Math.ceil(need * robotValue(s, line) * [0.8, 1, 1.2][size]),
  };
}
export const ordersOpen = s => s.built >= 20 || s.factories > 0;
export const orderPay = (s, o) => o.money * (1 + 0.2 * s.research.orders);
export function tickOrders(s, dt) {
  if (!ordersOpen(s)) return;
  while (s.orders.length < ORDER_SLOTS) s.orders.push({ wait: s.orders.length * 15 });
  s.orders.forEach((o, k) => { if (!o.need && (o.wait -= dt) <= 0) s.orders[k] = makeOrder(s); });
}
export function claimOrder(s, k) {
  const o = s.orders[k]; if (!o?.need || o.have < o.need) return null;
  const pay = orderPay(s, o); earn(s, pay); s.chips += o.chips; s.ordersDone++;
  s.orders[k] = { wait: 12 };
  return { pay, chips: o.chips };
}
export function skipOrder(s, k) { if (!s.orders[k]?.need) return false; s.orders[k] = { wait: 45 }; return true; }

// ---------- лаборатория, цели, переезд ----------
export function buyResearch(s, id) {
  const r = RESEARCH.find(x => x.id === id), l = s.research[id];
  if (!r || l >= r.max || s.chips < r.cost(l)) return false;
  s.chips -= r.cost(l); s.research[id]++; return true;
}
export const goalReady = (s, g) => !s.goals[g.id] && g.get(s) >= g.n;
export function claimGoal(s, id) {
  const g = GOALS.find(x => x.id === id); if (!g || !goalReady(s, g)) return 0;
  s.goals[id] = 1; s.chips += g.chips; return g.chips;
}
// Патенты считаются от всех заработанных за игру монет, поэтому каждый следующий переезд требует настоящего роста.
const patentsFor = x => Math.floor(10 * Math.cbrt(x / PATENT_BASE) + 1e-9);
export const patentGain = s => { const g = patentsFor(s.total) - s.patents; return g >= 10 ? g : 0; };
export const patentGoal = s => PATENT_BASE * ((s.patents + 10) / 10) ** 3;   // сколько нужно заработать всего
export function moveFactory(s) {
  const g = patentGain(s); if (!g) return 0;
  s.patents += g; s.factories++; s.theme = s.factories % THEMES.length;
  s.money = 0; s.run = 0; s.orders = []; s.lines = LINES.map((_, i) => newLine(i));
  return g;
}

// ---------- доход, пока игра закрыта ----------
export function applyOffline(s, seconds, share = offlineShare(s)) {
  const sec = Math.min(Math.max(0, seconds || 0), offlineCap(s));
  let money = 0, robots = 0;
  s.lines.forEach((l, i) => {
    if (!l.open || !l.auto) return;
    const units = lineRate(s, i) * sec * share;
    money += units * robotValue(s, i) * goldAverage(s); robots += units; produce(s, i, units);
  });
  earn(s, money);
  for (const o of s.orders) if (!o.need) o.wait = Math.max(0, o.wait - sec);
  return { sec, money, robots, capped: seconds > sec };
}

// ---------- числа ----------
const UNITS = ['', ' тыс', ' млн', ' млрд', ' трлн', ' квдр', ' квнт', ' скст', ' спт', ' окт', ' нон', ' дец'];
export function fmt(x) {
  if (!(x > 0)) return '0';
  if (x < 1000) return x < 10 && x % 1 > 0.05 ? x.toFixed(1).replace('.', ',').replace(',0', '') : String(Math.floor(x + 1e-9));
  let e = Math.floor(Math.log10(x) / 3 + 1e-12), m = x / 1000 ** e;
  if (m >= 1000) { e++; m /= 1000; } else if (m < 1) { e--; m *= 1000; }
  if (e >= UNITS.length) { const p = Math.floor(Math.log10(x)); return (Math.floor(x / 10 ** p * 100) / 100).toString().replace('.', ',') + 'e' + p; }
  const d = m < 10 ? 100 : m < 100 ? 10 : 1;
  return (Math.floor(m * d + 1e-6) / d).toString().replace('.', ',') + UNITS[e];
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), c = sec % 60;
  return h ? (m ? `${h} ч ${m} мин` : `${h} ч`) : m ? (c && m < 10 ? `${m} мин ${c} с` : `${m} мин`) : `${c} с`;
}
export function plural(n, one, few, many) {
  n = Math.floor(n); const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

// ---------- сохранение ----------
const num = (x, d, max = MAX_MONEY) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(x, max) : d;
const int = (x, d, max = 1e12) => Math.floor(num(x, d, max));
// Любой разобранный JSON превращает в исправное состояние: битые поля заменяются значениями по умолчанию.
export function sanitize(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(raw.lines)) return null;
  const s = newState(now);
  s.t = num(raw.t, now, 1e14);
  for (const k of ['money', 'run', 'total', 'built', 'play']) s[k] = num(raw[k], 0);
  for (const k of ['chips', 'patents', 'factories', 'golds', 'hired', 'ups', 'ordersDone', 'drones', 'repairs', 'tapSold']) s[k] = int(raw[k], 0);
  s.theme = int(raw.theme, 0) % THEMES.length;
  s.tut = int(raw.tut, 0, 9);
  s.lines = LINES.map((_, i) => {
    const l = raw.lines[i] || {}, n = newLine(i);
    return { open: i === 0 || l.open === true, auto: l.auto === true, st: n.st.map((d, j) => Math.max(1, int(l.st?.[j], 1, 1500))), bp: Math.max(1, int(l.bp, 1, 1500)) };
  });
  s.lines.forEach((l, i) => { if (i && !s.lines[i - 1].open) l.open = false; if (!l.open) l.auto = false; });
  s.bestLine = Math.max(1, Math.min(LINES.length, int(raw.bestLine, 1)), s.lines.filter(l => l.open).length);
  s.bestLvl = Math.max(1, int(raw.bestLvl, 1, 1500));
  for (const r of RESEARCH) s.research[r.id] = int(raw.research?.[r.id], 0, r.max);
  for (const g of GOALS) if (raw.goals?.[g.id]) s.goals[g.id] = 1;
  if (Array.isArray(raw.orders)) s.orders = raw.orders.slice(0, ORDER_SLOTS).map(o => {
    const line = int(o?.line, 0, LINES.length - 1);
    if (!(o?.need > 0) || !s.lines[line].open) return { wait: num(o?.wait, 5, 60) };
    const need = Math.max(1, num(o.need, 5));
    return { line, need, have: Math.min(need, num(o.have, 0)), chips: int(o.chips, 1, 3), who: int(o.who, 0, CLIENTS.length - 1), money: num(o.money, 0) };
  });
  s.bulk = [1, 10, 'max'].includes(raw.bulk) ? raw.bulk : 1;
  s.sound = raw.sound !== false; s.installHint = raw.installHint === true;
  s.quality = ['auto', 'high', 'low'].includes(raw.quality) ? raw.quality : 'auto';
  return s;
}
