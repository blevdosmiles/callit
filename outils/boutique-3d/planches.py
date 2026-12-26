#!/usr/bin/env python3
"""Réunit les photos des produits de boutique3d/rayons.json en quelques grandes images (boutique3d/planche-N.webp, une par coin de
la boutique) : une dizaine de fichiers légers au lieu de 200 photos. Ajoute dans rayons.json la place de chacun : c = [image, x, y, largeur].
    python3 outils/boutique-3d/planches.py"""
import glob, json, os
import numpy as np
from PIL import Image, ImageFilter

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); B = os.path.join(R, 'boutique3d')
H, L, M = 256, 2048, 2  # hauteur d'une photo, largeur d'une planche, marge
COINS = [['themes', 'table', 'displays', 'bundles'], ['etb'], ['tins', 'upc', 'coffrets', 'ilot'], ['blisters'], ['vitrine', 'decks', 'decks2'], ['japon'], ['chine']]


def flou(a):
    return np.asarray(Image.fromarray(a).filter(ImageFilter.BoxBlur(1)))


def detourer(im):
    """Contour adouci, un peu rentré, sans le liseré clair du fond : les couleurs du bord viennent de l'intérieur de la boîte."""
    px = np.asarray(im).copy(); a = flou(flou(px[..., 3])).astype(np.float32) / 255
    dedans = a > .93; rgb = px[..., :3].astype(np.float32); vu = dedans.copy()
    for _ in range(9):
        som = np.zeros_like(rgb); n = np.zeros(vu.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            v = np.roll(vu, (dy, dx), (0, 1)); som += np.roll(rgb, (dy, dx), (0, 1)) * v[..., None]; n += v
        neuf = ~vu & (n > 0); rgb[neuf] = (som[neuf] / n[neuf][..., None]); vu |= neuf
    alpha = np.clip((a - .5) / .36, 0, 1)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


d = json.load(open(os.path.join(B, 'rayons.json'))); P = d['p']; vus = set(); total = 0
plat = lambda l: [i for x in l for i in (x['boites'] if isinstance(x, dict) else x if isinstance(x, list) else [x])]  # une liste, des planches (Japon, Chine) ou des thèmes du jour
for f in glob.glob(os.path.join(B, 'planche-*.webp')): os.remove(f)
for k, coin in enumerate(COINS):
    lot = [i for r in coin for i in dict.fromkeys(map(str, plat(d['r'][r]))) if i not in vus and not vus.add(i)]; pose, x, y = [], 0, 0
    for i in lot:
        p = P[i]; im = Image.open(os.path.join(R, 'salle3d/boites', p['f'] + '.webp'))
        im = im.convert('RGBA' if p['m'] == 'd' else 'RGB') if p.get('des') else detourer(im.convert('RGBA')) if p['m'] == 'd' else im.convert('RGB')
        w = min(384, max(90, round(im.width * H / im.height))); im = im.resize((w, H), Image.LANCZOS)
        if x + w > L: x = 0; y += H + M
        pose.append((im, x, y)); p['c'] = [k, x, y, w]; x += w + M
    fond = Image.new('RGBA', (L, y + H), (0, 0, 0, 0))
    for im, a, b in pose: fond.paste(im, (a, b))
    f = os.path.join(B, f'planche-{k}.webp'); fond.save(f, quality=80, method=6, exact=True, alpha_quality=90); total += os.path.getsize(f); print(os.path.basename(f), fond.size, len(lot), 'photos', os.path.getsize(f) // 1024, 'Ko')
open(os.path.join(B, 'rayons.json'), 'w').write(json.dumps(d, separators=(',', ':'))); print('total', total // 1024, 'Ko')
