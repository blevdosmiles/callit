"""v23 : style = illustrateur (idée de Jérémie, 10/12). Chaque illustrateur a une « empreinte de style »
(moyenne des empreintes d'image de toutes ses cartes de la base). Une page = un monde, mais seulement
avec un illustrateur et ceux dont le style lui ressemble le plus ; puis bords, couleurs, raccords (v16)."""
import os, sys, collections
import numpy as np
os.environ.setdefault('K_FACTURE', '0')
import foret_sous_mondes as FS
FL, V, R, RC, PM = FS.FL, FS.V, FS.R, FS.RC, FS.PM
E = FL.P.PF.E
ILL = collections.defaultdict(list)
for i in range(len(R)):
    if R[i].get('ill') and R[i]['id'] in RC.EL: ILL[R[i]['ill']].append(i)
A = {a: (lambda m: m / np.linalg.norm(m))(E[ix].astype(float).mean(0)) for a, ix in ILL.items()}
def famille(seed, pool, n):  # l'illustrateur de départ, puis les plus proches en style jusqu'à avoir assez de cartes
    proches = sorted(A, key=lambda a: -float(A[a] @ A[seed]))
    fam, cartes = [], []
    for a in proches:
        c = [i for i in pool if R[i].get('ill') == a]
        if not c: continue
        fam.append(a); cartes += c
        if len({PF_nom(i) for i in cartes}) >= int(1.6 * n): break
    return fam, cartes
PF_nom = FL.P.PF.nom
def pool_monde(m):
    return [i for i in RC.P if R[i]['id'] in RC.EL and R[i].get('rar') in V.STYLE and V.part_el(i, m) >= .3
            and FS.etranger(i) <= .05 and R[i]['decors'].get('maison', 0) < .1]
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for m in ('prairie', 'sous-bois'):
        pool = pool_monde(m)
        cpt = collections.Counter(R[i].get('ill') for i in pool)
        for seed, _ in cpt.most_common(3):
            for L, C in ((3, 3),):
                fam, cartes = famille(seed, pool, L * C)
                V.POOL = cartes
                g = V.page(m, L, C, set())
                FL.dessiner(g, L, C, f'{m} · style {seed}', os.path.join(OUT, f'{m}-{seed.replace(" ", "_")}-{C}x{L}.jpg'))
                print('   artistes :', fam, '|', [R[i].get('ill') for i in g], flush=True)
