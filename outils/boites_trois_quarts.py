#!/usr/bin/env python3
"""Les boîtes de trois quarts de « Par collection » (boites34/<set>.webp, app/tuiles-set.js), dessinées une fois en grand puis réduites :
inclinées par le navigateur, leurs bords étaient crénelés (01/01/2027).
  python3 outils/boites_trois_quarts.py            les boîtes qui manquent
  python3 outils/boites_trois_quarts.py swsh7 …    refaire celles-là (« tout » : toutes)
Une nouvelle collection : ajouter son produit dans BOITES (numéro de data/sealed.json, sa photo découpée par boites_salle.py), puis lancer.
Demande opencv-python-headless, numpy et Pillow, comme boites_salle.py."""
import json, os, re, sys
from math import cos, radians, sin
import numpy as np
from PIL import Image
import boites_salle as salle

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SORTIE = os.path.join(ICI, 'boites34')
COTE, GRAND = 264, 4   # côté de l'image (88 px à l'écran, trois fois plus fin), et de combien on dessine plus grand
# Collection : l'ETB, sinon la display, sinon un autre coffret
BOITES = {
  '30th': 895551, 'base1': 271824, 'base2': 271931, 'base3': 271924, 'base4': 271890, 'base5': 271941, 'bw1': 271891, 'bw10': 271898, 'bw11': 271895,
  'bw2': 271894, 'bw3': 271897, 'bw4': 271896, 'bw5': 271892, 'bw6': 271893, 'bw7': 271886, 'bw8': 271899, 'bw9': 271946, 'cel25': 570895,
  'col1': 271887, 'det1': 371783, 'dp1': 271900, 'dp2': 271904, 'dp3': 271905, 'dp4': 271901, 'dp5': 271903, 'dp6': 271902, 'dp7': 271906,
  'ecard1': 286572, 'ecard3': 286576, 'ex1': 271918, 'ex10': 271922, 'ex11': 271908, 'ex12': 271916, 'ex13': 271915, 'ex14': 271907, 'ex15': 271911,
  'ex16': 271917, 'ex2': 271919, 'ex3': 271910, 'ex4': 271920, 'ex5': 271914, 'ex6': 271913, 'ex7': 271921, 'ex8': 271909, 'ex9': 271912,
  'g1': 293302, 'gym1': 271926, 'gym2': 271925, 'hgss2': 271929, 'hgss3': 271928, 'hgss4': 271927, 'lc': 271888, 'me01': 834830, 'me02': 846744,
  'me02.5': 860574, 'me03': 865406, 'me04': 877294, 'me05': 885542, 'me06': 903955, 'mfb': 721852, 'neo1': 271934, 'neo2': 286567, 'neo4': 271932,
  'pl1': 271936, 'pl2': 271938, 'pl3': 271939, 'pl4': 271937, 'si1': 369560, 'sm1': 294124, 'sm10': 370619, 'sm11': 377493, 'sm115': 381198,
  'sm12': 398434, 'sm2': 296849, 'sm3': 298775, 'sm3.5': 301162, 'sm4': 301168, 'sm5': 315121, 'sm6': 316134, 'sm7': 357062, 'sm7.5': 361540,
  'sm8': 363266, 'sm9': 366885, 'sv01': 692101, 'sv02': 703175, 'sv03': 715464, 'sv03.5': 719691, 'sv04': 728727, 'sv04.5': 745548, 'sv05': 750410,
  'sv06': 761229, 'sv06.5': 770958, 'sv07': 776336, 'sv08': 784963, 'sv08.5': 798930, 'sv09': 805593, 'sv10': 818585, 'sv10.5b': 824088,
  'sv10.5w': 824089, 'swsh1': 427146, 'swsh10': 611359, 'swsh10.5': 653709, 'swsh11': 666150, 'swsh12': 672338, 'swsh12.5': 683009, 'swsh2': 453283,
  'swsh3': 462229, 'swsh3.5': 488304, 'swsh4': 494499, 'swsh4.5': 526120, 'swsh5': 527430, 'swsh6': 557971, 'swsh7': 568765, 'swsh8': 574593,
  'swsh9': 583510, 'xy10': 289044, 'xy11': 290088, 'xy12': 293332, 'xy2': 271943, 'xy3': 286948, 'xy4': 286949, 'xy5': 271945, 'xy6': 286952,
  'xy7': 286947, 'xy8': 285575, 'xy9': 287836,
}

