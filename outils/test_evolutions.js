// Vérifie que le « % sur 30 jours » des cartes (data/evol/, fait par outils/courbes_sets.py) est exactement celui de la courbe
// « 1 mois » de leur fiche, carte par carte, et que celui d'un set est celui de sa petite courbe (data/courbes/).
// Le code testé est celui d'app.js lui-même : lireEvol() (entre /* <evol> et </evol> */) et cleanSeries().
// Usage (depuis la racine du dépôt) : python3 outils/courbes_sets.py && node outils/test_evolutions.js
'use strict';
const fs = require('fs');
const path = require('path');

const racine = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(racine, 'app.js'), 'utf8');
const m = app.match(/\/\* <evol>[\s\S]*?\/\* <\/evol> \*\//), n = app.match(/\nfunction cleanSeries\(pts\) \{[\s\S]*?\n\}/);
if (!m || !n) { console.error('app.js : bloc <evol> ou cleanSeries introuvable'); process.exit(1); }
const { lireEvol, cleanSeries } = new Function(m[0] + n[0] + '\nreturn { lireEvol, cleanSeries };')();
const lire = f => (fs.existsSync(path.join(racine, f)) ? JSON.parse(fs.readFileSync(path.join(racine, f), 'utf8')) : null);
const JOUR = 864e5;
const REGLES = lire('historique/jeux.json') || {}, ancienne = jeu => !!REGLES[jeu] && (REGLES[jeu].regle || 1) < 2; // relevés d'avant la règle 2, à refaire
let erreurs = 0;
const faute = msg => { erreurs++; if (erreurs <= 20) console.log('  ERREUR', msg); };

for (const jeu of ['pkm', 'pkm_plus', 'mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg']) {
  const dossier = jeu === 'pkm' ? 'historique/' : jeu === 'pkm_plus' ? 'historique/plus/' : 'historique/' + jeu + '/';
  const E = lireEvol(lire('data/evol/' + jeu + '.json'));
  if (!E) { if (jeu === 'pkm_plus' && !fs.existsSync(path.join(racine, dossier))) console.log(jeu + ' : pas encore d’historique'); else faute('data/evol/' + jeu + '.json absent ou illisible (lancer python3 outils/courbes_sets.py)'); continue; }
  const fin = new Date(E.du + 'T12:00:00').getTime();
  // L'historique de Pokémon suit aussi les produits scellés, qui n'ont pas de variation à part (leur page a sa courbe)
  const base = jeu === 'pkm_plus' ? null : new Set(lire(jeu === 'pkm' ? 'data/cards.json' : 'data/jeux/' + jeu + '.json').cards.map(c => c.cm));
  let vues = 0, manque = 0;
  for (let k = 0; k < 100; k++) {
    const h = lire(dossier + String(k).padStart(2, '0') + '.json'); if (!h) continue;
    const t0 = new Date(h.start + 'T12:00:00').getTime();
    for (const id of Object.keys(h.p)) {
      // La courbe « 1 mois » de la fiche (histPts puis drawHist dans app.js)
      const pts = h.p[id].map((v, i) => (v == null || t0 + i * JOUR > fin + 36e5 ? null : [t0 + i * JOUR, v / 100])).filter(Boolean);
      const e = E.de.get(+id), der = pts[pts.length - 1];
      if (!der) { if (e != null) faute(jeu + ' ' + id + ' : variation sans relevé'); continue; }
      const vis = pts.filter(p => p[0] >= der[0] - 30 * JOUR - 36e5), l = cleanSeries(vis).pts;
      if (e == null) { if ((!base || base.has(+id)) && der[0] > fin - JOUR / 2 && der[1] >= 1 && vis.length >= 10 && l[0][0] <= fin - 23 * JOUR) manque++; continue; }
      vues++;
      const v0 = l[0][1], vn = l[l.length - 1][1];
      if (l[l.length - 1] !== der) faute(jeu + ' ' + id + ' : la courbe ne finit pas sur le prix affiché');
      if (Math.round(e * 100) !== Math.round((vn - v0) / v0 * 100)) faute(jeu + ' ' + id + ' : ' + Math.round(e * 100) + ' % affiché, ' + Math.round((vn - v0) / v0 * 100) + ' % sur la courbe (' + v0 + ' → ' + vn + ')');
      if (Math.abs(e - (vn - v0) / v0) > 0.0016) faute(jeu + ' ' + id + ' : ' + e + ' au lieu de ' + (vn - v0) / v0);
    }
  }
  if (vues !== E.de.size) faute(jeu + ' : ' + (E.de.size - vues) + ' variations sans historique');
  // Autres jeux : le relevé du jour de la base est le prix affiché (price() dans app.js). 9 443 cartes Magic qui n'existent qu'en brillant suivaient une
  // autre mesure (25/12/2026). Pas de contrôle tant que l'historique est celui de l'ancienne règle : la tâche GitHub le refait.
  if (REGLES[jeu] && !ancienne(jeu)) {
    const b = lire('data/jeux/' + jeu + '.json'), jour = b.generated.slice(0, 10), H = [...Array(100).keys()].map(k => lire(dossier + String(k).padStart(2, '0') + '.json'));
    let n = 0, autres = 0;
    for (const c of b.cards) {
      const h = c.cm && c.p && !c.pu && H[c.cm % 100], s = h && h.p[c.cm], v = s && s[Math.round((Date.parse(jour) - Date.parse(h.start)) / JOUR)];
      if (v) { n++; if (Math.abs(v - 100 * (c.p[1] != null ? c.p[1] : c.p[0] != null ? c.p[0] : c.p[3])) > 1) autres++; }
    }
    if (autres > n * 0.002) faute(jeu + ' : ' + autres + ' cartes sur ' + n + ' dont le relevé du ' + jour + ' n’est pas le prix affiché');
  }
  if (manque && !ancienne(jeu)) faute(jeu + ' : ' + manque + ' cartes relevées depuis le début, sans variation');
  for (const l of [E.haut, E.bas]) for (const id of l) if (!E.de.has(id) || E.doute.has(id) || Math.abs(E.de.get(id)) < 0.05 || E.de.get(id) > 0 !== (l === E.haut)) faute(jeu + ' ' + id + ' : n’a rien à faire dans les hausses et baisses');
  const C = jeu === 'pkm_plus' ? null : lire('data/courbes/' + jeu + '.json'), sets = Object.keys((C || {}).sets || {});
  for (const s of sets) { const a = C.sets[s], e = a[a.length - 1] / a[0] - 1; if (!(Math.abs(E.sets[s] / 1000 - e) <= 0.00051)) faute(jeu + ' ' + s + ' : ' + E.sets[s] / 10 + ' % pour le set, ' + (e * 100).toFixed(2) + ' % sur sa courbe'); }
  console.log(jeu + ' : ' + vues + ' cartes et ' + sets.length + ' sets, sur ' + E.jours + ' jours, ' + E.haut.length + ' hausses et ' + E.bas.length + ' baisses');
}
if (erreurs) { console.log(erreurs + ' erreur(s)'); process.exit(1); }
console.log('Le « % sur 30 jours » est partout celui de la courbe.');
