{
// Kwestie: [plik w audio/, tekst w dymku]
const LINES = {
  kot: ['kot-odpowiedz', 'Co ty, kurwa, miauczysz?!'], pies: ['szczekasz', 'Co ty, kurwa, szczekasz?!'], sarna: ['leziesz', 'Gdzie ty, kurwa, leziesz?!'],
  lis: ['serniczek', 'Oddawaj serniczek, kurwa, rudzielcu!'], gleba: ['kolano', 'O kurwaaa! Moje kolano!'], zwez: ['zwezil', 'Kto to, kurwa, tak zwęził?!'],
  pcha: ['pchasz', 'Gdzie się, kurwa, pchasz?!'], dziura: ['dziura', 'Co to, kurwa, za dziura?!'], miotla: ['gonisz', 'Co mnie, kurwa, gonisz?!'],
  mafia: ['gapicie', 'No i co się, kurwa, gapicie?!'], owlos: ['owlos', 'Uff, o włos!']
};
const $ = id => document.getElementById(id), { sin, cos, abs, min, max, random, floor, PI } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
const rnd = (a, b) => a + random() * (b - a), pick = a => a[random() * a.length | 0], side = () => random() < .5 ? -1 : 1;
const hash = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - floor(x); };

/* ---------- Trasa ---------- */
const LEN = 420, BIOMES = ['wies', 'pola', 'las', 'jezioro', 'wies', 'gory', 'las', 'pola'];
const GRASS = { wies: '#79b84b', pola: '#a9bd4a', las: '#4c8a43', jezioro: '#6fb560', gory: '#7fae62' };
const TOWNS = ['Kocia Górka', 'Psia Wólka', 'Mruczkowo', 'Burkowice', 'Miauczyn Dolny', 'Szczekociny Małe', 'Sernikowo', 'Stare Pedały'];
const NAMES = { pola: 'Pola i wiatr w twarz', las: 'Las: sarny i lisy', jezioro: 'Nad jeziorem', gory: 'Podjazd pod przełęcz' };
let seed = 1, zones = {};
const biome = k => BIOMES[((k % 8) + 8) % 8];
function zonesOf(k) { // zwężenia na danym etapie
  if (zones[k]) return zones[k];
  const z = [], n = k < 0 ? 0 : k === 0 ? 1 : 1 + floor(hash(seed + k) * 2.4), b = biome(k);
  for (let i = 0; i < n; i++) {
    const a = k * LEN + 90 + (i + .25 + hash(seed + k * 7 + i) * .5) * (LEN - 150) / n + (k === 0 ? 70 : 0);
    z.push({ a, b: a + 16 + hash(seed + k + i * 3) * 16, h: max(.95, 1.45 - k * .03), c: (hash(seed + k * 5 + i) < .5 ? -1 : 1) * 1.35, most: b === 'jezioro' || b === 'las' || (b === 'gory' && i % 2 === 0) });
  }
  return zones[k] = z;
}
function road(s) { // środek i połowa szerokości drogi
  const k = floor(s / LEN); let c = 0, h = biome(k) === 'gory' ? 2.7 : 3.1, wall = null;
  for (let j = k - 1; j <= k + 1; j++) for (const z of zonesOf(j)) {
    const t = min(smooth((s - z.a + 24) / 24), smooth((z.b + 24 - s) / 24));
    if (t > 0) { c = lerp(c, z.c, t); h = lerp(h, z.h, t); if (s > z.a - 1 && s < z.b + 1) wall = z; }
  }
  return { c, h, wall };
}
const near = (s, m) => { for (let j = floor(s / LEN) - 1; j <= floor(s / LEN) + 1; j++) for (const z of zonesOf(j)) if (s > z.a - 26 - m && s < z.b + 14) return z; return null; };
const curve = s => smooth(s / 160) * (sin(s / 83 + seed) * .0016 + sin(s / 190 + seed * 2) * .0016);
const slope = s => (biome(floor(s / LEN)) === 'gory' ? 1.5 : .6) * smooth(s / 160) * sin(s / 105 + seed);
const rough = (x, s) => sin(x * .09 + s * .031) + sin(s * .047 - x * .05);
function groundY(x, s) { const d = max(0, abs(x) - 9), lake = biome(floor(s / LEN)) === 'jezioro' && x > 0; return lake ? -.9 * smooth(d / 6) : (1.3 + rough(x, s)) * smooth(d / 22) * (biome(floor(s / LEN)) === 'gory' ? 3.4 : 1.2); }

