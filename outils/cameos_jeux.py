"""Caméos des autres jeux : les cartes où un personnage (ou une carte) est dessiné sans en être le sujet.

Magic : étiquettes des illustrations du projet Tagger de Scryfall (fichier « art_tags » publié chaque jour,
conditions : scryfall.com/docs/api : données gratuites pour tous, jamais derrière un abonnement).
Un personnage = une étiquette dont le nom est celui d'une créature ou d'un planeswalker légendaire
(« Jace Beleren », ou « Urza » pour « Urza, Lord High Artificer »). Ses caméos = les cartes dont l'illustration
porte cette étiquette (ou une étiquette plus précise rangée dessous), sauf ses propres cartes.

Yu-Gi-Oh! : pages « Card Trivia » de Yugipedia (texte sous licence CC BY-SA 4.0 : on crédite et on garde la même
licence). Deux phrases seulement, écrites toujours de la même façon par le wiki :
  « This monster appears in the artworks of "X" and "Y". »  (sur la page du sujet)
  « "X" appears in this card's artwork. »                   (sur la page de la carte où il apparaît)
Le sujet et la carte doivent tous deux exister dans notre base (même nom anglais), sinon la ligne est laissée de côté :
rien n'est deviné. API Yugipedia : 1 appel par seconde au plus, 50 pages par appel, nom de l'appli + contact.

Sortie : data/cameos/<jeu>.json = { src, url, lic, date, by, names: { id: nom affiché }, d: { id: [cartes] } }
  by = "key" (Magic : clés de cartes « mtg:set:num ») ou "name" (Yu-Gi-Oh! : noms anglais, toutes impressions).

Usage :
  python3 outils/cameos_jeux.py mtg default_cards.jsonl.gz art_tags.jsonl.gz data/jeux/mtg.json AAAA-MM-JJ
  python3 outils/cameos_jeux.py ygo data/jeux/ygo.json AAAA-MM-JJ [dossier_cache]
"""
import json, sys, gzip, re, os, time, collections, unicodedata, urllib.request, urllib.parse


