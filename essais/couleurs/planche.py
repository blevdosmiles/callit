"""Fabrique les écrans d'essai (HTML) à partir de resultats.json, puis les captures."""
import json, os, colorsys, random, math, sys
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
import assorties as AS
IDX = {c['id']: k for k, c in enumerate(R)}
POL = os.path.abspath(os.path.join(ICI, '..', '..', 'polices'))
TYPES = {'Grass': 'Plante', 'Fire': 'Feu', 'Water': 'Eau', 'Lightning': 'Électrique', 'Psychic': 'Psy', 'Fighting': 'Combat',
         'Darkness': 'Obscurité', 'Metal': 'Métal', 'Fairy': 'Fée', 'Dragon': 'Dragon', 'Colorless': 'Incolore'}
for c in R: c['img'] = 'vignettes/' + c['id'] + '.jpg'
BY = {c['id']: c for c in R}

def lab(h):
    r, g, b = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    f = lambda u: ((u + .055) / 1.055) ** 2.4 if u > .04045 else u / 12.92
    r, g, b = f(r), f(g), f(b)
    X, Y, Z = (r*.4124+g*.3576+b*.1805)/.9505, r*.2126+g*.7152+b*.0722, (r*.0193+g*.1192+b*.9505)/1.089
    t = lambda u: u ** (1/3) if u > .008856 else 7.787*u + 16/116
    return (116*t(Y)-16, 500*(t(X)-t(Y)), 200*(t(Y)-t(Z)))

def dist(a, b):  # écart entre deux palettes (couleurs pondérées par leur part)
    s = 0
    for x in a['couleurs'][:4]:
        s += x['part'] * min(math.dist(lab(x['hex']), lab(y['hex'])) for y in b['couleurs'][:4])
    for y in b['couleurs'][:4]:
        s += y['part'] * min(math.dist(lab(y['hex']), lab(x['hex'])) for x in a['couleurs'][:4])
    return s / 2 + .6 * math.dist(lab(a['principale']['hex']), lab(b['principale']['hex']))

def cle_arc(c, champ='couleurs_carte'):
    # couleur dominante vive de la carte (part × saturation) ; cartes ternes à la fin, de la plus claire à la plus sombre
    v = [x for x in c[champ] if x['sat'] > .25 and .18 < x['lum'] < .85]
    if not v or max(x['part'] * x['sat'] for x in v) < .08: return (1, -sum(x['lum'] * x['part'] for x in c[champ]))
    d = max(v, key=lambda x: x['part'] * x['sat'])
    return (0, (d['teinte'] + 15) % 360)

def decor(c):  # décor retenu seulement si le modèle est assez sûr (seuil 0,6 : ~9 sur 10 justes à l'œil)
    n, p = max(c['decors'].items(), key=lambda t: t[1])
    return ('flammes' if n == 'feu' else n) if p >= .6 and n != 'fond simple' else None

def eur(v):
    if v is None: return '–'
    return (f'{v:.0f} €' if v >= 10 else f'{v:.2f} €'.replace('.', ','))

CSS = open(os.path.join(ICI, 'planche.css')).read().replace('POL/', 'file://' + POL + '/')
def page(titre, corps, retour=True):
    return f'''<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=ecran>
<header><span class=nav>{'‹' if retour else '☰'}</span><h1>{titre}</h1></header>{corps}</div>'''

def carte(c, small=False, etiq=False, sw=True):
    e = ''
    if etiq:
        chips = [TYPES.get(c['type'], '')] if c.get('type') else []
        if decor(c): chips.append(decor(c).capitalize())
        e = '<div class=chips>' + ''.join(f'<i>{x}</i>' for x in chips if x) + '</div>'
    s = ('<div class=sw>' + ''.join(f'<b style="background:{x["hex"]};flex:{x["part"]}"></b>' for x in c['couleurs_carte'][:5]) + '</div>') if sw else ''
    return f'<figure class="{"p" if small else ""}"><img src="{c["img"]}">{s}{e}</figure>'

