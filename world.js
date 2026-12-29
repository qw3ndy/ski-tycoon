// Rendu 3D : relief, ciel, météo, remontées, pistes, skieurs, caméra. Dépend de three.min.js et sim.js.
const T3 = THREE, C = c => new T3.Color(c), V = (x, y, z) => new T3.Vector3(x, y, z);

// fusionne des géométries colorées : [geom, couleur, x, y, z, rotY]
// fond des volumes simples en une seule géométrie non indexée ; écrit directement dans des tableaux typés
function merged(list) {
  let n = 0; for (const [g] of list) n += g.index ? g.index.count : g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3); let o = 0;
  for (const [g, col, x = 0, y = 0, z = 0, ry = 0] of list) {
    if (!g.attributes.normal) g.computeVertexNormals(); const c = col.isColor ? col : C(col), s = Math.sin(ry), q = Math.cos(ry), I = g.index && g.index.array, p = g.attributes.position.array, m = g.attributes.normal.array, k = I ? I.length : p.length / 3;
    for (let i = 0; i < k; i++, o += 3) { const a = (I ? I[i] : i) * 3; P[o] = p[a] * q + p[a + 2] * s + x; P[o + 1] = p[a + 1] + y; P[o + 2] = p[a + 2] * q - p[a] * s + z; N[o] = m[a] * q + m[a + 2] * s; N[o + 1] = m[a + 1]; N[o + 2] = m[a + 2] * q - m[a] * s; K[o] = c.r; K[o + 1] = c.g; K[o + 2] = c.b; }
  }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(P, 3)); g.setAttribute('normal', new T3.BufferAttribute(N, 3)); g.setAttribute('color', new T3.BufferAttribute(K, 3)); return g;
}
const box = (w, h, d) => new T3.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new T3.CylinderGeometry(a, b, h, n), cone = (r, h, n = 7) => new T3.ConeGeometry(r, h, n);
function roof(w, h, d) { const s = new T3.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0); const g = new T3.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }

const makeRnd = s => () => ((s = Math.imul(s | 1, 48271) % 2147483647) & 0x7fffffff) / 2147483647;

