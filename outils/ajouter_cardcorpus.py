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

Promos japonaises (04/12/2026) : chaque carte reçoit aussi son produit Cardmarket (marketplaces/{set}.json de CardCorpus,
champ cm, avec la cote déjà relevée dans data/cm_extra.json en attendant le relevé du jour), le nom de l'événement ou
de l'offre qui l'a distribuée (champ ev, ex. « Munch: A Retrospective ») et, sans numéro imprimé, le champ nn.

Les fichiers sont lus sur raw.githubusercontent.com (la copie publique du dépôt), joignable aussi depuis nos machines.
Relancé, l'outil ne change plus rien.

Usage : python3 outils/ajouter_cardcorpus.py zh-hans/gem-pack-volume-1 zh-hans/gem-pack-volume-2 …
        python3 outils/ajouter_cardcorpus.py english/mcdonald-s-collection-2026     (set occidental : voir OUEST)
        python3 outils/ajouter_cardcorpus.py --dossier copie/ zh-hans/gem-pack-volume-1     (fichiers déjà téléchargés :
        copie/gem-pack-volume-1.json,
        et copie/mk-gem-pack-volume-1.json pour les produits Cardmarket)
"""
import json, os, re, sys, time, unicodedata, urllib.request

SOURCE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1/sets/%s.json'
MARCHES = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1/marketplaces/%s.json'
# Sets sans code chez CardCorpus (promos japonaises anciennes, 04/12/2026) : code donné ici, jamais déjà pris dans la base
CODES = {'japanese/corocoro-comics': 'CoroCoro-P', 'japanese/j-promos': 'J-P', 'japanese/p-promos': 'P-P', 'japanese/t-promos': 'T-P'}
LANGUE = {'zh-Hans': 'zh-cn', 'zh-Hant': 'zh-tw', 'ja': 'ja', 'ko': 'ko', 'th': 'th', 'id': 'id'}
# Raretés CardCorpus → écriture déjà utilisée dans la base (data/cards.json « rars »)
RARETE = {'Double Rare': 'Double rare', 'Illustration Rare': 'Illustration rare', 'Special Illustration Rare': 'Special illustration rare',
          'Hyper Rare': 'Hyper rare', 'Shiny Rare': 'Shiny rare'}
# Série (pour l'adresse TCGdex, qui n'a pas ces cartes : sans effet sur l'image) selon l'époque CardCorpus
SERIE = {'scarlet-violet': 'SV', 'sword-shield': 'S', 'sun-moon': 'SM', 'mega-evolution': 'M', 'xy': 'XY', 'black-white': 'BW',
         'legend': 'L', 'platinum': 'DP', 'diamond-pearl': 'DP', 'pcg-era': 'PCG', 'advanced-generation': 'ADV',
         'e-card-era': 'e', 'original-era': 'PMCG'}
# Ordre des champs d'une carte, le même que dans le reste de la base (outils/donnees_appli.py le vérifie)
ORDRE = ['n', 'num', 's', 'tot', 'i', 'r', 'dex', 't', 'cm', 'p', 'f', 'nn', 'np', 'ev']
D36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def lire(sid, dossier=None, url=SOURCE, prefixe=''):
    if dossier:
        chemin = os.path.join(dossier, prefixe + sid.split('/')[-1] + '.json')
        return json.load(open(chemin, encoding='utf-8')) if os.path.exists(chemin) or not prefixe else {}
    for t in range(3):
        try:
            req = urllib.request.Request(url % sid, headers={'User-Agent': 'CallIt-donnees'})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except Exception as e:
            if prefixe and getattr(e, 'code', None) == 404:
                return {}   # pas de fiche des marchés pour ce set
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


def produit_cm(m):
    """Le produit Cardmarket d'une carte d'après marketplaces/{set}.json : celui de la variante standard, sinon le seul."""
    if not m:
        return None
    for v in (m.get('variants') or {}).values():
        p = (v.get('cardmarket') or {}).get('product')
        if p and len(m.get('variants')) == 1:
            return p
    std = ((m.get('variants') or {}).get('plain') or {}).get('cardmarket') or {}
    if std.get('product'):
        return std['product']
    lst = m.get('cardmarket') or []
    return lst[0] if len(lst) == 1 else None


def evenement(c):
    """Où la carte a été distribuée (événement, magazine, boutique…), d'après la variante standard."""
    vs = c.get('variants') or []
    v = next((v for v in vs if v.get('id') == c.get('defaultVariant')), vs[0] if vs else {})
    ds = v.get('distributions') or []
    return ds[0].get('name') if len(ds) == 1 else None


# Sets occidentaux pas encore chez TCGdex (08/12/2026) : code du set dans la base (même forme que TCGdex, « 2024sv »),
# nom dans chaque langue où le set est sorti, et langues des noms de cartes (seulement les pays où il est distribué).
# McDonald's 2026 (M26) : sorti en France et en Espagne en novembre 2026, en Allemagne en décembre (Pokeguardian, Dexerto).
OUEST = {
    'english/mcdonald-s-collection-2026': {
        'id': '2026me', 'serie': 'mc', 'langues': ['en', 'fr', 'es', 'de'],
        'nom': {'en': "McDonald's Collection 2026", 'fr': "Collection McDonald's 2026", 'de': "McDonald's Kollektion 2026",
                'es': "Colección de McDonald's 2026"}},
}


