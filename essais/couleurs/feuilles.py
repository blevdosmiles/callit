"""Feuilles de contrôle à l'œil : décors (échantillon au hasard) et cartes assorties."""
import json, os, sys, random, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ICI = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
R = json.load(open(os.path.join(ICI, 'resultats.json')))
E = np.load(os.path.join(ICI, 'empreintes.npy')).astype(np.float32)
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else None
def vig(c, w=190):
    im = Image.open(os.path.join(ICI, 'vignettes', c['id'] + '.jpg')); return im.resize((w, int(w * im.height / im.width)))
random.seed(5)
ech = random.sample(range(len(R)), 100)
json.dump(ech, open(os.path.join(OUT, 'echantillon.json'), 'w'))
for f in range(4):
    part = ech[f*25:(f+1)*25]
    sh = Image.new('RGB', (5*200, 5*300), 'white'); d = ImageDraw.Draw(sh)
    for k, i in enumerate(part):
        c = R[i]; x, y = (k % 5)*200, (k//5)*300
        sh.paste(vig(c), (x+5, y))
        top = sorted(c['decors'].items(), key=lambda t: -t[1])[0]
        d.text((x+6, y+268), f"{f*25+k} {top[0]} {top[1]:.2f}", fill='black', font=F)
    sh.save(os.path.join(OUT, f'decors-{f}.jpg'), quality=78)
