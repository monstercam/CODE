// Modele 3D zbudowane z prostych brył. Wszystko dzieli jeden materiał z kolorami wierzchołków.
const bend = { value: new THREE.Vector2() }; // zakręt i wzniesienie: świat wygina się w shaderze
function bendable(m) {
  m.onBeforeCompile = s => {
    s.uniforms.bend = bend;
    s.vertexShader = 'uniform vec2 bend;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      float bd = max(0.0, -wp.z);
      wp.xy += bend * bd * bd;
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}
const MAT = bendable(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
const SHADOW = bendable(new THREE.MeshBasicMaterial({ color: 0x10202a, transparent: true, opacity: .28, depthWrite: false }));
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(.5, 14, 10), blob: new THREE.IcosahedronGeometry(.5, 1),
  cyl: new THREE.CylinderGeometry(.5, .5, 1, 9), cone: new THREE.ConeGeometry(.5, 1, 7), pyr: new THREE.ConeGeometry(.7071, 1, 4),
  cut: new THREE.CylinderGeometry(.5, .5, 1, 20, 1, false, 0, 5.2), taper: new THREE.CylinderGeometry(.38, .5, 1, 10), half: new THREE.SphereGeometry(.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
  ring: new THREE.TorusGeometry(.5, .035, 6, 26), roof: new THREE.CylinderGeometry(.577, .577, 1, 3)
};
// część: [bryła, kolor, [x,y,z], [sx,sy,sz], [rx,ry,rz], gładka?]
function geo(parts) {
  const P = [], N = [], C = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (const [g, col, p, s = [1, 1, 1], r = [0, 0, 0], smooth] of parts) {
    const b = G[g].index ? G[g].toNonIndexed() : G[g].clone();
    b.applyMatrix4(m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...s)));
    if (!smooth) b.computeVertexNormals();
    c.set(col);
    for (const v of b.attributes.position.array) P.push(v);
    for (const v of b.attributes.normal.array) N.push(v);
    for (let i = 0; i < b.attributes.position.count; i++) C.push(c.r, c.g, c.b);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return o;
}
const mesh = parts => new THREE.Mesh(Array.isArray(parts) ? geo(parts) : parts, MAT);
const shGeo = new THREE.CircleGeometry(.5, 16).rotateX(-Math.PI / 2);
function shadow(w, l) { const m = new THREE.Mesh(shGeo, SHADOW); m.scale.set(w, 1, l); m.position.y = .035; m.renderOrder = 1; return m; }

/* ---------- Kolarka (przód to -z) ---------- */
function makeRider(o = {}) {
  const c = { jersey: '#ff5a5f', trim: '#ffffff', shorts: '#23232b', skin: '#f3c3a0', hair: '#ffd968', helmet: '#ffffff', stripe: '#ff5a5f', frame: '#16b5b0', bob: true, ...o };
  const root = new THREE.Group(), lean = new THREE.Group(), body = new THREE.Group();
  root.add(shadow(.7, 1.9), lean); lean.add(body);
  const bar = (a, b, w, col, g = 'cyl', smooth = true) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const M = A.addScaledVector(d, .5); return [g, col, [M.x, M.y, M.z], [w, d.length(), w], [e.x, e.y, e.z], smooth];
  };
  lean.add(mesh([
    bar([0, .3, .06], [0, .82, .2], .05, c.frame), bar([0, .3, .06], [0, .74, -.36], .062, c.frame), bar([0, .8, .19], [0, .84, -.33], .05, c.frame),
    bar([.04, .3, .06], [.05, .34, .52], .026, c.frame), bar([-.04, .3, .06], [-.05, .34, .52], .026, c.frame),
    bar([.03, .8, .19], [.05, .34, .52], .024, c.frame), bar([-.03, .8, .19], [-.05, .34, .52], .024, c.frame),
    bar([0, .9, -.32], [.045, .34, -.52], .035, c.frame), bar([0, .9, -.32], [-.045, .34, -.52], .035, c.frame),
    bar([0, .82, .2], [0, .95, .235], .035, '#222'), ['box', '#1c1c22', [0, .965, .21], [.13, .045, .28]],
    bar([-.21, .95, -.42], [.21, .95, -.42], .035, '#222'), bar([0, .88, -.33], [0, .95, -.42], .04, '#222'),
    ...[-1, 1].flatMap(k => [bar([k * .21, .95, -.42], [k * .21, .93, -.54], .036, '#f6f6f6'), bar([k * .21, .93, -.54], [k * .21, .8, -.52], .036, '#f6f6f6'), bar([k * .21, .8, -.52], [k * .21, .79, -.4], .036, '#f6f6f6')]),
    ['ball', '#e02025', [0, .8, .29], [.05, .06, .04]], ['cyl', '#ffffff', [0, .5, -.12], [.075, .2, .075], [-.75, 0, 0], true]
  ]));
  const wheelG = geo([['ring', '#1d1d20', [0, 0, 0], [.68, .68, .8], [0, Math.PI / 2, 0], true], ['ring', c.stripe, [0, 0, 0], [.6, .6, .5], [0, Math.PI / 2, 0], true],
    ...[0, 1, 2, 3, 4].map(i => ['box', '#c9ced2', [0, 0, 0], [.008, .6, .012], [i * Math.PI / 5, 0, 0]]), ['cyl', '#999', [0, 0, 0], [.06, .1, .06], [0, 0, Math.PI / 2]]]);
  const wheels = [.52, -.52].map(z => { const w = mesh(wheelG); w.position.set(0, .34, z); lean.add(w); return w; });
  // tułów, ręce, głowa
  body.add(mesh([
    ['ball', c.shorts, [0, 1.0, .2], [.33, .25, .32], [0, 0, 0], true],
    bar([0, 1.0, .16], [0, 1.4, -.14], .31, c.jersey, 'taper'), ['ball', c.jersey, [0, 1.38, -.13], [.38, .22, .26], [.6, 0, 0], true],
    ['box', c.trim, [0, 1.13, .19], [.24, .1, .02], [-.65, 0, 0]], ['box', c.trim, [0, 1.3, .068], [.27, .035, .02], [-.65, 0, 0]],
    bar([0, 1.42, -.17], [0, 1.54, -.22], .11, c.skin),
    ...[-1, 1].flatMap(k => [bar([k * .17, 1.38, -.14], [k * .235, 1.2, -.24], .105, c.jersey), bar([k * .235, 1.2, -.24], [k * .21, .99, -.47], .072, c.skin), ['ball', '#23232b', [k * .21, .98, -.49], [.08, .08, .11], [0, 0, 0], true]])
  ]));
  const head = new THREE.Group(); head.position.set(0, 1.6, -.24); body.add(head);
  head.add(mesh([
    ['ball', c.skin, [0, .03, -.03], [.235, .28, .25], [0, 0, 0], true], ['ball', c.skin, [0, .01, -.16], [.04, .05, .05], [0, 0, 0], true],
    ['box', '#22242c', [0, .055, -.145], [.2, .055, .03]], ['box', '#c2424b', [0, -.055, -.145], [.07, .015, .02]],
    ['half', c.helmet, [0, .07, .0], [.31, .3, .37], [.12, 0, 0], true],
    ...[-.075, 0, .075].map(x => ['box', c.stripe, [x, .195 - Math.abs(x) * .35, .02], [.03, .035, .26], [.12, 0, 0]])
  ]));
  const hair = new THREE.Group(); head.add(hair); hair.position.y = .06;
  if (c.bob) hair.add(mesh([
    ['ball', c.hair, [0, -.05, .06], [.32, .3, .27], [0, 0, 0], true], ['ball', c.hair, [0, -.15, .075], [.345, .2, .25], [0, 0, 0], true],
    ...[-1, 1].flatMap(k => [['ball', c.hair, [k * .13, -.1, -.01], [.1, .3, .2], [0, 0, k * .12], true], ['ball', '#f1bf45', [k * .075, -.17, .17], [.09, .17, .06], [.25, 0, k * .2], true]]),
    ['ball', '#ffe795', [0, -.09, .19], [.1, .24, .04], [.15, 0, 0], true]
  ]));
  else hair.visible = false;
  // nogi z prostą kinematyką odwrotną
  const legs = [-1, 1].map(k => {
    const th = mesh([['taper', c.skin, [0, .5, 0], [.135, 1, .135], [Math.PI, 0, 0], true], ['cyl', c.shorts, [0, .33, 0], [.168, .68, .168], [0, 0, 0], true]]);
    const sh = mesh([['taper', c.skin, [0, .5, 0], [.115, 1, .115], [0, 0, 0], true], ['cyl', '#ffffff', [0, .82, 0], [.1, .3, .1], [0, 0, 0], true]]);
    const ft = mesh([['ball', '#ffffff', [0, -.02, -.05], [.09, .09, .25], [0, 0, 0], true], ['box', '#333', [k * .02, -.07, -.05], [.1, .02, .09]]]);
    lean.add(th, sh, ft); return { k, th, sh, ft };
  });
  const crank = mesh([['cyl', '#444', [0, 0, 0], [.2, .015, .2], [0, 0, Math.PI / 2]], ['box', '#222', [.07, .08, 0], [.02, .17, .03]], ['box', '#222', [-.07, -.08, 0], [.02, .17, .03]]]);
  crank.position.set(0, .3, .06); lean.add(crank);
  const UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3();
  const place = (m, a, b) => { m.position.copy(a); v1.subVectors(b, a); m.scale.set(1, v1.length(), 1); m.quaternion.setFromUnitVectors(UP, v1.normalize()); };
  let ang = 0, t = 0;
  root.lean = lean; root.bodyG = body; root.headG = head;
  root.tick = (dt, v, pedal, side = 0) => {
    t += dt; if (pedal) ang += dt * Math.min(11, 3 + v * .55);
    for (const w of wheels) w.rotation.x -= v * dt / .34;
    crank.rotation.x = -ang;
    for (const l of legs) {
      const a = ang + (l.k > 0 ? 0 : Math.PI);
      hip.set(l.k * .095, 1.0, .18); foot.set(l.k * .115, .37 + .165 * Math.cos(a), .1 - .165 * Math.sin(a));
      v2.subVectors(foot, hip); const d = Math.min(.875, v2.length()), A = .44, B = .45, x = (A * A - B * B + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A * A - x * x));
      v2.normalize(); knee.copy(hip).addScaledVector(v2, x); knee.y += -v2.z * h; knee.z += v2.y * h; // kolano w przód
      place(l.th, hip, knee); place(l.sh, knee, foot); l.ft.position.copy(foot); l.ft.rotation.x = -.15 + .2 * Math.sin(a);
    }
    body.position.x = pedal ? Math.sin(ang) * .014 : 0; body.rotation.z = pedal ? Math.sin(ang) * .025 : 0;
    hair.rotation.x = -.05 - Math.min(.35, v * .022) + Math.sin(t * 13) * .02 * Math.min(1, v / 6); hair.rotation.z = side * .25 + Math.sin(t * 9) * .02 * Math.min(1, v / 6);
  };
  root.tick(0, 0, true);
  return root;
}

