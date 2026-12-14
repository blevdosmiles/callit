// CallIt! · « Scanner mon album » comme sur un téléphone lent, cartes passées vite (14/12/2026).
// Classeur italien noté tout en « Français » sur le téléphone de Jérémie : ce banc reproduit la caméra qui enchaîne les cartes
// pendant que le lecteur d'écriture se charge encore, avec le processeur ralenti (CPU=4 par défaut) et l'appli en français.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/essai_scan_album_rafale.mjs reponses.json
// reponses.json : [{ file, key, lang }] (une seule session, dans l'ordre). PAUSE=ms entre deux cartes (1200 par défaut).
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = process.env.SITE || 'http://localhost:8765/', CPU = +(process.env.CPU || 4), PAUSE = +(process.env.PAUSE || 1200);
const items = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.route(/tcgdex|goatcounter/, r => r.abort());
// OCR_MUET=1 : lecteur d'écriture qui ne se charge jamais (téléphone où il reste muet) ; LANGUE_RETENUE=it : langue de mes derniers scans
if (process.env.OCR_MUET) await ctx.route(/vendor\/ocr\//, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm', nameLang: 'fr', country: 'IT' })); });
await page.goto(SITE + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItEmpreinte && window.CallItScanAlbum, null, { timeout: 120000 });
await page.evaluate(l => { try { if (l) localStorage.setItem('scanLangues', JSON.stringify({ en: l })); else localStorage.removeItem('scanLangues'); } catch (e) {} }, process.env.LANGUE_RETENUE || '');
// le dessin chargé d'abord (comme la caméra qui cadre), puis le processeur ralenti
await page.evaluate(async b64 => { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); await CallItEmpreinte.match(new File([u8], 'x.jpg', { type: 'image/jpeg' })).catch(() => null); }, fs.readFileSync(items[0].file).toString('base64'));
const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
await page.evaluate(() => { const A = window.CallItScanAlbum; A.SS.items.length = 0; A.SS.lang = ''; try { localStorage.removeItem('scanRegion'); } catch (e) {} A.prepare(); });
const t0 = Date.now();
for (const it of items) {
  const b64 = fs.readFileSync(it.file).toString('base64');
  const r = await page.evaluate(async ({ b64 }) => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = new File([u8], 'x.jpg', { type: 'image/jpeg' }), A = window.CallItScanAlbum, n0 = A.SS.items.length;
    Object.assign(A.V, { ask: null, seen: null, unsure: 0, view: 'cam', on: true, gone: 2, again: null });
    const cv = await prepImage(f);
    for (let i = 0; i < 4 && A.SS.items.length === n0 && !A.V.ask; i++) await A.traiter(f, cv, false);
    if (A.V.ask && A.V.ask.step === 'dup') { A.add(BYKEY.get(A.V.ask.key), A.V.ask.lang, true, A.V.ask.sur); A.V.ask = null; }
    const x = A.SS.items[n0]; return x ? x.key + '/' + x.lang : (A.V.ask ? 'question' : 'rien');
  }, { b64 });
  console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', it.key, 'ajoutée :', r);
  await page.waitForTimeout(PAUSE);
}
// fin de session : ce que montre la liste quand on l'ouvre tout de suite, puis après les lectures en cours
const avant = await page.evaluate(() => window.CallItScanAlbum.SS.items.map(x => x.key + '/' + x.lang));
await page.evaluate(() => Promise.all([...window.CallItScanAlbum.corrections]));
const apres = await page.evaluate(() => window.CallItScanAlbum.SS.items.map(x => x.key + '/' + x.lang));
const bon = xs => xs.filter((g, i) => items[i] && g === items[i].key + '/' + items[i].lang).length;
console.log('liste ouverte tout de suite : langue juste', bon(avant), '/', items.length, JSON.stringify(avant));
console.log('après les lectures en cours :  langue juste', bon(apres), '/', items.length, JSON.stringify(apres));
await b.close();
