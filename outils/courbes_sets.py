"""Ce que l'appli tire de nos relevés du matin (historique/) sans lire les 100 fichiers : les petites courbes des sets et
l'évolution sur 30 jours de chaque carte.

1) data/courbes/<jeu>.json : petites courbes de la recherche « Par collection » (24/12/2026)
Pour chaque set, la somme des cotes de ses cartes à chaque relevé, sur les 30 derniers jours ; pour Pokémon, aussi la cote
des displays et des ETB (onglet Scellés).

Les cartes comptées sont celles de l'indice du set dans l'appli (idxM et idxUniq dans app/indices.js) : le dernier point est
donc le « Set complet » affiché. Une carte pas relevée un matin garde sa dernière cote connue (ou la première, avant
son premier relevé), comme dans indices-courbes.js : un trou dans le relevé ne fait pas une chute.

Format : {"start": jour, "j": [écarts en jours], "sets": {"<région>:<id du set>": [centimes]}, "scelles": {"<produit>": [centimes ou null]}}

2) data/evol/<jeu>.json : le « % sur 30 jours », le même partout dans l'appli (25/12/2026)
La cote du jour contre notre premier relevé des 30 derniers jours, pics écartés : exactement ce que dit la courbe « 1 mois » de
la fiche (cleanSeries dans app/courbes.js ; outils/test_evolutions.js vérifie les deux carte par carte). Avant, l'appli comparait à la
moyenne 30 jours de Cardmarket, qui ne dit pas ce que la carte valait il y a un mois : Wheel of Fortune (Magic) affichait
« +212 % » sans avoir bougé, Dracaufeu Set de Base « 0 % » en ayant perdu 15 %.

Format : {"depuis": jour, "du": jour, "ids": [numéros Cardmarket, chacun compté depuis le précédent], "e": [pour mille],
          "doute": [rangs dans ids, comptés de même], "sets": {"<région>:<id du set>": pour mille},
          "haut": [numéros Cardmarket], "bas": [...]}
  ids, e   cartes à 1 € et plus. Une carte absente : on ne peut rien dire (relevée depuis trop peu de temps).
  doute    mouvement à confirmer : il tient à un seul relevé, le premier ou le dernier.
  sets     du premier au dernier point de la courbe du set.
  haut, bas  plus fortes hausses et baisses (« Ça bouge », « En hausse ce mois-ci »), seulement les plus sûres : au moins 5 prix
           différents, et les cinq premiers relevés contre les cinq derniers vont dans le même sens.
Pokémon : pkm.json pour les cartes de la base, pkm_plus.json pour celles de data/cm_extra.json, lues plus tard par l'appli.

3) data/courbes/scelles_haut.json : « Ça bouge en ce moment » des produits scellés (scelles-tendance.js, 26/12/2026)
Les produits qui ont une photo, sans les boosters ni les blisters à l'unité ni les cartons, à 20 € et plus, dont la cote monte ou baisse
pour de bon sur 30 jours (evolution, « assez sûre ») et ne va pas dans l'autre sens sur 7 jours. Un saut de plus d'un quart d'un relevé à l'autre écarte le
produit : c'est une annonce isolée, pas une tendance. Les produits d'Asie y sont même sans mouvement sûr : ils ont peu de photos.

Format : {"start": jour, "l": [[produit, [[jour, centimes], ...], 1 monte, -1 baisse, 0 ni l'un ni l'autre], ...]}, la plus forte hausse d'abord

Usage : python3 outils/courbes_sets.py   (depuis la racine du dépôt)
Lancé à chaque mise en ligne (.github/workflows/cloudflare.yml) : les fichiers ne sont pas gardés dans le dépôt.
Si un fichier manque, l'appli montre les listes sans courbe et n'écrit aucun pourcentage.
"""
import json, os, re, statistics, sys
from collections import Counter
from datetime import date, timedelta
from math import floor

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import releve_jeux as RJ  # noqa: E402
import releve_prix as R  # noqa: E402