def noms_base(d, c, langues):
    """Noms de la carte dans chaque langue, repris d'une carte occidentale déjà dans la base qui a le même nom anglais
    (la même espèce quand il y en a une) : CardCorpus ne donne que le nom anglais."""
    en = c.get('englishName') or c['name']
    esp = {x['id'] for x in c.get('species') or []}
    occ = {k for k, s in enumerate(d['sets']) if s['reg'] == 'en'}
    # La carte réimprimée elle-même d'abord (même illustrateur : même dessin, même type d'énergie), puis le plus de langues
    ill = cle(c.get('credit'))
    rang = lambda x: (cle(d['ills'][x['i']]) == ill if x.get('i') is not None and ill else False, len(x['n']))
    meilleur = None
    for x in d['cards']:
        if x['s'] in occ and (x.get('n') or {}).get('en') == en and (not esp or x.get('dex') in esp):
            if meilleur is None or rang(x) > rang(meilleur):
                meilleur = x
    n = {'en': en}
    if meilleur:
        n.update({l: v for l, v in meilleur['n'].items() if l in langues and v})   # dans l'ordre des langues de la base
    return n, meilleur


def ajouter_ouest(d, im, j, o, marches=None):
    if any(s['id'] == o['id'] and s['reg'] == 'en' for s in d['sets']):
        print('%s (%s) : déjà dans la base, rien changé' % (o['id'], j['name']))
        return 0
    date = ((j.get('released') or {}).get('date') or '')[:10]
    d['sets'].append({'id': o['id'], 'reg': 'en', 'serie': o['serie'], 'date': date, 'count': j.get('printedTotal') or len(j['cards']),
                      'name': o['nom']})
    si = len(d['sets']) - 1
    marches = (marches or {}).get('cards') or {}
    deja = {x['cm'] for x in d['cards'] if x.get('cm')}
    n = 0
    for c in j['cards']:
        court = (c.get('number') or {}).get('short') or c['id']
        noms, modele = noms_base(d, c, o['langues'])
        carte = {'n': noms, 'num': court.lstrip('0') or court, 's': si}
        i = illustrateur(d, c.get('credit'))
        if i is not None:
            carte['i'] = i
        esp = [x['id'] for x in c.get('species') or []]
        if len(esp) == 1:
            carte['dex'] = esp[0]
        if modele and modele.get('t') is not None:
            carte['t'] = modele['t']   # type d'énergie : celui de la même carte déjà dans la base
        cm = produit_cm(marches.get(c['id']))
        if cm and cm not in deja:
            carte['cm'] = cm
            deja.add(cm)
        if any(v.get('finish') == 'holo' for v in c.get('variants') or []):
            carte['f'] = 1
        carte = {k: carte[k] for k in ORDRE if k in carte}
        d['cards'].append(carte)
        k = len(d['cards']) - 1
        f = (c.get('picture') or {}).get('front') or {}
        if f.get('image') and not f.get('watermark'):
            im['cc'][str(k)] = f['image']
        n += 1
        if modele:
            print('  %s %s : noms et type repris de %s %s' % (carte['num'], c['name'], d['sets'][modele['s']]['id'], modele['num']))
        if len(noms) < len(o['langues']):
            print('  %s : noms trouvés seulement en %s' % (c['name'], ', '.join(noms)))
    print('%s (%s) : %d cartes ajoutées, %d avec image' % (o['id'], j['name'], n, sum(1 for k in range(len(d['cards']) - n, len(d['cards'])) if str(k) in im['cc'])))
    return n


def ajouter(d, im, j, marches=None, extra=None):
    if j['id'] in OUEST:
        return ajouter_ouest(d, im, j, OUEST[j['id']], marches)
    code = j.get('printedCode') or j.get('code') or CODES.get(j['id'])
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
    marches = (marches or {}).get('cards') or {}
    extra = extra or {}
    deja = {x['cm'] for x in d['cards'] if x.get('cm')}
    courts = [(c.get('number') or {}).get('short') for c in j['cards']]
    n = 0
    for c in j['cards']:
        court = (c.get('number') or {}).get('short')
        num = court if court and courts.count(court) == 1 else c['id']
        imprime = (c.get('number') or {}).get('printed') or ''
        carte = {'n': {l: c['name']}, 'num': num, 's': si}
        if not court:
            carte['nn'] = 1   # pas de numéro imprimé : l'identifiant CardCorpus sert de clé, il n'est pas affiché
        m = re.match(r'^\s*[^/]+/\s*(\d+)\s*$', imprime)
        if court and not m and (imprime or court) != num:
            # numéro affiché tel qu'imprimé (« 286/SM-P », « No. 025 ») ; la clé reste num (identifiant si le numéro se répète)
            carte['np'] = imprime or court
        # Nom anglais : pour les dresseurs (pas d'espèce pour traduire le nom) et quand CardCorpus n'a pas le nom japonais
        # (vieilles promos « Ivy Pikachu », « Pokémon Illustrator » : le nom donné est déjà l'anglais)
        if c.get('englishName') and (not c.get('species') or not re.search(r'[\u3040-\u30ff\u4e00-\u9fff]', c['name'])):
            carte['n']['en'] = c['englishName']
        ev = evenement(c)
        if ev:
            carte['ev'] = ev
        cm = produit_cm(marches.get(c['id']))
        if cm and cm not in deja:
            carte['cm'] = cm
            deja.add(cm)
            x = extra.get(cm)   # cote déjà relevée tant qu'elle était « hors base » ; le relevé du jour la remplace
            if x:
                low, trend, avg30, avg7, avg1 = x[4:9]
                vals = {'low': low, 'trend': trend, 'avg30': avg30, 'avg7': avg7, 'avg1': avg1, 'trendHolo': 0}
                carte['p'] = [vals.get(f, 0) for f in d['priceFields']]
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
        carte = {k: carte[k] for k in ORDRE if k in carte}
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
    extra = {x[0]: x for x in (json.load(open('data/cm_extra.json', encoding='utf-8')).get('items') or [])}
    total = sum(ajouter(d, im, lire(sid, dossier), lire(sid, dossier, MARCHES, 'mk-'), extra) for sid in args)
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
