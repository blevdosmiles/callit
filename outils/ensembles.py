"""Construit data/ensembles.json : cartes officielles dont les illustrations se suivent.
Source : donnees/panoramas/panoramas-officiels.json (Bulbapedia, « Combined illustration » et
« Narrative illustration », 14-15/12/2026). Seules les cartes présentes dans data/cards.json sont gardées.
Usage : python3 outils/ensembles.py <panoramas-officiels.json> [<cards.json qui a servi à la liste>]
Format : {"v":1,"g":[{"t":"r"|"h","a":illustrateur,"l":[[clé,…],…]}]}
  t = "r" (les dessins se raccordent) ou "h" (racontent une histoire) ; l = lignes de la page, dans l'ordre.
"""
import json, sys, os

VERT = {'Carvanha', 'Spidops ex', 'Gholdengo ex', 'Perrin', 'Ninjask', 'Mega Clefable ex'}

def lignes(cartes):
    n = [c['nom_en'] for c in cartes]; k = len(n)
    if n[0] in VERT and k == 2: return [[0], [1]]
    if n[0] == 'Origin Forme Palkia VSTAR': return [[0, 1, 2], [3]]
    if n[0] == 'Pichu' and k == 11: return [[0, 1, 2, 3], [4, 5, 6], [7, 8], [9, 10]]
    if n[0] == 'Inkay' and k == 8: return [[0, 1, 2], [3, 4, 5], [6, 7]]
    if n[0] == 'Taillow' and k == 6: return [[0, 1], [2, 3], [4, 5]]
    if n[0] == 'Articuno' and k == 6: return [[0, 1, 2], [3, 4, 5]]
    if k == 9 and n[0] != 'Arceus': return [[0, 1, 2], [3, 4, 5], [6, 7, 8]]
    return [list(range(k))]

ici = os.path.dirname(os.path.abspath(__file__))
db = json.load(open(os.path.join(ici, '..', 'data', 'cards.json')))
norm = lambda n: str(n).lstrip('0').upper() or '0'
cle = {}
for c in db['cards']:
    s = db['sets'][c['s']]
    cle[(s['id'], norm(c['num']))] = s['reg'] + ':' + s['id'] + ':' + str(c['num'])

# Base qui a servi à faire la liste (champ idx) : sert pour les promos, numérotées « DP51 », « SWSH072 »…
ref = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else None
def k(c):
    if c.get('set_id') is None: return None
    r = cle.get((c['set_id'], norm(c['numero'])))
    if not r and ref and c.get('idx') is not None:
        x = ref['cards'][c['idx']]
        if ref['sets'][x['s']]['id'] == c['set_id']: r = cle.get((c['set_id'], norm(x['num'])))
    return r

src = json.load(open(sys.argv[1]))
out, vus, total, gardees = [], set(), 0, 0
def ajoute(t, a, rows):
    global total, gardees
    L = []
    for r in rows:
        total += len(r)
        rr = [x for x in (k(c) for c in r) if x]
        gardees += len(rr)
        if rr: L.append(rr)
    n = sum(len(r) for r in L)
    sig = tuple(sorted(x for r in L for x in r))
    if n < 2 or sig in vus: return
    vus.add(sig)
    g = {'t': t, 'l': L}
    if a: g['a'] = a
    out.append(g)

for g in src['se_raccordent']:
    cs = g['cartes']
    ajoute('r', g.get('illustrateur', ''), [[cs[i] for i in r] for r in lignes(cs)])
for g in src['racontent_une_histoire']:
    ajoute('h', g.get('illustrateur', ''), g['lignes'])

json.dump({'v': 1, 'source': 'Bulbapedia (Combined illustration, Narrative illustration)', 'g': out},
          open(os.path.join(ici, '..', 'data', 'ensembles.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'groupes,', gardees, '/', total, 'cartes dans la base')
