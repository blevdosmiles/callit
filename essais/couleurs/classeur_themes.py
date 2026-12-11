"""v36 : classeur rangé sur TOUTE la base (thèmes v35) : collection d'exemple (communes comprises),
une page par thème et par famille (classiques / pleines illustrations), cartes possédées d'abord,
rangées par couleur (clair en haut), suggestions = cartes de même famille les plus proches du thème de la page."""
import json, glob, os, sys, random, colorsys
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(ICI, '..', '..', 'data', 'cards.json')))
I, S, E, CO = [], [], [], []
for f in sorted(glob.glob(os.path.join(ICI, 'themes', '*.npz'))):
    z = np.load(f); I += list(z['idx']); S.append(z['scores'].astype(float)); E.append(z['empreintes'].astype(float)); CO.append(z['couleurs'].astype(float)); N = list(z['noms'])
S, E, CO = np.vstack(S), np.vstack(E), np.vstack(CO); Z = (S - S.mean(0)) / S.std(0); POS = {k: j for j, k in enumerate(I)}
PLEIN = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare', 'Mega Hyper Rare', 'Black White Rare',
         'Full Art Trainer', 'Character Rare', 'Character Super Rare'}
def poke(k): return bool(D['cards'][k].get('dex'))  # classiques : Pokémon seulement (dresseurs et énergies n'ont pas de décor)
def fam(k): c = D['cards'][k]; return 'pleine' if c.get('r') is not None and D['rars'][c['r']] in PLEIN else 'classique'
def clair(j): r, g, b = CO[j, :3]; return colorsys.rgb_to_hls(r, g, b)[1]
def sets_id(k): return D['sets'][D['cards'][k]['s']]['id']
random.seed(3)
COLL = set()
for sid, part in (('sv01', .5), ('sv03.5', .6), ('sv06', .4), ('swsh12', .4), ('sv08', .4)):
    ks = [k for k in I if sets_id(k) == sid]; COLL |= set(random.sample(ks, int(len(ks) * part)))
COLL = sorted(COLL)
SEUIL = float(os.environ.get('SEUIL', 1.5))
best = {k: int(np.argmax(Z[POS[k]])) for k in COLL}
groupes = {}
for k in COLL:
    if fam(k) == 'classique' and not poke(k): continue
    if Z[POS[k], best[k]] < SEUIL: continue  # thème pas assez net : la carte va dans « Divers » (Halloween sans citrouille, 11/12)
    groupes.setdefault((best[k], fam(k)), []).append(k)
pages = []
for (t, f), ks in sorted(groupes.items(), key=lambda x: -len(x[1])):
    if len(ks) < 4: continue
    ks = sorted(ks, key=lambda k: -Z[POS[k], t])
    while ks:
        p, ks = ks[:9], ks[9:]
        if len(p) < 4: break
        m = E[[POS[k] for k in p]].mean(0); m /= np.linalg.norm(m)
        cand = [k for k in I if k not in COLL and fam(k) == f and (f == 'pleine' or poke(k)) and Z[POS[k], t] > 1.5]
        cand = sorted(cand, key=lambda k: -(E[POS[k]] @ m + .05 * Z[POS[k], t]))
        noms = {D['cards'][k]['n']['en'] for k in p}; sug = []
        for k in cand:
            if len(p) + len(sug) >= 9: break
            if D['cards'][k]['n']['en'] not in noms: sug.append(k); noms.add(D['cards'][k]['n']['en'])
        g = sorted(p + sug, key=lambda k: -clair(POS[k]))
        pages.append({'theme': N[t], 'famille': f, 'cartes': [{'k': int(k), 'a': k in COLL} for k in g]})
print('collection', len(COLL), 'pages', len(pages), 'rangées', sum(sum(c['a'] for c in p['cartes']) for p in pages))
for p in pages: print(p['theme'], p['famille'], sum(c['a'] for c in p['cartes']), [D['cards'][c['k']]['n']['fr'] if 'fr' in D['cards'][c['k']]['n'] else D['cards'][c['k']]['n']['en'] for c in p['cartes']])
json.dump({'pages': pages, 'n': len(COLL)}, open(sys.argv[1], 'w'), ensure_ascii=False)
