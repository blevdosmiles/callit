# L'identité de CallIt!

À lire avant de dessiner ou de changer quoi que ce soit qui se voit : écran, bouton, mouvement, page du site, image partagée.
Quand deux règles se contredisent, la plus récente gagne. Une règle qui change se corrige ici, dans la même PR que le changement.

## Avant de proposer
1. **Partir de l'écran réel, jamais d'une maquette redessinée à côté.** L'idée s'écrit dans un petit fichier CSS ou JS, ou dans le code :
   `node outils/identite/essai.mjs '#/reglages' --css idee.css --js idee.js`
   Il ouvre la vraie appli avant / après, au téléphone et sur ordinateur, en clair et en sombre, et liste ce que l'idée ajoute hors de l'identité
   (`--appli` : tel que dans l'appli du téléphone ; `--clic`, `--stock`, `--apres <commit>` : voir en tête du fichier).
2. **Chercher le morceau qui existe déjà** (tableaux plus bas) et le reprendre tel quel. Un nouveau bouton, un nouveau bloc ou un nouveau mouvement se
   justifie en une phrase.
3. **Zéro « refus »**, et chaque « à voir » corrigé ou justifié. Puis regarder la planche soi-même : un vide, un texte sous un bouton, un élément trop gros ?
4. Un mouvement se montre en vidéo, sur la vraie appli, avec la nébuleuse là où l'appli l'affiche.
5. Ne changer que ce qui est demandé. Une mise en page validée ne bouge pas sans accord.

`node outils/identite/controle.mjs` relit les lignes de style ajoutées ; GitHub le relance sur chaque PR. Exception voulue : `/* identité : la raison */` sur la ligne.

## Valeurs
| Quoi | Règle |
|---|---|
| Polices | `var(--serif)` Fraunces : titres d'écran et de bloc, grands prix. `var(--sans)` Geist : tout le reste. Aucune autre, sauf le néon de la vitrine |
| Textes | 13 `--t-s` · 15 `--t-m` · 20 `--t-l` titre de bloc · 24 `--t-xl` titre d'écran · 32 `--t-prix`. 16 dans un champ (sinon l'iPhone agrandit la page) |
| Arrondis | boutons, filtres, onglets : pilule `--r-pill` · blocs : 18 `--r-m` · champs et vignettes : 12 `--r-s` |
| Boutons | hauteur 36 / 44 / 52 (`--h-s`, `--h-m`, `--h-l`), jamais étirés sur la largeur ; 44 px à toucher |
| Écarts | 4, 8, 12, 16, 24, 32. Un titre à 8 de son contenu et à 24 de ce qui précède |
| Couleurs | 60 % fond neutre, 30 % blocs et texte, 10 % de vert au plus. Toujours `var(--…)` : le mode sombre suit tout seul |
| Vert | un seul bouton vert plein par écran (`.btn.primary`), la cote, l'onglet actif. Supprimer : `.btn.primary.ink` |
| Autres couleurs | rouge : pertes et « Live ». Pictos des Réglages et du menu : pastille **teintée à 13 %** (`.rg-ic`), jamais un carré de couleur pleine |
| Marque | « It! » toujours vert, même sur une image dessinée |

**Une page hors de l'appli** (guides, page du lien, cadre, e-mail) n'hérite de rien : ni polices, ni variables. Y poser les `@font-face` de `polices/` et les mêmes valeurs.

