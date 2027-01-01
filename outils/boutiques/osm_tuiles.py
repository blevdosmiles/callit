"""Boutiques d'OpenStreetMap -> petites tuiles pour « En voyage ».

Jusqu'au 07/12/2026, l'appli demandait ces boutiques pendant chaque recherche à des serveurs publics
(Overpass), souvent lents ou en panne. Le site les sert maintenant lui-même, comme celles d'Overture
(overture_tuiles.py) : la liste arrive tout de suite et la recherche de boutiques ne sort plus du site.

Source : Postpass, le service de Geofabrik (Allemagne) qui laisse interroger une copie d'OpenStreetMap tenue
à jour en continu. Une demande par type de commerce, monde entier. Données © les contributeurs
d'OpenStreetMap, licence ODbL 1.0 : les tuiles restent sous cette licence.

Tri : les commerces où l'on trouve des cartes (TYPES) ; pour les catégories larges (LARGES : librairie, kiosque,
dépôt-vente…), seulement ceux dont le nom ou la description parle de cartes à collectionner sans doute possible
(« cards » ou « carta » seuls n'y suffisent pas : cartes de vœux, papeteries). Les mots qui « parlent de cartes »
ne sont écrits qu'une fois, dans voyage.js (NAME_RE et les trois règles des commerces larges), et relus ici.

Sortie : data/boutiques-osm/<lat>_<lon>.json, une tuile par carré de 1° (≈ 110 km). Chaque boutique :
[id, nom, lat, lon, type, sûr, adresse, horaires, site]
- id : n, w ou r (point, contour, relation) suivi du numéro OpenStreetMap, comme l'appli le faisait déjà :
  les avis des visiteurs restent attachés à leur boutique ;
- sûr : 1 si le nom ou la description parle de cartes à collectionner.

Garde-fou : si la source rend nettement moins de boutiques que la fois d'avant, rien n'est écrit.

Usage : python3 outils/boutiques/osm_tuiles.py
        python3 outils/boutiques/osm_tuiles.py --reponses DOSSIER   (réponses déjà enregistrées, <type>.json : pour les essais)
        python3 outils/boutiques/osm_tuiles.py --sortie DOSSIER     (écrire ailleurs que dans data/boutiques-osm)
"""
import json, math, os, re, shutil, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from datetime import date

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.join(ICI, '..', '..')
SOURCE = 'https://postpass.geofabrik.de/api/interpreter'
# Pas de shop=trade : dans OpenStreetMap, c'est un fournisseur pour artisans (plomberie, bois, matériaux), pas un « achat-vente ».
TYPES = ['games', 'collector', 'comics', 'anime', 'hobby', 'toys', 'video_games', 'books', 'gift', 'newsagent', 'kiosk', 'stationery', 'second_hand']
LARGES = {'books', 'gift', 'newsagent', 'kiosk', 'stationery', 'second_hand'}
PLANCHER = 20000      # moins que ça dans le monde entier : la source est incomplète
BAISSE_MAX = 0.2      # plus de 20 % de boutiques en moins d'un coup : on n'écrit rien

# Étiquettes OpenStreetMap lues pour chaque boutique (nom de colonne -> clé)
CHAMPS = {'rue': 'addr:street', 'num': 'addr:housenumber', 'ville': 'addr:city', 'horaires': 'opening_hours',
          'site': 'website', 'site2': 'contact:website', 'descr': 'description', 'jeux': 'games',
          'collection': 'collector', 'achat': 'trade'}


