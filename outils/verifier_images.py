"""Vérifie quelles images de cartes existent vraiment (lancé par GitHub chaque semaine).

Pour chaque carte de data/cards.json :
 - TCGdex : on teste les 6 langues de sa région ; résultat = un chiffre base 36 (un bit par langue).
 - Cartes occidentales sans aucune image TCGdex : on cherche la même carte sur pokemontcg.io (2e source).
   Une image n'est acceptée que si c'est bien la même carte : même espèce (numéro de Pokédex) ou même nom,
   dans une série dont presque toutes les cartes concordent. Le numéro seul ne suffit pas : deux kits de
   démarrage différents ont les mêmes numéros, et on montrait l'image d'une autre carte.
   Si son service ne répond pas, on lit la copie publique de ses fiches (GitHub) ; si elle non plus, on garde les
   images déjà relevées dans les séries connues pour être les mêmes. Les images sont vérifiées une à une.
 - Images connues pour être fausses à la source (liste FAUSSES) : écartées, comme si elles n'existaient pas.
 - Images coupées à la source (bas transparent, lu sur low.webp, il faut Pillow) : écartées aussi, listées dans « coupees ».
 - Cartes encore sans image : CardCorpus (3e source), relié par le produit Cardmarket et le numéro (« cc »).
 - Cartes vendues sur Cardmarket hors de notre base (data/cm_extra.json) : image CardCorpus du même produit Cardmarket,
   écrite dans data/cm_extra_images.json ({"cc": {"produit": "image"}}).
 - Cartes qui restent sans image : celle de la même carte imprimée dans un autre set, quand la règle mesurée plus
   bas dit que le dessin est le même (« alt »). L'appli l'affiche avec une mention sous l'image.
Sortie data/images.json : {"cards": date de data/cards.json, "mask": "…", "ptcg": {"index": "set/numéro"}, "cc": {"index": "image"},
                           "alt": {"index de la carte sans image": index de la carte qui prête la sienne}}

Usage :
  python3 outils/verifier_images.py [catalogue]             tout (environ 1 h)
  python3 outils/verifier_images.py --source2 [catalogue]   garde le relevé TCGdex du fichier, refait la 2e source
  python3 outils/verifier_images.py --source3 [catalogue]   garde TCGdex et pokemontcg.io, refait CardCorpus (3e source)
  python3 outils/verifier_images.py --editions catalogue    garde les deux relevés, refait seulement « alt » (sans réseau)
  python3 outils/verifier_images.py --coupees [catalogue]   garde le relevé TCGdex, en écarte les images coupées, refait les 3 autres sources
  python3 outils/verifier_images.py --bilan                 n'écrit rien : ce que les sources annoncent pour les cartes sans image
catalogue = catalogue-cardmarket.json.gz (release « catalogue ») ; sans lui, les liens « alt » du fichier sont gardés.
"""
import collections, gzip, json, os, random, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
import concurrent.futures as cf