/* ---------- Zwierzęta (przód to +z) ---------- */
const E = '#141414';
const ANIMAL = {
  kot: { cols: ['#f0923b', '#3b3b44', '#a9adb5', '#f4ead9'], leg: .2, r: .5, scale: 1.25,
    body: c => [['ball', c, [0, .3, 0], [.22, .23, .5], [0, 0, 0], true], ['ball', c, [0, .44, .29], [.25, .23, .22], [0, 0, 0], true], ['cone', c, [-.075, .575, .29], [.1, .13, .06]], ['cone', c, [.075, .575, .29], [.1, .13, .06]],
      ['ball', '#ffffff', [0, .4, .385], [.11, .08, .06], [0, 0, 0], true], ['ball', '#c8e04a', [-.06, .465, .385], [.05, .05, .03]], ['ball', '#c8e04a', [.06, .465, .385], [.05, .05, .03]], ['ball', '#ef8f8f', [0, .425, .415], [.03, .02, .02]],
      ['cyl', c, [0, .47, -.27], [.055, .34, .055], [-.25, 0, 0], true], ['ball', c, [0, .65, -.3], [.07, .1, .07], [0, 0, 0], true]] },
  pies: { cols: ['#8a5a34', '#d8b27a', '#4a4038'], leg: .3, r: .6, scale: 1.3,
    body: c => [['ball', c, [0, .42, 0], [.28, .3, .66], [0, 0, 0], true], ['ball', '#fff3df', [0, .4, .22], [.24, .26, .22], [0, 0, 0], true], ['ball', c, [0, .64, .37], [.27, .26, .27], [0, 0, 0], true], ['ball', '#fff3df', [0, .59, .52], [.13, .12, .2], [0, 0, 0], true], ['ball', E, [0, .62, .62], [.06, .05, .04]],
      ['ball', '#33241a', [-.14, .62, .35], [.07, .22, .13], [0, 0, -.2], true], ['ball', '#33241a', [.14, .62, .35], [.07, .22, .13], [0, 0, .2], true], ['ball', E, [-.07, .69, .48], [.04, .05, .03]], ['ball', E, [.07, .69, .48], [.04, .05, .03]], ['ball', '#ef6f7f', [0, .52, .56], [.06, .1, .03]],
      ['cyl', '#d9252a', [0, .52, .3], [.23, .05, .23], [.7, 0, 0]], ['cyl', c, [0, .62, -.36], [.06, .3, .06], [-.6, 0, 0], true]] },
  sarna: { cols: ['#b06a36', '#9c5f35'], leg: .75, r: .75, scale: 1.05,
    body: c => [['ball', c, [0, .95, 0], [.36, .4, .95], [0, 0, 0], true], ['ball', '#fff', [0, .97, -.42], [.24, .26, .14], [0, 0, 0], true], ['cyl', c, [0, 1.25, .47], [.15, .55, .17], [.45, 0, 0], true], ['ball', c, [0, 1.52, .62], [.2, .2, .32], [.25, 0, 0], true], ['ball', E, [0, 1.47, .78], [.08, .07, .06]],
      ['ball', c, [-.15, 1.62, .53], [.2, .09, .06], [0, 0, -.5], true], ['ball', c, [.15, 1.62, .53], [.2, .09, .06], [0, 0, .5], true], ['ball', E, [-.09, 1.55, .67], [.04, .05, .04]], ['ball', E, [.09, 1.55, .67], [.04, .05, .04]],
      ...[-1, 1].flatMap(k => [['cyl', '#e9dcc0', [k * .07, 1.74, .54], [.025, .28, .025], [-.1, 0, -k * .2]], ['cyl', '#e9dcc0', [k * .09, 1.79, .59], [.02, .14, .02], [.8, 0, 0]]])] },
  lis: { cols: ['#ea6a1f'], leg: .26, r: .55, scale: 1.3,
    body: c => [['ball', c, [0, .36, 0], [.22, .24, .58], [0, 0, 0], true], ['ball', c, [0, .5, .34], [.25, .21, .24], [0, 0, 0], true], ['cone', '#fff', [0, .465, .47], [.13, .22, .1], [Math.PI / 2, 0, 0], true], ['ball', E, [0, .47, .58], [.045, .04, .04]], ['cone', c, [-.085, .63, .32], [.1, .16, .05]], ['cone', c, [.085, .63, .32], [.1, .16, .05]],
      ['ball', E, [-.065, .53, .435], [.035, .04, .03]], ['ball', E, [.065, .53, .435], [.035, .04, .03]], ['ball', c, [0, .4, -.45], [.17, .17, .5], [.15, 0, 0], true], ['ball', '#fff', [0, .435, -.66], [.12, .12, .18], [.15, 0, 0], true]] }
};
for (const a of Object.values(ANIMAL)) {
  a.geos = a.cols.map(c => {
    const w = a.leg > .5 ? .06 : .07, dark = a === ANIMAL.lis || a === ANIMAL.sarna ? '#3a2a20' : c, z = a.leg > .5 ? .3 : .16;
    const pair = geo([-1, 1].flatMap(k => [['cyl', c, [k * .075, -a.leg * .4, 0], [w * 1.2, a.leg * .8, w * 1.2], [0, 0, 0], true], ['ball', dark, [k * .075, -a.leg * .92, .02], [w * 1.3, a.leg * .28, w * 1.6], [0, 0, 0], true]]));
    return { b: geo(a.body(c)), pair, z };
  });
}
function makeAnimal(type) {
  const a = ANIMAL[type], g = a.geos[Math.random() * a.geos.length | 0], root = new THREE.Group(), hop = new THREE.Group();
  const f = mesh(g.pair), b = mesh(g.pair); f.position.set(0, a.leg, g.z); b.position.set(0, a.leg, -g.z);
  hop.add(mesh(g.b), f, b); root.add(hop, shadow(.45 + a.leg * .3, .8 + a.leg * .6)); root.scale.setScalar(a.scale);
  let t = Math.random() * 9;
  root.tick = (dt, v) => {
    if (v > .3) { t += dt * (a.leg > .5 ? 12 : 17); f.rotation.x = Math.sin(t) * .8; b.rotation.x = -Math.sin(t + .5) * .8; hop.position.y = Math.abs(Math.sin(t * .5)) * (a.leg > .5 ? .35 : .1); hop.rotation.x = Math.sin(t) * .1; }
    else { t += dt; f.rotation.x = b.rotation.x = 0; hop.position.y = 0; hop.rotation.x = 0; hop.rotation.y = Math.sin(t * 2) * .06; }
  };
  return root;
}

