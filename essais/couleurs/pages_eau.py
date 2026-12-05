"""Eau en 3 niveaux (remarque de Jérémie, 5/12) : plage, surface, fond de l'eau. Une page = un seul
niveau ; et une page « descente » : 1re rangée plage, 2e surface, 3e fond."""
import os, sys, json
from PIL import Image, ImageDraw, ImageFont
import pages_v12 as V
R, PM, PF, RC = V.R, V.PM, V.PF, V.RC
NIV = {'plage': ['plage'], 'surface': ['mer', 'rivière'], 'fond': ["sous l'eau"]}
def niv(i):  # niveau dominant d'une carte d'eau, et sa part
    d = R[i]['decors']; s = {n: sum(d.get(k, 0) for k in v) for n, v in NIV.items()}
    t = sum(s.values()); n = max(s, key=s.get)
    return n, (s[n] / t if t else 0), t
for n, v in NIV.items():
    PM.MONDES['eau-' + n] = v; V.ELM['eau-' + n] = V.ELM['eau'] + (['sand'] if n == 'plage' else [])
POOL0 = V.POOL
def pool(n):  # cartes d'eau dont le niveau dominant est n, sans hésitation
    return [i for i in POOL0 if niv(i)[0] == n and niv(i)[1] >= .6 and niv(i)[2] >= .45]
def page(n, L, C, pris):
    V.POOL = [i for i in pool(n) if i not in pris]
    return V.page('eau-' + n, L, C, set()) if len(V.POOL) >= L*C else None
def dessiner(g, L, C, titre, f):
    W, H = 180, 252; F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
    im = Image.new('RGB', (C*W + 30, L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        im.paste(Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W-4, H-4)), (15 + c*W + 2, 45 + r*H + 2))
    n = sum(V.rac(g[r*C+c-1], g[r*C+c]) >= .5 for r in range(L) for c in range(1, C))
    d.text((18, 12), f'{titre} · {C}x{L} · {n} raccords sur {L*(C-1)}', fill='white', font=F); im.save(f, quality=85)
    print(titre, C, L, n, [R[i]['en'] for i in g], flush=True)
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for n in NIV: print(n, len(pool(n)))
    pris = set()
    for n in NIV:
        for L, C in ((3, 3), (3, 4)):
            g = page(n, L, C, pris)
            if g: dessiner(g, L, C, {'plage': 'plage', 'surface': "à la surface", 'fond': "fond de l'eau"}[n], os.path.join(OUT, f'eau-{n}-{C}x{L}.jpg'))
            else: print('pas assez', n, C, L)
    # descente : une rangée par niveau, chaque rangée rangée pour ses raccords
    g = []
    for n in NIV:
        r = page(n, 1, 4, set(g)); g += r
    dessiner(g, 3, 4, 'plage → surface → fond', os.path.join(OUT, 'eau-descente-4x3.jpg'))
