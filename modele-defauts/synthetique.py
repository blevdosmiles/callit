"""Fabrique de faux gros plans pour TESTER la chaîne d'entraînement avant d'avoir de vraies données (29/11/2026).

Ce ne sont pas des photos de cartes : des fonds dessinés au hasard (dégradés, formes, bande jaune de bord)
avec, par-dessus, un cheveu, de la poussière, un reflet, une rayure, un pli, un coin ou un bord blanchi dessinés.
Aucune image de carte réelle ni de site extérieur : pas de question de droits.

Règle : un modèle entraîné là-dessus sert seulement à vérifier que tout fonctionne (export, entraînement,
chargement dans l'appli). Sa précision ne dit RIEN de la vraie vie, et entrainer.py le marque « test seulement ».

Usage : python modele-defauts/synthetique.py --sortie /tmp/synth --par-classe 150
"""
import argparse
import csv
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

T = 256
CLASSES = ['cheveu', 'poussiere', 'reflet', 'rayure', 'pli', 'coin_blanchi', 'bord_blanchi']
VERDICT = {'cheveu': 'pas_defaut', 'poussiere': 'pas_defaut', 'reflet': 'pas_defaut'}


def fond(r):
    """Un fond qui ressemble vaguement à un morceau de carte : dégradé, taches de couleur, grain."""
    c1 = tuple(r.randint(30, 230) for _ in range(3))
    c2 = tuple(r.randint(30, 230) for _ in range(3))
    im = Image.new('RGB', (T, T))
    px = im.load()
    a = r.random() * math.pi
    ca, sa = math.cos(a), math.sin(a)
    for y in range(T):
        for x in range(T):
            t = ((x * ca + y * sa) / (T * 1.42) + 0.5) % 1
            px[x, y] = tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3))
    d = ImageDraw.Draw(im)
    for _ in range(r.randint(2, 7)):
        x, y, s = r.randint(-40, T), r.randint(-40, T), r.randint(20, 120)
        d.ellipse([x, y, x + s, y + s * r.uniform(0.4, 1.2)], fill=tuple(r.randint(20, 240) for _ in range(3)))
    im = im.filter(ImageFilter.GaussianBlur(r.uniform(1, 6)))
    bruit = Image.effect_noise((T, T), r.uniform(4, 14)).convert('RGB')
    return Image.blend(im, bruit, 0.06)


def bord_carte(im, r, cote):
    """Bande jaune de bord + coin (pour les classes de bords et de coins)."""
    d = ImageDraw.Draw(im)
    jaune = (r.randint(220, 250), r.randint(190, 215), r.randint(20, 70))
    e = r.randint(40, 70)
    fond_table = tuple(r.randint(10, 60) for _ in range(3))
    if cote == 'coin':
        d.rectangle([0, 0, T, T], fill=fond_table)
        d.rounded_rectangle([30, 30, T + 60, T + 60], radius=r.randint(18, 30), fill=jaune)
        d.rectangle([30 + e, 30 + e, T, T], fill=im.getpixel((T - 1, T - 1)))
    else:
        d.rectangle([0, 0, 40, T], fill=fond_table)
        d.rectangle([40, 0, 40 + e, T], fill=jaune)
    return im


