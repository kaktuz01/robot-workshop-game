// Интерфейс поверх 3D: панель линии, вкладки, окна. Читает состояние и вызывает действия из game.
import { LINES, STATIONS, RESEARCH, GOALS, THEMES, CLIENTS } from './data.js';
import * as E from './economy.js';
import { TIERS } from './scene.js';
import { toCode, fromCode } from './store.js';

const $ = id => document.getElementById(id);
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const cls = (el, c, on) => { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
const secs = t => (t < 0.1 ? t.toFixed(3) : t < 10 ? t.toFixed(2) : t.toFixed(1)).replace('.', ',') + ' с';
const signed = (n, a, b, c) => `${E.fmt(n)} ${n >= 1000 ? c : E.plural(n, a, b, c)}`;
const chips = n => signed(n, 'чип', 'чипа', 'чипов');
const UPS = [...STATIONS.map(s => ({ name: s.name, icon: s.id })), { name: 'Чертёж', icon: 'plan' }];
const TIPS = ['Нажимайте на линию: соберите первых роботов', 'Улучшите станцию, которая тормозит линию', 'Наймите оператора, и линия будет работать сама', 'Копите на вторую линию. Чтобы увидеть её, проведите по цеху вниз'];

export class UI {
  constructor(game, icons) {
    this.g = game; this.icons = icons; this.tab = ''; this.down = 0; this.sig = ''; this.floats = []; this.floatAt = 0;
    document.querySelectorAll('[data-icon]').forEach(i => i.src = icons[i.dataset.icon]);
    $('ups').innerHTML = UPS.map((u, k) => `<button class="up" data-k="${k}"><img alt="" src="${icons[u.icon]}"><div><h3>${u.name}</h3><p><span class="t"></span><span class="x"></span></p></div><div class="foot"><div class="lv"><i></i><span></span></div><div class="price"></div></div></button>`).join('');
    this.ups = [...$('ups').children].map(b => ({ b, t: b.querySelector('.t'), x: b.querySelector('.x'), bar: b.querySelector('i'), lv: b.querySelector('.lv'), num: b.querySelector('.lv span'), price: b.querySelector('.price') }));
    for (let k = 0; k < 14; k++) { const b = document.createElement('b'); $('floats').append(b); this.floats.push(b); }
    this.bind();
  }

  bind() {
    const g = this.g;
    addEventListener('pointerdown', () => this.down++, true);
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { this.down = 0; }, true);
    // улучшения: нажатие покупает раз, удержание повторяет
    let timer = 0, held = false; const stop = () => { clearTimeout(timer); timer = 0; };
    this.ups.forEach(({ b }, k) => {
      b.addEventListener('pointerdown', () => { held = false; stop(); const again = () => { if (!g.upgrade(k)) return stop(); held = true; this.panel(); timer = setTimeout(again, 110); }; timer = setTimeout(again, 420); });
      for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop);
      b.addEventListener('click', () => { if (held) { held = false; return; } if (!g.upgrade(k)) g.sfx('no'); this.panel(); });
    });
    document.addEventListener('visibilitychange', stop);
    document.addEventListener('contextmenu', e => { if (!e.target.closest('textarea')) e.preventDefault(); });
    document.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => { const v = b.dataset.bulk; g.s.bulk = v === 'max' ? v : +v; g.sfx('tap'); this.panel(); });
    $('hire').onclick = () => { if (!g.hire()) g.sfx('no'); this.panel(); };
    $('open').onclick = () => { if (!g.openLine()) g.sfx('no'); this.panel(); };
    $('up').onclick = () => g.go(g.focus + 1); $('down').onclick = () => g.go(g.focus - 1);
    $('jam').onclick = () => g.repair();
    $('gear').onclick = () => this.show(this.tab === 'settings' ? '' : 'settings');
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.show(b.dataset.tab === this.tab ? '' : b.dataset.tab));
    $('pills').addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (b) { this.show(''); g.go(+b.dataset.line); } });
    $('sheet').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act, b.dataset.id); });
    addEventListener('keydown', e => {
      if (!$('modal').hidden) { if (e.key === 'Escape') this.modalCancel?.(); return; }
      if (e.target.closest('textarea')) return;
      if (e.key === 'Escape') this.show('');
      else if (this.tab) return;
      else if (e.key === 'ArrowUp') g.go(g.focus + 1); else if (e.key === 'ArrowDown') g.go(g.focus - 1);
      else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); g.tapLine(); }
    });
  }

  // ---------- каждые ~100 мс ----------
  tick() {
    const { s } = this.g;
    text($('money'), E.fmt(s.money)); text($('chips'), E.fmt(s.chips));
    const inc = this.g.income(); text($('income'), inc > 0 ? `+${E.fmt(inc)}/с` : 'операторов пока нет');
    this.panel(); this.pills(); this.badges(); this.tips();
    const L = $('lift').children, max = this.g.lineCount() - 1; L[0].disabled = this.g.focus >= max; L[1].disabled = this.g.focus <= 0;
    const next = s.lines.findIndex(l => !l.open); cls(L[0], 'new', next > 0 && this.g.focus < next && s.money >= E.openCost(next));
    if (this.tab && !this.down) this.sheet(false); else if (this.tab) this.live();
  }

  panel() {
    const { s } = this.g, i = this.g.focus, l = s.lines[i], d = LINES[i];
    $('line').hidden = !l.open; $('lock').hidden = l.open;
    if (!l.open) {
      if ($('k-img').dataset.i !== String(i)) { $('k-img').dataset.i = i; $('k-img').src = this.icons[d.id]; }
      const can = E.canOpen(s, i), ok = can && s.money >= E.openCost(i);
      text($('k-name'), d.name); text($('k-text'), can ? `${d.role[0].toUpperCase() + d.role.slice(1)}. Один робот стоит ${E.fmt(E.robotValue(s, i))}.` : 'Сначала постройте предыдущую линию.');
      text($('open').lastElementChild, E.fmt(E.openCost(i))); $('open').lastElementChild.className = 'c'; cls($('open'), 'off', !ok); return;
    }
    if ($('l-img').dataset.i !== String(i)) { $('l-img').dataset.i = i; $('l-img').src = this.icons[d.id]; }
    text($('l-name'), d.name); text($('l-rate'), `${E.fmt(E.lineIncome(s, i) * this.g.lineBoost(i))}/с${l.auto ? '' : ' вручную'}`);
    $('hire').hidden = l.auto; $('worker').hidden = !l.auto; const hc = E.hireCost(i), hb = $('hire').lastElementChild; text(hb, E.fmt(hc)); hb.className = 'c'; cls($('hire'), 'off', s.money < hc);
    const slow = E.bottleneck(s, i);
    this.ups.forEach((u, k) => {
      const lv = E.levelOf(s, i, k), n = E.bulkCount(s, i, k), cost = E.upgradeCost(s, i, k, n), a = E.prevMilestone(lv), b = E.nextMilestone(lv);
      const now = k === 3 ? E.fmt(E.robotValue(s, i)) : secs(E.stationTime(s, i, k));
      text(u.t, k === 3 ? `цена ${now}` : now); text(u.x, k === 3 ? '' : k === slow ? 'тормозит' : 'на робота');
      text(u.num, `ур. ${lv}`); u.bar.style.transform = `scaleX(${((lv - a) / (b - a)).toFixed(3)})`; u.lv.style.setProperty('--tier', TIERS[(E.milestonesPassed(lv) + 1) % TIERS.length]);
      text(u.price, E.fmt(cost)); cls(u.b, 'can', s.money >= cost); cls(u.b, 'slow', k === slow);
      const label = `${UPS[k].name}, уровень ${lv}, ${now}. Купить ${n}: ${E.fmt(cost)}`; if (u.b.ariaLabel !== label) u.b.setAttribute('aria-label', label);
    });
    document.querySelectorAll('[data-bulk]').forEach(b => cls(b, 'on', b.dataset.bulk === String(s.bulk)));
  }

  pills() {
    const { rt } = this.g, list = [];
    if (rt.boost > 0) list.push(['boost', '', `Скорость ×2, ${E.fmtTime(rt.boost)}`]);
    if (rt.expo) list.push(['expo', rt.expo.line, `${LINES[rt.expo.line].name} ×3, ${E.fmtTime(rt.expo.left)}`]);
    if (rt.jam) list.push(['jamp', rt.jam.line, `Поломка на линии ${rt.jam.line + 1}`]);
    const box = $('pills'), key = list.map(p => p[0] + p[1]).join();
    if (this.pillKey !== key) { this.pillKey = key; box.innerHTML = list.map(([c, l]) => `<button class="${c}" ${l === '' ? 'disabled' : `data-line="${l}"`}></button>`).join(''); }
    list.forEach((p, k) => text(box.children[k], p[2]));
  }

  badges() {
    const { s } = this.g, n = {
      orders: s.orders.filter(o => o.need && o.have >= o.need).length, goals: GOALS.filter(g => E.goalReady(s, g)).length,
      lab: RESEARCH.filter(r => s.research[r.id] < r.max && s.chips >= r.cost(s.research[r.id])).length ? '!' : 0, move: E.patentGain(s) >= Math.max(10, s.patents * 0.25) ? '!' : 0,
    };
    for (const [k, v] of Object.entries(n)) { const i = document.querySelector(`[data-tab=${k}] i`); text(i, v ? String(v) : ''); cls(i, 'on', v); }
  }

  tips() {
    const { s } = this.g, t = s.tut, on = t < TIPS.length && !this.tab && $('modal').hidden, f0 = this.g.focus === 0;
    $('tip').hidden = !on; if (on) text($('tip'), TIPS[t]);
    const slow = E.bottleneck(s, 0); this.ups.forEach((u, k) => cls(u.b, 'hint', on && f0 && t === 1 && k === slow && s.money >= E.upgradeCost(s, 0, k, E.bulkCount(s, 0, k))));
    cls($('hire'), 'hint', on && f0 && t === 2 && s.money >= E.hireCost(0)); $('hand').hidden = !(on && f0 && t === 0);
  }

  // ---------- вкладки ----------
  show(tab) {
    this.tab = tab; $('sheet').hidden = !tab; cls($('app'), 'covered', tab); this.g.sfx('tap');
    document.querySelectorAll('[data-tab]').forEach(b => { cls(b, 'on', b.dataset.tab === tab); b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    this.sheet(true);
  }
  sheet(force) {
    if (!this.tab) { this.sig = ''; return; }
    const sig = this.tab + this['key_' + this.tab]();
    if (force || sig !== this.sig) { const old = $('sheet').firstElementChild, y = force ? 0 : old?.scrollTop || 0; this.sig = sig; $('sheet').innerHTML = `<div class="scroll">${this['view_' + this.tab]()}</div>`; $('sheet').firstElementChild.scrollTop = y; }
    this.live();
  }
  // дешёвые обновления без перерисовки
  live() {
    const { s } = this.g;
    if (this.tab === 'orders') s.orders.forEach((o, k) => {
      const el = $('o' + k); if (!el) return;
      if (o.need) { const b = el.querySelector('.bar'); if (!b) return; text(b.lastElementChild, `${E.fmt(o.have)} из ${E.fmt(o.need)}`); b.firstElementChild.style.transform = `scaleX(${o.have / o.need})`; } else text(el.querySelector('p') || el, `Новый заказ через ${E.fmtTime(Math.ceil(o.wait))}`);
    });
    if (this.tab === 'goals') GOALS.forEach(g => { const b = $('g-' + g.id); if (!b) return; const v = Math.min(g.n, g.get(s)); text(b.lastElementChild, `${E.fmt(v)} из ${E.fmt(g.n)}`); b.firstElementChild.style.transform = `scaleX(${v / g.n})`; });
    if (this.tab === 'move') { const g = E.patentGain(s), b = $('mv'); if (b) { text($('mv-n'), `+${E.fmt(g)}`); b.firstElementChild.style.transform = `scaleX(${Math.min(1, s.total / E.patentGoal(s))})`; text(b.lastElementChild, `${E.fmt(s.total)} из ${E.fmt(E.patentGoal(s))}`); } }
  }

  key_orders() { const { s } = this.g; return E.ordersOpen(s) + JSON.stringify(s.orders.map(o => o.need ? [o.line, o.who, o.need, o.money, o.have >= o.need] : 0)) + s.research.orders; }
  view_orders() {
    const { s } = this.g, ic = this.icons;
    if (!E.ordersOpen(s)) return `<h1>Заказы</h1><p>Клиенты узнают о мастерской, когда вы соберёте 20 роботов. Собрано: ${E.fmt(s.built)}.</p>`;
    return `<h1>Заказы</h1><p>Роботы идут в счёт заказа сами, как только сходят с линии. За сдачу дают монеты и чипы.</p>` + s.orders.map((o, k) => {
      if (!o.need) return `<div class="row" id="o${k}"><p></p></div>`;
      const ok = o.have >= o.need, l = LINES[o.line];
      return `<div class="row order ${ok ? 'full' : ''}" id="o${k}"><div class="top"><img src="${ic[l.id]}" alt="" width="64" height="64"><div class="grow"><h3>${CLIENTS[o.who]}</h3><p>«${l.name}», ${signed(o.need, 'робот', 'робота', 'роботов')}</p><div class="bar"><i></i><span></span></div></div></div>
        <div class="act"><div class="pay"><span><img src="${ic.coin}" alt="">${E.fmt(E.orderPay(s, o))}</span><span><img src="${ic.chip}" alt="">${chips(o.chips)}</span></div>${ok ? `<button class="buy" data-act="claim" data-id="${k}"><b>Сдать</b></button>` : `<button class="ghost" data-act="skip" data-id="${k}">Отказаться</button>`}</div></div>`;
    }).join('');
  }

  key_lab() { const { s } = this.g; return JSON.stringify(s.research) + RESEARCH.map(r => +(s.chips >= r.cost(s.research[r.id]))).join(''); }
  view_lab() {
    const { s } = this.g;
    return `<h1>Лаборатория</h1><p>Чипы дают за заказы, цели и дронов. Исследования остаются с вами после переезда.</p>` + RESEARCH.map(r => {
      const l = s.research[r.id], full = l >= r.max, c = r.cost(l);
      return `<div class="row"><div class="grow"><h3>${r.name}</h3><p>${l || !/ 0%/.test(r.text(0)) ? r.text(l) : 'Ещё не изучено'}</p>${r.max <= 20 ? `<div class="dots">${Array.from({ length: r.max }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>` : `<p>Уровень ${l} из ${r.max}</p>`}${full ? '' : `<p><b>${r.step}</b></p>`}</div>${full ? '<p>Изучено</p>' : `<button class="buy vio ${s.chips < c ? 'off' : ''}" data-act="study" data-id="${r.id}"><b>${chips(c)}</b></button>`}</div>`;
    }).join('');
  }

  key_goals() { const { s } = this.g; return GOALS.map(g => s.goals[g.id] ? 2 : +E.goalReady(s, g)).join(''); }
  view_goals() {
    const { s } = this.g, rank = g => s.goals[g.id] ? 2 : E.goalReady(s, g) ? 0 : 1;
    return `<h1>Цели</h1><p>За каждую цель дают чипы для лаборатории.</p>` + [...GOALS].sort((a, b) => rank(a) - rank(b)).map(g => {
      const r = rank(g);
      return `<div class="row ${['full', '', 'done'][r]}"><div class="grow"><h3>${g.name}</h3><p>${g.text}</p>${r === 1 ? `<div class="bar" id="g-${g.id}"><i></i><span></span></div>` : ''}</div>${r === 0 ? `<button class="buy vio" data-act="goal" data-id="${g.id}"><small>Забрать</small><b>${chips(g.chips)}</b></button>` : `<p>${r === 2 ? 'Готово' : chips(g.chips)}</p>`}</div>`;
    }).join('');
  }

  key_move() { const { s } = this.g; return [E.patentGain(s) > 0, s.patents, s.factories, s.theme].join(); }
  view_move() {
    const { s } = this.g, g = E.patentGain(s);
    return `<h1>Переезд</h1><p>Откройте фабрику в новом городе. Линии, улучшения и монеты начнутся с нуля, зато вы получите патенты: каждый навсегда даёт +3% к цене роботов.</p>
      <div class="hero"><img src="${this.icons.patent}" alt="" width="104" height="104"><b id="mv-n"></b><p>${g ? 'патентов за переезд прямо сейчас' : 'Первые 10 патентов откроются, когда вы заработаете за всё время:'}</p><div class="bar" id="mv" ${g ? 'hidden' : ''}><i></i><span></span></div><button class="buy ${g ? '' : 'off'}" data-act="move" ${g ? '' : 'disabled'}><b>Открыть новую фабрику</b></button></div>
      <div class="row"><div class="grow"><h3>Ваши патенты: ${E.fmt(s.patents)}</h3><p>${s.patents ? `Роботы стоят на ${E.fmt(s.patents * 3)}% дороже. Переездов: ${s.factories}.` : 'Появятся после первого переезда.'}</p></div></div>
      <h2>Оформление цеха</h2><div class="themes">${THEMES.map((t, k) => { const ok = k <= s.factories; return `<button data-act="theme" data-id="${k}" class="${s.theme === k ? 'on' : ''}" style="background:linear-gradient(120deg,${t.floor} 62%,${t.edge} 62%)" ${ok ? '' : 'disabled'}>${ok ? t.name : `Фабрика ${k + 1}`}</button>`; }).join('')}</div>`;
  }

  key_settings() { const { s } = this.g; return [s.sound, s.quality].join(); }
  view_settings() {
    const { s } = this.g, seg = (act, now, list) => `<div class="seg">${list.map(([v, t]) => `<button data-act="${act}" data-id="${v}" class="${String(now) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    return `<h1>Настройки</h1><p>Игра сохраняется сама, на этом устройстве.</p>
      <div class="set"><span>Звук</span>${seg('sound', s.sound, [['true', 'Вкл.'], ['false', 'Выкл.']])}</div>
      <div class="set"><span>Графика</span>${seg('quality', s.quality, [['auto', 'Авто'], ['high', 'Макс.'], ['low', 'Легче']])}</div>
      <h2>Иконка на айфоне</h2><ol><li>Откройте игру в Safari.</li><li>Нажмите «Поделиться», затем «На экран „Домой“».</li><li>Запускайте с иконки: игра откроется во весь экран и будет работать без интернета.</li></ol>
      <p style="margin:10px auto 0">У игры на экране «Домой» своё сохранение, отдельное от Safari. Перенести прогресс можно кодом.</p>
      <h2>Перенос прогресса</h2><div class="btns"><button class="ghost" data-act="export">Получить код</button><button class="ghost" data-act="import">Ввести код</button></div>
      <h2>Начать заново</h2><div class="btns"><button class="ghost red" data-act="reset">Стереть всю игру</button></div>`;
  }

  act(a, id) {
    const g = this.g, s = g.s;
    if (a === 'claim') { const r = E.claimOrder(s, +id); if (r) { g.sfx('level'); this.toast(`Заказ сдан: +${E.fmt(r.pay)} и ${chips(r.chips)}`); g.save(); } }
    else if (a === 'skip') this.ask('Отказаться от заказа?', 'Новый придёт через 45 секунд.', 'Отказаться', () => { E.skipOrder(s, +id); this.sheet(false); });
    else if (a === 'study') { if (E.buyResearch(s, id)) { g.sfx('buy'); g.save(); } else { g.sfx('no'); this.toast('Не хватает чипов'); } }
    else if (a === 'goal') { if (E.claimGoal(s, id)) { g.sfx('level'); g.save(); } }
    else if (a === 'theme') { s.theme = +id; g.theme(); g.sfx('buy'); g.save(); }
    else if (a === 'move') { const n = E.patentGain(s); this.ask('Открыть новую фабрику?', `Вы получите ${signed(n, 'патент', 'патента', 'патентов')}. Линии, улучшения, заказы и монеты начнутся с нуля. Чипы, исследования и цели останутся.`, 'Переехать', () => { this.show(''); g.move(); }, this.icons.patent); }
    else if (a === 'sound') { s.sound = id === 'true'; g.sound(); g.sfx('buy'); g.save(); }
    else if (a === 'quality') { s.quality = id; g.quality(); g.save(); }
    else if (a === 'export') this.exportCode();
    else if (a === 'import') this.importCode();
    else if (a === 'reset') this.ask('Стереть всю игру?', 'Прогресс пропадёт навсегда, вернуть его нельзя.', 'Стереть', () => g.reset());
    if (this.tab) this.sheet(false); this.tick();
  }

  // ---------- окна ----------
  modal(html, onCancel) {
    const m = $('modal'), c = m.firstElementChild; this.back = document.activeElement; c.innerHTML = html; m.hidden = false; this.modalCancel = onCancel; c.tabIndex = -1; c.focus({ preventScroll: true });
    m.onclick = e => { if (e.target === m) onCancel?.(); }; return c;
  }
  close() { $('modal').hidden = true; $('modal').firstElementChild.innerHTML = ''; this.modalCancel = null; this.back?.isConnected && this.back.focus?.({ preventScroll: true }); this.nextModal(); }
  // окна, которые открывает сама игра, встают в очередь и не перекрывают друг друга
  queue(fn) { (this.waiting ||= []).push(fn); if ($('modal').hidden) this.nextModal(); }
  nextModal() { this.waiting?.shift()?.(); }
  ask(title, body, yes, fn, img) {
    const c = this.modal(`${img ? `<img src="${img}" alt="" width="110" height="110">` : ''}<h2 id="m-title">${title}</h2><p>${body}</p><div class="btns"><button class="ghost" style="flex:1;min-height:54px">Отмена</button><button class="buy"><b>${yes}</b></button></div>`, () => this.close());
    const [no, ok] = c.querySelectorAll('button'); no.onclick = () => this.close(); ok.onclick = () => { this.close(); fn(); };
  }
  info(title, body, ok = 'Продолжить', img = '', done) {
    const end = () => { this.close(); done?.(); }, c = this.modal(`${img ? `<img src="${img}" alt="" width="130" height="130">` : ''}<h2 id="m-title">${title}</h2>${body}<div class="btns"><button class="buy"><b>${ok}</b></button></div>`, end); c.querySelector('button').onclick = end;
  }
  offline(r) {
    this.queue(() => this.info('Пока вас не было', `<div class="big">+${E.fmt(r.money)}</div><p>Собрано ${signed(r.robots, 'робот', 'робота', 'роботов')} за ${E.fmtTime(r.sec)}.${r.capped ? ' Склад заполнился: увеличьте его в лаборатории.' : ''}</p>`, 'Отлично', this.icons.worker, () => this.g.sfx('level')));
  }
  exportCode() {
    const code = toCode(this.g.s), c = this.modal(`<h2 id="m-title">Код сохранения</h2><p>Скопируйте его и вставьте в игре на другом устройстве.</p><textarea readonly aria-label="Код сохранения"></textarea><div class="btns"><button class="ghost" style="flex:1;min-height:54px">Закрыть</button><button class="buy"><b>Скопировать</b></button></div>`, () => this.close());
    const t = c.querySelector('textarea'), [no, ok] = c.querySelectorAll('button'); t.value = code; no.onclick = () => this.close();
    ok.onclick = async () => { let done = false; try { await navigator.clipboard.writeText(code); done = true; } catch { t.focus(); t.setSelectionRange(0, code.length); try { done = document.execCommand('copy'); } catch { /* скопируют вручную */ } } text(ok.firstElementChild, done ? 'Скопировано' : 'Скопируйте вручную'); };
  }
  importCode() {
    const c = this.modal(`<h2 id="m-title">Ввести код</h2><p id="im-p">Прогресс на этом устройстве заменится.</p><textarea aria-label="Код сохранения" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><div class="btns"><button class="ghost" style="flex:1;min-height:54px">Отмена</button><button class="buy"><b>Загрузить</b></button></div>`, () => this.close());
    const [no, ok] = c.querySelectorAll('button'); no.onclick = () => this.close();
    ok.onclick = () => { const s = fromCode(c.querySelector('textarea').value); if (!s) { text($('im-p'), 'Код не подошёл. Проверьте, что он скопирован целиком.'); this.g.sfx('no'); return; } this.close(); this.show(''); this.g.replace(s); };
  }

  toast(t) { const el = $('toast'); text(el, t); el.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => el.classList.remove('on'), 2200); }
  float(x, y, t, gold) {
    const b = this.floats[this.floatAt]; this.floatAt = (this.floatAt + 1) % this.floats.length; b.textContent = t; b.className = gold ? 'gold' : '';
    b.getAnimations?.().forEach(a => a.cancel()); const p = k => `translate(${x.toFixed(0)}px,${(y - k).toFixed(0)}px) translate(-50%,-50%)`;
    b.animate?.([{ transform: p(0) + ' scale(.6)', opacity: 0 }, { transform: p(14) + ' scale(1.1)', opacity: 1, offset: 0.18 }, { transform: p(34), opacity: 1, offset: 0.7 }, { transform: p(52), opacity: 0 }], { duration: gold ? 1500 : 1050, easing: 'ease-out' });
  }
  place(id, p, show) { const e = $(id); if (e.hidden === show) e.hidden = !show; if (show) e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
  colors(floor) { document.documentElement.style.setProperty('--floor', floor); document.querySelector('meta[name=theme-color]').content = floor; }
  ready() { $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 500); }
}
