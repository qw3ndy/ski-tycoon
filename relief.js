// Relief réel : lit les altitudes ouvertes « Terrain Tiles » (AWS / Mapzen, format terrarium) et les met à l'échelle du jeu.
// 1 unité = 12,5 m, comme le reste. Deux grilles : une fine pour les parcelles, une large pour l'horizon.
const RELIEF = (() => {
  const U = 12.5, FINE = { x0: -400, z0: -400, st: 4, nx: 201, nz: 135 }, FAR = { x0: -845, z0: -845, st: 32.5, nx: 53, nz: 53 };
  const URL_ = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', cache = new Map(), baked = {}, ready = {};
  // stations célèbres : position du village, relief fourni avec le jeu
  const LIST = [['alpedhuez', 'L’Alpe d’Huez', 'Isère'], ['avoriaz', 'Avoriaz', 'Haute-Savoie'], ['chamonix', 'Chamonix', 'Haute-Savoie'], ['courchevel', 'Courchevel', 'Savoie'], ['kitzbuhel', 'Kitzbühel', 'Autriche'], ['laclusaz', 'La Clusaz', 'Haute-Savoie'], ['deuxalpes', 'Les Deux Alpes', 'Isère'], ['meribel', 'Méribel', 'Savoie'], ['saintlary', 'Saint-Lary', 'Hautes-Pyrénées'], ['serrechevalier', 'Serre Chevalier', 'Hautes-Alpes'], ['tignes', 'Tignes', 'Savoie'], ['valdisere', 'Val d’Isère', 'Savoie'], ['valthorens', 'Val Thorens', 'Savoie'], ['verbier', 'Verbier', 'Suisse'], ['zermatt', 'Zermatt', 'Suisse']];

  // ---------- grilles compactes : écart à la prévision, un octet le plus souvent ----------
  function pack(v, nx) {
    const o = []; let s = ''; for (let k = 0; k < v.length; k++) { const l = k % nx ? v[k - 1] : 0, u = k >= nx ? v[k - nx] : 0, d = v[k] - (k % nx && k >= nx ? l + u - v[k - nx - 1] : l || u), z = d < 0 ? -2 * d - 1 : 2 * d; if (z < 254) o.push(z); else o.push(254, z >> 8 & 255, z & 255); }
    for (const b of o) s += String.fromCharCode(b); return btoa(s);
  }
  function unpack(t, G) {
    if (typeof t !== 'string' || t.length > 4e5) throw new Error('relief'); const s = atob(t), v = new Float32Array(G.nx * G.nz), nx = G.nx; let i = 0;
    for (let k = 0; k < v.length; k++) { let z = s.charCodeAt(i++); if (z === 254) z = s.charCodeAt(i++) << 8 | s.charCodeAt(i++); if (!(z >= 0)) throw new Error('relief'); const d = z & 1 ? -(z + 1) / 2 : z / 2, l = k % nx ? v[k - 1] : 0, u = k >= nx ? v[k - nx] : 0; v[k] = d + (k % nx && k >= nx ? l + u - v[k - nx - 1] : l || u); if (!(v[k] > -600 && v[k] < 9000)) throw new Error('relief'); }
    return v;
  }
  // interpolation cubique : des pentes régulières entre deux mesures
  const cub = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  function at(v, G, x, z) {
    const a = Math.min(G.nx - 1.001, Math.max(0, (x - G.x0) / G.st)), b = Math.min(G.nz - 1.001, Math.max(0, (z - G.z0) / G.st)), i = a | 0, j = b | 0, t = a - i, w = b - j, q = (m, n) => v[Math.min(G.nz - 1, Math.max(0, n)) * G.nx + Math.min(G.nx - 1, Math.max(0, m))], r = n => cub(q(i - 1, n), q(i, n), q(i + 1, n), q(i + 2, n), t);
    return cub(r(j - 1), r(j), r(j + 1), r(j + 2), w);
  }
  // renvoie une fonction altitude(x, z) en mètres
  function field(r) {
    const f = unpack(r.fine, FINE), g = unpack(r.far, FAR), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    return (x, z) => { const out = Math.max(Math.abs(x) - 370, -z - 370, z - 112), k = sm(0, 24, out); return k >= 1 ? at(g, FAR, x, z) : k ? at(f, FINE, x, z) * (1 - k) + at(g, FAR, x, z) * k : at(f, FINE, x, z); };
  }

  // ---------- lecture d'une tuile PNG (sans canvas : certains navigateurs y ajoutent du bruit) ----------
  async function png(buf) {
    const d = new DataView(buf), u = new Uint8Array(buf); if (d.getUint32(0) !== 0x89504e47) throw new Error('png'); let p = 8, w = 0, h = 0, n = 3; const parts = [];
    while (p < u.length) { const L = d.getUint32(p), t = String.fromCharCode(...u.subarray(p + 4, p + 8)); if (t === 'IHDR') { w = d.getUint32(p + 8); h = d.getUint32(p + 12); n = u[p + 17] === 6 ? 4 : 3; if (u[p + 16] !== 8 || ![2, 6].includes(u[p + 17]) || w !== 256 || h !== 256) throw new Error('png'); } if (t === 'IDAT') parts.push(u.subarray(p + 8, p + 8 + L)); p += 12 + L; }
    const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), row = w * n, o = new Uint8Array(row * h), e = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const v = raw[y * (row + 1) + 1 + x], a = x >= n ? o[y * row + x - n] : 0, b = y ? o[(y - 1) * row + x] : 0, c = x >= n && y ? o[(y - 1) * row + x - n] : 0; let q = 0; if (f === 1) q = a; else if (f === 2) q = b; else if (f === 3) q = a + b >> 1; else if (f === 4) { const s = a + b - c, A = Math.abs(s - a), B = Math.abs(s - b), D = Math.abs(s - c); q = A <= B && A <= D ? a : B <= D ? b : c; } o[y * row + x] = v + q; } }
    for (let k = 0; k < w * h; k++) e[k] = o[k * n] * 256 + o[k * n + 1] + o[k * n + 2] / 256 - 32768; return e;
  }
  function tile(z, x, y) { const n = 2 ** z, k = `${z}/${(x % n + n) % n}/${y}`; if (!cache.has(k)) { const p = fetch(`${URL_}${k}.png`).then(r => { if (!r.ok) throw new Error('réseau'); return r.arrayBuffer(); }).then(png); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); }
  // altitude en tout point autour d'un lieu : charge d'abord les tuiles utiles
  async function around(lat, lon, km, z) {
    const n = 256 * 2 ** z, X = v => (v + 180) / 360 * n, Y = v => { const s = Math.sin(v * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n; }, dla = km / 111.32, dlo = km / (111.32 * Math.cos(lat * Math.PI / 180)), T = new Map(), jobs = [];
    for (let i = Math.floor((X(lon - dlo) - 2) / 256); i <= Math.floor((X(lon + dlo) + 2) / 256); i++) for (let j = Math.floor((Y(lat + dla) - 2) / 256); j <= Math.floor((Y(lat - dla) + 2) / 256); j++) jobs.push(tile(z, i, j).then(e => T.set(i + ',' + j, e)));
    await Promise.all(jobs); const px = (i, j) => T.get((i >> 8) + ',' + (j >> 8))[(j & 255) * 256 + (i & 255)];
    // est et nord en mètres depuis le lieu
    return (E, N) => { const x = X(lon + E / (111320 * Math.cos(lat * Math.PI / 180))) - .5, y = Y(lat + N / 111320) - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b; };
  }
  // le village est au point (0, 92) ; « rot » est la direction du haut de la montagne, en degrés depuis le nord
  const turn = (H, rot) => { const a = rot * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); return (x, z) => { const u = x * U, v = (92 - z) * U; return H(u * c + v * s, -u * s + v * c); }; };
  // note une orientation : de la montée devant le village et des pentes skiables
  function rate(H, rot) { const h = turn(H, rot), b = h(0, 92); let ok = 0, up = 0, n = 0; for (let x = -110; x <= 110; x += 11) for (let z = 70; z >= -120; z -= 10) { const s = Math.hypot(h(x + 4, z) - h(x - 4, z), h(x, z + 4) - h(x, z - 4)) / (8 * U), r = (h(x, z) - b) / U; n++; if (s > .1 && s < .55 && r > 0) ok++; up += Math.min(70, Math.max(-15, r)) / 60; } return ok / n + .7 * up / n; }
  async function prepare(lat, lon) { if (!(Math.abs(lat) < 80 && Math.abs(lon) <= 180)) throw new Error('coordonnées'); const [near, far] = await Promise.all([around(lat, lon, 8.6, 12), around(lat, lon, 17, 10)]), rots = []; for (let r = 0; r < 360; r += 15) rots.push([rate(near, r), r]); rots.sort((a, b) => b[0] - a[0]); const best = []; for (const [, r] of rots) if (best.length < 4 && best.every(q => Math.abs((q - r + 540) % 360 - 180) >= 45)) best.push(r); return { near, far, best, lat, lon }; }
  function make(p, rot, name) {
    const g = (H, G) => { const h = turn(H, rot), v = new Int32Array(G.nx * G.nz); for (let j = 0, k = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++, k++) v[k] = Math.round(h(G.x0 + i * G.st, G.z0 + j * G.st)); return pack(v, G.nx); };
    return { name, lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5), rot, fine: g(p.near, FINE), far: g(p.far, FAR) };
  }
  // contrôle un relief venu d'une sauvegarde ou d'un fichier importé
  function clean(r) { if (!r || typeof r !== 'object') throw new Error('relief'); field(r); const n = (v, m) => (Number.isFinite(+v) ? Math.min(m, Math.max(-m, +v)) : 0); return { name: String(r.name || 'Relief réel').slice(0, 40), lat: n(r.lat, 90), lon: n(r.lon, 180), rot: n(r.rot, 360), fine: r.fine, far: r.far }; }
  const put = (id, r) => { baked[id] = r; };
  function load(id) { if (!ready[id]) ready[id] = baked[id] ? Promise.resolve(baked[id]) : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = `relief/${id}.js`; s.onload = () => (baked[id] ? ok(baked[id]) : ko(new Error('relief'))); s.onerror = () => { delete ready[id]; s.remove(); ko(new Error('réseau')); }; document.head.append(s); }); return ready[id]; }
  return { LIST, field, prepare, make, clean, put, load };
})();
if (typeof module !== 'undefined') module.exports = { RELIEF };
