"""Essai : à quoi ressemblent les produits Yu-Gi-Oh! de Cardmarket (products_singles_3.json), pour les relier aux
cartes de YGOPRODeck. Affiche des exemples et quelques comptes. Usage : python3 outils/diag_ygo_cm.py dossier/"""
import json, sys, collections, re, os, random
src = sys.argv[1]
P = json.load(open(os.path.join(src, 'products_singles_3.json'), encoding='utf-8'))
print('clés du fichier', list(P.keys())[:5])
prods = P['products']
print('produits', len(prods))
print(json.dumps(prods[:3]))
random.seed(1)
for p in random.sample(prods, 40):
    print(p['idProduct'], p['idExpansion'], p.get('idMetacard'), p.get('dateAdded'), '|', p['name'])
v = [p for p in prods if '(V.' in p['name']]
print('noms avec « (V. »', len(v))
for p in v[:15]:
    print('  ', p['name'])
par = collections.Counter((p['idExpansion'], re.sub(r' \(V\..*\)$', '', p['name'])) for p in prods)
print('nom répété dans une extension', sum(1 for n in par.values() if n > 1), 'sur', len(par))
print('extensions', len({p['idExpansion'] for p in prods}))
G = json.load(open(os.path.join(src, 'price_guide_3.json'), encoding='utf-8'))
print('guide', G.get('createdAt'), len(G['priceGuides']), json.dumps(G['priceGuides'][0]))
