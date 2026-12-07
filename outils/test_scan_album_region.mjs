// CallIt! · « Scanner mon album » : une carte japonaise au même dessin qu'une française reste japonaise (07/12/2026).
// Le dessin seul ne départage pas la Limonde japonaise (M2a 050) de la française (Héros Transcendants 062) : avant, l'appli
// prenait la langue la plus présente dans la collection (française) et chaque erreur confirmait la suivante.
// Vérifie, dans un vrai navigateur (Playwright) :
//  1. collection surtout française, rien de lu, rien de choisi : on demande laquelle (les deux éditions proposées) ;
//  2. après avoir choisi la japonaise, la carte suivante au même dessin des deux côtés (Bruyverne) est ajoutée en japonaise ;
//  3. une carte qui n'existe qu'en japonais est ajoutée sans question ;
//  4. langue « Français » choisie en haut de l'écran : la française, sans question ;
//  5. dans la liste de fin, choisir « Japonais » sur une carte française la remplace par la même carte japonaise.
// Usage : python3 -m http.server 8765 (à la racine du dépôt), puis node outils/test_scan_album_region.mjs [http://localhost:8765/]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = process.argv[2] || 'http://localhost:8765/';
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto(SITE + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItScanAlbum, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const A = window.CallItScanAlbum, K = k => BYKEY.get(k), out = {};
  const fr = K('en:me02.5:062'), ja = K('ja:M2a:050');
  if (!fr || !ja) return { manque: [!!fr, !!ja] };
  // Collection surtout française (cartes occidentales), session vide, langue automatique
  collection.length = 0; for (const c of CARDS.filter(c => c.set && c.set.reg === 'en').slice(0, 20)) collection.push({ id: 'x' + c.key, key: c.key, lang: 'fr', cond: 'NM', qty: 1 });
  A.SS.items.length = 0; A.SS.lang = ''; A.V.view = 'cam';
  const im = (a, b) => ({ how: 'carte', sure: true, group: [a, b], list: [{ c: a, d: 10 }, { c: b, d: 11 }], best: 10, gap: 20 });
  // 1. Limonde, dessin français un peu plus proche, vue deux fois
  A.onText('', false, im(fr, ja)); A.onText('', false, im(fr, ja));
  out.q1 = A.V.ask && A.V.ask.step, out.cands1 = A.V.ask && A.V.ask.cands, out.items1 = A.SS.items.length;
  // on choisit la japonaise (comme un toucher sur sa vignette)
  A.V.ask = null; A.add(ja, 'ja', 'main', true);
  out.it1 = A.SS.items.map(x => x.key + '/' + x.lang + '/' + x.reg);
  // 2. Bruyverne : même dessin des deux côtés, dessin français devant
  const bfr = K('en:me02.5:157'), bja = K('ja:M2a:131'); A.V.ask = null;
  A.onText('', false, im(bfr, bja)); A.onText('', false, im(bfr, bja));
  out.q2 = A.V.ask && A.V.ask.step; out.it2 = A.SS.items.map(x => x.key + '/' + x.lang);
  // 3. une carte seulement japonaise (sans jumelle occidentale) : session neuve, ajoutée sans question
  A.SS.items.length = 0; A.V.ask = null; A.V.seen = null;
  const seule = CARDS.find(c => c.set && c.set.id === 'M2a' && c.i != null && !CARDS.some(x => x !== c && x.set.reg === 'en' && sigCarte(x) === sigCarte(c)));
  const im1 = { how: 'carte', sure: true, group: [seule], list: [{ c: seule, d: 10 }], best: 10, gap: 30 };
  A.onText('', false, im1); A.onText('', false, im1);
  out.q3 = A.V.ask && A.V.ask.step; out.it3 = A.SS.items.map(x => x.key + '/' + x.reg); out.seule = seule.key;
  // 4. langue « Français » choisie : la française sans question
  A.SS.items.length = 0; A.V.ask = null; A.V.seen = null; A.SS.lang = 'fr';
  A.onText('', false, im(ja, fr)); A.onText('', false, im(ja, fr));
  out.q4 = A.V.ask && A.V.ask.step; out.it4 = A.SS.items.map(x => x.key + '/' + x.lang);
  return out;
});
// 5. liste de fin : « Japonais » sur la Limonde française
await page.evaluate(() => { const A = window.CallItScanAlbum; A.SS.lang = ''; A.V.ask = null; A.SS.items.length = 0; A.SS.items.push({ id: 't1', key: 'en:me02.5:062', lang: 'fr', cond: 'NM', at: Date.now() }); A.V.view = 'fin'; render(); });
const sel = page.locator('select.sc-ilang[data-id="t1"]');
const opts = await sel.locator('option').evaluateAll(os => os.map(o => o.value));
if (opts.includes('ja')) await sel.selectOption('ja');
r.opts5 = opts; r.it5 = await page.evaluate(() => window.CallItScanAlbum.SS.items.map(x => x.key + '/' + x.lang));
await b.close();

const ok = [];
const t = (nom, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + nom); };
console.log(JSON.stringify(r, null, 1));
t('1. dessin ambigu, rien de sûr : on demande laquelle', r.q1 === 'pick' && r.items1 === 0 && r.cands1.includes('en:me02.5:062') && r.cands1.includes('ja:M2a:050'));
t('2. après le choix japonais, la carte suivante est japonaise', r.q2 == null && r.it2[1] === 'ja:M2a:131/ja');
t('3. carte seulement japonaise ajoutée sans question (l’état peut être demandé)', r.q3 !== 'pick' && r.it3[0] === r.seule + '/ja');
t('4. langue Français choisie : la française', r.q4 == null && r.it4[0] === 'en:me02.5:062/fr');
t('5. liste : « Japonais » remplace par la japonaise', r.opts5.includes('ja') && r.it5[0] === 'ja:M2a:050/ja');
t('aucune erreur dans la page', !errs.length || (console.log(errs), false));
process.exit(ok.every(Boolean) ? 0 : 1);
