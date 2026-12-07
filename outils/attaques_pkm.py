"""Noms des attaques et des talents des cartes Pokémon, dans toutes les langues, pour reconnaître une carte au texte lu.

Quand le dessin est flou (reflet holo, carte tenue en main), le texte lu sur la photo contient souvent le nom d'une attaque
(« Call of the Night », « Danseflamme ») : c'est presque toujours une carte précise, même quand le nom du Pokémon est mal lu.

Source : copie locale du dépôt public tcgdex/cards-database (lu comme du texte, jamais exécuté).
Sortie : data/attaques-pkm.json = {"nom en minuscules sans accents": "@fr,it clé1 clé2 …"} ; seules les cartes de data/cards.json gardées.
Le 1er mot « @… » donne les langues où ce nom est imprimé : il sert à reconnaître la langue d'une carte au même dessin
dans plusieurs langues (Scanner mon album, 07/12/2026).
Usage : python3 outils/attaques_pkm.py DOSSIER_TCGDEX data/attaques-pkm.json
"""
import json, os, sys, unicodedata
sys.path.insert(0, os.path.dirname(__file__))
from sources_base import sans_commentaires, bloc, objets, langues, lire_set  # noqa: E402


def norm(s):
    s = unicodedata.normalize('NFD', s).replace('’', "'").replace('`', "'")
    return ''.join(ch for ch in s if not unicodedata.combining(ch)).lower().strip()


def noms(b):
    out = {}
    for o in objets(b or ''):
        for lg, v in langues(bloc(o, 'name') or '').items():
            n = norm(v)
            if len(n) >= 5 and not n.isdigit():
                out.setdefault(n, set()).add(lg)
    return out


def main(racine, sortie, cartes='data/cards.json'):
    d = json.load(open(cartes, encoding='utf-8'))
    sets = d['sets']
    connues = {f"{sets[c['s']]['reg']}:{sets[c['s']]['id']}:{c['num']}" for c in d['cards']}
    index, lgs = {}, {}
    for reg, base in (('en', 'data'), ('ja', 'data-asia')):
        bdir = os.path.join(racine, base)
        for serie in sorted(os.listdir(bdir)):
            sdir = os.path.join(bdir, serie)
            if not os.path.isdir(sdir):
                continue
            for fichier in sorted(os.listdir(sdir)):
                chemin, cdir = os.path.join(sdir, fichier), os.path.join(sdir, fichier)[:-3]
                if not fichier.endswith('.ts') or not os.path.isdir(cdir):
                    continue
                try:
                    sid = lire_set(chemin)['id'] or fichier[:-3]
                except (OSError, ValueError, AttributeError):
                    continue
                for cf in sorted(os.listdir(cdir)):
                    cle = f'{reg}:{sid}:{cf[:-3]}'
                    if not cf.endswith('.ts') or cle not in connues:
                        continue
                    with open(os.path.join(cdir, cf), encoding='utf-8') as f:
                        t = sans_commentaires(f.read())
                    for n, ls in list(noms(bloc(t, 'attacks')).items()) + list(noms(bloc(t, 'abilities')).items()):
                        index.setdefault(n, []).append(cle)
                        lgs.setdefault(n, set()).update(ls)
    out = {n: ' '.join(['@' + ','.join(sorted(lgs[n]))] + list(dict.fromkeys(v))) for n, v in sorted(index.items())}
    if len(out) < 5000:
        sys.exit(f'ERREUR : trop peu de noms ({len(out)}). Rien enregistré.')
    with open(sortie, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} noms d\'attaques ou de talents, {sum(len(v) for v in index.values())} liens vers {len({k for v in index.values() for k in v})} cartes')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
