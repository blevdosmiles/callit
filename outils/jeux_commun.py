"""Outils communs aux bases des autres jeux (Magic, Yu-Gi-Oh!, One Piece).

Chaque jeu a son fichier data/jeux/<code>.json, au même format que
data/cards.json (Pokémon), pour que l'appli les lise de la même façon :
  sets  : [{id, reg, date, count, name:{en:...}}]   reg = code du jeu
  ills, rars, types : listes de textes, les cartes y renvoient par numéro
  cards : [{n:{en:...}, num, s, i, r, t, cm, p, im}]
     cm = numéro du produit Cardmarket, p = prix (voir priceFields),
     im = morceau d'adresse de l'image (voir imageBase)
"""
import json, datetime, os, sys

FIELDS = ['low', 'trend', 'avg30', 'trendFoil', 'avg1', 'avg7']
ARTEFACT = 0.02  # « tendance » que Cardmarket écrit quand il n'en calcule pas : jamais prise comme prix


def mesures(r):
    """Les 6 mesures d'une ligne du guide Cardmarket, dans l'ordre de FIELDS ; None quand il n'y en a pas.

    - « 0,02 », faute de ventes, n'est pas un prix : une carte Summer Magic à 421 € s'affichait « 0,02 € » (25/12/2026). Une carte
      vraiment à 0,02 € (son offre la moins chère aussi) garde sa tendance.
    - Une carte qui n'existe qu'en brillant n'a que les mesures de la version brillante (« foil » ou « holo » selon le guide) : sa
      tendance est celle-là. Avant, son prix était cette tendance et sa courbe l'offre la moins chère : « 5,94 € » et « +254 % ».
      Ses moyennes restent vides : elle n'entre pas dans le « Set complet » (idxM dans app/indices.js), où les cartes numérotées à
      100 exemplaires du Seigneur des anneaux ajouteraient 76 000 €.
    Le relevé du matin (releve_jeux.py) lit les mêmes : le prix affiché et sa courbe suivent une seule règle."""
    def g(k):
        for n in (k, k.replace('foil', 'holo')):
            v = r.get(n)
            if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0:
                return round(v, 2)
        return None
    low = g('low')
    vide = lambda v: v is None or (v <= ARTEFACT and not (low and low <= ARTEFACT))
    normal = [g(k) for k in ('trend', 'avg30', 'avg1', 'avg7')]
    brillant = [g(k) for k in ('trend-foil', 'avg30-foil', 'avg1-foil', 'avg7-foil')]
    foil = brillant[0]
    if all(map(vide, normal)) and not all(map(vide, brillant)):
        normal, foil = [foil, None, None, None], None
    trend, a30, a1, a7 = normal
    return [low, None if vide(trend) else trend, a30, None if vide(foil) else foil, a1, a7]


def cardmarket_prices(path):
    """Guide de prix public Cardmarket → {idProduct: [6 prix]}."""
    g = json.load(open(path, encoding='utf-8'))
    out = {}
    for r in g.get('priceGuides') or []:
        vals = mesures(r)
        if any(v is not None for v in vals):
            out[r['idProduct']] = vals
    return out, (g.get('createdAt') or '')


class Index:
    """Liste de textes sans doublon, les cartes y renvoient par numéro."""
    def __init__(self): self.items, self.pos = [], {}
    def __call__(self, v):
        if not v: return None
        if v not in self.pos:
            self.pos[v] = len(self.items); self.items.append(v)
        return self.pos[v]


def recul(path, cards):
    """Ce que la nouvelle base perd par rapport à celle déjà en place ('' si tout va bien).

    Une source qui change d'adresse ou de branche ne doit rien effacer en silence : le 02/12/2026, Flesh and Blood
    a perdu l'image de 6 332 cartes sur 10 820 à la mise à jour du mercredi, et personne ne l'a vu avant le 24/12."""
    try: avant = json.load(open(path, encoding='utf-8'))['cards']
    except (OSError, ValueError, KeyError): return ''
    for nom, compte in (('cartes', len), ('images', lambda l: sum(1 for c in l if c.get('im')))):
        a, b = compte(avant), compte(cards)
        if b < a * 0.95: return f'{nom} : {a} avant, {b} maintenant'
    return ''


