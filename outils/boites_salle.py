# CallIt! · Vraies boîtes de la salle 3D (4/12/2026, fil « Mettre les vraies boîtes dans la salle 3D »).
# Décision du 4/12 : les boîtes prennent les photos des produits (catalogue TCGplayer, recopié chaque jour par tcgcsv.com),
# refaites en 3D ; on retire si un ayant droit le demande (salle3d/boites/index.json : "actif": false, ou supprimer le dossier).
# Étapes : 1) catalogue des produits scellés Pokémon (tcgcsv.com) ; 2) correspondance avec data/sealed.json (noms Cardmarket) ;
# 3) photos (tcgplayer-cdn.tcgplayer.com, 1000 px) ; 4) l'avant de chaque boîte redressé, suivi de son côté, ou la photo sans son fond ;
# 5) salle3d/boites/<image>.webp et index.json { actif, p: { <produit Cardmarket>: [<image>, ra, rc, mode] } }.
# Les cinq boîtes de figurines chinoises (858270, 883477, 899777, 903876, 911094) ne sont pas chez TCGplayer : photo du produit reprise de la fiche
#    d'une boutique (Total Cards, TCGHobby) et détourée à part le 26/12/2026. Ne pas les refaire avec cet outil.
# Lancer : python3 outils/boites_salle.py [--essai] [--paires] [--refaire n°,n° | europe] [--cache dossier]   (opencv-python-headless et
# numpy), puis outils/boites_japon.py : les produits japonais ont leur propre catalogue. --essai : la liste des changements, sans rien écrire.
# --paires : seulement les corrections de PAIRES, sans chercher de photo pour les autres produits. --refaire 488309,712959 : redécoupe ces
# photos (numéros TCGplayer), après avoir complété les listes « photos classées à l'œil » ; --refaire europe : toutes, quand la découpe
# elle-même change (une minute, sauf les couvercles de mini tins).
# Une photo déjà choisie ne change plus toute seule (25/12/2026) : ce script corrige les PAIRES vérifiées à l'œil et complète les produits
# sans photo. Une photo ne sert qu'à un produit : si une autre boîte la porte déjà, il ne la reprend pas, il l'écrit « à vérifier ».
# Regarder chaque nouvelle photo avant de la publier : une image fausse est pire qu'une image absente.
import cv2, numpy as np, json, os, re, sys, subprocess, collections, time
from concurrent.futures import ProcessPoolExecutor
ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else '/tmp/boites-cache'
SORTIE = os.path.join(ICI, 'salle3d', 'boites')
H = 480

