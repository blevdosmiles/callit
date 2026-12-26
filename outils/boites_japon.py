# CallIt! · Photos des produits scellés japonais (25/12/2026, accord de Jérémie : « Oui, et cherche les autres photos »).
# Même décision et mêmes images que outils/boites_salle.py, avec la partie japonaise du catalogue (tcgcsv.com, catégorie 85). Elle va de
# Soleil et Lune (2016) à aujourd'hui, plus quelques produits anciens. Rien pour les produits chinois, coréens et thaïs.
# Un booster ou une display est relié par le nom exact de son extension ; tout le reste par la liste AUTRES, relue à l'œil. Ce script
# n'ajoute et ne change que les produits japonais de salle3d/boites/index.json : le lancer après boites_salle.py, et à chaque extension.
# Lancer : python3 outils/boites_japon.py [--cache dossier] [--essai]   (opencv-python-headless et numpy ; --essai : la liste, sans rien écrire)
import cv2, json, numpy as np, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from boites_salle import CACHE, H, ICI, SORTIE, detourer, masque, mode_de, plat, telecharger

# La même extension sous deux noms anglais : { nom chez TCGplayer : nom chez Cardmarket }
NOMS = {
    'Amazing Volt Tackle': 'Shocking Volt Tackle', 'Peerless Fighters Master': 'Matchless Fighters', 'Skyscraping Perfection': 'Towering Perfection',
    'Explosive Walker': 'Explosive Flame Walker', 'Transformation Mask': 'Mask of Change', 'Triple Beat': 'Triplet Beat', 'Terastal Fest ex': 'Terastal Festival ex',
    'Glory of Team Rocket': 'The Glory of Team Rocket', 'Battle Partner': 'Battle Partners', 'Jet-Black Spirit': 'Jet Black Spirit', 'Mega Dream ex': 'MEGA Dream ex',
    'MEGA Expansion 30th Celebration': '30th Celebration JP', 'Pokemon GO': 'Pokémon GO Enhanced Expansion Pack', 'Pokemon Card 151': 'Pokémon Card 151',
    'Pokemon Jungle': 'Pokémon Jungle', 'Sun & Moon': 'Strength Expansion Pack Sun & Moon', 'TAG TEAM GX: Tag All Stars': 'Tag Team GX: Tag All Stars',
    'Black Bolt': 'Black Bolt JP', 'White Flare': 'White Flare JP', 'Forbidden Light': 'Forbidden Light JP', 'Shining Legends': 'Shining Legends JP',
    'Promo Card 25th Anniversary Collection': '25th Anniversary Edition',
}
# Decks, coffrets et promos : { produit Cardmarket : produit TCGplayer }
AUTRES = {
    566278: 680236, 566276: 680474, 606322: 648615, 764880: 680968, 783873: 680966, 575113: 657209, 841997: 651131, 783871: 683010, 764875: 643602,
    605065: 703888, 605066: 721778, 761956: 680965, 740476: 594593, 654762: 732662,
    917667: 723652, 917669: 723653, 917668: 723654, 917670: 723655, 917675: 723656, 917674: 723657, 917673: 723658, 917672: 723659, 917671: 723660,
    891473: 696837, 864281: 674457, 831317: 648589, 842331: 653859, 842330: 653844, 858378: 670145, 895734: 709112, 895736: 709113, 895735: 709114,
    891488: 716802, 657079: 638934, 653673: 627702, 525665: 626514, 564170: 606718, 564176: 608794, 588141: 644827, 551996: 686300,
    810646: 628278, 715461: 735430, 821705: 690290, 823752: 637445, 704500: 618704, 704499: 618706, 773319: 565215, 804828: 614705, 804829: 614706,
    749451: 593969, 749452: 593970, 780784: 593910, 780783: 593911, 766002: 593967, 766001: 593968, 732420: 594100, 732415: 594101, 689099: 594110,
    719793: 594102, 741953: 594075, 708460: 594104,
    712633: 594594, 712634: 594595, 712635: 594596, 712636: 594597, 712637: 594598, 712638: 594599, 712639: 594600, 712640: 594601, 854898: 594602, 854899: 594603,
    689090: 594376, 807981: 619294, 699940: 594169, 689091: 594377, 689089: 594375, 807979: 619293,
    794914: 643132, 794915: 643133, 794916: 643134, 794917: 643135, 794918: 643136, 794919: 643137, 794920: 643138, 794921: 643139, 794922: 643140, 794923: 656152,
    804831: 614704, 606338: 701538, 606339: 701539, 606340: 701546, 606341: 701543, 606342: 701544, 606343: 701545,
    830070: 650419, 830071: 650760, 830072: 657845, 810625: 659614, 719827: 594103, 923293: 732941,
    570887: 647455, 571386: 736372, 606459: 678055, 552169: 660024, 666771: 618176, 754821: 594590, 754822: 594378,
}
# La photo du catalogue est fausse (« Collection Sun Booster Box » montre la display Ultra Sun)
FAUSSES = {576855}

