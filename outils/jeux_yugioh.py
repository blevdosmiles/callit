"""Base Yu-Gi-Oh! pour l'appli.

Source : API gratuite YGOPRODeck (db.ygoprodeck.com, conditions :
ygoprodeck.com/api-guide). On télécharge toute la base en un appel par
langue (≤ 5 appels par semaine, limite : 20 appels par seconde).
Images : YGOPRODeck demande de les héberger soi-même → outils/jeux_images.py
les télécharge une seule fois et les range dans img/ygo/.

Une entrée par impression (code de set + rareté), comme les collectionneurs
les distinguent. Prix par impression : TCGplayer (États-Unis, en dollars,
converti en euros au taux BCE du jour). Depuis le 01/12/2026 (choix de Jérémie) : prix Cardmarket (guide de prix
public, price_guide_3.json) pour chaque impression reliée à Cardmarket ; les autres gardent le prix TCGplayer,
marqué « pu » (l'appli écrit alors « TCGplayer, États-Unis »). Cote Cardmarket la moins chère de toutes les
impressions d'une carte : champ « cml ».

Lien Cardmarket (numéro « cm », pour la courbe des prix et les liens) : Cardmarket ne publie que le nom de la carte
et le numéro de l'extension. Chaque set va vers l'extension Cardmarket qui a le plus de noms en commun
(relier_cardmarket dans jeux_commun.py). Une impression n'est reliée que si son nom est seul dans le set ET seul dans
l'extension : quand une carte a plusieurs raretés dans un set, on ne sait pas quel produit est laquelle, elle reste
sans lien (jamais un lien deviné).

Usage : python3 outils/jeux_yugioh.py dossier_api/ data/rates.json data/jeux/ygo.json
  dossier_api/ contient cardinfo.json, cardinfo_fr.json (de, it, pt), cardsets.json,
  et, pour le lien et les prix Cardmarket, products_singles_3.json et price_guide_3.json (facultatifs)
"""
import json, sys, os, collections
from jeux_commun import Index, write, nom_cle, relier_cardmarket, cardmarket_prices

src, rates_path, dst = sys.argv[1:4]
usd = json.load(open(rates_path))['rates'].get('USD') or 1.08
base = json.load(open(os.path.join(src, 'cardinfo.json'), encoding='utf-8'))['data']
names = {}
for l in ('fr', 'de', 'it', 'pt'):
    p = os.path.join(src, f'cardinfo_{l}.json')
    if os.path.exists(p):
        for c in json.load(open(p, encoding='utf-8')).get('data', []):
            names.setdefault(c['id'], {})[l] = c['name']
dates = {s['set_name']: s.get('tcg_date') for s in json.load(open(os.path.join(src, 'cardsets.json'), encoding='utf-8'))}

ills, rars, types = Index(), Index(), Index()
TYPE = lambda t: 'Magie' if 'Spell' in t else 'Piège' if 'Trap' in t else 'Monstre'
sets, set_pos, cards, seen = [], {}, [], set()
for c in base:
    cml = None
    try: cml = float(c['card_prices'][0]['cardmarket_price']) or None
    except Exception: pass
    im = (c.get('card_images') or [{}])[0].get('id')
    n = {'en': c['name']}; n.update(names.get(c['id'], {}))
    for p in c.get('card_sets') or []:
        sname = p['set_name']
        if sname not in set_pos:
            set_pos[sname] = len(sets)
            sets.append({'id': p['set_code'].split('-')[0], 'reg': 'ygo', 'date': dates.get(sname) or '', 'count': 0, 'name': {'en': sname}})
        s = sets[set_pos[sname]]
        num = p['set_code']
        k = (sname, num, p.get('set_rarity'))
        if k in seen: continue
        seen.add(k)
        key = sname + '|' + num
        if key in seen: num = num + ' ' + (p.get('set_rarity_code') or p.get('set_rarity') or '').strip()
        seen.add(sname + '|' + num)
        s['count'] += 1
        try: sp = float(p.get('set_price') or 0)
        except ValueError: sp = 0
        cards.append({'n': n, 'num': num, 's': set_pos[sname], 'r': rars(p.get('set_rarity')), 't': types(TYPE(c.get('type', ''))),
                      'p': [None, round(sp / usd, 2), None, None, None, None] if sp > 0 else None,
                      'cml': cml, 'im': im, 'yid': c['id']})
for s in sets:
    s['id'] = s['id'] + ('' if list(x['id'] for x in sets).count(s['id']) == 1 else '-' + str(set_pos[s['name']['en']]))

# ---------- Lien Cardmarket ----------
cm_ok = 0
pchemin = os.path.join(src, 'products_singles_3.json')
if os.path.exists(pchemin):
    produits = json.load(open(pchemin, encoding='utf-8'))['products']
    items = [{'grp': c['s'], 'nom': nom_cle(c['n']['en']), 'ordre': i} for i, c in enumerate(cards)]
    liens, choix = relier_cardmarket(items, produits)
    par_ext_nom = collections.Counter((p['idExpansion'], nom_cle(p['name'])) for p in produits)
    par_set_nom = collections.Counter((it['grp'], it['nom']) for it in items)
    for i, pid in liens.items():
        it = items[i]
        if par_set_nom[(it['grp'], it['nom'])] == 1 and par_ext_nom[(choix[it['grp']][0], it['nom'])] == 1:
            cards[i]['cm'] = pid
            cm_ok += 1
    doubles = sum(1 for i in liens if 'cm' not in cards[i])
    print(f'Cardmarket : {len(choix)} sets reliés à une extension sur {len(sets)}, {cm_ok} impressions reliées sur {len(cards)}'
          f' ({cm_ok / max(1, len(cards)):.1%}), {doubles} laissées sans lien (plusieurs raretés du même nom)')
    vus = collections.Counter(c['cm'] for c in cards if c.get('cm'))
    print('produits Cardmarket donnés à deux impressions :', sum(1 for n in vus.values() if n > 1))
    gchemin = os.path.join(src, 'price_guide_3.json')
    if os.path.exists(gchemin):
        prix_cm, _ = cardmarket_prices(gchemin)
        cm_prix = 0
        for c in cards:
            if c.get('cm') and prix_cm.get(c['cm']):
                c['p'] = prix_cm[c['cm']]
                cm_prix += 1
        print(f'prix Cardmarket pour {cm_prix} impressions')
    import random; random.seed(2)
    for c in random.sample([c for c in cards if c.get('cm')], min(25, cm_ok)):
        print('  ', c['num'], c['n']['en'], '|', sets[c['s']]['name']['en'], '→', c['cm'])

# Prix TCGplayer gardés pour les impressions sans prix Cardmarket : marqués « pu »
avec_cm = any(c.get('cm') and c.get('p') for c in cards)
for c in cards:
    if avec_cm and c.get('p') and not c.get('cm'):
        c['pu'] = 1
    if avec_cm and c.get('cm') and c.get('p') and c['p'][0] is None and c['p'][2] is None:
        c['pu'] = 1  # reliée, mais sans prix Cardmarket : le prix est encore celui de TCGplayer
write(dst, 'ygo', cards, sets, ills, rars, types, 'img/ygo/{im}.webp', 'Cardmarket' if avec_cm else 'TCGplayer', None,
      {'credits': 'Fiches : YGOPRODeck. Yu-Gi-Oh! © Kazuki Takahashi, Konami. ' + (
          'Prix : guide de prix public Cardmarket ; impressions non reliées à Cardmarket : TCGplayer (États-Unis), convertis en euros.'
          if avec_cm else 'Prix par impression : TCGplayer (États-Unis), convertis en euros.')})
