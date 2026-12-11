"""Planche des pages du classeur rangé (v36/v37) : cartes à soi normales, suggestions pâlies."""
import json, sys
from PIL import Image, ImageDraw, ImageFont
FO = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
J = json.load(open(sys.argv[1])); ps = J['pages'][:int(sys.argv[3]) if len(sys.argv) > 3 else 10]
W, H, m = 180, 252, 6; pw = 3*W + 4*m; ph = 3*H + 4*m + 34; col = 5
out = Image.new('RGB', (col*pw + (col-1)*10, ((len(ps)+col-1)//col)*(ph+10)), (20, 20, 26)); d = ImageDraw.Draw(out)
for n, p in enumerate(ps):
    x0, y0 = (n % col)*(pw+10), (n//col)*(ph+10)
    d.text((x0+8, y0+4), f"{p['theme']} · {p['famille']} · {sum(c['a'] for c in p['cartes'])}/9", fill='white', font=FO)
    for q, c in enumerate(p['cartes']):
        try: im = Image.open(f"themes-vignettes/{c['k']}.jpg").convert('RGB').resize((W, H))
        except Exception: continue
        if not c['a']: im = Image.blend(im, Image.new('RGB', im.size, (20, 20, 26)), .55)
        out.paste(im, (x0+m+(q % 3)*(W+m), y0+34+m+(q//3)*(H+m)))
out.save(sys.argv[2], quality=85)
