# CallIt! · Vraies boîtes de la salle 3D (4/12/2026, fil « Mettre les vraies boîtes dans la salle 3D »).
# Décision de Jérémie (4/12) : les boîtes prennent les photos des produits (catalogue TCGplayer, recopié chaque jour par tcgcsv.com),
# refaites en 3D ; on retire si un ayant droit le demande (salle3d/boites/index.json : "actif": false, ou supprimer le dossier).
# Étapes : 1) catalogue des produits scellés Pokémon (tcgcsv.com) ; 2) correspondance avec data/sealed.json (noms Cardmarket) ;
# 3) photos (tcgplayer-cdn.tcgplayer.com, 1000 px) ; 4) chaque photo découpée en faces redressées (avant, côté) ou détourée ;
# 5) salle3d/boites/<image>.webp et index.json { actif, p: { <produit Cardmarket>: [<image>, ra, rc, mode] } }.
# Lancer : python3 outils/boites_salle.py [--cache dossier]   (opencv-python-headless et numpy nécessaires)
import cv2, numpy as np, json, os, re, sys, subprocess, collections, time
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

# Boosters et display japonais qui portent le même nom qu'en anglais : leur photo vient du catalogue japonais (tcgcsv.com, catégorie 85),
# relue à l'œil le 25/12/2026. Avant, leur fiche montrait la version anglaise. { produit Cardmarket : produit TCGplayer }
JAPON = {551781: 576906, 551891: 576905, 551926: 576924, 823796: 636736, 823797: 636737, 890359: 718621}
# Gem Pack 1 à 7 (Chine) : absents de TCGplayer, sachets pris sur pokemon.cn le 25/12/2026 (9000001.webp à 9000007.webp, déjà dans SORTIE)
GEM_PACK = {804854: 1, 821703: 2, 845909: 3, 866296: 4, 880327: 5, 898584: 6, 918512: 7}

def correspondances(t, d):
    TT = []
    for x in t:
        if not x['img']: continue
        n = x['name']
        if re.search(r'case|code card|empty|bundle of', n, re.I): continue
        main = re.sub(r'\[[^\]]*\]|\([^)]*\)', '', n); tk = toks(n); tm = set(toks(main)) - {'unl'}
        TT.append((set(tk), typ(tk), grp(x['group']), x, tm))
    by = collections.defaultdict(list)
    for e in TT: by[e[1]].append(e)
    res = {}
    for it in d['items']:
        pid, name, ci = it[0], it[1], it[2]
        if re.search(r'japan|korean|chinese|\(jp\)|thai|indonesian|case|10 (?:elite|booster)', name, re.I): continue
        # Un produit d'Asie (neuvième case, outils/scelles_asie.py) prenait la photo d'un produit anglais au nom proche : « The Glory of Team
        # Rocket » montrait le booster Team Rocket de 2000 (14 produits, 25/12/2026). Seuls « Pikachu World » et « 10th Movie » sont vraiment dans ce catalogue.
        if pid in JAPON: res[pid] = (JAPON[pid], ci); continue
        if len(it) > 8 and it[8] and not re.search(r'^Pikachu World|^10th Movie', name): continue
        tk = toks(name); s = set(tk); ty = typ(tk); best = None; bs = 0
        for ts, tty, gs, x, tm in by.get(ty, []):
            full = ts | gs; inter = len(s & full)
            if not inter: continue
            if ('pkc' in s) != ('pkc' in ts) or ('first' in s) != ('first' in ts): continue
            sc = inter / (inter + len(s - full) + 0.6 * (len(tm - s) + 0.3 * len((ts - tm) - s - {'unl'})))
            if sc > bs: bs, best = sc, x
        if best and bs >= 0.7: res[pid] = (best['id'], ci)
    return res

