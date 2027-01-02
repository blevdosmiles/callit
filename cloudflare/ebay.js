// Données eBay (compte développeur « callitcardsapp », accepté le 04/12/2026).
//
// 1) /api/ebay/annonces?q=…&m=fr : annonces EN COURS (prix demandés, « Achat immédiat ») de la carte sur l'eBay du pays.
//    API Browse d'eBay (ouverte à tous les comptes). Ce ne sont PAS des ventes : eBay ne donne les prix vendus
//    qu'avec l'API Marketplace Insights, sur demande (pas encore accordée). L'appli l'écrit clairement.
//    Réponse gardée 6 h dans le cache Cloudflare (moins d'appels : eBay limite à 5 000 par jour).
// 1 bis) /api/ebay/vitrine?q=…&m=fr : 4 annonces avec photo, prix et lien partenaire (EPN), pour les guides du site.
//    Le lien vient d'eBay lui-même (itemAffiliateWebUrl, campagne CallIt!) : c'est la façon prévue par eBay.
// 1 ter) /api/ebay/annonce?id=<n° d'annonce>&m=fr : UNE annonce (titre, prix, photos en grand) pour « Mesurer le centrage ».
//    /api/ebay/photo?u=<photo i.ebayimg.com> : la photo du vendeur, passée telle quelle à l'appli (sans copie gardée chez nous)
//    pour que la mesure se fasse sur le téléphone. Licence API eBay (lue le 04/12/2026) : copies temporaires seulement,
//    rien de stocké, pas d'entraînement d'IA ; l'appli ne garde que les chiffres du centrage.
// 1 quater) /api/ebay/scelle?p=FR&m=fr&q=…&b=45-280&m=de&q=…&b=45-280 : « Où l'acheter » de la Boutique 3D (23/12/2026). Un produit scellé cherché
//    sur plusieurs eBay à la fois, avec la livraison vers le pays de l'acheteur. L'appli relit les titres (ou-acheter.js).
//    &e=1 (fiche d'un produit scellé, 24/12/2026) : en plus, ses enchères qui finissent bientôt, sur l'eBay de l'acheteur.
// 1 sexies) /api/ebay/cadeau : les annonces d'une liste de cadeaux partagée, avec port et dates d'arrivée (26/12/2026, liste.js).
// 1 quinquies) /api/ebay/lots?m=fr&q=…&q=… : « Chez un même vendeur » pour un Pokémon ou un illustrateur (26/12/2026). Une recherche porte sur
//    une dizaine de cartes à la fois ; la réponse donne chaque annonce avec son titre, l'appli retrouve la carte par son numéro (lots-vendeurs.js).
//    /api/ebay/etats?m=fr&ids=…,… : l'état déclaré par le vendeur (« Near Mint ou mieux »…), que la recherche d'eBay ne donne pas.
// 1 sexies) /api/ebay/encheres?m=fr&q=…&q=… : les enchères qui finissent bientôt pour les préférés de l'accueil (28/12/2026).
//    Une recherche par préféré (6 au plus), gardée 10 minutes pour tout le monde.
// 2) /api/ebay/suppression : avis « compte eBay supprimé » qu'eBay impose à toute appli en production.
//    CallIt! ne garde aucune donnée de membres eBay : on répond seulement « reçu ».
//
// Secrets du Worker (jamais dans le dépôt) : EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_JETON_SUPPRESSION.

import { marqueDuJour, lire, ajouter } from './limites.js';
import { lireImage, typeDe } from './images.js';

const MARCHES = {
  fr: 'EBAY_FR', it: 'EBAY_IT', de: 'EBAY_DE', es: 'EBAY_ES', 'co.uk': 'EBAY_GB', com: 'EBAY_US',
  befr: 'EBAY_BE', be: 'EBAY_BE', nl: 'EBAY_NL', at: 'EBAY_AT', ch: 'EBAY_CH', ie: 'EBAY_IE', pl: 'EBAY_PL',
  ca: 'EBAY_CA', 'com.au': 'EBAY_AU',
};
// Catégorie eBay « Cartes à collectionner à l'unité » (jeux de cartes à collectionner) ; le sport a la sienne.
const CAT_JEUX = '183454', CAT_SPORT = '261328';
// Produits scellés (06/12/2026) : eBay les range dans plusieurs catégories (boosters 183456, displays 261044…) et l'API n'en prend
// qu'une : on cherche dans la catégorie mère « Jeux de cartes à collectionner » (2536), le nom du produit fait le tri.
const CAT_SCELLE = '2536';
// Boîtes vides, intercalaires et protège-cartes seuls, vendus sous le nom du produit
// et ce qui sort à côté dans la catégorie mère (essai du 06/12 sur eBay.de : protège-cartes, code TCG Live, carte promo de l'ETB gradée)
const VIDE = /\b(empty|vide|leer|vuot[ao]|vac[ií]a|no cards|sans cartes|ohne karten|senza carte|dividers?|intercalaires?|sleeves?|h[uü]llen|protège|box only|bo[iî]te seule|nur etui|etui|acryl\w*|acrylic|protector|case only|codes?|psa|bgs|cgc|pca|graded|single|#\s?\d+)\b/i;
// Scellés : état « Neuf » seulement (1000) ; les cartes à l'unité sont rangées en « gradée » (2750) ou « non gradée » (4000)
const filtreScelle = (cat, achat) => `buyingOptions:{${achat}}` + (cat === CAT_SCELLE ? ',conditionIds:{1000}' : '');
// Codes d'état eBay des cartes : 2750 = gradée, 4000 = non gradée.
const GRADEE = '2750';

const json = (d, statut = 200, cache = 'no-store') => new Response(JSON.stringify(d), {
  status: statut,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
});

let jeton = null, jetonFin = 0;
async function jetonApp(env) {
  if (jeton && Date.now() < jetonFin) return jeton;
  const r = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + btoa(env.EBAY_CLIENT_ID + ':' + env.EBAY_CLIENT_SECRET),
    },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!r.ok) throw new Error('jeton eBay ' + r.status);
  const d = await r.json();
  jeton = d.access_token;
  jetonFin = Date.now() + (d.expires_in - 300) * 1000;
  return jeton;
}

// Part de chacun (06/12/2026). eBay accorde 5 000 appels par jour à tout CallIt!, et une seule recherche de l'appli peut
// en demander une dizaine. Pour que les annonces restent visibles pour tout le monde, chaque connexion a sa part du
// jour (cloudflare/limites.js) ; une fois les trois quarts du total partis, la part devient petite, pour que le reste
// serve au plus grand nombre. Seuls les vrais appels à eBay comptent : une réponse déjà gardée en cache ne coûte rien.
const PART = 600, PETITE_PART = 40, SEUIL = 3750;
// Rubrique Figurines (26/12/2026) : ces cinq boîtes chinoises n'ont pas d'autre photo que celle de l'annonce. Leur recherche (la même pour tous,
// gardée 6 h) reste possible à une connexion qui a fini sa part, tant que le total du jour le permet. Textes exacts de requete(), ou-acheter.js.
const COMMUNE = 4700, RECHERCHES_COMMUNES = new Set(['Pokemon Dream Painting (151, Vol.1)', 'Pokemon Dream Painting (Water, Vol.2)', 'Pokemon Dream Painting (Eevee, Eeveelutions, Evoli, Vol.3)',
  'Pokemon Dream Painting (Pikachu, Vol.4)', 'Pokemon 30th (Charizard, Dracaufeu, Glurak) (Figure, Figurine) Box']);
function partDuJour(env, request, ctx, commune = false) {
  let etat = null, pris = 0;
  const charger = () => etat || (etat = (async () => {
    try {
      const qui = await marqueDuJour(request, 'ebay');
      const [moi, tous] = await Promise.all([lire(env, 'ebay', qui), lire(env, 'ebay', 'total')]);
      return { qui, tous, reste: Math.max(commune && tous < COMMUNE ? 12 : 0, (tous >= SEUIL ? PETITE_PART : PART) - moi) };
    } catch (e) { return { qui: null, tous: 0, reste: Infinity }; } // compteur illisible : on laisse passer
  })());
  const part = {
    refus: false, // vrai dès qu'un appel a été refusé : la réponse le dit (429) au lieu de « eBay injoignable »
    async prendre() { const e = await charger(); if (e.reste <= 0) { part.refus = true; return false; } e.reste--; pris++; return true; },
    // Moins de la moitié des appels du jour sont partis : on peut se permettre des recherches en plus (les autres pays)
    async calme() { return (await charger()).tous < SEUIL * .66; },
    // Ce qu'il reste à cette connexion pour aujourd'hui, une fois cette demande servie (null : rien n'a été compté)
    async reste() { const e = etat && await etat; return e && Number.isFinite(e.reste) ? Math.max(0, e.reste) : null; },
    // À la fin de la demande : note ce qui a été pris, pour la connexion et pour le total du jour
    fin() {
      if (!pris) return;
      const k = pris; pris = 0;
      ctx.waitUntil(etat.then(e => e.qui && Promise.all([ajouter(env, 'ebay', e.qui, k), ajouter(env, 'ebay', 'total', k)])).catch(() => {}));
    },
  };
  return part;
}

// En-tête « x-callit-part » : ce qu'il reste à la connexion aujourd'hui, quand la demande a compté de vrais appels.
// Il permet de voir de l'extérieur que le compte du jour est bien tenu.
async function avecPart(reponse, part) {
  const reste = await part.reste();
  if (reste != null) reponse.headers.set('x-callit-part', String(reste));
  return reponse;
}