# ---------- decks et coffrets : photos classées à l'œil le 25/12/2026 ----------
# Prises de face : la photo entière fait l'avant de la boîte. Toutes les autres (vues de trois quarts ou de dessus) sont détourées.
DE_FACE = {
    593967, 593968, 594594, 594595, 594596, 594597, 594598, 594599, 594600, 594601, 594602, 594603, 594100, 594101, 594169, 594375, 594376, 594377,
    593910, 593911, 619293, 619294, 643132, 643133, 643134, 643135, 643136, 643137, 643138, 643139, 643140, 644827, 670145, 648615, 732662, 680968,
    709112, 709113, 709114, 653859, 653844, 683010, 643602, 680965, 680966, 594103, 614705, 614706, 637445, 606718, 674457, 618704, 618706, 618176,
    627702, 626514, 594104, 703888, 721778, 594593, 594590, 723652, 723653, 723654, 723655, 723656, 723657, 723658, 723659, 723660,
    701538, 701539, 701543, 701544, 701545, 701546,
}
# Contour relevé à la main, en pixels de la photo : boîte posée au milieu de son contenu, ombre au bord, languette, face blanche sur fond blanc
ROND = lambda x, y, r: [(round(x + r * np.cos(a)), round(y + r * np.sin(a))) for a in np.linspace(0, 2 * np.pi, 40)]
CONTOUR = {
    594075: [[(85, 191), (269, 228), (268, 280), (195, 378), (6, 327), (1, 270)]],
    648589: [[(209, 41), (544, 106), (527, 205), (502, 296), (482, 361), (117, 253), (116, 243), (111, 242), (92, 150)]],
    659614: [[(105, 69), (261, 2), (929, 122), (879, 592), (789, 724), (331, 597), (127, 458)], [(66, 459), (322, 459), (331, 468), (331, 833), (322, 842), (66, 842), (57, 833), (57, 468)], ROND(518.4, 726.4, 116)],
    670145: [[(96, 65), (495, 65), (505, 219), (515, 221), (515, 803), (74, 803), (74, 221), (83, 219)]],
    680236: [[(78, 65), (611, 12), (611, 196), (593, 953), (532, 996), (11, 868), (7, 211), (78, 203)]],
    680474: [[(75, 64), (613, 11), (613, 198), (582, 957), (525, 988), (5, 850), (2, 205), (75, 198)]],
    696837: [[(257, 3), (996, 112), (996, 317), (843, 687), (85, 488), (1, 310)]],
    647455: [[(71, 83), (181, 52), (777, 99), (768, 511), (687, 571), (82, 486)]],
    637386: [[(257, 1), (589, 1), (638, 114), (638, 194), (737, 194), (737, 545), (851, 851), (832, 996), (30, 996), (5, 851), (123, 545), (123, 194), (222, 194), (222, 114)]],
}
ENTIERE = set(range(643132, 643141))  # languette blanche : la boîte remplit toute la photo
ETALE = {657209}  # le contenu seul, sans boîte : on garde tous les morceaux
VALISE = {690290}  # la poignée dépasse, et on voit le fond au travers
COUVERCLE = {638934: (1.2, [(458, 9), (990, 247), (558, 652), (26, 242)])}  # photographiée d'en haut, sur un coin : le couvercle seul, remis droit (largeur sur hauteur, coins)
FOND = {655968: 45, 656152: 7}  # ce qui compte pour du blanc : petite photo aux bords salis, boîte blanche
# Une ombre grise borde le booster : le rectangle à garder (x0, y0, x1, y1)
SANS_OMBRE = {636736: (24, 0, 240, 452), 636737: (24, 0, 240, 452), 647498: (16, 8, 196, 382), 647499: (16, 8, 196, 382), 655970: (82, 5, 229, 306),
              666255: (24, 13, 489, 897), 674454: (21, 16, 415, 833), 683776: (44, 24, 490, 952)}


