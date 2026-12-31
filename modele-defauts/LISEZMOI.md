# Modèle de défauts de CallIt! (« trieur de marques »)

Commencé le 29/11/2026. Un petit modèle à nous (environ 1,6 Mo) qui regarde un gros plan de carte et dit :
« rayure, pli, coin blanchi… » (un vrai défaut) ou « cheveu, poussière, reflet, dessin de la carte, pochette,
trace de doigt » (rien de grave). Il tourne sur le téléphone ou l'ordinateur de la personne : 0 € par analyse.

Il ne remplace pas l'Analyse complète. Il sert d'abord à trier les marques douteuses, pour ne plus payer une
relecture de l'IA quand ce n'est qu'un cheveu. Il ne change jamais une note en silence.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `etiquettes.json` | La liste des étiquettes (mêmes codes que `defauts.js`) |
| `../outils/supabase/exemples_defauts.sql` | La table des exemples (à coller une fois dans Supabase → SQL Editor) et le bilan pour #/stats |
| `exporter.py` | Lit les exemples dans Supabase et prépare le dossier d'entraînement + `bilan.json` (où l'analyse se trompe) |
| `synthetique.py` | Fabrique des images dessinées pour **tester** la chaîne, sans vraies données |
| `entrainer.py` | Entraîne le modèle (MobileNetV2, poids publics Apache 2.0) et écrit le modèle TensorFlow.js + `rapport.json` |
| `trieur-defauts.js` | Le trieur dans l'appli (pas encore branché) |
| `../.github/workflows/modele-defauts.yml` | L'entraînement sur GitHub, lancé à la main, gratuit |

## Lancer un entraînement

Sur GitHub : onglet **Actions** → **Modèle de défauts (entraînement)** → **Run workflow**, choisir
`synthetique` (test) ou `supabase` (vrais exemples ; il faut le secret `SUPABASE_SERVICE_ROLE_KEY`).
Le résultat (modèle + rapport, aucune image) est joint au lancement pendant 30 jours.

Sur un ordinateur :

```
pip install -r modele-defauts/requirements.txt
pip install --no-deps tensorflowjs==4.22.0
python modele-defauts/synthetique.py --sortie /tmp/exemples
python modele-defauts/entrainer.py --donnees /tmp/exemples --sortie /tmp/modele
```

## Règles

- **Jamais d'image de quelqu'un dans le dépôt** (il est public) ni jointe à un lancement GitHub.
- Une ligne n'est envoyée que si la case d'accord est cochée ; la version du texte d'accord est gardée.
- Un exemple sert à **mesurer** le modèle seulement s'il est vérifié par l'équipe ou confirmé par 2 appareils ou plus.
- Le rapport donne les chiffres bruts, avec le nombre d'exemples. Images dessinées ou trop peu d'exemples sûrs :
  le rapport dit « test seulement » et `trieur-defauts.js` refuse de s'en servir pour trier.
- Seuil de tri : au plus 2 % des vrais défauts de la validation peuvent être pris pour une marque sans gravité.
- Aucune donnée publique sous licence non commerciale.

## Essai du 29/11/2026 (images dessinées, test seulement)

Voir la PR : la chaîne complète marche (images dessinées → entraînement → modèle TensorFlow.js → chargé et
utilisé dans TensorFlow.js avec les mêmes réponses que Python). Ces chiffres ne disent rien des vraies cartes.
