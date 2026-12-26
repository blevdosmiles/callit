// CallIt! · Numéros à lettres écrits comme sur la carte (26/12/2026, Jérémie : l'Alakazam H1/H32 s'affichait « H01/144 »).
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_numeros_lettres.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR' })).newPage();
await page.route(/tcgdex|goatcounter/, r => r.abort());
await page.addInitScript(() => localStorage.setItem('onboarded', '1'));
await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/recherche');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const C = k => BYKEY.get(k), H1 = C('en:ecard3:H01'), H11 = C('en:ecard3:H11');
  const q = s => searchCards(new URLSearchParams({ q: s })).map(x => (x[0] || x).key);
  return {
    nums: ['ecard3:H01', 'ecard2:H20', 'ecard3:2', 'swsh9tg:TG05', 'swsh4.5sv:SV107', 'bw11:RC5', 'dp7:SH1', 'swshp:SWSH148'].map(k => numLabel(C('en:' + k))).join(' '),
    cherche: q('alakazam h1/h32').join() + ' ' + q('alakazam h01').join(),
    lu: ['H1/H32 *', 'H1M32 »', 'HI/H32'.replace('I', '1')].every(t => codeMotif(H1).test(t)),
    pasLu: ['2/144', 'H11/H32', 'TH1 S', '1/132'].some(t => codeMotif(H1).test(t)),
    onze: codeMotif(H11).test('H1 1/H3Z') && !codeMotif(H11).test('H1/H32'),
    texte: matchScan('Alakazam 100 HP\nH1/H32').results.map(c => c.key)[0],
  };
});
await b.close();
const ok = [], t = (n, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + n); };
t('numéros imprimés : ' + r.nums, r.nums === 'H1/H32 H20/H32 2/144 TG05/TG30 SV107/SV122 RC5/RC25 SH1 SWSH148');
t('recherche « h1/h32 » et « h01 »', r.cherche === 'en:ecard3:H01 en:ecard3:H01');
t('« H1/H32 » reconnu, même un peu mal lu', r.lu);
t('un autre numéro n’est pas pris pour H1', !r.pasLu);
t('H11 et H1 séparés', r.onze);
t('nom et numéro lus : Alakazam H1/H32', r.texte === 'en:ecard3:H01');
process.exit(ok.every(Boolean) ? 0 : 1);
