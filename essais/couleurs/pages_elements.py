"""v29 : pages « plusieurs éléments », une ligne par élément (demande de Jérémie 10/12), AR/SIR seulement.
Chaque ligne : cartes du décor choisi, ordre et choix par bords qui se touchent + même monde (comme v28, sans carte Galerie)."""
import os, sys, itertools
os.environ.setdefault('K_FACTURE', '0')
import trio_histoire2 as T2
from PIL import Image
T, R, PF, V, A, h = T2.T, T2.R, T2.PF, T2.V, T2.A, T2.h
PAGES = {'volcan-glace-orage': [{'feu': 1, 'montagne': .4}, {'neige': 1}, {'tempête': 1, 'nuit': .2}],
         'ciel-foret-eau': [{'ciel': 1}, {'forêt': 1}, {"sous l'eau": 1, 'mer': .5}],
         'fleurs-plage-nuit': [{'fleurs': 1}, {'plage': 1, 'mer': .3}, {'nuit': 1}]}
def ligne(poids, C, pris, n=16):
    cand = [i for i in A.RC.P if R[i].get('rar') in V.STYLE and PF.nom(i) not in pris]
    cand = [i for i in sorted(cand, key=lambda i: -T.score(i, poids))[:n] if T.score(i, poids) > 0]
    best = None
    for ch in itertools.permutations(cand, C):
        if len({PF.nom(i) for i in ch}) < C: continue
        c = sum(h(ch[j], ch[j+1]) for j in range(C-1)) - 30 * sum(T.score(i, poids) for i in ch)
        if best is None or c < best[0]: best = (c, list(ch))
    return best[1]
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    W, H, m = 260, 363, 10
    for nom, lignes in PAGES.items():
        for C in (3, 4):
            im = Image.new('RGB', (C*W + (C+1)*m, 3*H + 4*m), (20, 20, 26)); pris = set()
            for r, poids in enumerate(lignes):
                row = ligne(poids, C, pris); pris |= {PF.nom(i) for i in row}
                print(nom, C, [R[i]['en'] for i in row], flush=True)
                for c, i in enumerate(row):
                    im.paste(Image.open(os.path.join(A.RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W, H), Image.LANCZOS), (m + c*(W+m), m + r*(H+m)))
            im.save(os.path.join(OUT, f'{nom}-{C}x3.jpg'), quality=88)
