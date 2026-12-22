// Все 3D-модели игры собираются здесь из простых тел и склеиваются в несколько больших сеток.
import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { LINES } from './data.js';

// ---------- тела ----------
const cache = new Map();
const geo = (key, make) => { if (!cache.has(key)) { let g = make(); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('uv1'); g.clearGroups(); cache.set(key, g); } return cache.get(key); };
export const box = (w, h, d, r = 0.06) => geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const cyl = (a, b, h, n = 28) => geo(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
export const ball = (r, n = 24) => geo(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)));
export const dome = r => geo(`d${r}`, () => new THREE.SphereGeometry(r, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2));
export const pill = (r, l) => geo(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 20));
export const ring = (R, r, arc = Math.PI * 2) => geo(`t${R},${r},${arc}`, () => new THREE.TorusGeometry(R, r, 12, 40, arc));
const X90 = [Math.PI / 2, 0, 0], Z90 = [0, 0, Math.PI / 2], Y90 = [0, Math.PI / 2, 0];

// ---------- материалы ----------
export const mats = {
  plastic: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  glass: new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n;varying vec3 v;void main(){vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec3 n;varying vec3 v;void main(){vec3 N=normalize(n);float f=1.-abs(dot(N,normalize(v)));float g=smoothstep(.1,.0,abs(N.x+.42))*.55+smoothstep(.04,.0,abs(N.x+.62))*.4;gl_FragColor=vec4(mix(vec3(.78,.95,1.),vec3(1.),g),.1+pow(f,2.4)*.6+g*.7);}',
  }),
};

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();

export class Kit {
  constructor() { this.parts = []; }
  add(g, color, at = [0, 0, 0], o = {}) { this.parts.push({ g, color, at, rot: o.rot || [0, 0, 0], s: o.s || 1, mat: o.mat || 'plastic', core: !!o.core }); return this; }
  // paint(part) -> {color, mat} | null позволяет перекрасить или пропустить детали
  geometry(mat, paint) {
    const list = [];
    for (const p of this.parts) {
      const look = paint ? paint(p) : p; if (!look || look.mat !== mat) continue;
      const g = p.g.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3);
      col.set(look.color); for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      Array.isArray(p.s) ? s3.set(...p.s) : s3.setScalar(p.s);
      g.applyMatrix4(m4.compose(p3.set(...p.at), q4.setFromEuler(e3.set(...p.rot)), s3)); list.push(g);
    }
    return list.length ? mergeGeometries(list) : null;
  }
  build(extra = {}) {
    const group = new THREE.Group();
    for (const k of new Set(this.parts.map(p => p.mat))) {
      const mesh = new THREE.Mesh(this.geometry(k), extra[k] || mats[k]);
      mesh.castShadow = mesh.receiveShadow = k !== 'glow' && k !== 'glass'; group.add(mesh);
    }
    return group;
  }
}

// ---------- роботы: стоят на y=0, смотрят в +z, рост около 1.25 ----------
const DARK = '#20263a', WHITE = '#f7f8fb', STEEL = '#aab3c4', EYE = '#7df6ff';
const face = (k, y, z, w = 0.5, h = 0.26, eye = EYE, gap = 0.12) => {
  k.add(box(w, h, 0.08, 0.08), DARK, [0, y, z]);
  for (const x of [-gap, gap]) k.add(ball(0.05, 14), eye, [x, y + 0.01, z + 0.04], { mat: 'glow', s: [0.9, 1.25, 0.4] });
};
const arms = (k, y, x, color, z = 0) => { for (const d of [-1, 1]) { k.add(pill(0.065, 0.2), color, [d * x, y - 0.1, z + 0.04], { rot: [-0.3, 0, d * 0.28] }); k.add(ball(0.085, 14), DARK, [d * (x + 0.05), y - 0.27, z + 0.1]); } };
const feet = (k, color = DARK, x = 0.17) => { for (const d of [-1, 1]) k.add(box(0.24, 0.14, 0.34, 0.07), color, [d * x, 0.07, 0.03]); };

