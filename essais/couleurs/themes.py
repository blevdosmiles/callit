"""v35 : thèmes de TOUTES les cartes Pokémon anglaises de la base (~21 500), demande de Jérémie 11/12 :
« beaucoup plus de thèmes ». CLIP ViT-L/14 sur l'illustration (fenêtre classique ou pleine carte) :
score pour ~60 thèmes, empreinte d'image, et 5 couleurs de la carte entière. Lancé en 12 morceaux sur GitHub.
Usage : python themes.py PART NB  → themes/themes-PART.npz"""
import json, io, os, sys, time, urllib.request
import numpy as np
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(ICI, '..', '..', 'data', 'cards.json')))
PLEIN = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare', 'Mega Hyper Rare',
         'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare', 'Full Art Trainer', 'Secret Rare', 'Character Rare',
         'Character Super Rare', 'Amazing Rare'}
THEMES = {
 'nuit étoilée': 'at night under a starry sky', 'lune': 'under a big full moon', 'coucher de soleil': 'at sunset with an orange sky',
 'aube': 'at sunrise with soft pink light', 'arc-en-ciel': 'with a rainbow', 'aurore boréale': 'under the northern lights',
 'espace': 'in outer space among planets and stars', 'ciel et nuages': 'flying high in a blue sky with clouds',
 'orage': 'in a storm with lightning', 'pluie': 'in the rain', 'brume': 'in fog and mist', 'vent': 'in strong wind with leaves blowing',
 'neige': 'in snow', 'banquise': 'on ice floes and glaciers', 'montagne': 'in high rocky mountains', 'volcan': 'near a volcano with lava',
 'feu': 'surrounded by flames', 'désert': 'in a sandy desert', 'canyon': 'in a red rock canyon', 'grotte': 'inside a dark cave',
 'cristaux': 'among glowing crystals', 'ruines': 'among ancient ruins', 'temple': 'in an ancient temple or shrine',
 'château': 'near a castle', 'forêt': 'in a dense green forest', 'jungle': 'in a tropical jungle', 'forêt automne': 'in an autumn forest with orange leaves',
 'cerisiers': 'under pink cherry blossoms', 'champ de fleurs': 'in a field of colorful flowers', 'jardin': 'in a garden',
 'prairie': 'in a grassy meadow', 'champignons': 'among giant mushrooms', 'marais': 'in a swamp or marsh', 'rivière': 'by a river',
 'lac': 'on a calm lake', 'cascade': 'near a waterfall', 'plage': 'on a sunny beach with sand', 'mer': 'on the open sea with waves',
 'sous l\'eau': 'underwater', 'récif corallien': 'in a colorful coral reef', 'abysses': 'in the dark deep ocean',
 'ville': 'in a city street with buildings', 'ville de nuit': 'in a city at night with neon lights', 'maison': 'inside a cozy house or bedroom',
 'cuisine': 'in a kitchen with food', 'nourriture': 'with lots of food and sweets', 'fête': 'at a party with decorations',
 'école': 'in a school or classroom', 'magasin': 'in a shop or market', 'laboratoire': 'in a laboratory with machines',
 'usine': 'in a factory with metal and pipes', 'train': 'with a train or a station', 'campagne': 'in the countryside with a farm',
 'parc': 'in a city park', 'sport': 'doing sports', 'musique': 'playing music', 'dormir': 'sleeping peacefully',
 'combat': 'in an intense battle with energy blasts', 'portrait': 'as a close-up portrait on a plain background',
 'abstrait': 'on an abstract colorful pattern background', 'fantôme': 'in a haunted spooky place with ghosts', 'halloween': 'in a halloween scene with pumpkins',
 'noël': 'in a christmas scene', 'bonbons': 'in a candy land', 'électrique': 'crackling with electricity', 'psychique': 'with psychic purple energy and swirls',
 'ombre': 'in deep darkness and shadows', 'lumière': 'glowing in bright holy light', 'métal': 'with shiny metallic surfaces',
}
def url(c, lang):
    s = D['sets'][c['s']]
    return D['imageBase'].replace('{lang}', lang).replace('{serie}', s['serie']).replace('{set}', s['id']).replace('{num}', c['num']).replace('high.webp', 'low.webp')
