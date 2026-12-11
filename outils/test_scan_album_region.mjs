// CallIt! · « Scanner mon album » : une carte japonaise au même dessin qu'une française reste japonaise (07/12/2026).
// Le dessin seul ne départage pas la Limonde japonaise (M2a 050) de la française (Héros Transcendants 062) : avant, l'appli
// prenait la langue la plus présente dans la collection (française) et chaque erreur confirmait la suivante.
// Vérifie, dans un vrai navigateur (Playwright) :
//  1. collection surtout française, rien de lu, rien de choisi : on demande laquelle (les deux éditions proposées) ;
//  2. après avoir choisi la japonaise, la carte suivante au même dessin des deux côtés (Bruyverne) est ajoutée en japonaise ;
//  3. une carte qui n'existe qu'en japonais est ajoutée sans question ;
//  4. langue « Français » choisie en haut de l'écran : la française, sans question ;
//  5. dans la liste de fin, choisir « Japonais » sur une carte française la remplace par la même carte japonaise ;
//  6 à 8. la langue lue dans les attaques : « Trappola Scattante » → italienne, « Piège Bondissant » → française, kana → japonaise,
//     sans question ;
//  9. le vrai lecteur de l'appli lit une attaque italienne écrite sur une image et en tire « it ».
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
// 6 à 8. langue lue dans les attaques (texte tel que le lecteur le rend, avec ses fautes autour)
Object.assign(r, await page.evaluate(async () => {
  await chargerAttaques();
  const A = window.CallItScanAlbum, K = k => BYKEY.get(k), fr = K('en:me02.5:062'), ja = K('ja:M2a:050'), o = {};
  const im = { how: 'carte', sure: true, group: [fr, ja], list: [{ c: fr, d: 10 }, { c: ja, d: 11 }], best: 10, gap: 20 };
  const essai = txt => { A.SS.items.length = 0; A.SS.lang = ''; A.V.ask = null; A.V.seen = null; A.onText(txt, false, im); A.onText(txt, false, im); return [A.V.ask && A.V.ask.step, A.SS.items.map(x => x.key + '/' + x.lang).join()]; };
  o.it6 = essai('Limonde 110 PV\n[E] Trappola Scattante 30\nDurante il prossimo turno del tuo avversario');
  o.it7 = essai('Limonde\nPiège Bondissant 30\nPendant le prochain tour de votre adversaire');
  o.it8 = essai('マッギョ HP110\nとびかかりトラップ 30');
  return o;
}));
// 9. le vrai lecteur (Tesseract, lettres latines) sur une image d'attaque italienne
r.ocr9 = await page.evaluate(async () => {
  const cv = document.createElement('canvas'); cv.width = 900; cv.height = 300; const g = cv.getContext('2d');
  g.fillStyle = '#f4e9c8'; g.fillRect(0, 0, 900, 300); g.fillStyle = '#111'; g.font = 'bold 46px sans-serif'; g.fillText('Trappola Scattante   30', 40, 110);
  g.font = '28px sans-serif'; g.fillText('Durante il prossimo turno del tuo avversario,', 40, 180); g.fillText('il Pokémon difensore non può ritirarsi.', 40, 220);
  const w = await getOcr(), { data } = await w.recognize(cv);
  return [String(data.text || '').replace(/\s+/g, ' ').trim(), langueAttaques([BYKEY.get('en:me02.5:062')], data.text)];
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
t('6. attaque italienne lue : Limonde italienne, sans question', r.it6[0] !== 'pick' && r.it6[1] === 'en:me02.5:062/it');
t('7. attaque française lue : Limonde française, sans question', r.it7[0] !== 'pick' && r.it7[1] === 'en:me02.5:062/fr');
t('8. kana lus : Limonde japonaise, sans question', r.it8[0] !== 'pick' && r.it8[1] === 'ja:M2a:050/ja');
t('9. le lecteur lit l’attaque italienne et en tire « it »', r.ocr9[1].join() === 'it');
t('aucune erreur dans la page', !errs.length || (console.log(errs), false));
process.exit(ok.every(Boolean) ? 0 : 1);