const ROBOTS = [
  k => { // Пылик
    k.add(cyl(0.47, 0.5, 0.14), DARK, [0, 0.13, 0], { core: 1 });
    k.add(cyl(0.53, 0.53, 0.08, 40), '#ffc42e', [0, 0.23, 0]);
    k.add(dome(0.51), '#19b5a5', [0, 0.26, 0], { s: [1, 1.02, 1], core: 1 });
    k.add(cyl(0.13, 0.16, 0.07), WHITE, [0, 0.78, 0]);
    k.add(cyl(0.018, 0.018, 0.22, 10), STEEL, [0, 0.9, 0], { mat: 'metal' });
    k.add(ball(0.065, 14), '#ffe15a', [0, 1.03, 0], { mat: 'glow' });
    k.add(box(0.5, 0.25, 0.2, 0.08), DARK, [0, 0.45, 0.41]);
    for (const x of [-0.12, 0.12]) k.add(ball(0.055, 16), EYE, [x, 0.46, 0.51], { mat: 'glow', s: [0.9, 1.25, 0.4] });
    for (const d of [-1, 1]) { k.add(cyl(0.15, 0.17, 0.07, 18), '#ffc42e', [d * 0.36, 0.05, 0.33]); k.add(ball(0.1, 16), WHITE, [d * 0.49, 0.42, 0.02], { s: [0.5, 1, 1] }); }
  },
  k => { // Росток
    feet(k, '#3d7d33');
    k.add(cyl(0.42, 0.31, 0.5), '#6cc752', [0, 0.38, 0], { core: 1 });
    k.add(ring(0.42, 0.055), WHITE, [0, 0.64, 0], { rot: X90 });
    k.add(ball(0.4, 24), '#7a4d36', [0, 0.63, 0], { s: [1, 0.32, 1], core: 1 });
    k.add(cyl(0.028, 0.035, 0.34, 10), '#3f9a3a', [0, 0.88, 0]);
    k.add(ball(0.2, 18), '#4fbf45', [-0.17, 1.08, 0], { s: [1, 0.28, 0.62], rot: [0, 0.2, -0.5] });
    k.add(ball(0.2, 18), '#8bdc5c', [0.17, 1.12, 0.02], { s: [1, 0.28, 0.62], rot: [0, -0.2, 0.55] });
    face(k, 0.42, 0.36, 0.48, 0.24, '#fff27a');
    arms(k, 0.5, 0.43, '#3d7d33');
    k.add(cyl(0.09, 0.11, 0.17, 16), '#ff8fb0', [0.56, 0.27, 0.24]); k.add(cyl(0.022, 0.03, 0.2, 10), '#ff8fb0', [0.66, 0.33, 0.3], { rot: [0.5, 0, -0.8] });
  },
  k => { // Бариста
    feet(k);
    k.add(pill(0.31, 0.2), '#e8503a', [0, 0.42, 0], { core: 1 });
    k.add(box(0.38, 0.34, 0.1, 0.06), WHITE, [0, 0.37, 0.27]);
    k.add(box(0.18, 0.1, 0.05, 0.03), '#ffb9a8', [0, 0.32, 0.335]);
    k.add(cyl(0.38, 0.27, 0.42), WHITE, [0, 0.95, 0], { core: 1 });
    k.add(ring(0.375, 0.035), '#e8503a', [0, 1.15, 0], { rot: X90 });
    k.add(cyl(0.34, 0.34, 0.02), '#6b3d22', [0, 1.15, 0]);
    k.add(ring(0.13, 0.04), WHITE, [0.42, 0.96, 0]);
    k.add(ball(0.11, 16), '#fff6ea', [0.02, 1.17, 0.02], { s: [1.5, 0.35, 1] });
    face(k, 0.95, 0.31, 0.46, 0.24, '#ffd98a');
    arms(k, 0.62, 0.36, '#c23c29');
  },
  k => { // Посыльный
    k.add(ring(0.21, 0.09), DARK, [0, 0.29, 0], { rot: Y90 });
    k.add(cyl(0.13, 0.13, 0.13, 20), '#ffb21a', [0, 0.29, 0], { rot: Z90 });
    for (const d of [-1, 1]) k.add(box(0.06, 0.36, 0.1, 0.03), STEEL, [d * 0.13, 0.42, 0], { mat: 'metal' });
    k.add(box(0.62, 0.42, 0.46, 0.13), '#ffb21a', [0, 0.72, 0], { core: 1 });
    k.add(box(0.63, 0.08, 0.47, 0.04), WHITE, [0, 0.66, 0]);
    k.add(box(0.5, 0.3, 0.4, 0.12), '#ffc95a', [0, 1.06, 0], { core: 1 });
    k.add(box(0.52, 0.1, 0.42, 0.05), '#2b6fe0', [0, 1.22, 0]); k.add(box(0.36, 0.04, 0.2, 0.02), '#2b6fe0', [0, 1.18, 0.28]);
    k.add(box(0.46, 0.48, 0.26, 0.04), '#c98d58', [0, 0.82, -0.36]); k.add(box(0.1, 0.49, 0.27, 0.01), '#f3dfb8', [0, 0.82, -0.36]);
    face(k, 1.05, 0.19, 0.4, 0.18, EYE, 0.1);
    arms(k, 0.86, 0.38, '#d98f00');
  },
  k => { // Доктор Бип
    feet(k, '#ff7aa2');
    k.add(pill(0.33, 0.18), WHITE, [0, 0.44, 0], { core: 1 });
    k.add(box(0.2, 0.07, 0.05, 0.02), '#ff5b8c', [0, 0.36, 0.33]); k.add(box(0.07, 0.2, 0.05, 0.02), '#ff5b8c', [0, 0.36, 0.33]);
    k.add(ring(0.22, 0.026, Math.PI), DARK, [0, 0.62, 0.2], { rot: [0.35, 0, Math.PI] });
    k.add(ball(0.37, 28), WHITE, [0, 0.94, 0], { s: [1.08, 0.86, 1], core: 1 });
    k.add(ring(0.36, 0.035), '#ff7aa2', [0, 1.07, 0], { rot: [Math.PI / 2 - 0.15, 0, 0] });
    k.add(cyl(0.1, 0.1, 0.05, 20), '#e6ebf5', [0, 1.13, 0.3], { rot: [1.2, 0, 0], mat: 'metal' }); k.add(cyl(0.06, 0.06, 0.06, 18), '#fff6b0', [0, 1.135, 0.31], { rot: [1.2, 0, 0], mat: 'glow' });
    face(k, 0.92, 0.36, 0.48, 0.24, '#8affc7');
    arms(k, 0.62, 0.38, '#ff7aa2');
    k.add(box(0.24, 0.18, 0.12, 0.04), '#ff5b8c', [-0.5, 0.24, 0.16]); k.add(box(0.1, 0.03, 0.125, 0.01), WHITE, [-0.5, 0.24, 0.165]);
  },
  k => { // Диджей
    feet(k, '#4d2fa8');
    k.add(box(0.66, 0.52, 0.44, 0.12), '#8a5cf0', [0, 0.42, 0], { core: 1 });
    for (const d of [-1, 1]) { k.add(cyl(0.13, 0.13, 0.06), DARK, [d * 0.16, 0.42, 0.21], { rot: X90 }); k.add(ring(0.115, 0.018), d < 0 ? '#ff5fd0' : '#4df0ff', [d * 0.16, 0.42, 0.245], { mat: 'glow' }); k.add(ball(0.05, 14), '#b9a2ff', [d * 0.16, 0.42, 0.235]); }
    k.add(box(0.56, 0.38, 0.42, 0.15), '#a47dff', [0, 0.93, 0], { core: 1 });
    k.add(ring(0.34, 0.045, Math.PI), DARK, [0, 0.95, 0]);
    for (const d of [-1, 1]) { k.add(cyl(0.16, 0.16, 0.12), DARK, [d * 0.35, 0.93, 0], { rot: Z90 }); k.add(cyl(0.1, 0.1, 0.13), '#ff5fd0', [d * 0.36, 0.93, 0], { rot: Z90, mat: 'glow' }); }
    k.add(box(0.46, 0.22, 0.08, 0.07), DARK, [0, 0.93, 0.2]);
    [0.07, 0.13, 0.09, 0.15, 0.08].forEach((h, i) => k.add(box(0.045, h, 0.03, 0.01), i % 2 ? '#ff5fd0' : '#4df0ff', [-0.14 + i * 0.07, 0.93, 0.24], { mat: 'glow' }));
    arms(k, 0.58, 0.4, '#6a3fd0');
  },
  k => { // Водолаз
    for (const d of [-1, 1]) k.add(box(0.26, 0.09, 0.48, 0.045), '#22b8c9', [d * 0.18, 0.05, 0.1]);
    k.add(pill(0.32, 0.2), '#ff7a2f', [0, 0.44, 0], { core: 1 });
    k.add(cyl(0.34, 0.34, 0.09), DARK, [0, 0.35, 0]); k.add(box(0.14, 0.12, 0.05, 0.03), '#ffd76a', [0, 0.35, 0.33], { mat: 'metal' });
    k.add(cyl(0.3, 0.34, 0.09), '#e0a445', [0, 0.68, 0], { mat: 'metal' });
    k.add(ball(0.38, 28), '#f0b850', [0, 0.95, 0], { mat: 'metal', core: 1 });
    k.add(cyl(0.25, 0.25, 0.1), DARK, [0, 0.95, 0.32], { rot: X90 }); k.add(ring(0.25, 0.045), '#ffdf8f', [0, 0.95, 0.37], { mat: 'metal' });
    for (const d of [-1, 1]) { k.add(ball(0.052, 14), EYE, [d * 0.1, 0.96, 0.375], { mat: 'glow', s: [0.9, 1.25, 0.4] }); k.add(pill(0.1, 0.32), '#22b8c9', [d * 0.13, 0.55, -0.34]); }
    k.add(cyl(0.05, 0.05, 0.12, 14), '#ffdf8f', [0, 1.35, 0], { mat: 'metal' });
    arms(k, 0.62, 0.38, '#d95d17');
  },
  k => { // Космо
    feet(k, '#3f7bff', 0.18);
    k.add(pill(0.32, 0.2), WHITE, [0, 0.45, 0], { core: 1 });
    k.add(box(0.34, 0.2, 0.1, 0.05), '#3f7bff', [0, 0.42, 0.29]);
    ['#ff5d73', '#ffd23e', '#5fe08a'].forEach((c, i) => k.add(ball(0.03, 12), c, [-0.09 + i * 0.09, 0.42, 0.345], { mat: 'glow' }));
    k.add(ring(0.27, 0.05), '#3f7bff', [0, 0.72, 0], { rot: X90 });
    k.add(ball(0.42, 30), WHITE, [0, 0.98, 0], { core: 1 });
    k.add(ball(0.35, 26), '#ffb83d', [0, 0.98, 0.13], { s: [1.02, 0.8, 0.95], mat: 'metal' });
    for (const d of [-1, 1]) { k.add(ball(0.05, 14), '#ffffff', [d * 0.12, 1.0, 0.455], { mat: 'glow', s: [0.9, 1.3, 0.4] }); k.add(pill(0.11, 0.3), '#3f7bff', [d * 0.15, 0.52, -0.34]); k.add(cyl(0.07, 0.1, 0.1, 16), DARK, [d * 0.15, 0.24, -0.34]); k.add(cyl(0.1, 0.1, 0.08, 18), '#3f7bff', [d * 0.42, 0.98, 0], { rot: Z90 }); }
    k.add(cyl(0.015, 0.015, 0.2, 8), STEEL, [0.3, 1.38, 0], { mat: 'metal' }); k.add(ball(0.05, 12), '#ff5d73', [0.3, 1.49, 0], { mat: 'glow' });
    arms(k, 0.64, 0.39, '#e3e8f4');
  },
];
const kits = LINES.map((_, i) => { const k = new Kit(); ROBOTS[i](k); return k; });

