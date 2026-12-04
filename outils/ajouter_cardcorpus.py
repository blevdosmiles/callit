"""Ajoute à data/cards.json des sets absents de TCGdex, pris dans CardCorpus (cartes chinoises « Gem Pack »…).

CardCorpus (github.com/cardcorpus/pokemon-card-dataset) est une base ouverte sous licence CC BY 4.0 : citer « CardCorpus ».
Ses images (img.cardcorpus.com) sont servies exprès pour les applis ; comme pour TCGdex, les dessins restent à Pokémon.

Pour chaque set demandé (son adresse chez CardCorpus, par exemple zh-hans/gem-pack-volume-1) :
 - le set est ajouté à la fin de data/cards.json, sous son code imprimé (CBB1C) : région « ja » (cartes asiatiques),
   nom chinois et nom anglais, date de sortie ; s'il y est déjà, rien n'est changé ;
 - ses cartes sont ajoutées à la fin (les numéros des cartes déjà là ne bougent pas) : nom dans la langue de la carte,
   numéro (« 0101 ») et total imprimé à côté (« /07 », champ tot), illustrateur, rareté, espèce (n° de Pokédex), holo ;
 - data/images.json : l'image CardCorpus de chaque carte (clé cc), et « pas d'image TCGdex » dans le masque.
   La vérification de chaque semaine (outils/verifier_images.py, par_series) retrouve ces mêmes images par le code du set.

Les fichiers sont lus sur raw.githubusercontent.com (la copie publique du dépôt), joignable aussi depuis nos machines.
Relancé, l'outil ne change plus rien.

Usage : python3 outils/ajouter_cardcorpus.py zh-hans/gem-pack-volume-1 zh-hans/gem-pack-volume-2 …
        python3 outils/ajouter_cardcorpus.py --dossier copie/ zh-hans/gem-pack-volume-1     (fichiers déjà téléchargés :
        copie/gem-pack-volume-1.json)
"""
import json, os, re, sys, time, unicodedata, urllib.request

SOURCE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1/sets/%s.json'
LANGUE = {'zh-Hans': 'zh-cn', 'zh-Hant': 'zh-tw', 'ja': 'ja', 'ko': 'ko', 'th': 'th', 'id': 'id'}
# Raretés CardCorpus → écriture déjà utilisée dans la base (data/cards.json « rars »)
RARETE = {'Double Rare': 'Double rare', 'Illustration Rare': 'Illustration rare', 'Special Illustration Rare': 'Special illustration rare',
          'Hyper Rare': 'Hyper rare', 'Shiny Rare': 'Shiny rare'}
# Série (pour l'adresse TCGdex, qui n'a pas ces cartes : sans effet sur l'image) selon l'époque CardCorpus
SERIE = {'scarlet-violet': 'SV', 'sword-shield': 'S', 'sun-moon': 'SM', 'mega-evolution': 'M'}
D36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def lire(sid, dossier=None):
    if dossier:
        return json.load(open(os.path.join(dossier, sid.split('/')[-1] + '.json'), encoding='utf-8'))
    for t in range(3):
        try:
            req = urllib.request.Request(SOURCE % sid, headers={'User-Agent': 'CallIt-donnees'})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except Exception as e:
            if t == 2:
                sys.exit('ERREUR : %s illisible (%s)' % (sid, e))
            time.sleep(5 * (t + 1))


def cle(nom):
    s = unicodedata.normalize('NFKD', nom or '')
    return ''.join(ch for ch in s.lower() if ch.isalnum())


def illustrateur(d, nom):
    """Index de l'illustrateur : écriture déjà dans la base (mêmes lettres, ou prénom et nom inversés), sinon ajouté."""
    if not nom:
        return None
    ills = d['ills']
    par_cle = {cle(x): k for k, x in enumerate(ills)}
    mots = nom.split()
    for essai in (nom, ' '.join(reversed(mots)) if len(mots) == 2 else None):
        if essai and cle(essai) in par_cle:
            return par_cle[cle(essai)]
    ills.append(nom)
    return len(ills) - 1


def ajouter(d, im, j):
    code = j.get('printedCode') or j.get('code')
    if not code:
        sys.exit('ERREUR : %s sans code de set' % j['id'])
    if any(s['id'] == code and s['reg'] == 'ja' for s in d['sets']):
        print('%s (%s) : déjà dans la base, rien changé' % (code, j['name']))
        return 0
    l = LANGUE.get(j.get('language'))
    if not l:
        sys.exit('ERREUR : langue %s non prévue' % j.get('language'))
    era = (j.get('era') or {}).get('id', '').split('/')[-1]
    date = ((j.get('released') or {}).get('date') or '')[:10]
    d['sets'].append({'id': code, 'reg': 'ja', 'serie': SERIE.get(era, era), 'date': date, 'count': 0,
                      'name': {l: j['name'], 'en': j.get('englishName') or j['name']}})
    si = len(d['sets']) - 1
    rars = d['rars']
    n = 0
    for c in j['cards']:
        num = (c.get('number') or {}).get('short') or c['id']
        imprime = (c.get('number') or {}).get('printed') or ''
        carte = {'n': {l: c['name']}, 'num': num, 's': si}
        m = re.match(r'^\s*[^/]+/\s*(\d+)\s*$', imprime)
        if m:
            carte['tot'] = m.group(1)
        i = illustrateur(d, c.get('credit'))
        if i is not None:
            carte['i'] = i
        r = RARETE.get(c.get('rarity'), c.get('rarity'))
        if r:
            if r not in rars:
                rars.append(r)
            carte['r'] = rars.index(r)
        esp = [x['id'] for x in c.get('species') or []]
        if len(esp) == 1:
            carte['dex'] = esp[0]
        # Tous holo (« every card is a holo ») : motif d'énergie, Poké Ball, étoiles, Master Ball, tampon…
        fin = {v.get('finish') for v in c.get('variants') or []}
        if fin and fin != {'normal'}:
            carte['f'] = 1
        d['cards'].append(carte)
        k = len(d['cards']) - 1
        f = (c.get('picture') or {}).get('front') or {}
        if f.get('image') and not f.get('watermark'):
            im['cc'][str(k)] = f['image']
        n += 1
    print('%s (%s) : %d cartes ajoutées, %d avec image' % (code, j['name'], n, sum(1 for k in range(len(d['cards']) - n, len(d['cards'])) if str(k) in im['cc'])))
    return n


def main():
    args = sys.argv[1:]
    dossier = None
    if args[:1] == ['--dossier']:
        dossier, args = args[1], args[2:]
    if not args:
        sys.exit(__doc__)
    d = json.load(open('data/cards.json', encoding='utf-8'))
    im = json.load(open('data/images.json', encoding='utf-8'))
    avant = len(d['cards'])
    if im.get('cards') == d['generated'] and len(im['mask']) != 2 * avant:
        sys.exit('ERREUR : le masque de data/images.json ne correspond pas à data/cards.json')
    total = sum(ajouter(d, im, lire(sid, dossier)) for sid in args)
    if not total:
        return
    if im.get('cards') == d['generated']:
        im['mask'] += '00' * (len(d['cards']) - avant)   # pas d'image TCGdex pour ces cartes : l'image CardCorpus est montrée
    with open('data/cards.json', 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    with open('data/images.json', 'w', encoding='utf-8') as f:
        json.dump(im, f, ensure_ascii=False, separators=(',', ':'))
    print('Base : %d → %d cartes' % (avant, len(d['cards'])))


if __name__ == '__main__':
    main()
