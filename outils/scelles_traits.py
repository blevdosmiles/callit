# CallIt! · Catalogue du scan des produits scellés (08/12/2026, fil « Scanner les produits scellés »).
# Pour chaque face avant de boîte de la salle 3D (salle3d/boites, photos du catalogue TCGplayer redressées par outils/boites_salle.py),
# 60 points remarquables avec leur empreinte ORB (scelles-traits.js, le même code que dans l'appli) :
#   data/scelles-traits.bin  : u32 n, u32 N, u32 debut[n+1], puis N empreintes de 32 octets
#   data/scelles-traits.json : { v, genere, img: [nom de l'image], cm: [[produits Cardmarket de data/sealed.json]], codes: { UPC: [produits] } }
# Codes-barres : UPC donnés par TCGplayer (tcgcsv.com), éditions américaines seulement ; un même UPC sert parfois à plusieurs variantes.
# Lancer : python3 outils/scelles_traits.py [--cache dossier]   (Pillow, numpy et node nécessaires)
import json, os, re, sys, subprocess, tempfile, time, datetime
import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else '/tmp/boites-cache'
HAUT = 240   # hauteur des faces du catalogue (la photo est lue à 400 px)
POINTS = 60  # points par face : essai du 08/12, 60 = 93 % en 1re place et 3,4 Mo ; 100 = 93 % et 5,7 Mo ; 40 = 91 %

def face_grise(chemin, ra=None):
    im = Image.open(chemin)
    # Boîtes vues de 3/4 (mode « b ») : l'image = face avant redressée (largeur ra × hauteur) + le côté collé à droite.
    # Le côté ne se voit pas sur une photo de face : on le retire (08/12, ETB Règne Delta raté sur la photo de Jérémie).
    if ra and im.width > round(im.height * ra) + 2: im = im.crop((0, 0, round(im.height * ra), im.height))
    if im.mode == 'RGBA':  # découpe (displays, tins) : posée sur du blanc, recadrée sur la boîte
        fond = Image.new('RGB', im.size, (255, 255, 255)); fond.paste(im, mask=im.split()[3])
        bb = im.split()[3].point(lambda a: 255 if a > 128 else 0).getbbox()
        im = fond.crop(bb) if bb else fond
    g = im.convert('L')
    w = max(64, round(g.width * HAUT / g.height))
    return g.resize((w, HAUT), Image.LANCZOS)

def telecharger(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0: return True
    r = subprocess.run(['curl', '-sS', '-f', '-m', '60', '-o', dest, url]); time.sleep(.15)
    return r.returncode == 0

def codes_tcgplayer():
    os.makedirs(CACHE + '/tcg', exist_ok=True)
    if not telecharger('https://tcgcsv.com/tcgplayer/3/groups', CACHE + '/groups.json'): return {}, {}
    upc, soeur = {}, {}   # soeur : la même tin dans sa forme américaine (25/12/2026)
    for x in json.load(open(CACHE + '/groups.json'))['results']:
        p = f"{CACHE}/tcg/{x['groupId']}.json"
        if not telecharger(f"https://tcgcsv.com/tcgplayer/3/{x['groupId']}/products", p): continue
        noms = {}
        for q in json.load(open(p))['results']:
            ex = {e['name']: e['value'] for e in q.get('extendedData', [])}
            u = ''.join(c for c in str(ex.get('UPC') or '') if c.isdigit())
            if 'Number' in ex: continue
            nom = re.sub(r'\s*\(?international(?: version)?\)?', '', q['name'], flags=re.I); noms[nom, nom != q['name']] = str(q['productId'])
            if len(u) >= 11: upc[str(q['productId'])] = u
        soeur.update({i: noms[nom, False] for (nom, europe), i in noms.items() if europe and (nom, False) in noms})
    return upc, soeur

def main():
    idx = json.load(open(os.path.join(ICI, 'salle3d', 'boites', 'index.json')))['p']
    # Les produits d'Asie (repère de data/sealed.json) n'entrent pas tout seuls : leur scan n'a pas encore été essayé (25/12/2026)
    items = json.load(open(os.path.join(ICI, 'data', 'sealed.json')))['items']; asie = {str(x[0]) for x in items if len(x) > 8 and x[8]}
    connues = set(json.load(open(os.path.join(ICI, 'data', 'scelles-traits.json')))['img'])
    par_img, ra = {}, {}
    for cm, v in idx.items():
        if cm in asie and v[0] not in connues: continue
        par_img.setdefault(v[0], []).append(int(cm)); ra[v[0]] = v[1] if v[3] == 'b' else None
    imgs = sorted(par_img)
    tmp = tempfile.mkdtemp(prefix='scelles-')
    with open(os.path.join(tmp, 'liste.txt'), 'w') as f:
        for n in imgs:
            g = face_grise(os.path.join(ICI, 'salle3d', 'boites', n + '.webp'), ra[n])
            open(os.path.join(tmp, n + '.g'), 'wb').write(np.array([g.width, g.height], np.uint32).tobytes() + g.tobytes())
            f.write(n + '\n')
    subprocess.run(['node', os.path.join(ICI, 'outils', 'scelles_traits_node.js'), tmp, str(POINTS), os.path.join(ICI, 'data', 'scelles-traits.bin')], check=True)
    upc, soeur = codes_tcgplayer() if '--sans-codes' not in sys.argv else ({}, {})
    noms = {x[0]: x[1].replace(' (EU Version)', '') for x in items}; tous = set(noms.values()); codes = {}
    for n in imgs:
        t = n.rstrip('dt')   # « d » : photo détourée, « t » : couvercle d'une mini tin
        # Cardmarket n'a parfois qu'un produit pour la tin d'Europe et l'américaine : le code américain y mène aussi
        for i, l in ((t, par_img[n]), (soeur.get(t), [c for c in par_img[n] if noms.get(c, '') + ' (US Version)' not in tous])):
            if l and i in upc: codes.setdefault(upc[i].zfill(13)[-12:], []).extend(l)  # UPC-A sur 12 chiffres
    json.dump({'v': 1, 'genere': datetime.date.today().isoformat(), 'points': POINTS, 'img': imgs, 'cm': [sorted(par_img[n]) for n in imgs],
               'codes': {k: sorted(set(v)) for k, v in codes.items()}},
              open(os.path.join(ICI, 'data', 'scelles-traits.json'), 'w'), separators=(',', ':'))
    print(len(imgs), 'faces,', sum(len(v) for v in par_img.values()), 'produits,', len(codes), 'codes-barres')

if __name__ == '__main__':
    main()
