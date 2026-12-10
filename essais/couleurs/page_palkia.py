"""v31 : page autour du Palkia Originel V alt (damier, tons blancs) : voisines choisies par la COULEUR de la carte
(clair, peu saturé, proche de Palkia) + décor ville/ruines, puis placement v16 (page_ancre.cout)."""
import os, sys, itertools
import numpy as np
os.environ.setdefault('K_FACTURE', '0')
import page_ancre as A
R, PF, V, RG, FL = A.R, A.PF, A.V, A.RG, A.FL
def proche(ancre, n):
    c0 = RG.traits(ancre)['coul']
    def d(i):
        c = RG.traits(i)['coul']; dec = R[i]['decors']
        return float(np.linalg.norm(c - c0)) - 25 * (dec.get('ville', 0) + dec.get('ruines', 0)) + 15 * dec.get('feu', 0)
    cand = sorted((i for i in A.RC.P if R[i].get('rar') in V.STYLE and i != ancre), key=d)
    out, vus = [], {PF.nom(ancre)}
    for i in cand:
        if PF.nom(i) not in vus: out.append(i); vus.add(PF.nom(i))
        if len(out) == n: return out
def page(ancre, L, C):
    n = L * C; cand = proche(ancre, n - 1); centre = (L // 2) * C + (C - 1) // 2
    g = cand[:centre] + [ancre] + cand[centre:]; s = A.cout(g, L, C); libres = [q for q in range(n) if q != centre]
    for _ in range(6):
        mieux = False
        for a, b in itertools.combinations(libres, 2):
            h = g[:]; h[a], h[b] = h[b], h[a]; t = A.cout(h, L, C)
            if t < s: g, s, mieux = h, t, True
        if not mieux: break
    return g
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    ancre = [i for i in range(len(R)) if R[i]['id'] == 'swsh10-167'][0]
    for L, C in ((3, 3), (3, 4)):
        g = page(ancre, L, C); FL.dessiner(g, L, C, 'Palkia damier, couleurs claires', os.path.join(OUT, f'palkia-couleurs-{C}x{L}.jpg'))
