# CallIt! · Photos des produits des prochaines sorties (06/12/2026, Jérémie : « on pourrait pas mettre l'ETB de Poings Fluides ? »).
# Même source et même décision que les boîtes de la salle 3D (outils/boites_salle.py, 4/12) : photos du catalogue TCGplayer
# (recopié chaque jour par tcgcsv.com) ; on retire si un ayant droit le demande (supprimer img/sorties/ et data/sorties-images.json).
# Pour chaque sortie Pokémon à venir de data/sorties.json : on trouve son extension chez TCGplayer par le nom anglais, puis chaque
# produit annoncé (Coffret Dresseur d'élite, Présentoir…) ; la photo est détourée (fond blanc rendu transparent) et rangée en webp.
# Écrit img/sorties/<produit>.webp et data/sorties-images.json { <id sortie>: { hero, p: { <nom du produit>: <image> } } }.
# Lancer : python3 outils/sorties_images.py   (Pillow nécessaire)
import json, os, re, subprocess, time, datetime, io
from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(ICI, 'img', 'sorties')
CACHE = '/tmp/sorties-images'

def lire(url):
    r = subprocess.run(['curl', '-sS', '-f', '-m', '60', url], capture_output=True)
    time.sleep(.15)
    return r.stdout if r.returncode == 0 else None

# Nom français du produit annoncé → nom TCGplayer (sans les caisses, demi-présentoirs, exclusivités)
SORTES = [
    (r'élite|elite', r'^.* Elite Trainer Box$'),
    (r'présentoir|display', r'^.* Booster Box$'),
    (r'blister', r'^.* 3-Pack Blister(?! Case).*$'),
    (r'stratégies et combats|build', r'^.* Build & Battle Box$'),
    (r'à suspendre|sleeved', r'^.* Sleeved Booster Pack$'),
    (r'lot de boosters|bundle', r'^.* Booster Bundle$'),
    (r'^booster$', r'^.* Booster Pack$'),
]
HERO = [r'élite|elite', r'présentoir|display', r'^booster$', r'à suspendre']

def detourer(im):
    """Fond blanc → transparent, en partant des bords (le blanc de la boîte reste). Bord net et lisse (06/12/2026, Jérémie :
    « bords rugueux ») : masque calculé en grand, rogné d'un pixel pour retirer le liseré blanc, adouci, puis réduit."""
    from PIL import ImageFilter, ImageChops
    im = im.convert('RGB')
    w, h = im.size
    cadre = Image.new('RGB', (w + 2, h + 2), (255, 255, 255)); cadre.paste(im, (1, 1))
    ImageDraw.floodfill(cadre, (0, 0), (255, 0, 255), thresh=40)
    r, g, b = cadre.split()
    # fond = pixels repeints en magenta pur
    fond = ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v == 255 else 0), b.point(lambda v: 255 if v == 255 else 0)), g.point(lambda v: 255 if v == 0 else 0))
    alpha = ImageChops.invert(fond).crop((1, 1, w + 1, h + 1))
    alpha = alpha.filter(ImageFilter.MedianFilter(5))      # bouche les trous et les dents dues au bruit JPEG
    alpha = alpha.filter(ImageFilter.MinFilter(5))         # rogne 2 px : plus de liseré blanc
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.2))    # bord doux
    out = im.convert('RGBA'); out.putalpha(alpha)
    bb = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
    return out.crop(bb) if bb else out

def main():
    os.makedirs(DOSSIER, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
    sorties = json.load(open(os.path.join(ICI, 'data', 'sorties.json')))['sorties']
    groupes = json.loads(lire('https://tcgcsv.com/tcgplayer/3/groups'))['results']
    auj = datetime.date.today().isoformat()
    sortie_json = os.path.join(ICI, 'data', 'sorties-images.json')
    out = json.load(open(sortie_json)) if os.path.exists(sortie_json) else {}
    for s in sorties:
        if (s.get('jeu') or 'pkm') != 'pkm' or s['zone'] != 'int' or s['d'] < auj[:len(s['d'])] or not s.get('p'): continue
        en = (s['n'].get('en') or '').split('—')[-1].strip()
        g = next((x for x in groupes if en and x['name'].lower().endswith(en.lower())), None)
        if not g: print('pas trouvé :', en); continue
        prods = json.loads(lire(f"https://tcgcsv.com/tcgplayer/3/{g['groupId']}/products"))['results']
        prods = [q for q in prods if not any(e['name'] in ('Number', 'Rarity') for e in q.get('extendedData', []))]
        res = {'p': {}}
        for nom, _ in s['p']:
            motif = next((t for f, t in SORTES if re.search(f, nom, re.I)), None)
            q = motif and next((q for q in prods if re.match(motif, q['name']) and 'Pokemon Center' not in q['name']), None)
            if not q: continue
            fichier = f"{q['productId']}.webp"
            if not os.path.exists(os.path.join(DOSSIER, fichier)):
                brut = lire(f"https://tcgplayer-cdn.tcgplayer.com/product/{q['productId']}_in_1000x1000.jpg")
                if not brut: continue
                im = detourer(Image.open(io.BytesIO(brut)))
                im.thumbnail((640, 640), Image.LANCZOS)
                im.save(os.path.join(DOSSIER, fichier), 'WEBP', quality=82, method=6)
            res['p'][nom] = 'img/sorties/' + fichier
            print(s['id'], nom, '→', q['name'])
        hero = next((res['p'][n] for h in HERO for n, _ in s['p'] if n in res['p'] and re.search(h, n, re.I)), None)
        if hero: res['hero'] = hero; out[s['id']] = res
    json.dump(out, open(sortie_json, 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
