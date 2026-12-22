// Сборка игры: загрузка, цикл, касания, события.
import { LINES, THEMES } from './data.js';
import * as E from './economy.js';
import { LineSim, ST_X, X_OUT } from './sim.js';
import { Scene3D } from './scene.js';
import { UI } from './ui.js';
import * as store from './store.js';
import { sound, wake, play } from './audio.js';

const AWAY = 5, POPUP = 60, rnd = (a, b) => a + Math.random() * (b - a);
const $ = id => document.getElementById(id);

class Game {
  constructor(state, fresh) {
    this.s = state; this.focus = 0; this.sims = LINES.map(() => new LineSim()); this.saveIn = 10; this.uiIn = 0; this.stopped = false;
    this.rt = { boost: 0, expo: null, jam: null, drone: rnd(30, 50), jamIn: rnd(120, 200), expoIn: rnd(160, 260) };
    this.scene = new Scene3D($('view')); this.ui = new UI(this, this.scene.icons);
    this.sound(); this.theme(); this.quality(); this.refresh(false);
    this.focus = this.scene.focus = this.scene.scroll = Math.max(0, state.lines.filter(l => l.open).length - 1);
    this.input();
    if (!fresh) this.away((Date.now() - state.t) / 1000);
    this.s.lines.forEach((l, i) => { if (l.open && l.auto) this.sims[i].warm(E.lineCadence(this.s, i).cad); });
    store.claimOwnership(() => { this.stopped = true; this.ui.info('Игра открыта в другом окне', '<p>Чтобы прогресс не перезаписался, здесь она остановлена.</p>', 'Играть здесь', '', () => location.reload()); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => this.save());
    this.save(); this.ui.tick();
  }

  // ---------- показатели ----------
  lineCount() { return Math.min(LINES.length, this.s.lines.filter(l => l.open).length + 1); }
  lineBoost(i) { return (this.rt.boost > 0 ? 2 : 1) * (this.rt.expo?.line === i ? 3 : 1); }
  income() { return this.s.lines.reduce((a, l, i) => a + (l.open && l.auto ? E.lineIncome(this.s, i) * this.lineBoost(i) : 0), 0); }

  // ---------- действия игрока ----------
  go(i) { const n = Math.max(0, Math.min(this.lineCount() - 1, i)); if (n !== this.focus) this.sfx('tap'); this.focus = this.scene.focus = n; this.ui.panel(); }
  tapLine() {
    const i = this.focus, l = this.s.lines[i]; if (!l.open) return;
    const sim = this.sims[i]; sim.tap(E.tapPower(this.s)); this.sfx('tap');
    for (const it of sim.items) if (it.busy) this.scene.spark(i, ST_X[it.stage], 1.7, ['#ffffff', LINES[i].color], 4);
  }
  upgrade(k) {
    const i = this.focus, was = E.milestonesPassed(E.levelOf(this.s, i, k)); if (!E.buyUpgrade(this.s, i, k)) return false;
    const up = E.milestonesPassed(E.levelOf(this.s, i, k)) > was; this.scene.bump(i, k);
    if (up) { this.sfx('level'); const x = k === 3 ? 0 : ST_X[k]; this.scene.emit(x, 2.6, -i * 5.6 + 0.6, ['#ffd23e', '#fff', LINES[i].color], 34, { sp: 3, up: 5, size: 0.09, life: 1.2, flat: 0.3, spread: 0.8 }); this.ui.toast(k === 3 ? 'Цена робота удвоилась' : 'Станция работает в 1,5 раза быстрее'); this.levels(i); } else this.sfx('buy');
    if (this.s.tut === 1) this.s.tut = 2;
    return true;
  }
  hire() { const i = this.focus; if (!E.hire(this.s, i)) return false; this.sfx('open'); this.levels(i, true); this.scene.emit(-0.6, 1, -i * 5.6 + 1.7, ['#ffd23e', '#fff', LINES[i].color], 26, { sp: 2.6, up: 4, size: 0.08, life: 1, flat: 0.3 }); if (this.s.tut < 3) this.s.tut = 3; this.save(); return true; }
  openLine() { const i = this.focus; if (!E.openLine(this.s, i)) return false; this.sfx('open'); this.refresh(true, i); this.ui.toast(`«${LINES[i].name}» готов к выпуску`); this.s.tut = Math.max(this.s.tut, 4); this.save(); return true; }
  repair() { const j = this.rt.jam; if (!j) return; this.endJam(); this.s.repairs++; const pay = E.earn(this.s, E.lineIncome(this.s, j.line) * 20); this.sfx('fix'); this.scene.spark(j.line, ST_X[j.st], 2, ['#46c960', '#fff'], 24); this.ui.toast(`Станок починен: +${E.fmt(pay)}`); }
  catchDrone() {
    this.scene.hideDrone(true); this.s.drones++; this.sfx('level'); const r = Math.random();
    if (r < 0.45) { const p = E.earn(this.s, Math.max(40, E.bestIncome(this.s) * 90)); this.ui.toast(`В посылке деньги: +${E.fmt(p)}`); }
    else if (r < 0.8) { this.rt.boost = Math.min(180, this.rt.boost + 45); this.ui.toast('Все линии работают вдвое быстрее'); }
    else { const n = 1 + Math.floor(Math.random() * 2); this.s.chips += n; this.ui.toast(n === 1 ? 'В посылке 1 чип' : `В посылке ${n} чипа`); }
  }
  move() { const n = E.moveFactory(this.s); if (!n) return; this.sims.forEach(x => x.clear()); this.rt.boost = 0; this.rt.expo = null; this.rt.jam = null; this.scene.hideDrone(false); this.theme(); this.refresh(false); this.go(0); this.scene.scroll = 0; this.scene.confetti(0); this.sfx('open'); this.save(); this.ui.tick(); this.ui.queue(() => this.ui.info(THEMES[this.s.theme].name, `<p>Новая фабрика открыта. Роботы теперь стоят на ${E.fmt(this.s.patents * 3)}% дороже.</p>`, 'За работу', this.scene.icons.patent)); }
  replace(s) { this.stopped = true; store.save(s); store.freeze(); location.reload(); }
  reset() { this.stopped = true; store.freeze(); store.wipe(); location.reload(); }

  // ---------- показ состояния ----------
  sfx(n) { play(n); }
  sound() { sound.on = this.s.sound; }
  theme() { this.scene.applyTheme(this.s.theme); this.ui.colors(THEMES[this.s.theme].floor); }
  levels(i, animate) { const l = this.s.lines[i]; this.scene.setLine(i, l.open, l.auto, l.st.map(E.milestonesPassed), animate); }
  refresh(animate, only) { this.scene.count = this.lineCount(); this.s.lines.forEach((_, i) => this.levels(i, animate && i === only)); }
  quality() { this.auto = 0; this.slow = { t: 0, n: 0, bad: 0 }; this.resize(); }
  resize() {
    const r = $('stage').getBoundingClientRect(), w = Math.max(50, Math.round(r.width)), h = Math.max(50, Math.round(r.height)), d = devicePixelRatio || 1, q = this.s.quality;
    const dpr = q === 'high' ? Math.min(d, 3) : q === 'low' ? Math.min(d, 1.25) : Math.min(d, [2, 1.5, 1.15][this.auto]);
    this.scene.setShadows(q === 'high' || (q === 'auto' && this.auto < 2)); this.scene.resize(w, h, dpr); this.dirty = true;
  }
  // Если телефон не справляется, «Авто» снижает чёткость, а затем отключает тени.
  watch(ms) {
    if (this.s.quality !== 'auto' || this.auto >= 2) return; const s = this.slow; s.t += ms; s.n++; if (s.n < 120) return;
    if (s.t / s.n > 42 && ++s.bad >= 2) { this.auto++; this.resize(); s.bad = 0; } else if (s.t / s.n <= 42) s.bad = 0; s.t = s.n = 0;
  }

  // ---------- касания ----------
  input() {
    const c = $('view'), P = new Map(), xy = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { if (e.button) return; const [x, y] = xy(e); P.set(e.pointerId, { x, y, y0: y, moved: false, lead: P.size === 0, v: 0, t: e.timeStamp }); try { c.setPointerCapture(e.pointerId); } catch { /* палец уже поднят */ } });
    c.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return; const [x, y] = xy(e);
      if (!p.moved && Math.hypot(x - p.x, y - p.y0) > 9) p.moved = true;
      if (p.moved && p.lead) { const dy = y - p.y; this.scene.dragging = true; this.scene.drag(dy); const dt = Math.max(1, e.timeStamp - p.t); p.v = p.v * 0.6 + dy / dt * 0.4; }
      p.y = y; p.t = e.timeStamp;
    });
    const end = (e, ok) => {
      const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId);
      if (p.lead && p.moved) { const fresh = e.timeStamp - p.t < 80, v = fresh ? p.v : 0; let n = Math.round(this.scene.scroll); if (Math.abs(v) > 0.35 && n === this.focus) n += Math.sign(v); this.scene.dragging = false; this.go(n); }
      else if (ok && !p.moved) this.tapAt(...xy(e));
    };
    c.addEventListener('pointerup', e => end(e, true)); c.addEventListener('pointercancel', e => end(e, false));
    for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, wake, true);
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
    new ResizeObserver(() => this.resize()).observe($('stage')); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
  }
  tapAt(x, y) {
    if (this.scene.pickDrone(x, y)) return this.catchDrone();
    const hit = this.scene.pick(x, y); if (!hit) return;
    hit.i === this.focus ? this.tapLine() : this.go(hit.i);
  }

  // ---------- время ----------
  save() { if (this.stopped) return; store.save(this.s); this.saveIn = 10; }
  away(sec) {
    if (!(sec > 0)) return;
    const long = sec >= POPUP, r = E.applyOffline(this.s, sec, long ? undefined : 1); this.rt.boost = Math.max(0, this.rt.boost - sec);
    if (this.rt.expo && (this.rt.expo.left -= sec) <= 0) this.rt.expo = null; if (long && this.rt.jam) this.endJam();
    if (long && r.money > 0) this.ui.offline(r);
  }
  sell(i, it, units) {
    const s = this.s, x = E.earn(s, units * E.robotValue(s, i) * (it.gold ? 10 : 1) * (this.rt.expo?.line === i ? 3 : 1)); E.produce(s, i, units); if (it.gold) s.golds++;
    this.scene.sold(i, it.gold); if (s.tut === 0 && ++s.tapSold >= 2) s.tut = 1;
    if (!this.ui.tab && Math.abs(this.scene.scroll - i) < 1.5) { const p = this.scene.at(i, X_OUT - 0.2, 2.1); this.ui.float(p.x, p.y, '+' + E.fmt(x), it.gold); if (i === this.focus) this.sfx(it.gold ? 'gold' : 'sell'); }
  }
  endJam() { const j = this.rt.jam; if (j) this.sims[j.line].jam = -1; this.rt.jam = null; }
  events(dt) {
    const { s, rt } = this; rt.boost = Math.max(0, rt.boost - dt);
    if (rt.expo && (rt.expo.left -= dt) <= 0) rt.expo = null;
    if (rt.jam && (rt.jam.left -= dt) <= 0) this.endJam();
    if (s.tut < 3) return;
    const ready = s.lines.map((l, i) => l.open && l.auto ? i : -1).filter(i => i >= 0), any = () => ready[Math.floor(Math.random() * ready.length)];
    if (this.scene.droneT < 0 && (rt.drone -= dt) <= 0) { rt.drone = rnd(70, 115) * E.droneFactor(s); if (!this.ui.tab) { this.scene.sendDrone(); this.sfx('drone'); } }
    if (!rt.jam && ready.length && (rt.jamIn -= dt) <= 0) { rt.jamIn = rnd(150, 260); const line = any(), st = Math.floor(Math.random() * 3); rt.jam = { line, st, left: 35 }; this.sims[line].jam = st; this.sfx('jam'); }
    if (!rt.expo && ready.length && (rt.expoIn -= dt) <= 0) { rt.expoIn = rnd(220, 340); rt.expo = { line: any(), left: 60 }; this.ui.toast(`Выставка: «${LINES[rt.expo.line].name}» продаётся втрое дороже`); }
  }
  step(dt) {
    const s = this.s, k = this.rt.boost > 0 ? 2 : 1, gold = () => Math.random() < E.goldChance(s); s.play += dt;
    s.lines.forEach((l, i) => { if (!l.open) return; const { cad, units } = E.lineCadence(s, i); this.sims[i].run(dt * k, cad, l.auto, gold, () => {}, it => this.sell(i, it, units)); });
    E.tickOrders(s, dt); this.events(dt);
    if ((this.saveIn -= dt) <= 0) this.save();
  }
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); if (this.stopped) return;
    const wall = Date.now(); let dt = Math.min(0.1, Math.max(0, (now - (this.prev ?? now)) / 1000)); this.watch(now - (this.prev ?? now)); this.prev = now;
    // вернулись из фона: время считается по часам, а не по кадрам
    if (this.lastWall && wall - this.lastWall > AWAY * 1000) { this.away((wall - this.lastWall) / 1000); dt = 0; this.slow.t = this.slow.n = 0; }
    this.lastWall = wall;
    this.step(dt);
    const covered = this.ui.tab && innerWidth < 760 && innerHeight > 520;   // вкладка закрывает цех: не тратим батарею
    if (!covered) {
      this.scene.update(dt, this.sims, this.rt.boost > 0 ? 2 : 1); this.scene.render();
      const j = this.rt.jam; this.ui.place('jam', j && this.scene.at(j.line, ST_X[j.st], 2.5), !!j && Math.abs(this.scene.scroll - j.line) < 1.2);
      if (this.s.tut === 0) { const q = this.sims[0].items.find(x => x.busy), p = this.scene.at(0, q ? ST_X[q.stage] : ST_X[0], 1.3); $('hand').style.transform = `translate(${p.x}px,${p.y}px)`; }
    }
    if ((this.uiIn -= dt) <= 0) { this.uiIn = 0.1; this.ui.tick(); }
  }
}

