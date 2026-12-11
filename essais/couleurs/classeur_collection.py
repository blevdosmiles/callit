"""v34 : classeur rangé à partir d'une COLLECTION (exemple de ~60 cartes) : une page par monde, les cartes possédées
d'abord (gros bonus), les cases restantes = suggestions. Règles v16 + score de décor. Sortie JSON pour la maquette."""
import os, sys, json, random
os.environ.setdefault('K_FACTURE', '0')
import pages_un_element_v16 as U16
A, R, PF, V, T = U16.A, U16.R, U16.PF, U16.V, U16.T
EL = {k: U16.U.ELEMENTS[k] for k in ('foret', 'fleurs', 'glace', 'plage', 'feu', 'ciel')}
random.seed(7)
POOL = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and R[i]['id'] in A.RC.EL]
COLL = set()
for p in EL.values():
    top = [i for i in sorted(POOL, key=lambda i: -T.score(i, p))[:22]]
    COLL |= set(random.sample(top, 7))
COLL |= set(random.sample(POOL, 18))
def page(poids, L, C, pris):
    def cout(g): return U16.cout(g, L, C, poids) - 400 * sum(i in COLL for i in g)
    n = L * C
    mien = sorted((i for i in COLL if i not in pris and T.score(i, poids) > .05), key=lambda i: -T.score(i, poids))[:n]
    autres = [i for i in sorted(POOL, key=lambda i: -T.score(i, poids)) if i not in COLL and T.score(i, poids) > 0][:n + 8]
    g, vus = [], set()
    for i in mien + autres:
        if PF.nom(i) not in vus and len(g) < n: g.append(i); vus.add(PF.nom(i))
    res = [i for i in mien + autres if i not in g]; s = cout(g)
    for _ in range(5):
        mieux = False
        for a in range(n):
            for b in range(a + 1, n):
                t = g[:]; t[a], t[b] = t[b], t[a]; c = cout(t)
                if c < s: g, s, mieux = t, c, True
            for k, x in enumerate(res):
                if PF.nom(x) in {PF.nom(i) for j, i in enumerate(g) if j != a}: continue
                t = g[:]; t[a] = x; c = cout(t)
                if c < s: res[k] = g[a]; g, s, mieux = t, c, True
        if not mieux: break
    return g
out, pris = [], set()
for nom, p in EL.items():
    g = page(p, 3, 3, pris); pris |= {i for i in g if i in COLL}
    out.append({'theme': nom, 'cartes': [{'id': R[i]['id'], 'nom': R[i]['nom'], 'a': i in COLL, 'cote': R[i].get('cote'), 'set': R[i].get('set'), 'rar': R[i].get('rar')} for i in g]})
    print(nom, sum(i in COLL for i in g), [R[i]['nom'] + ('' if i in COLL else '*') for i in g], flush=True)
reste = [i for i in COLL if i not in pris]
print('collection', len(COLL), 'rangées', len(pris), 'hors pages', len(reste))
json.dump({'pages': out, 'reste': [R[i]['id'] for i in reste], 'n': len(COLL)}, open(sys.argv[1], 'w'), ensure_ascii=False)
