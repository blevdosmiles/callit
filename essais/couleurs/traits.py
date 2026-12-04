"""« Empreinte de traits » de chaque carte pleine illustration (lancé une fois sur GitHub).
Sur l'image en grand : repère les grands traits (horizon, branches, sol, vagues…) et note où ils
touchent les bords gauche/droite (hauteur + angle + couleurs de chaque côté du trait).
Sortie : traits.json + traits-dessin/ (la carte avec ses traits dessinés en jaune)."""
import json, os, io, time, math, urllib.request
import numpy as np, cv2
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(ICI, 'resultats.json')))
PLEINE = {'Illustration rare', 'Special illustration rare', 'Ultra Rare', 'Hyper rare', 'Shiny Ultra Rare',
          'Mega Hyper Rare', 'Black White Rare', 'Futuristic Rare', 'Mega Attack Rare'}
os.makedirs(os.path.join(ICI, 'traits-dessin'), exist_ok=True)
def image(c):
    u = f"https://assets.tcgdex.net/en/{c['serie']}/{c['setId']}/{c['num']}/high.webp"
    for k in range(5):
        try:
            time.sleep(.2)
            return np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'callit-essai'}), timeout=30).read())).convert('RGB'))
        except Exception as e:
            if '404' in str(e) or k == 4: raise
            time.sleep(4 * (k + 1))
def traits(rgb):
    h, w = rgb.shape[:2]
    x0, x1, y0, y1 = int(w * .05), int(w * .95), int(h * .09), int(h * .62)  # illustration, sans liseré ni texte du bas
    art = rgb[y0:y1, x0:x1]
    gris = cv2.cvtColor(art, cv2.COLOR_RGB2GRAY)
    gris = cv2.bilateralFilter(gris, 9, 60, 9)          # lisse les textures, garde les grands contours
    bords = cv2.Canny(gris, 60, 160)
    L = cv2.HoughLinesP(bords, 1, np.pi / 180, 60, minLineLength=int(art.shape[1] * .18), maxLineGap=int(art.shape[1] * .03))
    out = []
    if L is None: return out, (x0, y0, x1, y1)
    for x_a, y_a, x_b, y_b in L.reshape(-1, 4):
        out.append((math.hypot(x_b - x_a, y_b - y_a), int(x_a), int(y_a), int(x_b), int(y_b)))
    out.sort(reverse=True)
    garde = []
    for t in out:  # pas deux traits presque identiques
        if all(abs(t[1]-g[1]) + abs(t[2]-g[2]) + abs(t[3]-g[3]) + abs(t[4]-g[4]) > art.shape[1] * .12 for g in garde): garde.append(t)
        if len(garde) == 10: break
    aw, ah = art.shape[1], art.shape[0]
    res = []
    for ln, xa, ya, xb, yb in garde:
        ang = math.degrees(math.atan2(yb - ya, xb - xa))
        # prolonge le trait jusqu'aux bords gauche et droit (s'il n'est pas trop vertical)
        bordsT = {}
        if abs(math.cos(math.radians(ang))) > .35:
            pente = (yb - ya) / (xb - xa)
            for cote, X in (('g', 0), ('d', aw - 1)):
                Y = ya + pente * (X - xa)
                proche = min(abs(X - xa), abs(X - xb)) < aw * .25   # le trait arrive vraiment près du bord
                if 0 <= Y < ah and proche:
                    yy = int(Y); dx = 6 if cote == 'g' else -6
                    au = art[max(0, yy - 8):max(1, yy - 3), max(0, min(aw-1, X + dx))].mean(0)
                    ad = art[min(ah-1, yy + 3):min(ah, yy + 8), max(0, min(aw-1, X + dx))].mean(0)
                    bordsT[cote] = {'y': round(Y / ah, 3), 'dessus': [int(v) for v in au], 'dessous': [int(v) for v in ad]}
        res.append({'xa': round(xa / aw, 3), 'ya': round(ya / ah, 3), 'xb': round(xb / aw, 3), 'yb': round(yb / ah, 3),
                    'angle': round(ang, 1), 'long': round(ln / aw, 2), **({'bords': bordsT} if bordsT else {})})
    return res, (x0, y0, x1, y1)
def dessin(rgb, tr, box, chemin):
    x0, y0, x1, y1 = box; aw, ah = x1 - x0, y1 - y0
    im = rgb.copy()
    ep = max(4, rgb.shape[1] // 120)
    for t in tr:
        p = (int(x0 + t['xa'] * aw), int(y0 + t['ya'] * ah)); q = (int(x0 + t['xb'] * aw), int(y0 + t['yb'] * ah))
        cv2.line(im, p, q, (255, 230, 0), ep, cv2.LINE_AA)
        for cote, b in t.get('bords', {}).items():
            X = x0 if cote == 'g' else x1; Y = int(y0 + b['y'] * ah)
            cv2.circle(im, (X, Y), ep * 2, (255, 60, 60), -1)
    Image.fromarray(im).resize((360, int(360 * im.shape[0] / im.shape[1]))).save(chemin, quality=82)
out = {}
for c in R:
    if c.get('rar') not in PLEINE: continue
    try: rgb = image(c)
    except Exception as e: print('image manquante', c['id'], e); continue
    tr, box = traits(rgb)
    out[c['id']] = tr
    dessin(rgb, tr, box, os.path.join(ICI, 'traits-dessin', c['id'] + '.jpg'))
json.dump(out, open(os.path.join(ICI, 'traits.json'), 'w'))
print('cartes', len(out))
