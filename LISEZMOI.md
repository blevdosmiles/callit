# CallIt! · appli web

Appli web (PWA) pour collectionneurs de cartes Pokémon, pensée pour l'Europe.
Aucune installation : ce sont des fichiers statiques, hébergés sur Cloudflare (Worker + R2, voir `wrangler.jsonc`).

## Ce qu'il y a dedans
- `index.html`, `styles.css`, les `*.js` et `*.css` de la racine : l'appli (voir « Plan du code »).
- `sw.js`, `manifest.webmanifest`, `icons/` : installation sur le téléphone et mode hors connexion.
- `adresses.js` : adresses des écrans. On voit et on partage l'anglais (`#/binders`), le code garde ses noms français (`#/classeurs`) et lit
  l'adresse par `ADR.hash`, jamais par `location.hash`. Les anciennes adresses marchent toujours. Nouvel écran : ajouter son mot dans ce
  fichier. Contrôle : `node outils/test_adresses.mjs`.
- `demarrage.js` : premier script de la page, juste après ; lance tout de suite le téléchargement des cartes, met le thème et remet
  l'accueil de la dernière visite le temps que les cartes soient prêtes (voir « Ouverture rapide »).
- `polices/` : la police de l'appli, Fraunces (Geist n'y reste que pour les mails déjà envoyés ; licence SIL OFL), servies par le site lui-même (`outils/polices.py`).
- `data/cards.json` : environ 50 000 cartes (TCGdex + guide de prix public Cardmarket). Ses prix datent du jour où la base a été faite.
- `data/prix.json`, `data/prix_plus.json` : les prix du jour, lus par l'appli par-dessus ceux de la base (voir « Relevé quotidien des prix »).
- `historique/` : la cote de chaque carte, jour après jour (voir « Cote CallIt! »).
- `data/rates.json` : taux de change, mis à jour chaque jour ouvré par `.github/workflows/taux.yml` (taux BCE).
- `outils/` : scripts pour régénérer les données et les icônes, et essais (`test_*`, `essai_*`).
- `cloudflare/` : le serveur du site ; `supabase/`, `outils/supabase/` : les comptes et la base ; `mobile/` : les applis Android et
  iPhone ; `extension/` : l'extension Chrome ; `.github/workflows/` : les tâches automatiques.

## Plan du code
Un fichier par écran ou par outil, chargé par `index.html` (ou au besoin, à l'ouverture de l'écran). Une feuille de style porte le nom de son script.