// Четыре вида каждого робота: штампованный корпус, грунтовка, готовый и золотой.
const primer = new THREE.Color();
const LOOKS = {
  body: p => p.core ? { color: '#a9b4c9', mat: 'metal' } : null,
  primer: p => { primer.set(p.mat === 'glow' ? '#3a4258' : p.color); const l = primer.getHSL({}).l; return { color: primer.setHSL(0.62, 0.1, 0.5 + l * 0.42).clone(), mat: 'plastic' }; },
  done: p => p,
  gold: p => p.mat === 'glow' ? { color: '#fff7c9', mat: 'glow' } : { color: p.color === DARK ? '#7a4a08' : p.core ? '#ffb81f' : '#ffd76a', mat: 'metal' },
};
export function robotGeometries(i) {
  const out = {};
  for (const [name, paint] of Object.entries(LOOKS)) out[name] = ['plastic', 'metal', 'glow'].map(m => [m, kits[i].geometry(m, paint)]).filter(x => x[1]);
  return out;
}
export const robotGroup = i => kits[i].build();

// ---------- станки: стоят на полу линии, лента проходит через начало координат по x, её верх на y=BELT ----------
export const BELT = 0.78;
const Y = '#ffc42e', INK = '#2b3148', PALE = '#eef1f6';

