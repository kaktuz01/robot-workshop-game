// Сборка игры: загрузка, цикл, покупки, события.
import { BOTS } from './data.js';
import * as E from './economy.js';
import { View } from './view.js';
import { UI } from './ui.js';
import * as store from './store.js';
import { sound, wake, play } from './audio.js';

const AWAY = 5, POPUP = 60, rnd = (a, b) => a + Math.random() * (b - a), $ = id => document.getElementById(id);

class Game {
  constructor(state, fresh) {
    this.s = state; this.boost = 0; this.saveIn = 10; this.uiIn = 0; this.crateIn = rnd(35, 60); this.stopped = false;
    this.p = BOTS.map(() => 0); this.busy = BOTS.map(() => false); const n = E.nextBench(state); this.sel = n < 0 ? BOTS.length - 1 : E.canOpen(state, n) ? n : n - 1;
    this.view = new View(i => this.tap(i)); this.ui = new UI(this); this.sound();
    if (!fresh) this.away((Date.now() - state.t) / 1000); if (!state.intro) this.ui.intro(!fresh);
    store.claimOwnership(() => { this.stopped = true; this.ui.info('Игра открыта в другом окне', '<p>Чтобы прогресс не перезаписался, здесь она остановлена.</p>', 'Играть здесь', '', () => location.reload()); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); }); addEventListener('pagehide', () => this.save());
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, true); for (const e of ['gesturestart', 'dblclick']) document.addEventListener(e, x => x.preventDefault());
    new ResizeObserver(() => this.view.resize()).observe($('stage')); this.ui.show(''); this.save(); this.ui.tick();
  }

  // ---------- действия ----------
  sfx(n) { play(n); }
  sound() { sound.on = this.s.sound; }
  running(on) { document.documentElement.classList.toggle('paused', !on); }
  select(i) { this.sel = i; this.ui.tick(); }
  tap(i) {
    const b = this.s.benches[i], same = this.sel === i; this.sel = i;
    if (b.open) { if (!this.busy[i]) { this.busy[i] = true; this.p[i] = 0; } this.p[i] = Math.min(1, this.p[i] + E.tapPower(this.s)); this.view.tapped(i); this.sfx('tap'); } else if (!same) this.sfx('tap');
    this.ui.tick();
  }
  upgrade() {
    const i = this.sel, was = E.milestonesPassed(this.s.benches[i].lvl), gift = E.milestoneGift(this.s.benches[i].lvl); if (!E.upgrade(this.s, i)) return false;
    const a = this.view.pos[i]; if (E.milestonesPassed(this.s.benches[i].lvl) > was) { this.sfx('level'); this.view.burst(a.x, a.y, ['#ffe04d', '#fff', BOTS[i].color], 24, 90); this.ui.toast(gift === 'скорость' ? `${BOTS[i].name}: сборка вдвое быстрее!` : `${BOTS[i].name}: цена удвоилась!`); }
    else { this.sfx('buy'); this.view.burst(a.x, a.y + 14, ['#ffe04d', '#fff'], 6, 46); }
    if (this.s.tut === 1) this.s.tut = 2; this.ui.tick(); return true;
  }
  hire() { const i = this.sel; if (!E.hire(this.s, i)) return false; this.sfx('open'); this.view.burst(this.view.pos[i].x, this.view.pos[i].y, ['#ffe04d', '#fff', BOTS[i].color], 18, 80); if (this.s.tut < 3) this.s.tut = 3; this.save(); this.ui.tick(); return true; }
  open() { const i = this.sel; if (!E.openBench(this.s, i)) return false; this.sfx('open'); this.view.burst(this.view.pos[i].x, this.view.pos[i].y, ['#cfc8e6', '#ffe04d', '#fff', BOTS[i].color], 26, 100); this.ui.toast(`Новый робот: ${BOTS[i].name}`); this.save(); this.ui.tick(); return true; }
  catchCrate() {
    const v = this.view; if (v.crateT < 0) return; v.burst(v.cx, v.cy, ['#ff6b7f', '#ffe04d', '#eab16f', '#fff'], 22, 90); v.hideCrate(); this.s.drones++; this.sfx('level'); const r = Math.random();
    if (r < 0.45) this.ui.toast(`В посылке деньги: +${E.fmt(E.earn(this.s, Math.max(25, E.bestIncome(this.s) * 90)))}`);
    else if (r < 0.8) { this.boost = Math.min(180, this.boost + 45); this.ui.toast('Все работают вдвое быстрее!'); }
    else { this.s.chips++; this.ui.toast('В посылке 1 чип'); }
  }
  newTown() { if (!E.newTown(this.s)) return; this.p.fill(0); this.busy.fill(false); this.boost = 0; this.sel = 0; this.view.hideCrate(); this.s.intro = false; this.ui.show(''); this.view.confetti(); this.sfx('open'); this.save(); this.ui.tick(); this.ui.intro(false); }
  replace(s) { this.stopped = true; store.save(s); store.freeze(); location.reload(); }
  reset() { this.stopped = true; store.freeze(); store.wipe(); location.reload(); }

  // ---------- время ----------
  save() { if (this.stopped) return; store.save(this.s); this.saveIn = 10; }
  away(sec) { if (!(sec > 0)) return; const long = sec >= POPUP, r = E.applyOffline(this.s, sec, long ? undefined : 1); this.boost = Math.max(0, this.boost - sec); if (long && r.money > 0) this.ui.offline(r); }
  step(dt) {
    const s = this.s, shown = !this.ui.tab; s.play += dt; this.boost = Math.max(0, this.boost - dt); const k = this.boost > 0 ? 2 : 1;
    s.benches.forEach((b, i) => {
      if (!b.open) return; if (b.auto) this.busy[i] = true; if (!this.busy[i]) { if (shown) this.view.progress(i, 0, false); return; }
      const c = E.shown(s, i); this.p[i] += dt * k / c.time;
      if (this.p[i] >= 1) {
        this.p[i] = b.auto ? Math.min(0.9, this.p[i] - 1) : 0; this.busy[i] = b.auto; const gold = Math.random() < E.goldChance(s), x = E.earn(s, c.units * E.price(s, i) * (gold ? 10 : 1)); E.produce(s, i, c.units); if (gold) s.golds++;
        if (s.tut === 0 && s.built >= 2) s.tut = 1; if (shown) { this.view.ship(i, gold); this.view.number(i, '+' + E.fmt(x), gold); if (gold) this.sfx('gold'); else if (i === this.sel) this.sfx('sell'); }
      }
      if (shown) this.view.progress(i, this.p[i], this.busy[i]);
    });
    if (s.tut >= 3 && shown && this.view.crateT < 0 && (this.crateIn -= dt) <= 0) { this.crateIn = rnd(70, 115); this.view.sendCrate(); this.sfx('drone'); }
    if ((this.saveIn -= dt) <= 0) this.save();
  }
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); if (this.stopped) return;
    const wall = Date.now(); let dt = Math.min(0.1, Math.max(0, (now - (this.prev ?? now)) / 1000)); this.prev = now;
    if (this.lastWall && wall - this.lastWall > AWAY * 1000) { this.away((wall - this.lastWall) / 1000); dt = 0; }   // вернулись из фона: считаем по часам
    this.lastWall = wall; this.step(dt); if (!this.ui.tab) this.view.tick(dt); if ((this.uiIn -= dt) <= 0) { this.uiIn = 0.1; this.ui.tick(); }
  }
}