| Rôle | Fichiers |
|---|---|
| Départ de l'appli, et quel écran montrer | `app.js` |
| Le socle : réglages gardés, jeux, cartes, prix, noms, raretés, images | `app/reglages.js`, `app/jeux.js`, `app/base.js`, `app/prix.js`, `app/noms.js`, `app/raretes.js`, `app/images.js` |
| Outils de tous les écrans : morceaux d'écran, fenêtres, boutons, passage d'un écran à l'autre | `app/morceaux.js`, `app/fenetres.js`, `app/actions.js`, `app/transitions.js` |
| Compte, réglages, pages de texte | `app/compte.js`, `app/synchro.js` (ce qui suit le compte d'un appareil à l'autre), `app/ecran-reglages.js`, `app/pages-texte.js`, `app/statistiques.js`, `app/testeur.js`, `app/retours.js` |
| Traductions | `i18n.js` |
| Ouverture, mises à jour, mesures de visite | `demarrage.js`, `attente-max.js`, `logo-anime.js`, `maj.js`, `sw.js`, `stats.js`, `partage-fichiers.js` (envoyer une image ou un fichier depuis l’appli du téléphone) |
| Éléments communs : onglets qui glissent, menus de choix, barre du haut, crédits, « Nous écrire » | `onglets.js`, `gestes-pictos.js` (les pictos jouent quand on les touche), `choix.js`, `barre-haut.js`, `credits.js`, `nous-ecrire.js` |
| Première visite | `app/bienvenue.js`, `depart.js`, `arrivee.js`, `gouts.js` |
| Accueil | `app/accueil.js`, `app/vitrine.js`, `accueil-portes.js`, `accueil-scan.js`, `scan-cadres.js`, `accueil-top5.js`, `alerte-prix.js` |
| Recherche, sets, sorties | `app/recherche.js`, `app/ecran-recherche.js`, `app/tuiles-set.js` (une collection dans « Par collection »), `app/illustrateurs.js`, `app/indices.js`, `cartes-set.js`, `courbes-sets.js`, `indices-courbes.js`, `tendances.js`, `scelles-tendance.js`, `compteur.js`, `sorties.js` |
| Fiche d’une carte | `app/fiche.js`, `app/courbes.js`, `app/offres.js`, `fiche-3d.js`, `fiche-reflets.js` (quoi faire briller), `carte-foil.js` (le foil, en WebGL), `loupe-carte.js`, `carte-suivante.js`, `scelle-suivant.js`, `ensembles.js`, `cherche.js` |
| Reconnaître une carte ou une boîte | `app/scan-lecture.js`, `app/scan-trouver.js`, `app/scan-numero.js`, `app/scan-photo.js`, `app/authenticite.js`, `signature.js`, `signature-ouvrier.js`, `empreinte.js`, `tampon.js`, `sigle-pv.js`, `dos.js`, `scelles-traits.js` |
| Écrans de scan : carte, album, page de classeur, scellé | `scanner-carte.js`, `aide-photo.js`, `photo-guidee.js`, `scan-continu.js`, `page-classeur.js`, `page-grille.js`, `scelles-scan.js` |
| Centrage | `app/centrage.js`, `app/centrage-notes.js`, `redresse.js`, `contour-ref.js`, `redresse-anim.js`, `centrage-or.js`, `centrage-verifier.js`, `centrage-courbe.js` (carte courbée ou imprimée de travers : traits qui suivent le bord, réglette), `centrage-image.js`, `usure.js`, `reponse-express.js` |
| Analyse de l’état | `app/analyse.js`, `app/analyses-gardees.js`, `app/mes-analyses.js`, `app/lien-analyse.js`, `app/photo-nette.js`, `app/partage-analyse.js`, `app/a-grader.js`, `attente-analyse.js`, `traits.js`, `zooms.js`, `gros-plans.js`, `lumiere.js`, `defauts.js`, `partage-scans.js`, `ma-carte.js`, `rangs-badges.js` |
| Ma collection | `app/ma-collection.js`, `app/proches.js` (les cartes, envies et classeurs de ses proches), `app/decks.js`, `app/scelles.js`, `collection-ecran.js`, `collection.js`, `completer.js`, `import-collection.js`, `classeurs.js`, `classeurs-photos.js`, `classeurs-dessin.js`, `classeur-montre.js` (QR code d’un classeur ; `classeur-qr.js` écrit les cartes en chiffres, `qrcode.js` dessine), `salle-3d.js`, `sport.js` |
| Mes envies, acheter, vendre | `app/envies.js`, `liste.js`, `lots-vendeurs.js`, `encheres.js`, `annonce-page.js`, `annonce-photos.js`, `annonce-etat.js`, `ou-acheter.js`, `boutique-3d.js`, `mon-max.js`, `ventes-ebay.js`, `vendre.js`, `revenus.js`, `voyage.js` |
| Lives | `live.js`, `lives.js`, `bulle.js` |
| Social et jeux | `social.js`, `signalements.js`, `decouvrir.js`, `controle-images.js`, `controle-travail.js`, `quiz.js` ; signalements, pour l’équipe : `signalements.js` |
| Page du lien court d’une analyse (`cloudflare/analyse.js`) | `lien-avis.js` |
| Pages publiques (`outils/pages_seo.py`) | `pages.js`, `guides-vitrine.js`, `fiche-relief.js`, `amazon-pays.js`, `centrage-depot.js`, `invitation.js` |

Règles pour que ça reste rangé :
- `app/`, `app.js` et `i18n.js` déclarent des noms que tous les autres lisent : un nom n'y existe qu'une fois. Chaque autre fichier garde les siens pour lui et ne partage qu'un
  objet, `window.CallItXxx`. Chercher le nom partout avant d'en ajouter un : deux fichiers qui prennent le même s'effacent l'un l'autre.
- Une nouvelle fonction va dans le fichier de `app/` qui traite son sujet. Un nouveau fichier de `app/` s'ajoute dans `index.html`, avant `app.js`.
- Ce que le membre range ou choisit suit son compte (`app/synchro.js`, tables `collection_items` et `compte_donnees`). Supprimer une ligne = appeler aussi
  `markDeleted(id, sorte)`, sinon elle revient de l'autre appareil ; une nouvelle clé à faire suivre s'ajoute dans `SY_DOCS`. `node outils/test_synchro.mjs`.
