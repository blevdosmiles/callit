"""Image des displays Gem Pack : trois sachets du même volume, l'un devant les autres (Jérémie, 25/12/2026).

On n'a pas la photo de ces boîtes. Les sachets sont déjà dans salle3d/boites/ (9000001 à 9000007.webp) ; les images
faites ici (9000011 à 9000017.webp) sont lues par sealPhoto (app.js).
Usage : python3 outils/displays_gem_pack.py
"""
import os
from PIL import Image, ImageEnhance

DOSSIER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'salle3d', 'boites')
HAUT, ECART, RECUL = 480, 92, 0.9  # taille du sachet de devant, décalage et taille de ceux de derrière

for n in range(1, 8):
    devant = Image.open(os.path.join(DOSSIER, f'900000{n}.webp')).convert('RGB')
    l = devant.width
    derriere = ImageEnhance.Brightness(devant.resize((round(l * RECUL), round(HAUT * RECUL)), Image.LANCZOS)).enhance(0.72)
    toile = Image.new('RGBA', (l + 2 * ECART, HAUT), (0, 0, 0, 0))
    y = HAUT - derriere.height - 8
    toile.paste(derriere, (0, y))
    toile.paste(derriere, (toile.width - derriere.width, y))
    toile.paste(devant, (ECART, 0))
    toile.save(os.path.join(DOSSIER, f'900001{n}.webp'), quality=86, method=6)
    print(n, toile.size, round(toile.width / toile.height, 3))
