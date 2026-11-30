"""Base Gundam Card Game pour l'appli.

Fiches : gcg-api (github.com/yzRobo/gcg-api), relevé chaque semaine de la liste officielle de Bandai,
en anglais. Données sous licence ODbL v1.0 : on cite la source (voir credits), et le fichier
data/jeux/gun.json reste lui aussi sous ODbL.
Images : celles de Bandai. Le site de Bandai refuse qu'une autre adresse les affiche
(Cross-Origin-Resource-Policy: same-site) : outils/jeux_images.py en fait des miniatures
hébergées avec l'appli (img/gun/), sans image grand format.
Prix : guide de prix public Cardmarket (price_guide_24.json). Cardmarket écrit le numéro dans
le nom (« Gundam (GD01-001) ») et range les rééditions (promos, decks) dans d'autres extensions :
on garde l'extension principale du set (celle qui a le plus de ses numéros), et les versions d'une
même carte (normale, _p1, _p2…) y sont reliées dans l'ordre des produits, seulement quand les deux
listes ont le même nombre de versions (sinon, seule la version normale reçoit un prix).

Usage : python3 outils/jeux_gundam.py dossier/ data/jeux/gun.json
  dossier/ contient cards.json, products.json (gcg-api), products_singles_24.json, price_guide_24.json
"""
import json, sys, os, re, collections
from jeux_commun import Index, cardmarket_prices, write

src, dst = sys.argv[1:3]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
raw = J('cards.json')
prods = J('products.json') if os.path.exists(os.path.join(src, 'products.json')) else []
prices, gdate = cardmarket_prices(os.path.join(src, 'price_guide_24.json'))
cm_prod = J('products_singles_24.json')['products']
cm_by_code = collections.defaultdict(list)
for p in cm_prod:
    m = re.search(r'\(([A-Z0-9]+-\d+)\)', p['name'])
    if m: cm_by_code[m.group(1)].append((p['idProduct'], p['idExpansion']))
for v in cm_by_code.values(): v.sort()
added = {p['idProduct']: (p.get('dateAdded') or '')[:10] for p in cm_prod}

RAR = {'C': 'Commune', 'U': 'Peu commune', 'R': 'Rare', 'LR': 'Légendaire rare', 'P': 'Promo'}
COUL = {'Blue': 'Bleu', 'Green': 'Vert', 'White': 'Blanc', 'Red': 'Rouge', 'Purple': 'Violet', 'Black': 'Noir', 'Yellow': 'Jaune'}
IMG = re.compile(r'/images/cards/card/([\w-]+)\.webp')
# date de sortie de chaque set : produits officiels (« Newtype Rising [GD01] »)
sortie = {}
for p in prods:
    sc, d = (p.get('set_code') or '').upper(), p.get('release_date') or ''
    if sc and d and (sc not in sortie or d < sortie[sc]): sortie[sc] = d

def rarete(r):
    r = (r or '').strip()
    base, _, plus = r.partition(' ')
    t = RAR.get(base, base)
    return t + (' (parallèle)' if plus == '+' else ' (parallèle spéciale)' if plus == '++' else '') if t else None

nb_versions = collections.Counter(c['card_number'] for c in raw)
ext_set = collections.defaultdict(collections.Counter)
for code in nb_versions:
    for e in {e for _, e in cm_by_code.get(code) or []}:
        ext_set[code.rsplit('-', 1)[0]][e] += 1
def produits(code):
    ids = cm_by_code.get(code) or []
    ext = ext_set[code.rsplit('-', 1)[0]].most_common(1)
    dans = [i for i, e in ids if ext and e == ext[0][0]]
    return dans or [i for i, _ in ids][:1]
ills, rars, types = Index(), Index(), Index()
sets, set_pos, cards = [], {}, []
for c in sorted(raw, key=lambda c: (c['set_code'], c['card_number'], c['product_id'])):
    sid = c['set_code']
    if sid not in set_pos:
        set_pos[sid] = len(sets)
        sets.append({'id': sid, 'reg': 'gun', 'date': sortie.get(sid, ''), 'count': 0, 'name': {'en': c.get('set_name') or sid}})
    code, _, var = c['product_id'].partition('_p')
    k = int(var) if var.isdigit() else 0
    ids = produits(code)
    cm = ids[k] if ids and (k == 0 or len(ids) == nb_versions[code]) and k < len(ids) else None
    m = IMG.search(c.get('image_url') or '')
    cards.append({'n': {'en': c['name']}, 'num': c['product_id'].replace('_p', ' p'), 's': set_pos[sid],
                  'r': rars(rarete(c.get('rarity'))), 't': types(COUL.get(c.get('color'), c.get('color'))),
                  'cm': cm, 'p': prices.get(cm) if cm else None, 'im': m.group(1) if m else None})
    sets[set_pos[sid]]['count'] += 1
for i, s in enumerate(sets):  # set sans date officielle : première date d'ajout sur Cardmarket
    if not s['date']:
        ds = [added[c['cm']] for c in cards if c['s'] == i and c.get('cm') in added]
        s['date'] = min(ds) if ds else ''
print('Gundam :', sum(1 for c in cards if c.get('cm')), '/', len(cards), 'fiches reliées à Cardmarket')
write(dst, 'gun', cards, sets, ills, rars, types, 'img/gun/{im}.webp', 'Cardmarket', gdate,
      {'credits': 'Fiches : contains data from gcg-api (https://gcgapi.com), made available under the Open Database License (ODbL) v1.0. '
                  'Gundam Card Game © Sotsu, Sunrise ; jeu édité par Bandai. CallIt! n’est ni approuvé ni soutenu par Bandai.'})
