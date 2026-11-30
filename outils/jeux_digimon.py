"""Base Digimon Card Game pour l'appli.

Fiches : API publique de DigimonCard.io (digimoncard.io/api-public, gratuite, sans clé, 15 appels
par 10 secondes ; on fait un seul appel par semaine), en anglais.
Images : DigimonCard.io demande de ne pas afficher ses images par lien direct : outils/jeux_images.py
en fait des miniatures hébergées avec l'appli (img/dg/), lentement, sans image grand format.
Prix : guide de prix public Cardmarket (price_guide_17.json). Cardmarket écrit le numéro dans le
nom (« Yokomon (BT1-001) ») ; DigimonCard.io n'a qu'une fiche par numéro : on la relie au premier
produit Cardmarket de ce numéro dans l'extension principale du set (celle qui a le plus de ses numéros) :
les promos, avant-premières et illustrations alternatives sont rangées ailleurs ou viennent après.
Sets : celui du numéro (« BT5-103 » → « BT-05: Booster Battle Of Omni »), date = première date
d'ajout sur Cardmarket.

Usage : python3 outils/jeux_digimon.py dossier/ data/jeux/dg.json
  dossier/ contient dg_cards.json (search?series=Digimon Card Game), products_singles_17.json, price_guide_17.json
"""
import json, sys, os, re, collections
from jeux_commun import Index, cardmarket_prices, write

src, dst = sys.argv[1:3]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
raw = J('dg_cards.json')
prices, gdate = cardmarket_prices(os.path.join(src, 'price_guide_17.json'))
cm_prod = J('products_singles_17.json')['products']
CODE = re.compile(r'\(?\b([A-Z]+\d*-\d+)\)?')
cm_by_code = collections.defaultdict(list)
for p in cm_prod:
    m = CODE.search(p['name'])
    if m: cm_by_code[m.group(1)].append((p['idProduct'], p['idExpansion']))
for v in cm_by_code.values(): v.sort()
added = {p['idProduct']: (p.get('dateAdded') or '')[:10] for p in cm_prod}

RAR = {'C': 'Commune', 'U': 'Peu commune', 'R': 'Rare', 'SR': 'Super rare', 'SEC': 'Rare secrète', 'UR': 'Ultra rare', 'P': 'Promo'}
COUL = {'Red': 'Rouge', 'Blue': 'Bleu', 'Yellow': 'Jaune', 'Green': 'Vert', 'Black': 'Noir', 'Purple': 'Violet', 'White': 'Blanc'}
NOMS_PROMO = {'P': 'Promos', 'LM': 'Limited Card Packs'}

def prefixe(cid):
    return cid.rsplit('-', 1)[0]

def code_set(nom):
    """« BT-05: Booster… » → « BT5 » ; « EX-10: … » → « EX10 » ; « ST1: … » → « ST1 »."""
    m = re.match(r'^([A-Z]+)-?0*(\d+)\s*:', nom or '')
    return m.group(1) + m.group(2) if m else None

def pref_norm(p):
    m = re.match(r'^([A-Z]+)0*(\d+)$', p)
    return m.group(1) + m.group(2) if m else p

# nom du set de chaque préfixe : le nom de produit le plus fréquent dont le code correspond
noms = collections.defaultdict(collections.Counter)
for c in raw:
    for n in c.get('set_name') or []:
        noms[pref_norm(prefixe(c['id']))][n] += 1
def nom_set(p):
    pn = pref_norm(p)
    bons = [(k, v) for k, v in noms[pn].items() if code_set(k) == pn]
    if bons: return max(bons, key=lambda x: (x[1], -len(x[0])))[0]
    if pn in NOMS_PROMO: return NOMS_PROMO[pn]
    return noms[pn].most_common(1)[0][0] if noms[pn] else pn

# extension Cardmarket principale de chaque set : celle où l'on trouve le plus de ses numéros
ext_set = collections.defaultdict(collections.Counter)
for c in raw:
    for e in {e for _, e in cm_by_code.get(c['id']) or []}:
        ext_set[pref_norm(prefixe(c['id']))][e] += 1
def produit(cid):
    ids = cm_by_code.get(cid) or []
    if not ids: return None
    ext = ext_set[pref_norm(prefixe(cid))].most_common(1)
    dans = [i for i, e in ids if ext and e == ext[0][0]]
    return (dans or [i for i, _ in ids])[0]

ills, rars, types = Index(), Index(), Index()
sets, set_pos, cards = [], {}, []
for c in sorted(raw, key=lambda c: c['id']):
    p = prefixe(c['id'])
    sid = pref_norm(p)
    if sid not in set_pos:
        set_pos[sid] = len(sets)
        sets.append({'id': sid, 'reg': 'dg', 'date': '', 'count': 0, 'name': {'en': nom_set(p)}})
    cm = produit(c['id'])
    r = (c.get('rarity') or '').upper()
    coul = ' / '.join(COUL.get(x, x) for x in dict.fromkeys((c.get('color'), c.get('color2'))) if x) or None
    cards.append({'n': {'en': c['name']}, 'num': c['id'], 's': set_pos[sid], 'i': ills(c.get('artist')),
                  'r': rars(RAR.get(r, None if r == 'UNKNOWN' else r)), 't': types(coul),
                  'cm': cm, 'p': prices.get(cm) if cm else None, 'im': c['id']})
    sets[set_pos[sid]]['count'] += 1
for i, s in enumerate(sets):
    ds = [added[c['cm']] for c in cards if c['s'] == i and c.get('cm') in added]
    s['date'] = min(ds) if ds else ''
print('Digimon :', sum(1 for c in cards if c.get('cm')), '/', len(cards), 'fiches reliées à Cardmarket')
write(dst, 'dg', cards, sets, ills, rars, types, 'img/dg/{im}.webp', 'Cardmarket', gdate,
      {'credits': 'Fiches : DigimonCard.io (digimoncard.io). Digimon © Akiyoshi Hongo, Toei Animation ; jeu édité par Bandai. '
                  'CallIt! n’est ni approuvé ni soutenu par Bandai.'})
