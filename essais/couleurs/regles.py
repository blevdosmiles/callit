"""Règles des guides Cardian (lues le 5/12) ajoutées au calcul des pages :
1) clarté de haut en bas (la carte du dessous jamais plus claire que celle du dessus) ;
2) décors forts dans les 4 coins, Pokémon bien visible au centre ;
3) « plisser les yeux » : la carte dont la couleur ressort le plus de la page est pénalisée ;
4) un seul style de dessin par page (styles.py)."""
import os
import numpy as np
from PIL import Image
import raccords as RC
import flow as F
R = RC.R
_c = {}
def traits(i):
    if i in _c: return _c[i]
    im = Image.open(os.path.join(RC.ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB'); w, h = im.size
    a = np.asarray(im.crop((int(w*.055), int(h*.10), int(w*.945), int(h*.47))), float)
    lab = F.lab_img(a).reshape(-1, 3)
    el = RC.EL.get(R[i]['id'])
    decor = float(((el >= 0) & ~np.isin(el, list(RC.SUJET))).mean()) if el is not None else .5
    _c[i] = dict(clair=float(lab[:, 0].mean()), coul=lab.mean(0), decor=decor)
    return _c[i]
def coins_centre(L, C):
    coins = {0, C - 1, (L - 1) * C, L * C - 1}
    centre = {L // 2 * C + C // 2} if C % 2 else {L // 2 * C + C // 2 - 1, L // 2 * C + C // 2}
    return coins, centre
import json
_S = json.load(open(os.path.join(RC.ICI, 'styles.json')))['cartes']
def svec(i): return np.sqrt(np.array(_S.get(R[i]['id'], [.1] * 10)))
def style(g):  # style de dessin (styles.json : aplats, peinture, aquarelle, crayon…) : ressemblance de chaque carte au reste
    V = np.array([svec(i) for i in g]); S = V @ V.T; n = len(g)
    return [(S[k].sum() - S[k, k]) / (n - 1) for k in range(n)]
_pos = {}
def sujet(i):  # où est le Pokémon dans l'illustration (x, y de 0 à 1), d'après le découpage en éléments
    if i in _pos: return _pos[i]
    D = RC.D; k = RC.IDX.get(R[i]['id'])
    if k is None: _pos[i] = (.5, .5); return _pos[i]
    lg = D['logits'][k][RC.NOMS.index('a pokemon creature')].astype(float)
    w = np.clip(lg, 0, None); t = w.sum()
    if t < 1e-6: _pos[i] = (.5, .5); return _pos[i]
    ys, xs = np.mgrid[0:lg.shape[0], 0:lg.shape[1]]
    _pos[i] = (float((w * xs).sum() / t / (lg.shape[1] - 1)), float((w * ys).sum() / t / (lg.shape[0] - 1))); return _pos[i]
def chemin(g, L, C):  # flow : d'une carte à sa voisine, le regard passe d'un sujet à l'autre sans grand saut
    s = 0
    for q, i in enumerate(g):
        r, c = divmod(q, C)
        if c:
            (xa, ya), (xb, yb) = sujet(g[q-1]), sujet(i); s += (1 - xa) + xb + abs(ya - yb)
        if r:
            (xa, ya), (xb, yb) = sujet(g[q-C]), sujet(i); s += .5 * (abs(xa - xb))
    return s
def extra(g, L, C, k_clair=.6, k_place=25, k_ressort=.5, k_style=float(os.environ.get('K_STYLE', 0))):
    T = [traits(i) for i in g]; s = 0
    s += float(os.environ.get('K_FLOW', 0)) * chemin(g, L, C)  # 5) flow (Binder Theory)
    s -= float(os.environ.get('K_LIEU', 0)) * T[0]['decor']  # 6) l'histoire commence par le lieu (1re carte = décor)
    st = style(g)  # 4) un seul style de dessin sur la page (Jérémie, 5/12) : moyenne + la carte la plus à part
    s -= k_style * (float(np.mean(st)) + float(min(st)))
    for q in range(C, L * C):  # 1) clarté qui descend
        s += k_clair * max(0., T[q]['clair'] - T[q - C]['clair'])
    coins, centre = coins_centre(L, C)  # 2) coins = décor, centre = Pokémon
    s -= k_place * sum(T[q]['decor'] for q in coins) / len(coins)
    s -= k_place * sum(1 - T[q]['decor'] for q in centre) / len(centre)
    m = np.mean([t['coul'] for t in T], 0)  # 3) la carte qui ressort
    s += k_ressort * max(float(np.linalg.norm(t['coul'] - m)) for t in T)
    return s
def ressort(g):
    T = [traits(i) for i in g]; m = np.mean([t['coul'] for t in T], 0)
    d = [float(np.linalg.norm(t['coul'] - m)) for t in T]; q = int(np.argmax(d)); return q, d[q]
