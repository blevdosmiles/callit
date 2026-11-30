"""Exporte les exemples étiquetés de Supabase vers un dossier d'entraînement (29/11/2026).

Lit deux sources :
  1. la table « exemples_defauts » (outils/supabase/exemples_defauts.sql), la bonne source à terme ;
  2. les anciens envois de la PR #174 dans la table « retours » (page « #/centrage etiquette »),
     tant que l'appli n'écrit pas encore dans la nouvelle table.

Écrit :
  <sortie>/images/<id>.jpg     un gros plan par ligne
  <sortie>/index.csv           une ligne par gros plan (étiquette, verdict, source, photo, accord…)
  <sortie>/bilan.json          où l'analyse actuelle se trompe, d'après les gens (fausses alertes, défauts ratés)

Les images des gens ne doivent JAMAIS être poussées dans le dépôt (il est public) ni envoyées comme
« artifact » GitHub : le dossier de sortie reste sur la machine qui entraîne, puis il est effacé.

Variables d'environnement :
  SUPABASE_URL                 ex. https://gumeodpxjyjtkihynnsu.supabase.co
  SUPABASE_SERVICE_ROLE_KEY    clé secrète « sb_secret_… » (ou l'ancienne « service_role »), secret GitHub,
                               seule capable de lire ces tables

Usage : python modele-defauts/exporter.py --sortie /tmp/exemples
"""
import argparse
import base64
import csv
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

ICI = Path(__file__).resolve().parent
ETI = json.loads((ICI / 'etiquettes.json').read_text(encoding='utf-8'))
CODES = {**{k: 'defaut' for k in ETI['defaut']}, **{k: 'pas_defaut' for k in ETI['pas_defaut']}, 'autre': None}
# nom affiché (« Cheveu ») → code (« cheveu ») pour relire les anciens textes de la table retours
NOMS = {v.lower(): k for groupe in ('defaut', 'pas_defaut') for k, v in ETI[groupe].items()}
NOMS['autre'] = 'autre'
COLONNES = ['id', 'origine', 'etiquette', 'verdict', 'source', 'partie', 'face', 'x', 'y', 'photo',
            'appareil', 'lumiere', 'verifie', 'accord', 'fichier']


def lire_table(url, cle, table, select, filtre):
    """Lit toute une table par pages de 500 lignes (API REST de Supabase)."""
    lignes, debut = [], 0
    while True:
        q = f"{url}/rest/v1/{table}?select={urllib.parse.quote(select, safe=',*')}&{filtre}&order=id"
        entetes = {'apikey': cle, 'Range-Unit': 'items', 'Range': f'{debut}-{debut + 499}'}
        # Ancienne clé (JWT « service_role ») : aussi dans Authorization. Nouvelle clé « sb_secret_… » :
        # seulement dans apikey, Supabase refuse de la recevoir comme jeton Bearer.
        if not cle.startswith('sb_'):
            entetes['Authorization'] = f'Bearer {cle}'
        req = urllib.request.Request(q, headers=entetes)
        with urllib.request.urlopen(req, timeout=60) as r:
            page = json.load(r)
        lignes += page
        if len(page) < 500:
            return lignes
        debut += 500


def depuis_retours(ligne):
    """Relit un ancien envoi de la PR #174 (texte libre) ; None si le texte n'a pas le format attendu."""
    t = ligne.get('texte') or ''
    m = re.search(r"Étiquette défaut : (pas un défaut|défaut) · ([^\n(]+)", t)
    if not m or not ligne.get('capture'):
        return None
    code = NOMS.get(m.group(2).strip().lower())
    if not code:
        return None
    p = re.search(r"Partie : (\w+|\?) · face (\w+) · zone (\d+) %, (\d+) %", t)
    carte = re.search(r"Carte : (.+)", t)
    return {
        'id': f"r{ligne['id']}", 'origine': 'retours', 'etiquette': code,
        'verdict': 'pas_defaut' if m.group(1) == 'pas un défaut' else 'defaut',
        'source': 'ajout' if 'ajouté par la personne' in t else 'analyse',
        'partie': p.group(1) if p and p.group(1) != '?' else '', 'face': p.group(2) if p else '',
        'x': p.group(3) if p else '', 'y': p.group(4) if p else '',
        # pas d'identifiant de photo ni d'appareil dans les anciens envois : chaque ligne compte pour une voix
        'photo': '', 'appareil': f"retours-{ligne['id']}", 'lumiere': '', 'verifie': 0,
        'image': ligne['capture'], 'carte': carte.group(1).strip() if carte else ''}