UA = {'User-Agent': 'CallIt-images-check'}
BASE = {'en': ['en', 'fr', 'es', 'it', 'pt', 'de'], 'ja': ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn']}
D36 = '0123456789abcdefghijklmnopqrstuvwxyz'
FICHIER = 'data/images.json'
REPONSES = collections.Counter()  # réponses des serveurs autres que « oui » et « non », essai par essai
MUETTES = [0]                     # adresses restées sans réponse nette après trois essais


# ---------- Réseau ----------
def code(url):
    """Réponse du serveur à une demande d'en-tête : 200, 404… ou le nom de la panne."""
    try:
        return urllib.request.urlopen(urllib.request.Request(url, method='HEAD', headers=UA), timeout=20).status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception as e:
        return type(e).__name__


def reponse(url):
    """L'image existe-t-elle ? True, False pour un refus net (403, 404), None si le serveur ne répond pas nettement.
    Une panne ou un « trop de demandes » est réessayé."""
    for attente in (0, 2, 8):
        if attente:
            if MUETTES[0] > 2000:
                break  # serveur en panne : inutile d'insister, le relevé sera refusé plus bas
            time.sleep(attente)
        r = code(url)
        if r == 200:
            return True
        if r in (403, 404):
            return False
        REPONSES[r] += 1
    MUETTES[0] += 1
    return None


def exists(url):
    return bool(reponse(url))


def lire_json(url, essais=3, pause=5):
    """Une page JSON, ou None si elle n'existe pas ou ne répond pas."""
    for k in range(essais):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            REPONSES['api %s' % e.code] += 1
        except Exception as e:
            REPONSES['api ' + type(e).__name__] += 1
        time.sleep(pause * (k + 1))
    return None


# ---------- TCGdex ----------
def tcg(d, c, l):
    s = d['sets'][c['s']]
    return (d['imageBase'].replace('{lang}', l).replace('{serie}', urllib.parse.quote(s['serie']))
            .replace('{set}', urllib.parse.quote(s['id'])).replace('{num}', urllib.parse.quote(c['num'])).replace('high.webp', 'low.webp'))


def releve_tcgdex(d):
    cards = d['cards']
    jobs = [(i, b, l) for i, c in enumerate(cards) for b, l in enumerate(BASE[d['sets'][c['s']]['reg']])]
    mask = [0] * len(cards)
    with cf.ThreadPoolExecutor(64) as ex:
        for (i, b, l), ok in zip(jobs, ex.map(lambda j: exists(tcg(d, cards[j[0]], j[2])), jobs)):
            if ok:
                mask[i] |= 1 << b
    return mask


def lire_masque(texte, n):
    if len(texte) != 2 * n:
        sys.exit('ERREUR : le relevé de %s ne va pas avec data/cards.json. Lancer le contrôle complet.' % FICHIER)
    return [D36.index(texte[2 * i]) * 36 + D36.index(texte[2 * i + 1]) for i in range(n)]


# ---------- Panne à la source ----------
# Le 02/01/2027, assets.tcgdex.net répondait 404 à toutes les adresses : lu comme « pas d'image », ce relevé aurait retiré
# leur image à environ 30 000 cartes, et l'index du scan (outils/empreintes.mjs) aurait suivi. Une baisse brutale est une
# panne, pas un vrai retrait : le relevé s'arrête et le fichier précédent reste.
GARDE_MIN = .95     # part des images TCGdex du relevé précédent qu'il faut retrouver
PERTE_MAX = .01     # part des cartes qui peuvent perdre leur dernière image d'un relevé à l'autre
ESSAI = 200         # images déjà connues, redemandées avant de tout relever


def sonde_tcgdex(d, ancien):
    """Avant le relevé complet : des images déjà connues, prises au hasard, répondent-elles encore ? Sinon, on s'arrête."""
    if ancien.get('cards') != d['generated']:
        return  # base refaite : les rangs ne correspondent plus, garde_tcgdex compare les totaux à la fin
    mask = lire_masque(ancien['mask'], len(d['cards']))
    connues = [(i, l) for i, c in enumerate(d['cards']) for b, l in enumerate(BASE[d['sets'][c['s']]['reg']]) if mask[i] & (1 << b)]
    connues = random.sample(connues, min(ESSAI, len(connues)))
    with cf.ThreadPoolExecutor(16) as ex:
        ok = sum(ex.map(lambda j: exists(tcg(d, d['cards'][j[0]], j[1])), connues))
    print('images TCGdex déjà connues, redemandées : %d sur %d répondent' % (ok, len(connues)))
    if ok < .9 * len(connues):
        sys.exit('ERREUR : TCGdex semble en panne. Rien enregistré, les images du relevé précédent restent.')


def garde_tcgdex(mask, ancien):
    """Refuse un relevé TCGdex qui a perdu trop d'images d'un coup (panne arrivée pendant le relevé)."""
    avant = ancien.get('mask') or ''
    avant = sum(bin(m).count('1') for m in lire_masque(avant, len(avant) // 2))
    apres = sum(bin(m).count('1') for m in mask)
    if apres < GARDE_MIN * avant:
        sys.exit('ERREUR : %d images TCGdex, contre %d au relevé précédent. Panne probable : rien enregistré.' % (apres, avant))


def garde_cartes(out, ancien):
    """Refuse un relevé où trop de cartes perdent leur dernière image, quelle que soit la source en panne."""
    def sans(j):
        m = lire_masque(j['mask'], len(j['mask']) // 2)
        return {i for i, x in enumerate(m) if not x and not any(str(i) in (j.get(k) or {}) for k in ('ptcg', 'cc', 'alt', 'url'))}, len(m)
    if not ancien.get('mask'):
        return
    (a, _), (b, n) = sans(ancien), sans(out)
    perdues = len(b - a) if ancien.get('cards') == out['cards'] else len(b) - len(a)
    if perdues > PERTE_MAX * n:
        sys.exit('ERREUR : %d cartes perdraient leur image. Panne probable d’une source : rien enregistré.' % perdues)


# ---------- Images fausses à la source ----------
# L'adresse répond, mais l'image montre une autre carte que la sienne. Relevé par outils/mesure_editions.py : sur toute
# une suite de numéros, l'image ne ressemble pas à sa jumelle occidentale mais à celle d'une autre carte.
# On fait comme si ces images n'existaient pas : la carte montre alors celle de sa jumelle (« image d'un autre set »).
# La mesure continue de les regarder et dit quand la source est corrigée ; on retire alors la ligne.
FAUSSES = [
    # région, set, du n°, au n°, constaté le
    ('ja', 'M1S', 57, 92, '2026-11-26'),   # Mega Symphonia : à partir de la 057, les images sont rangées dans un autre ordre que les cartes
]


def fausse(d, c):
    """L'image TCGdex de cette carte est-elle connue pour être celle d'une autre carte ?"""
    s = d['sets'][c['s']]
    m = re.match(r'\d+', c['num'])
    return bool(m) and any(s['reg'] == r and s['id'] == sid and a <= int(m.group()) <= b for r, sid, a, b, _ in FAUSSES)


def ecarte_fausses(d, mask):
    """Retire du relevé les images fausses à la source. Rend leur nombre."""
    n = 0
    for i, c in enumerate(d['cards']):
        if mask[i] and fausse(d, c):
            mask[i] = 0
            n += 1
    return n


# ---------- Images coupées à la source ----------
# L'adresse répond, mais le fichier n'a que le haut de la carte : le bas est transparent (10/12/2026, Cizayox Aquapolis
# H21 en français : sur la carte 3D de la fiche et le Top 5 de l'accueil, la moitié basse devenait un reflet blanc).
# On lit la petite image (low.webp) de chaque image trouvée : si le bas est presque entièrement transparent, elle est
# écartée comme si elle n'existait pas ; la carte prend alors une autre langue, ou l'image de pokemontcg.io.
def coupee_octets(octets):
    """True si le bas de l'image est transparent (au moins 2 des lignes à 75 %, 90 % et 97 % de la hauteur, à plus de 80 %)."""
    try:
        from PIL import Image
        import io
        im = Image.open(io.BytesIO(octets))
        if 'A' not in im.getbands() and im.mode != 'P':
            return False
        a = im.convert('RGBA').getchannel('A')
        w, h = a.size
        lignes = 0
        for f in (.75, .9, .97):
            y = min(h - 1, int(h * f))
            if sum(1 for x in range(w) if a.getpixel((x, y)) < 10) > .8 * w:
                lignes += 1
        return lignes >= 2
    except Exception:
        return False  # illisible ici : on ne l'écarte pas


def coupee(url):
    for attente in (0, 2, 8):
        if attente:
            time.sleep(attente)
        try:
            return coupee_octets(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read())
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                return False
        except Exception:
            pass
    return False


def ecarte_coupees(d, mask):
    """Retire du relevé les images TCGdex coupées. Rend la liste « langue/set/numéro » des images écartées."""
    try:
        import PIL  # noqa: F401
    except ImportError:
        print('Pillow absent : images coupées pas contrôlées')
        return []
    cards = d['cards']
    jobs = [(i, b, l) for i, c in enumerate(cards) for b, l in enumerate(BASE[d['sets'][c['s']]['reg']]) if mask[i] & (1 << b)]
    out = []
    with cf.ThreadPoolExecutor(64) as ex:
        for (i, b, l), cp in zip(jobs, ex.map(lambda j: coupee(tcg(d, cards[j[0]], j[2])), jobs)):
            if cp:
                mask[i] &= ~(1 << b)
                out.append('%s/%s/%s' % (l, d['sets'][cards[i]['s']]['id'], cards[i]['num']))
    print('images TCGdex lues : %d ; coupées (bas transparent), écartées : %d %s' % (len(jobs), len(out), out[:50]))
    return sorted(out)


# ---------- 2e source : pokemontcg.io ----------
API = 'https://api.pokemontcg.io/v2/'
# Copie publique des mêmes fiches, tenue par pokemontcg.io pour la compatibilité (son service doit fermer le
# 1er mars 2027). Lue quand le service ne répond pas ; les images restent vérifiées une à une.
COPIE = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/'
_dernier = [0.0]
SANS_SERVICE = [0]   # demandes restées sans réponse du service ; à 3, on ne lit plus que la copie
COPIE_LUE = [0]      # fichiers lus dans la copie
# Séries de pokemontcg.io qui sont les mêmes que les nôtres sous un autre identifiant (vérifié carte par carte quand
# pokemontcg.io répond). Une série de même identifiant est aussi « de confiance ». Quand pokemontcg.io est en panne,
# seules les images déjà relevées dans ces séries sont gardées.
PISTES = {'exu': ['ex10'], 'cel25cc': ['cel25c'], 'hgssp': ['hsp'], 'bog': ['bp'], 'sm7.5': ['sm75'], 'swsh4.5sv': ['swsh45sv'],
          'swsh12.5gg': ['swsh12pt5gg'], '2011bw': ['mcd11'], '2012bw': ['mcd12'], '2014xy': ['mcd14'], '2015xy': ['mcd15'],
          '2016xy': ['mcd16'], '2017sm': ['mcd17'], '2018sm': ['mcd18'], '2019sm': ['mcd19'], '2021swsh': ['mcd21'],
          '2022swsh': ['mcd22'], '2023sv': ['mcd23'], '2024sv': ['mcd24'], '30th-c': ['30thc', 'cc30'],
          'tk-ex-latia': ['tk1a'], 'tk-ex-latio': ['tk1b'], 'tk-ex-p': ['tk2a'], 'tk-ex-m': ['tk2b']}


def de_confiance(s, sid):
    return sid == s['id'] or sid in PISTES.get(s['id'], [])


def norm(t):
    t = unicodedata.normalize('NFKD', (t or '').replace('&', 'and')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', t)


def api(chemin):
    """pokemontcg.io sans clé : 30 demandes par minute. On en fait une toutes les 2,2 secondes.
    Après 3 demandes sans réponse, on ne le demande plus de tout le lancement : la copie prend le relais
    (un service qui ne répond que par moments coûtait plusieurs minutes par série)."""
    if SANS_SERVICE[0] >= 3:
        return None
    attente = _dernier[0] + 2.2 - time.time()
    if attente > 0:
        time.sleep(attente)
    j = lire_json(API + chemin, essais=2, pause=10)
    _dernier[0] = time.time()
    if not j:
        SANS_SERVICE[0] += 1
    return j


def copie(chemin):
    """Un fichier de la copie publique, ou None s'il n'existe pas ou ne répond pas."""
    j = lire_json(COPIE + chemin, essais=2, pause=5)
    if j is not None:
        COPIE_LUE[0] += 1
    return j


def series_ptcg():
    j = api('sets?pageSize=250')
    if j and j.get('data'):
        return j['data']
    j = copie('sets/en.json')
    return j if isinstance(j, list) and j else None


def fiche(p):
    """Une carte de pokemontcg.io telle qu'on la compare : numéro, nom, espèces, illustrateur, chemin de l'image."""
    m = re.match(r'https://images\.pokemontcg\.io/([A-Za-z0-9.]+/[A-Za-z0-9_?!%.-]+?)\.png$', (p.get('images') or {}).get('small') or '')
    if m and not m.group(1).endswith('_hires'):
        return {'num': str(p.get('number') or ''), 'name': p.get('name') or '', 'dex': p.get('nationalPokedexNumbers') or [],
                'art': p.get('artist') or '', 'path': m.group(1)}
    return None


def cartes_service(sid):
    """Les cartes d'une série, demandées au service (250 par page). None s'il ne répond pas."""
    out, page = [], 1
    while True:
        j = api('cards?q=set.id:%s&select=id,name,number,artist,nationalPokedexNumbers,images&pageSize=250&page=%d' % (urllib.parse.quote(sid), page))
        if not j or 'data' not in j:
            return None
        if not j['data']:
            return out
        out += [p for p in j['data']]
        if len(j['data']) < 250:
            return out
        page += 1


_cartes = {}


def cartes_ptcg(sid):
    """Les cartes d'une série de pokemontcg.io (le service, sinon sa copie). None si les deux sont en panne : on ne
    retient rien, pour ne pas croire la série vide."""
    if sid in _cartes:
        return _cartes[sid]
    brutes = cartes_service(sid)
    if brutes is None:
        brutes = copie('cards/en/%s.json' % urllib.parse.quote(sid))
        if not isinstance(brutes, list):
            return None
    out = [f for f in map(fiche, brutes) if f]
    _cartes[sid] = out
    return out


def variantes(n):
    """Les écritures possibles d'un numéro : 003 → 3, H03 → H3."""
    a = re.sub(r'^0+(?=\d)', '', n)
    b = re.sub(r'^([A-Za-z]+)0+(?=\d)', r'\1', a)
    out = []
    for x in (n, a, b):
        if x not in out:
            out.append(x)
    return out


def sans_basic(t):
    """« basicgrassenergy » → « grassenergy » : depuis Écarlate et Violet, le mot « Basic » est imprimé sur les Énergies
    de base, et pokemontcg.io l'écrit dans le nom ; notre base, non."""
    return t[5:] if t.startswith('basic') and t.endswith('energy') else t


def meme(c, p):
    """La carte p de pokemontcg.io est-elle notre carte c ? L'espèce pour un Pokémon, sinon le nom anglais."""
    if c.get('dex') and p['dex']:
        return c['dex'] in p['dex']
    en = c['n'].get('en')
    return bool(en) and sans_basic(norm(en)) == sans_basic(norm(p['name']))


def au_numero(c, par_num):
    for v in variantes(c['num']):
        if v in par_num:
            return par_num[v]
    return None


def jours(a, b):
    try:
        ta, tb = (time.mktime(time.strptime(x.replace('/', '-')[:10], '%Y-%m-%d')) for x in (a, b))
        return abs(ta - tb) / 86400
    except Exception:
        return 1e9


def candidates(s, series):
    """Séries de pokemontcg.io à essayer pour notre série : pistes, même nom, sortie à 45 jours près."""
    out, sures = [], set()
    connues = {p['id'] for p in series}
    for sid in [s['id']] + PISTES.get(s['id'], []):
        if sid in connues and sid not in out:
            out.append(sid); sures.add(sid)
    n = norm(s['name'].get('en'))
    for p in series:
        if n and norm(p.get('name')) == n and p['id'] not in out:
            out.append(p['id']); sures.add(p['id'])
    for p in series:
        if p['id'] not in out and jours(s.get('date') or '', p.get('releaseDate') or '') <= 45:
            out.append(p['id'])
    return out, sures


def apparier(notres, pc, sure, ills):
    """Nos cartes (index → carte) retrouvées dans une série de pokemontcg.io, ou {} si la série n'est pas la même.

    1. Au même numéro : il faut au moins 3 cartes comparables (ou toute une série sûre) et 80 % de cartes identiques.
    2. Série sûre (même nom) mais numérotée autrement : chaque carte par son espèce ou son nom, départagée par
       l'illustrateur, si une seule convient ; il faut retrouver 80 % de la série.
    """
    par_num = {}
    for p in pc:
        par_num.setdefault(p['num'], p)
        par_num.setdefault(p['path'].split('/', 1)[1], p)
    comparables = [(i, c, au_numero(c, par_num)) for i, c in notres.items()]
    comparables = [x for x in comparables if x[2]]
    bonnes = {i: p for i, c, p in comparables if meme(c, p)}
    if len(comparables) >= (min(3, len(notres)) if sure else 3) and len(bonnes) >= 0.8 * len(comparables):
        return bonnes, 'numéro : %d sur %d' % (len(bonnes), len(comparables))
    refus = 'numéro : %d sur %d' % (len(bonnes), len(comparables))
    if not sure:
        return {}, refus
    trouvees = {}
    for i, c in notres.items():
        m = [p for p in pc if meme(c, p)]
        ill = norm(ills[c['i']]) if c.get('i') is not None else ''
        if len(m) > 1 and ill:
            m = [p for p in m if norm(p['art']) == ill]
        if len(m) == 1:
            trouvees[i] = m[0]
    if len(trouvees) >= 0.8 * len(notres) and len(set(p['path'] for p in trouvees.values())) == len(trouvees):
        return trouvees, 'identité : %d sur %d' % (len(trouvees), len(notres))
    return {}, refus + ', identité : %d sur %d' % (len(trouvees), len(notres))


def seconde_source(d, mask, ancien):
    cards, sets = d['cards'], d['sets']
    vieux = ancien.get('ptcg') or {}

    def gardee(i, pannes=None):
        """L'image du relevé précédent, si elle vient d'une série de confiance (et, si on le précise, d'une série en panne)."""
        v = vieux.get(str(i))
        sid = v.split('/')[0] if v else None
        return v if v and i < len(mask) and not mask[i] and de_confiance(sets[cards[i]['s']], sid) and (pannes is None or sid in pannes) else None

    series = series_ptcg()
    if not series:
        garde = {str(i): gardee(i) for i in range(len(cards)) if gardee(i)}
        print('pokemontcg.io et sa copie ne répondent pas : %d images gardées du relevé précédent, %d écartées (série pas sûre ou image TCGdex arrivée)' % (len(garde), len(vieux) - len(garde)))
        return garde
    par_serie = collections.defaultdict(dict)
    for i, c in enumerate(cards):
        par_serie[c['s']][i] = c
    ptcg = {}
    for si, notres in par_serie.items():
        s = sets[si]
        sans = [i for i in notres if not mask[i]]
        if s['reg'] != 'en' or not sans:
            continue
        cands, sures = candidates(s, series)
        notes, reste, pannes = [], set(sans), set()
        for sid in cands:
            if not reste:
                break
            pc = cartes_ptcg(sid)
            if pc is None:
                pannes.add(sid); notes.append('%s en panne' % sid)
                continue
            if not pc:
                continue
            paires, note = apparier(notres, pc, sid in sures, d['ills'])
            notes.append('%s %s (%s)' % (sid, 'retenue' if paires else 'écartée', note))
            for i in sorted(reste & set(paires)):
                r = reponse('https://images.pokemontcg.io/' + paires[i]['path'] + '.png')
                # Le serveur d'images ne répond pas nettement : l'image du relevé précédent reste, si c'était la même.
                if r or (r is None and vieux.get(str(i)) == paires[i]['path']):
                    ptcg[str(i)] = paires[i]['path']
                    reste.discard(i)
        for i in sorted(reste):
            if gardee(i, pannes):
                ptcg[str(i)] = gardee(i, pannes)
                reste.discard(i)
        print('%-12s %3d sans image TCGdex, %3d trouvées | %s' % (s['id'], len(sans), len(sans) - len(reste), ' ; '.join(notes) or 'aucune série candidate'))
    return ptcg


# ---------- 3e source : CardCorpus ----------
# Base ouverte (github.com/cardcorpus/pokemon-card-dataset, données sous licence CC BY 4.0 : citer « CardCorpus »).
# Ses images sont servies pour les applis sur img.cardcorpus.com ; comme pour TCGdex, les dessins restent à Pokémon.
# Elle a surtout ce qui manque ailleurs : cartes japonaises, chinoises, thaïes, indonésiennes, sets très récents.
# Une carte n'est reliée que par son produit Cardmarket (le même numéro chez nous et chez eux) ET le même numéro de
# carte ; les images portant le filigrane d'un autre site sont écartées.
CC_API = 'https://pokemon.cardcorpus.com/v1/'
HORS_BASE = collections.defaultdict(set)  # produit Cardmarket → {(image, nom anglais, image d'une autre carte ?, catalogue)}, rempli par troisieme_source
FICHIER_HORS_BASE = 'data/cm_extra_images.json'


def num_cc(n):
    """« 001 » → « 1 », « R » → « r », « 001/ADV-P » → « 1 »."""
    n = str(n or '').split('/')[0].strip().lower()
    return re.sub(r'^0+(?=\d)', '', n)


def anglaise_si_plusieurs(v, langue):
    """CardCorpus range la même carte dans chaque langue, avec le même produit Cardmarket : une image par langue. S'il y en
    a plusieurs, on ne garde que celles de son catalogue anglais (30/12/2026 : Psykokwak McDonald's 2018, écarté car
    l'image anglaise, l'allemande, l'italienne et l'espagnole étaient prises pour quatre cartes différentes)."""
    if len({x[0] for x in v}) < 2:
        return v
    return {x for x in v if langue(x) == 'english'} or v


def troisieme_source(d, a_image, ancien):
    """{rang d'une carte sans image : identifiant de l'image CardCorpus}."""
    cards = d['cards']
    vieux = ancien.get('cc') or {}
    m = lire_json(CC_API + 'marketplaces.json', essais=3, pause=10)
    if not m or not m.get('sets'):
        garde = {i: v for i, v in vieux.items() if int(i) < len(cards) and not a_image[int(i)]}
        print('CardCorpus ne répond pas : %d images gardées du relevé précédent' % len(garde))
        return garde

    def serie(sid):
        q = urllib.parse.quote(sid)
        return sid, lire_json(CC_API + 'marketplaces/%s.json' % q, essais=2, pause=5), lire_json(CC_API + 'sets/%s.json' % q, essais=2, pause=5)
    par_cm, pannes = collections.defaultdict(set), 0
    with cf.ThreadPoolExecutor(8) as ex:
        for sid, mk, st in ex.map(serie, m['sets']):
            if not mk or not st:
                pannes += 1
                continue
            images, autre = {}, {}
            for c in st.get('cards') or []:
                f = (c.get('picture') or {}).get('front') or {}
                if f.get('image') and not f.get('watermark'):
                    images[c['id']] = (num_cc((c.get('number') or {}).get('short') or c['id']), f['image'])
                    o = f.get('of') or {}
                    autre[c['id']] = (c.get('englishName') or '', bool(o) and (o.get('set') != sid or o.get('card') != c['id']))
            for cid, v in (mk.get('cards') or {}).items():
                if cid in images:
                    for prod in v.get('cardmarket') or []:
                        par_cm[prod].add(images[cid] + (sid.split('/')[0],))
                        HORS_BASE[prod].add((images[cid][1],) + autre[cid] + (sid.split('/')[0],))
    out, refus = {}, 0
    for i, c in enumerate(cards):
        if a_image[i] or not c.get('cm') or c['cm'] not in par_cm:
            continue
        # Réédition (30th-c) : CardCorpus la range au numéro d'origine imprimé dessus (Lugia 149/147), nous à son rang (029).
        # Sans ça, elle montrait l'image chinoise de sa jumelle (30/12/2026 : « pourquoi il me propose en chinois ? »)
        orig = REEDITIONS.get(d['sets'][c['s']]['id'], {}).get(c['num']) if d['sets'][c['s']]['reg'] == 'en' else None
        ok = {(img, l) for n, img, l in par_cm[c['cm']] if n == num_cc(c['num']) or (orig and n == num_cc(orig[1]))}
        if d['sets'][c['s']]['reg'] == 'en':
            # L'image déjà affichée reste si elle est toujours l'une des versions de la carte (McDonald's 2024 en français)
            ok = {x for x in ok if x[0] == vieux.get(str(i))} or anglaise_si_plusieurs(ok, lambda x: x[1])
        ok = {img for img, _ in ok}
        if len(ok) == 1:
            out[str(i)] = ok.pop()
        else:
            refus += 1
    # Série en panne pendant le lancement : l'image déjà relevée reste
    if pannes:
        for i, v in vieux.items():
            if i not in out and int(i) < len(cards) and not a_image[int(i)]:
                out[i] = v
    print('CardCorpus : %d séries lues (%d en panne), %d cartes reçoivent une image, %d écartées (numéro différent ou plusieurs images)'
          % (len(m['sets']) - pannes, pannes, len(out), refus))
    out.update(par_series(d, [a or str(i) in out for i, a in enumerate(a_image)]))
    out.update(par_noms_forces(d, [a or str(i) in out for i, a in enumerate(a_image)]))
    return out


def nom_simple(t):
    t = unicodedata.normalize('NFKD', t or '').encode('ascii', 'ignore').decode().lower().replace('&', 'and')
    return re.sub(r'[^a-z0-9]', '', t)


def images_hors_base(chemin='data/cm_extra.json'):
    """Cartes vendues sur Cardmarket mais absentes de notre base (data/cm_extra.json, sans numéro ni image) :
    {produit Cardmarket : image CardCorpus}. Une image n'est retenue que si CardCorpus relie ce produit à une seule
    image, de cette carte elle-même (pas celle d'une autre carte), et que son nom anglais est celui de Cardmarket
    (« Imposter Professor Oak » = « Impostor… » est écarté : deux cartes d'un deck chinois étaient inversées)."""
    if not HORS_BASE:
        return None
    try:
        items = json.load(open(chemin, encoding='utf-8'))['items']
    except Exception:
        return None
    out, refus = {}, collections.Counter()
    for it in items:
        cm, nom = it[0], it[1]
        v = HORS_BASE.get(cm)
        if not v:
            continue
        v = anglaise_si_plusieurs(v, lambda x: x[3])
        if len({x[0] for x in v}) != 1:
            refus['plusieurs images'] += 1
            continue
        img, en, autre, _ = next(iter(v))
        a, b = nom_simple(nom), nom_simple(en)
        if autre:
            refus['image d’une autre carte'] += 1
        elif not b or not (b in a or a in b):
            refus['nom différent'] += 1
        else:
            out[str(cm)] = img
    print('cartes hors base (cm_extra) : %d sur %d reçoivent une image CardCorpus ; écartées : %s' % (len(out), len(items), dict(refus)))
    return out


# Cartes sans produit Cardmarket (vieilles séries japonaises, cartes chinoises, thaïes, indonésiennes) : on relie d'abord
# nos sets aux siens (même code de set, ou même date de sortie, dans le catalogue de la langue de la carte), puis les
# cartes par leur numéro. Un set n'est retenu que si au moins 3 de ses cartes sont comparables (par l'espèce, ou par le
# nom dans la langue de la carte quand nous n'avons pas l'espèce, comme pour les cartes chinoises) et que 80 % concordent ;
# chaque carte doit ensuite avoir la même espèce ou le même nom dans sa langue (ou, sans espèce, le même nom anglais).
# Les tout premiers sets japonais (1996-2001) ne portent pas de numéro : CardCorpus les range par numéro de Pokédex,
# nous dans un autre ordre. Pour eux, si les numéros ne concordent pas, une carte est reliée par son nom japonais
# quand ce nom n'apparaît qu'une fois dans le set, chez nous comme chez CardCorpus, et que 80 % de nos espèces s'y trouvent.
CATALOGUES_CC = {'ja': 'japanese', 'zh-tw': 'zh-hant', 'zh-cn': 'zh-hans', 'th': 'thai', 'id': 'indonesian', 'ko': 'korean',
                 'en': 'english', 'fr': 'french'}


def date_cc(x):
    r = x.get('released')
    return str((r.get('date') if isinstance(r, dict) else r) or '')[:10]


def nom_cc(t):
    """Nom comparé dans sa langue (japonais, chinois…) : mêmes caractères, sans espaces ni ponctuation."""
    return re.sub(r'[\W_]', '', unicodedata.normalize('NFKC', t or '').lower())


# Sets que CardCorpus range sous un autre code et une autre date que nous (vérifié le 12/12/2026 dans son dépôt
# GitHub : même liste, mêmes noms). Ils passent par par_noms_forces (numéro + nom, ou nom unique).
SETS_CC_FORCES = {'mfb': 'english/my-first-battle', 'tk-hs-g': 'english/hs-trainer-kit-gyarados',
                  'tk-hs-r': 'english/hs-trainer-kit-raichu', 'mep': 'english/me-black-star-promos',
                  'CoroCoro-P': 'japanese/corocoro-comics', 'VS1': 'japanese/pokemon-vs',
                  'PMCG1': 'japanese/expansion-pack-base-set', 'PMCG3': 'japanese/mystery-of-the-fossils',
                  'PMCG5': 'japanese/leader-s-stadium-gym-heroes', 'PMCG6': 'japanese/challenge-from-the-darkness-gym-challenge',
                  'neo1': 'japanese/gold-silver-to-a-new-world-neo-genesis', 'neo2': 'japanese/crossing-the-ruins-neo-discovery',
                  'neo3': 'japanese/awakening-legends-neo-revelation', 'neo4': 'japanese/darkness-and-to-light-neo-destiny',
                  'XY-P': 'japanese/xy-promos', 'BW-P': 'japanese/black-white-promos', 'SM-P': 'japanese/sun-moon-promos',
                  'MP': 'japanese/miscellaneous-promos'}
# Nos noms japonais des dresseurs Neo et VS sont des retraductions automatiques de l'anglais (« 粉末を癒します »
# pour Heal Powder) : leur nom anglais officiel, relevé à la main le 12/12/2026 (même numéro dans le set anglais).
NOMS_EN_NEO = {
    'エネルギー電荷': 'Energy Charge', 'ゴールドベリー': 'Gold Berry', 'ベリー': 'Berry', 'スプラウトタワー': 'Sprout Tower',
    'エルム教授': 'Professor Elm', '闇のエネルギー': 'Darkness Energy', 'エネルギーをリサイクルします': 'Recycle Energy',
    'スーパースクープアップ': 'Super Scoop Up', '金属エネルギー': 'Metal Energy', 'カードフリップゲーム': 'Card-Flip Game',
    '新しいpokedex': 'New Pokédex', 'ポクギア': 'PokéGear', '二重突風': 'Double Gust', 'Moomooミルク': 'Moo-Moo Milk',
    'メアリー': 'Mary', 'フォーカスバンド': 'Focus Band', 'ビルのテレポーター': "Bill's Teleporter", 'スーパーロッド': 'Super Rod',
    'ミラクルベリー': 'Miracle Berry', 'アーケードゲーム': 'Arcade Game', 'ハイパーデボルブスプレー': 'Hyper Devolution Spray',
    '化石卵': 'Fossil Egg', '古い棒': 'Old Rod', 'ヒーリングフィールド': 'Healing Field',
    'ポケモンブリーダーフィールド': 'Pokémon Breeder Fields', 'バルーンベリー': 'Balloon Berry', 'ロケットの隠れ家': "Rocket's Hideout",
    'ビルからのメール': 'Mail from Bill', '思考ウェーブマシン': 'Thought Wave Machine', 'エネルギースタジアム': 'Energy Stadium',
    '拡大鏡': 'Magnifier', '粉末を癒します': 'Heal Powder', '反撃の爪': 'Counterattack Claws', 'ラジオタワー': 'Radio Tower',
    'ポケモンパーソナリティテスト': 'Pokémon Personality Test', '奇跡のエネルギー': 'Miracle Energy', 'exp。共有': 'EXP.ALL',
    'ラッキースタジアム': 'Lucky Stadium', '詐欺師オーク教授の発明': "Impostor Professor Oak's Invention",
    'エネルギー増幅器': 'Energy Amplifier', '壊れた地上ジム': 'Broken Ground Gym', 'チームロケットの邪悪な行為': "Team Rocket's Evil Deeds"}


def par_noms_forces(d, a_image):
    """Sets de SETS_CC_FORCES : même numéro ET même nom ; sinon, si aucun numéro de CardCorpus ne ressemble au nôtre,
    un nom qui ne donne qu'une seule image dans le set (même espèce quand elle est connue). Zarbi : par sa lettre."""
    cards, sets = d['cards'], d['sets']
    nz = lambda t: re.sub(r'^basic', '', unicodedata.normalize('NFKC', t or '').lower().replace(' ', '').replace('é', 'e').replace('\u2019', "'"))
    out = {}
    for sid_nous, sid_cc in SETS_CC_FORCES.items():
        sans = [i for i, c in enumerate(cards) if not a_image[i] and sets[c['s']]['id'] == sid_nous]
        if not sans:
            continue
        j = lire_json(CC_API + 'sets/%s.json' % urllib.parse.quote(sid_cc), essais=2, pause=5)
        tout = (j or {}).get('cards') or []
        img = lambda y: ((y.get('picture') or {}).get('front') or {}).get('image') if not ((y.get('picture') or {}).get('front') or {}).get('watermark') else None
        for i in sans:
            c = cards[i]
            noms = {nz(v) for v in c['n'].values()} | {nz(NOMS_EN_NEO[v]) for v in c['n'].values() if v in NOMS_EN_NEO}
            if c.get('dex') == 201:
                lettres = [ch for ch in (c['n'].get('ja') or c['n'].get('en') or '') if ch.isascii() and ch.isalpha()]
                if not lettres:
                    continue
                noms = {nz('Unown [%s]' % lettres[-1].upper())}
            nom_ok = lambda y: nz(y.get('name')) in noms or nz(y.get('englishName')) in noms
            num_ok = lambda y: nz(c['num']) in (nz(y['id']), nz((y.get('number') or {}).get('short')))
            cand = [y for y in tout if num_ok(y) and nom_ok(y)]
            if not cand and not any(num_ok(y) for y in tout):
                cand = [y for y in tout if nom_ok(y)]
            if c.get('dex') and c['dex'] != 201:
                cand = [y for y in cand if not y.get('species') or c['dex'] in {x.get('id') for x in y['species']}]
            images = {img(y) for y in cand}
            if len(images) == 1 and None not in images:
                out[str(i)] = images.pop()
    print('CardCorpus par le nom (sets forcés) : %d cartes' % len(out))
    return out


def par_series(d, a_image):
    cards, sets = d['cards'], d['sets']
    restes = collections.defaultdict(list)
    for i, c in enumerate(cards):
        if not a_image[i]:
            restes[c['s']].append(i)
    if not restes:
        return {}
    listes = {}
    for cat in sorted(set(CATALOGUES_CC.values())):
        j = lire_json(CC_API + 'sets/%s.json' % cat, essais=2, pause=5)
        listes[cat] = (j.get('sets') if isinstance(j, dict) else j) or []
    _sets = {}

    def lire(sid):
        if sid not in _sets:
            j = lire_json(CC_API + 'sets/%s.json' % urllib.parse.quote(sid), essais=2, pause=5)
            par = {}
            for c in (j or {}).get('cards') or []:
                f = (c.get('picture') or {}).get('front') or {}
                par.setdefault(num_cc((c.get('number') or {}).get('short') or c['id']), []).append({
                    'dex': {x.get('id') for x in c.get('species') or []}, 'en': norm(c.get('englishName') or ''),
                    'nom': nom_cc(c.get('name')), 'img': f.get('image') if not f.get('watermark') else None})
            _sets[sid] = par
        return _sets[sid]

    def meme(c, l, p):
        """Même carte ? True / False, ou None si rien ne permet de comparer."""
        if c.get('dex') and p['dex']:
            return c['dex'] in p['dex']
        nom = nom_cc(c['n'].get(l))
        if nom and p['nom']:
            return nom == p['nom']
        return None

    def bon_set(tous, juge):
        # Par l'espèce d'abord ; par le nom seulement quand trop peu de cartes ont une espèce des deux côtés
        res = [juge(i) for i in tous]
        for comp in ([r for r, par_espece in res if par_espece], [r for r, _ in res if r is not None]):
            if len(comp) >= min(3, len(tous)):
                return sum(comp) >= 0.8 * len(comp)
        return False

    out, notes = {}, []
    for si, sans in sorted(restes.items()):
        s = sets[si]
        langues = [l for l in CATALOGUES_CC if any(l in cards[i]['n'] for i in sans)] or ['ja']
        tous = [i for i, c in enumerate(cards) if c['s'] == si]
        for l in langues:
            cands = [x['id'] for x in listes.get(CATALOGUES_CC[l], [])
                     if norm(x.get('code') or x.get('printedCode') or '') == norm(s['id']) or (s.get('date') and date_cc(x) == s['date'])]
            if s['id'] in ('mfb', 'tk-hs-g', 'tk-hs-r', 'mep', 'CoroCoro-P', 'VS1') and SETS_CC_FORCES[s['id']].startswith(CATALOGUES_CC[l] + '/'):
                cands = [SETS_CC_FORCES[s['id']]] + [x for x in cands if x != SETS_CC_FORCES[s['id']]]
            retenu, n = None, 0
            for sid in cands:
                par = lire(sid)

                def juge(i):
                    p = par.get(num_cc(cards[i]['num']), [])
                    if len(p) != 1:
                        return None, False
                    return meme(cards[i], l, p[0]), bool(cards[i].get('dex') and p[0]['dex'])
                if bon_set(tous, juge):
                    retenu = sid
                    break
            if retenu:
                par = lire(retenu)
                for i in sans:
                    c, p = cards[i], par.get(num_cc(cards[i]['num']), [])
                    if str(i) in out or len(p) != 1 or not p[0]['img']:
                        continue
                    p = p[0]
                    ok = meme(c, l, p)
                    if not ok and not (c.get('dex') and p['dex']):
                        # sans espèce des deux côtés (dresseurs, énergies) : même nom anglais s'il est connu des deux côtés
                        ok = not c.get('dex') and not p['dex'] and (not c['n'].get('en') or not p['en'] or norm(c['n']['en']) == p['en'])
                    if ok:
                        out[str(i)] = p['img']
                        n += 1
            elif l == 'ja' and s.get('date', '9') < '2002':
                # Sets sans numéro imprimé : relier par le nom japonais, unique des deux côtés
                for sid in cands:
                    tout = [p for ps in lire(sid).values() for p in ps]
                    dexs = {x for p in tout for x in p['dex']}
                    nos = [i for i in tous if cards[i].get('dex')]
                    if len(nos) < 3 or sum(cards[i]['dex'] in dexs for i in nos) < 0.8 * len(nos):
                        continue
                    chez_eux = collections.Counter(p['nom'] for p in tout)
                    chez_nous = collections.Counter(nom_cc(cards[i]['n'].get('ja')) for i in tous)
                    for i in sans:
                        nom = nom_cc(cards[i]['n'].get('ja'))
                        if not nom or str(i) in out or chez_eux[nom] != 1 or chez_nous[nom] != 1:
                            continue
                        p = next(p for p in tout if p['nom'] == nom)
                        if p['img'] and (not cards[i].get('dex') or not p['dex'] or cards[i]['dex'] in p['dex']):
                            out[str(i)] = p['img']
                            n += 1
                    # Puis par l'espèce, quand elle n'apparaît qu'une fois dans le set, chez nous comme chez CardCorpus
                    # (nos noms japonais de ces sets sont parfois mal écrits)
                    eux_dex = collections.Counter(x for p in tout for x in p['dex'])
                    nous_dex = collections.Counter(cards[i].get('dex') for i in tous)
                    for i in sans:
                        x = cards[i].get('dex')
                        if not x or str(i) in out or eux_dex[x] != 1 or nous_dex[x] != 1:
                            continue
                        p = next(p for p in tout if x in p['dex'])
                        if p['img'] and len(p['dex']) == 1:
                            out[str(i)] = p['img']
                            n += 1
                    retenu = sid + ' (par nom)'
                    break
            if n:
                notes.append('%s ← %s %d' % (s['id'], retenu, n))
    print('CardCorpus par set et numéro : %d cartes | %s' % (len(out), ', '.join(notes[:60])))
    return out


# ---------- Image d'un autre set ----------
# Une carte sans image peut montrer celle de la même carte imprimée dans un autre set : même fiche Cardmarket (même nom,
# mêmes attaques) et même illustrateur. Cela ne suffit pas. Mesuré image contre image sur 38 000 paires de cartes qui
# ont toutes deux leur image (outils/mesure_editions.py, 26/11/2026) : une paire sur quinze n'a pas le même dessin
# (promos, versions dorées ou full art, rééditions redessinées comme Évolutions ou L'Appel des Légendes).
# La règle ne garde que les cas où la mesure trouve le même dessin plus de 999 fois sur 1 000 :
#  - ni promo d'un côté ni de l'autre ;
#  - la fiche n'a, pour cet illustrateur, qu'une carte par set (sinon on ne sait pas laquelle est laquelle) ;
#  - les deux sets sont jumeaux : assez de cartes les relient ainsi une à une (le « soutien ») ;
#  - même génération de cartes, ou deux générations où la mesure trouve les mêmes cartes ;
#  - même espèce ; version ordinaire avec version ordinaire, version spéciale avec version spéciale.
ORDINAIRES = {'Common', 'Uncommon', 'Rare', 'Holo Rare', 'Rare Holo', 'Double rare', 'Triple Rare', 'Holo Rare V', 'Holo Rare VMAX',
              'Holo Rare VSTAR', 'Rare Holo LV.X', 'Rare PRIME', 'LEGEND', 'ACE SPEC Rare', 'Radiant Rare', 'Classic Collection'}
SPECIALES = {'Illustration rare', 'Special illustration rare', 'Character Rare', 'Character Super Rare', 'Full Art Trainer', 'Ultra Rare',
             'Secret Rare', 'Hyper rare', 'Shiny rare', 'Shiny Ultra Rare', 'Shiny rare V', 'Shiny rare VMAX', 'Mega Hyper Rare',
             'Mega Attack Rare', 'Black White Rare', 'Prism Rare', 'RGB Rare', 'Futuristic Rare', 'Pikachu Rare', 'Amazing Rare'}
# Générations de cartes : les séries japonaises et occidentales d'une même époque
BLOCS = {'SV': 'sv', 'S': 'swsh', 'SM': 'sm', 'M': 'me', 'XY': 'xy', 'BW': 'bw', 'PCG': 'ex', 'ADV': 'ex', 'e': 'ecard', 'PMCG': 'base', 'gym': 'base',
         'DP': 'dp', 'L': 'hgss'}   # DP et LEGEND : promos japonaises CardCorpus (04/12/2026)
# Deux générations qui se prêtent leurs images : les sets Méga-Évolution reprennent des cartes Écarlate et Violet
# (mesuré : 103 mêmes dessins sur 103). Partout ailleurs la mesure est mauvaise (XY et Set de Base : 12 % d'autres dessins).
VOISINS = [{'sv', 'me'}]
SOUTIEN_REGIONS, SOUTIEN_MEME_REGION = 10, 20   # liens entre deux sets : japonais et occidental (0 erreur sur 455 de 10 à 19), même région
PETIT_SET = (8, 0.6)                            # ou 8 liens qui couvrent 60 % du plus petit des deux sets


def fiches(chemin):
    """Le catalogue Cardmarket : numéro de produit → numéro de fiche (« même nom, mêmes attaques »)."""
    with gzip.open(chemin, 'rt', encoding='utf-8') as f:
        return {p[0]: p[3] for p in json.load(f)['cartes'] if p[3]}


def regle_editions(d, fiche):
    """Prépare la règle. Rend donneur(i, a_image) : le rang de la carte qui prête son image à la carte i, ou None."""
    cards, sets = d['cards'], d['sets']
    n = len(cards)
    ills = [norm(x) for x in d['ills']]
    S = [c['s'] for c in cards]
    reg = [sets[s]['reg'] for s in S]
    bloc = [BLOCS.get(sets[s].get('serie'), sets[s].get('serie') or sets[s]['id']) for s in S]
    rar = [d['rars'][c['r']] if c.get('r') is not None else None for c in cards]
    set_promo = [bool(re.search('promo|プロモ', ' '.join(str(x) for x in s['name'].values()), re.I)) for s in sets]
    promo = [set_promo[S[i]] or rar[i] == 'Promo' for i in range(n)]
    classe = ['o' if r in ORDINAIRES else 's' if r in SPECIALES else '' for r in rar]   # '' : rareté inconnue
    cle = [(fiche.get(c.get('cm')), ills[c['i']] if c.get('i') is not None else '') for c in cards]
    groupes = collections.defaultdict(list)
    for i in range(n):
        if cle[i][0] and cle[i][1]:
            groupes[cle[i]].append(i)
    liables = collections.Counter(S[i] for g in groupes.values() for i in g)
    for k in [k for k, g in groupes.items() if len({S[i] for i in g}) < len(g)]:
        del groupes[k]
    soutien = collections.Counter((S[a], S[b]) for g in groupes.values() for a in g for b in g if a != b)
    # fiche qui existe en version ordinaire et en version spéciale : il faut connaître la rareté des deux cartes
    mixtes = {k for k, g in groupes.items() if {classe[i] for i in g} >= {'o', 's'}}

    def jumeaux(i, j):
        k = soutien[(S[i], S[j])]
        return k >= (SOUTIEN_REGIONS if reg[i] != reg[j] else SOUTIEN_MEME_REGION) or (
            k >= PETIT_SET[0] and k >= PETIT_SET[1] * min(liables[S[i]], liables[S[j]]))

    def memes_versions(i, j):
        if cle[i] in mixtes:
            return bool(classe[i]) and classe[i] == classe[j]
        return classe[i] == classe[j] or not classe[i] or not classe[j]

    def donneur(i, a_image):
        if promo[i] or cle[i] not in groupes:
            return None
        dex = cards[i].get('dex')
        ok = [j for j in groupes[cle[i]] if j != i and a_image(j) and not promo[j]
              and (bloc[i] == bloc[j] or {bloc[i], bloc[j]} in VOISINS)
              and (not dex or not cards[j].get('dex') or dex == cards[j]['dex'])
              and memes_versions(i, j) and jumeaux(i, j)]
        # le set le plus lié d'abord, puis la même rareté
        return min(ok, key=lambda j: (-soutien[(S[i], S[j])], rar[i] != rar[j], j)) if ok else None
    return donneur


def editions(d, a_image, fiche):
    """{rang d'une carte sans image : rang de la carte qui lui prête la sienne}. a_image : une liste de vrai/faux."""
    donneur = regle_editions(d, fiche)
    out = {}
    for i in range(len(d['cards'])):
        if not a_image[i]:
            j = donneur(i, a_image.__getitem__)
            if j is not None:
                out[str(i)] = j
    return out


def liens_editions(d, a_image, ancien, catalogue):
    """Les liens « alt » à écrire. Sans catalogue lisible, on garde ceux du relevé précédent qui tiennent encore."""
    n = len(d['cards'])
    fiche = None
    if catalogue and os.path.exists(catalogue):
        try:
            fiche = fiches(catalogue)
        except Exception as e:
            print('catalogue Cardmarket illisible (%s)' % type(e).__name__)
    relies = sum(1 for c in d['cards'] if fiche and c.get('cm') in fiche)
    if fiche and relies >= 0.5 * sum(1 for c in d['cards'] if c.get('cm')):
        alt = editions(d, a_image, fiche)
        par = collections.Counter(d['sets'][d['cards'][int(i)]['s']]['id'] + ' ← ' + d['sets'][d['cards'][j]['s']]['id'] for i, j in alt.items())
        print('image d’un autre set : %d cartes | %s' % (len(alt), ', '.join('%s %d' % x for x in par.most_common(12))))
        return alt
    vieux = (ancien.get('alt') or {}) if ancien.get('cards') == d['generated'] else {}
    alt = {i: j for i, j in vieux.items() if int(i) < n and 0 <= j < n and not a_image[int(i)] and a_image[j]}
    print('image d’un autre set : catalogue Cardmarket absent ou incomplet, %d liens gardés du relevé précédent, %d écartés' % (len(alt), len(vieux) - len(alt)))
    return alt


# ---------- Rééditions : une carte réimprimée avec le dessin d'une carte d'origine ----------
# Collection Classique du 30e anniversaire (30th-c, sortie le 16/09/2026) : TCGdex n'a aucune image (vérifié le
# 28/11/2026 : 0 sur 30 en anglais, français, allemand, italien, espagnol et portugais) et pokemontcg.io (set me55c)
# ne renvoie que vers les images de Scrydex, service payant que nous n'utilisons pas. Chaque carte reprend le dessin
# d'une carte d'origine, au numéro d'origine (numéros relevés dans la copie publique de pokemontcg.io) : on montre
# l'image de celle-ci, avec la mention « image d'un autre set ». Un lien n'est gardé que si, dans notre base, la carte
# d'origine a le même illustrateur et la même espèce (ou le même nom anglais) ; sinon le contrôle l'écrit.
REEDITIONS = {
    '30th-c': {'001': ('base1', '4'), '002': ('ex1', '5'), '003': ('ex11', '11'), '004': ('bw10', '11'), '005': ('gym1', '18'),
               '006': ('ex7', '19'), '007': ('neo1', '25'), '008': ('sm9', '33'), '009': ('xy9', '41'), '010': ('dp6', '43'),
               '011': ('pl1', '47'), '012': ('swsh4', '50'), '013': ('sm4', '57'), '014': ('base1', '58'), '015': ('gym2', '69'),
               '016': ('bw6', '85'), '017': ('sm1', '89'), '018': ('hgss4', '94'), '019': ('hgss4', '99'), '020': ('hgss4', '100'),
               '021': ('bw3', '101'), '022': ('dp4', '106'), '023': ('xy5', '106'), '024': ('neo4', '106'), '025': ('ex10', '108'),
               '026': ('swsh8', '114'), '027': ('swsh9', '123'), '028': ('swsh1', '138'), '029': ('ecard2', '149'), '030': ('sv02', '203')},
}

# Images prises à la main sur Bulbagarden Archives (décision du 12/12/2026 : pour les cartes qu'aucune source
# autorisée n'a, on peut prendre l'image ailleurs). Une image par carte, vérifiée : même nom, même numéro.
# L'appli les lit par callitcards.com/api/image (le site refuse l'affichage direct depuis un autre site).
IMAGES_MANUELLES = {
    # Zarbi « ? » : l'image existe chez pokemontcg.io, mais sous un nom que le rapprochement par numéro ne trouve pas (24/12/2026)
    ('en', 'exu', '%3F'): 'https://images.pokemontcg.io/ex10/question.png',
    ('xya', '54a'): 'https://archives.bulbagarden.net/media/upload/0/04/ZygardeEXFatesCollide54a.jpg',
    ('xya', '28a'): 'https://archives.bulbagarden.net/media/upload/2/2b/JolteonEXGenerations28a.jpg',
    ('xya', '24a'): 'https://archives.bulbagarden.net/media/upload/4/4f/MManectricEXPhantomForces24a.jpg',
    ('xya', '55a'): 'https://archives.bulbagarden.net/media/upload/7/72/MLucarioEXFuriousFists55a.jpg',
    ('xya', '92a'): 'https://archives.bulbagarden.net/media/upload/0/0c/TrainerMailRoaringSkies92a.jpg',
    ('BW-P', 'No. 259'): 'https://archives.bulbagarden.net/media/upload/f/f6/Pokemon_Card_Game_Trainer_BW-P.jpg',
    ('SM-P', 'No. 447'): 'https://archives.bulbagarden.net/media/upload/6/6e/ZeraoraFriendsSMPromo.jpg',
    # 12/12/2026 soir (fiches Bulbapedia lues : variante et langue de chaque image)
    ('xya', '107a'): 'https://archives.bulbagarden.net/media/upload/c/ce/ProfessorSycamoreBREAKpoint102a.jpg',  # fichier mal nommé, la carte porte 107a/122
    ('PMCG6', '074'): 'https://archives.bulbagarden.net/media/upload/8/8e/ImakuniDoduoChallengeDarkness.jpg',
    ('PMCG5', '069'): 'https://archives.bulbagarden.net/media/upload/0/0b/MistyTearsHanadaCityGym.jpg',  # dessin japonais (l'anglais est différent)
    ('neo2', '054'): 'https://archives.bulbagarden.net/media/upload/3/39/RuinWallNeoDiscovery74.jpg',  # version Kabuto (image japonaise)
    ('neo2', '057'): 'https://archives.bulbagarden.net/media/upload/e/e6/RuinWallCrossingtheRuins.jpg',  # version Ptéra
    ('en', 'miscp', '001'): 'https://archives.bulbagarden.net/media/upload/b/b3/AncientMewThePowerofOnepromo.jpg',  # Mew ancestral, version internationale
    ('ja', 'miscp', '001'): 'https://archives.bulbagarden.net/media/upload/d/dd/AncientMewNintedoError.jpg',  # version japonaise (« Nintedo »)
    # Cartes chinoises (12/12/2026 soir) : site officiel asiatique, fiche relue (même numéro, même nom, même produit).
    # SV-P no0 (樂園度假地) écartée : trois versions au même nom, on ne sait pas laquelle est la nôtre.
    ('S-P', '134'): 'https://asia.pokemon-card.com/tw/card-img/tw00005607.png',
    ('S-P', '200'): 'https://asia.pokemon-card.com/tw/card-img/tw00007210.png',
    ('S-P', 'n'): 'https://asia.pokemon-card.com/tw/card-img/tw00007823.png',
    ('S-P', '207'): 'https://asia.pokemon-card.com/tw/card-img/tw00007140.png',
    ('S-P', '197'): 'https://asia.pokemon-card.com/tw/card-img/tw00006940.png',
    ('S-P', '199'): 'https://asia.pokemon-card.com/tw/card-img/tw00007209.png',
    ('S-P', '198'): 'https://asia.pokemon-card.com/tw/card-img/tw00007208.png',
    ('S-P', '206'): 'https://asia.pokemon-card.com/tw/card-img/tw00007142.png',
    ('S-P', '205'): 'https://asia.pokemon-card.com/tw/card-img/tw00007137.png',
    ('S-P', '204'): 'https://asia.pokemon-card.com/tw/card-img/tw00007139.png',
    ('S-P', '202'): 'https://asia.pokemon-card.com/tw/card-img/tw00007037.png',
    ('S-P', '203'): 'https://asia.pokemon-card.com/tw/card-img/tw00007136.png',
    ('S-P', '222'): 'https://asia.pokemon-card.com/tw/card-img/tw00007219.png',
    ('SV-P', 'GRA'): 'https://asia.pokemon-card.com/tw/card-img/tw00007815.png',
    ('SV-P', 'FIR'): 'https://asia.pokemon-card.com/tw/card-img/tw00007816.png',
    ('SV-P', 'WAT'): 'https://asia.pokemon-card.com/tw/card-img/tw00007817.png',
    ('SV-P', 'LIG'): 'https://asia.pokemon-card.com/tw/card-img/tw00007818.png',
    ('SV-P', 'PSY'): 'https://asia.pokemon-card.com/tw/card-img/tw00007819.png',
    ('SV-P', 'FIG'): 'https://asia.pokemon-card.com/tw/card-img/tw00007820.png',
    ('SV-P', 'DAR'): 'https://asia.pokemon-card.com/tw/card-img/tw00007821.png',
    ('SV-P', 'MET'): 'https://asia.pokemon-card.com/tw/card-img/tw00007822.png',
    ('SV-P', 'no1'): 'https://asia.pokemon-card.com/tw/card-img/tw00009025.png',
    ('SV-P', 'no2'): 'https://asia.pokemon-card.com/tw/card-img/tw00009026.png',
    ('SV-P', 'no3'): 'https://asia.pokemon-card.com/tw/card-img/tw00009027.png',
    ('SC2a', '093'): 'https://asia.pokemon-card.com/tw/card-img/tw00001037.png',
    ('SCD', '097'): 'https://asia.pokemon-card.com/tw/card-img/tw00002206.png',
}


def images_manuelles(d, a_image):
    cards, sets = d['cards'], d['sets']
    out = {}
    for i, c in enumerate(cards):
        s = sets[c['s']]
        u = IMAGES_MANUELLES.get((s['reg'], s['id'], c['num'])) or IMAGES_MANUELLES.get((s['id'], c['num']))
        if u and not a_image[i]:
            out[str(i)] = u
    return out


# Cartes japonaises sans image, imprimées avec le même dessin en anglais (vérifié à la main le 12/12/2026, à la
# demande : Dracolosse est un des Pokémon préférés). Même règle : même espèce, même illustrateur quand notre base le
# connaît des deux côtés. L'appli écrit « EN » sur l'image (« image de la version anglaise »).
JUMELLES_JA = {
    'PMCG3': {'043': ('base3', '4')},   # Dracolosse, Fossile japonais → Fossil 4/62 (Kagemaru Himeno)
    'neo4': {'094': ('neo4', '14'),     # Dracolosse lumineux, Neo 4 japonais → Neo Destiny 14/105
             '095': ('neo4', '15')},    # Togetic lumineux (光から光, nom retraduit) → Neo Destiny 15
    # Dresseurs (12/12/2026) : nom japonais traduit à la main, carte anglaise au même nom, même dessin
    'PMCG1': {'073': ('base1', '95'), '083': ('base1', '85'), '071': ('base1', '94'), '090': ('base1', '71')},  # Switch, Pokémon Center, Potion, Computer Search
    'PMCG5': {'088': ('gym1', '118'), '090': ('gym2', '101')},  # Secret Mission, Brock's Protection
    'PMCG6': {'082': ('gym2', '112'), '092': ('gym2', '119'), '076': ('gym1', '121'), '088': ('gym2', '121')},  # Blaine's Quiz #3, Rocket's Minefield Gym, Blaine's Gamble, Sabrina's Psychic Control
    'neo1': {'092': ('neo1', '89')},    # Super Energy Retrieval
    # 12/12/2026 soir, vérifié sur les fiches Bulbapedia (numéro japonais donné sur la fiche de la carte anglaise)
    'neo2': {'012': ('neo2', '5'), '039': ('neo2', '39')},  # Malosse holo (Aya Kusube), Malosse (Shin-ichi Yoshida)
    'E3': {'089': ('ecard2', '148')},   # Hyporoi 089/087 → Aquapolis 148/147 (Mikio Menjo)
    'SM5p': {'049': ('sm5', '137'), '050': ('sm5', '138')},  # Énergies unité, réimpression miroir de la carte normale
}


def liens_reeditions(d, a_image):
    """{rang d'une réédition sans image : rang de la carte d'origine}, seulement si l'origine est bien la même carte."""
    cards, sets = d['cards'], d['sets']
    rang = {(sets[c['s']]['reg'], sets[c['s']]['id'], c['num']): i for i, c in enumerate(cards)}
    out, refus = {}, []
    for i, c in enumerate(cards):
        s = sets[c['s']]
        o = REEDITIONS.get(s['id'], {}).get(c['num']) if s['reg'] == 'en' else JUMELLES_JA.get(s['id'], {}).get(c['num']) if s['reg'] == 'ja' else None
        if not o or a_image[i]:
            continue
        j = rang.get(('en',) + o)
        oc = cards[j] if j is not None else None
        jumelle = s['reg'] == 'ja'  # illustrateur parfois absent côté japonais : alors l'espèce seule, relevée à la main
        meme_carte = oc is not None and ((c.get('i') is not None and oc.get('i') == c.get('i')) or (jumelle and c.get('i') is None)) and (
            (c.get('dex') and c['dex'] == oc.get('dex')) or norm(c['n'].get('en')) == norm(oc['n'].get('en')))
        if jumelle and oc is not None and not c.get('dex') and not oc.get('dex'):
            meme_carte = True  # dresseur japonais : relié à la main par son nom traduit (JUMELLES_JA)
        if meme_carte and a_image[j]:
            out[str(i)] = j
        else:
            refus.append('%s %s' % (s['id'], c['num']))
    print('rééditions : %d cartes montrent l’image de leur carte d’origine%s' % (len(out), ' ; refusées : ' + ', '.join(refus) if refus else ''))
    return out


# ---------- Vieux sets japonais : la même carte, même dessin, sortie en anglais (12/12/2026) ----------
# Les premiers sets japonais (1996-2002) ont été traduits tels quels en Occident : même liste, mêmes dessins.
# Une carte japonaise sans image prend celle de sa jumelle anglaise si, dans le set jumeau, une seule carte convient :
# même espèce, même « famille » de nom (Dark/Light/Shining, « Pokémon de » tel champion), même illustrateur quand notre
# base le connaît des deux côtés (sinon tous les candidats doivent avoir le même illustrateur). Zarbi exclu (une lettre
# = un dessin). Dresseurs et énergies : seulement ceux de NOMS_JA, traduits à la main. L'appli écrit « EN » ou « FR ».
SETS_JUMEAUX_JA = {'PMCG1': 'base1', 'PMCG2': 'base2', 'PMCG3': 'base3', 'PMCG4': 'base5', 'PMCG5': 'gym1', 'PMCG6': 'gym2',
                   'neo1': 'neo1', 'neo2': 'neo2', 'neo3': 'neo3', 'neo4': 'neo4', 'E3': 'ecard2', 'E4': 'ecard3'}
NOMS_JA = {'ポケモンいれかえ': 'Switch', 'げんきのかけら': 'Revive', 'ポケモンセンター': 'Pokémon Center', 'ポケモン図鑑': 'Pokédex',
           'ポケモン回収': 'Scoop Up', 'いいきずぐすり': 'Super Potion', 'きずぐすり': 'Potion', 'パソコン通信': 'Computer Search',
           '詐欺師オーク教授': 'Impostor Professor Oak', 'ダブル無色エネルギー': 'Double Colorless Energy',
           '基本炎エネルギー': 'Fire Energy', '基本水エネルギー': 'Water Energy', '基本草エネルギー': 'Grass Energy',
           '基本雷エネルギー': 'Lightning Energy', '基本超エネルギー': 'Psychic Energy', '基本闘エネルギー': 'Fighting Energy',
           'ギャンブラー': 'Gambler', 'フジろうじん': 'Mr. Fuji', 'なにかの化石': 'Mysterious Fossil', 'リサイクル': 'Recycle',
           'せまいジム': 'Narrow Gym', 'リムーブ禁止ジム': 'No Removal Gym', 'エリカの香水': "Erika's Perfume"}
CHAMPIONS_JA = {'タケシ': 'Brock', 'カスミ': 'Misty', 'マチス': 'Lt. Surge', 'エリカ': 'Erika', 'ナツメ': 'Sabrina',
                'カツラ': 'Blaine', 'キョウ': 'Koga', 'サカキ': 'Giovanni'}


def _famille_ja(n):
    n = n or ''
    if '暗い' in n or 'わるい' in n or 'ダーク' in n or n.startswith('Dark '): return 'dark'
    if '軽' in n or 'やさしい' in n or 'ライト' in n or n.startswith('Light '): return 'light'
    if '輝く' in n or 'ひかる' in n or n.startswith('Shining '): return 'shining'
    for k, v in CHAMPIONS_JA.items():
        if n.startswith(k + 'の'): return 'de:' + v
    return 'de:?' if 'の' in n else ''


def _famille_en(n):
    for p, f in (('Dark ', 'dark'), ('Light ', 'light'), ('Shining ', 'shining')):
        if n.startswith(p): return f
    return 'de:' + n.split("'s ")[0] if "'s " in n else ''


def liens_vieux_japonais(d, a_image):
    """{rang d'une vieille carte japonaise sans image : rang de sa jumelle anglaise}."""
    cards, sets = d['cards'], d['sets']
    par_set = collections.defaultdict(list)
    for j, c in enumerate(cards):
        if sets[c['s']]['reg'] == 'en' and a_image[j]:
            par_set[sets[c['s']]['id']].append(j)
    num = lambda j: int(re.sub(r'\D', '', cards[j]['num']) or 0)
    out = {}
    for i, c in enumerate(cards):
        s = sets[c['s']]
        if a_image[i] or s['reg'] != 'ja' or s['id'] not in SETS_JUMEAUX_JA:
            continue
        nom = c['n'].get('ja') or c['n'].get('en') or ''
        en = par_set[SETS_JUMEAUX_JA[s['id']]]
        if c.get('dex'):
            if c['dex'] == 201:
                continue
            cand = [j for j in en if cards[j].get('dex') == c['dex'] and _famille_en(cards[j]['n'].get('en', '')) == _famille_ja(nom)]
        elif nom in NOMS_JA:
            cand = [j for j in en if cards[j]['n'].get('en') == NOMS_JA[nom]]
        else:
            continue
        if c.get('i') is not None:
            cand = [j for j in cand if cards[j].get('i') == c['i']]
        if cand and len({cards[j].get('i') for j in cand}) == 1:
            out[str(i)] = min(cand, key=num)
    print('vieux sets japonais : %d cartes montrent l’image de leur jumelle anglaise' % len(out))
    return out


# ---------- Bilan : pourquoi ces cartes n'ont-elles pas d'image ? ----------
def bilan(d, mask, ptcg):
    cards, sets = d['cards'], d['sets']
    sans = [i for i in range(len(cards)) if not mask[i] and str(i) not in ptcg]
    par = collections.defaultdict(list)
    for i in sans:
        par[cards[i]['s']].append(i)
    print('cartes sans image : %d dans %d séries' % (len(sans), len(par)))

    # A. Ce que l'API de TCGdex annonce, série par série et langue par langue
    def lire(job):
        si, l = job
        j = lire_json('https://api.tcgdex.net/v2/%s/sets/%s' % (l, urllib.parse.quote(sets[si]['id'])), essais=2, pause=3)
        return {str(c.get('localId')): c.get('image') for c in j['cards']} if j and isinstance(j.get('cards'), list) else None
    jobs = [(si, l) for si in par for l in BASE[sets[si]['reg']]]
    vues = {}
    with cf.ThreadPoolExecutor(6) as ex:
        for job, r in zip(jobs, ex.map(lire, jobs)):
            vues[job] = r
    annoncees = []
    print('\nA. API de TCGdex (langue : cartes listées / avec image) ; « annoncées » = sans image chez nous mais avec image selon TCGdex')
    for si in sorted(par, key=lambda k: -len(par[k])):
        s = sets[si]
        bouts, ann = [], []
        for l in BASE[s['reg']]:
            v = vues.get((si, l))
            if v is None:
                continue
            bouts.append('%s %d/%d' % (l, len(v), sum(1 for x in v.values() if x)))
            for i in par[si]:
                img = v.get(cards[i]['num'])
                if img:
                    ann.append((i, l, img))
        annoncees += ann
        print('%-3s %-12s %4d sans image sur %4d | %s%s' % (s['reg'], s['id'], len(par[si]), sum(1 for c in cards if c['s'] == si),
                                                           ' ; '.join(bouts) or 'série inconnue de l’API',
                                                           ' | ANNONCÉES : %d, ex. %s' % (len(ann), ann[0][2]) if ann else ''))
    print('images annoncées par TCGdex pour des cartes que nous donnons sans image : %d' % len(annoncees))
    for i, l, img in annoncees[:40]:
        notre = tcg(d, cards[i], l)
        print('   %s | la nôtre : %s | TCGdex : %s → %s | la nôtre → %s' % (cards[i]['num'], notre, img, code(img + '/low.webp'), code(notre)))

    # B. Réponses des serveurs d'images pour les cartes sans image, dans leur première langue
    def premiere(i):
        c = cards[i]
        ls = BASE[sets[c['s']]['reg']]
        return tcg(d, c, next((l for l in ls if l in c['n']), ls[0]))
    rep = collections.Counter()
    with cf.ThreadPoolExecutor(32) as ex:
        for r in ex.map(lambda i: code(premiere(i)), sans):
            rep[r] += 1
    print('\nB. Réponses de assets.tcgdex.net pour ces %d cartes : %s' % (len(sans), dict(rep)))

    # C. pokemontcg.io : les séries qu'il connaît
    series = series_ptcg()
    print('\nC. pokemontcg.io : %s séries' % (len(series) if series else 'pas de réponse, 0'))
    for p in sorted(series or [], key=lambda p: p.get('releaseDate') or ''):
        print('   %-12s %-10s %4s cartes | %s' % (p['id'], p.get('releaseDate'), p.get('total'), p.get('name')))


# ---------- Programme ----------
def main():
    args = sys.argv[1:]
    mode = args[0] if args and args[0].startswith('--') else ''
    catalogue = next((a for a in args if not a.startswith('--')), None)
    if mode not in ('', '--source2', '--source3', '--bilan', '--editions', '--coupees') or (mode == '--editions' and not catalogue):
        sys.exit(__doc__)
    d = json.load(open('data/cards.json', encoding='utf-8'))
    try:
        ancien = json.load(open(FICHIER))
    except Exception:
        ancien = {}
    if mode:
        if ancien.get('cards') != d['generated']:
            sys.exit('ERREUR : %s ne correspond pas à data/cards.json. Lancer le contrôle complet.' % FICHIER)
        mask = lire_masque(ancien['mask'], len(d['cards']))
    else:
        sonde_tcgdex(d, ancien)
        mask = releve_tcgdex(d)
        if MUETTES[0] > 0.01 * 6 * len(mask):
            sys.exit('ERREUR : %d adresses de TCGdex sans réponse nette (%s). Rien enregistré.' % (MUETTES[0], dict(REPONSES)))
        garde_tcgdex(mask, ancien)
    ecartees = ecarte_fausses(d, mask)
    coupees = ecarte_coupees(d, mask) if mode in ('', '--coupees') else [x for x in ancien.get('coupees') or []]
    print('cartes sans aucune image TCGdex :', sum(1 for m in mask if not m), 'sur', len(mask), '(dont %d images écartées car fausses à la source)' % ecartees)
    if mode == '--bilan':
        bilan(d, mask, ancien.get('ptcg') or {})
        print('\nréponses inattendues :', dict(REPONSES))
        return
    if mode in ('--editions', '--source3'):
        ptcg = ancien.get('ptcg') or {}
    else:
        ptcg = seconde_source(d, mask, ancien)
        print('images retenues sur pokemontcg.io :', len(ptcg), '(relevé précédent : %d)' % len(ancien.get('ptcg') or {}),
              '; fichiers lus dans sa copie publique : %d' % COPIE_LUE[0] if COPIE_LUE[0] else '')
        print('réponses inattendues des serveurs :', dict(REPONSES))
    a_image = [bool(mask[i]) or str(i) in ptcg for i in range(len(mask))]
    cc = (ancien.get('cc') or {}) if mode == '--editions' else troisieme_source(d, a_image, ancien)
    cc = {i: v for i, v in cc.items() if int(i) < len(mask) and not a_image[int(i)]}
    a_image = [a or str(i) in cc for i, a in enumerate(a_image)]
    alt = liens_editions(d, a_image, ancien, catalogue)
    alt.update({k: v for k, v in liens_reeditions(d, a_image).items() if k not in alt})
    alt.update({k: v for k, v in liens_vieux_japonais(d, a_image).items() if k not in alt})
    print('cartes sans aucune image : %d ; avec l’image d’un autre set : %d ; restent sans image : %d' % (a_image.count(False), len(alt), a_image.count(False) - len(alt)))
    url = images_manuelles(d, [a or str(i) in alt for i, a in enumerate(a_image)])
    out = {'cards': d['generated'], 'coupees': coupees, 'ptcg': ptcg, 'cc': cc, 'alt': alt, 'url': url, 'mask': ''.join(D36[m // 36] + D36[m % 36] for m in mask)}
    garde_cartes(out, ancien)
    json.dump(out, open(FICHIER, 'w'), separators=(',', ':'))
    hb = images_hors_base()
    if hb:  # CardCorpus a répondu : sinon le fichier précédent reste
        json.dump({'cc': hb}, open(FICHIER_HORS_BASE, 'w'), separators=(',', ':'))
    print('ok')


if __name__ == '__main__':
    main()