def projeter(x, y, z, loin=6.0):   # tournée de 32° et vue un peu d'en haut
    a, b = radians(-32), radians(-8); x, z = x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a); y, z = y * cos(b) - z * sin(b), y * sin(b) + z * cos(b)
    f = loin / (loin - z); return x * f, y * f

def perspective(vers, de):
    A, B = [], []
    for (x, y), (u, v) in zip(vers, de):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    return tuple(np.linalg.solve(np.array(A, float), np.array(B, float)))

def boite(im, ra, rc, etb):   # l'avant et le côté de la photo, remontés en volume
    h = im.height; w = min(im.width, round(h * ra)); avant = im.crop((2, 2, w - 2, h - 2))
    if rc: cote = im.crop((w + round((im.width - w) * .07), 2, im.width - 4, h - 4)); prof = rc
    else: cote = avant.crop((avant.width - 6, 0, avant.width - 2, avant.height)); prof = .45 if etb else .1
    px = np.array(cote.resize((max(cote.width, 8), cote.height))).astype(float); px[..., :3] *= .78; cote = Image.fromarray(px.astype('uint8'))   # le côté est à l'ombre
    x, y, z = ra / 2, .5, prof / 2
    F = [projeter(*p) for p in ((-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z))]; C = [projeter(*p) for p in ((x, -y, z), (x, -y, -z), (x, y, -z), (x, y, z))]
    P = np.array(F + C); mn = P.min(0); etendue = P.max(0) - mn; k = COTE * GRAND / etendue.max(); taille = tuple(int(round(q * k)) for q in etendue)
    o = Image.new('RGBA', taille)
    for face, coins in ((cote, C), (avant, F)):
        g = face.resize((face.width * 2, face.height * 2), Image.LANCZOS)
        o.alpha_composite(g.transform(taille, Image.PERSPECTIVE, perspective([((a - mn[0]) * k, (b - mn[1]) * k) for a, b in coins], [(0, 0), (g.width, 0), (g.width, g.height), (0, g.height)]), Image.BICUBIC))
    return o

def photo(v, nom):
    # Une photo déjà prise de trois quarts. boites_salle.py en redresse certaines pour la boutique 3D (5e valeur) : ici elles
    # paraissaient aplaties, on repart de la photo d'origine
    dossier = salle.SORTIE
    if len(v) > 4:
        garde = salle.SORTIE, salle.plier; dossier = os.path.join(salle.CACHE, 'entieres'); os.makedirs(dossier, exist_ok=True); os.makedirs(os.path.join(salle.CACHE, 'photos'), exist_ok=True)
        salle.SORTIE, salle.plier = dossier, lambda im: (im, 0)
        try: v = salle.fabriquer(int(re.match(r'\d+', v[0])[0]), nom, 1)
        finally: salle.SORTIE, salle.plier = garde
        if not v: sys.exit('photo introuvable : ' + nom)
    return Image.open(os.path.join(dossier, v[0] + '.webp')).convert('RGBA')

def dessiner(sid, p, noms):
    v, nom = p[str(BOITES[sid])], noms[BOITES[sid]]
    if v[3] == 'b': im = boite(Image.open(os.path.join(salle.SORTIE, v[0] + '.webp')).convert('RGBA'), v[1], v[2], 'Trainer Box' in nom)
    else: im = photo(v, nom); im = im.crop(im.getbbox())
    k = COTE / max(im.size); im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS).save(os.path.join(SORTIE, sid + '.webp'), quality=84, method=6)

if __name__ == '__main__':
    os.makedirs(SORTIE, exist_ok=True)
    p = json.load(open(os.path.join(ICI, 'salle3d', 'boites', 'index.json'), encoding='utf-8'))['p']; noms = {i[0]: i[1] for i in json.load(open(os.path.join(ICI, 'data', 'sealed.json'), encoding='utf-8'))['items']}
    faire = list(BOITES) if sys.argv[1:] == ['tout'] else sys.argv[1:] or [s for s in BOITES if not os.path.exists(os.path.join(SORTIE, s + '.webp'))]
    for s in faire: dessiner(s, p, noms)
    # La liste que lit l'appli suit le dossier
    f = os.path.join(ICI, 'app', 'tuiles-set.js'); js = open(f, encoding='utf-8').read(); ids = ' '.join(sorted(n[:-5] for n in os.listdir(SORTIE) if n.endswith('.webp')))
    open(f, 'w', encoding='utf-8').write(re.sub(r"(const TUILE_BOITES = new Set\(')[^']*", lambda m: m[1] + ids, js))
    print(len(faire), 'boîtes dessinées,', len(ids.split()), 'en tout')
