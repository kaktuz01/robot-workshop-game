// Панели, вкладки и окна. Читает состояние и вызывает действия из game.
import { BOTS, PLACES, RESEARCH, TOWNS } from './data.js';
import * as E from './economy.js';
import * as art from './art.js';
import { IMG } from './view.js';
import { toCode, fromCode } from './store.js';

const $ = id => document.getElementById(id);
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const cls = (el, c, on) => { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const src = (el, v) => { if (el.getAttribute('src') !== v) el.setAttribute('src', v); };
const chips = n => `${E.fmt(n)} ${n >= 1000 ? 'чипов' : E.plural(n, 'чип', 'чипа', 'чипов')}`;
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 13l5 5 9-11"/></svg>';
export const townName = n => TOWNS[n % TOWNS.length] + (n >= TOWNS.length ? ` ${Math.floor(n / TOWNS.length) + 1}` : '');
const TIPS = ['Нажмите на стол: соберём первого Пылика', 'Улучшите стол, и роботы станут дороже', 'Наймите мастера: он работает сам, даже когда игра закрыта', 'Соберите 5 Пыликов, и они уберут площадь'];

export class UI {
  constructor(game) {
    this.g = game; this.tab = ''; this.sig = ''; this.fresh = null; this.down = false; this.waiting = [];
    document.querySelectorAll('[data-icon]').forEach(i => i.innerHTML = art.ICON[i.dataset.icon]); this.bind();
  }
  bind() {
    const g = this.g;
    addEventListener('pointerdown', () => { this.down = true; }, true); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { this.down = false; }, true);
    // нажатие покупает раз, удержание повторяет
    let timer = 0, held = false; const up = $('up'), stop = () => { clearTimeout(timer); timer = 0; };
    up.addEventListener('pointerdown', () => { held = false; stop(); const again = () => { if (!g.upgrade()) return stop(); held = true; timer = setTimeout(again, 110); }; timer = setTimeout(again, 420); });
    for (const e of ['pointerup', 'pointerleave', 'pointercancel']) up.addEventListener(e, stop); document.addEventListener('visibilitychange', stop);
    up.addEventListener('click', () => { if (held) { held = false; return; } g.upgrade() || g.sfx('no'); });
    $('hire').onclick = () => g.hire() || g.sfx('no'); $('open').onclick = () => g.open() || g.sfx('no'); $('city').onclick = () => this.show('town');
    $('task').onclick = () => { const t = E.task(g.s); if (t?.ready) this.finish(); else if (this.tab === 'town') this.show(''); else this.show('town'); };
    document.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => { const v = b.dataset.bulk; g.s.bulk = v === 'max' ? v : +v; g.sfx('tap'); this.tick(); });
    $('gear').onclick = () => this.show(this.tab === 'settings' ? '' : 'settings'); document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.show(b.dataset.tab));
    $('sheet').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act, b.dataset.id); });
    $('crate').addEventListener('pointerdown', () => g.catchCrate()); $('crate').addEventListener('click', e => { if (e.detail === 0) g.catchCrate(); });
    document.addEventListener('contextmenu', e => { if (!e.target.closest('textarea')) e.preventDefault(); });
    document.addEventListener('touchmove', e => { if (e.cancelable && !e.target.closest('.scroll,.card,textarea')) e.preventDefault(); }, { passive: false });   // страница не «резинит»
    addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('modal').hidden) this.cancel?.(); else if (this.tab) this.show(''); });
  }

  // ---------- каждые ~100 мс ----------
  tick() {
    const g = this.g, s = g.s, i = g.sel, b = s.benches[i], d = BOTS[i], v = g.view;
    text($('money'), E.fmt(s.money)); text($('chips'), E.fmt(s.chips)); const inc = E.autoIncome(s) * (g.boost > 0 ? 2 : 1); text($('income'), inc > 0 ? `+${E.fmt(inc)}/с` : 'мастеров пока нет');
    s.benches.forEach((_, k) => v.bench(s, k, k === i, s.tut === 0 && k === 0)); v.wall(E.placesDone(s));
    show($('boost'), g.boost > 0); if (g.boost > 0) text($('boost'), `Скорость ×2, ${E.fmtTime(g.boost)}`);
    // задание города
    const t = E.task(s), el = $('task'), bar = el.querySelector('.bar'); cls(el, 'ready', t?.ready); show(bar, t && !t.ready && !t.locked);
    if (!t) { src($('t-img'), IMG.bot[7]); text($('t-name'), `${townName(s.towns)} восстановлен!`); text($('t-go'), 'Дальше'); }
    else {
      src($('t-img'), IMG.bot[t.bot]); text($('t-name'), `${PLACES[t.place].name}: ${t.text.toLowerCase()}`); text($('t-go'), t.ready ? 'Готово!' : t.locked ? `Нужен ${BOTS[t.bot].name}` : '');
      text(bar.lastElementChild, `${BOTS[t.bot].name}: ${E.fmt(t.have)} из ${E.fmt(t.n)}`); bar.firstElementChild.style.transform = `scaleX(${(t.have / t.n).toFixed(4)})`;
    }
    // выбранный стол
    src($('d-img'), IMG.bot[i]); text($('d-name'), d.name); const can = E.canOpen(s, i);
    show($('bulk'), b.open); show($('up'), b.open); show($('hire'), b.open && !b.auto); cls($('up').parentNode, 'two', b.open && !b.auto); show($('open'), can); show($('city'), !b.open && !can);
    if (b.open) {
      const n = E.bulkCount(s, i), c = E.upgradeCost(s, i, n), a = E.prevMilestone(b.lvl), m = E.nextMilestone(b.lvl), gift = E.milestoneGift(b.lvl);
      text($('d-text'), b.auto ? `Приносит ${E.fmt(E.income(s, i))}/с` : `Робот стоит ${E.fmt(E.price(s, i))}`);
      text($('u-text'), b.auto ? `Улучшить${n > 1 ? ' ×' + n : ''}: на ${m} ур. ${gift} ×2` : `Улучшить${n > 1 ? ' ×' + n : ''}`); $('up').querySelector('.mini i').style.transform = `scaleX(${((b.lvl - a) / (m - a)).toFixed(3)})`;
      text($('u-cost'), E.fmt(c)); cls($('up'), 'off', s.money < c); text($('h-cost'), E.fmt(E.hireCost(i))); cls($('hire'), 'off', s.money < E.hireCost(i));
    } else { text($('d-text'), can ? `${d.role[0].toUpperCase() + d.role.slice(1)}. Стоит ${E.fmt(E.price(s, i, 1))} за штуку.` : `Придёт, когда вы восстановите: ${PLACES[i - 1].name.toLowerCase()}`); text($('o-cost'), E.fmt(E.openCost(i))); cls($('open'), 'off', s.money < E.openCost(i)); }
    document.querySelectorAll('[data-bulk]').forEach(x => cls(x, 'on', x.dataset.bulk === String(s.bulk)));
    // значки и подсказки
    const badge = (k, x) => { const e = document.querySelector(`[data-tab=${k}] i`); text(e, x ? '!' : ''); cls(e, 'on', x); };
    badge('town', t?.ready || !t); badge('lab', RESEARCH.some(r => s.research[r.id] < r.max && s.chips >= r.cost(s.research[r.id])));
    const on = s.tut < TIPS.length && !this.tab && $('modal').hidden; show($('tip'), on); if (on) text($('tip'), TIPS[s.tut]);
    cls($('up'), 'hint', on && s.tut === 1 && i === 0 && s.money >= E.upgradeCost(s, 0, 1)); cls($('hire'), 'hint', on && s.tut === 2 && i === 0 && s.money >= E.hireCost(0));
    if (this.tab) this.sheet(false);
  }

  // ---------- вкладки ----------
  show(tab) {
    if (tab !== this.tab) this.g.sfx('tap'); if (tab !== 'town') this.fresh = null; this.tab = tab; show($('sheet'), tab); $('dock').inert = $('stage').inert = !!tab;
    document.querySelectorAll('[data-tab]').forEach(b => { cls(b, 'on', b.dataset.tab === tab); b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    this.sheet(true); if (tab === 'town') $('sheet').querySelector('.current')?.scrollIntoView({ block: 'center' });
    this.g.running(!tab);
  }
  sheet(force) {
    if (!this.tab) { if (this.sig) { this.sig = ''; $('sheet').innerHTML = ''; } return; }
    const sig = this.tab + this['key_' + this.tab]();
    if (force || (sig !== this.sig && !this.down)) { const y = force ? 0 : $('sheet').firstElementChild?.scrollTop || 0; this.sig = sig; $('sheet').innerHTML = `<div class="scroll">${this['view_' + this.tab]()}</div>`; $('sheet').firstElementChild.scrollTop = y; }
    const t = E.task(this.g.s), b = $('tw'); if (b && t) { text(b.lastElementChild, `${E.fmt(t.have)} из ${E.fmt(t.n)}`); b.firstElementChild.style.transform = `scaleX(${(t.have / t.n).toFixed(4)})`; }
  }

  key_town() { const s = this.g.s, t = E.task(s); return [s.step, s.towns, t?.ready, t?.locked, this.fresh?.step].join(); }
  view_town() {
    const s = this.g.s, t = E.task(s), done = E.placesDone(s), f = this.fresh;
    const head = t ? `<h1>${townName(s.towns)}</h1><p>Восстановлено ${done} из ${PLACES.length}. Каждое место даёт +20% к доходу.</p>`
      : `<div class="place"><div class="info"><h3>${townName(s.towns)} снова живёт!</h3><p>Вас зовут в ${townName(s.towns + 1)}. Там столы и деньги начнутся с нуля, задания станут больше, но слава о вас уже идёт: роботы будут стоить на ${Math.round(100 / (1 + s.towns + s.fame))}% дороже. Чипы и лаборатория останутся.</p><button class="buy" data-act="newtown"><b>Поехать в ${townName(s.towns + 1)}</b></button></div></div>`;
    return head + PLACES.map((p, i) => {
      const n = Math.max(0, Math.min(3, s.step - i * 3)), now = t && i === done, was = f && f.place === i, mode = n === 3 ? '' : now ? 'current' : 'far';
      const pic = `<div class="pic">${now || was ? art.scene(i, n, was ? f.k + 1 : 0) : `<img alt="" loading="lazy" src="${art.uri(art.scene(i, n))}">`}</div>${was ? `<div class="say">«${f.done}»</div>` : ''}`;
      let body = n === 3 ? '' : now ? `<p>${p.intro}</p><div class="steps">${p.steps.map((x, k) => `<div class="${k < n ? 'ok' : k === n ? 'now' : ''}"><i>${k < n ? CHECK : ''}</i>${x.do}</div>`).join('')}</div>` : `<p>Сначала восстановите: ${PLACES[i - 1].name.toLowerCase()}</p>`;
      if (now) body += t.ready ? `<button class="buy" data-act="finish"><b>${t.text}!</b></button>` : t.locked ? `<p>Для этого нужен робот <b>${BOTS[t.bot].name}</b>. Поставьте для него стол.</p><button class="buy" data-act="bench" data-id="${t.bot}"><b>В мастерскую</b></button>`
        : `<div class="go"><img alt="" src="${IMG.bot[t.bot]}"><span class="bar" id="tw"><i></i><span></span></span></div><p>Когда робот «${BOTS[t.bot].name}» готов, он сам идёт сюда помогать.</p>`;
      if (now) body += `<div class="gift"><span>Награда:</span><span class="c2">${E.fmt(E.price(s, t.bot) * t.n * 0.5)}</span><span>${chips(t.chips)}</span></div>`;
      return `<article class="place ${mode}">${pic}<div class="info"><h3>${p.name}${n === 3 ? '<span>Восстановлено</span>' : ''}</h3>${body}</div></article>`;
    }).join('');
  }
  finish() {
    const g = this.g, r = E.finishTask(g.s); if (!r) return; g.s.tut = Math.max(g.s.tut, 4); g.sfx(r.restored ? 'open' : 'level'); this.fresh = { ...r, step: g.s.step }; g.save();
    this.show('town'); $('sheet').querySelector('.say')?.closest('.place').scrollIntoView({ block: 'center' }); this.toast(`+${E.fmt(r.pay)} и ${chips(r.chips)}`); this.tick();
    const last = g.s.step >= E.STEPS, next = r.place + 1, town = g.s.towns;
    if (r.restored) setTimeout(() => this.queue(() => {
      if (g.s.towns !== town) return this.waiting.shift()?.();
      this.info(last ? 'Вы спасли город!' : `${PLACES[r.place].name}: готово!`, last ? `<p>Ракета в небе, на улицах праздник. ${townName(g.s.towns)} снова живёт, и всё благодаря вашим роботам.</p>` : `<p>Доход вырос на 20%. К вам в мастерскую просится новый робот: <b>${BOTS[next].name}</b>, он ${BOTS[next].role}.</p>`,
        last ? 'Ура!' : 'В мастерскую', `<div class="pic">${art.scene(r.place, 3)}</div>`, () => { if (!last) { this.show(''); g.select(next); } });
    }), 1900);
  }

  key_lab() { const s = this.g.s; return JSON.stringify(s.research) + RESEARCH.map(r => +(s.chips >= r.cost(s.research[r.id]))).join(''); }
  view_lab() {
    const s = this.g.s;
    return `<h1>Лаборатория</h1><p>Чипы дают за помощь городу и за посылки с дронов.</p>` + RESEARCH.map(r => {
      const l = s.research[r.id], full = l >= r.max, c = r.cost(l), now = !l && / 0%/.test(r.now(0)) ? 'пока не изучено' : r.now(l);
      return `<div class="row"><div class="grow"><h3>${r.name}</h3><p>Сейчас: ${now}</p>${r.max <= 20 ? `<div class="dots">${Array.from({ length: r.max }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>` : `<p>Уровень ${l} из ${r.max}</p>`}${full ? '' : `<p><b>${r.step}</b></p>`}</div>${full ? '<p>Изучено</p>' : `<button class="buy vio ${s.chips < c ? 'off' : ''}" data-act="study" data-id="${r.id}"><b>${chips(c)}</b></button>`}</div>`;
    }).join('');
  }

  key_settings() { return String(this.g.s.sound); }
  view_settings() {
    const s = this.g.s;
    return `<h1>Настройки</h1><p>Игра сохраняется сама, на этом устройстве.</p>
      <div class="set"><span>Звук</span><div class="seg">${[['true', 'Вкл.'], ['false', 'Выкл.']].map(([v, t]) => `<button data-act="sound" data-id="${v}" class="${String(s.sound) === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <h2>Иконка на айфоне</h2><ol><li>Откройте игру в Safari.</li><li>Нажмите «Поделиться», затем «На экран „Домой“».</li><li>Играйте с иконки: игра откроется во весь экран и будет работать без интернета.</li></ol>
      <h2>Перенос прогресса</h2><p style="margin:0 0 10px;color:var(--soft)">У иконки своё сохранение, отдельное от Safari. Перенести прогресс можно кодом.</p><div class="btns"><button class="ghost" data-act="export">Получить код</button><button class="ghost" data-act="import">Ввести код</button></div>
      <h2>Начать заново</h2><div class="btns"><button class="ghost red" data-act="reset">Стереть всю игру</button></div>`;
  }

  act(a, id) {
    const g = this.g, s = g.s;
    if (a === 'finish') return this.finish();
    if (a === 'bench') { this.show(''); g.select(+id); }
    else if (a === 'study') { if (E.study(s, id)) { g.sfx('level'); g.save(); } else { g.sfx('no'); this.toast('Не хватает чипов'); } }
    else if (a === 'newtown') this.ask(`Поехать в ${townName(s.towns + 1)}?`, 'Столы и деньги начнутся с нуля. Чипы, лаборатория и слава останутся.', 'Поехали', () => g.newTown());
    else if (a === 'sound') { s.sound = id === 'true'; g.sound(); g.sfx('buy'); g.save(); }
    else if (a === 'export') this.exportCode(); else if (a === 'import') this.importCode();
    else if (a === 'reset') this.ask('Стереть всю игру?', 'Прогресс пропадёт навсегда, вернуть его нельзя.', 'Стереть', () => g.reset());
    this.tick();
  }

  // ---------- окна ----------
  modal(html, onCancel) { const m = $('modal'), c = m.firstElementChild; this.back = document.activeElement; c.innerHTML = html; m.hidden = false; c.scrollTop = 0; this.cancel = onCancel; c.tabIndex = -1; c.focus({ preventScroll: true }); m.onclick = e => { if (e.target === m) onCancel?.(); }; return c; }
  close() { $('modal').hidden = true; $('modal').firstElementChild.innerHTML = ''; this.cancel = null; if (this.back?.isConnected) this.back.focus?.({ preventScroll: true }); this.waiting.shift()?.(); }
  queue(fn) { if ($('modal').hidden) fn(); else this.waiting.push(fn); }
  ask(title, body, yes, fn) { const c = this.modal(`<h2 id="m-title">${title}</h2><p>${body}</p><div class="btns"><button class="ghost">Отмена</button><button class="buy"><b>${yes}</b></button></div>`, () => this.close()); const [no, ok] = c.querySelectorAll('button'); no.onclick = () => this.close(); ok.onclick = () => { this.close(); fn(); }; }
  info(title, body, ok = 'Продолжить', top = '', done) { const end = () => { this.close(); done?.(); }, c = this.modal(`${top}<h2 id="m-title">${title}</h2>${body}<div class="btns"><button class="buy"><b>${ok}</b></button></div>`, end); c.querySelector('.btns button').onclick = end; }
  offline(r) { this.queue(() => this.info('Пока вас не было', `<div class="big">+${E.fmt(r.money)}</div><p>Мастера собрали ${E.fmt(r.robots)} ${r.robots >= 1000 ? 'роботов' : E.plural(r.robots, 'робота', 'робота', 'роботов')} за ${E.fmtTime(r.sec)}.${r.capped ? ' Склад заполнился: его можно увеличить в лаборатории.' : ''}</p>`, 'Отлично', `<div style="width:120px">${art.master(0)}</div>`, () => this.g.sfx('level'))); }
  intro(old) { this.queue(() => this.info(`${townName(this.g.s.towns)} ждёт вас`, `<p>Когда-то город славился роботами. Мастерская закрылась, и всё вокруг опустело.</p><p>Теперь она ваша. Собирайте роботов, зарабатывайте и возвращайте город к жизни.</p>${old ? '<p><b>Игра обновилась. Ваши деньги, столы и чипы сохранены.</b></p>' : ''}`, 'За дело', `<div class="pic">${art.scene(0, 0)}</div>`, () => { this.g.s.intro = true; this.g.save(); })); }
  exportCode() {
    const code = toCode(this.g.s), c = this.modal(`<h2 id="m-title">Код сохранения</h2><p>Скопируйте его и вставьте в игре на другом устройстве.</p><textarea readonly aria-label="Код сохранения"></textarea><div class="btns"><button class="ghost">Закрыть</button><button class="buy"><b>Скопировать</b></button></div>`, () => this.close());
    const t = c.querySelector('textarea'), [no, ok] = c.querySelectorAll('button'); t.value = code; no.onclick = () => this.close();
    ok.onclick = async () => { let done = false; try { await navigator.clipboard.writeText(code); done = true; } catch { t.focus(); t.setSelectionRange(0, code.length); try { done = document.execCommand('copy'); } catch { /* скопируют вручную */ } } text(ok.firstElementChild, done ? 'Скопировано' : 'Скопируйте вручную'); };
  }
  importCode() {
    const c = this.modal(`<h2 id="m-title">Ввести код</h2><p id="im-p">Прогресс на этом устройстве заменится.</p><textarea aria-label="Код сохранения" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><div class="btns"><button class="ghost">Отмена</button><button class="buy"><b>Загрузить</b></button></div>`, () => this.close());
    const [no, ok] = c.querySelectorAll('button'); no.onclick = () => this.close();
    ok.onclick = () => { const s = fromCode(c.querySelector('textarea').value); if (!s) { text($('im-p'), 'Код не подошёл. Проверьте, что он скопирован целиком.'); this.g.sfx('no'); return; } this.close(); this.g.replace(s); };
  }
  toast(t) { const el = $('toast'); cls(el, 'low', this.tab); text(el, t); void el.offsetWidth; el.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => el.classList.remove('on'), 2200); }
  ready() { $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 450); }
}