/* ---------- Scena ---------- */
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .3, 900), world = new THREE.Group(); scene.add(world);
scene.fog = new THREE.Fog('#cfe9f3', 60, 185);
const hemi = new THREE.HemisphereLight('#fff', '#7d8a5a', .75), sun = new THREE.DirectionalLight('#fff', .7), lamp = new THREE.PointLight('#ffeeb8', 0, 26, 1.4);
sun.position.set(-4, 7, 5); lamp.position.set(0, 2.4, -6); scene.add(hemi, sun, lamp);
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(.35, .3, -1).normalize() }, glow: { value: new THREE.Color() }, night: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,glow;uniform float night;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=dot(v,sun);
  vec2 q=v.xz/(y+.18)*1.6;float cl=smoothstep(.55,.8,n(q)*.6+n(q*2.3)*.4)*smoothstep(.02,.2,y);c=mix(c,mix(vec3(1.),hor,.25+night*.6),cl*.75*(1.-night*.7));
  c+=glow*pow(max(s,0.),18.)*.45;c=mix(c,vec3(1.,.97,.85),smoothstep(.9975,.9983,s));
  c+=night*step(.9965,h(floor(v.xy*170.)+floor(v.z*90.)))*step(.08,y);gl_FragColor=vec4(c,1.);}`
}));
scene.add(sky);
const PAL = [ // dzień, zachód, noc, świt
  { top: '#2f8fdd', hor: '#cdebf5', glow: '#fff3c4', l: '#fff8e6', i: .75, a: .78, g: '#8c9a63', n: 0 }, { top: '#5a4a9c', hor: '#ffb27a', glow: '#ff7a3d', l: '#ffd0a4', i: .74, a: .66, g: '#7c6a62', n: .12 },
  { top: '#0c1638', hor: '#34508a', glow: '#8fb0ff', l: '#9db8ff', i: .4, a: .64, g: '#26304a', n: 1 }, { top: '#4f8fd0', hor: '#ffd9c2', glow: '#ffc08a', l: '#ffe0c0', i: .66, a: .68, g: '#7c7a5a', n: .1 }
].map(p => ({ ...p, top: new THREE.Color(p.top), hor: new THREE.Color(p.hor), glow: new THREE.Color(p.glow), l: new THREE.Color(p.l), g: new THREE.Color(p.g) }));
function daylight(s) {
  const t = (s / 900) % 4, i = floor(t), a = PAL[i], b = PAL[(i + 1) % 4], f = smooth((t - i - .55) / .45);
  skyU.top.value.lerpColors(a.top, b.top, f); skyU.hor.value.lerpColors(a.hor, b.hor, f); skyU.glow.value.lerpColors(a.glow, b.glow, f); skyU.night.value = lerp(a.n, b.n, f);
  scene.fog.color.copy(skyU.hor.value); sun.color.lerpColors(a.l, b.l, f); sun.intensity = lerp(a.i, b.i, f); hemi.intensity = lerp(a.a, b.a, f); hemi.color.copy(sun.color).lerp(new THREE.Color('#fff'), .5); hemi.groundColor.lerpColors(a.g, b.g, f);
  lamp.intensity = skyU.night.value * 1.7;
}

/* Droga w kawałkach po 30 m */
const CH = 30, chunks = new Map(), col = new THREE.Color(), col2 = new THREE.Color();
function makeChunk(i) {
  const P = [], C = [], quad = (s0, s1, x0, x1, y0, y1, c, X0 = x0, X1 = x1, Y0 = y0, Y1 = y1) => {
    const v = [[x0, y0, -s0], [x1, y1, -s0], [X1, Y1, -s1], [x0, y0, -s0], [X1, Y1, -s1], [X0, Y0, -s1]]; if (x1 < x0) for (const i of [0, 3]) { const t = v[i + 1]; v[i + 1] = v[i + 2]; v[i + 2] = t; } for (const p of v) { P.push(...p); C.push(c.r, c.g, c.b); }
  };
  const st = 2.5;
  for (let s = i * CH; s < (i + 1) * CH - .01; s += st) {
    const e = s + st, a = road(s), b = road(e), k = floor(s / LEN), B = biome(k), t = smooth((s - k * LEN) / 25);
    const g = n => { col.set(GRASS[biome(k - 1)]).lerp(col2.set(GRASS[B]), t); return col.multiplyScalar(.93 + hash(n + s) * .12); };
    for (const d of [-1, 1]) {
      const xs = [0, 9, 17, 31, 80]; const xa = xs.map((x, j) => d * (j ? x : 1) + (j ? 0 : 0)), ea = a.c + d * (a.h + .5), eb = b.c + d * (b.h + .5);
      for (let j = 0; j < 4; j++) {
        const p = j ? xa[j] : ea, q = j ? xa[j] : eb, r = xa[j + 1], y = x => j || x === r ? groundY(x, s) : 0, Y = x => j || x === r ? groundY(x, e) : 0;
        let c = g(j * 9 + d);
        if (B === 'jezioro' && d > 0 && j) c = col.set('#3fa7d6').multiplyScalar(.95 + hash(s * j) * .1);
        else if (B === 'pola' && j) c = col.set(['#f2d027', '#d9b65a', '#8fb23f'][(floor(s / 60) + j + (d > 0 ? 1 : 0)) % 3]).multiplyScalar(.94 + (floor(s / st) % 2) * .07);
        quad(s, e, p, r, y(p), y(r), c, q, r, Y(q), Y(r));
      }
      quad(s, e, a.c + d * a.h, ea, .015, .005, col.set('#b7a27a'), b.c + d * b.h, eb);
      quad(s, e, a.c + d * (a.h - .22), a.c + d * (a.h - .1), .035, .035, col.set('#f3f3ee'), b.c + d * (b.h - .22), b.c + d * (b.h - .1));
    }
    quad(s, e, a.c - a.h, a.c + a.h, .02, .02, a.wall && a.wall.most ? col.set('#b98650').multiplyScalar(floor(s / st) % 2 ? 1 : .9) : col.set('#5b6068').multiplyScalar(.96 + hash(s) * .07), b.c - b.h, b.c + b.h);
    if (a.h > 2.5 && floor(s / st) % 3 === 0) quad(s, e, a.c - .06, a.c + .06, .035, .035, col.set('#f3f3ee'), b.c - .06, b.c + .06);
    if (a.wall && a.wall.most) { quad(s, e, -14, a.c - a.h - .1, .03, .03, col.set('#3fa7d6'), -14, b.c - b.h - .1); quad(s, e, a.c + a.h + .1, 14, .03, .03, col.set('#3fa7d6'), b.c + b.h + .1, 14); }
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.computeVertexNormals();
  const m = new THREE.Mesh(o, MAT); m.frustumCulled = false; return m;
}

/* Znaki */
const signMat = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return bendable(new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .4 })); };
const FONT = '"Baloo 2",sans-serif', SIL = {};
function silhouettes() { // sylwetki na znaki powstają z modeli
  const c = document.createElement('canvas'); c.width = c.height = 128; const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }), o = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20), sc = new THREE.Scene(); o.position.set(-8, 0, 0); o.lookAt(0, 0, 0);
  sc.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#111' });
  for (const k in ANIMAL) {
    const a = ANIMAL[k], m = new THREE.Group(), g = a.geos[0], f = new THREE.Mesh(g.pair), b = new THREE.Mesh(g.pair); f.position.set(0, a.leg, g.z); b.position.set(0, a.leg, -g.z); f.rotation.x = -.5; b.rotation.x = .5; m.add(new THREE.Mesh(g.b), f, b); sc.add(m);
    const bb = new THREE.Box3().setFromObject(m), z = bb.getCenter(new THREE.Vector3()), q = bb.getSize(new THREE.Vector3()), w = max(q.y, q.z) * .52; m.position.set(0, -z.y, -z.z); o.left = -w; o.right = w; o.top = w; o.bottom = -w; o.updateProjectionMatrix();
    r.render(sc, o); const i = new Image(); i.src = SIL[k + 'U'] = c.toDataURL(); SIL[k] = i; sc.remove(m);
  }
  r.dispose(); r.forceContextLoss();
}
const ZWEZ = '<path d="M32 77V62L43 51V36M68 77V62L57 51V36" fill="none" stroke="#111" stroke-width="6"/>', EXC = '<path d="M44 32h12l-3 27h-6z"/><circle cx="50" cy="68" r="5"/>';
const TRI = inner => `<svg viewBox="0 0 100 89"><path d="M50 5 95 84H5z" fill="#ffd21f" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M50 5 95 84H5z" fill="#ffd21f" stroke="#d9252a" stroke-width="7" stroke-linejoin="round"/>${inner || ''}</svg>`;
const triMat = {};
function tri(kind) {
  return triMat[kind] = triMat[kind] || signMat(256, 228, (g, w, h) => {
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(128, 18); g.lineTo(238, 210); g.lineTo(18, 210); g.closePath(); g.fillStyle = '#ffd21f'; g.fill(); g.lineWidth = 22; g.strokeStyle = '#d9252a'; g.stroke();
    if (SIL[kind]) g.drawImage(SIL[kind], 72, 88, 112, 112); else { g.strokeStyle = '#111'; g.lineWidth = 14; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(128 + d * 46, 198); g.lineTo(128 + d * 46, 160); g.lineTo(128 + d * 18, 130); g.lineTo(128 + d * 18, 92); g.stroke(); } }
  });
}
const plane = new THREE.PlaneGeometry(1, 1), postG = geo([['cyl', '#8a939a', [0, 1.1, 0], [.09, 2.2, .09]]]);
function sign(s, x, mat, w, h) { const g = new THREE.Group(), p = new THREE.Mesh(plane, mat); p.scale.set(w, h, 1); p.position.set(0, 2.1 + h / 2 - .3, .06); g.add(new THREE.Mesh(postG, MAT), p); g.position.set(x, 0, -s); world.add(g); deco.push({ s, m: g }); }

