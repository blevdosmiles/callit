#!/usr/bin/env python3
"""Contrôle des photos du Social (controle-images.js) : les fichiers du tri d'image existent bien (sans réseau).

Le 06/12/2026, le tri ne se chargeait jamais en ligne : le code demandait un model.json qui n'est pas dans le dépôt.
Toute publication avec photo partait donc « en vérification ». Ce test échoue si :
- un fichier chargé par controle-images.js manque dans le dépôt ;
- le tri est de nouveau chargé par une adresse (il faut le NOM du modèle, les poids étant livrés en .min.js).

Usage : python3 outils/test_controle.py
"""
import os
import re
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
code = open(os.path.join(RACINE, "controle-images.js"), encoding="utf-8").read()
erreurs = []

base = re.search(r"const BASE = '([^']+)'", code)
if not base:
    erreurs.append("BASE introuvable dans controle-images.js")
else:
    fichiers = re.findall(r"script\(BASE \+ '([^']+)'\)", code)
    if len(fichiers) < 3:
        erreurs.append(f"3 fichiers attendus (bibliothèque, modèle, poids), {len(fichiers)} trouvés")
    for f in fichiers:
        chemin = os.path.join(RACINE, base.group(1), f)
        if not os.path.isfile(chemin) or os.path.getsize(chemin) < 1000:
            erreurs.append(f"fichier manquant ou vide : {base.group(1)}{f}")

# Le tri en arrière-plan charge les mêmes fichiers (22/12/2026)
travail = open(os.path.join(RACINE, "controle-travail.js"), encoding="utf-8").read()
a_cote = re.findall(r"BASE \+ '([^']+)'", travail)
if base and sorted(a_cote) != sorted(fichiers):
    erreurs.append("controle-travail.js ne charge pas les mêmes fichiers que controle-images.js")
if "new Worker('controle-travail.js')" not in code:
    erreurs.append("controle-images.js n'utilise plus controle-travail.js : la page se figerait pendant le tri")

if re.search(r"nsfwjs\.load\(\s*BASE", code):
    erreurs.append("nsfwjs.load reçoit une adresse : il chercherait un model.json absent du dépôt")
if not re.search(r"nsfwjs\.load\('MobileNetV2'", code):
    erreurs.append("nsfwjs.load('MobileNetV2', …) attendu")

for e in erreurs:
    print("ERREUR :", e)
print("Contrôle des photos :", "échec" if erreurs else "fichiers du tri présents")
sys.exit(1 if erreurs else 0)
