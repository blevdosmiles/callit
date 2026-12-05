"""Ajoute le nom de l'événement ou de l'offre qui a distribué chaque promo déjà dans la base (champ ev de data/cards.json).

Source : CardCorpus (CC BY 4.0), variante standard de chaque carte → distributions (ex. « Van Gogh Museum », « Japan Post
Stamp Box »). Ainsi la recherche trouve « van gogh » ou « stamp », et la fiche affiche l'événement (04/12/2026).
Relié par le numéro (ou l'identifiant CardCorpus), et seulement si l'espèce concorde quand les deux en ont une.
Une carte qui a déjà ev garde son ev. Champ pr = 1 : carte de récompense (tournoi, concours) ou cadeau du personnel, tirée
en très petit nombre : sans cote, la fiche ne montre pas les prix eBay (des reproductions) mais une mise en garde.

Usage : python3 outils/evenements_promos.py              (lit raw.githubusercontent.com)
        python3 outils/evenements_promos.py --dossier copie/   (copie/<catalogue>/<set>.json déjà téléchargés)
"""
import json, os, sys, urllib.request

SOURCE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1/sets/%s.json'
# Set de la base (id, région) → set CardCorpus
SETS = {('S-P', 'ja'): 'japanese/sword-shield-promos', ('SV-P', 'ja'): 'japanese/scarlet-violet-promos',
        ('M-P', 'ja'): 'japanese/mega-evolution-promos',
        ('basep', 'en'): 'english/wizards-black-star-promos', ('np', 'en'): 'english/nintendo-black-star-promos',
        ('dpp', 'en'): 'english/dp-black-star-promos', ('hgssp', 'en'): 'english/hgss-black-star-promos',
        ('bwp', 'en'): 'english/bw-black-star-promos', ('xyp', 'en'): 'english/xy-black-star-promos',
        ('smp', 'en'): 'english/sm-black-star-promos', ('swshp', 'en'): 'english/swsh-black-star-promos',
        ('svp', 'en'): 'english/sv-black-star-promos', ('mep', 'en'): 'english/me-black-star-promos',
        # promos japonaises ajoutées depuis CardCorpus (outils/ajouter_cardcorpus.py, PR #274) : seulement le champ pr
        ('CoroCoro-P', 'ja'): 'japanese/corocoro-comics', ('MP', 'ja'): 'japanese/miscellaneous-promos',
        ('P-P', 'ja'): 'japanese/p-promos', ('J-P', 'ja'): 'japanese/j-promos', ('ADV-P', 'ja'): 'japanese/adv-promos',
        ('PLAY', 'ja'): 'japanese/play-promos', ('T-P', 'ja'): 'japanese/t-promos', ('PCG-P', 'ja'): 'japanese/pcg-promos',
        ('DP-P', 'ja'): 'japanese/diamond-pearl-promos', ('PPP', 'ja'): 'japanese/ppp-promos',
        ('DPt-P', 'ja'): 'japanese/platinum-promos', ('L-P', 'ja'): 'japanese/legend-promos',
        ('BW-P', 'ja'): 'japanese/black-white-promos', ('XY-P', 'ja'): 'japanese/xy-promos',
        ('SM-P', 'ja'): 'japanese/sun-moon-promos', ('S8a-P', 'ja'): 'japanese/promo-card-pack-25th-anniversary-edition'}


def lire(sid, dossier):
    if dossier:
        chemin = os.path.join(dossier, {'japanese': 'jp', 'english': 'en'}[sid.split('/')[0]], sid.split('/')[1] + '.json')
        return json.load(open(chemin, encoding='utf-8'))
    req = urllib.request.Request(SOURCE % sid, headers={'User-Agent': 'CallIt-donnees'})
    return json.load(urllib.request.urlopen(req, timeout=60))


def cle(num):
    n = str(num).upper()
    pre = n.rstrip('0123456789')
    return pre + (n[len(pre):].lstrip('0') or '0')


def main():
    args = sys.argv[1:]
    dossier = args[1] if args[:1] == ['--dossier'] else None
    d = json.load(open('data/cards.json', encoding='utf-8'))
    total = 0
    for (sid, reg), src in SETS.items():
        idx = [k for k, s in enumerate(d['sets']) if s['id'] == sid and s['reg'] == reg]
        if not idx:
            continue
        j = lire(src, dossier)
        ev = {}
        for c in j['cards']:
            n = (c.get('number') or {}).get('short')
            vs = c.get('variants') or []
            v = next((v for v in vs if v.get('id') == c.get('defaultVariant')), vs[0] if vs else {})
            ds = v.get('distributions') or []
            esp = {x['id'] for x in c.get('species') or []}
            pr = any(x.get('as') == 'prize' or x.get('category') == 'staff' for x in ds)
            nom = ds[0]['name'] if len(ds) == 1 else None
            for k in {cle(n) if n else None, cle(c['id'])} - {None}:
                ev.setdefault(k, []).append((nom, esp, pr))
        n = npr = 0
        for c in d['cards']:
            if c['s'] not in idx:
                continue
            cands = ev.get(cle(c['num'])) or []
            if len(cands) != 1:
                continue
            nom, esp, pr = cands[0]
            if c.get('dex') and esp and c['dex'] not in esp:
                continue
            if nom and not c.get('ev'):
                c['ev'] = nom
                n += 1
            if pr:
                c['pr'] = 1
                npr += 1
        print('%s (%s) : %d événements ajoutés, %d cartes de récompense' % (sid, reg, n, npr))
        total += n
    with open('data/cards.json', 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print('Total : %d' % total)


if __name__ == '__main__':
    main()
