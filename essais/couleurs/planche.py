"""Fabrique les écrans d'essai (HTML) à partir de resultats.json, puis les captures."""
import json, os, colorsys, random, math, sys
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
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

def cle_arc(c):
    # teinte moyenne des couleurs vives, pondérée par leur part et leur saturation
    v = [x for x in c['couleurs'] if x['sat'] > .2 and .15 < x['lum'] < .88]
    poids = sum(x['part'] * x['sat'] for x in v)
    if poids < .12: return (1, -sum(x['lum'] * x['part'] for x in c['couleurs']))  # carte terne : à la fin
    sx = sum(x['part'] * x['sat'] * math.cos(math.radians(x['teinte'])) for x in v)
    sy = sum(x['part'] * x['sat'] * math.sin(math.radians(x['teinte'])) for x in v)
    return (0, (math.degrees(math.atan2(sy, sx)) + 20) % 360)

def decor(c):  # décor retenu seulement si le modèle est assez sûr
    d = c['decors'][0]
    return d['nom'] if d['score'] >= .45 and d['nom'] != 'fond simple' else None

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
    s = ('<div class=sw>' + ''.join(f'<b style="background:{x["hex"]};flex:{x["part"]}"></b>' for x in c['couleurs'][:5]) + '</div>') if sw else ''
    return f'<figure class="{"p" if small else ""}"><img src="{c["img"]}">{s}{e}</figure>'

out = {}
random.seed(3)
pageA = random.sample(R, 9)
tri = sorted(pageA, key=cle_arc)
out['1-ranger-par-couleur'] = page('Classeur « Mes préférées »', f'''
<div class=tabs><span>Ordre à moi</span><span class=on>Couleur</span><span>Pokédex</span><span>Illustrateur</span><span>Valeur</span><span>Année</span></div>
<p class=muted>Page 1 sur 6 · rangée de la couleur la plus chaude à la plus froide, les cartes sombres à la fin.</p>
<div class=g3>{''.join(carte(c) for c in tri)}</div>
<p class=muted style="margin-top:14px">Avant le rangement :</p>
<div class=g9>{''.join(carte(c, True, sw=False) for c in pageA)}</div>
<div class=bar><span class="btn">Annuler</span><span class="btn primary">Garder ce rangement</span></div>''')

ref = BY.get('sv03.5-006') or R[0]
for c in R:
    if c['en'].startswith('Charizard') and c['setId'] == 'sv03.5': ref = c
proches = sorted([c for c in R if c is not ref], key=lambda c: dist(ref, c))[:6]
out['2-cartes-assorties'] = page('Cartes assorties', f'''
<div class=ref>{carte(ref, etiq=True)}<div><h2>{ref['nom']}</h2><p class=muted>{ref['set']} · {ref['num']}</p>
<p class=small>Couleurs de l'illustration :</p><div class=pal>{''.join(f'<span style="background:{x["hex"]}"></span>' for x in ref['couleurs'][:5])}</div></div></div>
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
pg = sorted(random.sample([c for c in R if c not in pageA], 8), key=cle_arc)
trou = 4
voisins = pg[trou-1:trou+1]
cand = sorted([c for c in R if c not in pg], key=lambda c: dist(voisins[0], c) + dist(voisins[1], c))[:3]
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
st = {c['num'].lstrip('0'): c for c in R if c['setId'] == 'sv03.5'}
evo = [st.get(str(n)) for n in range(1, 10)]
ill = [c for c in R if c.get('ill') == 'Teeziro']
out['6-pages-a-theme'] = page('Pages à thème', f'''
<p class=muted>CallIt! prépare la page, tu choisis les cartes à garder.</p>
<h3>Starters de Kanto, une évolution par ligne</h3><div class=g3>{''.join(carte(c, sw=False) if c else '<figure class=vide><span>+</span></figure>' for c in evo)}</div>
<h3>Une page par illustrateur : Teeziro</h3><div class=g4>{''.join(carte(c, sw=False) for c in ill[:4])}</div>
<div class=tabs wrap><span>Même Pokémon</span><span>Un set</span><span>Un type</span><span>Un décor</span><span>Une couleur</span></div>''')

# image à partager
out['7-image-a-partager'] = f'''<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=partage>
<div class=g3>{''.join(carte(c, sw=False) for c in tri)}</div>
<div class=pied><div><b>Mes préférées</b><span>page 1 · 9 cartes · rangée par couleur</span></div><div class=logo>CallIt!</div></div></div>'''

# défi du mois
bleus = sorted(R, key=lambda c: abs(((c['principale']['teinte'] - 215 + 180) % 360) - 180) + (200 if c['principale']['sat'] < .2 else 0))
jeux = [bleus[i*3:i*3+9][:4] for i in range(3)]
noms = ['Lisa_cards', 'Marco.tcg', 'Paul P.']
out['8-defi-du-mois'] = page('Défi du mois', f'''
<div class=defi><span class=eyebrow>Décembre</span><h2>Ta plus belle page bleue</h2><p class=muted>Range une page de ton classeur, partage-la dans les Salles. Les membres votent jusqu'au 31.</p><span class="btn primary">Participer avec une page</span></div>
<h3>Pages proposées</h3>
{''.join(f"""<div class=vote><div class=g4>{''.join(carte(c, sw=False) for c in j)}</div><div class=row><b>{n}</b><span class=muted>{v} votes</span><span class="btn s">♥ Voter</span></div></div>""" for j, n, v in zip(jeux, noms, (48, 31, 12)))}
<p class=small>Exemples d'écran : pseudos et votes inventés pour la maquette.</p>''')

os.makedirs(os.path.join(ICI, 'ecrans'), exist_ok=True)
for k, h in out.items(): open(os.path.join(ICI, k + '.html'), 'w').write(h)
print('ok', list(out))
