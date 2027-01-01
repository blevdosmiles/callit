// Vérifie que le « % sur 30 jours » des cartes (data/evol/, fait par outils/courbes_sets.py) est exactement celui de la courbe
// « 1 mois » de leur fiche, carte par carte, et que celui d'un set est celui de sa petite courbe (data/courbes/).
// Le code testé est celui d'app/base.js lui-même : lireEvol() (entre /* <evol> et </evol> */) et cleanSeries().
// Usage (depuis la racine du dépôt) : python3 outils/courbes_sets.py && node outils/test_evolutions.js
//
// Sans option (contrôle des PR) : la moindre différence est une erreur.
// --ecarter (mise en ligne) : au lieu d'échouer, retire des fichiers ce qui ne suit pas sa courbe, et seulement cela.
//   - une carte : elle sort de data/evol/<jeu>.json (l'appli n'écrit plus de pourcentage pour elle) et son numéro est noté dans « ecartees » ;
//   - un set : il sort de data/evol/ et de data/courbes/ (sa ligne garde ses textes, sans courbe ni pourcentage) ;
//   - un jeu, quand trop de cartes sont en cause ou que ses fichiers ne se lisent pas : ses deux fichiers sont retirés, ceux des autres jeux restent.
//   Le 30/12/2026, une seule carte Yu-Gi-Oh! (921317) faisait échouer ce contrôle : la mise en ligne retirait alors les courbes et les
//   pourcentages de tous les jeux, pendant trois heures. Ce qui est retiré est dit en « ::warning:: » dans le journal de GitHub.
'use strict';
const fs = require('fs');
const path = require('path');

