// Хранение: основная запись, запасная копия и код для переноса на другой телефон.
import { sanitize } from './economy.js';
const KEY = 'robot-workshop.save', BACK = 'robot-workshop.backup', OWNER = 'robot-workshop.owner', PREFIX = 'ROBO1.';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const parse = t => { if (!t) return null; try { return sanitize(JSON.parse(t)); } catch { return null; } };

let frozen = false;
export function load() {
  const main = parse(get(KEY)); if (main) { put(BACK, get(KEY)); return main; }
  return parse(get(BACK));
}
export function save(s, now = Date.now()) { if (frozen) return false; s.t = now; return put(KEY, JSON.stringify(s)); }
export const freeze = () => { frozen = true; };
export function wipe() { try { localStorage.removeItem(KEY); localStorage.removeItem(BACK); } catch { /* хранилище недоступно */ } }

export const toCode = s => PREFIX + btoa(JSON.stringify(s));
export function fromCode(text) {
  const t = String(text).replace(/\s+/g, ''); if (!t.startsWith(PREFIX)) return null;
  try { return parse(atob(t.slice(PREFIX.length))); } catch { return null; }
}
// Две открытые копии затирали бы сохранение друг друга: работает только последняя.
export function claimOwnership(onLost) {
  const me = Math.random().toString(36).slice(2); put(OWNER, me);
  addEventListener('storage', e => { if (e.key === OWNER && e.newValue && e.newValue !== me && !frozen) { freeze(); onLost(); } });
}
export function persist() { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* не поддерживается */ } }
