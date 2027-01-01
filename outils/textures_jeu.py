#!/usr/bin/env python3
"""Textures du jeu (choix du 06/12/2026) : pour les cartes Écarlate et Violet et Méga-Évolution, récupère dans
les exports de malie.io (fichiers du jeu Pokémon TCG Live) le masque du foil (où la carte brille, et combien) et la
gravure (relief des cartes texturées), carte par carte. La carte 3D de la fiche s'en sert pour ses reflets
(fiche-reflets.js) ; les autres cartes gardent les reflets dessinés par CallIt! selon la rareté.

Sortie : textures/<set>/<num>.<v>.webp (blanc + transparence = force du foil), v = h (holo normal), e (gravure),
r (version reverse), et textures/index.json { clé de carte: "eh|en/sv1/sv1_en_001_std.etch.png", "r"… }
puis, après un « | » chacun, le motif du foil et son adresse chez malie.io : h ou r, une lettre (MOTIF), le chemin sans « .foil.png »
(après le 1er « | » : la gravure en pleine définition chez malie.io).
Les masques sont réduits (foil 128 px, gravure 320 px de large) : le site les sert comme fichiers de l'appli.

Usage : python3 outils/textures_jeu.py [set malie…]   (sans argument : tous les sets reliés)
"""
import io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDN = 'https://cdn.malie.io/file/malie-io/tcgl/export/'
SORTIE = os.path.join(RACINE, 'textures')
LARGEUR = {'h': 128, 'r': 128, 'e': 320}
# Sets de malie.io → nos sets (le reste est relié par le nom anglais)
FIXES = {'me5-5m': '30th', 'mebsp': 'mep', 'svbsp': 'svp', 'sve': 'sve', 'mee': 'mee'}
# Motif du foil dans le jeu → sa lettre (lue par fiche-reflets.js, MOTIF_JEU)
MOTIF = {'SV_HOLO': 'b', 'SUN_PILLAR': 'p', 'PIKACHU': 'p', 'RAINBOW': 'p', 'SV_ULTRA': 'g', 'SV_ULTRA_SCODIX': 'g', 'ACE_FOIL': 'g', 'FLAT_SILVER': 'm',
         'COSMOS': 'c', 'TINSEL': 't', 'CRACKED_ICE': 'i', 'ULTRA_GOLD_RAINBOW': 'o', 'RGB': 'v'}
RGB = {'001': 'R', '002': 'G', '003': 'B'}  # Mew RGB (30th Celebration)


def lire(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'callit-textures'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def num_court(n):
    return re.sub(r'^0+(?=.)', '', str(n))


def masque(png, largeur):
    """Image en niveaux de gris → blanc dont la transparence suit le gris (lu par mask-image)."""
    im = Image.open(io.BytesIO(png)).convert('RGBA')
    g = Image.new('L', im.size, 0)
    g.paste(im.convert('L'), mask=im.getchannel('A'))
    h = round(im.height * largeur / im.width)
    g = g.resize((largeur, h), Image.BILINEAR)
    out = Image.new('RGBA', g.size, (255, 255, 255, 0))
    out.putalpha(g)
    b = io.BytesIO()
    out.save(b, 'WEBP', quality=40, alpha_quality=40, method=4)
    return b.getvalue()


def main():
    db = json.load(open(os.path.join(RACINE, 'data', 'cards.json')))
    sets = {s['id']: i for i, s in enumerate(db['sets']) if s.get('reg') == 'en'}
    par_nom = {s['name'].get('en', '').lower(): s['id'] for s in db['sets'] if s.get('reg') == 'en' and s.get('serie') in ('sv', 'me')}
    cartes = {}
    for c in db['cards']:
        s = db['sets'][c['s']]
        if s.get('reg') == 'en' and s['id'] in sets:
            cartes[(s['id'], num_court(c['num']).upper())] = 'en:%s:%s' % (s['id'], c['num'])

    index = json.loads(lire(CDN + 'index.json'))
    en = index['en-US']
    voulus = sys.argv[1:] or list(en)
    chemin_index = os.path.join(SORTIE, 'index.json')
    res = json.load(open(chemin_index)) if os.path.exists(chemin_index) else {}
    travaux = []
    hd, motifs = {}, {}
    for k in voulus:
        v = en[k]
        nom = re.sub('<.*?>', '', v.get('name', '')).split('—')[-1].strip().lower()
        sid = FIXES.get(k) or par_nom.get(nom)
        if not sid:
            print('set non relié :', k, v.get('name')); continue
        for x in json.loads(lire(CDN + v['path'])):
            f, png = x.get('foil'), (x.get('images') or {}).get('tcgl', {}).get('png', {})
            if not f or not png.get('foil'):
                continue
            n = x['collector_number']['numerator']
            n = RGB.get(n, n) if k == 'me5-5m' else n
            cle = cartes.get((sid, num_court(n).upper()))
            if not cle:
                continue
            var = 'r' if f.get('mask') == 'REVERSE' else 'h'
            travaux.append((cle, sid, n, var, png['foil']))
            motifs.setdefault(cle, {})[var] = var + MOTIF.get(f.get('type'), 'p') + png['foil'].split('/cards/png/', 1)[1][:-len('.foil.png')]
            if var == 'h' and png.get('etch'):
                travaux.append((cle, sid, n, 'e', png['etch']))
                # gravure en pleine définition, lue par la fiche chez malie.io (via callitcards.com/api/image) : ses traits
                # font 1 à 2 px, une copie réduite les efface
                hd[cle] = png['etch'].split('/cards/png/', 1)[1]
        print(k, '→', sid)

    def faire(t):
        cle, sid, n, var, url = t
        dest = os.path.join(SORTIE, sid, '%s.%s.webp' % (num_court(n), var))
        if not os.path.exists(dest):
            try:
                data = masque(lire(url), LARGEUR[var])
            except Exception as e:
                print('échec', url, e); return None
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, 'wb').write(data)
        return cle, var

    with ThreadPoolExecutor(12) as ex:
        for r in ex.map(faire, travaux):
            if r:
                cle, var = r
                res[cle] = ''.join(sorted(set(res.get(cle, '').split('|')[0] + var)))
    os.makedirs(SORTIE, exist_ok=True)
    for cle, m in motifs.items():
        if cle in res:
            res[cle] = '|'.join([res[cle].split('|')[0], hd.get(cle, '')] + [m[v] for v in 'hr' if v in m])
    json.dump(dict(sorted(res.items())), open(chemin_index, 'w'), separators=(',', ':'))
    print(len(res), 'cartes avec textures')


if __name__ == '__main__':
    main()
