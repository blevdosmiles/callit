"""Couleurs de la carte entière (cadre compris), calculées sur les vignettes : c'est ce que l'œil voit dans un classeur."""
import json, os, colorsys
import numpy as np
from PIL import Image
from analyse import kmeans
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
for c in R:
    im = Image.open(os.path.join(ICI, 'vignettes', c['id'] + '.jpg')).convert('RGB')
    w, h = im.size
    a = np.asarray(im.crop((int(w*.04), int(h*.03), int(w*.96), int(h*.97))).resize((60, 84))).reshape(-1, 3).astype(float)
    cen, part = kmeans(a, 6)
    cols = []
    for v, p in sorted(zip(cen, part), key=lambda x: -x[1]):
        hh, ll, ss = colorsys.rgb_to_hls(*(v / 255))
        cols.append({'hex': '#%02x%02x%02x' % tuple(int(x) for x in v), 'part': round(float(p), 3), 'teinte': round(hh*360), 'lum': round(ll, 2), 'sat': round(ss, 2)})
    c['couleurs_carte'] = cols
json.dump(R, open(os.path.join(ICI, 'resultats.json'), 'w'), ensure_ascii=False)
print('ok')