JEUX = ('mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg')
SORTIE, EVOL = 'data/courbes', 'data/evol'
JOURS = 31            # relevés gardés : aujourd'hui et les 30 jours d'avant
RELEVES = 10          # évolution d'une carte : relevés au moins dans les 30 jours
RETARD = 7            # et relevée depuis le début des 30 jours, à une semaine près
BOUGE = 0.05          # en dessous de 5 %, la carte n'a pas vraiment bougé
LISTE, LISTE_MIN, LISTE_PRIX = 150, 500, 5  # hausses et baisses : longueur des listes, prix minimal avant et après (centimes), prix différents au moins
# Mêmes produits que CallItCourbes.produit() dans courbes-sets.js
SCELLES = re.compile(r'(?:Booster Box|Elite Trainer Box)$')
HAUT_MIN, HAUT_SAUT, HAUT_FOIS = 2000, 1.25, 2  # scellés en hausse : prix minimal (centimes), plus grand saut d'un relevé à l'autre, plus grand mouvement sur la période
HAUT_SANS = {'Pokémon Booster', 'Pokémon Blisters'}
GEM_PACK = re.compile(r'^CBB[1-7]C: .*Booster Box$')  # photo : le sachet du volume (sealPhoto dans app/scelles.js)


def historique(dossier):
    """(premier jour, {produit: [centimes ou None]}) des 100 fichiers d'un jeu."""
    debut, p = None, {}
    for n in range(100):
        h = R.lire(f'{dossier}/{n:02d}.json')
        if h:
            if debut and h['start'] != debut:
                sys.exit(f'ERREUR : {dossier}/{n:02d}.json ne commence pas le même jour que les autres.')
            debut = h['start']
            p.update(h['p'])
    return debut, p


def cotes_du_jour():
    """(numéro Cardmarket, cote, mesures retenues) de chaque carte Pokémon, comme quote() dans app/prix.js."""
    d = R.lire('data/prix.json')
    v, vide = d['v'], [None] * len(d['ids'])
    e = lambda c, k: None if v.get(c, vide)[k] is None else v[c][k] / 100
    for k, i in enumerate(d['ids']):
        n = [e(c, k) for c in ('low', 'trend', 'avg1', 'avg7', 'avg30')]
        h = [e(c, k) for c in ('lowHolo', 'trendHolo', 'avg1Holo', 'avg7Holo', 'avg30Holo')]
        q = R.cote_produit(n, h)
        yield i, q, h if q and q.get('holo') else n


def comptees_pokemon():
    """Produits dont la cote vient de ventes à 7 et à 30 jours (idxM dans app/indices.js)."""
    return {i for i, q, m in cotes_du_jour() if q and q['src'] == 'moy' and (m[3] or 0) > 0 and (m[4] or 0) > 0}


def comptees_jeu(base):
    f = base['priceFields']
    it, im = f.index('trend'), f.index('avg30')
    ok = lambda p, i: len(p) > i and (p[i] or 0) > 0
    return {c['cm'] for c in base['cards'] if c.get('cm') and ok(c.get('p') or [], it) and ok(c.get('p') or [], im)}


def sans_pics(pts):
    """Relevés [(jour, prix)] sans les valeurs isolées : plus de 50 % d'écart avec la médiane des 7 relevés voisins. Le dernier
    reste toujours, c'est le prix affiché. La même règle que cleanSeries dans app/courbes.js, et le même calcul : en euros (centimes / 100),
    comme la fiche. En centimes, un relevé à 50 % pile de la médiane restait (45 et 30 : 15 ≤ 15) alors que l'appli l'écarte
    (0,45 − 0,30 = 0,15000000000000002) : le 30/12/2026, une seule carte Yu-Gi-Oh! (921317) faisait échouer le contrôle, et la mise
    en ligne retirait alors toutes les courbes et tous les « % sur 30 jours »."""
    if len(pts) < 5:
        return pts
    out = []
    for i, (j, v) in enumerate(pts):
        w = sorted(x for _, x in pts[max(0, i - 3):i + 4])
        m = w[len(w) >> 1]
        if i == len(pts) - 1 or abs(v / 100 - m / 100) <= 0.5 * (m / 100):
            out.append((j, v))
    return out