def contour(img, t, mode):
    if t in CONTOUR:
        m = np.zeros(img.shape[:2], np.uint8)
        for q in CONTOUR[t]: cv2.fillPoly(m, [np.array(q, np.int32)], 255)
        return m
    if t in ENTIERE: return np.full(img.shape[:2], 255, np.uint8)
    if t in ETALE: return cv2.morphologyEx(np.where(img.min(axis=2) < 248, 255, 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    enveloppe = mode == 'boite' and t not in DE_FACE | VALISE; m = masque(img, FOND.get(t, 25 if enveloppe else 7))
    if m is not None and enveloppe:  # une boîte n'a pas de creux : son enveloppe rend les coins clairs pris pour du fond
        c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(m, [cv2.convexHull(max(c, key=cv2.contourArea))], -1, 255, -1)
    if t in VALISE:
        n, lab, st, _ = cv2.connectedComponentsWithStats(np.where((img.min(axis=2) >= 240) & (m > 0), 255, 0).astype(np.uint8))
        if n > 1: m[lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])] = 0
    return m


def de_face(img, m):
    # Les coins blancs (la languette du haut est un peu plus étroite) prennent la couleur du bord de la boîte, ligne par ligne
    x, y, w, h = cv2.boundingRect(m); im = img[y:y + h, x:x + w].copy(); plein = m[y:y + h, x:x + w] > 0
    for l, c in zip(im, plein):
        k = np.flatnonzero(c)
        if not len(k): continue
        g, d = k[0], k[-1]
        if g > 2: l[:g + 3] = l[min(g + 4, d)]
        if d < w - 3: l[d - 2:] = l[max(d - 4, g)]
    return cv2.resize(im, (max(8, round(w * H / h)), H), interpolation=cv2.INTER_AREA), {'ra': round(w / h, 3)}


def rogner(im):
    # Le filet clair laissé par le fond blanc sur les bords d'un booster : 8 pixels au plus, et rien si le booster est lui-même blanc
    clair = (im.max(2).astype(int) - im.min(2) < 26) & (im.min(2) > 120)
    for _ in range(4):
        k = next((i for i in range(9) if clair[20:-20, i].mean() < .8), 0); im, clair = np.rot90(im[:, k:]), np.rot90(clair[:, k:])
    return np.ascontiguousarray(im)


def image(a):
    """Fabrique salle3d/boites/<produit>.webp et rend sa ligne dans index.json."""
    _, t, mode = a; src = f'{CACHE}/photos/{t}.jpg'
    if t in SANS_OMBRE:
        x0, y0, x1, y1 = SANS_OMBRE[t]; r = cv2.resize(cv2.imread(src)[y0:y1, x0:x1], (round((x1 - x0) * H / (y1 - y0)), H), interpolation=cv2.INTER_AREA), {'ra': round((x1 - x0) / (y1 - y0), 3)}
    elif t in COUVERCLE:
        ra, q = COUVERCLE[t]; w = round(H * ra); droit = cv2.getPerspectiveTransform(np.float32(q), np.float32([(0, 0), (w, 0), (w, H), (0, H)]))
        r = cv2.warpPerspective(cv2.imread(src), droit, (w, H), flags=cv2.INTER_CUBIC), {'ra': ra}
    elif mode == 'plat':
        r = plat(cv2.imread(src), H)
        if r: im = rogner(r[0]); r = cv2.resize(im, (round(im.shape[1] * H / im.shape[0]), H), interpolation=cv2.INTER_CUBIC), {'ra': round(im.shape[1] / im.shape[0], 3)}
    else:
        img = cv2.imread(src); m = None if img is None else contour(img, t, mode); r = None if m is None else de_face(img, m) if t in DE_FACE else detourer(img, m, H, 0 if t in CONTOUR or t in ENTIERE else 8, convexe=mode == 'boite' and t not in VALISE | ETALE | set(CONTOUR))
    if not r: return None
    im, r = r; nom = f'{t}' + ('d' if r.get('decoupe') else ''); cv2.imwrite(os.path.join(SORTIE, nom + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 76])
    return [nom, r['ra'], 0, 'd' if r.get('decoupe') else 'p' if mode == 'plat' else 'b'] + ([r['pli']] if r.get('pli') else [])


