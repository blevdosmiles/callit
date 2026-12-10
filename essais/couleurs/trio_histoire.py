"""v27 : une ligne par bête légendaire (demande de Jérémie 10/12) : la carte Galerie de Zénith au milieu de sa ligne,
autour des pleines illustrations (IR/SIR) du même décor ; ordre dans la ligne par bords et couleurs (v16)."""
import os, sys, itertools
os.environ.setdefault('K_FACTURE', '0')
import page_ancre as A
from PIL import Image, ImageDraw
R, PF, V = A.R, A.PF, A.V
LIGNES = [('Entei', 'trio/swsh12.5-GG36.jpg', {'feu': 1, 'montagne': .4}),
          ('Suicune', 'trio/swsh12.5-GG38.jpg', {'neige': 1}),
          ('Raikou', 'trio/swsh12.5-GG41.jpg', {'tempête': 1, 'nuit': .2})]
CIBLES = ['feu', 'neige', 'tempête', "sous l'eau", 'mer', 'forêt', 'fleurs', 'ville', 'maison', 'plage', 'désert']
def score(i, poids):
    d = R[i]['decors']; s = sum(w * d.get(k, 0) for k, w in poids.items())
    autre = max(d.get(k, 0) for k in CIBLES if k not in poids)
    return s - autre
def ligne(poids, k, pris, dessus):
    cand = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and PF.nom(i) not in pris]
    cand = sorted(cand, key=lambda i: -score(i, poids))[:10]
    best = None
    for ch in itertools.permutations(cand, k):
        if len({PF.nom(i) for i in ch}) < k: continue
        c = sum(PF.cout_h(ch[j], ch[j+1]) for j in range(k-1) if not (j+1 == k//2 + (0 if k % 2 else 0) and False))
        c += sum(PF.cout_v(dessus[j], ch[j]) for j in range(k) if dessus and dessus[j] is not None)
        c -= 60 * sum(score(i, poids) for i in ch)
        if best is None or c < best[0]: best = (c, ch)
    return list(best[1])
def page(C):
    W, H, m = 260, 363, 10; k = C - 1; pos = 1  # la bête en 2e colonne
    im = Image.new('RGB', (C*W + (C+1)*m, 3*H + 4*m), (20, 20, 26)); pris, dessus, noms = set(), None, []
    for r, (bete, f, poids) in enumerate(LIGNES):
        ch = ligne(poids, k, pris, dessus); pris |= {PF.nom(i) for i in ch}
        row = ch[:pos] + [None] + ch[pos:]; dessus = row
        noms.append([R[i]['en'] if i is not None else bete + ' V (GG)' for i in row])
        for c, i in enumerate(row):
            src = f if i is None else os.path.join(A.RC.ICI, 'vignettes', R[i]['id'] + '.jpg')
            im.paste(Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS), (m + c*(W+m), m + r*(H+m)))
    return im, noms
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for C in (3, 4):
        im, noms = page(C); im.save(os.path.join(OUT, f'trio-histoire-{C}x3.jpg'), quality=88); print(C, noms)
