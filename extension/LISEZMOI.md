# Extension Chrome « CallIt! – Centrage des annonces eBay »

Sur une annonce eBay (ebay.fr, .it, .de, .es, .co.uk, .com…), un bouton « CallIt! · Mesurer le centrage » apparaît en bas à droite.
Il ouvre un panneau CallIt! à droite de la page : la page « Vérifier une annonce eBay » de callitcards.com, avec la cote,
les photos de l'annonce et « Mesurer le centrage » (calage, traits, PSA / BGS / CGC).

- L'extension ne lit pas la page d'eBay : seulement son adresse (le numéro de l'annonce). Les photos viennent de l'API
  officielle d'eBay, par callitcards.com, et ne sont pas gardées.
- Permissions : `sidePanel` (le panneau), `storage` (l'annonce de chaque onglet, effacée à la fermeture de l'onglet).

## Essayer sur son ordinateur
1. Chrome → `chrome://extensions` → activer « Mode développeur ».
2. « Charger l'extension non empaquetée » → choisir ce dossier `extension/`.

## Publier
Chrome Web Store : compte développeur (5 $ une fois), zip de ce dossier, captures, règles de confidentialité
(https://callitcards.com/confidentialite.html). Safari (iPhone, Mac) : même code, emballé avec Xcode (compte Apple).
