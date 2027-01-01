#!/usr/bin/env python3
"""Vérifie toutes les pages HTML du site (sans réseau).

Ce qui est contrôlé, page par page :
- structure : <!doctype html>, <html lang>, <title>, charset, viewport, balises mal fermées,
  id en double, attributs en double ;
- SEO (pages publiques) : description, canonical (qui doit pointer vers la page elle-même),
  hreflang vers des pages qui existent ;
- liens internes (href, src, srcset) vers des fichiers qui n'existent pas dans le dépôt ;
- politique de sécurité : chaque script écrit dans la page doit y avoir sa bonne empreinte, sinon le
  navigateur le refuse sans rien dire (la salle 3D ne s'ouvrait plus le 01/01/2027) ;
- sitemap.xml et sitemaps/ : chaque adresse doit correspondre à une page existante.

Usage : python3 outils/verifier_html.py [--max N] [fichiers ou dossiers...]
Code de sortie 1 s'il reste au moins une erreur.
"""
import base64
import hashlib
import os
import re
import sys
from collections import defaultdict
from html.parser import HTMLParser
from multiprocessing import Pool
from urllib.parse import unquote, urlsplit

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://callitcards.com"
VIDES = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
         "source", "track", "wbr"}
# Balises dont la fermeture est facultative en HTML : on ne les signale pas.
FERMETURE_FACULTATIVE = {"p", "li", "dt", "dd", "tr", "td", "th", "thead", "tbody", "tfoot",
                         "option", "optgroup", "colgroup", "caption", "rb", "rt", "rp",
                         "html", "head", "body"}
IGNORES = {".git", "node_modules", "vendor", "mobile", "supabase", "cloudflare", "__pycache__"}
# Pages qui ne sont pas des pages du site (mails, aperçus) : pas de contrôle SEO.
SANS_SEO = ("emails/", "salle3d/", "boutique3d/", "vitrine/", "modele-defauts/")
# Morceaux de page (textes des guides, modèles de mails) : seulement les balises et les liens.
MORCEAUX = ("guides/", "emails/")


class Lecteur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pile = []
        self.erreurs = []
        self.ids = defaultdict(int)
        self.liens = []          # (attribut, valeur)
        self.titre = None
        self._dans_titre = False
        self.lang = None
        self.meta = {}
        self.canonical = None
        self.hreflang = []
        self.charset = False
        self.dans_template = 0
        self.dans_svg = 0

    def _ligne(self):
        return self.getpos()[0]

    def handle_starttag(self, tag, attrs):
        noms = [a for a, _ in attrs]
        doubles = {a for a in noms if noms.count(a) > 1}
        for a in sorted(doubles):
            self.erreurs.append((self._ligne(), f"attribut « {a} » en double sur <{tag}>"))
        d = dict(attrs)
        if "id" in d and d["id"] and not self.dans_template:
            self.ids[d["id"]] += 1
            if self.ids[d["id"]] == 2:
                self.erreurs.append((self._ligne(), f"id « {d['id']} » en double"))
        if tag == "html":
            self.lang = d.get("lang")
        elif tag == "title":
            self._dans_titre = True
            self.titre = ""
        elif tag == "meta":
            if "charset" in d:
                self.charset = True
            if d.get("name"):
                self.meta[d["name"].lower()] = d.get("content") or ""
        elif tag == "link":
            rel = (d.get("rel") or "").lower().split()
            if "canonical" in rel:
                self.canonical = d.get("href")
            if "alternate" in rel and d.get("hreflang"):
                self.hreflang.append((d["hreflang"], d.get("href") or ""))
        elif tag == "img" and "alt" not in d:
            self.erreurs.append((self._ligne(), "image sans attribut alt"))
        elif tag == "template":
            self.dans_template += 1
        for a in ("href", "src", "poster"):
            if d.get(a):
                self.liens.append((self._ligne(), d[a]))
        if d.get("srcset"):
            for morceau in d["srcset"].split(","):
                u = morceau.strip().split(" ")[0]
                if u:
                    self.liens.append((self._ligne(), u))
        if tag in ("svg", "math"):
            self.dans_svg += 1
        if tag not in VIDES:
            self.pile.append((tag, self._ligne()))

    def handle_startendtag(self, tag, attrs):
        # Dans un <svg>, <path/> est bien fermé. En HTML, <div/> ne l'est pas : on le traite
        # comme une ouverture.
        self.handle_starttag(tag, attrs)
        if (self.dans_svg or tag == "svg") and tag not in VIDES:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in VIDES:
            return
        if tag == "title":
            self._dans_titre = False
        if tag == "template":
            self.dans_template = max(0, self.dans_template - 1)
        if tag in ("svg", "math"):
            self.dans_svg = max(0, self.dans_svg - 1)
        if not any(t == tag for t, _ in self.pile):
            self.erreurs.append((self._ligne(), f"</{tag}> fermé sans avoir été ouvert"))
            return
        while self.pile:
            t, l = self.pile.pop()
            if t == tag:
                break
            if t not in FERMETURE_FACULTATIVE:
                self.erreurs.append((l, f"<{t}> jamais fermé (avant </{tag}> ligne {self._ligne()})"))

    def handle_data(self, data):
        if self._dans_titre:
            self.titre += data


