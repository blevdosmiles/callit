"""v30 : une page (9 ou 12) par élément (demande de Jérémie 10/12), AR/SIR seulement :
cartes du même décor, placées par bords qui se touchent + même monde, échanges avec la réserve pour améliorer."""
import os, sys
os.environ.setdefault('K_FACTURE', '0')
import pages_elements as PE
from PIL import Image
T, R, PF, V, A, h = PE.T, PE.R, PE.PF, PE.V, PE.A, PE.h
ELEMENTS = {'feu': {'feu': 1, 'montagne': .3}, 'glace': {'neige': 1}, 'orage': {'tempête': 1, 'nuit': .2},
            'ciel': {'ciel': 1}, 'foret': {'forêt': 1}, 'eau': {"sous l'eau": 1, 'mer': .5},
            'fleurs': {'fleurs': 1}, 'plage': {'plage': 1, 'mer': .3}, 'nuit': {'nuit': 1}}
def cout(g, C, poids):
    s = 0
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        if c: s += h(g[q-1], i)
        if r: s += .3 * PF.cout_v(g[q-C], i)
        s -= 30 * T.score(i, poids)
    return s
def page(poids, C):
    n = 3 * C
    pool = [i for i in A.RC.P if R[i].get('rar') in V.STYLE]
    pool = [i for i in sorted(pool, key=lambda i: -T.score(i, poids)) if T.score(i, poids) > 0][:n + 10]
    g, vus = [], set()
    for i in pool:
        if PF.nom(i) not in vus and len(g) < n: g.append(i); vus.add(PF.nom(i))
    res = [i for i in pool if i not in g]
    s = cout(g, C, poids)
    for _ in range(6):
        mieux = False
        for a in range(n):
            for b in range(a + 1, n):
                t = g[:]; t[a], t[b] = t[b], t[a]; c = cout(t, C, poids)
                if c < s: g, s, mieux = t, c, True
            for k, x in enumerate(res):
                if PF.nom(x) in {PF.nom(i) for j, i in enumerate(g) if j != a}: continue
                t = g[:]; t[a] = x; c = cout(t, C, poids)
                if c < s: res[k] = g[a]; g, s, mieux = t, c, True
        if not mieux: break
    return g, len(pool)
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); W, H, m = 260, 363, 10
    for nom, poids in ELEMENTS.items():
        for C in (3, 4):
            g, np_ = page(poids, C)
            im = Image.new('RGB', (C*W + (C+1)*m, 3*H + 4*m), (20, 20, 26))
            for q, i in enumerate(g):
                r, c = divmod(q, C)
                im.paste(Image.open(os.path.join(A.RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W, H), Image.LANCZOS), (m + c*(W+m), m + r*(H+m)))
            im.save(os.path.join(OUT, f'{nom}-{C}x3.jpg'), quality=88)
            print(nom, C, np_, [R[i]['en'] for i in g], flush=True)