def N(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def lignes_json(path):
    op = gzip.open if open(path, 'rb').read(2) == b'\x1f\x8b' else open
    with op(path, 'rt', encoding='utf-8') as f:
        first = f.read(1); f.seek(0)
        if first == '[':
            yield from json.load(f)
        else:
            for line in f:
                line = line.strip().rstrip(',')
                if line and line not in '[]':
                    yield json.loads(line)


def ecrire(jeu, res):
    os.makedirs('data/cameos', exist_ok=True)
    path = f'data/cameos/{jeu}.json'
    json.dump(res, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(path, os.path.getsize(path), 'octets')


# ---------------------------------------------------------------- Magic
SKIP_LAYOUT = {'token', 'double_faced_token', 'emblem', 'art_series', 'vanguard', 'planar', 'scheme'}


def magic(cards_path, tags_path, base_path, date):
    base = json.load(open(base_path))
    nos_cles = {base['sets'][c['s']]['id'] + ':' + c['num'] for c in base['cards']}
    par_illu = collections.defaultdict(list)    # illustration_id → [(clé, noms, légendaire ?)]
    legendes_nom, legendes_tete = set(), set()
    beau = {}   # nom réduit → nom écrit comme sur la carte (les étiquettes Tagger sont en minuscules)
    for c in lignes_json(cards_path):
        if 'paper' not in (c.get('games') or []) or c.get('layout') in SKIP_LAYOUT or c.get('oversized'):
            continue
        faces = c.get('card_faces') or [c]
        noms = [f.get('name') or c['name'] for f in faces]
        tl = c.get('type_line') or ''
        leg = 'Legendary' in tl and ('Creature' in tl or 'Planeswalker' in tl)
        if leg:
            for n in noms:
                legendes_nom.add(N(n)); legendes_tete.add(N(n.split(',')[0]))
                beau.setdefault(N(n), n); beau.setdefault(N(n.split(',')[0]), n.split(',')[0].strip())
        k = c['set'] + ':' + (c.get('collector_number') or '')
        if k not in nos_cles:
            continue
        for ill in {c.get('illustration_id')} | {f.get('illustration_id') for f in faces}:
            if ill:
                par_illu[ill].append(('mtg:' + k, noms, leg))
    tags = [t for t in lignes_json(tags_path) if t.get('type', 'illustration') == 'illustration']
    by_id = {t['id']: t for t in tags}

    def illus(t, vu=None):
        vu = vu if vu is not None else set()
        if t['id'] in vu:
            return set()
        vu.add(t['id'])
        out = {g['illustration_id'] for g in t.get('taggings') or [] if g.get('illustration_id')}
        for cid in t.get('child_ids') or []:
            if cid in by_id:
                out |= illus(by_id[cid], vu)
        return out

    names, d, total = {}, {}, 0
    for t in tags:
        lab = N(t.get('label') or t['slug'].replace('-', ' '))
        if not lab or (lab not in legendes_nom and lab not in legendes_tete):
            continue
        mot = lab.split()[0]
        # ses propres cartes : une légende qui porte ce nom, ou dont le prénom est le même (« Jace, the Mind Sculptor »)
        propre = lambda noms, leg: leg and any(N(n) == lab or N(n.split(',')[0]) == lab or N(n).startswith(lab + ' ')
                                               or N(n.split(',')[0]).split()[:1] == [mot] for n in noms)
        cles = []
        for ill in illus(t):
            for k, noms, leg in par_illu.get(ill, []):
                if not propre(noms, leg) and k not in cles:
                    cles.append(k)
        if cles:
            names[t['slug']] = beau.get(lab) or t.get('label') or t['slug']
            d[t['slug']] = sorted(cles)
            total += len(cles)
    print(f'Magic : {len(d)} personnages, {total} caméos')
    for s in ('jace-beleren', 'jace', 'urza', 'chandra-nalaar', 'liliana-vess'):
        print(' ', s, len(d.get(s, [])), d.get(s, [])[:5])
    ecrire('mtg', {'src': 'Scryfall Tagger', 'url': 'https://tagger.scryfall.com/', 'lic': 'Scryfall',
                   'date': date, 'by': 'key', 'names': names, 'd': d})


# ---------------------------------------------------------------- Yu-Gi-Oh!
API = 'https://yugipedia.com/api.php'
UA = 'CallIt/1.0 (https://callitcards.com; request@callitcards.com)'
LIEN = re.compile(r'\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]')
SUJET_DE = re.compile(r"^\*\s*This (?:monster|card) (?:also )?appears in the artworks? of (.+)$", re.I)
APPARAIT = re.compile(r"^\*\s*((?:Multiple |The card |Both )?(?:\"?\[\[[^\]]+\]\]\"?(?:,\s*|,?\s+and\s+)?)+)\s+(?:also )?appears? in this card's artwork\.?$", re.I)


def cible(t):
    return re.sub(r'\s*\((?:card|TCG|OCG|anime|manga)\)$', '', t.strip())


def appel(params):
    url = API + '?' + urllib.parse.urlencode(params)
    for essai in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except Exception as e:
            print('  nouvel essai', essai + 1, e); time.sleep(5 * (essai + 1))
    raise SystemExit('Yugipedia ne répond pas')


def pages_trivia(cache):
    """Toutes les pages « Card Trivia », 50 par appel, une seconde entre deux appels (cache gardé 30 jours)."""
    path = os.path.join(cache, 'ygo_trivia.json') if cache else None
    if path and os.path.exists(path) and time.time() - os.path.getmtime(path) < 30 * 86400:
        return json.load(open(path))
    ns = next(int(k) for k, v in appel({'action': 'query', 'meta': 'siteinfo', 'siprop': 'namespaces', 'format': 'json'})['query']['namespaces'].items() if v.get('*') == 'Card Trivia')
    out, cont = {}, {}
    while True:
        time.sleep(1)
        r = appel({'action': 'query', 'generator': 'allpages', 'gapnamespace': ns, 'gaplimit': 50, 'prop': 'revisions',
                   'rvprop': 'content', 'rvslots': 'main', 'format': 'json', **cont})
        for p in (r.get('query') or {}).get('pages', {}).values():
            rev = (p.get('revisions') or [{}])[0]
            out[p['title'].split(':', 1)[1]] = ((rev.get('slots') or {}).get('main') or {}).get('*') or rev.get('*') or ''
        if 'continue' not in r:
            break
        cont = r['continue']
        if len(out) % 2000 < 50:
            print(' ', len(out), 'pages')
    if path:
        os.makedirs(cache, exist_ok=True); json.dump(out, open(path, 'w'))
    return out


def yugioh(base_path, date, cache=None):
    base = json.load(open(base_path))
    noms = {}
    for c in base['cards']:
        noms.setdefault(N(c['n']['en']), c['n']['en'])
    pages = pages_trivia(cache)
    paires, vues = collections.defaultdict(set), 0
    for titre, texte in pages.items():
        for l in texte.split('\n'):
            l = l.strip()
            m = SUJET_DE.match(l)
            if m:   # le sujet est la page, les cartes sont les liens
                vues += 1
                for t in LIEN.findall(m.group(1)):
                    paires[cible(titre)].add(cible(t))
                continue
            m = APPARAIT.match(l)
            if m:   # les sujets sont les liens, la carte est la page
                vues += 1
                for t in LIEN.findall(m.group(1)):
                    paires[cible(t)].add(cible(titre))
    names, d, total, ko = {}, {}, 0, 0
    for sujet, cartes in paires.items():
        s = noms.get(N(sujet))
        if not s:
            ko += len(cartes); continue
        ok = sorted({noms[N(c)] for c in cartes if N(c) in noms and N(c) != N(sujet)})
        ko += len(cartes) - len(ok)
        if ok:
            i = re.sub(r'[^a-z0-9]', '', N(s))
            names[i] = s; d[i] = ok; total += len(ok)
    print(f'Yu-Gi-Oh! : {len(pages)} pages lues, {vues} phrases reconnues, {len(d)} sujets, {total} caméos, {ko} laissés de côté (carte absente de notre base)')
    for s in ('darkmagician', 'darkmagiciangirl', 'blueeyeswhitedragon', 'kuriboh', 'ghostrickyeti'):
        print(' ', s, d.get(s, [])[:8])
    ecrire('ygo', {'src': 'Yugipedia', 'url': 'https://yugipedia.com/', 'lic': 'CC BY-SA 4.0',
                   'date': date, 'by': 'name', 'names': names, 'd': d})


if __name__ == '__main__':
    if sys.argv[1] == 'mtg':
        magic(*sys.argv[2:6])
    elif sys.argv[1] == 'ygo':
        yugioh(*sys.argv[2:5])
