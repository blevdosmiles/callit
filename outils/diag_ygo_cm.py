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
