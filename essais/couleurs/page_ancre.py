"""v24 : une page autour d'une carte choisie (Soporifik IR de Tomokazu Komiya, demande de Jérémie 10/12).
La carte est au centre ; autour, d'abord les pleines illustrations du même illustrateur, puis les cartes
les plus proches de son style (empreinte d'image) ; placement par bords, couleurs et raccords (v16)."""
import os, sys, itertools, random
import numpy as np
from PIL import ImageDraw
os.environ.setdefault('K_FACTURE', '0')
import fleches as FL
P, V, R, RC = FL.P, FL.V, FL.R, FL.RC
PF, RG = P.PF, P.RG if hasattr(P, 'RG') else __import__('regles')
E = PF.E
PLEINE = V.STYLE | {'Ultra Rare'}  # pas les cartes dorées (Hyper rare)
def cout(g, L, C):
    s = 0
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        if c: s += -40 * V.rac(g[q-1], i) + PF.cout_h(g[q-1], i)
        if r: s += PF.cout_v(g[q-C], i)
    return s + RG.extra(g, L, C)
MEME_ARTISTE = os.environ.get('MEME_ARTISTE', '1') == '1'
def page(ancre, L, C):
    ill = R[ancre].get('ill'); n = L * C
    meme = [] if not MEME_ARTISTE else [i for i in range(len(R)) if R[i].get('ill') == ill and R[i].get('rar') in PLEINE and i != ancre and R[i]['id'] in RC.EL]
    m = E[[ancre] + meme].astype(float).mean(0)
    autres = sorted((i for i in RC.P if R[i]['id'] in RC.EL and R[i].get('rar') in V.STYLE and (R[i].get('ill') != ill or not MEME_ARTISTE) and i != ancre),
                    key=lambda i: -float(E[i] @ m))
    cand = (meme + [i for i in autres if PF.nom(i) not in {PF.nom(x) for x in meme}])[:n - 1]
    centre = (L // 2) * C + (C - 1) // 2
    g = cand[:centre] + [ancre] + cand[centre:]
    s = cout(g, L, C); libres = [q for q in range(n) if q != centre]
    for _ in range(6):
        mieux = False
        for a, b in itertools.combinations(libres, 2):
            h = g[:]; h[a], h[b] = h[b], h[a]; t = cout(h, L, C)
            if t < s: g, s, mieux = h, t, True
        if not mieux: break
    return g, ill
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    ancre = [i for i in range(len(R)) if R[i]['id'] == sys.argv[2]][0]
    for L, C in ((3, 3), (3, 4)):
        g, ill = page(ancre, L, C)
        f = os.path.join(OUT, f'{R[ancre]["en"]}-{C}x{L}.jpg')
        FL.dessiner(g, L, C, f'autour de {R[ancre]["nom"]}', f)
        print('   ', [(R[i]['en'], R[i].get('ill')) for i in g])
