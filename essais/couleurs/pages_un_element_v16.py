"""v32 : une page par élément AVEC les règles v16 (bords + couleurs + même monde + raccords + clarté qui descend,
décor dans les coins, carte qui ressort) et les flèches de raccord. L'eau reprend la page v20 (profondeur)."""
import os, sys
os.environ.setdefault('K_FACTURE', '0')
import pages_un_element as U
import page_ancre as A
R, PF, V, FL, T = A.R, A.PF, A.V, A.FL, U.T
def cout(g, L, C, poids): return A.cout(g, L, C) - 60 * sum(T.score(i, poids) for i in g)
def page(poids, L, C):
    n = L * C
    pool = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and R[i]['id'] in A.RC.EL]
    pool = [i for i in sorted(pool, key=lambda i: -T.score(i, poids)) if T.score(i, poids) > 0][:n + 10]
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
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for nom, poids in U.ELEMENTS.items():
        if nom == 'eau': continue
        for L, C in ((3, 3), (3, 4)):
            FL.dessiner(page(poids, L, C), L, C, nom, os.path.join(OUT, f'{nom}-{C}x{L}.jpg'))