export function pressKits(c) {
  const base = new Kit(), head = new Kit();
  for (const x of [-0.62, 0.62]) base.add(box(0.34, 2.7, 0.42, 0.1), PALE, [x, 1.35, -1.02]).add(box(0.2, 1.5, 0.1, 0.04), c, [x, 1.6, -0.8]);
  base.add(box(1.75, 0.62, 1.5, 0.16), PALE, [0, 2.82, -0.42]).add(box(1.4, 0.26, 0.06, 0.03), INK, [0, 2.82, 0.33]);
  base.add(box(1.79, 0.13, 1.54, 0.05), '#fff', [0, 2.62, -0.42], { mat: 'trim' });
  for (const x of [-0.42, -0.14, 0.14, 0.42]) base.add(ball(0.05, 12), x < 0 ? '#ffd23e' : '#5fe08a', [x, 2.82, 0.36], { mat: 'glow' });
  base.add(cyl(0.3, 0.34, 0.24), INK, [0, 3.22, -0.42]).add(cyl(0.2, 0.2, 0.16), Y, [0, 3.4, -0.42]);
  base.add(box(1.7, 0.4, 0.5, 0.1), INK, [0, 0.2, -1.05]);
  head.add(cyl(0.12, 0.12, 1.1, 20), '#dfe5ef', [0, 0.85, 0], { mat: 'metal' });
  head.add(box(0.98, 0.26, 0.94, 0.08), Y, [0, 0.2, 0]).add(box(0.86, 0.14, 0.82, 0.04), '#7e88a0', [0, 0.05, 0], { mat: 'metal' });
  for (const x of [-0.33, 0, 0.33]) head.add(box(0.13, 0.27, 0.02, 0.005), INK, [x, 0.2, 0.472], { rot: [0, 0, -0.5], s: [1, 0.8, 1] });
  return { base, head };
}
export function armKits(c) {
  const base = new Kit(), yaw = new Kit(), upper = new Kit(), fore = new Kit();
  for (const x of [-0.72, 0.72]) base.add(cyl(0.36, 0.42, 0.7), PALE, [x, 0.35, -1.12]).add(cyl(0.375, 0.39, 0.12), '#fff', [x, 0.56, -1.12], { mat: 'trim' }).add(cyl(0.3, 0.34, 0.3), INK, [x, 0.85, -1.12]);
  base.add(box(0.7, 1.05, 0.34, 0.08), INK, [0, 0.52, -1.3]).add(box(0.54, 0.34, 0.05, 0.03), '#12323f', [0, 0.78, -1.12]);
  for (let i = 0; i < 5; i++) base.add(box(0.06, 0.08 + (i * 7 % 5) * 0.035, 0.03, 0.01), c, [-0.2 + i * 0.1, 0.76, -1.09], { mat: 'glow' });
  yaw.add(cyl(0.24, 0.28, 0.3), Y, [0, 0.12, 0]).add(cyl(0.17, 0.17, 0.44), INK, [0, 0.34, 0], { rot: Z90 });
  upper.add(box(0.22, 0.98, 0.26, 0.1), Y, [0, 0.45, 0]).add(cyl(0.15, 0.15, 0.36), INK, [0, 0.9, 0], { rot: Z90 }).add(cyl(0.08, 0.08, 0.38), '#fff', [0, 0.9, 0], { rot: Z90, mat: 'trim' });
  fore.add(box(0.17, 0.8, 0.19, 0.07), PALE, [0, 0.38, 0]).add(cyl(0.1, 0.1, 0.14), INK, [0, 0.82, 0]);
  for (const d of [-1, 1]) fore.add(box(0.05, 0.2, 0.1, 0.02), '#c9d1df', [d * 0.08, 0.97, 0], { mat: 'metal', rot: [0, 0, d * -0.15] });
  fore.add(ball(0.045, 12), '#8ff4ff', [0, 0.92, 0], { mat: 'glow' });
  return { base, yaw, upper, fore };
}
export const ARM = { x: 0.72, y: 1.34, z: -1.12, l1: 0.9, l2: 1.02 };
export function paintKits(c) {
  const base = new Kit(), hoop = new Kit();
  base.add(box(1.8, 0.4, 0.62, 0.1), INK, [0, 0.2, -1.2]);
  [[-0.55, c], [0, WHITE], [0.55, Y]].forEach(([x, k]) => {
    base.add(cyl(0.25, 0.25, 1.05), k, [x, 0.95, -1.28]).add(ball(0.25, 22), k, [x, 1.47, -1.28], { s: [1, 0.6, 1] }).add(cyl(0.262, 0.262, 0.12), '#fff', [x, 1.12, -1.28], { mat: 'trim' }).add(cyl(0.06, 0.06, 0.18, 14), '#cfd6e2', [x, 1.67, -1.28], { mat: 'metal' });
  });
  base.add(box(1.7, 0.07, 0.08, 0.03), '#cfd6e2', [0, 0.52, 0.76], { mat: 'metal' });
  hoop.add(ring(1.0, 0.13), PALE, [0, 0, 0], { rot: Y90 }).add(ring(0.87, 0.045), c, [0, 0, 0], { rot: Y90, mat: 'glow' });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.5; hoop.add(cyl(0.05, 0.08, 0.16, 14), INK, [0, Math.sin(a) * 0.84, Math.cos(a) * 0.84], { rot: [Math.PI / 2 - a + Math.PI, 0, 0] }); }
  hoop.add(ring(1.0, 0.05), '#fff', [0.12, 0, 0], { rot: Y90, mat: 'trim' }).add(ring(1.0, 0.05), '#fff', [-0.12, 0, 0], { rot: Y90, mat: 'trim' });
  return { base, hoop };
}

