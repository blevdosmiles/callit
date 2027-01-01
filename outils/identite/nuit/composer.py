# Fond du mode sombre : pose la nébuleuse de dessiner.cjs, très légère, sur le noir #0c0d0c -> nuit-telephone.webp, nuit-ordinateur.webp
# force : ce qui la rend plus ou moins visible. Ne pas monter : « léger », les blocs et les textes passent avant.
import os, sys
import numpy as np
from PIL import Image

E = sys.argv[1] if len(sys.argv) > 1 else '/tmp/nuit-callit'
NOIR, hasard = np.array([12, 13, 12.]), np.random.default_rng(3)

def composer(sortie, forme, force, etoiles):
    a = np.asarray(Image.open(f'{E}/{forme}-n.png').convert('RGB')).astype(float) / 255
    h, w = a.shape[:2]; L = a[..., 0]
    lo, hi = np.percentile(L, [3, 99]); t = np.clip((L - lo) / (hi - lo), 0, None); t = (1 - np.exp(-t ** 1.3)) / (1 - np.exp(-1))
    y, x = np.mgrid[0:h, 0:w]; u = x / w; v = y / h
    # Une bande en biais qui s'éteint vers le bas ; fine sur ordinateur, côtés noirs
    if forme == 'tel': m = np.clip(np.cos(np.clip(np.abs(u + (v - .5) * .9 - .58) / .78, 0, 1) * np.pi / 2), 0, 1) ** 1.3
    else: m = np.cos(np.clip(np.abs(u + (v - .5) * .34 - .5) / .27, 0, 1) * np.pi / 2) ** 2
    m *= 1 - .45 * v
    k = a[..., 1:2]; vert = (1 - k) * np.array([.34, 1, .50]) + k * np.array([.24, 1, .70])
    o = NOIR + (t * m * force)[..., None] * vert
    e = np.clip(np.asarray(Image.open(f'{E}/{forme}-e.png').convert('RGB')).astype(float) - 14, 0, 150)
    o += e * etoiles * np.clip(t * m * 1.3, 0, 1)[..., None]
    o += hasard.normal(0, .55, (h, w, 1)) # un grain invisible, sinon le dégradé fait des marches
    Image.fromarray(np.clip(np.round(o), 0, 255).astype('uint8')).save(sortie, quality=94, method=6)
    print(sortie, os.path.getsize(sortie) // 1024, 'Ko')

composer('nuit-telephone.webp', 'tel', 38, .6)
composer('nuit-ordinateur.webp', 'pc', 51, .6)