/* Otoczenie */
let deco = [], decoS = 0;
function put(name, s, x, o = {}) { const m = new THREE.Mesh(PROP[name], MAT); m.position.set(x, o.y ?? groundY(x, s) - .05, -s); m.rotation.y = o.r ?? rnd(0, 6.3); m.scale.setScalar(o.k ?? 1); world.add(m); deco.push({ s, m }); return m; }
function decorate(s) {
  const k = floor(s / LEN), B = biome(k), in0 = s - k * LEN, z = near(s, -20), wet = z && z.most && s > z.a - 4 && s < z.b + 4, i = floor(s / 5);
  if (in0 < 5) { if (B === 'wies') { const n = TOWNS[(k / 4 | 0) * 2 % 8 + (k % 8 ? 1 : 0)] || TOWNS[0]; sign(s + 2, 4.3, signMat(512, 170, (g, w, h) => { g.fillStyle = '#0b7a43'; g.fillRect(0, 0, w, h); g.lineWidth = 9; g.strokeStyle = '#fff'; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 84; do g.font = `800 ${f -= 4}px ${FONT}`; while (g.measureText(n).width > w - 60); g.fillText(n, w / 2, h / 2 + 8); }), 3, 1); sign(s + 14, -4.2, tri('kot'), 1.35, 1.2); } else if (B === 'las') { sign(s + 2, 4.1, tri('sarna'), 1.35, 1.2); sign(s + 40, -4.1, tri('lis'), 1.35, 1.2); } }
  for (const w of zonesOf(k)) { if (abs(s - w.a + 58) < 2.5) sign(s, 4.2, tri('zwez'), 1.35, 1.2);
    if (s >= w.a - 2.5 && s < w.b + 2.5) for (const q of [s, s + 2.5]) if (q >= w.a && q <= w.b) for (const d of [-1, 1]) put(w.most ? 'porecz' : 'bariera', q, road(q).c + d * (w.h + .14), { r: 0, y: 0 });
    if (!w.most && s > w.a - 22 && s < w.a) { const q = road(s); for (const d of [-1, 1]) put('slupek', s, q.c + d * (q.h + .1), { r: 0, y: 0 }); } }
  for (const d of [-1, 1]) {
    const x = (a, b) => d * rnd(a, b), q = random();
    if (B === 'wies') {
      if (i % 3 === 0 && in0 > 12) { if (in0 > 200 && in0 < 205 && d > 0) put('kosciol', s, 15, { r: -PI / 2, y: 0 }); else if (!(d > 0 && abs(in0 - 202) < 13)) put('dom' + (1 + (random() * 4 | 0)), s, d * rnd(9.5, 11), { r: d > 0 ? 0 : PI, y: 0 }); }
      if (!z && in0 > 10) put('plot', s, d * 5.3, { r: 0, y: 0 });
      if (i % 5 === 0 && d > 0) put('latarnia', s, 4.6, { r: 0, y: 0 }); if (q < .28) put('jablon', s + 2, x(6.4, 7.2), { y: 0, k: rnd(.8, 1.1) }); if (q > .985) put('bocian', s, d * 6.6, { y: 0 }); if (q < .5) put('drzewo', s, x(17, 32), { k: rnd(1, 1.6) }); if (in0 > 90 && in0 < 95 && d < 0) put('kiosk', s, -5, { r: 0, y: 0 });
    } else if (B === 'las') {
      if (!wet) { for (let j = 0; j < 2; j++) put(pick(['sosna1', 'sosna2', 'sosna1', 'brzoza']), s + rnd(0, 5), x(6 + j * 5, 11 + j * 10), { k: rnd(.9, 1.7) }); if (q < .4) put('krzak', s, x(5, 7), { k: rnd(.6, 1), y: 0 }); if (q > .9) put('kamien', s, x(5.4, 8), { k: rnd(.4, .9), y: 0 }); }
    } else if (B === 'pola') {
      if (q < .3 && !wet) put('slonecznik', s, x(5.2, 7.5), { y: 0, r: rnd(-.4, .4) }); if (q > .82) put('bela', s, x(9, 30)); if (q > .4 && q < .47) put('krowa', s, x(7, 14)); if (q > .5 && q < .56) put('drzewo', s, x(9, 28), { k: rnd(1, 1.5) }); if (q > .3 && q < .315) put('kapliczka', s, d * 5.6, { r: 0, y: 0 }); if (q > .97) put('bocian', s, d * 7);
    } else if (B === 'jezioro') {
      if (d < 0 ? q < .6 : q < .12) put(pick(['brzoza', 'drzewo', 'krzak']), s, d < 0 ? x(6.5, 24) : x(5.4, 7.6), { k: rnd(.8, 1.4) }); if (d > 0 && q > .93) put('kamien', s, x(10, 14), { y: -.9 });
    } else {
      if (q < .4) put(pick(['sosna1', 'sosna2']), s, x(6.5, 26), { k: rnd(.7, 1.3) }); if (q > .7 && !wet) put('kamien', s, x(5, 16), { k: rnd(.4, 1.8) });
    }
  }
}
const mounts = new THREE.Group(); scene.add(mounts); // góry na horyzoncie
{ const mm = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }); for (let i = 0; i < 11; i++) { const m = new THREE.Mesh(PROP.gora, mm); const a = -1.35 + i * .27; m.position.set(sin(a) * 420, -9, -cos(a) * 420); m.scale.setScalar(2.1 + hash(i + 4) * 2); m.rotation.y = hash(i) * 3; mounts.add(m); } }

