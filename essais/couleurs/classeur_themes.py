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
S, E, CO = np.vstack(S), np.vstack(E), np.vstack(CO); Z = (S - S.mean(0)) / S.std(0); Z[:, [j for j, n in enumerate(N) if n in {'magasin', 'sport', 'musique', 'combat', 'école', 'psychique', 'portrait', 'abstrait', 'lumière', 'ombre', 'métal', 'vent', 'fête'}]] = -9; POS = {k: j for j, k in enumerate(I)}
PLEIN = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare', 'Mega Hyper Rare', 'Black White Rare',
         'Full Art Trainer', 'Character Rare', 'Character Super Rare'}
def poke(k): return bool(D['cards'][k].get('dex'))  # classiques : Pokémon seulement (dresseurs et énergies n'ont pas de décor)
GROUPES = {'AR': {'Illustration rare', 'Character Rare'}, 'SIR': {'Special illustration rare', 'Character Super Rare'},
           'dorées': {'Hyper rare', 'Mega Hyper Rare', 'Secret Rare'},
           'ex et V': {'Double rare', 'Holo Rare V', 'Holo Rare VMAX', 'Holo Rare VSTAR', 'Ultra Rare', 'Shiny Ultra Rare', 'Full Art Trainer',
                       'Black White Rare', 'Mega Attack Rare', 'Futuristic Rare', 'Shiny rare V', 'Shiny rare VMAX', 'Triple Rare'}}
def fam(k):  # tri par rareté demandé par Jérémie (11/12) : communes / ex et V / AR / SIR / dorées
    c = D['cards'][k]; r = D['rars'][c['r']] if c.get('r') is not None else ''
    for g, rs in GROUPES.items():
        if r in rs and g != 'ex et V': return g
    n = c['n'].get('en', '')
    if n.endswith('VMAX'): return 'VMAX'  # idée de Jérémie (11/12) : les VMAX à part
    if n.endswith('VSTAR'): return 'VSTAR'
    if n.endswith(' V'): return 'V'
    if n.endswith((' ex', '-EX', ' EX', ' GX', '-GX')): return 'ex et GX'
    if r in GROUPES['ex et V']: return 'ex et GX'
    return 'communes'
MIN = int(os.environ.get('MIN', 4))
RAR = [x for x in os.environ.get('RAR', 'communes,ex et GX,V,VMAX,VSTAR,AR,SIR,dorées').split(',') if x]
def clair(j): r, g, b = CO[j, :3]; return colorsys.rgb_to_hls(r, g, b)[1]
def sets_id(k): return D['sets'][D['cards'][k]['s']]['id']
random.seed(3)
COLL = set()
for sid, part in (('sv01', .5), ('sv03.5', .6), ('sv06', .4), ('swsh12', .4), ('sv08', .4)):
    ks = [k for k in I if sets_id(k) == sid]; COLL |= set(random.sample(ks, int(len(ks) * part)))
COLL = sorted(COLL)
def marge(k): z = np.sort(zk(k)); return z[-1] - z[-2]
MARGE = float(os.environ.get('MARGE', .2))
# thèmes qui attrapent n'importe quoi à l'œil (Vibraninf, Ratentif, Prismillon en « magasin », 11/12) : retirés
FAIBLES = {'magasin', 'sport', 'musique', 'combat', 'école', 'psychique', 'portrait', 'abstrait', 'lumière', 'ombre', 'métal', 'vent', 'fête'}
SEUIL = float(os.environ.get('SEUIL', 1.5))
# communes : petite illustration, « nourriture/cuisine/bonbons » attrapent les Pokémon roses ou en forme de bonbon (Flamiaou, Swirlix… 11/12)
SCENE_SEULE = [j for j, n in enumerate(N) if n in {'nourriture', 'cuisine', 'bonbons', 'maison', 'usine', 'dormir'}]
def zk(k):
    z = Z[POS[k]].copy()
    if fam(k) == 'communes': z[SCENE_SEULE] = -9
    return z
