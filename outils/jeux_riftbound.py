"""Base Riftbound (League of Legends Trading Card Game) pour l'appli.

Fiches : Riftcodex (riftcodex.com), API ouverte et gratuite, sans clé, en anglais.
Images : celles de Riot Games (adresses données par Riftcodex) ; outils/jeux_images.py en fait des
miniatures (img/rb/, les champs de bataille, imprimés en largeur, sont tournés), la fiche carte
affiche l'image officielle.
Prix : guide de prix public Cardmarket (price_guide_22.json). Riftcodex donne l'extension Cardmarket
de chaque set mais pas le produit : on relie par le nom dans cette extension, les versions
(normale, illustration alternative, hors série, signée) dans cet ordre (relier_cardmarket).

Usage : python3 outils/jeux_riftbound.py dossier/ data/jeux/rb.json
  dossier/ contient rb_sets.json, rb_cards_*.json (pages de /cards), products_singles_22.json, price_guide_22.json
"""
import json, sys, os, re, glob, datetime
from jeux_commun import Index, cardmarket_prices, write, nom_cle, relier_cardmarket

src, dst = sys.argv[1:3]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
set_list = J('rb_sets.json')['items']
raw = [x for f in sorted(glob.glob(os.path.join(src, 'rb_cards_*.json'))) for x in json.load(open(f, encoding='utf-8'))['items']]
prices, gdate = cardmarket_prices(os.path.join(src, 'price_guide_22.json'))
produits = J('products_singles_22.json')['products']

RAR = {'Common': 'Commune', 'Uncommon': 'Peu commune', 'Rare': 'Rare', 'Epic': 'Épique', 'Showcase': 'Vitrine', 'Promo': 'Promo'}
DOMAINE = {'Colorless': 'Incolore', 'Fury': 'Fureur', 'Calm': 'Calme', 'Mind': 'Esprit', 'Body': 'Corps', 'Chaos': 'Chaos', 'Order': 'Ordre'}
IMG = re.compile(r'^https://cmsassets\.rgpub\.io/sanity/images/dsfx7636/game_data_live/([\w-]+)\.png')
VERSION = re.compile(r'\s*\((Alternate Art|Signature|Overnumbered|Metal|Foil|Showcase)\)\s*$', re.I)

ills, rars, types = Index(), Index(), Index()
sets, set_pos, cards, items, indices, vus = [], {}, [], [], {}, set()
for s in sorted(set_list, key=lambda s: (s.get('published_on') or '', s['set_id'])):
    set_pos[s['set_id']] = len(sets)
    sets.append({'id': s['set_id'], 'reg': 'rb', 'date': (s.get('published_on') or '')[:10], 'count': 0, 'name': {'en': s['name']}})
    cmx = s.get('cardmarket_id')
    if cmx: indices[s['set_id']] = cmx if isinstance(cmx, list) else [cmx]
for c in raw:
    sid = (c.get('set') or {}).get('set_id')
    if sid not in set_pos: continue
    rid = c.get('riftbound_id') or ''
    # « ogn-066a-298 » → « 066a » ; « unl-229*-219 » → « 229* » (signée)
    parts = rid.split('-')
    num = parts[1] if len(parts) >= 3 else str(c.get('collector_number') or '')
    if (sid, num) in vus and len(parts) >= 3: num = parts[1] + '/' + parts[2]  # promos : même numéro dans deux séries
    while (sid, num) in vus: num += '+'
    vus.add((sid, num))
    cl = c.get('classification') or {}
    dom = ' / '.join(DOMAINE.get(d, d) for d in cl.get('domain') or []) or None
    m = IMG.match((c.get('media') or {}).get('image_url') or '')
    meta = c.get('metadata') or {}
    card = {'n': {'en': c['name']}, 'num': num, 's': set_pos[sid], 'i': ills((c.get('media') or {}).get('artist')),
            'r': rars(RAR.get(cl.get('rarity'), cl.get('rarity'))), 't': types(dom), 'im': m.group(1) if m else None}
    sets[set_pos[sid]]['count'] += 1
    cards.append(card)
    rang = 3 if meta.get('signature') else 2 if meta.get('overnumbered') else 1 if meta.get('alternate_art') else 0
    items.append({'grp': sid, 'nom': nom_cle(VERSION.sub('', c['name'])), 'ordre': (rang, int(c.get('collector_number') or 0), num)})

liens, choix = relier_cardmarket(items, produits, indices)
for i, pid in liens.items():
    cards[i]['cm'] = pid
    cards[i]['p'] = prices.get(pid)
print('Riftbound :', len(liens), '/', len(cards), 'fiches reliées à Cardmarket')
garde = [i for i, s in enumerate(sets) if s['count']]
nouv = {old: new for new, old in enumerate(garde)}
sets = [sets[i] for i in garde]
for c in cards: c['s'] = nouv[c['s']]
write(dst, 'rb', cards, sets, ills, rars, types, 'img/rb/{im}.webp', 'Cardmarket', gdate,
      {'credits': 'Fiches : Riftcodex (riftcodex.com). Riftbound et League of Legends © Riot Games, Inc. CallIt! n’est ni approuvé ni soutenu par Riot Games.',
       'fullImage': 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/{im}.png'})
