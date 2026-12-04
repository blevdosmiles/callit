"""Essai « les traits continuent » : pour deux cartes pleine illustration posées côte à côte,
compare le bord droit de A et le bord gauche de B (couleurs ligne par ligne + position des traits)."""
import json, os, sys
import numpy as np
from PIL import Image
import assorties as AS
ICI = os.path.dirname(os.path.abspath(__file__))
R = AS.R
P = [i for i in range(len(R)) if AS.famille(R[i]) == 'pleine']
def lab_img(a):
    a = a / 255.
    a = np.where(a > .04045, ((a + .055) / 1.055) ** 2.4, a / 12.92)
    M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]])
    xyz = a @ M.T / np.array([.9505, 1, 1.089])
    f = np.where(xyz > .008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
H = 160
def bords(i):
    im = Image.open(os.path.join(ICI, 'vignettes', R[i]['id'] + '.jpg')).convert('RGB')
    w, h = im.size
    zone = im.crop((0, int(h * .11), w, int(h * .58))).resize((w, H))
    a = lab_img(np.asarray(zone).astype(float))
    g, d = a[:, int(w * .055):int(w * .085)], a[:, int(w * .915):int(w * .945)]  # juste à l'intérieur du liseré
    def prof(s):
        col = s.mean(1)                         # couleur moyenne de chaque ligne
        tr = np.abs(np.diff(s[..., 0], axis=0)).mean(1)  # traits : changement de clarté d'une ligne à l'autre
        return col, (tr - tr.mean()) / (tr.std() + 1e-6)
    return prof(g), prof(d)
B = {i: bords(i) for i in P}
def score(a, b):  # a à gauche, b à droite ; plus petit = mieux
    (_, _), (cd, td) = B[a]
    (cg, tg), _ = B[b]
    dcol = np.linalg.norm(cd - cg, axis=1).mean()
    corr = float((td * tg).mean())
    return dcol - 12 * corr, dcol, corr
def main():
    global OUT
    paires = []
    for a in P:
        for b in P:
            if a == b or R[a]['en'].split(' ')[0] == R[b]['en'].split(' ')[0]: continue
            s, dc, co = score(a, b)
            paires.append((s, a, b, dc, co))
    paires.sort()
    pris, top = set(), []
    for s, a, b, dc, co in paires:
        if a in pris or b in pris: continue
        top.append((s, a, b, dc, co)); pris |= {a, b}
        if len(top) == 24: break
    json.dump([[R[a]['id'], R[b]['id'], round(s, 1), round(dc, 1), round(co, 2)] for s, a, b, dc, co in top], open(os.path.join(ICI, 'flow-paires.json'), 'w'))
    
    W = 220
    for f in range(2):
        sh = Image.new('RGB', (4 * (2 * W + 30), 3 * 330), '#e9e9e4')
        for k, (s, a, b, dc, co) in enumerate(top[f*12:(f+1)*12]):
            x, y = (k % 4) * (2 * W + 30) + 10, (k // 4) * 330 + 10
            for n, j in enumerate((a, b)):
                sh.paste(Image.open(os.path.join(ICI, 'vignettes', R[j]['id'] + '.jpg')).resize((W, 307)), (x + n * W, y))
        sh.save(os.path.join(OUT, f'flow-{f}.jpg'), quality=82)
    print(len(P), [(round(t[3],1), round(t[4],2)) for t in top[:12]])

if __name__ == "__main__":
    OUT = sys.argv[1]
    main()
