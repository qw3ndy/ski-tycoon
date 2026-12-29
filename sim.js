// Simulation : relief, réseau de pistes et remontées, météo, skieurs, économie.
// Aucun accès au DOM ni à la 3D ici. 1 unité = 12,5 m. Le temps est en minutes de jeu.
if (typeof module !== 'undefined') globalThis.RELIEF = require('./relief.js').RELIEF;
const M = 12.5, HALF = 130, GN = 200, VILLAGE = { x: 0, z: 86, r: 17 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const MASSIFS = [
  { id: 'doux', name: 'Les Alpages', H: 44, p: 1.1, rough: .13, peak: 8, base: 1250, snow: [38, 85], temp: 0, wind: .75, wet: 1, cash: 900000, level: 'Facile',
    text: 'De larges prairies d’altitude. Idéal pour les pistes vertes et bleues, mais la neige fond vite en bas.' },
  { id: 'combe', name: 'La Combe aux Loups', H: 70, p: 1.25, rough: .24, peak: 16, base: 1500, snow: [48, 125], temp: -1.5, wind: 1, wet: 1.15, cash: 800000, level: 'Intermédiaire',
    text: 'Un grand cirque avec crêtes et vallons. Du relief pour tous les niveaux, à condition de bien tracer.' },
  { id: 'aiguille', name: 'L’Aiguille Noire', H: 92, p: 1.4, rough: .3, peak: 30, base: 1750, snow: [60, 180], temp: -4, wind: 1.25, wet: 1.35, cash: 750000, level: 'Difficile',
    text: 'Raide, haut et venté. Neige abondante, mais tempêtes et avalanches ferment souvent le sommet.' },
];
// parcelles voisines à acheter ; chacune a la taille du terrain de départ
const ZONES = {
  '-1,0': { name: 'Vallon ouest', cost: 150000, near: ['0,0'], text: 'À gauche du village, avec son propre fond de vallée.' },
  '1,0': { name: 'Vallon est', cost: 150000, near: ['0,0'], text: 'À droite du village, avec son propre fond de vallée.' },
  '0,-1': { name: 'Haut plateau', cost: 200000, near: ['0,0'], text: 'Derrière les sommets : en altitude, la neige y tient mieux.' },
  '-1,-1': { name: 'Cirque nord-ouest', cost: 240000, near: ['-1,0', '0,-1'], text: 'En altitude, derrière le vallon ouest.' },
  '1,-1': { name: 'Cirque nord-est', cost: 240000, near: ['1,0', '0,-1'], text: 'En altitude, derrière le vallon est.' },
};
// outils de terrassement : k est l'intensité d'un coup de pinceau
const EARTH = {
  steep: { name: 'Raidir', cost: 60, text: 'Accentue la pente dans le sens de la descente. Idéal pour obtenir du rouge ou du noir.' },
  up: { name: 'Élever', cost: 90, text: 'Crée une butte ou rehausse un sommet.' },
  down: { name: 'Creuser', cost: 80, text: 'Creuse un vallon ou abaisse une bosse.' },
  flat: { name: 'Aplanir', cost: 60, text: 'Adoucit la pente : pratique pour une piste verte ou une liaison.' },
};
const GRADE_R = 13;
const SIZES = { 10: 'Petit', 16: 'Moyen', 26: 'Grand' };
const zoneXZ = k => { const [i, j] = k.split(',').map(Number); return { x: i * 2 * HALF, z: j * 2 * HALF }; };
const LIFTS = {
  teleski: { name: 'Téléski', cap: 800, speed: 1.6, base: 40000, perM: 60, day: 450, wind: 85, max: 950, comfort: -1, gap: 6, text: 'Bon marché et peu sensible au vent. Fatigant.' },
  siege: { name: 'Télésiège 4 places', cap: 1800, speed: 1.5, base: 110000, perM: 150, day: 1200, wind: 70, max: 1600, comfort: 0, gap: 8, text: 'Un bon débit pour un prix raisonnable. Assez lent.' },
  rapide: { name: 'Télésiège débrayable', cap: 3000, speed: 2.9, base: 280000, perM: 300, day: 2300, wind: 65, max: 2300, comfort: 2, gap: 10, text: 'Rapide, six places, gros débit.' },
  cabine: { name: 'Télécabine', cap: 2800, speed: 3.2, base: 450000, perM: 420, day: 3000, wind: 75, max: 3200, comfort: 4, gap: 14, text: 'À l’abri du froid. Franchit de longues distances.' },
};
const DIFFS = [
  { name: 'verte', color: '#1c9a55', max: .22 }, { name: 'bleue', color: '#1f6fd6', max: .34 },
  { name: 'rouge', color: '#e0342b', max: .5 }, { name: 'noire', color: '#1c1c24', max: 9 }];
const FLAT = { color: '#7b3fc4', name: 'liaison plate', perM: 25, max: .24 }, PARK = { color: '#f07a13', perM: 60 }, pcol = p => p.flat ? FLAT.color : p.park ? PARK.color : DIFFS[p.diff].color, pname = p => p.flat ? 'Liaison plate' : p.park ? 'Piste freestyle, niveau ' + DIFFS[p.diff].name : 'Piste ' + DIFFS[p.diff].name;
const PISTE_M = 32, CANNON_M = 45, WALK_M = 40, WALK_MAX = 500;
const BUILDS = {
  resto: { name: 'Restaurant d’altitude', cost: 90000, day: 700, seats: 140, text: 'Nourrit les skieurs entre 11 h 30 et 14 h. À poser près d’une gare ou d’une piste.' },
  parking: { name: 'Parking, 400 places', cost: 45000, day: 120, cars: 400, text: 'Sans place, les visiteurs font demi-tour. Dans un village.' },
  hameau: { name: 'Village satellite', cost: 450000, day: 2600, beds: 60, text: 'Un nouveau village avec sa chapelle, ses chalets et son arrêt de bus. On y dort, on y part skier, et tu peux l’agrandir. Près de la gare du bas d’une remontée, sur terrain doux.' },
  hotel: { name: 'Hôtel, 160 lits', cost: 240000, day: 1700, beds: 160, rate: 1, text: 'Des clients sur place, même par mauvais temps. Dans un village.' },
  residence: { name: 'Résidence, 320 lits', cost: 380000, day: 2300, beds: 320, rate: .65, text: 'Des appartements loués 35 % moins cher que l’hôtel. Dans un village.' },
  commerces: { name: 'Rue commerçante', cost: 130000, day: 600, text: 'Bars et boutiques : les vacanciers logés à côté y dépensent le soir et reviennent plus volontiers. Dans un village.' },
  navette: { name: 'Gare de navettes', cost: 160000, day: 1800, text: 'Un deuxième départ, loin du village : les skieurs y arrivent en bus et en repartent. À poser près de la gare du bas d’un secteur éloigné.' },
  ecole: { name: 'École et location de skis', cost: 70000, day: 550, text: 'Vend cours et matériel, rassure les débutants. Dans un village.' },
};
const VNAMES = ['Les Granges', 'Le Hameau du Lac', 'Les Arêches', 'Plan Soleil', 'La Clairière', 'Les Coches', 'Le Praz', 'Belle Combe'], isGate = b => b.type === 'navette' || b.type === 'hameau';
const GROOMER = { cost: 70000, night: 450, m: 2600 };
const WX = {
  soleil: { name: 'Grand soleil', t: 1.5, wind: 12, cloud: .05, snow: 0, dem: 1.15, mood: 6 },
  nuages: { name: 'Nuageux', t: 0, wind: 24, cloud: .6, snow: 0, dem: 1, mood: 0 },
  neige: { name: 'Chutes de neige', t: -2, wind: 30, cloud: .9, snow: 1.5, dem: .85, mood: 0 },
  tempete: { name: 'Tempête', t: -4, wind: 74, cloud: 1, snow: 2.8, dem: .35, mood: -12 },
  brouillard: { name: 'Brouillard', t: 0, wind: 8, cloud: .8, snow: 0, dem: .7, mood: -7 },
  pluie: { name: 'Redoux et pluie', t: 6, wind: 32, cloud: .95, snow: 1.5, dem: .45, mood: -12 },
};
const DAYS = 40, OPEN = 540 - 15, CLOSE = 1050, LIFTS_END = 1000;
const PHASES = [
  { to: 7, name: 'Ouverture', f: .75 }, { to: 14, name: 'Vacances de Noël', f: 1.35 }, { to: 23, name: 'Janvier, saison creuse', f: .8 },
  { to: 33, name: 'Vacances de février', f: 1.5 }, { to: 40, name: 'Ski de printemps', f: .85 }];
const phase = d => PHASES.find(p => d <= p.to) || PHASES[4];
const weekend = d => d % 7 === 6 || d % 7 === 0;
const PREF = [[1, .45, .02, 0], [.35, 1, .65, .08], [.08, .45, 1, .95]];
const pref = (s, p) => p.park ? [.02, .5, 1.25][s] * (p.diff > 2 && s < 2 ? .2 : 1) : PREF[s][p.diff];
const PNAMES = ['Les Marmottes', 'Le Chamois', 'La Gentiane', 'Le Renard', 'Les Mélèzes', 'La Cascade', 'L’Épicéa', 'La Bergerie', 'Le Lièvre blanc', 'Le Grand Couloir', 'Les Myrtilles', 'L’Edelweiss', 'Le Vieux Pont', 'Le Bouquetin', 'La Face', 'Les Arolles', 'Le Lagopède', 'La Corniche', 'Le Ruisseau', 'L’Hermine'];
const LNAMES = ['du Belvédère', 'des Crêtes', 'de la Combe', 'du Plateau', 'du Col', 'des Sapins', 'du Signal', 'du Lac', 'de l’Alpe', 'du Glacier', 'du Refuge', 'des Rochers'];
const GOALS = [
  { t: 'Construire une première remontée', ok: g => g.lifts.length > 0, r: 10000 },
  { t: 'Tracer une piste qui revient au village', ok: g => g.pistes.some(p => p.conn && !p.flat), r: 20000 },
  { t: 'Accueillir 300 skieurs en une journée', ok: g => g.last && g.last.visitors >= 300, r: 30000 },
  { t: 'Ouvrir un restaurant d’altitude', ok: g => g.builds.some(b => b.type === 'resto'), r: 15000 },
  { t: 'Finir une journée à 65 % de satisfaction', ok: g => g.last && g.last.visitors > 100 && g.last.sat >= 65, r: 30000 },
  { t: 'Atteindre 8 km de pistes reliées', ok: g => g.km() >= 8, r: 50000 },
  { t: 'Accueillir 1 200 skieurs en une journée', ok: g => g.last && g.last.visitors >= 1200, r: 80000 },
  { t: 'Proposer les quatre couleurs de pistes', ok: g => [0, 1, 2, 3].every(d => g.pistes.some(p => p.conn && !p.flat && p.diff === d)), r: 60000 },
  { t: 'Atteindre 20 km de pistes reliées', ok: g => g.km() >= 20, r: 120000 },
  { t: 'Accueillir 3 000 skieurs en une journée', ok: g => g.last && g.last.visitors >= 3000, r: 200000 },
  { t: 'Porter la réputation à 80', ok: g => g.rep >= 80, r: 250000 },
  { t: 'Ouvrir une piste freestyle', ok: g => g.pistes.some(p => p.conn && p.park), r: 40000 },
  { t: 'Fonder un village satellite', ok: g => g.builds.some(b => b.type === 'hameau' && b.hub > 0), r: 100000 },
  { t: 'Loger 1 000 vacanciers la même nuit', ok: g => g.last && g.guests() >= 1000, r: 200000 }];
// neige abîmée par personne et par descente, rapportée à la longueur de la piste
const WEAR = .15;
const POINTS = { prix: 'Prix du forfait', meteo: 'Météo', ski: 'Descentes', varie: 'Pistes variées', ecole: 'Cours de ski', repas: 'Repas', confort: 'Confort des remontées', sejour: 'Logés au pied des pistes', attente: 'Attente', foule: 'Foule sur les pistes', neige: 'État de la neige', dur: 'Pistes trop difficiles', panne: 'Pannes', ferme: 'Fermetures' };
const TALK = {
  attente: 'Trop d’attente aux remontées', cher: 'Le forfait est trop cher', dur: 'Pas de piste à mon niveau', neige: 'Neige abîmée ou trop mince',
  faim: 'Rien pour manger sur les pistes', plein: 'Restaurant complet', foule: 'Trop de monde sur les pistes', ferme: 'Remontées fermées', meteo: 'Mauvais temps', repas: 'Repas trop cher',
  parking: 'Parking complet, demi-tour', panne: 'Bloqué sur une remontée en panne', bonneneige: 'Pistes impeccables', varie: 'Des pistes variées', soleil: 'Superbe journée de soleil', miam: 'Bonne pause au restaurant', donne: 'Forfait à bon prix', cours: 'Moniteurs au top', freestyle: 'Bosses et sauts géniaux' };
const GOOD = ['bonneneige', 'varie', 'soleil', 'miam', 'donne', 'cours', 'freestyle'];

function makeNoise(seed) {
  let s = seed >>> 0 || 1; const rnd = () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, (s ^ s >>> 14) >>> 0) / 4294967296);
  const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const g = Array.from({ length: 256 }, () => { const a = rnd() * 6.283; return [Math.cos(a), Math.sin(a)]; });
  const at = (ix, iy, x, y) => { const v = g[p[(ix + p[iy & 255]) & 255]]; return v[0] * x + v[1] * y; };
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return 1.5 * lerp(lerp(at(ix, iy, fx, fy), at(ix + 1, iy, fx - 1, fy), u), lerp(at(ix, iy + 1, fx, fy - 1), at(ix + 1, iy + 1, fx - 1, fy - 1), u), v);
  };
}

// massif tiré d'un relief réel : climat et enneigement déduits des altitudes
function realMassif(r) {
  const f = RELIEF.field(r); let b = 0, top = -1e9, s = 0, n = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) b += f(i * 7, 98 + j * 7) / 25; for (let x = -125; x <= 125; x += 5) for (let z = -125; z <= 60; z += 5) { top = Math.max(top, f(x, z)); s += Math.hypot(f(x + 2, z) - f(x - 2, z), f(x, z + 2) - f(x, z - 2)) / 50; n++; }
  s /= n; const line = clamp(4000 - Math.abs(r.lat) * 39, 300, 3800);
  return { id: 'reel', name: r.name, field: f, base: Math.round(b), line, snow: [Math.round(clamp(38 + (b - 1250) * .044, 30, 110)), Math.round(clamp(85 + (top - 1800) * .058, 60, 230))], temp: clamp((1250 - b) * .006, -7, 2), wind: clamp(.75 + (top - 1800) / 3300, .7, 1.35), wet: 1.15, cash: 800000, level: s < .27 ? 'Facile' : s < .4 ? 'Intermédiaire' : 'Difficile', slope: s, text: '' };
}
class Terrain {
  constructor(m, seed) {
    this.m = m; this.noise = makeNoise(seed); const n = this.noise; if (m.field) { this.vh = 0; this.max = 0; this.tiles = {}; this.g = this.add('0,0'); this.g.forEach(h => { if (h > this.max) this.max = h; }); return; }
    this.pk = { x: n(3.3, 7.7) * 70, z: -92 + n(9.1, 2.2) * 14 };
    this.vh = 0; this.vh = this.raw(0, 100) + .5;
    this.max = 0; this.tiles = {}; this.g = this.add('0,0'); this.g.forEach(h => { if (h > this.max) this.max = h; });
  }
  add(key) {
    if (this.tiles[key]) return this.tiles[key]; const g = this.tiles[key] = new Float32Array((GN + 1) ** 2), c = zoneXZ(key); g.key = key; this.grid = this.grid || []; const [ti, tj] = key.split(',').map(Number); this.grid[ti + 1 + (tj + 1) * 3] = g;
    for (let j = 0, k = 0; j <= GN; j++) for (let i = 0; i <= GN; i++, k++) {
      g[k] = this.f(c.x - HALF + i * 2 * HALF / GN, c.z - HALF + j * 2 * HALF / GN);
    }
    return g;
  }
  raw(x, z) {
    if (this.m.field) { const h = (this.m.field(x, z) - this.m.base) / M; return z < 112 ? h : lerp(h, Math.min(h, 5 + Math.max(0, z - 330) * .3), smooth(112, 165, z) * (1 - smooth(420, 640, z))); }
    const m = this.m, n = this.noise, wx = x + n(x * .02, z * .02) * 14, wz = z + n(x * .02 + 9, z * .02) * 12;
    const u = clamp((98 - wz) / 210, 0, 1), t = smooth(0, .45, u);
    let h = m.H * Math.pow(u, m.p);
    const r = 1 - Math.abs(n(wx * .013, wz * .008 + 4)), r2 = 1 - Math.abs(n(wx * .03 + 20, wz * .024));
    h += m.H * m.rough * t * (r * r - .5) + m.H * m.rough * .22 * t * (r2 * r2 - .5) + n(x * .07, z * .07) * 1.1 * t;
    const d = Math.hypot(x - this.pk.x, (z - this.pk.z) * 1.15); h += m.peak * Math.exp(-(d * d) / 900) + m.peak * .4 * Math.exp(-d / 9);
    const out = Math.max(0, Math.abs(x) - 118, -z - 116), mid = .32 * smooth(0, 120, out), far = mid + .68 * smooth(235, 430, out);
    h += m.H / 70 * (far * (54 * (1 - Math.abs(n(x * .0095 + 40, z * .0095))) ** 2 - 14) + (far - mid) * 13 * n(x * .035, z * .035)) * smooth(150, -10, z);
    h += smooth(150, 420, z) * 45 * (1 + n(x * .01, z * .01));
    return h;
  }
  f(x, z) { const h = this.raw(x, z), k = smooth(50, 25, Math.hypot(x * .8, z - 100)); return lerp(h, this.vh, k); }
  // coup de pinceau ; renvoie de quoi l'annuler. Le village reste plat.
  edit(type, x, z, r) {
    const W = 2 * HALF, st = W / GN, hc = this.h(x, z), back = [], u = r * .4, gx = this.h(x + u, z) - this.h(x - u, z), gz = this.h(x, z + u) - this.h(x, z - u), gl = Math.hypot(gx, gz) || 1;
    for (const key in this.tiles) {
      const c = zoneXZ(key), g = this.tiles[key], x0 = c.x - HALF, z0 = c.z - HALF, i0 = Math.max(0, Math.ceil((x - r - x0) / st)), i1 = Math.min(GN, Math.floor((x + r - x0) / st)), j0 = Math.max(0, Math.ceil((z - r - z0) / st)), j1 = Math.min(GN, Math.floor((z + r - z0) / st));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + i * st, pz = z0 + j * st, q = ((px - x) ** 2 + (pz - z) ** 2) / (r * r); if (q >= 1) continue; const w = (1 - q) ** 2 * smooth(32, 46, Math.hypot(px * .8, pz - 100)), k = j * (GN + 1) + i, h = g[k]; if (!w) continue;
        const d = type === 'up' ? r * .2 : type === 'down' ? -r * .2 : type === 'flat' ? (hc - h) * .6 : ((px - x) * gx + (pz - z) * gz) / gl * .24; back.push([g, k, h]); g[k] = clamp(h + d * w, Math.min(h, this.vh - 8), Math.max(h, this.max + 30));
      }
    } return back;
  }
  // couloir terrassé entre deux points : pente régulière d'un bout à l'autre, talus sur les côtés
  grade(x, z, r, x2, z2) {
    const W = 2 * HALF, st = W / GN, h1 = this.h(x, z), h2 = this.h(x2, z2), dx = x2 - x, dz = z2 - z, LL = dx * dx + dz * dz || 1, back = [], a0 = Math.min(x, x2) - r, a1 = Math.max(x, x2) + r, b0 = Math.min(z, z2) - r, b1 = Math.max(z, z2) + r;
    for (const key in this.tiles) {
      const c = zoneXZ(key), g = this.tiles[key], x0 = c.x - HALF, z0 = c.z - HALF, i1 = Math.min(GN, Math.floor((a1 - x0) / st)), j1 = Math.min(GN, Math.floor((b1 - z0) / st));
      for (let j = Math.max(0, Math.ceil((b0 - z0) / st)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((a0 - x0) / st)); i <= i1; i++) {
        const px = x0 + i * st, pz = z0 + j * st, t = clamp(((px - x) * dx + (pz - z) * dz) / LL, 0, 1), d = Math.hypot(px - x - t * dx, pz - z - t * dz); if (d >= r) continue;
        const w = (1 - smooth(r * .4, r, d)) * smooth(32, 46, Math.hypot(px * .8, pz - 100)), k = j * (GN + 1) + i; if (!w) continue; back.push([g, k, g[k]]); g[k] += (lerp(h1, h2, t) - g[k]) * w;
      }
    } return back;
  }
  redo(e) { return e[0] === 'grade' ? this.grade(...e.slice(1)) : this.edit(...e); }
  revert(back) { for (let i = back.length - 1; i >= 0; i--) back[i][0][back[i][1]] = back[i][2]; }
  tile(x, z) { const i = Math.floor((x + HALF) / (2 * HALF)), j = Math.floor((z + HALF) / (2 * HALF)); return i < -1 || i > 1 || j < -1 || j > 0 ? undefined : this.grid[i + 1 + (j + 1) * 3]; }
  // vrai si le point est dans le domaine acheté, à r près du bord
  inside(x, z, r = 0) { return !!(r ? this.tile(x - r, z - r) && this.tile(x + r, z - r) && this.tile(x - r, z + r) && this.tile(x + r, z + r) : this.tile(x, z)); }
  h(x, z) {
    const g = this.tile(x, z); if (!g) return this.f(x, z); const W = 2 * HALF, s = GN / W, a = clamp((x + HALF - Math.floor((x + HALF) / W) * W) * s, 0, GN - .001), b = clamp((z + HALF - Math.floor((z + HALF) / W) * W) * s, 0, GN - .001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * (GN + 1) + i;
    return lerp(lerp(g[k], g[k + 1], u), lerp(g[k + GN + 1], g[k + GN + 2], u), v);
  }
  // étage des arbres : 0.72 à la limite de la forêt
  te(y) { return this.m.field ? Math.max(0, .72 - (this.m.line - this.alt(y)) / 1310) : (y - this.vh) / (this.max - this.vh); }
  slope(x, z) { return Math.hypot(this.h(x + 1.5, z) - this.h(x - 1.5, z), this.h(x, z + 1.5) - this.h(x, z - 1.5)) / 3; }
  e(y) { return clamp((y - this.vh) / (this.max - this.vh), 0, 1); }        // altitude relative 0..1
  alt(y) { return Math.round(this.m.base + (y - this.vh) * M); }
}

