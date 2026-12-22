// Правила игры: чистые функции над состоянием. Не знают про экран, поэтому проверяются тестами в Node.
import { BOTS, MILESTONES, PLACES, RESEARCH } from './data.js';

export const SAVE_VERSION = 2, STEPS = PLACES.length * 3, MAX_MONEY = 1e290;
const GROWTH = 1.15, MIN_CYCLE = 0.95;   // чаще роботы со стола не сходят: дальше один нарисованный робот изображает партию

const newBench = i => ({ open: i === 0, auto: false, lvl: 1 });
export function newState(now = Date.now()) {
  return {
    v: SAVE_VERSION, t: now, money: 0, total: 0, chips: 0, towns: 0, fame: 0,
    benches: BOTS.map((_, i) => newBench(i)), step: 0, have: 0,
    built: 0, golds: 0, drones: 0, play: 0, research: Object.fromEntries(RESEARCH.map(r => [r.id, 0])),
    tut: 0, intro: false, bulk: 1, sound: true, installHint: false,
  };
}

// ---------- множители ----------
export const milestonesPassed = l => MILESTONES.filter(m => l >= m).length + (l > 100 ? Math.floor((l - 100) / 50) : 0);
export const nextMilestone = l => MILESTONES.find(m => m > l) ?? 100 + (Math.floor((l - 100) / 50) + 1) * 50;
export const prevMilestone = l => l < 10 ? 0 : l >= 100 ? 100 + Math.floor((l - 100) / 50) * 50 : MILESTONES.filter(m => m <= l).pop();
export const milestoneGift = l => milestonesPassed(l) % 2 === 0 ? 'скорость' : 'цена';     // что удвоит следующая веха
const speed = l => 2 ** Math.ceil(milestonesPassed(l) / 2);
const worth = l => (1 + 0.25 * (l - 1)) * 2 ** Math.floor(milestonesPassed(l) / 2);

export const placesDone = s => Math.floor(s.step / 3);
export const cityBonus = s => (1 + 0.2 * placesDone(s)) * (1 + s.towns + s.fame);
export const goldChance = s => 0.01 * s.research.gold;
const goldAverage = s => 1 + 9 * goldChance(s);
export const tapPower = s => 0.1 + 0.03 * s.research.tap;
export const offlineShare = s => 0.5 + 0.1 * s.research.night;
export const offlineCap = s => (4 + 2 * s.research.store) * 3600;

// ---------- столы ----------
export const price = (s, i, l = s.benches[i].lvl) => BOTS[i].v * worth(l) * (1 + 0.1 * s.research.sales) * cityBonus(s);
export const cycle = (s, i, l = s.benches[i].lvl) => BOTS[i].t / (speed(l) * (1 + 0.05 * s.research.belt));
export const income = (s, i, l) => price(s, i, l) * goldAverage(s) / cycle(s, i, l);
export const autoIncome = s => s.benches.reduce((a, b, i) => a + (b.open && b.auto ? income(s, i) : 0), 0);
export const bestIncome = s => s.benches.reduce((a, b, i) => a + (b.open ? income(s, i) * (b.auto ? 1 : 0.5) : 0), 0);
export function shown(s, i) { const c = cycle(s, i), k = c < MIN_CYCLE ? MIN_CYCLE / c : 1; return { time: c * k, units: k }; }

// ---------- цены и покупки ----------
const base = i => i === 0 ? 5 : BOTS[i].open * 0.06;
export const upgradeCost = (s, i, n = 1) => Math.ceil(base(i) * GROWTH ** (s.benches[i].lvl - 1) * (GROWTH ** n - 1) / (GROWTH - 1));
export function affordable(s, i) {
  const first = base(i) * GROWTH ** (s.benches[i].lvl - 1);
  let n = Math.floor(Math.log1p(s.money * (GROWTH - 1) / first) / Math.log(GROWTH)) + 1;
  while (n > 0 && upgradeCost(s, i, n) > s.money) n--;
  return n;
}
export const bulkCount = (s, i) => s.bulk === 'max' ? Math.max(1, affordable(s, i)) : s.bulk;
export const hireCost = i => i === 0 ? 50 : BOTS[i].open * 0.8;
export const openCost = i => BOTS[i].open;
export const canOpen = (s, i) => i > 0 && !s.benches[i].open && s.benches[i - 1].open && placesDone(s) >= i;   // новый робот приходит с новым местом
export const nextBench = s => s.benches.findIndex(b => !b.open);

const spend = (s, c) => { if (!(s.money >= c)) return false; s.money -= c; return true; };
export function earn(s, x) {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  s.money = Math.min(MAX_MONEY, s.money + x); s.total = Math.min(MAX_MONEY, s.total + x); return x;
}
export function upgrade(s, i) { const b = s.benches[i]; if (!b?.open) return 0; const n = bulkCount(s, i); if (!spend(s, upgradeCost(s, i, n))) return 0; b.lvl += n; return n; }
export function hire(s, i) { const b = s.benches[i]; if (!b.open || b.auto || !spend(s, hireCost(i))) return false; return b.auto = true; }
export function openBench(s, i) { if (!canOpen(s, i) || !spend(s, openCost(i))) return false; return s.benches[i].open = true; }

