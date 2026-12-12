// CallIt! · Tampon « Edition 1 » au scan : seule la version 1re édition de la carte trouvée peut passer devant (12/12/2026).
// Bug : une Crapustule moderne (Seismitoad, illustration rare) reconnue « Carte reconnue » comme Noctali ★VS 091/141 : un faux
// tampon vu sur l'illustration chargée faisait passer devant TOUTES les cartes 1re édition de la liste (Noctali, Typhlosion).
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_scan_ed1.mjs [photo.jpg clé-attendue]
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,, photo, cle] = process.argv;
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR' })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto('http://localhost:8765/#/recherche');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  const L = ks => ks.map(k => BYKEY.get(k)), K = l => l.map(c => c.key);
  return {
    crapustule: K(scanEd1Cartes(L(['en:sv10.5b:105', 'ja:VS1:091', 'en:neo1:18', 'ja:SV11B:109']))),
    dracaufeu: K(scanEd1Cartes(L(['en:base4:4', 'en:base1:4', 'en:lc:3']))),
    dracaufeuEd1: K(scanEd1Cartes(L(['en:base1:4', 'en:base4:4', 'en:neo1:18']))),
  };
});
const ok = [], t = (n, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + n); };
console.log(JSON.stringify(r));
t('Crapustule moderne en tête : aucune carte 1re édition d’un autre Pokémon', r.crapustule.length === 0);
t('Dracaufeu Base Set 2 en tête : la version Set de Base (1re éd.) est gardée', r.dracaufeu.join() === 'en:base1:4');
t('Dracaufeu Set de Base en tête : Typhlosion écarté', r.dracaufeuEd1.join() === 'en:base1:4');
if (photo) {
  // De bout en bout, avec un tampon « Edition 1 » forcé (le pire cas : le faux tampon vu sur la photo de Jérémie)
  const out = await page.evaluate(async b64 => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    CallItTampon.ed1 = async () => ({ score: 1 });
    await runScan(new File([u8], 'p.jpg', { type: 'image/jpeg' }));
    return { keys: (scanState.results || []).slice(0, 4).map(c => c.key), sure: !!scanState.sure };
  }, fs.readFileSync(photo).toString('base64'));
  console.log(JSON.stringify(out));
  t(`photo, faux tampon forcé : ${cle} toujours en tête`, out.keys[0] === cle);
  t('photo : aucune carte 1re édition d’un autre Pokémon dans les 2 premières', !out.keys.slice(0, 2).some(k => /VS1|neo1/.test(k)));
}
if (errs.length) console.log('Erreurs de la page :', errs.slice(0, 3));
await b.close();
process.exit(ok.every(Boolean) && !errs.length ? 0 : 1);
