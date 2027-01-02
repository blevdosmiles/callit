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

### D'abord, sur chaque page : comment l'alléger et simplifier le parcours ?
Sa demande du 01/01/2027, à se poser avant d'ajouter quoi que ce soit, même pour un petit changement :
1. Que vient faire la personne ici ? Une seule chose, en une phrase.
2. Combien de touches pour y arriver ? En retirer une si c'est possible.
3. Qu'est-ce qui peut partir, se ranger, ou se deviner sans le demander ?

Sur une page déjà validée, proposer l'allègement ; ne pas l'appliquer sans accord.

## Le profil : vrai, chaleureux et sobre
Tiré des choix déjà faits et confirmé point par point le 01/01/2027. Une idée nouvelle part d'ici ; si elle va contre un de ces points, elle ne se montre pas.
| Ce qui plaît | La preuve |
|---|---|
| **Des pictos vivants** : l'objet fait ce qu'il fait en vrai (la photo sort, le classeur s'ouvre, le booster se déchire) | 73 gestes choisis sur 242 : 2 effets de lumière gardés sur 23 proposés ; 14 gestes refaits pour être plus vrais |
| **Une seule vedette**, le reste calme | sur 10 accueils, celui où la nébuleuse reste sur deux blocs |
| **Fond mousse et cannelle, blocs crème** (mode clair) | choisi parmi six accords ; refusés : blanc trop blanc, vert trop présent, bleu pastel |
| **Peu de couleurs dans une image dessinée** : vert, crème, bois sombre, lumière chaude, rien d'autre | images d'En voyage, « trop de couleurs, reste dans l'esprit CallIt! » |
| **Des images travaillées** : matière, volume, détails dès le premier jet | guides et villes d'En voyage gardés ; « trop dessiné en 2D », « trop peu détaillés » refusés |
| **Un passage par geste**, très court | « pas pareil » de changer de page, passer par le menu, ouvrir, toucher un bouton ; 5 effets refusés ; du mouvement sur les pictos, les boutons, les courbes |
| **La même disposition partout** | Illustrateurs : « même disposition » choisie plutôt que des cartes à faire glisser ; nom et set sous chaque carte |
| **Se distinguer** : avant de dessiner, écarter la première idée qu'on voit dans toutes les applis, partir de ce qui est à CallIt! ou aux cartes (logos, vraies boîtes, illustrations) | trois cartes en éventail pour une collection : « on le voit partout », « pas forcément mauvais », mais « j'aimerais bien qu'on se distingue un peu ». Choisi : une seule illustration en grand, le logo dessus, la vraie boîte à cheval |
| **Seulement l'essentiel** | étiquettes rangées derrière un « + », « trop de boutons », « beaucoup de texte en petits caractères », noms sur une ligne |

Une image animée (guides) joue son mouvement une fois, puis reste immobile.

### Un écran aéré et compact
**La règle : le moins possible**, de boutons, de blocs, de mots (01/01/2027, « less is more »). Chaque élément ajouté se justifie ; si l'écran se comprend sans lui, il part. Les chiffres
ci-dessous sont un plafond, jamais un but. Dans le premier écran du téléphone (390 × 844), sans compter l'en-tête, la barre du bas, les onglets et les filtres :
| Quoi | Plafond | Mesuré le 01/01/2027 |
|---|---|---|
| Boutons | 3 | 1 à 4 ; l'ancienne page En voyage : 10 |
| Blocs | 4 | accueil et profil 4, réglages 5 |
| Mots | 80 | analyser 16, accueil 46 ; sorties, jugée à alléger, 90 |
| Lignes de texte d'affilée | 2 | au-delà : couper, ou ranger |

Dès que ça fait trop : enlever d'abord, sinon ranger derrière un « + » ou un « … », ou descendre plus bas. `essai.mjs` compte tout seul et signale chaque ajout. Un écran déjà validé qui dépasse ne bouge pas.

Règles tirées de sa relecture du 01/01/2027 :
- **Le moins de lignes possible** : un nom et son prix sur la même ligne, une cote et son état aussi. Un chiffre secondaire passe dans une étiquette ou dans une case.
- **Un bloc par groupe** : deux sets, deux produits ne se confondent jamais ; chacun a son bloc crème, avec son image (boîte, display) à gauche du nom.
- **Un seul chiffre fort par bloc**, en Fraunces 20 (`--t-l`), jamais en petit gris ; une seule barre fine (4 px) pour un avancement.
- **Une image plutôt qu'une phrase** : les trois cartes les plus chères au lieu de « Carte phare : … », « ×36 » et un petit booster au lieu de « 36 boosters ».
- **Pas de source à l'écran** quand elle n'est pas obligatoire : elles sont réunies dans Réglages, « À propos ». Restent à côté : « lien partenaire », la phrase d'Amazon, « Cote Cardmarket », l'auteur d'une photo, OpenStreetMap, Limitless.
- **Rien en double** : un chiffre, une date ou « cartes » répété à chaque ligne part ; pas de phrase qui explique un bouton qu'on comprend.
- **Une seule question à la fois** sur un écran. Les actions d'un groupe sont sur la page de ce groupe.

## Valeurs
| Quoi | Règle |
|---|---|
| Police | Fraunces partout (son choix du 01/01/2027, « je préfère Fraunces partout ») : titres, textes, prix, boutons, images partagées. `var(--serif)` et `var(--sans)` donnent la même. La hiérarchie vient de la taille et de la graisse : 400 texte, 600 bouton et prix, 700 titre d'écran. Geist : plus jamais. Aucune autre, sauf le néon de la vitrine |
| Textes | 13 `--t-s` · 15 `--t-m` · 20 `--t-l` titre de bloc · 24 `--t-xl` titre d'écran · 32 `--t-prix`. 16 dans un champ (sinon l'iPhone agrandit la page) |
| Arrondis | boutons, filtres, onglets, champs, vignettes : 12 `--r-s` · blocs : 18 `--r-m` · ce qui est dans un cadre de 12 : 12 moins la marge (8 ou 9). Pilule `--r-pill` : petites étiquettes qu'on ne touche pas |
| Boutons | un picto devant le texte est dans sa case, à gauche ; sans picto, pas de case ; hauteur 36 / 44 / 52 (`--h-s`, `--h-m`, `--h-l`), jamais étirés sur la largeur ; 44 px à toucher |
| Écarts | 4, 8, 12, 16, 24, 32. Un titre à 8 de son contenu et à 24 de ce qui précède |
| Couleurs | 60 % fond calme (en clair : « Mousse, cannelle », vert mousse et cannelle à peine teintés, `--ciel`, posé une seule fois derrière toutes les pages : jamais de fond plein sur un écran ; en sombre : noir `#0c0d0c` et une petite nébuleuse verte très légère, même `--ciel`, son choix du 01/01/2027), 30 % blocs crème (`--surface`, pas de blanc pur ; champs : `--field`, crème un peu plus clair) et texte, 10 % de vert au plus. Toujours `var(--…)` : le mode sombre suit tout seul |
| Vert | un seul bouton vert plein par écran (`.btn.primary`), la cote. L'onglet ou le filtre choisi et « Voir les offres » (`--choix`, `--choix-t`, `--choix-b`) sont en vert pâle en clair, en vert profond en sombre : ni noir ni blanc plein (01/01/2027). En sombre, cela vaut aussi sur une nébuleuse et dans une fenêtre : aucun bouton ni feuille blanche Supprimer : `.btn.primary.ink` |
| Autres couleurs | rouge : pertes et « Live ». Pictos des Réglages et du menu : pastille **teintée à 13 %** (`.rg-ic`), jamais un carré de couleur pleine |
| Marque | « It! » toujours vert, même sur une image dessinée |

