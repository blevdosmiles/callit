// Essai (19/12/2026) : coût d'un paiement par carte dans une autre devise, banque par banque (cloudflare/wise.js, frais-cartes.js).
// Lancer : node outils/essai_frais_cartes.mjs (sans réseau : réponse de Wise simulée)
import { calculer } from '../cloudflare/wise.js';
import { fraisDe } from '../cloudflare/frais-cartes.js';

let ko = 0;
const egal = (nom, obtenu, attendu) => { if (Math.abs(obtenu - attendu) > 0.011) { ko++; console.log('ÉCHEC', nom, '→', obtenu, 'au lieu de', attendu); } };

// Formules : fixe + %, minimum, maximum
egal('BNP 100 €', fraisDe([0.9, 2.9, 0, 0], 100), 3.8);
egal('LCL minimum', fraisDe([1.26, 3.05, 0.8, 0], 0), 1.26);
egal('Nord Est minimum 0,50 €', fraisDe([0, 3.2, 0.5, 0], 10), 0.5);
egal('La Banque Postale plafond 6 €', fraisDe([0, 2.3, 0, 6], 1000), 6);

// Wise : 1 € = 0,8 £ (500 € envoyés, 3,35 € de frais) ; PayPal 1 € = 0,77 £
const d = { amount: 500, providers: [
  { alias: 'wise', type: 'moneyTransferProvider', name: 'Wise', quotes: [{ rate: 0.8, fee: 3.35, dateCollected: '2026-12-19T08:00:00Z' }] },
  { alias: 'paypal', type: 'moneyTransferProvider', name: 'PayPal', quotes: [{ rate: 0.77, fee: 1.99, dateCollected: '2026-12-19T08:00:00Z' }] },
  { alias: 'bnp', type: 'bank', name: 'BNP Paribas', quotes: [{ rate: 0.79, fee: 0, sourceCountry: 'FR' }] },
] };
const fr = calculer(d, 100, 'FR', 'EUR'); // 100 £ = 125 € au taux du marché
const bnp = fr.cartes.find(c => c.nom === 'BNP Paribas');
egal('BNP par carte', bnp.cout, 125 + 0.9 + 125 * 0.029);
egal('Sans frais', fr.cartes.find(c => c.f && !c.f[0] && !c.f[1]).cout, 125);
egal('PayPal', fr.paypal.cout, 100 / 0.77);
const ca = fr.cartes.find(c => c.nom === 'Crédit Agricole');
egal('Crédit Agricole : de 0 (Normandie)', ca.cout, 125);
egal('Crédit Agricole : à 1 € + 3,5 % (Aquitaine)', ca.coutMax, 125 + 1 + 125 * 0.035);
if (fr.source.nom !== 'MoneyVox') { ko++; console.log('ÉCHEC source FR'); }
// Les frais fixes sont dans la devise du pays : pas de grille française si l'utilisateur paie en francs suisses
if (calculer(d, 100, 'FR', 'CHF').cartes.length) { ko++; console.log('ÉCHEC grille FR en CHF'); }
// Pays sans grille vérifiée : Wise et PayPal seulement
const de = calculer(d, 100, 'DE', 'EUR');
if (de.cartes.length || de.pays || !de.wise || !de.paypal) { ko++; console.log('ÉCHEC pays sans grille'); }
// Royaume-Uni : frais fixes en livres
const gb = calculer(d, 100, 'GB', 'GBP');
if (!gb.cartes.find(c => c.nom === 'TSB')) { ko++; console.log('ÉCHEC grille GB'); }

console.log(ko ? `${ko} échec(s)` : 'Frais des cartes : tout est bon');
process.exit(ko ? 1 : 0);
