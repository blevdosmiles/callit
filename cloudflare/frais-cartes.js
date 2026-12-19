// Frais d'un paiement PAR CARTE dans une autre devise, banque par banque (19/12/2026, Jérémie : sur eBay on paie par carte,
// pas par virement). Tarifs « à la carte » des cartes Visa / Mastercard classiques (hors cartes haut de gamme et offres groupées).
// Une formule = [frais fixe, % du montant, minimum, maximum], frais fixe / min / max dans la devise du pays.
// gros : une des plus grandes banques du pays, la seule affichée (19/12/2026, Jérémie : « y en a trop, mets juste les plus grosses » ;
// en France : « Banque postale, Société Générale, LCL, BNP ça devrait suffire »).
// Plusieurs formules = banque régionale (une par caisse) : on affiche alors la fourchette.
//
// Sources (à revérifier tous les 6 mois environ) :
//  FR : comparatif MoneyVox « Achat par carte bancaire à l'étranger », tableau mis à jour le 16/12/2026, relevé des plaquettes
//       tarifaires de 130 banques : https://www.moneyvox.fr/tarif-bancaire/comparatif/achat-carte-bancaire-etranger.php
//  GB : comparatif APH, sites officiels des banques relevés les 19 et 26/10/2026 (comptes courants standard) :
//       https://www.aph.com/community/holidays/using-your-debit-card-abroad-foreign-transaction-fees-for-16-uk-banks-compared/
//  IT : fiches officielles (fogli informativi) : Intesa Sanpaolo 2 % (cartes de débit, intesasanpaolo.com, trasparenza),
//       UniCredit My One 1,75 % (trasparenza.unicredit.it, GP101), Postepay Evolution 1,10 % (poste.it) ; N26 et Trade Republic
//       sans frais sur les paiements (pages officielles, résumées par Tom's Hardware, 12/2026).

const F = (fixe, pct, min = 0, max = 0) => [fixe, pct, min, max];

export const FRAIS_CARTES = {
  FR: {
    devise: 'EUR', source: 'MoneyVox', maj: '2026-12-16',
    url: 'https://www.moneyvox.fr/tarif-bancaire/comparatif/achat-carte-bancaire-etranger.php',
    banques: [
      { nom: 'BoursoBank, Fortuneo, Hello bank, N26', f: [F(0, 0)] },
      { nom: 'BforBank', f: [F(0, 1.95)] },
      { nom: 'Monabanq', f: [F(0, 2.00)] },
      { nom: 'La Banque Postale', gros: 1, f: [F(0, 2.30, 0, 6)] },
      { nom: 'Crédit Mutuel', f: [F(2.10, 0), F(0.32, 2.10, 0, 7.60), F(0.35, 2.40), F(0.33, 2.50, 0, 10)] },
      { nom: 'Crédit Agricole', f: [F(0, 0), F(0, 2.03), F(0, 2.20), F(0.20, 2.00, 1.30), F(0.20, 2.10), F(0.25, 2.10), F(0, 2.40),
        F(0.20, 2.30), F(0, 2.50), F(0.21, 2.30), F(0.26, 2.30, 1.20), F(0.25, 2.40), F(0.26, 2.45), F(0.35, 2.40), F(0.38, 2.42),
        F(0.50, 2.30), F(0.28, 2.60), F(0, 2.90), F(0.40, 2.65), F(0.43, 2.65), F(0.42, 2.70), F(0.53, 2.60), F(0.40, 2.80, 0, 50),
        F(0, 3.20, 0.50), F(1, 2.23), F(0.50, 2.80), F(0.75, 2.60, 1.25), F(1.05, 2.35), F(0.80, 2.90), F(0.95, 2.80), F(1, 2.90),
        F(1, 2.90, 0, 15), F(1, 3.50)] },
      { nom: 'Banque Populaire', f: [F(0, 2.70), F(0, 2.75), F(0, 2.90), F(0, 2.92), F(0, 2.95), F(0.40, 2.75), F(0.30, 2.90),
        F(0.50, 2.70), F(0.50, 2.90), F(0.75, 2.90)] },
      { nom: 'Caisse d’Épargne', f: [F(0.30, 2.80, 0, 6.90), F(0.43, 2.80), F(0.50, 2.80, 0, 9), F(0.50, 2.90, 0, 6.88), F(0.50, 2.90, 0, 7.35),
        F(0.60, 2.90), F(0.72, 2.90), F(0.70, 2.95), F(0.70, 3.00), F(0.80, 2.90), F(1, 2.80), F(1, 2.90), F(1, 2.90, 0, 7.75),
        F(2.20, 2.90, 0, 15)] },
      { nom: 'CIC', f: [F(0.33, 2.90, 0, 10)] },
      { nom: 'Société Générale', gros: 1, f: [F(1, 2.70)] },
      { nom: 'BNP Paribas', gros: 1, f: [F(0.90, 2.90)] },
      { nom: 'LCL', gros: 1, f: [F(1.26, 3.05, 0.80)] },
    ],
  },
  IT: {
    devise: 'EUR', source: 'fogli informativi', maj: '2026-12-11',
    banques: [
      { nom: 'N26, Trade Republic', f: [F(0, 0)] },
      { nom: 'Postepay Evolution', gros: 1, f: [F(0, 1.10)] },
      { nom: 'UniCredit', gros: 1, f: [F(0, 1.75)] },
      { nom: 'Intesa Sanpaolo', gros: 1, f: [F(0, 2.00)] },
    ],
  },
  GB: {
    devise: 'GBP', source: 'APH', maj: '2026-10-26',
    url: 'https://www.aph.com/community/holidays/using-your-debit-card-abroad-foreign-transaction-fees-for-16-uk-banks-compared/',
    banques: [
      { nom: 'Chase, Monzo, Starling, First Direct', f: [F(0, 0)] },
      { nom: 'HSBC', gros: 1, f: [F(0, 2.75)] },
      { nom: 'NatWest', gros: 1, f: [F(0, 2.75)] },
      { nom: 'Santander', gros: 1, f: [F(0, 2.95)] },
      { nom: 'Barclays', gros: 1, f: [F(0, 2.99)] },
      { nom: 'Nationwide', f: [F(0, 2.99)] },
      { nom: 'Lloyds', gros: 1, f: [F(0.50, 2.99)] },
      { nom: 'Halifax', f: [F(0.50, 2.99)] },
      { nom: 'TSB', f: [F(1, 2.99)] },
    ],
  },
};

// Frais d'une formule sur un montant (dans la devise du pays)
export function fraisDe([fixe, pct, min, max], base) {
  let x = fixe + base * pct / 100;
  if (min && x < min) x = min;
  if (max && x > max) x = max;
  return x;
}