const metres = v => Math.round(v).toLocaleString('fr-FR') + ' m';
class World {
  constructor(canvas) {
    this.small = Math.min(innerWidth, innerHeight) < 620;
    const r = this.r = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio || 1, this.small ? 1.75 : 2)); r.toneMapping = T3.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.shadowMap.enabled = true; r.shadowMap.type = T3.PCFSoftShadowMap;
    this.scene = new T3.Scene(); this.scene.fog = new T3.Fog('#cfe2f2', 260, 900); this.cam = new T3.PerspectiveCamera(42, 1, .5, 2600);
    this.sun = new T3.DirectionalLight('#fff', 3); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(this.small ? 1024 : 2048, this.small ? 1024 : 2048); sh.camera.near = 10; sh.camera.far = 700; sh.bias = -.0006; sh.normalBias = .35; this.scene.add(this.sun, this.sun.target);
    this.hemi = new T3.HemisphereLight('#cfe3ff', '#b9b3a8', 1.3); this.scene.add(this.hemi);
    this.mat = new T3.MeshLambertMaterial({ vertexColors: true }); this.glow = new T3.MeshBasicMaterial({ color: '#ffd68a', toneMapped: false });
    this.uni = { uTopo: { value: 0 }, uBase: { value: 0 } }; this.initScene();
    this.stat = new T3.Group(); this.net = new T3.Group(); this.ghost = new T3.Group(); this.tags = new T3.Group(); this.scene.add(this.stat, this.net, this.ghost, this.tags);
    this.view = { x: 0, z: 30, y: 10, dist: 190, yaw: 0, pitch: .5 }; this.goal = { ...this.view }; this.tagsOn = true; this.movers = []; this.initSkiers(); this.initSnow(); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 56 : 42; const k = this.raise > 1 ? w <= 760 ? .2 : 0 : this.raise ? w < h ? .15 : .07 : 0; if (k) this.cam.setViewOffset(w, h, 0, h * k, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  unseat() { (this.movers || []).forEach(v => { v.geo.dispose(); v.far.dispose(); }); }
  clear(g) { g.traverse(o => { if (o !== g && o.geometry && !o.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); g.clear(); }

  // ---------- relief ----------
  setTerrain(T) {
    this.T = T; this.uni.uBase.value = T.vh; this.unseat(); this.clear(this.stat); this.clear(this.net); this.clear(this.tags); this.clear(this.ghost); this.movers = []; this.cannonPts = [];
    for (const l of Object.values(this.lands || {})) { l.map.dispose(); l.mesh.material.dispose(); } this.lands = {}; this.forests = []; this.far = null; this.syncTiles();
    this.plantTrees(); this.buildVillage(); this.snowKey = '';
    this.goal = { x: 0, z: 26, y: T.h(0, 26), dist: innerWidth < innerHeight ? 270 : 215, yaw: -.25, pitch: .27 }; this.view = { ...this.goal };
  }
  // crée les parcelles achetées qui manquent et refait l'arrière-plan autour
  syncTiles() {
    const T = this.T, miss = Object.keys(T.tiles).filter(k => !this.lands[k]); if (!miss.length) return;
    const mk = (p, ix) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setIndex(new T3.BufferAttribute(ix, 1)); g.computeVertexNormals(); return g; };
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
    this.skirts(); this.box = Object.values(this.lands).reduce((b, l) => [Math.min(b[0], l.c.x - HALF), Math.max(b[1], l.c.x + HALF), Math.min(b[2], l.c.z - HALF), HALF], [0, 0, 0, HALF]);
  }
  // normales des bords, continues entre parcelles
  edges(geo) { const T = this.T, pos = geo.attributes.position.array, N = geo.attributes.normal, n = GN + 1, d = .9; for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) { const x = pos[k * 3], z = pos[k * 3 + 2], v = V(T.h(x - d, z) - T.h(x + d, z), 2 * d, T.h(x, z - d) - T.h(x, z + d)).normalize(); N.setXYZ(k, v.x, v.y, v.z); } }
  // après terrassement : remet le sol, les arbres et les rochers à la bonne hauteur
  reland() {
    const T = this.T; for (const key in this.lands) { const g = this.lands[key].mesh.geometry, p = g.attributes.position, G = T.tiles[key]; let ch = false; for (let k = 0; k < G.length; k++) if (p.array[k * 3 + 1] !== G[k]) { p.array[k * 3 + 1] = G[k]; ch = true; } if (ch) { p.needsUpdate = true; g.computeVertexNormals(); this.edges(g); g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); } }
    for (const { L } of this.forests) for (const t of L) if (T.inside(t.x, t.z)) t.y = T.h(t.x, t.z); this.placeRocks(); this.skirts(); this.snowKey = '';
  }
  plantTrees() {
    const T = this.T, N = T.noise, want = this.small ? 2600 : 5200, L = []; let s = 7; const R = () => ((s = Math.imul(s, 48271) % 2147483647) & 0x7fffffff) / 2147483647;
    for (let t = 0; t < 40000 && L.length < want; t++) {
      const far = R() < .34, x = far ? (R() - .5) * 560 : (R() - .5) * 2 * (HALF - 1), z = far ? (R() - .5) * 480 + 10 : (R() - .5) * 2 * (HALF - 1), inn = Math.abs(x) < HALF && Math.abs(z) < HALF; if (far && inn) continue; const y = inn ? T.h(x, z) : T.f(x, z) - .4;
      const e = T.te(y), d = N(x * .025 + 11, z * .025) + .32 - Math.max(0, e - .3) * 1.7 + (Math.hypot(x, z - 100) < 60 ? -.12 : 0); if (R() > d * 1.5 || e > .72 || Math.hypot(x * .85, z - 98) < 27) continue;
      if (inn && T.slope(x, z) > .95) continue; L.push({ x, y, z, s: (.7 + R() * .75) * (1 - e * .35), r: R() * 6, v: R() });
    }
    this.addForest(L); this.placeTrees();
    this.plantRocks(R);
  }
  plantTile(c) {
    const T = this.T, N = T.noise, want = this.small ? 700 : 1700, L = [], R = makeRnd(c.x * 7 + c.z * 13 + 9001);
    for (let t = 0; t < 9000 && L.length < want; t++) { const x = c.x + (R() - .5) * 2 * (HALF - 1), z = c.z + (R() - .5) * 2 * (HALF - 1), y = T.h(x, z), e = T.te(y), d = N(x * .025 + 11, z * .025) + .3 - Math.max(0, e - .3) * 1.5; if (R() > d * 1.5 || e > .8 || T.slope(x, z) > .95) continue; L.push({ x, y, z, s: (.7 + R() * .75) * (1 - e * .35), r: R() * 6, v: R() }); }
    if (L.length) this.addForest(L);
  }
  put(group, parts, x, y, z, ry = 0, mat = this.mat) { const g = new T3.Group(); const m = new T3.Mesh(merged(parts[0]), mat); m.castShadow = m.receiveShadow = true; g.add(m); if (parts[1].length) g.add(new T3.Mesh(merged(parts[1]), this.glow)); g.position.set(x, y, z); g.rotation.y = ry; group.add(g); return g; }
  // ---------- pistes et remontées ----------
  rebuild(G) {
    this.G = G; this.syncTiles(); this.unseat(); this.clear(this.net); this.movers = []; this.cannonPts = []; this.placeTrees(G); this.paintPistes(G); const T = this.T;
    for (const l of G.lifts) this.buildLift(l); for (const b of G.builds) this.buildBuild(b);
    this.buildPoles(G); this.buildEdges(G); this.buildPark(G); this.arrows(G);
    this.makeTags(G);
  }
  paintPistes(G) {
    for (const l of Object.values(this.lands)) this.paintTile(G, l);
  }
  paintTile(G0, { tex, map, c }) {
    const near = p => p.bb[1] > c.x - HALF - 8 && p.bb[0] < c.x + HALF + 8 && p.bb[3] > c.z - HALF - 8 && p.bb[2] < c.z + HALF + 8, G = { lifts: G0.lifts, pistes: G0.pistes.filter(near), foot: o => G0.foot(o), pdepth: p => G0.pdepth(p) };
    const x = tex.getContext('2d'), S = tex.width / (2 * HALF), u = v => (v + HALF) * S; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, tex.width, tex.width); x.setTransform(1, 0, 0, 1, -c.x * S, -c.z * S); x.lineCap = x.lineJoin = 'round';
    for (const l of G.lifts) { x.strokeStyle = 'rgba(236,243,252,.55)'; x.lineWidth = 3.6 * S; x.beginPath(); x.moveTo(u(l.a.x), u(l.a.z)); x.lineTo(u(l.b.x), u(l.b.z)); x.stroke(); }
    for (const o of [...G.lifts, ...G.pistes]) if (o.link) { const e = G.foot(o); for (const [c, w] of [['rgba(176,192,212,.75)', 2.6], ['#e3eaf3', 1.9], ['rgba(170,186,206,.5)', .5]]) { x.strokeStyle = c; x.lineWidth = w * S; x.beginPath(); x.moveTo(u(e.x), u(e.z)); x.lineTo(u(VILLAGE.x), u(VILLAGE.z)); x.stroke(); } }
    const path = (p, off = 0) => { x.beginPath(); p.s.forEach((s, i) => { const a = p.s[Math.max(0, i - 1)], b = p.s[Math.min(p.s.length - 1, i + 1)], L = dist(a, b) || 1, X = u(s.x - (b.z - a.z) / L * off), Z = u(s.z + (b.x - a.x) / L * off); i ? x.lineTo(X, Z) : x.moveTo(X, Z); }); x.stroke(); };
    for (const p of G.pistes) { x.globalAlpha = .5; x.strokeStyle = '#b9cbe2'; x.lineWidth = (p.flat ? 10.2 : 7.5) * S; path(p); }
    x.globalAlpha = 1; for (const p of G.pistes) {
      const d = G.pdepth(p), bad = d < 15; x.strokeStyle = bad ? '#b7a783' : p.why ? '#dbe4ef' : '#eef4fc'; x.lineWidth = (p.flat ? 9.6 : 6.9) * S; path(p);
      if (p.q > .4 && !bad) { x.strokeStyle = `rgba(138,166,204,${.6 * (p.q - .3)})`; x.lineWidth = .15 * S; const hw = p.flat ? 4.1 : 2.7; for (let k = -hw; k <= hw + .1; k += .34) path(p, k); }
      if (p.q < .6 || bad) { x.fillStyle = bad ? 'rgba(120,100,60,.5)' : 'rgba(150,172,200,.5)'; for (let i = 0; i < p.s.length; i++) for (let k = 0; k < 3; k++) { const s = p.s[i], r = Math.sin(i * 12.9 + k * 78.2) * 43758.5, f = r - Math.floor(r); if (f > (bad ? .2 : p.q + .1)) { x.beginPath(); x.ellipse(u(s.x + (f * 7 % 1 - .5) * 5), u(s.z + (f * 13 % 1 - .5) * 5), (.3 + f * .5) * S, .3 * S, f * 3, 0, 7); x.fill(); } } }
    } map.needsUpdate = true;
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
    const m = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, side: T3.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 2; this.chevM = m.material; this.net.add(m); this.chev = idx.length / 24;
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
    if (B.length) { const im = new T3.InstancedMesh(new T3.SphereGeometry(1, 12, 6, 0, 6.2832, 0, 1.6), new T3.MeshLambertMaterial({ color: '#e6eefa' }), B.length); o.rotation.set(0, 0, 0); B.forEach((q, i) => { o.position.set(q.x, q.y - .1, q.z); o.rotation.y = q.hd; o.scale.set(1.3, .5, 1.12); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.net.add(im); }
  }
  tag(text, bg, x, y, z, ref, group = this.tags, lv = 1) {
    const c = document.createElement('canvas'), k = c.getContext('2d'), F = '600 30px Geist,"Segoe UI",Roboto,sans-serif', H = 66; k.font = F; const w = Math.ceil(k.measureText(text).width) + 48; c.width = w; c.height = H; k.font = F; k.fillStyle = bg; k.shadowColor = 'rgba(12,28,40,.45)'; k.shadowBlur = 5; k.shadowOffsetY = 2; k.beginPath(); k.roundRect ? k.roundRect(6, 4, w - 12, 46, 23) : k.rect(6, 4, w - 12, 46); k.moveTo(w / 2 - 8, 49); k.lineTo(w / 2 + 8, 49); k.lineTo(w / 2, 59); k.fill(); k.shadowColor = 'transparent'; k.fillStyle = '#fff'; k.fillText(text, 24, 38);
    const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false })); const h = this.small ? .036 : .028; s.scale.set(h * w / H, h, 1); s.center.set(.5, 0); s.position.set(x, y, z); s.renderOrder = 9; s.ref = ref; s.lv = lv; group.add(s);
  }
  makeTags(G) {
    this.clear(this.tags); this.tagT = 0; const W = o => o.why ? ` · ${o.why.toLowerCase()}` : '';
    for (const l of G.lifts) { const [lo, hi] = G.alts(l), c = l.why ? '#6b7280' : '#14252f'; this.tag(`${l.name} · ${metres(hi)}${W(l)}`, c, l.b.x, l.b.y + 6.5, l.b.z, l); this.tag(metres(lo), c, l.a.x, l.a.y + 5, l.a.z, l, this.tags, 3); }
    for (const p of G.pistes) { const s = p.s[Math.floor(p.s.length * .42)]; this.tag(p.name + W(p), p.why ? '#6b7280' : pcol(p), s.x, s.y + 2.5, s.z, p, this.tags, 2); }
    for (const b of G.builds) if (b.type === 'hameau') this.tag(b.name, '#7a4b2c', b.x, b.y + 13, b.z, b);
    for (const b of G.builds) if (b.type === 'resto' && b.hub < 0) this.tag('Restaurant isolé', '#6b7280', b.x, b.y + 7, b.z, b);
  }
  // ---------- aperçu de construction ----------
  strip(s, w, colf, op = .8) {
    const P = [], K = [], I = [], T = this.T; s.forEach((p, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], L = dist(a, b) || 1, nx = -(b.z - a.z) / L * w, nz = (b.x - a.x) / L * w, c = C(colf(p)); for (const k of [-1, 0, 1]) { const x = p.x + nx * k, z = p.z + nz * k; P.push(x, T.h(x, z) + .5, z); K.push(c.r, c.g, c.b); } if (i) { const q = i * 3; for (const o of [0, 1]) I.push(q - 3 + o, q - 2 + o, q + o, q - 2 + o, q + 1 + o, q + o); } });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(K, 3)); g.setIndex(I); return new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, toneMapped: false, side: T3.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  }
  dot(p, c, r = 1.1) { const m = new T3.Mesh(new T3.SphereGeometry(r, 14, 10), new T3.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, toneMapped: false })); m.renderOrder = 8; m.position.set(p.x, this.T.h(p.x, p.z) + .6, p.z); this.ghost.add(m); }
  ring(p, r, c) { const s = []; for (let i = 0; i <= 40; i++) s.push({ x: p.x + Math.cos(i / 20 * Math.PI) * r, z: p.z + Math.sin(i / 20 * Math.PI) * r }); this.ghost.add(this.strip(s, .35, () => c, .95)); }
  ghostPiste(pts, e, snap, flat) { this.clear(this.ghost); this.ring(VILLAGE, VILLAGE.r, '#1c9a55'); if (e && e.s.length > 1) this.ghost.add(this.strip(e.s, flat ? 5 : 3.4, p => p.up ? '#ffb300' : flat ? FLAT.color : DIFFS[DIFFS.findIndex(d => p.g <= d.max)].color)); pts.forEach(p => this.dot(p, '#fff')); if (snap) this.ring(snap, 4, '#ffcf33'); }
  ghostLift(e, a, snap) { this.clear(this.ghost); this.ring(VILLAGE, VILLAGE.r, '#1c9a55'); if (e) { const c = e.err ? '#e0342b' : '#14252f', K = []; e.P.forEach((p, i) => { K.push([cyl(.25, .35, p.y - p.gy, 7), c, p.x, (p.y + p.gy) / 2, p.z]); if (i) { const q = e.P[i - 1], L = p.d - q.d, b = box(.4, .3, L); b.rotateX(-Math.asin((p.y - q.y) / L)); K.push([b, c, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, Math.atan2(p.x - q.x, p.z - q.z)]); } }); this.ghost.add(new T3.Mesh(merged(K), this.mat)); this.dot(e.a, c, 1.5); this.dot(e.b, c, 1.5); const alt = q => metres(this.T.alt(this.T.h(q.x, q.z))); this.tag('Bas · ' + alt(e.a), c, e.a.x, e.a.y + 4, e.a.z, null, this.ghost); this.tag('Haut · ' + alt(e.b), c, e.b.x, e.b.y + 4, e.b.z, null, this.ghost); } else if (a) this.dot(a, '#14252f', 1.5); if (snap) this.ring(snap, 4, '#ffcf33'); }
  ghostEarth(p, r, ok) { this.clear(this.ghost); if (p) { this.ring(p, r, ok ? '#ffcf33' : '#e0342b'); this.ring(p, r * .4, ok ? '#ffcf33' : '#e0342b'); } }
  ghostBuild(p, ok, r = 5) { this.clear(this.ghost); if (p) { this.ring(p, r, ok ? '#1c9a55' : '#e0342b'); this.dot(p, ok ? '#1c9a55' : '#e0342b', 1.4); } }
  ghostLink(w, from) {
    if (!w) { this.clear(this.ghost); if (from) this.ring(from, 4, '#ffcf33'); return; } if (w.kind === 'lift') return this.ghostLift(w.e, w.a, null);
    this.ghostPiste([w.pts[0], w.pts[w.pts.length - 1]], w.e, null, w.flat); if (w.grade) this.ghost.add(this.strip(w.e.s, 15, () => '#ffcf33', .3));
  }
  ghostZones(list, on) { this.clear(this.ghost); for (const z of list) { const c = zoneXZ(z.key), r = HALF - 3, s = []; for (const [a, b, d, e] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let i = 0; i < 40; i++) s.push({ x: c.x + r * lerp(a, d, i / 40), z: c.z + r * lerp(b, e, i / 40) }); s.push({ ...s[0] }); const y = z.key === on; this.ghost.add(this.strip(s, y ? 2.4 : 1.3, () => (y ? '#d9342b' : '#ffcf33'), .95)); this.tag(z.name, y ? '#d9342b' : '#14252f', c.x, this.T.h(c.x, c.z) + 12, c.z, null, this.ghost); } }
  select(o) { this.focus = o; this.tagT = 0; this.clear(this.ghost); if (!o) return; if (o.s) this.ghost.add(this.strip(o.s, 4.6, () => '#ffcf33', .45)); else if (o.P) { this.ring(o.a, 6, '#ffcf33'); this.ring(o.b, 6, '#ffcf33'); } else this.ring(o, 7, '#ffcf33'); }
  // ---------- flocons (skieurs et sièges : skiers.js) ----------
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
    if (G) { this.paintSnow(G.depth); this.vehicles(G, run); this.people(G); this.nightWork(G, dt * run); } else { this.noPeople(); this.gr.count = this.gl.count = 0; this.cs.visible = false; }
    this.light(tm, w, dt); this.camera(dt, G); this.detail(dt); this.declutter(dt); this.tune(); const u = this.fl.material.uniforms, fall = w.W.snow ? 1 : 0, rain = w.id === 'pluie' && w.temp > 1 ? 1 : 0; u.t.value = now; u.w.value += (w.wind * .22 - u.w.value) * .01; u.c.value.copy(this.cam.position); u.rain.value = rain; u.o.value += (fall * (rain ? .4 : .85) - u.o.value) * Math.min(1, dt * 1.5); this.fl.visible = u.o.value > .02;
    this.tags.visible = this.tagsOn && !this.ride && !this.bare; this.sky.position.copy(this.cam.position); this.r.render(this.scene, this.cam);
  }
  camera(dt, G) {
    if (this.ride) { const r = this.ride, L = r.o.len; r.d += dt * r.v; if (r.d >= L - 1 || !G || !(r.o.s ? G.pistes : G.lifts).includes(r.o)) { this.ride = null; this.onRide && this.onRide(false); return; }
      const P = r.o.s || r.o.P, a = along(P, r.d), b = along(P, Math.min(L, r.d + 9)), pi = !!r.o.s, y = pi ? this.T.h(a.x, a.z) + 2.6 + (r.o.park ? parkY(r.o, r.d).y : 0) : a.y - .6, lat = pi ? Math.sin(r.d * .22) * 1.6 : 0, hd = Math.atan2(b.x - a.x, b.z - a.z), p = V(a.x + Math.cos(hd) * lat, y, a.z - Math.sin(hd) * lat), k = 1 - Math.exp(-dt * 6); if (!r.p) { r.p = p.clone(); r.l = V(b.x, b.y + 1.6, b.z); } r.p.lerp(p, k); r.l.lerp(V(b.x, (pi ? this.T.h(b.x, b.z) + 1.5 : b.y - 1), b.z), k * .7); r.p.y = Math.max(r.p.y, this.T.h(r.p.x, r.p.z) + 1.4); this.cam.position.copy(r.p); this.cam.up.set(pi ? Math.cos(r.d * .22) * .06 : 0, 1, 0); this.cam.lookAt(r.l); this.cam.up.set(0, 1, 0); this.view.x = a.x; this.view.z = a.z; return; }
    const g = this.goal, v = this.view, k = 1 - Math.exp(-dt * (this.soft || 9)); const B = this.box; g.x = clamp(g.x, B[0], B[1]); g.z = clamp(g.z, B[2], B[3]); g.dist = clamp(g.dist, 22, B[1] - B[0] > 270 || B[2] < -HALF || this.wide ? 620 : 420); g.pitch = clamp(g.pitch, .12, 1.45); g.y = this.T.h(g.x, g.z); for (const q in g) v[q] += (g[q] - v[q]) * k;
    const c = Math.cos(v.pitch) * v.dist, x = v.x + Math.sin(v.yaw) * c, z = v.z + Math.cos(v.yaw) * c, gy = this.T.h(x, z); this.cam.position.set(x, Math.max(v.y + Math.sin(v.pitch) * v.dist, gy + 4), z); this.cam.lookAt(v.x, v.y, v.z);
  }
  startRide(o) { this.ride = { o, d: 0, v: o.s ? 13 : 7 }; this.onRide && this.onRide(true); }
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
    if (this.tagsOn) for (const s of this.tags.children) { if (!s.visible) continue; const q = this.screen(s.position.x, s.position.y, s.position.z); const h = s.scale.y / (2 * Math.tan(this.cam.fov * Math.PI / 360)) * innerHeight, w = h * s.scale.x / s.scale.y; if (q && Math.abs(q.x - px) < w / 2 && py < q.y + 3 && py > q.y - h - 3) return s.ref; }
    for (const b of G.builds) t(b, b.x, b.y + 2, b.z, b.type === 'hameau' ? 30 : 14); for (const l of G.lifts) { t(l, l.a.x, l.a.y + 2, l.a.z, 10); t(l, l.b.x, l.b.y + 2, l.b.z, 10); for (let d = 0; d < l.len; d += 3) { const q = along(l.P, d); t(l, q.x, q.y, q.z); } } for (const p of G.pistes) for (const s of p.s) t(p, s.x, s.y, s.z); return best;
  }
}
