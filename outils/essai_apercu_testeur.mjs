// Langue de l'aperçu du lien d'inscription au test (cloudflare/apercu-testeur.js) : elle vient de l'adresse partagée et reste
// la même quand Facebook relit l'adresse écrite dans og:url (01/01/2027).
// Usage : node outils/essai_apercu_testeur.mjs (sans réseau).
import { TESTEUR, langueTesteur, adresseTesteur } from '../cloudflare/apercu-testeur.js';
let rate = 0;
for (const [chemin, voulu] of [['testeur', 'fr'], ['tester', 'en'], ['testers', 'en'], ['Tester/', 'en'], ['tester-it', 'it'], ['tester-es', 'es'], ['tester-de', 'de'],
  ['TESTER-IT', 'it'], ['testeur?l=it', 'it'], ['tester?l=xx', 'en'], ['tester?l=constructor', 'en'], ['tester-pt', null], ['testeurs-fr', null]]) {
  const u = new URL('https://callitcards.com/' + chemin), vu = TESTEUR.test(u.pathname) ? langueTesteur(u) : null;
  const relu = vu && langueTesteur(new URL(adresseTesteur(vu))), ok = vu === voulu && (!vu || relu === vu);
  if (!ok) rate++; console.log((ok ? 'OK   ' : 'RATÉ ') + chemin + ' : ' + vu + (ok ? '' : ` (voulu ${voulu}, relu ${relu})`));
}
process.exit(rate ? 1 : 0);
