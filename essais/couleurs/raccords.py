"""Raccords par éléments : chaque bord (gauche/droit) devient une suite d'éléments de haut en bas
(ex. ciel, ciel, nuage, eau, eau). Deux cartes se raccordent si, à la même hauteur, c'est le même
élément de décor des deux côtés (le Pokémon et les personnes ne comptent pas)."""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw
import pages_monde as PM
R, P = PM.R, PM.P
ICI = PM.PF.F.ICI
import glob
_F = [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, 'elements', 'elements-*.npz')))]  # 12 morceaux (le fichier entier dépasse 100 Mo)
D = {'logits': np.concatenate([f['logits'] for f in _F]), 'ids': np.concatenate([f['ids'] for f in _F]), 'noms': _F[0]['noms']} if _F else np.load(os.path.join(ICI, 'elements.npz'))
NOMS = list(D['noms']); IDX = {i: k for k, i in enumerate(D['ids'])}
FR = ['ciel', 'nuages', 'ciel de nuit', 'eau', 'herbe', 'feuillage', 'arbres', 'fleurs', 'rochers', 'sable', 'neige', 'feu', 'bâtiments', 'intérieur', 'Pokémon', 'personne']
SUJET = {NOMS.index('a pokemon creature'), NOMS.index('a person')}
def carte_el(cid):
    lg = D['logits'][IDX[cid]].astype(float)
    el = lg.argmax(0); el[lg.max(0) < -1.0] = -1  # -1 : rien de sûr
    return el
EL = {R[i]['id']: carte_el(R[i]['id']) for i in P if R[i]['id'] in IDX}
def bord(cid, cote):
    el = EL[cid]; col = el[:, :3] if cote == 'g' else el[:, -3:]
    out = []
    for ligne in col:
        v = [x for x in ligne if x >= 0 and x not in SUJET]
        out.append(max(set(v), key=v.count) if v else -1)
    return np.array(out)
def raccord(a, b):  # part de la hauteur où le même élément de décor continue (0 à 1)
    if R[a]['id'] not in EL or R[b]['id'] not in EL: return 0.
    da, gb = bord(R[a]['id'], 'd'), bord(R[b]['id'], 'g')
    ok = (da == gb) & (da >= 0)
    return float(ok.mean())
def cout(g, L, C):
    s = 0
    for r in range(L):
        for c in range(C):
            if c: s += -30 * raccord(g[r*C+c-1], g[r*C+c]) + PM.PF.cout_h(g[r*C+c-1], g[r*C+c])
            if r: s += PM.PF.cout_v(g[(r-1)*C+c], g[r*C+c])
    return s
def ranger(g, L, C):
    s = cout(g, L, C)
    for _ in range(5):
        for i in range(len(g)):
            for j in range(i+1, len(g)):
                h = g[:]; h[i], h[j] = h[j], h[i]; t = cout(h, L, C)
                if t < s: g, s = h, t
    return g
COUL = np.array([(120,180,255),(235,235,245),(40,40,110),(30,110,230),(110,200,60),(30,130,40),(120,80,40),(255,120,200),(130,130,130),(230,200,120),(200,240,255),(255,90,20),(180,150,120),(200,170,140),(0,0,0),(0,0,0)])
def vignette_bords(cid, W, H):  # la carte + une bande de couleur sur chaque bord = élément trouvé
    v = Image.open(os.path.join(ICI, 'vignettes', cid + '.jpg')).convert('RGB').resize((W, H)); d = ImageDraw.Draw(v)
    y0, y1 = int(H*.10), int(H*.47)
    for cote, x in (('g', 0), ('d', W - 7)):
        b = bord(cid, cote)
        for k, e in enumerate(b):
            if e < 0: continue
            ya = y0 + k * (y1 - y0) / len(b); d.rectangle([x, ya, x + 6, ya + (y1 - y0) / len(b)], fill=tuple(COUL[e]))
    return v
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); W, H = 180, 252
    for m, L, C in (('forêt', 3, 3), ('eau', 3, 3), ('ciel', 3, 3), ('forêt', 3, 4), ('eau', 3, 4)):
        g = PM.choisir(m, L*C, set())
        if not g: continue
        g = ranger(g, L, C)
        im = Image.new('RGB', (C*W + 30, L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
        for q, i in enumerate(g):
            r, c = divmod(q, C)
            im.paste(vignette_bords(R[i]['id'], W - 4, H - 4), (15 + c*W + 2, 45 + r*H + 2))
        n = sum(raccord(g[r*C+c-1], g[r*C+c]) >= .5 for r in range(L) for c in range(1, C))
        d.text((18, 14), f'{m} {C}x{L} : {n} raccords sur {L*(C-1)}', fill='white')
        im.save(os.path.join(OUT, f'{m}-{C}x{L}.jpg'), quality=85); print(m, C, L, n)
    # légende
    lg = Image.new('RGB', (900, 60), 'white'); d = ImageDraw.Draw(lg)
    for k, n in enumerate(FR[:14]):
        x = 10 + (k % 7) * 125; y = 8 + (k // 7) * 26
        d.rectangle([x, y, x + 16, y + 16], fill=tuple(COUL[k])); d.text((x + 22, y + 2), n, fill='black')
    lg.save(os.path.join(OUT, 'legende.png'))