# ---------- 4) faces ----------
def masque(img):
    # le fond : la zone presque blanche reliée aux bords de la photo (une boîte blanche garde son liseré gris)
    d = 255 - img.min(axis=2).astype(np.int16)
    proche = (d <= 7).astype(np.uint8)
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
def bords(m, x0, x1):
    # haut et bas de la silhouette entre deux colonnes, droites ajustées (on laisse 10 % de marge de chaque côté)
    a, b = sorted((int(x0), int(x1))); e = max(1, (b - a) // 10); xs = np.arange(a + e, max(a + e + 2, b - e))
    col = m[:, xs] > 0; ok = col.any(0); xs, col = xs[ok], col[:, ok]
    if len(xs) < 4: return None
    hy = col.argmax(0); by = m.shape[0] - 1 - col[::-1].argmax(0)
    return np.polyfit(xs, hy, 1), np.polyfit(xs, by, 1)
def boite(img, m):
    # vue de 3/4 : l'arête verticale entre le côté et l'avant est la colonne où un fort contraste vertical court sur presque
    # toute la hauteur ; l'avant est la plus large des deux parties
    c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(c, key=cv2.contourArea)
    sol = cv2.contourArea(c) / max(1.0, cv2.contourArea(cv2.convexHull(c)))
    if sol < .9:
        # fond blanc qui « mange » une boîte claire (ex. UPC 151) : une boîte est convexe, on prend son enveloppe
        if sol < .5: return {'rect': 1}
        m = np.zeros_like(m); cv2.drawContours(m, [cv2.convexHull(c)], -1, 255, -1)
    x, y, w, h = cv2.boundingRect(m)
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (3, 3), 0).astype(np.float32)
    gx = np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)); gy = np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3))
    fort = ((gx > 40) & (gx > 1.5 * gy) & (m > 0)).astype(np.float32)
    fort = cv2.dilate(fort, np.ones((1, 5), np.uint8))   # arête un peu penchée
    haut = np.maximum(1, (m > 0).sum(0)); part = fort.sum(0) / haut
    best, bx = 0, None
    for a, b in ((x + .07 * w, x + .45 * w), (x + .55 * w, x + .93 * w)):
        a, b = int(a), int(b); k = a + int(np.argmax(part[a:b]))
        if part[k] > best: best, bx = part[k], k
    if bx is None or best < .45:
        q = ordre4(np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], np.float32)); r = {'av': q, 'ra': round(w / h, 3)}; return r
    gauche = bx - x < x + w - bx
    xa, xb = (bx, x + w - 1) if gauche else (x, bx)   # l'avant
    xc, xd = (x, bx) if gauche else (bx, x + w - 1)   # le côté
    fa = bords(m, xa, xb)
    if fa is None: return {'rect': 1}
    (th, bh_) = fa; Y = lambda f, X: float(np.polyval(f, X))
    av = np.array([[xa, Y(th, xa)], [xb, Y(th, xb)], [xb, Y(bh_, xb)], [xa, Y(bh_, xa)]], np.float32)
    la = xb - xa; ha = ((Y(bh_, xa) - Y(th, xa)) + (Y(bh_, xb) - Y(th, xb))) / 2
    r = {'av': av, 'ra': round(la / max(1, ha), 3)}
    fc = bords(m, xc, xd) if xd - xc > 12 else None
    if fc:
        (tc, bc) = fc; co = np.array([[xc, Y(tc, xc)], [xd, Y(tc, xd)], [xd, Y(bc, xd)], [xc, Y(bc, xc)]], np.float32)
        hc = ((Y(bc, xc) - Y(tc, xc)) + (Y(bc, xd) - Y(tc, xd))) / 2
        r.update({'co': co, 'rc': round(min(1.2, (xd - xc) / max(1, hc) * 1.6), 3), 'cote': 'g' if gauche else 'd'})
    return r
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
    dec = np.clip(np.round(dec), 0, h - 1).astype(int); out = np.zeros_like(im)
    for x in range(w):
        k = dec[x]
        if k: out[k:, x] = im[:h - k, x]
        else: out[:, x] = im[:, x]
    return out, pli
