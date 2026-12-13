// CallIt! · Banc d'essai de « Scanner mon album » sur de vraies photos (13/12/2026).
// Chaque photo passe par lirePhoto() (dessin, code, texte) puis onText() deux fois, comme la caméra qui voit la carte.
// AJOUTÉE : la bonne carte ajoutée ; PROPOSÉE : dans « Laquelle est-ce ? » ; RATÉE : ni l'un ni l'autre.
// Fichier de réponses : [{ file, key }]. Usage : python3 -m http.server 8765 (racine du dépôt), puis
// node outils/essai_scan_album.mjs reponses.json   (SITE=http://localhost:8765/ par défaut)
// RAPIDE=1 : lecture rapide (traiter() deux fois, comme deux images de la caméra ; temps jusqu'à l'ajout puis jusqu'à la langue corrigée).
// SESSION=1 : les photos d'une même langue (préfixe du fichier, « it_… ») forment une session, comme un classeur.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = process.env.SITE || 'http://localhost:8765/';
const items = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.route(/tcgdex|goatcounter/, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded','1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face:'galerie', langsSet:true, game:'pkm' })); });
await page.goto(SITE + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItEmpreinte && window.CallItScanAlbum, null, { timeout: 120000 });
let ok = 0; const tot = { l: 0, lok: 0 }; const RAPIDE = !!process.env.RAPIDE, SESSION = !!process.env.SESSION; let groupe = null; const temps = [];
if (RAPIDE) await page.evaluate(() => window.CallItScanAlbum.prepare && window.CallItScanAlbum.prepare());
for (const it of items) {
  const b64 = fs.readFileSync(it.file).toString('base64');
  const g = SESSION ? (it.file.split('/').pop().split('_')[0]) : Math.random(), neuf = g !== groupe; groupe = g;
  const r = await page.evaluate(async ({ b64, key, neuf, RAPIDE }) => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = new File([u8], 'x.jpg', { type: 'image/jpeg' });
    const A = window.CallItScanAlbum;
    if (neuf) { try { localStorage.removeItem('scanRegion'); } catch (e) {} A.SS.items.length = 0; } // nouvelle session : rien de retenu
    const n0 = A.SS.items.length; A.SS.lang = ''; A.V.ask = null; A.V.seen = null; A.V.unsure = 0; A.V.view = 'cam'; A.V.on = true; A.V.gone = 2; A.V.again = null; // carte précédente retirée
    const t0 = performance.now(); let im, ms, ajout = null;
    if (RAPIDE) {
      const cv = await prepImage(f), tp = performance.now();
      for (let i = 0; i < 2 && A.SS.items.length === n0 && !A.V.ask; i++) { const r = await A.traiter(f, cv, false); im = { im: r.im, text: r.text || '', t: Object.assign(im && im.t || {}, { ['c' + i]: Object.assign({}, A.V.tt) }) }; }
      if (A.SS.items.length > n0) ajout = Math.round(performance.now() - t0);
      await Promise.all([...A.corrections]);
      ms = Math.round(performance.now() - t0);
    } else {
      im = await A.lirePhoto(f);
      ms = Math.round(performance.now() - t0);
      A.onText(im.text, false, im.im); if (A.SS.items.length === n0 && !A.V.ask) A.onText(im.text, false, im.im);
      if (A.SS.items.length > n0) ajout = ms;
    }
    // « C'est un exemplaire de plus ? » (même carte déjà scannée dans la session) : compte comme ajoutée
    if (A.V.ask && A.V.ask.step === 'dup') { A.add(BYKEY.get(A.V.ask.key), A.V.ask.lang, true, A.V.ask.sur); A.V.ask = null; if (ajout == null) ajout = ms; }
    const got = A.SS.items.slice(n0).map(x => x.key + '/' + x.lang), ask = A.V.ask ? A.V.ask.cands : null;
    A.V.on = false;
    return { ms, ajout, t: im.t, how: im.im && im.im.how, best: im.im && im.im.best, gap: im.im && im.im.gap, sure: im.im && im.im.sure, text: (im.text || '').replace(/\s+/g, ' ').slice(0, 300), lu: [((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fa]/g) || []).length, ((im.text || '').match(/[\u4e00-\u9faf]/g) || []).length, ((im.text || '').match(/[A-Za-zÀ-ÿ]{4,}/g) || []).length, ((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fc]{3,}/g) || []).length, ((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fc\u4e00-\u9faf]{4,}/g) || []).length].join('/'), got, ask };
  }, { b64, key: it.key, neuf, RAPIDE });
  if (r.ajout != null) temps.push(r.ajout);
  const hit = r.got.some(g => g.startsWith(it.key + '/')) ? 'AJOUTÉE' : (r.ask && r.ask.includes(it.key) ? 'PROPOSÉE' : 'RATÉE');
  if (hit !== 'RATÉE') ok++;
  // langue attendue (it.lang) : celle de la carte ajoutée
  const lg = it.lang && hit === 'AJOUTÉE' ? (r.got.some(g => g === it.key + '/' + it.lang) ? 'langue-ok' : 'LANGUE-FAUSSE') : '';
  if (lg) { tot.l++; if (lg === 'langue-ok') tot.lok++; }
  tot[hit] = (tot[hit] || 0) + 1;
  console.log(hit, lg, it.file, it.key, JSON.stringify(r));
}
console.log('bonnes (ajoutées ou proposées) :', ok, '/', items.length, JSON.stringify(tot));
temps.sort((a, b) => a - b);
if (temps.length) console.log('temps jusqu\'à l\'ajout : médiane', temps[temps.length >> 1], 'ms, ≤ 1 s :', temps.filter(x => x <= 1000).length, '/', temps.length);
await b.close();
