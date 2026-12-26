#!/bin/sh
# Recalcule la lumière de la boutique (environ 5 minutes) : boutique3d/lumiere.webp et src/lumiere.js
set -e
cd "$(dirname "$0")"
T=$(mktemp -d)
node preparer.mjs "$T/scene.txt"
g++ -O3 -march=native -ffast-math -fopenmp cuire.cpp -o "$T/cuire"
"$T/cuire" "$T/scene.txt" "$T/lumiere.bin" "${1:-768}"
python3 ranger.py "$T/scene.txt" "$T/lumiere.bin" ../../../boutique3d/lumiere.webp ../src/lumiere.js
rm -rf "$T"