// Лента, вход, приёмная труба и мелочи вокруг
export function lineKit(i) {
  const k = new Kit(), c = LINES[i].color;
  k.add(box(8.9, 0.34, 1.34, 0.14), INK, [0, BELT - 0.2, 0]);
  for (const z of [-0.66, 0.66]) k.add(box(8.7, 0.12, 0.09, 0.04), '#d6dce7', [0, BELT + 0.02, z], { mat: 'metal' });
  for (let x = -3.6; x <= 3.7; x += 1.45) for (const z of [-0.5, 0.5]) k.add(cyl(0.08, 0.1, 0.5, 14), '#8c96ab', [x, 0.25, z], { mat: 'metal' });
  for (let x = -3.9; x <= 3.9; x += 0.78) k.add(cyl(0.05, 0.05, 0.05, 12), '#ffe9a8', [x, BELT - 0.2, 0.67], { rot: X90 });
  // вход: печь с заготовками
  k.add(box(1.2, 1.75, 1.75, 0.2), PALE, [-4.05, 1.18, 0]).add(box(0.12, 1.12, 1.16, 0.05), INK, [-3.46, BELT + 0.56, 0]).add(box(0.06, 0.94, 0.98, 0.03), '#ff8b3d', [-3.42, BELT + 0.5, 0], { mat: 'glow' });
  k.add(box(0.9, 0.34, 0.06, 0.03), c, [-4.05, 1.55, 0.87]).add(cyl(0.17, 0.2, 0.7), INK, [-4.2, 2.3, -0.3]).add(cyl(0.22, 0.22, 0.12), Y, [-4.2, 2.62, -0.3]);
  // выход: основание и шапка стеклянной трубы
  k.add(cyl(0.86, 0.92, 0.2), Y, [3.85, BELT - 0.06, 0]).add(cyl(0.92, 0.98, 0.62), PALE, [3.85, 0.33, 0]).add(cyl(0.72, 0.86, 0.22), PALE, [3.85, 2.72, 0]).add(cyl(0.83, 0.83, 0.1), c, [3.85, 2.58, 0]).add(cyl(0.3, 0.42, 0.16), INK, [3.85, 2.9, 0]).add(ball(0.2, 18), c, [3.85, 3.0, 0], { mat: 'glow' }).add(ring(0.8, 0.03), c, [3.85, BELT + 0.07, 0], { rot: X90, mat: 'glow' });
  // декорации, у каждой линии свои
  const crate = (x, z, s, y = 0, r = 0) => k.add(box(s, s, s, 0.05), '#d79a5f', [x, y + s / 2, z], { rot: [0, r, 0] }).add(box(s * 1.02, s * 0.16, s * 1.02, 0.02), '#f0c48b', [x, y + s / 2, z], { rot: [0, r, 0] });
  const plant = (x, z) => { k.add(cyl(0.26, 0.19, 0.36), WHITE, [x, 0.18, z]); [[0, 0.62, 0, 0], [-0.17, 0.52, 0.08, 0.5], [0.18, 0.54, -0.04, -0.5], [0.02, 0.5, 0.18, 0]].forEach(([a, b, d, r]) => k.add(ball(0.15, 14), '#49b85a', [x + a, b, z + d], { s: [0.75, 1.7, 0.75], rot: [0, 0, r] })); };
  const barrel = (x, z, q) => k.add(cyl(0.27, 0.27, 0.66), q, [x, 0.33, z]).add(cyl(0.285, 0.285, 0.06), INK, [x, 0.2, z]).add(cyl(0.285, 0.285, 0.06), INK, [x, 0.48, z]);
  const cone = (x, z) => k.add(cyl(0.05, 0.17, 0.42, 18), '#ff7034', [x, 0.25, z]).add(cyl(0.1, 0.13, 0.1, 18), WHITE, [x, 0.28, z]).add(box(0.42, 0.06, 0.42, 0.03), '#ff7034', [x, 0.03, z]);
  const box3 = (x, z) => { k.add(box(0.95, 0.72, 0.5, 0.06), '#e04b45', [x, 0.42, z]); for (const y of [0.25, 0.48, 0.67]) k.add(box(0.82, 0.03, 0.02, 0.005), '#8e2625', [x, y, z + 0.255]).add(box(0.24, 0.05, 0.05, 0.02), '#e6ebf5', [x, y - 0.07, z + 0.27], { mat: 'metal' }); };
  [() => { crate(3.4, 1.55, 0.62, 0, 0.2); crate(2.72, 1.65, 0.5, 0, -0.15); crate(3.35, 1.55, 0.44, 0.62, 0.6); plant(-3.9, 1.62); },
   () => { plant(3.7, 1.6); plant(3.1, 1.7); barrel(-3.9, 1.55, '#5bb544'); barrel(-3.3, 1.65, Y); },
   () => { barrel(3.6, 1.55, '#7a4d36'); crate(2.9, 1.6, 0.55, 0, 0.3); box3(-3.75, 1.6); },
   () => { crate(3.5, 1.5, 0.7, 0, 0.1); crate(2.75, 1.6, 0.6, 0, -0.2); crate(3.15, 1.55, 0.5, 0.68, 0.4); cone(-3.8, 1.6); cone(-3.2, 1.65); },
   () => { box3(3.35, 1.6); plant(-3.85, 1.6); barrel(-3.2, 1.65, '#ff7aa2'); },
   () => { for (const x of [2.8, 3.6]) k.add(box(0.62, 1.0, 0.5, 0.08), INK, [x, 0.5, 1.6]).add(cyl(0.2, 0.2, 0.05), '#ff5fd0', [x, 0.36, 1.85], { rot: X90, mat: 'glow' }).add(cyl(0.15, 0.15, 0.07), INK, [x, 0.36, 1.85], { rot: X90 }).add(cyl(0.11, 0.11, 0.05), '#4df0ff', [x, 0.76, 1.85], { rot: X90, mat: 'glow' }); plant(-3.8, 1.6); },
   () => { barrel(3.6, 1.55, '#22b8c9'); barrel(3.0, 1.65, '#ff7a2f'); k.add(ring(0.36, 0.12), WHITE, [-3.7, 0.5, 1.6]); for (const a of [0, 1, 2, 3]) k.add(box(0.27, 0.26, 0.27, 0.05), '#ff5d4d', [-3.7 + Math.cos(a * Math.PI / 2 + 0.785) * 0.36, 0.5 + Math.sin(a * Math.PI / 2 + 0.785) * 0.36, 1.6]); },
   () => { k.add(pill(0.3, 0.7), WHITE, [3.4, 0.85, 1.55]).add(cyl(0.02, 0.29, 0.5), '#ff5d73', [3.4, 1.62, 1.55]).add(cyl(0.12, 0.12, 0.05), '#3f7bff', [3.4, 1.05, 1.84], { rot: X90 }); for (const a of [0, 2.09, 4.19]) k.add(box(0.07, 0.42, 0.34, 0.03), '#ff5d73', [3.4 + Math.sin(a) * 0.34, 0.26, 1.55 + Math.cos(a) * 0.34], { rot: [0, a, 0] }); crate(-3.7, 1.6, 0.55, 0, 0.3); },
  ][i]();
  return k;
}

