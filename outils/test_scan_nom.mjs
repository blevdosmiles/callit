// CallIt! · Le nom lu dans le titre est juge de paix (25/12/2026, Jérémie : « Tu peux pas suggérer des cartes avec des noms différents »).
// Textes vraiment lus sur trois pages de classeur ; le dessin, lui, montre d'autres cartes.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_scan_nom.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR' })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route(/tcgdex|goatcounter/, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItScanAlbum, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const N = t => nomsLus(t).map(x => x.n), C = k => BYKEY.get(k);
  // Dessin factice : ces cartes, à ces distances
  const dessin = (xs, o) => ({ how: 'carte', weak: false, sure: false, best: xs[0][1], gap: 2, group: [C(xs[0][0])], list: xs.map(([k, d], i) => ({ c: C(k), d, i })), ...o });
  const leurres = [['en:sm12:268', 44], ['en:sm10:179', 46], ['en:sv01:157', 48]];
  const F = (t, im) => { const m = fuseScan(matchScan(t), im); return { sure: m.sure, keys: m.results.map(c => c.key), noms: [...new Set(m.results.map(c => c.n.en || c.key))] }; };
  // La fenêtre « Laquelle est-ce ? » de « Scanner mon album »
  const A = window.CallItScanAlbum, demande = (t, im) => { A.SS.items.length = 0; A.SS.lang = ''; Object.assign(A.V, { ask: null, seen: null, unsure: 0, view: 'cam', on: true, gone: 2, again: null });
    for (let i = 0; i < 4 && !A.V.ask; i++) A.onText(t, false, im); A.V.on = false; return ((A.V.ask && A.V.ask.cands) || []).map(k => C(k).n.en || k); };
  const estragon = 'ALLENATORE\n© Tarragon v\nPrendi fino a quattro fra Pokémon';
  return {
    titre: N('Chikorita 70 @\nHE\nFoglielama 20'), flou: N('| - Aarrablast _/ .60@ |\nBattuta 10'),
    evolue: N('Si evolve da Scatterbug 70\nEvoluzione Adattiva'), mot: N('oY\nUma vez durante o seu turno, voce podera usar esta'),
    description: N('xx\n'.repeat(60) + 'simile a Tentacool, ma in realta'), mewtwo: N('Mewtwo 120\nPsychic'),
    estragon: F(estragon, dessin(leurres)), demande: demande(estragon, dessin(leurres)),
    sansNom: F('oY\n| i', dessin(leurres)).keys[0],
    net: F('Chikorita 70 @', dessin([['en:sv01:157', 10]], { sure: true, gap: 34 })),
    // Numéro lu en partie : élimination parmi les cartes du même nom (idée de Jérémie)
    bouts: (() => { const m = scanMorceaux(['08/088', '0 08/088', '7088'], [C('en:me03:085'), C('en:me03:116')]); return m.sure && m.sure.key; })(),
    unBout: (() => { const m = scanMorceaux(['2 104 4', '104'], [C('en:mep:069'), C('ja:M-P:104')]); return { sure: m.sure && m.sure.key, rang: [...m.rang.keys()].map(c => c.key) }; })(),
    egaux: (() => { const m = scanMorceaux(['005/088', '005/088'], [C('en:me03:005'), C('ja:M3:005')]); return m.sure && m.sure.key; })(),
    autre: F('Chikorita 70 @', dessin([['en:sv01:157', 40]], { sure: true, gap: 14 })),
  };
});
const ok = [], t = (n, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + n); };
t('titre lu avec ses PV', r.titre.join() === 'chikorita');
t('une lettre fausse tolérée', r.flou.join() === 'karrablast');
t('« Si evolve da Scatterbug » n’est pas le nom de la carte', !r.evolue.length);
t('« durante » n’est pas un Pokémon', !r.mot.length);
t('un Pokémon cité dans la description n’est pas le nom', !r.description.length);
t('Mewtwo lu : pas Mew', r.mewtwo.join() === 'mewtwo');
t('Tarragon lu, dessin qui hésite : que des Tarragon', r.estragon.noms.join() === 'Tarragon' && !r.estragon.sure);
t('« Laquelle est-ce ? » : que des Tarragon', r.demande.length > 0 && r.demande.every(n => n === 'Tarragon'));
t('aucun nom lu : le dessin propose comme avant', r.sansNom === 'en:sm12:268');
t('dessin presque identique : il garde la main', r.net.sure && r.net.keys[0] === 'en:sv01:157');
t('dessin sûr mais moins net, autre nom lu : pas ajoutée, que des Chikorita', !r.autre.sure && !r.autre.keys.includes('en:sv01:157') && r.autre.noms.every(n => /Chikorita|^ja:/.test(n)));
t('« 08/088 » lu deux fois : Tarragon 085/088', r.bouts === 'en:me03:085');
t('un numéro de promo sans total ne compte pas', !r.unBout.sure && !r.unBout.rang.length);
t('« 005/088 » lu : ' + r.egaux, r.egaux === null || r.egaux === 'en:me03:005');
if (ok.includes(false)) console.log(JSON.stringify(r));
if (errs.length) console.log('Erreurs de la page :', errs.slice(0, 3));
await b.close();
process.exit(ok.includes(false) || errs.length ? 1 : 0);
