"""Relevé quotidien des prix des autres jeux (Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound,
Gundam, Digimon). Pokémon a son propre relevé : outils/releve_prix.py.

Chaque jour, GitHub télécharge le guide de prix public de Cardmarket de chaque jeu (fichiers mis à disposition par
Cardmarket pour le téléchargement, price_guide_<n>.json) et lance ce script, qui, jeu par jeu :

  1. vérifie le guide : complet, daté, cohérent avec le relevé précédent ;
  2. ajoute le prix du jour de chaque carte de data/jeux/<jeu>.json à son historique (historique/<jeu>/NN.json) ;
  3. prépare l'archive complète du jour (tous les produits du guide, toutes les mesures), rangée hors du site dans
     les « releases » GitHub du dépôt (prix-AAAA-MM, fichier jeu-<jeu>-AAAA-MM-JJ.json.gz) par
     .github/workflows/prix_jeux.yml. Elle sert à refaire un historique avec une autre règle de prix plus tard.

Prix enregistré : celui que l'appli affiche pour ces jeux, la « tendance » Cardmarket, ou l'offre la moins chère
quand il n'y a pas de tendance (voir price() dans app.js). En centimes.

Historique : historique/<jeu>/NN.json, NN = numéro Cardmarket modulo 100, au même format que celui de Pokémon :
{"start": "AAAA-MM-JJ", "p": {"<id>": [centimes du jour 0, du jour 1, ...]}} ; null = pas de prix ce jour-là.
historique/jeux.json : {"<jeu>": {"start", "last", "guide", "cartes"}}.

Hausses et baisses : historique/<jeu>/mouv.json, tiré de nos relevés (voir mouvements()). C'est lui qui donne « Ça monte en ce
moment », le Top 5 et « Ça bouge » dans l'appli. {"depuis", "du", "up": [[id, avant, après], ...], "down": [...]}.
historique/<jeu>/evol.json : l'évolution de chaque carte à 1 € et plus sur la même durée, pour la fiche et les Indices (voir evolutions()).
Pour les refaire sans nouveau relevé : python3 outils/releve_jeux.py --mouvements

Un jeu dont le guide échoue à une vérification n'est pas enregistré, les autres le sont ; le script finit alors en
erreur, pour que la tâche GitHub ouvre un ticket.

Yu-Gi-Oh! : la base de l'appli (YGOPRODeck) ne donne pas le numéro Cardmarket des cartes. Son guide est archivé chaque
jour, mais sa courbe ne pourra être tracée qu'une fois les cartes reliées à Cardmarket.

Usage : python3 outils/releve_jeux.py DOSSIER [--essai] [--forcer] [--archive DOSSIER] [--maintenant DATE] [--jeux mtg,op]
  DOSSIER contient price_guide_<n>.json (n : numéro du jeu chez Cardmarket, voir JEUX)
"""
import argparse, datetime, gzip, io, json, os, statistics, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Code du jeu dans l'appli → numéro du jeu chez Cardmarket (idGame) et nombre minimal de lignes du guide
JEUX = {'mtg': (1, 20000), 'ygo': (3, 5000), 'fab': (16, 1000), 'dg': (17, 1000), 'op': (18, 1000),
        'lor': (19, 500), 'rb': (22, 200), 'gun': (24, 200)}
MIN_COUVERTURE = 0.90     # part des cartes avec un prix hier qui doivent en avoir un aujourd'hui
MAX_GRANDS_ECARTS = 0.05  # part maximale des cartes à 1 € et plus dont le prix a doublé ou été divisé par deux
MEDIANE = (0.9, 1.1)      # la variation médiane d'un jour à l'autre reste autour de 1
MOUV_RELEVES, MOUV_VALEURS, MOUV_PRIX, MOUV_N = 10, 5, 500, 60  # hausses : relevés, prix différents, centimes, longueur de liste
ARTEFACT = 0.02           # « tendance » que Cardmarket affiche quand il n'en calcule pas : jamais prise comme prix


