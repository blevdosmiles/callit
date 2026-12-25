#!/usr/bin/env python3
"""Réunit les photos des produits de boutique3d/rayons.json en quelques grandes images (boutique3d/planche-N.webp, une par coin de
la boutique) : une dizaine de fichiers légers au lieu de 200 photos. Ajoute dans rayons.json la place de chacun : c = [image, x, y, largeur].
    python3 outils/boutique-3d/planches.py"""
import glob, json, os
import numpy as np
from PIL import Image, ImageFilter

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); B = os.path.join(R, 'boutique3d')
H, L, M = 256, 2048, 2  # hauteur d'une photo, largeur d'une planche, marge
COINS = [['table', 'displays', 'bundles'], ['etb'], ['tins', 'upc', 'coffrets', 'tins2'], ['boosters'], ['vitrine', 'anciens', 'decks']]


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


def nettoyer(im, fu):
    """Le côté de la boîte : les coins blancs laissés par le redressement prennent la couleur du reste de la même ligne."""
    px = np.asarray(im.convert('RGB')).copy(); d = int(round(px.shape[1] * fu)); cote = px[:, d:].astype(np.int16)
    if cote.shape[1] < 12: return im
    blanc = cote.min(2) > 226; part = blanc.mean()
    if not .02 < part < .6: return im
    ok = ~blanc & (np.arange(cote.shape[1]) > cote.shape[1] * .12)[None]; tout = np.median(cote[ok], 0) if ok.any() else np.array([60, 60, 60])
    for y in range(cote.shape[0]):
        if blanc[y].any(): cote[y][blanc[y]] = np.median(cote[y][ok[y]], 0) if ok[y].sum() > 6 else tout
    px[:, d:] = cote; return Image.fromarray(px)


d = json.load(open(os.path.join(B, 'rayons.json'))); P = d['p']; vus = set(); total = 0
for f in glob.glob(os.path.join(B, 'planche-*.webp')): os.remove(f)
for k, coin in enumerate(COINS):
    lot = [i for r in coin for i in dict.fromkeys(map(str, d['r'][r])) if i not in vus and not vus.add(i)]; pose, x, y = [], 0, 0
    for i in lot:
        p = P[i]; im = Image.open(os.path.join(R, 'salle3d/boites', p['f'] + '.webp'))
        im = detourer(im.convert('RGBA')) if p['m'] == 'd' else nettoyer(im.convert('RGB'), p['ra'] / (p['ra'] + p['rc'])) if p['rc'] else im.convert('RGB')
        w = min(384, max(90, round(im.width * H / im.height))); im = im.resize((w, H), Image.LANCZOS)
        if x + w > L: x = 0; y += H + M
        pose.append((im, x, y)); p['c'] = [k, x, y, w]; x += w + M
    fond = Image.new('RGBA', (L, y + H), (0, 0, 0, 0))
    for im, a, b in pose: fond.paste(im, (a, b))
    f = os.path.join(B, f'planche-{k}.webp'); fond.save(f, quality=80, method=6, exact=True, alpha_quality=90); total += os.path.getsize(f); print(os.path.basename(f), fond.size, len(lot), 'photos', os.path.getsize(f) // 1024, 'Ko')
open(os.path.join(B, 'rayons.json'), 'w').write(json.dumps(d, separators=(',', ':'))); print('total', total // 1024, 'Ko')