def regles(chemin=None):
    """Lue dans voyage.js : la règle « ce texte parle de cartes », comme parleDeCartes() dans l'appli.

    Rend une fonction (texte, large) -> bool. Pour un commerce large (cadeaux, papeterie, librairie…), « cards » ou « carta »
    seuls ne comptent pas : ce sont des cartes de vœux ou du papier (Card Factory, Carta e Penna)."""
    js = open(chemin or os.path.join(RACINE, 'voyage.js'), encoding='utf-8').read()
    lus = {k: re.search(r'const %s = /(.+)/i;' % k, js) for k in ('NAME_RE', 'NAME_SUR_RE', 'NAME_CARTES_RE', 'NAME_AVEC_RE')}
    noms = re.search(r'const KINDS = \{(.+)\};', js)
    if not (all(lus.values()) and noms):
        raise SystemExit('Règles introuvables dans voyage.js (NAME_RE, NAME_SUR_RE, NAME_CARTES_RE, NAME_AVEC_RE ou KINDS)')
    connus = set(re.findall(r'([a-z_]+): \[', noms.group(1)))
    inconnus = [t for t in TYPES if t not in connus]
    if inconnus or not LARGES <= set(TYPES):
        raise SystemExit(f'Types que l\'appli ne sait pas nommer (KINDS dans voyage.js) : {inconnus}')
    larges = set(re.findall(r'([a-z_]+): \[[^\]]*, 0\]', noms.group(1)))
    if larges != LARGES:
        raise SystemExit(f'Commerces larges : {sorted(LARGES)} ici, {sorted(larges)} (note 0) dans voyage.js')
    r = {k: re.compile(m.group(1), re.I) for k, m in lus.items()}
    return lambda texte, large=False: bool(
        r['NAME_SUR_RE'].search(texte) or (r['NAME_CARTES_RE'].search(texte) and r['NAME_AVEC_RE'].search(texte))
        if large else r['NAME_RE'].search(texte))


def norm(s):
    """Comme norm() dans app/base.js : sans accents, apostrophes droites, minuscules."""
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if not '̀' <= c <= 'ͯ')
    return s.replace('’', "'").replace('`', "'").lower()


def propre(s, n):
    """Texte sur une ligne, sans caractères de contrôle, coupé à n signes."""
    s = ''.join(' ' if unicodedata.category(c)[0] == 'C' else c for c in str(s or ''))
    return re.sub(r'\s+', ' ', s).strip()[:n]


def site(u):
    """Adresse du site : la première si plusieurs, http ou https seulement."""
    u = propre(u, 300).split(';')[0].strip()
    if not u:
        return ''
    if not re.match(r'^https?://', u, re.I):
        u = 'https://' + u
    if len(u) > 200 or re.search(r'[\s"<>\\^`{|}]', u):
        return ''
    return u if re.match(r'^https?://[^/?#]+\.[^/?#]+', u, re.I) else ''


def demande(t):
    """Les commerces d'un type qui ont un nom, avec leur centre (points et contours)."""
    if not re.fullmatch(r'[a-z_]+', t):
        raise SystemExit(f'Type de commerce inattendu : {t!r}')
    colonnes = ', '.join("tags->>'%s' AS %s" % (cle, col) for col, cle in CHAMPS.items())
    return ("SELECT osm_type AS genre, osm_id AS numero, tags->>'name' AS nom, "
            "round(ST_Y(ST_Centroid(geom))::numeric, 5) AS lat, round(ST_X(ST_Centroid(geom))::numeric, 5) AS lon, "
            + colonnes + " FROM postpass_pointpolygon WHERE tags @> '{\"shop\":\"%s\"}' AND tags ? 'name'" % t)


def lire(t, dossier=None):
    """Les lignes d'un type de commerce : depuis un dossier de réponses enregistrées, sinon depuis la source."""
    if dossier:
        chemin = os.path.join(dossier, t + '.json')
        if not os.path.exists(chemin):
            return []
        return json.load(open(chemin, encoding='utf-8'))['result']
    erreur = None
    for attente in (0, 10, 40):
        time.sleep(attente)
        try:
            corps = urllib.parse.urlencode({'data': demande(t), 'options[geojson]': 'false'}).encode('utf-8')
            req = urllib.request.Request(SOURCE, data=corps, headers={
                'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json',
                'User-Agent': 'tuiles-boutiques/1.0'})
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)['result']
        except urllib.error.HTTPError as e:
            erreur = f'code {e.code}, {e.read(300).decode("utf-8", "replace")!r}'
        except (urllib.error.URLError, OSError, ValueError, KeyError) as e:
            erreur = e
    raise SystemExit(f'La source ne répond pas pour « {t} » : {erreur}')


