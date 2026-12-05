"""v16 : pages d'avant (bords, couleurs, même monde, raccords) + règles Cardian (regles.py).
Eau : page qui descend (surface → dans l'eau → fond). Forêt : un monde, clair en haut, sombre en bas."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
import pages_profondeur as P
import regles as RG
V, R = P.V, P.R
_cp, _cv = P.cout_page, V.cout
P.cout_page = lambda g, L, C: _cp(g, L, C) + RG.extra(g, L, C)
V.cout = lambda g, L, C, sc: _cv(g, L, C, sc) + RG.extra(g, L, C)
def dessiner(g, L, C, titre, f, etages=None):
    W, H = 180, 252; Fo = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
    im = Image.new('RGB', (C*W + (150 if etages else 30), L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        im.paste(Image.open(os.path.join(P.RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB').resize((W-4, H-4)), (15 + c*W + 2, 45 + r*H + 2))
    for r, t in enumerate(etages or []):
        d.text((C*W + 22, 45 + r*H + H//2 - 10), t, fill='#9cc8ff', font=Fo)
    n = sum(V.rac(g[r*C+c-1], g[r*C+c]) >= .5 for r in range(L) for c in range(1, C))
    d.text((18, 12), f'{titre} · {C}x{L} · {n} raccords sur {L*(C-1)}', fill='white', font=Fo); im.save(f, quality=85)
    q, dd = RG.ressort(g); print(titre, C, L, n, [R[i]['en'] for i in g], 'ressort:', R[g[q]]['en'], round(dd), flush=True)
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    P.EAUX[:] = [i for i in P.EAUX if P.M[i]['eau'] >= .15 or P.M[i]['sous'] >= .5]
    for L, C in ((3, 3), (3, 4)):
        g = P.page_complete(L, C, set())
        dessiner(g, L, C, 'eau qui descend', os.path.join(OUT, f'eau-{C}x{L}.jpg'), ('surface', "dans l'eau", 'fond'))
    POOL = V.POOL0 if hasattr(V, 'POOL0') else None
    import importlib
    for L, C in ((3, 3), (3, 4)):
        V.POOL = [i for i in P.V.RC.P if R[i]['id'] in P.RC.EL and R[i].get('rar') in V.STYLE]
        g = V.page('forêt', L, C, set())
        dessiner(g, L, C, 'forêt', os.path.join(OUT, f'foret-{C}x{L}.jpg'))
