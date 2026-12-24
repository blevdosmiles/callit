"""Petites courbes de prix de la recherche « Par collection » (24/12/2026) : data/courbes/<jeu>.json.

Pour chaque set, la somme des cotes de ses cartes à chaque relevé du matin (historique/), sur les 31 derniers jours ;
pour Pokémon, aussi la cote des displays et des ETB (onglet Scellés). Sans ce fichier, l'appli devrait lire les
100 fichiers d'historique pour dessiner la liste.

Les cartes comptées sont celles de l'indice du set dans l'appli (idxM et idxUniq dans app.js) : le dernier point est
donc le « Set complet » affiché. Une carte pas relevée un matin garde sa dernière cote connue (ou la première, avant
son premier relevé), comme dans indices-courbes.js : un trou dans le relevé ne fait pas une chute.

Format : {"start": jour, "j": [écarts en jours], "sets": {"<région>:<id du set>": [centimes]}, "scelles": {"<produit>": [centimes ou null]}}
Usage : python3 outils/courbes_sets.py   (depuis la racine du dépôt)
Lancé à chaque mise en ligne (.github/workflows/cloudflare.yml) : les fichiers ne sont pas gardés dans le dépôt.
Si un fichier manque, l'appli montre la liste sans courbe.
"""
import json, os, re, sys
from datetime import date

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import releve_prix as R  # noqa: E402

JEUX = ('mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg')
SORTIE = 'data/courbes'
JOURS = 31
# Mêmes produits que CallItCourbes.produit() dans courbes-sets.js
SCELLES = re.compile(r'(?:Booster Box|Elite Trainer Box)$')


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


def comptees_pokemon():
    """Produits dont la cote vient de ventes à 7 et à 30 jours (idxM dans app.js)."""
    d = R.lire('data/prix.json')
    v, vide = d['v'], [None] * len(d['ids'])
    e = lambda c, k: None if v.get(c, vide)[k] is None else v[c][k] / 100
    out = set()
    for k, i in enumerate(d['ids']):
        n = [e(c, k) for c in ('low', 'trend', 'avg1', 'avg7', 'avg30')]
        h = [e(c, k) for c in ('lowHolo', 'trendHolo', 'avg1Holo', 'avg7Holo', 'avg30Holo')]
        q = R.cote_produit(n, h)
        m = h if q and q.get('holo') else n
        if q and q['src'] == 'moy' and (m[3] or 0) > 0 and (m[4] or 0) > 0:
            out.add(i)
    return out


def comptees_jeu(base):
    f = base['priceFields']
    it, im = f.index('trend'), f.index('avg30')
    ok = lambda p, i: len(p) > i and (p[i] or 0) > 0
    return {c['cm'] for c in base['cards'] if c.get('cm') and ok(c.get('p') or [], it) and ok(c.get('p') or [], im)}


def suivie(serie, jours):
    """La série aux jours gardés, trous remplis par la dernière cote connue."""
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


def main():
    os.makedirs(SORTIE, exist_ok=True)
    for jeu in ('pkm',) + JEUX:
        base = R.lire('data/cards.json' if jeu == 'pkm' else f'data/jeux/{jeu}.json')
        debut, hist = historique('historique' if jeu == 'pkm' else f'historique/{jeu}')
        if not base or not hist:
            print(f'{jeu} : pas d\'historique, pas de courbe')
            continue
        scelles = [x[0] for x in R.lire('data/sealed.json')['items'] if SCELLES.search(x[1])] if jeu == 'pkm' else ()
        # Autres jeux : les prix affichés sont ceux de la base, parfois plus vieille d'un jour ou deux que le dernier relevé
        fin = None if jeu == 'pkm' else base['generated'][:10]
        d = courbes(base, comptees_pokemon() if jeu == 'pkm' else comptees_jeu(base), debut, hist, scelles, fin)
        if len(d['j']) < 2:
            print(f'{jeu} : pas assez de relevés')
            continue
        chemin = f'{SORTIE}/{jeu}.json'
        with open(chemin, 'w', encoding='utf-8') as f:
            json.dump(d, f, separators=(',', ':'))
        print(f"{jeu} : {len(d['sets'])} sets, {len(d.get('scelles', {}))} scellés, {len(d['j'])} relevés, {os.path.getsize(chemin) // 1024} Ko")


if __name__ == '__main__':
    main()