def lire(chemin, defaut=None):
    try:
        with open(chemin, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return defaut


def ecrire(chemin, objet):
    """Écriture en deux temps : un fichier n'est jamais laissé à moitié écrit."""
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    tmp = chemin + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(objet, f, separators=(',', ':'))
    os.replace(tmp, chemin)


def _pos(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 else None


def prix_ligne(ligne):
    """Prix du jour d'une ligne du guide, en centimes : la tendance, sinon l'offre la moins chère (comme l'appli)."""
    t, low = _pos(ligne.get('trend')), _pos(ligne.get('low'))
    v = t if t and t > ARTEFACT else low
    return int(round(v * 100)) if v else None


def sortie_github(**valeurs):
    chemin = os.environ.get('GITHUB_OUTPUT')
    if chemin:
        with open(chemin, 'a', encoding='utf-8') as f:
            for k, v in valeurs.items():
                f.write(f'{k}={v}\n')


def resume(texte):
    print(texte)
    chemin = os.environ.get('GITHUB_STEP_SUMMARY')
    if chemin:
        with open(chemin, 'a', encoding='utf-8') as f:
            f.write(texte + '\n\n')


def archiver(dossier, jeu, guide, par_id, cree, jour):
    """Archive complète du jour d'un jeu : tous les produits du guide, toutes ses mesures, compressés."""
    os.makedirs(dossier, exist_ok=True)
    cles = set()
    for r in par_id.values():
        cles.update(r)
    champs = sorted(k for k in cles if k != 'idProduct')
    contenu = {'jeu': jeu, 'idGame': JEUX[jeu][0], 'guide': cree, 'version': guide.get('version'), 'champs': champs,
               'lignes': [[i] + [par_id[i].get(k) for k in champs] for i in sorted(par_id)]}
    tampon = io.BytesIO()
    with gzip.GzipFile(fileobj=tampon, mode='wb', compresslevel=9, mtime=0) as z:  # mtime=0 : même guide, même fichier
        z.write(json.dumps(contenu, separators=(',', ':')).encode('utf-8'))
    nom = f'jeu-{jeu}-{jour}.json.gz'
    with open(os.path.join(dossier, nom), 'wb') as f:
        f.write(tampon.getvalue())
    print(f'  archive {nom} : {len(tampon.getvalue()) // 1024} Ko ({len(par_id)} produits, {len(champs)} mesures)')


def debut_mesure(fichiers, jour):
    """Premier jour comparé : 30 jours avant, ou notre premier relevé du jeu s'il est plus récent."""
    return max(datetime.date.fromisoformat(jour) - datetime.timedelta(days=30),
               min(datetime.date.fromisoformat(h['start']) for h in fichiers.values()))


def fenetres(fichiers, jour, debut):
    """(id, prix connus depuis « debut ») des cartes qui ont un prix ce jour-là."""
    fin = datetime.date.fromisoformat(jour)
    for h in fichiers.values():
        d0 = datetime.date.fromisoformat(h['start'])
        a, z = max(0, (debut - d0).days), (fin - d0).days + 1
        for i, s in h['p'].items():
            if len(s) >= z and s[z - 1]:
                yield i, [x for x in s[a:z] if x]


def mouvements(jeu, fichiers, jour):
    """Plus fortes hausses et baisses des 30 derniers jours, d'après nos relevés.

    Pas la moyenne « avg30 » du guide : pour une carte rarement vendue, elle peut valoir le tiers d'une tendance qui n'a pas bougé
    (Wheel of Fortune Alpha « +212 % » le 24/12/2026, 4 733 € tous les jours depuis le 29/11). Début et fin : la médiane de cinq
    relevés, pour qu'un prix isolé ne compte pas. Il faut MOUV_VALEURS prix différents : la carte se vend vraiment."""
    l, debut = [], debut_mesure(fichiers, jour)
    for i, v in fenetres(fichiers, jour, debut):
        if len(v) < MOUV_RELEVES or len(set(v)) < MOUV_VALEURS:
            continue
        avant, apres = int(statistics.median(v[:5])), int(statistics.median(v[-5:]))
        if min(avant, apres) >= MOUV_PRIX and abs(apres / avant - 1) > 0.05:
            l.append([int(i), avant, apres])
    l.sort(key=lambda x: (-x[2] / x[1], x[0]))
    up = [x for x in l if x[2] > x[1]][:MOUV_N]
    down = [x for x in reversed(l) if x[2] < x[1]][:MOUV_N]
    ecrire(f'historique/{jeu}/mouv.json', {'depuis': debut.isoformat(), 'du': jour, 'up': up, 'down': down})


def evolutions(jeu, fichiers, jour):
    """Évolution de chaque carte à 1 € et plus sur 30 jours, d'après nos relevés, avec la même mesure que mouvements().

    « v » : {id: pour mille}. « sans » : on ne peut rien dire (moins de MOUV_RELEVES relevés, ou un prix qui n'a changé que par
    un ou deux sauts). Une carte à 1 € et plus absente des deux n'a pas bougé."""
    v, sans, debut = {}, [], debut_mesure(fichiers, jour)
    for i, x in fenetres(fichiers, jour, debut):
        if x[-1] < 100:
            continue
        ch = statistics.median(x[-5:]) / statistics.median(x[:5]) - 1
        if len(x) < MOUV_RELEVES or (abs(ch) > 0.05 and len(set(x)) < MOUV_VALEURS):
            sans.append(int(i))
        elif abs(ch) >= 0.005:
            v[i] = round(ch * 1000)
    ecrire(f'historique/{jeu}/evol.json', {'depuis': debut.isoformat(), 'du': jour, 'v': v, 'sans': sorted(sans)})


def releve_jeu(jeu, chemin_guide, info, maintenant, essai, forcer, archive_dir):
    """Relevé d'un jeu. Renvoie (état, texte) ; état : 'ok', 'deja', 'erreur'."""
    id_jeu, min_lignes = JEUX[jeu]
    try:
        with open(chemin_guide, encoding='utf-8') as f:
            guide = json.load(f)
    except (OSError, ValueError) as e:
        return 'erreur', f'guide illisible ({e})'
    lignes = guide.get('priceGuides') if isinstance(guide, dict) else None
    if not isinstance(lignes, list) or len(lignes) < min_lignes:
        return 'erreur', f'guide vide ou tronqué ({len(lignes) if isinstance(lignes, list) else 0} lignes, {min_lignes} au moins)'
    if guide.get('idGame') not in (None, id_jeu):
        return 'erreur', f'ce guide est celui du jeu {guide.get("idGame")}, pas du jeu {id_jeu}'
    cree = guide.get('createdAt') or ''
    try:
        quand = datetime.datetime.strptime(cree, '%Y-%m-%dT%H:%M:%S%z')
    except ValueError:
        return 'erreur', f'date du guide illisible ({cree!r})'
    jour = cree[:10]
    if quand > maintenant + datetime.timedelta(hours=6):
        return 'erreur', f'guide daté du futur ({cree})'
    par_id = {r['idProduct']: r for r in lignes if isinstance(r, dict) and isinstance(r.get('idProduct'), int)}
    if not any('trend' in r for r in par_id.values()):
        return 'erreur', 'le guide n\'a plus de champ « trend »'
    retard = (maintenant.date() - datetime.date.fromisoformat(jour)).days

    # Cartes suivies : celles de la base du jeu qui ont un numéro Cardmarket
    base = lire(f'data/jeux/{jeu}.json') or {}
    ids = {c['cm'] for c in base.get('cards') or [] if isinstance(c.get('cm'), int)}
    deja = info.get(jeu) or {}
    if deja.get('guide') and deja['guide'] > cree and not forcer:
        return 'erreur', f'guide ({cree}) plus ancien que le dernier relevé ({deja["guide"]})'
    if deja.get('last') == jour and deja.get('guide') == cree and not forcer:
        if archive_dir and not essai:  # si l'archive n'a pas pu être rangée au passage précédent
            archiver(archive_dir, jeu, guide, par_id, cree, jour)
        return 'deja', f'relevé du {jour} déjà enregistré' + (f' (guide en retard de {retard} jours)' if retard >= 2 else '')

    # Historique actuel du jeu et prix du jour
    du_jour = {i: prix_ligne(par_id[i]) for i in ids if i in par_id}
    fichiers, hier = {}, {}
    for n in range(100):
        h = lire(f'historique/{jeu}/{n:02d}.json') or {'start': jour, 'p': {}}
        fichiers[n] = h
        k_hier = (datetime.date.fromisoformat(jour) - datetime.date.fromisoformat(h['start'])).days - 1
        for i, s in h['p'].items():
            # dernier prix connu avant aujourd'hui
            for v in reversed(s[:max(0, k_hier + 1)]):
                if v is not None:
                    hier[int(i)] = v
                    break

    # Cohérence avec le relevé précédent
    soucis = []
    auj = {i: v for i, v in du_jour.items() if v}
    communs = [i for i in hier if i in ids]
    couverture = sum(1 for i in communs if i in auj) / len(communs) if communs else 1
    if couverture < MIN_COUVERTURE:
        soucis.append(f'seulement {couverture:.1%} des cartes avec un prix au relevé précédent en ont un aujourd\'hui')
    rapports = [auj[i] / hier[i] for i in communs if i in auj and hier[i] >= 100]
    mediane = statistics.median(rapports) if rapports else 1
    grands = sum(1 for r in rapports if r < 0.5 or r > 2) / len(rapports) if rapports else 0
    if not MEDIANE[0] <= mediane <= MEDIANE[1]:
        soucis.append(f'variation médiane des prix de {mediane:.3f} (attendu : proche de 1)')
    if grands > MAX_GRANDS_ECARTS:
        soucis.append(f'{grands:.1%} des cartes à 1 € et plus ont doublé ou perdu la moitié de leur prix')
    if ids and not auj:
        soucis.append('aucune carte de la base n\'a de prix dans ce guide')
    bilan = (f'guide du {cree}, {len(lignes)} produits ; {len(auj)} cartes avec un prix sur {len(ids)} suivies'
             + (f' ; par rapport au relevé précédent : {couverture:.1%} retrouvées, variation médiane {mediane:.3f},'
                f' grands écarts {grands:.1%}' if communs else ' ; premier relevé'))
    if soucis:
        if not forcer:
            return 'erreur', bilan + '. Vérification en échec : ' + ' ; '.join(soucis)
        bilan += '. ATTENTION (forcé) : ' + ' ; '.join(soucis)

    # Historique (préparé en entier avant d'écrire)
    for n, h in fichiers.items():
        k = (datetime.date.fromisoformat(jour) - datetime.date.fromisoformat(h['start'])).days
        if k < 0:
            return 'erreur', f'guide du {jour} antérieur au début de l\'historique ({h["start"]})'
        vals = {i: v for i, v in du_jour.items() if i % 100 == n}
        for i in set(h['p']) | {str(x) for x in vals}:
            s = h['p'].setdefault(i, [])
            s.extend([None] * (k + 1 - len(s)))  # jours sans relevé = null
            s[k] = vals.get(int(i))
        for i in [i for i, s in h['p'].items() if not any(v is not None for v in s)]:
            del h['p'][i]  # carte jamais cotée : rien à garder
    if essai:
        return 'ok', 'ESSAI, rien d\'écrit. ' + bilan
    if archive_dir:
        archiver(archive_dir, jeu, guide, par_id, cree, jour)
    if ids:
        for n, h in fichiers.items():
            ecrire(f'historique/{jeu}/{n:02d}.json', h)
        mouvements(jeu, fichiers, jour)
        evolutions(jeu, fichiers, jour)
    debut = min(h['start'] for h in fichiers.values())
    info[jeu] = {'start': debut, 'last': jour, 'guide': cree, 'cartes': len(auj)}
    return 'ok', bilan + (f'. ATTENTION : guide en retard de {retard} jours' if retard >= 2 else '')


def main():
    ap = argparse.ArgumentParser(description='Relevé quotidien des prix des autres jeux')
    ap.add_argument('dossier', nargs='?', help='dossier des guides price_guide_<n>.json')
    ap.add_argument('--essai', action='store_true')
    ap.add_argument('--forcer', action='store_true')
    ap.add_argument('--archive')
    ap.add_argument('--maintenant', help='date et heure à considérer comme « maintenant » (essais)')
    ap.add_argument('--jeux', help='codes des jeux, séparés par des virgules (par défaut : tous)')
    ap.add_argument('--mouvements', action='store_true', help='refait seulement mouv.json et evol.json')
    a = ap.parse_args()
    if a.mouvements:
        os.chdir(RACINE)
        for jeu, v in (lire('historique/jeux.json') or {}).items():
            fichiers = {n: h for n in range(100) if (h := lire(f'historique/{jeu}/{n:02d}.json'))}
            if fichiers:
                mouvements(jeu, fichiers, v['last'])
                evolutions(jeu, fichiers, v['last'])
        return
    if not a.dossier:
        ap.error('dossier des guides manquant')
    dossier = os.path.abspath(a.dossier)
    archive_dir = os.path.abspath(a.archive) if a.archive else None
    os.chdir(RACINE)
    maintenant = (datetime.datetime.strptime(a.maintenant, '%Y-%m-%dT%H:%M:%S%z') if a.maintenant
                  else datetime.datetime.now(datetime.timezone.utc))
    jeux = [j for j in (a.jeux.split(',') if a.jeux else JEUX) if j in JEUX]
    info = lire('historique/jeux.json') or {}
    erreurs, nouveaux = [], []
    for jeu in jeux:
        chemin = os.path.join(dossier, f'price_guide_{JEUX[jeu][0]}.json')
        if not os.path.exists(chemin):
            etat, texte = 'erreur', 'guide non téléchargé'
        else:
            etat, texte = releve_jeu(jeu, chemin, info, maintenant, a.essai, a.forcer, archive_dir)
        resume(f'{jeu} : {texte}.')
        if etat == 'erreur':
            erreurs.append(jeu)
        elif etat == 'ok':
            nouveaux.append(jeu)
    if nouveaux and not a.essai:
        ecrire('historique/jeux.json', info)
    jours = sorted({v['last'] for v in info.values() if isinstance(v, dict) and v.get('last')})
    sortie_github(nouveau='oui' if nouveaux and not a.essai else 'non', jour=jours[-1] if jours else '')
    if erreurs:
        sys.exit(f'ERREUR : relevé en échec pour {", ".join(erreurs)} (les autres jeux sont enregistrés).')


if __name__ == '__main__':
    main()
