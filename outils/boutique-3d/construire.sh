#!/bin/sh
# Refait boutique3d/boutique.js depuis src/ (three.js 0.170 et esbuild 0.24, installés à part) :
#   npm install --prefix /tmp/b3d three@0.170.0 esbuild@0.24.0 && NODE_PATH=/tmp/b3d/node_modules sh outils/boutique-3d/construire.sh
# Le contenu de la boutique (sources, rayons, photos, lumière) donne un numéro de version, écrit dans toutes les adresses (?v=…) :
# les fichiers peuvent être gardés un an par le navigateur (_headers), et une liste neuve ne tombe jamais sur d'anciennes photos.
#   sh outils/boutique-3d/construire.sh --verifier : dit si une source a changé sans que la boutique ait été refaite
set -e
cd "$(dirname "$0")"
export LC_ALL=C
V=$(cat src/*.js ../../boutique3d/rayons.json ../../boutique3d/*.webp ../../boutique3d/boutique.css | sha1sum | cut -c1-10)
if [ "$1" = "--verifier" ]; then
  [ "$(grep -c "?v=$V" ../../boutique3d/index.html)" = 3 ] && grep -q "?v=$V" ../../boutique3d/boutique.js && echo "Boutique 3D à jour ($V)" && exit 0
  echo "Boutique 3D : une source a changé, relancer outils/boutique-3d/construire.sh"; exit 1
fi
"${NODE_PATH:?dossier node_modules de three et esbuild}/.bin/esbuild" src/boutique.js --bundle --minify --format=esm --target=es2022 --legal-comments=none --define:VERSION="\"?v=$V\"" --outfile=../../boutique3d/boutique.js
sed -i -E "s/(boutique\.css|lumiere\.webp|boutique\.js)(\?v=[0-9a-f]+)?\"/\1?v=$V\"/" ../../boutique3d/index.html
echo "version $V"
