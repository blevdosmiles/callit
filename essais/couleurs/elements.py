"""Découpe chaque pleine illustration en éléments (ciel, nuage, eau, sol, feuillage…) avec CLIPSeg,
lancé une fois sur GitHub (gratuit). Sortie : elements.npz (une carte d'éléments 64×40 par carte)."""
import json, os
import numpy as np, torch
from PIL import Image
from transformers import CLIPSegProcessor, CLIPSegForImageSegmentation
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
PLEINE = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare',
          'Mega Hyper Rare', 'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare', 'Full Art Trainer'}
ELEMENTS = ['blue sky', 'clouds', 'night sky with stars', 'water', 'grass', 'green leaves and bushes', 'tree trunk and branches',
            'flowers', 'rocks', 'sand', 'snow and ice', 'fire', 'buildings', 'indoor room wall and floor', 'a pokemon creature', 'a person']
proc = CLIPSegProcessor.from_pretrained('CIDAS/clipseg-rd64-refined')
model = CLIPSegForImageSegmentation.from_pretrained('CIDAS/clipseg-rd64-refined').eval()
K, N = int(os.environ.get('PART', 0)), int(os.environ.get('PARTS', 1))
P = [c for c in R if c.get('rar') in PLEINE][K::N]
cartes, ids = [], []
for c in P:
    im = Image.open(os.path.join(ICI, 'vignettes', c['id'] + '.jpg')).convert('RGB')
    w, h = im.size
    art = im.crop((int(w*.055), int(h*.10), int(w*.945), int(h*.47)))
    with torch.no_grad():
        x = proc(text=ELEMENTS, images=[art] * len(ELEMENTS), return_tensors='pt', padding=True)
        lg = model(**x).logits  # (n, 352, 352)
    lg = torch.nn.functional.interpolate(lg[None], size=(40, 64), mode='bilinear')[0]
    cartes.append(lg.numpy().astype(np.float16)); ids.append(c['id'])
np.savez_compressed(os.path.join(ICI, 'elements.npz' if N == 1 else f'elements-{K}.npz'), logits=np.stack(cartes), ids=np.array(ids), noms=np.array(ELEMENTS))
print('cartes', len(ids))