async function boot(hot) {
  try { await Promise.race([Promise.all(['800 20px Rubik', '500 16px Rubik'].map(f => document.fonts.load(f, 'Роботы 123'))), new Promise(r => setTimeout(r, 2500))]); } catch { /* шрифт не обязателен */ }
  const kept = store.load(), live = E.sanitize(hot?.save), saved = live && (!kept || live.t >= kept.t) ? live : kept;
  let game;
  try { game = new Game(saved || E.newState(), !saved); } catch (e) {
    console.error(e); $('boot').innerHTML = '<h1>Не получилось запустить графику</h1><p>Обновите iOS или браузер и откройте игру снова. Ваш прогресс сохранён.</p>'; return;
  }
  window.claude?.hot?.snapshot?.(() => ({ save: { ...game.s, t: Date.now() } }));
  if (new URLSearchParams(location.search).has('debug')) window.game = game;
  store.persist(); requestAnimationFrame(t => { game.frame(t); game.ui.ready(); });
  const alone = navigator.standalone || matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios && !alone && self === top && !game.s.installHint) { game.s.installHint = true; game.ui.queue(() => game.ui.info('Добавьте иконку', '<p>Нажмите «Поделиться», затем «На экран „Домой“». Игра откроется во весь экран и будет работать без интернета.</p><p>Лучше сделать это до начала: у иконки своё сохранение.</p>', 'Понятно', game.scene.icons.dust)); }
}
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);

if ('serviceWorker' in navigator && self === top && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
