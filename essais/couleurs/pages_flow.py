"""Pages de 9 (3×3) et de 12 (4×3) en pleine illustration : chaque carte doit aller avec sa voisine
de gauche (bord qui touche + même « monde ») et celle du dessus (même « monde »).
Réglé sur les 5 paires jugées réussies par Jérémie (4/12)."""
import json, os, sys, random
import numpy as np
from PIL import Image
import flow as F
R, P, B, E = F.R, F.P, F.B, F.AS.E
def bord(a, b):
    (_, _), (cd, _) = B[a]; (cg, _), _ = B[b]
    return np.linalg.norm(cd - cg, axis=1).mean()
class _Sim(dict):
    def __missing__(self, k): v = self[k] = float(E[k[0]] @ E[k[1]]); return v
SIM = _Sim()
def cout_h(a, b): return bord(a, b) - 40 * SIM[a, b]          # côte à côte
def cout_v(a, b): return -40 * SIM[a, b]                      # l'une sous l'autre (texte en bas : on ne compare pas les bords)
def total(g, L, C):
    s = 0
    for r in range(L):
        for c in range(C):
            if c: s += cout_h(g[r*C+c-1], g[r*C+c])
            if r: s += cout_v(g[(r-1)*C+c], g[r*C+c])
    return s
def nom(i): return R[i]['en'].split(' ')[0]
def page(graine, L, C, interdits):
    pool = [i for i in P if i not in interdits]
    g = [graine]
    for k in range(1, L*C):
        r, c = divmod(k, C)
        noms = {nom(x) for x in g}
        best = min((i for i in pool if i not in g and nom(i) not in noms),
                   key=lambda i: (cout_h(g[k-1], i) if c else 0) + (cout_v(g[k-C], i) if r else 0))
        g.append(best)
    s = total(g, L, C)
    for _ in range(3):  # petites améliorations : échanger deux cases, ou remplacer une carte
        for i in range(L*C):
            for j in range(i+1, L*C):
                h = g[:]; h[i], h[j] = h[j], h[i]
                t = total(h, L, C)
                if t < s: g, s = h, t
            for x in pool:
                if x in g or nom(x) in {nom(y) for y in g}: continue
                h = g[:]; h[i] = x; t = total(h, L, C)
                if t < s: g, s = h, t
    return g, s
if __name__ == '__main__':
    OUT = sys.argv[1]; random.seed(4)
    graines = random.sample(P, 40)
    res = {}
    for L, C, n in ((3, 3, 4), (3, 4, 3)):
        faits, pris = [], set()
        for gr in graines:
            if gr in pris: continue
            g, s = page(gr, L, C, pris)
            faits.append((s / (L*C), g)); pris |= set(g)
            if len(faits) == n + 3: break
        faits.sort()
        res[f'{C}x{L}'] = [[R[i]['id'] for i in g] for _, g in faits[:n]]
        W, Hh = 150, 210
        for k, (s, g) in enumerate(faits[:n]):
            im = Image.new('RGB', (C*W + 30, L*Hh + 30), '#14141a')
            for q, i in enumerate(g):
                r, c = divmod(q, C)
                im.paste(Image.open(os.path.join(F.ICI, 'vignettes', R[i]['id'] + '.jpg')).resize((W-6, Hh-6)), (15 + c*W + 3, 15 + r*Hh + 3))
            im.save(os.path.join(OUT, f'page-{C}x{L}-{k+1}.jpg'), quality=85)
    json.dump(res, open(os.path.join(F.ICI, 'pages-flow.json'), 'w'))
    print('ok')
