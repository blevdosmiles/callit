#!/usr/bin/env bash
# Rend le code de l'appli difficile à relire avant la mise en ligne (noms raccourcis, commentaires et espaces retirés).
# Fait seulement sur la copie de la mise en ligne, jamais enregistré dans le dépôt.
# Les noms partagés entre fichiers (haut des fichiers) ne changent pas, donc les fichiers continuent de se parler.
set -euo pipefail
npm i -g -s terser@5.51.4 >/dev/null
n=0
for f in *.js salle3d/*.js extension/*.js; do
  [ -f "$f" ] || continue
  terser "$f" --compress --mangle --comments false -o "$f.min.js"
  node --check "$f.min.js"
  mv "$f.min.js" "$f"; n=$((n+1))
done
echo "$n fichiers rendus illisibles"