/* ---------- Stan gry ---------- */
const hero = makeRider(); scene.add(hero);
let G_, ents = [], mode = 'menu', best = 0; try { best = +localStorage.getItem('uwaga-kot') || 0; } catch {}
const inp = { gas: false, brk: false, dx: 0, l: false, r: false };
function reset(menu) {
  for (const e of ents) world.remove(e.m); for (const d of deco) world.remove(d.m); for (const m of chunks.values()) { world.remove(m); m.geometry.dispose(); }
  ents = []; deco = []; chunks.clear(); zones = {}; seed = 1 + (random() * 900 | 0);
  G_ = { s: 0, v: menu ? 9 : 0, x: 0, tx: 0, y: 0, vy: 0, en: 100, lives: 3, score: 0, combo: 1, ct: 0, gap: 90, k: 0, next: 75, inv: 0, crash: 0, grass: 0, wob: 0, lean: 0, cats: 0, catsRow: 0, near: 0, bun: 0, vmax: 0, say: 0, broom: 0, dog: 0, bell: 0, t: 0, draft: 0, why: '' };
  decoS = -10;
}
const add = (type, s, x, m, o = {}) => { m.position.set(x, o.y || 0, -s); world.add(m); const e = { type, s, x, m, vx: 0, vs: 0, st: 'wait', r: .5, ...o }; ents.push(e); return e; };
const ANI = ['kot', 'pies', 'sarna', 'lis'], isA = e => ANI.includes(e.type);
function animal(type, s, d, o = {}) { const w = road(s), m = makeAnimal(type), x = w.c + d * (w.h + (type === 'sarna' ? 5 : type === 'lis' ? 3 : 1.7)); m.rotation.y = -d * PI / 2; return add(type, s, o.x ?? x, m, { d, r: ANIMAL[type].r, mul: rnd(.8, 1.35), stop: type === 'kot' && random() < .35, ...o }); }
const NPC = [{ jersey: '#2f6fd6', helmet: '#222', stripe: '#ffd21f', frame: '#ddd' }, { jersey: '#3aa655', helmet: '#ffd21f', stripe: '#fff', frame: '#222' }, { jersey: '#ffd21f', helmet: '#d9252a', stripe: '#111', frame: '#7a2bd0' }];
function spawn(s) {
  const k = floor(s / LEN), B = biome(k), w = road(s), z = near(s, 6), q = random();
  if (z) { if (s > z.a && s < z.b) line(s, 3, () => road(s).c); G_.next = z.b + 24; return; }
  const gap = max(17, 34 - k * 1.6) * rnd(.75, 1.25); G_.next = s + gap;
  const item = () => { if (random() < .2) add('bidon', s, rnd(-2, 2), new THREE.Mesh(PROP.bidon, MAT), { y: .65, r: .75 }); else { const a = rnd(-2, 2), b = rnd(-.4, .4); line(s, 5, i => clamp(a + i * b, -2.4, 2.4)); } };
  if (q < .2) return item();
  if (q < .27) return void add('dziura', s, rnd(-2.2, 2.2), new THREE.Mesh(PROP.dziura, MAT), { r: .55 });
  if (q < .33 && k) { const x = rnd(-1.6, 1.6); add('rampa', s, x, new THREE.Mesh(PROP.rampa, MAT), { r: .95 }); line(s + 7, 4, () => x, 1.5); G_.next += 14; return; }
  if (q < .42) return void add('kolarz', s, rnd(.6, 2), makeRider({ ...pick(NPC), bob: random() < .4, hair: pick(['#5b3a22', '#222', '#c4572a']) }), { r: .55, vs: rnd(6.6, 8), st: 'go' });
  if (q < .5 && k && B !== 'las') return void add('traktor', s + 60, -1.65, new THREE.Mesh(PROP.traktor, MAT), { r: 1.15, vs: -5, st: 'go', long: 1.6 });
  if (random() < .35) item();
  if (B === 'wies') { if (random() < .64) { animal('kot', s, side()); if (k > 3 && random() < .4) animal('kot', s + 7, side()); } else animal('pies', s, side()); }
  else if (B === 'las' || B === 'gory') { if (random() < .58) { const d = side(), n = 1 + (random() < .4) + (k > 5 && random() < .4); for (let i = 0; i < n; i++) animal('sarna', s + i * 1.6, d, { lag: i * .45 }); } else animal('lis', s, side()); }
  else animal(pick(['kot', 'pies', 'lis', 'lis', 'sarna']), s, side());
}
function line(s, n, fx, y = .5) { for (let i = 0; i < n; i++) add('sernik', s + i * 2.4, fx(i), new THREE.Mesh(PROP.sernik, MAT), { y, r: .8 }).m.rotation.x = .75; }
function mafia() { const s = G_.s + 75; if (near(s, 12)) return; const hole = rnd(-2, 2); for (let x = -2.8; x < 3; x += .8) if (abs(x - hole) > 1.15) { const e = animal('kot', s + rnd(-.3, .3), 1, { x, st: 'sit', maf: true }); e.m.rotation.y = 0; } ents = ents.filter(e => e.maf || e.s < G_.s + 50 || e.s > s + 15 || (world.remove(e.m), false)); G_.next = max(G_.next, s + 30); toast('Kocia mafia pamięta!'); setTimeout(() => say('mafia'), 700); G_.catsRow = 0; }

/* ---------- Komunikaty ---------- */
let toastT;
function toast(t, ms = 1500) { $('toast').textContent = t; $('toast').style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => $('toast').style.opacity = 0, ms); }
let bubT = 0, catB = null;
function say(k) { if (mode !== 'play' || G_.say > 0 && k !== 'kot' && k !== 'gleba') return; const [f, t] = LINES[k], d = SND.play(f, k === 'kot' ? 1 : .95) || 2; G_.say = d + .4; $('bub').textContent = t; bubT = max(1.7, d + .3); }
const v3 = new THREE.Vector3();
function pin(el, x, y, z) { v3.set(x, y, z); if (z < 0) { v3.x += bend.value.x * z * z; v3.y += bend.value.y * z * z; } v3.project(cam); const w = innerWidth, h = innerHeight, r = el.offsetWidth / 2; el.style.transform = `translate(${clamp((v3.x + 1) / 2 * w, r + 6, w - r - 6)}px,${(1 - v3.y) / 2 * h}px) translate(-50%,-115%)`; }
let warnKey = '';
function warn(list) { const key = list.map(a => a.join()).join('|'); if (key === warnKey) return; if (key.length > warnKey.length) SND.tone(880, .09, .1, 'square'); warnKey = key; $('warn').innerHTML = list.map(([k, p]) => `<div class="${p}">${TRI(k === 'zwez' ? ZWEZ : k === 'traktor' ? EXC : '')}${SIL[k] ? `<img alt="${k}" src="${SIL[k + 'U']}"${p === 'R' ? '' : ' style="transform:scaleX(-1)"'}>` : ''}</div>`).join(''); }

