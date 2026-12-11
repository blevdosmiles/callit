"""v20 : les raccords dessinés en flèches jaunes sur les pages (idée vue dans EyeRis 2.0, 10/12).
Une flèche = le même élément de décor continue d'une carte à sa voisine, à la hauteur où il se touche."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import pages_v16 as X
P, V, R, RC = X.P, X.V, X.R, X.P.RC
FO = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
FP = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
JAUNE = (255, 214, 10)
MAX_FL = int(os.environ.get('MAX_FL', 3))
def bandes(a, b):  # suites de lignes où le même élément continue de a (bord droit) à b (bord gauche)
    da, gb = RC.bord(R[a]['id'], 'd'), RC.bord(R[b]['id'], 'g')
    ok = (da == gb) & (da >= 0); out, k = [], 0
    while k < len(ok):
        if ok[k]:
            j = k
            while j + 1 < len(ok) and ok[j + 1] and da[j + 1] == da[k]: j += 1
            if j - k + 1 >= 4: out.append((k, j, int(da[k])))
            k = j + 1
        else: k += 1
    return out, len(ok)
def fleche(d, x0, x1, y, nom):
    pts = [(x0 + (x1 - x0) * t, y - 22 * np.sin(np.pi * t)) for t in np.linspace(0, 1, 24)]
    for w, c in ((9, (0, 0, 0)), (5, JAUNE)):
        d.line(pts, fill=c, width=w, joint='curve')
    ex, ey = pts[-1]; px, py = pts[-3]
    ang = np.arctan2(ey - py, ex - px)
    tete = [(ex, ey), (ex - 16*np.cos(ang - .5), ey - 16*np.sin(ang - .5)), (ex - 16*np.cos(ang + .5), ey - 16*np.sin(ang + .5))]
    d.polygon(tete, fill=JAUNE, outline=(0, 0, 0))
    tw = d.textlength(nom, font=FP); mx = (x0 + x1) / 2
    d.rounded_rectangle([mx - tw/2 - 5, y - 48, mx + tw/2 + 5, y - 30], 6, fill=(0, 0, 0))
    d.text((mx - tw/2, y - 47), nom, fill=JAUNE, font=FP)
def dessiner(g, L, C, titre, f, etages=None):
    W, H = 200, 280
    im = Image.new('RGB', (C*W + (150 if etages else 30), L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        im.paste(Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W-6, H-6)), (15 + c*W + 3, 45 + r*H + 3))
    for r, t in enumerate(etages or []):
        d.text((C*W + 22, 45 + r*H + H//2 - 10), t, fill='#9cc8ff', font=FO)
    n = 0
    for r in range(L):
        for c in range(1, C):
            a, b = g[r*C+c-1], g[r*C+c]; bs, nl = bandes(a, b)
            if not bs: continue
            par = {}  # v32 (Jérémie 11/12) : une flèche par élément différent (3 max), avec la part du bord commun en %
            for k0, k1, e in bs: par.setdefault(e, []).append((k0, k1))
            for e, bb in sorted(par.items(), key=lambda t: -sum(k1 - k0 + 1 for k0, k1 in t[1]))[:MAX_FL]:
                n += 1; k0, k1 = max(bb, key=lambda t: t[1] - t[0])
                pct = round(100 * sum(k1 - k0 + 1 for k0, k1 in bb) / nl)
                y = 45 + r*H + 3 + (H-6) * (.10 + .37 * ((k0 + k1) / 2 + .5) / nl)
                xb = 15 + c*W
                fleche(d, xb - 70, xb + 70, y, f'{RC.FR[e]} {pct} %' if MAX_FL > 1 else RC.FR[e])
    d.text((18, 12), f'{titre} · {C}x{L} · {n} raccords dessinés', fill='white', font=FO); im.save(f, quality=88)
    print(titre, C, L, n, [R[i]['en'] for i in g], flush=True)
X.dessiner = dessiner
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    P.EAUX[:] = [i for i in P.EAUX if P.M[i]['eau'] >= .15 or P.M[i]['sous'] >= .5]
    for L, C in ((3, 3), (3, 4)):
        g = P.page_complete(L, C, set())
        dessiner(g, L, C, 'eau qui descend', os.path.join(OUT, f'eau-{C}x{L}.jpg'), ('surface', "dans l'eau", 'fond'))
    for L, C in ((3, 3), (3, 4)):
        V.POOL = [i for i in RC.P if R[i]['id'] in RC.EL and R[i].get('rar') in V.STYLE]
        g = V.page('forêt', L, C, set())
        dessiner(g, L, C, 'forêt', os.path.join(OUT, f'foret-{C}x{L}.jpg'))
