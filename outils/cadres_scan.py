#!/usr/bin/env python3
"""Cadre imprimé des cartes montrées dans l'animation du scan de l'accueil (scan-cadres.js).

Pour chaque image, on part de chaque bord et on cherche où la couleur de la bordure s'arrête, sur une soixantaine de lignes.
Un côté n'est gardé que si au moins 60 % des lignes tombent au même endroit ; une carte n'est gardée que si ses quatre côtés le sont.
À relancer quand on ajoute des Pokémon à SCAN_STARS (app/accueil.js) ou de nouvelles cartes.

Usage : python3 outils/cadres_scan.py liste.json > scan-cadres.js
liste.json : [["en:base1:4", "https://assets.tcgdex.net/en/base/base1/4/high.webp"], …]
Regarder ensuite le résultat sur les images avant de l'enregistrer.
"""
import concurrent.futures as f, io, json, sys, urllib.parse, urllib.request
import numpy as np
from PIL import Image


def image(u):
    if 'tcgdex' not in u and 'pokemontcg' not in u:
        u = 'https://callitcards.com/api/image?u=' + urllib.parse.quote(u, safe='')
    r = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    return Image.open(io.BytesIO(urllib.request.urlopen(r, timeout=25).read())).convert('RGB')


def cote(ar, lim, larg):
    """ar : lignes × profondeur × 3, le bord de la carte à la profondeur 0."""
    ps, n = [], ar.shape[0]
    for i in range(int(n * .15), int(n * .85), max(1, n // 60)):
        l = ar[i]; bord = l[int(lim * .12):int(lim * .28)]; ref = np.median(bord, axis=0)
        if np.abs(bord - ref).max() > 40:
            continue  # bordure pas unie sur cette ligne
        d = np.abs(l - ref).max(axis=1)
        q = [j for j in range(int(lim * .12), lim - 1) if d[j] > 45 and d[j + 1] > 45]
        ps.append(q[0] if q else lim)
    if len(ps) < 20:
        return None
    ps = np.array(ps); m = np.median(ps)
    return m if (np.abs(ps - m) <= larg * .004).mean() >= .6 else None


def cadre(im):
    W, H = im.size; a = np.asarray(im).astype(int); lx, ly = int(W * .09), int(H * .07)
    c = [cote(a[:, :lx], lx, W), cote(a[:ly].transpose(1, 0, 2), ly, W), cote(a[:, ::-1][:, :lx], lx, W), cote(a[::-1][:ly].transpose(1, 0, 2), ly, W)]
    if any(x is None for x in c):
        return None
    l, t, r, b = c[0] / W * 100, c[1] / H * 100, c[2] / W * 100, c[3] / H * 100
    if not (2.2 < l < 7 and 2.2 < r < 7 and 1.5 < t < 5.5 and 1.5 < b < 5.5):
        return None
    return (l, t, r, b) if .45 <= l / (l + r) <= .55 and .42 <= t / (t + b) <= .58 else None


def un(x):
    try:
        return x[0], cadre(image(x[1]))
    except Exception as e:
        print(x[0], e, file=sys.stderr); return x[0], None


if __name__ == '__main__':
    out = {}
    with f.ThreadPoolExecutor(12) as ex:
        for k, c in ex.map(un, json.load(open(sys.argv[1], encoding='utf-8'))):
            if c:
                s, n = k.split(':')[1:]
                out.setdefault(s, []).append(n + ' ' + ' '.join(str(round(x * 100)) for x in c))
    entete = open('scan-cadres.js', encoding='utf-8').read().split('window.')[0]
    print(entete + 'window.CALLIT_CADRES = {\n' + ',\n'.join(f'  {json.dumps(s)}: {json.dumps("|".join(v), ensure_ascii=False)}' for s, v in out.items()) + '\n};')