### Un bouton qui se voit
Repris du skill Impeccable le 01/01/2027, à sa demande, pour ce qui manquait ici. Quand Impeccable contredit un choix de CallIt! (Fraunces, le verre sur la nébuleuse, les pictos qui jouent), c'est CallIt! qui gagne.
| Règle | En pratique |
|---|---|
| On trouve l'action principale d'un coup d'œil | flouter l'écran en plissant les yeux : elle ressort encore. Une seule, pleine ; une ou deux autres, discrètes ; le reste derrière un « … » |
| Le texte se lit | contraste de 4,5 avec le fond du bouton, 3 pour un grand texte, en clair et en sombre, nébuleuse comprise |
| La forme se voit | un bouton posé sur un fond de la même teinte a un trait fin (`--field-line`) ou un fond plus marqué. Un simple texte gris ne passe pas pour un bouton |
| Le doigt tombe dessus | 44 px à viser, jamais moins de 40, même si le dessin est plus petit (`::after` agrandit la zone) ; 8 px entre deux boutons |
| Il est à portée | au téléphone, l'action principale va dans la moitié basse de l'écran quand la page le permet |
| Il dit ce qu'il fait | « Supprimer la carte », pas « OK » ni « Valider » ; même nom et même allure sur tous les écrans |
| Chaque état est prévu | au repos, touché, choisi, en attente, réussi, en erreur ; éteint, on comprend pourquoi. Au clavier, un contour vert |
| La couleur n'est jamais seule | un choix, une perte ou une erreur se lit aussi par un mot, un signe ou une forme |

