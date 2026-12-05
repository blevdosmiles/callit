"""Forêt en étages (comme l'eau, 5/12) : haut = cime des arbres et ciel, milieu = sous-bois (feuillage),
bas = sol (herbe, fleurs, rochers). Mêmes critères : bords, couleurs, même monde, raccords + règles Cardian."""
import os, sys
import numpy as np
import pages_v16 as X
P, V, R, RC = X.P, X.V, X.R, X.P.RC
N = RC.NOMS
ix = lambda *n: [N.index(x) for x in n]
CIME, FEUIL, SOL = ix('blue sky', 'clouds', 'tree trunk and branches', 'green leaves and bushes'), ix('green leaves and bushes', 'tree trunk and branches'), ix('grass', 'flowers', 'rocks')
def mes(i):
    el = RC.EL[R[i]['id']]; h = el.shape[0]
    return dict(cime=float(np.isin(el[:h//3], CIME).mean()), ciel=float(np.isin(el[:h//3], ix('blue sky', 'clouds')).mean()),
                feuil=float(np.isin(el, FEUIL).mean()), sol=float(np.isin(el[2*h//3:], SOL).mean()))
FOR = [i for i in V.POOL if V.PM.score_monde(i, 'forêt') + V.part_el(i, 'forêt') >= .7]
MF = {i: mes(i) for i in FOR}
def f_haut(i): m = MF[i]; return 1.5 * m['cime'] + m['ciel'] - m['sol']
def f_milieu(i): m = MF[i]; return 1.5 * m['feuil'] - .5 * m['ciel'] - .5 * m['sol']
def f_bas(i): m = MF[i]; return 1.5 * m['sol'] - .5 * m['ciel'] - (3 if m['sol'] < .2 else 0)
P.EAUX[:] = FOR; P.RANG = (f_haut, f_milieu, f_bas)
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); print('forêt', len(FOR))
    pris = set()
    for L, C in ((3, 3), (3, 4)):
        g = P.page_complete(L, C, set())
        X.dessiner(g, L, C, 'forêt en étages', os.path.join(OUT, f'foret-etages-{C}x{L}.jpg'), ('cime', 'sous-bois', 'sol'))
