# CallIt! : à lire avant de travailler dans ce dépôt

- Plan du code, règles d'écriture et mise en ligne : `LISEZMOI.md`.
- **Tout ce qui se voit** (écran, bouton, couleur, texte, mouvement, page du site, image) : lire d'abord `outils/identite/IDENTITE.md`, en entier.
  Il donne les valeurs, les morceaux et les mouvements à reprendre, et ce qui a déjà été refusé.
- **Aucune maquette redessinée à côté de l'appli.** Essayer l'idée sur le vrai écran, puis seulement la montrer :
  `node outils/identite/essai.mjs '#/ecran' --css idee.css --js idee.js`. Zéro « refus », chaque « à voir » corrigé ou justifié, planche regardée.
- Avant d'ouvrir une PR qui touche au style : `node outils/identite/controle.mjs`.