/* ---------- Zdarzenia ---------- */
function points(n) { G_.score += Math.round(n * G_.combo); }
function comboUp(txt) { G_.combo = min(8, G_.combo + 1); G_.ct = 11; points(50); if (txt) toast(txt); }
function comboLost() { G_.combo = 1; }
function crash(line, why) {
  if (G_.inv > 0 || G_.crash > 0) return; G_.crash = 2.5; G_.cd = side(); G_.cv = G_.v; G_.lives--; G_.why = why; G_.dog = 0; comboLost(); SND.play('gleba', .9); SND.thud(); setTimeout(() => say(line), 450); shake = .5; try { navigator.vibrate?.(180); } catch {}
}
function stumble(f = .4) { G_.v *= f; G_.wob = 1; shake = .25; SND.thud(); comboLost(); try { navigator.vibrate?.(70); } catch {} }
function hit(e) {
  if (e.type === 'kot') {
    e.st = 'flee'; e.d2 = e.x > G_.x ? 1 : -1; e.vy = 3.2; const d = SND.play('kot', 1, rnd(.95, 1.08)) || 1.2; $('bub2').textContent = 'MIAAAU! Khhhsss!'; catB = { e, t: 1.5 }; stumble(.42); G_.cats++; G_.catsRow++; G_.score = max(0, G_.score - 50);
    setTimeout(() => say('kot'), min(d, 1.6) * 750); if (G_.catsRow >= 3) setTimeout(() => mode === 'play' && mafia(), 5200);
  } else if (e.type === 'sarna') { e.st = 'flee'; e.d2 = Math.sign(e.vx) || 1; crash('sarna', 'Sarna miała pierwszeństwo.'); }
  else if (e.type === 'lis') { e.st = 'flee'; e.d2 = Math.sign(e.vx) || 1; stumble(.5); G_.en = max(0, G_.en - 22); G_.bun = max(0, G_.bun - 1); say('lis'); toast('Lis zwinął serniczek'); }
  else if (e.type === 'pies') { e.st = 'flee'; e.d2 = -e.d; stumble(.35); say('pies'); toast('Hau! I po skarpetce'); }
}
function respawn() { const w = road(G_.s); G_.x = G_.tx = w.c; G_.v = 0; G_.inv = 2.6; G_.crash = 0; G_.y = 0; G_.vy = 0; G_.grass = 0; if (G_.lives <= 0) over(); }

