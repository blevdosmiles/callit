#!/usr/bin/env python3
"""Où brille une carte holo d'avant 2023 (01/01/2027) : sur une vraie holo, le foil se voit dans le décor de l'illustration,
pas sur le Pokémon, imprimé en opaque. Le jeu Pokémon TCG Live le dit pour les cartes Écarlate et Violet et après
(outils/textures_jeu.py) ; pour les plus anciennes, ce script détoure le Pokémon dans l'illustration officielle.

Sortie : textures/holos/<set>/<num>.webp (opaque = le décor, transparent = le Pokémon) et textures/holos.json
{ set: [num, …] }. La fiche s'en sert (fiche-reflets.js) ; sans masque, toute la fenêtre de l'illustration brille.

Usage : python3 outils/masques_holo.py <modele.onnx> [part/parts] [set…]     (ex. 3/20 : la 3e part sur 20)
Modèle : BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx, https://github.com/danielgatis/rembg/releases/tag/v0.0.0
(licence MIT ; comparé aux masques du jeu sur 10 cartes récentes : 71 % de recouvrement, contre 54 % pour les deux isnet réunis).
Dépendances : onnxruntime, numpy, pillow. Environ 8 s par carte sur 4 cœurs. Ne refait pas ce qui existe déjà.
"""
import io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, 'textures', 'holos')
LARGEUR = 300
# Fenêtre de l'illustration, en % de la carte : les mêmes que FEN dans fiche-reflets.js
FEN = {'wotc': (10.8, 11.6, 78.5, 40), 'ecard': (10.7, 12.2, 86, 36.7), 'ex': (6, 9.5, 88, 36.7), 'dp': (5.7, 9.3, 88.9, 40.6), 'hgss': (2.3, 10, 95.4, 42),
       'bw': (7.4, 10.5, 85, 38.9), 'evo': (10.5, 14.2, 79.3, 39), 'sm': (6.5, 9.3, 86.8, 38.2), 'sv': (7.4, 10.3, 85, 37.7)}
MARGE = 2  # le masque déborde un peu de la fenêtre : c'est la fiche qui coupe au bord, sa fenêtre peut donc être ajustée sans tout refaire


def fenetre(s):
    se, i = s.get('serie') or '', s['id']
    if i == 'xy12': return FEN['evo']
    for k, m in (('ecard', 'ecard'), ('base|gym|neo|lc|si|wotc', 'wotc'), ('ex|pop', 'ex'), ('dp|pl', 'dp'), ('hgss|col', 'hgss'), ('bw|xy', 'bw'), ('sm', 'sm')):
        if re.match(k, se): return FEN[m]
    return FEN['wotc'] if (s.get('date') or '9') < '2003-06' else FEN['sv']


PLEINES = re.compile(r'[ -](EX|GX|V|VMAX|VSTAR|V-UNION)$')  # foil sur toute la carte : pas de fenêtre à détourer


def est_holo(r, f):
    """Comme finition() dans fiche-reflets.js : les holos « illustration seule », pas les V, ex, pleines illustrations…"""
    r = (r or '').lower()
    if re.search(r'radiant|gold|hyper rare|secret rare|rainbow|amazing|rgb|illustration|full art|character|shiny|ultra rare|triple rare|black white|mega attack|double rare|holo rare v|vmax|vstar|lv\.x|prime|legend|ace spec|futuristic|pikachu rare|classic collection', r): return False
    return 'holo' in r or bool((f or 0) & 1)


class Detoureur:
    def __init__(self, chemin, moyenne, ecart):
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = int(os.environ.get('FILS', '4'))
        self.s = ort.InferenceSession(chemin, o, providers=['CPUExecutionProvider']); self.n = self.s.get_inputs()[0].name; self.m, self.e = moyenne, ecart

    def __call__(self, im):
        a = np.asarray(im.resize((1024, 1024), Image.LANCZOS), np.float32); a = a / max(a.max(), 1e-6)
        p = self.s.run(None, {self.n: ((a - self.m) / self.e).transpose(2, 0, 1)[None].astype(np.float32)})[0][0, 0]
        p = (p - p.min()) / (p.max() - p.min() + 1e-6)
        return np.asarray(Image.fromarray((p * 255).astype(np.uint8)).resize(im.size, Image.LANCZOS), np.float32) / 255


def lire(u):
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (masques)'}), timeout=40) as r: return r.read()
        except Exception as e:
            if getattr(e, 'code', 0) == 404: return None
    return None


def sujet(im, fen, modele):
    """Le Pokémon dans la fenêtre ; un résultat vide ou qui prend toute l'image est rejeté."""
    W, H = im.size; x, y, w, h = fen; x -= MARGE; y -= MARGE; w += 2 * MARGE; h += 2 * MARGE
    b = tuple(round(max(0, v)) for v in (x * W / 100, y * H / 100, (x + w) * W / 100, (y + h) * H / 100)); art = im.crop(b)
    p = modele(art)
    return b, (p if .04 < (p > .5).mean() < .55 else None)


def main():
    modele = Detoureur(sys.argv[1], np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32))
    args = sys.argv[2:]; part, parts = map(int, args.pop(0).split('/')) if args and '/' in args[0] else (1, 1)
    db = json.load(open(os.path.join(RACINE, 'data', 'cards.json')))
    idx = os.path.join(RACINE, 'textures', 'holos.json'); voulus = set(args); travaux = []
    for c in db['cards']:
        s = db['sets'][c['s']]; se = s.get('serie') or ''
        if s.get('reg') != 'en' or se in ('sv', 'me', 'misc') or (voulus and s['id'] not in voulus): continue
        if not est_holo(db['rars'][c['r']] if c.get('r') is not None else '', c.get('f')): continue
        if PLEINES.search(c['n'].get('en') or ''): continue
        num = re.sub(r'^0+(?=.)', '', str(c['num'])); dest = os.path.join(SORTIE, s['id'], num + '.webp')
        if not os.path.exists(dest): travaux.append((s, c, num, dest))
    travaux = travaux[part - 1::parts]; print(len(travaux), 'cartes', flush=True)

    def image(t):
        s, c, _, _ = t
        d = lire('https://assets.tcgdex.net/en/%s/%s/%s/high.webp' % (s['serie'], s['id'], c['num']))
        try: return Image.open(io.BytesIO(d)).convert('RGB') if d else None
        except Exception: return None

    n = 0
    with ThreadPoolExecutor(4) as ex:
        for k in range(0, len(travaux), 16):
            lot = travaux[k:k + 16]
            for (s, c, num, dest), im in zip(lot, ex.map(image, lot)):
                if im is None: continue
                b, p = sujet(im, fenetre(s), modele)
                if p is None: continue
                a = np.ones((im.height, im.width), np.float32); a[b[1]:b[3], b[0]:b[2]] = 1 - np.clip((p - .25) / .5, 0, 1)
                g = Image.fromarray((a * 255).astype(np.uint8)).resize((LARGEUR, round(im.height * LARGEUR / im.width)), Image.LANCZOS)
                out = Image.new('RGBA', g.size, (255, 255, 255, 0)); out.putalpha(g); os.makedirs(os.path.dirname(dest), exist_ok=True)
                out.save(dest, 'WEBP', quality=30, alpha_quality=60, method=6); n += 1
            print(k + len(lot), n, flush=True)
    res = {d: sorted(f[:-5] for f in os.listdir(os.path.join(SORTIE, d)) if f.endswith('.webp')) for d in sorted(os.listdir(SORTIE))}
    json.dump(res, open(idx, 'w'), separators=(',', ':')); print(sum(map(len, res.values())), 'masques')


if __name__ == '__main__':
    main()
