"""Essai du lien Yu-Gi-Oh! → Cardmarket : compare, pour chaque impression reliée, le prix Cardmarket (tendance) au prix
TCGplayer converti en euros. Un bon lien donne des prix proches ; un écart énorme et fréquent trahit des liens faux.
Usage : python3 outils/diag_ygo_cm.py data/jeux/ygo.json price_guide_3.json"""
import json, sys, statistics
base = json.load(open(sys.argv[1], encoding='utf-8'))
g = {r['idProduct']: r for r in json.load(open(sys.argv[2], encoding='utf-8'))['priceGuides']}
rap, sans_prix, sous_cml = [], 0, 0
for c in base['cards']:
    if not c.get('cm'): continue
    r = g.get(c['cm'])
    t = r and (r.get('trend') or r.get('low'))
    if not t: sans_prix += 1; continue
    if c.get('cml') and t < c['cml'] * 0.9: sous_cml += 1
    tp = c.get('p') and c['p'][1]
    if tp and tp >= 1 and t >= 1: rap.append(t / tp)
rap.sort()
print(f'reliées avec prix Cardmarket comparables (≥ 1 € des deux côtés) : {len(rap)} ; sans prix Cardmarket : {sans_prix}')
if rap:
    q = lambda x: rap[int(x * (len(rap) - 1))]
    print(f'Cardmarket / TCGplayer : médiane {statistics.median(rap):.2f}, 10 % {q(.1):.2f}, 90 % {q(.9):.2f}')
    print(f'écart de plus de 3 fois : {sum(1 for x in rap if x > 3 or x < 1/3) / len(rap):.1%}')
print(f'tendance sous la moins chère de toutes les impressions (cml), impossible si le lien est bon : {sous_cml}')

# Contrôle indépendant des prix : un produit est ajouté sur Cardmarket à la sortie du set. Pour les sets sortis
# depuis 2016 (avant, Cardmarket a tout daté du 01/01/2007), la date d'ajout du produit doit tomber près de la date du set.
if len(sys.argv) > 3:
    import datetime
    prods = {p['idProduct']: p for p in json.load(open(sys.argv[3], encoding='utf-8'))['products']}
    ok = loin = 0; exemples = []
    for c in base['cards']:
        s = base['sets'][c['s']]
        if not c.get('cm') or (s.get('date') or '') < '2016-01-01' or c['cm'] not in prods: continue
        d = (datetime.date.fromisoformat(prods[c['cm']]['dateAdded'][:10]) - datetime.date.fromisoformat(s['date'][:10])).days
        if -120 <= d <= 120: ok += 1
        else:
            loin += 1
            if len(exemples) < 20: exemples.append(f"{c['num']} {c['n']['en']} | {s['name']['en']} {s['date']} → {c['cm']} ajouté le {prods[c['cm']]['dateAdded'][:10]}")
    print(f'sets depuis 2016 : produit ajouté à moins de 4 mois de la sortie du set pour {ok} impressions, plus loin pour {loin}')
    for e in exemples: print('  ', e)