// courbe lissée passant par les points, échantillonnée tous les ~1,5 u
function spline(P) {
  if (P.length < 2) return P.slice(); const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c, n = Math.max(2, Math.ceil(dist(b, c) / 1.5));
    for (let k = 0; k < n; k++) {
      const t = k / n, q = v => .5 * (2 * b[v] + (c[v] - a[v]) * t + (2 * a[v] - 5 * b[v] + 4 * c[v] - d[v]) * t * t + (3 * b[v] - a[v] - 3 * c[v] + d[v]) * t ** 3);
      out.push({ x: q('x'), z: Math.min(q('z'), HALF - 2) });
    }
  }
  out.push({ x: P[P.length - 1].x, z: P[P.length - 1].z }); return out;
}
const OUT = 'Hors de ton terrain. Agrandis-le dans Domaine';
// piste freestyle : un tremplin tous les 30 u, un champ de bosses entre deux
const jumps = p => { const J = []; for (let d = 14; d < p.len - 14; d += 30) J.push(d); return J; };
const moguls = p => jumps(p).map(d => [d + 13, Math.min(d + 25, p.len - 5)]).filter(z => z[1] > z[0] + 3);
// hauteur au-dessus de la neige à la distance d, et avancement du saut (0 à 1)
function parkY(p, d) {
  const k = (d - 10) % 30; if (d < 10 || d - k + 4 >= p.len - 14 + .001) return { y: 0, air: 0 };
  if (k < 4) return { y: 1.5 * (k / 4) ** 1.6, air: 0 }; if (k < 13) { const t = (k - 4) / 9; return { y: 1.5 * (1 - t) + 9 * t * (1 - t), air: t }; }
  return k > 17 && k < 29 && d < p.len - 5 ? { y: .28 + .28 * Math.sin((k - 17) / 2.2 * 6.283), air: 0 } : { y: 0, air: 0 };
}
function evalPiste(T, pts, park) {
  let s = spline(pts); s.forEach(p => p.y = T.h(p.x, p.z));
  if (s[0].y < s[s.length - 1].y) s.reverse();
  // léger terrassement : on lisse le profil
  const y = s.map((p, i) => { let a = 0, c = 0; for (let k = -4; k <= 4; k++) if (s[i + k]) { a += s[i + k].y; c++; } return a / c; });
  let len = 0; s[0].d = 0; for (let i = 1; i < s.length; i++) { len += Math.hypot(dist(s[i], s[i - 1]), s[i].y - s[i - 1].y); s[i].d = len; }
  const gr = []; let j = 0, low = 1e9, rise = 0;
  for (let i = 0; i < s.length; i++) {
    while (j < s.length - 1 && s[j].d - s[i].d < 8) j++;
    let a = i; if (s[j].d - s[i].d < 6) { while (a > 0 && s[j].d - s[a].d < 8) a--; }
    const g = (y[a] - y[j]) / Math.max(1, s[j].d - s[a].d); s[i].g = g; gr.push(g);
    low = Math.min(low, y[i]); const up = y[i] - low; s[i].up = up > 2.8; rise = Math.max(rise, up);
  }
  gr.sort((a, b) => a - b); const steep = gr[Math.floor((gr.length - 1) * .9)];
  const diff = DIFFS.findIndex(d => steep <= d.max);
  let err = ''; if (!s.every(p => T.inside(p.x, p.z, 1.5))) err = OUT; else if (len < 22) err = 'Piste trop courte'; else if (rise > 2.8) err = 'La piste remonte (partie barrée)'; else if (steep > .85) err = 'Trop raide pour une piste'; else if (park && len < 44) err = 'Trop court pour des sauts (550 m minimum)'; else if (park && (s[0].y - s[s.length - 1].y) / len < .1) err = 'Pas assez de pente pour les sauts';
  return { s, len, m: Math.round(len * M), steep, diff, drop: Math.round((s[0].y - s[s.length - 1].y) * M), err, cost: Math.round(len * M * (park ? PARK.perM : PISTE_M) / 100) * 100 };
}
// simplifie une ligne (Douglas-Peucker)
function thin(P, tol) { if (P.length < 3) return P; const a = P[0], b = P[P.length - 1], L = dist(a, b) || 1; let k = 0, m = 0; for (let i = 1; i < P.length - 1; i++) { const p = P[i], t = clamp(((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (L * L), 0, 1), d = Math.hypot(p.x - a.x - t * (b.x - a.x), p.z - a.z - t * (b.z - a.z)); if (d > m) { m = d; k = i; } } return m > tol ? [...thin(P.slice(0, k + 1), tol).slice(0, -1), ...thin(P.slice(k), tol)] : [a, b]; }
// liaison plate : se parcourt dans les deux sens, terrain presque horizontal
function evalFlat(T, pts) {
  const s = spline(pts); s.forEach(p => p.y = T.h(p.x, p.z)); let len = 0; s[0].d = 0; for (let i = 1; i < s.length; i++) { len += dist(s[i], s[i - 1]); s[i].d = len; }
  const y = s.map((p, i) => { let a = 0, c = 0; for (let k = -5; k <= 5; k++) if (s[i + k]) { a += s[i + k].y; c++; } return a / c; }), gr = [];
  s.forEach((p, i) => { const a = Math.max(0, i - 3), b = Math.min(s.length - 1, i + 3); p.g = Math.abs(y[b] - y[a]) / Math.max(1, s[b].d - s[a].d); p.up = p.g > FLAT.max; gr.push(p.g); });
  gr.sort((a, b) => a - b); const steep = gr[Math.floor((gr.length - 1) * .88)], dy = Math.abs(s[0].y - s[s.length - 1].y);
  const err = !s.every(p => T.inside(p.x, p.z, 1.5)) ? OUT : len < 6 ? 'Liaison trop courte' : dy > Math.max(4, len * .13) ? `Trop de dénivelé entre les deux bouts (${Math.round(dy * M)} m)` : steep > FLAT.max ? 'Terrain trop pentu (partie jaune)' : '';
  return { s, len, m: Math.round(len * M), steep, diff: 0, drop: Math.round(dy * M), err, cost: Math.round(len * M * FLAT.perM / 100) * 100 };
}
function evalLift(T, type, a, b) {
  const L = LIFTS[type]; let A = { x: a.x, z: a.z, y: T.h(a.x, a.z) }, B = { x: b.x, z: b.z, y: T.h(b.x, b.z) }; if (A.y > B.y) [A, B] = [B, A];
  const flat = dist(A, B), len3 = Math.hypot(flat, B.y - A.y), m = Math.round(len3 * M);
  const high = type === 'teleski' ? 3 : type === 'cabine' ? 6 : 5, clear = type === 'teleski' ? 1.8 : 3.4, n = Math.max(1, Math.round(flat / 15)), P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(A.x, B.x, t), z = lerp(A.z, B.z, t), gy = T.h(x, z); P.push({ x, z, gy, y: gy + (i === 0 || i === n ? 2.8 : high) }); }
  for (let it = 0; it < 6; it++) for (let i = 0; i < n; i++) for (let k = 1; k < 8; k++) {
    const t = k / 8, need = T.h(lerp(P[i].x, P[i + 1].x, t), lerp(P[i].z, P[i + 1].z, t)) + clear - lerp(P[i].y, P[i + 1].y, t);
    if (need > 0) { if (i > 0) P[i].y += need * .7; if (i + 1 < n) P[i + 1].y += need * .7; if (n < 2) P[1].y += need; }
  }
  let d = 0; P[0].d = 0; for (let i = 1; i <= n; i++) { d += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); P[i].d = d; }
  let err = ''; if (!P.every(p => T.inside(p.x, p.z, 1.5))) err = OUT; else if (m < 250) err = 'Remontée trop courte'; else if (m > L.max) err = `Trop long pour un ${L.name.toLowerCase()} (max. ${L.max} m)`.replace('un téléca', 'une téléca'); else if (B.y - A.y < 4) err = 'Pas assez de dénivelé';
  return { a: A, b: B, P, len: d, m, drop: Math.round((B.y - A.y) * M), err, cost: Math.round((L.base + m * L.perM) / 100) * 100 };
}
function along(P, d) { let lo = 0, hi = P.length - 1; if (d <= 0) return { ...P[0], i: 0 }; if (d >= P[hi].d) return { ...P[hi], i: hi - 1 }; while (hi - lo > 1) { const m = lo + hi >> 1; P[m].d <= d ? lo = m : hi = m; } const a = P[lo], b = P[hi], t = (d - a.d) / (b.d - a.d); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), i: lo }; }

