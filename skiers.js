// Skieurs et surfeurs : corps articulés, postures mélangées sur la carte graphique, tenues variées, passagers assis sur les sièges.
// Repère du personnage : z vers l'avant, y vers le haut, x vers sa gauche. Un adulte mesure environ 1,8 unité.
const FIGURE = (() => {
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a) || 1e-6, unit = a => a.map(v => v / len(a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // articulation à deux segments : position du genou ou du coude
  function joint(a, b, l1, l2, dir) { const d = sub(b, a), L = Math.min(len(d), l1 + l2 - .002), u = unit(d), k = clamp((L * L + l1 * l1 - l2 * l2) / (2 * L), -l1, l1), n = unit(sub(dir, u.map(v => v * dot(dir, u)))); return [add(add(a, u, k), n, Math.sqrt(Math.max(0, l1 * l1 - k * k))), add(a, u, L)]; }
  // couleurs : 0 fixe, 1 veste, 2 pantalon, 3 casque, 4 skis, 5 peau, 6 empiècement
  function build(pose, lod, board) {
    const pos = [], idx = [], slot = [], col = [], hi = !lod;
    // tube passant par des anneaux [centre, demi-largeur, demi-profondeur]
    const loft = (R, side, n, sl, c = '#fff') => {
      const b0 = pos.length / 3, k = C(c), vert = p => { pos.push(...p); slot.push(sl); col.push(k.r, k.g, k.b); };
      R.forEach(([p, rx, rz], i) => { const t = unit(sub(R[Math.min(R.length - 1, i + 1)][0], R[Math.max(0, i - 1)][0])), s = unit(sub(side, t.map(v => v * dot(side, t)))), f = cross(s, t); for (let j = 0; j < n; j++) { const a = (j + .5) / n * 6.2832; vert(add(add(p, s, Math.cos(a) * rx), f, Math.sin(a) * rz)); } });
      for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const a = b0 + i * n + j, b = b0 + i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
      vert(R[0][0]); vert(R[R.length - 1][0]); const e = b0 + R.length * n; for (let j = 0; j < n; j++) { const q = (j + 1) % n, l = b0 + (R.length - 1) * n; idx.push(e, b0 + j, b0 + q, e + 1, l + q, l + j); }
    };
    const N = hi ? 8 : 5, S = hi ? 6 : 4, P = pose, fy = P.face || 0, L = [Math.cos(fy), 0, -Math.sin(fy)], F = [Math.sin(fy), 0, Math.cos(fy)], up = unit(add(add([0, 1, 0], F, Math.tan(P.fwd || 0)), L, P.side || 0)), H = P.hip, sh = add(H, up, .5), sl = unit(sub(L, up.map(v => v * dot(L, up))));
    // buste et col
    loft([[add(H, up, -.1), .13, .11], [add(H, up, -.03), .185, .14], [add(H, up, .14), .165, .125], [add(H, up, .34), .205, .15], [add(H, up, .47), .19, .13], [add(H, up, .54), .085, .085]].filter((_, i) => hi || i % 2 || i === 4), sl, N, 1);
    if (hi) loft([[add(H, up, .3), .214, .156], [add(H, up, .4), .212, .152]], sl, N, 6);
    // tête, casque, masque
    const hf = unit(P.look || add(F, [0, -.1, 0])), hu = unit(add(mix(up, [0, 1, 0], .75), hf, -dot(hf, mix(up, [0, 1, 0], .75)))), hs = cross(hu, hf), hc = add(add(sh, up, .13), F, .03), at = (u, f) => add(add(hc, hu, u), hf, f);
    if (hi) { loft([[at(-.09, .015), .055, .06], [at(-.05, .015), .085, .1], [at(.02, .012), .105, .118], [at(.09, .005), .1, .11]], hs, N, 5); loft([[at(-.03, -.045), .112, .095], [at(.055, -.02), .134, .142], [at(.12, -.01), .128, .148], [at(.18, -.012), .09, .105], [at(.205, -.015), .03, .04]], hs, N, 3); loft([[at(.005, .06), .092, .075], [at(.065, .05), .1, .098]], hs, N, 0, '#1b2230'); loft([[at(.018, .078), .07, .072], [at(.056, .072), .074, .08]], hs, N, 0, '#e08a2c'); }
    else { loft([[at(-.09, .02), .07, .08], [at(.05, .02), .1, .12]], hs, N, 5); loft([[at(.03, -.01), .13, .145], [at(.13, -.01), .12, .14], [at(.2, -.01), .04, .05]], hs, N, 3); }
    // jambes, chaussures
    [1, -1].forEach((s, i) => {
      const f = P.feet[i], ya = f.yaw || 0, fd = [Math.sin(ya), -(f.pitch || 0), Math.cos(ya)], ank = [f.x, f.y + .16, f.z], hip = add(H, sl, .095 * s), kd = P.knee ? P.knee[i] : add(F, L, .12 * s), [kn, an] = joint(hip, ank, .43, .42, kd);
      loft(hi ? [[hip, .098, .11], [mix(hip, kn, .5), .088, .098], [kn, .072, .08], [mix(kn, an, .5), .078, .082], [an, .078, .084]] : [[hip, .095, .105], [kn, .075, .082], [an, .078, .084]], sl, S, 2);
      const fs = unit(cross([0, 1, 0], fd)), bt = add(an, [0, -.02, 0]); loft([[add(add(bt, fd, -.09), [0, -.06, 0]), .058, .085], [add(add(bt, fd, .06), [0, -.075, 0]), .062, .07], [add(add(bt, fd, .16), [0, -.1, 0]), .05, .04]], fs, S, 0, '#20242c');
      if (hi) loft([[add(an, [0, .06, 0]), .074, .078], [add(an, [0, -.09, 0]), .07, .078]], fs, S, 0, '#2c323d');
      // ski : patins fins, spatule relevée, incliné sur la carre
      if (!board) { const rl = f.roll || 0, sd = unit(add(fs, [0, 1, 0], Math.tan(rl))), b = [an[0], an[1] - .15, an[2]], q = (d, u) => add(add(b, fd, d), [0, u, 0]); loft([[q(-.68, .012), .038, .01], [q(-.3, 0), .036, .013], [q(.3, 0), .036, .013], [q(.66, .012), .046, .011], [q(.8, .06), .034, .009], [q(.86, .11), .012, .006]].filter((_, i) => hi || i !== 1 && i !== 5), sd, 4, 4); }
    });
    if (board) { const b = P.deck || { y: .03, roll: 0 }, sd = unit([1, Math.tan(b.roll || 0), 0]), q = (d, u) => [b.x || 0, b.y + u - (b.pitch || 0) * d, d + (b.z || 0)]; loft([[q(-.76, .09), .05, .008], [q(-.66, .03), .115, .012], [q(-.3, 0), .118, .014], [q(.3, 0), .118, .014], [q(.66, .03), .115, .012], [q(.76, .09), .05, .008]], sd, 4, 4); }
    // bras, gants, bâtons
    [1, -1].forEach((s, i) => {
      const a = add(add(sh, sl, .2 * s), up, -.06), [el, w] = joint(a, P.hands[i], .29, .28, add(add(L.map(v => v * s), F, -.7), [0, -.6, 0]));
      loft(hi ? [[add(a, up, .045), .055, .055], [a, .076, .078], [mix(a, el, .5), .066, .068], [el, .058, .06], [w, .046, .05]] : [[add(a, up, .03), .075, .075], [el, .06, .062], [w, .048, .05]], F, S, 1);
      const o = unit(sub(w, el)); loft([[add(w, o, -.02), .05, .05], [add(w, o, .05), .056, .052], [add(w, o, .12), .03, .03]], F, S, 0, '#242832');
      if (!board) { const h = add(w, o, .05), t = P.tips[i], u = unit(sub(t, h)), e = add(h, u, .98); loft([[add(h, u, -.1), .02, .02], [add(h, u, .02), .013, .013], [e, .009, .009]], [1, 0, .01], 3, 0, '#59616d'); if (hi) loft([[add(h, u, .87), .05, .05], [add(h, u, .885), .045, .045]], [1, 0, .01], 5, 0, '#2a2f38'); }
    });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(col, 3)); g.setAttribute('aSlot', new T3.Float32BufferAttribute(slot, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const both = (x, y, z, o = {}) => [{ x, y, z, ...o, yaw: o.yaw || 0 }, { x: -x, y, z, ...o, yaw: -(o.yaw || 0) }], two = (x, y, z) => [[x, y, z], [-x, y, z]], flip = p => ({ ...p, hip: [-p.hip[0], p.hip[1], p.hip[2]], side: -(p.side || 0), feet: [p.feet[1], p.feet[0]].map(f => ({ ...f, x: -f.x, yaw: -(f.yaw || 0), roll: -(f.roll || 0) })), hands: [p.hands[1], p.hands[0]].map(h => [-h[0], h[1], h[2]]), tips: [p.tips[1], p.tips[0]].map(h => [-h[0], h[1], h[2]]) });
  // virage à gauche : hanches vers l'intérieur, jambe extérieure tendue, buste redressé, skis sur la carre
  const left = { hip: [.2, .68, -.1], fwd: .52, side: -.32, feet: [{ x: .15, y: 0, z: .1, roll: -.42 }, { x: -.17, y: 0, z: -.04, roll: -.42 }], hands: [[.42, .84, .36], [-.36, .84, .3]], tips: [[.5, .1, -.3], [-.62, .16, -.42]] };
  // postures dans l'ordre : debout, glisse, virage gauche, virage droite, chasse-neige, assis, saut, poussée bras devant, poussée bras derrière, tiré par la perche, chute
  const SKI = [
    { hip: [0, .97, -.02], fwd: .06, feet: both(.12, 0, 0), hands: two(.31, .86, .24), tips: two(.38, 0, .36) },
    { hip: [0, .76, -.14], fwd: .56, feet: both(.13, 0, 0), hands: two(.35, .84, .34), tips: two(.46, .2, -.5) },
    left, flip(left),
    { hip: [0, .8, -.16], fwd: .4, feet: both(.33, 0, .02, { yaw: -.36 }).map((f, i) => ({ ...f, roll: i ? -.18 : .18 })), hands: two(.42, .86, .32), tips: two(.62, .16, -.4) },
    { hip: [0, .57, 0], fwd: -.1, feet: both(.12, .02, .46, { pitch: .16 }), hands: two(.2, .86, .36), tips: two(.24, .1, .9) },
    { hip: [0, .78, -.1], fwd: .75, feet: both(.12, .2, .04, { pitch: -.05 }), hands: [[.5, .95, .2], [-.24, .5, .22]], tips: [[.9, .7, -.5], [-.6, .4, -.7]] },
    { hip: [0, .92, 0], fwd: .3, feet: both(.12, 0, 0), hands: two(.28, 1.16, .5), tips: two(.34, 0, .42) },
    { hip: [0, .76, -.12], fwd: .85, feet: both(.12, 0, 0), hands: two(.33, .72, -.16), tips: two(.4, .05, -.95) },
    { hip: [0, .9, -.12], fwd: -.06, feet: both(.12, 0, .04), hands: [[.12, .98, .3], [-.12, .94, .3]], tips: [[.4, .3, -.4], [-.4, .3, -.4]] },
    { hip: [.12, .16, -.28], fwd: -.3, side: .3, feet: [{ x: .2, y: .02, z: .42, yaw: .5 }, { x: -.2, y: .04, z: .3, yaw: -.6 }], hands: [[.5, .1, -.4], [-.42, .5, 0]], tips: [[1.1, .03, -.9], [-1, .1, -.7]] },
  ];
  // surf : corps de profil, regard vers l'aval
  const F0 = -1.25, bf = (y = 0, z = .27) => [{ x: 0, y, z, yaw: -1.2 }, { x: 0, y, z: -z, yaw: -1.8 }], see = [-.25, -.12, 1], bk = [[-1, 0, .35], [-1, 0, -.35]], surf = (o) => ({ face: F0, look: see, feet: bf(), knee: bk, ...o });
  const BOARD = [
    surf({ hip: [.03, .95, 0], fwd: .05, hands: [[-.12, .8, .3], [-.12, .8, -.3]] }),
    surf({ hip: [.06, .76, -.02], fwd: .32, hands: [[-.2, .86, .46], [-.12, .82, -.46]] }),
    surf({ hip: [.3, .66, -.02], fwd: .42, feet: bf(.02), hands: [[-.1, .84, .5], [.1, .9, -.52]], deck: { y: .05, roll: -.45 } }),
    surf({ hip: [-.2, .68, -.02], fwd: .05, feet: bf(.02), hands: [[-.35, .74, .5], [-.3, .86, -.52]], deck: { y: .05, roll: .45 } }),
    surf({ hip: [.16, .74, 0], fwd: .4, hands: [[-.2, .92, .52], [-.1, .9, -.52]], deck: { y: .04, roll: -.2 } }),
    { hip: [0, .57, 0], fwd: -.1, feet: both(.06, .02, .44, { pitch: .16 }), hands: two(.22, .72, .3), deck: { y: -.02, z: .5, pitch: .16 } },
    surf({ hip: [.04, .72, 0], fwd: .5, feet: bf(.2), hands: [[-.14, .38, .12], [.2, 1.25, -.5]], deck: { y: .22 } }),
    surf({ hip: [.04, .88, .06], fwd: .15, hands: [[-.2, .84, .4], [-.12, .8, -.3]] }),
    surf({ hip: [.05, .8, -.06], fwd: .3, hands: [[-.15, .84, .3], [-.12, .8, -.46]] }),
    surf({ hip: [.03, .88, -.08], fwd: .05, hands: [[-.02, .95, .34], [-.12, .8, -.3]] }),
    { hip: [0, .16, -.3], fwd: -.25, feet: both(.2, .03, .34, { yaw: .1 }), hands: [[.4, .08, -.5], [-.4, .08, -.5]], look: [0, .1, 1], deck: { y: .05, z: .36 } },
  ];
  // range toutes les postures dans une texture : position puis normale, une ligne chacune
  function pack(list, lod, board) {
    const G = list.map(p => build(p, lod, board)), n = G[0].attributes.position.count, d = new Float32Array(n * list.length * 2 * 4);
    G.forEach((g, k) => ['position', 'normal'].forEach((q, r) => { const a = g.attributes[q].array; for (let i = 0; i < n; i++) d.set([a[i * 3], a[i * 3 + 1], a[i * 3 + 2], 0], ((k * 2 + r) * n + i) * 4); }));
    const tex = new T3.DataTexture(d, n, list.length * 2, T3.RGBAFormat, T3.FloatType); tex.needsUpdate = true; const g = G[0]; g.setAttribute('aIdx', new T3.Float32BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); return { g, tex };
  }
  return { SKI, BOARD, pack };
})();

Object.assign(World.prototype, {
  initSkiers() {
    const J = ['#c8372d', '#1f4e8c', '#e2a21b', '#1d7a5f', '#23272f', '#d9dee4', '#6a3f86', '#e0662a', '#2b8fb8', '#8f1f3a', '#5d6b4a', '#d65f8c'], P = ['#23272f', '#2f3640', '#3d4a5c', '#6b6458', '#1f3557', '#8c8f94', '#4a3b33', '#b9b4a8'], H = ['#1d2026', '#f1f3f5', '#3b4048', '#b7312a', '#2a5ea8', '#8b949e', '#d9b23a', '#2f7a68'], K = ['#d8322b', '#1c1f26', '#f2c230', '#2a6fc9', '#eceff2', '#1f9a6a'], sk = ['#f0c6a2', '#d99f74', '#a86b45', '#6d432c'], pal = [...J, ...P, ...H, ...K, ...sk].map(c => { const q = C(c); return V(q.r, q.g, q.b); });
    this.looks = { J: J.length, P: P.length, H: H.length, K: K.length }; const o1 = J.length, o2 = o1 + P.length, o3 = o2 + H.length, o4 = o3 + K.length;
    const make = (list, lod, board, max) => {
      const { g, tex } = FIGURE.pack(list, lod, board), at = n => { const a = new T3.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T3.DynamicDrawUsage); g.setAttribute(n, a); return a; }, pose = at('aPose'), look = at('aLook');
      const patch = s => { s.uniforms.uPose = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aIdx;attribute vec4 aPose;uniform highp sampler2D uPose;\nvec3 posed(int r){int i=int(aIdx+.5);return mix(texelFetch(uPose,ivec2(i,int(aPose.x+.5)*2+r),0).xyz,texelFetch(uPose,ivec2(i,int(aPose.y+.5)*2+r),0).xyz,aPose.z);}').replace('#include <begin_vertex>', 'vec3 transformed=posed(0);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(posed(1));'); };
      const mat = new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide }); mat.onBeforeCompile = s => { patch(s); s.uniforms.uPal = { value: pal }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aSlot;attribute vec4 aLook;uniform vec3 uPal[${pal.length}];`).replace('#include <color_vertex>', `#include <color_vertex>
        {int q=int(aSlot+.5);float j=floor(aLook.x),a=floor(aLook.x*100.+.5)-j*100.;if(q==1)vColor=uPal[int(j)];if(q==6)vColor=uPal[int(a)];if(q==2)vColor=uPal[${o1}+int(aLook.y)];if(q==3)vColor=uPal[${o2}+int(aLook.z)];if(q==4)vColor=uPal[${o3}+int(aLook.w)];if(q==5)vColor=uPal[${o4}+int(fract(aLook.w)*4.)];}`); }; mat.customProgramCacheKey = () => 'skieur';
      const dep = new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking }); dep.onBeforeCompile = patch; dep.customProgramCacheKey = () => 'skieur-ombre';
      const m = new T3.InstancedMesh(g, mat, max); m.customDepthMaterial = dep; m.castShadow = true; m.frustumCulled = false; m.count = 0; this.scene.add(m); return { m, pose, look, max, n: 0 };
    };
    this.nearMax = this.small ? 70 : 160; this.fig = [make(FIGURE.SKI, 0, false, this.nearMax), make(FIGURE.SKI, 1, false, 700), make(FIGURE.BOARD, 0, true, 60), make(FIGURE.BOARD, 1, true, 250)];
    this.o = new T3.Object3D(); this.o.rotation.order = 'YXZ';
    // gerbes de neige dans les virages
    const n = this.spN = this.small ? 160 : 360, sg = new T3.BufferGeometry(); sg.setAttribute('position', new T3.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); this.sp = new T3.Points(sg, new T3.PointsMaterial({ color: '#ffffff', size: .22, transparent: true, opacity: .75, depthWrite: false })); this.sp.frustumCulled = false; this.spV = Array.from({ length: n }, () => ({ t: 0, x: 0, y: 0, z: 0 })); this.spI = 0; this.scene.add(this.sp);
    this.gr = new T3.InstancedMesh(merged([[box(2.1, .7, 3), '#d9342b', 0, .85, 0], [box(1.7, 1, 1.2), '#d9342b', 0, 1.6, .5], [box(1.74, .6, 1.24), '#26303c', 0, 1.75, .5], [box(.55, .8, 3.3), '#23272e', -1.15, .45, 0], [box(.55, .8, 3.3), '#23272e', 1.15, .45, 0], [box(3.4, .8, .2), '#ffcf33', 0, .5, 2.1], [box(3, .3, 1), '#444', 0, .3, -2.1]]), this.mat, 8); this.gr.frustumCulled = false; this.gr.count = 0; this.scene.add(this.gr);
    this.gl = new T3.InstancedMesh(new T3.SphereGeometry(.45, 8, 6), new T3.MeshBasicMaterial({ color: '#fff3c0' }), 8); this.gl.count = 0; this.gl.frustumCulled = false; this.scene.add(this.gl);
  },
  noPeople() { this.fig.forEach(f => f.m.count = 0); this.sp.visible = false; },
  // tenue et gabarit, tirés une fois pour toutes
  dress(a) {
    const r = Math.random, L = this.looks, j = Math.floor(r() * L.J), k = r() < .55 ? j : Math.floor(r() * L.J); a.board = a.s > 0 && r() < .24; a.kid = !a.s && r() < .3;
    a.look = [j + k / 100, Math.floor(r() * L.P), Math.floor(r() * L.H), Math.floor(r() * L.K) + Math.min(.95, r() ** 2)]; a.size = a.kid ? .66 + r() * .12 : .94 + r() * .1; a.beat = r() * 6.28; a.gap = .5 + r() * 1.7; a.turnA = r() * 1.6 - .8;
  },
  // place chaque passager sur un vrai siège, qu'il garde jusqu'en haut
  seat(a) {
    const v = this.lines.get(a.o); if (!v) return null; const L = a.o.len, st = 2 * L / v.n, at = i => { const d = (v.t + i * st) % (2 * L); return d > 2 * L - 3 * st ? d - 2 * L : d; };
    let q = a.seat; if (!q || q.v !== v || Math.abs(at(q.i) - a.d) > st * 3.2) {
      q = null; const i0 = Math.round((a.d - v.t) / st); for (const k of a.d < 2 ? [0, -1, -2, 1] : [0, 1, -1, 2, -2]) { const i = ((i0 + k) % v.n + v.n) % v.n, O = v.occ[i]; if (at(i) > a.d + st * 2.5) continue; const s = v.order.find(s => !O[s] || O[s].st !== 'lift' || O[s].seat !== O['q' + s]); if (s !== undefined) { q = { v, i, s }; O[s] = a; O['q' + s] = q; break; } } a.seat = q;
    } return q && { ...q, d: Math.min(L, at(q.i)) };
  },
  people(G) {
    const o = this.o, T = this.T, cam = this.cam.position, dt = Math.min(.1, this.dtg || .016), run = this.runNow || 0, far = this.view.dist > 160 && !this.ride ? 1.3 : 1.08, near = this.small ? 42 : 62, F = this.fig; F.forEach(f => f.n = 0); this.sp.visible = this.view.dist < 150 || !!this.ride;
    this.lines = new Map(this.movers.map(v => [v.l, v])); const ease = 1 - Math.exp(-dt * (5 + run * 1.2)), fade = Math.exp(-dt * (3.2 + run * .9));
    for (const a of G.agents) {
      if (!a.look) this.dress(a); if (a.st === 'resto') { a.px = undefined; continue; }
      let x = a.x, z = a.z, y, hd = a.hd, rx = 0, rz = 0, A = 0, B = 0, m = 0, sc = a.size * far, sit = false; const sn = this.clock * 1.4 + a.beat, S = a.st;
      const slope = k => { const s = Math.sin(hd), c = Math.cos(hd), e = .55; rx = -Math.atan((T.h(x + s * e, z + c * e) - T.h(x - s * e, z - c * e)) / (2 * e)) * k; rz = Math.atan((T.h(x + c * e, z - s * e) - T.h(x - c * e, z + s * e)) / (2 * e)) * k; };
      if (S === 'lift') {
        if (a.o.type === 'cabine') { a.px = undefined; continue; } const q = this.seat(a); if (!q) { a.px = undefined; continue; } const l = a.o, tk = l.type === 'teleski', side = (q.s - (q.v.seats - 1) / 2) * q.v.space, wait = q.d < .2, p = along(l.P, Math.max(0, q.d));
        x = p.x + l.nx + l.dz * side; z = p.z + l.nz - l.dx * side; hd = l.hd; sc = a.size * 1.02;
        if (tk || wait) { y = T.h(x, z); slope(1); if (tk && !wait) { A = B = 9; rx -= .05; x += l.dx * .24; z += l.dz * .24; } else m = 0; } else { const sw = this.swing(q.v, q.i, G); y = p.y - 1.66 - .5 * sc; x += Math.cos(l.hd) * sw * 1.7; A = B = 5; sit = true; rx = .05 * Math.sin(sn * .6); }
      } else {
        y = T.h(x, z); if (S === 'piste') {
          slope(1); const t = a.turn || 0, v = clamp((a.v || 0) / a.sp, 0, 1.4), g = Math.abs(t) * Math.min(1, v * 1.3);
          if (a.fall > 0) { A = B = 10; rz *= .5; } else if (a.rest > 0 && v < .25) { m = 0; rx *= .6; }
          else { const base = !a.s ? 4 : 1; A = base; B = t > 0 ? 2 : 3; m = a.s ? Math.min(1, g * 1.15) : g * .4; rz -= t * v * (.1 + a.s * .11); if (a.board) rz *= .85; }
          if (a.o.park) { const k = parkY(a.o, a.d); y += k.y; if (k.air) { rz = 0; const w = k.air * 6.283, c = a.col % 4; A = 1; B = 6; m = Math.min(1, Math.sin(k.air * 3.14) * 1.8); if (a.s === 2 && c === 0) { rx = -w; y += .8 * Math.sin(k.air * 3.14); } else if (a.s && c < 3) hd += w; else rx = -.1; } }
          if (v > .7 && a.s && Math.abs(t) > .75 && this.sp.visible && run && !(a.fall > 0) && Math.random() < .5) this.puff(x, y, z, hd, t);
        } else {
          if (S === 'hub') { x += Math.cos(a.beat) * a.gap; z += Math.sin(a.beat) * a.gap; y = T.h(x, z); }
          const moving = S === 'zone' || (a.go || 0) > .25; slope(moving ? 1 : .6);
          if (moving) { A = 7; B = 8; m = .5 - .5 * Math.cos(this.clock * 4.2 + a.beat); } else { A = 0; B = 1; m = .08 + .08 * Math.sin(sn); if (S === 'hub') hd += a.turnA; rz += .025 * Math.sin(sn * .5); }
        }
      }
      // aucun saut visible : tout écart brusque se résorbe en glissant
      if (a.px !== undefined) {
        const kind = S === 'lift' ? sit ? 2 : 1 : 0; if (kind !== a.kd || S !== a.st0) { a.ex = a.px - x; a.ey = a.py - y; a.ez = a.pz - z; if (Math.hypot(a.ex, a.ez) > 14) a.ex = a.ey = a.ez = 0; }
        a.ex *= fade; a.ey *= fade; a.ez *= fade; let dh = (hd - a.ph2) % 6.2832; if (dh > 3.1416) dh -= 6.2832; if (dh < -3.1416) dh += 6.2832; if (a.o && a.o.park && S === 'piste') a.ph2 = hd; else a.ph2 += dh * ease; if (Math.abs(rx) < 1.2) { a.prx += (rx - a.prx) * ease; a.prz += (rz - a.prz) * ease; } else { a.prx = rx; a.prz = rz; }
        if (a.pA !== A || a.pB !== B) { const keep = a.pB === B || a.pA === A; if (!keep || a.pA !== A) a.pm = a.pB === A ? 1 - a.pm : keep ? a.pm : m; if (a.pA === A && a.pB !== B) a.pm = 0; a.pA = A; a.pB = B; } a.pm += (m - a.pm) * Math.min(1, ease * 1.6);
      } else { a.ex = a.ey = a.ez = 0; a.ph2 = hd; a.prx = rx; a.prz = rz; a.pA = A; a.pB = B; a.pm = m; }
      a.kd = S === 'lift' ? sit ? 2 : 1 : 0; a.st0 = S; x += a.ex; y += a.ey; z += a.ez; a.px = x; a.py = y; a.pz = z;
      const D = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (this.ride && D < 2.4) continue; let f = F[(a.board ? 2 : 0) + (D < near ? 0 : 1)]; if (f.n >= f.max) f = F[(a.board ? 2 : 0) + 1]; if (f.n >= f.max) continue;
      o.scale.setScalar(sc); o.position.set(x, y + .02, z); o.rotation.set(a.prx, a.ph2, a.prz); o.updateMatrix(); const i = f.n++; f.m.setMatrixAt(i, o.matrix); f.pose.setXYZW(i, a.pA, a.pB, clamp(a.pm, 0, 1), 0); f.look.setXYZW(i, ...a.look);
    }
    for (const f of F) { f.m.count = f.n; f.m.instanceMatrix.needsUpdate = f.pose.needsUpdate = f.look.needsUpdate = true; } this.spray(dt * (run ? 1 : 0));
  },
  puff(x, y, z, hd, t) { for (let k = 0; k < 2; k++) { const i = this.spI = (this.spI + 1) % this.spN, v = this.spV[i], s = -Math.sign(t), r = Math.random; this.sp.geometry.attributes.position.setXYZ(i, x - Math.sin(hd) * .4 * r(), y + .06, z - Math.cos(hd) * .4 * r()); v.t = .55; v.x = Math.cos(hd) * s * (1.2 + r()) + r() - .5; v.y = 1 + r() * 1.3; v.z = -Math.sin(hd) * s * (1.2 + r()) + r() - .5; } },
  spray(dt) { const p = this.sp.geometry.attributes.position; if (!dt || !this.sp.visible) return; for (let i = 0; i < this.spN; i++) { const v = this.spV[i]; if (v.t <= 0) continue; v.t -= dt; v.y -= 5 * dt; if (v.t <= 0) p.setXYZ(i, 0, -999, 0); else p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt); } p.needsUpdate = true; },
  // balancement d'un siège, partagé avec ses passagers
  swing(v, i, G) { return v.l.type === 'teleski' ? 0 : Math.sin(this.clock * 1.3 + i * 1.7) * .03 * (1 + G.weather().wind / 25); },
  vehicles(G, run) {
    this.runNow = run; const o = this.o; o.scale.setScalar(1); for (const v of this.movers) { const l = v.l, L = l.len; if (l.on) v.t = (v.t + LIFTS[l.type].speed * run * this.dtg) % (2 * L); const tk = l.type === 'teleski';
      for (let i = 0; i < v.n; i++) { const d = (v.t + i * 2 * L / v.n) % (2 * L), up = d < L, p = along(l.P, up ? d : 2 * L - d), s = up ? 1 : -1, x = p.x + l.nx * s, z = p.z + l.nz * s; let k = 1; if (tk && up) { const O = v.occ[i]; if (v.order.some(q => O[q] && O[q].st === 'lift' && O[q].seat === O['q' + q])) k = clamp((p.y - this.T.h(x, z) - .85) / 1.5, .4, 4); } o.scale.set(1, k, 1); o.position.set(x, p.y, z); o.rotation.set(0, l.hd + (up ? 0 : Math.PI), this.swing(v, i, G)); o.updateMatrix(); v.im.setMatrixAt(i, o.matrix); } v.im.instanceMatrix.needsUpdate = true; } o.scale.setScalar(1);
    const f = clamp(G.agents.length * (G.aw || 1) / (G.cars() * 2), 0, 1); G.builds.forEach(b => b.cars && b.cars.forEach((c, i) => c.visible = i < f * 10 + (G.agents.length ? 1 : 0)));
  },
});
