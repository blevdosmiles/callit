"""Range la lumière calculée (cuire.cpp) dans une seule image, boutique3d/lumiere.webp, et écrit src/lumiere.js :
la place de chaque face dans l'image, et la lumière reçue aux endroits où se trouvent les produits.
python3 ranger.py scene.txt lumiere.bin ../../../boutique3d/lumiere.webp ../src/lumiere.js"""
import sys, json
import numpy as np
from PIL import Image

lignes = open(sys.argv[1]).read().split('\n')
i0 = next(i for i, l in enumerate(lignes) if l.startswith('faces '))
nf = int(lignes[i0].split()[1])
F = [list(map(float, l.split())) for l in lignes[i0 + 1:i0 + 1 + nf]]
brut = np.fromfile(sys.argv[2], np.float32).reshape(-1, 3)
MES = next(int(l.split()[1]) for l in lignes if l.startswith('mesures '))  # les dernières faces sont les mesures des produits
L, H, PLAGE, MARGE = 1024, 1024, 9.0, 2


def lisser(a, force):
    """Enlève le grain du calcul sans effacer les bords d'ombre : moyenne des voisins proches en valeur."""
    h, w, _ = a.shape
    p = np.pad(a, ((2, 2), (2, 2), (0, 0)), 'edge')
    lum = np.log(p.sum(2) + .02)
    som = np.zeros_like(a); poids = np.zeros((h, w, 1), np.float32); c = lum[2:-2, 2:-2]
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            q = p[2 + dy:2 + dy + h, 2 + dx:2 + dx + w]; l = lum[2 + dy:2 + dy + h, 2 + dx:2 + dx + w]
            k = (np.exp(-(dx * dx + dy * dy) / 2.6) * np.exp(-((l - c) / force) ** 2))[..., None].astype(np.float32)
            som += q * k; poids += k
    return som / poids


faces, k = [], 0
for f in F:
    nu, nv = int(f[12]), int(f[13]); faces.append(lisser(lisser(brut[k:k + nu * nv].reshape(nv, nu, 3), .16), .10)); k += nu * nv
murs, mesures = faces[:-MES], faces[-MES:]
# rangement par étagères, du plus haut au plus bas ; une face plus haute que large est couchée
ordre, place = [], [None] * len(murs)
for i, a in enumerate(murs):
    h, w = a.shape[:2]; t = h > w; ordre.append((-(w if t else h), -(h if t else w), i, t))
ordre.sort(); x = y = rang = 0; img = np.zeros((H, L, 3), np.float32)
for mh, mw, i, t in ordre:
    a = murs[i].transpose(1, 0, 2) if t else murs[i]
    a = np.pad(a, ((MARGE, MARGE), (MARGE, MARGE), (0, 0)), 'edge'); h, w = a.shape[:2]
    if x + w > L: x = 0; y += rang; rang = 0
    if y + h > H: sys.exit(f'image trop petite ({y + h} > {H})')
    img[y:y + h, x:x + w] = a; place[i] = [x + MARGE, y + MARGE, w - 2 * MARGE, h - 2 * MARGE, int(t)]; x += w; rang = max(rang, h)
utile = y + rang; img = img[:(utile + 7) // 8 * 8]
v = np.clip(img / PLAGE, 0, 1); s = np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-9), 1 / 2.4) - .055)
rng = np.random.default_rng(7); octets = np.clip(s * 255 + rng.uniform(0, 1, s.shape), 0, 255).astype(np.uint8)
Image.fromarray(octets).save(sys.argv[3], quality=92, method=6)
m = [[[round(float(c), 2) for c in px] for px in a.reshape(-1, 3)] for a in mesures]
with open(sys.argv[4], 'w') as out:
    out.write('// Écrit par cuire/ranger.py, ne pas modifier à la main.\n')
    out.write(f'export const PLAGE = {PLAGE}, TAILLE = [{L}, {img.shape[0]}];\n')
    out.write('export const PLACE = ' + json.dumps(place, separators=(',', ':')) + ';\n')
    out.write('export const RECU = ' + json.dumps([[c for px in a for c in px] for a in m], separators=(',', ':')) + ';\n')
print('image', L, img.shape[0], 'maximum', round(float(img.max()), 1), 'coupé', round(float((img > PLAGE).any(2).mean() * 100), 2), '%')