def derniers(serie, k):
    """Les relevés des 30 jours qui finissent au jour k."""
    return [(j, serie[j]) for j in range(max(0, k - JOURS + 1), min(k + 1, len(serie))) if serie[j]]


def evolution(serie, k):
    """(variation, tient à un seul relevé ?, assez sûre pour les listes ?) d'une carte entre le premier relevé des 30 derniers
    jours et celui du jour k, ou None."""
    pts = derniers(serie, k)
    if len(pts) < RELEVES or pts[-1][0] != k:
        return None
    p = sans_pics(pts)
    if p[0][0] - max(0, k - JOURS + 1) > RETARD:
        return None
    q, v = [x / 100 for _, x in p], [x for _, x in pts]
    ch = (q[-1] - q[0]) / q[0]
    bouge = abs(ch) > BOUGE
    un_seul = bouge and any(e * ch <= 0 or abs(e) < abs(ch) / 2 for e in (q[-2] / q[0] - 1, q[-1] / q[1] - 1))
    par5 = statistics.median(v[-5:]) / statistics.median(v[:5]) - 1
    return ch, un_seul, bouge and not un_seul and len(set(v)) >= LISTE_PRIX and abs(par5) > BOUGE and par5 * ch > 0


def pour_mille(ch):
    """Au dixième de point près. Jamais « x,5 % » : l'entier affiché reste celui de la courbe, arrondi de la même façon qu'en
    JavaScript (sinon « +14 % » en haut de la fiche et « +15 % » au-dessus de sa courbe)."""
    m, entier = floor(ch * 1000 + 0.5), floor(ch * 100 + 0.5)
    if m % 10 == 5:
        m += 1 if floor((m + 1) / 10 + 0.5) == entier else -1
    return m


def ecarts(l):
    return [x - (l[i - 1] if i else 0) for i, x in enumerate(l)]


def prix_affiches(base):
    """{numéro Cardmarket: centimes} des cartes d'un autre jeu, comme price() dans app/prix.js."""
    it = [base['priceFields'].index(f) for f in ('trend', 'low', 'trendFoil')]
    return {c['cm']: round(100 * next((c['p'][i] for i in it if c['p'][i] is not None), 0)) for c in base['cards'] if c.get('cm') and c.get('p')}


def evolutions(hist, debut, k, cartes, sets=None, peut_bouger=None):
    """Le contenu de data/evol/<jeu>.json. cartes : numéros Cardmarket suivis ; peut_bouger : ceux admis dans les hausses et baisses."""
    r = {}
    for i in cartes:
        s = hist.get(str(i), ())
        if len(s) > k and (s[k] or 0) >= 100:
            e = evolution(s, k)
            if e:
                r[i] = e
    ids = sorted(r)
    jour = lambda n: (date.fromisoformat(debut) + timedelta(days=n)).isoformat()
    out = {'depuis': jour(max(0, k - JOURS + 1)), 'du': jour(k), 'ids': ecarts(ids), 'e': [pour_mille(r[i][0]) for i in ids],
           'doute': ecarts([n for n, i in enumerate(ids) if r[i][1]])}
    if sets is not None:
        out['sets'] = {c: floor((v[-1] / v[0] - 1) * 1000 + 0.5) for c, v in sets.items() if v[0]}
        bouge = [i for i in ids if r[i][2] and (peut_bouger is None or i in peut_bouger)
                 and min(hist[str(i)][k], hist[str(i)][k] / (1 + r[i][0])) >= LISTE_MIN]
        bouge.sort(key=lambda i: (-r[i][0], i))
        out['haut'] = [i for i in bouge if r[i][0] > 0][:LISTE]
        out['bas'] = [i for i in reversed(bouge) if r[i][0] < 0][:LISTE]
    return out


