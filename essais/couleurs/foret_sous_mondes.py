"""v21 : la forêt coupée en deux mondes plus serrés (Jérémie, 10/12 : seule la rangée « herbe » marchait) :
prairie (herbe, fleurs au sol, ciel clair) et sous-bois (feuillage, troncs, lumière filtrée). Flèches de raccord."""
import os, sys
import fleches as FL
V, R, RC, PM = FL.V, FL.R, FL.RC, FL.V.PM
PM.MONDES['prairie'] = ['herbe', 'fleurs']; V.ELM['prairie'] = ['grass', 'flowers']
PM.MONDES['sous-bois'] = ['forêt']; V.ELM['sous-bois'] = ['green leaves and bushes', 'tree trunk and branches']
import numpy as np
N = RC.NOMS
ETRANGERS = [N.index(x) for x in ('water', 'buildings', 'indoor room wall and floor', 'snow and ice', 'fire', 'night sky with stars', 'sand')]
def etranger(i):  # part du décor prise par un élément qui n'appartient pas à la forêt (eau, maison, neige…)
    el = RC.EL[R[i]['id']]; dec = (el >= 0) & ~np.isin(el, list(RC.SUJET))
    return float(np.isin(el, ETRANGERS)[dec].mean()) if dec.sum() > 50 else 1.
from PIL import Image
_f = {}
def facture(i):  # façon de dessiner, mesurée sur l'image : finesse des traits, aplats, saturation, contraste
    if i in _f: return _f[i]
    im = Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB'); w, h = im.size
    a = np.asarray(im.crop((int(w*.055), int(h*.10), int(w*.945), int(h*.47))), float)
    L = a.mean(2); gx, gy = np.abs(np.diff(L, axis=1)), np.abs(np.diff(L, axis=0))
    traits = (gx.mean() + gy.mean()) / 2; fins = float(((gx > 25).mean() + (gy > 25).mean()) / 2)
    q = (a.astype(int) // 32).reshape(-1, 3); _, n = np.unique(q @ [64, 8, 1], return_counts=True)
    aplat = np.sort(n)[::-1][:8].sum() / n.sum(); sat = (a.max(2) - a.min(2)).mean(); con = L.std()
    _f[i] = np.array([traits / 4, fins * 20, aplat * 6, sat / 20, con / 12]); return _f[i]
K_F = float(os.environ.get('K_FACTURE', 6))
_cout = V.cout
def cout(g, L, C, sc):  # + même façon de dessiner sur toute la page (Jérémie, 10/12)
    Fm = np.array([facture(i) for i in g]); return _cout(g, L, C, sc) + K_F * float(np.linalg.norm(Fm - Fm.mean(0), axis=1).sum())
V.cout = cout
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    for m in ('prairie', 'sous-bois'):
        pris = set()
        for L, C in ((3, 3), (3, 4)):
            V.POOL = [i for i in RC.P if R[i]['id'] in RC.EL and R[i].get('rar') in V.STYLE and V.part_el(i, m) >= .35 and etranger(i) <= float(os.environ.get('MAX_ETR', .05)) and R[i]['decors'].get('maison', 0) < .1]
            g = V.page(m, L, C, set())
            FL.dessiner(g, L, C, m, os.path.join(OUT, f'{m}-{C}x{L}.jpg'))