def dessine(classe, r):
    if classe in ('coin_blanchi', 'bord_blanchi'):
        im = bord_carte(fond(r), r, 'coin' if classe == 'coin_blanchi' else 'bord')
    else:
        im = fond(r)
    calque = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(calque)
    if classe == 'cheveu':  # long trait courbe fin, sombre ou clair, qui dépasse souvent du cadre
        c = (20, 15, 10, 230) if r.random() < 0.7 else (235, 225, 210, 220)
        pts, x, y, a = [], r.uniform(60, 196), r.uniform(60, 196), r.uniform(0, 6.3)
        for _ in range(r.randint(20, 45)):
            a += r.uniform(-0.15, 0.15)
            x += 6 * math.cos(a); y += 6 * math.sin(a)
            pts.append((x, y))
        d.line(pts, fill=c, width=r.choice([1, 1, 2]))
    elif classe == 'poussiere':  # petits points clairs ou sombres posés sur la surface
        for _ in range(r.randint(3, 25)):
            x, y, s = r.uniform(0, T), r.uniform(0, T), r.uniform(0.8, 3.5)
            c = (250, 250, 245, r.randint(150, 255)) if r.random() < 0.6 else (30, 30, 30, r.randint(120, 220))
            d.ellipse([x - s, y - s, x + s, y + s], fill=c)
    elif classe == 'reflet':  # grande zone claire et floue
        x, y = r.uniform(0, T), r.uniform(0, T)
        w, h = r.uniform(60, 200), r.uniform(20, 90)
        d.ellipse([x - w, y - h, x + w, y + h], fill=(255, 255, 255, r.randint(90, 170)))
        calque = calque.rotate(r.uniform(0, 180)).filter(ImageFilter.GaussianBlur(r.uniform(12, 30)))
    elif classe == 'rayure':  # trait droit, court, net, un peu plus clair que le fond
        x, y, a, l = r.uniform(40, 216), r.uniform(40, 216), r.uniform(0, 3.14), r.uniform(40, 150)
        d.line([(x, y), (x + l * math.cos(a), y + l * math.sin(a))], fill=(255, 255, 255, r.randint(90, 180)), width=1)
    elif classe == 'pli':  # ligne qui traverse avec un côté éclairé et un côté ombré
        a = r.uniform(0, 3.14)
        cx, cy = T / 2 + r.uniform(-50, 50), T / 2 + r.uniform(-50, 50)
        dx, dy = 400 * math.cos(a), 400 * math.sin(a)
        nx, ny = -math.sin(a) * 2, math.cos(a) * 2
        d.line([(cx - dx + nx, cy - dy + ny), (cx + dx + nx, cy + dy + ny)], fill=(255, 255, 255, 140), width=2)
        d.line([(cx - dx - nx, cy - dy - ny), (cx + dx - nx, cy + dy - ny)], fill=(0, 0, 0, 120), width=2)
        calque = calque.filter(ImageFilter.GaussianBlur(0.8))
    elif classe == 'coin_blanchi':  # points blancs le long de l'arrondi du coin
        for _ in range(r.randint(6, 30)):
            a = r.uniform(math.pi, 1.5 * math.pi)
            rr = 24
            x, y = 30 + rr + rr * math.cos(a) + r.uniform(-3, 3), 30 + rr + rr * math.sin(a) + r.uniform(-3, 3)
            s = r.uniform(0.8, 3)
            d.ellipse([x - s, y - s, x + s, y + s], fill=(250, 250, 250, 230))
    elif classe == 'bord_blanchi':  # points blancs le long du bord
        for _ in range(r.randint(5, 30)):
            x, y, s = 40 + r.uniform(-2, 4), r.uniform(0, T), r.uniform(0.8, 3)
            d.ellipse([x - s, y - s, x + s, y + s], fill=(250, 250, 250, 230))
    im = Image.alpha_composite(im.convert('RGBA'), calque).convert('RGB')
    if r.random() < 0.5:
        im = im.transpose(r.choice([Image.FLIP_LEFT_RIGHT, Image.FLIP_TOP_BOTTOM, Image.ROTATE_90]))
    return im.filter(ImageFilter.GaussianBlur(r.uniform(0, 0.7)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sortie', required=True)
    ap.add_argument('--par-classe', type=int, default=150)
    ap.add_argument('--graine', type=int, default=29)
    a = ap.parse_args()
    r = random.Random(a.graine)
    sortie = Path(a.sortie)
    (sortie / 'images').mkdir(parents=True, exist_ok=True)
    with open(sortie / 'index.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['id', 'origine', 'etiquette', 'verdict', 'source', 'partie', 'face', 'x', 'y', 'photo',
                    'appareil', 'lumiere', 'verifie', 'accord', 'fichier'])
        n = 0
        for classe in CLASSES:
            for i in range(a.par_classe):
                n += 1
                nom = f'images/s{n}.jpg'
                dessine(classe, r).save(sortie / nom, quality=88)
                # une « photo » par groupe de 3 images, pour tester la séparation par photo
                w.writerow([f's{n}', 'synthetique', classe, VERDICT.get(classe, 'defaut'), 'analyse', '', 'recto',
                            '', '', f'synth-{classe}-{i // 3}', f'synth-{n}', 'normal', 0, 1, nom])
    print(f'{n} images de test écrites dans {sortie}')


if __name__ == '__main__':
    main()
