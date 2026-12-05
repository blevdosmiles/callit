"""Page « profondeur » (Jérémie, 5/12) : une page d'eau qui descend. Rangée du haut = surface ou plage
(on voit le ciel), milieu = dans l'eau, bas = fond marin (rochers, sable, algues au fond, eau sombre).
Profondeur d'une carte : scores de décor + éléments trouvés en haut et en bas de l'illustration."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import pages_v12 as V
R, PM, PF, RC = V.R, V.PM, V.PF, V.RC
N = RC.NOMS
CIEL = [N.index(x) for x in ('blue sky', 'clouds', 'sand')]
FOND = [N.index(x) for x in ('rocks', 'sand', 'green leaves and bushes', 'grass', 'flowers')]
EAU = N.index('water')
def mesures(i):
    el = RC.EL[R[i]['id']]; h = el.shape[0]; d = R[i]['decors']
    haut, bas = el[:h // 3], el[2 * h // 3:]
    ciel = float(np.isin(haut, CIEL).mean())
    fond = float(np.isin(bas, FOND).mean())
    eau = float((el == EAU).mean())
    v = np.asarray(Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('L'), float)
    H = v.shape[0]; sombre = 1 - v[int(H*.10):int(H*.47)].mean() / 255
    sous = d.get("sous l'eau", 0); surf = d.get('mer', 0) + d.get('plage', 0) + d.get('rivière', 0)
    return dict(ciel=ciel, fond=fond, eau=eau, sombre=sombre, sous=sous, surf=surf)
EAUX = [i for i in V.POOL if V.PM.score_monde(i, 'eau') + V.part_el(i, 'eau') >= .6]
M = {i: mesures(i) for i in EAUX}
def s_haut(i): m = M[i]; return m['surf'] + 1.5 * m['ciel'] - m['sous']
def s_milieu(i): m = M[i]; return m['sous'] + m['eau'] - 1.5 * m['fond'] - m['ciel']
def s_bas(i): m = M[i]; return m['sous'] + 1.5 * m['fond'] + m['sombre'] - 1.5 * m['ciel']
def rangee(f, C, pris):
    cand = sorted((i for i in EAUX if i not in pris), key=lambda i: -f(i))[:4 * C]
    V.POOL = cand
    sc = {i: f(i) for i in cand}
    PM.MONDES['_r'] = ['mer']; V.ELM['_r'] = ['water']
    g = []
    for i in cand:
        if PF.nom(i) not in {PF.nom(x) for x in g} | {PF.nom(x) for x in pris}: g.append(i)
        if len(g) == C: break
    # ordre dans la rangée : meilleurs raccords
    best, bs = g, -1
    import itertools
    for p in itertools.permutations(g):
        s = sum(V.rac(p[k], p[k+1]) for k in range(C - 1)) + .02 * sum(sc[x] for x in p)
        if s > bs: best, bs = list(p), s
    return best
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); print('cartes d\'eau', len(EAUX))
    W, H = 180, 252; F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
    pris = set()
    for v in range(3):
        for L, C in ((3, 3), (3, 4)):
            g = []
            for f in (s_haut, s_milieu, s_bas):
                g += rangee(f, C, pris | set(g))
            pris |= set(g)
            im = Image.new('RGB', (C*W + 150, L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
            for q, i in enumerate(g):
                r, c = divmod(q, C)
                im.paste(Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W-4, H-4)), (15 + c*W + 2, 45 + r*H + 2))
            for r, t in enumerate(('surface', 'dans l\'eau', 'fond')):
                d.text((C*W + 22, 45 + r*H + H//2 - 10), t, fill='#9cc8ff', font=F)
            d.text((18, 12), f'profondeur {v+1} · {C}x{L}', fill='white', font=F)
            im.save(os.path.join(OUT, f'profondeur-{v+1}-{C}x{L}.jpg'), quality=85)
            print(v+1, C, [R[i]['en'] for i in g], flush=True)
