"""v12 : toutes les pleines illustrations (≈2 300). Une page = un monde, puis on choisit ET on place
les cartes pour que le même élément de décor continue d'une carte à l'autre (raccords.py)."""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import raccords as RC
PM, PF, R = RC.PM, RC.PM.PF, RC.R
N = RC.NOMS
ELM = {'forêt': ['grass', 'green leaves and bushes', 'tree trunk and branches', 'flowers'], 'eau': ['water'],
       'ciel': ['blue sky', 'clouds'], 'nuit': ['night sky with stars'], 'neige': ['snow and ice'], 'feu': ['fire'],
       'roche': ['rocks', 'sand'], 'ville': ['buildings']}
def part_el(i, m):  # part du décor (hors Pokémon/personne) occupée par les éléments du monde
    el = RC.EL[R[i]['id']]; dec = (el >= 0) & ~np.isin(el, list(RC.SUJET))
    if dec.sum() < 50: return 0.
    return float(np.isin(el, [N.index(x) for x in ELM[m]])[dec].mean())
STYLE = {'Illustration rare', 'Special illustration rare', 'Black White Rare'}  # cartes « scène » (IR, SIR)
POOL = [i for i in RC.P if R[i]['id'] in RC.EL and (os.environ.get('TOUTES') or R[i].get('rar') in STYLE)]
def candidats(m, n):
    sc = {i: PM.score_monde(i, m) + part_el(i, m) for i in POOL}
    return sorted(POOL, key=lambda i: -sc[i])[:5 * n], sc
cache = {}
def rac(a, b):
    if (a, b) not in cache: cache[a, b] = RC.raccord(a, b)
    return cache[a, b]
def cout(g, L, C, sc):
    s = -8 * sum(sc[i] for i in g)
    for r in range(L):
        for c in range(C):
            if c: s += -40 * rac(g[r*C+c-1], g[r*C+c]) + PF.cout_h(g[r*C+c-1], g[r*C+c])
            if r: s += PF.cout_v(g[(r-1)*C+c], g[r*C+c])
    return s
def page(m, L, C, pris):
    cand, sc = candidats(m, L*C); cand = [i for i in cand if i not in pris]
    g = []
    for i in cand:
        if PF.nom(i) not in {PF.nom(x) for x in g}: g.append(i)
        if len(g) == L*C: break
    s = cout(g, L, C, sc)
    for _ in range(4):
        mieux = False
        for i in range(L*C):
            for j in range(i+1, L*C):
                h = g[:]; h[i], h[j] = h[j], h[i]; t = cout(h, L, C, sc)
                if t < s: g, s, mieux = h, t, True
            noms = {PF.nom(y) for k, y in enumerate(g) if k != i}
            for x in cand:
                if x in g or PF.nom(x) in noms: continue
                h = g[:]; h[i] = x; t = cout(h, L, C, sc)
                if t < s: g, s, mieux = h, t, True; noms = {PF.nom(y) for k, y in enumerate(g) if k != i}
        if not mieux: break
    return g
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); W, H = 180, 252
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
    res = {}
    for L, C in ((3, 3), (3, 4)):
        pris = set()
        for m in ELM:
            g = page(m, L, C, pris); pris |= set(g)
            for bandes in (False, True):
                im = Image.new('RGB', (C*W + 30, L*H + 60), '#14141a'); d = ImageDraw.Draw(im)
                for q, i in enumerate(g):
                    r, c = divmod(q, C); cid = R[i]['id']
                    v = RC.vignette_bords(cid, W-4, H-4) if bandes else Image.open(os.path.join(RC.ICI, 'vignettes', cid + '.jpg')).convert('RGB').resize((W-4, H-4))
                    im.paste(v, (15 + c*W + 2, 45 + r*H + 2))
                n = sum(rac(g[r*C+c-1], g[r*C+c]) >= .5 for r in range(L) for c in range(1, C))
                d.text((18, 12), f'{m} · {C}x{L} · {n} raccords sur {L*(C-1)}', fill='white', font=F)
                im.save(os.path.join(OUT, f'{m}-{C}x{L}{"-bords" if bandes else ""}.jpg'), quality=85)
            res[f'{m}-{C}x{L}'] = {'n': n, 'ids': [R[i]['id'] for i in g]}
            print(m, f'{C}x{L}', n, '/', L*(C-1), flush=True)
    json.dump(res, open(os.path.join(OUT, 'pages.json'), 'w'), ensure_ascii=False, indent=0)
