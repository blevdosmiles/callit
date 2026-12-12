// CallIt! · « Scanner une carte » : la langue de l'exemplaire est lue sur la carte (attaques, « Weakness »…) (07/12/2026).
// Vérifie langueLue() sur des textes lus, puis, si une photo est donnée, que runScan() rend la bonne langue.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_langue_scan.mjs [photo.jpg clé langue]
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,, photo, cle, attendue] = process.argv;
const b = await chromium.launch();
const page = await (await b.newContext({ locale: 'fr-FR' })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto('http://localhost:8765/#/recherche');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000, null, { timeout: 120000 });
const r = await page.evaluate(async () => {
  await chargerAttaques();
  const c = BYKEY.get('en:ecard2:H28'), l = BYKEY.get('en:me02.5:062');
  return {
    en: langueLue(c, 'Tyranitar 120 HP Destructive Roar Flip a coin. If heads, discard 1 Energy card Tail Slap 30 Gigacrush Each player discards'),
    it: langueLue(l, 'Limonde PV 110 Trappola Scattante 30 Durante il prossimo turno'),
    fr: langueLue(l, 'Piège Bondissant 30 faiblesse résistance retraite'),
    pt: langueLue(l, 'Armadilha Saltitante 30 fraqueza resistencia recuo'),
    rien: langueLue(l, 'Limonde 110 30'),
  };
});
const ok = [], t = (n, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + n); };
console.log(JSON.stringify(r));
t('Tyranitar e-Card, attaques anglaises → en', r.en === 'en');
t('attaque italienne → it', r.it === 'it');
t('attaque française → fr', r.fr === 'fr');
t('attaque portugaise → pt', r.pt === 'pt');
t('rien de lisible → pas de langue choisie', r.rien === '');
if (photo) {
  const b64 = fs.readFileSync(photo).toString('base64');
  const st = await page.evaluate(async b64 => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    await runScan(new File([u8], 'carte.jpg', { type: 'image/jpeg' }), { reste: true });
    return { cle: scanState.results[0] && scanState.results[0].key, sure: scanState.sure, langue: scanState.langue };
  }, b64);
  console.log(JSON.stringify(st));
  t(`photo : carte reconnue (${st.cle}${st.cle === cle ? '' : ', attendu ' + cle}), langue ${attendue}`, st.sure && st.langue === attendue);
}
t('aucune erreur dans la page', !errs.length || (console.log(errs), false));
await b.close();
process.exit(ok.every(Boolean) ? 0 : 1);
