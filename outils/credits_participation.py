"""Crédits de participation du mois écoulé (choix de Jérémie du 29/11/2026, outils/supabase/credits.sql).

Lit dans R2 (bucket callit-site) ce que tient le fil « avis des visiteurs » :
  points/<uid>.json          {t, m: {AAAA-MM: points}, c: {AAAA-MM: défauts confirmés par au moins un autre compte}, ok, ko}
  classement/<AAAA-MM>.json  {uid: points nets du mois}
et donne, pour le mois précédent :
  - 10 crédits par défaut confirmé (c[mois], pas les points bruts : les votes sans compte se truquent facilement) ;
    le plafond par compte (300 par mois) et le plafond global sont appliqués par la base (fonction crediter) ;
  - 1 000, 600 et 400 crédits au top 3 du classement (points ≤ 0 ignorés).
Une seule fois par mois : un reçu credits-verses/<AAAA-MM>.json est écrit dans R2, et le script s'arrête s'il existe.

Variables : R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (callit-site),
SUPABASE_URL, SUPABASE_SERVICE_KEY (clé secrète « sb_secret_… », en secret du dépôt). Option --essai : calcule sans rien verser.
"""
import datetime, json, os, sys, urllib.request

PAR_DEFAUT = 10
TOP3 = [1000, 600, 400]


def mois_precedent(auj=None):
    auj = auj or datetime.date.today()
    d = auj.replace(day=1) - datetime.timedelta(days=1)
    return f'{d.year:04d}-{d.month:02d}'


def calcul(mois, points, classement):
    """points : {uid: contenu de points/<uid>.json} ; classement : {uid: points du mois}. Renvoie [(uid, nb, motif)]."""
    dons = []
    for uid, p in sorted(points.items()):
        c = int(((p or {}).get('c') or {}).get(mois) or 0)
        if c > 0:
            dons.append((uid, c * PAR_DEFAUT, 'participation'))
    top = sorted(((u, v) for u, v in (classement or {}).items() if isinstance(v, (int, float)) and v > 0), key=lambda x: (-x[1], x[0]))
    for (uid, _), nb in zip(top, TOP3):
        dons.append((uid, nb, 'top3_mois'))
    return dons


def r2():
    import boto3
    s3 = boto3.client('s3', endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
                      aws_access_key_id=os.environ['R2_ACCESS_KEY_ID'], aws_secret_access_key=os.environ['R2_SECRET_ACCESS_KEY'],
                      region_name='auto')
    return s3, os.environ.get('R2_BUCKET', 'callit-site')


def lire(s3, b, cle):
    try:
        return json.loads(s3.get_object(Bucket=b, Key=cle)['Body'].read())
    except s3.exceptions.NoSuchKey:
        return None


def crediter(uid, nb, motif):
    url = os.environ['SUPABASE_URL'].rstrip('/') + '/rest/v1/rpc/crediter'
    cle = os.environ['SUPABASE_SERVICE_KEY']
    req = urllib.request.Request(url, data=json.dumps({'uid': uid, 'nb': nb, 'motif': motif}).encode(), method='POST',
                                 headers={'apikey': cle, 'Authorization': 'Bearer ' + cle, 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return int(json.loads(r.read() or '0') or 0)


def main():
    essai = '--essai' in sys.argv
    mois = mois_precedent()
    s3, b = r2()
    recu = f'credits-verses/{mois}.json'
    if lire(s3, b, recu) is not None:
        print(f'{mois} : déjà versé, rien à faire')
        return
    points = {}
    for page in s3.get_paginator('list_objects_v2').paginate(Bucket=b, Prefix='points/'):
        for o in page.get('Contents', []):
            uid = o['Key'][len('points/'):].removesuffix('.json')
            if uid:
                points[uid] = lire(s3, b, o['Key'])
    dons = calcul(mois, points, lire(s3, b, f'classement/{mois}.json') or {})
    print(f'{mois} : {len(dons)} versements prévus, {sum(n for _, n, _ in dons)} crédits demandés')
    if essai:
        return
    verse = []
    for uid, nb, motif in dons:
        try:
            verse.append({'uid': uid, 'motif': motif, 'demande': nb, 'donne': crediter(uid, nb, motif)})
        except Exception as e:  # compte supprimé, réseau… : on note et on continue
            verse.append({'uid': uid, 'motif': motif, 'demande': nb, 'donne': 0, 'erreur': type(e).__name__})
    s3.put_object(Bucket=b, Key=recu, Body=json.dumps({'mois': mois, 'le': datetime.datetime.utcnow().isoformat() + 'Z', 'versements': verse}).encode(),
                  ContentType='application/json')
    print(f'{mois} : {sum(v["donne"] for v in verse)} crédits donnés')


if __name__ == '__main__':
    main()
