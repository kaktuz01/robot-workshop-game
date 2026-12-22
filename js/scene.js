// Трёхмерный цех: камера, свет, линии, роботы, эффекты. Ничего не решает в игре, только показывает.
import * as THREE from '../vendor/three.module.min.js';
import { LINES, THEMES } from './data.js';
import { X_OUT, ST_X } from './sim.js';
import { mats, Kit, box, robotGeometries, robotGroup, pressKits, armKits, paintKits, lineKit, operatorKit, deskKit, droneKit, ICONS, BELT, ARM } from './models.js';

export const TIERS = ['#aeb8ca', '#35b6ff', '#46c960', '#ffb21a', '#ff5fa0', '#8f63ff', '#18d6c3', '#ff6a3d'];
const PITCH = 0.62, YAW = 0.3, FOV = 24, SPACING = 5.6;
const lineZ = i => -i * SPACING;
const ease = t => t * t * (3 - 2 * t), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const outBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export class Scene3D {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.icons = {};
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 90);
    this.focus = 0; this.scroll = 0; this.vel = 0; this.dragging = false; this.count = 1; this.time = 0; this.shake = 0;
    this.makeEnv();
    this.makeIcons();
    this.makeLights(); this.makeFloor(); this.makeLines(); this.makeFx(); this.makeDrone();
    this.applyTheme(0);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.env = null; this.makeEnv(); this.r.shadowMap.needsUpdate = true; });
  }

  // ---------- окружение для бликов: мягкие студийные панели ----------
  makeEnv() {
    const s = new THREE.Scene(), g = new THREE.BoxGeometry();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;gl_FragColor=vec4(mix(vec3(.32,.34,.42),vec3(.95,1.,1.08),smoothstep(-.4,.9,h)),1.);}',
    })));
    const panel = (x, y, z, w, h, d, i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i * 0.97) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
    panel(0, 11, 0, 9, 0.3, 5, 9); panel(-11, 5, 5, 0.3, 6, 5, 6); panel(11, 4, 3, 0.3, 5, 4, 4); panel(0, 4, 12, 7, 3, 0.3, 3);
    const p = new THREE.PMREMGenerator(this.r); this.env?.dispose(); this.env = p.fromScene(s, 0.03); p.dispose();
    this.scene.environment = this.env.texture;
  }

  makeLights() {
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight();
    const c = this.sun.shadow.camera; this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    c.left = -9; c.right = 9; c.top = 10; c.bottom = -10; c.near = 2; c.far = 40; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 3.5;
    this.scene.add(this.hemi, this.sun, this.sun.target);
  }

  makeFloor() {
    const tex = canvasTex(256, 256, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 5; g.strokeRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, w - 10); });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(50, 50);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(0, -0.32, lineZ(3.5)); this.floor.receiveShadow = true; this.scene.add(this.floor);
    this.plateMat = new THREE.MeshStandardMaterial({ roughness: 0.6 }); this.lockMat = new THREE.MeshStandardMaterial({ roughness: 0.7 }); this.edgeMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  }

  // ---------- линии ----------
  makeLines() {
    this.holo = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#ffffff') } },
      vertexShader: 'varying vec3 n;varying vec3 v;varying float y;void main(){vec4 w=modelMatrix*vec4(position,1.);y=w.y;vec4 m=viewMatrix*w;v=-m.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform float t;uniform vec3 c;varying vec3 n;varying vec3 v;varying float y;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.6);float s=.5+.5*sin(y*26.-t*3.);gl_FragColor=vec4(c,.07+f*.5+s*.05);}',
    });
    const beltTex = canvasTex(128, 128, (g, w) => { g.fillStyle = '#4a5270'; g.fillRect(0, 0, w, w); g.fillStyle = '#586183'; g.beginPath(); g.moveTo(18, 0); g.lineTo(58, 0); g.lineTo(98, 64); g.lineTo(58, 128); g.lineTo(18, 128); g.lineTo(58, 64); g.fill(); });
    beltTex.wrapS = THREE.RepeatWrapping; beltTex.repeat.set(7, 1);
    const plateG = box(9.7, 0.3, 4.5, 0.15), edgeG = box(9.9, 0.18, 4.7, 0.09), tubeG = new THREE.CylinderGeometry(0.78, 0.78, 1.75, 40, 1, true);
    this.lines = LINES.map((def, i) => {
      const root = new THREE.Group(), body = new THREE.Group(); root.position.z = lineZ(i); this.scene.add(root); root.add(body);
      const plate = new THREE.Mesh(plateG, this.plateMat), edge = new THREE.Mesh(edgeG, this.edgeMat); plate.position.y = -0.15; edge.position.y = -0.22; plate.receiveShadow = edge.receiveShadow = plate.castShadow = true; root.add(plate, edge);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(128, 128, g => { g.font = '800 108px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = def.color; g.fillText(i + 1, 64, 70); }) }));
      label.rotation.x = -Math.PI / 2; label.position.set(-2.4, 0.012, 1.62); label.receiveShadow = true; root.add(label);

      const tex = beltTex.clone(); tex.needsUpdate = true;
      const belt = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 1.22), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); belt.rotation.x = -Math.PI / 2; belt.position.y = BELT; belt.receiveShadow = true;
      const tube = new THREE.Mesh(tubeG, mats.glass); tube.position.set(3.85, BELT + 0.9, 0); tube.renderOrder = 3;
      body.add(lineKit(i).build(), belt, tube);

      const trims = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ roughness: 0.35, vertexColors: false, color: TIERS[0] }));
      const st = ST_X.map((x, j) => { const g = new THREE.Group(); g.position.x = x; body.add(g); return { g, trim: trims[j], bump: 0, last: 0 }; });
      const P = pressKits(def.color), A = armKits(def.color), B = paintKits(def.color);
      const head = P.head.build(); st[0].g.add(P.base.build({ trim: trims[0] }), head);
      st[1].g.add(A.base.build({ trim: trims[1] }));
      const arms = [-1, 1].map(d => {
        const yaw = A.yaw.build(), up = A.upper.build({ trim: trims[1] }), fore = A.fore.build(); yaw.position.set(d * ARM.x, ARM.y - 0.34, ARM.z); up.position.y = 0.34; fore.position.y = ARM.l1; up.add(fore); yaw.add(up); st[1].g.add(yaw);
        return { d, yaw, up, fore, x: d * 0.5, y: 2.2, z: -0.2 };
      });
      const hoop = B.hoop.build({ trim: trims[2] }); hoop.position.set(-0.75, BELT + 0.62, 0); st[2].g.add(B.base.build({ trim: trims[2] }), hoop);

      const worker = new THREE.Group(), bot = operatorKit(def.color).build(), desk = deskKit(def.color).build(); bot.position.set(0, 0, -0.42); bot.rotation.y = 0.25; desk.position.z = 0.1; desk.rotation.y = Math.PI; worker.add(bot, desk); worker.position.set(-0.6, 0, 1.68); worker.visible = false; body.add(worker);

      const geos = robotGeometries(i), CAP = 14, looks = {};
      for (const [name, list] of Object.entries(geos)) looks[name] = list.map(([m, g]) => { const q = new THREE.InstancedMesh(g, mats[m], CAP); q.frustumCulled = false; q.castShadow = m !== 'glow'; q.receiveShadow = m !== 'glow'; q.count = 0; body.add(q); return q; });
      const ing = new Kit().add(box(0.72, 0.5, 0.62, 0.1), '#ff9b54', [0, 0.26, 0]).add(box(0.5, 0.06, 0.42, 0.03), '#ffd0a3', [0, 0.52, 0]);
      looks.raw = [new THREE.InstancedMesh(ing.geometry('plastic'), mats.plastic, CAP)]; looks.raw[0].frustumCulled = false; looks.raw[0].castShadow = true; looks.raw[0].count = 0; body.add(looks.raw[0]);
      body.traverse(o => { if (o.isMesh) { o.userData.mat = o.material; o.userData.cast = o.castShadow; } });
      return { root, plate, edge, body, belt, tex, tube, st, head, arms, hoop, worker, bot, looks, out: [], open: true, grow: 1, hired: 0, label };
    });
  }

  setLine(i, open, auto, levels, animate) {
    const L = this.lines[i];
    if (L.open !== open) {
      L.open = open;
      L.body.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; o.material = open ? o.userData.mat : this.holo; o.castShadow = open && o.userData.cast; });
      L.plate.material = open ? this.plateMat : this.lockMat; L.edge.material = open ? this.edgeMat : this.lockMat;
      L.label.material.opacity = open ? 1 : 0.6;
      if (animate && open) { L.grow = 0; this.confetti(i); }
    }
    if (auto && !L.worker.visible && animate) L.hired = 0.001; else if (auto && !L.hired) L.hired = 1; else if (!auto) L.hired = 0;
    L.worker.visible = auto;
    levels.forEach((t, j) => L.st[j].trim.color.set(TIERS[t % TIERS.length]));
  }
  bump(i, j) { for (const k of j === 3 ? [0, 1, 2] : [j]) this.lines[i].st[k].bump = 1; }

  // ---------- эффекты ----------
  makeFx() {
    const N = 320; this.fx = Array.from({ length: N }, () => ({ life: 0 })); this.fxAt = 0;
    this.fxMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), N);
    this.fxMesh.frustumCulled = false; this.fxMesh.count = N; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    this.o.scale.setScalar(0); this.o.updateMatrix(); for (let k = 0; k < N; k++) { this.fxMesh.setMatrixAt(k, this.o.matrix); this.fxMesh.setColorAt(k, this.c.set('#fff')); }
    this.scene.add(this.fxMesh);
  }
  emit(x, y, z, color, n, o = {}) {
    const { sp = 2, up = 2, g = 7, size = 0.07, life = 0.7, flat = 1, spread = 0.1 } = o, R = Math.random;
    for (let k = 0; k < n; k++) {
      const p = this.fx[this.fxAt], a = R() * 6.283; this.fxMesh.setColorAt(this.fxAt, this.c.set(Array.isArray(color) ? color[Math.floor(R() * color.length)] : color)); this.fxAt = (this.fxAt + 1) % this.fx.length;
      Object.assign(p, { x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * spread, z: z + (R() - 0.5) * spread, vx: Math.cos(a) * sp * R(), vz: Math.sin(a) * sp * R(), vy: up * (0.5 + R() * 0.7), g, size: size * (0.6 + R() * 0.8), life: life * (0.7 + R() * 0.6), t: 0, flat, r: R() * 6 });
    }
    this.fxMesh.instanceColor.needsUpdate = true;
  }
  confetti(i) { for (const x of [-3, -1, 1, 3]) this.emit(x, 1.2, lineZ(i) + 0.6, ['#ff5d73', '#ffc42e', '#46c960', '#35b6ff', '#8f63ff', '#ffffff'], 28, { sp: 3.4, up: 7.5, g: 9, size: 0.11, life: 1.7, flat: 0.25, spread: 1 }); }
  spark(i, x, y, color = ['#fff2a8', '#ffc42e'], n = 8) { this.emit(x, y, lineZ(i) + 0.3, color, n, { sp: 2.6, up: 2.4, size: 0.05, life: 0.45 }); }
  tickFx(dt) {
    const o = this.o; let any = false;
    this.fx.forEach((p, k) => {
      if (p.life <= 0) return; any = true; p.t += dt; const f = 1 - p.t / p.life;
      if (f <= 0) { p.life = 0; o.scale.setScalar(0); o.updateMatrix(); this.fxMesh.setMatrixAt(k, o.matrix); return; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05 && p.g > 0) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
      const s = p.size * Math.min(1, f * 2.2); o.position.set(p.x, p.y, p.z); o.rotation.set(p.r + p.t * 5 * (p.flat < 1), p.r * 2, p.t * 4 * (p.flat < 1)); o.scale.set(s, s * p.flat, s); o.updateMatrix(); this.fxMesh.setMatrixAt(k, o.matrix);
    });
    this.fxMesh.visible = any; if (any) this.fxMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- дрон ----------
  makeDrone() {
    const g = this.drone = droneKit().build(); this.rotors = [];
    const disc = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24, 0, 5.2), disc); m.rotation.x = -Math.PI / 2; m.position.set(x * 0.76, 0.31, z * 0.5); g.add(m); this.rotors.push(m); }
    g.visible = false; this.scene.add(g); this.droneT = -1;
  }
  sendDrone() { this.droneT = 0; this.drone.visible = true; this.drone.userData.dir = Math.random() < 0.5 ? 1 : -1; }
  hideDrone(burst) { if (burst) { const p = this.drone.position; this.emit(p.x, p.y - 0.5, p.z, ['#ffc42e', '#ff5d73', '#fff', '#35b6ff'], 40, { sp: 3.5, up: 4, size: 0.1, life: 1.1, flat: 0.3 }); } this.drone.visible = false; this.droneT = -1; }
  tickDrone(dt) {
    if (this.droneT < 0) return; this.droneT += dt / 13; const t = this.droneT, d = this.drone.userData.dir, p = this.drone.position;
    if (t >= 1) return this.hideDrone(false);
    const w = this.halfW + 1.6; p.set(d * (t * 2 - 1) * w, 4.15 + Math.sin(t * 24) * 0.14, -this.scroll * SPACING + 0.9 + d * (t * 2 - 1) * 0.3);
    this.drone.rotation.set(0.12, YAW + Math.sin(t * 9) * 0.25, -d * 0.1 + Math.sin(t * 13) * 0.06); this.rotors.forEach((r, k) => r.rotation.z += dt * (k % 2 ? 31 : -29));
  }

  // ---------- камера ----------
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h;
    const tv = Math.tan(FOV * Math.PI / 360), th = tv * w / h; this.halfW = 4.75;
    this.dist = Math.max(this.halfW / th, 4.4 / tv); this.cam.far = this.dist + 60; this.cam.near = Math.max(1, this.dist - 20); h < 420 ? this.cam.setViewOffset(w, h, 0, -Math.round((420 - h) * 0.2), w, h) : this.cam.clearViewOffset(); this.cam.updateProjectionMatrix();
    this.halfW = this.dist * th; this.scene.fog.near = this.dist + 9; this.scene.fog.far = this.dist + 30;
  }
  placeCamera() {
    const z = -this.scroll * SPACING, d = this.dist, s = this.shake > 0 ? Math.sin(this.time * 60) * this.shake * 0.05 : 0;
    this.cam.position.set(Math.sin(YAW) * Math.cos(PITCH) * d, 1.25 + Math.sin(PITCH) * d + s, z + Math.cos(YAW) * Math.cos(PITCH) * d); this.cam.lookAt(0, 1.25 + s, z); this.cam.updateMatrixWorld();
    this.sun.position.set(-6.5, 15, z + 8.5); this.sun.target.position.set(0, 0, z - 1);
  }
  project(x, y, z) { const v = (this.v ||= new THREE.Vector3()).set(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  at(i, x, y) { return this.project(x, y, lineZ(i)); }
  pick(px, py) {
    const ray = (this.ray ||= new THREE.Raycaster()), pl = (this.pl ||= new THREE.Plane(new THREE.Vector3(0, 1, 0), -1)), v = (this.pv ||= new THREE.Vector3());
    ray.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.cam); if (!ray.ray.intersectPlane(pl, v)) return null;
    const i = Math.round(-v.z / SPACING); return i >= 0 && i < this.count ? { i, x: v.x } : null;
  }
  pickDrone(px, py) { if (this.droneT < 0) return false; const p = this.drone.position, a = this.project(p.x, p.y - 0.35, p.z); return Math.hypot(a.x - px, a.y - py) < Math.max(46, this.w * 0.1); }
  drag(dy) { this.scroll = clamp(this.scroll + dy / (this.h * 0.36), -0.35, this.count - 0.65); }

  // ---------- кадр ----------
  update(dt, sims, times) {
    this.time += dt; const T = this.time;
    if (!this.dragging) this.scroll += (this.focus - this.scroll) * Math.min(1, dt * 9);
    this.shake = Math.max(0, this.shake - dt * 5); this.holo.uniforms.t.value = T;
    this.placeCamera();
    this.lines.forEach((L, i) => {
      const near = i - this.scroll; L.root.visible = i <= this.count && near > -1.9 && near < 3.4; if (!L.root.visible) { L.out.length = 0; return; }
      if (L.grow < 1) L.grow = Math.min(1, L.grow + dt * 1.3);
      const g = L.open ? outBack(L.grow) : 1; L.body.scale.set(1, Math.max(0.01, g), 1);
      if (L.open) this.animate(L, i, sims[i], dt, T, times);
      else for (const l of Object.values(L.looks)) for (const m of l) m.count = 0;
    });
    this.tickDrone(dt); this.tickFx(dt);
  }

  animate(L, i, sim, dt, T, run) {
    if (sim.moving) L.tex.offset.x = (L.tex.offset.x - dt * run * 3.2 / 7.5 * 7) % 1;
    const z = 0, at = [null, null, null]; for (const it of sim.items) if (it.busy) at[it.stage] = it;
    L.st.forEach((s, j) => { s.bump = Math.max(0, s.bump - dt * 3.2); const b = Math.sin(s.bump * Math.PI) * 0.13; s.g.scale.set(1 + b * 0.5, 1 + b, 1 + b * 0.5); });
    if (sim.jam >= 0) { L.st[sim.jam].g.rotation.z = Math.sin(T * 38) * 0.012; if (Math.random() < dt * 14) this.emit(ST_X[sim.jam], 2.5, lineZ(i) - 0.4, ['#5a6078', '#8b91a8', '#c9cddb'], 1, { sp: 0.5, up: 1.5, g: -0.6, size: 0.2, life: 1.2, spread: 0.5 }); } else for (const s of L.st) s.g.rotation.z = 0;
    // пресс
    const p0 = at[0]?.p ?? 0, y = p0 < 0.34 ? ease(p0 / 0.34) : p0 < 0.5 ? 1 : 1 - ease((p0 - 0.5) / 0.5);
    L.head.position.set(0, 2.05 - y * 0.62, 0); if (L.st[0].last < 0.34 && p0 >= 0.34) { this.emit(ST_X[0], BELT + 0.5, lineZ(i) + 0.45, ['#ffd98a', '#fff', '#ffb04d'], 9, { sp: 3, up: 1.6, size: 0.05, life: 0.4, spread: 0.6 }); if (Math.abs(this.scroll - i) < 0.5) this.shake = 0.5; } L.st[0].last = p0;
    // руки: двухзвенная кинематика к точке возле робота
    const p1 = at[1]?.p ?? 0, on = !!at[1];
    for (const a of L.arms) {
      const k = p1 * 5 + (a.d > 0 ? 0.5 : 0), dip = on ? Math.max(0, Math.sin(k * Math.PI)) : 0, swing = on ? Math.sin(k * 2.1) * 0.12 : Math.sin(T * 0.9 + a.d) * 0.05;
      const tx = a.d * (on ? 0.62 - dip * 0.24 : 0.62) + swing, ty = on ? BELT + 1.35 - dip * 0.55 : 2.15, tz = on ? -0.05 - dip * 0.1 : -0.25, f = Math.min(1, dt * 14);
      a.x += (tx - a.x) * f; a.y += (ty - a.y) * f; a.z += (tz - a.z) * f;
      const dx = a.x - a.d * ARM.x, dz = a.z - ARM.z, dy = a.y - ARM.y, h = Math.hypot(dx, dz), D = clamp(Math.hypot(h, dy), 0.2, ARM.l1 + ARM.l2 - 0.02);
      const e = Math.acos(clamp((ARM.l1 ** 2 + D * D - ARM.l2 ** 2) / (2 * ARM.l1 * D), -1, 1)), kn = Math.acos(clamp((ARM.l1 ** 2 + ARM.l2 ** 2 - D * D) / (2 * ARM.l1 * ARM.l2), -1, 1));
      a.yaw.rotation.y = Math.atan2(dx, dz); a.up.rotation.x = Math.PI / 2 - Math.atan2(dy, h) - e; a.fore.rotation.x = Math.PI - kn;
      if (on && dip > 0.93 && Math.random() < dt * 26) this.emit(ST_X[1] + a.x, a.y, lineZ(i) + a.z + 0.15, ['#aef6ff', '#fff', '#ffe08a'], 3, { sp: 2.2, up: 1.6, size: 0.035, life: 0.35 });
    }
    // покраска
    const p2 = at[2]?.p ?? 0, hx = at[2] ? -0.75 + ease(p2 < 0.5 ? p2 * 2 : 2 - p2 * 2) * 1.5 : -0.75; L.hoop.position.x += (hx - L.hoop.position.x) * Math.min(1, dt * 16);
    if (at[2] && p2 > 0.05 && p2 < 0.6 && Math.random() < dt * 40) this.emit(ST_X[2] + L.hoop.position.x, BELT + 0.7, lineZ(i) + 0.45, at[2].gold ? '#ffd23e' : [LINES[i].color, '#fff'], 2, { sp: 0.9, up: 0.5, g: 1.2, size: 0.075, life: 0.5, spread: 0.8 });
    // оператор
    if (L.worker.visible) { if (L.hired < 1) L.hired = Math.min(1, L.hired + dt * 2.2); const s = outBack(L.hired); L.worker.scale.setScalar(Math.max(0.01, s)); L.bot.position.y = Math.abs(Math.sin(T * 3 + i)) * 0.05; L.bot.rotation.y = 0.25 + Math.sin(T * 0.8 + i * 2) * 0.35; }
    // роботы на ленте
    const n = { raw: 0, body: 0, primer: 0, done: 0, gold: 0 }, o = this.o;
    const put = (look, x, yy, ry, sx, sy) => { const k = n[look]; if (k >= 14) return; n[look]++; o.position.set(x, yy, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sx); o.updateMatrix(); for (const m of L.looks[look]) { m.setMatrixAt(k, o.matrix); m.instanceMatrix.needsUpdate = true; } };
    for (const it of sim.items) {
      const swap = [0.36, 0.55, 0.45][it.stage], st = it.stage + (it.busy && it.p > swap ? 1 : 0);
      let sx = 1, sy = 1, yy = BELT, ry = YAW * 0.6;
      if (it.stage === 0 && it.busy && it.p > 0.25 && it.p < 0.62) { const q = Math.sin((it.p - 0.25) / 0.37 * Math.PI); sy = 1 - q * 0.3; sx = 1 + q * 0.12; }
      if (it.stage === 1 && it.busy && it.p > swap) { const q = clamp((it.p - swap) / 0.25, 0, 1); sy = sx = 0.9 + 0.1 * outBack(q); }
      if (it.stage === 3) { const q = Math.sin(T * 9 + it.id * 1.7); yy += Math.max(0, q) * 0.1; ry += Math.sin(T * 3 + it.id) * 0.25; sy = 1 + Math.min(0, q) * 0.05; }
      put(['raw', 'body', 'primer', it.gold ? 'gold' : 'done'][st], it.x, yy, ry, sx, sy);
    }
    for (let k = L.out.length - 1; k >= 0; k--) {
      const f = L.out[k]; f.t += dt * 1.9; if (f.t >= 1) { L.out.splice(k, 1); continue; }
      const t = f.t, up = t < 0.25 ? -Math.sin(t / 0.25 * Math.PI) * 0.06 : ((t - 0.25) / 0.75) ** 2 * 1.7; put(f.gold ? 'gold' : 'done', X_OUT + 0.15 * Math.min(1, t * 4), BELT + up, t * 9, 1 - Math.max(0, t - 0.45) * 1.5, 1 + Math.max(0, t - 0.25) * 0.2);
    }
    for (const [name, list] of Object.entries(L.looks)) for (const m of list) m.count = n[name];
  }
  sold(i, gold) { const L = this.lines[i]; if (!L.root.visible) return; L.out.push({ t: 0, gold }); if (gold) this.emit(X_OUT, 1.8, lineZ(i) + 0.5, ['#ffd23e', '#fff2b0', '#ffb81f'], 22, { sp: 3, up: 4, size: 0.08, life: 0.9 }); }

  render() { if (!this.lost) this.r.render(this.scene, this.cam); }

  applyTheme(n) {
    const t = THEMES[n % THEMES.length], s = this.scene; this.theme = t;
    s.background = new THREE.Color(t.floor); s.fog ||= new THREE.Fog(t.floor, 30, 60); s.fog.color.set(t.floor);
    this.floor.material.color.set(t.floor); this.plateMat.color.set(t.plate); this.edgeMat.color.set(t.edge); this.lockMat.color.set(t.floor).lerp(this.c.set('#1d2540'), 0.28);
    this.sun.color.set(t.sun); this.sun.intensity = t.sunI; this.hemi.color.set(t.sky); this.hemi.groundColor.set(t.ground); this.hemi.intensity = t.hemi; s.environmentIntensity = t.env;
    this.holo.uniforms.c.value.set(n === 2 ? '#9fb4ff' : '#ffffff');
  }
  setShadows(on) { if (this.sun.castShadow !== on) this.sun.castShadow = on; }

  // ---------- картинки для интерфейса: те же модели, снятые на прозрачном фоне ----------
  makeIcons() {
    const S = 176, r = this.r, s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, 1, 0.1, 50), sun = new THREE.DirectionalLight('#fff3e0', 2.6); s.environment = this.env.texture; s.environmentIntensity = 0.7; sun.position.set(-3, 5, 6); s.add(sun, new THREE.HemisphereLight('#fff', '#8890b0', 0.9));
    r.setPixelRatio(1); r.setSize(S, S, false); r.setClearColor(0, 0);
    const trim = new THREE.MeshStandardMaterial({ color: '#ffb21a', roughness: 0.35 }), box3 = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
    const shot = (name, obj, yaw = 0.45, pitch = 0.22, zoom = 1) => {
      s.add(obj); box3.setFromObject(obj); box3.getSize(size); box3.getCenter(mid); const d = Math.max(size.x, size.y, size.z * 0.8) * zoom * 3.35;
      c.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(yaw) * Math.cos(pitch) * d); c.lookAt(mid); r.render(s, c); this.icons[name] = this.canvas.toDataURL('image/png');
      s.remove(obj); obj.traverse(o => o.geometry?.dispose());
    };
    LINES.forEach((l, i) => shot(l.id, robotGroup(i)));
    const x = { trim }, P = pressKits('#ff5d73'), A = armKits('#35b6ff'), B = paintKits('#46c960'), press = new THREE.Group(), h = P.head.build(); h.position.y = 1.5; press.add(P.base.build(x), h); shot('press', press, 0.5, 0.2);
    const arm = new THREE.Group(), y = A.yaw.build(), u = A.upper.build(x), f = A.fore.build(); u.position.y = 0.34; f.position.y = ARM.l1; u.rotation.x = -0.5; f.rotation.x = 1.9; u.add(f); y.add(u); arm.add(y); shot('arms', arm, 1.05, 0.15);
    const paint = new THREE.Group(), hp = B.hoop.build(x); hp.position.set(0, 1.4, 0); paint.add(hp, robotGroup(0)); paint.children[1].position.y = 0.85; shot('paint', paint, 0.75, 0.15);
    for (const [k, make] of Object.entries(ICONS)) shot(k, make().build(), k === 'drone' ? 0.4 : 0.35, 0.15);
  }
}