const mediane = t => { if (!t.length) return null; const s = [...t].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const arrondi = v => v == null ? null : Math.round(v * 100) / 100;

// Lit une recherche sur un site eBay (gardée 6 h dans le cache Cloudflare). Renvoie null si eBay ne répond pas.
// Langue de la carte : eBay la range dans une caractéristique (« Langue », « Lingua », « Sprache »…) dont les valeurs
// changent selon le site. On les ramène à un code commun (fr, en, ja…) pour filtrer partout pareil (demande du 04/12/2026).
const NOM_LANGUE = /^(language|langue|lingua|sprache|idioma|taal|język|card language|langue de la carte)$/i;
const CODES = [
  ['fr', /^(fran[cç]ais|french|franz[oö]sisch|francese|franc[eé]s|frans)/i], ['en', /^(anglais|english|englisch|inglese|ingl[eé]s|engels)/i],
  ['ja', /^(japonais|japanese|japanisch|giapponese|japon[eé]s|japans)/i], ['de', /^(allemand|german|deutsch|tedesco|alem[aá]n|duits)/i],
  ['it', /^(italien|italian|italienisch|italiano|italiaans)/i], ['es', /^(espagnol|spanish|spanisch|spagnolo|espa[nñ]ol|spaans)/i],
  ['pt', /^(portugais|portuguese|portugiesisch|portoghese|portugu[eé]s)/i], ['ko', /^(cor[eé]en|korean|koreanisch|coreano)/i],
  ['zh', /^(chinois|chinese|chinesisch|cinese|chino)/i], ['nl', /^(n[eé]erlandais|dutch|niederl[aä]ndisch|olandese|neerland[eé]s|nederlands)/i],
  ['pl', /^(polonais|polish|polnisch|polacco|polaco|pools)/i],
];
const codeLangue = v => (CODES.find(([, r]) => r.test(String(v).trim())) || [null])[0];

// Avis du vendeur (% positifs et nombre d'avis), donnés par eBay avec chaque annonce
// eBay renvoie 0 % pour un vendeur sans avis (vu le 05/12) : rien n'est affiché dans ce cas, plutôt qu'un faux « 0 % »
const vendeur = i => i && i.seller && +i.seller.feedbackPercentage > 0 && +i.seller.feedbackScore > 0 ? { pc: +i.seller.feedbackPercentage, n: +i.seller.feedbackScore } : null;
// Rééditions d'une carte sortie avant 2021, écartées de ses annonces : « Celebrations » (2021), « Classic Collection » (2023),
// les 25 ans et les 30 ans. 18/12/2026 : « Célébrations » avec accents, « 25 ans », « 30 ans », « 30th », « 30C » et « réédition »
// passaient (11 des 33 annonces non gradées du Dracaufeu Set de Base sur eBay France étaient des rééditions).
export const REIMP_RE = /\b(c[ée]l[ée]brations?|celebrazion[ei]|cel25|classic\s*coll\w*|tcg classic|trading card classic|(?:25|30)\s*(?:th|e|°|º|[èe]me)?\s*(?:anniv\w*|ans|ann\.?|anni|jahre|a[ñn]os|aniv\w*)|(?:25|30)th|30c|anniversar\w*|anniversaire|jubil\w*|ultra[\s-]*premium|evolutions?|xy\s*evo\w*|reprint\w*|r[ée]impression|r[ée][ée]dit\w*|ristampa)\b/i;
// 1re édition, Shadowless, erreurs d'impression : jamais mêlées aux autres annonces de la carte
const PREMIERE = /\b(1st|first)[\s-]*ed|\b1[.°ªº]*\s*(re|ère|ere|a|e)?\s*[ée]d|[ée]dition[\s-]*1\b|\b1\.?\s*auflage|prima\s*edizione|primera\s*edici/i;
const SHADOWLESS = /shadow[\s-]*less|sans\s*ombre/i;
// Erreurs d'impression (« misprint », « error », « erreur », « Fehldruck »…) : vendues bien plus cher, jamais mêlées aux autres (05/12/2026)
const ERREUR = /mis[\s-]*print|mis[\s-]*cut|\berror\b|\berreur|fehldruck|errore|\bcrimp|off[\s-]*center|miscut|ink\s*(error|smear)|no\s*symbol|sans\s*symbole/i;
// Annonce mise en « non gradée » mais dont le titre donne une note (« PSA 5 ») : une carte gradée
const NOTE_TITRE = /\b(psa|bgs|cgc|pca|beckett)\s*[:#-]?\s*\d/i;
// Pas la même carte que celle qu'on vérifie : gardée dans la liste, mais hors de la règle des prix de « Vérifier une annonce »
export const horsRegle = t => PREMIERE.test(t || '') || SHADOWLESS.test(t || '') || ERREUR.test(t || '') || NOTE_TITRE.test(t || '');
// État écrit par le vendeur (18/12/2026 : « mettre les états renseignés sur la règle, en petit, quand on l'a ») :
// lu dans le champ « état de la carte » d'eBay quand la recherche le donne, sinon dans le titre. RIEN quand il n'est pas
// écrit (jamais NM par défaut, contrairement aux prix par état de la bulle). Du pire au meilleur : « NM/EX » donne EX.
// MP (moderately played) compte en LP, HP (heavily played) en PL, comme dans les tableaux d'équivalence TCGplayer → Cardmarket.
// « HP » collé à un nombre n'est pas lu (les PV d'une carte : « 120 HP »). Jamais lus : « EX » (Pokémon-EX), « PL » (cartes polonaises).
const MOT = r => new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + r + ')(?=$|[^\\p{L}\\p{N}])', 'iu');
// Exemplaire asiatique : langue écrite dans le titre, écriture asiatique, code d'un set japonais (sv2a) ou « Pokémon Card 151 », le nom japonais du set.
// 151 a le même numéro en Europe et au Japon (175/165) : sans cela, une carte coréenne passait pour une bonne offre (26/12/2026).
const ASIE = MOT('japon[a-zé]*|japan[a-z]*|giappon[a-z]*|jap|jpn|jp|cor[ée]en[a-z]*|corean[a-z]*|korea[a-z]*|kor|kr|chin(?:ois|ese|a|e)[a-z]*|cines[a-z]*|chines[a-z]*|chino|cn|tha[iï][a-z]*|indon[ée]s[a-z]*|(?:sv|sm|s|m)\\d+[a-z]|pok[ée]mon\\s+card\\s+151');
export const enAsie = t => ASIE.test(t || '') || /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(t || '');
const ETATS_ECRITS = [
  ['NM', MOT('never[\\s-]*played|jamais[\\s-]*jou[ée]e?|mai[\\s-]*giocat[ao]|nie[\\s-]*gespielt|nunca[\\s-]*jugad[ao]')],
  ['PO', MOT('poor|pauvre|damaged|dmg|ab[iî]m[ée]e?|mauvais[\\s-]*[ée]tat|danneggiat[ao]|besch[äa]digt|schlechter?[\\s-]*zustand|da[ñn]ad[ao]|mal[\\s-]*estado')],
  ['LP', MOT('lp|light(?:ly)?[\\s-]*play(?:ed)?|mp|moderate(?:ly)?[\\s-]*play(?:ed)?|[ée]tat[\\s-]*correct')],
  ['PL', MOT('heav(?:y|ily)[\\s-]*play(?:ed)?|(?<!\\d\\s?)hp(?!\\s?\\d)|played|jou[ée]e?|[ée]tat[\\s-]*moyen|giocat[ao]|bespielt|jugad[ao]')],
  ['EX', MOT('tbe|tr[èe]s[\\s-]*bon[\\s-]*[ée]tat|ottim[eo][\\s-]*(?:stato|condizioni)|sehr[\\s-]*gute[rnm]?[\\s-]*zustand|muy[\\s-]*buen[\\s-]*estado')],
  ['GD', MOT('good|gd|vg|bon[\\s-]*[ée]tat|buono|buone[\\s-]*condizioni|gut|gute[rnm]?[\\s-]*zustand|bueno|buen[\\s-]*estado')],
  ['EX', MOT('excellent|eccellente|exzellent|excelente')],
  ['NM', MOT('nm|near[\\s-]*mint|mint|neu(?:f|ve)|come[\\s-]*nuova|neuwertig|casi[\\s-]*nueva')],
];
export const etatEcrit = t => { for (const [k, r] of ETATS_ECRITS) if (r.test(t || '')) return k; return null; };
const etatAnnonce = i => {
  const d = (i.conditionDescriptors || []).find(x => /card condition|40001|[ée]tat|condizione|zustand|estado/i.test(x.name || ''));
  return etatEcrit(d ? (d.values || []).map(v => v.content || '').join(' ') : '') || etatEcrit(i.title);
};

async function lireMarche(env, ctx, part, q, marche, cat, langue, vieux) {
  // Une langue demandée : on lit d'abord la recherche sans filtre (gardée en cache) pour connaître le nom exact
  // de la caractéristique et de la valeur sur ce site, puis la recherche filtrée.
  let filtre = null, base = null;
  if (langue) {
    base = await lireMarche(env, ctx, part, q, marche, cat, null, vieux);
    const v = base && base.langues && base.langues.find(x => x.code === langue);
    if (!v) return base ? { ...base, liste: [], total: 0, brutes: { n: 0 }, gradees: { n: 0 }, psa: {}, psa1: {}, etats: {}, notes: {}, exemple: null, exempleGradee: null, vendeurs: [], moyPSA: {}, langue } : null; // vendeurs aussi (26/12/2026) : ceux des autres langues restaient, et l'anglais affichait le prix du japonais
    filtre = `categoryId:${cat},${base.aspectLangue}:{${v.valeur}}`;
  }
  const cle = new Request(`https://cache.callitcards.com/ebay21?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}&c=${cat}&l=${langue || ''}&v=${vieux ? 1 : 0}${cat === CAT_SCELLE ? "&s=3" : ""}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja.json();
  if (!(await part.prendre())) return null;
  let d;
  try {
    const p = new URLSearchParams({ q, category_ids: cat, limit: '100', filter: filtreScelle(cat, 'FIXED_PRICE'), fieldgroups: 'MATCHING_ITEMS,ASPECT_REFINEMENTS' });
    if (filtre) p.set('aspect_filter', filtre);
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + p, {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (!r.ok) return null;
    d = await r.json();
  } catch (e) {
    return null;
  }
  // Prix demandés (hors livraison), dans la devise du site eBay. Une devise étrangère est écartée.
  // Hors réimpressions, copies et objets autour de la carte (vu le 05/12 : Dracaufeu Set de Base à 11 £ = autocollant,
  // « Classic Collection » 2023 au même numéro 4/102), sauf si la recherche les demande.
  const voulu = cat === CAT_SCELLE ? null : horsCopies(q); // scellés : « oversize card », « coin »… font partie du contenu
  // Carte sortie avant 2021 : ses réimpressions « Celebrations » (2021) et « Classic Collection » (2023) ont le même numéro
  const REIMP = vieux ? REIMP_RE : null;
  const vide = cat === CAT_SCELLE ? VIDE : null;
  const items = (d.itemSummaries || []).filter(i => i.price && i.price.value && !(voulu && voulu.test(i.title || '')) && !(REIMP && REIMP.test(i.title || '')) && !(vide && vide.test(i.title || '')));
  const devise = items.length ? items[0].price.currency : null;
  const prix = gr => items.filter(i => i.price.currency === devise && (gr == null || (i.conditionId === GRADEE) === gr)).map(i => +i.price.value);
  const resume = t => ({ n: t.length, min: arrondi(t.length ? Math.min(...t) : null), med: arrondi(mediane(t)) });
  // La moins chère, mais pas une annonce à moins du quart du prix du milieu (souvent une copie ou une annonce trompeuse)
  const moins = gr => { const t = prix(gr), med = t.length >= 5 ? mediane(t) : 0;
    return items.filter(i => i.price.currency === devise && (i.conditionId === GRADEE) === gr && +i.price.value >= med / 4).sort((a, b) => a.price.value - b.price.value)[0]; };
  const fiche = i => i ? { titre: i.title.slice(0, 120), prix: +i.price.value, url: i.itemWebUrl, image: ((i.thumbnailImages || [])[0] || i.image || {}).imageUrl || null, vendeur: vendeur(i) } : null;
  const moinsCher = moins(false);
  // Les 5 annonces non gradées avec photo les moins chères, pour le centrage mesuré sur la fiche (13/12/2026 : 3 → 5,
  // sans celles à moins du quart du prix du milieu, souvent une copie). Aucun appel eBay en plus : la photo vient de cette recherche.
  const tB = prix(false), planch = tB.length >= 5 ? mediane(tB) / 4 : 0;
  const liste = items.filter(i => i.price.currency === devise && i.conditionId !== GRADEE && i.image && i.image.imageUrl && i.legacyItemId && +i.price.value >= planch)
    .sort((a, b) => a.price.value - b.price.value).slice(0, 5)
    .map(i => ({ id: i.legacyItemId, titre: i.title.slice(0, 90), prix: +i.price.value, image: i.image.imageUrl, url: i.itemWebUrl }));
  // Gradées PSA 10, 9 et 8 : la note est lue dans le titre de l'annonce (« PSA 10 », « PSA9 »…), sans les demi-notes
  // (PSA 8.5). Pour chaque note : nombre d'annonces, prix le plus bas et l'annonce correspondante (05/12/2026).
  const notePSA = t => { const m = /\bPSA[\s:#-]*(10|9|8)(?![.,]\d|\d)/i.exec(t || ''); return m ? +m[1] : null; };
  // 1re édition (et Shadowless) à part, sinon une PSA 8 1re édition à 4 500 € passait pour la moins chère des PSA 8 (05/12/2026).
  // psa = sans mention d'édition (illimitée), psa1 = 1re édition seulement ; l'appli montre l'une ou l'autre.
  const gradees = items.filter(i => i.price.currency === devise && i.conditionId === GRADEE).filter(i => !ERREUR.test(i.title || '')).sort((a, b) => a.price.value - b.price.value);
  // Annonces PSA fiables seulement (12/12/2026, Dracaufeu Set de Base : PSA 10 à 891 € moins chère que la PSA 8 à 1 333 €) :
  // pas d'autre société de gradation dans le titre (« CGC 9.5 = PSA 10 »), une seule note PSA, pas de lot, et pas d'autre numéro
  // de carte que celui cherché (4/130 du Set de Base 2, 11/108 d'Évolutions…).
  const AUTRE_SOC = /\b(cgc|bgs|beckett|pca|sgc|aog|gma|ccc|ap\s*grading|(tag|ace|mnt)[\s:#-]*(grading|\d))\b/i; // pas « TAG TEAM » ni « ACE SPEC »
  const LOT = /\b(lots?|lote|lotto|bundle|set of|x\s?[2-9]|[2-9]\s?x)\b/i;
  const numQ = (/(\d+)\s*\/\s*(\d+)/.exec(q) || [])[0];
  const autreNum = t => { if (!numQ) return false; const ici = numQ.replace(/\s+/g, ''); const fr = (t || '').match(/\b\d+\s*\/\s*\d+\b/g) || []; return fr.some(x => x.replace(/\s+/g, '').replace(/^0+/, '') !== ici.replace(/^0+/, '')); };
  const fiable = i => { const t = i.title || ''; return !AUTRE_SOC.test(t) && !LOT.test(t) && !autreNum(t) && new Set((t.match(/\bPSA[\s:#-]*(10|9|8|7|6)(?![.,]\d|\d)/gi) || []).map(x => x.replace(/\D/g, ''))).size <= 1; };
  const parNote = liste0 => {
    const o = {}, liste = liste0.filter(fiable);
    for (const n of [10, 9, 8]) {
      const l = liste.filter(i => notePSA(i.title) === n);
      if (!l.length) continue;
      // Prix moyen demandé (09/12/2026) : sans les annonces à plus de 3 fois le prix du milieu, pour qu'un prix fantaisiste ne tire pas la moyenne
      const v = l.map(i => +i.price.value), mil = v[Math.floor(v.length / 2)], ok = v.filter(x => x <= 3 * mil);
      o[n] = { n: l.length, min: arrondi(v[0]), med: arrondi(mil), moy: arrondi(ok.reduce((a, b) => a + b, 0) / ok.length), max: arrondi(ok[ok.length - 1]), url: l[0].itemWebUrl };
    }
    // Prix fantaisiste : plus de 30 fois la note du dessous (PSA 10 à 199 999 € quand PSA 9 est à 381 €) ne compte pas
    for (const [n, dessous] of [[10, 9], [9, 8]]) if (o[n] && o[dessous] && o[n].min > 30 * o[dessous].min) delete o[n];
    // Note plus haute nettement moins chère que la note du dessous : ce ne sont pas les mêmes cartes, la note du dessus ne compte pas
    for (const [n, dessous] of [[9, 8], [10, 9], [10, 8]]) if (o[n] && o[dessous] && o[n].moy < 0.9 * o[dessous].moy) delete o[n];
    // Black Label (Beckett 10 Pristine, demande du 05/12/2026) : « Black Label » dans le titre
    const bl = liste.filter(i => /black[\s-]*label/i.test(i.title || ''));
    if (bl.length) { const v = bl.map(i => +i.price.value); o.bl = { n: bl.length, min: arrondi(v[0]), moy: arrondi(v.reduce((a, b) => a + b, 0) / v.length), max: arrondi(v[v.length - 1]), url: bl[0].itemWebUrl }; }
    return o;
  };
  const psa = parNote(gradees.filter(i => !PREMIERE.test(i.title || '') && !SHADOWLESS.test(i.title || '')));
  // Bulle du live (11/12/2026) : prix du milieu (médiane) des annonces non gradées par état, et des gradées par société et
  // note (10 à 7). L'état est lu dans le titre (« NM », « Near Mint », « Excellent », « Played »…) ; une annonce sans état
  // écrit compte en NM (c'est ainsi que la plupart des vendeurs mettent en vente une carte non gradée). Annonces 1re édition,
  // Shadowless et erreurs d'impression écartées. Ce sont des prix DEMANDÉS : l'appli l'écrit.
  const ETATS = [['LP', /\b(lp|light(ly)?[\s-]*played|heavy[\s-]*played|played|joué|gioc|bespielt|poor|mp|moderately)\b/i],
    ['GD', /\b(gd|good|bon [ée]tat|buono|gut|bueno)\b/i], ['EX', /\b(excellent|eccellente|exzellent|excelente)\b/i],
    ['NM', /\b(nm|near[\s-]*mint|mint|quasi[\s-]*neuve?|neuve?|come nuova|nuova|neuwertig|casi nueva)\b/i]];
  const etatDe = t => { for (const [k, r] of ETATS) if (r.test(t || '')) return k; return 'NM'; };
  const normales = items.filter(i => i.price.currency === devise && !PREMIERE.test(i.title || '') && !SHADOWLESS.test(i.title || '') && !ERREUR.test(i.title || ''));
  const etats = {};
  for (const k of ['NM', 'EX', 'GD', 'LP']) {
    const t = normales.filter(i => i.conditionId !== GRADEE && etatDe(i.title) === k).map(i => +i.price.value);
    if (t.length) etats[k] = { n: t.length, med: arrondi(mediane(t)) };
  }
  const SOCIETES = ['PSA', 'CGC', 'BGS', 'PCA'];
  const noteDe = (t, s) => { const m = new RegExp('\\b' + (s === 'BGS' ? '(?:BGS|beckett)' : s) + '[\\s:#-]*(10|9|8|7)(?![.,]\\d|\\d)', 'i').exec(t || ''); return m ? +m[1] : null; };
  const notes = {};
  const lg = normales.filter(i => i.conditionId === GRADEE);
  for (const s of SOCIETES) {
    const l = lg;
    const o = {};
    for (const n of [10, 9, 8, 7]) { const t = l.filter(i => noteDe(i.title, s) === n).map(i => +i.price.value); if (t.length) { const mil = mediane(t), ok = t.filter(x => x <= 3 * mil && x >= mil / 3); o[n] = { n: t.length, med: arrondi(mil), min: arrondi(Math.min(...t)), moy: arrondi(ok.reduce((a, b) => a + b, 0) / ok.length) }; } }
    if (Object.keys(o).length) notes[s] = o;
  }
  const psa1 = parNote(gradees.filter(i => PREMIERE.test(i.title || '')));
  // « Chez un même vendeur » (Mes envies, 09/12/2026) : pour chaque vendeur, son annonce non gradée la moins chère
  // et sa PSA 8, 9 ou 10 la moins chère (édition illimitée, sans erreur d'impression). L'appli regroupe ensuite
  // les cartes de la liste d'envies par vendeur. Rien n'est gardé côté CallIt! au-delà du cache de 6 h.
  const tBrutes = prix(false), plancher = tBrutes.length >= 5 ? mediane(tBrutes) / 4 : 0;
  const parVendeur = new Map();
  for (const i of items) {
    if (i.price.currency !== devise || !i.seller || !i.seller.username) continue;
    const g = i.conditionId === GRADEE ? notePSA(i.title) : 0;
    if (g === null) continue;
    if (g && (PREMIERE.test(i.title || '') || SHADOWLESS.test(i.title || '') || ERREUR.test(i.title || ''))) continue;
    if (!g && +i.price.value < plancher) continue;
    const k = i.seller.username + '|' + g, o = parVendeur.get(k);
    if (o && o.prix <= +i.price.value) continue;
    const e = g ? null : etatAnnonce(i), hors = !g && horsRegle(i.title);
    parVendeur.set(k, { u: i.seller.username, g, prix: +i.price.value, url: i.itemWebUrl, id: i.legacyItemId || null,
      pays: (i.itemLocation && i.itemLocation.country) || null, av: vendeur(i), ...(e ? { e } : {}), ...(hors ? { hors: 1 } : {}),
      ...((i.buyingOptions || []).includes('BEST_OFFER') ? { o: 1 } : {}), // le vendeur accepte les offres (alerte de prix d'une envie, 26/12/2026)
      ...(!g && enAsie(i.title) ? { j: 1 } : {}),
      ...(!g && (LOT.test(i.title || '') || autreNum(i.title)) ? { x: 1 } : {}) }); // un lot, ou le numéro d'une autre carte
  }
  // Prix moyen demandé par note PSA (sans les 10 % d'annonces les plus chères et les moins chères), pour juger une gradée
  const moyPSA = {};
  for (const n of [10, 9, 8]) {
    const t = gradees.filter(i => notePSA(i.title) === n && !PREMIERE.test(i.title || '') && !SHADOWLESS.test(i.title || '')).map(i => +i.price.value).sort((a, b) => a - b);
    const c = Math.floor(t.length / 10), u = t.slice(c, t.length - c);
    if (u.length) moyPSA[n] = { moy: arrondi(u.reduce((a, b) => a + b, 0) / u.length), n: t.length };
  }
  // Langues présentes dans les annonces (avec leur nombre), pour les boutons de l'appli
  const asp = ((d.refinement || {}).aspectDistributions || []).find(a => NOM_LANGUE.test(a.localizedAspectName || ''));
  const langues = [];
  for (const v of (asp && asp.aspectValueDistributions) || []) {
    const code = codeLangue(v.localizedAspectValue);
    if (code && !langues.some(x => x.code === code)) langues.push({ code, valeur: v.localizedAspectValue, n: v.matchCount });
  }
  const res = {
    marche, devise, liste, langue: langue || null,
    aspectLangue: asp ? asp.localizedAspectName : null,
    langues: base ? base.langues : langues, // filtrée : on garde la liste complète pour les boutons
    total: d.total || 0, // toutes les annonces trouvées par eBay (pas seulement les 100 lues)
    brutes: resume(prix(false)), gradees: resume(prix(true)), psa, psa1, etats, notes,
    vendeurs: [...parVendeur.values()].sort((a, b) => a.prix - b.prix).slice(0, 80), moyPSA,
    lu: new Date().toISOString(),
    // L'annonce non gradée la moins chère ; le lien partenaire est ajouté par l'appli.
    exemple: fiche(moinsCher),
    exempleGradee: fiche(moins(true)), // l'annonce gradée la moins chère
  };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=21600' } })));
  return res;
}

// Copies et objets autour de la carte, écartés sauf si la recherche les demande
const JUNK = /\b(proxy|orica|custom|fan ?art|replica|réplique|fake|sticker|autocollant|metal|métal|gold(en)? card|carte dorée|coin|pin|badge|playmat|tapis|digital|code card|jumbo|oversize)\b/i;
// Le mot entier doit être dans la recherche : sans les bornes de mot, « pin » dans Pinsir ou « métal » dans Métalosse
// coupait le tri, et les copies entraient dans les prix de ces cartes (17/12/2026).
const horsCopies = q => JUNK.test(q) ? null : JUNK;

// Une enchère encore ouverte, et ce que l'appli en montre. direct : enchère avec « Achat immédiat » en plus (price = prix d'achat direct)
const enCours = i => i.itemEndDate && Date.parse(i.itemEndDate) > Date.now() + 60000 && (i.currentBidPrice || i.price);
const enchereDe = i => {
  const prix = i.currentBidPrice || i.price;
  const direct = i.currentBidPrice && i.price && (i.buyingOptions || []).includes('FIXED_PRICE') && +i.price.value > +i.currentBidPrice.value ? +i.price.value : null;
  return { titre: i.title.slice(0, 120), prix: +prix.value, devise: prix.currency, encheres: i.bidCount || 0, direct, fin: i.itemEndDate, url: i.itemWebUrl, vendeur: vendeur(i),
    image: ((i.thumbnailImages || [])[0] || i.image || {}).imageUrl || null };
};

// L'enchère qui se termine le plus tôt (demande du 04/12/2026) : prix actuel, nombre d'enchères, date de fin.
// Gardée 10 minutes seulement (le prix bouge) ; le temps restant est calculé par l'appli à partir de la date de fin.
// vieux : carte d'avant 2021, sans les enchères de ses rééditions (« Celebrations 25th »), comme pour les prix fixes (02/01/2027) ; on en lit
// donc 50, pour qu'il en reste 3.
async function lireEnchere(env, ctx, part, q, marche, cat, aspect, vieux) {
  const cle = new Request(`https://cache.callitcards.com/ebay-enchere6?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}&c=${cat}&a=${encodeURIComponent(aspect || '')}${vieux ? '&v=1' : ''}${cat === CAT_SCELLE ? "&s=3" : ""}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja.json();
  if (!(await part.prendre())) return null;
  let d;
  try {
    const p = new URLSearchParams({ q, category_ids: cat, limit: '50', filter: filtreScelle(cat, 'AUCTION'), sort: 'endingSoonest' });
    if (aspect) p.set('aspect_filter', aspect);
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + p, {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (!r.ok) return null;
    d = await r.json();
  } catch (e) {
    return null;
  }
  const voulu = cat === CAT_SCELLE ? null : horsCopies(q);
  // Les 3 enchères qui finissent le plus tôt (demande du 05/12 : temps restant visible sur chacune)
  const liste = (d.itemSummaries || []).filter(x => enCours(x) && !(voulu && voulu.test(x.title || '')) && !(vieux && REIMP_RE.test(x.title || '')) && !(cat === CAT_SCELLE && VIDE.test(x.title || ''))).slice(0, 3).map(enchereDe);
  const res = liste.length ? { ...liste[0], liste, total: d.total || 0 } : { total: d.total || 0 };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=600' } })));
  return res;
}

// Les grands eBay d'Europe, pour « Moins cher ailleurs en Europe » (demande du 04/12/2026).
const EUROPE = ['fr', 'it', 'de', 'es', 'co.uk'];
// Amérique du Nord (et Australie) : eBay.com, .ca et .co.uk, pour « Moins cher ailleurs »
const AMERIQUE = ['com', 'ca', 'co.uk'];

async function annonces(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const m = MARCHES[url.searchParams.get('m')] ? url.searchParams.get('m') : 'fr';
  const cat = url.searchParams.get('scelle') === '1' ? CAT_SCELLE : url.searchParams.get('sport') === '1' ? CAT_SPORT : CAT_JEUX;
  if (q.length < 3) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const zone = url.searchParams.get('eu') === '1' ? EUROPE : url.searchParams.get('am') === '1' ? AMERIQUE : [];
  const autres = zone.filter(x => MARCHES[x] !== MARCHES[m]);
  const langue = /^[a-z]{2}$/.test(url.searchParams.get('l') || '') ? url.searchParams.get('l') : null;
  const vieux = url.searchParams.get('v') === '1'; // carte sortie avant 2021 (voir REIMP)
  const part = partDuJour(env, request, ctx);
  const [ici, ...loin] = await Promise.all([m, ...autres].map(x => lireMarche(env, ctx, part, q, MARCHES[x], cat, langue, vieux)));
  if (!ici) { part.fin(); return avecPart(part.refus ? json({ erreur: 'trop' }, 429) : json({ erreur: 'eBay injoignable' }, 502), part); }
  // Enchère : même langue que les annonces (même caractéristique eBay), sur l'eBay du pays seulement
  const lv = langue && (ici.langues || []).find(x => x.code === langue);
  const enchere = (langue && !lv) || url.searchParams.get('ench') === '0' ? null : await lireEnchere(env, ctx, part, q, MARCHES[m], cat, lv && ici.aspectLangue ? `categoryId:${cat},${ici.aspectLangue}:{${lv.valeur}}` : null, vieux);
  part.fin();
  const ailleurs = loin.map((r, i) => r && r.exemple ? { site: autres[i], devise: r.devise, prix: r.exemple.prix, url: r.exemple.url, image: r.exemple.image, vendeur: r.exemple.vendeur } : null).filter(Boolean);
  return avecPart(json({ ...ici, ailleurs, enchere }, 200, part.refus ? 'no-store' : 'public, max-age=300'), part);
}

/* ---------- Prix par note PSA, de 1 à 10 (« À grader ? », 28/12/2026 : « même en PSA 3 ça vaut la peine ») ---------- */
// Les 100 annonces de la recherche habituelle ne contiennent que quelques gradées : ici on ne demande que les gradées.
const GR_AUTRE = /\b(cgc|bgs|beckett|pca|sgc|aog|gma|ccc|ap\s*grading|(tag|ace|mnt)[\s:#-]*(grading|\d))\b/i, GR_LOT = /\b(lots?|lote|lotto|bundle|set of|x\s?[2-9]|[2-9]\s?x)\b/i;
const GR_NOTE = /\bPSA[\s:#-]*(10|[1-9])(?![.,]\d|\d|\s*\/)/gi;
// La note écrite dans le titre ; null sans note PSA claire (deux notes, demi-note, autre société, lot, autre numéro de carte)
export function noteTitre(t, numero) {
  t = t || '';
  if (GR_AUTRE.test(t) || GR_LOT.test(t) || ERREUR.test(t)) return null;
  const nu = x => x.replace(/\s+/g, '').replace(/^0+/, '');
  if (numero && (t.match(/\b\d+\s*\/\s*\d+\b/g) || []).some(x => nu(x) !== nu(numero))) return null;
  const n = new Set([...t.matchAll(GR_NOTE)].map(m => +m[1]));
  return n.size === 1 && !/\bPSA[\s:#-]*\d[.,]\d/i.test(t) ? [...n][0] : null;
}
// Prix moyen demandé de chaque note. l : [{ note, prix, url }]
export function prixParNote(l) {
  const T = [];
  for (let n = 1; n <= 10; n++) {
    const v = l.filter(x => x.note === n).sort((a, b) => a.prix - b.prix); if (!v.length) continue;
    const mil = v[(v.length - 1) >> 1].prix, ok = v.filter(x => x.prix <= 3 * mil && x.prix >= mil / 3);
    T.push({ g: n, n: ok.length, min: arrondi(ok[0].prix), med: arrondi(mediane(ok.map(x => x.prix))), moy: arrondi(ok.reduce((a, x) => a + x.prix, 0) / ok.length), max: arrondi(ok[ok.length - 1].prix), url: ok[0].url });
  }
  // Une note plus haute ne vaut pas moins (10 % de marge), et une ou deux annonces à plus de 10 fois la note du dessous sont un prix rêvé :
  // on garde la suite de notes qui s'appuie sur le plus d'annonces, le reste n'est pas la même carte.
  const suit = (a, b) => b.moy >= 0.9 * a.moy && !(b.n < 3 && b.moy > 10 * a.moy);
  const B = T.map(x => ({ s: x.n, p: -1 }));
  T.forEach((x, i) => { for (let j = 0; j < i; j++) if (suit(T[j], x) && B[j].s + x.n > B[i].s) B[i] = { s: B[j].s + x.n, p: j }; });
  const o = {}; let i = B.reduce((m, x, k) => m < 0 || x.s > B[m].s ? k : m, -1);
  for (; i >= 0; i = B[i].p) { const { g, ...r } = T[i]; o[g] = r; }
  return o;
}
// Reverse, comme le vendeur l'écrit : une autre carte, souvent à un tout autre prix (Ectoplasma 11/110 : 134 € ou 1 530 €). Même règle : REV_TITRE, app/analyse.js
export const REVERSE = /\breverse|\brev\.?\s*holo|\br\/?h\b|\bmirror/i;
async function lireGradees(env, ctx, part, q, m, cat, vieux) {
  const cle = new Request(`https://cache.callitcards.com/ebay-notes2?q=${encodeURIComponent(q.toLowerCase())}&m=${MARCHES[m]}&c=${cat}&v=${vieux ? 1 : 0}`);
  const cache = caches.default, deja = await cache.match(cle);
  if (deja) return deja.json();
  if (!(await part.prendre())) return null;
  let d;
  try {
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + new URLSearchParams({ q: q.length <= 96 ? q + ' PSA' : q, category_ids: cat, limit: '200', filter: `buyingOptions:{FIXED_PRICE},conditionIds:{${GRADEE}}` }), {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': MARCHES[m] },
    });
    if (!r.ok) return null;
    d = await r.json();
  } catch (e) { return null; }
  const voulu = horsCopies(q), numero = (/(\d+)\s*\/\s*(\d+)/.exec(q) || [])[0];
  const it = (d.itemSummaries || []).filter(i => i.price && +i.price.value > 0 && !(voulu && voulu.test(i.title || '')) && !(vieux && REIMP_RE.test(i.title || '')));
  const devise = it.length ? it[0].price.currency : null;
  const l = it.filter(i => i.price.currency === devise && !SHADOWLESS.test(i.title || '')).map(i => ({ note: noteTitre(i.title, numero), prix: +i.price.value, url: i.itemWebUrl, un: PREMIERE.test(i.title || ''), rev: REVERSE.test(i.title || '') })).filter(x => x.note);
  const res = { site: m, devise, psa: prixParNote(l.filter(x => !x.un && !x.rev)), psaR: prixParNote(l.filter(x => !x.un && x.rev)), psa1: prixParNote(l.filter(x => x.un)) };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=43200' } })));
  return res;
}
// L'eBay du pays ; s'il a moins de 3 notes, eBay.com, où se vendent la plupart des vieilles cartes gradées
async function gradees(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100), m = MARCHES[url.searchParams.get('m')] ? url.searchParams.get('m') : 'fr';
  if (q.length < 3) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), cat = url.searchParams.get('sport') === '1' ? CAT_SPORT : CAT_JEUX, vieux = url.searchParams.get('v') === '1', ed1 = url.searchParams.get('ed1') === '1', rev = url.searchParams.get('rev') === '1';
  const nb = r => r ? Object.keys(ed1 ? r.psa1 : rev ? r.psaR : r.psa).length : -1;
  let r = await lireGradees(env, ctx, part, q, m, cat, vieux);
  if (nb(r) < 3 && m !== 'com') { const c = await lireGradees(env, ctx, part, q, 'com', cat, vieux); if (nb(c) > nb(r)) r = c; }
  part.fin();
  if (!r) return avecPart(part.refus ? json({ erreur: 'trop' }, 429) : json({ erreur: 'eBay injoignable' }, 502), part);
  return avecPart(json(r, 200, 'public, max-age=300'), part);
}

/* ---------- Enchères des préférés (accueil, « Pour toi ») ---------- */
// L'accueil met ces annonces en avant : seulement avec une photo, et chez un vendeur qui a déjà fait ses preuves (10 avis, 95 % positifs)
export const enchereSure = i => !!(i.image && i.image.imageUrl && i.itemWebUrl && i.title && vendeur(i) && vendeur(i).n >= 10 && vendeur(i).pc >= 95);
async function lireEncheresPrefere(env, ctx, part, q, marche, cat) {
  const cle = new Request(`https://cache.callitcards.com/ebay-encheres-pref1?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}&c=${cat}`);
  const cache = caches.default, deja = await cache.match(cle);
  if (deja) return deja.json();
  if (!(await part.prendre())) return null;
  let d;
  try {
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + new URLSearchParams({ q, category_ids: cat, limit: '50', filter: filtreScelle(cat, 'AUCTION'), sort: 'endingSoonest' }), {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (!r.ok) return null;
    d = await r.json();
  } catch (e) {
    return null;
  }
  const voulu = horsCopies(q);
  // 12 par préféré : l'appli en montre 8 au plus, et retire celles qui se terminent pendant que la réponse est gardée
  const res = (d.itemSummaries || []).filter(i => enCours(i) && enchereSure(i) && !(voulu && voulu.test(i.title))).slice(0, 12).map(enchereDe);
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=600' } })));
  return res;
}
async function encheresPreferes(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const qs = url.searchParams.getAll('q').map(q => q.replace(/\s+/g, ' ').trim().slice(0, 100)).slice(0, 6);
  if (!qs.length || qs.some(q => q.length < 2)) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), marche = MARCHES[url.searchParams.get('m')] || 'EBAY_FR', cat = url.searchParams.get('sport') === '1' ? CAT_SPORT : CAT_JEUX;
  const listes = await Promise.all(qs.map(q => lireEncheresPrefere(env, ctx, part, q, marche, cat)));
  part.fin();
  if (!listes.some(Boolean)) return avecPart(part.refus ? json({ erreur: 'trop' }, 429) : json({ erreur: 'eBay injoignable' }, 502), part);
  return avecPart(json({ listes: listes.map(l => l || []) }, 200, listes.every(Boolean) ? 'public, max-age=120' : 'no-store'), part); // une liste par recherche, dans l'ordre demandé
}

/* ---------- « Chez un même vendeur » selon les goûts ---------- */
// Pas la carte mais un décor autour d'elle : intercalaires de classeur (« Extended Art Binder Insert », traduits par eBay en « Punta Binder »
// ou « Binder Einsatz »), tirages A4, présentoirs. Vendus au nom et au numéro de la carte, ils passaient pour des lots à bon prix (lu le 27/12/2026)
export const DECOR = /\b(binder|inserts?|einsatz|extended\s*art|connecting\s*art|(9|neuf)[\s-]*pocket|intercalaires?|divid(er|ers)|separator[ei]?|placeholders?|print|poster|affiche|display\s*mount)\b/i;
async function lireLot(env, ctx, part, q, marche) {
  const cle = new Request(`https://cache.callitcards.com/ebay-lots3?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}`);
  const cache = caches.default, deja = await cache.match(cle);
  if (deja) return deja.json();
  if (!(await part.prendre())) return null;
  let d;
  try {
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + new URLSearchParams({ q, category_ids: CAT_JEUX, limit: '200', filter: filtreScelle(CAT_JEUX, 'FIXED_PRICE') }), {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (!r.ok) return null;
    d = await r.json();
  } catch (e) {
    return null;
  }
  const items = (d.itemSummaries || []).filter(i => i.price && i.price.value && i.legacyItemId && i.seller && i.seller.username && !JUNK.test(i.title || '') && !DECOR.test(i.title || ''));
  const devise = items.length ? items[0].price.currency : null;
  const res = { devise, annonces: items.filter(i => i.price.currency === devise).map(i => {
    const t = i.title || '', graduee = i.conditionId === GRADEE, m = /\bPSA[\s:#-]*(10|9|8)(?![.,]\d|\d)/i.exec(t), g = graduee ? (m && !horsNote(t) ? +m[1] : -1) : 0, e = g ? null : etatAnnonce(i);
    return { id: i.legacyItemId, t: t.slice(0, 100), u: i.seller.username, prix: +i.price.value, url: i.itemWebUrl, pays: (i.itemLocation && i.itemLocation.country) || null, av: vendeur(i), g, ...(e ? { e } : {}), ...(REIMP_RE.test(t) ? { r: 1 } : {}) };
  }).filter(x => x.g >= 0) };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=21600' } })));
  return res;
}
const horsNote = t => PREMIERE.test(t) || SHADOWLESS.test(t) || ERREUR.test(t);
async function lots(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const qs = [...new Set(url.searchParams.getAll('q').map(q => q.replace(/\s+/g, ' ').trim().slice(0, 100)).filter(q => q.length > 2))].slice(0, 6);
  if (!qs.length) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), marche = MARCHES[url.searchParams.get('m')] || 'EBAY_FR';
  const l = (await Promise.all(qs.map(q => lireLot(env, ctx, part, q, marche)))).filter(Boolean);
  part.fin();
  if (!l.length) return avecPart(part.refus ? json({ erreur: 'trop' }, 429) : json({ erreur: 'eBay injoignable' }, 502), part);
  const devise = (l.find(x => x.devise) || {}).devise || null, ids = new Set();
  const annonces = l.filter(x => x.devise === devise).flatMap(x => x.annonces).filter(a => !ids.has(a.id) && ids.add(a.id));
  return avecPart(json({ devise, annonces }, 200, l.length < qs.length ? 'no-store' : 'public, max-age=300'), part);
}
// État déclaré : eBay l'impose aux cartes non gradées (« Card Condition »), en quatre degrés, écrits dans la langue du site.
// « Lightly played (Excellent) » = EX, « Moderately played (Very good) » = LP, « Heavily played (Poor) » = PL. Si le titre dit moins bien, le titre compte.
const DECLARES = [['PL', /\b(poor|mauvais|scars[oa]|schlecht|malo|heavily|damaged)/i], ['LP', /very good|tr[èe]s bon|molto buon|sehr gut|muy buen|moderately/i],
  ['EX', /excell?ent|eccellent|exzellent|ausgezeichnet|lightly/i], ['NM', /mint|neuf|neuve|nuov|neuwertig|nuev/i]];
export const etatDeclare = it => {
  const d = (it.conditionDescriptors || []).find(x => !/grade|note|certif|punteggio|bewert/i.test(x.name || '')), t = d ? (d.values || []).map(v => (v && v.content) || (typeof v === 'string' ? v : '')).join(' ') : '';
  const e = (DECLARES.find(([, r]) => r.test(t)) || [])[0] || null, titre = etatEcrit(it.title), O = ['NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
  return e && titre ? O[Math.max(O.indexOf(e), O.indexOf(titre))] : e || titre;
};
async function etats(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const ids = [...new Set((url.searchParams.get('ids') || '').split(',').filter(x => /^\d{9,15}$/.test(x)))].slice(0, 12), m = MARCHES[url.searchParams.get('m')] || 'EBAY_FR';
  if (!ids.length) return json({ erreur: 'numéro d’annonce invalide' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), cache = caches.default, out = {};
  await Promise.all(ids.map(async id => {
    const cle = new Request(`https://cache.callitcards.com/ebay-etat1?id=${id}&m=${m}`), deja = await cache.match(cle);
    if (deja) { out[id] = await deja.json(); return; }
    if (!(await part.prendre())) return;
    try {
      const r = await fetch('https://api.ebay.com/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=' + id, { headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': m } });
      if (!r.ok && r.status !== 404) return;
      out[id] = r.ok ? etatDeclare(await r.json()) : null;
      ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(out[id]), { headers: { 'cache-control': 'public, max-age=21600' } })));
    } catch (e) { /* cet état reste inconnu */ }
  }));
  part.fin();
  return avecPart(json({ etats: out }, 200, 'public, max-age=300'), part);
}

// Port et dates d'arrivée d'annonces précises : la recherche ne les donne pas quand le vendeur est dans un autre pays que le proche.
// /api/ebay/livraison?p=IT&a=fr:123456789&a=… (3 au plus, celles de la carte ouverte dans une liste de cadeaux, liste.js)
// Le vendeur livre-t-il ce pays ? false seulement si l'annonce l'exclut ou ne cite que d'autres pays
export const livreVers = (i, pays) => {
  const s = i.shipToLocations || {}, inclus = s.regionIncluded || [], id = r => String(r.regionId || '').toUpperCase();
  return !(s.regionExcluded || []).some(r => id(r) === pays) && !(inclus.length && inclus.every(r => r.regionType === 'COUNTRY' && id(r) !== pays));
};
export const livraisonDe = i => {
  const o = (i.shippingOptions || []).filter(o => o.shippingCost && i.price && o.shippingCost.currency === i.price.currency && Number.isFinite(+o.shippingCost.value)).sort((a, b) => a.shippingCost.value - b.shippingCost.value)[0];
  return o ? { port: +o.shippingCost.value, a1: o.minEstimatedDeliveryDate || null, a2: o.maxEstimatedDeliveryDate || null } : null;
};
async function livraison(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const pays = (url.searchParams.get('p') || '').toUpperCase(), lues = [...new Set(url.searchParams.getAll('a'))].map(x => /^([a-z.]{2,6}):(\d{9,15})$/.exec(x)).filter(x => x && MARCHES[x[1]]).slice(0, 3);
  if (!/^[A-Z]{2}$/.test(pays) || !lues.length) return json({ erreur: 'annonce invalide' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), cache = caches.default, out = {};
  await Promise.all(lues.map(async ([, site, id]) => {
    const cle = new Request(`https://cache.callitcards.com/ebay-livraison2?id=${id}&m=${site}&p=${pays}`), deja = await cache.match(cle);
    if (deja) { out[id] = await deja.json(); return; }
    if (!(await part.prendre())) return;
    try {
      const r = await fetch('https://api.ebay.com/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=' + id, { headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': MARCHES[site],
        'X-EBAY-C-ENDUSERCTX': 'contextualLocation=' + encodeURIComponent(`country=${pays}` + (POSTAL[pays] ? `,zip=${POSTAL[pays]}` : '')) } });
      if (!r.ok) return;
      const i = await r.json(); out[id] = livraisonDe(i) || (livreVers(i, pays) ? null : { non: 1 });
      ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(out[id]), { headers: { 'cache-control': 'public, max-age=21600' } })));
    } catch (e) { /* délai inconnu */ }
  }));
  part.fin();
  return avecPart(json({ livraison: out }, 200, 'public, max-age=300'), part);
}

/* ---------- « Où l'acheter » : un produit scellé sur plusieurs eBay ---------- */
// Code postal d'une grande ville du pays : eBay s'en sert pour donner le prix de la livraison (jamais l'adresse de la personne)
const POSTAL = { FR: '75001', BE: '1000', LU: '1111', CH: '8001', DE: '10115', AT: '1010', IT: '00118', ES: '28001', PT: '1100-001', NL: '1012', IE: 'D01', GB: 'SW1A 1AA',
  PL: '00-001', US: '10001', CA: 'M5H 2N2', AU: '2000' };
const MONNAIES = { 'co.uk': 'GBP', com: 'USD', ca: 'CAD', 'com.au': 'AUD', ch: 'CHF', pl: 'PLN' }; // les autres sites : l'euro
// Vendeurs chez qui l'acheteur commande sans douane : l'Union européenne entière pour un pays de l'Union, sinon son pays (et les États-Unis pour
// le Canada). Sans ce filtre, eBay.es et eBay.it répondent surtout avec des vendeurs américains et anglais (1 041 annonces, aucune utile, le 23/12).
const UNION = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT MC NL PL PT RO SK SI ES SE'.split(' '));
const lieu = pays => (UNION.has(pays) ? 'itemLocationRegion:EUROPEAN_UNION' : pays === 'CA' ? 'itemLocationRegion:NORTH_AMERICA' : `itemLocationCountry:${pays}`);
// Une boîte chinoise est souvent moins chère chez les vendeurs de Chine, port et douane compris (25/12/2026) : lus à part, sur l'eBay du lecteur
const DE_LOIN = new Set(['CN']);
const sansLieu = new Set(); // sites où eBay refuse ce filtre (erreur 12517) : redemandé sans lui, l'appli écarte alors les autres pays
// Produits neufs, livrés chez l'acheteur. null : eBay n'a pas répondu, ou la part du jour est prise
async function chercherScelle(env, part, site, pays, achat, params, prix = '', de = '') {
  if (!(await part.prendre())) return null;
  try {
    const filtre = filtreScelle(CAT_SCELLE, achat) + `,deliveryCountry:${pays}` + prix;
    const chercher = async ou => fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + new URLSearchParams({ category_ids: CAT_SCELLE, ...params, filter: filtre + ou }), {
      headers: {
        authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': MARCHES[site],
        'X-EBAY-C-ENDUSERCTX': 'contextualLocation=' + encodeURIComponent(`country=${pays}` + (POSTAL[pays] ? `,zip=${POSTAL[pays]}` : '')),
      },
    });
    const ou = de ? `itemLocationCountry:${de}` : lieu(pays), refuse = site + ou;
    let r = await chercher(sansLieu.has(refuse) ? '' : ',' + ou);
    if (r.status === 400 && !sansLieu.has(refuse) && await part.prendre()) { r = await chercher(''); if (r.ok) sansLieu.add(refuse); }
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  }
}
const debutLivraison = i => ((i.shippingOptions || []).find(o => o.maxEstimatedDeliveryDate) || {}).minEstimatedDeliveryDate || '', offrePossible = i => ((i.buyingOptions || []).includes('BEST_OFFER') ? { of: 1 } : {}); // le vendeur accepte qu'on propose un prix
const finLivraison = i => ((i.shippingOptions || []).find(o => o.maxEstimatedDeliveryDate) || {}).maxEstimatedDeliveryDate || '';
// b : prix possibles de ce produit (« 45-280 »), dans la monnaie du site. Sans ça, cartes seules et boîtes en plastique remplissent la réponse.
async function lireScelle(env, ctx, part, { q, m: site, b, de = '' }, pays, gardee) {
  const cle = new Request(`https://cache.callitcards.com/ebay-scelle4?q=${encodeURIComponent(q.toLowerCase())}&m=${site}&p=${pays}&b=${b}${de && '&de=' + de}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja.json();
  if (gardee) return null; // seulement ce qui est déjà gardé : aucun appel à eBay
  const d = await chercherScelle(env, part, site, pays, 'FIXED_PRICE', { q, limit: '120' }, b ? `,price:[${b.replace('-', '..')}],priceCurrency:${MONNAIES[site] || 'EUR'}` : '', de);
  if (!d) return null;
  const annonces = [];
  for (const i of d.itemSummaries || []) {
    if (!i.price || !i.price.value || !i.itemWebUrl) continue;
    if (i.itemGroupType === 'SELLER_DEFINED_VARIATIONS') continue; // plusieurs produits dans une annonce : le prix écrit n'est pas forcément le bon
    // Livraison la moins chère proposée vers ce pays. null : eBay ne la donne pas ici (elle se voit sur l'annonce)
    const ports = (i.shippingOptions || []).map(o => o.shippingCost && o.shippingCost.currency === i.price.currency ? +o.shippingCost.value : NaN).filter(Number.isFinite);
    annonces.push({
      id: i.legacyItemId || i.itemId, t: String(i.title || '').slice(0, 120), p: +i.price.value, d: i.price.currency, l: ports.length ? Math.min(...ports) : null,
      pays: (i.itemLocation && i.itemLocation.country) || null, v: (i.seller && i.seller.username) || null, av: vendeur(i),
      ...offrePossible(i),
      ...(finLivraison(i) ? { a1: debutLivraison(i), a2: finLivraison(i) } : {}), // arrivée au plus tôt et au plus tard, et offre acceptée ou non, pour la liste de cadeaux (liste.js)
      ...(i.seller && i.seller.sellerAccountType === 'BUSINESS' ? { pro: 1 } : {}), u: String(i.itemWebUrl).split('?')[0],
      ...(i.image && i.image.imageUrl ? { im: i.image.imageUrl } : {}), // la photo du vendeur, affichée depuis eBay (recherche de scellés)
    });
  }
  const res = { site, ...(de ? { de } : {}), total: d.total || 0, annonces };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=21600' } })));
  return res;
}
// Ses enchères, celles qui finissent le plus tôt d'abord. Gardées 10 minutes : le prix bouge
async function lireEncheresScelle(env, ctx, part, { q, m: site }, pays) {
  const cle = new Request(`https://cache.callitcards.com/ebay-scelle-encheres?q=${encodeURIComponent(q.toLowerCase())}&m=${site}&p=${pays}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja.json();
  const d = await chercherScelle(env, part, site, pays, 'AUCTION', { q, limit: '50', sort: 'endingSoonest' });
  if (!d) return null;
  const res = (d.itemSummaries || []).filter(i => enCours(i) && i.title && i.itemWebUrl).map(i => ({ ...enchereDe(i), url: String(i.itemWebUrl).split('?')[0], pays: (i.itemLocation && i.itemLocation.country) || null }));
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=600' } })));
  return res;
}
async function scelle(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const pays = (url.searchParams.get('p') || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(pays)) return json({ erreur: 'pays' }, 400);
  // Une recherche par site, dans la langue du site : m, q et b vont ensemble. Le premier site est celui de l'acheteur.
  const qs = url.searchParams.getAll('q'), bs = url.searchParams.getAll('b'), vus = new Set();
  const demandes = url.searchParams.getAll('m').map((m, i) => ({ m, q: (qs[i] || '').replace(/\s+/g, ' ').trim().slice(0, 100), b: /^\d{1,6}-\d{1,6}$/.test(bs[i] || '') ? bs[i] : '' }))
    .filter(x => MARCHES[x.m] && x.q.length >= 3 && !vus.has(MARCHES[x.m]) && vus.add(MARCHES[x.m])).slice(0, 5);
  if (!demandes.length) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx, demandes.every(x => RECHERCHES_COMMUNES.has(x.q)));
  // Le premier site est toujours lu. Les autres pays : quand la journée est calme, sinon seulement s'ils sont déjà gardés (l'appli les redemande
  // un par un quand on touche leur langue)
  const charge = demandes.length > 1 && !await part.calme(), lire1 = (x, gardee) => lireScelle(env, ctx, part, x, pays, gardee);
  const de = url.searchParams.get('de') || '', chine = DE_LOIN.has(de) && de !== pays ? { ...demandes[0], de } : null;
  const [ici, encheres, ...loin] = await Promise.all([lire1(demandes[0]), url.searchParams.get('e') === '1' ? lireEncheresScelle(env, ctx, part, demandes[0], pays) : null, chine && lire1(chine), ...demandes.slice(1).map(x => lire1(x, charge))]);
  part.fin();
  const sites = [ici, ...loin].filter(Boolean);
  if (!sites.length) return avecPart(part.refus ? json({ erreur: 'trop' }, 429) : json({ erreur: 'eBay injoignable' }, 502), part);
  return avecPart(json({ pays, lu: new Date().toISOString(), sites, ...(encheres ? { encheres } : {}) }, 200, part.refus ? 'no-store' : 'public, max-age=300'), part);
}

const EPN_CAMPAGNE = '5339262505';

// Vitrine des guides : quelques annonces « Achat immédiat » avec leur photo (celle du vendeur, telle quelle).
async function vitrine(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const marche = MARCHES[url.searchParams.get('m')] || 'EBAY_FR';
  const cat = url.searchParams.get('sport') === '1' ? CAT_SPORT : CAT_JEUX;
  if (q.length < 3) return json({ erreur: 'recherche trop courte' }, 400);
  const cle = new Request(`https://cache.callitcards.com/ebay-vitrine?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}&c=${cat}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja;
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx);
  if (!(await part.prendre())) return json({ erreur: 'trop' }, 429);
  part.fin();
  let d;
  try {
    const p = new URLSearchParams({ q, category_ids: cat, limit: '24', filter: 'buyingOptions:{FIXED_PRICE}' });
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + p, {
      headers: {
        authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche,
        'X-EBAY-C-ENDUSERCTX': `affiliateCampaignId=${EPN_CAMPAGNE},affiliateReferenceId=guides`,
      },
    });
    if (!r.ok) return json({ erreur: 'eBay ' + r.status }, 502);
    d = await r.json();
  } catch (e) {
    return json({ erreur: 'eBay injoignable' }, 502);
  }
  const items = (d.itemSummaries || []).filter(i => i.price && i.price.value && i.image && i.image.imageUrl);
  const devise = items.length ? items[0].price.currency : null;
  const rep = json({
    marche, devise, lu: new Date().toISOString(),
    annonces: items.filter(i => i.price.currency === devise).slice(0, 4).map(i => ({
      titre: i.title.slice(0, 90), prix: +i.price.value, devise: i.price.currency,
      image: i.image.imageUrl, url: i.itemAffiliateWebUrl || i.itemWebUrl,
    })),
  }, 200, 'public, max-age=21600');
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

// Photos en grand : eBay sert la même photo en plusieurs tailles (s-l225, s-l500…), s-l1600 est la plus grande.
const grande = u => String(u || '').replace(/\/s-l\d+\./, '/s-l1600.');
const DOMAINES = { EBAY_FR: 'fr', EBAY_IT: 'it', EBAY_DE: 'de', EBAY_ES: 'es', EBAY_GB: 'co.uk', EBAY_US: 'com', EBAY_BE: 'befr', EBAY_NL: 'nl', EBAY_AT: 'at', EBAY_CH: 'ch', EBAY_IE: 'ie', EBAY_PL: 'pl', EBAY_CA: 'ca', EBAY_AU: 'com.au' };

// Une annonce par son numéro (celui de l'adresse ebay.xx/itm/<numéro>)
async function uneAnnonce(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const id = (url.searchParams.get('id') || '').replace(/\D/g, '');
  if (id.length < 9 || id.length > 15) return json({ erreur: 'numéro d’annonce invalide' }, 400);
  const marche = MARCHES[url.searchParams.get('m')] || 'EBAY_FR';
  const cle = new Request(`https://cache.callitcards.com/ebay-annonce?id=${id}&m=${marche}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja;
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx);
  if (!(await part.prendre())) return json({ erreur: 'trop' }, 429);
  part.fin();
  let it;
  try {
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=' + id, {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (r.status === 404) return json({ erreur: 'annonce introuvable' }, 404);
    if (!r.ok) {
      // Annonce à plusieurs variantes : eBay veut aussi la variante, qu'on n'a pas dans le lien
      const e = await r.json().catch(() => ({}));
      if ((e.errors || []).some(x => x.errorId === 11006)) return json({ erreur: 'variantes' }, 422);
      return json({ erreur: 'eBay ' + r.status }, 502);
    }
    it = await r.json();
  } catch (e) {
    return json({ erreur: 'eBay injoignable' }, 502);
  }
  const photos = [it.image, ...(it.additionalImages || [])].filter(x => x && x.imageUrl).map(x => grande(x.imageUrl)).slice(0, 12);
  const enchere = (it.buyingOptions || []).includes('AUCTION');
  const p = enchere && it.currentBidPrice ? it.currentBidPrice : it.price;
  // Gardée 1 h au plus (eBay : une annonce affichée ne doit pas avoir plus de 6 h de retard) ; une enchère 10 min, 2 min dans sa dernière heure (30/12/2026)
  const garde = !enchere ? 3600 : Date.parse(it.itemEndDate) - Date.now() < 36e5 ? 120 : 600;
  const rep = json({
    id, marche, domaine: DOMAINES[marche] || 'fr',
    titre: String(it.title || '').slice(0, 120),
    prix: p && p.value ? +p.value : null, devise: p && p.currency || null, enchere,
    gradee: it.conditionId ? it.conditionId === GRADEE : null, // carte notée, dit par le vendeur (« Vérifier une annonce », 31/12/2026)
    etat: it.conditionId === GRADEE ? null : etatDeclare(it), // celui de la fiche eBay, ou du titre s'il dit moins bien
    fin: it.itemEndDate || null, encheres: enchere ? it.bidCount || 0 : null,
    photos, url: it.itemWebUrl || null, lu: new Date().toISOString(),
    // Avis du vendeur, pour « Points à vérifier » (17/12/2026) : ici 0 avis est gardé (vendeur tout neuf), contrairement aux listes
    vendeurAvis: it.seller && it.seller.feedbackScore != null ? { n: +it.seller.feedbackScore || 0, pc: +it.seller.feedbackPercentage || 0 } : null,
  }, 200, `public, max-age=${garde}`);
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

// Photos comptées à part (23/12/2026) : avec la limite commune de 20 par minute, la moitié des photos d'une annonce analysée était refusée
async function tropDePhotos(env, request, tropDEnvois) {
  if (!env.LIMITE_PHOTO) return tropDEnvois(env, request);
  const ip = request.headers.get('cf-connecting-ip') || 'inconnu';
  try { const { success } = await env.LIMITE_PHOTO.limit({ key: ip }); return !success; } catch (e) { return false; }
}

// La photo du vendeur, relayée sans être gardée (l'appli en a besoin pour la mesurer : le site d'eBay ne la prête pas aux pages)
async function photo(request, env, url, ctx, tropDEnvois) {
  let u;
  try { u = new URL(url.searchParams.get('u') || ''); } catch (e) { return json({ erreur: 'adresse' }, 400); }
  if (u.protocol !== 'https:' || !/(^|\.)ebayimg\.com$/.test(u.hostname)) return json({ erreur: 'photo eBay seulement' }, 400);
  if (await tropDePhotos(env, request, tropDEnvois)) return json({ erreur: 'trop' }, 429);
  let r;
  try { r = await lireImage(u, { cf: { cacheEverything: false } }); } catch (e) { return json({ erreur: 'photo injoignable' }, 502); }
  if (!r) return json({ erreur: 'photo illisible' }, 502);
  if (+(r.headers.get('content-length') || 0) > 8e6) return json({ erreur: 'photo trop lourde' }, 413);
  return new Response(r.body, { headers: { 'content-type': typeDe(r), 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
}

// Avis de suppression de compte eBay. Contrôle d'eBay (GET ?challenge_code=…) :
// réponse = SHA-256 de (challenge_code + jeton de vérification + adresse exacte du point d'accès), en hexadécimal.
async function suppression(request, env, url) {
  if (request.method === 'POST') return new Response(null, { status: 200 }); // rien à effacer chez nous
  const code = url.searchParams.get('challenge_code');
  if (!code || !env.EBAY_JETON_SUPPRESSION) return json({ erreur: 'code manquant' }, 400);
  const adresse = url.origin + url.pathname;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code + env.EBAY_JETON_SUPPRESSION + adresse));
  const hex = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  return json({ challengeResponse: hex });
}

/* ---------- Liste de cadeaux (liste.js, 26/12/2026) ---------- */
// /api/ebay/cadeau?m=fr&p=FR puis, pour chaque cadeau (6 au plus), t, q, l et n ensemble : des annonces « Achat immédiat » livrées dans le pays du
// proche, port et dates d'arrivée compris. eBay laisse acheter sans compte seulement en achat immédiat : pas d'enchère ici.
//   t=carte : non gradée, dans la langue l. Rien dans cette langue sur l'eBay du pays : on regarde sur deux autres eBay d'Europe.
//   t=scelle : produit scellé neuf. t=funko, peluche, etb, boite, coffre : neuf, et le titre doit dire que c'est bien cet objet (n : son Pokémon).
const OBJETS = {
  funko: /\bfunko\b/i, peluche: /\b(peluche|plush|pl[uü]sch\w*|pok[eé] ?plush)\b/i,
  etb: /(?=.*\b(etb|elite trainer|dresseur d.?[ée]lite|top.trainer|allenatore fuoriclasse|entrenador [ée]lite)\b)(?=.*(acr[yi]l|protect|protez|schutz|case\b|bo[iî]tier))/i,
  boite: /(?=.*\bultimate guard\b)(?=.*\bsidewinder\b)(?=.*\b1(00|33)\b)/i, coffre: /(?=.*\bultimate guard\b)(?=.*\barkhive\b)(?=.*\b800\b)/i,
};
const PAS_OBJET = /\b(magic|mtg|lorcana|yu-?gi-?oh|one piece|star wars|flesh and blood|lots? de [2-9]\d*|custom|fan ?made|replica|r[ée]plique|3d ?print\w*|impression 3d|imprim[ée]e? 3d|sticker|autocollant|case only|protector only|vide|empty|occasion|used|cl[ée]|keychain|porte.cl[ée]s?|t-?shirt|d[ée]guisement)\b/i;
const INTERCALAIRE = /\b(binder\s*insert|insert|intercalaire|divider|placeholder|proxy|orica|print|poster|magnet|sleeve only|jumbo|lots?|bundle|playset|choose|choix|au choix|pick)\b/i;
// La langue que dit le titre : un vendeur range parfois une carte japonaise ou coréenne en « anglais »
const TITRE_LANGUE = [['ja', /\b(jap\w*|jpn?|giapp\w*)\b/i], ['ko', /\b(kor\w*|cor[ée]en\w*)\b/i], ['zh', /\b(chin\w*|cinese|s-chinese|t-chinese)\b/i], ['de', /\b(german|deutsch|allemand\w*|tedesc\w*)\b/i], ['it', /\b(italian\w*|italien\w*|ita)\b/i],
  ['es', /\b(spanish|espa[ñn]ol|espagnol\w*)\b/i], ['fr', /\b(french|fran[çc]ais\w*|francese|franz[öo]sisch|vf)\b/i], ['en', /\b(english|anglais\w*|inglese|englisch|eng)\b/i]];
const autreLangue = (t, l) => { const dites = TITRE_LANGUE.filter(([, r]) => r.test(t)).map(x => x[0]); return dites.length > 0 && !dites.includes(l); };
const sansAccent = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
async function chercherCadeau(env, part, marche, pays, params, filtre) {
  if (!(await part.prendre())) return null;
  try {
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + new URLSearchParams({ limit: '60', ...params, filter: `buyingOptions:{FIXED_PRICE},deliveryCountry:${pays}${filtre}` }), {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche,
        'X-EBAY-C-ENDUSERCTX': 'contextualLocation=' + encodeURIComponent(`country=${pays}` + (POSTAL[pays] ? `,zip=${POSTAL[pays]}` : '')) },
    });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
// Le filtre deliveryCountry d'eBay laisse passer des vendeurs qui n'envoient pas chez le proche : vérifié le 28/12/2026 sur 18 annonces
// françaises pour l'Italie, 16 sans port ni date dans la recherche, toutes les 16 sans livraison vers l'Italie. Dans le pays du proche, on garde.
export const livrePas = (x, pays) => !!(pays && x.pays && x.pays !== pays && x.port == null && !x.a2);
export function annoncesCadeau(d, { t, q, l, n, vieux }, pays) {
  const num = t === 'carte' ? ((/(\d+)\s*\/\s*(\d+)/.exec(q) || [])[1] || '').replace(/^0+/, '') : '', noms = sansAccent(n).split('|').filter(Boolean), out = [];
  for (const i of (d && d.itemSummaries) || []) {
    const titre = i.title || '', opts = i.buyingOptions || [];
    if (!i.price || !(+i.price.value > 0) || !i.itemWebUrl || !i.seller || !i.seller.username || i.itemGroupType === 'SELLER_DEFINED_VARIATIONS' || opts.length && !opts.includes('FIXED_PRICE')) continue;
    if (t === 'carte') {
      if (i.conditionId === GRADEE || horsRegle(titre) || JUNK.test(titre) || INTERCALAIRE.test(titre) || DECOR.test(titre) || (vieux && REIMP_RE.test(titre)) || (l && autreLangue(titre, l))) continue;
      const dits = [...titre.matchAll(/\b0*(\d+)\s*\/\s*\d+\b/g)].map(x => x[1]); if (num && dits.length && !dits.includes(num)) continue; // un autre numéro : une autre carte
    } else if (t === 'scelle') { if (VIDE.test(titre) || autreLangue(titre, l || 'fr') && l) continue; }
    else if (!OBJETS[t].test(titre) || PAS_OBJET.test(titre) || (noms.length && !noms.some(x => sansAccent(titre).includes(x)))) continue;
    const envois = (i.shippingOptions || []).filter(o => o.shippingCost && o.shippingCost.currency === i.price.currency && Number.isFinite(+o.shippingCost.value)).sort((a, b) => a.shippingCost.value - b.shippingCost.value), e = envois[0] || (i.shippingOptions || [])[0] || {};
    out.push({ u: i.seller.username, av: vendeur(i), p: +i.price.value, d: i.price.currency, port: envois.length ? +envois[0].shippingCost.value : null, pays: (i.itemLocation && i.itemLocation.country) || null,
      a1: e.minEstimatedDeliveryDate || null, a2: e.maxEstimatedDeliveryDate || null, ...offrePossible(i), url: i.itemWebUrl, ...(t !== 'carte' && i.image && i.image.imageUrl ? { im: i.image.imageUrl } : {}) });
  }
  // Moins du quart du prix du milieu : souvent une copie. Un vendeur compte une fois, avec son annonce la moins chère.
  const cout = x => x.p + (x.port || 0), tri = out.filter(x => !livrePas(x, pays)).sort((a, b) => cout(a) - cout(b)), plancher = tri.length >= 5 ? tri[tri.length >> 1].p / 4 : 0, vus = new Set();
  return tri.filter(x => x.p >= plancher && !vus.has(x.u) && vus.add(x.u));
}
// Nom de chaque langue sur chaque site eBay (« Langue:{Français} »), gardé 30 jours
const LANGUES_LUES = new Map(), cleLangue = (s, l) => new Request(`https://cache.callitcards.com/ebay-langue1?m=${s}&l=${l}`);
async function nomLangue(s, l) {
  const k = s + l; if (LANGUES_LUES.has(k)) return LANGUES_LUES.get(k);
  const r = await caches.default.match(cleLangue(s, l)); if (!r) return null;
  const v = await r.text(); LANGUES_LUES.set(k, v); return v;
}
function retenirLangue(ctx, s, l, v) {
  LANGUES_LUES.set(s + l, v);
  ctx.waitUntil(caches.default.put(cleLangue(s, l), new Response(v, { headers: { 'cache-control': 'public, max-age=2592000' } })));
}
async function lireCadeau(env, ctx, part, site, pays, c) {
  const cle = new Request(`https://cache.callitcards.com/ebay-cadeau6?${new URLSearchParams({ q: c.q.toLowerCase(), t: c.t, l: c.l, n: c.n, v: c.vieux ? '1' : '', m: site, p: pays })}`), cache = caches.default;
  const deja = await cache.match(cle); if (deja) return deja.json();
  const marche = MARCHES[site]; let d = null;
  if (c.t === 'carte') {
    // Le nom que chaque site donne à la langue est lu dans la recherche sans filtre (la même que Mes envies, gardée 6 h), puis
    // retenu : les cartes suivantes ne demandent plus qu'un appel à eBay au lieu de deux (part du jour, 26/12/2026)
    // Une carte française se vend surtout sur eBay.fr, deux fois moins cher que sur eBay.it (lu le 26/12/2026) : le site de sa langue d'abord, livré chez le proche
    const chez = UNION.has(pays) && ['fr', 'de', 'it', 'es'].includes(c.l) ? c.l : site;
    for (const s of [...new Set([chez, site, ...(UNION.has(pays) ? ['de', 'it'] : [])])].slice(0, c.l ? 3 : 1)) {
      let v = c.l ? await nomLangue(s, c.l) : null;
      if (c.l && !v) {
        const base = await lireMarche(env, ctx, part, c.q, MARCHES[s], CAT_JEUX, null, c.vieux), x = base && (base.langues || []).find(x => x.code === c.l);
        if (base) d = d || {};
        if (!x) continue;
        v = `${base.aspectLangue}:{${x.valeur}}`; retenirLangue(ctx, s, c.l, v);
      }
      const lu = await chercherCadeau(env, part, MARCHES[s], pays, { q: c.q, category_ids: CAT_JEUX, ...(v ? { aspect_filter: `categoryId:${CAT_JEUX},${v}` } : {}) }, ',conditionIds:{4000}');
      if (lu) d = lu;
      if (!lu || (lu.itemSummaries || []).length && annoncesCadeau(lu, c, pays).length === annoncesCadeau(lu, c).length || annoncesCadeau(lu, c, pays).length) break; // tous trop loin : le site suivant
    }
  } else d = await chercherCadeau(env, part, marche, pays, { q: c.q, ...(c.t === 'scelle' ? { category_ids: CAT_SCELLE } : {}) }, ',conditionIds:{1000}');
  if (!d) return null;
  const annonces = annoncesCadeau(d, c, pays), res = { n: annonces.length, annonces: annonces.slice(0, 12) };
  ctx.waitUntil(cache.put(cle, new Response(JSON.stringify(res), { headers: { 'cache-control': 'public, max-age=21600' } })));
  return res;
}
async function cadeau(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const P = url.searchParams, pays = (P.get('p') || '').toUpperCase(), site = MARCHES[P.get('m')] ? P.get('m') : 'fr', t = P.getAll('t'), l = P.getAll('l'), n = P.getAll('n'), v = P.getAll('v');
  if (!/^[A-Z]{2}$/.test(pays)) return json({ erreur: 'pays' }, 400);
  const demandes = P.getAll('q').slice(0, 6).map((q, i) => ({ q: q.replace(/\s+/g, ' ').trim().slice(0, 100), t: t[i] === 'carte' || t[i] === 'scelle' || Object.hasOwn(OBJETS, t[i] || '') ? t[i] : 'carte', l: /^[a-z]{2}$/.test(l[i] || '') ? l[i] : '', n: (n[i] || '').slice(0, 80), vieux: v[i] === '1' }));
  if (!demandes.length || demandes.some(x => x.q.length < 3)) return json({ erreur: 'recherche trop courte' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const part = partDuJour(env, request, ctx), lots = await Promise.all(demandes.map(x => lireCadeau(env, ctx, part, site, pays, x)));
  part.fin();
  return avecPart(json({ lu: new Date().toISOString(), lots }, 200, lots.includes(null) ? 'no-store' : 'public, max-age=300'), part);
}

export function routeEbay(request, env, url, ctx, tropDEnvois) {
  if (url.pathname === '/api/ebay/annonces' && request.method === 'GET') return annonces(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/gradees' && request.method === 'GET') return gradees(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/livraison' && request.method === 'GET') return livraison(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/cadeau' && request.method === 'GET') return cadeau(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/scelle' && request.method === 'GET') return scelle(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/vitrine' && request.method === 'GET') return vitrine(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/annonce' && request.method === 'GET') return uneAnnonce(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/encheres' && request.method === 'GET') return encheresPreferes(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/lots' && request.method === 'GET') return lots(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/etats' && request.method === 'GET') return etats(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/photo' && request.method === 'GET') return photo(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/suppression') return suppression(request, env, url);
  return null;
}
