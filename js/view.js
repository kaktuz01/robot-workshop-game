// Мастерская на экране: столы, лента, роботы, посылка. Только показывает, решений не принимает.
import { BOTS } from './data.js';
import * as art from './art.js';
import * as E from './economy.js';

const $ = id => document.getElementById(id), COLS = 2, ROWS = 4;
const LOCK = '<svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
export const IMG = { bot: BOTS.map((_, i) => art.uri(art.bot(i))), gold: BOTS.map((_, i) => art.uri(art.goldBot(i))), ghost: BOTS.map((_, i) => art.uri(art.ghostBot(i))) };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class View {
  constructor(onTap) {
    this.stage = $('stage'); this.fx = $('fx'); this.sig = []; this.wallAt = -1; this.crateT = -1;
    $('benches').innerHTML = BOTS.map((b, i) => `<button class="bench" data-i="${i}"></button>`).join(''); this.el = [...$('benches').children];
    this.el.forEach((b, i) => {
      b.addEventListener('pointerdown', e => { if (!e.button) onTap(i); });
      b.addEventListener('click', e => { if (e.detail === 0) onTap(i); });      // клавиатура и VoiceOver
    });
    this.parts = this.el.map(() => null);
    // запас готовых элементов: во время игры ничего не создаётся
    const pool = (n, tag, init) => { const a = Array.from({ length: n }, () => { const e = document.createElement(tag); init?.(e); this.fx.append(e); return e; }); a.at = 0; return a; };
    this.riders = pool(36, 'img', e => { e.alt = ''; }); this.nums = pool(18, 'b'); this.bits = pool(60, 'i');
    $('crate').innerHTML = art.ICON.crate; this.resize();
  }

  resize() {
    const r = this.stage.getBoundingClientRect(), W = this.W = r.width, H = this.H = r.height; if (W < 10 || H < 10) return;
    const low = 26, wall = Math.round(Math.min(96, Math.max(50, H * 0.17))), belt = Math.round(Math.min(74, Math.max(48, W * 0.155))), gh = H - wall - low, cw = (W - belt) / COLS;
    const k = this.k = Math.min(1.45, (cw - 6) / 170, gh / ROWS / 104), row = gh / ROWS; this.wallH = wall;
    $('wall').style.height = wall + 'px'; Object.assign($('belt').style, { left: (W - belt) / 2 + 'px', width: belt + 'px', top: wall - 4 + 'px' });
    this.pos = this.el.map((b, i) => {
      const c = i % COLS, n = Math.floor(i / COLS), cx = c ? W / 2 + belt / 2 + cw / 2 : cw / 2, x = cx - 80 * k, y = wall + row * n + (row - 104 * k) / 2 - 1;
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(3)})`; return { x: cx, y: y + 45 * k };
    });
  }

  // перерисовка стола только при смене вида
  bench(s, i, on, tip) {
    const b = s.benches[i], el = this.el[i], can = E.canOpen(s, i), rich = can && s.money >= E.openCost(i), sig = [b.open, b.auto, can, tip].join();
    if (sig !== this.sig[i]) {
      this.sig[i] = sig;
      el.innerHTML = b.open
        ? `<span class="ring"></span>${b.auto ? `<span class="mas">${art.master(i)}</span>` : ''}<span class="tab">${art.table(i)}</span><img class="g" alt="" src="${IMG.ghost[i]}"><img class="b" alt="" src="${IMG.bot[i]}"><span class="hit" hidden><i></i></span><span class="tag"></span>${tip ? '<span class="hand"></span>' : ''}`
        : `<span class="ring"></span><span class="cov">${art.covered()}</span><span class="sell ${can ? '' : 'lock'}">${can ? `<span class="c2">${E.fmt(E.openCost(i))}</span>` : LOCK}</span>`;
      const q = c => el.querySelector(c); this.parts[i] = b.open ? { b: q('.b'), hit: q('.hit'), line: q('.hit i'), tag: q('.tag') } : { sell: q('.sell') };
      el.setAttribute('aria-label', b.open ? `Стол: ${BOTS[i].name}` : `Закрытый стол: ${BOTS[i].name}`);
    }
    if (el.classList.contains('on') !== on) el.classList.toggle('on', on);
    const p = this.parts[i]; if (b.open) { const t = 'ур. ' + b.lvl; if (p.tag.textContent !== t) p.tag.textContent = t; } else p.sell.classList.toggle('can', rich);
  }
  wall(done) { if (this.wallAt !== done) { this.wallAt = done; $('wall').innerHTML = art.wall(done); } }

  progress(i, p, busy) {
    const q = this.parts[i]; if (!q?.b) return;
    q.b.style.clipPath = `inset(${((1 - p) * 100).toFixed(1)}% -10% 0 -10%)`; if (q.hit.hidden === busy) q.hit.hidden = !busy; if (busy) q.line.style.transform = `translateY(${((1 - p) * 70).toFixed(1)}px)`;
  }
  tapped(i) { const e = this.el[i]; e.classList.remove('tapd'); void e.offsetWidth; e.classList.add('tapd'); this.burst(this.pos[i].x, this.pos[i].y, [BOTS[i].color, '#fff', '#ffe04d'], 5, 34); }

  take(a) { const e = a[a.at]; a.at = (a.at + 1) % a.length; e.getAnimations?.().forEach(x => x.cancel()); return e; }
  // готовый робот прыгает на ленту и уезжает в город
  ship(i, gold) {
    const e = this.take(this.riders), a = this.pos[i], k = this.k, w = 58 * k, src = gold ? IMG.gold[i] : IMG.bot[i], cx = this.W / 2 + (Math.random() - 0.5) * 8, y1 = a.y + 8 * k, y2 = this.wallH - w * 0.25;
    if (e.getAttribute('src') !== src) e.src = src; e.style.width = w + 'px'; e.style.zIndex = Math.round(a.y);
    const at = (x, y, s = 1, sy = s) => `translate(${(x - w / 2).toFixed(1)}px,${(y - w * 0.6).toFixed(1)}px) scale(${s},${sy})`, go = (y1 - y2) / 62, T = 0.55 + go, h = 0.55 / T;
    e.animate?.([{ transform: at(a.x, a.y), opacity: 1 }, { transform: at((a.x + cx) / 2, a.y - 34 * k, 1.06), opacity: 1, offset: h * 0.5 }, { transform: at(cx, y1, 1.08, 0.9), opacity: 1, offset: h }, { transform: at(cx, y1), opacity: 1, offset: Math.min(0.97, h + 0.03) }, { transform: at(cx, y2, 0.8), opacity: 1, offset: 0.985 }, { transform: at(cx, y2 - 4, 0.75), opacity: 0 }], { duration: (calm.matches ? 0.1 : T) * 1000, easing: 'linear' });
    if (gold) this.burst(a.x, a.y, ['#ffe04d', '#fff', '#ffb528'], 16, 70);
  }
  number(i, t, gold) {
    const e = this.take(this.nums), x = this.pos[i].x, y = this.pos[i].y - 34 * this.k; e.textContent = t; e.className = gold ? 'gold' : ''; const at = (k, s = 1) => `translate(${x.toFixed(0)}px,${(y - k).toFixed(0)}px) translate(-50%,-50%) scale(${s})`;
    e.animate?.([{ transform: at(0, 0.6), opacity: 0 }, { transform: at(10, 1.1), opacity: 1, offset: 0.2 }, { transform: at(22), opacity: 1, offset: 0.7 }, { transform: at(34), opacity: 0 }], { duration: gold ? 1500 : 1000, easing: 'ease-out' });
  }
  burst(x, y, colors, n, far) {
    if (calm.matches) return;
    for (let k = 0; k < n; k++) {
      const e = this.take(this.bits), a = Math.random() * 6.283, d = far * (0.4 + Math.random() * 0.7), s = 6 + Math.random() * 6, q = Math.random() < 0.5 ? '50%' : '2px';
      e.style.cssText = `width:${s}px;height:${s}px;border-radius:${q};background:${colors[k % colors.length]};border:1.5px solid #2c2348`;
      const at = (m, z, f) => `translate(${(x + Math.cos(a) * d * m).toFixed(1)}px,${(y + Math.sin(a) * d * m + f).toFixed(1)}px) rotate(${(a * 200 * m).toFixed(0)}deg) scale(${z})`;
      e.animate?.([{ transform: at(0, 1, 0), opacity: 1 }, { transform: at(0.8, 1, 0), opacity: 1, offset: 0.55 }, { transform: at(1, 0.2, 22), opacity: 0 }], { duration: 450 + Math.random() * 350, easing: 'cubic-bezier(.1,.7,.4,1)' });
    }
  }
  confetti() { for (const [a, b] of [[0.25, 0.35], [0.75, 0.35], [0.5, 0.6]]) this.burst(this.W * a, this.H * b, ['#ff4f6b', '#ffc42e', '#58c27a', '#4a83ff', '#8c62f2'], 18, 130); }

  sendCrate() { this.crateT = 0; this.dir = Math.random() < 0.5 ? 1 : -1; $('crate').hidden = false; }
  hideCrate() { this.crateT = -1; $('crate').hidden = true; }
  tick(dt) {
    if (this.crateT < 0) return; this.crateT += dt / 12; const t = this.crateT; if (t >= 1) return this.hideCrate();
    this.cx = this.W / 2 + this.dir * (t * 2 - 1) * (this.W / 2 + 60); this.cy = this.H * 0.42 + Math.sin(t * 15) * 26; $('crate').style.transform = `translate(${this.cx.toFixed(1)}px,${this.cy.toFixed(1)}px) rotate(${(Math.sin(t * 24) * 5).toFixed(1)}deg)`;
  }
}