def suivie(serie, jours):
    """La série aux jours gardés, sans ses pics, trous remplis par la dernière cote connue."""
    if jours:
        k = min(jours[-1], len(serie) - 1)
        garde = dict(sans_pics(derniers(serie, k)))
        serie = [garde.get(j) if j >= jours[0] else x for j, x in enumerate(serie)]
    v = next((x for x in serie if x is not None), None)
    pleine = []
    for x in serie:
        v = x if x is not None else v
        pleine.append(v)
    return [pleine[j] if j < len(pleine) else v for j in jours]


def courbes(base, comptees, debut, hist, scelles=(), fin=None):
    n = max(map(len, hist.values()))
    if fin:  # jamais plus loin que les prix affichés
        n = min(n, (date.fromisoformat(fin) - date.fromisoformat(debut)).days + 1)
        hist = {i: a[:n] for i, a in hist.items()}
    vus = [False] * n
    for a in hist.values():
        for i, v in enumerate(a):
            if v is not None:
                vus[i] = True
    jours = [i for i in range(n) if vus[i] and i >= n - JOURS]
    par_set = {}
    for c in base['cards']:
        cm = c.get('cm')
        if cm in comptees and any(x is not None for x in hist.get(str(cm), ())):
            par_set.setdefault(c['s'], set()).add(cm)
    sets = {}
    for s, cms in par_set.items():
        if len(cms) >= 3:
            st = base['sets'][s]
            reg = st['reg'] if st['reg'] == 'ja' else 'en'  # comme dans l'appli : les sets des autres jeux y sont tous « en »
            sets[f"{reg}:{st['id']}"] = [sum(t) for t in zip(*(suivie(hist[str(cm)], jours) for cm in sorted(cms)))]
    out = {'start': debut, 'j': jours, 'sets': sets}
    if scelles:
        out['scelles'] = {str(i): [hist[str(i)][j] if j < len(hist[str(i)]) else None for j in jours] for i in scelles if str(i) in hist}
    return out


def scelles_haut(debut, hist, k):
    """Le contenu de data/courbes/scelles_haut.json."""
    d, photos = R.lire('data/sealed.json'), (R.lire('salle3d/boites/index.json') or {}).get('p', {})
    out = []
    for x in d['items']:
        i, nom, asie = str(x[0]), x[1], len(x) > 8 and x[8]
        s = hist.get(i, ())
        if d['cats'][x[2]] in HAUT_SANS or re.search(r'\bCase\b', nom) or not (i in photos or GEM_PACK.match(nom)):
            continue
        e = evolution(s, k) if len(s) > k and (s[k] or 0) >= HAUT_MIN else None
        if not e or e[1]:  # un seul relevé fait tout le mouvement
            continue
        p = sans_pics(derniers(s, k))
        if any(max(a, b) > HAUT_SAUT * min(a, b) for (_, a), (_, b) in zip(p, p[1:])):
            continue
        if not 1 / HAUT_FOIS <= p[-1][1] / p[0][1] <= HAUT_FOIS:  # moitié prix ou double en un mois : trop peu de ventes pour l'affirmer (Eevee Heroes, 26/12/2026)
            continue
        sens, sem = 1 if e[0] > 0 else -1, p[-1][1] - next(v for j, v in p if j >= k - 7)
        sens = sens if e[2] and sem * sens >= 0 else 0
        if sens or asie:
            out.append((-e[0], x[0], p, sens))
    out.sort(key=lambda o: o[:2])
    return {'start': debut, 'l': [[i, p, m] for _, i, p, m in out]}