def telecharger(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0: return True
    r = subprocess.run(['curl', '-sS', '-f', '-m', '60', '-o', dest, url])
    time.sleep(.15)
    return r.returncode == 0

# ---------- 1) catalogue ----------
def catalogue():
    os.makedirs(CACHE + '/tcg', exist_ok=True)
    telecharger('https://tcgcsv.com/tcgplayer/3/groups', CACHE + '/groups.json')
    out = []
    for x in json.load(open(CACHE + '/groups.json'))['results']:
        p = f"{CACHE}/tcg/{x['groupId']}.json"
        if not telecharger(f"https://tcgcsv.com/tcgplayer/3/{x['groupId']}/products", p): continue
        for q in json.load(open(p))['results']:
            ext = {e['name'] for e in q.get('extendedData', [])}
            if 'Number' in ext or 'Rarity' in ext: continue   # une carte, pas un produit scellé
            out.append({'id': q['productId'], 'name': q['name'], 'group': x['name'], 'img': q.get('imageUrl', '')})
    return out

# ---------- 2) correspondance ----------
STOP={'pokemon','tcg','the','of','and','a','pack','packs','edition','set','tin','box'}
SYN=[(r'pok[eé]mon center','pkc'),(r'elite trainer box','etb'),(r'booster display|display box|booster box|\bdisplay\b','bbox'),(r'booster bundle','bbundle'),
     (r'sleeved booster','sleeved'),(r'3 ?pack blister|three pack blister|3-pack blister|triple pack','tripack'),(r'single pack blister|checklane blister|1 pack blister','blister1'),
     (r'build (?:&|and) battle','bnb'),(r'theme deck','themedeck'),(r'booster pack|\bbooster\b','booster'),(r'mini tin','minitin'),(r'\btins?\b','tin'),
     (r'scarlet (?:&|and) violet','sv'),(r'sword (?:&|and) shield','swsh'),(r'sun (?:&|and) moon','sm'),(r'black (?:&|and) white','bw'),(r'heartgold (?:&|and) soulsilver','hgss'),(r'1st edition','first'),(r'unlimited','unl')]
TYPES=['etb','bbox','bbundle','sleeved','tripack','blister1','bnb','themedeck','booster','minitin','tin','case']
def toks(s):
    s=s.lower().replace('’',"'")
    for a,b in SYN: s=re.sub(a,' '+b+' ',s)
    s=re.sub(r"[^a-z0-9]+",' ',s)
    return [w for w in s.split() if w not in STOP]
def typ(tk):
    for x in TYPES:
        if x in tk: return x
    return 'autre'
def grp(g):
    g=re.sub(r'^(SV\d*[a-z]*|SWSH\d*|SM\d*|XY\d*|ME\d*|BW\d*|DP\d*|HGSS\d*|EX|Base)\s*[-:]\s*','',g,flags=re.I); return set(toks(g))

# Gem Pack 1 à 7 (Chine) : absents de TCGplayer, sachets pris sur pokemon.cn le 25/12/2026 (9000001.webp à 9000007.webp, déjà dans SORTIE)
GEM_PACK = {804854: 1, 821703: 2, 845909: 3, 866296: 4, 880327: 5, 898584: 6, 918512: 7}

# Paires vérifiées à l'œil : { produit Cardmarket : produit TCGplayer }, None = pas de bonne photo au catalogue, donc pas de photo.
# 25/12/2026 : « Oui, et vérifie les boîtes d'Europe ». Le nom le plus proche donnait à 127 produits la photo d'une autre boîte.
PAIRES = {
    # Tins : en Europe elles sont octogonales, aux États-Unis larges. Cardmarket précise « (US Version) », TCGplayer « (International Version) »
    606786: 270153, 606787: 270151, 606788: 270152, 653670: 262971, 653671: 262969, 653672: 262970,  # V Heroes
    683019: 475631, 683020: 475633, 683021: 475632, 699801: 475628, 699804: 475630, 699808: 475629,  # Crown Zenith
    745555: 528063, 750587: 528060, 750590: 528059, 745556: 528056,  # Paldean Fates
    720137: 504332, 720138: 504435, 720140: 504442, 803376: 504330, 803381: 504431, 803383: 504438,  # Paldea Partners
    810406: 633082, 810408: 633083, 810410: 628094, 810407: 616292, 810409: 616293, 810411: 616291,  # Azure Legends
    832232: 649200, 832234: 649199, 832236: 649197, 832233: 649193, 832235: 649194, 832237: 649195,  # Team Rocket
    761003: 549433, 761005: 549432, 775985: 562354,  # Paradox Clash, Paradox Destinies
    433954: 282887, 433959: 282886, 433964: 282885, 565252: 282887, 565250: 282886, 565247: 282885,  # Galar Partners, pleines et vides
    465959: 279257, 465964: 279258, 565244: 279257, 565242: 279258,  # Legends of Galar
    496270: 256830, 496275: 256831, 496265: 256832, 565221: 256830, 565220: 256831, 565222: 256832,  # V Powers
    547841: 238637, 547846: 238638, 565215: 238637, 565216: 238638,  # V Strikers
    574579: 251988, 574580: 251987, 669613: 281988, 669614: 281990, 669615: 281989,  # Celebrations, Hidden Potential
    894469: 702498, 894470: 702496, 894472: 702497, 895745: 704150, 895746: 704149,  # Ascended Heroes, 30ᵉ anniversaire
    703203: 497389, 703205: 497390, 703204: 497388, 703206: 497387,  # Paldea Legends : ici, c'est TCGplayer qui inverse les deux formes
    # Mini tins, displays et blisters : le bon Pokémon
    895570: 704184, 834807: 649397, 606661: 262638, 606662: 262640, 606663: 262641, 606664: 262639, 606665: 262642, 862169: 253839,
    764115: 544182, 784961: 599942, 784962: 599943, 806209: 617015, 585823: 739089, 585825: 739090, 585918: 190325,
    709523: 497853, 709524: 497856, 766689: 549452, 766690: 549453, 926228: 562107,
    # ETB, coffrets et decks
    568794: 242434, 568795: 242443, 568796: 245376, 568797: 245352, 286512: 488309, 286513: 488310, 286803: 97728, 393952: 198526, 393957: 198527,
    496280: 712959, 612035: 637464, 670805: 637417, 574024: 253396, 833705: 666512, 295678: 129895, 287082: 714416,
    782235: 596518, 296838: 133808, 286986: 91612, 294703: 125731,  # Tyranocif ex 2024 et 2017, Dracaufeu EX 2014 et 2016
    # Rien au catalogue : tins d'avant 2010, premiers decks, coffrets jamais vendus aux États-Unis, displays et lots
    286863: None, 286875: None, 286876: None, 286877: None, 286899: None, 286907: None, 286909: None, 286519: None, 286522: None, 286981: None,
    287074: None, 289036: None, 361536: None, 488249: None, 691585: None, 853902: None, 853903: None, 853904: None, 800888: None,
    290089: None, 319730: None, 729190: None,  # au catalogue, un logo seul ou l'image « pas de photo »
    489264: None, 810415: None, 855677: None, 903947: None, 882851: None, 922971: None, 922972: None, 565750: None, 695988: None,
}

# Ce qui ne se confond jamais, même quand les noms se ressemblent : Pokémon Center, 1re édition, carton de plusieurs boîtes, tin ou coffret
def marques(n): return [bool(re.search(m, n, re.I)) for m in (r'pok[eé]mon center', r'1st edition', r'\bcase\b', r'\btins?\b|\bchest\b')]

# Un produit d'Asie (neuvième case, outils/scelles_asie.py) prenait la photo d'un produit anglais au nom proche : « The Glory of Team Rocket »
# montrait le booster Team Rocket de 2000 (14 produits, 25/12/2026). Seuls « Pikachu World » et « 10th Movie » sont vraiment dans ce catalogue.
def asie(it): return len(it) > 8 and it[8] and not re.search(r'^Pikachu World|^10th Movie', it[1])
def correspondances(t, d):
    TT = []
    for x in t:
        if not x['img']: continue
        n = x['name']
        if re.search(r'code card|empty|(?:bundle|set) of \d', n, re.I): continue   # « Set of 2 » : plusieurs boîtes côte à côte
        europe = bool(re.search(r'\binternational\b', n, re.I)); n = re.sub(r'\binternational(?: version| edition)?\b', '', n, flags=re.I)
        main = re.sub(r'\[[^\]]*\]|\([^)]*\)', '', n); tk = toks(n); tm = set(toks(main)) - {'unl'}
        TT.append((set(tk), typ(tk), grp(x['group']), x, tm, europe, marques(n)))
    by = collections.defaultdict(list)
    for e in TT: by[e[1]].append(e)
    res = {}
    for it in d['items']:
        pid, name, ci = it[0], it[1], it[2]
        if re.search(r'japan|korean|chinese|\(jp\)|thai|indonesian', name, re.I): continue
        if asie(it): continue
        us = bool(re.search(r'\bus version\b', name, re.I))
        tk = toks(re.sub(r'\((?:us|eu) version\)', '', name, flags=re.I)); s = set(tk); ty = typ(tk); best = None; bs = (0, 0); mq = marques(name)
        for ts, tty, gs, x, tm, europe, mt in by.get(ty, []):
            full = ts | gs; inter = len(s & full)
            if not inter: continue
            if mt != mq or us and europe: continue
            sc = inter / (inter + len(s - full) + 0.6 * (len(tm - s) + 0.3 * len((ts - tm) - s - {'unl'})))
            if (sc, europe) > bs: bs, best = (sc, europe), x   # à nom égal, la forme vendue en Europe
        if best and bs[0] >= 0.7: res[pid] = best['id']
    return res

# ---------- 4) faces ----------
def masque(img, blanc=7):
    # le fond : la zone presque blanche reliée aux bords de la photo (une boîte blanche garde son liseré gris)
    d = 255 - img.min(axis=2).astype(np.int16)
    proche = (d <= blanc).astype(np.uint8)
    h, w = proche.shape; fond = np.zeros((h + 2, w + 2), np.uint8); m = 1 - proche
    pl = proche.copy() * 255
    for y, x in ((0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1), (0, w // 2), (h - 1, w // 2), (h // 2, 0), (h // 2, w - 1)):
        if pl[y, x] == 255: cv2.floodFill(pl, fond, (x, y), 128)
    m = (pl != 128).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2: return None
    k = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]); m = (lab == k).astype(np.uint8) * 255
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); m[:] = 0; cv2.drawContours(m, [max(c, key=cv2.contourArea)], -1, 255, -1)
    return m