def catalogue():
    os.makedirs(CACHE + '/tcg85', exist_ok=True); telecharger('https://tcgcsv.com/tcgplayer/85/groups', CACHE + '/groups85.json')
    for x in json.load(open(CACHE + '/groups85.json'))['results']:
        p = f"{CACHE}/tcg85/{x['groupId']}.json"
        if not telecharger(f"https://tcgcsv.com/tcgplayer/85/{x['groupId']}/products", p): continue
        for q in json.load(open(p))['results']:
            # ni les cartes à l'unité, ni les produits sans photo (leur adresse mène à une image « pas de photo »)
            if q.get('imageCount') and not {e['name'] for e in q.get('extendedData', [])} & {'Number', 'Rarity'}: yield q['productId'], q['name']


def relier(produits, d):
    items = {it[0]: it for it in d['items']}; noms = {it[1].strip().lower(): it[0] for it in d['items']}; photo = dict(produits); par_autres = {t: cm for cm, t in AUTRES.items()}; res = {}; seuls = []
    for t, nom in photo.items():
        if t in FAUSSES: continue
        m = re.fullmatch(r'(.+?)( Deluxe)?(?: High Class)? Booster (Box|Pack)(?: \((?:1st Edition|291 Yen)\))?', nom)
        cm = par_autres.get(t) or (m and noms.get((NOMS.get(m[1], m[1]) + (m[2] or '') + ' Booster' + (' Box' if m[3] == 'Box' else '')).lower()))
        if cm and cm not in res: res[cm] = t
        else: seuls.append(f'{nom} ({t})')
    return res, seuls, items, photo


if __name__ == '__main__':
    d = json.load(open(os.path.join(ICI, 'data', 'sealed.json'), encoding='utf-8')); res, seuls, items, photo = relier(catalogue(), d)
    print(len(res), 'produits japonais reliés ; sans correspondance :', '; '.join(seuls)); absents = set(AUTRES) - set(res)
    if absents: print('plus au catalogue, ou plus dans data/sealed.json :', sorted(absents))
    if '--essai' in sys.argv:
        for cm, t in sorted(res.items()): print(cm, '|', items[cm][1], '|', t, '|', photo[t], '' if len(items[cm]) > 8 and items[cm][8] else '| PAS MARQUÉ ASIE')
        sys.exit()
    f = os.path.join(SORTIE, 'index.json'); ix = json.load(open(f, encoding='utf-8')); avant = len(ix['p']); os.makedirs(CACHE + '/photos', exist_ok=True); faire = []
    for cm, t in sorted(res.items()):
        if telecharger(f'https://tcgplayer-cdn.tcgplayer.com/product/{t}_in_1000x1000.jpg', f'{CACHE}/photos/{t}.jpg'): faire.append((cm, t, mode_de(*items[cm][1:3])))
        else: print('photo absente', t, items[cm][1])
    with ProcessPoolExecutor() as e: lignes = list(e.map(image, faire))
    for (cm, t, _), v in zip(faire, lignes):
        if v: ix['p'][str(cm)] = v
        else: print('photo illisible', t, items[cm][1])
    json.dump(ix, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(avant, '->', len(ix['p']), 'produits avec leur photo')
