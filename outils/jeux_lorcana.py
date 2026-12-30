"""Base Disney Lorcana pour l'appli.

Fiches : LorcanaJSON (lorcanajson.org), tiré de l'appli officielle de Ravensburger, en anglais,
français, allemand et italien. Chaque carte y donne son numéro Cardmarket : les prix sont reliés
directement (pas de rapprochement par le nom).
Images : celles de Ravensburger (adresses données par LorcanaJSON) ; outils/jeux_images.py en fait
des miniatures (img/lor/), la fiche carte affiche l'image officielle.
Prix : guide de prix public Cardmarket (price_guide_19.json).

Usage : python3 outils/jeux_lorcana.py dossier/ data/jeux/lor.json
  dossier/ contient lorcana_en.json (obligatoire), lorcana_fr/de/it.json (facultatifs), price_guide_19.json
"""
import json, sys, os, re
from jeux_commun import Index, adresses_inconnues, cardmarket_prices, write

src, dst = sys.argv[1:3]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
en = J('lorcana_en.json')
autres = {l: {c['id']: c for c in J(f'lorcana_{l}.json')['cards']} for l in ('fr', 'de', 'it') if os.path.exists(os.path.join(src, f'lorcana_{l}.json'))}
prices, gdate = cardmarket_prices(os.path.join(src, 'price_guide_19.json'))

RAR = {'Common': 'Commune', 'Uncommon': 'Peu commune', 'Rare': 'Rare', 'Super Rare': 'Super rare', 'Legendary': 'Légendaire',
       'Epic': 'Épique', 'Enchanted': 'Enchantée', 'Iconic': 'Iconique', 'Special': 'Spéciale'}
ENCRE = {'Amber': 'Ambre', 'Amethyst': 'Améthyste', 'Emerald': 'Émeraude', 'Ruby': 'Rubis', 'Sapphire': 'Saphir', 'Steel': 'Acier'}
IMG = re.compile(r'^https://api\.lorcana\.ravensburger\.com/images/en/([\w-]+/[\w-]+)\.jpg$')

ills, rars, types = Index(), Index(), Index()
sets, set_pos, cards, vus = [], {}, [], set()
for code, s in sorted(en['sets'].items(), key=lambda x: (x[1].get('releaseDate') or '', x[0])):
    set_pos[code] = len(sets)
    sets.append({'id': code, 'reg': 'lor', 'date': s.get('releaseDate') or s.get('prereleaseDate') or '', 'count': 0, 'name': {'en': s.get('name') or code}})
PROMOS = {'P1': 'Promo Set 1', 'P2': 'Promo Set 2', 'P3': 'Promo Set 3', 'P4': 'Promo Set 4', 'D23': 'D23 Collection',
          'C1': 'Challenge Promo', 'C2': 'Lorcana Challenge Year 3', 'PD1': 'Promos Disney100', 'DIS': 'Disney Promos',
          'RPH': 'Ravensburger Play Hub Promos', 'CC1': "Curator's Collection"}
for c in en['cards']:
    code = c.get('setCode')
    if code not in set_pos: continue
    promo = c.get('promoGrouping')
    if promo:  # les promos ont leur propre numérotation : rangées dans un set à part (« 1/P1 »…)
        if promo not in set_pos:
            set_pos[promo] = len(sets)
            sets.append({'id': promo, 'reg': 'lor', 'date': sets[set_pos[code]]['date'], 'count': 0, 'name': {'en': PROMOS.get(promo, 'Promos ' + promo)}})
        code = promo
    n = {'en': c.get('fullName') or c.get('name')}
    for l, d in autres.items():
        t = (d.get(c['id']) or {}).get('fullName')
        if t and t != n['en']: n[l] = t
    num = (str(c['number']) if c.get('number') is not None else c.get('code') or str(c['id'])) + (c.get('variant') or '')
    while (code, num) in vus: num += '+'  # deux promos au même numéro
    vus.add((code, num))
    encre = '-'.join(ENCRE.get(x, x) for x in (c.get('color') or '').split('-') if x) or None
    m = IMG.match((c.get('images') or {}).get('full') or '')
    cm = (c.get('externalLinks') or {}).get('cardmarketId')
    card = {'n': n, 'num': num, 's': set_pos[code], 'i': ills(c.get('artistsText')), 'r': rars(RAR.get(c.get('rarity'), c.get('rarity'))),
            't': types(encre), 'cm': cm, 'p': prices.get(cm) if cm else None, 'im': m.group(1) if m else None}
    if 'None' not in (c.get('foilTypes') or ['None']): card['f'] = 1  # n'existe qu'en version brillante
    sets[set_pos[code]]['count'] += 1
    cards.append(card)
adresses_inconnues(((c.get('images') or {}).get('full') for c in en['cards']), IMG)
# sets sans aucune carte (annoncés mais pas encore sortis) : retirés
garde = [i for i, s in enumerate(sets) if s['count']]
nouv = {old: new for new, old in enumerate(garde)}
sets = [sets[i] for i in garde]
for c in cards: c['s'] = nouv[c['s']]
write(dst, 'lor', cards, sets, ills, rars, types, 'img/lor/{im}.webp', 'Cardmarket', gdate,
      {'credits': 'Fiches : LorcanaJSON (lorcanajson.org). Disney Lorcana © Disney ; jeu édité par Ravensburger.',
       'fullImage': 'https://api.lorcana.ravensburger.com/images/en/{im}.jpg'})