/* ---------- Pętla ---------- */
let shake = 0, prevB = '';
function step(dt) {
  const g = G_, auto = mode !== 'play'; g.t += dt; g.say -= dt; g.inv -= dt; g.bell -= dt; g.wob = max(0, g.wob - dt * 1.3);
  let w = road(g.s); const k = floor(g.s / LEN);
  if (k > g.k) { g.k = k; const B = biome(k); if (!auto) { SND.good(); points(200); const n = B === 'wies' ? TOWNS[(k / 4 | 0) * 2 % 8 + (k % 8 ? 1 : 0)] : NAMES[B]; const heal = B === 'wies' && g.lives < 3; if (heal) g.lives++; toast(n + (heal ? ' (+1 kask)' : ''), 2300); } }
  let gas = inp.gas, brk = inp.brk; if (auto) { gas = g.v < 9; brk = false; }
  if (g.crash > 0) { g.crash -= dt; g.v = max(0, g.v - 9 * dt); g.s += g.v * dt; g.y = 0; if (g.crash <= 0) return respawn(); }
  else {
    /* prędkość i siły */
    const tired = g.en <= 0; if (g.tired && g.en > 18) g.tired = false; if (tired && !g.tired) { g.tired = true; if (!auto) toast('Nogi z waty! Odpuść na chwilę'); }
    const vm = g.tired ? 7 : 14; let a = -.35 - g.v * .035 - slope(g.s) * .75;
    if (gas && !brk && g.y <= 0) { a += 3.6 * max(0, 1 - g.v / (vm * 1.18)) + .55; if (!auto) g.en = max(0, g.en - (g.draft > 0 ? 1.4 : 4.6) * dt); } else if (!auto) g.en = min(100, g.en + 6.5 * dt);
    if (g.draft > 0) { a += 1.2; g.en = min(100, g.en + 5 * dt); }
    if (brk && g.y <= 0) a -= 10; g.v = clamp(g.v + a * dt, 0, 19); if (gas && g.v < 2.4 && !brk) g.v = min(2.4, g.v + 5 * dt);
    /* sterowanie */
    if (auto) { let t = w.c; for (const e of ents) if (e.s > g.s && e.s < g.s + 14 && (isA(e) || ['kolarz', 'traktor', 'dziura'].includes(e.type)) && abs(e.x - t) < 1.6) t = e.x > 0 ? -1.7 : 1.7; const f = road(g.s + 9); g.tx += clamp(clamp(t, f.c - f.h + .6, f.c + f.h - .6) - g.tx, -4 * dt, 4 * dt); }
    g.tx += inp.dx; inp.dx = 0; if (inp.l) g.tx -= 6.5 * dt; if (inp.r) g.tx += 6.5 * dt;
    if (!auto) g.tx -= curve(g.s) * g.v * g.v * 1.5 * dt;
    g.tx = clamp(g.tx, w.c - w.h - 2.3, w.c + w.h + 2.3); const m = min(7, g.v * .85), ox = g.x; g.x += clamp((g.tx - g.x) * 8, -m, m) * dt; const lv = (g.x - ox) / dt; g.lean = lerp(g.lean, clamp(lv * .075, -.5, .5) - curve(g.s) * g.v * -8, 1 - Math.exp(-9 * dt)); if (abs(g.tx - g.x) > 2.5) g.tx = g.x + clamp(g.tx - g.x, -2.5, 2.5);
    /* skok */
    if (g.y > 0 || g.vy > 0) { g.vy -= 9.8 * dt; g.y += g.vy * dt; if (g.y <= 0) { g.y = 0; g.vy = 0; shake = .18; SND.thud(); } }
    g.s += g.v * dt; w = road(g.s);
    /* krawędzie */
    const off = abs(g.x - w.c) - w.h, d = Math.sign(g.x - w.c); g.off = off > 0 && g.y <= 0;
    if (w.wall && off > -.2 && !auto) { if (g.v > 6.5 && g.inv <= 0) crash('zwez', 'Zwężenie okazało się węższe.'); else { g.x = w.c + d * (w.h - .2); g.tx = g.x; if (g.v > 2) stumble(.6); } }
    else if (g.off && !auto) { g.v -= g.v * .75 * dt; g.wob = max(g.wob, .35); shake = max(shake, .06); g.grass += dt * (g.v > 9.5 ? 1 : -.5); if (g.grass > 1.1 || (off > 2 && g.v > 8.5)) crash('gleba', 'Trawa to nie asfalt.'); } else g.grass = 0;
    g.vmax = max(g.vmax, g.v); if (!auto) g.score += g.v * dt * g.combo;
  }
  g.ct -= dt; if (g.ct < 0 && g.combo > 1) { g.combo--; g.ct = 5; }
  /* wóz z miotłą */
  if (!auto) { const bv = min(10.2, 5.9 + g.s / 1050); g.gap = min(130, g.gap + (g.v - bv) * dt); if (g.s < 60) g.gap = 90; if (g.gap < 32 && g.broom <= 0) { g.broom = 14; say('miotla'); toast('Wóz z miotłą tuż za tobą!'); } g.broom -= dt; if (g.gap <= 0) { g.why = 'Wóz z miotłą zgarnął cię z trasy.'; return over(); } }

  /* obiekty */
  while (g.next < g.s + 185) spawn(g.next);
  const W = []; g.draft = 0;
  for (const e of ents) {
    const ds = e.s - g.s, dx = e.x - g.x, tr = g.v * 1.7 + 4;
    if (isA(e)) {
      if (!auto && e.st === 'wait' && ds < tr + 26 && ds > 0) W.push([e.type, e.x < g.x ? 'L' : 'R']);
      if (e.st === 'wait' && ds < tr * (e.type === 'sarna' ? 1.05 : 1) && g.v > 1) { e.st = 'go'; e.t = -(e.lag || 0); const c = road(e.s).c; e.sp = abs(e.x - c) / 1.75 * e.mul; if (e.type === 'pies') { e.sp = 5.5; SND.play('pies', .7, rnd(.9, 1.15)); } }
      if (e.st === 'go') {
        e.t += dt;
        if (e.t > 0) {
          if (e.type === 'pies') { // pies goni za łydką
            if (e.t < 7 && ds > -14) { const sp = 9.6 + min(1.6, g.k * .12), want = g.s - .5; if (ds > 3) e.vs = 0; else e.vs = clamp((want - e.s) * 3, -3, sp); e.vx = clamp((g.x - e.d * -.9 - e.x) * 2.4, -5.5, 5.5); if (ds > -5 && !e.bark) { e.bark = 1; } if (e.t > 3 && e.bark < 2) { e.bark = 2; SND.play('pies', .5); if (!auto) say('pies'); } if (e.t > 2.4 && ds > -.9 && ds < .4 && abs(dx) < 1.1 && g.y < .3 && g.inv <= 0 && g.crash <= 0 && !auto) { hit(e); } }
            else { if (e.st === 'go' && !auto && g.crash <= 0) comboUp('Pies odpuścił!'); e.st = 'tired'; e.vx = e.vs = 0; e.done = true; }
          } else { e.vx = -e.d * e.sp; if (e.stop && abs(e.x - road(e.s).c) < .5) { e.pause = (e.pause || 0) + dt; if (e.pause < 1.3) e.vx = 0; } }
        }
      } else if (e.st === 'flee') { e.vx = e.d2 * 8; e.vs = 2; e.s; if (e.vy) { e.y = max(0, (e.y || 0) + e.vy * dt); e.vy -= 9 * dt; if (e.y <= 0) e.vy = 0; } }
      else if (e.st === 'back') e.vx = e.d * 5;
      e.x += e.vx * dt; e.s += e.vs * dt; const sp = Math.hypot(e.vx, e.vs); if (sp > .3) { const t = Math.atan2(e.vx, -e.vs); let q = t - e.m.rotation.y; q = Math.atan2(sin(q), cos(q)); e.m.rotation.y += q * min(1, dt * 10); }
      e.m.tick(dt, sp);
      const ll = e.type === 'sarna' ? 1 : .75;
      if (e.type !== 'pies' && !['flee', 'back'].includes(e.st) && abs(ds) < ll && abs(dx) < e.r && g.y < .75 && g.inv <= 0 && g.crash <= 0) { if (auto) { e.st = 'flee'; e.d2 = dx > 0 ? 1 : -1; } else hit(e); }
      if (!e.done && ds < -1 && e.type !== 'pies') { e.done = true; if (!auto && g.crash <= 0 && e.st !== 'flee' && abs(dx) < (g.y > .5 ? .9 : 1.7) && g.v > 5) { g.near++; comboUp(g.y > .5 ? 'Przeskok!' : 'O włos!'); if (random() < .5) say(e.type === 'sarna' ? 'sarna' : 'owlos'); } }
    } else if (e.type === 'kolarz') {
      if (abs(ds) < 60) { const c = road(e.s + 8); e.x += clamp(clamp(1.2, c.c - c.h + .5, c.c + c.h - .5) - e.x, -1.5 * dt, 1.5 * dt); } e.s += e.vs * dt; e.m.tick(dt, e.vs, true);
      if (ds > 1.3 && ds < 7 && abs(dx) < .85) g.draft = 1; if (abs(ds) < 1.3 && abs(dx) < e.r && g.inv <= 0 && g.crash <= 0 && g.y < 1 && !auto) { say('pcha'); stumble(.45); g.v = min(g.v, e.vs - 2.5); g.inv = 1; } if (!e.done && ds < -2) { e.done = true; if (!auto && g.crash <= 0) { points(60); toast('Wyprzedzone!', 900); } }
    } else if (e.type === 'traktor') { if (ds < 130) e.s += e.vs * dt; const z = near(e.s, 0); if (z && ds > 0 && ds < 130) e.x = lerp(e.x, -8, dt * 1.5); if (!auto && ds > 0 && ds < 50 && e.x > -4) W.push(['traktor', 'L']); if (abs(ds) < 2 && abs(dx) < e.r && g.y < 1.5 && !auto) crash('pcha', 'Traktor był większy.'); }
    else if (e.type === 'dziura') { if (!e.done && abs(ds) < .6 && abs(dx) < e.r && g.y < .1 && g.crash <= 0 && !auto) { e.done = true; stumble(.62); say('dziura'); } }
    else if (e.type === 'rampa') { if (!e.done && ds < .3 && ds > -.8 && abs(dx) < e.r && g.y <= 0 && g.v > 4) { e.done = true; g.vy = 3.4 + g.v * .13; g.y = .3; if (!auto) { SND.tone(300, .35, .15, 'triangle', 0, 900); points(40); } } }
    else if (abs(ds) < .9 && abs(dx) < e.r && g.crash <= 0 && g.y < e.y + .9 && g.y + 1.9 > e.y) { // przedmioty
      e.dead = true; if (!auto) { if (e.type === 'sernik') { g.bun++; g.en = min(100, g.en + 7); points(15); SND.pick(g.bun % 6); } else { g.en = 100; g.tired = false; points(50); SND.good(); toast('Bidon! Pełna moc'); } }
    }
    if (e.type === 'sernik' || e.type === 'bidon') { e.m.rotation.y += dt * 2.5; e.m.position.y = e.y + sin(g.t * 3 + e.s) * .07; } else e.m.position.y = (e.y || 0) + (e.st === 'wait' || abs(e.x) < 9 ? 0 : groundY(e.x, e.s));
    e.m.position.x = e.x; e.m.position.z = -e.s; if (ds < -22 || e.s > g.s + 330) e.dead = true;
  }
  ents = ents.filter(e => !e.dead || (world.remove(e.m), false));
  const z = near(g.s, 40); if (z && g.s < z.a && !auto) W.push(['zwez', 'C']);
  warn(W.slice(0, 3));
  SND.ride(dt, auto ? 0 : g.v, !gas && !g.crash, g.off);
}
function ring() { if (mode !== 'play' || G_.bell > 0) return; G_.bell = .9; SND.bell(); for (const e of ents) { const ds = e.s - G_.s; if (!isA(e) || e.maf || ds < 0 || ds > 38) continue; if (e.type === 'pies') continue; if (e.st === 'wait') { e.st = 'back'; e.done = true; points(20); } else if (e.st === 'go' && !e.rung) { e.rung = true; e.sp *= 1.7; e.stop = false; } } }
function build() {
  const g = G_, i0 = floor((g.s - 14) / CH), i1 = floor((g.s + 200) / CH);
  for (let i = i0; i <= i1; i++) if (!chunks.has(i)) { const m = makeChunk(i); chunks.set(i, m); world.add(m); }
  for (const [i, m] of chunks) if (i < i0) { world.remove(m); m.geometry.dispose(); chunks.delete(i); }
  while (decoS < g.s + 190) { decorate(decoS); decoS += 5; }
  if (deco[0] && deco[0].s < g.s - 30) deco = deco.filter(d => d.s > g.s - 16 || (world.remove(d.m), false));
}
const camP = new THREE.Vector3(0, 2.6, 5);
function draw(dt) {
  const g = G_; build(); world.position.z = g.s; bend.value.set(curve(g.s + 35), slope(g.s + 45) * .0009 - .0004); daylight(g.s + 80);
  mounts.position.x = -curve(g.s + 35) * 34000 * .6; mounts.children[0].material.color.copy(skyU.hor.value).lerp(new THREE.Color('#fff'), .45 - skyU.night.value * .3);
  hero.position.set(g.x, g.y, 0); hero.visible = !(g.inv > 0 && mode === 'play' && floor(g.t * 12) % 2 && !g.crash);
  hero.tick(dt, g.v, mode === 'play' ? inp.gas && !g.crash && g.y <= 0 : true, g.lean);
  if (g.crash > 0) { const t = clamp((2.5 - g.crash) / .45, 0, 1), up = clamp((.5 - g.crash) / .5, 0, 1), f = smooth(t) * (1 - up); hero.lean.rotation.set(0, g.cd * f * .5, g.cd * f * 1.45); hero.lean.position.y = f * .16; hero.bodyG.rotation.x = -f * .3; }
  else { hero.lean.rotation.set(g.y > 0 ? clamp(g.vy * .07, -.25, .3) : 0, -g.lean * .35, -g.lean + sin(g.t * 24) * g.wob * .13); hero.lean.position.y = 0; hero.bodyG.rotation.x = 0; }
  shake = max(0, shake - dt * .9); const sh = shake * .35, port = innerHeight > innerWidth, back = (port ? 5.1 : 4.3) + g.v * .06;
  if (mode === 'menu') { const a = sin(g.t * .16) * .25 + .55; camP.set(g.x * .6 + sin(a) * 4.7, 1.6, cos(a) * 4.7); cam.position.copy(camP); cam.lookAt(g.x * .6 - .1, port ? -.55 : 1.1, -1.2); if (!port) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .2, 0, innerWidth, innerHeight); }
  else { cam.clearViewOffset(); camP.lerp(v3.set(g.x * .78, 2.75 + g.y * .5, back), 1 - Math.exp(-7 * dt)); cam.position.set(camP.x + rnd(-sh, sh), camP.y + rnd(-sh, sh), camP.z); cam.lookAt(g.x * .85, 1.15 + g.y * .4, -5); cam.rotation.z += -g.lean * .12; }
  const fov = (port ? 66 : 56) + g.v * .55; if (abs(cam.fov - fov) > .1) { cam.fov = lerp(cam.fov, fov, .1); cam.updateProjectionMatrix(); }
  lamp.position.x = g.x; sky.position.copy(cam.position); cam.updateMatrixWorld();
  bubT -= dt; $('bub').style.visibility = bubT > 0 && mode === 'play' ? 'visible' : 'hidden'; if (bubT > 0) pin($('bub'), g.x, g.crash > .5 ? 1.5 : 2.05 + g.y, 0);
  if (catB) { catB.t -= dt; pin($('bub2'), catB.e.x, 1.1 + (catB.e.y || 0), g.s - catB.e.s); $('bub2').style.visibility = catB.t > 0 && mode === 'play' ? 'visible' : 'hidden'; if (catB.t <= 0) catB = null; }
  R.render(scene, cam);
  if (mode === 'play') hud();
}
const HELM = on => `<svg viewBox="0 0 40 30"><path d="M3 22C3 9 12 3 22 3s16 8 16 19l-6 1-3-4H15l-3 5z" fill="${on ? '#fff' : '#0005'}" stroke="#1b1b1d" stroke-width="3" stroke-linejoin="round"/>${on ? '<path d="M13 8 11 16M22 6v10M30 9l2 8" stroke="#ff5a5f" stroke-width="3" stroke-linecap="round"/>' : ''}</svg>`;
const setT = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; }; let hl = -1;
function hud() { const g = G_; setT('dist', g.s < 1000 ? floor(g.s) + ' m' : (g.s / 1000).toFixed(2).replace('.', ',') + ' km'); setT('score', floor(g.score) + ' pkt'); setT('speed', '' + Math.round(g.v * 3.6)); setT('combo', g.draft ? 'W tunelu!' : g.combo > 1 ? 'x' + g.combo : ''); $('en').style.width = g.en + '%'; $('en').style.background = g.tired ? '#d9252a' : ''; $('gap').style.width = clamp(100 - g.gap / 1.3, 0, 100) + '%'; $('gap').parentNode.classList.toggle('hot', g.gap < 40); if (hl !== g.lives) { hl = g.lives; $('helms').innerHTML = [0, 1, 2].map(i => HELM(i < g.lives)).join(''); } }

