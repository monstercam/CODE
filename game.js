'use strict';
{
const $ = id => document.getElementById(id), T = THREE;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch {} } };

/* ---------- Ustawienia rozgrywki (metry, sekundy) ---------- */
const LANES = [-5.4, -1.8, 1.8, 5.4], LANE_V = [33, 29, 26, 23];
const XMIN = -6.9, XMAX = 9.3;          // za prawym pasem jest pas awaryjny
const VMAX = 61, VTURBO = 72, LOST = 420;
const THEMES = [
  { name: 'dzień',  top: '#2f8fd0', mid: '#8fcdec', fog: '#d9ecf0', hill: '#9cc3c4', sun: '#fff8dc', sunY: .30, dir: 3.0, dirC: '#fff3d6', hemi: 1.9, sky: '#d4ecff', gnd: '#8a8a5a', night: 0 },
  { name: 'zachód', top: '#3d7f99', mid: '#f3b27a', fog: '#f5c79a', hill: '#c98a72', sun: '#fff0c0', sunY: .60, dir: 3.0, dirC: '#ffb070', hemi: 1.3, sky: '#ffd9b8', gnd: '#7a5a4a', night: .25 },
  { name: 'noc',    top: '#07131f', mid: '#12303d', fog: '#17343f', hill: '#0e252f', sun: '#e8f0e8', sunY: .22, dir: .7, dirC: '#a8cbe0', hemi: .75, sky: '#7fa6b8', gnd: '#1c2a2a', night: 1 },
  { name: 'mgła',   top: '#a9bdc2', mid: '#c9d5d5', fog: '#ced8d6', hill: '#b7c6c5', sun: '#ffffff', sunY: .45, dir: 1.3, dirC: '#ffffff', hemi: 2.2, sky: '#eaf2f2', gnd: '#8f9488', night: .15, far: 300 },
];
const SUSPECTS = [
  { type: 'sport', col: '#d3121b', txt: 'czerwone coupé' }, { type: 'suv', col: '#17191c', txt: 'czarny SUV' },
  { type: 'van', col: '#f2b705', txt: 'żółty bus' }, { type: 'sport', col: '#f26a1b', txt: 'pomarańczowe coupé' }, { type: 'hatch', col: '#ffffff', txt: 'biały hatchback' },
];

/* ---------- Renderer ---------- */
let R;
try { R = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }) }
catch (e) { $('msg').textContent = 'Ta gra potrzebuje WebGL, a ta przeglądarka go nie udostępnia.'; $('go').hidden = true; $('how').hidden = true; throw e }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 1, 1500);
scene.fog = new T.Fog('#fff', 60, 500);
let dpr = Math.min(devicePixelRatio || 1, 2);
function size() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h;
}
addEventListener('resize', size);

/* Łuki i wzniesienia: cały świat wyginany w shaderze */
const bend = { value: new T.Vector2() };
function warp(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uB = bend;
    s.vertexShader = 'uniform vec2 uB;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nfloat bz=min(mvPosition.z,0.);mvPosition.xy+=uB*bz*bz;gl_Position=projectionMatrix*mvPosition;');
  };
  return m;
}
const M = {
  world: warp(new T.MeshLambertMaterial({ vertexColors: true })),
  paint: warp(new T.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .25 })),
  glow: warp(new T.MeshBasicMaterial({ vertexColors: true })),
  pool: warp(new T.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })),
  shade: warp(new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .42, depthWrite: false })),
  lamp: warp(new T.MeshBasicMaterial({ color: '#dfe6e6' })),
};
const hemi = new T.HemisphereLight(), sun = new T.DirectionalLight(); sun.position.set(-40, 60, 25); scene.add(hemi, sun);

/* ---------- Geometria z kolorem w wierzchołkach ---------- */
const col = new T.Color();
function tint(g, c) {
  g = g.index ? g.toNonIndexed() : g; col.set(c);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
function merge(list) {
  const out = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'uv']) {
    if (!list.every(g => g.attributes[k])) continue;
    const a = new Float32Array(list.reduce((s, g) => s + g.attributes[k].array.length, 0)); let o = 0;
    for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length }
    out.setAttribute(k, new T.BufferAttribute(a, k === 'uv' ? 2 : 3));
  }
  return out;
}
const box = (w, h, d, x, y, z, c) => tint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
const flat = (w, d, x, y, z, c, seg = 1) => tint(new T.PlaneGeometry(w, d, 1, seg).rotateX(-Math.PI / 2).translate(x, y, z), c);
/* profil boczny [przód +, góra +] wytłoczony na szerokość w */
function prof(pts, w, c, bev = .06, belt = 99, taper = 0) {
  const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
  const g = new T.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, steps: 1 }).translate(0, 0, -(w / 2 - bev)).rotateY(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > belt) p.setX(i, p.getX(i) * (1 - (p.getY(i) - belt) * taper));
  g.computeVertexNormals(); return tint(g, c);
}

/* ---------- Samochody ---------- */
const GLASS = '#16242c', DARK = '#15181b';
const SPEC = {
  sedan: { w: 1.84, l: 4.6, body: [[-2.2, .3], [-2.26, .7], [-2.18, .98], [-1.45, 1.02], [.95, .97], [2.0, .82], [2.22, .6], [2.2, .3]], cab: [[-1.75, .98], [-1.0, 1.42], [.1, 1.45], [.98, .95]], roof: [[-1.02, 1.42], [-.9, 1.47], [.02, 1.5], [.14, 1.44]], belt: .98, ax: 1.36, r: .33, ty: .8 },
  sport: { w: 1.94, l: 4.4, body: [[-2.1, .26], [-2.16, .68], [-2.05, .93], [-1.4, .95], [.8, .86], [1.9, .68], [2.14, .48], [2.1, .22]], cab: [[-1.75, .92], [-.75, 1.23], [-.05, 1.25], [.95, .84]], roof: [[-.8, 1.22], [-.68, 1.28], [-.1, 1.29], [0, 1.24]], belt: .9, ax: 1.32, r: .35, ty: .75, wing: 1 },
  hatch: { w: 1.78, l: 4.0, body: [[-1.92, .3], [-1.98, .75], [-1.9, 1.02], [.8, .98], [1.7, .82], [1.92, .6], [1.9, .3]], cab: [[-1.86, 1.0], [-1.5, 1.46], [.0, 1.5], [.85, .96]], roof: [[-1.62, 1.46], [-1.5, 1.52], [-.1, 1.55], [.05, 1.49]], belt: 1, ax: 1.22, r: .32, ty: .88 },
  suv: { w: 1.96, l: 4.7, body: [[-2.24, .4], [-2.3, .85], [-2.22, 1.15], [1.05, 1.12], [2.05, 1.0], [2.28, .75], [2.26, .38]], cab: [[-2.16, 1.13], [-1.8, 1.68], [.1, 1.72], [.98, 1.1]], roof: [[-1.95, 1.68], [-1.8, 1.75], [0, 1.78], [.14, 1.71]], belt: 1.13, ax: 1.42, r: .39, ty: 1.0 },
  van: { w: 2.04, l: 5.4, body: [[-2.6, .36], [-2.66, .9], [-2.6, 2.25], [-2.45, 2.36], [.75, 2.34], [1.65, 1.3], [2.5, 1.08], [2.64, .8], [2.6, .34]], cab: [[.55, 1.32], [.55, 2.1], [.93, 2.12], [1.62, 1.33]], belt: 99, ax: 1.65, r: .36, ty: 1.05, high: 1 },
  truck: { w: 2.5, l: 16.4, heavy: 1 }, bus: { w: 2.5, l: 12, heavy: 1 },
};
const PAINT = ['#f4f5f3', '#a9b1b6', '#30363c', '#1f4e79', '#8c1d22', '#e9e4d4', '#4f6b5b', '#6f8fa3'];
const HAUL = ['#e9ece8', '#1c5f8d', '#b3352b', '#e0b13a', '#3f7a68'];
const wheels = (w, axles, r) => axles.flatMap(z => [-1, 1].flatMap(sx => [
  tint(new T.CylinderGeometry(r, r, .26, 14).rotateZ(Math.PI / 2).translate(sx * (w / 2 - .1), r, z), '#111'),
  tint(new T.CylinderGeometry(r * .58, r * .58, .28, 8).rotateZ(Math.PI / 2).translate(sx * (w / 2 - .1), r, z), '#a7adb0')]));
