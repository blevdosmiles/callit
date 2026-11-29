"""Caméos : quels Pokémon apparaissent sur une carte sans être dans son nom (cartes Dresseur surtout).

Source : « RotomAmiti's Cameo Pokémon Card Database » (Google Sheets public, tenu par RotomAmiti).
Accord de l'autrice le 29/11/2026, à une condition : AUCUNE fonction qui utilise ces données ne doit être payante.
Toujours la citer avec un lien vers son tableau (CAMEO_URL dans app.js).

Lit les onglets Gen 1 à Gen 9 (une ligne = un Pokémon vu sur une carte), relie chaque ligne à une carte anglaise de
data/cards.json (nom de l'extension + numéro) et écrit data/cameos.json :
  { source, url, maj, lignes, reliees, dex: { "1": ["en:ecard2:136", ...] }, notes: { "en:ex7:93": "silhouette" } }
Les cartes japonaises, Jumbo et les lignes sans numéro ne sont pas reliées (elles restent dans son tableau).

Usage : python3 outils/cameos.py            (télécharge, relie, écrit)
        python3 outils/cameos.py --essai    (n'écrit rien, affiche le rapport)
        python3 outils/cameos.py --csv DOSSIER  (lit DOSSIER/<gid>.csv au lieu de télécharger, pour les tests)
"""
import csv, io, json, os, re, sys, time, unicodedata, urllib.request

SHEET = '18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY'
URL = f'https://docs.google.com/spreadsheets/d/{SHEET}/htmlview'
GIDS = ['0', '2112540589', '1642805847', '623394955', '907311085', '1750206679', '2096460131', '692781906', '1784063283']  # Gen 1 à Gen 9
SORTIE = 'data/cameos.json'

# Noms d'extension de son tableau → nom anglais dans data/cards.json, quand ils diffèrent
ALIAS = {
    'xy promos': 'XY Black Star Promos', 'sm promos': 'SM Black Star Promos', 'sv promos': 'SVP Black Star Promos',
    'swsh promos': 'SWSH Black Star Promos', 'bw promos': 'BW Black Star Promos', 'dp promos': 'DP Black Star Promos',
    'hgss promos': 'HGSS Black Star Promos', 'wizards promos': 'Wizards Black Star Promos', 'nintendo promos': 'Nintendo Black Star Promos',
    'mep promos': 'MEP Black Star Promos', 'expedition': 'Expedition Base Set', 'heartgold & soulsilver': 'HeartGold SoulSilver',
    'twlight masquerade': 'Twilight Masquerade', 'pokemon rumble': 'Pokémon Rumble', 'pokemon go': 'Pokémon GO',
}
# Sous-ensembles rangés à part chez nous : numéro qui commence par TG, GG, SV
SOUS = {'TG': ' Trainer Gallery', 'GG': ' Galarian Gallery', 'SV': ' Shiny Vault'}


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\s+', ' ', s).strip()


def num_cle(n):
    """« 036 » et « 36 » se valent ; « TG01 » et « TG1 » aussi."""
    m = re.fullmatch(r'([A-Za-z-]*?)0*(\d+)([a-z]?)', (n or '').strip())
    return (m.group(1).upper() + m.group(2) + m.group(3)) if m else (n or '').strip().upper()


def telecharger(gid):
    url = f'https://docs.google.com/spreadsheets/d/{SHEET}/export?format=csv&gid={gid}'
    for essai in range(6):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'CallIt-cameos/1.0'})
            with urllib.request.urlopen(req, timeout=60) as r:
                t = r.read().decode('utf-8')
            if t.startswith('Ndex'):
                return t
            raise ValueError('réponse inattendue')
        except Exception as e:  # 429 : Google limite les téléchargements rapprochés
            attente = 10 * (essai + 1)
            print(f'  onglet {gid} : {e}, nouvel essai dans {attente} s')
            time.sleep(attente)
    raise SystemExit(f'Onglet {gid} illisible : rien n’est écrit.')


def lignes(texte):
    dex = poke = ''
    for r in list(csv.reader(io.StringIO(texte)))[1:]:
        r = (r + [''] * 6)[:6]
        if r[0].strip():
            dex = r[0].strip()
        if r[1].strip():
            poke = r[1].strip()
        if r[2].strip():
            yield {'dex': dex, 'poke': poke, 'carte': r[2].strip(), 'set': r[3].strip(), 'num': r[4].strip(), 'note': r[5].strip()}


def main():
    essai = '--essai' in sys.argv
    dossier = sys.argv[sys.argv.index('--csv') + 1] if '--csv' in sys.argv else None
    db = json.load(open('data/cards.json', encoding='utf-8'))
    sets = db['sets']
    par_nom = {}
    for i, s in enumerate(sets):
        if s['reg'] == 'en' and s['name'].get('en'):
            par_nom[norm(s['name']['en'])] = i
    par_carte = {}
    for c in db['cards']:
        s = sets[c['s']]
        if s['reg'] == 'en':
            par_carte[(c['s'], num_cle(str(c.get('num', ''))))] = f"en:{s['id']}:{c['num']}"

    toutes = []
    for k, gid in enumerate(GIDS):
        t = open(os.path.join(dossier, gid + '.csv'), encoding='utf-8').read() if dossier else telecharger(gid)
        toutes += list(lignes(t))
        if not dossier and k < len(GIDS) - 1:
            time.sleep(4)
    if len(toutes) < 1000:
        raise SystemExit(f'Seulement {len(toutes)} lignes lues : tableau changé ? Rien n’est écrit.')

    dex, notes, manque = {}, {}, {}
    for l in toutes:
        if not l['dex'].isdigit() or 'jumbo' in l['note'].lower():
            continue
        nom = norm(l['set'])
        base = ALIAS.get(nom, l['set'].strip())
        n = num_cle(l['num'])
        cands = [norm(base)]
        for pre, suf in SOUS.items():
            if n.startswith(pre):
                cands.insert(0, norm(base + suf))
                if pre == 'GG':
                    cands.insert(0, norm('Crown Zenith Galarian Gallery'))
        cle = None
        for cn in cands:
            si = par_nom.get(cn)
            if si is not None and (si, n) in par_carte:
                cle = par_carte[(si, n)]
                break
        if not cle:
            manque[l['set']] = manque.get(l['set'], 0) + 1
            continue
        lst = dex.setdefault(str(int(l['dex'])), [])
        if cle not in lst:
            lst.append(cle)
        if l['note']:
            notes[cle + '|' + str(int(l['dex']))] = l['note'][:60]

    reliees = sum(len(v) for v in dex.values())
    print(f'{len(toutes)} lignes, {reliees} caméos reliés à une carte anglaise, {len(dex)} Pokémon.')
    print('Non reliées (extension : lignes) :', '; '.join(f'{k}={v}' for k, v in sorted(manque.items(), key=lambda x: -x[1])[:60]))
    if essai:
        return
    out = {'source': "RotomAmiti's Cameo Pokémon Card Database", 'url': URL, 'maj': time.strftime('%Y-%m-%d'),
           'lignes': len(toutes), 'reliees': reliees, 'dex': dex, 'notes': notes}
    json.dump(out, open(SORTIE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print('Écrit', SORTIE)


if __name__ == '__main__':
    main()
