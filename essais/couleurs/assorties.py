import json, os, sys, random, math
import numpy as np
from PIL import Image, ImageDraw
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
E = np.load(os.path.join(ICI, 'empreintes.npy')).astype(np.float32)
def lab(h):
    r, g, b = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    f = lambda u: ((u + .055) / 1.055) ** 2.4 if u > .04045 else u / 12.92
    r, g, b = f(r), f(g), f(b)
    X, Y, Z = (r*.4124+g*.3576+b*.1805)/.9505, r*.2126+g*.7152+b*.0722, (r*.0193+g*.1192+b*.9505)/1.089
    t = lambda u: u ** (1/3) if u > .008856 else 7.787*u + 16/116
    return np.array((116*t(Y)-16, 500*(t(X)-t(Y)), 200*(t(Y)-t(Z))))
L = [[(lab(x['hex']), x['part']) for x in c['couleurs']] for c in R]
def dcol(i, j):  # distance de palettes (chaque couleur va vers la plus proche de l'autre carte)
    s = 0
    for A, B in ((L[i], L[j]), (L[j], L[i])):
        s += sum(p * min(np.linalg.norm(a - b) for b, _ in B) for a, p in A)
    return s / 2
def assorties(i, n=5, style=.0):
    base = R[i]['en'].split(' ')[0]
    cand = [j for j in range(len(R)) if j != i and R[j]['en'].split(' ')[0] != base]
    sc = [(dcol(i, j) - style * 100 * float(E[i] @ E[j]), j) for j in cand]
    return [j for _, j in sorted(sc)[:n]]
LC = [[(lab(x['hex']), x['part']) for x in c.get('couleurs_carte', c['couleurs'])] for c in R]
PLEINE = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare',
          'Mega Hyper Rare', 'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare', 'Full Art Trainer'}
def famille(c):  # « pleine » : illustration sur toute la carte (IR, SIR, Ultra…) ; « classique » : commune, peu commune, rare, holo, ex…
    if c.get('rar') in PLEINE: return 'pleine'
    if c.get('rar') == 'Double rare' or ' ex' in c['en'] or c['en'].endswith('ex'): return 'ex'
    return 'classique'

def assorties_page(ids, n=3):
    # case vide : la carte dont la carte entière (cadre compris) va le mieux avec toute la page
    sc = []
    for j in range(len(R)):
        if j in ids or famille(R[j]) != famille(R[ids[0]]): continue
        s = sum(sum(p * min(np.linalg.norm(a - b) for b, _ in LC[i]) for a, p in LC[j]) for i in ids) / len(ids)
        sc.append((s, j))
    return [j for _, j in sorted(sc)[:n]]

if __name__ == '__main__':
    OUT = sys.argv[1]; random.seed(int(sys.argv[2]) if len(sys.argv) > 2 else 8)
    refs = random.sample(range(len(R)), 6)
    for nom, st in (('couleur', 0), ('couleur-style', .6)):
        sh = Image.new('RGB', (6*150 + 30, 6*215), 'white'); d = ImageDraw.Draw(sh)
        for r, i in enumerate(refs):
            for k, j in enumerate([i] + assorties(i, 5, st)):
                im = Image.open(os.path.join(ICI, 'vignettes', R[j]['id'] + '.jpg')).resize((140, 195))
                sh.paste(im, (k*150 + (30 if k else 0), r*215))
        sh.save(os.path.join(OUT, f'assorties-{nom}.jpg'), quality=78)
