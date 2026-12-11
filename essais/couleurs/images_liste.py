"""Télécharge (sur GitHub) les images des cartes listées par indice dans themes-images.txt → themes-vignettes/<k>.jpg."""
import json, os, io, urllib.request
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(ICI, '..', '..', 'data', 'cards.json')))
out = os.path.join(ICI, 'themes-vignettes'); os.makedirs(out, exist_ok=True)
for k in map(int, open(os.path.join(ICI, 'themes-images.txt')).read().split()):
    if os.path.exists(f'{out}/{k}.jpg'): continue
    c = D['cards'][k]; s = D['sets'][c['s']]
    for lang in ('en', 'fr'):
        u = D['imageBase'].replace('{lang}', lang).replace('{serie}', s['serie']).replace('{set}', s['id']).replace('{num}', c['num'])
        try:
            im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'callit-essai'}), timeout=30).read())).convert('RGB')
            im.thumbnail((260, 363)); im.save(f'{out}/{k}.jpg', quality=82); break
        except Exception as e: print('manque', k, lang, e)