export function operatorKit(c) {
  const k = new Kit();
  k.add(cyl(0.24, 0.28, 0.12), INK, [0, 0.06, 0]).add(pill(0.22, 0.2), WHITE, [0, 0.42, 0]).add(box(0.32, 0.26, 0.08, 0.04), c, [0, 0.4, 0.18]);
  k.add(ball(0.25, 22), WHITE, [0, 0.86, 0], { s: [1.05, 0.92, 1] }).add(ball(0.262, 22), Y, [0, 0.93, -0.01], { s: [1.08, 0.72, 1.08] }).add(cyl(0.32, 0.32, 0.04), Y, [0, 0.93, 0.05]);
  k.add(box(0.32, 0.15, 0.06, 0.05), DARK, [0, 0.8, 0.24]);
  for (const d of [-1, 1]) k.add(ball(0.034, 12), '#8affc7', [d * 0.075, 0.805, 0.27], { mat: 'glow', s: [1, 1.3, 0.4] }).add(pill(0.05, 0.16), c, [d * 0.26, 0.42, 0.08], { rot: [-0.7, 0, d * 0.2] });
  return k;
}
export const deskKit = c => new Kit().add(box(0.9, 0.5, 0.34, 0.08), INK, [0, 0.25, 0]).add(box(0.96, 0.07, 0.46, 0.03), PALE, [0, 0.53, 0.02], { rot: [0.25, 0, 0] })
  .add(ball(0.045, 12), '#ff5d73', [-0.28, 0.57, 0.05], { mat: 'glow' }).add(ball(0.045, 12), '#5fe08a', [-0.12, 0.57, 0.05], { mat: 'glow' }).add(box(0.34, 0.03, 0.14, 0.01), c, [0.2, 0.575, 0.03], { rot: [0.25, 0, 0], mat: 'glow' });