out = {}
random.seed(3)
classeur = random.sample(R, 54)
tri_tout = sorted(classeur, key=lambda c: (['classique', 'ex', 'pleine'].index(AS.famille(c)), cle_arc(c)))
tri = tri_tout[:9]
pageA = classeur[:9]
mini = lambda cs: '<div class=mp>' + ''.join(f'<img src="{c["img"]}">' for c in cs) + '</div>'
out['1-ranger-par-couleur'] = page('Classeur « Mes préférées »', f'''
<div class=tabs><span>Ordre à moi</span><span class=on>Couleur</span><span>Pokédex</span><span>Illustrateur</span><span>Valeur</span><span>Année</span></div>
<p class=muted>54 cartes, 6 pages · d'abord les cartes classiques (communes, rares, holo), puis les ex, puis les illustrées en pleine carte (IR, SIR, Ultra…), chaque groupe du rouge au violet.</p>
<div class=g3>{''.join(carte(c, sw=False) for c in tri)}</div>
<h3>Les 6 pages après le rangement</h3><div class=mps>{''.join(mini(tri_tout[i*9:i*9+9]) for i in range(6))}</div>
<h3>Avant</h3><div class=mps>{''.join(mini(classeur[i*9:i*9+9]) for i in range(6))}</div>
<div class=bar><span class="btn">Annuler</span><span class="btn primary">Garder ce rangement</span></div>''')

ref = BY.get('sv03.5-006') or R[0]
for c in R:
    if c['en'].startswith('Charizard') and c['setId'] == 'sv03.5': ref = c
proches = [R[j] for j in AS.assorties_page([IDX[ref['id']]], 30) if R[j]['en'].split(' ')[0] != ref['en'].split(' ')[0]][:6]
out['2-cartes-assorties'] = page('Cartes assorties', f'''
<div class=ref>{carte(ref, etiq=True)}<div><h2>{ref['nom']}</h2><p class=muted>{ref['set']} · {ref['num']}</p>
<p class=small>Couleurs de la carte :</p><div class=pal>{''.join(f'<span style="background:{x["hex"]}"></span>' for x in ref['couleurs_carte'][:5])}</div></div></div>
<h3>Vont bien à côté</h3><div class=g3>{''.join(carte(c, etiq=True) for c in proches)}</div>
<p class=muted>Choisies parmi les cartes de ta collection et de ta liste d'envies.</p>''')

# étiquettes : filtre
compte = {}
for c in R:
    if decor(c): compte[decor(c)] = compte.get(decor(c), 0) + 1
top = sorted(compte.items(), key=lambda t: -t[1])
choix = top[0][0] if top else 'nuit'
filt = [c for c in R if decor(c) == choix][:9]
out['3-etiquettes'] = page('Ma collection', f'''
<div class=search>Rechercher une carte</div>
<div class=tabs wrap>{''.join(f'<span class="{"on" if n == choix else ""}">{n.capitalize()} · {k}</span>' for n, k in top[:8])}</div>
<div class=tabs wrap><span>Plante</span><span>Feu</span><span>Eau</span><span>Électrique</span><span>Psy</span><span>Combat</span></div>
<p class=muted>{len([c for c in R if decor(c) == choix])} cartes avec l'étiquette « {choix} ». Les décors sont lus sur l'illustration : touche une étiquette pour la corriger.</p>
<div class=g3>{''.join(carte(c, etiq=True, sw=False) for c in filt)}</div>''')

# compléter ma page
pg = tri_tout[27:36]; pg = pg[:4] + pg[5:]
trou = 4
voisins = pg[trou-1:trou+1]
cand = [R[j] for j in AS.assorties_page([IDX[v['id']] for v in pg], 30) if R[j] not in classeur][:3]
cases = ''.join(carte(c, sw=False) for c in pg[:trou]) + '<figure class=vide><span>+</span></figure>' + ''.join(carte(c, sw=False) for c in pg[trou:])
out['4-completer-ma-page'] = page('Compléter ma page', f'''
<div class=g3 style="max-width:300px;margin:0 auto">{cases}</div>
<h3>3 cartes qui vont bien dans cette case</h3>
{''.join(f"""<div class=offre><img src="{c['img']}"><div class=t><b>{c['nom']}</b><span class=muted>{c['set']} · {c['num']}</span><span class=cote>{eur(c['cote'])}</span>
<div class=row><span class="btn primary s">Voir sur eBay</span><span class="btn s">Cardmarket</span></div></div></div>""" for c in cand)}
<p class=small>Lien partenaire eBay : CallIt! peut toucher une commission, sans frais pour toi. Le lien Cardmarket n'est pas un lien partenaire.</p>''')

