#!/usr/bin/env python3
"""Mots des noms de cartes de chaque jeu -> data/noms-jeux.json.
Sert à la recherche : quand un nom n'existe pas dans le jeu ouvert, l'appli propose
seulement le ou les jeux où il existe (« luffy » -> One Piece)."""
import json, os, re, sys, unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ICI, '..', 'data')
JEUX = {'pkm': 'cards.json', 'mtg': 'jeux/mtg.json', 'ygo': 'jeux/ygo.json', 'op': 'jeux/op.json', 'lor': 'jeux/lor.json',
        'fab': 'jeux/fab.json', 'rb': 'jeux/rb.json', 'gun': 'jeux/gun.json', 'dg': 'jeux/dg.json'}


def mots(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.findall(r'[a-z]{4,}', s)


def main():
    out = {}
    for g, f in JEUX.items():
        p = os.path.join(DATA, f)
        if not os.path.exists(p):
            continue
        t = set()
        for c in json.load(open(p, encoding='utf-8')).get('cards', []):
            n = c.get('n')
            for v in (n.values() if isinstance(n, dict) else [n]):
                if isinstance(v, str):
                    t.update(mots(v))
        out[g] = t
    res = {g: ' '.join(sorted(t)) for g, t in out.items()}
    dest = os.path.join(DATA, 'noms-jeux.json')
    json.dump(res, open(dest, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('noms-jeux.json :', {g: len(v.split()) for g, v in res.items()}, os.path.getsize(dest), 'octets')


if __name__ == '__main__':
    main()
