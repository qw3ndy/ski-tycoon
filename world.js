// Rendu 3D : relief, ciel, météo, remontées, pistes, skieurs, caméra. Dépend de three.min.js et sim.js.
const T3 = THREE, C = c => new T3.Color(c), V = (x, y, z) => new T3.Vector3(x, y, z);

// fusionne des géométries colorées : [geom, couleur, x, y, z, rotY]
function merged(list) {
  const P = [], N = [], K = [];
  for (const [g0, col, x = 0, y = 0, z = 0, ry = 0] of list) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.rotateY(ry); g.translate(x, y, z); if (!g.attributes.normal) g.computeVertexNormals(); const c = C(col), n = g.attributes.position.count;
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < n; i++) K.push(c.r, c.g, c.b);
  }
  const o = new T3.BufferGeometry(); o.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); o.setAttribute('color', new T3.Float32BufferAttribute(K, 3)); return o;
}
const box = (w, h, d) => new T3.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new T3.CylinderGeometry(a, b, h, n), cone = (r, h, n = 7) => new T3.ConeGeometry(r, h, n);
function roof(w, h, d) { const s = new T3.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0); const g = new T3.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }

const makeRnd = s => () => ((s = Math.imul(s | 1, 48271) % 2147483647) & 0x7fffffff) / 2147483647;

