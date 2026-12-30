#!/bin/sh
# Construit vitrine/3d/rendu.js (three.js 0.171 + le rendu de la vitrine).
# Depuis un dossier de travail : npm i three@0.171.0 esbuild, puis sh <dépôt>/outils/vitrine3d/construire.sh <dépôt>
set -e
D=${1:?chemin du dépôt}
cp "$D/outils/vitrine3d/rendu-src.js" ./rendu-src.js
cp "$D/outils/vitrine3d/etiquette-slab.js" ./etiquette-slab.js
npx esbuild rendu-src.js --bundle --minify --format=iife --target=es2020 --legal-comments=none --outfile="$D/vitrine/3d/rendu.js"