- `collection`, `wish` et `sealedCol` contiennent TOUT, les lignes des proches aussi (champ `pour`). Un écran lit `colVue()`, `enviesVues()`, `scellesVus()` (la personne
  regardée) ; ce qui est public (Social, vitrine, salle 3D) lit `colMoi()`, `enviesDe('')`, `scellesDe('')`. Une ligne ajoutée passe par `aQui({ … })`. `node outils/essai_proches.mjs`.
- À la mise en ligne, `outils/recoller.mjs` remet `app/` et `app.js` dans un seul fichier : le site n'a rien de plus à charger.
- Avant de supprimer une fonction, chercher aussi son nom entre guillemets : `colExtra('nom')` appelle `CallItCollection.nom`,
  `revExtra('nom')` appelle `CallItRevenus.nom`. Un `window.CallItXxx` peut aussi servir seulement à dire « cet écran existe ».
- `pages.js`, `pages.css` et les autres fichiers des pages publiques : leur empreinte est écrite dans chaque page. Les changer refait
  des milliers de pages.
- L'appli téléphone n'a que `index.html`, ses scripts, ses feuilles de style et `data/`, `historique/`, `i18n/`, `icons/`, `polices/`,
  `vendor/`. Le reste (une image de `img/`, une page, un script chargé au besoin) se demande par `surSite('…')` : sinon il manque
  seulement là-bas, et rien ne le montre sur le site.
  Android déplie les `.gz` en fabriquant l'appli (`OCR_GZ`, app/scan-lecture.js) : essayer avec le contenu du vrai fichier `.aab`, pas seulement avec `mobile/www`.
- Un fichier qui a son écran l'inscrit par `ecran(f)` (`app.js`, « Rendu ») ; `f` rend `true` quand l'écran affiché est le sien. Ne jamais
  remplacer `render()`, ni aucune fonction d'un autre fichier.
- Un seul outil par usage, le même partout : trouver, redresser et cadrer une carte, régler le centrage, scanner. Un écran l'appelle avec
  ses réglages et n'en fait jamais une copie : une correction vaut alors partout à la fois (31/12/2026).
- Un texte affiché s'écrit en français dans le code, sa traduction va dans `i18n/textes-*.tsv`, puis `python3 outils/i18n_build.py`.
- Un commentaire dit la raison et la date, sans nom de personne ni d'une autre appli.
- Photo d'une carte : un seul outil la trouve, la remet droite et la met à plat, `CallItRedresse.carteDe` ou `aPlat` (`redresse.js`), dans tous les
  écrans. Le choix du contour s'améliore dans `frameFrom`, jamais dans un écran. `node outils/test_un_seul_redresseur.mjs` le contrôle ; seule l'image
  de la caméra en direct fait exception.

## Ouverture rapide
L'appli s'ouvre depuis la copie gardée sur l'appareil, sans attendre le réseau :
- `sw.js` garde une copie complète du code (tout ce que charge `index.html`, la liste est lue dans ce fichier : rien à
  ajouter à la main). À chaque mise en ligne, `.github/workflows/version.yml` écrit le numéro de version dans `sw.js` et
  `demarrage.js` : le navigateur installe la nouvelle copie en arrière-plan, puis le bandeau « Nouvelle version de
  CallIt! disponible » propose de recharger (`maj.js`). Sans clic, la nouvelle version sert à l'ouverture suivante.