## Morceaux à reprendre
| Besoin | Reprendre |
|---|---|
| En-tête | `.top` : `backBtn()` ou ☰, puis `.title` juste à droite, une action au plus. Rien en gris dessous |
| Boutons | `.btn.primary`, `.btn`, `.btn.soft`, `.small`, `.big` ; rangée : `.btns` |
| Bloc et liste | `.panel` ; réglages : `rgSec()` et `rgRow()` (app/ecran-reglages.js). Un seul bloc avec des traits fins, pas une pile de petits blocs |
| Onglets, filtres | `.face` (2 à 4 choix), `.chips` + `.chip` |
| Choisir dans une liste | un `<select>` avec le style des champs : `choix.js` ouvre la feuille CallIt!. Bouton « … ⌄ » qui s'agrandit : `menuBouton()` (app/jeux.js) |
| Fenêtre, petit message | `<dialog class="sheet">` + `.sheet-in` ; `toast()` |
| Écran vide | `videRiche()` (app/morceaux.js) |
| État d'une carte | `etatH()` (app/reglages.js) : toujours sa pastille de couleur, jamais « NM » seul |
| Carte | `.cimg` ; pas de contour blanc ni de coins carrés ; grande carte : la carte 3D de la fiche |
| Nébuleuse | `CallItAttente.nebuleuse` : scan, cartes en hausse, analyse, fiche, quiz. Pas en fond de toutes les pages |
| Attente | `CallItLent()` (logo animé, attente-max.js), ou une jauge avec un pourcentage qui avance. Jamais une barre qui va et vient |
| Marques | eBay avant Cardmarket, logo officiel, lien partenaire signalé à côté |

## Mouvements
Le principe : tout se suit, rien n'apparaît ni ne disparaît d'un coup. **Seul ce qui change bouge.** Une durée et une courbe pour tout un mouvement.

| Quand | Mouvement | Où |
|---|---|---|
| Ouvrir un écran, revenir | le nouveau glisse par-dessus, 0,34 s ; le retour repart dans l'autre sens | `.vt-glisse`, app/transitions.js |
| Toucher une carte | l'image vole jusqu'à la fiche, 0,64 s, puis tourne | `.vt-fiche` |
| Onglet qui change tout l'écran (barre du bas, Cartes / Scellés) | fondu du nouveau **sur** l'ancien resté opaque, 0,26 s, barre du bas immobile | `.vt-onglet` (PR 765) |
| Onglets dans une page | la pastille glisse, les cartes se retournent sur place ; rien ne part sur le côté | `onglets.js`, rien à écrire |
| Onglets de la fiche | même bloc, une vague de haut en bas | `ficheTabGlisse()` |
| Mes cartes, envies, classeurs | ce qui est commun reste ou voyage, le reste se replie ou s'ouvre, 0,48 s | `passage()`, onglets.js |
| Un texte ou une valeur change | rideau de gauche à droite ; un prix roule comme un compteur | `rideau()`, `CallItSuite.compter` |
| Trier, ranger | les cartes glissent à leur nouvelle place | `CallItOnglets.ranger` |
| Fenêtre | monte du bas au téléphone, 0,22 s | `dialog.sheet`, rien à écrire |
| Bouton à deux états | deux textes superposés, la taille ne change pas | `ajoutBtn()` |

- Animer `transform` et `opacity` seulement. Rien ne bouge si l'appareil demande moins d'animations (`calmMotion()`).
- Le bouton touché reste sous le doigt et garde sa taille.
- Un bloc sombre s'affiche tout de suite ; seul son contenu arrive en fondu, sinon on voit un flash.

## Déjà refusé : ne pas reproposer
- Une carte qui apparaît en fondu ou en transparence ; un flash ou un voile blanc ou noir entre deux écrans ; un contenu qui glisse sur le côté entre deux onglets.
- Un bouton qui rétrécit sous le doigt ; un effet sur ce qui n'a pas changé ; un mouvement en étapes hachées.
- Textes d'aide évidents (« touche + pour l'ajouter »), sous-titres gris sous les titres, étiquettes en majuscules, mots techniques ou « IA ».
- Listes et sélecteurs du téléphone laissés bruts ; boutons à coins carrés ; menus en plus alors qu'une ligne suffit.
- Dessins plats ou géométriques, halos et dégradés « néon » gratuits, badges brillants : vrai volume, vraies cartes, courbes travaillées.
- Deux chiffres de même couleur côte à côte (mettre le pourcentage en pastille) ; un grand vide à côté d'un bloc ; des noms sur deux lignes.
- Une capture sans nébuleuse là où l'appli en a une ; un texte d'analyse inventé dans un aperçu.
