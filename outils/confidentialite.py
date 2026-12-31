#!/usr/bin/env python3
"""Politique de confidentialité : un seul texte par langue, montré par la page publique et par l'appli.

Le texte est dans outils/confidentialite/<langue>.md. Ce script en fait confidentialite.html (français) et
confidentialite-<langue>.html ; l'appli (#/confidentialite, app/pages-texte.js) affiche le contenu de la page de sa langue. Ne jamais
corriger les .html à la main. C'est un texte légal : un changement de fond se fait valider avant d'être mis en ligne.

Une ligne = un bloc, et la ligne n dit la même chose dans les cinq langues :
  # titre          > première : date de mise à jour, dernière : mention du bas          ## repère | titre de partie
  - puce           | tableau (sa première ligne donne les titres ; 4 colonnes : les services, 2 : les durées)
  **début en gras**          [texte](#repère) : lien vers une partie

Usage : python3 outils/confidentialite.py             refait les pages
        python3 outils/confidentialite.py --verifier  s'arrête si une langue n'a pas les mêmes lignes, ou si une page n'est pas à jour
"""
import html, os, re, sys

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI); SITE = 'https://callitcards.com/'
LANGUES = {'fr': ('Français', 'Sommaire', 'Politique de confidentialité de CallIt! : le site web et les applis iPhone et Android.'),
           'en': ('English', 'Contents', 'CallIt! privacy policy: the website and the iPhone and Android apps.'),
           'de': ('Deutsch', 'Inhalt', 'Datenschutzerklärung von CallIt!: Website und Apps für iPhone und Android.'),
           'es': ('Español', 'Índice', 'Política de privacidad de CallIt!: la web y las apps para iPhone y Android.'),
           'it': ('Italiano', 'Indice', 'Informativa sulla privacy di CallIt!: il sito e le app per iPhone e Android.')}
page = lambda l: 'confidentialite' + ('' if l == 'fr' else '-' + l) + '.html'
genre = lambda x: x.split(' ')[0] if re.match(r'(#+|>|-|\|) ', x) else 'p'

STYLE = '''  :root { --bg: #ebebe8; --surface: #ffffff; --ink: #16161a; --muted: #5c5c56; --line: #d6d6d1; --gain: #0a7a44; color-scheme: light; }
  @media (prefers-color-scheme: dark) { :root { --bg: #18181b; --surface: #232327; --ink: #ececea; --muted: #a3a39b; --line: #303035; --gain: #4cc98a; color-scheme: dark; } }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; overflow-wrap: break-word; }
  main { max-width: 720px; margin: 0 auto; padding: 24px 16px 32px; }
  h1 { font-size: 28px; line-height: 1.2; margin: 0 0 8px; }
  h2 { font-size: 18px; line-height: 1.3; margin: 0; }
  p, ul, dl, dd { margin: 0; }
  a { color: var(--gain); }
  .it { color: var(--gain); }
  .cf-langues { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0 0 16px; font-size: 14px; }
  .cf-langues a { color: var(--muted); }
  .cf-note, .cf-som summary { color: var(--muted); font-size: 14px; }
  .cf-som { margin-top: 12px; }
  .cf-som summary { cursor: pointer; }
  .cf-som ul { list-style: none; padding: 0; margin-top: 8px; columns: 2 260px; column-gap: 24px; }
  .cf-som li { padding: 4px 0; break-inside: avoid; }
  section { margin-top: 24px; scroll-margin-top: 16px; }
  section > * + * { margin-top: 12px; }
  section > h2 + *, section li + li { margin-top: 8px; }
  section ul { padding-left: 24px; }
  .cf-bloc { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 16px; }
  .cf-bloc > div + div { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 12px; }
  dt { font-weight: 600; }
  .cf-serv dt { display: flex; justify-content: space-between; gap: 16px; }
  .cf-serv dt span { color: var(--muted); font-weight: 400; font-size: 14px; text-align: right; }
  dd { margin-top: 4px; }
  dd i { font-style: normal; color: var(--muted); }
  @media (min-width: 600px) { .cf-dur > div { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; } .cf-dur dd { margin-top: 0; } }
  .cf-note.cf-fin { border-top: 1px solid var(--line); margin-top: 32px; padding-top: 16px; }'''


def lire(l):
    return [x for x in open(os.path.join(ICI, 'confidentialite', l + '.md'), encoding='utf-8').read().split('\n') if x.strip()]


def ecarts(l, fr, lu):
    """Ce qui n'est pas dit pareil : genre de chaque ligne, repères, colonnes, gras, liens et adresses, nombres."""
    e = [] if len(fr) == len(lu) else [f'{l} : {len(lu)} lignes au lieu de {len(fr)}']
    for n, (a, b) in enumerate(zip(fr, lu), 1):
        cle = lambda x: (genre(x), x.split(' | ')[0] if genre(x) == '##' else '', x.count('|'), x.startswith('**'), x.count('**'), re.findall(r'\]\((#[\w-]+)\)', x),
                         sorted(re.findall(r'[\w.]+@[\w.]+\w|\b[\w-]+\.(?:com|it|io)\b', x)))
        nombres = lambda x: sorted(re.findall(r'\d+', x))
        if cle(a) != cle(b): e.append(f'{l}.md, ligne {n} : pas la même forme qu’en français\n    {a[:110]}\n    {b[:110]}')
        elif nombres(a) != nombres(b): e.append(f'{l}.md, ligne {n} : nombres {nombres(b)} au lieu de {nombres(a)}')
    return e


