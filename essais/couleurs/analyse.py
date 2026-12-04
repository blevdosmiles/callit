"""Essai « Ranger par couleur » (lancé une fois par GitHub Actions, gratuit).
Pour chaque carte de cartes.json : image officielle (TCGdex), couleurs dominantes de
l'illustration seule (sans le cadre), décors par un modèle CLIP, et « empreinte » d'image
(pour les cartes assorties). Sortie : resultats.json, empreintes.npy, vignettes/."""
import json, io, os, time, colorsys, urllib.request
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
cartes = json.load(open(os.path.join(ICI, 'cartes.json')))
os.makedirs(os.path.join(ICI, 'vignettes'), exist_ok=True)

PLEIN = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare',
         'Mega Hyper Rare', 'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare', 'Full Art Trainer'}

def telecharger(c):
    u = f"https://assets.tcgdex.net/en/{c['serie']}/{c['setId']}/{c['num']}/high.webp"
    req = urllib.request.Request(u, headers={'User-Agent': 'callit-essai'})
    return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert('RGB')

def image(c):
    for essai in range(5):
        try:
            time.sleep(.15)
            return telecharger(c)
        except Exception as e:
            if '404' in str(e) or essai == 4: raise
            time.sleep(4 * (essai + 1))

def illustration(im, c):
    w, h = im.size
    if c['rar'] in PLEIN:  # illustration sur toute la carte : on retire le bord, le nom et le texte du bas
        return im.crop((int(w*.06), int(h*.10), int(w*.94), int(h*.60)))
    return im.crop((int(w*.09), int(h*.115), int(w*.91), int(h*.49)))  # fenêtre d'illustration classique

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
    return cols

DECORS = {
    'nuit': 'at night with a dark starry sky', 'neige': 'in snow and ice', 'forêt': 'in a green forest',
    'sous l\'eau': 'underwater', 'mer': 'by the sea or on the ocean', 'plage': 'on a sunny beach',
    'ciel': 'flying in the sky among clouds', 'ville': 'in a city street with buildings', 'désert': 'in a sandy desert',
    'grotte': 'inside a dark cave', 'feu': 'surrounded by fire, lava or a volcano', 'fleurs': 'in a field of flowers',
    'espace': 'in outer space', 'maison': 'inside a house or a room', 'montagne': 'in rocky mountains',
    'rivière': 'by a river or a lake', 'herbe': 'in a grassy meadow', 'tempête': 'in a storm with lightning',
    'ruines': 'among ancient ruins', 'fond simple': 'on a plain abstract background with no scenery',
}

def vec(x):
    return x if hasattr(x, 'norm') else x.pooler_output

def main():
    import torch
    from transformers import CLIPModel, CLIPProcessor
    nom = 'openai/clip-vit-large-patch14'
    model, proc = CLIPModel.from_pretrained(nom).eval(), CLIPProcessor.from_pretrained(nom)
    modeles = ['an illustration of a Pokémon {}.', 'a drawing of a creature {}.', 'artwork showing a scene {}.']
    with torch.no_grad():
        t = proc(text=[m.format(v) for v in DECORS.values() for m in modeles], return_tensors='pt', padding=True)
        te = vec(model.get_text_features(**t)); te = te / te.norm(dim=-1, keepdim=True)
        te = te.view(len(DECORS), len(modeles), -1).mean(1); te = te / te.norm(dim=-1, keepdim=True)
    out, emb = [], []
    for k, c in enumerate(cartes):
        try:
            im = image(c)
        except Exception as e:
            print('image manquante', c['id'], e); continue
        art = illustration(im, c)
        with torch.no_grad():
            ie = vec(model.get_image_features(**proc(images=art, return_tensors='pt')))
            ie = ie / ie.norm(dim=-1, keepdim=True)
            pr = (100 * ie @ te.T).softmax(-1)[0].tolist()
        emb.append(ie[0].numpy().astype(np.float16))
        im.thumbnail((260, 363)); im.save(os.path.join(ICI, 'vignettes', c['id'] + '.jpg'), quality=80)
        out.append({**c, 'couleurs': palette(art), 'decors': {n: round(p, 3) for n, p in zip(DECORS, pr)}})
        if k % 50 == 0: print(k, c['id'])
    json.dump(out, open(os.path.join(ICI, 'resultats.json'), 'w'), ensure_ascii=False)
    np.save(os.path.join(ICI, 'empreintes.npy'), np.stack(emb))
    print('cartes', len(out))

if __name__ == '__main__':
    main()