const PASS_MAX = 250, PM_MAX = 170;
// points de croisement de deux pistes, gardés en mémoire tant que leur tracé ne change pas
const CROSS = new WeakMap();
function crossings(P, Q) {
  const A = P.s, B = Q.s, a = P.bb, b = Q.bb; if (a[0] > b[1] || b[0] > a[1] || a[2] > b[3] || b[2] > a[3]) return [];
  let mem = CROSS.get(A); if (!mem) CROSS.set(A, mem = new WeakMap()); let out = mem.get(B); if (out) return out; out = [];
  for (let m = 1; m < A.length; m++) for (let n = 1; n < B.length; n++) {
    const p = A[m - 1], q = B[n - 1]; if (Math.abs(q.x - p.x) + Math.abs(q.z - p.z) > 8) continue; const rx = A[m].x - p.x, rz = A[m].z - p.z, sx = B[n].x - q.x, sz = B[n].z - q.z, c = rx * sz - rz * sx; if (Math.abs(c) < 1e-6) continue;
    const t = ((q.x - p.x) * sz - (q.z - p.z) * sx) / c, u = ((q.x - p.x) * rz - (q.z - p.z) * rx) / c; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ x: p.x + rx * t, z: p.z + rz * t });
  } mem.set(B, out); return out;
}
class Game {
  constructor(o) {
    this.relief = o.relief || (o.save && o.save.relief) || null; this.massif = this.relief ? (o.terrain ? o.terrain.m : realMassif(this.relief)) : MASSIFS.find(m => m.id === o.massif) || MASSIFS[1]; this.seed = o.seed; this.name = o.name || 'Ma station';
    this.T = o.terrain || new Terrain(this.massif, this.seed);
    Object.assign(this, { day: 1, season: 1, time: 440, cash: this.massif.cash, loan: 0, rep: 45, goal: 0, uid: 1, pass: 28, passPm: 19, meal: 16, room: 75, groomers: 1, autoPida: false, autoCare: false, autoTip: false, autoMax: 150000, autoPass: 0, autoCannon: true,
      depth: this.massif.snow.slice(), snow24: 0, risk: 1, history: [], totals: { visitors: 0, net: 0, sat: 0, satW: 0 }, wx: [], last: null, seasonEnd: false, broke: false });
    this.lifts = []; this.pistes = []; this.builds = []; this.agents = []; this.log = []; this.maxAgents = 600; this.version = 0;
    this.zones = ['0,0']; this.edits = []; this.undo = []; if (o.save) this.load(o.save); else for (let i = 0; i < 6; i++) this.addWx();
    this.newBook(); this.graph(); this.arr = []; this.planned = false;
    if (this.time > 480 && this.time < CLOSE) this.plan(true);
  }
  // ---------- météo ----------
  addWx() {
    const d = this.day + this.wx.length, k = clamp(d / DAYS, 0, 1.2), wet = this.massif.wet, prev = this.wx.length ? this.wx[this.wx.length - 1].pm : 'nuages';
    const pick = p => {
      const w = { soleil: 30, nuages: 24, neige: 24 * wet, tempete: 6 * wet * this.massif.wind, brouillard: 7, pluie: 1.5 + 9 * k * k * (this.massif.temp > -2 ? 1 : .5) }; w[p] *= 1.7; if (p === 'tempete') w.neige *= 2;
      if (d === 1) return p === 'nuages' ? 'soleil' : 'nuages'; if (d === 2 && this.season === 1) w.tempete = 0;
      let r = Math.random() * Object.values(w).reduce((a, b) => a + b); for (const q in w) if ((r -= w[q]) < 0) return q; return 'soleil'; };
    const am = pick(prev), pm = Math.random() < .55 ? am : pick(am);
    this.wx.push({ am, pm, t: -2.5 - 4 * Math.sin(clamp(k, 0, 1) * 3.1) + 8 * k * k + this.massif.temp + (Math.random() * 4 - 2), w: .8 + Math.random() * .45 });
  }
  weather() {
    const h = this.time / 60, d = this.wx[0], n = this.wx[1], id = h < 12.5 ? d.am : h < 23 ? d.pm : n.am, W = WX[id], k = (h < 6 ? 0 : 1);
    if (this.cw !== id) { this.cw = id; }
    if (!this.sm) this.sm = { t: W.t, wind: W.wind, cloud: W.cloud };
    return { id, W, temp: d.t + this.sm.t + 3 * Math.cos((h - 14) / 24 * 6.283) * (1.2 - this.sm.cloud * .7), wind: Math.max(3, this.sm.wind * d.w * this.massif.wind + 5 * Math.sin(this.time * .11) + 3 * Math.sin(this.time * .37)), cloud: this.sm.cloud, k };
  }
  tempAt(y, base) { return base - (y - this.T.vh) * M * .0065; }
  windAt(y, wind) { return wind * (.75 + .5 * this.T.e(y)); }
  natural(e) { return Math.max(0, lerp(this.depth[0], this.depth[1], e)); }
  pdepth(p) { return Math.round(this.natural(p.e) + p.art); }
  // ---------- réseau ----------
  graph() {
    const H = this.hubs = [{ pos: [{ x: VILLAGE.x, z: VILLAGE.z, r: VILLAGE.r }], village: true }];
    for (const o of [...this.lifts, ...this.pistes]) if (o.link) { const e = this.foot(o); H[0].pos.push({ x: e.x, z: e.z, r: 9 }); }
    const find = (p, add) => { let i = H.findIndex(h => h.pos.some(q => dist(p, q) < (q.r || 9))); if (i < 0) { H.push({ pos: [p] }); i = H.length - 1; } else if (add && !H[i].village) H[i].pos.push(p); return i; };
    // deux gares du bas voisines partagent le même départ, village compris : on passe de l'une à l'autre à pied
    const seen = []; for (const l of this.lifts.slice().sort((a, b) => dist(a.a, VILLAGE) - dist(b.a, VILLAGE))) { const m = seen.find(q => dist(q.a, l.a) < 12); if (m) { l.ha = m.ha; H[l.ha].pos.push({ x: l.a.x, z: l.a.z }); } else l.ha = find(l.a, true); seen.push(l); }
    for (const l of this.lifts) l.hb = find(l.b, true);
    for (const p of this.pistes) { p.h0 = find(p.s[0], false); p.h1 = find(p.s[p.s.length - 1], false); }
    // croisements de pistes : chacun devient un carrefour
    const P = this.pistes; P.forEach(p => { p.bb = p.s.reduce((b, q) => [Math.min(b[0], q.x), Math.max(b[1], q.x), Math.min(b[2], q.z), Math.max(b[3], q.z)], [1e9, -1e9, 1e9, -1e9]); });
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (const at of crossings(P[i], P[j])) if (!H.some(h => h.pos.some(w => dist(at, w) < 4))) { const k = find(at, true); if (H[k].village) H[k].pos.push({ ...at, r: 9 }); }
    for (const p of this.pistes) {
      p.hubs = []; H.forEach((h, i) => {
        if (i === p.h0) p.hubs.push({ h: i, d: 0 }); else if (i === p.h1) p.hubs.push({ h: i, d: p.len }); else {
          let b = 1, at = -1; for (const q of h.pos) if (q.x > p.bb[0] - 12 && q.x < p.bb[1] + 12 && q.z > p.bb[2] - 12 && q.z < p.bb[3] + 12) for (const s of p.s) { const d = dist(s, q) / (q.r > 9 ? 12 : 7.5); if (d < b) { b = d; at = s.d; } } if (at >= 0) p.hubs.push({ h: i, d: at });
        } }); if (p.h0 === p.h1) p.hubs.push({ h: p.h1, d: p.len }); p.hubs.sort((a, b) => a.d - b.d);
    }
    const E = []; for (const l of this.lifts) E.push([l.ha, l.hb]); for (const p of this.pistes) for (let i = 0; i < p.hubs.length; i++) for (let j = i + 1; j < p.hubs.length; j++) { E.push([p.hubs[i].h, p.hubs[j].h]); if (p.flat) E.push([p.hubs[j].h, p.hubs[i].h]); }
    for (const b of this.builds) { b.hub = -1; if (isGate(b)) { let d = b.type === 'hameau' ? 34 : 16; for (const l of this.lifts) { const e = dist(b, l.a); if (e < d) { d = e; b.hub = l.ha; } } continue; } let d = 16; H.forEach((h, i) => h.pos.forEach(q => { const e = dist(b, q); if (e < d) { d = e; b.hub = i; } })); }
    this.builds.forEach(b => { if (isGate(b) && b.hub > 0) H[b.hub].gate = b; });
    const flood = f => { const S = new Set([0]); H.forEach((h, i) => h.gate && S.add(i)); let c = 1; while (c) { c = 0; for (const e of E) { const [a, b] = f ? e : [e[1], e[0]]; if (S.has(a) && !S.has(b)) { S.add(b); c = 1; } } } return S; };
    const F = this.F = flood(true), R = this.R = flood(false);
    for (const l of this.lifts) { l.up = F.has(l.ha); l.conn = l.up && R.has(l.hb); }
    for (const p of this.pistes) p.conn = p.h0 !== p.h1 && F.has(p.h0) && R.has(p.h1);
    H.forEach(h => { h.out = []; h.resto = []; });
    this.builds.forEach(b => { if (b.type === 'resto' && b.hub >= 0) H[b.hub].resto.push(b); });
    this.lifts.forEach(l => H[l.ha].out.push({ k: 'l', o: l })); this.pistes.forEach(p => p.hubs.forEach(q => { if (p.flat) p.hubs.forEach(r => r.h !== q.h && H[q.h].out.push({ k: 'z', o: p, d: q.d, to: r.h, d2: r.d })); else if (q.d < p.len - .5) H[q.h].out.push({ k: 'p', o: p, d: q.d }); }));
    this.agents = (this.agents || []).filter(a => !a.hubDirty); for (const a of this.agents) if (a.st === 'hub' || a.st === 'resto') { let b = 1e9; H.forEach((h, i) => h.pos.forEach(q => { const e = dist(a, q); if (e < b) { b = e; a.hub = i; } })); }
    const near = p => { let b = 1e9, k = 0; H.forEach((h, i) => h.pos.forEach(q => { const e = dist(p, q); if (e < b) { b = e; k = i; } })); return k; }; for (const a of this.agents) if (a.st === 'zone') a.to = near(along(a.o.s, a.d2));
    this.status(); this.version++;
  }
  // bout bas d'une remontée ou d'une piste, et chemin piéton jusqu'au village
  foot(o) { return o.P ? o.a : o.s[o.s.length - 1]; }
  walk(o) {
    if (o.link || o.flat || (o.P ? o.up !== false : !o.s || o.conn || o.h1 === 0)) return null; const e = this.foot(o), m = Math.round(dist(e, VILLAGE) * M);
    return m <= WALK_MAX && Math.abs(e.y - this.T.vh) * M < 90 ? { m, cost: Math.round(m * WALK_M / 100) * 100 } : null;
  }
  linkVillage(o) { const w = this.walk(o); if (!w) return 'Trop loin du village'; if (w.cost > this.cash) return 'Budget insuffisant'; this.spend(w.cost); o.link = true; this.graph(); this.goals(); return ''; }
  status() {
    const w = this.weather(); let ch = false;
    for (const l of this.lifts) {
      const wind = this.windAt(l.b.y, w.wind), lim = LIFTS[l.type].wind; if (l.windOff ? wind < lim - 7 : wind > lim) l.windOff = !l.windOff;
      const r = !l.conn ? (l.up ? 'Il manque une piste de retour' : 'Gare du bas non reliée au village') : !l.open ? 'Fermée' : l.broken > 0 ? 'En panne' : l.windOff ? 'Arrêtée : vent' : ''; if (r !== l.why) { l.why = r; ch = true; }
    }
    for (const p of this.pistes) { const r = !p.conn ? 'Non reliée' : !p.open ? 'Fermée' : p.aval ? 'Fermée : avalanche' : this.pdepth(p) < 15 ? 'Pas assez de neige' : ''; if (r !== p.why) { p.why = r; ch = true; } }
    if (ch || !this.home || this.home.length !== this.hubs.length) this.route(); return ch;
  }
  route() {
    const H = this.hubs, D = this.home = H.map((h, i) => i && !h.gate ? 1e6 : 0), up = !(this.time > LIFTS_END);
    for (let it = 0; it < H.length + 1; it++) { for (const l of this.lifts) if (!l.why && up) D[l.ha] = Math.min(D[l.ha], D[l.hb] + 200); for (const p of this.pistes) if (!p.why) for (let i = 0; i < p.hubs.length; i++) for (let j = i + 1; j < p.hubs.length; j++) { const a = p.hubs[i], b = p.hubs[j], w = b.d - a.d; if (p.flat) { D[a.h] = Math.min(D[a.h], D[b.h] + w * 1.6); D[b.h] = Math.min(D[b.h], D[a.h] + w * 1.6); } else D[a.h] = Math.min(D[a.h], D[b.h] + w); } }
    // intérêt de chaque carrefour par niveau, pistes atteignables plus loin comprises
    const N = this.worth = H.map(() => [0, 0, 0]); for (let it = 0; it < 10; it++) H.forEach((h, i) => { for (const o of h.out) if (!o.o.why) for (let s = 0; s < 3; s++) N[i][s] = Math.max(N[i][s], o.k === 'p' ? Math.max(.01, pref(s, o.o)) : o.k === 'l' ? .75 * N[o.o.hb][s] : .8 * N[o.to][s]); });
    this.lifts.forEach(l => l.val = N[l.hb].slice()); this.pulls();
  }
  // les skieurs vont là où il y a de la place : attrait de chaque carrefour selon ses pistes et le monde dessus, secteurs voisins compris
  pulls() {
    const U0 = this.hubs.map(h => { let m = 0, c = 0; for (const o of h.out) if (o.k === 'p' && !o.o.why && o.d < o.o.len * .6) { m += o.o.m; c += o.o.n; } return m ? clamp(m / 5000, .4, 1.6) / (.35 + c / (m * .03)) : 0; }); let U = U0;
    for (let it = 0; it < 5; it++) { const V = U0.slice(); this.hubs.forEach((h, i) => { for (const o of h.out) if (!o.o.why) { if (o.k === 'p') { for (const q of o.o.hubs) if (q.d > o.d) V[i] = Math.max(V[i], .75 * U[q.h]); } else V[i] = Math.max(V[i], .8 * U[o.k === 'l' ? o.o.hb : o.to]); } }); U = V; }
    this.pull = U; for (const p of this.pistes) p.free = 1 / (.35 + p.n / Math.max(1, p.m * .03));
  }
  // attrait d'un départ : la piste elle-même, et ce qu'elle dessert plus bas
  lure(o) { const U = this.pull; if (o.k === 'l') return U[o.o.hb] || .1; let v = o.o.free || 1; for (const q of o.o.hubs) if (q.d > o.d + 1) v = Math.max(v, .75 * (U[q.h] || 0)); return v; }
  // point de départ de la journée : le village, ou une gare de navettes s'il y a mieux à skier là-bas
  gate() {
    const G = this.builds.filter(b => isGate(b) && b.hub > 0 && this.hubs[b.hub].out.some(o => o.k === 'l' && !o.o.why)); if (!G.length || !this.pull) return null;
    const w = i => (this.pull[i] || 0) / (1 + Math.min(...this.hubs[i].out.filter(o => o.k === 'l' && !o.o.why).map(o => this.qmin(o.o))) / 8), W = G.map(b => w(b.hub)), v = 1.3 * (this.hubs[0].out.some(o => o.k === 'l' && !o.o.why) ? w(0) : 0); let r = Math.random() * (v + W.reduce((a, b) => a + b, 0)) - v; if (r <= 0) return null; for (let i = 0; i < G.length; i++) if ((r -= W[i]) <= 0) return G[i]; return null;
  }
  km(open) { return this.pistes.reduce((a, p) => a + (p.conn && !p.flat && (!open || !p.why) ? p.m / 1000 : 0), 0); }
  // ---------- demande ----------
  // le prix juste n’a pas de limite dans les très grands domaines : les curseurs vont plus loin que lui
  fair() { const k = this.km(); return 13 + 5.4 * Math.sqrt(k) + this.rep * .13; }
  cars() { return 350 + this.builds.reduce((a, b) => a + (BUILDS[b.type].cars || 0), 0); }
  beds() { return this.builds.reduce((a, b) => a + (BUILDS[b.type].beds || 0), 0); }
  // villages : celui de départ, puis les satellites ; chaque bâtiment appartient au plus proche
  villages() {
    const V = [{ x: 0, z: 95, name: this.name, main: true, hub: 0 }, ...this.builds.filter(b => b.type === 'hameau').map(b => ({ x: b.x, z: b.z, name: b.name, hub: b.hub, b }))].map(v => ({ ...v, beds: 0, shops: 0, all: [] }));
    for (const b of this.builds) if (b.type !== 'resto' && b.type !== 'navette') { const v = V.reduce((a, c) => dist(c, b) < dist(a, b) ? c : a); v.all.push(b); v.beds += BUILDS[b.type].beds || 0; if (b.type === 'commerces') v.shops++; }
    return V.map(v => ({ ...v, fill: v.shops ? Math.min(1, v.shops * 400 / Math.max(v.beds, 1)) : 0 }));
  }
  // clientèle de séjour : elle grandit avec le domaine, la réputation et les commerces
  stay() { const B = this.beds(); if (!B) return 0; const V = this.villages(), shop = V.reduce((a, v) => a + v.beds * v.fill, 0) / B, want = 500 + this.km(true) * 75; return Math.min(1, want / B) * (1 + .15 * shop); }
  guests() { return Math.round(this.beds() * (this.occ || 0)); }
  // départ d'un vacancier : la remontée de son village si elle tourne, sinon le village principal
  lodge() {
    const L = (this.V || (this.V = this.villages())).filter(v => v.beds); let r = Math.random() * L.reduce((a, v) => a + v.beds, 0); const v = L.find(v => (r -= v.beds) <= 0); return v && v.b && v.b.hub > 0 && this.hubs[v.b.hub].out.some(o => o.k === 'l' && !o.o.why) ? v.b : null;
  }
  // mod : hypothèses pour les conseils (km, couleurs, places ou prix en plus)
  demand(dayOff = 0, mod = {}) {
    const km = this.pistes.some(p => !p.why) ? this.km(true) + (mod.km || 0) : 0, d = this.day + dayOff, w = this.wx[dayOff] || this.wx[0], fair = this.fair();
    const kinds = new Set(this.pistes.filter(p => !p.why && !p.flat).map(p => (p.park ? 'park' : p.diff))).size + (mod.kinds || 0);
    const lifts = this.lifts.some(l => !l.why || l.windOff); if (!km || !lifts) return { day: 0, pm: 0, hotel: 0, occ: 0, want: 0, fair };
    const pot = (4300 * (1 - Math.exp(-km / 20)) + 60 * Math.max(0, km - 12)) * (.72 + .09 * kinds) * (.35 + this.rep / 75) * phase(d).f * (weekend(d) ? 1.3 : .95) * (1 + .1 * (this.season - 1));
    const el = (p, f) => Math.min(1.45, Math.pow(f / Math.max(p, 1), 1.75));
    const want = pot * WX[w.am].dem * el(mod.pass || this.pass, fair), wpm = pot * .22 * WX[w.pm].dem * el(this.passPm, fair * .67);
    const fr = 48 + this.rep * .55, occ = clamp(.62 * phase(d).f * Math.pow(fr / Math.max(this.room, 1), 1.6) * (.5 + this.rep / 100) * this.stay(), 0, 1), hotel = Math.round(this.beds() * occ);
    const cars = (this.cars() + (mod.cars || 0)) * 2.4, day = Math.min(want, cars), pm = Math.min(wpm, Math.max(cars * .35, cars - day * .8));
    return { day: Math.round(day), pm: Math.round(pm), hotel, occ, want: Math.round(want + wpm), lost: Math.round(want - day), fair };
  }
  plan(mid) {
    this.planned = true; this.V = null; const D = this.demand(), n = D.day + D.pm + D.hotel, w = this.aw = Math.max(1, Math.ceil(n / this.maxAgents)); this.arr = []; this.occ = D.occ;
    const add = (c, a, b, kind) => { for (let i = 0; i < Math.round(c / w); i++) this.arr.push({ t: a + (b - a) * Math.pow((Math.random() + Math.random()) / 2, 1.1), kind }); };
    add(D.day, OPEN - 10, 690, 'day'); add(D.hotel, OPEN, 620, 'hotel'); add(D.pm, 735, 825, 'pm'); if (mid) this.arr = this.arr.filter(a => a.t > this.time || a.t > 600);
    this.arr.sort((a, b) => b.t - a.t); if (D.lost > 40) this.say('parking', D.lost);
  }
  // un point de satisfaction gagné ou perdu, avec sa cause ; un même désagrément pèse de moins en moins sur la journée d'un skieur
  pt(a, k, v) {
    if (v < 0) { const b = a.bad || (a.bad = {}), n = b[k] = (b[k] || 0) + 1; v /= n; }
    v = Math.min(100 - a.sat, v); a.sat += v; const P = this.today.pts; P[k] = (P[k] || 0) + v * a.w;
  }
  say(k, n) { this.today.talk[k] = (this.today.talk[k] || 0) + n; }
  newBook() { this.today = { visitors: 0, satS: 0, satN: 0, talk: {}, pts: {}, in: { forfaits: 0, restos: 0, hotels: 0, commerces: 0, ecole: 0, primes: 0 }, out: { remontees: 0, entretien: 0, pistes: 0, neige: 0, batiments: 0, personnel: 0, interets: 0 }, works: 0, wait: 0, waitN: 0 }; }
  earn(k, v) { this.cash += v; this.today.in[k] += v; } pay(k, v) { this.cash -= v; this.today.out[k] += v; }
  // ---------- skieurs ----------
  spawn(kind) {
    const w = this.aw, ec = this.builds.some(b => b.type === 'ecole'), P = this.pistes.filter(p => !p.why && !p.flat), mix = [ec ? .42 : .3, .45, .25].map((v, s) => v * (.06 + Math.max(0, ...P.map(p => pref(s, p))))), r = Math.random() * (mix[0] + mix[1] + mix[2]), s = r < mix[0] ? 0 : r < mix[0] + mix[1] ? 1 : 2, W = this.weather();
    const price = kind === 'pm' ? this.passPm : this.pass, fair = this.fair() * (kind === 'pm' ? .67 : 1), pr = clamp((fair - price) / fair * 32, -26, 10);
    this.earn('forfaits', price * w); this.today.visitors += w; const a = { w, sat: 56 }; this.pt(a, 'prix', pr); this.pt(a, 'meteo', W.W.mood);
    if (pr < -5) this.say('cher', w); if (pr > 6) this.say('donne', w); if (W.W.mood > 3) this.say('soleil', w); if (W.W.mood < -6) this.say('meteo', w);
    if (ec && Math.random() < (s ? .25 : .6)) { this.earn('ecole', 17 * w); if (!s) { this.pt(a, 'ecole', 6); this.say('cours', w); } }
    const at = kind === 'hotel' ? this.lodge() : this.gate(); if (at) at.served += w; if (kind === 'hotel') this.pt(a, 'sejour', 3);
    this.agents.push({ ...a, s, st: 'hub', hub: at ? at.hub : 0, x: (at ? at.x - 2 : VILLAGE.x) + Math.random() * (at ? 4 : 16) - (at ? 0 : 8), z: (at ? at.z + 1 : VILLAGE.z + 3) + Math.random() * 6, y: 0, hd: 3.14, wait: 0, pause: Math.random() * 6, home: kind === 'pm' ? 985 + Math.random() * 20 : 850 + Math.random() * 150, ate: kind === 'pm', seen: new Set(), runs: 0, ph: Math.random() * 6.28, sp: 2.3 + s * .55 + Math.random() * .5, col: Math.floor(Math.random() * 8), off: Math.random() * 3 - 1.5 });
  }
  leave(a) {
    a.gone = true; if (!a.ate && a.runs) { this.pt(a, 'repas', -5); this.say('faim', a.w); } if (a.seen.size >= 5) { this.pt(a, 'varie', 4); this.say('varie', a.w); } if (!a.runs) this.pt(a, 'ferme', -14);
    this.today.satS += clamp(a.sat, 0, 100) * a.w; this.today.satN += a.w;
  }
  qmin(l) { return l.q.length * (this.aw || 1) / LIFTS[l.type].cap * 60; }
  decide(a) {
    const h = this.hubs[a.hub], T = this.time; if (!h) { this.leave(a); return; }
    const go = T > a.home || a.sat < 14; let opts = h.out.filter(o => !o.o.why && !(o.k === 'l' && T > LIFTS_END));
    if (go) {
      if (h.village || h.gate) return this.leave(a); let best = null, bd = 1e6;
      for (const o of opts) { const d = o.k === 'l' ? 200 + this.home[o.o.hb] : o.k === 'z' ? Math.abs(o.d2 - o.d) * 1.6 + this.home[o.to] : Math.min(...o.o.hubs.filter(q => q.d > o.d).map(q => q.d - o.d + this.home[q.h])); if (d < bd) { bd = d; best = o; } }
      if (!best) return this.leave(a); return this.take(a, best);
    }
    if (!a.ate && T > 690 && T < 840 && Math.random() < .75) {
      const r = h.resto.find(b => b.in + a.w <= BUILDS.resto.seats);
      if (r) { a.ate = true; r.in += a.w; r.served += a.w; a.st = 'resto'; a.o = r; a.pause = 35 + Math.random() * 25; a.x = r.x + Math.random() * 6 - 3; a.z = r.z + 3.4 + Math.random() * 2; this.earn('restos', this.meal * a.w * .62); const v = clamp((19 - this.meal) * .8, -10, 6); this.pt(a, 'repas', 5 + v); this.say(v < -4 ? 'repas' : 'miam', a.w); return; }
      if (h.resto.length && !a.pl) { a.pl = 1; this.pt(a, 'repas', -2); this.say('plein', a.w); }
    }
    let tot = 0; const calm = T < 880; for (const o of opts) {
      if (o.k === 'p') { const c = o.o.n / Math.max(1, o.o.m * .11); o.v = pref(a.s, o.o) * (a.seen.has(o.o) ? 1 : 1.7) * (.35 + .65 * o.o.q) / (1 + c); if (h.out.length > 1 && o.o.hubs.length && this.home[o.o.h1] > 1e5) o.v = 0; }
      else if (o.k === 'z') o.v = a.lastZ === o.o ? 0 : .55 * this.worth[o.to][a.s];
      else o.v = o.o.val[a.s] * (h.village || h.gate ? 1 : .8) / (1 + Math.pow(this.qmin(o.o) / 14, 1.4)) * (1 + LIFTS[o.o.type].comfort * .06) * (a.lastLift === o.o ? .6 : 1);
      if (o.v < .03) o.v = 0; else if (calm && o.k !== 'z') o.v *= Math.pow(this.lure(o), 1.3); tot += o.v;
    }
    if (tot > 0) { let r = Math.random() * tot; for (const o of opts) if ((r -= o.v) <= 0) return this.take(a, o); return this.take(a, opts[opts.length - 1]); }
    const ps = opts.filter(o => o.k === 'p').sort((x, y) => x.o.diff - y.o.diff); if (ps.length) return this.take(a, ps[0]);
    if (h.village || h.gate) { if (opts.length) { this.pt(a, 'dur', -9); this.say('dur', a.w); if (Math.random() < .5) return this.take(a, opts[0]); } else { this.pt(a, 'ferme', -4); if (!a.fe) { a.fe = 1; this.say('ferme', a.w); } } a.pause = 14; if (a.sat < 22) this.leave(a); return; }
    if (opts.length) return this.take(a, opts[0]); this.pt(a, 'ferme', -15); this.say('ferme', a.w); this.leave(a);
  }
  take(a, o) {
    if (o.k === 'z') { const p = o.o; Object.assign(a, { st: 'zone', o: p, d: o.d, d2: o.d2, to: o.to, lastZ: p, jump: 1 }); p.n += a.w; p.runs += a.w; return; }
    a.lastZ = null; if (o.k === 'p' && a.on === o.o) { a.st = 'piste'; a.o = o.o; a.d = o.d; a.o.n += a.w; return; }
    if (o.k === 'l') { a.st = 'queue'; a.o = o.o; a.wait = 0; o.o.q.push(a); }
    else {
      const p = o.o; a.st = 'piste'; a.o = p; a.d = o.d; a.jump = 1; p.n += a.w; p.runs += a.w; p.total += a.w; a.v = Math.min(a.v || 0, a.sp * .4); a.A = 0; a.lane = a.off; a.halt = p.m > 350 && Math.random() < .22 ? a.d + (.2 + Math.random() * .6) * (p.len - a.d) : 0; a.trip = !p.flat && Math.random() < (p.diff > a.s ? .09 : .02) ? a.d + (.15 + Math.random() * .7) * (p.len - a.d) : 0; a.rest = a.fall = 0;
      const over = p.diff - a.s - 1; let v = a.seen.has(p) ? 1.2 : 4.5, hard = 0; if (p.park && a.s) { v += 1.5 * a.s; this.say('freestyle', a.w); } if (p.park && !a.s) { hard = 5; this.say('dur', a.w); } if (over >= 1) { hard = 7 * over; this.say('dur', a.w); }
      if (hard) this.pt(a, 'dur', -hard);
      if (p.q < .45) { this.pt(a, 'neige', -Math.min(4, 1 + (.45 - p.q) * 12)); this.say('neige', a.w); } else if (p.q > .8 && !hard) { v += 1; this.say('bonneneige', a.w); }
      const c = p.n / Math.max(1, p.m * .11); if (c > 1) { this.pt(a, 'foule', -Math.min(6, 2 + 3 * (c - 1))); this.say('foule', a.w); }
      if (!hard) this.pt(a, 'ski', v); a.seen.add(p); a.runs++; p.q = Math.max(.05, p.q - a.w * WEAR / p.m * (this.weather().temp > 3 ? 1.6 : 1));
    }
  }
  // évite les collisions : celui de derrière ralentit et s'écarte
  spread() {
    const M = new Map(); for (const a of this.agents) if (a.st === 'piste') { a.room = 1; const l = M.get(a.o); l ? l.push(a) : M.set(a.o, [a]); }
    for (const l of M.values()) { if (l.length < 2) continue; l.sort((a, b) => a.d - b.d); for (let i = 0; i < l.length; i++) { const a = l[i]; for (let k = i + 1; k < l.length && k < i + 7; k++) { const b = l[k], e = b.d - a.d; if (e > 3) break; const s = (a.lat || 0) - (b.lat || 0); if (Math.abs(s) > 1.1) continue; a.room = Math.min(a.room, .55 + e * .15); a.lane = clamp((a.lane || 0) + (s >= 0 ? .12 : -.12), -1.9, 1.9); } } }
  }
  // vitesse et virages : on accélère dans la pente, on freine en traversée, on s'arrête parfois au bord
  ski(a, p, dt) {
    const c = along(p.s, a.d), s = p.s[c.i], e = p.s[c.i + 1], g = clamp((s.y - e.y) / (dist(s, e) || 1), 0, .8), air = p.park && parkY(p, a.d).air;
    if (a.halt && a.d >= a.halt) { a.halt = 0; a.rest = 1.5 + Math.random() * 3; a.lane = a.off > 0 ? 2.7 : -2.7; } if (a.trip && a.d >= a.trip && !air) { a.trip = 0; a.fall = 1.5 + Math.random() * 2; a.v = 0; }
    const cs = Math.cos(a.ph), want = a.rest > 0 ? 0 : a.sp * 1.1 * (p.g > .5 ? .8 : 1) * clamp(.72 + .28 * g / Math.max(.06, p.g || .2), .65, 1.35) * (1.18 - .36 * cs * cs) * (a.room || 1) * (p.len - a.d < 4 ? .7 : 1);
    if (a.fall > 0) { a.fall -= dt; a.v = 0; return; } if (a.rest > 0) a.rest -= dt;
    a.v = (a.v || 0) + (want - (a.v || 0)) * (1 - Math.exp(-dt * 2.5)); const ds = a.v * dt; a.d += ds;
    a.kk = (a.kk || (a.kk = .85 + Math.random() * .35)); const k = [.44, .42, .54][a.s] * a.kk * (1 + clamp(g - .25, 0, .4)), A = (p.park ? .45 : [1.75, 1.6, 1.05][a.s]) * (g < .07 ? .3 : 1); if (!air) a.ph += k * ds;
    a.A = (a.A || 0) + (A - (a.A || 0)) * (1 - Math.exp(-ds * .5)); a.k1 = k; a.off += ((a.lane === undefined ? a.off : a.lane) - a.off) * (1 - Math.exp(-ds * .35)); if (!(a.rest > 0) && Math.abs(a.lane) > 1.9) a.lane *= .5;
  }
  track(a, p, dt) {
    const c = along(p.s, a.d), i = c.i, S = p.s, s = S[i], e = S[i + 1], u0 = S[Math.max(0, i - 1)], u3 = S[Math.min(S.length - 1, i + 2)], u = clamp((a.d - s.d) / ((e.d - s.d) || 1), 0, 1), X = lerp(e.x - u0.x, u3.x - s.x, u), Z = lerp(e.z - u0.z, u3.z - s.z, u), L = Math.hypot(X, Z) || 1, tx = X / L, tz = Z / L, w = clamp(a.off + Math.sin(a.ph) * a.A, -2.9, 2.9); a.lat = w;
    this.glide(a, c.x - tz * w, c.z + tx * w, dt); a.hd = Math.atan2(tx, tz) - Math.atan(a.A * a.k1 * Math.cos(a.ph)); a.turn = Math.sin(a.ph) * clamp(a.A, 0, 1);
  }
  // place un skieur sur son tracé, en rattrapant en douceur l'écart au changement de piste
  glide(a, x, z, dt) { if (a.jump) { a.jump = 0; a.ox = a.x - x; a.oz = a.z - z; } const f = Math.exp(-dt * .45); a.ox = (a.ox || 0) * f; a.oz = (a.oz || 0) * f; a.x = x + a.ox; a.z = z + a.oz; }
  move(a, dt) {
    if (a.st === 'zone') {
      const p = a.o, dir = Math.sign(a.d2 - a.d) || 1; a.d += dir * 1.9 * dt; const c = along(p.s, a.d), s = p.s[c.i], e = p.s[c.i + 1], L = dist(s, e) || 1, tx = (e.x - s.x) / L * dir, tz = (e.z - s.z) / L * dir, w = 1.4 + a.off;
      this.glide(a, c.x - tz * w, c.z + tx * w, dt); a.hd = Math.atan2(tx, tz); if ((a.d2 - a.d) * dir <= 0) { p.n -= a.w; a.st = 'hub'; a.hub = a.to; a.pause = .3; } return;
    }
    if (a.st === 'hub') { if ((a.pause -= dt) <= 0) this.decide(a); return; }
    if (a.st === 'resto') { if ((a.pause -= dt) <= 0) { a.o.in -= a.w; a.st = 'hub'; a.hub = Math.max(0, a.o.hub); a.pause = 1; } return; }
    if (a.st === 'queue') { a.wait += dt; if (a.o.why || this.time > LIFTS_END) { a.o.q.splice(a.o.q.indexOf(a), 1); a.st = 'hub'; a.hub = a.o.ha; a.pause = 4; this.pt(a, 'ferme', -3); } return; }
    if (a.st === 'lift') {
      const l = a.o; if (l.broken > 0) { a.held = (a.held || 0) + dt; if (a.held > 12) { a.held = 0; this.pt(a, 'panne', -8); this.say('panne', a.w); a.st = 'hub'; a.hub = l.ha; a.pause = 2; a.x = l.a.x + Math.random() * 4 - 2; a.z = l.a.z + Math.random() * 4 - 2; } return; } a.d += LIFTS[l.type].speed * dt; const p = along(l.P, a.d); a.x = p.x + l.nx; a.z = p.z + l.nz; a.y = p.y; a.hd = l.hd;
      if (a.d >= l.len) { a.st = 'hub'; a.hub = l.hb; a.pause = 1 + Math.random() * 3; a.lastLift = l; a.x = l.b.x + Math.random() * 4 - 2; a.z = l.b.z + Math.random() * 4 - 2; this.pt(a, 'confort', LIFTS[l.type].comfort * .4); } return;
    }
    if (a.st === 'piste') {
      const p = a.o, d0 = a.d; this.ski(a, p, dt); if (a.rest > 0 || a.fall > 0) return this.track(a, p, dt);
      for (const q of p.hubs) if (q.d > d0 + .001 && q.d <= a.d && q.d < p.len - 3) if (this.time > a.home || Math.random() < .45) { p.n -= a.w; a.hub = q.h; a.d = q.d; const h = this.hubs[q.h]; if (this.time > a.home && (h.village || h.gate)) { this.leave(a); return; } a.st = 'hub'; a.pause = 0; a.on = p; this.decide(a); a.on = null; if (a.st !== 'piste') return; if (a.o !== p) return; break; }
      this.track(a, p, dt);
      if (a.d >= p.len) { p.n -= a.w; a.st = 'hub'; a.hub = p.h1; a.pause = 1 + Math.random() * 2; }
    }
  }
  // ---------- temps ----------
  tick(dt) { while (dt > 0) { const s = Math.min(dt, .8); this.step(s); dt -= s; if (this.seasonEnd || this.broke) return; } }
  step(dt) {
    const t0 = this.time; this.time += dt; const T = this.time, W = this.weather(), k = 1 - Math.exp(-dt / 25), h = dt / 60;
    this.sm.t += (W.W.t - this.sm.t) * k; this.sm.wind += (W.W.wind - this.sm.wind) * k; this.sm.cloud += (W.W.cloud - this.sm.cloud) * k;
    const cross = m => t0 < m && T >= m;
    // manteau neigeux
    for (const i of [0, 1]) { const t = this.tempAt(i ? this.T.max : this.T.vh, W.temp); let d = 0; if (W.W.snow) d += t < 1.2 ? W.W.snow : -.8; if (t > 1.5) d -= (t - 1.5) * .13; else d -= this.depth[i] > 90 ? .12 : .02; if (i && d > 0) this.snow24 += d * h; this.depth[i] = clamp(this.depth[i] + d * h, 0, 260); }
    if (W.temp > 2) for (const p of this.pistes) p.art = Math.max(0, p.art - (W.temp - 2) * .06 * h);
    if (W.W.snow && W.temp < 1) for (const p of this.pistes) p.q = Math.max(.35, p.q - .035 * h * W.W.snow);
    if (Math.floor(t0 / 10) !== Math.floor(T / 10)) { this.status(); this.pulls(); }
    if (cross(LIFTS_END)) this.route();
    for (const l of this.lifts) {
      if (l.broken > 0) { l.broken -= dt; if (l.broken <= 0) { l.broken = 0; this.status(); this.event(`${l.name} repart.`, 'ok'); } }
      const on = !l.why && T < LIFTS_END && T > OPEN - 20; l.on = on; l.credit = on ? Math.min(l.credit + LIFTS[l.type].cap / 60 * dt, (this.aw || 1) * 1.5 + 6) : 0;
      while (l.q.length && l.credit >= l.q[0].w && l.q[0].wait > 1.6) { const a = l.q.shift(); l.credit -= a.w; a.st = 'lift'; a.d = 0; l.rides += a.w; l.ws = (l.ws || 0) + a.wait * a.w; this.today.wait += a.wait * a.w; this.today.waitN += a.w; if (a.wait > 12) { this.pt(a, 'attente', -Math.min(12, (a.wait - 12) * .3)); this.say('attente', a.w); } else if (a.wait < 5) this.pt(a, 'attente', .6); }
      for (let i = 0; i < l.q.length; i++) { const a = l.q[i], row = Math.floor(i / 4), r = row % 16, s = Math.floor(row / 16); const tx = l.a.x - l.dx * (2.5 + r * .9) + l.dz * ((i % 4 - 1.5) * .8 + s * 4), tz = l.a.z - l.dz * (2.5 + r * .9) - l.dx * ((i % 4 - 1.5) * .8 + s * 4), D = Math.hypot(tx - a.x, tz - a.z), c = D > .01 ? Math.min(1, Math.max(3.2 * dt / D, dt * .5)) : 1; a.go = D; if (D > .6) a.hd = Math.atan2(tx - a.x, tz - a.z); else a.hd = l.hd; a.x += (tx - a.x) * c; a.z += (tz - a.z) * c; }
      if (on && l.rides > 100 && Math.random() < dt / 510 * (l.care ? .5 : 1) * (.012 + l.wear * .22)) { l.broken = l.care ? 8 + Math.random() * 4 : 50 + Math.random() * 90; this.status(); this.event(l.care ? `Petite panne sur ${l.name} : le technicien s’en occupe.` : `Panne sur ${l.name}. Envoie une équipe pour accélérer.`, l.care ? '' : 'bad'); }
    }
    while (this.arr.length && this.arr[this.arr.length - 1].t <= T) this.spawn(this.arr.pop().kind);
    this.spread(); for (const a of this.agents) if (!a.gone) this.move(a, dt); if (this.agents.some(a => a.gone)) this.agents = this.agents.filter(a => !a.gone);
    if (cross(480)) this.plan(); if (cross(CLOSE)) this.close();
    if (T >= 1440) { this.time -= 1440; this.day++; this.wx.shift(); this.addWx(); this.lifts.forEach(l => l.wear = clamp(l.wear + (l.care ? -.1 : .022), 0, 1)); this.pistes.forEach(p => { p.runs0 = p.runs; p.runs = 0; }); this.lifts.forEach(l => { l.rides0 = l.rides; l.rides = 0; l.ws0 = l.ws || 0; l.ws = 0; }); this.builds.forEach(b => { b.served0 = b.served; b.served = 0; }); this.newBook(); this.planned = false; }
    if (cross(360)) this.night();
  }
  night() {
    const W = this.weather(); let left = this.groomers * GROOMER.m; this.pistes.slice().sort((a, b) => a.q - b.q).forEach(p => { if (p.conn && p.open && left > 0) { const f = Math.min(1, left / p.m); p.q = lerp(p.q, 1, f); left -= p.m; } });
    if (this.pistes.length) this.pay('neige', this.groomers * GROOMER.night); let made = 0, cold = W.temp < -1.5;
    for (const p of this.pistes) if (p.cannons && this.autoCannon && this.pdepth(p) < 70 && cold) { p.art += clamp(5 - W.temp * 1.4, 5, 18); made += p.m * .4; } if (made) this.pay('neige', made);
    this.risk = clamp(Math.round(1 + this.snow24 / 13 + (W.wind > 50 ? 1 : 0) + (W.temp > 2 && this.depth[1] > 80 ? 1 : 0)), 1, 5); this.snow24 *= .25;
    const ex = this.pistes.filter(p => p.diff >= 2 && p.conn); if (this.risk >= 4 && ex.length) { if (this.autoPida && this.cash > this.pida()) this.secure(); else { ex.forEach(p => p.aval = true); this.event(`Risque d’avalanche ${this.risk} sur 5 : pistes rouges et noires fermées. Va dans Neige pour les sécuriser.`, 'bad'); } } else this.pistes.forEach(p => p.aval = false);
    this.status(); this.onMorning && this.onMorning();
  }
  pida() { return 1500 + 700 * this.pistes.filter(p => p.diff >= 2).length; }
  secure() { this.pay('neige', this.pida()); this.pistes.forEach(p => p.aval = false); this.status(); this.event('Avalanches déclenchées : le haut du domaine rouvre.', 'ok'); }
  // contrat d'entretien : prix par jour
  carePrice(l) { return Math.round(l.cost * .003 / 10) * 10; }
  costs() { return { entretien: this.lifts.reduce((a, l) => a + (l.care ? this.carePrice(l) : 0), 0), remontees: this.lifts.reduce((a, l) => a + LIFTS[l.type].day * (l.open ? 1 : .3), 0), pistes: this.pistes.reduce((a, p) => a + p.m * .32 * (p.open ? 1 : .2), 0), batiments: this.builds.reduce((a, b) => a + BUILDS[b.type].day, 0), personnel: 900 + this.today.visitors * 2.2, interets: this.loan * .002 }; }
  repStep(sat, n) { return (sat - this.rep) * .16 + Math.min(.4, n / 5000); }
  close() {
    for (const a of this.agents) if (!a.gone) this.leave(a); this.agents = []; this.lifts.forEach(l => l.q = []); this.pistes.forEach(p => p.n = 0); this.builds.forEach(b => b.in = 0);
    const c = this.costs(); for (const k in c) this.pay(k, c[k]); for (const b of this.builds) if (BUILDS[b.type].beds) this.earn('hotels', Math.round(BUILDS[b.type].beds * (this.occ || 0)) * Math.round(this.room * (BUILDS[b.type].rate || .8)));
    for (const v of this.villages()) if (v.fill) this.earn('commerces', Math.round(v.beds * (this.occ || 0) * v.fill) * 14);
    const t = this.today, sum = o => Object.values(o).reduce((a, b) => a + b, 0), sat = t.satN ? t.satS / t.satN : 0, rec = { day: this.day, season: this.season, visitors: t.visitors, sat, inn: sum(t.in), out: sum(t.out), net: sum(t.in) - sum(t.out), book: { in: { ...t.in }, out: { ...t.out } }, talk: { ...t.talk }, pts: Object.fromEntries(Object.entries(t.pts || {}).map(([k, v]) => [k, +(v / (t.satN || 1)).toFixed(1)])), wait: t.waitN ? t.wait / t.waitN : 0, wx: this.wx[0].am };
    this.last = rec; this.history.push(rec); if (this.history.length > 80) this.history.shift(); this.totals.visitors += t.visitors; this.totals.net += rec.net; this.totals.sat += t.satS; this.totals.satW += t.satN;
    if (t.satN) this.rep = clamp(this.rep + this.repStep(sat, t.visitors), 0, 100); this.goals(); this.onClose && this.onClose(rec);
    if (this.cash < -120000) this.broke = true; else if (this.day >= DAYS) this.seasonEnd = true;
  }
  goals() { while (this.goal < GOALS.length && GOALS[this.goal].ok(this)) { const g = GOALS[this.goal++]; this.earn('primes', g.r); this.event(`Objectif atteint : ${g.t}. Prime de ${g.r.toLocaleString('fr-FR')}\u00a0€.`, 'ok'); } }
  nextSeason() { this.season++; this.day = 1; this.time = 440; this.seasonEnd = false; this.depth = this.massif.snow.map(v => v * (.85 + Math.random() * .3)); this.pistes.forEach(p => { p.art = 0; p.q = 1; p.aval = false; }); this.lifts.forEach(l => { l.wear *= .4; l.broken = 0; }); this.wx = []; for (let i = 0; i < 6; i++) this.addWx(); this.sm = null; this.totals = { visitors: 0, net: 0, sat: 0, satW: 0 }; this.newBook(); this.planned = false; this.agents = []; this.graph(); }
  // altitudes des deux gares, en mètres
  alts(l) { return [this.T.alt(this.T.h(l.a.x, l.a.z)), this.T.alt(this.T.h(l.b.x, l.b.z))]; }
  // pistes classées par nombre de descentes : 'jour' (la veille tant que personne n'a skié) ou 'total'
  ranking(mode) {
    const P = this.pistes.filter(p => !p.flat), live = P.some(p => p.runs), v = p => mode === 'total' ? p.total : live ? p.runs : p.runs0, sum = P.reduce((a, p) => a + v(p), 0);
    return { live, sum, list: P.map(p => ({ p, n: v(p), part: sum ? v(p) / sum : 0 })).sort((a, b) => b.n - a.n) };
  }
  // ---------- conseils ----------
  // chaque conseil : titre, explication, et une action { t: libellé, k: type, v: valeur }
  satTips() {
    const live = this.today.visitors > 100 && this.time > 700, r = live ? this.today : this.last, out = []; if (!r || !r.visitors) return out; const T = r.talk, n = r.visitors, f = v => Math.round(v).toLocaleString('fr-FR'), P = this.pistes.filter(p => p.conn && !p.flat);
    const add = (k, w, title, text, act) => { if ((T[k] || 0) > n * .04) out.push({ w: T[k] / n * w, title, text: `${text} Signalé ${f(T[k])} fois ${live ? 'aujourd’hui' : 'le jour ' + r.day}.`, act }); };
    const fair = Math.min(PASS_MAX, Math.round(this.fair())); if (this.pass > fair) add('cher', 1.6, `Baisse le forfait vers ${fair} €`, `À ${this.pass} €, il est trop cher pour ${this.km().toFixed(1).replace('.', ',')} km de pistes. Agrandir le domaine permettra de le remonter.`, { t: `Passer à ${fair} €`, k: 'pass', v: fair });
    if (this.pass < fair - 3 && (T.attente || 0) + (T.foule || 0) > n * .3) out.push({ w: Math.min(1, ((T.attente || 0) + (T.foule || 0)) / n * .5), title: `Remonte le forfait vers ${fair} €`, text: `Ton domaine vaut plus que ${this.pass} € et il y a trop de monde. Tu auras moins d’attente et plus de recettes.`, act: { t: `Passer à ${fair} €`, k: 'pass', v: fair } });
    const wait = l => (l.rides ? l.ws / l.rides : l.rides0 ? l.ws0 / l.rides0 : 0) || 0, L = this.lifts.filter(l => l.conn).sort((a, b) => wait(b) - wait(a))[0];
    if (L) { const u = this.upgrades(L).find(q => LIFTS[q.type].cap > LIFTS[L.type].cap); add('attente', 1.3, `Réduis l’attente à ${L.name}`, `On y attend ${Math.max(1, Math.round(wait(L)))} min en moyenne. ${u ? `Un ${LIFTS[u.type].name.toLowerCase()} y ferait passer ${f(LIFTS[u.type].cap)} pers./h au lieu de ${f(LIFTS[L.type].cap)}.` : 'Construis une deuxième remontée à côté pour partager le flux.'}`, u ? { t: 'Moderniser', k: 'sel', v: L.id, fx: { k: 'up', id: L.id, type: u.type } } : { t: 'Voir les remontées', k: 'tab', v: 'lift', fx: { k: 'twin', id: L.id } }); }
    const H = this.lifts.find(l => l.conn && !this.hubs[l.hb].out.some(o => o.k === 'p' && !o.o.park && o.o.diff < 2)); add('dur', 1.5, H ? `Trace une piste facile depuis ${H.name}` : 'Ajoute des pistes vertes et bleues', H ? 'Son sommet ne propose aucune verte ni bleue : les débutants y sont coincés. Fais de larges virages pour adoucir la pente.' : 'Certains skieurs se retrouvent sur des pistes trop raides. Pars de chaque sommet avec au moins une piste facile.', { t: 'Tracé automatique', k: 'auto', v: 1, fx: { k: 'run', want: 1, id: H && H.id } });
    const bad = P.slice().sort((a, b) => a.q - b.q)[0], need = Math.ceil(this.pistes.reduce((a, p) => a + (p.conn ? p.m : 0), 0) / GROOMER.m), thin = P.find(p => this.pdepth(p) < 25 && !p.cannons);
    if (bad) add('neige', 1.4, need > this.groomers ? `Achète ${need - this.groomers > 1 ? need - this.groomers + ' dameuses' : 'une dameuse'}` : `Soulage ${bad.name}`, need > this.groomers ? `Tu en as ${this.groomers}, il en faut ${need} pour damer tout le domaine chaque nuit.` : 'Elle s’abîme dans la journée car trop de monde y passe. Trace une autre piste depuis le même sommet.', need > this.groomers ? { t: 'Ouvrir Neige', k: 'tab', v: 'snow', fx: { k: 'groom', n: need - this.groomers } } : { t: 'Tracer une piste', k: 'draw', fx: { k: 'run', want: bad.diff } });
    if (thin && !thin.flat) out.push({ w: .5, title: `Équipe ${thin.name} de canons`, text: `Il n’y reste que ${this.pdepth(thin)} cm de neige. Elle ferme sous 15 cm.`, act: { t: 'Voir la piste', k: 'sel', v: thin.id, fx: { k: 'cannon', id: thin.id } } });
    const busy = P.slice().sort((a, b) => (b.runs || b.runs0) / b.m - (a.runs || a.runs0) / a.m)[0]; if (busy) add('foule', 1.1, 'Répartis les skieurs sur plus de pistes', `${busy.name} est la plus chargée. Une deuxième piste depuis le même sommet, ou une liaison plate vers un autre secteur, la soulagera.`, { t: 'Tracer une piste', k: 'draw', fx: { k: 'run', want: busy.diff } });
    const R = this.builds.filter(b => b.type === 'resto'), off = R.find(b => b.hub < 0); if (R.length && T.plein > n * .04) add('plein', 1, 'Ouvre un autre restaurant', 'Le tien affiche complet à midi. Pose le nouveau près d’un sommet différent.', { t: 'Placer un restaurant', k: 'build', v: 'resto' }); else add('faim', 1, off ? 'Déplace le restaurant isolé' : R.length ? 'Ouvre un restaurant sur un autre secteur' : 'Ouvre un restaurant d’altitude', off ? 'Aucune gare ni piste ne passe à côté, personne n’y va.' : 'Des skieurs repartent sans avoir mangé. Place-le près du sommet le plus fréquenté.', { t: 'Placer un restaurant', k: 'build', v: 'resto' });
    add('repas', 1, 'Baisse le prix du repas', `À ${this.meal} €, il est jugé trop cher. Autour de 19 €, la pause redevient un bon moment.`, { t: 'Passer à 19 €', k: 'meal', v: 19 });
    add('parking', .9, 'Agrandis le parking', 'Des visiteurs font demi-tour faute de place.', { t: 'Placer un parking', k: 'build', v: 'parking' });
    const worn = this.lifts.filter(l => !l.care).sort((a, b) => b.wear - a.wear)[0]; if (worn && (worn.wear > .35 || T.panne)) out.push({ w: T.panne ? 1.2 * T.panne / n + .3 : .35, title: `Fais réviser ${worn.name}`, text: `Usure : ${Math.round(worn.wear * 100)} %. Plus elle monte, plus les pannes sont fréquentes, et une panne bloque les skieurs en pleine montée. Un contrat d’entretien t’évite d’y penser.`, act: { t: 'Voir la remontée', k: 'sel', v: worn.id, fx: { k: 'serv', id: worn.id } } });
    const bus = this.lifts.length > 3 && this.last && this.spotFor('navette'); if (bus) out.push({ w: .45, title: `Amène une navette à ${bus.near}`, text: 'Ce secteur est trop loin du village : presque personne n’a le temps d’y monter. Avec une gare de navettes, des skieurs y commenceront leur journée.', act: { t: 'Placer la navette', k: 'build', v: 'navette' } });
    if (!this.builds.some(b => b.type === 'ecole')) out.push({ w: .3, title: 'Construis une école de ski', text: 'Les débutants qui prennent un cours sont nettement plus contents, et elle rapporte de l’argent.', act: { t: 'Placer l’école', k: 'build', v: 'ecole' } });
    if (P.length < 5) out.push({ w: .28, title: 'Varie les pistes', text: `Un skieur qui descend cinq pistes différentes repart plus satisfait. Tu en as ${P.length}.`, act: { t: 'Tracer une piste', k: 'draw' } }); else if (!P.some(p => p.park)) out.push({ w: .2, title: 'Ouvre une piste freestyle', text: 'Les bons skieurs adorent les bosses et les sauts.', act: { t: 'Tracer', k: 'park' } });
    return out.sort((a, b) => b.w - a.w);
  }
  // avancement et conseils pour l'objectif en cours
  goalTips() {
    const g = GOALS[this.goal]; if (!g) return null; const f = v => Math.round(v).toLocaleString('fr-FR'), km = this.km(), l = this.last, out = [], add = (title, text, act) => out.push({ title, text, act }), t = g.t, P = this.pistes.filter(p => p.conn && !p.flat); let prog = null;
    const km1 = v => v.toFixed(1).replace('.', ','), draw = { t: 'Tracer une piste', k: 'draw' }, stuck = [...this.lifts, ...this.pistes].find(o => !o.conn);
    if (this.goal > 1 && stuck) add(`Relie ${stuck.name}`, stuck.P ? (stuck.up ? 'Il lui manque une piste de retour depuis son sommet.' : 'Sa gare du bas n’est pas accessible depuis le village.') : 'Personne ne peut l’utiliser : son départ ou son arrivée n’est relié à rien.', { t: 'Proposer une liaison', k: 'prop', v: stuck.id });
    const crowd = N => {
      prog = [l ? l.visitors : 0, N, 'skieurs lors de la dernière journée']; const base = this.demand(1), sum = d => d.day + d.pm + d.hotel, now = sum(base), fair = Math.round(this.fair()), gain = m => sum(this.demand(1, m)) - now, C = [];
      if (!now) { const c = this.lifts.some(q => q.conn) && P.length; add(c ? 'Rouvre tes pistes et remontées' : 'Relie une remontée et une piste au village', c ? 'Tout est fermé en ce moment. Vérifie la neige, le vent et le risque d’avalanche.' : 'Sans domaine ouvert, personne ne vient.', { t: c ? 'Ouvrir Neige' : 'Voir les pistes', k: 'tab', v: c ? 'snow' : 'piste', fx: c ? { k: 'open' } : null }); return; }
      if (this.pass > fair) C.push([gain({ pass: fair }), `Baisse le forfait vers ${fair} €`, 'C’est le prix que les skieurs jugent juste pour ton domaine.', { t: `Passer à ${fair} €`, k: 'pass', v: fair }]);
      else { const v = Math.max(10, Math.round(this.pass * .85)); C.push([gain({ pass: v }) * .6, `Baisse le forfait à ${v} € le temps d’atteindre l’objectif`, 'Tu gagneras moins par personne, mais tu attireras plus de monde.', { t: `Passer à ${v} €`, k: 'pass', v, manual: true }]); }
      C.push([gain({ km: 2 }), 'Ajoute 2 km de pistes', `Tu en as ${km1(km)} km. Plus le domaine est grand, plus on vient de loin.`, draw]); const miss = [0, 1, 2, 3].filter(d => !P.some(p => !p.park && p.diff === d)); if (miss.length) C.push([gain({ kinds: 1 }), `Trace une piste ${DIFFS[miss[0]].name}`, 'Chaque nouvelle couleur attire un public différent.', { t: 'Tracé automatique', k: 'auto', v: miss[0] }]);
      if (km > 10 && this.offers().length) C.push([gain({ km: 5 }) * .5, 'Achète une parcelle voisine', 'De la place pour un nouveau secteur, donc bien plus de pistes.', { t: 'Voir les parcelles', k: 'tab', v: 'house', fx: { k: 'zone' } }]);
      const lots = gain({ cars: 400 }); if (lots > 20) C.push([lots, 'Construis un parking', 'Les places limitent déjà la fréquentation.', { t: 'Placer un parking', k: 'build', v: 'parking' }]);
      C.filter(c => c[0] > 5).sort((a, b) => b[0] - a[0]).slice(0, 3).forEach(c => add(c[1], `${c[2]} Environ +${f(c[0])} skieurs demain.`, c[3]));
      const ph = PHASES.find(p => p.f > phase(this.day).f && p.to > this.day), i = ph ? PHASES.indexOf(ph) : -1; if (now < N && ph) add(`Prépare-toi pour : ${ph.name.charAt(0).toLowerCase() + ph.name.slice(1)}`, `L’affluence monte à partir du jour ${PHASES[i - 1].to + 1}. Agrandis-toi avant. Prévision pour demain : ${f(now)} skieurs.`, null);
    };
    if (t.includes('première remontée')) add('Pose un télésiège depuis le village', 'Mets une gare dans le cercle vert, l’autre 800 à 1 200 m plus haut. Garde environ 100 000 € pour la piste.', { t: 'Placer un télésiège', k: 'lift', v: 'siege' });
    else if (t.includes('revient au village')) { const q = this.lifts.find(x => x.up) || this.lifts[0]; if (q && !q.up) add('Relie d’abord la gare du bas', 'Elle est hors du village. Si elle est à moins de 500 m, un bouton « Relier au village » apparaît.', { t: 'Voir la remontée', k: 'sel', v: q.id, fx: { k: 'prop', id: q.id } }); add(q ? 'Descends du sommet jusqu’au village' : 'Construis d’abord une remontée', q ? 'Pars de la gare du haut, pose des points de gauche à droite en descendant, et termine sur la gare du bas ou dans le cercle vert.' : 'Une piste a besoin d’une remontée pour être utilisée.', q ? draw : { t: 'Placer un télésiège', k: 'lift', v: 'siege' }); if (q) add('Vise une piste bleue', 'Reste sur les zones vertes et bleues du terrain. Une première piste facile convient à presque tout le monde.', null); }
    else if (/skieurs en une journée/.test(t)) crowd(t.includes('300') ? 300 : t.includes('1 200') ? 1200 : 3000);
    else if (t.includes('restaurant')) add('Place-le près d’un sommet', this.cash < BUILDS.resto.cost ? `Il coûte ${f(BUILDS.resto.cost)} €. Il te manque ${f(BUILDS.resto.cost - this.cash)} € : laisse passer quelques journées.` : 'Un restaurant à côté d’une gare du haut voit passer le plus de skieurs entre 11 h 30 et 14 h.', { t: 'Placer un restaurant', k: 'build', v: 'resto' });
    else if (t.includes('satisfaction')) { prog = [l ? l.sat : 0, 65, '% lors de la dernière journée']; this.satTips().slice(0, 3).forEach(x => out.push(x)); if (!out.length) add('Fais tourner la station une journée', 'Les avis des clients montreront ce qu’il faut améliorer.', null); }
    else if (/km de pistes/.test(t)) {
      const N = t.includes('20') ? 20 : 8; prog = [km, N, 'km de pistes reliées']; const c = this.lifts.filter(q => q.conn).map(q => [this.hubs[q.hb].out.filter(o => o.k === 'p').length, q]).sort((a, b) => a[0] - b[0])[0]; const one = Math.round((N - km) * 1000);
      if (c && c[0] < 4) add(`Trace d’autres pistes depuis ${c[1].name}`, `Son sommet ne dessert que ${c[0]} piste${c[0] > 1 ? 's' : ''}. Il manque ${km1(one / 1000)} km, soit environ ${f(Math.round(one * PISTE_M / 1000) * 1000)} €.`, { ...draw, fx: { k: 'run', id: c[1].id } }); add('Fais de larges virages', 'Une piste sinueuse est plus longue et plus facile. Les liaisons plates ne comptent pas.', null); add('Ouvre un nouveau secteur', 'Une remontée qui part d’un sommet existant double vite tes possibilités.', { t: 'Voir les remontées', k: 'tab', v: 'lift', fx: { k: 'sector' } }); if (this.offers().length && km > 5) add('Agrandis ton terrain', 'Une parcelle voisine offre autant de place que le terrain de départ.', { t: 'Voir les parcelles', k: 'tab', v: 'house', fx: { k: 'zone' } });
    } else if (t.includes('quatre couleurs')) {
      const miss = [0, 1, 2, 3].filter(d => !P.some(p => p.diff === d)); prog = [4 - miss.length, 4, 'couleurs']; const how = ['Pente maximale de 22 %. Traverse la montagne en biais, ou pars d’une remontée courte près du village.', 'Entre 22 et 34 % : de larges virages suffisent en général.', 'Entre 34 et 50 % : descends assez droit dans les zones rouges du terrain.', 'Plus de 50 % : pars d’un sommet raide. Si le relief ne suffit pas, le tracé automatique te propose de raidir la montagne.']; miss.forEach(d => add(`Trace une piste ${DIFFS[d].name}`, how[d], { t: 'Tracé automatique', k: 'auto', v: d }));
    } else if (t.includes('réputation')) { prog = [this.rep, 80, 'de réputation']; const s = l ? l.sat : 0; const low = Object.entries((l && l.pts) || {}).filter(([k, v]) => v <= -1 && k !== 'meteo').sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, v]) => `${POINTS[k].toLowerCase()} −${f(-v)}`);
      add(s > 80 ? 'Continue comme ça' : `Gagne ${Math.max(1, Math.ceil(80 - s))} points de satisfaction`, s > 80 ? 'Chaque bonne journée rapproche ta réputation de ta satisfaction.' : `Chaque soir, la réputation se rapproche de la satisfaction du jour : ${f(s)} % la dernière fois. ${low.length ? `Ce qui te coûte le plus de points : ${low.join(', ')}. ` : ''}Le détail est dans Clients.`, null); this.satTips().slice(0, 3).forEach(x => out.push(x)); }
    else if (t.includes('satellite')) add('Choisis un vallon éloigné', this.cash < BUILDS.hameau.cost ? `Il coûte ${f(BUILDS.hameau.cost)} €. Mets de côté.` : 'Il se pose près de la gare du bas d’une remontée, à plus de 900 m du village, sur un terrain doux. S’il est trop pentu, aplanis-le.', { t: 'Placer le village', k: 'build', v: 'hameau' });
    else if (t.includes('vacanciers')) { prog = [this.guests(), 1000, 'vacanciers la nuit dernière']; add('Ajoute des lits', `Tu en as ${f(this.beds())}. Une résidence en apporte 320 d’un coup.`, { t: 'Placer une résidence', k: 'build', v: 'residence' }); if (this.beds() > 800) add('Fais baisser le prix de la nuit', `À ${this.room} €, ${Math.round((this.occ || 0) * 100)} % des lits sont occupés. Des commerces et plus de pistes attirent aussi les séjours.`, { t: 'Ouvrir Gestion', k: 'tab', v: 'coin' }); }
    else if (t.includes('freestyle')) add('Trace ou transforme une piste', 'Il faut au moins 550 m et une pente régulière. Tu peux aussi ouvrir une piste existante et toucher « Ajouter bosses et sauts ».', { t: 'Tracer', k: 'park' });
    return { goal: t, prize: g.r, prog, tips: out.slice(0, 4) };
  }
  // ---------- application des conseils ----------
  fixOf(a) { return !a ? null : a.fx !== undefined ? a.fx : { draw: { k: 'run' }, auto: { k: 'run', want: a.v }, park: { k: 'park' }, build: { k: 'build', type: a.v }, lift: { k: 'sector' }, prop: { k: 'prop', id: a.v }, pass: { k: 'pass', v: a.v }, meal: { k: 'meal', v: a.v } }[a.k] || null; }
  // prépare un conseil sans rien changer : { text, cost, go, show, at } ou { err }
  fixPlan(x, budget = this.cash) {
    const eur = v => Math.round(v).toLocaleString('fr-FR') + ' €', L = this.lifts.find(l => l.id === x.id), P = this.pistes.find(p => p.id === x.id), no = err => ({ err }), done = r => (r && r.err) || (typeof r === 'string' ? r : ''), way = w => ({ kind: 'piste', ...w }), GONE = 'Ce conseil n’est plus d’actualité';
    if (x.k === 'pass' || x.k === 'meal') return { text: `${x.k === 'pass' ? 'Forfait' : 'Repas'} à ${eur(x.v)}`, cost: 0, go: () => { this[x.k] = x.v; return ''; } };
    if (x.k === 'up') { const u = L && this.upgrades(L).find(q => q.type === x.type); if (u && u.cost > budget) { const t = this.fixPlan({ k: 'twin', id: x.id }, budget); if (!t.err && t.cost < u.cost) return t; } return u ? { text: `${L.name} devient un ${LIFTS[x.type].name.toLowerCase()}`, cost: u.cost, at: L.b, go: () => this.upgrade(L, x.type) } : no(GONE); }
    if (x.k === 'groom') { x = { ...x, n: Math.max(1, Math.min(x.n, Math.floor(budget / GROOMER.cost))) }; return { text: x.n > 1 ? `Achat de ${x.n} dameuses` : 'Achat d’une dameuse', cost: x.n * GROOMER.cost, go: () => { this.spend(x.n * GROOMER.cost); this.groomers += x.n; return ''; } }; }
    if (x.k === 'cannon') return P && !P.cannons ? { text: `Canons à neige sur ${P.name}`, cost: P.m * CANNON_M, at: P.s[P.s.length >> 1], go: () => { this.spend(P.m * CANNON_M); P.cannons = true; this.version++; return ''; } } : no(GONE);
    if (x.k === 'serv') return L ? { text: `Révision de ${L.name}`, cost: Math.round(L.cost * .025), at: L.a, go: () => { this.pay('remontees', L.cost * .025); L.wear = 0; return ''; } } : no(GONE);
    if (x.k === 'zone') { const z = this.offers().sort((a, b) => a.cost - b.cost)[0]; return z ? { text: `Achat de la parcelle ${z.name}`, cost: z.cost, at: zoneXZ(z.key), go: () => this.buyZone(z.key) } : no('Tu possèdes déjà tout le massif'); }
    if (x.k === 'open') { const shut = [...this.lifts, ...this.pistes].filter(o => !o.open), av = this.pistes.some(p => p.aval); return shut.length || av ? { text: 'Réouverture du domaine', cost: av ? this.pida() : 0, go: () => { shut.forEach(o => { o.open = true; }); if (av) this.secure(); this.status(); return ''; } } : no('C’est la météo ou le manque de neige : il faut attendre'); }
    if (x.k === 'prop') { const o = L || P; if (!o || o.conn) return no(GONE); const w = this.walk(o); if (w) return { text: `Chemin à pied entre ${o.name} et le village`, cost: w.cost, at: this.foot(o), go: () => this.linkVillage(o) }; const q = this.proposals(o), b = q.find(z => z.cost <= budget) || q[0]; return b ? { text: `${b.kind === 'lift' ? 'Remontée' : b.flat ? 'Liaison plate' : 'Piste ' + DIFFS[b.e.diff].name}${b.grade ? ' avec terrassement' : ''} pour relier ${o.name}`, cost: b.cost, show: b, go: () => done(this.applyLink(b)) } : no('Aucune liaison possible pour le moment'); }
    if (x.k === 'park') {
      const c = this.pistes.filter(p => p.conn && p.diff > 0).map(p => [p, this.parkOffer(p)]).filter(([, o]) => o && !o.err).filter(([p]) => p.diff !== 1 || this.pistes.filter(q => q.conn && !q.flat && !q.park && q.diff < 2).length > 1).sort((a, b) => a[1].cost - b[1].cost)[0];
      return c ? { text: `${c[0].name} devient une piste freestyle`, cost: c[1].cost, at: c[0].s[c[0].s.length >> 1], go: () => this.makePark(c[0]) } : no('Aucune piste ne convient : trace d’abord une bleue ou une rouge d’au moins 550 m');
    }
    if (x.k === 'twin') { if (!L) return no(GONE); for (const s of [7, -7, 14, -14]) { const px = L.dz * s, pz = -L.dx * s, w = this.liftType(L.type, { x: L.a.x + px, z: L.a.z + pz }, { x: L.b.x + px, z: L.b.z + pz }); if (w && !this.lifts.some(q => dist(q.a, w.a) < 5 || dist(q.b, w.b) < 5)) return { text: `Deuxième remontée à côté de ${L.name}`, cost: w.cost, show: w, go: () => done(this.applyLink(w)) }; } return no('Pas la place pour une remontée à côté'); }
    if (x.k === 'build') { const q = this.spotFor(x.type); return q ? { text: `${BUILDS[x.type].name.split(',')[0]} ${q.near ? 'près de ' + q.near : 'près du village'}`, cost: BUILDS[x.type].cost, at: q, go: () => done(this.addBuild(x.type, q.x, q.z)) } : no('Aucun bon emplacement libre'); }
    if (x.k === 'run') {
      const r = this.runFor(x.want, L, budget); return r ? { text: `Piste ${DIFFS[r.diff].name} de ${Math.round(r.e.m).toLocaleString('fr-FR')} m depuis ${r.l.name}${r.plan ? ', relief raidi' : ''}`, cost: r.cost, show: way({ pts: r.pts, e: r.e }), go: () => {
        if (r.cost > this.cash) return 'Budget insuffisant'; this.undo = []; if (r.plan) for (const q of r.plan.plan) { const bad = this.earth('steep', ...q); if (bad) { while (this.undo.length) this.earthUndo(); return bad; } } const p = this.addPiste(r.pts); if (p.err) while (this.undo.length) this.earthUndo(); this.undo = []; return done(p); } } : no('Pas de nouveau tracé intéressant depuis tes remontées. Ouvre plutôt un nouveau secteur');
    }
    if (x.k === 'sector') { const near = this.lifts.some(l => l.conn), s = (near && (x.wide || this.zones.length > 1) && this.expandFor(budget)) || (!x.wide && (this.sectorFor(budget) || (near && this.expandFor(budget)))) || null; return s ? { text: `${LIFTS[s.type].name} de ${s.e.m.toLocaleString('fr-FR')} m et sa piste ${DIFFS[s.run.e.diff].name}`, cost: s.cost, show: { ...s, kind: 'lift' }, go: () => { if (s.cost > this.cash) return 'Budget insuffisant'; const l = this.addLift(s.type, s.a, s.b); return l.err || done(this.addPiste(s.run.pts)); } } : no('Rien trouvé dans ton budget actuel'); }
    return no('À faire toi-même');
  }
  liftType(type, a, b) { const e = evalLift(this.T, type, a, b); return e.err || dist(e.a, a) > 1 ? null : { kind: 'lift', type, a, b, e, cost: e.cost }; }
  spotFor(type) {
    const ok = q => !this.checkBuild(type, q.x, q.z);
    if (type === 'resto') { const R = this.builds.filter(b => b.type === 'resto'), ls = this.lifts.filter(l => l.conn).sort((a, b) => (b.rides || b.rides0) - (a.rides || a.rides0)); for (const far of [45, 20]) for (const l of ls) if (!R.some(b => dist(b, l.b) < far)) for (const r of [8, 10, 12, 14]) for (let k = 0; k < 16; k++) { const q = { x: +(l.b.x + r * Math.cos(k * .393)).toFixed(1), z: +(l.b.z + r * Math.sin(k * .393)).toFixed(1), near: l.name }; if (ok(q)) return q; } return null; }
    if (type === 'navette') { // là où plusieurs remontées tournent à vide, en partant du bas
      const old = this.lifts.filter(l => this.stamp() - l.built > 1500), avg = old.reduce((a, l) => a + l.rides0, 0) / (old.length || 1), E = old.filter(l => l.conn && l.rides0 < avg * .3 && !this.builds.some(b => isGate(b) && dist(b, l.a) < 115)), S = E.map(l => ({ l, n: E.filter(m => dist(m.a, l.a) < 120).length - l.a.y / 40 })).sort((a, b) => b.n - a.n);
      for (const { l } of S.slice(0, 12)) for (const r of [9, 11, 13]) for (let k = 0; k < 16; k++) { const q = { x: +(l.a.x + r * Math.cos(k * .393)).toFixed(1), z: +(l.a.z + r * Math.sin(k * .393)).toFixed(1), near: l.name }; if (ok(q)) return q; } return null;
    }
    // village satellite : autour des départs déjà fréquentés, puis des autres gares basses
    if (type === 'hameau') {
      const L = this.lifts.filter(l => l.conn).map(l => ({ l, v: (this.builds.some(b => b.type === 'navette' && dist(b, l.a) < 20) ? 4 : 0) - l.a.y / 25 + Math.min(3, l.rides0 / 500) })).sort((a, b) => b.v - a.v);
      for (const { l } of L.slice(0, 30)) for (const r of [19, 23, 27, 31]) for (let k = 0; k < 20; k++) { const q = { x: +(l.a.x + r * Math.cos(k * .314)).toFixed(1), z: +(l.a.z + r * Math.sin(k * .314)).toFixed(1), near: l.name }; if (ok(q)) return q; } return null;
    }
    // le reste se pose dans le village qui en a le plus besoin
    const V = this.villages().filter(v => !v.b || v.b.hub > 0), need = v => type === 'commerces' ? -(v.beds - v.shops * 400) : type === 'hotel' || type === 'residence' ? v.beds - (v.main ? 0 : 300) : v.main ? 0 : 1; if (type === 'ecole' || type === 'parking') V.length = 1;
    for (const v of V.sort((a, b) => need(a) - need(b))) {
      if (v.main) { let best = null, bd = 1e9; for (let x = -75; x <= 75; x += 5) for (let z = 50; z <= 122; z += 4) { const d = Math.hypot(x * .6, z - 100); if (d < bd && ok({ x, z })) { bd = d; best = { x, z, near: V.length > 1 ? v.name : '' }; } } if (best) return best; }
      else for (const r of [22, 26, 30, 35, 40, 46]) for (let k = 0; k < 24; k++) { const q = { x: +(v.x + r * Math.cos(k * .262)).toFixed(1), z: +(v.z + r * Math.sin(k * .262)).toFixed(1), near: v.name }; if (ok(q)) return q; }
    } return null;
  }
  // meilleure nouvelle piste depuis les remontées existantes, assez différente des pistes déjà là
  runFor(want, only, budget) {
    const P = this.pistes.filter(p => !p.flat), W = want != null ? [want] : [0, 1, 2, 3].sort((a, b) => P.filter(p => p.diff === a).length - P.filter(p => p.diff === b).length).slice(0, 2), ls = (only ? [only] : this.lifts.filter(l => l.conn || l.up)).slice().sort((a, b) => this.hubs[a.hb].out.length - this.hubs[b.hb].out.length).slice(0, 5); let best = null;
    for (const l of ls) for (const w of W) for (let v = 0; v < 4; v++) {
      const r = this.auto(l.b, this.autoEnd(l.b), w, v); if (r.err) continue; let near = 0, n = 0; for (let d = 14; d < r.e.len - 10; d += 6) { const q = along(r.e.s, d); n++; if (P.some(p => p.s.some(s => Math.abs(s.x - q.x) < 4 && Math.abs(s.z - q.z) < 4))) near++; } const over = n ? near / n : 0; if (over > .55) continue;
      const plan = r.e.diff < w ? this.steepPlan(r.pts, w) : null, diff = plan ? w : r.e.diff; if (want != null && diff !== want) continue; const cost = r.e.cost + (plan ? plan.cost : 0), score = over * 2 + cost / 2e5 + (cost > budget ? 5 : 0) - Math.min(r.e.len, 150) / 200; if (!best || score < best.score) best = { l, pts: r.pts, e: { ...r.e, diff }, diff, plan, cost, score };
    } return best;
  }
  // nouvelle remontée depuis le domaine existant, avec sa piste de retour
  sectorFor(budget) {
    const con = this.lifts.filter(l => l.conn), O = [{ x: 4, z: 74 }, { x: -9, z: 74 }, { x: 11, z: 78 }], C = []; con.forEach(l => O.push(l.b, l.a)); const T = this.T, tops = this.lifts.map(l => l.b);
    for (const o of O) for (let k = 0; k < 24; k++) { const L = [58, 74, 92][k % 3], t = k * .2618, a = { x: o.x, z: o.z }, b = { x: +(o.x + L * Math.cos(t)).toFixed(1), z: +(o.z + L * Math.sin(t)).toFixed(1) }; if (!T.inside(b.x, b.z, 6) || tops.some(q => dist(q, b) < 28) || T.slope(b.x, b.z) > .5 || this.builds.some(q => dist(q, b) < 9 || dist(q, a) < 7)) continue; const w = this.liftType('siege', a, b) || this.liftType('teleski', a, b); if (!w || w.e.drop < 120) continue; const free = Math.min(90, ...tops.map(q => dist(q, b))); C.push({ ...w, val: w.e.drop / 3 + free - w.cost / 4000 }); if (w.type === 'siege') { const s = this.liftType('teleski', a, b); s && C.push({ ...s, val: s.e.drop / 3 + free - s.cost / 4000 - 40 }); } }
    let best = null, tried = 0; for (const c of C.sort((p, q) => q.val - p.val)) { if (c.cost + 15000 > budget) continue; if (++tried > 14 || (best && tried > 6)) break; const r = this.auto(c.b, c.a, 1); if (r.err || r.e.diff > 2 || c.cost + r.e.cost > budget) continue; const v = c.val - (r.e.diff > 1 ? 40 : 0); if (!best || v > best.v) best = { ...c, run: r, cost: c.cost + r.e.cost, v }; }
    return best;
  }
  // terrain skiable encore vide : une case tous les 250 m, avec un poids plus fort dans les parcelles les moins équipées
  coverage() {
    const S = 20, C = new Map(), key = (x, z) => Math.floor(x / S) + ',' + Math.floor(z / S), Z = {}, T = this.T;
    for (const k of this.zones) { const c = zoneXZ(k), z = Z[k] = { n: 0, full: 0 }; for (let x = c.x - HALF + 10; x < c.x + HALF; x += S) for (let y = c.z - HALF + 10; y < c.z + HALF; y += S) { if (Math.hypot(x * .7, y - 100) < 45 || Math.abs(T.h(x, y + 10) - T.h(x, y - 10)) + Math.abs(T.h(x + 10, y) - T.h(x - 10, y)) < 1.2) continue; C.set(key(x, y), { x, z: y, k, full: false }); z.n++; } }
    const near = (p, f) => { const i = Math.floor(p.x / S), j = Math.floor(p.z / S); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = C.get((i + a) + ',' + (j + b)); if (c && dist(c, p) < 27) f(c); } };
    for (const l of this.lifts) if (l.conn) l.P.forEach(p => near(p, c => { c.full = true; })); for (const p of this.pistes) if (p.conn) p.s.forEach((q, i) => i % 3 || near(q, c => { c.full = true; }));
    C.forEach(c => { if (c.full) Z[c.k].full++; }); let n = 0, full = 0; for (const k in Z) { Z[k].part = Z[k].n ? Z[k].full / Z[k].n : 1; n += Z[k].n; full += Z[k].full; }
    // poids des cases vides atteintes par une suite de points
    const gain = pts => { const seen = new Set(); let v = 0; for (const p of pts) near(p, c => { if (!c.full && !seen.has(c)) { seen.add(c); v += 1 + 2 * (1 - Z[c.k].part); } }); return v; };
    return { zones: Z, part: n ? full / n : 1, gain };
  }
  // remontée et piste qui ouvrent le plus de terrain vide, vers le haut ou vers un autre versant
  expandFor(budget) {
    const T = this.T, V = this.coverage(), A = [], ends = this.lifts.flatMap(l => [l.a, l.b]), put = q => { if (Math.hypot(q.x * .8, q.z - 100) > 24 && !A.some(p => dist(p, q) < 14)) A.push({ x: +q.x.toFixed(1), z: +q.z.toFixed(1) }); }; if (V.part > .97) return null;
    for (const l of this.lifts) if (l.conn) { put(l.b); put(l.a); } for (const p of this.pistes) if (p.conn && !p.park) for (let d = 10; d < p.len - 6; d += 18) put(along(p.s, d));
    const cross = (a, b) => this.lifts.filter(l => { const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, l.a) * o(a, b, l.b) < 0 && o(l.a, l.b, a) * o(l.a, l.b, b) < 0; }).length, C = [];
    for (const o of A) for (let k = 0; k < 16; k++) for (const L of [62, 85, 115, 150, 185]) {
      const x = +(o.x + L * Math.cos(k * .3927)).toFixed(1), z = +(o.z + L * Math.sin(k * .3927)).toFixed(1); if (!T.inside(x, z, 6) || Math.hypot(x * .8, z - 100) < 30) continue; const dy = (T.h(x, z) - T.h(o.x, o.z)) * M; if (Math.abs(dy) < Math.max(90, L * 1.3) || Math.abs(dy) > L * M * .75) continue;
      const n = { x, z }, g = V.gain([n, { x: (x + o.x) / 2, z: (z + o.z) / 2 }]); if (g < 5) continue; C.push({ a: dy > 0 ? o : n, b: dy > 0 ? n : o, n, g, v: g / (L * 4000 + budget * .5 + 2e5) });
    }
    let best = null, tried = 0; const seen = []; for (const c of C.sort((p, q) => q.v - p.v)) {
      if (tried > 7 || seen.length > 60) break; if (seen.some(q => dist(q.n, c.n) < 16 && dist(q.a, c.a) < 30)) continue; if (T.slope(c.n.x, c.n.z) > .5 || ends.some(q => dist(q, c.n) < 16) || this.builds.some(b => dist(b, c.a) < 7 || dist(b, c.b) < 9) || cross(c.a, c.b)) continue; seen.push(c);
      let w = null; for (const t of budget > 1.5e6 ? ['rapide', 'cabine', 'siege', 'teleski'] : ['siege', 'teleski', 'rapide', 'cabine']) { const q = this.liftType(t, c.a, c.b); if (q && q.cost + 20000 < budget) { w = q; break; } } if (!w) continue; tried++;
      let r = null; for (const want of w.e.drop / w.e.m > .36 ? [2, 1] : [1]) { const q = this.auto(c.b, c.a, want, 0, 70); if (!q.err && q.e.diff < 3 && w.cost + q.e.cost <= budget && (!r || q.e.diff < r.e.diff)) r = q; if (r) break; } if (!r) continue;
      const cost = w.cost + r.e.cost, g = V.gain([...w.e.P, ...r.e.s]), v = g / (cost + budget * .5 + 2e5) * (r.e.diff > 1 ? .55 : 1); if (g < 5 || (best && v <= best.v)) continue;
      if (this.tryLink(w, () => { const p = this.addPiste(r.pts, { free: true }); if (p.err) return false; this.graph(); return p.conn && this.lifts[this.lifts.length - 1].conn; })) best = { ...w, run: r, cost, v };
    } return best;
  }
  // chaque soir : applique au plus trois conseils, dans la limite fixée par le joueur
  autoTips(count = 3) {
    const did = [], now = this.season * 100 + this.day, poor = this.last && this.last.net < 0, safe = ['pass', 'meal', 'serv', 'prop', 'open', 'groom'], fair = Math.round(this.fair()); this.tipLog = this.tipLog || {}; let left = this.autoMax; if (!this.autoTip) return did;
    if (this.autoPass && this.pass === this.autoPass && fair > this.pass + 1) { this.pass = this.autoPass = clamp(fair, 10, PASS_MAX); did.push({ text: `Forfait remonté à ${this.pass} €`, cost: 0 }); }
    for (let n = 0; n < count; n++) {
      const keep = 40000 + Object.values(this.costs()).reduce((a, b) => a + b, 0), max = Math.min(left, this.cash - keep), g = this.goalTips(), T = [...(g ? g.tips : []).filter(t => t.act && t.act.k === 'prop'), ...this.satTips().filter(t => t.w > .15), ...(g ? g.tips : [])]; let ok = false;
      for (const t of T) {
        const x = this.fixOf(t.act); if (!x || t.act.manual || now - (this.tipLog[t.title] || 0) < (x.k === 'prop' ? 1 : 3) && !(x.k === 'prop' && n) || (poor && !safe.includes(x.k))) continue; this.tipLog[t.title] = now;
        const p = this.fixPlan(x, max); if (p.err || (p.cost > 0 && p.cost > max)) { if (!p.err) delete this.tipLog[t.title]; continue; } const c = this.cash, e = p.go(); if (e) continue; if (x.k === 'pass') this.autoPass = x.v; left -= p.cost; did.push({ text: p.text, cost: p.cost, at: p.at }); ok = true; break;
      } if (!ok) break;
    }
    if (did.length) this.autoLog = [...did.map(d => ({ ...d, day: this.day })).reverse(), ...(this.autoLog || [])].slice(0, 6); return did;
  }
  event(text, kind) { this.log.push({ text, kind, day: this.day }); if (this.log.length > 30) this.log.shift(); this.onEvent && this.onEvent(text, kind); }
  // ---------- construction ----------
  stamp() { return this.season * 1e5 + this.day * 1440 + this.time; }
  spend(c) { this.cash -= c; this.today.works += c; }
  // premier nom encore libre ; une fois la liste épuisée, on numérote
  fresh(list, objs, pre = '') { const used = new Set(objs.map(o => o.name.replace(/^(Téléski|Télésiège|Télécabine) /, ''))); for (let n = 1; ; n++) for (const w of list) { const t = n > 1 ? `${w} ${n}` : w; if (!used.has(t)) return pre + t; } }
  addLift(type, a, b, o = {}) {
    const e = evalLift(this.T, type, a, b); if (!o.free) { if (e.err) return { err: e.err }; if (e.cost > this.cash) return { err: 'Budget insuffisant' }; this.spend(e.cost); }
    const l = { id: this.uid++, type, name: this.fresh(LNAMES, this.lifts, LIFTS[type].name.split(' ')[0] + ' '), open: true, wear: .02, care: this.autoCare, broken: 0, rides: 0, rides0: 0, built: this.stamp(), ...o, ...e, q: [], credit: 0, val: [0, 0, 0] };
    const L = dist(l.a, l.b); l.dx = (l.b.x - l.a.x) / L; l.dz = (l.b.z - l.a.z) / L; l.hd = Math.atan2(l.dx, l.dz); { const w = { teleski: .9, siege: 1.6, rapide: 2.1, cabine: 1.3 }[type]; l.nx = l.dz * w; l.nz = -l.dx * w; } delete l.free; this.lifts.push(l); if (!o.free) { this.graph(); this.goals(); } return l;
  }
  addPiste(pts, o = {}) {
    const e = o.flat ? evalFlat(this.T, pts) : evalPiste(this.T, pts, o.park); if (!o.free) { if (e.err) return { err: e.err }; if (e.cost > this.cash) return { err: 'Budget insuffisant' }; this.spend(e.cost); }
    const p = { id: this.uid++, name: o.flat ? 'Liaison ' + (this.pistes.filter(p => p.flat).length + 1) : this.fresh(PNAMES, this.pistes), open: true, art: 0, q: 1, cannons: false, runs: 0, runs0: 0, total: 0, built: this.stamp(), ...o, ...e, pts: pts.map(q => ({ x: +q.x.toFixed(1), z: +q.z.toFixed(1) })), n: 0 };
    const ys = p.s.map(s => s.y).sort((a, b) => a - b); p.e = this.T.e(ys[Math.floor(ys.length * .25)]); p.bb = [0, 0, 0, 0]; delete p.free; this.pistes.push(p); if (!o.free) { this.graph(); this.goals(); } return p;
  }
  checkBuild(type, x, z) {
    const T = this.T, near = Math.hypot(x * .5, z - 95); if (!T.inside(x, z, 6)) return OUT; if (T.slope(x, z) > .42) return 'Terrain trop pentu';
    if (['parking', 'hotel', 'residence', 'commerces', 'ecole'].includes(type) && near > (type === 'ecole' ? 45 : 75) && !this.builds.some(b => b.type === 'hameau' && dist(b, { x, z }) < 48)) return 'Trop loin d’un village'; if (z > 90 && Math.abs(x) < 21 && z < 116) return 'Emplacement déjà occupé';
    if (this.builds.some(b => dist(b, { x, z }) < (type === 'hameau' || b.type === 'hameau' ? 21 : 9.5 + 3 * [type, b.type].filter(t => t === 'residence' || t === 'commerces').length) && !(type === 'hameau' && b.type === 'navette'))) return 'Emplacement déjà occupé'; if (dist({ x, z }, VILLAGE) < 7) return 'Laisse libre le front de neige'; if (this.pistes.some(p => p.s.some(s => dist(s, { x, z }) < 5))) return 'Trop près d’une piste'; if (this.lifts.some(l => dist(l.a, { x, z }) < 6 || dist(l.b, { x, z }) < 6)) return 'Trop près d’une gare';
    if (type === 'hameau') {
      for (let k = 0; k < 8; k++) if (T.slope(x + 10 * Math.cos(k * .785), z + 10 * Math.sin(k * .785)) > .36) return 'Terrain trop pentu pour un village'; if (dist({ x, z }, VILLAGE) < 70) return 'Trop près du village principal'; if (this.builds.some(b => b.type === 'hameau' && dist(b, { x, z }) < 110)) return 'Trop près d’un autre village';
      if (this.pistes.some(p => p.s.some(s => dist(s, { x, z }) < 17)) || this.lifts.some(l => l.P.some(p => dist(p, { x, z }) < 16))) return 'Laisse de la place : piste ou remontée trop proche'; if (!this.lifts.some(l => dist(l.a, { x, z }) < 33)) return 'Rapproche-toi de la gare du bas d’une remontée';
    }
    if (type === 'navette') { if (T.slope(x, z) > .26) return 'Terrain trop pentu pour les bus'; if (dist({ x, z }, VILLAGE) < 70) return 'Trop près du village : les skieurs y vont à pied'; if (this.builds.some(b => isGate(b) && dist(b, { x, z }) < 120)) return 'Trop près d’une autre gare de navettes'; if (!this.lifts.some(l => dist(l.a, { x, z }) < 15)) return 'Rapproche-toi de la gare du bas d’une remontée'; }
    if (type === 'resto' && !this.hubs.some(h => h.pos.some(q => dist(q, { x, z }) < 16))) return 'Rapproche-toi d’une gare ou d’un départ de piste'; return '';
  }
  addBuild(type, x, z, o = {}) { if (!o.free) { const err = this.checkBuild(type, x, z); if (err) return { err }; if (BUILDS[type].cost > this.cash) return { err: 'Budget insuffisant' }; this.spend(BUILDS[type].cost); if (type === 'hameau') for (const n of this.builds.filter(b => b.type === 'navette' && dist(b, { x, z }) < 45)) { this.spend(-this.refund(n)); this.builds = this.builds.filter(b => b !== n); } } const b = { id: this.uid++, type, x, z, name: type === 'hameau' ? this.fresh(VNAMES, this.builds) : BUILDS[type].name.split(',')[0], cost: BUILDS[type].cost, built: this.stamp(), served: 0, served0: 0, ...o, y: this.T.h(x, z), in: 0 }; delete b.free; this.builds.push(b); if (!o.free) { this.graph(); this.goals(); } return b; }
  // transforme une piste existante en piste freestyle
  parkOffer(p) { if (!p.s || p.flat || p.park) return null; const e = evalPiste(this.T, p.pts, true); return e.err ? { err: e.err } : { cost: Math.max(0, e.cost - p.cost), full: e.cost }; }
  makePark(p) { const o = this.parkOffer(p); if (!o || o.err) return (o && o.err) || 'Impossible'; if (o.cost > this.cash) return 'Budget insuffisant'; this.spend(o.cost); p.park = true; p.cost = o.full; this.status(); this.route(); this.goals(); this.version++; return ''; }
  // ---------- terrassement ----------
  earthCost(type, r) { return Math.round(EARTH[type].cost * r * r / 100) * 100 / (r > 20 ? 1.25 : 1); }
  // recalcule ce qui touche la zone ; renvoie le nom de ce qui deviendrait inutilisable
  touched(x, z, r) {
    const near = b => b[0] < x + r + 3 && b[1] > x - r - 3 && b[2] < z + r + 3 && b[3] > z - r - 3, todo = [];
    for (const p of this.pistes) if (near(p.bb)) { const e = p.flat ? evalFlat(this.T, p.pts) : evalPiste(this.T, p.pts, p.park); if (e.err) return { bad: p.name }; todo.push([p, e]); }
    for (const l of this.lifts) if (near([Math.min(l.a.x, l.b.x), Math.max(l.a.x, l.b.x), Math.min(l.a.z, l.b.z), Math.max(l.a.z, l.b.z)])) { const e = evalLift(this.T, l.type, l.a, l.b); if (e.err || dist(e.a, l.a) > 1) return { bad: l.name }; todo.push([l, e]); }
    return { todo };
  }
  reshape(x, z, r) {
    const { todo, bad } = this.touched(x, z, r); if (bad) return bad;
    for (const [o, e] of todo) { const k = e.len / o.len, c = o.cost; for (const a of this.agents) if (a.o === o && a.d) { a.d *= k; if (a.d2) a.d2 *= k; } Object.assign(o, e, { cost: c }); if (o.s) { const ys = o.s.map(s => s.y).sort((a, b) => a - b); o.e = this.T.e(ys[Math.floor(ys.length * .25)]); } }
    for (const b of this.builds) if (dist(b, { x, z }) < r + 8) b.y = this.T.h(b.x, b.z); return '';
  }
  earthErr(type, x, z, r) { return !this.T.inside(x, z, r + 1) ? 'Trop près du bord de ton terrain' : Math.hypot(x * .8, z - 100) < 36 ? 'Le village ne peut pas être modifié' : this.builds.some(b => dist(b, { x, z }) < r * .6 + 4) ? 'Trop près d’un bâtiment' : this.edits.length >= 800 ? 'Trop de travaux sur ce terrain' : ''; }
  earth(type, x, z, r) {
    x = +x.toFixed(1); z = +z.toFixed(1); const err = this.earthErr(type, x, z, r), cost = this.earthCost(type, r); if (err) return err; if (cost > this.cash) return 'Budget insuffisant';
    const back = this.T.edit(type, x, z, r), bad = this.reshape(x, z, r); if (bad) { this.T.revert(back); this.reshape(x, z, r); return `Impossible : ${bad} ne serait plus utilisable`; }
    this.spend(cost); this.edits.push([type, x, z, r]); this.undo.push({ back, cost, x, z, r }); this.graph(); this.goals(); return '';
  }
  earthUndo() { const u = this.undo.pop(); if (!u) return; this.T.revert(u.back); this.edits.pop(); this.spend(-u.cost); this.reshape(u.x, u.z, u.r); this.graph(); }
  // cherche où raidir le relief pour qu'un tracé atteigne la couleur voulue, sans rien modifier
  steepPlan(pts, want) {
    const undo = [], plan = []; let e = evalPiste(this.T, pts), cost = 0;
    for (let n = 0; n < 8 && e.diff < want; n++) {
      let best = null; const step = Math.max(6, e.len / 14);
      for (const r of [16, 26]) for (let d = 10; d < e.len - 8; d += step) {
        const c = along(e.s, d), x = +c.x.toFixed(1), z = +c.z.toFixed(1); if (this.earthErr('steep', x, z, r)) continue;
        const back = this.T.edit('steep', x, z, r), f = evalPiste(this.T, pts), v = f.steep - (r > 20 ? .012 : 0); if (!f.err && f.diff <= want && f.steep > e.steep + .003 && (!best || v > best.v) && !this.touched(x, z, r).bad) best = { v, x, z, r }; this.T.revert(back);
      }
      if (!best) break; undo.push(this.T.edit('steep', best.x, best.z, best.r)); plan.push([best.x, best.z, best.r]); cost += this.earthCost('steep', best.r); e = evalPiste(this.T, pts);
    }
    undo.reverse().forEach(b => this.T.revert(b)); return e.diff === want && plan.length ? { plan, cost } : null;
  }
  // ---------- propositions de liaison ----------
  gradeErr(a, b) { const L = dist(a, b), n = Math.ceil(L / 4); for (let i = 0; i <= n; i++) if (!this.T.inside(lerp(a.x, b.x, i / n), lerp(a.z, b.z, i / n), GRADE_R + 1)) return true; return this.edits.length >= 800 || this.builds.some(q => { const t = clamp(((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / (L * L || 1), 0, 1); return Math.hypot(q.x - lerp(a.x, b.x, t), q.z - lerp(a.z, b.z, t)) < 12; }); }
  // toutes les façons de skier de a vers b : [{ kind, pts, e, flat, grade, cost, score }]
  ways(a, b) {
    const T = this.T, r1 = p => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1) }), A = r1(a), B = r1(b), L = dist(A, B), dy = T.h(A.x, A.z) - T.h(B.x, B.z), out = []; if (L < 6) return out;
    const add = (kind, pts, e, x = {}) => { const cost = e.cost + (x.works || 0); out.push({ kind, pts, e, ...x, cost, score: cost + (x.flat ? 0 : e.diff * 12000) }); };
    const f = evalFlat(T, [A, B]); if (!f.err) { add('flat', [A, B], f, { flat: true }); return out; }
    if (dy >= 4) { const p = this.auto(A, B, 1); if (!p.err) add('piste', p.pts, p.e); }
    const flat = Math.abs(dy) <= Math.max(4, L * .13); if ((flat || (dy > 0 && dy / L < .48)) && L < 110 && !this.gradeErr(A, B)) {
      const g = [A.x, A.z, GRADE_R, B.x, B.z], back = T.grade(...g); let vol = 0; for (const [t, k, h] of back) vol += Math.abs(t[k] - h); const e = flat ? evalFlat(T, [A, B]) : evalPiste(T, [A, B]), bad = e.err || this.touched((A.x + B.x) / 2, (A.z + B.z) / 2, L / 2 + GRADE_R).bad; T.revert(back);
      if (!bad) add(flat ? 'flat' : 'piste', [A, B], e, { flat, grade: g, works: Math.max(1000, Math.round(vol * (2 * HALF / GN) ** 2 * 25 / 100) * 100) });
    } return out;
  }
  liftWay(a, b) { for (const type of Object.keys(LIFTS)) { const e = evalLift(this.T, type, a, b); if (!e.err && dist(e.a, a) < 1) return { kind: 'lift', type, a, b, e, cost: e.cost, score: e.cost + 40000 }; } return null; }
  // ce qui manque à un élément : y accéder ('in') ou en revenir ('out')
  lacks(o) {
    if (o.conn || (!o.P && !o.s)) return ''; if (o.P) return !o.up ? 'in' : 'out'; const any = S => S.has(o.h0) || S.has(o.h1); return o.flat ? (any(this.F) ? 'out' : 'in') : !this.F.has(o.h0) ? 'in' : 'out';
  }
  solved(o, need) { return o.conn || (need === 'in' ? (o.P ? o.up : this.F.has(o.h0) || (o.flat && this.F.has(o.h1))) : o.P ? this.R.has(o.hb) : this.R.has(o.h1) || (o.flat && this.R.has(o.h0))); }
  // jusqu'à trois propositions vérifiées pour relier un élément isolé
  proposals(o) {
    const need = this.lacks(o); if (!need) return []; const S = need === 'in' ? this.F : this.R, ends = o.P ? [need === 'in' ? o.a : o.b] : o.flat ? [o.s[0], o.s[o.s.length - 1]] : [need === 'in' ? o.s[0] : o.s[o.s.length - 1]], all = [];
    for (const p of ends) {
      const C = [], put = q => { const d = dist(p, q); if (d >= 6 && !C.some(c => dist(c, q) < 9)) C.push({ x: q.x, z: q.z, d }); }; this.hubs.forEach((h, i) => { if (S.has(i)) (h.village ? h.pos.slice(1) : h.pos).forEach(put); }); put({ x: VILLAGE.x, z: 80 }); const home = C[C.length - 1];
      for (const q of this.pistes) if (q !== o && q.conn) for (let d = 4; d < q.len; d += 12) put(along(q.s, d));
      C.sort((a, b) => a.d - b.d); const near = C.filter(c => c.d < 120).slice(0, 14); if (need === 'out' && home && !near.some(c => dist(c, { x: 0, z: 80 }) < 9)) near.push({ x: VILLAGE.x, z: 80 });
      for (const q of near) { const [a, b] = need === 'in' ? [q, p] : [p, q]; all.push(...this.ways(a, b)); if (need === 'in') { const l = this.liftWay({ x: q.x, z: q.z }, { x: p.x, z: p.z }); l && all.push(l); } }
    }
    all.sort((a, b) => a.score - b.score); const best = [], seen = {}; for (const w of all) { const k = w.kind + !!w.grade; if (seen[k] || best.length > 2) continue; if (this.tryLink(w, () => this.solved(o, need))) { seen[k] = 1; best.push(w); } else if ((seen['!' + k] = (seen['!' + k] || 0) + 1) > 5) seen[k] = 1; }
    return best;
  }
  // propositions entre deux points choisis par le joueur
  between(a, b) {
    const T = this.T, hi = T.h(a.x, a.z) >= T.h(b.x, b.z), [H, L] = hi ? [a, b] : [b, a], out = this.ways(H, L), l = this.liftWay({ x: L.x, z: L.z }, { x: H.x, z: H.z }); if (l && dist(a, b) > 12) out.push(l); return out.sort((p, q) => p.score - q.score).slice(0, 3);
  }
  // construit la proposition pour de faux, regarde le résultat, puis remet tout en place
  tryLink(w, ok) {
    const keep = { agents: this.agents, uid: this.uid, version: this.version, pistes: this.pistes, lifts: this.lifts }; let good = false, back = null; this.agents = []; this.pistes = this.pistes.slice(); this.lifts = this.lifts.slice();
    if (w.grade) back = this.T.grade(...w.grade); const r = w.kind === 'lift' ? this.addLift(w.type, w.a, w.b, { free: true }) : this.addPiste(w.pts, { ...(w.flat ? { flat: true } : {}), free: true }); if (!r.err) { this.graph(); good = !!ok(); } if (back) this.T.revert(back);
    this.pistes = keep.pistes; this.lifts = keep.lifts; this.uid = keep.uid; this.graph(); this.agents = keep.agents; this.version = keep.version; return good;
  }
  applyLink(w) {
    if (w.cost > this.cash) return { err: 'Budget insuffisant' }; let undo = null;
    if (w.grade) { const [x, z, r, x2, z2] = w.grade, c = [(x + x2) / 2, (z + z2) / 2, Math.hypot(x2 - x, z2 - z) / 2 + r], back = this.T.grade(...w.grade), bad = this.reshape(...c); undo = () => { this.T.revert(back); this.reshape(...c); }; if (bad) { undo(); return { err: `Impossible : ${bad} ne serait plus utilisable` }; } }
    const r = w.kind === 'lift' ? this.addLift(w.type, w.a, w.b) : this.addPiste(w.pts, w.flat ? { flat: true } : {}); if (r.err) { undo && undo(); return r; }
    if (w.grade) { this.spend(w.works); this.edits.push(['grade', ...w.grade]); this.undo = []; this.graph(); } return r;
  }
  // ---------- tracé automatique ----------
  autoEnd(a) { const l = this.lifts.filter(q => dist(q.b, a) < 9).sort((p, q) => dist(p.b, a) - dist(q.b, a))[0]; return l ? { x: l.a.x, z: l.a.z } : { x: VILLAGE.x, z: 80 }; }
  auto(from, to, want, variant = 0, margin = 0) {
    const T = this.T, y0 = T.h(from.x, from.z), y1 = T.h(to.x, to.z); if (y0 - y1 < 4) return { err: 'L’arrivée doit être plus basse que le départ' };
    const S = 4, B = Object.keys(T.tiles).map(zoneXZ); let minX = Math.min(...B.map(c => c.x)) - HALF + 3, maxX = Math.max(...B.map(c => c.x)) + HALF - 3, minZ = Math.min(...B.map(c => c.z)) - HALF + 3, maxZ = HALF - 3;
    if (margin) { minX = Math.max(minX, Math.min(from.x, to.x) - margin); maxX = Math.min(maxX, Math.max(from.x, to.x) + margin); minZ = Math.max(minZ, Math.min(from.z, to.z) - margin); maxZ = Math.min(maxZ, Math.max(from.z, to.z) + margin); }
    const ox = from.x - Math.floor((from.x - minX) / S) * S, oz = from.z - Math.floor((from.z - minZ) / S) * S, nx = Math.floor((maxX - ox) / S) + 1, nz = Math.floor((maxZ - oz) / S) + 1, N = nx * nz, H = new Float32Array(N), C = new Float32Array(N), id = p => clamp(Math.round((p.z - oz) / S), 0, nz - 1) * nx + clamp(Math.round((p.x - ox) / S), 0, nx - 1);
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) { const x = ox + i * S, z = oz + j * S; H[k] = T.inside(x, z, 3) ? T.h(x, z) : NaN; C[k] = 1 + .9 * Math.abs(T.noise(x * .045 + variant * 5.3, z * .045 - variant * 3.7)) * (variant ? 1 : .3); if (z > 91 && Math.abs(x) < 24) C[k] = 1e3; }
    const mark = (p, r, v) => { for (let a = -r; a <= r; a += S) for (let b = -r; b <= r; b += S) if (a * a + b * b <= r * r) { const q = { x: p.x + a, z: p.z + b }; if (dist(q, from) > 12 && dist(q, to) > 12) { const k = id(q); C[k] = Math.max(C[k], v); } } };
    this.pistes.forEach(p => p.s.forEach((s, i) => i % 2 || mark(s, 5, 2.6))); this.builds.forEach(b => mark(b, 8, 200)); this.lifts.forEach(l => { mark(l.a, 5, 8); mark(l.b, 5, 8); });
    const [lo, hi, under] = [[.05, .17, 0], [.2, .28, .3], [.37, .45, 1.2], [.54, .7, 2.5]][want], s0 = id(from), s1 = id(to), dirs = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if ((a || b) && (Math.abs(a) + Math.abs(b) === 3 || Math.max(Math.abs(a), Math.abs(b)) === 1)) dirs.push([a, b, Math.hypot(a, b) * S]);
    let best = null; for (const m of [1, .86, 1.14, .74]) {
      const D = new Float64Array(N).fill(Infinity), from_ = new Int32Array(N).fill(-1), heap = [[0, s0]]; D[s0] = 0;
      const push = v => { let i = heap.push(v) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; }, pop = () => { const t = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return t; };
      while (heap.length) { const [d, k] = pop(); if (d > D[k]) continue; if (k === s1) break; const i = k % nx, j = (k - i) / nx; for (const [a, b, L] of dirs) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const q = v * nx + u; if (H[q] !== H[q]) continue; const g = (H[k] - H[q]) / L, pen = g < 0 ? 3 - g * 60 : g > hi * m ? ((g - hi * m) / .04) ** 2 : g < lo ? under * (lo - g) / lo : 0, c = d + L * C[q] * (1 + pen); if (c < D[q]) { D[q] = c; from_[q] = k; push([c, q]); } } }
      if (D[s1] === Infinity) continue; let P = []; for (let k = s1; k >= 0; k = from_[k]) P.push({ x: ox + (k % nx) * S, z: oz + Math.floor(k / nx) * S }); P.reverse(); P[0] = { x: from.x, z: from.z }; P[P.length - 1] = { x: to.x, z: to.z };
      for (const soft of [2, 1, 0]) { let Q = P; for (let t = 0; t < soft; t++) Q = Q.map((p, i) => i && i < Q.length - 1 ? { x: (Q[i - 1].x + 2 * p.x + Q[i + 1].x) / 4, z: (Q[i - 1].z + 2 * p.z + Q[i + 1].z) / 4 } : p); Q = thin(Q, .8); if (Q.length > 70) Q = thin(Q, 2); if (Q.length < 2 || Q.length > 78) continue; const e = evalPiste(T, Q); if (dist(e.s[0], from) > 1) continue; const sc = (e.err ? 10 : 0) + Math.abs(e.diff - want) * 3 + e.len * .002; if (!best || sc < best.sc) best = { sc, pts: Q.map(p => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1) })), e }; if (sc < 2) break; }
      if (best && best.sc < 2) break;
    }
    return best && !best.e.err ? { pts: best.pts, e: best.e } : { err: 'Aucun tracé possible ici. Essaie un autre départ ou une autre arrivée' };
  }
  // agrandissement du terrain
  offers() { return Object.entries(ZONES).filter(([k, z]) => !this.zones.includes(k) && z.near.some(n => this.zones.includes(n))).map(([key, z]) => ({ key, ...z })); }
  buyZone(key) { const z = this.offers().find(o => o.key === key); if (!z) return 'Parcelle indisponible'; if (z.cost > this.cash) return 'Budget insuffisant'; this.spend(z.cost); this.zones.push(key); this.T.add(key); this.version++; return ''; }
  refund(o) { return Math.round((this.stamp() - o.built < 45 ? 1 : .35) * (o.cost + (o.cannons && o.m ? o.m * CANNON_M : 0))); }
  // modernisation sur place : mêmes gares, reprise de l'ancien matériel
  upgrades(l) { const K = Object.keys(LIFTS); return K.slice(K.indexOf(l.type) + 1).map(type => { const e = evalLift(this.T, type, l.a, l.b); return { type, e, back: this.refund(l), cost: Math.max(0, e.cost - this.refund(l)), min: Math.round(e.len / LIFTS[type].speed) }; }).filter(u => !u.e.err); }
  upgrade(l, type) {
    const u = this.upgrades(l).find(q => q.type === type); if (!u) return 'Modernisation impossible'; if (u.cost > this.cash) return 'Budget insuffisant';
    const k = u.e.len / l.len, old = LIFTS[l.type].name.split(' ')[0]; this.spend(u.cost); for (const a of this.agents) if (a.st === 'lift' && a.o === l) a.d *= k;
    if (l.name.startsWith(old + ' ')) l.name = LIFTS[type].name.split(' ')[0] + l.name.slice(old.length);
    Object.assign(l, u.e, { type, wear: 0, broken: 0, windOff: false, credit: 0, built: this.stamp() }); this.graph(); this.goals(); return '';
  }
  remove(o) {
    this.spend(-this.refund(o)); this.agents = this.agents.filter(a => a.o !== o || (a.st === 'hub')); for (const k of ['lifts', 'pistes', 'builds']) this[k] = this[k].filter(x => x !== o);
    this.agents.forEach(a => { if (a.st === 'hub') a.o = null; }); this.graph(); }
  save() {
    const r = v => Math.round(v * 100) / 100, pick = (o, k) => Object.fromEntries(k.map(q => [q, o[q]])), C = ['name', 'open', 'built'];
    return { v: 1, massif: this.massif.id, ...(this.relief ? { relief: this.relief } : {}), seed: this.seed, name: this.name, zones: this.zones, edits: this.edits, ...pick(this, ['day', 'season', 'time', 'cash', 'loan', 'rep', 'goal', 'pass', 'passPm', 'meal', 'room', 'groomers', 'autoPida', 'autoCare', 'autoTip', 'autoMax', 'autoPass', 'autoCannon', 'depth', 'snow24', 'risk', 'history', 'totals', 'wx', 'last', 'seasonEnd', 'broke']),
      lifts: this.lifts.map(l => ({ ...pick(l, [...C, 'type', 'wear', 'care', 'rides0', 'link']), a: [r(l.a.x), r(l.a.z)], b: [r(l.b.x), r(l.b.z)] })), pistes: this.pistes.map(p => ({ ...pick(p, [...C, 'pts', 'art', 'q', 'cannons', 'aval', 'runs0', 'total', 'link', 'flat', 'park']) })), builds: this.builds.map(b => pick(b, ['type', 'x', 'z', 'name', 'built'])) };
  }
  // contrôle un fichier importé : ne garde que des valeurs connues et bornées
  static clean(r) {
    if (!r || typeof r !== 'object' || !(r.massif === 'reel' || MASSIFS.some(m => m.id === r.massif)) || !Array.isArray(r.lifts) || !Array.isArray(r.pistes) || !Array.isArray(r.builds)) throw new Error('format');
    const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : d; }, int = (...a) => Math.round(num(...a)), str = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 28) : d), arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), xy = v => num(v, 2 - 3 * HALF, 3 * HALF - 2, 0), zones = ['0,0']; for (let i = 0; i < 3; i++) for (const k of arr(r.zones, 10)) if (Object.hasOwn(ZONES, k) && !zones.includes(k) && ZONES[k].near.some(n => zones.includes(n))) zones.push(k);
    const own = p => zones.some(k => { const c = zoneXZ(k); return Math.abs(p.x - c.x) <= HALF && Math.abs(p.z - c.z) <= HALF; });
    const nums = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[a-z]{1,20}$/.test(k)).slice(0, 30).map(([k, v]) => [k, num(v, -1e9, 1e9, 0)])), wid = v => (Object.hasOwn(WX, v) ? v : 'nuages');
    const rec = h => ({ pts: Object.fromEntries(Object.keys(POINTS).filter(k => obj(h.pts) && Number.isFinite(h.pts[k])).map(k => [k, num(h.pts[k], -100, 100, 0)])), day: int(h.day, 1, DAYS, 1), season: int(h.season, 1, 999, 1), ...Object.fromEntries(['visitors', 'sat', 'inn', 'out', 'net', 'wait'].map(k => [k, num(h[k], -1e9, 1e9, 0)])), book: { in: nums(h.book && h.book.in), out: nums(h.book && h.book.out) }, talk: Object.fromEntries(Object.entries(nums(h.talk)).filter(([k]) => Object.hasOwn(TALK, k))), wx: wid(h.wx) }), obj = v => v && typeof v === 'object';
    const relief = r.massif === 'reel' ? RELIEF.clean(r.relief) : null, m = relief ? realMassif(relief) : MASSIFS.find(q => q.id === r.massif), t = obj(r.totals) ? r.totals : {}, dep = arr(r.depth, 2), base = o => ({ open: o.open !== false, built: num(o.built, 0, 1e9, 0) });
    const s = { v: 1, zones, edits: arr(r.edits, 800).filter(e => Array.isArray(e) && (e[0] === 'grade' || Object.hasOwn(EARTH, e[0]))).map(e => e[0] === 'grade' ? ['grade', xy(e[1]), xy(e[2]), GRADE_R, xy(e[4]), xy(e[5])] : [e[0], xy(e[1]), xy(e[2]), Object.hasOwn(SIZES, e[3]) ? Number(e[3]) : 16]), massif: m.id, ...(relief ? { relief } : {}), seed: int(r.seed, 1, 4294967295, 42), name: str(r.name, 'Ma station'), day: int(r.day, 1, DAYS, 1), season: int(r.season, 1, 999, 1), time: num(r.time, 0, 1439, 440), cash: num(r.cash, -1e9, 1e10, m.cash), loan: num(r.loan, 0, 1e7, 0), rep: num(r.rep, 0, 100, 45), goal: int(r.goal, 0, GOALS.length, 0),
      pass: int(r.pass, 10, PASS_MAX, 28), passPm: int(r.passPm, 6, PM_MAX, 19), meal: int(r.meal, 8, 40, 16), room: int(r.room, 30, 200, 75), groomers: int(r.groomers, 1, 200, 1), autoPida: r.autoPida === true, autoCare: r.autoCare === true, autoTip: r.autoTip === true, autoMax: int(r.autoMax, 0, 1e6, 150000), autoPass: int(r.autoPass, 0, PASS_MAX, 0), autoCannon: r.autoCannon !== false, depth: [0, 1].map(i => num(dep[i], 0, 260, m.snow[i])), snow24: num(r.snow24, 0, 300, 0), risk: int(r.risk, 1, 5, 1),
      history: arr(r.history, 80).filter(obj).map(rec), last: obj(r.last) ? rec(r.last) : null, totals: { visitors: num(t.visitors, 0, 1e9, 0), net: num(t.net, -1e10, 1e10, 0), sat: num(t.sat, 0, 1e12, 0), satW: num(t.satW, 0, 1e10, 0) }, wx: arr(r.wx, 6).filter(obj).map(w => ({ am: wid(w.am), pm: wid(w.pm), t: num(w.t, -40, 30, -3), w: num(w.w, .2, 3, 1) })), seasonEnd: r.seasonEnd === true, broke: r.broke === true,
      lifts: arr(r.lifts, 80).filter(l => obj(l) && Object.hasOwn(LIFTS, l.type) && Array.isArray(l.a) && Array.isArray(l.b)).map(l => ({ ...base(l), type: l.type, name: str(l.name, LIFTS[l.type].name), wear: num(l.wear, 0, 1, 0), care: l.care === true, rides0: int(l.rides0, 0, 1e7, 0), link: l.link === true, a: l.a.slice(0, 2).map(xy), b: l.b.slice(0, 2).map(xy) })).filter(l => l.a.length === 2 && l.b.length === 2 && Math.hypot(l.a[0] - l.b[0], l.a[1] - l.b[1]) > 5 && own({ x: l.a[0], z: l.a[1] }) && own({ x: l.b[0], z: l.b[1] })),
      pistes: arr(r.pistes, 150).filter(obj).map(p => ({ ...base(p), name: str(p.name, 'Piste'), art: num(p.art, 0, 300, 0), q: num(p.q, 0, 1, 1), cannons: p.cannons === true, aval: p.aval === true, runs0: int(p.runs0, 0, 1e7, 0), total: int(p.total, 0, 1e9, int(p.runs0, 0, 1e7, 0)), link: p.link === true, flat: p.flat === true, park: p.park === true && p.flat !== true, pts: arr(p.pts, 80).filter(obj).map(q => ({ x: xy(q.x), z: xy(q.z) })).filter((q, i, a) => !i || dist(q, a[i - 1]) > .5) })).filter(p => p.pts.length > 1 && p.pts.every(own)),
      builds: arr(r.builds, 250).filter(b => obj(b) && Object.hasOwn(BUILDS, b.type)).map(b => ({ type: b.type, x: xy(b.x), z: xy(b.z), name: str(b.name, 'Bâtiment'), built: num(b.built, 0, 1e9, 0) })).filter(own) };
    return s;
  }
  load(s) {
    for (const k of ['day', 'season', 'time', 'cash', 'loan', 'rep', 'goal', 'pass', 'passPm', 'meal', 'room', 'groomers', 'autoPida', 'autoCare', 'autoTip', 'autoMax', 'autoPass', 'autoCannon', 'depth', 'snow24', 'risk', 'history', 'totals', 'wx', 'last', 'seasonEnd', 'broke']) if (s[k] !== undefined) this[k] = s[k];
    if (Array.isArray(s.zones)) this.zones = s.zones.slice(); this.zones.forEach(k => this.T.add(k)); this.edits = Array.isArray(s.edits) ? s.edits.slice() : []; this.edits.forEach(e => this.T.redo(e));
    s.lifts.forEach(l => this.addLift(l.type, { x: l.a[0], z: l.a[1] }, { x: l.b[0], z: l.b[1] }, { name: l.name, open: l.open, built: l.built, wear: l.wear, care: l.care === true, rides0: l.rides0, link: l.link, free: true }));
    s.pistes.forEach(p => this.addPiste(p.pts, { ...p, free: true })); s.builds.forEach(b => this.addBuild(b.type, b.x, b.z, { name: b.name, built: b.built, free: true })); while (this.wx.length < 6) this.addWx();
  }
}
if (typeof module !== 'undefined') module.exports = { Game, Terrain, MASSIFS, LIFTS, DIFFS, BUILDS, evalPiste, evalFlat, parkY, jumps, ZONES, EARTH, evalLift, VILLAGE, M, realMassif };
