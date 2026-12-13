// CallIt! · Banc d'essai de « Scanner mon album » sur de vraies photos (13/12/2026).
// Chaque photo passe par lirePhoto() (dessin, code, texte) puis onText() deux fois, comme la caméra qui voit la carte.
// AJOUTÉE : la bonne carte ajoutée ; PROPOSÉE : dans « Laquelle est-ce ? » ; RATÉE : ni l'un ni l'autre.
// Fichier de réponses : [{ file, key }]. Usage : python3 -m http.server 8765 (racine du dépôt), puis
// node outils/essai_scan_album.mjs reponses.json   (SITE=http://localhost:8765/ par défaut)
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
let ok = 0; const tot = { l: 0, lok: 0 };
for (const it of items) {
  const b64 = fs.readFileSync(it.file).toString('base64');
  const r = await page.evaluate(async ({ b64, key }) => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = new File([u8], 'x.jpg', { type: 'image/jpeg' });
    try { localStorage.removeItem('scanRegion'); } catch (e) {} // chaque photo part de zéro (pas de région retenue de la précédente)
    const A = window.CallItScanAlbum; A.SS.items.length = 0; A.SS.lang = ''; A.V.ask = null; A.V.seen = null; A.V.unsure = 0; A.V.view = 'cam';
    const t0 = performance.now();
    const im = await A.lirePhoto(f);
    const ms = Math.round(performance.now() - t0);
    A.onText(im.text, false, im.im); A.onText(im.text, false, im.im);
    const got = A.SS.items.map(x => x.key + '/' + x.lang), ask = A.V.ask ? A.V.ask.cands : null;
    return { ms, how: im.im && im.im.how, best: im.im && im.im.best, gap: im.im && im.im.gap, sure: im.im && im.im.sure, text: (im.text || '').replace(/\s+/g, ' ').slice(0, 300), lu: [((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fa]/g) || []).length, ((im.text || '').match(/[\u4e00-\u9faf]/g) || []).length, ((im.text || '').match(/[A-Za-zÀ-ÿ]{4,}/g) || []).length, ((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fc]{3,}/g) || []).length, ((im.text || '').match(/[\u3041-\u3096\u30a1-\u30fc\u4e00-\u9faf]{4,}/g) || []).length].join('/'), got, ask };
  }, { b64, key: it.key });
  const hit = r.got.some(g => g.startsWith(it.key + '/')) ? 'AJOUTÉE' : (r.ask && r.ask.includes(it.key) ? 'PROPOSÉE' : 'RATÉE');
  if (hit !== 'RATÉE') ok++;
  // langue attendue (it.lang) : celle de la carte ajoutée
  const lg = it.lang && hit === 'AJOUTÉE' ? (r.got.some(g => g === it.key + '/' + it.lang) ? 'langue-ok' : 'LANGUE-FAUSSE') : '';
  if (lg) { tot.l++; if (lg === 'langue-ok') tot.lok++; }
  tot[hit] = (tot[hit] || 0) + 1;
  console.log(hit, lg, it.file, it.key, JSON.stringify(r));
}
console.log('bonnes (ajoutées ou proposées) :', ok, '/', items.length, JSON.stringify(tot));
await b.close();