const cache = {};
function carGeo(type, c) {
  const key = type + c; if (cache[key]) return cache[key];
  const S = SPEC[type], { w, l } = S, g = [], tail = [], brake = [], L = [], Rr = [];
  if (type === 'truck') {
    g.push(box(2.4, .3, 15.6, 0, .95, .2, DARK), box(2.5, 2.75, 13, 0, 2.5, 1.6, c), box(2.3, 2.45, .06, 0, 2.5, 8.12, c),
      box(.05, 2.5, .05, 0, 2.5, 8.17, '#555'), box(.05, 2.4, .05, -.35, 2.5, 8.18, '#888'), box(.05, 2.4, .05, .35, 2.5, 8.18, '#888'),
      box(2.54, .25, 13.02, 0, 1.2, 1.6, '#c9cdca'), box(2.44, 2.5, 2.1, 0, 2.0, -6.7, '#d9dcda'), box(2.2, .9, .1, 0, 2.5, -7.77, GLASS), box(2.46, .7, .9, 0, 2.5, -7.1, GLASS),
      box(2.3, .5, .1, 0, .55, 8.05, DARK), box(.52, .11, .02, 0, .62, 8.11, '#f2f2ea'), ...wheels(2.5, [-6.7, -3.6, 4.4, 5.7, 7], .5));
    for (const s of [-1, 1]) { g.push(box(.62, .14, .02, s * .8, .86, 8.13, '#e8c020')); tail.push(box(.45, .16, .06, s * .95, .62, 8.12, '#9c1410')); brake.push(box(.5, .22, .08, s * .95, .62, 8.14, '#ff3a26')) }
    L.push(box(.2, .22, .1, -1.15, .62, 8.15, '#ffa617')); Rr.push(box(.2, .22, .1, 1.15, .62, 8.15, '#ffa617'));
  } else if (type === 'bus') {
    g.push(box(2.5, 2.5, 11.9, 0, 1.75, 0, c), box(2.3, .25, 11, 0, 3.05, 0, '#d9dcda'), box(2.54, .95, 11, 0, 2.2, -.2, GLASS), box(2.1, .9, .08, 0, 2.3, 5.96, GLASS), box(2.1, 1.3, .08, 0, 2.1, -5.96, GLASS),
      box(2.0, .5, .06, 0, 1.2, 5.97, '#2b3034'), box(.52, .11, .02, 0, .68, 6.0, '#f2f2ea'), ...wheels(2.5, [-3.6, 3.4], .48));
    for (const s of [-1, 1]) { tail.push(box(.22, .55, .06, s * 1.08, 1.25, 5.97, '#9c1410')); brake.push(box(.26, .6, .08, s * 1.08, 1.25, 5.98, '#ff3a26')) }
    L.push(box(.24, .2, .1, -1.08, 1.7, 5.98, '#ffa617')); Rr.push(box(.24, .2, .1, 1.08, 1.7, 5.98, '#ffa617'));
  } else {
    const H = S.ty, bw = w / 2, back = l / 2 + .07;
    g.push(prof(S.body, w, c), prof(S.cab, S.high ? w + .02 : w - .16, GLASS, .04, S.belt, .32));
    if (S.roof) g.push(prof(S.roof, w - .3, c, .04, S.belt, .22));
    g.push(box(w - .06, .3, .14, 0, .4, back - .06, DARK), box(.52, .12, .03, 0, S.high ? .74 : H - .2, back - .02, '#f2f2ea'), ...wheels(w, [-S.ax, S.ax], S.r));
    for (const s of [-1, 1]) g.push(tint(new T.CylinderGeometry(S.r + .08, S.r + .08, .02, 16).rotateZ(Math.PI / 2).translate(s * (bw + .002), S.r + .03, S.ax), DARK), tint(new T.CylinderGeometry(S.r + .08, S.r + .08, .02, 16).rotateZ(Math.PI / 2).translate(s * (bw + .002), S.r + .03, -S.ax), DARK), box(.16, .12, .1, s * (bw + .06), S.high ? 1.5 : S.belt + .06, S.high ? -1.2 : -.65, c));
    if (S.high) { g.push(box(.03, 1.6, .02, 0, 1.5, back - .01, '#444'), box(.7, .5, .03, -.45, 1.8, back - .01, GLASS), box(.7, .5, .03, .45, 1.8, back - .01, GLASS)) }
    if (S.wing) g.push(box(w - .2, .05, .3, 0, 1.17, back - .3, c), box(.06, .24, .16, -.6, 1.04, back - .3, DARK), box(.06, .24, .16, .6, 1.04, back - .3, DARK));
    const lw = S.high ? .16 : .46, lh = S.high ? .6 : .16, lx = bw - lw / 2 - .05;
    for (const s of [-1, 1]) {
      tail.push(box(lw, lh, .08, s * lx, H, back - .06, '#a5130f'), box(.42, .14, .08, s * (bw - .3), H - .16, -back + .12, '#fff6da'));
      brake.push(box(lw + .06, lh + .05, .1, s * lx, H, back - .05, '#ff3a26'));
      (s < 0 ? L : Rr).push(box(.17, lh + .06, .12, s * (bw - .1), H, back - .04, '#ffa617'));
    }
  }
  return cache[key] = { body: merge(g), tail: merge(tail), brake: merge(brake), L: merge(L), R: merge(Rr) };
}
const unitShade = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeCar(type, c) {
  const g = new T.Group(), q = {}, o = { g, q, tilt: new T.Group() };
  for (const k of ['body', 'tail', 'brake', 'L', 'R']) { const m = q[k] = new T.Mesh(undefined, k === 'body' ? M.paint : M.glow); m.frustumCulled = false; o.tilt.add(m) }
  o.sh = new T.Mesh(unitShade, M.shade); o.sh.frustumCulled = false; o.sh.position.set(.15, .05, .1); g.add(o.sh, o.tilt); scene.add(g);
  dress(o, type, c); return o;
}
function dress(o, type, c) {
  const G = carGeo(type, c), S = SPEC[type]; for (const k in o.q) o.q[k].geometry = G[k];
  o.type = type; o.w = S.w; o.l = S.l; o.heavy = !!S.heavy; o.sh.scale.set(S.w + .35, 1, S.l + .4); o.q.L.visible = o.q.R.visible = o.q.brake.visible = false;
}

