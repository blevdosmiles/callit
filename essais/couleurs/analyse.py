"""Essai « Ranger par couleur » (lancé une fois par GitHub Actions, gratuit).
Pour chaque carte de cartes.json : image officielle (TCGdex), couleurs dominantes de
l'illustration seule (sans le cadre), puis étiquettes de décor par un petit modèle CLIP.
Sortie : resultats.json + vignettes/ (pour fabriquer la planche)."""
import json, io, os, sys, colorsys, urllib.request
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
cartes = json.load(open(os.path.join(ICI, 'cartes.json')))
os.makedirs(os.path.join(ICI, 'vignettes'), exist_ok=True)

PLEIN = ('Illustration rare', 'Special illustration rare')

def image(c):
    v = os.path.join(ICI, 'vignettes', c['id'] + '.jpg')
    if os.path.exists(v): return Image.open(v).convert('RGB')  # déjà téléchargée (même image, réduite)
    import time
    for essai in range(4):
        try: return telecharger(c)
        except Exception:
            if essai == 3: raise
            time.sleep(5 * (essai + 1))

def telecharger(c):
    u = f"https://assets.tcgdex.net/en/{c['serie']}/{c['setId']}/{c['num']}/high.webp"
    req = urllib.request.Request(u, headers={'User-Agent': 'callit-essai'})
    return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert('RGB')

def illustration(im, c):
    w, h = im.size
    if c['rar'] in PLEIN:  # illustration sur toute la carte : on retire juste le bord et le bas (texte)
        return im.crop((int(w*.06), int(h*.10), int(w*.94), int(h*.62)))
    return im.crop((int(w*.10), int(h*.13), int(w*.90), int(h*.49)))  # fenêtre d'illustration classique

def kmeans(px, k=6, it=25):
    rng = np.random.default_rng(1)
    cen = px[rng.choice(len(px), k, replace=False)]
    for _ in range(it):
        lab = ((px[:, None] - cen[None]) ** 2).sum(-1).argmin(1)
        cen = np.array([px[lab == i].mean(0) if (lab == i).any() else cen[i] for i in range(k)])
    return cen, np.bincount(lab, minlength=k) / len(px)

def palette(art):
    a = np.asarray(art.resize((80, 60))).reshape(-1, 3).astype(float)
    cen, part = kmeans(a)
    cols = []
    for c, p in sorted(zip(cen, part), key=lambda x: -x[1]):
        r, g, b = c / 255
        hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
        cols.append({'hex': '#%02x%02x%02x' % tuple(int(v) for v in c), 'part': round(float(p), 3),
                     'teinte': round(hh * 360), 'lum': round(ll, 2), 'sat': round(ss, 2)})
    # couleur « principale » : la plus visible (part × saturation), pas forcément la plus grande
    vives = [x for x in cols if x['sat'] > .18 and .12 < x['lum'] < .9]
    princ = max(vives, key=lambda x: x['part'] * (x['sat'] + .2)) if vives else cols[0]
    return cols, princ

DECORS = {
    'nuit': 'at night with a dark starry sky', 'neige': 'in snow and ice', 'forêt': 'in a green forest',
    'mer': 'in the sea or underwater', 'plage': 'on a sunny beach', 'ciel': 'flying in the sky among clouds',
    'ville': 'in a city with buildings', 'désert': 'in a sandy desert', 'grotte': 'inside a dark cave',
    'volcan': 'near fire, lava or a volcano', 'fleurs': 'in a field of flowers', 'espace': 'in outer space',
    'maison': 'inside a house or a room', 'montagne': 'in rocky mountains', 'rivière': 'by a river or a lake',
    'fond simple': 'on a plain abstract background with no scenery',
    'herbe': 'in a grassy meadow', 'tempête': 'in a storm with lightning', 'ruines': 'among ancient ruins',
}

def main():
    import torch
    from transformers import CLIPModel, CLIPProcessor
    nom = 'openai/clip-vit-large-patch14'
    model, proc = CLIPModel.from_pretrained(nom), CLIPProcessor.from_pretrained(nom)
    modeles = ['an illustration of a Pokémon {}.', 'a drawing of a creature {}.', 'artwork showing a scene {}.']
    textes = [m.format(v) for v in DECORS.values() for m in modeles]
    out = []
    for c in cartes:
        try:
            im = image(c)
        except Exception as e:
            print('image manquante', c['id'], e); continue
        art = illustration(im, c)
        cols, princ = palette(art)
        with torch.no_grad():
            x = proc(text=textes, images=art, return_tensors='pt', padding=True)
            lg = model(**x).logits_per_image[0].view(len(DECORS), len(modeles)).mean(1)
            pr = lg.softmax(-1).tolist()
        sc = sorted(zip(DECORS, pr), key=lambda t: -t[1])
        im.thumbnail((360, 502)); im.save(os.path.join(ICI, 'vignettes', c['id'] + '.jpg'), quality=84)
        out.append({**c, 'couleurs': cols, 'principale': princ,
                    'decors': [{'nom': n, 'score': round(p, 3)} for n, p in sc[:4]]})
        print(c['id'], princ['hex'], sc[0])
    json.dump(out, open(os.path.join(ICI, 'resultats.json'), 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
