"""v33 : une page par élément, mais les cartes doivent avoir le même MÉLANGE d'éléments (profil des 20 décors),
pas seulement l'élément de la page (Jérémie 11/12) ; + même genre (réaliste, fantaisie…) si genres.json existe.
Règles v16 gardées (page_ancre.cout) + flèches multiples."""
import os, sys, json
import numpy as np
os.environ.setdefault('K_FACTURE', '0')
import pages_un_element_v16 as U16
A, R, PF, V, FL, T = U16.A, U16.R, U16.PF, U16.V, U16.FL, U16.T
DEC = list(R[0]['decors'])
def prof(i):
    v = np.array([R[i]['decors'].get(k, 0) for k in DEC], float); return v / (np.linalg.norm(v) + 1e-9)
GF = os.path.join(A.RC.ICI, 'genres.json')
G = json.load(open(GF)) if os.path.exists(GF) else None
if G:  # « épique » l'emporte presque partout : on centre et réduit chaque genre, puis on compare les profils
    _M = np.array(list(G['cartes'].values())); _mu, _sd = _M.mean(0), _M.std(0) + 1e-9
    GZ = {k: (np.array(v) - _mu) / _sd for k, v in G['cartes'].items()}
    GZ = {k: v / (np.linalg.norm(v) + 1e-9) for k, v in GZ.items()}
def genre(i):
    return GZ.get(R[i]['id']) if G else None
K_PROF, K_GEN = float(os.environ.get('K_PROF', 40)), float(os.environ.get('K_GEN', 40))
def cout(g, L, C, poids):
    s = U16.cout(g, L, C, poids)
    P = np.array([prof(i) for i in g]); m = P.mean(0); m /= np.linalg.norm(m)
    s -= K_PROF * float((P @ m).mean() + (P @ m).min())  # tout le mélange, et la carte la plus à part
    Gs = [genre(i) for i in g]
    if G and all(x is not None for x in Gs):
        Gs = np.array(Gs); gm = Gs.mean(0)
        gm /= np.linalg.norm(gm) + 1e-9; s -= K_GEN * float((Gs @ gm).mean() + (Gs @ gm).min())
    return s
U16.cout_page = cout
def page(poids, L, C):
    n = L * C
    pool = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and R[i]['id'] in A.RC.EL]
    pool = [i for i in sorted(pool, key=lambda i: -T.score(i, poids)) if T.score(i, poids) > 0][:n + 14]
    g, vus = [], set()
    for i in pool:
        if PF.nom(i) not in vus and len(g) < n: g.append(i); vus.add(PF.nom(i))
    res = [i for i in pool if i not in g]; s = cout(g, L, C, poids)
    for _ in range(6):
        mieux = False
        for a in range(n):
            for b in range(a + 1, n):
                t = g[:]; t[a], t[b] = t[b], t[a]; c = cout(t, L, C, poids)
                if c < s: g, s, mieux = t, c, True
            for k, x in enumerate(res):
                if PF.nom(x) in {PF.nom(i) for j, i in enumerate(g) if j != a}: continue
                t = g[:]; t[a] = x; c = cout(t, L, C, poids)
                if c < s: res[k] = g[a]; g, s, mieux = t, c, True
        if not mieux: break
    return g
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); seuls = sys.argv[2:] or [e for e in U16.U.ELEMENTS if e != 'eau']
    for nom in seuls:
        for L, C in ((3, 3), (3, 4)):
            FL.dessiner(page(U16.U.ELEMENTS[nom], L, C), L, C, nom + (' + genre' if G else ''), os.path.join(OUT, f'{nom}-{C}x{L}.jpg'))
