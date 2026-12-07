"""Essais de osm_tuiles.py, sans réseau : les règles lues dans voyage.js et le tri des boutiques.

Usage : python3 outils/boutiques/test_osm_tuiles.py
"""
import json, os, sys, tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import osm_tuiles as o

ok = 0
def vu(cond, quoi):
    global ok
    if not cond:
        raise SystemExit('ÉCHEC : ' + quoi)
    ok += 1

# 1. Les règles de l'appli sont bien retrouvées dans voyage.js
nom_re = o.regles()
vu('games' in o.TYPES and 'books' in o.LARGES and 'games' not in o.LARGES and 'trade' not in o.TYPES, 'types de commerce : tous connus de l\'appli, pas de shop=trade')
vu(nom_re(o.norm('Pokémon Center')) and nom_re(o.norm('Sammelkarten Müller')), 'mots du nom : cartes reconnues')
vu(not nom_re(o.norm('Librairie du Centre')) and not nom_re(o.norm('Discard')), 'mots du nom : rien pour une librairie')
# Commerces larges : « cards », « carta », « trading » ou « magic » seuls ne suffisent pas (cartes de vœux, papeteries, bazars)
for n in ('Card Factory', 'Cards Direct', 'Cards Galore', 'Carta e Penna', 'Pianeta Carta', 'Trading Post', 'Magic Box', 'Central News and Cards', 'Carte Téléphonique Telecel'):
    vu(nom_re(o.norm(n)) and not nom_re(o.norm(n), True), f'commerce large écarté : {n}')
for n in ('Pokémon Store', 'Bath TCG', 'A.K. Comics & Cards', 'Cartes & BD', 'Cards and Games', 'Moore Sports & Trading Cards', 'Carte da gioco Rossi'):
    vu(nom_re(o.norm(n), True), f'commerce large gardé : {n}')

# 2. Tri des boutiques
def ligne(genre, numero, nom, lat, lon, **plus):
    b = {'genre': genre, 'numero': numero, 'nom': nom, 'lat': lat, 'lon': lon}
    b.update({k: None for k in o.CHAMPS})   # la source rend null pour une étiquette absente
    b.update(plus)
    return b

rep = {
    'games': [ligne('N', 11, 'Le Dé  Pipé\t', 45.18812345, 5.72456789, rue='Rue Condorcet', num='4', ville='Grenoble', horaires='Mo-Sa 10:00-19:00', site='www.exemple.fr; https://autre.example'),
              ligne('R', 5, 'Ludothèque du Port', 0.5, -0.5),
              ligne('N', 12, '', 45.1, 5.7),
              ligne('N', 13, 'Hors du monde', 95, 5.7)],
    'toys': [ligne('W', 22, 'Pokémon Center', -0.5, -0.5, site2='https://pokemon.example/tokyo'),
             ligne('N', 11, 'Le Dé Pipé (doublon)', 45.18, 5.72)],
    'books': [ligne('N', 31, 'Librairie du Centre', 45.2, 5.7),
              ligne('N', 32, 'Cartes & BD', 45.2, 5.7, site='javascript:alert(1)')],
    'gift': [ligne('N', 41, 'Chez Paul', 45.9, 6.1, descr='Trading cards and gifts'),
             ligne('N', 42, 'Card Factory', 45.9, 6.1),
             ligne('N', 43, 'Souvenirs du Lac', 45.9, 6.1, descr='Greeting cards and gifts')],
    'kiosk': [ligne('N', 51, 'Kiosque', 45.2, 5.7)],
}
with tempfile.TemporaryDirectory() as d:
    src, out = os.path.join(d, 'rep'), os.path.join(d, 'tuiles')
    os.makedirs(src)
    for t, lignes in rep.items():
        json.dump({'result': lignes}, open(os.path.join(src, t + '.json'), 'w'))
    o.main(['--reponses', src, '--sortie', out])
    lire = lambda k: json.load(open(os.path.join(out, k + '.json'), encoding='utf-8'))
    index = lire('index')
    vu(index['boutiques'] == 5 and index['tuiles'] == ['-1_-1', '0_-1', '45_5', '45_6'], 'index : 5 boutiques, 4 tuiles')
    g = lire('45_5')
    vu([r[0] for r in g] == ['n11', 'n32'], 'tuile de Grenoble : la boutique de jeux et la librairie qui parle de cartes, sans doublon')
    vu(g[0] == ['n11', 'Le Dé Pipé', 45.18812, 5.72457, 'games', 0, 'Rue Condorcet 4, Grenoble', 'Mo-Sa 10:00-19:00', 'https://www.exemple.fr'], 'boutique complète : nom nettoyé, adresse, horaires, premier site')
    vu(g[1][4:6] == ['books', 1] and g[1][8] == '', 'librairie gardée parce que son nom parle de cartes ; adresse de site douteuse écartée')
    vu(lire('-1_-1') == [['w22', 'Pokémon Center', -0.5, -0.5, 'toys', 1, '', '', 'https://pokemon.example/tokyo']], 'contour au sud-ouest de zéro : tuile -1_-1, sûr, site de contact')
    vu(lire('0_-1')[0][0] == 'r5', 'relation : identifiant r…')
    vu(lire('45_6')[0][:6] == ['n41', 'Chez Paul', 45.9, 6.1, 'gift', 1], 'cadeaux gardé parce que sa description parle de cartes')
    vu([r[0] for r in lire('45_6')] == ['n41'], 'cadeaux : cartes de vœux écartées (nom « Card Factory », description « greeting cards »)')
    vu(not os.path.exists(out + '.tmp'), 'pas de dossier de travail laissé')

# 3. Garde-fou
vu(o.assez(39000, 39500) and o.assez(25000, 0), 'relevé complet : accepté')
vu(not o.assez(15000, 0) and not o.assez(30000, 39000), 'relevé trop maigre ou en forte baisse : refusé')
vu(o.site('exemple.fr') == 'https://exemple.fr' and o.site('http://a.b/c d') == '' and o.site('') == '', 'adresses de site')
vu('"shop":"toys"' in o.demande('toys') and "tags->>'addr:street' AS rue" in o.demande('toys'), 'demande à la source : type et étiquettes')

print(f'{ok} points sur {ok}')