def write(path, game, cards, sets, ills, rars, types, image_base, price_source, generated, extra=None):
    for c in cards:
        for k in [k for k, v in c.items() if v is None or v == {}]:
            del c[k]
    d = {'format': 1, 'game': game, 'generated': generated or datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%S+0000'),
         'priceFields': FIELDS, 'priceSource': price_source, 'imageBase': image_base,
         'sets': sets, 'ills': ills.items, 'rars': rars.items, 'types': types.items, 'cards': cards}
    if extra: d.update(extra)
    perte = recul(path, cards)
    if perte and not os.environ.get('CALLIT_FORCER'):  # l'ancienne base reste en place ; CALLIT_FORCER=1 si la baisse est voulue
        print(f'::error::{game} : base refusée, trop de pertes ({perte})')
        sys.exit(1)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print(path, len(cards), 'cartes,', len(sets), 'sets,', sum(1 for c in cards if c.get('p')), 'avec prix')


def adresses_inconnues(urls, motif):
    """Écrit dans le journal les adresses d'image que l'appli ne sait pas lire, rangées par dossier (une adresse d'exemple chacune)."""
    vus = {}
    for u in urls:
        if u and not motif.match(u): vus.setdefault(u.rsplit('/', 1)[0], []).append(u)
    for d, l in sorted(vus.items(), key=lambda x: -len(x[1]))[:25]: print('  image non reconnue :', len(l), '×', l[0])


def nom_cle(t):
    """Nom réduit pour comparer deux listes de cartes (sans accents, ni espaces, ni ponctuation)."""
    import unicodedata, re
    t = unicodedata.normalize('NFKD', t or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', t)


def relier_cardmarket(items, produits, indices=None):
    """Relie des cartes aux produits Cardmarket quand la source ne donne pas le numéro Cardmarket.

    Cardmarket publie seulement le nom et l'extension (un numéro, sans son nom) de chaque produit.
      items    : [{'grp': set de la carte, 'nom': nom_cle(...), 'ordre': tri dans le set}]
      produits : products_singles_N.json['products'] ; chaque produit peut avoir 'cle' (sinon nom_cle(name))
      indices  : {grp: [extensions Cardmarket connues]} quand la source les donne
    1) Chaque set va vers l'extension Cardmarket qui a le plus de noms en commun (deux éditions identiques
       d'un même set, ex. 1re édition et Unlimited, prennent les extensions dans l'ordre de leur numéro).
    2) Dans une extension, les versions d'une même carte (normale, alternative, signée…) sont reliées dans
       l'ordre : la carte la plus « petite » au premier produit ajouté sur Cardmarket.
    Renvoie {position dans items: idProduct}. Ce qui ne se relie pas reste sans prix (jamais un prix deviné)."""
    import collections
    noms_ext = collections.defaultdict(set)
    par_ext_nom = collections.defaultdict(list)
    for p in produits:
        k = p.get('cle') or nom_cle(p['name'])
        noms_ext[p['idExpansion']].add(k)
        par_ext_nom[(p['idExpansion'], k)].append(p['idProduct'])
    for v in par_ext_nom.values(): v.sort()
    noms_grp = collections.defaultdict(set)
    for it in items: noms_grp[it['grp']].add(it['nom'])
    choix, pris = {}, set()
    for g in sorted(noms_grp, key=str):
        ks = noms_grp[g]
        cands = (indices or {}).get(g) or list(noms_ext)
        notes = []
        for e in cands:
            e = int(e)
            if e not in noms_ext: continue
            a = len(ks & noms_ext[e]) / len(ks)            # part des cartes du set trouvées
            b = len(ks & noms_ext[e]) / len(noms_ext[e])   # part de l'extension utilisée
            if a >= 0.5 and b >= 0.1: notes.append((2 * a * b / (a + b), e))
        if not notes: continue
        notes.sort(key=lambda x: (-x[0], x[1]))
        egaux = [e for n, e in notes if n >= notes[0][0] - 0.03]
        libre = [e for e in egaux if (g[0] if isinstance(g, tuple) else g, e) not in pris] if isinstance(g, tuple) else egaux
        e = (libre or egaux)[0]
        if isinstance(g, tuple): pris.add((g[0], e))
        choix[g] = [e] if not (indices or {}).get(g) else [int(x) for x in indices[g]]
    file = collections.defaultdict(list)  # (extension(s), nom) → cartes dans l'ordre
    for i, it in enumerate(items):
        if it['grp'] in choix: file[(tuple(choix[it['grp']]), it['nom'])].append(i)
    out = {}
    for (exts, k), idx in file.items():
        ids = sorted(x for e in exts for x in par_ext_nom.get((e, k), []))
        idx.sort(key=lambda i: items[i]['ordre'])
        for i, pid in zip(idx, ids): out[i] = pid
    return out, choix
