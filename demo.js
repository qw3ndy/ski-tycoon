// Mode spectateur : une saison entière jouée toute seule. Le réalisateur décide des travaux, du rythme et de la caméra.
// fast et night : minutes de jeu par seconde ; build et scene : secondes de plan ; every : une scène rapprochée tous les n jours.
const PACES = { court: { name: 'Rapide', fast: 190, night: 1300, build: 1.7, scene: 4.5, every: 5 }, normal: { name: 'Normal', fast: 88, night: 900, build: 2.8, scene: 7, every: 2 }, long: { name: 'Détaillé', fast: 38, night: 650, build: 3.4, scene: 11, every: 1 } };
class Director {
  // hooks : say(titre, texte), note(texte), built(), change()
  // own : partie du joueur, prise en cours de route
  constructor(G, W, pace, hooks, own = null) {
    Object.assign(this, { G, W, h: hooks, pace, own, t: 0, day: 0, works: 0, shot: null, free: 0, paused: false, done: false, steps: [], n: 0, sceneDay: 0 });
    G.autoTip = true; G.autoMax = 400000; G.autoPida = true; this.cut({ kind: 'intro', left: own ? 2.5 : 5, rate: 0 });
    if (own) hooks.say('Pilotage automatique', `${G.name} continue toute seule à partir du jour ${G.day}. Tu peux reprendre la main quand tu veux.`); else hooks.say(G.name, `${Math.round(G.cash).toLocaleString('fr-FR')} € en caisse, une montagne vide et 40 jours de saison. La station va se construire toute seule.`);
  }
  get P() { return PACES[this.pace]; }
  cut(s) { this.shot = s; this.spin = this.n++ % 2 ? 1 : -1; }
  ids() { const g = this.G; return new Set([...g.lifts, ...g.pistes, ...g.builds].map(o => o.id)); }
  // dès que la caisse le permet, le domaine s'étend : d'abord les terrains vides déjà achetés, puis une nouvelle parcelle, jusqu'à occuper tout le massif
  grow() {
    const g = this.G, rich = g.cash > 1.1e6; if (this.works !== 2 && !(rich && this.works === 1) || g.day > DAYS - 4 || g.cash < 480000 || g.lifts.length > 48) return null;
    const b = g.cash - 220000, V = g.coverage(), go = x => { const p = g.fixPlan(x, b); return !p.err && p.cost <= b && !p.go() ? { text: p.text, cost: p.cost, at: p.at } : null; }, stuck = this.stuck === g.version;
    let d = null; if (V.part > .45 || stuck) d = go({ k: 'zone' }); if (!d && !stuck) { d = go({ k: 'sector', wide: true }); if (!d) { d = go({ k: 'zone' }); if (!d) this.stuck = g.version; } } return d;
  }
  // un secteur que personne n'a le temps d'atteindre reçoit son propre départ en bus
  shuttle() {
    const g = this.G; if (this.works !== 2 || g.cash < 420000 || g.day > DAYS - 2) return null; const p = g.fixPlan({ k: 'build', type: 'navette' }, g.cash - 200000);
    return !p.err && !p.go() ? { text: p.text, cost: p.cost, at: p.at } : null;
  }
  // villages satellites, puis lits et commerces tant que les séjours remplissent
  settle() {
    const g = this.G; if (this.works !== 2 || g.day % 2 || g.day > DAYS - 3 || g.cash < 700000) return null; const b = g.cash - 250000, V = g.villages(), sat = V.length - 1, go = type => { const p = g.fixPlan({ k: 'build', type }, b); return !p.err && p.cost <= b && !p.go() ? { text: p.text, cost: p.cost, at: p.at } : null; };
    if (g.cash > 1.2e6 && g.km() > 25 && sat < Math.min(4, Math.floor(g.km() / 30) + 1)) { const d = go('hameau'); if (d) return d; }
    if (V.some(v => v.beds - v.shops * 400 > 250)) { const d = go('commerces'); if (d) return d; }
    const full = g.beds() < 500 || (g.occ || 0) > .45 && g.beds() < 500 + g.km() * 60; if (full) { const d = go(g.builds.filter(q => q.type === 'hotel').length <= g.builds.filter(q => q.type === 'residence').length ? 'hotel' : 'residence'); if (d) return d; }
    return null;
  }
  // quand l'argent ne manque plus, les remontées les plus empruntées gagnent en vitesse
  faster() {
    const g = this.G; if (this.works || g.day % 2 || g.cash < 1.5e6 || g.day > DAYS - 4) return null;
    for (const l of g.lifts.filter(l => l.conn && l.type !== 'cabine' && l.type !== 'rapide').sort((a, b) => b.rides0 - a.rides0).slice(0, 4)) { const u = g.upgrades(l).find(q => q.type === 'rapide'); if (!u || u.cost > g.cash * .5) continue; const p = g.fixPlan({ k: 'up', id: l.id, type: 'rapide' }, g.cash * .5); if (!p.err && !p.go()) return { text: p.text, cost: p.cost, at: p.at }; } return null;
  }
  // assez de dameuses pour tout le domaine : les achats suivent l'ouverture des pistes
  fleet() {
    const g = this.G, n = Math.min(Math.ceil(g.pistes.reduce((a, p) => a + (p.conn ? p.m : 0), 0) / GROOMER.m) - g.groomers, Math.floor((g.cash - 200000) / GROOMER.cost)); if (n < 1 || g.day < 3) return;
    const p = g.fixPlan({ k: 'groom', n }, g.cash - 200000); if (!p.err && !p.go()) this.h.note(p.text);
  }
  // un chantier à la fois, pour que chacun ait son plan
  work() {
    this.G.autoMax = Math.max(400000, Math.round(this.G.cash * .4)); this.fleet();
    const g = this.G, had = this.ids(), types = new Map(g.lifts.map(l => [l.id, l.type])), zones = g.zones.length; let d = null;
    if (!g.lifts.length) { for (const b of [g.cash - 80000, g.cash - 25000]) { const p = g.fixPlan({ k: 'sector' }, b); if (!p.err && !p.go()) { d = { text: p.text, cost: p.cost }; break; } } if (!d) return false; } else d = this.shuttle() || this.settle() || this.grow() || this.faster() || g.autoTips(1)[0]; if (!d) return false;
    const neuf = [...g.lifts, ...g.pistes, ...g.builds].filter(o => !had.has(o.id) || types.has(o.id) && types.get(o.id) !== o.type); this.h.built(); const big = d.cost > 0 || neuf.length; if (!big) { this.h.note(d.text); return true; }
    const q = neuf.map(o => o.P ? [o.a, o.b] : o.s ? [o.s[0], o.s[o.s.length >> 1], o.s[o.s.length - 1]] : [o]).flat(); if (!q.length && g.zones.length > zones) q.push(zoneXZ(g.zones[g.zones.length - 1])); if (!q.length && d.at) q.push(d.at);
    const xs = q.map(p => p.x), zs = q.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); this.steps.push({ day: g.day, text: d.text, cost: d.cost });
    if (neuf[0]) this.W.select(neuf[0]); this.cut({ kind: 'build', left: this.P.build, rate: 0, x: q.length ? (x0 + x1) / 2 : 0, z: q.length ? (z0 + z1) / 2 : 40, dist: g.zones.length > zones && !neuf.length ? 330 : clamp(Math.hypot(x1 - x0, z1 - z0) * 1.5 + 45, 60, 330) });
    this.h.say(`Jour ${g.day} : nouveaux travaux`, d.text + (d.cost ? `, ${Math.round(d.cost).toLocaleString('fr-FR')} €` : '')); return true;
  }
  // suit quelqu'un : une descente, puis une montée, en alternance
  scene() {
    const g = this.G, up = this.n % 3 === 1, ok = a => a.px !== undefined && (up ? a.st === 'lift' && a.o.type !== 'cabine' && a.d < a.o.len * .4 : a.st === 'piste' && !(a.rest > 0) && a.d < a.o.len * .35 && a.o.len > 40), L = g.agents.filter(ok); if (!L.length) return false;
    const park = L.filter(a => a.o.park), M = park.length && this.n % 2 ? park : L, a = M[Math.floor(Math.random() * M.length)]; this.cut({ kind: 'follow', left: this.P.scene, rate: up ? 6 : 4.5, a, hd: a.hd, up });
    this.h.say(up ? `Montée sur ${a.o.name}` : `Descente de ${a.o.name}`, up ? `${LIFTS[a.o.type].name}, ${Math.round(a.o.m).toLocaleString('fr-FR')} m` : `${pname(a.o)}, ${Math.round(a.o.m).toLocaleString('fr-FR')} m`); return true;
  }
  // plan large : le domaine vu d'en haut, ou la piste la plus fréquentée
  wide() {
    const g = this.G, o = this.W.goal; if (this.wday !== g.day) { this.wday = g.day; const top = g.day % 3 === 0 && g.ranking('jour').list[0], p = top && top.p, O = [...g.lifts.flatMap(l => [l.a, l.b]), ...g.pistes.flatMap(p => [p.s[p.s.length >> 1]]), VILLAGE]; const box = q => { const X = q.map(p => p.x), Z = q.map(p => p.z), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Z), d = Math.max(...Z); return { x: (a + b) / 2, z: (c + d) / 2, r: Math.hypot(b - a, d - c) }; }, B = box(p && p.s ? p.s : O); this.w = { x: B.x, z: B.z, dist: clamp(B.r * (innerWidth < innerHeight ? 1.7 : 1.15) + 40, 90, 520), pitch: .42 + (g.day % 4) * .07 }; }
    Object.assign(o, this.w); this.drift(.75);
  }
  // balancement lent, toujours face à la montagne
  drift(a) { this.W.goal.yaw = this.still ? 0 : Math.sin(this.t * .09) * a; }
  camera(dt) {
    const o = this.W.goal, s = this.shot; if (this.free > 0) { this.free -= dt; this.W.soft = 0; return; }
    this.W.soft = s && s.kind === 'follow' ? 3.2 : 1.7; this.W.bare = !!s && s.kind === 'follow'; if (!s) return this.wide();
    if (s.kind === 'intro') { Object.assign(o, { x: 0, z: 0, dist: innerWidth < innerHeight ? 330 : 250, pitch: .34 }); this.drift(.6); }
    if (s.kind === 'build') { Object.assign(o, { x: s.x, z: s.z, dist: s.dist, pitch: .62 }); this.drift(.7); }
    if (s.kind === 'follow') { const a = s.a; let d = (a.hd - s.hd) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; s.hd += d * Math.min(1, dt * .7); let y = s.hd + 3.1416 + (s.up ? .9 : .55) * this.spin; y += Math.round((this.W.view.yaw - y) / 6.2832) * 6.2832; Object.assign(o, { x: a.px, z: a.pz, dist: s.up ? 30 : 25, pitch: .4, yaw: y }); }
  }
  // renvoie la vitesse du temps pour cette image, en minutes par seconde
  step(dt) {
    const g = this.G; if (this.done) return 0; if (this.paused) { this.W.soft = 0; return 0; } this.t += dt; this.camera(dt);
    for (const l of g.lifts) if (l.broken > 12 && g.cash > 20000) { g.pay('remontees', 4000); l.broken = 10; }
    const s = this.shot; if (s) { s.left -= dt; if (s.kind === 'follow' && (s.a.gone || s.a.px === undefined || g.time > 960)) s.left = 0; if (s.left > 0) return s.rate; if (s.kind === 'build') this.W.select(null); else this.today(); this.shot = null; }
    const T = g.time, P = this.P, lim = (r, end) => Math.min(r, Math.max(.5, (end - T) / dt)), dawn = 445;
    if (T < dawn && this.day !== g.day) return lim(P.night, dawn);
    if (this.day !== g.day && T < CLOSE) { this.day = g.day; this.works = 3; this.today(); }
    if (this.works > 0 && T < CLOSE) { this.works--; if (g.day < DAYS && this.work()) return 0; this.works = 0; this.today(); }
    if (T > 610 && T < 900 && this.sceneDay !== g.day && (g.day % P.every === 0 || g.day === 1)) { if (this.scene()) { this.sceneDay = g.day; return this.shot.rate; } if (T > 800) this.sceneDay = g.day; }
    return T > CLOSE ? P.night : lim(P.fast, CLOSE + 1);
  }
  today() { this.h.say(`Jour ${this.G.day}`, this.sky()); }
  sky() { const w = this.G.wx[0], a = WX[w.am].name.toLowerCase(), b = WX[w.pm].name.toLowerCase(); return a === b ? `Météo : ${a} toute la journée` : `Météo : ${a} le matin, ${b} l’après-midi`; }
}
if (typeof module !== 'undefined') module.exports = { Director, PACES };
