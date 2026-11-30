"""Caméos : les cartes où un Pokémon apparaît dans l'illustration sans en être le sujet.
Source : « RotomAmiti's Cameo Pokémon Card Database » (Google Sheets public, onglets Gen 1 à Gen 9),
utilisée avec l'accord de son autrice (29/11/2026) : gratuit pour tous, toujours créditée avec le lien.
Entrée : le tableau exporté en TSV (gen, dex, pokemon, card, set, num, notes).
Sortie : data/cameos.json = { src, date, d: { n° Pokédex: [clés de cartes] }, n: { clé: note } }.
Une ligne n'est reliée à une carte de notre base que si le set ET le numéro (ou, sans numéro, un nom unique) collent ;
sinon elle est laissée de côté (jamais devinée). Usage : python3 outils/cameos.py fichier.tsv AAAA-MM-JJ"""
import json, re, sys, csv, unicodedata, collections

def N(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

# Noms de sets du tableau → id de nos sets (région, id), quand le nom anglais diffère
ALIAS = {
    'mep promos': ('en', 'mep'), 'sv promos': ('en', 'svp'), 'sm promos': ('en', 'smp'), 'swsh promos': ('en', 'swshp'),
    'xy promos': ('en', 'xyp'), 'bw promos': ('en', 'bwp'), 'wizards promos': ('en', 'basep'), 'nintendo promos': ('en', 'np'),
    'dp promos': ('en', 'dpp'), 'hgss promos': ('en', 'hgssp'),
    'm p promos': ('ja', 'M-P'), 's p promos': ('ja', 'S-P'), 'sv p promos': ('ja', 'SV-P'),
}
FIX = {'twlight masquerade': 'twilight masquerade'}  # faute de frappe du tableau

def main(tsv, date):
    db = json.load(open('data/cards.json'))
    sets = db['sets']
    byname = collections.defaultdict(list)
    for i, s in enumerate(sets):
        for v in s['name'].values():
            byname[N(v)].append(i)
    byid = {(s['reg'], s['id']): i for i, s in enumerate(sets)}
    cards = collections.defaultdict(list)
    for c in db['cards']:
        cards[c['s']].append(c)
    # nom anglais de chaque espèce, pris sur les cartes anglaises qui portent juste ce nom
    sp = collections.defaultdict(collections.Counter)
    for c in db['cards']:
        if c.get('dex') and c['n'].get('en'):
            sp[c['dex']][N(c['n']['en'])] += 1
    species = {k: v.most_common(1)[0][0] for k, v in sp.items()}
    key = lambda c: sets[c['s']]['reg'] + ':' + sets[c['s']]['id'] + ':' + c['num']
    numN = lambda n: re.sub(r'^0+(?=\d)', '', str(n).strip()).lower()
    # promos : « SM231 », « SWSH075 », « XY176 » chez nous, « 231 », « 75 », « 176 » dans le tableau
    bare = lambda n: re.sub(r'^0+(?=\d)', '', re.sub(r'^(sm|swsh|xy|bw|dp|hgss|svp|sv|mep|ns|np)(?=\d)', '', str(n).strip().lower()))
    rows = list(csv.DictReader(open(tsv, encoding='utf-8'), delimiter='\t'))
    out, notes, ok, ko = collections.defaultdict(list), {}, 0, collections.Counter()
    for r in rows:
        sn = FIX.get(N(r['set']), N(r['set']))
        cand = [byid[a]] if (a := ALIAS.get(sn)) and a[1] and a in byid else byname.get(sn, [])
        cand = sorted(cand, key=lambda i: sets[i]['reg'] != 'en')  # même nom en anglais et en japonais : l'anglais d'abord
        want, num, hit = N(r['card']), numN(r['num']), None
        for si in cand:
            pool = cards[si]
            names = lambda c: [x for x in (N(v) for v in c['n'].values()) if x]
            if num:
                m = [c for c in pool if numN(c['num']) == num] or ([c for c in pool if bare(c['num']) == num] if num.isdigit() else [])
                # le nom doit coller quand la carte a un nom latin (sinon set + numéro suffisent : cartes japonaises)
                # le nom doit coller ; carte sans nom latin (japonaise) : seulement si c'est ce Pokémon (n° Pokédex), sinon on ne relie pas
                m = [c for c in m if any(want and (want == x or (len(want) > 3 and want in x) or (len(x) > 3 and x in want)) for x in names(c))
                     or (not any(re.search('[a-z]', x) for x in names(c)) and c.get('dex') and species.get(c['dex']) and species[c['dex']] in want)]
            else:
                m = [c for c in pool if want in names(c)]
            if len(m) == 1:
                hit = m[0]; break
        if not hit:
            ko[r['set']] += 1; continue
        k, dex = key(hit), int(r['dex'])
        if k not in out[dex]:
            out[dex].append(k)
        if r['notes'].strip():
            notes[k + '|' + str(dex)] = r['notes'].strip()
        ok += 1
    res = {'src': "RotomAmiti's Cameo Pokémon Card Database",
           'url': 'https://docs.google.com/spreadsheets/d/18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY/htmlview',
           'date': date, 'd': {str(k): v for k, v in sorted(out.items())}, 'notes': notes}
    json.dump(res, open('data/cameos.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{ok} lignes reliées sur {len(rows)}, {sum(len(v) for v in out.values())} caméos, {len(out)} Pokémon')
    print('non reliées (set non trouvé ou numéro absent de notre base) :', sum(ko.values()))
    print(ko.most_common(25))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