// ---------- город ----------
export const need = (s, step = s.step) => PLACES[Math.floor(step / 3)].steps[step % 3].n * (1 + s.towns);
export function task(s) {
  if (s.step >= STEPS) return null;
  const place = placesDone(s), k = s.step % 3, d = PLACES[place].steps[k], n = need(s);
  return { place, k, bot: d.bot, text: d.do, n, have: s.have, ready: s.have >= n, chips: 1 + k + Math.floor(place / 2), locked: !s.benches[d.bot].open };
}
export function produce(s, i, units) { s.built += units; const t = task(s); if (t && t.bot === i && !t.ready) s.have = Math.min(t.n, s.have + units); }
export function finishTask(s) {
  const t = task(s); if (!t?.ready) return null;
  const pay = earn(s, price(s, t.bot) * t.n * 0.5); s.chips += t.chips; s.step++; s.have = 0;
  return { ...t, pay, restored: t.k === 2, done: PLACES[t.place].steps[t.k].done };
}
export function newTown(s) {
  if (s.step < STEPS) return false;
  s.towns++; s.step = 0; s.have = 0; s.money = 0; s.benches = BOTS.map((_, i) => newBench(i)); return true;
}

export function study(s, id) {
  const r = RESEARCH.find(x => x.id === id), l = s.research[id]; if (!r || l >= r.max || s.chips < r.cost(l)) return false;
  s.chips -= r.cost(l); s.research[id]++; return true;
}

// ---------- пока игра закрыта ----------
export function applyOffline(s, seconds, share = offlineShare(s)) {
  const sec = Math.min(Math.max(0, seconds || 0), offlineCap(s)); let money = 0, robots = 0;
  s.benches.forEach((b, i) => { if (b.open && b.auto) { const u = sec * share / cycle(s, i); money += u * price(s, i) * goldAverage(s); robots += u; } });
  s.benches.forEach((b, i) => { if (b.open && b.auto) produce(s, i, sec * share / cycle(s, i)); });
  earn(s, money); return { sec, money, robots, capped: seconds > sec };
}

// ---------- числа ----------
const UNITS = ['', ' тыс', ' млн', ' млрд', ' трлн', ' квдр', ' квнт', ' скст', ' спт', ' окт', ' нон', ' дец'];
export function fmt(x) {
  if (!(x > 0)) return '0';
  if (x < 1000) return x < 10 && x % 1 > 0.05 ? (Math.floor(x * 10 + 1e-6) / 10).toString().replace('.', ',') : String(Math.floor(x + 1e-9));
  let e = Math.floor(Math.log10(x) / 3 + 1e-12), m = x / 1000 ** e;
  if (m >= 1000) { e++; m /= 1000; } else if (m < 1) { e--; m *= 1000; }
  if (e >= UNITS.length) { const p = Math.floor(Math.log10(x)); return (Math.floor(x / 10 ** p * 100) / 100).toString().replace('.', ',') + 'e' + p; }
  const d = m < 10 ? 100 : m < 100 ? 10 : 1;
  return (Math.floor(m * d + 1e-6) / d).toString().replace('.', ',') + UNITS[e];
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), c = sec % 60;
  return h ? (m ? `${h} ч ${m} мин` : `${h} ч`) : m ? (c && m < 10 ? `${m} мин ${c} с` : `${m} мин`) : `${c} с`;
}
export function plural(n, one, few, many) { n = Math.floor(n); const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }

// ---------- сохранение ----------
const num = (x, d, max = MAX_MONEY) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(x, max) : d;
const int = (x, d, max = 1e12) => Math.floor(num(x, d, max));

// Первая версия игры: линии с тремя станциями и чертежом. Прогресс переносится, лишние исследования возвращаются чипами.
function fromV1(r) {
  const lines = r.lines.slice(0, BOTS.length).map(l => l && typeof l === 'object' ? l : {}), old = r.research || {}, back = { bulk: l => 4 + 3 * l, orders: l => 3 + 2 * l, drone: l => 4 + 3 * l };
  let chips = int(r.chips, 0); for (const [id, cost] of Object.entries(back)) for (let l = 0; l < int(old[id], 0, 10); l++) chips += cost(l);
  let open = 1; while (open < lines.length && lines[open].open === true) open++;
  return {
    ...r, chips, towns: 0, fame: num(r.patents, 0, 1e6) * 0.03, step: (open - 1) * 3, have: 0, intro: false, tut: 9,
    benches: lines.map((l, i) => ({ open: i < open, auto: l.auto === true, lvl: Math.round([l.st?.[0], l.st?.[1], l.st?.[2], l.bp].reduce((a, x) => a + int(x, 1, 1500), 0) / 4) })),
  };
}
// Любой разобранный JSON превращает в исправное состояние: битые поля заменяются значениями по умолчанию.
export function sanitize(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.benches)) { if (!Array.isArray(raw.lines)) return null; raw = fromV1(raw); }
  const s = newState(now); s.t = num(raw.t, now, 1e14);
  for (const k of ['money', 'total', 'built', 'play']) s[k] = num(raw[k], 0);
  for (const k of ['chips', 'towns', 'golds', 'drones']) s[k] = int(raw[k], 0, 1e9);
  s.fame = num(raw.fame, 0, 1e5); s.tut = int(raw.tut, 0, 9); s.step = int(raw.step, 0, STEPS);
  s.benches = BOTS.map((_, i) => { const b = raw.benches[i] || {}; return { open: i === 0 || b.open === true, auto: b.auto === true, lvl: Math.max(1, int(b.lvl, 1, 2000)) }; });
  s.benches.forEach((b, i) => { if (i && !(s.benches[i - 1].open && placesDone(s) >= i)) b.open = false; if (!b.open) { b.auto = false; b.lvl = 1; } });
  s.have = s.step < STEPS ? num(raw.have, 0, need(s)) : 0;
  for (const r of RESEARCH) s.research[r.id] = int(raw.research?.[r.id], 0, r.max);
  s.bulk = [1, 10, 'max'].includes(raw.bulk) ? raw.bulk : 1;
  s.sound = raw.sound !== false; s.intro = raw.intro === true; s.installHint = raw.installHint === true;
  return s;
}
