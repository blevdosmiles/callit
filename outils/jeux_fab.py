"""Base Flesh and Blood pour l'appli.

Fiches : jeu de données ouvert « the-fab-cube » (github.com/the-fab-cube/flesh-and-blood-cards,
« use it for whatever projects you like »), branche develop, en anglais. La branche main ne suit que les
versions numérotées : ses adresses d'images étaient périmées pour les anciens sets (24/12/2026).
Images : celles de Legend Story Studios indiquées par ce jeu de données ; outils/jeux_images.py
en fait des miniatures (img/fab/), la fiche carte affiche l'image officielle.
Prix : guide de prix public Cardmarket (price_guide_16.json). Cardmarket ne donne ni le numéro
de la carte ni le nom de l'extension : on relie par le nom (+ la couleur) dans l'extension
qui a le plus de noms en commun avec le set (voir relier_cardmarket dans jeux_commun.py).

Une fiche = une impression (numéro + édition + illustration). Les versions brillantes d'une même
impression restent sur la même fiche (Cardmarket les vend sous le même produit).

Usage : python3 outils/jeux_fab.py dossier/ data/jeux/fab.json
  dossier/ contient card.json, set.json (the-fab-cube), products_singles_16.json, price_guide_16.json
"""
import json, sys, os, re, collections
from jeux_commun import Index, adresses_inconnues, cardmarket_prices, write, nom_cle, relier_cardmarket

src, dst = sys.argv[1:3]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
raw, set_list = J('card.json'), J('set.json')
prices, gdate = cardmarket_prices(os.path.join(src, 'price_guide_16.json'))
produits = J('products_singles_16.json')['products']

COULEURS = ('Red', 'Yellow', 'Blue')
FAUTES = {'Yelllow': 'Yellow', 'Bleu': 'Blue'}  # fautes vues dans les noms Cardmarket
for p in produits:
    n, col = p['name'], ''
    m = re.search(r' \((\w+)\)$', n)
    if m and FAUTES.get(m.group(1), m.group(1)) in COULEURS:
        col, n = FAUTES.get(m.group(1), m.group(1)), n[:m.start()]
    p['cle'] = nom_cle(n) + ('|' + col if col else '')
avec_couleur = {p['cle'].split('|')[0] for p in produits if '|' in p['cle']}

RAR = {'C': 'Commune', 'R': 'Rare', 'S': 'Super rare', 'M': 'Majestique', 'L': 'Légendaire', 'F': 'Fabuleuse',
       'T': 'Jeton', 'P': 'Promo', 'B': 'Basique', 'V': 'Marvel'}
CLASSES = ['Warrior', 'Guardian', 'Ninja', 'Brute', 'Ranger', 'Runeblade', 'Wizard', 'Mechanologist', 'Illusionist',
           'Assassin', 'Necromancer', 'Bard', 'Merchant', 'Shapeshifter', 'Thief', 'Pirate', 'Adjudicator', 'Generic']
EDITION = {'A': 'Alpha', 'F': '1re édition', 'U': 'Unlimited'}
ART = {'EA': 'EA', 'FA': 'FA', 'AA': 'AA', 'AB': 'AB', 'AT': 'AT'}
IMG = re.compile(r'^https://(?:legendstory-production-s3-public\.s3\.amazonaws\.com|d2wlb52bya4y8z\.cloudfront\.net)/media/cards/large/([\w-]+)\.webp$')
# Quelques promos et jetons ne sont que sur l'ancien serveur de Legend Story Studios : leur miniature est prise là (« ailleurs », jeux_images.py)
IMG_ANCIEN = re.compile(r'^https://storage\.googleapis\.com/fabmaster/cardfaces/(?:[\w-]+/)+([\w-]+)\.png$')
ailleurs = {}
# Adresses du jeu de données sans image au bout (24/12/2026) : la même carte est sous cet autre nom
NOM_JUSTE = {'GEM071': 'GEM071-CF', 'FAB402-CF': 'FAB402'}

sinfo = {s['id']: s for s in set_list}
editions_par_set = collections.defaultdict(set)
for c in raw:
    for pr in c['printings']: editions_par_set[pr['set_id']].add(pr['edition'])

ills, rars, types = Index(), Index(), Index()
sets, set_pos, cards, items, vus = [], {}, [], [], {}
for c in raw:
    col = c.get('color') if c.get('color') in COULEURS else ''
    base = nom_cle(c['name'])
    cle = base + ('|' + col if col and base in avec_couleur else '')
    cls = next((t for t in c.get('types') or [] if t in CLASSES), 'Generic')
    nom = c['name'] + (f' ({col})' if col else '')
    for pr in c['printings']:
        sid, ed = pr['set_id'], pr['edition']
        plusieurs = len(editions_par_set[sid] - {'N'}) > 1
        skey = sid + ('-' + ed if plusieurs and ed in EDITION else '')
        if skey not in set_pos:
            s = sinfo.get(sid) or {}
            e = next((x for x in s.get('printings') or [] if x.get('edition') == ed), (s.get('printings') or [{}])[0])
            nom_set = (s.get('name') or sid) + (f' ({EDITION[ed]})' if plusieurs and ed in EDITION else '')
            set_pos[skey] = len(sets)
            sets.append({'id': skey, 'reg': 'fab', 'date': (e.get('initial_release_date') or '')[:10], 'count': 0, 'name': {'en': nom_set}})
        arts = [ART[a] for a in pr.get('art_variations') or [] if a in ART]
        num = pr['id'] + (' ' + ' '.join(arts) if arts else '')
        k = (skey, num)
        if k in vus:  # même impression en version brillante : même fiche
            card = cards[vus[k]]
            if pr.get('foiling') == 'S': card.pop('f', None)
            continue
        url = pr.get('image_url') or ''
        m = IMG.match(url) or IMG_ANCIEN.match(url)
        if m and m.re is IMG_ANCIEN: ailleurs[m.group(1)] = url
        card = {'n': {'en': nom}, 'num': num, 's': set_pos[skey], 'i': ills(' / '.join(pr.get('artists') or []) or None),
                'r': rars(RAR.get(pr.get('rarity'), pr.get('rarity'))), 't': types(cls), 'im': NOM_JUSTE.get(m.group(1), m.group(1)) if m else None}
        if pr.get('foiling') and pr['foiling'] != 'S': card['f'] = 1
        vus[k] = len(cards)
        sets[set_pos[skey]]['count'] += 1
        cards.append(card)
        items.append({'grp': (sid, ed), 'nom': cle, 'ordre': (len(arts), pr['id'], ed)})

liens, choix = relier_cardmarket(items, produits)
for i, pid in liens.items():
    cards[i]['cm'] = pid
    cards[i]['p'] = prices.get(pid)
adresses_inconnues((pr.get('image_url') for c in raw for pr in c['printings']), re.compile(IMG.pattern + '|' + IMG_ANCIEN.pattern))
print('FaB :', len(liens), '/', len(cards), 'fiches reliées à Cardmarket,', len(choix), 'sets sur', len({x["grp"] for x in items}))
write(dst, 'fab', cards, sets, ills, rars, types, 'img/fab/{im}.webp', 'Cardmarket', gdate,
      {'credits': 'Fiches : the-fab-cube (données ouvertes). Flesh and Blood™ et ses images © Legend Story Studios®.',
       'fullImage': 'https://legendstory-production-s3-public.s3.amazonaws.com/media/cards/large/{im}.webp', 'ailleurs': ailleurs})