/* ---------- Otoczenie i przedmioty ---------- */
const house = (w, r, d) => [['box', w, [0, 1.5, 0], [5, 3, 6]], ['roof', r, [0, 3.72, 0], [5.6, 6.7, 2.9], [-Math.PI / 2, 0, 0]], ['box', '#a34a3a', [1.2, 4.9, 1.4], [.6, 1.6, .6]],
  ...[-1.6, 1.5].flatMap(z => [-1, 1].flatMap(k => [['box', '#fff', [k * 2.5, 1.65, z], [.08, 1.35, 1.25]], ['box', '#5a87a6', [k * 2.53, 1.65, z], [.08, 1.1, 1]]])),
  ...[-1, 1].flatMap(k => [['box', d, [k * 2.52, 1.05, 0], [.08, 2.1, .95]]]), ['box', '#fff', [-1.2, 1.65, 3], [1.3, 1.3, .08]], ['box', '#5a87a6', [-1.2, 1.65, 3.03], [1.05, 1.05, .08]], ['box', '#fff', [1.2, 1.65, 3], [1.3, 1.3, .08]], ['box', '#5a87a6', [1.2, 1.65, 3.03], [1.05, 1.05, .08]], ['box', '#8b8378', [0, .15, 0], [5.15, .3, 6.15]]];