`essai.mjs` mesure le texte, la forme et la zone du doigt de chaque bouton sur l'écran affiché (`visibles.mjs`), et signale ce que l'idée ajoute.

**Une page hors de l'appli** (guides, page du lien, cadre, e-mail) n'hérite de rien : ni polices, ni variables. Y poser les `@font-face` de `polices/` et les mêmes valeurs.

## Morceaux à reprendre
| Besoin | Reprendre |
|---|---|
| En-tête | `.top` : `backBtn()` ou ☰, puis `.title` juste à droite, une action au plus. Rien en gris dessous |
| Boutons | `.btn.primary`, `.btn`, `.btn.soft`, `.small`, `.big` ; rangée : `.btns`. Avec un picto : `icon()` puis le texte, la case se fait seule |
| Bouton sur la nébuleuse | en verre, un peu transparent (`.scd-go`, `.acp-go`), jamais un blanc plein qui la cache (01/01/2027) |
| Payer, acheter | dans le bloc de ce qu'on paie : le prix écrit à gauche, le bouton à droite |
| Question courte | la question et sa réponse (Non / Oui) côte à côte, sur une ligne |
| Bloc et liste | `.panel` ; réglages : `rgSec()` et `rgRow()` (app/ecran-reglages.js). Un seul bloc avec des traits fins, pas une pile de petits blocs |
| Onglets, filtres | `.face` (2 à 4 choix), `.chips` + `.chip` |
| Choisir dans une liste | un `<select>` avec le style des champs : `choix.js` ouvre la feuille CallIt!. Bouton « … ⌄ » qui s'agrandit : `menuBouton()` (app/jeux.js) |
| Fenêtre, petit message | `<dialog class="sheet">` + `.sheet-in` ; `toast()` |
| Menu « … », liste d'actions | `feuilleActions(titre, lignes, fait)` (app/fenetres.js) : le nom de ce qu'on a touché, une ligne par action avec son picto, rouge pour supprimer ou bloquer ; la croix ferme, pas de bouton « Annuler ». Jamais une pile de boutons étirés |
| Écran vide | `videRiche()` (app/morceaux.js) |
| Rien trouvé, erreur | `impasse()` : la carte KO au drapeau blanc et un bouton ; adresse inconnue : `viewIntrouvable()` (#/404), où elle fait le zéro |
| État d'une carte | `etatH()` (app/reglages.js) : toujours sa pastille de couleur, jamais « NM » seul |
| Groupe de cartes | `.ce-s` (collection-ecran.css) : boîte du set, nom et valeur sur une ligne, barre fine, cartes, puis la case « + » avec « 1 sur 237 » |
| Limite de prix | `.cimg-max` : une étiquette en relief sur l'image (`max` de `tile()`), pas un texte gris dessous |
| Mettre en préféré | l'étoile `.srch-etoile` : vide, puis pleine et verte, avec son geste. Pas un bouton avec une phrase |
| Photo d'un produit | `boiteSrc()` (app/scelles.js) : l'image avec son relief. Celles de la boutique 3D ont le bas aplati |
| Carte | `.cimg` ; pas de contour blanc ni de coins carrés ; grande carte : la carte 3D de la fiche |
| Traits du centrage | en pointillé partout (appli, image partagée, page du lien) : bord de la carte en blanc, fin de la bordure en vert, liseré sombre dessous (07/12/2026, redit le 02/01/2027). Seul le trait qu'on règle est plein |
| Carte dans un set | nom et symbole de rareté, puis prix à gauche et numéro entier à droite, en 11 px, sur une ligne (`CallItSet.prixNum`, 01/01/2027) |
| Rareté dans un filtre | son logo, jamais le mot : `rarLogo()` (app/raretes.js) |
| Nébuleuse | `CallItAttente.nebuleuse` : scan, cartes en hausse, analyse, fiche, quiz. Pas en fond des pages, sauf celle du mode sombre : une image fixe, verte, très légère (`outils/identite/nuit/`) |
| Attente | `CallItLent()` (logo animé, attente-max.js), ou une jauge avec un pourcentage qui avance. Jamais une barre qui va et vient |
| Marques | eBay avant Cardmarket, logo officiel, lien partenaire signalé à côté |
| Champs d'une fenêtre | `.field.fl` : le nom à gauche, le champ à droite, une ligne chacun ; `.fl-2` pour deux réglages liés (prix × quantité) ; l'unité et « facultatif » dans le champ. Un choix et son bouton : `.sh-choix`. |

## Mouvements
Le principe : tout se suit, rien n'apparaît ni ne disparaît d'un coup. **Seul ce qui change bouge.** Une durée et une courbe pour tout un mouvement.
Du mouvement sur les petites choses (un picto, un bouton touché, une courbe qui s'affiche) ; entre deux écrans, très discret (01/01/2027 : « trop de mouvements dans l'app »). Un seul geste à la fois.
Changer de page, ouvrir, passer par le menu, toucher un bouton de la page : ce n'est pas le même geste, donc pas le même mouvement (01/01/2027).

| Quand | Mouvement | Où |
|---|---|---|
| Toucher quelque chose dans la page qui ouvre un écran | l'écran s'avance depuis le doigt, 0,26 s ; « Retour » le renvoie au même endroit, la page d'avant n'a pas bougé | `.vt-ouvre`, app/transitions.js |
| Toucher une page du menu ☰ | le menu se referme, la page est déjà dessous, 0,24 s | `.vt-menu` |
| Toucher une carte | l'image vole jusqu'à la fiche, 0,64 s, puis tourne. Au retour, la carte seule redescend dans la liste, jamais son prix (02/01/2027, « de trop ») | `.vt-fiche` |
| Glisser d'une carte à la suivante | tout le rang part d'un seul bloc dès que le doigt se lève, 0,4 s, sans jamais revenir en arrière ; le travail lourd attend la fin | `part()`, fiche-3d.js |
| Barre du bas | fondu du nouveau **sur** l'ancien resté opaque, 0,2 s, barre immobile | `.vt-onglet` |
| Cartes / Scellés | le même fondu, seulement sous la rangée des boutons | `.vt-type` |
| Onglets dans une page | la pastille glisse, les cartes se retournent sur place ; rien ne part sur le côté | `onglets.js`, rien à écrire |
| Onglets de la fiche | même bloc, une vague de haut en bas | `ficheTabGlisse()` |
| Mes cartes, envies, classeurs | ce qui est commun reste ou voyage, le reste se replie ou s'ouvre, 0,48 s | `passage()`, onglets.js |
| Un texte ou une valeur change | rideau de gauche à droite ; un prix roule comme un compteur | `rideau()`, `CallItSuite.compter` |
| Trier, ranger | les cartes glissent à leur nouvelle place | `CallItOnglets.ranger` |
| Fenêtre | monte du bas au téléphone, 0,22 s | `dialog.sheet`, rien à écrire |
| Une fenêtre change de taille | elle glisse jusqu'à sa nouvelle hauteur, 0,24 s | app/fenetres.js, rien à écrire |
| Un bloc s'ouvre, part ou grandit dans la page | la suite glisse à sa place, 0,28 s, jamais un saut | `enDouceur(blocs, fn)` (app/fenetres.js) |
| Toucher un picto | il joue son geste, choisi un par un, dans sa case, 1 s au plus ; l'éclair aussi reste dans la case ; ce qui s'ouvre tourne en vraie perspective et cache ce qui est derrière, aucun trait vu à travers | gestes-pictos.js, rien à écrire ; nouveau picto : une ligne dans `GESTES` (ouvrir : `OUVRE`, passer devant : `CACHE`) |
| Bouton à deux états | deux textes superposés, la taille ne change pas | `ajoutBtn()` |

- Animer `transform` et `opacity` seulement. Rien ne bouge si l'appareil demande moins d'animations (`calmMotion()`).
- Le bouton touché reste sous le doigt et garde sa taille.
- Un bloc sombre s'affiche tout de suite ; seul son contenu arrive en fondu, sinon on voit un flash.

## Déjà refusé : ne pas reproposer
- En mode sombre (01/01/2027) : un fond brun, cannelle ou mousse ; une lueur seulement dans les angles ; un dégradé vert flou, entier ou en morceaux (« on dirait des taches »). Un bloc laisse à peine deviner la nébuleuse ; une fenêtre, un menu ou une pastille posés par-dessus ont un fond plein.
- Une carte qui apparaît en fondu ou en transparence ; un flash ou un voile blanc ou noir entre deux écrans, ni un voile sombre qui se lève sur une image (02/01/2027) ; un contenu qui glisse sur le côté entre deux onglets.
- Un réglage qui n'a rien à changer : « Masquer les pics » ne se montre que s'il y a un pic (02/01/2027).
- Un bouton qui rétrécit sous le doigt ; un effet sur ce qui n'a pas changé ; un mouvement en étapes hachées.
- Textes d'aide évidents (« touche + pour l'ajouter »), sous-titres gris sous les titres, étiquettes en majuscules, mots techniques ou « IA ».
- Listes et sélecteurs du téléphone laissés bruts ; boutons ovales ou à coins carrés ; menus en plus alors qu'une ligne suffit.
- Dessins plats ou géométriques, halos et dégradés « néon » gratuits, badges brillants : vrai volume, vraies cartes, courbes travaillées.
- Un premier jet trop peu détaillé (01/01/2027) : un objet en couleur unie. Le carton a son scotch, ses plis, une couleur qui évolue ; un objet qui entre dans un autre passe derrière son bord, jamais à travers.
- Un texte court sur deux lignes : **toujours une seule ligne quand c'est possible** (02/01/2027). Trop long : il finit par « … » et se lit en entier quand la souris passe dessus ; le numéro avant la collection (« 28/64  Jungle », `.sc-au-l`, scan-continu.css).
- Un numéro, un rond ou un picto calé en haut, à côté d'un texte sur deux lignes : il se centre sur le texte (02/01/2027, « un peu au-dessus »).
- Dans une liste de pas à cocher, un pas déjà fait laissé après un pas à faire : les pas faits passent en premier, sous la barre d'avancement, et les autres suivent dans leur ordre (02/01/2027, « c'est pas vraiment dans l'ordre »).
- Deux chiffres de même couleur côte à côte (mettre le pourcentage en pastille) ; un grand vide à côté d'un bloc ; des noms sur deux lignes.
- Sur une illustration (01/01/2027) : un nom posé sur un fond flou ou teinté, une bande de couleur dessous, les textes de la carte qui passent derrière. Cadrer le dessin seul, sous le nom et
  au-dessus de la première attaque, sans la bordure ; dessous, sans fond et toujours sur une seule ligne, le nom à gauche et le prix à droite (01/01/2027). Morceau à reprendre : `.set-t` (app/tuiles-set.js) ; un nom trop long finit par « … ».
- Une boîte inclinée par le navigateur (bords crénelés) ou redressée (elle paraît aplatie) : une image de trois quarts, `outils/boites_trois_quarts.py`.
- Le prix à droite d'un gros bouton aligné à gauche.
- Une limite de prix en gris fin sous la carte (« très laid, sans relief, on comprend pas ») ; des displays aplaties ; plusieurs sets à la suite sans séparation.
- Une capture sans nébuleuse là où l'appli en a une ; un texte d'analyse inventé dans un aperçu.