async function boot(hot) {
  try { await Promise.race([Promise.all(['800 20px Rubik', '500 16px Rubik'].map(f => document.fonts.load(f, 'Роботы 123'))), new Promise(r => setTimeout(r, 2500))]); } catch { /* шрифт не обязателен */ }
  const kept = store.load(), live = E.sanitize(hot?.save), saved = live && (!kept || live.t >= kept.t) ? live : kept, game = new Game(saved || E.newState(), !saved);
  window.claude?.hot?.snapshot?.(() => ({ save: { ...game.s, t: Date.now() } })); if (new URLSearchParams(location.search).has('debug')) window.game = game;
  store.persist(); requestAnimationFrame(t => { game.frame(t); game.ui.ready(); });
  const alone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !alone && self === top && !game.s.installHint) { game.s.installHint = true; game.ui.queue(() => game.ui.info('Добавьте иконку', '<p>Нажмите «Поделиться», затем «На экран „Домой“». Игра откроется во весь экран и будет работать без интернета.</p><p>Лучше сделать это до начала: у иконки своё сохранение.</p>', 'Понятно')); }
  update(game);
}
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);

// Работа без интернета. Новая версия скачивается в фоне; если игра только что открылась, сразу переходим на неё.
function update(game) {
  if (!('serviceWorker' in navigator) || self !== top || !location.protocol.startsWith('http')) return;
  const born = performance.now(), had = !!navigator.serviceWorker.controller; let once = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || once || performance.now() - born > 20000 || game.stopped) return; once = true; game.save(); location.reload(); });
  // ищем новую версию сами: при запуске и при возврате в игру, не чаще раза в час
  let last = 0; const look = r => { if (document.hidden || Date.now() - last < 3600e3) return; last = Date.now(); r.update().catch(() => {}); };
  navigator.serviceWorker.register('sw.js').then(r => { look(r); document.addEventListener('visibilitychange', () => look(r)); }).catch(() => {});
}