const pine = (a, b) => [['cyl', '#6d4a30', [0, .9, 0], [.4, 1.8, .4]], ['cone', a, [0, 2.6, 0], [3.4, 3, 3.4]], ['cone', b, [0, 4.2, 0], [2.6, 2.7, 2.6], [0, .5, 0]], ['cone', a, [0, 5.7, 0], [1.7, 2.3, 1.7], [0, 1, 0]]];
const PROP = {};
for (const [k, p] of Object.entries({
  dom1: house('#fff1cf', '#c8452e', '#3d7a4e'), dom2: house('#f6c667', '#7a3b2c', '#5b3a23'), dom3: house('#e9f0ef', '#35506b', '#b5352f'), dom4: house('#f3a58c', '#8c2f2a', '#2f5d7d'),
  sosna1: pine('#1f6b45', '#2a8053'), sosna2: pine('#2b7a3f', '#3b9350'),
  brzoza: [['cyl', '#f4f2ea', [0, 1.7, 0], [.24, 3.4, .24]], ['cyl', '#333', [0, 1.1, 0], [.25, .1, .25]], ['cyl', '#333', [0, 2, 0], [.25, .07, .25]], ['blob', '#8cc34a', [0, 4.2, 0], [2.2, 3, 2.2]], ['blob', '#a5d459', [.5, 3.5, .3], [1.5, 1.8, 1.5]]],
  drzewo: [['cyl', '#76502f', [0, 1, 0], [.45, 2, .45]], ['blob', '#4f9d3d', [0, 3.3, 0], [3.4, 3, 3.4]], ['blob', '#66b54b', [.9, 3.9, .4], [2.1, 1.9, 2.1]], ['blob', '#438a36', [-.9, 2.9, -.4], [2.1, 1.8, 2.1]]],
  jablon: [['cyl', '#76502f', [0, .8, 0], [.3, 1.6, .3]], ['blob', '#6fbf4b', [0, 2.3, 0], [2.6, 2.1, 2.6]], ...[[1, 2.1, .5], [.3, 2.4, 1.2], [-.9, 2, .8], [-.5, 2.9, .8], [.8, 2.9, -.5], [-1.1, 2.4, -.4]].map(p => ['ball', '#e0352b', p, [.28, .28, .28]])],
  krzak: [['blob', '#3f8f45', [0, .4, 0], [1.6, 1.2, 1.4]], ['blob', '#5aa84f', [.6, .35, .2], [1, .9, 1]]],
  slonecznik: [-.6, .1, .75].flatMap((x, i) => [['cyl', '#4c8a35', [x, .8, i * .3], [.07, 1.6, .07]], ['cyl', '#ffc61a', [x, 1.65, i * .3 + .03], [.6, .07, .6], [1.25, 0, 0]], ['cyl', '#5b371c', [x, 1.66, i * .3 + .07], [.28, .08, .28], [1.25, 0, 0]]]),
  plot: [...[-2, -1, 0, 1, 2].map(z => ['box', '#fdfaf0', [0, .5, z], [.09, 1, .28]]), ['box', '#e8e2d0', [0, .35, 0], [.06, .1, 5]], ['box', '#e8e2d0', [0, .75, 0], [.06, .1, 5]]],
  bela: [['cyl', '#e6bd55', [0, .75, 0], [1.5, 1.3, 1.5], [0, 0, Math.PI / 2]], ['cyl', '#c99a38', [0, .75, 0], [.9, 1.33, .9], [0, 0, Math.PI / 2]]],
  krowa: [['box', '#fbfbf8', [0, 1.05, 0], [.75, .75, 1.6]], ['box', '#26262a', [.03, 1.2, .3], [.75, .5, .5]], ['box', '#26262a', [-.03, 1.15, -.5], [.75, .55, .35]], ['box', '#fbfbf8', [0, 1.35, 1.05], [.42, .45, .6]], ['box', '#f0a7a7', [0, 1.22, 1.36], [.4, .24, .12]], ['box', '#26262a', [-.32, 1.5, .9], [.25, .1, .12]], ['box', '#26262a', [.32, 1.5, .9], [.25, .1, .12]], ...[[-.27, .55], [.27, .55], [-.27, -.6], [.27, -.6]].map(([x, z]) => ['box', '#fbfbf8', [x, .35, z], [.17, .7, .17]])],
  kamien: [['blob', '#9aa3a6', [0, .5, 0], [1.9, 1.4, 1.6]], ['blob', '#b5bdbf', [.8, .3, .4], [1, .8, 1]]],
  latarnia: [['cyl', '#4b5560', [0, 2.2, 0], [.12, 4.4, .12]], ['box', '#4b5560', [-.5, 4.4, 0], [1.1, .1, .1]], ['ball', '#fff2b0', [-1, 4.3, 0], [.36, .24, .36]]],
  bocian: [['cyl', '#6b5a48', [0, 3, 0], [.2, 6, .2]], ['cyl', '#8a6b43', [0, 6.1, 0], [1.6, .45, 1.6]], ['ball', '#fff', [0, 6.95, 0], [.45, .45, .8], [0, 0, 0], true], ['ball', '#222', [0, 6.95, -.35], [.35, .3, .5]], ['cyl', '#fff', [0, 7.3, .35], [.12, .6, .12], [.2, 0, 0]], ['ball', '#fff', [0, 7.6, .42], [.23, .2, .25]], ['cone', '#e5432d', [0, 7.55, .75], [.09, .55, .09], [Math.PI / 2, 0, 0]], ['cyl', '#e5432d', [0, 6.55, 0], [.05, .6, .05]]],
  kapliczka: [['box', '#fff', [0, .9, 0], [1, 1.8, 1]], ['box', '#4f86c6', [-.51, 1.15, 0], [.04, .8, .55]], ['box', '#4f86c6', [.51, 1.15, 0], [.04, .8, .55]], ['pyr', '#c8452e', [0, 2.15, 0], [1, .75, 1], [0, Math.PI / 4, 0]], ['box', '#444', [0, 2.8, 0], [.06, .6, .06]], ['box', '#444', [0, 2.88, 0], [.3, .06, .06]]],
  kosciol: [['box', '#fff4dc', [0, 3, -4], [6, 6, 10]], ['roof', '#b23b2b', [0, 7.1, -4], [6.6, 10.4, 4.2], [-Math.PI / 2, 0, 0]], ['box', '#fff9ea', [0, 5, 2], [3.4, 10, 3.4]], ['pyr', '#3f7f6b', [0, 12.2, 2], [3.7, 4.6, 3.7], [0, Math.PI / 4, 0]], ['cyl', '#fff', [0, 8.3, 3.72], [1.5, .06, 1.5], [Math.PI / 2, 0, 0]], ['box', '#222', [0, 8.55, 3.78], [.1, .6, .04]], ['box', '#7a4a2a', [0, 1.3, 3.72], [1.4, 2.6, .1]]],
  kiosk: [['box', '#e8f1f4', [0, 1.3, 0], [2, 2.6, 2.6]], ['box', '#d9252a', [0, 2.75, 0], [2.5, .35, 3]], ['box', '#7fb3cc', [-1.01, 1.55, 0], [.05, 1.1, 2]], ['box', '#7fb3cc', [1.01, 1.55, 0], [.05, 1.1, 2]]],
  sernik: [['cut', '#f3cf83', [0, 0, 0], [.62, .26, .62], [0, 0, 0], true], ['cut', '#b8702c', [0, .12, 0], [.63, .06, .63], [0, 0, 0], true], ['cut', '#4a2110', [0, .145, 0], [.57, .04, .57], [0, 0, 0], true], ['ball', '#7a3f19', [.08, .167, -.1], [.24, .02, .17], [0, 0, 0], true],
    ...[0, 5.2].map(a => ['box', '#fff3cf', [Math.sin(a) * .152, -.01, Math.cos(a) * .152], [.02, .23, .3], [0, a, 0]]),
    ...Array.from({ length: 10 }, (_, i) => { const a = .25 + i / 9 * 4.7; return ['box', i % 2 ? '#f4e6c6' : '#dcc493', [Math.sin(a) * .335, -.07, Math.cos(a) * .335], [.24, i % 2 ? .15 : .19, .014], [.3, a, i % 2 ? .1 : -.1]]; })],
  bidon: [['cyl', '#2fa8f0', [0, 0, 0], [.32, .56, .32], [0, 0, 0], true], ['cyl', '#fff', [0, .02, 0], [.335, .16, .335], [0, 0, 0], true], ['taper', '#fff', [0, .34, 0], [.28, .14, .28], [0, 0, 0], true], ['cyl', '#ffd21f', [0, .46, 0], [.1, .14, .1]]],
  kask: [['half', '#fff', [0, -.1, 0], [.62, .62, .78], [0, 0, 0], true], ...[-.15, 0, .15].map(x => ['box', '#ff5a5f', [x, .18 - Math.abs(x) * .4, 0], [.06, .06, .5]])],
  dziura: [['cyl', '#26292d', [0, .02, 0], [1.1, .02, .8]], ['cyl', '#17191c', [.08, .03, .04], [.8, .02, .55]]],
  rampa: [['box', '#c98b4a', [0, .27, 0], [1.7, .08, 2.1], [.27, 0, 0]], ['box', '#ffd21f', [0, .335, .1], [.3, .02, 1.8], [.27, 0, 0]], ['box', '#8a5a2c', [-.78, .22, -.7], [.1, .5, .12]], ['box', '#8a5a2c', [.78, .22, -.7], [.1, .5, .12]]],
  slupek: [['cone', '#ff6a1f', [0, .4, 0], [.42, .8, .42]], ['cyl', '#fff', [0, .38, 0], [.27, .14, .27]], ['box', '#ff6a1f', [0, .04, 0], [.5, .08, .5]]],
  bariera: [['box', '#fff', [0, .75, 0], [.08, .3, 2.5]], ...[-.9, 0, .9].map(z => ['box', '#d9252a', [0, .75, z], [.1, .31, .42]]), ['box', '#555', [0, .35, -1], [.3, .7, .08]], ['box', '#555', [0, .35, 1], [.3, .7, .08]]],
  porecz: [['box', '#a86f3d', [0, .95, 0], [.12, .14, 2.5]], ['box', '#a86f3d', [0, .5, 0], [.08, .1, 2.5]], ['box', '#7d4f29', [0, .5, 1.15], [.16, 1.1, .16]]],
  traktor: [['box', '#d9252a', [0, 1.15, .9], [.95, .8, 1.7]], ['box', '#d9252a', [0, .95, -.5], [1.2, .7, 1.2]], ['box', '#a9d6ea', [0, 1.9, -.5], [1.15, 1.1, 1.15]], ['box', '#d9252a', [0, 2.5, -.5], [1.35, .12, 1.35]], ['cyl', '#333', [.3, 1.9, 1.2], [.1, .9, .1]], ...[-1, 1].flatMap(k => [['cyl', '#202225', [k * .8, .75, -.6], [1.5, .4, 1.5], [0, 0, Math.PI / 2]], ['cyl', '#ffd21f', [k * .8, .75, -.6], [.7, .43, .7], [0, 0, Math.PI / 2]], ['cyl', '#202225', [k * .6, .45, 1.3], [.9, .28, .9], [0, 0, Math.PI / 2]], ['ball', '#fff3b0', [k * .3, 1.25, 1.76], [.22, .22, .08]]])],
  gora: [['pyr', '#7f9db0', [0, 14, 0], [52, 28, 52]], ['pyr', '#f4f8fa', [0, 24, 0], [15.1, 8.1, 15.1]], ['pyr', '#6d8ca0', [26, 9, 6], [36, 18, 36], [0, .4, 0]]]
})) PROP[k] = geo(p);
