// CallIt! · « Scanner mon album » plus fluide (09/12/2026, retours de Jérémie) :
//  1. « Commencer le scan » repart d'une session vide ; « Reprendre la session d'avant » garde les cartes ;
//  2. une carte au même dessin dans plusieurs sets (M2a, M1S, MC…) prend le set des cartes déjà sûres de la session ;
//  3. le code tapé à la main est trouvé sous toutes ses formes : « M2a 070 », « M2a070 », « M2A 070/193 », « 070/193 »,
//     « 070 » (set de la session), et un code faux reste introuvable.
// (La caméra qui ne relit plus la même carte s'essaie avec une vidéo simulée : voir la PR.)
// Usage : python3 -m http.server 8765 (à la racine du dépôt), puis node outils/test_scan_album_fluide.mjs [http://localhost:8765/]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = process.argv[2] || 'http://localhost:8765/';
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' }));
  localStorage.setItem('callit.v1.scanSession', JSON.stringify({ items: [{ id: 'a', key: 'en:base1:4', lang: 'en', cond: 'NM', at: 1 }], cond: 'NM', lang: '', askLang: false, askCond: false })); });
await page.goto(SITE + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItScanAlbum, null, { timeout: 120000 });
const ok = {};
// 1. session d'avant
ok.reprendre = await page.isVisible('[data-sc="start"]');
await page.click('[data-sc="nouveau"]');
ok.vide = await page.evaluate(() => CallItScanAlbum.SS.items.length === 0 && JSON.parse(localStorage.getItem('callit.v1.scanSession')).items.length === 0);
const r = await page.evaluate(() => {
  const A = window.CallItScanAlbum, out = {};
  A.V.view = 'cam'; A.SS.lang = ''; A.SS.askCond = false; A.SS.items.length = 0;
  // une carte M2a dont le dessin existe aussi dans un autre set japonais
  const m2a = CARDS.filter(c => c.set && c.set.id === 'M2a' && !c.x);
  let paire = null;
  for (const c of m2a) { const s = CARDS.find(x => x !== c && x.set && x.set.reg === 'ja' && x.set.id !== 'M2a' && sigCarte(x) && sigCarte(x) === sigCarte(c)); if (s) { const c2 = m2a.find(y => y !== c && CARDS.some(x => x !== y && x.set && x.set.reg === 'ja' && x.set.id !== 'M2a' && sigCarte(x) === sigCarte(y))); paire = [c, s, c2]; break; } }
  if (!paire) return { manque: true };
  const [c1, autre1, c2] = paire, autre2 = CARDS.find(x => x !== c2 && x.set && x.set.reg === 'ja' && x.set.id !== 'M2a' && sigCarte(x) === sigCarte(c2));
  out.cartes = [c1.key, autre1.key, c2.key, autre2.key];
  // la 1re carte de la session choisie à la main (M2a)
  A.add(c1, 'ja', 'main', true); A.V.ask = null;
  // la 2e : le dessin voit d'abord l'autre set (même image), vue deux fois
  const im = { how: 'carte', sure: true, group: [autre2, c2], list: [{ c: autre2, d: 9 }, { c: c2, d: 9 }], best: 9, gap: 20 };
  A.V.ref = null; A.onText('', false, im); A.V.ref = null; A.onText('', false, im);
  out.deux = A.SS.items.map(x => x.key); out.ask = A.V.ask && A.V.ask.step;
  // 3. codes tapés
  const code = q => { A.V.ask = { step: 'pick', cands: [] }; const i = document.createElement('input'); return (typeof A.byCode === 'function' ? A.byCode(q) : null); };
  out.codes = {};
  for (const q of ['M2a 070', 'M2a070', 'M2A 070/193', '070/193', '070', 'm2a-70', 'ZZ9 070']) { const c = code(q); out.codes[q] = c ? c.key : null; }
  return out;
});
await b.close();
const t = (n, v) => { console.log((v ? 'OK  ' : 'ÉCHEC') + ' ' + n); if (!v) process.exitCode = 1; };
console.log(JSON.stringify(r, null, 1));
t('1a. la session d’avant peut être reprise', ok.reprendre);
t('1b. « Commencer le scan » repart vide', ok.vide);
t('2. même dessin : le set de la session (M2a) est choisi sans question', !r.manque && r.deux && r.deux[1] === r.cartes[2] && !r.ask);
const c = r.codes || {};
t('3. « M2a 070 », « M2a070 », « M2A 070/193 », « 070/193 », « 070 », « m2a-70 » → M2a 070', ['M2a 070', 'M2a070', 'M2A 070/193', '070/193', '070', 'm2a-70'].every(q => c[q] === 'ja:M2a:070'));
t('3b. code faux : introuvable', c['ZZ9 070'] === null);
t('aucune erreur dans la page', !errs.length); if (errs.length) console.log(errs);