def sures_pokemon(base):
    """Cartes admises dans les hausses et baisses de Pokémon : version occidentale, cote tirée de ventes, confiance moyenne ou
    bonne, et un lien Cardmarket qui ne sert pas à plusieurs cartes (cote à confirmer, DUP_CM dans app/prix.js)."""
    fois = Counter(c['cm'] for c in base['cards'] if c.get('cm'))
    ouest = {c['cm'] for c in base['cards'] if c.get('cm') and fois[c['cm']] == 1 and base['sets'][c['s']]['reg'] != 'ja'}
    return {i for i, q, _ in cotes_du_jour() if i in ouest and q and q['src'] == 'moy' and q['conf'] > 0}


def ecrire(chemin, d):
    with open(chemin, 'w', encoding='utf-8') as f:
        json.dump(d, f, separators=(',', ':'))
    return f'{os.path.getsize(chemin) // 1024} Ko'


def main():
    os.makedirs(SORTIE, exist_ok=True)
    os.makedirs(EVOL, exist_ok=True)
    for jeu in ('pkm',) + JEUX:
        pkm = jeu == 'pkm'
        base = R.lire('data/cards.json' if pkm else f'data/jeux/{jeu}.json')
        debut, hist = historique('historique' if pkm else f'historique/{jeu}')
        if not base or not hist:
            print(f'{jeu} : pas d\'historique, pas de courbe')
            continue
        scelles = [x[0] for x in R.lire('data/sealed.json')['items'] if SCELLES.search(x[1])] if pkm else ()
        # Autres jeux : les prix affichés sont ceux de la base, parfois plus vieille d'un jour ou deux que le dernier relevé
        fin = None if pkm else base['generated'][:10]
        d = courbes(base, comptees_pokemon() if pkm else comptees_jeu(base), debut, hist, scelles, fin)
        if len(d['j']) < 2:
            print(f'{jeu} : pas assez de relevés')
            continue
        poids = ecrire(f'{SORTIE}/{jeu}.json', d)
        k = d['j'][-1]
        suivies = {c['cm'] for c in base['cards'] if c.get('cm')}
        if not pkm and jeu in RJ.a_refaire(R.lire('historique/jeux.json') or {}):
            # Relevés remplis avec l'ancienne règle, pas encore refaits par la tâche GitHub : seulement les cartes où ils finissent au prix affiché
            v = prix_affiches(base)
            suivies = {i for i in suivies if abs(v.get(i, 0) - ((hist.get(str(i)) or [0])[min(k, len(hist.get(str(i)) or [0]) - 1)] or 0)) <= 1}
        e = evolutions(hist, debut, k, suivies, d['sets'], sures_pokemon(base) if pkm else None)
        print(f"{jeu} : {len(d['sets'])} sets, {len(d.get('scelles', {}))} scellés, {len(d['j'])} relevés, {poids} ; évolution de {len(e['ids'])} cartes "
              f"du {e['depuis']} au {e['du']}, dont {len(e['doute'])} à confirmer, {len(e['haut'])} hausses, {len(e['bas'])} baisses, {ecrire(f'{EVOL}/{jeu}.json', e)}")
        if pkm:
            h = scelles_haut(debut, hist, k)
            print(f"pkm, scellés : {sum(x[2] > 0 for x in h['l'])} hausses et {sum(x[2] < 0 for x in h['l'])} baisses sur {len(h['l'])} produits gardés, {ecrire(f'{SORTIE}/scelles_haut.json', h)}")
        if pkm and os.path.isdir('historique/plus'):  # cartes hors base : leur historique est à part (releve_prix.py)
            debut, hist = historique('historique/plus')
            if hist:
                e = evolutions(hist, debut, max(map(len, hist.values())) - 1, map(int, hist))
                print(f"pkm, cartes hors base : évolution de {len(e['ids'])} cartes, {ecrire(f'{EVOL}/pkm_plus.json', e)}")


if __name__ == '__main__':
    main()