# tris
lignes = [('Pokédex', sorted([c for c in R if c.get('dex')], key=lambda c: c['dex'])[:6], lambda c: f"n° {c['dex']}"),
          ('Valeur', sorted([c for c in R if c.get('cote')], key=lambda c: -c['cote'])[:6], lambda c: eur(c['cote'])),
          ('Année', sorted(R, key=lambda c: c['date'])[:6], lambda c: c['date'][:4]),
          ('Illustrateur', sorted([c for c in R if c.get('ill')], key=lambda c: c['ill'].lower())[:6], lambda c: c['ill'])]
out['5-autres-tris'] = page('Trier le classeur', ''.join(f'''<h3>{t}</h3><div class=g6>{''.join(f'<figure class=p><img src="{c["img"]}"><figcaption>{f(c)}</figcaption></figure>' for c in cs)}</div>''' for t, cs, f in lignes))

# pages à thème
lignes_dex = [(1,2,3),(4,5,6),(7,8,9),(152,153,154),(155,156,157),(158,159,160),(252,253,254),(255,256,257),(258,259,260),
              (387,388,389),(390,391,392),(393,394,395),(495,496,497),(498,499,500),(501,502,503),(650,651,652),(653,654,655),
              (656,657,658),(722,723,724),(725,726,727),(728,729,730),(810,811,812),(813,814,815),(816,817,818),(906,907,908),(909,910,911),(912,913,914)]
pardex = {}
for c in R: pardex.setdefault(c['dex'], c)
completes = [l for l in lignes_dex if all(d in pardex for d in l)]
evo = [pardex.get(d) for l in (completes + [l for l in lignes_dex if l not in completes])[:3] for d in l]
from collections import Counter
illn = [n for n, _ in Counter(c['ill'] for c in R if c.get('ill') and c['ill'] != '5ban Graphics').most_common(1)][0]
ill = [c for c in R if c.get('ill') == illn]
out['6-pages-a-theme'] = page('Pages à thème', f'''
<p class=muted>CallIt! prépare la page, tu choisis les cartes à garder.</p>
<h3>Starters, une évolution par ligne</h3><div class=g3>{''.join(carte(c, sw=False) if c else '<figure class=vide><span>+</span></figure>' for c in evo)}</div>
<h3>Une page par illustrateur : {illn}</h3><div class=g4>{''.join(carte(c, sw=False) for c in ill[:4])}</div>
<div class=tabs wrap><span>Même Pokémon</span><span>Un set</span><span>Un type</span><span>Un décor</span><span>Une couleur</span></div>''')

# image à partager
out['7-image-a-partager'] = f'''<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=partage>
<div class=g3>{''.join(carte(c, sw=False) for c in tri)}</div>
<div class=pied><div><b>Mes préférées</b><span>page 1 · 9 cartes · rangée par couleur</span></div><div class=logo>CallIt!</div></div></div>'''

# défi du mois
bleus = sorted(R, key=lambda c: 999 if cle_arc(c)[0] else abs(((cle_arc(c)[1] - 20 - 215 + 180) % 360) - 180))
jeux = [bleus[i*4:i*4+4] for i in range(3)]
noms = ['Lisa_cards', 'Marco.tcg', 'Paul P.']
out['8-defi-du-mois'] = page('Défi du mois', f'''
<div class=defi><span class=eyebrow>Décembre</span><h2>Ta plus belle page bleue</h2><p class=muted>Range une page de ton classeur, partage-la dans les Salles. Les membres votent jusqu'au 31.</p><span class="btn primary">Participer avec une page</span></div>
<h3>Pages proposées</h3>
{''.join(f"""<div class=vote><div class=g4>{''.join(carte(c, sw=False) for c in j)}</div><div class=row><b>{n}</b><span class=muted>{v} votes</span><span class="btn s">♥ Voter</span></div></div>""" for j, n, v in zip(jeux, noms, (48, 31, 12)))}
<p class=small>Exemples d'écran : pseudos et votes inventés pour la maquette.</p>''')

os.makedirs(os.path.join(ICI, 'ecrans'), exist_ok=True)
for k, h in out.items(): open(os.path.join(ICI, k + '.html'), 'w').write(h)
print('ok', list(out))
