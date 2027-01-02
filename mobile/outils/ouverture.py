"""Écran d'ouverture des applis : « CallIt! » en dessin, à la taille et à la place exactes du logo d'attente de la page
(#app > .loading.ouvre, styles.css), pour qu'on ne voie aucun saut entre le téléphone et l'appli.
Écrit l'image Android (drawable/ouverture.xml) et celles de l'iPhone (Ouverture.imageset).
Usage : pip install fonttools brotli uharfbuzz ; python3 mobile/outils/ouverture.py (Chromium de Playwright pour l'iPhone)"""
import io, json, pathlib, subprocess
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

TAILLE = 60      # px, même valeur que .loading.ouvre .cl-mix dans styles.css
COTE = 288       # dp : image d'ouverture d'Android 12 ; seul le rond de 192 dp au centre se voit
RACINE = pathlib.Path(__file__).resolve().parents[2]
MOBILE = RACINE / 'mobile'

f = TTFont(RACINE / 'polices' / 'fraunces-latin.woff2')
asc, desc, em = f['hhea'].ascent, f['hhea'].descent, f['head'].unitsPerEm
f = instantiateVariableFont(f, {'wght': 700, 'opsz': TAILLE})
f.flavor = None
octets = io.BytesIO(); f.save(octets)
police = hb.Font(hb.Face(octets.getvalue()))
buf = hb.Buffer(); buf.add_str('CallIt!'); buf.guess_segment_properties(); hb.shape(police, buf)
k, esp = TAILLE / em, -.02 * em                       # letter-spacing: -.02em
large = sum(p.x_advance + esp for p in buf.glyph_positions) * k
x = (COTE - large) / 2
base = COTE / 2 + (asc + desc) / 2 * k                # milieu de la ligne (line-height: 1) au milieu de l'écran
glyphes, noms, traces = f.getGlyphSet(), f.getGlyphOrder(), ['', '']
for i, p in zip(buf.glyph_infos, buf.glyph_positions):
    plume = SVGPathPen(glyphes, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
    glyphes[noms[i.codepoint]].draw(TransformPen(plume, (k, 0, 0, -k, x + p.x_offset * k, base)))
    traces[i.cluster >= 4] += plume.getCommands()     # « It! » en vert
    x += (p.x_advance + esp) * k

(MOBILE / 'android/app/src/main/res/drawable/ouverture.xml').write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Fait par mobile/outils/ouverture.py, ne pas modifier à la main -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="{COTE}dp" android:height="{COTE}dp" android:viewportWidth="{COTE}" android:viewportHeight="{COTE}">
    <path android:fillColor="@color/ouverture_call" android:pathData="{traces[0]}" />
    <path android:fillColor="@color/ouverture_it" android:pathData="{traces[1]}" />
</vector>
''')

ios = MOBILE / 'ios/App/App/Assets.xcassets/Ouverture.imageset'; ios.mkdir(exist_ok=True)
images, travail = [], []
for nom, call, it in (('clair', '#16161a', '#0a7a44'), ('sombre', '#ededea', '#4cc98a')):   # --ink et --gain de styles.css
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{COTE}" height="{COTE}"><path fill="{call}" d="{traces[0]}"/><path fill="{it}" d="{traces[1]}"/></svg>'
    for e in (1, 2, 3):
        fichier = f'ouverture-{nom}@{e}x.png'
        travail.append([svg, e, str(ios / fichier)])
        images.append({'idiom': 'universal', 'scale': f'{e}x', 'filename': fichier,
                       **({'appearances': [{'appearance': 'luminosity', 'value': 'dark'}]} if nom == 'sombre' else {})})
(ios / 'Contents.json').write_text(json.dumps({'images': images, 'info': {'version': 1, 'author': 'xcode'}}, indent=2) + '\n')
subprocess.run(['node', '-e', f'''const {{ chromium }} = require('playwright'); (async () => {{ const b = await chromium.launch();
for (const [svg, e, f] of JSON.parse(require('fs').readFileSync(0))) {{ const p = await b.newPage({{ viewport: {{ width: {COTE}, height: {COTE} }}, deviceScaleFactor: e }});
await p.setContent('<style>body{{margin:0}}svg{{display:block}}</style>' + svg); await p.screenshot({{ path: f, omitBackground: true }}); await p.close(); }} await b.close(); }})()'''],
               input=json.dumps(travail), text=True, check=True)
print(f'« CallIt! » : {large:.1f} dp de large (rond visible d’Android : 192)')