def fichier_local(url, page):
    """Chemin du fichier du dépôt visé par un lien, ou None si le lien n'est pas local."""
    if url.startswith(SITE + "/") or url == SITE:
        url = url[len(SITE):] or "/"
    p = urlsplit(url)
    if p.scheme or p.netloc or url.startswith(("#", "data:", "javascript:", "mailto:", "tel:")):
        return None
    chemin = unquote(p.path)
    if not chemin:
        return None
    if "${" in chemin or "{{" in chemin:
        return None
    if chemin.startswith("/"):
        cible = os.path.join(RACINE, chemin.lstrip("/"))
    else:
        cible = os.path.join(os.path.dirname(page), chemin)
    cible = os.path.normpath(cible)
    if chemin.endswith("/") or os.path.isdir(cible):
        cible = os.path.join(cible, "index.html")
    return cible


def scripts_refuses(texte):
    """Scripts écrits dans la page que sa politique de sécurité (par empreintes) refuse."""
    csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]*)"', texte)
    regle = csp and re.search(r"script-src([^;]*)", csp[1])
    if not regle or "'sha256-" not in regle[1]:
        return []
    erreurs = []
    for m in re.finditer(r"<script([^>]*)>(.*?)</script>", texte, re.S | re.I):
        if re.search(r"\bsrc\s*=|application/(ld\+)?json", m[1]):
            continue
        h = base64.b64encode(hashlib.sha256(m[2].encode("utf-8")).digest()).decode()
        if f"'sha256-{h}'" not in regle[1]:
            erreurs.append((texte.count("\n", 0, m.start()) + 1, f"script refusé par la politique de sécurité : mettre 'sha256-{h}' dans script-src"))
    return erreurs


def verifier(page):
    rel = os.path.relpath(page, RACINE).replace(os.sep, "/")
    try:
        with open(page, encoding="utf-8") as f:
            texte = f.read()
    except UnicodeDecodeError:
        return rel, [(0, "fichier pas en UTF-8")]
    erreurs = []
    morceau = rel.startswith(MORCEAUX)
    if not morceau and not re.match(r"\s*<!doctype html>", texte, re.I):
        erreurs.append((1, "pas de <!doctype html> au début"))
    lec = Lecteur()
    lec.feed(texte)
    lec.close()
    erreurs += lec.erreurs
    erreurs += scripts_refuses(texte)
    for t, l in lec.pile:
        if t not in FERMETURE_FACULTATIVE:
            erreurs.append((l, f"<{t}> jamais fermé"))
    if morceau:
        pass
    elif not lec.lang:
        erreurs.append((1, "pas de lang sur <html>"))
    if not morceau and not (lec.titre or "").strip():
        erreurs.append((1, "pas de <title>"))
    if not morceau and not lec.charset:
        erreurs.append((1, "pas de <meta charset>"))
    seo = not morceau and not rel.startswith(SANS_SEO)
    if seo:
        if "viewport" not in lec.meta:
            erreurs.append((1, "pas de <meta name=viewport>"))
        if not lec.meta.get("description", "").strip():
            erreurs.append((1, "pas de meta description"))
        if lec.canonical:
            attendu = SITE + "/" + rel
            if rel.endswith("index.html"):
                attendus = {attendu, attendu[:-len("index.html")]}
            else:
                attendus = {attendu}
            if lec.canonical not in attendus:
                erreurs.append((1, f"canonical « {lec.canonical} » ne pointe pas vers cette page"))
        for lang, href in lec.hreflang:
            c = fichier_local(href, page)
            if c and not os.path.isfile(c):
                erreurs.append((1, f"hreflang {lang} vers une page absente : {href}"))
    vus = set()
    for ligne, url in lec.liens:
        c = fichier_local(url, page)
        if not c or c in vus:
            continue
        vus.add(c)
        if not os.path.exists(c):
            erreurs.append((ligne, f"lien vers un fichier absent : {url}"))
    return rel, erreurs


def pages(cibles):
    for cible in cibles:
        if os.path.isfile(cible):
            yield os.path.abspath(cible)
            continue
        for dossier, sous, fichiers in os.walk(cible):
            sous[:] = sorted(s for s in sous if s not in IGNORES)
            for nom in sorted(fichiers):
                if nom.endswith(".html"):
                    yield os.path.join(dossier, nom)


def verifier_sitemaps():
    erreurs = []
    fichiers = [os.path.join(RACINE, "sitemap.xml")]
    d = os.path.join(RACINE, "sitemaps")
    if os.path.isdir(d):
        fichiers += [os.path.join(d, n) for n in sorted(os.listdir(d)) if n.endswith(".xml")]
    for f in fichiers:
        if not os.path.isfile(f):
            continue
        with open(f, encoding="utf-8") as h:
            for url in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", h.read()):
                c = fichier_local(url, f)
                if c and not os.path.exists(c):
                    erreurs.append((os.path.relpath(f, RACINE), f"adresse sans page : {url}"))
    return erreurs


def main():
    args = sys.argv[1:]
    maxi = 30
    if "--max" in args:
        i = args.index("--max")
        maxi = int(args[i + 1])
        del args[i:i + 2]
    cibles = args or [RACINE]
    liste = list(pages(cibles))
    total = 0
    par_type = defaultdict(int)
    affichees = 0
    with Pool() as pool:
        for rel, errs in pool.imap(verifier, liste, chunksize=200):
            for ligne, msg in errs:
                total += 1
                par_type[re.sub(r"[«:].*", "", msg).strip()] += 1
                if affichees < maxi:
                    print(f"{rel}:{ligne}: {msg}")
                    affichees += 1
    if not args:
        for f, msg in verifier_sitemaps():
            total += 1
            par_type["sitemap"] += 1
            if affichees < maxi:
                print(f"{f}: {msg}")
                affichees += 1
    print(f"\n{len(liste)} pages vérifiées, {total} erreur(s).")
    for t, n in sorted(par_type.items(), key=lambda x: -x[1]):
        print(f"  {n:7d}  {t}")
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
