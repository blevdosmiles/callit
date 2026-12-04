"""Empreinte des grandes formes : au lieu de chaque petit contour, on cherche les frontières entre
les grandes zones de couleur de l'illustration (sol / ciel, eau / rive, feuillage / tronc…),
on les simplifie en quelques traits, et on note où elles touchent les bords gauche et droit."""
import json, os, sys
import numpy as np, cv2
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__))
_SESS = None
def sujet(art):  # masque du Pokémon (premier plan), pour ne garder que les lignes du décor
    global _SESS
    from rembg import remove, new_session
    if _SESS is None: _SESS = new_session('u2net')
    m = np.asarray(remove(Image.fromarray(art), session=_SESS, only_mask=True))
    return m > 100
def empreinte(chemin, k=5):
    rgb = np.asarray(Image.open(chemin).convert('RGB'))
    h, w = rgb.shape[:2]
    x0, x1, y0, y1 = int(w*.055), int(w*.945), int(h*.10), int(h*.47)  # s'arrête avant la barre « Talent » et le texte
    grand = rgb[y0:y1, x0:x1]
    art = cv2.resize(grand, (120, int(120 * (y1-y0) / (x1-x0))), interpolation=cv2.INTER_AREA)
    msk = cv2.resize(sujet(grand).astype(np.uint8), art.shape[1::-1], interpolation=cv2.INTER_NEAREST)
    msk = cv2.dilate(msk, np.ones((5, 5))) > 0
    lisse = cv2.pyrMeanShiftFiltering(art, 8, 24)
    lab = cv2.cvtColor(lisse, cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(np.float32)
    _, et, cen = cv2.kmeans(lab, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1), 3, cv2.KMEANS_PP_CENTERS)
    et = et.reshape(art.shape[:2]).astype(np.uint8)
    et = cv2.medianBlur(et, 5)
    # zones trop petites : fondues dans la voisine la plus fréquente
    for _ in range(2):
        for v in range(k):
            n, comp, st, _ = cv2.connectedComponentsWithStats((et == v).astype(np.uint8))
            for c in range(1, n):
                if st[c, cv2.CC_STAT_AREA] < et.size * .03:
                    m = comp == c
                    voisins = et[cv2.dilate(m.astype(np.uint8), np.ones((3, 3))) > 0]
                    voisins = voisins[voisins != v]
                    if len(voisins): et[m] = np.bincount(voisins).argmax()
    fr = np.zeros_like(et)
    fr[:, 1:] |= (et[:, 1:] != et[:, :-1]); fr[1:, :] |= (et[1:, :] != et[:-1, :])
    fr[msk] = 0  # on ignore les contours du Pokémon lui-même
    cs, _ = cv2.findContours(fr * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    ah, aw = et.shape
    traits = []
    for c in cs:
        if cv2.arcLength(c, False) < aw * .3: continue
        xs = c[:, 0, 0]
        if xs.min() > aw * .04 and xs.max() < aw * .96: continue  # garde seulement les traits qui touchent un bord
        p = cv2.approxPolyDP(c, aw * .025, False)[:, 0]
        traits.append([[round(float(x) / aw, 3), round(float(y) / ah, 3)] for x, y in p])
    traits.sort(key=lambda t: -len(t))
    return traits[:6], (x0, y0, x1, y1), rgb
def dessiner(rgb, traits, box, chemin):
    x0, y0, x1, y1 = box; im = rgb.copy(); ep = max(3, rgb.shape[1] // 90)
    for t in traits:
        pts = np.array([[x0 + x * (x1-x0), y0 + y * (y1-y0)] for x, y in t], np.int32)
        cv2.polylines(im, [pts], False, (255, 225, 0), ep, cv2.LINE_AA)
        for x, y in t:
            if x < .03 or x > .97: cv2.circle(im, (int(x0 + x * (x1-x0)), int(y0 + y * (y1-y0))), ep * 2, (255, 60, 60), -1)
    Image.fromarray(im).save(chemin, quality=85)
if __name__ == '__main__':
    import random
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    ids = [f[:-4] for f in os.listdir(os.path.join(ICI, 'traits-dessin'))]
    random.seed(2); ids = random.sample(ids, 24)
    W = 200; sh = Image.new('RGB', (8 * W, 3 * 290), 'white')
    for k, i in enumerate(ids):
        t, box, rgb = empreinte(os.path.join(ICI, 'vignettes', i + '.jpg'))
        dessiner(rgb, t, box, os.path.join(OUT, i + '.jpg'))
        v = Image.open(os.path.join(OUT, i + '.jpg')); v = v.resize((W - 4, int((W - 4) * v.height / v.width)))
        sh.paste(v, ((k % 8) * W + 2, (k // 8) * 290))
    sh.save(os.path.join(OUT, 'echantillon.jpg'), quality=82)
