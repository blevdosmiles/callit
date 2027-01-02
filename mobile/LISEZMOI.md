# CallIt! · applis iPhone et Android

Les applis des stores **réutilisent l'appli web** du dossier parent (Capacitor) :
une seule base de code pour le site, l'iPhone et Android. Rien n'est réécrit.

## Comment ça marche
- `scripts/copier-web.mjs` copie dans `www/` tout ce qu'appelle `index.html`, plus `data/`, `historique/`, `vendor/`…, et ajoute
  `natif/natif.js` puis `natif/chargeur.js`. À chaque ouverture, ce dernier prend le code à jour sur callitcards.com ; sans réseau, il
  prend la copie livrée dans l'appli.
- `natif/natif.js` (chargé seulement dans les applis, jamais sur le site) ajoute ce qui est propre au téléphone :
  - **données à jour** : cartes, prix, taux et historique sont lus sur le site (mis à jour chaque jour),
    avec la copie livrée dans l'appli en secours hors connexion ;
  - **liens externes** (eBay, Cardmarket) ouverts dans le navigateur intégré, CallIt! reste ouverte ;
  - **partage** natif (`navigator.share`) ;
  - **barre d'état** aux couleurs du thème clair ou sombre ;
  - **notifications push** (Android ; pas encore sur iPhone, `PUSH_PRET`) ;
  - **liens `callit://`** (retour de connexion par e-mail).
- **Appareil photo** : le scan d'une carte utilise déjà la photo de l'appli web ; les autorisations
  (Android `CAMERA`, iPhone `NSCameraUsageDescription`) sont déclarées.
- **Galerie** (Android) : « Choisir une photo » ouvre le sélecteur de photos du téléphone (`GalerieChrome.java`), pas l'explorateur de fichiers.
- `android/` et `ios/` : projets natifs générés par Capacitor (identifiant `com.callitcards.app`).

## Construire
À la demande, pour une nouvelle version :
- Android : `.github/workflows/mobile.yml` (GitHub → Actions → « Appli Android » → « Run workflow »), puis le fichier à télécharger
  dans « Artifacts ».
- iPhone : Codemagic (`codemagic.yaml`), captures et envoi à TestFlight.

Sur un ordinateur (Android Studio / Xcode installés) :

    cd mobile
    npm install
    npm run android     # ou : npm run ios (Mac seulement)

Icônes : `node outils/images-natives.js && npm run icones`.
Écran d'ouverture (« CallIt! » sur fond clair ou sombre, même taille que `.loading.ouvre` dans styles.css) : `python3 outils/ouverture.py`.

## Ce qui demandera des comptes (au nom de l'éditeur)
| Étape | Compte | Coût |
|---|---|---|
| Installer l'APK de test sur un Android | aucun | 0 € |
| Notifications push Android et iPhone | projet Firebase (compte Google) | 0 € |
| Installer sur un vrai iPhone, TestFlight, App Store | Apple Developer | 99 $/an ≈ 92 € |
| Publier sur Google Play | Google Play Console | 25 $ une fois ≈ 23 € |

## Règles des stores à garder en tête
- Les annonces eBay sont des **achats de biens physiques** : un lien partenaire vers eBay est permis
  (pas d'achat intégré Apple/Google exigé), à condition d'être **signalé** comme lien partenaire.
- Pas de logo Pokémon ni Pokéball dans l'icône, les captures ou la fiche store.
- L'appli doit apporter plus qu'un site emballé (Apple, règle 4.2) : scan, partage, notifications et
  mode hors connexion vont dans ce sens.
- Les données lues en ligne doivent rester compatibles avec les anciennes versions de l'appli
  (une mise à jour sur les stores prend plusieurs jours).

## Notifications sur le téléphone (préparé le 26/11/2026, allumé sur Android le 29/11/2026)
Projet Firebase gratuit « callit-5a1f6 » (compte Google de la Play Console). Étapes faites :
1. Firebase : ajouter l'appli Android `com.callitcards.app`, télécharger `google-services.json` dans `mobile/android/app/`.
2. Firebase → Paramètres du projet → Comptes de service → Générer une clé : coller le JSON dans Supabase
   (Edge Functions → Secrets) sous le nom `FIREBASE_COMPTE_SERVICE`. Jamais dans le dépôt.
3. Supabase → SQL Editor : coller la fin de `outils/supabase/schema.sql` (table `appareils`).
4. Déployer la fonction : `supabase functions deploy notifier` (dossier `supabase/functions/notifier`).
5. `mobile/natif/natif.js` : `PUSH_PRET = true`, nouvelle version de l'appli sur le Play Store.
Ensuite, Réglages → « Alertes sur ce téléphone » → Activer. Le jeton du téléphone est rangé dans le compte,
et le serveur prévient avec la fonction `notifier` (ton court : « J'ai trouvé ton Bulbizarre ! »).
