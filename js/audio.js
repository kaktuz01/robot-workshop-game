// Короткие звуки, которые синтезируются на лету: файлов нет, поэтому всё работает без интернета.
let ctx = null, out = null, last = {};
export const sound = { on: true };

// iOS разрешает звук только после касания и «усыпляет» его при сворачивании.
export function wake() {
  if (!sound.on) return;
  try {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ctx = new A(); out = ctx.createGain(); out.gain.value = 0.5; const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
  } catch { ctx = null; }
}
function tone(f, t, len, vol, type = 'triangle', to = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, at); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.02);
}
const SOUNDS = {
  tap: () => tone(190, 0, 0.09, 0.22, 'triangle', 110),
  sell: () => { tone(988, 0, 0.09, 0.07, 'sine'); tone(1319, 0.06, 0.16, 0.07, 'sine'); },
  gold: () => [1047, 1319, 1568, 2093].forEach((f, k) => tone(f, k * 0.06, 0.25, 0.1, 'sine')),
  buy: () => { tone(420, 0, 0.09, 0.16); tone(630, 0.05, 0.12, 0.14); },
  level: () => [523, 659, 784, 1047].forEach((f, k) => tone(f, k * 0.07, 0.22, 0.14)),
  open: () => [392, 523, 659, 784, 1047].forEach((f, k) => { tone(f, k * 0.09, 0.34, 0.16); tone(f / 2, k * 0.09, 0.34, 0.1, 'sine'); }),
  no: () => tone(170, 0, 0.13, 0.13, 'sine', 120),
  drone: () => { tone(740, 0, 0.14, 0.09, 'sine', 880); tone(740, 0.2, 0.14, 0.09, 'sine', 880); },
  jam: () => { tone(200, 0, 0.16, 0.1, 'sawtooth', 130); tone(200, 0.22, 0.16, 0.1, 'sawtooth', 130); },
  fix: () => { tone(330, 0, 0.07, 0.16, 'square'); tone(494, 0.09, 0.07, 0.12, 'square'); tone(880, 0.18, 0.2, 0.12, 'sine'); },
};
const PAUSE = { sell: 160, tap: 45, buy: 60, no: 150 };
export function play(name) {
  if (!sound.on || !ctx || ctx.state !== 'running') return;
  const now = performance.now(); if (now - (last[name] || 0) < (PAUSE[name] || 0)) return; last[name] = now;
  try { SOUNDS[name](); } catch { /* звук не должен ломать игру */ }
}
