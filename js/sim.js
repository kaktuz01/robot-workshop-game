// Движение роботов по ленте. Одна линия = очередь предметов, которые по одному проходят три станции.
export const X_IN = -3.95, X_OUT = 3.7, ST_X = [-2.35, 0, 2.35], GAP = 1.12, BELT_V = 3.2;
const STEP = 1 / 120, MOVE = GAP / BELT_V;

export class LineSim {
  constructor() { this.items = []; this.acc = 0; this.want = 0; this.moving = false; this.jam = -1; this.next = 1; }

  clear() { this.items.length = 0; this.want = 0; this.jam = -1; this.acc = 0; }

  tap(power) {
    let hit = false;
    for (const it of this.items) if (it.busy) { it.p = Math.min(1, it.p + power); hit = true; }
    if (this.want < 1) this.want = 1;
    return hit;
  }

  // cad — секунды между роботами на каждой станции; onDone(j, item), onOut(item)
  run(dt, cad, auto, gold, onDone, onOut) {
    this.acc += dt;
    while (this.acc >= STEP) { this.acc -= STEP; this.step(cad, auto, gold, onDone, onOut); }
  }

  step(cad, auto, gold, onDone, onOut) {
    const q = this.items; let moving = false;
    for (let k = 0; k < q.length; k++) {
      const it = q[k], sx = it.stage < 3 ? ST_X[it.stage] : Infinity;
      const lim = Math.min(sx, k ? q[k - 1].x - GAP : Infinity);
      if (it.x < lim) { it.x = Math.min(lim, it.x + BELT_V * STEP); moving = true; }
      it.busy = it.x >= sx;
      if (it.busy) {
        const j = it.stage, rate = this.jam === j ? 0.25 : 1;
        it.p += STEP * rate / Math.max(0.12, cad[j] - MOVE);
        if (it.p >= 1) { it.p = 0; it.busy = false; it.stage++; if (it.stage === 2) it.gold = gold(); onDone(j, it); }
      }
    }
    if (q.length && q[0].x >= X_OUT) onOut(q.shift());
    if ((auto || this.want) && (!q.length || q[q.length - 1].x >= X_IN + GAP)) {
      q.push({ id: this.next++, x: X_IN, stage: 0, p: 0, busy: false, gold: false });
      this.want = 0; moving = true;
    }
    this.moving = moving;
  }

  // Заполнить ленту сразу, чтобы при входе в игру цех уже работал.
  warm(cad) { const no = () => {}; for (let t = 0; t < 30; t += STEP) this.step(cad, true, () => false, no, no); }
}