def texte(x, l):
    x = html.escape(x, quote=False)
    if l == 'fr': x = re.sub(r' (?=[:;!?»])', '\u00a0', x).replace('« ', '«\u00a0')
    x = re.sub(r'(\d) (?=[^\W\d])', '\\1\u00a0', x)  # « 30 jours », « 1 km » : jamais coupés en fin de ligne
    x = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', x)
    x = re.sub(r'\[(.+?)\]\((#[\w-]+)\)', r'<a href="\2">\1</a>', x)
    x = re.sub(r'[\w.]+@[\w.]+\w', lambda m: f'<a href="mailto:{m.group(0)}">{m.group(0)}</a>', x)
    x = x.replace('garanteprivacy.it', '<a href="https://www.garanteprivacy.it" rel="noopener">garanteprivacy.it</a>')
    return x.replace('CallIt!', 'Call<span class="it">It!</span>')


def corps(lignes, l):
    """Le contenu commun à la page et à l'appli : date, sommaire, parties, mention du bas."""
    t = lambda x: texte(x, l)
    parties, notes, i = [], [], 0
    while i < len(lignes):
        x = lignes[i]; g = genre(x)
        if g == '>': notes.append(x[2:])
        elif g == '##': r, titre = x[3:].split(' | '); parties.append((r, titre, []))
        elif g in ('-', '|'):
            j = i
            while j < len(lignes) and genre(lignes[j]) == g: j += 1
            if g == '-': h = '<ul>\n' + ''.join(f'<li>{t(y[2:])}</li>\n' for y in lignes[i:j]) + '</ul>'
            else:
                tete, *rangs = [[c.strip() for c in y.strip('| ').split(' | ')] for y in lignes[i:j]]
                if len(tete) == 4: h = '<dl class="cf-bloc cf-serv">\n' + ''.join(f'<div><dt>{t(a)} <span>{t(d)}</span></dt><dd>{t(b)}</dd><dd><i>{t(tete[2])}</i> {t(c)}</dd></div>\n' for a, b, c, d in rangs) + '</dl>'
                else: h = '<dl class="cf-bloc cf-dur">\n' + ''.join(f'<div><dt>{t(a)}</dt><dd>{t(b)}</dd></div>\n' for a, b in rangs) + '</dl>'
            parties[-1][2].append(h); i = j; continue
        elif g == 'p': parties[-1][2].append(f'<p>{t(x)}</p>')
        i += 1
    som = ''.join(f'<li><a href="#{r}">{t(titre)}</a></li>\n' for r, titre, _ in parties)
    sections = ''.join(f'<section id="{r}"{" class=" + chr(34) + "cf-bloc" + chr(34) if n == 0 else ""}><h2>{t(titre)}</h2>\n' + '\n'.join(b) + '\n</section>\n' for n, (r, titre, b) in enumerate(parties))
    return f'<p class="cf-note">{t(notes[0])}</p>\n<details class="cf-som"><summary>{LANGUES[l][1]}</summary>\n<ul>\n{som}</ul></details>\n{sections}<p class="cf-note cf-fin">{t(notes[1])}</p>'


def rendu(l, lignes):
    titre = lignes[0][2:]
    alt = ''.join(f'<link rel="alternate" hreflang="{x}" href="{SITE}{page(x)}">\n' for x in LANGUES) + f'<link rel="alternate" hreflang="x-default" href="{SITE}{page("en")}">'
    nav = '\n'.join(f'<b lang="{x}">{LANGUES[x][0]}</b>' if x == l else f'<a href="{page(x)}" lang="{x}" hreflang="{x}">{LANGUES[x][0]}</a>' for x in LANGUES)
    return f'''<!doctype html>
<html lang="{l}">
<!-- Page faite par outils/confidentialite.py à partir de outils/confidentialite/{l}.md : ne pas la corriger à la main. -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(titre, quote=False)} · CallIt!</title>
<meta name="description" content="{html.escape(LANGUES[l][2])}">
<link rel="canonical" href="{SITE}{page(l)}">
{alt}
<link rel="icon" href="icons/icon.svg" type="image/svg+xml">
<style>
{STYLE}
</style>
</head>
<body>
<main>
<nav class="cf-langues">
{nav}
</nav>
<h1>{texte(titre, l)}</h1>
<div data-texte>
{corps(lignes, l)}
</div>
</main>
</body>
</html>
'''


def main():
    lus = {l: lire(l) for l in LANGUES if os.path.exists(os.path.join(ICI, 'confidentialite', l + '.md'))}
    faux = [f'{l}.md manque' for l in LANGUES if l not in lus] + [e for l in lus if l != 'fr' for e in ecarts(l, lus['fr'], lus[l])]
    reperes = {x[3:].split(' | ')[0] for x in lus['fr'] if x.startswith('## ')}
    faux += [f'fr.md : lien vers « {r} », qui n’existe pas' for x in lus['fr'] for r in re.findall(r'\]\(#([\w-]+)\)', x) if r not in reperes]
    for l, lignes in lus.items():
        f, h = os.path.join(RACINE, page(l)), rendu(l, lignes)
        if '--verifier' in sys.argv:
            if not os.path.exists(f) or open(f, encoding='utf-8').read() != h: faux.append(f'{page(l)} n’est pas à jour : python3 outils/confidentialite.py')
        else: open(f, 'w', encoding='utf-8').write(h)
    print('\n'.join(faux) or f'{len(lus)} langues, {len(lus["fr"])} lignes chacune : tout est pareil.')
    return 1 if faux else 0


if __name__ == '__main__': sys.exit(main())
