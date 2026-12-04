"""Une page = un monde. 1) on regroupe les pleines illustrations par décor (forêt, eau, ville…)
avec les scores de décor du modèle et l'empreinte d'image ; 2) on garde les 9 ou 12 cartes les plus
proches entre elles ; 3) on les place pour que les voisines aillent bien ensemble (pages_flow)."""
import json, os, sys
import numpy as np
from PIL import Image
import pages_flow as PF
R, P, E = PF.R, PF.P, PF.E
MONDES = {'forêt': ['forêt', 'herbe', 'fleurs'], 'eau': ["sous l'eau", 'mer', 'rivière', 'plage'],
          'ville': ['ville', 'maison'], 'nuit': ['nuit', 'espace'], 'neige': ['neige'], 'feu': ['feu', 'volcan'],
          'ciel': ['ciel', 'tempête'], 'roche': ['montagne', 'désert', 'grotte', 'ruines']}
def score_monde(i, m): return sum(R[i]['decors'].get(d, 0) for d in MONDES[m])
def choisir(m, n, pris):
    cand = sorted((i for i in P if i not in pris), key=lambda i: -score_monde(i, m))[:max(3 * n, 30)]
    cand = [i for i in cand if score_monde(i, m) >= .35]
    if len(cand) < n: return None
    # noyau : les cartes les plus sûres, puis on ajoute celles qui ressemblent le plus au groupe
    g = cand[:3]
    while len(g) < n:
        noms = {PF.nom(x) for x in g}
        c = E[g].mean(0)
        best = max((i for i in cand if i not in g and PF.nom(i) not in noms), key=lambda i: float(E[i] @ c) + .3 * score_monde(i, m), default=None)
        if best is None: return None
        g.append(best)
    return g
def ranger(g, L, C):  # meilleure place de chaque carte (échanges successifs)
    s = PF.total(g, L, C)
    for _ in range(4):
        for i in range(len(g)):
            for j in range(i + 1, len(g)):
                h = g[:]; h[i], h[j] = h[j], h[i]; t = PF.total(h, L, C)
                if t < s: g, s = h, t
    return g
if __name__ == '__main__':
    OUT = sys.argv[1]; W, Hh = 150, 210; res = {}
    for L, C in ((3, 3), (3, 4)):
        pris = set()
        for m in MONDES:
            g = choisir(m, L * C, pris)
            if not g: print('pas assez pour', m, f'{C}x{L}'); continue
            g = ranger(g, L, C); pris |= set(g)
            res[f'{m}-{C}x{L}'] = [R[i]['id'] for i in g]
            im = Image.new('RGB', (C * W + 30, L * Hh + 60), '#14141a')
            for q, i in enumerate(g):
                r, c = divmod(q, C)
                im.paste(Image.open(os.path.join(PF.F.ICI, 'vignettes', R[i]['id'] + '.jpg')).resize((W - 6, Hh - 6)), (15 + c * W + 3, 45 + r * Hh + 3))
            from PIL import ImageDraw, ImageFont
            ImageDraw.Draw(im).text((18, 12), f'{m} · {C}x{L}', fill='white', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20))
            im.save(os.path.join(OUT, f'monde-{m}-{C}x{L}.jpg'), quality=85)
    json.dump(res, open(os.path.join(PF.F.ICI, 'pages-monde.json'), 'w'), ensure_ascii=False)