def boutique(b, t, nom_re):
    """Une ligne de la source -> une boutique de tuile, ou None si elle n'est pas gardée (mêmes règles que l'appli)."""
    v = lambda k: str(b.get(k) or '')
    genre = {'N': 'n', 'W': 'w', 'R': 'r'}.get(b.get('genre'))
    nom = propre(v('nom'), 80)
    try:
        numero, lat, lon = int(b.get('numero')), round(float(b.get('lat')), 5), round(float(b.get('lon')), 5)
    except (TypeError, ValueError):
        return None
    if not genre or numero <= 0 or not nom or not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    autres = ' '.join(x for x in (v('descr'), v('jeux'), v('collection'), v('achat')) if x)
    sur = nom_re(norm(nom), t in LARGES) or nom_re(norm(propre(autres, 2000)), t in LARGES)
    if t in LARGES and not sur:
        return None
    adresse = ', '.join(x for x in (' '.join(x for x in (propre(v('rue'), 80), propre(v('num'), 20)) if x), propre(v('ville'), 60)) if x)
    return [genre + str(numero), nom, lat, lon, t, 1 if sur else 0, adresse[:120], propre(v('horaires'), 200),
            site(v('site') or v('site2'))]


def rang(i):
    return ('nwr'.index(i[0]), int(i[1:]))


def assez(total, avant):
    """Vrai si le relevé est assez complet pour remplacer le précédent."""
    return total >= PLANCHER and total >= avant * (1 - BAISSE_MAX)


def main(args):
    dossier = args[args.index('--reponses') + 1] if '--reponses' in args else None
    sortie = args[args.index('--sortie') + 1] if '--sortie' in args else os.path.join(RACINE, 'data', 'boutiques-osm')
    nom_re = regles()
    vues, tuiles, total = set(), {}, 0
    for t in TYPES:
        lignes = lire(t, dossier)
        gardees = 0
        for b in lignes:
            s = boutique(b, t, nom_re)
            if not s or s[0] in vues:
                continue
            vues.add(s[0]); gardees += 1
            tuiles.setdefault(f'{math.floor(s[2])}_{math.floor(s[3])}', []).append(s)
        total += gardees
        print(f'{t} : {len(lignes)} avec un nom, {gardees} gardées')
        if not dossier and t not in LARGES and not lignes:
            raise SystemExit(f'Aucune boutique « {t} » : la source est incomplète, rien n\'est écrit')

    avant = 0
    try:
        avant = json.load(open(os.path.join(sortie, 'index.json'), encoding='utf-8')).get('boutiques', 0)
    except (OSError, ValueError):
        pass
    if not dossier and not assez(total, avant):
        raise SystemExit(f'{total} boutiques, contre {avant} la fois d\'avant : trop peu, rien n\'est écrit')

    tmp = sortie.rstrip('/\\') + '.tmp'
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    for k, lst in tuiles.items():
        lst.sort(key=lambda r: rang(r[0]))
        with open(os.path.join(tmp, k + '.json'), 'w', encoding='utf-8') as f:
            json.dump(lst, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(tmp, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'source': 'OpenStreetMap, lu par Postpass (Geofabrik)',
                   'licence': 'ODbL 1.0, © les contributeurs d\'OpenStreetMap',
                   'date': date.today().isoformat(), 'boutiques': total, 'tuiles': sorted(tuiles)},
                  f, ensure_ascii=False, separators=(',', ':'))
    shutil.rmtree(sortie, ignore_errors=True)
    os.replace(tmp, sortie)
    plus = max(tuiles.items(), key=lambda kv: len(kv[1])) if tuiles else ('', [])
    print(f'{len(tuiles)} tuiles, {total} boutiques ; la plus grosse : {plus[0]} ({len(plus[1])})')


if __name__ == '__main__':
    main(sys.argv[1:])