def image(c):
    for lang in ('en', 'fr', 'de'):
        for essai in range(3):
            try:
                r = urllib.request.urlopen(urllib.request.Request(url(c, lang), headers={'User-Agent': 'callit-essai'}), timeout=30)
                return Image.open(io.BytesIO(r.read())).convert('RGB')
            except Exception as e:
                if '404' in str(e): break
                time.sleep(3 * (essai + 1))
    return None
def art(im, rar):
    w, h = im.size
    if rar in PLEIN: return im.crop((int(w*.04), int(h*.04), int(w*.96), int(h*.62)))
    return im.crop((int(w*.09), int(h*.115), int(w*.91), int(h*.49)))
def couleurs(im):
    a = np.asarray(im.resize((40, 56))).reshape(-1, 3).astype(float); rng = np.random.default_rng(1)
    cen = a[rng.choice(len(a), 5, replace=False)]
    for _ in range(15):
        lab = ((a[:, None] - cen[None]) ** 2).sum(-1).argmin(1)
        cen = np.array([a[lab == i].mean(0) if (lab == i).any() else cen[i] for i in range(5)])
    part = np.bincount(lab, minlength=5) / len(a); o = np.argsort(-part)
    return np.concatenate([cen[o].ravel() / 255, part[o]]).astype(np.float16)
def vec(x): return x if hasattr(x, 'norm') else x.pooler_output
def main(part, nb):
    import torch
    from transformers import CLIPModel, CLIPProcessor
    torch.set_num_threads(4)
    nom = 'openai/clip-vit-large-patch14'
    model, proc = CLIPModel.from_pretrained(nom).eval(), CLIPProcessor.from_pretrained(nom)
    modeles = ['an illustration of a Pokémon {}.', 'a trading card artwork of a creature {}.']
    with torch.no_grad():
        t = proc(text=[m.format(v) for v in THEMES.values() for m in modeles], return_tensors='pt', padding=True)
        te = vec(model.get_text_features(**t)); te = te / te.norm(dim=-1, keepdim=True)
        te = te.view(len(THEMES), len(modeles), -1).mean(1); te = te / te.norm(dim=-1, keepdim=True)
    idx = [k for k, c in enumerate(D['cards']) if D['sets'][c['s']]['reg'] == 'en'][part::nb]
    ids, sc, em, co, t0 = [], [], [], [], time.time()
    lot = []
    def vider():
        if not lot: return
        with torch.no_grad():
            ie = vec(model.get_image_features(**proc(images=[a for _, a, _ in lot], return_tensors='pt')))
            ie = ie / ie.norm(dim=-1, keepdim=True); s = (ie @ te.T)
        for j, (k, _, cc) in enumerate(lot):
            ids.append(k); sc.append(s[j].numpy().astype(np.float16)); em.append(ie[j].numpy().astype(np.float16)); co.append(cc)
        lot.clear()
    for n, k in enumerate(idx):
        c = D['cards'][k]; im = image(c)
        if im is None: continue
        rar = D['rars'][c['r']] if c.get('r') is not None else ''
        lot.append((k, art(im, rar), couleurs(im)))
        if len(lot) == 16: vider()
        if n % 200 == 0: print(n, len(idx), round(time.time() - t0), flush=True)
    vider()
    os.makedirs(os.path.join(ICI, 'themes'), exist_ok=True)
    np.savez_compressed(os.path.join(ICI, 'themes', f'themes-{part:02d}.npz'), idx=np.array(ids), scores=np.stack(sc),
                        empreintes=np.stack(em), couleurs=np.stack(co), noms=np.array(list(THEMES)))
    print('fini', len(ids), 'sur', len(idx))
if __name__ == '__main__':
    main(int(sys.argv[1]), int(sys.argv[2]))