/* Radiowóz */
const ME = Object.assign(makeCar('sedan', '#c3c9cd'), { s: 0, x: 1.8, v: 0, vx: 0, tx: 1.8 });
function label(txt, w, h, bg, fg, pw, font) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512 * h / w; const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height) } x.fillStyle = fg; x.font = `900 ${c.height * (font || .8)}px Overpass,Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256, c.height * .54, 490);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), warp(new T.MeshLambertMaterial({ map: t, transparent: !bg }))); m.frustumCulled = false; return m;
}
const beacons = [];
{
  const st = new T.Mesh(merge([box(1.87, .2, 3.9, 0, .74, .05, '#1246a0'), box(1.875, .035, 3.9, 0, .86, .05, '#fff'), box(1.875, .035, 3.9, 0, .62, .05, '#fff'), box(1.2, .07, .26, 0, 1.53, .35, '#20262b')]), M.paint);
  st.frustumCulled = false; ME.tilt.add(st);
  const roof = label('POLICJA', 1.05, .3, null, '#0b3f94'); roof.rotation.x = -Math.PI / 2; roof.position.set(0, 1.56, .72); ME.tilt.add(roof);
  const bk = label('POLICJA', .8, .17, '#1246a0', '#fff', 0, .85); bk.position.set(0, .8, 2.4); ME.tilt.add(bk);
  for (const s of [-1, 1]) {
    const b = new T.Mesh(box(.5, .13, .24, s * .33, 1.61, .35, '#ffffff'), warp(new T.MeshBasicMaterial({ color: '#1450d8' }))); b.frustumCulled = false; ME.tilt.add(b);
    const p = new T.Mesh(new T.PlaneGeometry(9, 12).rotateX(-Math.PI / 2), warp(new T.MeshBasicMaterial({ map: radial(), color: '#2b6cff', transparent: true, blending: T.AdditiveBlending, depthWrite: false }))); p.frustumCulled = false; p.position.set(s * 2.4, .08, 0); ME.g.add(p); beacons.push([b, p]);
  }
}
function radial() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(.4, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
}
M.pool.map = radial();
const beam = new T.Mesh(new T.PlaneGeometry(11, 46, 1, 6).rotateX(-Math.PI / 2).translate(0, .09, -24), warp(new T.MeshBasicMaterial({ map: M.pool.map, color: '#fff2cf', transparent: true, blending: T.AdditiveBlending, depthWrite: false }))); beam.frustumCulled = false; ME.g.add(beam);

/* Uciekinier i ruch uliczny */
const F = Object.assign(makeCar('sport', '#d3121b'), { s: 100, x: -1.8, v: 0, vx: 0, tx: -1.8, hp: 4, max: 4 });
const cars = [];
function restyle(c) {
  const k = Math.random();
  if (c.lane >= 2 && k < .3) dress(c, 'truck', pick(HAUL)); else if (c.lane >= 1 && k < .36) dress(c, 'bus', pick(['#e9e4d4', '#b3352b', '#1c5f8d'])); else dress(c, pick(['sedan', 'sedan', 'hatch', 'hatch', 'suv', 'suv', 'van']), pick(PAINT));
}
function place(c, from, to, dir) {
  c.lane = Math.random() * 4 | 0; restyle(c);
  let s = rnd(from, to);
  for (let i = 0; i < 14; i++) { if (!cars.some(o => o !== c && o.on && Math.abs(o.x - LANES[c.lane]) < 2.6 && Math.abs(o.s - s) < (o.l + c.l) / 2 + 13)) break; c.lane = (c.lane + 1) % 4; if (i % 4 == 3) s += dir * 16; if (c.heavy && c.lane < 1) c.lane = 1 }
  Object.assign(c, { on: true, s, x: LANES[c.lane], vx: 0, yaw: 0, spin: 0, wreck: 0, blink: 0, to: c.lane, hit: 0, near: s < ME.s, dv: rnd(-2, 2.5), think: rnd(2, 9), stop: 0 });
  c.v = c.want = LANE_V[c.lane] + c.dv - (c.heavy ? 1.5 : 0);
  if (dir > 0 && !c.heavy && Math.random() < .035) { c.stop = 1; c.x = 9; c.v = c.want = 0 }   // awaria na poboczu
}
function traffic(n) {
  while (cars.length < n) cars.push(makeCar('sedan', '#fff'));
  cars.forEach((c, i) => { c.on = false; c.g.visible = i < n });
  cars.length > n && cars.splice(n).forEach(c => scene.remove(c.g));
  for (const c of cars) place(c, ME.s + 45, ME.s + 500, 1);
}

/* ---------- Otoczenie: powtarzane odcinki po 200 m ---------- */
const CH = 200, chunks = [];
function tree(x, z, h, k) {
  const t = [tint(new T.CylinderGeometry(.14, .22, h * .4, 5).translate(x, h * .2, z), '#5a4636')];
  if (k) t.push(tint(new T.ConeGeometry(h * .2, h * .85, 6).translate(x, h * .58, z), pick(['#2f6146', '#3a6e4b'])));
  else for (let i = 0; i < 3; i++) { const r = h * rnd(.2, .28); t.push(tint(new T.IcosahedronGeometry(r, 0).translate(x + rnd(-.5, .5) * r, h * (.5 + i * .16), z + rnd(-.5, .5) * r), pick(['#4d8a4a', '#5c9a4d', '#3f7a48']))) }
  return t;
}
function house(x, z) {
  const w = rnd(8, 11), d = rnd(8, 12), s = new T.Shape([[-w / 2 - .5, 0], [0, w * .42], [w / 2 + .5, 0]].map(p => new T.Vector2(...p)));
  return [box(w, 3.4, d, x, 1.7, z, pick(['#f1ead9', '#e8d5b4', '#ffffff'])), tint(new T.ExtrudeGeometry(s, { depth: d + .8, bevelEnabled: false }).translate(x, 3.4, z - d / 2 - .4), pick(['#a5402d', '#8a3a30', '#5d4a45'])), box(1.2, 1.2, .1, x - 2, 1.9, z + d / 2 + .04, GLASS), box(1.2, 1.2, .1, x + 2, 1.9, z + d / 2 + .04, GLASS)];
}
function gantry(z) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  const D = [['Poznań', 'Łódź'], ['Warszawa', 'Konin'], ['Wrocław', 'Gdańsk'], ['Berlin', 'Poznań']];
  const [a, b] = pick(D); x.fillStyle = '#0b4da2'; x.fillRect(0, 0, 1024, 256); x.strokeStyle = '#fff'; x.lineWidth = 8;
  for (const [i, n] of [a, b].entries()) { const o = i * 512; x.beginPath(); x.roundRect(o + 14, 14, 484, 228, 22); x.stroke(); x.fillStyle = '#e2231a'; x.fillRect(o + 40, 40, 104, 60); x.fillStyle = '#fff'; x.font = '900 46px Overpass,Arial'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('A2', o + 92, 73); x.textAlign = 'left'; x.font = '800 78px Overpass,Arial'; x.fillText(n, o + 40, 162, 340); x.lineWidth = 14; x.beginPath(); x.moveTo(o + 436, 60); x.lineTo(o + 436, 200); x.moveTo(o + 402, 166); x.lineTo(o + 436, 202); x.lineTo(o + 470, 166); x.stroke(); x.lineWidth = 8 }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(13.6, 3.4), warp(new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35 }))); m.position.set(0, 8, z + .3); m.frustumCulled = false; return m;
}
function buildChunk(i) {
  const g = [], lamps = [], pools = [], grp = new T.Group(), N = 20;          // z: 0 … -200
  const strip = (w, x, y, c) => g.push(flat(w, CH, x, y, -CH / 2, c, N));
  strip(700, 0, -.5, '#7d9a55');
  for (const sd of [-1, 1]) for (let z = 0; z < CH;) { const d = Math.min(CH - z, pick([40, 60, 70])), w = rnd(70, 130), c = pick(['#f2cf1d', '#f2cf1d', '#6f9d4c', '#8fae54', '#b89a6a', '#e3c65a']); g.push(flat(w, d - 3, sd * (32 + w / 2), -.32, -(z + d / 2), c, 6)); g.push(flat(120, d - 3, sd * (36 + w + 60), -.32, -(z + d / 2), pick(['#6f9d4c', '#f2cf1d', '#8fae54', '#a9b86a']), 6)); z += d }
  strip(19.6, 1.2, 0, '#4d5458'); strip(3.2, 9, .02, '#5a6165');
  for (let k = 0; k < 9; k++) g.push(flat(pick([3.3, 1.2]), rnd(5, 24), LANES[Math.random() * 4 | 0] + rnd(-.2, .2), .025, -rnd(14, 186), pick(['#464d51', '#535b5f']), 3));
  strip(.22, -7.25, .045, '#f4f4ee'); strip(.24, 7.3, .045, '#f4f4ee');
  for (const x of [-3.6, 0, 3.6]) for (let z = 0; z < CH; z += 12.5) g.push(flat(.16, 4.5, x, .045, -z - 3, '#f4f4ee'));
  // pas rozdziału z betonową barierą i jezdnia przeciwna
  g.push(tint(new T.BoxGeometry(.5, .9, CH, 1, 1, N).translate(-8.6, .45, -CH / 2), '#b9beb9'), tint(new T.BoxGeometry(.8, .3, CH, 1, 1, N).translate(-8.6, .15, -CH / 2), '#a3a9a4'));
  strip(12.4, -16, -.02, '#51585c'); strip(.2, -10.4, .03, '#f4f4ee'); strip(.2, -21.7, .03, '#f4f4ee'); for (let z = 0; z < CH; z += 12.5) g.push(flat(.16, 4.5, -16, .03, -z - 3, '#f4f4ee'));
  g.push(tint(new T.BoxGeometry(.08, .32, CH, 1, 1, N).translate(11, .68, -CH / 2), '#c4cbcc'));
  for (let z = 2; z < CH; z += 5) g.push(box(.1, .8, .12, 11.08, .36, -z, '#8d9698'));
  for (let z = 10; z < CH; z += 50) g.push(box(.12, 1, .08, 11.6, .5, -z, '#fff'), box(.13, .2, .09, 11.6, .8, -z, '#e2231a'));
  for (let z = 20; z < CH; z += 40) { g.push(box(.2, 10, .2, -8.6, 5.4, -z, '#8b9598'), box(6, .12, .14, -8.6, 10.3, -z, '#8b9598')); for (const s of [-1, 1]) { lamps.push(box(1.1, .12, .36, -8.6 + s * 2.8, 10.2, -z, '#fff')); pools.push(new T.PlaneGeometry(17, 24, 1, 3).rotateX(-Math.PI / 2).translate(-8.6 + s * 8, .06, -z).toNonIndexed()) } }
  if (i % 2) { for (let z = 0; z < 150; z += 5) g.push(box(.2, 3.6, 4.7, 13.4, 1.8, -z - 20, z % 25 ? '#8aa79c' : '#5f8478'), box(.35, 4, .3, 13.4, 2, -z - 17.500, '#c9cdca')) }
  else for (let z = 6; z < CH; z += rnd(9, 20)) g.push(...tree(rnd(15, 27), -z, rnd(5, 10), Math.random() < .35));
  for (let z = 6; z < CH; z += rnd(12, 24)) g.push(...tree(-rnd(26, 34), -z, rnd(5, 9), Math.random() < .3));
  for (let k = 0; k < 3; k++) g.push(...house(pick([-1, 1]) * rnd(48, 95), -rnd(15, 185)));
  for (let k = 0; k < 9; k++) g.push(...tree(pick([-1, 1]) * rnd(60, 170), -rnd(5, 195), rnd(6, 12), Math.random() < .4));
  if (i === 1) { grp.add(gantry(-100)); g.push(box(.45, 9.8, .45, 12.2, 4.9, -100, '#98a1a3'), box(.45, 9.8, .45, -8.6, 4.9, -100, '#98a1a3'), box(21, .35, .35, 1.8, 6.6, -100, '#98a1a3'), box(21, .35, .35, 1.8, 9.4, -100, '#98a1a3')) }
  if (i === 3) { for (let x = -60; x < 60; x += 10) g.push(box(10, 1.3, 9, x + 5, 7.4, -120, '#c2c5bd'), box(10, .9, .15, x + 5, 8.5, -115.5, '#0b4da2')); for (const x of [-8.6, 13, -24]) g.push(box(1, 7, 6, x, 3.4, -120, '#a9ada5')) }
  for (const [geo, m] of [[merge(g), M.world], [merge(lamps), M.lamp], [merge(pools), M.pool]]) { const o = new T.Mesh(geo, m); o.frustumCulled = false; grp.add(o) }
  const rot = [];
  if (i % 2 === 0) for (const sd of [-1, 1]) { const x = sd * rnd(80, 125), z = -rnd(30, 170); const tw = new T.Mesh(tint(new T.CylinderGeometry(.6, 1.3, 46, 8).translate(x, 23, z), '#eef1f0'), M.world); const b = new T.Mesh(merge([0, 1, 2].map(k => tint(new T.ConeGeometry(.9, 24, 4).scale(1, 1, .3).translate(0, 12, 0).rotateZ(k * 2.0944), '#f6f8f7'))), M.world); b.position.set(x, 46, z + 1.6); tw.frustumCulled = b.frustumCulled = false; grp.add(tw, b); rot.push(b) }
  scene.add(grp); chunks.push({ grp, rot });
}
/* Ruch z przeciwka: ozdoba za barierą */
const onc = []; for (let i = 0; i < 9; i++) { const c = makeCar(pick(['sedan', 'suv', 'van', 'hatch', 'bus']), pick(PAINT)); c.x = pick([-13, -19]); c.d = i * 62 + rnd(0, 25); c.g.rotation.y = Math.PI; onc.push(c) }

/* Niebo */
const skyC = document.createElement('canvas'); skyC.width = 1024; skyC.height = 512; const hillC = document.createElement('canvas'); hillC.width = 2048; hillC.height = 256;
const skyT = new T.CanvasTexture(skyC), hillT = new T.CanvasTexture(hillC); skyT.colorSpace = hillT.colorSpace = T.SRGBColorSpace; hillT.wrapS = T.RepeatWrapping;
const sky = new T.Mesh(new T.PlaneGeometry(2600, 1000), new T.MeshBasicMaterial({ map: skyT, fog: false, depthWrite: false })), hills = new T.Mesh(new T.PlaneGeometry(2600, 160), new T.MeshBasicMaterial({ map: hillT, fog: false, transparent: true, depthWrite: false }));
sky.renderOrder = -3; hills.renderOrder = -2; scene.add(sky, hills);
const pm = new T.PMREMGenerator(R); let env, theme = THEMES[0];
function setTheme(t) {
  theme = t; let x = skyC.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, t.top); g.addColorStop(.62, t.mid); g.addColorStop(1, t.fog); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  const sy = 400 * (.35 + t.sunY), sr = t.night === 1 ? 13 : 20, gl = x.createRadialGradient(690, sy, sr, 690, sy, sr * 9); gl.addColorStop(0, t.sun + 'bb'); gl.addColorStop(1, t.sun + '00'); x.fillStyle = gl; x.fillRect(400, 0, 624, 400); x.fillStyle = t.sun; x.beginPath(); x.arc(690, sy, sr, 0, 7); x.fill();
  if (t.night === 1) { for (let i = 0; i < 150; i++) { x.globalAlpha = rnd(.2, .9); x.fillRect(rnd(0, 1024), rnd(80, 350), 1.3, 1.3) } x.globalAlpha = 1 }
  else for (let i = 0; i < 9; i++) { const cx = i * 118 + rnd(0, 60), cy = rnd(190, 340), w = rnd(30, 62) * (cy < 260 ? 1.2 : .7); x.fillStyle = t.night ? '#fff0dcaa' : '#ffffffd0'; x.beginPath(); for (let k = -2; k <= 2; k++) { const r = w * (.34 - Math.abs(k) * .08); x.moveTo(cx + k * w * .3 + r, cy - r * .5); x.ellipse(cx + k * w * .3, cy - r * .5, r, r * .75, 0, 0, 7) } x.fill(); x.fillStyle = t.mid; x.globalAlpha = .5; x.fillRect(cx - w, cy + w * .02, w * 2, w * .2); x.globalAlpha = 1 }
  skyT.needsUpdate = true; x = hillC.getContext('2d'); x.clearRect(0, 0, 2048, 256);
  for (const [a, h, al] of [[3, 60, .45], [5, 36, .85]]) { x.fillStyle = t.hill; x.globalAlpha = al; x.beginPath(); x.moveTo(0, 256); for (let i = 0; i <= 2048; i += 8) { const u = i / 2048 * Math.PI * 2; x.lineTo(i, 200 - h * (.5 + .3 * Math.sin(u * a + a) + .2 * Math.sin(u * (a * 3 + 1)) + (a === 5 ? .06 * Math.sin(u * 90) : 0))) } x.lineTo(2048, 256); x.fill() } x.globalAlpha = 1;
  const f = x.createLinearGradient(0, 150, 0, 212); f.addColorStop(0, t.fog + '00'); f.addColorStop(1, t.fog); x.fillStyle = f; x.fillRect(0, 150, 2048, 106); hillT.needsUpdate = true;
  scene.fog.color.set(t.fog); scene.fog.near = t.far ? 25 : 90; scene.fog.far = t.far || 520; R.setClearColor(t.fog);
  hemi.color.set(t.sky); hemi.groundColor.set(t.gnd); hemi.intensity = t.hemi; sun.color.set(t.dirC); sun.intensity = t.dir;
  M.pool.opacity = t.night > .5 ? .3 : 0; M.pool.visible = t.night > .5; M.lamp.color.set(t.night > .2 ? '#ffe2a8' : '#dfe6e6'); beam.visible = t.night > .5; beam.material.opacity = .5; M.shade.opacity = t.night === 1 ? .55 : .4;
  const es = new T.Scene(); const dome = new T.SphereGeometry(10, 16, 12), n = dome.attributes.position, ca = new Float32Array(n.count * 3), A = new T.Color(t.top), B = new T.Color(t.fog), C = new T.Color(t.gnd).multiplyScalar(.5), o = new T.Color();
  for (let i = 0; i < n.count; i++) { const y = n.getY(i) / 10; (y > 0 ? o.lerpColors(B, A, Math.min(1, y * 1.6)) : o.lerpColors(B, C, Math.min(1, -y * 6))).toArray(ca, i * 3) } dome.setAttribute('color', new T.BufferAttribute(ca, 3));
  es.add(new T.Mesh(dome, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))); env && env.dispose(); env = pm.fromScene(es, .04); M.paint.envMap = env.texture; M.paint.envMapIntensity = t.night === 1 ? 1.3 : .75; M.paint.needsUpdate = true;
}

/* Iskry i dym */
const PN = 140, bits = [], pts = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), warp(new T.MeshBasicMaterial({ transparent: true, opacity: .75 })), PN); pts.frustumCulled = false; scene.add(pts);
for (let i = 0; i < PN; i++) { bits.push({ t: 0 }); pts.setColorAt(i, col.set('#fff')) }
let bi = 0; const mtx = new T.Matrix4();
function burst(x, y, s, n, v, smoke) { for (let i = 0; i < n; i++) { bi = (bi + 1) % PN; const p = bits[bi]; Object.assign(p, { t: 1, life: smoke ? rnd(.6, 1.2) : rnd(.25, .6), x, y, s, vx: rnd(-1, 1) * (smoke ? 2 : 8), vy: smoke ? rnd(1, 3) : rnd(1, 7), vs: v * (smoke ? .5 : .9) + rnd(-5, 5), r: smoke ? rnd(.25, .5) : rnd(.04, .1), smoke }); pts.setColorAt(bi, col.set(smoke ? pick(['#cfd4d4', '#8d9596', '#b0b7b7']) : pick(['#fff1b0', '#ffc23d', '#ff8a2a']))) } pts.instanceColor.needsUpdate = true }

/* ---------- Dźwięk ---------- */
let A, mute = store.get('poscig-mute') === '1';
function audio() {
  if (A) return A.c.resume(); const C = self.AudioContext || self.webkitAudioContext; if (!C) return;
  const c = new C(), out = c.createGain(); out.gain.value = mute ? 0 : .5; out.connect(c.destination);
  const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const gain = v => { const g = c.createGain(); g.gain.value = v; g.connect(out); return g };
  const eg = gain(0), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(eg); const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o1.connect(lp); o2.connect(lp); o1.start(); o2.start();
  const wg = gain(0), wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = .5; wf.connect(wg); const w = c.createBufferSource(); w.buffer = nb; w.loop = true; w.connect(wf); w.start();
  const sg = gain(0), so = c.createOscillator(); so.type = 'triangle'; so.connect(sg); so.start();
  A = { c, out, eg, lp, o1, o2, wg, wf, sg, so, nb };
}
function noise(vol, f, len, type = 'lowpass') { if (!A) return; const { c, nb, out } = A, s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(), t = c.currentTime; s.buffer = nb; q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f * .25, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(q).connect(g).connect(out); s.start(t, Math.random() * .4, len) }
function beep(fs, vol = .16) { if (!A) return; fs.forEach((f, i) => { const { c, out } = A, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(out); o.start(t); o.stop(t + .25) }) }
function hum(on) {
  if (!A) return; const t = A.c.currentTime, k = ME.v / VMAX, gear = Math.min(4, k * 5 | 0), rpm = .35 + .65 * (k * 5 - gear) * (1 - gear * .06) + gear * .05, f = 48 + 75 * rpm;
  A.o1.frequency.setTargetAtTime(f, t, .05); A.o2.frequency.setTargetAtTime(f * .5, t, .05); A.lp.frequency.setTargetAtTime(280 + (inp.gas ? 900 : 200) * rpm, t, .08);
  A.eg.gain.setTargetAtTime(on ? (inp.gas ? .16 : .09) : 0, t, .08); A.wg.gain.setTargetAtTime(on ? k * k * .12 : 0, t, .1); A.so.frequency.setTargetAtTime(time % 1.1 < .55 ? 450 : 600, t, .02); A.sg.gain.setTargetAtTime(on && G.state === 'run' ? .035 : 0, t, .05);
}

/* ---------- Sterowanie ---------- */
const inp = { gas: 0, brake: 0 }, keys = {}, ptr = new Map();
const pad = $('game'), STEER = .062;   // metrów na piksel ruchu palca
function pedalAt(e) { const r = $('pedals').getBoundingClientRect(); return e.clientY < r.top + r.height * .555 ? 'gas' : 'brake' }
pad.addEventListener('pointerdown', e => {
  if (G.state !== 'run' && G.state !== 'bust' || e.target.closest('button')) return; e.preventDefault(); const r = $('pedals').getBoundingClientRect();
  if (e.clientX < r.right + 22 && e.clientY > r.top - 40) ptr.set(e.pointerId, { p: pedalAt(e) }); else ptr.set(e.pointerId, { x: e.clientX });
  try { pad.setPointerCapture(e.pointerId) } catch {}
});
pad.addEventListener('pointermove', e => { const q = ptr.get(e.pointerId); if (!q) return; if (q.p) q.p = pedalAt(e); else { ME.tx = clamp(ME.tx + (e.clientX - q.x) * STEER, XMIN, XMAX); q.x = e.clientX } });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, e => ptr.delete(e.pointerId));
for (const n of ['contextmenu', 'selectstart', 'dblclick']) pad.addEventListener(n, e => e.preventDefault());
pad.addEventListener('touchmove', e => { if (G.state === 'run') e.preventDefault() }, { passive: false });
const KEY = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => { if (e.code === 'KeyP' || e.code === 'Escape') return G.state === 'pause' ? resume() : pause(); if (KEY[e.code] && G.state !== 'menu' && G.state !== 'over' && G.state !== 'pause') { keys[KEY[e.code]] = 1; e.preventDefault() } });
addEventListener('keyup', e => { if (KEY[e.code]) { if ('lr'.includes(KEY[e.code])) ME.tx = clamp(ME.x + ME.vx * .12, XMIN, XMAX); keys[KEY[e.code]] = 0 } });
function release() { ptr.clear(); for (const k in keys) keys[k] = 0 }
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); A && A.c.suspend() } });
$('keys').hidden = !matchMedia('(any-pointer:fine)').matches;

/* ---------- Rozgrywka ---------- */
const G = { state: 'menu', level: 0, score: 0, arm: 100, combo: 0, comboT: 0, best: +store.get('poscig-best') || 0, busts: 0, slow: 0, shake: 0, tEnd: 0, dist0: 0 };
let time = 0, turbo = 0, pan = 0;
function pop(t, bad) { const p = $('pop'); p.textContent = t; p.className = bad ? 'bad' : ''; void p.offsetWidth; p.classList.add('go') }
function free(me, lx) {   // odległość do najbliższego auta na torze lx
  let d = 200, v = 99;
  for (const c of cars) { if (c.wreck || c === me || Math.abs(c.x - lx) > (c.w + me.w) / 2 + .35 && Math.abs(LANES[c.to] - lx) > .5) continue; const q = c.s - me.s - (c.l + me.l) / 2; if (c.s > me.s && q < d) { d = q; v = c.v } }
  return [d, v];
}
const side = (me, lx) => cars.some(c => !c.wreck && Math.abs(c.x - lx) < (c.w + me.w) / 2 + .2 && Math.abs(c.s - me.s) < (c.l + me.l) / 2 + 2.5);
function pilot(me, top, dt) {   // kierowca komputerowy: szuka najluźniejszego pasa
  me.th = (me.th || 0) - dt;
  if (me.th <= 0) {
    me.th = .18; let cur = 0; LANES.forEach((x, i) => { if (Math.abs(x - me.tx) < Math.abs(LANES[cur] - me.tx)) cur = i });
    let best = cur, bs = -1; for (let i = 0; i < 4; i++) { const st = Math.sign(i - cur); if (i !== cur && (side(me, LANES[cur + st]) || Math.abs(i - cur) > 1 && free(me, LANES[cur + st])[0] < 22)) continue; const q = Math.min(150, free(me, LANES[i])[0]) - Math.abs(i - cur) * 9; if (q > bs + (i === cur ? 0 : 6)) { bs = q; best = i } }
    me.tx = LANES[best === cur ? cur : cur + Math.sign(best - cur)];
  }
  const [d, v] = free(me, Math.abs(me.x - me.tx) > 1.7 ? me.tx : me.x), rel = me.v - v, want = d < Math.max(5, rel * rel / 34 + rel * .25 + 4) ? v - 1 : top;
  me.braking = want < me.v - 3; me.v += clamp(want - me.v, -26 * dt, 11 * dt);
}
function steer(o, dt, lim) { const vx = clamp((o.tx - o.x) * 8, -lim, lim); o.vx += (vx - o.vx) * Math.min(1, dt * 16); o.x += o.vx * dt }
function suspect() {
  const S = SUSPECTS[G.level % SUSPECTS.length]; dress(F, S.type, S.col); F.max = F.hp = Math.min(7, 3 + G.level); F.s = ME.s + 95; F.v = ME.v + 6; F.x = F.tx = LANES[1]; F.down = 0; F.safe = 0; F.yaw = 0; F.top = 49 + Math.min(8, G.level * 1.4); F.vx = 0;
  for (const c of cars) if (Math.abs(c.s - F.s) < 24 && Math.abs(c.x - F.x) < 3) place(c, ME.s + 300, ME.s + 500, 1);
  $('pips').innerHTML = '<i class="on"></i>'.repeat(F.max); pop(`Ścigany: ${S.txt}`);
}
function start(lv = 0, sc = 0) {
  audio(); release(); Object.assign(G, { state: 'run', level: lv, score: sc, arm: 100, combo: 0, busts: lv, slow: 0, shake: 0 }); turbo = 0; ME.v = 36; ME.x = ME.tx = LANES[2]; ME.vx = 0; ME.s = 0; G.dist0 = 0;
  setTheme(THEMES[lv % 4]); traffic(count()); suspect(); $('menu').hidden = true; $('hud').hidden = false; $('go').blur();
}
const count = () => Math.min(48, 32 + G.level * 3);
function card(t, m, b, stats) { release(); $('ttl').textContent = t; $('msg').textContent = m; $('go').textContent = b; $('how').hidden = !!stats; $('res').hidden = !stats; if (stats) $('res').innerHTML = stats.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join(''); $('menu').hidden = false; $('hud').hidden = true }
const nf = n => Math.round(n).toLocaleString('pl-PL');
function over(why) {
  G.state = 'over'; const rec = G.score > G.best; if (rec) { G.best = Math.round(G.score); store.set('poscig-best', G.best) }
  setTimeout(() => card(why === 'lost' ? 'Uciekł ci' : 'Radiowóz rozbity', why === 'lost' ? 'Zniknął w korku. Trzymaj gaz i szukaj luk, a przejazdy o włos dadzą ci turbo.' : 'Za dużo zderzeń. Czasem szybciej jest przyhamować i poczekać na lukę.', 'Jeszcze raz', [['punkty', nf(G.score)], [rec ? 'nowy rekord' : 'rekord', nf(G.best)], ['zatrzymani', G.busts]]), 1100); pop(why === 'lost' ? 'Uciekł!' : 'Koniec jazdy!', 1); beep([392, 311, 233]);
}
function pause() { if (G.state !== 'run' && G.state !== 'bust') return; G.was = G.state; G.state = 'pause'; card('Pauza', 'Uciekinier też czeka.', 'Jedź dalej') }
function resume() { G.state = G.was; audio(); $('menu').hidden = true; $('hud').hidden = false; $('go').blur() }
$('go').onclick = () => G.state === 'pause' ? resume() : G.state === 'menu' && G.saved ? start(G.saved.level, G.saved.score) : start();
$('pause').onclick = pause;
const showMute = () => $('mute').classList.toggle('off', mute); showMute();
$('mute').onclick = () => { mute = !mute; store.set('poscig-mute', mute ? '1' : '0'); showMute(); if (A) A.out.gain.value = mute ? 0 : .5; $('mute').blur() };

function hurt(n) { G.arm = Math.max(0, G.arm - n); G.combo = 0; if (G.arm <= 0 && G.state === 'run') { burst(ME.x, 1, ME.s + 2, 20, ME.v, 1); over('wreck') } }
function shove(c, dir, dv) { c.wreck = .01; c.vx = dir * rnd(4, 8); c.spin = -dir * rnd(2, 4.5); c.v += dv }
function crash(c) {
  const dx = ME.x - c.x, ds = ME.s - c.s, px = (ME.w + c.w) / 2 - .12 - Math.abs(dx), ps = (ME.l + c.l) / 2 - .15 - Math.abs(ds); if (px <= 0 || ps <= 0) return;
  const dir = Math.sign(dx) || 1, rel = ME.v - c.v;
  if (px < .75 && px < ps && ps > .5) {   // otarcie bokiem
    ME.x = clamp(ME.x + dir * px, XMIN, XMAX); ME.tx = clamp(ME.x + dir * .5, XMIN, XMAX); ME.vx = dir * 4; if (ME.x === XMIN || ME.x === XMAX) c.x -= dir * px; if (!c.heavy) c.push = -dir * .5;
    if (c.hit <= 0) { c.hit = .5; hurt(5); ME.v -= Math.min(5, Math.max(0, rel) * .15); burst((ME.x + c.x) / 2, .7, ME.s, 14, ME.v); noise(.5, 2400, .25, 'bandpass'); shake(.35) }
  } else if (ds < 0) {                    // najechanie od tyłu
    if (rel > 0) { hurt(clamp(rel * (c.heavy ? .95 : .7), 3, 34)); burst(ME.x, .7, ME.s + 2.3, 22, ME.v); burst(ME.x, 1, ME.s + 2.3, 5, ME.v, 1); noise(.9, rel > 12 ? 900 : 1600, .5); shake(clamp(rel * .04, .3, 1.2)); turbo = 0;
      if (!c.heavy && rel > 7) { shove(c, -dir, rel * .55); ME.v = c.v - rel * .35 } else { ME.v = c.v - 3; c.v += 1 } }
    ME.s = Math.min(ME.s, c.s - (ME.l + c.l) / 2 + .1);
  } else { c.v = ME.v - 3; ME.v += 1.5; c.s = ME.s - (ME.l + c.l) / 2; if (c.hit <= 0) { c.hit = 1; hurt(4); noise(.5, 1200, .3); shake(.3) } }
}
function shake(n) { if (!calm) G.shake = Math.max(G.shake, n) }
function ram() {
  const dx = F.x - ME.x, ds = F.s - ME.s, px = (ME.w + F.w) / 2 - Math.abs(dx), ps = (ME.l + F.l) / 2 - Math.abs(ds); if (px <= 0 || ps <= 0 || F.down) return;
  const dir = Math.sign(dx) || 1, rel = ME.v - F.v, sideHit = px < ps && ps > .4;
  if (sideHit) { F.x = clamp(F.x + dir * px, XMIN, XMAX); F.vx = dir * 7; ME.vx = -dir * 4; ME.x -= dir * .1; ME.tx = ME.x - dir * .6 } else if (ds > 0) { F.s = ME.s + (ME.l + F.l) / 2; } else { ME.s = F.s + (ME.l + F.l) / 2 }
  if (F.safe > 0) { if (!sideHit && ds > 0 && rel > 0) ME.v = F.v; return }
  const hard = !sideHit && rel > 11 ? 2 : 1; F.hp -= hard; F.safe = 1; if (!sideHit) { const v = F.v; F.v += 7 + Math.max(0, rel) * .4; ME.v = Math.min(ME.v, v + 1) }
  G.score += 250 * hard; burst((ME.x + F.x) / 2, .7, (ME.s + F.s) / 2, 26, ME.v); burst(F.x, .9, F.s - 2, 4, F.v, 1); noise(.8, 1300, .4); shake(.6);
  [...$('pips').children].forEach((p, i) => p.className = i < F.hp ? 'on' : '');
  if (F.hp <= 0) { F.down = 1; F.spin = dir * 5; F.vx = dir * 5; G.state = 'bust'; G.tEnd = 3.6; G.slow = .9; G.busts++; const b = 1500 + G.level * 500; G.score += b; G.arm = Math.min(100, G.arm + 40); pop(`Zatrzymany! +${nf(b)}`); beep([523, 659, 784, 1047]) } else pop(hard > 1 ? 'Mocne trafienie!' : 'Trafiony!');
}
function nextLevel() { G.state = 'swap'; $('fade').style.opacity = 1; setTimeout(() => { G.level++; setTheme(THEMES[G.level % 4]); traffic(count()); ME.v = Math.max(ME.v, 36); suspect(); $('fade').style.opacity = 0; G.state = G.state === 'swap' ? 'run' : G.state }, 420) }

function step(dt) {
  const play = G.state === 'run', demo = G.state === 'menu';
  if (play || G.state === 'bust') { inp.gas = keys.u ? 1 : 0; inp.brake = keys.d ? 1 : 0; for (const q of ptr.values()) if (q.p) inp[q.p] = 1 } else inp.gas = inp.brake = 0;
  if (demo) { pilot(ME, 44, dt); ME.s += ME.v * dt; steer(ME, dt, 9); inp.brake = ME.braking }
  else {
    turbo = Math.max(0, turbo - dt * 1.6); const top = VMAX + turbo;
    if (inp.brake) ME.v -= 34 * dt; else if (inp.gas) ME.v += (ME.v > top ? -5 : (15 + turbo * .8) * (1 - ME.v / (top + 9))) * dt; else ME.v -= (3 + ME.v * .06) * dt;
    if (G.state === 'over') ME.v -= 16 * dt; if (G.state === 'bust' && !inp.gas) ME.v -= 6 * dt; ME.v = clamp(ME.v, 0, VTURBO);
    if (play || G.state === 'bust') { const k = (keys.r || 0) - (keys.l || 0); if (k) ME.tx = clamp(ME.x + k * 2.2, XMIN, XMAX) }
    steer(ME, dt, Math.min(ME.v * .5, 4 + ME.v * .2)); ME.s += ME.v * dt;
  }
  /* uciekinier */
  F.g.visible = !demo; F.safe -= dt;
  if (!demo) {
    const gap = F.s - ME.s;
    if (F.down) { F.v = Math.max(0, F.v - 17 * dt); F.x = clamp(F.x + F.vx * dt, XMIN, XMAX); F.vx *= 1 - dt; F.yaw += F.spin * dt; F.spin *= 1 - 1.3 * dt; if (Math.random() < .4) burst(F.x, .5, F.s, 1, F.v, 1) }
    else { pilot(F, F.top * (gap > (G.level ? 230 : 170) ? (G.level ? .86 : .74) : gap < 22 ? 1.07 : 1), dt); steer(F, dt, 9);
      for (const c of cars) if (!c.wreck && Math.abs(c.x - F.x) < (c.w + F.w) / 2 - .1 && Math.abs(c.s - F.s) < (c.l + F.l) / 2) { if (c.heavy) { F.v = Math.min(F.v, c.v - 2); F.s = Math.min(F.s, c.s - (c.l + F.l) / 2) } else { shove(c, Math.sign(c.x - F.x) || 1, 6); F.v *= .86; burst(F.x, .7, F.s + 2, 12, F.v) } } }
    F.s += F.v * dt; if (play || G.state === 'bust') ram(); if (play && gap > LOST) over('lost');
  }
  /* ruch */
  for (const c of cars) {
    c.hit -= dt;
    if (c.wreck) { c.wreck += dt; c.v = Math.max(0, c.v - 13 * dt); c.vx *= 1 - .9 * dt; c.x = clamp(c.x + c.vx * dt, -7.4, 9.8); c.yaw += c.spin * dt; c.spin *= 1 - 1.1 * dt }
    else if (!c.stop) {
      let want = c.want, lead = 99; const see = (s, v, l) => { const d = s - c.s - (l + c.l) / 2; if (d > -2 && d < 5 + c.v * .75 && d < lead) { lead = d; want = Math.min(want, d < 4 ? v - 4 : v - .3) } };
      for (const o of cars) if (o !== c && o.s > c.s && o.s - c.s < 60 && (Math.abs(o.x - c.x) < 2.3 || !o.wreck && o.to === c.to && Math.abs(o.x - LANES[c.to]) < 2.6)) see(o.s, o.v, o.l);
      if (ME.s > c.s && Math.abs(ME.x - c.x) < 2.1) see(ME.s, ME.v, ME.l); if (!demo && F.s > c.s && Math.abs(F.x - c.x) < 2) see(F.s, F.v, F.l);
      c.braking = want < c.v - 1.5; c.v = Math.max(0, c.v + clamp(want - c.v, -20 * dt, 4 * dt)); c.think -= dt;
      if (c.think < 0 && c.to === c.lane && !c.heavy) { c.think = rnd(4, 14); const j = c.lane + pick([-1, 1]); if (j >= 0 && j < 4 && !side(c, LANES[j]) && !(Math.abs(ME.s - c.s) < 9 && Math.abs(ME.x - LANES[j]) < 2.5)) { c.to = j; c.blink = 1.3 } }
      if (c.push) { c.x += c.push * dt * 6; c.push *= 1 - 6 * dt; if (Math.abs(c.push) < .03) c.push = 0 }
      if (c.to !== c.lane) { if (c.blink > 0) c.blink -= dt; if (c.blink <= 0) { const d = LANES[c.to] - c.x; c.vx = clamp(d * 2.5, -2.6, 2.6); if (Math.abs(d) < .06) { c.lane = c.to; c.vx = 0; c.want = LANE_V[c.lane] + c.dv } } } else c.vx = clamp((LANES[c.lane] - c.x) * 2, -2, 2);
      c.x += c.vx * dt;
    }
    c.s += c.v * dt; const d = c.s - ME.s;
    if (play && !c.wreck) crash(c);
    if (d < -4 && !c.near) { c.near = true; const gap = Math.abs(c.x - ME.x) - (c.w + ME.w) / 2, rel = ME.v - c.v;
      if (play && !c.wreck && c.hit <= 0 && rel > 11 && gap < 1.05) { G.combo++; G.comboT = 3.5; const p = 50 * G.combo; G.score += p; turbo = Math.min(11, turbo + 3.2); noise(.35, 1500, .28, 'bandpass'); if (G.combo > 1) pop(`O włos! ×${G.combo}`); else pop('O włos!'); beep([500 + Math.min(G.combo, 10) * 60], .1) } } else if (d > 6) c.near = false;
    if (d < -75) place(c, ME.s + 470, ME.s + 540, 1); else if (d > 620) place(c, ME.s - 70, ME.s - 45, -1);
  }
  if (play) { G.score += ME.v * dt * .5; G.comboT -= dt; if (G.comboT < 0) G.combo = 0 }
  if (G.state === 'bust' && (G.tEnd -= dt) < 0) nextLevel();
  for (const p of bits) if (p.t > 0) { p.t -= dt / p.life; p.x += p.vx * dt; p.y = Math.max(.05, p.y + p.vy * dt); p.vy -= (p.smoke ? 0 : 16) * dt; p.s += p.vs * dt }
  const s = ME.s; bend.value.set((Math.sin(s / 610) * .55 + Math.sin(s / 247 + 1) * .45) * 2.3e-4, Math.sin(s / 430 + 2) * 5e-5); pan += bend.value.x * ME.v * dt * .55;
}

/* ---------- Rysowanie ---------- */
const v3 = new T.Vector3(); let camX = 1.8, fov = 60, roll = 0;
function pose(o, dt) {
  o.g.position.set(o.x, 0, ME.s - o.s); const y = o.yaw || 0; o.g.rotation.y = y - (o.wreck || o.down ? 0 : Math.atan2(o.vx, Math.max(12, o.v)) * .9);
  o.tilt.rotation.z = clamp(o.vx * .008, -.09, .09) * (o.heavy ? .4 : 1); o.pit = (o.pit || 0) + ((o.braking ? -.022 : 0) - (o.pit || 0)) * Math.min(1, dt * 8); o.tilt.rotation.x = o.pit; o.q.brake.visible = !!o.braking;
}
function draw(dt) {
  ME.braking = !!inp.brake; pose(ME, dt); pose(F, dt); if (!inp.brake && inp.gas) ME.tilt.rotation.x = .012;
  const bl = time % .7 < .35;
  for (const c of cars) { pose(c, dt); const hz = c.wreck || c.stop; c.q.L.visible = bl && (hz || c.to < c.lane); c.q.R.visible = bl && (hz || c.to > c.lane) }
  for (const c of onc) { c.d -= (ME.v + 31) * dt; if (c.d < -30) c.d += 560; c.g.position.set(c.x, 0, -c.d) }
  const k0 = Math.floor((ME.s - 60) / CH); chunks.forEach((c, i) => { let k = k0 + ((i - k0) % 4 + 4) % 4; c.grp.position.z = ME.s - k * CH; for (const r of c.rot) r.rotation.z += dt * .9 });
  const fl = calm ? .5 : time * 2.4 % 1; beacons.forEach(([b, p], i) => { const on = calm ? 1 : (i ? fl > .5 : fl < .5) && fl * 8 % 1.4 < .9; b.material.color.set(on ? '#6fb0ff' : '#0b2f80'); p.material.opacity = on ? .12 + theme.night * .5 : 0 });
  for (let i = 0; i < PN; i++) { const p = bits[i], r = p.t > 0 ? p.r * (p.smoke ? 1 + (1 - p.t) * 3 : p.t) * (p.smoke ? Math.min(1, p.t * 3) : 1) : 0; mtx.makeScale(r, r, p.smoke ? r : r * 4); mtx.setPosition(p.x || 0, p.y || 0, ME.s - (p.s || 0)); pts.setMatrixAt(i, mtx) } pts.instanceMatrix.needsUpdate = true;
  /* kamera */
  const port = cam.aspect < 1, f = (port ? 66 : 50) + ME.v / VMAX * 9 + turbo * .5; fov += (f - fov) * Math.min(1, dt * 4); cam.fov = fov; camX += (ME.x * .82 - camX) * Math.min(1, dt * 9); G.shake *= Math.exp(-5 * dt); const sh = G.shake + (calm ? 0 : Math.max(0, ME.v - 45) * .0009);
  cam.position.set(camX + rnd(-1, 1) * sh * .3, (port ? 4 : 3.2) + rnd(-1, 1) * sh * .22, port ? 9.6 : 8.2); roll += (-ME.vx * .0025 - roll) * Math.min(1, dt * 6); cam.rotation.set(port ? -.155 : -.115, 0, calm ? 0 : roll); 
  if (G.state === 'menu') { cam.position.set(ME.x + (port ? 2.3 : -3.6), port ? 2.7 : 2.3, port ? 8.6 : 7); cam.rotation.set(port ? -.36 : -.16, port ? .16 : -.12, 0, 'YXZ') } else cam.rotation.order = 'XYZ';
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sky.position.set(cam.position.x, cam.position.y + 281, -1000); hills.position.set(cam.position.x, cam.position.y + 36, -990); hillT.repeat.x = 1; hillT.offset.x = pan; 
  R.render(scene, cam);
  if ($('hud').hidden) return;
  v3.set(F.x, F.type === 'van' ? 3 : 2.2, ME.s - F.s).applyMatrix4(cam.matrixWorldInverse); const z = v3.z; v3.x += bend.value.x * z * z; v3.y += bend.value.y * z * z; v3.applyMatrix4(cam.projectionMatrix);
  const gap = F.s - ME.s; $('mark').style.display = z < -3 && !F.down ? '' : 'none'; $('mark').style.transform = `translate(${(v3.x * .5 + .5) * innerWidth}px,${(.5 - v3.y * .5) * innerHeight - 4}px)`;
  const set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t };
  set('dist', String(Math.max(0, Math.round(gap - 4)))); set('kmh', String(Math.round(ME.v * 3.6))); set('pts', nf(G.score)); set('combo', G.combo > 1 ? `seria ×${G.combo}` : '');
  $('dbar').firstChild.style.transform = `scaleX(${clamp(1 - gap / LOST, 0, 1)})`; $('dbar').classList.toggle('bad', gap > LOST * .62); $('arm').firstChild.style.transform = `scaleX(${G.arm / 100})`; $('arm').classList.toggle('bad', G.arm < 35);
  $('hurt').style.opacity = clamp(G.shake * .8, 0, .7); $('gas').classList.toggle('on', !!inp.gas); $('brake').classList.toggle('on', !!inp.brake);
}

/* ---------- Start ---------- */
let last = 0, slowF = 0;
function frame(t) {
  requestAnimationFrame(frame); let dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
  if (G.state === 'pause') { hum(false); return }
  if (dt > .024) slowF++; else slowF = Math.max(0, slowF - .5); if (slowF > 45 && dpr > 1) { dpr = Math.max(1, dpr - .35); slowF = 0; size() }   // słabszy telefon: niższa rozdzielczość
  time += dt; if (G.slow > 0) { G.slow -= dt; dt *= .35 }
  for (let n = dt > .02 ? 2 : 1, i = 0; i < n; i++) step(dt / n);
  draw(dt); hum(G.state === 'run' || G.state === 'bust');
}
function boot(data) {
  if (data && data.level > 0) { G.saved = data; $('go').textContent = `Wróć do pościgu ${data.level + 1}` }
  size(); for (let i = 0; i < 4; i++) buildChunk(i); setTheme(THEMES[0]); ME.v = 30; traffic(26); requestAnimationFrame(frame);
}
self.poscig = { G, ME, F, cars, step, pilot, inp, keys, start, setTheme, THEMES };
const hot = self.claude?.hot; hot?.snapshot?.(() => /run|bust|pause|swap/.test(G.state) ? { level: G.level, score: G.score } : {});
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