const racine = path.join(__dirname, '..');
const ECARTER = process.argv.includes('--ecarter');
const morceau = f => fs.readFileSync(path.join(racine, 'app', f), 'utf8');
const m = morceau('base.js').match(/\/\* <evol>[\s\S]*?\/\* <\/evol> \*\//), n = morceau('courbes.js').match(/\nfunction cleanSeries\(pts\) \{[\s\S]*?\n\}/);
if (!m || !n) { console.error('app/ : bloc <evol> (base.js) ou cleanSeries (courbes.js) introuvable'); process.exit(1); }
const { lireEvol, cleanSeries } = new Function(m[0] + n[0] + '\nreturn { lireEvol, cleanSeries };')();
const lire = f => (fs.existsSync(path.join(racine, f)) ? JSON.parse(fs.readFileSync(path.join(racine, f), 'utf8')) : null);
const JOUR = 864e5;
const JEUX = ['pkm', 'pkm_plus', 'mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg'];
const REGLES = lire('historique/jeux.json') || {}, ancienne = jeu => !!REGLES[jeu] && (REGLES[jeu].regle || 1) < 2; // relevés d'avant la règle 2, à refaire
// Au-delà, ce n'est plus « une carte en erreur » mais le calcul du jeu qui ne va pas : le jeu entier est retiré
const TROP = nb => Math.max(10, nb * 0.005);

// Contrôle d'un jeu, sans rien écrire. fautes : les messages, dans l'ordre ; cartes, listes, sets : ce qu'il suffit de retirer pour que
// le reste soit juste ; entier : rien à sauver dans ce jeu ; manque : cartes qui pourraient avoir un pourcentage et n'en ont pas (rien de faux à l'écran).
function controle(jeu) {
  const r = { fautes: [], cartes: new Set(), listes: new Set(), sets: new Set(), entier: false, manque: 0, ecartees: [], nb: 0, resume: null };
  const faute = (msg, sorte, cle) => { r.fautes.push(msg); if (sorte === 'carte') r.cartes.add(cle); else if (sorte === 'liste') r.listes.add(cle); else if (sorte === 'set') r.sets.add(cle); else if (sorte === 'jeu') r.entier = true; };
  const dossier = jeu === 'pkm' ? 'historique/' : jeu === 'pkm_plus' ? 'historique/plus/' : 'historique/' + jeu + '/';
  const brut = lire('data/evol/' + jeu + '.json'), E = lireEvol(brut);
  if (!E) { if (jeu === 'pkm_plus' && !fs.existsSync(path.join(racine, dossier))) r.resume = jeu + ' : pas encore d’historique'; else faute('data/evol/' + jeu + '.json absent ou illisible (lancer python3 outils/courbes_sets.py)', 'jeu'); return r; }
  r.nb = E.de.size;
  // Cartes écartées par un passage --ecarter : sans variation, et c'est voulu
  const ecartees = new Set(brut.ecartees || []); r.ecartees = [...ecartees];
  for (const id of ecartees) if (E.de.has(id)) faute(jeu + ' ' + id + ' : écartée, mais sa variation est restée dans le fichier', 'carte', id);
  const fin = new Date(E.du + 'T12:00:00').getTime();
  // L'historique de Pokémon suit aussi les produits scellés, qui n'ont pas de variation à part (leur page a sa courbe)
  const base = jeu === 'pkm_plus' ? null : new Set(lire(jeu === 'pkm' ? 'data/cards.json' : 'data/jeux/' + jeu + '.json').cards.map(c => c.cm));
  const vus = new Set();
  let vues = 0, manque = 0;
  for (let k = 0; k < 100; k++) {
    const h = lire(dossier + String(k).padStart(2, '0') + '.json'); if (!h) continue;
    const t0 = new Date(h.start + 'T12:00:00').getTime();
    for (const id of Object.keys(h.p)) {
      // La courbe « 1 mois » de la fiche (histPts puis drawHist dans app/courbes.js)
      const pts = h.p[id].map((v, i) => (v == null || t0 + i * JOUR > fin + 36e5 ? null : [t0 + i * JOUR, v / 100])).filter(Boolean);
      const e = E.de.get(+id), der = pts[pts.length - 1];
      if (!der) { if (e != null) faute(jeu + ' ' + id + ' : variation sans relevé', 'carte', +id); continue; }
      const vis = pts.filter(p => p[0] >= der[0] - 30 * JOUR - 36e5), l = cleanSeries(vis).pts;
      if (e == null) { if (!ecartees.has(+id) && (!base || base.has(+id)) && der[0] > fin - JOUR / 2 && der[1] >= 1 && vis.length >= 10 && l[0][0] <= fin - 23 * JOUR) manque++; continue; }
      vues++; vus.add(+id);
      const v0 = l[0][1], vn = l[l.length - 1][1];
      if (l[l.length - 1] !== der) faute(jeu + ' ' + id + ' : la courbe ne finit pas sur le prix affiché', 'carte', +id);
      if (Math.round(e * 100) !== Math.round((vn - v0) / v0 * 100)) faute(jeu + ' ' + id + ' : ' + Math.round(e * 100) + ' % affiché, ' + Math.round((vn - v0) / v0 * 100) + ' % sur la courbe (' + v0 + ' → ' + vn + ')', 'carte', +id);
      if (Math.abs(e - (vn - v0) / v0) > 0.0016) faute(jeu + ' ' + id + ' : ' + e + ' au lieu de ' + (vn - v0) / v0, 'carte', +id);
    }
  }
  if (vues !== E.de.size) { const sans = [...E.de.keys()].filter(id => !vus.has(id)); faute(jeu + ' : ' + (E.de.size - vues) + ' variations sans historique', sans.length ? '' : 'jeu'); for (const id of sans) r.cartes.add(id); }
  // Autres jeux : le relevé du jour de la base est le prix affiché (price() dans app/prix.js). 9 443 cartes Magic qui n'existent qu'en brillant suivaient une
  // autre mesure (25/12/2026). Pas de contrôle tant que l'historique est celui de l'ancienne règle : la tâche GitHub le refait.
  if (REGLES[jeu] && !ancienne(jeu)) {
    const b = lire('data/jeux/' + jeu + '.json'), jour = b.generated.slice(0, 10), H = [...Array(100).keys()].map(k => lire(dossier + String(k).padStart(2, '0') + '.json'));
    let n = 0, autres = 0;
    for (const c of b.cards) {
      const h = c.cm && c.p && !c.pu && H[c.cm % 100], s = h && h.p[c.cm], v = s && s[Math.round((Date.parse(jour) - Date.parse(h.start)) / JOUR)];
      if (v) { n++; if (Math.abs(v - 100 * (c.p[1] != null ? c.p[1] : c.p[0] != null ? c.p[0] : c.p[3])) > 1) autres++; }
    }
    if (autres > n * 0.002) faute(jeu + ' : ' + autres + ' cartes sur ' + n + ' dont le relevé du ' + jour + ' n’est pas le prix affiché', 'jeu');
  }
  if (manque && !ancienne(jeu)) { r.manque = manque; faute(jeu + ' : ' + manque + ' cartes relevées depuis le début, sans variation', 'manque'); }
  for (const l of [E.haut, E.bas]) for (const id of l) if (!E.de.has(id) || E.doute.has(id) || Math.abs(E.de.get(id)) < 0.05 || E.de.get(id) > 0 !== (l === E.haut)) faute(jeu + ' ' + id + ' : n’a rien à faire dans les hausses et baisses', 'liste', id);
  const C = jeu === 'pkm_plus' ? null : lire('data/courbes/' + jeu + '.json'), sets = Object.keys((C || {}).sets || {});
  for (const s of sets) { const a = C.sets[s], e = a[a.length - 1] / a[0] - 1; if (!(Math.abs(E.sets[s] / 1000 - e) <= 0.00051)) faute(jeu + ' ' + s + ' : ' + E.sets[s] / 10 + ' % pour le set, ' + (e * 100).toFixed(2) + ' % sur sa courbe', 'set', s); }
  r.resume = jeu + ' : ' + vues + ' cartes et ' + sets.length + ' sets, sur ' + E.jours + ' jours, ' + E.haut.length + ' hausses et ' + E.bas.length + ' baisses'
    + (ecartees.size ? ', ' + ecartees.size + (ecartees.size > 1 ? ' cartes écartées : ' : ' carte écartée : ') + [...ecartees].slice(0, 12).join(', ') + (ecartees.size > 12 ? '…' : '') : '');
  return r;
}

function strict() {
  let erreurs = 0;
  for (const jeu of JEUX) {
    const r = controle(jeu);
    for (const msg of r.fautes) { erreurs++; if (erreurs <= 20) console.log('  ERREUR', msg); }
    if (r.resume) console.log(r.resume);
  }
  if (erreurs) { console.log(erreurs + ' erreur(s)'); process.exitCode = 1; return; }
  console.log('Le « % sur 30 jours » est partout celui de la courbe.');
}

/* ---------- --ecarter : la mise en ligne garde tout ce qui est juste ---------- */
const chemin = f => path.join(racine, f);
const ecrire = (f, d) => fs.writeFileSync(chemin(f), JSON.stringify(d)); // même écriture serrée que outils/courbes_sets.py
const fichiers = jeu => ['data/evol/' + jeu + '.json'].concat(jeu === 'pkm_plus' ? [] : ['data/courbes/' + jeu + '.json']);
const liste = (l, max = 12) => { const a = [...l]; return a.slice(0, max).join(', ') + (a.length > max ? '… (' + a.length + ' en tout)' : ''); };
const nb = (k, mot) => k + ' ' + mot + (k > 1 ? 's' : '');
const avis = [];
// Sur GitHub, une remarque en « ::warning:: » se lit en tête de la page de la mise en ligne (% et retours à la ligne s'y écrivent %25, %0A)
const dire = msg => { avis.push(msg); console.log(process.env.GITHUB_ACTIONS ? '::warning title=Pourcentages sur 30 jours::' + msg.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A') : '  À SAVOIR : ' + msg); };

// Retire du fichier des évolutions les cartes (variation, « à confirmer », hausses et baisses), les cartes mal placées dans les hausses
// et baisses (la liste seulement) et les sets ; les sets sortent aussi du fichier des courbes. Mêmes écarts que ecarts() dans courbes_sets.py.
function retirer(jeu, r) {
  const f = 'data/evol/' + jeu + '.json', j = lire(f), ecarts = l => l.map((x, i) => x - (i ? l[i - 1] : 0));
  let t = 0; const ids = j.ids.map(x => (t += x));
  t = 0; const doute = new Set((j.doute || []).map(x => ids[(t += x)]));
  const garde = ids.map((id, k) => [id, j.e[k]]).filter(g => !r.cartes.has(g[0])), reste = garde.map(g => g[0]);
  j.ids = ecarts(reste); j.e = garde.map(g => g[1]);
  j.doute = ecarts(reste.map((id, k) => (doute.has(id) ? k : -1)).filter(k => k >= 0));
  for (const l of ['haut', 'bas']) if (j[l]) j[l] = j[l].filter(id => !r.cartes.has(id) && !r.listes.has(id));
  if (j.sets) for (const s of r.sets) delete j.sets[s];
  j.ecartees = [...new Set([...(j.ecartees || []), ...r.cartes])].sort((a, b) => a - b);
  ecrire(f, j);
  if (r.sets.size && jeu !== 'pkm_plus') { const c = lire('data/courbes/' + jeu + '.json'); if (c && c.sets) { for (const s of r.sets) delete c.sets[s]; ecrire('data/courbes/' + jeu + '.json', c); } }
}

function miseEnLigne() {
  for (const jeu of JEUX) {
    let r, raison = '';
    try {
      r = controle(jeu);
      const faux = () => r.cartes.size + r.listes.size + r.sets.size;
      if (!r.entier && faux()) {
        for (const msg of r.fautes.slice(0, 20)) console.log('  écart :', msg);
        if (r.cartes.size > TROP(r.nb)) { r.entier = true; raison = r.cartes.size + ' cartes sur ' + r.nb + ' ne suivent pas leur courbe : c’est le calcul qui ne va pas'; }
        else {
          const avant = r; retirer(jeu, avant); r = controle(jeu);
          if (r.entier || faux()) { r.entier = true; raison = 'encore faux après avoir écarté ' + nb(avant.cartes.size, 'carte') + ' : ' + r.fautes[0]; }
          else {
            const k = avant.cartes.size;
            if (k) dire(jeu + ' : ' + nb(k, 'carte') + ' sans « % sur 30 jours » (' + liste(avant.cartes) + '), ' + (k > 1 ? 'leur pourcentage ne suivait pas leur courbe' : 'son pourcentage ne suivait pas sa courbe') + '. Le reste du jeu est en ligne. À corriger : outils/courbes_sets.py ou app/base.js.');
            if (avant.listes.size) dire(jeu + ' : ' + nb(avant.listes.size, 'carte') + (avant.listes.size > 1 ? ' retirées' : ' retirée') + ' des hausses et baisses (' + liste(avant.listes) + ').');
            if (avant.sets.size) dire(jeu + ' : ' + nb(avant.sets.size, 'set') + ' sans courbe ni pourcentage (' + liste(avant.sets) + '), les deux ne disaient pas la même chose.');
          }
        }
      } else if (r.entier) raison = r.fautes.find(x => !/sans variation$/.test(x)) || r.fautes[0];
    } catch (e) { r = { entier: true, manque: 0, resume: null }; raison = 'contrôle arrêté, ' + (e && e.message || e); }
    if (r.entier) {
      for (const f of fichiers(jeu)) fs.rmSync(chemin(f), { force: true });
      dire(jeu + ' : pourcentages et courbes retirés pour ce jeu seulement (' + raison + '). Les autres jeux gardent les leurs.');
      continue;
    }
    if (r.manque) dire(jeu + ' : ' + nb(r.manque, 'carte') + (r.manque > 1 ? ' relevées' : ' relevée') + ' depuis le début, sans variation. Rien de faux à l’écran : pas de pourcentage pour ' + (r.manque > 1 ? 'elles' : 'elle') + '.');
    if (r.resume) console.log(r.resume);
  }
  // Plus rien à mettre en ligne : l'étape doit se voir en échec (elle retire alors ce qui reste, comme avant)
  if (!JEUX.some(jeu => fs.existsSync(chemin('data/evol/' + jeu + '.json')))) { console.log('Aucun jeu n’a de « % sur 30 jours » juste.'); process.exitCode = 1; return; }
  console.log(avis.length ? 'Le « % sur 30 jours » est celui de la courbe partout où il est écrit (' + nb(avis.length, 'remarque') + ' plus haut).' : 'Le « % sur 30 jours » est partout celui de la courbe.');
}

if (ECARTER) miseEnLigne(); else strict();
