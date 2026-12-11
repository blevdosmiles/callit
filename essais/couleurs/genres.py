"""v33 GENRES (Jérémie 11/12 : réaliste, fantaisie…), même méthode que styles.py. Style de dessin de chaque pleine illustration (aplats, peinture, aquarelle, 3D, crayon…) par CLIP,
lancé une fois sur GitHub depuis les vignettes du dépôt. Sortie : styles.json {id: [probabilités]}."""
import json, os
import numpy as np, torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
PLEINE = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare',
          'Mega Hyper Rare', 'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare', 'Full Art Trainer'}
STYLES = {'realiste': 'a realistic nature scene of a wild animal in its natural habitat, naturalistic painting',
          'fantaisie': 'a whimsical magical fantasy illustration, surreal dreamlike and colorful',
          'mignon': 'a cute kawaii cartoon illustration for children, simple and adorable',
          'epique': 'an epic dramatic dark illustration of a powerful legendary creature',
          'quotidien': 'an everyday life scene with people in a town or a house',
          'abstrait': 'an abstract decorative pattern artwork with geometric shapes',
          'paysage': 'a wide landscape where the creature is small in the scenery'}
nom = 'openai/clip-vit-large-patch14'
model, proc = CLIPModel.from_pretrained(nom).eval(), CLIPProcessor.from_pretrained(nom)
def vec(x): return x if hasattr(x, 'norm') else x.pooler_output
with torch.no_grad():
    t = proc(text=list(STYLES.values()), return_tensors='pt', padding=True)
    te = vec(model.get_text_features(**t)); te = te / te.norm(dim=-1, keepdim=True)
out = {}
for c in R:
    if c.get('rar') not in PLEINE: continue
    p = os.path.join(ICI, 'vignettes', c['id'] + '.jpg')
    if not os.path.exists(p): continue
    im = Image.open(p).convert('RGB'); w, h = im.size
    art = im.crop((int(w*.03), int(h*.03), int(w*.97), int(h*.62)))
    with torch.no_grad():
        ie = vec(model.get_image_features(**proc(images=art, return_tensors='pt'))); ie = ie / ie.norm(dim=-1, keepdim=True)
        out[c['id']] = [round(x, 4) for x in (100 * ie @ te.T).softmax(-1)[0].tolist()]
json.dump({'styles': list(STYLES), 'cartes': out}, open(os.path.join(ICI, 'genres.json'), 'w'))
print('cartes', len(out))