const metres = v => Math.round(v).toLocaleString('fr-FR') + ' m';
class World {
  constructor(canvas) {
    this.small = Math.min(innerWidth, innerHeight) < 620;
    const r = this.r = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio || 1, this.small ? 1.75 : 2)); r.shadowMap.enabled = true; r.shadowMap.type = T3.PCFSoftShadowMap;
    this.scene = new T3.Scene(); this.scene.fog = new T3.Fog('#cfe2f2', 260, 900); this.cam = new T3.PerspectiveCamera(42, 1, .5, 2600);
    this.sun = new T3.DirectionalLight('#fff', 3); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(this.small ? 1024 : 2048, this.small ? 1024 : 2048); sh.camera.near = 10; sh.camera.far = 700; sh.bias = -.0006; sh.normalBias = .35; this.scene.add(this.sun, this.sun.target);
    this.hemi = new T3.HemisphereLight('#cfe3ff', '#b9b3a8', 1.3); this.scene.add(this.hemi);
    this.mat = new T3.MeshLambertMaterial({ vertexColors: true }); this.glow = new T3.MeshBasicMaterial({ color: '#ffd68a' });
    this.sky = new T3.Mesh(new T3.SphereGeometry(2000, 32, 20), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: C('#2f7fd0') }, b: { value: C('#cfe2f2') }, s: { value: V(0, 1, 0) }, g: { value: C('#fff') } },
      vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 v;uniform vec3 a,b,s,g;void main(){float h=max(v.y,0.);vec3 c=mix(b,a,pow(smoothstep(0.,.55,h),.7));float d=max(dot(normalize(v),normalize(s)),0.);c+=g*(pow(d,400.)*1.2+pow(d,14.)*.22);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.uni = { uTopo: { value: 0 }, uBase: { value: 0 } }; this.farMat = new T3.MeshLambertMaterial({ vertexColors: true });
    this.stat = new T3.Group(); this.net = new T3.Group(); this.ghost = new T3.Group(); this.tags = new T3.Group(); this.scene.add(this.stat, this.net, this.ghost, this.tags);
    this.view = { x: 0, z: 30, y: 10, dist: 190, yaw: 0, pitch: .5 }; this.goal = { ...this.view }; this.tagsOn = true; this.movers = []; this.initSkiers(); this.initSnow(); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 56 : 42; this.cam.updateProjectionMatrix(); }
  // matériau d'une parcelle : neige + calque des pistes + carte des pentes
  groundMat(map, c) {
    const mat = new T3.MeshLambertMaterial({ vertexColors: true }), U = { uMap: { value: map }, uC: { value: new T3.Vector2(c.x, c.z) }, ...this.uni }; mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vG=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vG;uniform sampler2D uMap;uniform vec2 uC;uniform float uTopo,uBase;').replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q=(vP.xz-uC)/${2 * HALF}.+.5; vec4 t=texture2D(uMap,q);
        if(uTopo>0.){vec3 n=normalize(vG);float g=length(n.xz)/max(n.y,.05);vec3 k=g<.22?vec3(.25,.75,.45):g<.34?vec3(.3,.58,.95):g<.5?vec3(.95,.38,.32):vec3(.24,.22,.32);
        diffuseColor.rgb=mix(diffuseColor.rgb,k,uTopo*.42);float h=(vP.y-uBase)/4.;float w=fwidth(h);float l=1.-smoothstep(0.,1.4,abs(fract(h-.5)-.5)/max(w,.0001));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.16,.3),l*uTopo*.35);}
        diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb,t.a);`);
    }; return mat;
  }
  clear(g) { g.traverse(o => { if (o !== g && o.geometry && !o.keep) o.geometry.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); g.clear(); }

  // ---------- relief ----------
  setTerrain(T) {
    this.T = T; this.uni.uBase.value = T.vh; this.clear(this.stat); this.clear(this.net); this.clear(this.tags); this.clear(this.ghost); this.movers = []; this.cannonPts = [];
    for (const l of Object.values(this.lands || {})) { l.map.dispose(); l.mesh.material.dispose(); } this.lands = {}; this.forests = []; this.far = null; this.syncTiles();
    this.plantTrees(); this.buildVillage(); this.snowKey = '';
    this.goal = { x: 0, z: 26, y: T.h(0, 26), dist: innerWidth < innerHeight ? 270 : 215, yaw: -.25, pitch: .27 }; this.view = { ...this.goal };
  }
  // crée les parcelles achetées qui manquent et refait l'arrière-plan autour
  syncTiles() {
    const T = this.T, miss = Object.keys(T.tiles).filter(k => !this.lands[k]); if (!miss.length) return;
    const mk = (p, ix) => { const g = new T3.BufferGeometry(), v = new Float32Array(p.length / 3), w = new Float32Array(p.length / 3); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setIndex(new T3.BufferAttribute(ix, 1)); g.computeVertexNormals(); g.setAttribute('color', new T3.BufferAttribute(new Float32Array(p.length), 3)); for (let i = 0; i < v.length; i++) { v[i] = T.noise(p[i * 3] * .11, p[i * 3 + 2] * .11); w[i] = T.noise(p[i * 3] * .035 + 5, p[i * 3 + 2] * .035); } g.userData = { v, w }; return g; };
    const n = GN + 1, step = 2 * HALF / GN;
    for (const key of miss) {
      const c = zoneXZ(key), G = T.tiles[key], pos = new Float32Array(n * n * 3), idx = new Uint32Array(GN * GN * 6);
      for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { pos[k * 3] = c.x - HALF + i * step; pos[k * 3 + 1] = G[k]; pos[k * 3 + 2] = c.z - HALF + j * step; }
      for (let j = 0, q = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = j * n + i; idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], q); q += 6; }
      const geo = mk(pos, idx); this.edges(geo);
      const tex = document.createElement('canvas'); tex.width = tex.height = this.small && key !== '0,0' ? 1024 : 2048; const map = new T3.CanvasTexture(tex); map.flipY = false; map.colorSpace = T3.SRGBColorSpace; map.anisotropy = 8;
      const mesh = new T3.Mesh(geo, this.groundMat(map, c)); mesh.receiveShadow = mesh.castShadow = true; this.stat.add(mesh); this.lands[key] = { mesh, map, tex, c }; if (key !== '0,0') this.plantTile(c);
    }
    if (this.far) { this.stat.remove(this.far); this.far.geometry.dispose(); }
    const S = 13 * 65, s = 13, bn = 2 * S / s + 1, bp = new Float32Array(bn * bn * 3), inn = new Uint8Array(bn * bn), bi = [];
    for (let j = 0, k = 0; j < bn; j++) for (let i = 0; i < bn; i++, k++) { const x = -S + i * s, z = -S + j * s; inn[k] = T.inside(x, z, 1) ? 1 : 0; bp[k * 3] = x; bp[k * 3 + 1] = T.f(x, z) - (inn[k] ? 6 : .25); bp[k * 3 + 2] = z; }
    for (let j = 0; j < bn - 1; j++) for (let i = 0; i < bn - 1; i++) { const a = j * bn + i; if (T.inside(bp[a * 3] + s / 2, bp[a * 3 + 2] + s / 2) && inn[a] + inn[a + 1] + inn[a + bn] + inn[a + bn + 1] > 1) continue; bi.push(a, a + bn, a + 1, a + 1, a + bn, a + bn + 1); }
    this.far = new T3.Mesh(mk(bp, new Uint32Array(bi)), this.farMat); this.stat.add(this.far); this.snowKey = '';
    this.box = Object.values(this.lands).reduce((b, l) => [Math.min(b[0], l.c.x - HALF), Math.max(b[1], l.c.x + HALF), Math.min(b[2], l.c.z - HALF), HALF], [0, 0, 0, HALF]);
  }
  // normales des bords, continues entre parcelles
  edges(geo) { const T = this.T, pos = geo.attributes.position.array, N = geo.attributes.normal, n = GN + 1, d = .9; for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) { const x = pos[k * 3], z = pos[k * 3 + 2], v = V(T.h(x - d, z) - T.h(x + d, z), 2 * d, T.h(x, z - d) - T.h(x, z + d)).normalize(); N.setXYZ(k, v.x, v.y, v.z); } }
  // après terrassement : remet le sol, les arbres et les rochers à la bonne hauteur
  reland() {
    const T = this.T; for (const key in this.lands) { const g = this.lands[key].mesh.geometry, p = g.attributes.position, G = T.tiles[key]; let ch = false; for (let k = 0; k < G.length; k++) if (p.array[k * 3 + 1] !== G[k]) { p.array[k * 3 + 1] = G[k]; ch = true; } if (ch) { p.needsUpdate = true; g.computeVertexNormals(); this.edges(g); g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); } }
    for (const { L } of this.forests) for (const t of L) if (T.inside(t.x, t.z)) t.y = T.h(t.x, t.z); this.placeRocks(); this.snowKey = '';
  }
  placeRocks() { const { rm, rk } = this.rocks, o = new T3.Object3D(); rk.forEach(([x, z, s, r], i) => { o.position.set(x, this.T.h(x, z), z); o.scale.set(s, s * .8, s * 1.2); o.rotation.y = r; o.updateMatrix(); rm.setMatrixAt(i, o.matrix); }); rm.instanceMatrix.needsUpdate = true; }
  paintSnow(depth) {
    const key = depth.map(d => Math.round(d / 1.5)).join(); if (key === this.snowKey) return; this.snowKey = key; const T = this.T;
    const A = C('#fbfdff'), A2 = C('#e6eefa'), G1 = C('#8c9a55'), G2 = C('#a08f5c'), R1 = C('#6f6a70'), R2 = C('#8b8480'), c = C('#fff'), tmp = C('#fff');
    for (const m of [...Object.values(this.lands).map(l => l.mesh), this.far]) {
      const { v: NV, w: NW } = m.geometry.userData;
      const p = m.geometry.attributes.position.array, n = m.geometry.attributes.normal.array, k = m.geometry.attributes.color.array;
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2], e = T.e(y), ny = n[i + 1], v = NV[i / 3], w = NW[i / 3], d = lerp(depth[0], depth[1], e) + v * 9 + (n[i + 2] < 0 ? 5 : -4) * (1 - ny) * 4;
        const rock = smooth(.79, .66, ny + v * .05), cov = smooth(3, 16, d) * (1 - rock * .85); c.copy(G1).lerp(G2, clamp(.5 + w, 0, 1)); c.lerp(v > 0 ? R1 : R2, clamp(rock + smooth(.62, .8, e), 0, 1)); c.lerp(tmp.copy(A2).lerp(A, clamp(.5 + w * 1.4, 0, 1)), cov); k[i] = c.r; k[i + 1] = c.g; k[i + 2] = c.b;
      } m.geometry.attributes.color.needsUpdate = true;
    }
  }
  plantTrees() {
    const T = this.T, N = T.noise, want = this.small ? 2600 : 5200, L = []; let s = 7; const R = () => ((s = Math.imul(s, 48271) % 2147483647) & 0x7fffffff) / 2147483647;
    for (let t = 0; t < 40000 && L.length < want; t++) {
      const far = R() < .34, x = far ? (R() - .5) * 560 : (R() - .5) * 2 * (HALF - 1), z = far ? (R() - .5) * 480 + 10 : (R() - .5) * 2 * (HALF - 1), inn = Math.abs(x) < HALF && Math.abs(z) < HALF; if (far && inn) continue; const y = inn ? T.h(x, z) : T.f(x, z) - .4;
      const e = (y - T.vh) / (T.max - T.vh), d = N(x * .025 + 11, z * .025) + .32 - Math.max(0, e - .3) * 1.7 + (Math.hypot(x, z - 100) < 60 ? -.12 : 0); if (R() > d * 1.5 || e > .72 || Math.hypot(x * .85, z - 98) < 27) continue;
      if (inn && T.slope(x, z) > .95) continue; L.push({ x, y, z, s: (.7 + R() * .75) * (1 - e * .35), r: R() * 6, v: R() });
    }
    this.addForest(L); this.placeTrees();
    const rk = [], rg = merged([[new T3.IcosahedronGeometry(1, 0), '#77727a'], [new T3.IcosahedronGeometry(.8, 0), '#f3f7fc', 0, .42, 0]]); for (let t = 0; t < 700 && rk.length < 130; t++) { const x = (R() - .5) * 240, z = (R() - .5) * 200 - 25, e = T.e(T.h(x, z)); if (e > .4 && T.slope(x, z) > .35) rk.push([x, z, .5 + R() * 1.5, R() * 6]); }
    const rm = new T3.InstancedMesh(rg, this.mat, rk.length); this.rocks = { rm, rk }; this.placeRocks(); rm.frustumCulled = false; rm.castShadow = true; this.stat.add(rm);
  }
  addForest(L) {
    const g = merged([[cyl(.16, .2, .8, 5), '#5b4334', 0, .3, 0], [cone(1.25, 2, 7), '#2b5a45', 0, 1.5, 0], [cone(.98, 1.7, 7), '#34684e', 0, 2.5, 0], [cone(.66, 1.4, 7), '#dfeaf0', 0, 3.4, 0]]), m = new T3.InstancedMesh(g, this.mat, L.length); m.castShadow = true; this.stat.add(m); this.forests.push({ m, L });
  }
  plantTile(c) {
    const T = this.T, N = T.noise, want = this.small ? 700 : 1700, L = [], R = makeRnd(c.x * 7 + c.z * 13 + 9001);
    for (let t = 0; t < 9000 && L.length < want; t++) { const x = c.x + (R() - .5) * 2 * (HALF - 1), z = c.z + (R() - .5) * 2 * (HALF - 1), y = T.h(x, z), e = (y - T.vh) / (T.max - T.vh), d = N(x * .025 + 11, z * .025) + .3 - Math.max(0, e - .3) * 1.5; if (R() > d * 1.5 || e > .8 || T.slope(x, z) > .95) continue; L.push({ x, y, z, s: (.7 + R() * .75) * (1 - e * .35), r: R() * 6, v: R() }); }
    if (L.length) this.addForest(L);
  }
  placeTrees(G) {
    const o = new T3.Object3D(), col = C('#fff'), cell = new Set(), key = (x, z) => Math.round(x / 2) * 1000 + Math.round(z / 2);
    if (G) { const mark = (x, z, r) => { for (let a = -r; a <= r; a += 1.5) for (let b = -r; b <= r; b += 1.5) if (a * a + b * b <= r * r) cell.add(key(x + a, z + b)); };
      G.pistes.forEach(p => p.s.forEach(s => mark(s.x, s.z, p.flat ? 6.5 : 5))); G.lifts.forEach(l => { for (let d = 0; d < l.len; d += 2) { const q = along(l.P, d); mark(q.x, q.z, 3); } mark(l.a.x, l.a.z, 6); mark(l.b.x, l.b.z, 6); }); G.builds.forEach(b => mark(b.x, b.z, 7)); [...G.lifts, ...G.pistes].forEach(o => { if (o.link) { const e = G.foot(o); for (let k = 0; k <= 30; k++) mark(lerp(e.x, VILLAGE.x, k / 30), lerp(e.z, VILLAGE.z, k / 30), 2); } }); }
    for (const { m, L } of this.forests) { L.forEach((t, i) => { const h = cell.has(key(t.x, t.z)); o.position.set(t.x, t.y - .1, t.z); o.rotation.y = t.r; o.scale.setScalar(h ? 0 : t.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); col.setScalar(.82 + t.v * .3); m.setColorAt(i, col); }); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.boundingSphere = null; }
  }
  chalet(w, h, d, body = '#a8693f') {
    const L = [[box(w, 1.1, d), '#d8d2c8', 0, .55, 0], [box(w, h, d), body, 0, 1.1 + h / 2, 0], [roof(w + 1.3, w * .42, d + 1.4), '#5f3d2a', 0, 1.05 + h, 0], [roof(w + 1.5, w * .42, d + 1.1), '#f8fbff', 0, 1.3 + h, 0], [box(.5, 1.6, .5), '#8b8078', w * .24, h + 1.2 + w * .3, -d * .2]], W = [];
    for (let f = 0; f < Math.floor(h / 1.5); f++) { L.push([box(w + .3, .14, .5), '#6e432a', 0, 1.35 + f * 1.6, d / 2 + .2]); for (let i = 0; i < Math.floor(w / 1.5); i++) for (const s of [1, -1]) W.push([box(.6, .7, .08), '#fff', (i - (Math.floor(w / 1.5) - 1) / 2) * 1.4, 2.1 + f * 1.6, s * (d / 2 + .02)]); for (let i = 0; i < Math.floor(d / 2); i++) for (const s of [1, -1]) W.push([box(.08, .7, .6), '#fff', s * (w / 2 + .02), 2.1 + f * 1.6, (i - (Math.floor(d / 2) - 1) / 2) * 1.8]); }
    return [L, W];
  }
  put(group, parts, x, y, z, ry = 0) { const g = new T3.Group(); const m = new T3.Mesh(merged(parts[0]), this.mat); m.castShadow = m.receiveShadow = true; g.add(m); if (parts[1].length) g.add(new T3.Mesh(merged(parts[1]), this.glow)); g.position.set(x, y, z); g.rotation.y = ry; group.add(g); return g; }
  buildVillage() {
    const T = this.T, B = [[-15, 101, 5, 3.4, 6, .3], [-8, 106, 4.4, 3.2, 5, -.2], [15, 101, 5.4, 4.8, 6, -.35], [8, 107, 4.2, 3.2, 5, .15], [-15, 111, 4.4, 3.2, 5, .7], [14, 111, 4.6, 3.2, 5.4, -.6], [0, 113, 5, 3.4, 5, 0]], K = ['#a8693f', '#8f5533', '#b98352', '#99623d'];
    B.forEach(([x, z, w, h, d, r], i) => this.put(this.stat, this.chalet(w, h, d, K[i % 4]), x, T.h(x, z) - .3, z, r));
    this.put(this.stat, [[[box(3.4, 3.4, 5.4), '#f1e9da', 0, 1.7, 0], [roof(4.2, 2.4, 6), '#eef4fb', 0, 3.4, 0], [box(2, 7, 2), '#f1e9da', 0, 3.5, 3.4], [cone(1.75, 4.6, 4), '#7c2f2c', 0, 9.3, 3.4, Math.PI / 4], [box(.12, 1.2, .12), '#e8c15a', 0, 12, 3.4], [box(.6, .12, .12), '#e8c15a', 0, 12.1, 3.4]], [[box(.5, 1.2, .1), '#fff', 0, 5.4, 4.42], [cyl(.5, .5, .1, 14).rotateX(1.57), '#fff', 0, 2.6, 4.45]]], 0, T.h(0, 101) - .1, 101, Math.PI);
  }
  // ---------- pistes et remontées ----------
  rebuild(G) {
    this.G = G; this.syncTiles(); this.clear(this.net); this.movers = []; this.cannonPts = []; this.placeTrees(G); this.paintPistes(G); const T = this.T;
    for (const l of G.lifts) this.buildLift(l); for (const b of G.builds) this.buildBuild(b);
    const poles = [], can = []; for (const p of G.pistes) {
      for (let d = 4, k = 0; d < p.len; d += 11, k++) { const q = along(p.s, d), a = p.s[q.i], b = p.s[q.i + 1], L = dist(a, b) || 1, s = k % 2 ? 1 : -1, w = p.flat ? 5 : 4, x = q.x - (b.z - a.z) / L * w * s, z = q.z + (b.x - a.x) / L * w * s; poles.push([x, z, p.flat ? FLAT.color : DIFFS[p.diff].color]); if (p.cannons && k % 2) can.push([x, z, Math.atan2(q.x - x, q.z - z)]); } }
    const o = new T3.Object3D(); if (poles.length) { const im = new T3.InstancedMesh(merged([[cyl(.07, .07, 1.7, 5), '#fff', 0, .85, 0], [cyl(.42, .42, .1, 14).rotateX(1.57), '#fff', 0, 1.7, 0]]), this.mat, poles.length); poles.forEach(([x, z, c], i) => { o.position.set(x, T.h(x, z), z); o.rotation.y = 0; o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, C(c)); }); im.frustumCulled = false; this.net.add(im); }
    this.buildPark(G); this.arrows(G); if (can.length) { const im = new T3.InstancedMesh(merged([[cyl(.12, .16, 1.6, 6), '#5a6270', 0, .8, 0], [cyl(.5, .38, 1.1, 10).rotateX(1.2), '#f3c21c', 0, 1.9, .2]]), this.mat, can.length); can.forEach(([x, z, r], i) => { o.position.set(x, T.h(x, z), z); o.rotation.y = r; o.updateMatrix(); im.setMatrixAt(i, o.matrix); this.cannonPts.push([x, T.h(x, z) + 2, z, r]); }); im.frustumCulled = false; this.net.add(im); }
    this.makeTags(G);
  }
  paintPistes(G) {
    for (const l of Object.values(this.lands)) this.paintTile(G, l);
  }
  paintTile(G0, { tex, map, c }) {
    const near = p => p.bb[1] > c.x - HALF - 8 && p.bb[0] < c.x + HALF + 8 && p.bb[3] > c.z - HALF - 8 && p.bb[2] < c.z + HALF + 8, G = { lifts: G0.lifts, pistes: G0.pistes.filter(near), foot: o => G0.foot(o), pdepth: p => G0.pdepth(p) };
    const x = tex.getContext('2d'), S = tex.width / (2 * HALF), u = v => (v + HALF) * S; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, tex.width, tex.width); x.setTransform(1, 0, 0, 1, -c.x * S, -c.z * S); x.lineCap = x.lineJoin = 'round';
    for (const l of G.lifts) { x.strokeStyle = 'rgba(236,243,252,.55)'; x.lineWidth = 3.6 * S; x.beginPath(); x.moveTo(u(l.a.x), u(l.a.z)); x.lineTo(u(l.b.x), u(l.b.z)); x.stroke(); }
    for (const o of [...G.lifts, ...G.pistes]) if (o.link) { const e = G.foot(o); for (const [c, w] of [['#a8875f', 2.8], ['#e6d6ba', 2.1]]) { x.strokeStyle = c; x.lineWidth = w * S; x.beginPath(); x.moveTo(u(e.x), u(e.z)); x.lineTo(u(VILLAGE.x), u(VILLAGE.z)); x.stroke(); } }
    const path = (p, off = 0) => { x.beginPath(); p.s.forEach((s, i) => { const a = p.s[Math.max(0, i - 1)], b = p.s[Math.min(p.s.length - 1, i + 1)], L = dist(a, b) || 1, X = u(s.x - (b.z - a.z) / L * off), Z = u(s.z + (b.x - a.x) / L * off); i ? x.lineTo(X, Z) : x.moveTo(X, Z); }); x.stroke(); };
    for (const p of G.pistes) { x.globalAlpha = p.why ? .45 : .85; x.strokeStyle = pcol(p); x.lineWidth = (p.flat ? 10.6 : 7.9) * S; path(p); }
    x.globalAlpha = 1; for (const p of G.pistes) {
      const d = G.pdepth(p), bad = d < 15; x.strokeStyle = bad ? '#cdbf9b' : p.why ? '#d5dde8' : '#f6faff'; x.lineWidth = (p.flat ? 9.6 : 6.9) * S; path(p);
      if (p.q > .4 && !bad) { x.strokeStyle = `rgba(150,178,214,${.55 * (p.q - .3)})`; x.lineWidth = .28 * S; const hw = p.flat ? 4.1 : 2.7; for (let k = -hw; k <= hw + .1; k += .68) path(p, k); }
      if (p.q < .6 || bad) { x.fillStyle = bad ? 'rgba(120,100,60,.5)' : 'rgba(150,172,200,.5)'; for (let i = 0; i < p.s.length; i++) for (let k = 0; k < 3; k++) { const s = p.s[i], r = Math.sin(i * 12.9 + k * 78.2) * 43758.5, f = r - Math.floor(r); if (f > (bad ? .2 : p.q + .1)) { x.beginPath(); x.ellipse(u(s.x + (f * 7 % 1 - .5) * 5), u(s.z + (f * 13 % 1 - .5) * 5), (.3 + f * .5) * S, .3 * S, f * 3, 0, 7); x.fill(); } } }
    } map.needsUpdate = true;
  }
  buildLift(l) {
    const T = this.T, col = { teleski: '#4c7a8c', siege: '#d9482b', rapide: '#2456a6', cabine: '#c42a39' }[l.type], K = [], g = l.hd, tk = l.type === 'teleski';
    const stat = (s, big) => { const w = big ? 5 : 3.2, y = s.y; K.push([box(w, 1.2, w * 1.5), '#ccd3dc', s.x, y + .3, s.z, g], [box(w * .95, 1.5, w * 1.4), col, s.x, y + 3.1, s.z, g], [box(w * 1.05, .3, w * 1.5), '#f7faff', s.x, y + 4, s.z, g]); for (const a of [-1, 1]) for (const b of [-1, 1]) { const px = a * w * .4, pz = b * w * .6; K.push([box(.3, 2, .3), '#59616d', s.x + px * Math.cos(g) + pz * Math.sin(g), y + 1.6, s.z - px * Math.sin(g) + pz * Math.cos(g)]); } };
    if (tk) for (const s of [l.a, l.b]) K.push([box(1.2, 3, 1.6), col, s.x, s.y + 1.5, s.z, g], [box(1.6, .25, 2), '#f7faff', s.x, s.y + 3.1, s.z, g], [box(2.2, 2, 2), '#a8693f', s.x + l.dz * 3.6, s.y + 1, s.z - l.dx * 3.6, g]); else { stat(l.a, l.type !== 'siege'); stat(l.b, l.type !== 'siege'); }
    l.P.forEach((p, i) => { if (!i || i === l.P.length - 1) return; const h = p.y - p.gy + .3; K.push([cyl(.16, .3, h + .8, 7), '#7e8894', p.x, p.gy + h / 2 - .4, p.z], [box(2.5, .24, .34), '#59616d', p.x, p.y + .2, p.z, g]); });
    const cab = []; for (const s of [1, -1]) for (let i = 1; i < l.P.length; i++) { const a = l.P[i - 1], b = l.P[i], L = b.d - a.d, c = box(.09, .09, L); c.rotateX(-Math.asin((b.y - a.y) / L)); cab.push([c, '#2b313b', (a.x + b.x) / 2 + l.nx * s, (a.y + b.y) / 2, (a.z + b.z) / 2 + l.nz * s, g]); }
    const m = new T3.Mesh(merged(K), this.mat); m.castShadow = true; m.receiveShadow = true; this.net.add(m, new T3.Mesh(merged(cab), this.mat));
    const seats = l.type === 'rapide' ? 2.2 : 1.7, geo = tk ? merged([[box(.05, 1.5, .05), '#333', 0, -.75, 0], [box(.9, .1, .1), '#333', 0, -1.5, 0]]) : l.type === 'cabine' ? merged([[box(.1, .9, .1), '#444', 0, -.4, 0], [box(1.7, 1.7, 2.1), col, 0, -1.8, 0], [box(1.76, .8, 2.16), '#bfe0f2', 0, -1.6, 0], [box(1.3, .16, 1.7), '#fff', 0, -.9, 0]]) : merged([[box(.09, 1.5, .09), '#444', 0, -.75, 0], [box(seats, .14, .7), col, 0, -1.7, 0], [box(seats, .7, .12), col, 0, -1.4, -.36], [box(seats, .07, .07), '#ddd', 0, -1.2, .4]]);
    const n = Math.max(2, Math.floor(2 * l.len / LIFTS[l.type].gap)), im = new T3.InstancedMesh(geo, this.mat, n); im.castShadow = true; im.frustumCulled = false; this.net.add(im); this.movers.push({ l, im, n, t: 0 });
  }
  buildBuild(b) {
    const y = b.y - .5, x = b.x, z = b.z; if (b.type === 'resto') { const p = this.chalet(7, 3, 5.4, '#8a4f2e'); p[0].push([box(8.4, .4, 4), '#b98352', 0, 1, 4.2]); for (let i = 0; i < 4; i++) p[0].push([cyl(.7, .7, .1, 10), '#f7faff', -3 + i * 2, 1.9, 4.5], [cyl(.05, .05, 2.2, 5), '#666', -3 + i * 2, 2.1, 4.5], [cone(1.1, .6, 8), i % 2 ? '#e0342b' : '#ffcf33', -3 + i * 2, 3.3, 4.5]); this.put(this.net, p, x, y, z); }
    if (b.type === 'hotel') this.put(this.net, this.chalet(9, 7.8, 7, '#b0764a'), x, y, z, x > 0 ? -.3 : .3);
    if (b.type === 'ecole') { const p = this.chalet(5, 3, 4.4, '#c8412f'); for (let i = 0; i < 5; i++) p[0].push([box(.16, 2, .08), ['#ffcf33', '#1f6fd6', '#fff', '#1c9a55', '#e0342b'][i], -1.6 + i * .8, 1.6, 2.7]); this.put(this.net, p, x, y, z); }
    if (b.type === 'parking') { const K = [[box(11, 1, 9), '#6d7480', 0, .1, 0]], c = ['#e0342b', '#fff', '#2456a6', '#39424e', '#ffcf33', '#9db0c4']; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.push([box(.1, .04, 2.6), '#fff', -5 + i * 2, .63, s * 2.8]); this.put(this.net, [K, []], x, y + .1, z); b.cars = []; for (let i = 0; i < 10; i++) { const q = c[(i * 7 + b.id) % 6], m = this.put(this.net, [[[box(1.2, .6, 2.1), q, 0, .55, 0], [box(1, .5, 1.1), '#26303c', 0, 1, -.1]], []], x - 4 + (i % 5) * 2, y + .6, z + (i < 5 ? -2.8 : 2.8)); b.cars.push(m); } }
  }
  // tremplins, réceptions et bosses des pistes freestyle
  // chevrons discrets dans le sens de la descente ; tête-bêche sur les liaisons à double sens
  arrows(G) {
    const pos = [], col = [], idx = [], T = this.T, C = new T3.Color(), one = (p, d, way) => {
      const a = along(p.s, d - .8), b = along(p.s, d + .8), c = along(p.s, d), L = dist(a, b) || 1, fx = (b.x - a.x) / L * way, fz = (b.z - a.z) / L * way, k0 = pos.length / 3, up = p.park ? Math.max(0, parkY(p, d).y) : 0;
      for (const u of [-1, -.5, 0, .5, 1]) for (const e of [0, .6]) { const f = 1 - Math.abs(u) * 1.4 - e, x = c.x + fx * f - fz * u * 1.25, z = c.z + fz * f + fx * u * 1.25; pos.push(x, T.h(x, z) + .22 + up, z); col.push(C.r, C.g, C.b); }
      for (let i = 0; i < 4; i++) { const k = k0 + i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    };
    for (const p of G.pistes) { const n = Math.max(1, Math.round(p.len / 22)); C.set(pcol(p)); for (let i = 0; i < n; i++) { const d = p.len * (i + .5) / n; if (p.flat) { one(p, d + 1.6, 1); one(p, d - 1.6, -1); } else if (!p.park) one(p, d, 1); }
      if (p.park) { one(p, 6, 1); const M = moguls(p); for (const [a, b] of M) if (b + 3 < p.len - 3) one(p, b + 2, 1); } }
    if (!idx.length) return; const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, side: T3.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 2; this.net.add(m); this.chev = idx.length / 24;
  }
  buildPark(G) {
    const K = [], B = []; for (const p of G.pistes) if (p.park) {
      const at = (d, off = 0) => { const q = along(p.s, d), a = p.s[q.i], b = p.s[q.i + 1], L = dist(a, b) || 1, x = q.x - (b.z - a.z) / L * off, z = q.z + (b.x - a.x) / L * off; return { x, z, y: this.T.h(x, z), hd: Math.atan2(b.x - a.x, b.z - a.z) }; };
      for (const d of jumps(p)) for (const [c, land] of [[d - 2, 0], [d + 7.5, 1]]) { const o = at(c), f = at(c + 2), g = at(c - 2); K.push([o, Math.atan2(g.y - f.y, 4), land]); }
      for (const [a, b] of moguls(p)) for (let d = a, r = 0; d < b; d += 1.9, r++) for (let k = r % 2 ? -2.4 : -1.2; k < 2.8; k += 2.4) B.push(at(d, k));
    }
    if (!K.length) return; const wedge = land => { const s = new T3.Shape(); if (land) { s.moveTo(-2.5, -.5); s.lineTo(-2.5, .75); s.quadraticCurveTo(0, .7, 3, 0); s.lineTo(3, -.5); } else { s.moveTo(-2.2, -.5); s.lineTo(-2.2, 0); s.quadraticCurveTo(.8, .3, 2, 1.5); s.lineTo(2.2, 1.5); s.lineTo(2.2, -.5); } const g = new T3.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -2.7); g.rotateY(-Math.PI / 2); return g; };
    const o = new T3.Object3D(); o.rotation.order = 'YXZ'; for (const land of [0, 1]) {
      const L = K.filter(k => k[2] === land), im = new T3.InstancedMesh(merged(land ? [[wedge(1), '#dfeafb'], [box(5.5, .1, .3), '#2f86ff', 0, .78, -2.4]] : [[wedge(0), '#d3e2f8'], [box(5.5, .14, .4), PARK.color, 0, 1.52, 2]]), this.mat, L.length);
      L.forEach(([q, pitch], i) => { o.position.set(q.x, q.y, q.z); o.rotation.set(pitch, q.hd, 0); o.scale.setScalar(1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.net.add(im);
    }
    if (B.length) { const im = new T3.InstancedMesh(new T3.SphereGeometry(1, 9, 5, 0, 6.3, 0, 1.6), new T3.MeshLambertMaterial({ color: '#e9f1fd' }), B.length); o.rotation.set(0, 0, 0); B.forEach((q, i) => { o.position.set(q.x, q.y - .08, q.z); o.rotation.y = q.hd; o.scale.set(1.05, .55, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.net.add(im); }
  }
  tag(text, bg, x, y, z, ref, group = this.tags) {
    const c = document.createElement('canvas'), k = c.getContext('2d'), F = '600 34px "Barlow Semi Condensed","Arial Narrow",sans-serif'; k.font = F; const w = Math.ceil(k.measureText(text).width) + 34; c.width = w; c.height = 54; k.font = F; k.fillStyle = bg; k.beginPath(); k.roundRect ? k.roundRect(1, 1, w - 2, 52, 9) : k.rect(1, 1, w - 2, 52); k.fill(); k.strokeStyle = '#fff'; k.lineWidth = 3; k.stroke(); k.fillStyle = '#fff'; k.fillText(text, 17, 39);
    const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true, fog: false })); const h = this.small ? .032 : .024; s.scale.set(h * w / 54, h, 1); s.center.set(.5, 0); s.position.set(x, y, z); s.renderOrder = 9; s.ref = ref; group.add(s);
  }
  makeTags(G) {
    this.clear(this.tags); const W = o => o.why ? ` · ${o.why.toLowerCase()}` : '';
    for (const l of G.lifts) { const [lo, hi] = G.alts(l), c = l.why ? '#6b7280' : '#16243a'; this.tag(`${l.name} · ${metres(hi)}${W(l)}`, c, l.b.x, l.b.y + 6.5, l.b.z, l); this.tag(metres(lo), c, l.a.x, l.a.y + 5, l.a.z, l); }
    for (const p of G.pistes) { const s = p.s[Math.floor(p.s.length * .42)]; this.tag(p.name + W(p), p.why ? '#6b7280' : pcol(p), s.x, s.y + 2.5, s.z, p); }
    for (const b of G.builds) if (b.type === 'resto' && b.hub < 0) this.tag('Restaurant isolé', '#6b7280', b.x, b.y + 7, b.z, b);
  }
  // ---------- aperçu de construction ----------
  strip(s, w, colf, op = .8) {
    const P = [], K = [], I = [], T = this.T; s.forEach((p, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], L = dist(a, b) || 1, nx = -(b.z - a.z) / L * w, nz = (b.x - a.x) / L * w, c = C(colf(p)); for (const k of [-1, 0, 1]) { const x = p.x + nx * k, z = p.z + nz * k; P.push(x, T.h(x, z) + .5, z); K.push(c.r, c.g, c.b); } if (i) { const q = i * 3; for (const o of [0, 1]) I.push(q - 3 + o, q - 2 + o, q + o, q - 2 + o, q + 1 + o, q + o); } });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(K, 3)); g.setIndex(I); return new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, side: T3.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  }
  dot(p, c, r = 1.1) { const m = new T3.Mesh(new T3.SphereGeometry(r, 14, 10), new T3.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })); m.renderOrder = 8; m.position.set(p.x, this.T.h(p.x, p.z) + .6, p.z); this.ghost.add(m); }
  ring(p, r, c) { const s = []; for (let i = 0; i <= 40; i++) s.push({ x: p.x + Math.cos(i / 20 * Math.PI) * r, z: p.z + Math.sin(i / 20 * Math.PI) * r }); this.ghost.add(this.strip(s, .35, () => c, .95)); }
  ghostPiste(pts, e, snap, flat) { this.clear(this.ghost); this.ring(VILLAGE, VILLAGE.r, '#1c9a55'); if (e && e.s.length > 1) this.ghost.add(this.strip(e.s, flat ? 5 : 3.4, p => p.up ? '#ffb300' : flat ? FLAT.color : DIFFS[DIFFS.findIndex(d => p.g <= d.max)].color)); pts.forEach(p => this.dot(p, '#fff')); if (snap) this.ring(snap, 4, '#ffcf33'); }
  ghostLift(e, a, snap) { this.clear(this.ghost); this.ring(VILLAGE, VILLAGE.r, '#1c9a55'); if (e) { const c = e.err ? '#e0342b' : '#16243a', K = []; e.P.forEach((p, i) => { K.push([cyl(.25, .35, p.y - p.gy, 7), c, p.x, (p.y + p.gy) / 2, p.z]); if (i) { const q = e.P[i - 1], L = p.d - q.d, b = box(.4, .3, L); b.rotateX(-Math.asin((p.y - q.y) / L)); K.push([b, c, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, Math.atan2(p.x - q.x, p.z - q.z)]); } }); this.ghost.add(new T3.Mesh(merged(K), this.mat)); this.dot(e.a, c, 1.5); this.dot(e.b, c, 1.5); const alt = q => metres(this.T.alt(this.T.h(q.x, q.z))); this.tag('Bas · ' + alt(e.a), c, e.a.x, e.a.y + 4, e.a.z, null, this.ghost); this.tag('Haut · ' + alt(e.b), c, e.b.x, e.b.y + 4, e.b.z, null, this.ghost); } else if (a) this.dot(a, '#16243a', 1.5); if (snap) this.ring(snap, 4, '#ffcf33'); }
  ghostEarth(p, r, ok) { this.clear(this.ghost); if (p) { this.ring(p, r, ok ? '#ffcf33' : '#e0342b'); this.ring(p, r * .4, ok ? '#ffcf33' : '#e0342b'); } }
  ghostBuild(p, ok) { this.clear(this.ghost); if (p) { this.ring(p, 5, ok ? '#1c9a55' : '#e0342b'); this.dot(p, ok ? '#1c9a55' : '#e0342b', 1.4); } }
  ghostLink(w, from) {
    if (!w) { this.clear(this.ghost); if (from) this.ring(from, 4, '#ffcf33'); return; } if (w.kind === 'lift') return this.ghostLift(w.e, w.a, null);
    this.ghostPiste([w.pts[0], w.pts[w.pts.length - 1]], w.e, null, w.flat); if (w.grade) this.ghost.add(this.strip(w.e.s, 15, () => '#ffcf33', .3));
  }
  ghostZones(list, on) { this.clear(this.ghost); for (const z of list) { const c = zoneXZ(z.key), r = HALF - 3, s = []; for (const [a, b, d, e] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let i = 0; i < 40; i++) s.push({ x: c.x + r * lerp(a, d, i / 40), z: c.z + r * lerp(b, e, i / 40) }); s.push({ ...s[0] }); const y = z.key === on; this.ghost.add(this.strip(s, y ? 2.4 : 1.3, () => (y ? '#d9342b' : '#ffcf33'), .95)); this.tag(z.name, y ? '#d9342b' : '#16243a', c.x, this.T.h(c.x, c.z) + 12, c.z, null, this.ghost); } }
  select(o) { this.clear(this.ghost); if (!o) return; if (o.s) this.ghost.add(this.strip(o.s, 4.6, () => '#ffcf33', .45)); else if (o.P) { this.ring(o.a, 6, '#ffcf33'); this.ring(o.b, 6, '#ffcf33'); } else this.ring(o, 7, '#ffcf33'); }
  // ---------- skieurs, dameuses, flocons ----------
  initSkiers() {
    const M = this.maxSk = 700; const g = merged([[box(.5, .75, .36), '#fff', 0, .95, 0], [new T3.IcosahedronGeometry(.26, 1), '#f2c9a4', 0, 1.52, 0], [new T3.SphereGeometry(.29, 8, 5, 0, 7, 0, 1.5), '#ddd', 0, 1.56, 0], [box(.46, .55, .3), '#39424e', 0, .38, 0], [box(.13, .07, 1.7), '#222', -.16, .06, .1], [box(.13, .07, 1.7), '#222', .16, .06, .1]]);
    this.sk = new T3.InstancedMesh(g, this.mat, M); this.sk.castShadow = true; this.sk.frustumCulled = false; this.sk.count = 0; this.sk.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(M * 3), 3); this.scene.add(this.sk);
    this.cols = ['#ff4d3a', '#ffcf33', '#2f86ff', '#22b573', '#ff7ab8', '#ffffff', '#8a5cf0', '#ff9330'].map(C); this.o = new T3.Object3D(); this.o.rotation.order = 'YXZ';
    this.gr = new T3.InstancedMesh(merged([[box(2.1, .7, 3), '#d9342b', 0, .85, 0], [box(1.7, 1, 1.2), '#d9342b', 0, 1.6, .5], [box(1.74, .6, 1.24), '#26303c', 0, 1.75, .5], [box(.55, .8, 3.3), '#23272e', -1.15, .45, 0], [box(.55, .8, 3.3), '#23272e', 1.15, .45, 0], [box(3.4, .8, .2), '#ffcf33', 0, .5, 2.1], [box(3, .3, 1), '#444', 0, .3, -2.1]]), this.mat, 8); this.gr.frustumCulled = false; this.gr.count = 0; this.scene.add(this.gr);
    this.gl = new T3.InstancedMesh(new T3.SphereGeometry(.45, 8, 6), new T3.MeshBasicMaterial({ color: '#fff3c0' }), 8); this.gl.count = 0; this.gl.frustumCulled = false; this.scene.add(this.gl);
  }
  initSnow() {
    const n = this.small ? 1800 : 4000, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3));
    this.fl = new T3.Points(g, new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, w: { value: 0 }, c: { value: V(0, 0, 0) }, o: { value: 0 }, k: { value: C('#fff') }, rain: { value: 0 }, px: { value: this.r.getPixelRatio() } },
      vertexShader: 'uniform float t,w,rain,px;uniform vec3 c;void main(){float B=130.;vec3 p=position*B;p.y-=t*(9.+rain*50.)*(.7+position.x*.6);p.x+=w*t+sin(t+position.z*30.)*1.4*(1.-rain);p=c+mod(p-c+B*.5,B)-B*.5;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*clamp(150./-v.z,1.2,6.);}',
      fragmentShader: 'uniform float o,rain;uniform vec3 k;void main(){vec2 d=gl_PointCoord-.5;d.x*=1.+rain*4.;if(length(d)>.5)discard;gl_FragColor=vec4(k,o);}' })); this.fl.frustumCulled = false; this.scene.add(this.fl);
    const cg = new T3.BufferGeometry(); cg.setAttribute('position', new T3.BufferAttribute(new Float32Array(900 * 3), 3)); this.cs = new T3.Points(cg, new T3.PointsMaterial({ color: '#eaf4ff', size: .9, transparent: true, opacity: .55, depthWrite: false })); this.cs.frustumCulled = false; this.cs.visible = false; this.scene.add(this.cs);
  }
  // ---------- image ----------
  frame(dt, G, run) {
    const now = this.clock = (this.clock || 0) + dt, T = this.T; if (!T) return; const tm = G ? G.time : 600, w = G ? G.weather() : { id: 'soleil', W: WX.soleil, wind: 10, cloud: .1, temp: -3 };
    if (G) { this.paintSnow(G.depth); this.people(G); this.vehicles(G, run); this.nightWork(G, dt * run); } else { this.sk.count = this.gr.count = this.gl.count = 0; this.cs.visible = false; }
    this.light(tm, w, dt); this.camera(dt, G); const u = this.fl.material.uniforms, fall = w.W.snow ? 1 : 0, rain = w.id === 'pluie' && w.temp > 1 ? 1 : 0; u.t.value = now; u.w.value += (w.wind * .22 - u.w.value) * .01; u.c.value.copy(this.cam.position); u.rain.value = rain; u.o.value += (fall * (rain ? .4 : .85) - u.o.value) * Math.min(1, dt * 1.5); this.fl.visible = u.o.value > .02;
    this.tags.visible = this.tagsOn && !this.ride; this.sky.position.copy(this.cam.position); this.r.render(this.scene, this.cam);
  }
  light(t, w, dt) {
    const h = t / 60, a = (h - 6) / 12.2 * Math.PI, el = Math.sin(a), day = smooth(-.12, .16, el), gold = smooth(.42, .05, el) * day, c = w.cloud, q = Math.min(1, dt * 2);
    const top = C('#0b1838').lerp(C('#2a78cc').lerp(C('#8fa3b8'), c * .85), day), hor = C('#1c2c50').lerp(C('#cfe4f5').lerp(C('#ffd2a0'), gold * (1 - c * .7)).lerp(C('#c9d3de'), c * .8), day);
    const S = this.sky.material.uniforms; S.a.value.lerp(top, q); S.b.value.lerp(hor, q); S.g.value.setRGB(1, .85, .6).multiplyScalar(day * (1 - c)); S.s.value.set(-Math.cos(a) * 1, Math.max(.05, el * .8), .55);
    const F = this.scene.fog; F.color.copy(S.b.value); const [n, f] = w.id === 'brouillard' ? [20, 260] : w.id === 'tempete' ? [30, 330] : w.id === 'neige' ? [60, 520] : w.id === 'pluie' ? [80, 620] : [240, 1150]; F.near += (n - F.near) * q * .5; F.far += (f - F.far) * q * .5;
    const night = 1 - day, d = night > .6 ? V(.4, .8, .5) : V(-Math.cos(a), Math.max(.45, el * .85), .5); d.normalize(); this.sun.color.set('#fff6e6').lerp(C('#ffae6b'), gold * .75).lerp(C('#8fb0ff'), night); this.sun.intensity = lerp(.55, 2.7 * (1 - c * .72), day); this.hemi.intensity = lerp(.75, 1.15 + c * .75, day); this.hemi.color.set('#8aa6e8').lerp(C('#d6e6ff'), day); this.hemi.groundColor.set('#26304e').lerp(C('#c3bfb8'), day);
    const v = this.view, R = clamp(v.dist * .75, 55, 190), sc = this.sun.shadow.camera; if (Math.abs(sc.right - R) > R * .12) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.updateProjectionMatrix(); } const g = 3; this.sun.target.position.set(Math.round(v.x / g) * g, v.y, Math.round(v.z / g) * g); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 300);
    this.glow.color.set('#33404f').lerp(C('#ffd27a'), clamp(night + c * .35 + gold * .5, 0, 1));
  }
  camera(dt, G) {
    if (this.ride) { const r = this.ride, L = r.o.len; r.d += dt * r.v; if (r.d >= L - 1 || !G || !(r.o.s ? G.pistes : G.lifts).includes(r.o)) { this.ride = null; this.onRide && this.onRide(false); return; }
      const P = r.o.s || r.o.P, a = along(P, r.d), b = along(P, Math.min(L, r.d + 9)), pi = !!r.o.s, y = pi ? this.T.h(a.x, a.z) + 2.6 + (r.o.park ? parkY(r.o, r.d).y : 0) : a.y - .6, lat = pi ? Math.sin(r.d * .22) * 1.6 : 0, hd = Math.atan2(b.x - a.x, b.z - a.z), p = V(a.x + Math.cos(hd) * lat, y, a.z - Math.sin(hd) * lat), k = 1 - Math.exp(-dt * 6); if (!r.p) { r.p = p.clone(); r.l = V(b.x, b.y + 1.6, b.z); } r.p.lerp(p, k); r.l.lerp(V(b.x, (pi ? this.T.h(b.x, b.z) + 1.5 : b.y - 1), b.z), k * .7); r.p.y = Math.max(r.p.y, this.T.h(r.p.x, r.p.z) + 1.4); this.cam.position.copy(r.p); this.cam.up.set(pi ? Math.cos(r.d * .22) * .06 : 0, 1, 0); this.cam.lookAt(r.l); this.cam.up.set(0, 1, 0); this.view.x = a.x; this.view.z = a.z; return; }
    const g = this.goal, v = this.view, k = 1 - Math.exp(-dt * 9); const B = this.box; g.x = clamp(g.x, B[0], B[1]); g.z = clamp(g.z, B[2], B[3]); g.dist = clamp(g.dist, 22, B[1] - B[0] > 270 || B[2] < -HALF || this.wide ? 620 : 420); g.pitch = clamp(g.pitch, .12, 1.45); g.y = this.T.h(g.x, g.z); for (const q in g) v[q] += (g[q] - v[q]) * k;
    const c = Math.cos(v.pitch) * v.dist, x = v.x + Math.sin(v.yaw) * c, z = v.z + Math.cos(v.yaw) * c, gy = this.T.h(x, z); this.cam.position.set(x, Math.max(v.y + Math.sin(v.pitch) * v.dist, gy + 4), z); this.cam.lookAt(v.x, v.y, v.z);
  }
  startRide(o) { this.ride = { o, d: 0, v: o.s ? 13 : 7 }; this.onRide && this.onRide(true); }
  people(G) {
    const o = this.o, m = this.sk; let n = 0; const T = this.T; o.scale.setScalar(this.view.dist > 160 ? 1.35 : 1.1);
    for (const a of G.agents) { if (n >= this.maxSk) break; let y = T.h(a.x, a.z), rx = 0, rz = 0, spin = 0; if (a.st === 'lift') { if (a.o.type === 'cabine') continue; if (a.o.type !== 'teleski') { y = a.y - 2.4; rx = -.1; } } else if (a.st === 'piste') { rz = -a.lean * .3; rx = .25; if (a.o.park) { const k = parkY(a.o, a.d); y += k.y; if (k.air) { rz = 0; const t = k.air * 6.283, c = a.col % 4; if (a.s === 2 && c === 0) { rx = -t; y += .8 * Math.sin(k.air * 3.14); } else if (a.s && c < 3) spin = t; else rx = -.15; } } } o.position.set(a.x, y, a.z); o.rotation.set(rx, a.hd + spin, rz); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, this.cols[a.col]); n++; }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  }
  vehicles(G, run) {
    const o = this.o; o.scale.setScalar(1); for (const v of this.movers) { const l = v.l, L = l.len; if (l.on) v.t = (v.t + LIFTS[l.type].speed * run * this.dtg) % (2 * L); const sw = Math.sin(this.clock * 1.3) * .03 * (1 + G.weather().wind / 25);
      for (let i = 0; i < v.n; i++) { const d = (v.t + i * 2 * L / v.n) % (2 * L), up = d < L, p = along(l.P, up ? d : 2 * L - d), s = up ? 1 : -1; o.position.set(p.x + l.nx * s, p.y, p.z + l.nz * s); o.rotation.set(0, l.hd + (up ? 0 : Math.PI), l.type === 'teleski' ? 0 : sw * Math.sin(i)); o.updateMatrix(); v.im.setMatrixAt(i, o.matrix); } v.im.instanceMatrix.needsUpdate = true; }
    const f = clamp(G.agents.length * (G.aw || 1) / (G.cars() * 2), 0, 1); G.builds.forEach(b => b.cars && b.cars.forEach((c, i) => c.visible = i < f * 10 + (G.agents.length ? 1 : 0)));
  }
  nightWork(G, dt) {
    const t = G.time, on = t > 1065 || t < 340, ps = G.pistes.filter(p => p.conn && p.open), n = on ? Math.min(8, G.groomers, ps.length * 2) : 0, o = this.o; this.gt = (this.gt || 0) + dt * 5; this.gr.count = this.gl.count = n;
    for (let i = 0; i < n; i++) { const p = ps[i % ps.length], d = (this.gt + i * 37) % (2 * p.len), dn = d < p.len, q = along(p.s, dn ? d : 2 * p.len - d), a = p.s[q.i], b = p.s[q.i + 1], L = dist(a, b) || 1, s = dn ? 1.4 : -1.4, x = q.x - (b.z - a.z) / L * s, z = q.z + (b.x - a.x) / L * s, hd = Math.atan2(b.x - a.x, b.z - a.z) + (dn ? 0 : Math.PI); o.scale.setScalar(1); o.position.set(x, this.T.h(x, z), z); o.rotation.set(0, hd, 0); o.updateMatrix(); this.gr.setMatrixAt(i, o.matrix); o.position.set(x + Math.sin(hd) * 1.6, this.T.h(x, z) + 2.4, z + Math.cos(hd) * 1.6); o.updateMatrix(); this.gl.setMatrixAt(i, o.matrix); } this.gr.instanceMatrix.needsUpdate = this.gl.instanceMatrix.needsUpdate = true;
    const C2 = this.cannonPts, cs = on && C2.length && G.autoCannon && G.weather().temp < -1.5; this.cs.visible = !!cs; if (cs) { const p = this.cs.geometry.attributes.position; for (let i = 0; i < 900; i++) { const c = C2[i % C2.length], f = (this.clock * .8 + i * .618) % 1, r = Math.sin(i * 7.3) * .5; p.setXYZ(i, c[0] + Math.sin(c[3] + r) * f * 7, c[1] + f * 4 - f * f * 6, c[2] + Math.cos(c[3] + r) * f * 7); } p.needsUpdate = true; }
  }
  // ---------- pointage ----------
  pick(px, py) {
    const v = V(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1, .5).unproject(this.cam).sub(this.cam.position).normalize(), p = this.cam.position.clone(); let s = 1;
    for (let i = 0; i < 1500; i++) { const d = p.y - this.T.h(p.x, p.z); if (d < 0) { for (let k = 0; k < 12; k++) { s /= 2; p.addScaledVector(v, p.y < this.T.h(p.x, p.z) ? -s : s); } return { x: p.x, z: p.z }; } s = clamp(d * .3, .25, 6); p.addScaledVector(v, s); if (p.distanceTo(this.cam.position) > 1200) break; } return null;
  }
  screen(x, y, z) { const v = V(x, y, z).project(this.cam); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  hit(px, py, G) {
    let best = null, bd = this.small ? 26 : 18; const t = (o, x, y, z, bonus = 0) => { const s = this.screen(x, y, z); if (!s) return; const d = Math.hypot(s.x - px, s.y - py) - bonus; if (d < bd) { bd = d; best = o; } };
    if (this.tagsOn) for (const s of this.tags.children) { const q = this.screen(s.position.x, s.position.y, s.position.z); const h = s.scale.y / (2 * Math.tan(this.cam.fov * Math.PI / 360)) * innerHeight, w = h * s.scale.x / s.scale.y; if (q && Math.abs(q.x - px) < w / 2 && py < q.y + 3 && py > q.y - h - 3) return s.ref; }
    for (const b of G.builds) t(b, b.x, b.y + 2, b.z, 14); for (const l of G.lifts) { t(l, l.a.x, l.a.y + 2, l.a.z, 10); t(l, l.b.x, l.b.y + 2, l.b.z, 10); for (let d = 0; d < l.len; d += 3) { const q = along(l.P, d); t(l, q.x, q.y, q.z); } } for (const p of G.pistes) for (const s of p.s) t(p, s.x, s.y, s.z); return best;
  }
}