def accords(exemples):
    """Concordance : sur la même photo et la même zone (à 6 % près), combien d'appareils DIFFÉRENTS
    ont donné la même étiquette. Une ligne sans photo connue compte pour 1."""
    par_photo = defaultdict(list)
    for e in exemples:
        if e['photo']:
            par_photo[e['photo']].append(e)
    for e in exemples:
        if not e['photo'] or e['x'] in ('', None):
            e['accord'] = 1
            continue
        voisins = {v['appareil'] for v in par_photo[e['photo']]
                   if v['etiquette'] == e['etiquette'] and v['x'] not in ('', None)
                   and abs(float(v['x']) - float(e['x'])) <= 6 and abs(float(v['y']) - float(e['y'])) <= 6}
        e['accord'] = max(1, len(voisins))


def bilan(exemples):
    """Où l'analyse actuelle se trompe, d'après les gens. Ce sont des avis, pas une vérité :
    le bilan dit toujours sur combien d'exemples il repose."""
    sur_analyse = [e for e in exemples if e['source'] == 'analyse']
    fausses = [e for e in sur_analyse if e['verdict'] == 'pas_defaut']
    rates = [e for e in exemples if e['source'] == 'ajout' and e['verdict'] == 'defaut']
    compte = lambda liste: dict(sorted(((k, sum(1 for e in liste if e['etiquette'] == k))
                                         for k in {e['etiquette'] for e in liste}), key=lambda kv: -kv[1]))
    return {
        'exemples': len(exemples),
        'zones_montrees_par_analyse': len(sur_analyse),
        'fausses_alertes': len(fausses),
        'part_fausses_alertes': round(len(fausses) / len(sur_analyse), 3) if sur_analyse else None,
        'fausses_alertes_par_etiquette': compte(fausses),
        'defauts_rates_ajoutes': len(rates),
        'defauts_rates_par_etiquette': compte(rates),
        'avertissement': "Avis des personnes, pas encore vérifiés. Peu d'exemples = chiffres peu fiables.",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sortie', required=True)
    ap.add_argument('--sans-retours', action='store_true', help="ne pas relire les anciens envois de la table retours")
    a = ap.parse_args()
    url, cle = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
    if not url or not cle:
        sys.exit('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont nécessaires.')
    sortie = Path(a.sortie)
    (sortie / 'images').mkdir(parents=True, exist_ok=True)

    exemples = []
    try:
        for l in lire_table(url, cle, 'exemples_defauts',
                            'id,verdict,etiquette,source,partie,face,x,y,photo,appareil,lumiere,verifie,image,carte',
                            'ecarte=eq.false'):
            exemples.append({**l, 'id': f"e{l['id']}", 'origine': 'exemples_defauts', 'verifie': int(bool(l['verifie'])),
                             'x': '' if l['x'] is None else l['x'], 'y': '' if l['y'] is None else l['y'],
                             'photo': l['photo'] or '', 'lumiere': l['lumiere'] or '', 'partie': l['partie'] or '',
                             'face': l['face'] or ''})
    except urllib.error.HTTPError as e:
        print(f"Table exemples_defauts illisible ({e.code}) : a-t-elle été créée ? On continue avec la table retours.")
    if not a.sans_retours:
        for l in lire_table(url, cle, 'retours', 'id,texte,capture', 'page=eq.%23%2Fcentrage%20etiquette'):
            e = depuis_retours(l)
            if e:
                exemples.append(e)

    accords(exemples)
    with open(sortie / 'index.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=COLONNES, extrasaction='ignore')
        w.writeheader()
        for e in exemples:
            brut = e.pop('image', '')
            if not brut.startswith('data:image/jpeg;base64,'):
                continue
            e['fichier'] = f"images/{e['id']}.jpg"
            (sortie / e['fichier']).write_bytes(base64.b64decode(brut.split(',', 1)[1]))
            w.writerow(e)
    b = bilan(exemples)
    (sortie / 'bilan.json').write_text(json.dumps(b, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(b, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