# Photos plein cadre : la boîte remplit toute la photo, il n'y a aucun fond à retirer. Sans cette liste, le détourage
# prend le blanc de la boîte pour du fond et l'efface (Collections Ultra-Premium du 30ᵉ : la tête de Pikachu disparaissait).
PLEIN_CADRE = {704190, 704191}
# Photos où une ombre grise borde le booster : les colonnes à garder (Black Bolt et White Flare japonais, 25/12/2026)
SANS_OMBRE = {636736: (24, 240), 636737: (24, 240)}
def faces(path, mode='boite', H=480, plein=False, garder=None):
    img = cv2.imread(path); 
    if img is None: return None
    if garder: img = img[:, garder[0]:garder[1]]
    if plein:
        k = H / img.shape[0]; crop = cv2.resize(img, (max(8, int(img.shape[1] * k)), H), interpolation=cv2.INTER_AREA)
        return np.dstack([crop, np.full(crop.shape[:2], 255, np.uint8)]), {'n': 4, 'ra': round(img.shape[1] / img.shape[0], 3), 'decoupe': 1}
    m = masque(img)
    if m is None: return None
    p, aire = poly(m)
    if p is None: return None
    x, y, bw, bh = cv2.boundingRect(m)
    if aire < .15 * img.shape[0] * img.shape[1]: return None
    r = {'n': len(p)}
    decoupe = mode == 'decoupe' or (mode == 'boite' and len(p) not in (4, 6))
    if decoupe:
        c, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); m = np.zeros_like(m); cv2.drawContours(m, [max(c, key=cv2.contourArea)], -1, 255, -1)
        crop = img[y:y + bh, x:x + bw]; a = m[y:y + bh, x:x + bw]
        k = H / bh; crop = cv2.resize(crop, (max(8, int(bw * k)), H), interpolation=cv2.INTER_AREA); a = cv2.resize(a, (crop.shape[1], H), interpolation=cv2.INTER_AREA)
        a = cv2.GaussianBlur(cv2.erode(a, np.ones((3, 3), np.uint8)), (3, 3), 0)
        out, pli = plier(np.dstack([crop, a]))
        return out, {'n': len(p), 'ra': round(bw / bh, 3), 'decoupe': 1, 'pli': pli}
    if mode == 'plat' and len(p) != 4: p = np.array([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]], np.float32)
    if mode == 'boite':
        r.update(boite(img, m))
        if r.get('rect'): r['av'] = np.array([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]], np.float32); r['ra'] = round(bw / bh, 3)
    else:
        q = ordre4(p) if len(p) == 4 else np.array([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]], np.float32); r['av'] = q
        r['ra'] = round(((L(q[0], q[1]) + L(q[3], q[2])) / 2) / ((L(q[0], q[3]) + L(q[1], q[2])) / 2), 3)
    wa = int(round(H * r['ra'])); fa = redresse(img, r['av'], wa, H)
    out = fa
    if 'co' in r:
        wc = max(24, int(round(H * r['rc']))); fc = redresse(img, r['co'], wc, H)
        out = np.hstack([fa, fc])
    for k in ('av', 'co'): r.pop(k, None)
    return out, r

# catégories de data/sealed.json : 0 booster, 1 display, 4 tin, 5 ETB, 6 coffret, 8 blister… ; displays et tins : photo détourée
def mode_de(nom, ci):
    if ci in (0, 8): return 'plat'
    if ci == 4: return 'decoupe'
    if ci == 1: return 'boite' if re.search(r'bundle', nom, re.I) and not re.search(r'display', nom, re.I) else 'decoupe'
    return 'boite'

if __name__ == '__main__':
    d = json.load(open(os.path.join(ICI, 'data', 'sealed.json')))
    noms = {it[0]: it[1] for it in d['items']}
    corr = correspondances(catalogue(), d)
    print(len(corr), 'produits reliés')
    os.makedirs(CACHE + '/photos', exist_ok=True); os.makedirs(SORTIE, exist_ok=True)
    index, faites = {}, {}
    for pid, (t, ci) in sorted(corr.items()):
        mode = mode_de(noms[pid], ci); cle = (t, mode)
        if cle not in faites:
            src = f'{CACHE}/photos/{t}.jpg'
            if not telecharger(f'https://tcgplayer-cdn.tcgplayer.com/product/{t}_in_1000x1000.jpg', src): faites[cle] = None; continue
            res = faces(src, mode, H, t in PLEIN_CADRE, SANS_OMBRE.get(t))
            if not res: faites[cle] = None; continue
            im, r = res; nom = f'{t}' + ('d' if r.get('decoupe') else '')
            cv2.imwrite(os.path.join(SORTIE, nom + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 76]); faites[cle] = (nom, r)
        if not faites[cle]: continue
        nom, r = faites[cle]
        index[str(pid)] = [nom, r['ra'], r.get('rc', 0), 'd' if r.get('decoupe') else 'p' if mode == 'plat' else 'b'] + ([r['pli']] if r.get('pli') else [])
    for pid, v in GEM_PACK.items(): index[str(pid)] = [f'900000{v}', 0.515, 0, 'p']
    json.dump({'actif': True, 'source': 'photos des produits (catalogue TCGplayer via tcgcsv.com), refaites en 3D', 'p': index}, open(os.path.join(SORTIE, 'index.json'), 'w'), separators=(',', ':'))
    print(len(index), 'produits habillés,', len([v for v in faites.values() if v]), 'images')