best = {k: int(np.argmax(zk(k))) for k in COLL}
groupes = {}
for k in COLL:
    if fam(k) not in RAR: continue
    if fam(k) == 'communes' and not poke(k): continue
    if Z[POS[k], best[k]] < SEUIL or marge(k) < MARGE: continue  # thème net ET nettement devant le 2e (Vibraninf « magasin » 2,49 vs « vent » 2,25, 11/12)  # thème pas assez net : la carte va dans « Divers » (Halloween sans citrouille, 11/12)
    groupes.setdefault((best[k], fam(k)), []).append(k)
pages = []
for (t, f), ks in sorted(groupes.items(), key=lambda x: -len(x[1])):
    if len(ks) < MIN: continue
    ks = sorted(ks, key=lambda k: -Z[POS[k], t])
    while ks:
        p, ks = ks[:9], ks[9:]
        if len(p) < MIN: break
        m = E[[POS[k] for k in p]].mean(0); m /= np.linalg.norm(m)
        cand = [k for k in I if k not in COLL and fam(k) == f and (f != 'communes' or poke(k)) and Z[POS[k], t] > 1.5 and Z[POS[k], t] >= zk(k).max() and marge(k) >= MARGE]  # le thème de la page doit être (presque) le sien : Escroco va au désert, pas dans la jungle (11/12)
        cand = sorted(cand, key=lambda k: -(E[POS[k]] @ m + .05 * Z[POS[k], t]))
        noms = {D['cards'][k]['n']['en'] for k in p}; sug = []
        for k in cand:
            if len(p) + len(sug) >= 9: break
            if D['cards'][k]['n']['en'] not in noms: sug.append(k); noms.add(D['cards'][k]['n']['en'])
        g = sorted(p + sug, key=lambda k: -clair(POS[k]))
        pages.append({'theme': N[t], 'famille': f, 'cartes': [{'k': int(k), 'a': k in COLL} for k in g]})
# le reste (thème pas assez net) : pages par COULEUR de la carte entière, ce qui marchait déjà à 9/10 (30/11)
ranges = {c['k'] for p in pages for c in p['cartes'] if c['a']}
COUL = {'Grass': 'vert', 'Fire': 'rouge', 'Water': 'bleu', 'Lightning': 'jaune', 'Psychic': 'violet', 'Fighting': 'orange',
        'Darkness': 'noir', 'Metal': 'gris', 'Dragon': 'or', 'Fairy': 'rose', 'Colorless': 'blanc'}
def teinte(k):  # couleur de la carte = couleur de son type (cadre), plus sûr que les pixels (bords jaunes des anciennes cartes)
    t = D['cards'][k].get('t')
    if t is None or not D['cards'][k].get('dex'): return 'dresseurs et objets'
    return COUL.get(D['types'][t], D['types'][t])
for f in RAR:
    reste = [k for k in COLL if k not in ranges and fam(k) == f]
    par = {}
    for k in reste: par.setdefault(teinte(k), []).append(k)
    petits = [k for t, ks in par.items() if len(ks) < 4 for k in ks]
    par = {t: ks for t, ks in par.items() if len(ks) >= 4}
    if petits: par['divers'] = petits  # trop peu pour une page de couleur : une page « divers » par rareté
    for t, ks in par.items():
        ks = sorted(ks, key=lambda k: -clair(POS[k]))
        for a in range(0, len(ks), 9):
            pages.append({'theme': 'couleur ' + t, 'famille': f, 'cartes': [{'k': int(k), 'a': True} for k in ks[a:a+9]]})
print('collection', len(COLL), 'pages', len(pages), 'rangées', sum(sum(c['a'] for c in p['cartes']) for p in pages))
for p in pages: print(p['theme'], p['famille'], sum(c['a'] for c in p['cartes']), [D['cards'][c['k']]['n']['fr'] if 'fr' in D['cards'][c['k']]['n'] else D['cards'][c['k']]['n']['en'] for c in p['cartes']])
json.dump({'pages': pages, 'n': len(COLL)}, open(sys.argv[1], 'w'), ensure_ascii=False)