/* ---------- Ekrany ---------- */
function show(m) { mode = m; $('menu').hidden = m !== 'menu'; $('over').hidden = m !== 'over'; $('paused').hidden = m !== 'pause'; $('hud').hidden = m !== 'play' && m !== 'pause'; $('pause').hidden = m !== 'play'; $('sys').hidden = m === 'over'; }
function play() { SND.start(); reset(); hl = -1; warnKey = 'x'; warn([]); Object.assign(inp, { gas: false, brk: false, dx: 0, l: false, r: false }); bubT = 0; show('play'); camP.set(0, 2.2, 4); toast('Trzymaj „Pedałuj” i jedź!', 2600); }
function title(g) { return g.cats === 0 && g.s > 800 ? 'Przyjaciółka kotów' : g.cats >= 5 ? 'Postrach kotów' : g.s > 3000 ? 'Królowa szos' : g.near > 8 ? 'Mistrzyni „o włos”' : g.s > 1200 ? 'Góralka z krwi i kości' : 'Dobra rozgrzewka'; }
function over() {
  if (mode !== 'play') return; const g = G_, sc = floor(g.score), rec = sc > best; if (rec) { best = sc; try { localStorage.setItem('uwaga-kot', best); } catch {} }
  $('ot').textContent = title(g); $('ol').textContent = g.why + (rec ? ' Ale to nowy rekord!' : ''); $('stats').innerHTML = [['Wynik', sc], ['Rekord', best], ['Dystans', (g.s / 1000).toFixed(2).replace('.', ',') + ' km'], ['Najszybciej', Math.round(g.vmax * 3.6) + ' km/h'], ['Potrącone koty', g.cats], ['O włos', g.near], ['Serniczki baskijskie', g.bun]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  SND.ride(1, 0, false, false); show('over');
}
function pause() { if (mode === 'play') { show('pause'); SND.hold(true); } }
$('go').onclick = $('again').onclick = play; $('pause').onclick = pause; $('res').onclick = () => { SND.hold(false); last = performance.now(); show('play'); };
let muted = false; $('mute').onclick = () => { muted = !muted; SND.mute(muted); $('mute').textContent = 'Dźwięk: ' + (muted ? 'nie' : 'tak'); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('how').innerHTML = [['Lewy kciuk', 'góra pedałuje, dół hamuje'], ['Prawy kciuk', 'przesuwaj po ekranie, żeby skręcać'], ['Dzwonek', 'płoszy koty, sarny i lisy (psów nie)'], ['Serniczki i bidony', 'dodają sił, tunel za kolarzem też'], ['Zwężenia', 'zwolnij i traf, inaczej gleba'], ['Wóz z miotłą', 'jedzie za tobą, nie daj się zgarnąć']].map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('');
if (best) $('best').textContent = 'Twój rekord: ' + best + ' pkt'; else $('best').textContent = 'Klawiatura: strzałki albo WSAD, spacja to dzwonek. Uwaga: gra przeklina.';

/* ---------- Sterowanie ---------- */
const pads = new Map(), steer = new Map();
const zone = e => { const b = $('brk').getBoundingClientRect(); return e.clientY < b.top ? 'gas' : 'brk'; };
const pad = () => { const v = [...pads.values()]; inp.gas = v.includes('gas') || keys.gas; inp.brk = v.includes('brk') || keys.brk; $('gas').classList.toggle('on', !!inp.gas); $('brk').classList.toggle('on', !!inp.brk); };
const keys = {};
$('pads').addEventListener('pointerdown', e => { e.preventDefault(); $('pads').setPointerCapture(e.pointerId); pads.set(e.pointerId, zone(e)); pad(); });
$('pads').addEventListener('pointermove', e => { if (pads.has(e.pointerId)) { pads.set(e.pointerId, zone(e)); pad(); } });
$('bell').addEventListener('pointerdown', e => { e.preventDefault(); ring(); });
$('c').addEventListener('pointerdown', e => { steer.set(e.pointerId, e.clientX); $('c').setPointerCapture(e.pointerId); });
$('c').addEventListener('pointermove', e => { if (!steer.has(e.pointerId)) return; if (mode === 'play' && !G_.crash) inp.dx += (e.clientX - steer.get(e.pointerId)) * 11 / clamp(innerWidth, 340, 620); steer.set(e.pointerId, e.clientX); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(t, e => { pads.delete(e.pointerId); steer.delete(e.pointerId); pad(); }, true);
const KEY = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brk', KeyS: 'brk' };
for (const [t, on] of [['keydown', true], ['keyup', false]]) addEventListener(t, e => { const c = e.code; if (KEY[c]) { keys[KEY[c]] = on; pad(); } else if (c === 'ArrowLeft' || c === 'KeyA') inp.l = on; else if (c === 'ArrowRight' || c === 'KeyD') inp.r = on; else if (c === 'Space' && mode === 'play') { if (on && !e.repeat) ring(); } else if ((c === 'Escape' || c === 'KeyP') && on && !e.repeat) { mode === 'pause' ? $('res').click() : pause(); return; } else return; if (mode === 'play') e.preventDefault(); });
addEventListener('contextmenu', e => e.preventDefault());

function size() { R.setPixelRatio(min(devicePixelRatio || 1, 2)); R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', size);
let last = performance.now();
function frame(t) { requestAnimationFrame(frame); const dt = min(.1, (t - last) / 1000); last = t; if (dt <= 0) return; if (mode === 'play' || mode === 'menu') { const n = Math.ceil(dt / .02); for (let i = 0; i < n && (mode === 'play' || mode === 'menu'); i++) step(dt / n); draw(dt); } }
silhouettes(); size(); reset(true); show('menu'); requestAnimationFrame(frame);
window.__gra = { get g() { return G_; }, get ents() { return ents; }, get mode() { return mode; }, animal, hit, crash, step, draw, near, road, mafia, zonesOf }; // do testów
}
