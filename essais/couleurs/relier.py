"""Pages « même décor + lignes qui se suivent » : on prend un monde (pages_monde), puis on place les cartes
pour que les lignes du décor qui sortent à droite d'une carte rentrent à la même hauteur dans la suivante."""
import json, os, sys, pickle
import numpy as np
from PIL import Image, ImageDraw
import pages_monde as PM, zones as Z
R, P = PM.R, PM.P
CACHE = os.path.join(PM.PF.F.ICI, 'zones-cache.pkl')
EMP = pickle.load(open(CACHE, 'rb')) if os.path.exists(CACHE) else {}
for i in P:
    if R[i]['id'] not in EMP:
        t, box, _ = Z.empreinte(os.path.join(Z.ICI, 'vignettes', R[i]['id'] + '.jpg'))
        EMP[R[i]['id']] = (t, box)
pickle.dump(EMP, open(CACHE, 'wb'))
def sorties(i, cote):  # hauteurs où une ligne du décor touche le bord gauche (g) ou droit (d)
    t, _ = EMP[R[i]['id']]
    return [y for tr in t for x, y in tr if (x < .04 if cote == 'g' else x > .96)]
def lien(a, b):  # 0 = une ligne continue d'une carte à l'autre ; 1 = rien ne se suit
    ya, yb = sorties(a, 'd'), sorties(b, 'g')
    if not ya or not yb: return 1.
    return min(1., min(abs(p - q) for p in ya for q in yb) / .08)
def cout(g, L, C):
    s = 0
    for r in range(L):
        for c in range(1, C):
            a, b = g[r*C+c-1], g[r*C+c]
            s += 25 * lien(a, b) + PM.PF.cout_h(a, b)
        for c in range(C):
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
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); W, Hh = 180, 252
    for m, L, C in (('forêt', 3, 3), ('eau', 3, 3), ('forêt', 3, 4), ('eau', 3, 4), ('feu', 3, 3)):
        g = PM.choisir(m, L*C, set())
        if not g: continue
        g = ranger(g, L, C)
        im = Image.new('RGB', (C*W + 30, L*Hh + 60), '#14141a'); d = ImageDraw.Draw(im)
        for q, i in enumerate(g):
            r, c = divmod(q, C)
            v = Image.open(os.path.join(Z.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB')
            t, box = EMP[R[i]['id']]
            arr = np.asarray(v).copy(); Z.dessiner(arr, t, box, '/tmp/_v.jpg'); v = Image.open('/tmp/_v.jpg')
            im.paste(v.resize((W-4, Hh-4)), (15 + c*W + 2, 45 + r*Hh + 2))
        n = sum(lien(g[r*C+c-1], g[r*C+c]) < .5 for r in range(L) for c in range(1, C))
        d.text((18, 14), f'{m} · {C}x{L} · {n} raccords sur {L*(C-1)}', fill='white')
        im.save(os.path.join(OUT, f'{m}-{C}x{L}.jpg'), quality=85)
        print(m, C, L, n, L*(C-1))
