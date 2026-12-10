"""v21 : la forêt coupée en deux mondes plus serrés (Jérémie, 10/12 : seule la rangée « herbe » marchait) :
prairie (herbe, fleurs au sol, ciel clair) et sous-bois (feuillage, troncs, lumière filtrée). Flèches de raccord."""
import os, sys
import fleches as FL
V, R, RC, PM = FL.V, FL.R, FL.RC, FL.V.PM
PM.MONDES['prairie'] = ['herbe', 'fleurs']; V.ELM['prairie'] = ['grass', 'flowers']
PM.MONDES['sous-bois'] = ['forêt']; V.ELM['sous-bois'] = ['green leaves and bushes', 'tree trunk and branches']
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for m in ('prairie', 'sous-bois'):
        pris = set()
        for L, C in ((3, 3), (3, 4)):
            V.POOL = [i for i in RC.P if R[i]['id'] in RC.EL and R[i].get('rar') in V.STYLE and V.part_el(i, m) >= .35]
            g = V.page(m, L, C, set())
            FL.dessiner(g, L, C, m, os.path.join(OUT, f'{m}-{C}x{L}.jpg'))
