"""v28 : comme v27, mais chaque ligne doit SE SUIVRE : bords qui se touchent (couleurs ligne par ligne, comme flow.py),
calculés aussi sur les cartes Galerie de Zénith, + même monde (empreinte) entre cartes voisines."""
import os, sys, itertools
import numpy as np
os.environ.setdefault('K_FACTURE', '0')
import trio_histoire as T
import regles as RG
K_RES = float(os.environ.get('K_RES', 0))
import flow as F
from PIL import Image
R, PF, V, A = T.R, T.PF, T.V, T.A
def bords_img(path):
    im = Image.open(path).convert('RGB').resize((260, 363), Image.LANCZOS)
    w, h = im.size; zone = im.crop((0, int(h*.11), w, int(h*.58))).resize((w, F.H))
    a = F.lab_img(np.asarray(zone).astype(float))
    return a[:, int(w*.055):int(w*.085)].mean(1), a[:, int(w*.915):int(w*.945)].mean(1)
K_DEC = float(os.environ.get("K_DEC", 30))
BD = {}
def bd(x):
    if x not in BD:
        BD[x] = bords_img(x if isinstance(x, str) else os.path.join(A.RC.ICI, 'vignettes', R[x]['id'] + '.jpg'))
    return BD[x]
def h(a, b):  # a à gauche de b
    c = float(np.linalg.norm(bd(a)[1] - bd(b)[0], axis=1).mean())
    if not isinstance(a, str) and not isinstance(b, str): c -= 40 * PF.SIM[a, b] if hasattr(PF, 'SIM') else 0
    return c
def ligne(f, poids, C, pris, dessus):
    cand = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and PF.nom(i) not in pris]
    cand = [i for i in sorted(cand, key=lambda i: -T.score(i, poids))[:int(os.environ.get("NCAND", 25))] if T.score(i, poids) > 0]
    best = None
    pos_ok = (1,) if C == 3 else (1, 2)
    for ch in itertools.permutations(cand, C - 1):
        if len({PF.nom(i) for i in ch}) < C - 1: continue
        dec = sum(T.score(i, poids) for i in ch)
        res = RG.ressort(list(ch))[1] if K_RES else 0
        v = sum(PF.cout_v(dessus[j], ch[j]) for j in range(C-1) if dessus and not isinstance(dessus[j], str)) if dessus else 0
        for p in pos_ok:
            row = list(ch[:p]) + [f] + list(ch[p:])
            c = sum(h(row[j], row[j+1]) for j in range(C-1)) - K_DEC * dec + .3 * v + K_RES * res
            if best is None or c < best[0]: best = (c, row)
    return best[1]
def page(C):
    W, Hh, m = 260, 363, 10
    im = Image.new('RGB', (C*W + (C+1)*m, 3*Hh + 4*m), (20, 20, 26)); pris, dessus, noms = set(), None, []
    for r, (bete, f, poids) in enumerate(T.LIGNES):
        row = ligne(f, poids, C, pris, dessus); dessus = row
        pris |= {PF.nom(i) for i in row if not isinstance(i, str)}
        noms.append([bete + ' GG' if isinstance(i, str) else R[i]['en'] for i in row])
        noms[-1].append([round(h(row[j], row[j+1]), 1) for j in range(C-1)])
        for c, i in enumerate(row):
            src = i if isinstance(i, str) else os.path.join(A.RC.ICI, 'vignettes', R[i]['id'] + '.jpg')
            im.paste(Image.open(src).convert('RGB').resize((W, Hh), Image.LANCZOS), (m + c*(W+m), m + r*(Hh+m)))
    return im, noms
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for C in (3, 4):
        im, noms = page(C); im.save(os.path.join(OUT, f'trio-suite-{C}x3.jpg'), quality=88)
        for n in noms: print(C, n)