export function droneKit() {
  const k = new Kit();
  k.add(box(0.9, 0.36, 0.7, 0.17), WHITE, [0, 0, 0]).add(box(0.92, 0.1, 0.72, 0.05), '#ff5d73', [0, -0.04, 0]).add(box(0.5, 0.2, 0.08, 0.07), DARK, [0, 0.03, 0.34]);
  for (const d of [-1, 1]) k.add(ball(0.05, 12), EYE, [d * 0.12, 0.04, 0.38], { mat: 'glow', s: [0.9, 1.25, 0.4] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(box(0.5, 0.08, 0.09, 0.03), INK, [x * 0.55, 0.12, z * 0.38], { rot: [0, -x * z * 0.5, 0] }).add(cyl(0.07, 0.08, 0.18, 14), INK, [x * 0.76, 0.2, z * 0.5]);
  k.add(cyl(0.012, 0.012, 0.4, 6), INK, [0, -0.36, 0]).add(box(0.58, 0.5, 0.52, 0.05), '#d79a5f', [0, -0.76, 0]).add(box(0.12, 0.51, 0.53, 0.01), '#ff5d73', [0, -0.76, 0]).add(ball(0.09, 14), '#ff5d73', [-0.08, -0.47, 0], { s: [1.3, 0.7, 0.8] }).add(ball(0.09, 14), '#ff5d73', [0.08, -0.47, 0], { s: [1.3, 0.7, 0.8] });
  return k;
}

// Предметы для значков интерфейса
export const ICONS = {
  coin: () => new Kit().add(cyl(0.6, 0.6, 0.16, 48), '#ffb81f', [0, 0, 0], { rot: X90, mat: 'metal' }).add(ring(0.55, 0.075), '#ffd76a', [0, 0, 0.06], { mat: 'metal' }).add(box(0.34, 0.12, 0.1, 0.04), '#fff0b8', [0, 0.17, 0.08]).add(box(0.34, 0.12, 0.1, 0.04), '#fff0b8', [0, -0.17, 0.08]).add(box(0.12, 0.46, 0.1, 0.04), '#fff0b8', [0, 0, 0.08]),
  chip: () => { const k = new Kit().add(box(0.86, 0.86, 0.18, 0.09), '#7a4cf0', [0, 0, 0]).add(box(0.46, 0.46, 0.1, 0.05), '#c9b4ff', [0, 0, 0.1]).add(ball(0.09, 14), '#7ff7e6', [0, 0, 0.17], { mat: 'glow', s: [1, 1, 0.4] }); for (const a of [-0.26, 0, 0.26]) for (const d of [-1, 1]) k.add(box(0.12, 0.16, 0.08, 0.02), '#ffd76a', [a, d * 0.47, 0], { mat: 'metal' }).add(box(0.16, 0.12, 0.08, 0.02), '#ffd76a', [d * 0.47, a, 0], { mat: 'metal' }); return k; },
  plan: () => { const k = new Kit().add(box(1.15, 0.86, 0.07, 0.03), '#2f6df0', [0, 0, 0]); for (const y of [-0.43, 0.43]) k.add(cyl(0.09, 0.09, 1.25, 20), '#5b93ff', [0, y, 0.04], { rot: Z90 }); k.add(ring(0.2, 0.025), '#fff', [-0.2, 0.02, 0.05]).add(box(0.34, 0.04, 0.03, 0.01), '#fff', [0.3, 0.14, 0.05]).add(box(0.34, 0.04, 0.03, 0.01), '#fff', [0.3, 0.02, 0.05]).add(box(0.22, 0.04, 0.03, 0.01), '#fff', [0.24, -0.1, 0.05]); return k; },
  patent: () => new Kit().add(cyl(0.46, 0.46, 0.14, 12), '#ff5d73', [0, 0.14, 0], { rot: X90 }).add(cyl(0.33, 0.33, 0.18, 40), '#ffd76a', [0, 0.14, 0], { rot: X90, mat: 'metal' }).add(box(0.2, 0.6, 0.06, 0.02), '#e04058', [-0.17, -0.36, -0.03], { rot: [0, 0, -0.25] }).add(box(0.2, 0.6, 0.06, 0.02), '#e04058', [0.17, -0.36, -0.03], { rot: [0, 0, 0.25] }).add(ball(0.12, 16), '#fff6d0', [0, 0.14, 0.1], { s: [1, 1, 0.4] }),
  drone: droneKit,
  worker: () => operatorKit('#3f7bff'),
};