def poly(m):
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); h = cv2.convexHull(max(c, key=cv2.contourArea))
    per = cv2.arcLength(h, True)
    for eps in np.linspace(.004, .06, 40):
        p = cv2.approxPolyDP(h, eps * per, True).reshape(-1, 2)
        if len(p) <= 6: return p.astype(np.float32), cv2.contourArea(h)
    return None, 0
def ordre4(q):
    s = q.sum(1); d = q[:, 1] - q[:, 0]
    return np.array([q[np.argmin(s)], q[np.argmin(d)], q[np.argmax(s)], q[np.argmax(d)]], np.float32)  # hg, hd, bd, bg
def redresse(img, q, w, h):
    M = cv2.getPerspectiveTransform(q, np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32))
    return cv2.warpPerspective(img, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def L(a, b): return float(np.hypot(*(a - b)))
def proportions(q): return round((L(q[0], q[1]) + L(q[3], q[2])) / (L(q[0], q[3]) + L(q[1], q[2])), 3)   # largeur sur hauteur
# ---------- le bord des photos ----------
# 25/12/2026 : « des contours blancs un peu chelous ». Autour d'une boîte, la photo du catalogue se mélange au fond blanc sur quelques
# pixels (et sur huit dans les vieilles photos très compressées) : sur un écran sombre, cela faisait un filet blanc en dents de scie.
def disque(n): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1, 2 * n + 1))
def contour_net(img, m, fond=8):
    # le contour recule tant qu'il est presque blanc, de « fond » pixels au plus ; les creux étroits ou peu profonds se rebouchent (motif blanc
    # d'une boîte), et la ligne est lissée
    pale = cv2.medianBlur(img, 3).min(2) > 225; p = (m > 0).astype(np.uint8); carre, croix = np.ones((3, 3), np.uint8), disque(1)
    for i in range(fond):
        b = (p > 0) & (cv2.erode(p, croix if i % 2 else carre, borderType=cv2.BORDER_CONSTANT, borderValue=0) == 0) & pale
        if not b.any(): break
        p[b] = 0
    p = cv2.morphologyEx(p, cv2.MORPH_OPEN, croix); n, lab, st, _ = cv2.connectedComponentsWithStats(p)
    if n < 2: return m
    g = st[1:, cv2.CC_STAT_AREA]; p = np.isin(lab, 1 + np.where(g > .004 * g.max())[0]).astype(np.uint8)
    p = cv2.morphologyEx(cv2.copyMakeBorder(p, 30, 30, 30, 30, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, disque(10))[30:-30, 30:-30] & (m > 0).astype(np.uint8)
    for c in cv2.findContours(p, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        d = cv2.convexityDefects(c, cv2.convexHull(c, returnPoints=False)) if len(c) > 50 else None
        for i, j, _, prof in ([] if d is None else d.reshape(-1, 4)):
            if prof / 256 < .008 * max(p.shape): cv2.fillPoly(p, [c[i:j + 1] if i < j else np.vstack([c[i:], c[:j + 1]])], 1)
    s = 1.2 * max(1, max(p.shape) / 1000); return (cv2.GaussianBlur(p * 255, (0, 0), s) > 127).astype(np.uint8) * 255
def sans_filet(img, p, k=3):
    # la photo dont le fond et les k derniers pixels du bord ont pris la couleur de la boîte juste à côté
    dedans = cv2.erode(p, disque(k), borderType=cv2.BORDER_CONSTANT, borderValue=0) > 0
    if not dedans.any(): return img
    lab = cv2.distanceTransformWithLabels((~dedans).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
    teinte = np.zeros((lab.max() + 1, 3), np.uint8); teinte[lab[dedans]] = cv2.medianBlur(img, 3)[dedans]; r = teinte[lab]; r[dedans] = img[dedans]; return r
# ---------- boîtes : l'avant bien droit ----------
# 25/12/2026 : « des contours blancs un peu chelous… la tranche qui est montrée… c'est laid ». Le catalogue photographie presque
# toutes les boîtes de trois quarts. Une découpe droite laissait des coins blancs et prenait souvent le côté, ou une moitié de la boîte, pour
# l'avant. On cherche donc les quatre vrais coins de l'avant et on le redresse ; si on n'est pas sûr, la photo entière, sans son fond.
def ajuster(xs, ys):
    # la droite y = a x + b, sans se laisser tirer par les points à l'écart, et la part des points qui la suivent
    xs, ys = np.asarray(xs, float), np.asarray(ys, float); k = np.ones(len(xs), bool)
    for _ in range(4):
        if k.sum() < 6: return None
        c = np.polyfit(xs[k], ys[k], 1); e = np.abs(np.polyval(c, xs) - ys); k = e < max(1.2, 2.2 * np.median(e[k]))
    return c, k.mean()
def croise(v, h):   # le bord presque vertical x = v0 y + v1 et le bord presque horizontal y = h0 x + h1
    x = (v[0] * h[1] + v[1]) / (1 - v[0] * h[0]); return np.array([x, h[0] * x + h[1]])
def contraste(g, P, Q, marge):
    # le long de P-Q : la force moyenne du contraste, et la part du trajet où il y en a
    n = max(20, int(L(P, Q))); t = np.linspace(marge, 1 - marge, n); X, Y = P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t
    v = cv2.remap(g, np.clip(X, 0, g.shape[1] - 1).astype(np.float32)[None], np.clip(Y, 0, g.shape[0] - 1).astype(np.float32)[None], cv2.INTER_LINEAR)[0]
    return float(np.minimum(v, 120).mean()), float((v > 25).mean())
def trois_quarts(img, m):
    # { av, co : les coins de l'avant et du côté ; ra, rc : leurs vraies proportions ; sur : 1 si tout concorde }, None si la boîte est de face
    hm, wm = m.shape; c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    e = np.zeros_like(m); cv2.drawContours(e, [cv2.convexHull(max(c, key=cv2.contourArea))], -1, 255, -1); x, y, w, h = cv2.boundingRect(e)
    ys, xs = np.arange(y, y + h), np.arange(x, x + w); li, co = e[y:y + h] > 0, e[:, x:x + w] > 0
    xg, xd = li.argmax(1) * 1., wm - 1. - li[:, ::-1].argmax(1); bas = hm - 1. - co[::-1].argmax(0)
    # Les quatre bords du dehors. Le coin le plus proche de l'appareil est le point le plus bas : l'avant est du côté le plus large
    z = (ys > y + .25 * h) & (ys < y + .75 * h); G, D = ajuster(ys[z], xg[z]), ajuster(ys[z], xd[z])
    xb = xs[int(np.median(np.where(bas >= bas.max() - 1)[0]))]; pg, pd = (xb - x) / w, (x + w - xb) / w
    if not G or not D or min(pg, pd) < .05: return None
    gauche = pg < pd   # le côté est à gauche
    a, b = (xs > x + .06 * w) & (xs < xb - .05 * w * min(1, pg * 3)), (xs < x + w - .06 * w) & (xs > xb + .05 * w * min(1, pd * 3))
    Fg, Fd = ajuster(xs[a], bas[a]) if a.sum() > 8 else None, ajuster(xs[b], bas[b]) if b.sum() > 8 else None
    if not Fg or not Fd: return None
    G, D, Fg, Fd = G[0], D[0], Fg[0], Fd[0]; n = (Fd[1] - Fg[1]) / (Fg[0] - Fd[0]) if abs(Fg[0] - Fd[0]) > .02 else xb
    N, Bg, Bd = np.array([n, np.polyval(Fg, n)]), croise(G, Fg), croise(D, Fd)
    def sommet(c, bord): i = np.where(np.abs(np.polyval(c, ys) - bord) < max(3, .013 * w))[0][0]; return np.array([bord[i], float(ys[i])])
    Hg, Hd = sommet(G, xg), sommet(D, xd)
    # L'arête entre le côté et l'avant : elle part du coin le plus proche vers le point de fuite des bords, et suit un contraste de la photo
    lab = cv2.cvtColor(cv2.GaussianBlur(img, (0, 0), 1.2), cv2.COLOR_BGR2LAB).astype(np.float32)
    gx, gy = (np.minimum(np.abs(cv2.Sobel(lab, cv2.CV_32F, i, 1 - i, ksize=3)).sum(2), 260) for i in (1, 0))
    den = G[0] - D[0]; yv = (D[1] - G[1]) / den if abs(den) > 1e-4 else 1e6; pente = (N[0] - np.polyval(G, yv)) / (N[1] - yv) if abs(N[1] - yv) > 1 else 0
    yt = min(Hg[1], Hd[1]) + .1 * h; arete = None
    for dn in np.arange(-6, 6.1, 1.5):
        for ds in np.arange(-.05, .0501, .0025):
            s = pente + ds; v, part = contraste(gx, np.array([N[0] + dn, N[1]]), np.array([N[0] + dn + s * (yt - N[1]), yt]), .03); v -= abs(ds) * 160 + abs(dn) * .8
            if arete is None or v > arete[0]: arete = (v, part, s, dn)
    V = (arete[2], N[0] + arete[3] - arete[2] * N[1]); F, S = (Fd, Fg) if gauche else (Fg, Fd); Nb = croise(V, F)
    # Le haut de l'avant : la droite la plus nette qui part du coin du dehors
    E = Hd if gauche else Hg; haut = None
    for de in np.arange(-1.5, .021 * h, 1.5):
        for p in np.arange(-.30, .3001, .004):
            Q = croise(V, (p, E[1] + de - p * E[0]))
            if not y - 3 < Q[1] < y + .30 * h: continue
            v, part = contraste(gy, Q, np.array([E[0], E[1] + de]), .05); v -= max(0, de) * .6
            if haut is None or v > haut[0]: haut = (v, part, de, Q)
    if haut is None: return None
    T, E = haut[3], np.array([E[0], E[1] + haut[2]])
    av = np.array([T, E, Bd, Nb] if gauche else [E, T, Nb, Bg], np.float32); cot = np.array([Hg, T, Nb, Bg] if gauche else [T, Hd, Bd, Nb], np.float32)
    # Les pentes du bas disent de combien la boîte est tournée : les largeurs vues en biais retrouvent leur vraie mesure
    th = np.arctan(np.sqrt(abs(F[0]) / max(1e-3, abs(S[0])))); ra, rc = proportions(av) / np.cos(th), proportions(cot) / max(.25, np.sin(th))
    return {'av': av, 'co': cot, 'ra': round(float(ra), 3), 'rc': round(float(rc), 3), 'sur': int(arete[1] >= .5 and haut[1] >= .6 and 10 <= np.degrees(th) <= 50 and .4 <= ra <= 2.4 and min(pg, pd) >= .07)}
def silhouette(img, blanc=9, tout=False):
    # tout ce qui n'est pas le fond, relié aux bords de la photo : le plus gros morceau et ceux de la même colonne (le haut
    # d'une display ; pas la pastille « x6 » à côté), ou tous ; et la part de l'enveloppe qu'ils remplissent
    p = cv2.copyMakeBorder((255 - img.min(2) <= blanc).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1); cv2.floodFill(p, None, (0, 0), 2)
    m = cv2.morphologyEx((p != 2).astype(np.uint8)[1:-1, 1:-1], cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2: return None, 0
    x, _, w, _, g = st[1:].T; k = np.argmax(g); milieu = x + w / 2; m = np.isin(lab, 1 + np.where((g > .004 * g[k]) & (tout | (milieu > x[k]) & (milieu < x[k] + w[k])))[0]).astype(np.uint8)
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(m, c, -1, 1, -1)
    return m, m.sum() / max(1, cv2.contourArea(cv2.convexHull(np.vstack(c))))
def quatre_bords(m):
    # une boîte prise de face : ses quatre coins si ses bords sont droits, None si elle a une languette, un arrondi, un contenu qui dépasse
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); e = cv2.convexHull(np.vstack(c)); aire = cv2.contourArea(e); x, y, w, h = cv2.boundingRect(e); hm, wm = m.shape
    p = np.zeros_like(m); cv2.fillConvexPoly(p, e, 1); ys, xs = np.arange(y + int(.12 * h), y + int(.88 * h)), np.arange(x + int(.12 * w), x + int(.88 * w)); li, co = p[ys] > 0, p[:, xs] > 0
    b = [ajuster(ys, li.argmax(1)), ajuster(ys, wm - 1 - li[:, ::-1].argmax(1)), ajuster(xs, co.argmax(0)), ajuster(xs, hm - 1 - co[::-1].argmax(0))]
    if not all(b) or min(v[1] for v in b) < .8: return None
    G, D, T, B = (v[0] for v in b); q = np.array([croise(G, T), croise(D, T), croise(D, B), croise(G, B)], np.float32)
    return q if .97 * aire < cv2.contourArea(q) < 1.007 * aire else None
def enveloppe(m):
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); e = np.zeros_like(m); cv2.fillConvexPoly(e, cv2.convexHull(np.vstack(c)), 255); return e
def bord_net(img, m): return sans_filet(img, enveloppe(contour_net(img, enveloppe(m))))   # une boîte vue de face : ses coins blancs prennent sa couleur
def sans_creux(img, p):
    # les creux du contour : du carton blanc pris pour du fond (jamais tout à fait blanc), à rendre à la boîte, ou vraiment le fond
    creux = cv2.morphologyEx(((enveloppe(p) > 0) & (p == 0)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); fond = img.min(2) >= 254; r = p.copy()
    n, lab = cv2.connectedComponents(creux, connectivity=4)
    for i in range(1, n):
        z = lab == i; d = cv2.erode(z.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        if d.sum() < 13 or fond[d].mean() < .4: r[z] = 255
    return r
def boite(img, t, H=480):
    # l'avant redressé suivi du côté (ra, rc : largeur de chacun sur la hauteur), l'avant seul, ou la photo entière sans son fond
    if t in COINS: ra, q = COINS[t]; return redresse(img, np.float32(q), round(H * ra), H), {'ra': ra}
    m = masque(img); r = trois_quarts(img, m) if m is not None and t not in ENTIERE else None
    if r and (r['sur'] or t in AVANT):
        ra, rc = LARGEUR.get(t, r['ra']), r['rc']; net = bord_net(img, m)
        return np.hstack([redresse(net, r['av'], round(H * ra), H), redresse(net, r['co'], max(24, round(H * rc)), H)]), {'ra': ra, 'rc': rc}
    m, plein = silhouette(img, tout=t in ETALE)
    if m is None: return None
    q = quatre_bords(m) if plein > .93 and t not in DETOUREE else None
    if q is None: return decouper(img, m * 255, t, H, t not in CREUX)
    ra = proportions(q); return redresse(bord_net(img, m), q, round(H * ra), H), {'ra': ra}
def plat(img, H=480):
    # booster ou blister pris de face : son rectangle
    m = None if img is None else masque(img); p, aire = (None, 0) if m is None else poly(m)
    if p is None or aire < .15 * m.size: return None
    x, y, w, h = cv2.boundingRect(m); q = ordre4(p) if len(p) == 4 else np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], np.float32)
    ra = proportions(q); return redresse(bord_net(img, m), q, round(H * ra), H), {'ra': ra}
# photo détourée prise de trois quarts (display ouvert) : le bas de la boîte monte vers les côtés à cause de la perspective, et debout
# dans la salle elle a l'air penchée. On cherche le coin avant (le point le plus bas), on redresse chaque partie (le bas devient
# horizontal) et on renvoie où plier : la partie étroite est le côté de la boîte, la salle la replie vers l'arrière.
def plier(im):
    a = im[:, :, 3]; h, w = a.shape; xs = np.arange(w)
    plein = (a > 128).sum(0) > .2 * h
    bas = np.where(plein, h - 1 - np.argmax((a[::-1] > 128), 0), -1).astype(float)
    ok = np.where(bas >= 0)[0]
    if len(ok) < 20: return im, 0
    x0, x1 = ok[0] + int(.04 * w), ok[-1] - int(.04 * w)
    if x1 - x0 < 20 or bas[x0:x1].max() - bas[x0:x1].min() < .015 * h: return im, 0
    m = bas[x0:x1].max(); xc = int(np.median(np.where(bas[x0:x1] >= m - 1)[0])) + x0
    def droite(u, v):
        c = [x for x in range(u, v) if bas[x] >= 0]
        return np.polyfit(c, bas[c], 1) if len(c) >= 6 else None
    f = xc / w; pli = 0
    if .06 < f < .94:
        g, d = droite(x0, xc - 1), droite(xc + 2, x1)
        etroit = min(xc - x0, x1 - xc) / max(1, x1 - x0)
        if g is not None and d is not None and etroit < .4 and g[0] > .03 and d[0] < -.03:
            T = bas[xc]; dec = np.where(xs < xc, T - np.polyval(g, xs), T - np.polyval(d, xs)); pli = round(f if xc - x0 < x1 - xc else -f, 3)
        else: return im, 0
    else:
        l = droite(x0, x1)
        if l is None or abs(l[0]) < .02: return im, 0
        T = max(np.polyval(l, x0), np.polyval(l, x1)); dec = T - np.polyval(l, xs)
    if dec.max() > .2 * h: return im, 0   # prise de trop haut : redressée, elle se déforme en toit pointu
    dec = np.clip(np.round(dec), 0, h - 1).astype(int); out = np.zeros_like(im)
    for x in range(w):
        k = dec[x]
        if k: out[k:, x] = im[:h - k, x]
        else: out[:, x] = im[:, x]
    return out, pli
# ---------- photos classées à l'œil (numéros TCGplayer) ----------
# L'avant est bien trouvé, mais la mesure hésite : on le garde quand même
AVANT = {
    709036,     186984, 206302, 221752, 228805, 228806, 229173, 233354, 245732, 264758, 477286, 603323, 648365, 704143,
}
# Elle se trompe : coffret ouvert, lot, boîte vue de face ou d'en haut. La photo entière, sans son fond
ENTIERE = {
    97728, 97754, 98627, 117479, 149376, 264757, 630695,
    95284, 97779, 98317, 98614, 98619, 98639, 107106, 120700, 123439, 123447, 123448, 129895, 131734, 133775, 153081, 176942, 176943, 177529, 185242,
    205160, 206306, 206311, 209531, 210199, 210577, 215765, 215766, 222985, 226136, 232850, 232851, 232864, 232866, 232874, 232875, 240191, 240192,
    244727, 245139, 251217, 261779, 270717, 275842, 284930, 451097, 488299, 502004, 505942, 516647, 545404, 549454, 575706, 594896, 654567, 654593,
    672391, 714415,
}
# Valise à poignée, pile, contenu étalé : le fond se voit au travers, on ne le bouche pas
CREUX = {
    107106, 107107, 123447, 123448, 177864, 209531, 210197, 222985, 235284, 236263, 243722, 244727, 284930, 488776, 516647, 537418, 549454, 575706,
    654593,
}
# Pile de boîtes, contenu étalé : tous les morceaux, et la photo garde sa perspective (les autres sont redressées pour tenir debout dans la salle 3D)
ETALE = {107106, 107107, 123447, 123448, 210197, 235284, 236263, 243722, 488776, 575186}
# Boîte fermée ou tin sans aucun creux, dont le blanc se confond avec le fond : toute son enveloppe
CONVEXE = {
    97754, 97755, 97774, 98518, 98532, 98543, 98544, 98548, 98556, 98559, 98564, 98567, 98568, 98571, 98583, 98584, 98588, 98613, 98614, 98616,
    98622, 98639, 98943, 104379, 107599, 107610, 118795, 123432, 149378, 154717, 230400, 238637, 238638, 251986, 251989, 253839, 282886, 451118,
    451119, 451120, 502001, 502004, 502006, 502007, 544241, 549432, 549433, 551456, 562354, 562357, 594729, 609597, 616294, 630695, 698545, 704169,
    704187, 704188, 704192, 714415,
}
# Un morceau de carton blanc pris pour du fond, dans une boîte qui a aussi de vrais creux (languette, poignée) : le rendre à la boîte
CARTON = {
    175062: [(200, 100), (301, 70), (301, 281), (200, 292)], 175063: [(640, 300), (946, 200), (946, 888), (640, 920)], 282407: [(287, 466), (989, 294), (992, 383), (289, 591)],
    222985: [(30, 110), (455, 115), (462, 140), (462, 400), (440, 422), (175, 472), (133, 475), (100, 470), (40, 445), (12, 420), (8, 140)],
}
# Les quatre coins de l'avant relevés à la main (largeur sur hauteur, puis haut gauche, haut droit, bas droit, bas gauche)
COINS = {
    234499: (.717, [(10, 2), (710, 2), (710, 978), (10, 978)]), 600518: (.69, [(129, 43), (620, 22), (594, 737), (144, 836)]),
    543852: (.9, [(230, 155), (840, 124), (812, 773), (253, 891)]),
    # First Partner 1, 2 et 3 : l'avant sans la languette pour l'accrocher
    673436: (1.116, [(51, 82), (875, 157), (875, 924), (50, 998)]), 688712: (1.116, [(51, 81), (875, 157), (875, 924), (50, 998)]),
    695400: (1.116, [(0, 84), (999, 84), (999, 978), (0, 978)]),
}
# Boîte photographiée de trop près : ses proportions paraissent plus larges qu'elles ne sont (largeur sur hauteur)
LARGEUR = {630693: 1.07, 704143: 1.07, 709036: 1.07}
# Fond gris, ou bleuté : ce qui compte pour du fond (écart au blanc)
FOND = {181698: 45}
# Photos plein cadre : la boîte remplit toute la photo, il n'y a aucun fond à retirer. Sans cette liste, le détourage
# prend le blanc de la boîte pour du fond et l'efface (Collections Ultra-Premium du 30ᵉ : la tête de Pikachu disparaissait).
PLEIN_CADRE = {704190, 704191}
# Boîte au contour découpé (languette pour l'accrocher) : photo détourée, sinon ses coins restent blancs
DETOUREE = {97728, 107606, 125108, 131273, 206310, 253455}
# Boîte blanche sur fond blanc : le détourage mangeait le carton, contour relevé à la main sur la photo du catalogue (30ᵉ anniversaire)
TIN_30 = [(168, 10), (192, 0), (571, 0), (595, 10), (752, 166), (762, 190), (762, 790), (753, 814), (599, 989), (576, 999), (187, 999), (164, 989), (9, 814), (0, 790), (0, 190), (10, 166)]
TIN_ENJEUX = [(49, 6), (66, 1), (133, 1), (151, 6), (197, 60), (199, 66), (199, 214), (196, 221), (148, 273), (52, 273), (4, 221), (0, 214), (0, 66), (3, 60)]
CONTOUR = {704149: TIN_30, 704150: TIN_30, 704186: [
    (0, 142), (108, 141), (158, 105), (170, 97), (147, 45), (148, 36), (160, 27), (180, 20), (245, 20), (264, 13), (281, 1), (297, 1), (313, 19), (360, 25), (398, 35),
    (399, 50), (389, 80), (388, 105), (410, 116), (432, 140), (529, 142), (529, 370), (556, 374), (582, 407), (600, 413), (640, 420), (690, 428), (715, 438), (735, 455),
    (748, 478), (752, 505), (752, 636), (776, 665), (771, 910), (180, 998), (15, 845), (10, 650), (6, 450), (2, 250)],
    # Boîtes d'Europe redressées le 25/12/2026
    206403: TIN_ENJEUX, 206404: TIN_ENJEUX, 206405: TIN_ENJEUX, 91594: [(15, 7), (187, 6), (191, 36), (188, 180), (19, 181), (9, 38)], 245522: [(2, 2), (997, 2), (997, 746), (2, 746)],
    245140: [(73, 171), (735, 109), (856, 134), (838, 527), (180, 678), (113, 597)], 623628: [(0, 0), (312, 0), (312, 246), (48, 281), (35, 258), (8, 205), (0, 166)],
    625583: [(0, 0), (657, 0), (657, 518), (101, 592), (74, 543), (17, 432), (0, 350)],
    513405: [(0, 461), (60, 446), (125, 424), (210, 398), (304, 370), (304, 87), (372, 84), (384, 70), (392, 30), (404, 14), (430, 4), (470, 0), (505, 6), (545, 16), (562, 40),
             (566, 70), (576, 82), (639, 85), (639, 420), (634, 640), (560, 702), (480, 768), (412, 832), (290, 815), (100, 790), (0, 781)],
    502005: [(0, 20), (75, 1), (899, 66), (899, 578), (75, 636), (0, 602)], 155062: [(8, 12), (31, 4), (606, 50), (606, 355), (31, 393), (8, 381)],
    189658: [(0, 8), (22, 0), (449, 36), (449, 346), (22, 388), (0, 383)], 145848: [(9, 40), (68, 8), (488, 47), (488, 664), (68, 726), (9, 680)],
    145849: [(9, 40), (68, 8), (488, 47), (488, 664), (68, 726), (9, 680)], 155596: [(97, 24), (147, 2), (503, 35), (503, 558), (147, 599), (97, 572)],
    232863: [(89, 34), (100, 31), (300, 31), (309, 34), (312, 60), (312, 350), (306, 360), (280, 369), (240, 373), (199, 374), (150, 372), (115, 366), (95, 358), (88, 350), (88, 60)],
    477289: [(53, 192), (61, 135), (94, 71), (158, 23), (231, 6), (303, 31), (360, 87), (395, 152), (400, 187), (448, 187), (448, 305), (561, 318), (602, 353), (606, 397),
             (666, 587), (666, 926), (182, 998), (5, 853), (2, 458), (42, 397), (42, 337), (53, 305), (2, 305), (2, 240)],
    622770: [(4, 58), (930, 1), (976, 8), (999, 18), (976, 541), (957, 551), (930, 557), (4, 498)],
    282401: [(147, 57), (770, 0), (790, 0), (896, 24), (872, 458), (245, 600), (180, 522)],
}
def detourer(img, m, H=480, fond=8, boucher=False, debout=True, convexe=False):
    x, y, bw, bh = cv2.boundingRect(m)
    if bh < H:   # petite photo : agrandie d'abord, pour que son contour reste lisse ; très compressée, son fond est sale sur deux fois plus de pixels
        k = H / bh; fond = round(fond * 2 * k); img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); m = (cv2.resize(m, img.shape[1::-1]) > 127).astype(np.uint8) * 255
    p = contour_net(img, enveloppe(m) if convexe else m, fond); p = enveloppe(p) if convexe else sans_creux(img, p) if boucher else p
    img = sans_filet(img, p); x, y, bw, bh = cv2.boundingRect(p); w = max(8, round(bw * H / bh))
    crop, a = (cv2.resize(i[y:y + bh, x:x + bw], (w, H), interpolation=cv2.INTER_AREA) for i in (img, p))
    brut = np.dstack([crop, cv2.GaussianBlur(a, (3, 3), 0)]); out, pli = plier(brut) if debout else (brut, 0)
    return out, {'ra': round(bw / bh, 3), 'decoupe': 1, 'pli': pli, 'relief': brut if pli else None}
def decouper(img, m, t, H=480, boucher=False):
    # une photo du catalogue sans son fond, avec ce qui a été relevé à la main pour elle
    if t in CONTOUR: return detourer(img, cv2.fillPoly(np.zeros(img.shape[:2], np.uint8), [np.array(CONTOUR[t], np.int32)], 255), H, 0)
    if t in CARTON: m = cv2.fillPoly(m.copy(), [np.array(CARTON[t], np.int32)], 255)
    return detourer(img, m, H, 8, boucher, t not in ETALE, t in CONVEXE)
def coins_pleins(im):
    # un couvercle a les coins arrondis : le fond blanc resté dans ses coins prend la couleur du métal
    h, w = im.shape[:2]; c = round(.17 * w); p = np.ones((h, w), np.uint8); blanc = ((im.min(2) > 205) & (im.max(2) - im.min(2) < 22)).astype(np.uint8)
    for ys, y in ((slice(0, c), 0), (slice(h - c, h), -1)):
        for xs, x in ((slice(0, c), 0), (slice(w - c, w), -1)):
            lab = cv2.connectedComponents(blanc[ys, xs], connectivity=4)[1]
            if lab[y, x]: p[ys, xs][lab == lab[y, x]] = 0
    return sans_filet(im, p, 4) if (p == 0).sum() > .003 * p.size else im
def couvercle(img, W=320, H=490):
    # mini tin : le couvercle, vu d'un peu au-dessus, redressé ; None si ce n'est pas une mini tin seule (un lot, un présentoir)
    clair = (cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) > 238) & (cv2.cvtColor(img, cv2.COLOR_BGR2HSV)[..., 1] < 18)
    m = cv2.morphologyEx((~clair).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not c: return None
    h = cv2.convexHull(max(c, key=cv2.contourArea)); per = cv2.arcLength(h, True)
    for eps in np.linspace(.01, .2, 60):
        q = cv2.approxPolyDP(h, eps * per, True)
        if len(q) == 4:
            q = ordre4(q.reshape(4, 2).astype(np.float32)); return coins_pleins(redresse(img, q, W, H)) if .45 < proportions(q) < .85 else None
# catégories de data/sealed.json : 0 booster, 1 display, 4 tin, 5 ETB, 6 coffret, 8 blister… ; displays, tins et boosters sous carton
# (« Sleeved », plus étroit au milieu) : la photo sans son fond
def mode_de(nom, ci):
    if ci == 0 and re.search(r'sleeved', nom, re.I): return 'decoupe'
    if ci in (0, 8): return 'plat'
    if ci == 4: return 'mini' if re.search(r'mini tin', nom, re.I) and not re.search(r'display|bundle|\d-pack', nom, re.I) else 'decoupe'
    if ci == 1: return 'boite' if re.search(r'bundle', nom, re.I) and not re.search(r'display', nom, re.I) else 'decoupe'
    return 'boite'

def fabriquer(t, nom, ci):
    # la photo du catalogue, découpée et rangée dans salle3d/boites ; rend la ligne du produit dans index.json, None si la photo manque
    src = f'{CACHE}/photos/{t}.jpg'; mode = mode_de(nom, ci); tin = [f'{t}t', .653, 0, 't']
    # 64 couvercles de mini tins ont été remplacés par une vue de face (PR #308) : un couvercle déjà là n'est pas refait
    if mode == 'mini' and os.path.exists(os.path.join(SORTIE, tin[0] + '.webp')): return tin
    img = cv2.imread(src) if telecharger(f'https://tcgplayer-cdn.tcgplayer.com/product/{t}_in_1000x1000.jpg', src) else None
    if img is None: return None
    im = couvercle(img) if mode == 'mini' else None
    if im is not None: v, qualite = tin, 86
    else:
        if t in CONTOUR: res = decouper(img, None, t, H)
        elif t in PLEIN_CADRE: ra = round(img.shape[1] / img.shape[0], 3); res = cv2.cvtColor(cv2.resize(img, (round(H * ra), H), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2BGRA), {'ra': ra, 'decoupe': 1}
        elif mode == 'plat': res = plat(img, H)
        elif mode == 'boite': res = boite(img, t, H)
        else: m, _ = silhouette(img, FOND.get(t, 9)); res = None if m is None else decouper(img, m * 255, t, H)
        if not res: return None
        im, r = res; qualite = 76
        v = [f'{t}' + ('d' if r.get('decoupe') else ''), r['ra'], r.get('rc', 0), 'd' if r.get('decoupe') else 'p' if mode == 'plat' else 'b'] + ([r['pli']] if r.get('pli') else [])
    cv2.imwrite(os.path.join(SORTIE, v[0] + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, qualite])
    if len(v) > 4: garder_relief(v[0], r['relief'])
    return v
# plier() met le bas de la boîte à plat pour la boutique 3D ; dans une page elle a l'air aplatie (Jérémie, 01/01/2027). L'appli
# prend donc la photo telle quelle, rangée à part (boiteSrc, app/scelles.js), dès que la ligne d'index.json a une 5e valeur.
def garder_relief(nom, im, h=320):
    os.makedirs(os.path.join(SORTIE, 'relief'), exist_ok=True)
    im = cv2.resize(im, (round(im.shape[1] * h / im.shape[0]), h), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(SORTIE, 'relief', nom + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 80])

if __name__ == '__main__':
    d = json.load(open(os.path.join(ICI, 'data', 'sealed.json'), encoding='utf-8')); items = {it[0]: it for it in d['items']}
    f = os.path.join(SORTIE, 'index.json'); ix = json.load(open(f, encoding='utf-8')); p = ix['p']; avant = len(p)
    photo = {int(k): int(re.match(r'\d+', v[0])[0]) for k, v in p.items()}   # produit Cardmarket → produit TCGplayer de sa photo
    # Les paires vérifiées, et les mini tins à redécouper (une tin seule : son couvercle ; un présentoir : la photo détourée)
    paires = {cm: t for cm, t in PAIRES.items() if cm in items}; faire = {cm: t for cm, t in paires.items() if photo.get(cm) != t}; photo.update(paires)
    faire.update({cm: photo[cm] for cm in photo if cm in items and cm not in faire and str(cm) in p and (p[str(cm)][3] == 't') != (mode_de(*items[cm][1:3]) == 'mini')})
    if '--refaire' in sys.argv:
        n = sys.argv[sys.argv.index('--refaire') + 1]; deja = {cm: t for cm, t in photo.items() if t and cm in items and str(cm) in p and cm not in GEM_PACK}
        faire.update({cm: t for cm, t in deja.items() if (p[str(cm)][3] != 't' and not asie(items[cm]) if n == 'europe' else str(t) in n.split(','))})
    for cm, t in sorted(faire.items()):
        if p.get(str(cm), [''])[0].rstrip('dt') != str(t or ''): print('corrigé :', cm, items[cm][1], '->', t or 'pas de photo')
    if '--paires' not in sys.argv:
        cat = catalogue(); noms = {x['id']: f"{x['name']} [{x['group']}]" for x in cat}
        neufs = {cm: t for cm, t in correspondances(cat, d).items() if cm not in photo}; pris = collections.Counter([*photo.values(), *neufs.values()])
        for cm, t in sorted(neufs.items()): print('nouveau :' if pris[t] == 1 else 'à vérifier, photo d\'une autre boîte :', cm, items[cm][1], '->', t, noms[t])
        faire.update({cm: t for cm, t in neufs.items() if pris[t] == 1})
    if '--essai' in sys.argv: sys.exit()
    os.makedirs(CACHE + '/photos', exist_ok=True)
    for t in sorted({t for t in faire.values() if t}): telecharger(f'https://tcgplayer-cdn.tcgplayer.com/product/{t}_in_1000x1000.jpg', f'{CACHE}/photos/{t}.jpg')
    faire = sorted(faire.items()); avec = [(cm, t) for cm, t in faire if t]
    with ProcessPoolExecutor(initializer=cv2.setNumThreads, initargs=(1,)) as e: lignes = dict(zip(avec, e.map(fabriquer, [t for _, t in avec], *zip(*[items[cm][1:3] for cm, _ in avec]), chunksize=4))) if avec else {}
    for cm, t in faire:
        v = lignes.get((cm, t))
        if v: p[str(cm)] = v
        elif t and str(cm) in p and p[str(cm)][0].startswith(str(t)): print('photo illisible, ancienne découpe gardée :', cm, items[cm][1])
        else: p.pop(str(cm), None)
    for pid, v in GEM_PACK.items(): p.setdefault(str(pid), [f'900000{v}', 0.515, 0, 'p'])
    json.dump(ix, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(faire), 'produits changés,', avant, '->', len(p), 'produits avec leur photo,', len({v[0] for v in p.values()}), 'images')