- Cartes, prix du jour et taux (`data/cards.json`, `data/prix.json`, `data/rates.json`, `data/jeux/*.json`) : la copie
  gardée sert tout de suite, la dernière version est relue en arrière-plan (sans rien télécharger si rien n'a changé).
  Si les prix ou les taux ont changé, l'appli les applique sans recharger. Les autres données passent par le réseau d'abord.
- Le texte de recherche des cartes (`hay`) est préparé après le premier affichage, par petits morceaux (`ensureHay()`
  dans `app/recherche.js` le finit si une recherche arrive avant).
- L'accueil affiché est gardé sur l'appareil (`callit.v1.apercu`) ; à l'ouverture suivante, `demarrage.js` le remet
  aussitôt, puis l'appli le remplace par le vrai dès que les cartes sont prêtes.
- Un écran ouvert par un lien s'affiche en une fois : il attend les autres fichiers de l'appli (0,5 s au plus) et ses petits
  fichiers de données (`BESOINS` dans `app.js`, 0,7 s au plus), lus en même temps que les cartes. Sans cela il se montrait
  à moitié, puis tout descendait. L'accueil et la fiche d'une carte n'attendent pas.
- Mesures et essais : voir la PR « Ouverture rapide » (téléphone simulé, 4G et 4G lente).

## Bases de cartes au format de l'appli (`data/appli/`)
L'appli télécharge les cartes au « format de l'appli » : le même contenu que `data/cards.json` et `data/jeux/*.json`,
rangé en colonnes (chaque nom une seule fois, prix en centimes), plus léger à télécharger : Magic 2,2 Mo au lieu de
5,4 Mo, Pokémon 0,9 Mo au lieu de 1,2 Mo, Yu-Gi-Oh! 0,9 Mo au lieu de 1,1 Mo.
Les adresses des images de Magic sont dans deux fichiers à part, lus juste après le premier affichage (les cartes
montrent leur nom d'ici là) : `mtg-images-<empreinte>-tete.json` (0,2 Mo : les 8 192 cartes les plus chères et les
hausses et baisses du Marché, donc toutes celles de l'accueil) puis `-reste.json` (1,8 Mo, toutes les autres).
- Ces fichiers ne sont pas dans le dépôt : `.github/workflows/cloudflare.yml` les fait à chaque mise en ligne
  (`python3 outils/donnees_appli.py`) et vérifie avant que l'appli refait exactement les cartes d'origine
  (`node outils/test_donnees_appli.js`, aussi lancé par `tests.yml`). On continue donc à modifier seulement les
  fichiers d'origine.
- Sans eux (essai sur son ordinateur), l'appli lit les fichiers d'origine.
  Pour les essayer en local : `python3 outils/donnees_appli.py` (à refaire après chaque changement de la base).
- Applis des stores : format de l'appli à partir de la version de `mobile/natif/natif.js` qui annonce `donnees: 2` ;
  les applis déjà installées continuent de lire les fichiers d'origine.

## Courbes des sets et évolution des prix (`data/courbes/`, `data/evol/`)
Faites à chaque mise en ligne par `python3 outils/courbes_sets.py` à partir de `historique/` et des prix du jour (pas
gardées dans le dépôt). En local, le lancer une fois pour les voir.
- `data/courbes/<jeu>.json` : les petites courbes de la recherche « Par collection » (`courbes-sets.js`). Sans lui, la
  liste s'affiche sans courbe.
- `data/evol/<jeu>.json` : le « % sur 30 jours » de chaque carte et de chaque set, et les plus fortes hausses et baisses.
  C'est la seule source de ce chiffre dans toute l'appli (`evolDe`, `evolSur` dans `app/base.js`) : la cote du jour contre
  notre premier relevé des 30 derniers jours, sans les pics, comme la courbe « 1 mois » de la fiche.
  `node outils/test_evolutions.js` vérifie que les deux disent la même chose pour toutes les cartes. Sans ce fichier,
  l'appli n'écrit aucun pourcentage. À la mise en ligne, le même contrôle passe avec `--ecarter` : ce qui ne suit pas sa
  courbe est retiré seul (la carte, sinon le set, sinon le jeu), noté dans `ecartees` et dit en avertissement dans le
  journal ; les autres cartes et les autres jeux gardent leurs chiffres.
  Ne jamais comparer à la moyenne 30 jours de Cardmarket : ce n'est pas le prix d'il y a un mois, elle annonçait
  « +212 % » pour une carte qui n'avait pas bougé.

## Changer de jeu sans recharger
Toucher un autre jeu garde l'écran affiché (petit cercle sur le jeu choisi) pendant que ses cartes arrivent, puis seule
la page est refaite (`switchGame`, `fetchGame`, `setGame` dans `app/base.js`). Les deux derniers jeux ouverts restent en
mémoire : y revenir est immédiat. Un fichier qui garde des données propres à un jeu les remet à zéro sur l'événement
`callit:jeu` (voir `collection.js`, `live.js`, `redresse.js`, `bulle.js`, `sport.js`).

## D'une carte à la suivante (`carte-suivante.js`)
Toucher une carte retient la liste d'où elle vient, dans son ordre. Sur la fiche, un geste vif vers la gauche ou la droite (flèches du
clavier sur ordinateur) ouvre la suivante ou la précédente ; un geste lent tourne la carte 3D. Un écran qui ne montre qu'une partie de
sa liste donne la liste entière dans `window.CallItListe = { page, cles }` ; les autres n'ont rien à faire. Sans liste : l'ordre du set.

Au geste, les cartes partent d'abord (`part`, fiche-3d.js), la page se redessine deux images plus tard : ce travail n'arrête plus le mouvement.

La carte d'avant et celle d'après dépassent sur les bords de la scène (`entourer`, fiche-3d.js) ; les toucher les ouvre. Du titre aux onglets, tout garde la même hauteur d'une carte à l'autre : le texte s'adapte à sa place (`.fc-titre`, `.fc-autre`, `.fc-id`, `.fc-sous`), il ne la change pas. Les prix roulent comme un compteur (`compter`), les lignes de texte tournent sur place (`tourner`, carte-suivante.js).

## La barre du haut sur ordinateur (`barre-haut.js`, `barre-haut.css`)
Le champ « Chercher » remplace l'onglet Recherche. Sur la Recherche, le vrai champ de la page (`.srch-form`) se pose dessus : il n'y en a
jamais deux. Ailleurs, une vraie carte Pokémon à petit prix en sort 2,5 s après l'arrivée puis toutes les 20 s, de trois façons à tour de rôle
(`SORTIES`) ; jamais pendant qu'on écrit, ni sous 1 000 px, ni si l'appareil demande moins d'animations. Le téléphone n'est pas concerné.

## Identité visuelle (`outils/identite/`)
`IDENTITE.md` : valeurs, morceaux et mouvements à reprendre, et ce qui a déjà été refusé. `essai.mjs` montre une idée sur la vraie appli, avant / après,
et la contrôle ; `controle.mjs` relit le style ajouté (aussi sur chaque PR).

## Couleurs : la règle 60-30-10
Sur chaque écran, à peu près (les images des cartes ne comptent pas) :
- **60 % de fond calme** : « Mousse, cannelle » en mode clair (vert mousse et cannelle à peine teintés, `--ciel` dans `styles.css`, posé une fois derrière toutes
  les pages : ne pas donner de fond plein à une page), noir et petite nébuleuse verte très légère en mode sombre (`nuit-telephone.webp`, `nuit-ordinateur.webp`, même `--ciel`).
- **30 % de blocs et de texte** : blocs crème (`--surface`), champs crème un peu plus clairs (`--field`), aucun blanc pur, panneaux, barres, texte foncé, onglets et filtres choisis en vert pâle (`--choix`, `--choix-t`, `--choix-b`).
- **10 % au plus de vert CallIt!** (`--gain`), réservé aux accents : la cote et les gains, le bouton principal
  de l'écran, les liens « tout voir », les petits titres (`.eyebrow`), l'onglet actif, les logos des réseaux.

En pratique :
- Un seul bouton vert plein par écran ou par bloc (`.btn.primary`). Les autres boutons restent à contour.
- Les confirmations « Supprimer », « Retirer », « Tout effacer » restent en noir (`.btn.primary.ink`), jamais en vert.
- Le rouge ne sert qu'aux pertes et au point « Live ». Pas d'autre couleur vive dans l'interface.
- Boutons de taille normale, jamais étirés sur toute la largeur ; angles arrondis partout.

Pour vérifier un écran : faire une capture, puis `python3 outils/mesure_couleurs.py capture.png`.
Le vert doit rester sous 10 % ; entre 1 et 5 %, il se voit sans prendre toute la place.

## Relevé quotidien des prix
`.github/workflows/prix.yml` passe trois fois par jour (6 h 20, 10 h 20 et 16 h 20 UTC). Il télécharge le guide de prix
public de Cardmarket et lance `outils/releve_prix.py`, qui :
- vérifie le guide (complet, daté, cohérent avec la veille) et n'écrit rien s'il a un doute ;
- écrit `data/prix.json` (cartes de la base) et `data/prix_plus.json` (cartes hors base, produits scellés) ;
- ajoute la cote du jour dans `historique/NN.json` (NN = numéro Cardmarket modulo 100), et celle des cartes hors base dans
  `historique/plus/NN.json`.

L'archive complète du jour (tous les produits, toutes les mesures) est rangée hors du site, dans les « releases »
du dépôt : `prix-AAAA-MM`, un fichier `releve-AAAA-MM-JJ.json.gz` par jour. Elle permet de refaire l'historique.

Un passage sans nouveauté ne change rien. Si un passage échoue, un ticket « Relevé des prix en échec » s'ouvre
dans le dépôt et se ferme tout seul au relevé réussi suivant. Le ticket s'ouvre aussi quand Cardmarket ne publie plus
de guide depuis 2 jours, ou quand ses moyennes de vente n'ont pas bougé depuis 2 jours : un guide neuf peut ne
renouveler que les offres (celui du 26/11/2026 avait les moyennes de vente de la veille). `data/prix.json` note dans
`ventes` le jour du dernier guide où elles ont bougé. Pour un essai sans rien enregistrer :
onglet Actions → « Relevé quotidien des prix » → Run workflow → cocher « Essai ».

## Cote CallIt!
Pour Pokémon, l'appli n'affiche pas la « tendance » de Cardmarket telle quelle. Elle calcule une cote à partir des
mesures du guide : la plus basse des moyennes de vente sur 7 et 30 jours, jamais sous l'offre la moins chère.
Sans vente récente, elle prend la tendance (sauf 0,02 €, que Cardmarket affiche quand il n'en calcule pas), sinon
l'offre la moins chère. Chaque cote a une confiance (faible, moyenne, bonne) et une fourchette ; elle s'affiche arrondie.

La règle est écrite deux fois, à l'identique : `cote_mesures()` dans `outils/releve_prix.py` (historique) et
`coteDe()` dans `app/prix.js`, entre les marques `<cote>` et `</cote>` (prix affichés). Après toute retouche :

    python3 outils/test_cote.py                                   les deux donnent-ils les mêmes cotes ?
    python3 outils/test_cote.py --mesure AVANT.json.gz APRES.json.gz   erreur et fourchette, entre deux archives

La première vérification tourne toute seule sur chaque pull request qui touche à la règle (`.github/workflows/tests.yml`).
Les seuils ont été réglés le 25/11/2026 sur deux jours d'archives : à remesurer quand il y en aura un mois.
Quand la règle change, augmenter `REGLE` dans `outils/releve_prix.py` : au passage suivant, l'historique est refait
tout seul à partir des archives (ou à la demande : Run workflow → cocher « Refaire »).

Reverse : `quoteHolo(c)` donne sa cote, `enReverse(c)` (`app/prix.js`) dit si la carte propose « Normale / Reverse ». Au Scanner et dans l'Analyse, le choix est dans
`CTR.rev` et se lit par `ctrRev(c)` ; il suit la carte dans l'estimation, « À grader ? », l'image partagée, le lien, la collection et les recherches eBay (`psaR` : prix PSA des reverse).

## Liens avec Cardmarket
Chaque carte de la base pointe vers un produit Cardmarket (`cm`) : c'est de lui que viennent ses prix. Ces liens
viennent de TCGdex, qui se trompe parfois : deux cartes sur le même produit, ou une carte sur le produit d'une autre
version (carte géante, version brillante, carte du même nom dans la série).

`outils/liens_cardmarket.py` les vérifie avec la liste publique des produits de Cardmarket (nom, attaques, ordre et
jour d'ajout des produits) et corrige `data/cards.json`. Il ne touche qu'aux cartes dont le lien change, et retire un
lien plutôt que de laisser un prix faux. Les fichiers dont il a besoin sont rangés dans les « releases » du dépôt :
`catalogue` (refaite chaque lundi par `.github/workflows/sources.yml`) et `prix-AAAA-MM` (archive du jour).

    python3 outils/liens_cardmarket.py tcgdex-extrait.json.gz catalogue-cardmarket.json.gz \
        --prix releve-AAAA-MM-JJ.json.gz --rapport rapport.json            bilan seulement, rien n'est écrit
    ... --ecrire                                                           enregistre data/cards.json

Le rapport donne chaque lien changé avec sa raison, les cartes restées sans lien, et les liens « à vérifier » (deux
produits du même nom à des prix très différents). Quand rien ne départage deux cartes, l'outil ne tranche pas : elles
restent sans lien, donc sans prix. Ces cas se règlent à la main dans `outils/liens_manuels.json`.
Après une écriture, relancer dans l'onglet Actions « Cartes Cardmarket absentes de la base », puis « Relevé quotidien
des prix » en cochant « Refaire » : les prix du jour et l'historique suivent les nouveaux liens.

Corrigé le 25/11/2026 : 737 produits servaient à plusieurs cartes occidentales (1 511 cartes), plus aucun depuis ;
1 846 liens changés (1 063 remplacés, 779 ajoutés, 4 retirés). Mesure du même jour : sur 2 367 liens justes abîmés
exprès (doublés, effacés ou échangés entre cartes du même nom), l'outil en a retrouvé 2 334, en a laissé 31 sans
réponse et s'est trompé sur 2. Relancé sur la base corrigée, il ne change plus rien.
Les cartes asiatiques ne sont pas traitées (leurs produits portent d'autres noms) : 2 produits y servent encore à
deux cartes, et l'appli y affiche « Prix à confirmer ».
Le 26/11/2026, 18 liens de plus ajoutés à la main : des cartes que Cardmarket nomme autrement (« Unit Energy [GRW] »,
« Fairy Charm [F] », « Rainbow Energy Delta », « Nidoran &female; ») et les n° 38 et 39 de la Collection McDonald's 2018.
Chacune est à sa place entre les produits des cartes voisines. Il reste 27 cartes occidentales sans lien.

## Illustrateurs et cartes mal renseignées
TCGdex écrit parfois le même illustrateur de plusieurs façons (« takuyoa » et « Takuyoa »), avec une faute
(« Rya Ueda »), ou met autre chose qu'un nom (« N/A »). Chaque écriture donnait sa propre fiche d'artiste dans
l'appli, et sa propre page pour les moteurs de recherche. Quelques cartes portent aussi le nom ou l'illustrateur
d'une autre.

    python3 outils/corriger_base.py            bilan seulement, rien n'est écrit
    python3 outils/corriger_base.py --ecrire   enregistre data/cards.json

L'outil réunit tout seul les écritures qui ne diffèrent que par les majuscules, les espaces ou les signes, sous
celle que portent le plus de cartes. Les fautes, les valeurs qui ne sont pas des noms et les cartes à corriger sont
dans `outils/corrections.json`, chacune avec sa preuve : n'y ajouter que ce qui a été vérifié sur une source
publique (une autre impression de la même carte dans la base, Bulbapedia, Poképédia, Serebii). Une correction de
carte ne s'applique que si la carte porte encore la valeur fausse notée ; sinon l'outil la signale « à revoir ».
Les cas non tranchés y sont notés aussi (« non_tranches »).

Corrigé le 26/11/2026 : 33 cartes, 426 noms ramenés à 410. La carte n° 38 de la Collection McDonald's 2018
s'appelait « Passerouge » comme la n° 39 : c'est Ponchiot.
Il reste 3 164 cartes sans illustrateur (2 444 asiatiques, surtout des séries de 1999 à 2006 ; 720 occidentales,
dont les énergies, qui n'en ont pas, et 133 promos Épée et Bouclier) : TCGdex ne le donne pas.

## Mettre à jour la base de cartes
    python3 outils/preparer_donnees.py chemin/vers/donnees/cards.json data/cards.json
Il applique les corrections ci-dessus. Puis vérifier les liens : une base refaite reprend les liens de TCGdex.

## Mettre en ligne
Chaque fusion dans `main` met le site à jour toute seule, en une dizaine de minutes :
1. `.github/workflows/cloudflare.yml` envoie les pages et les images dans R2, fait les bases au format de l'appli, rend le code difficile
   à relire (`outils/rendre_illisible.sh`), le regroupe (`outils/regrouper.mjs`) et met en ligne le Worker (`wrangler.jsonc`) ;
2. si l'appli a changé, `version.yml` passe d'abord : il écrit le nouveau numéro de version, puis lance la mise en ligne. Les deux listes
   de chemins doivent rester pareilles (`outils/test_mise_en_ligne.mjs`).

Pour essayer une PR avant de la fusionner : lui mettre l'étiquette « copie-de-test » (`cloudflare-test.yml` répond avec l'adresse).

Code « tous droits réservés » : pas de licence libre dans ce dépôt.

## Essayer sur son ordinateur
    python3 -m http.server 8000   puis ouvrir http://localhost:8000
(avec `python3 outils/donnees_appli.py` avant, pour essayer les bases au format de l'appli)

CallIt! n'est pas affilié à Nintendo, The Pokémon Company ni Cardmarket.

## Référencement (Google, Bing…)
L'appli est une page unique : ses adresses `#/…` ne sont pas lues par les moteurs de recherche.
`outils/pages_seo.py` fabrique donc, à partir de `data/cards.json`, des pages HTML légères en 5 langues
(`fr/`, `en/`, `de/`, `es/`, `it/`) : une par carte (nom officiel dans la langue), par set, par Pokémon et par illustrateur,
avec titres, descriptions, liens entre langues (hreflang) et `sitemap.xml`. Elles renvoient vers l'appli pour la cote du jour.
Deux écritures d'un illustrateur qui donnent la même adresse sont réunies sur une seule page.
Le workflow `.github/workflows/pages_seo.yml` les refait chaque lundi ; seules les pages modifiées changent.
Les prix n'y sont pas, pour que le dépôt ne grossisse pas chaque jour. Elles sont rangées dans R2 (`outils/r2_sync.py`).

## Revenus : préférés, soin des cartes, assurance (`revenus.js`)
- **Tes préférés** (`#/preferes`, bloc « Pour toi » sur l'accueil) : Pokémon, couleurs et commandants (Magic),
  archétypes (Yu-Gi-Oh!), personnages (One Piece). Leurs cartes, puis leurs enchères eBay qui finissent bientôt
  (lien partenaire). Gardés sur l'appareil (`callit.v1.favs`), jamais vendus.
- **Prendre soin de tes cartes** (`#/soin`, bouton dans Ma collection) : Protéger, Classer, Embellir, calculés
  sur la collection (nombre de cartes, cartes à plus de 20 € et 100 €, gradées, scellés). Liens Amazon
  seulement (identifiants partenaires par pays dans `SHOP_TAG`, « lien partenaire » affiché) ; plus d'Etsy depuis le 14/12/2026.
- **Jauge d'assurance** (Ma collection, dès 1 500 € de collection ; en pause : `INS_ON` dans `revenus.js`) : plafond « objets de valeur » saisi → % couvert.
- Règles : tout montrer, partenaire ou non ; l'ordre ne dépend jamais de la commission ; chaque lien partenaire est signalé.
- Liens eBay de l'appli : `ebayLink()` dans `app/reglages.js` (lien partenaire si possible), étiquette `linkTag()`.

## Données personnelles
- Le texte est dans `outils/confidentialite/<langue>.md` : la ligne n dit la même chose dans les cinq langues. `python3 outils/confidentialite.py`
  en fait les pages publiques (`confidentialite.html`, `confidentialite-en.html`…), et l'appli affiche la même page (`#/confidentialite`).
- Un nouvel envoi, un nouveau service ou une nouvelle durée : corriger ce texte dans la même PR, et le faire valider avant la mise en ligne.
- Ce qu'il promet d'effacer au bout d'un temps l'est chaque nuit : `outils/supabase/menage.sql` pour la base, `cloudflare/menage.js` pour les
  listes de cadeaux. Le jour de la sortie publique de l'appli, écrire sa date dans `cloudflare/menage.js` : les adresses des testeurs
  s'effacent 30 jours après.

## Salles : le côté social (bêta, 28/11/2026)

- Écrans : `social.js` + `social.css` (#/salles, #/salles/p/<id>, #/salles/u/<id>, #/salles/moderation) ; publier sa salle et la visiter : `salle-3d.js` (#/salle?publier=1, #/salle/v/<id>).
- Base : `outils/supabase/salles.sql` (tables `sl_*`, fonctions `sl_fil`, `sl_bon_oeil`, `sl_moderation`, `sl_moderer`, stockage `social`). À coller dans Supabase → SQL Editor → Run.
- Règles : rien de public par défaut, 15 ans et plus, masqué au 3e signalement, pas d'e-mail/téléphone/lien dans les textes, photos redessinées (sans GPS), aucun prix dans une salle publiée. Modérateurs = comptes de `stats_admins`.
- Visite 3D : la salle (salle3d/) doit répondre à `callit-salle-etat` et accepter `callit-salle-visite` (sans rien écrire dans le localStorage) et dire `{ visite: true }` dans `callit-salle-pret`. Sans ça, la visite montre la vignette.
- Photos : stockage Supabase (1 Go gratuit). Si le trafic grossit, passer les images sur Cloudflare R2.
