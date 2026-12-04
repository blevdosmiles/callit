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
// 2) /api/ebay/suppression : avis « compte eBay supprimé » qu'eBay impose à toute appli en production.
//    CallIt! ne garde aucune donnée de membres eBay : on répond seulement « reçu ».
//
// Secrets du Worker (jamais dans le dépôt) : EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_JETON_SUPPRESSION.

const MARCHES = {
  fr: 'EBAY_FR', it: 'EBAY_IT', de: 'EBAY_DE', es: 'EBAY_ES', 'co.uk': 'EBAY_GB', com: 'EBAY_US',
  befr: 'EBAY_BE', be: 'EBAY_BE', nl: 'EBAY_NL', at: 'EBAY_AT', ch: 'EBAY_CH', ie: 'EBAY_IE', pl: 'EBAY_PL',
  ca: 'EBAY_CA', 'com.au': 'EBAY_AU',
};
// Catégorie eBay « Cartes à collectionner à l'unité » (jeux de cartes à collectionner) ; le sport a la sienne.
const CAT_JEUX = '183454', CAT_SPORT = '261328';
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

const mediane = t => { if (!t.length) return null; const s = [...t].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const arrondi = v => v == null ? null : Math.round(v * 100) / 100;

async function annonces(request, env, url, ctx, tropDEnvois) {
  if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ erreur: 'pas encore branché' }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const marche = MARCHES[url.searchParams.get('m')] || 'EBAY_FR';
  const cat = url.searchParams.get('sport') === '1' ? CAT_SPORT : CAT_JEUX;
  if (q.length < 3) return json({ erreur: 'recherche trop courte' }, 400);

  // Même recherche dans les 6 dernières heures : réponse du cache, sans appeler eBay.
  const cle = new Request(`https://cache.callitcards.com/ebay?q=${encodeURIComponent(q.toLowerCase())}&m=${marche}&c=${cat}`);
  const cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja;
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);

  let d;
  try {
    const p = new URLSearchParams({ q, category_ids: cat, limit: '100', filter: 'buyingOptions:{FIXED_PRICE}' });
    const r = await fetch('https://api.ebay.com/buy/browse/v1/item_summary/search?' + p, {
      headers: { authorization: 'Bearer ' + await jetonApp(env), 'X-EBAY-C-MARKETPLACE-ID': marche },
    });
    if (!r.ok) return json({ erreur: 'eBay ' + r.status }, 502);
    d = await r.json();
  } catch (e) {
    return json({ erreur: 'eBay injoignable' }, 502);
  }

  // Prix demandés (hors livraison), dans la devise du site eBay. Une devise étrangère (vendeur d'un autre pays) est écartée.
  const items = (d.itemSummaries || []).filter(i => i.price && i.price.value);
  const devise = items.length ? items[0].price.currency : null;
  const prix = gr => items.filter(i => i.price.currency === devise && (gr == null || (i.conditionId === GRADEE) === gr)).map(i => +i.price.value);
  const resume = t => ({ n: t.length, min: arrondi(t.length ? Math.min(...t) : null), med: arrondi(mediane(t)) });
  const moinsCher = items.filter(i => i.price.currency === devise && i.conditionId !== GRADEE).sort((a, b) => a.price.value - b.price.value)[0];
  // Quelques annonces non gradées avec photo, les moins chères, pour « Mesurer » sur la fiche
  const liste = items.filter(i => i.price.currency === devise && i.conditionId !== GRADEE && i.image && i.image.imageUrl && i.legacyItemId)
    .sort((a, b) => a.price.value - b.price.value).slice(0, 3)
    .map(i => ({ id: i.legacyItemId, titre: i.title.slice(0, 90), prix: +i.price.value, image: i.image.imageUrl, url: i.itemWebUrl }));
  const rep = json({
    marche, devise, liste,
    total: d.total || 0, // toutes les annonces trouvées par eBay (pas seulement les 100 lues)
    brutes: resume(prix(false)), gradees: resume(prix(true)),
    lu: new Date().toISOString(),
    // Une annonce, pour ouvrir l'offre la moins chère (non gradée) ; le lien partenaire est ajouté par l'appli.
    exemple: moinsCher ? { titre: moinsCher.title.slice(0, 120), prix: +moinsCher.price.value, url: moinsCher.itemWebUrl } : null,
  }, 200, 'public, max-age=21600');
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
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
  // Gardée 1 h au plus (eBay : une annonce affichée ne doit pas avoir plus de 6 h de retard)
  const rep = json({
    id, marche, domaine: DOMAINES[marche] || 'fr',
    titre: String(it.title || '').slice(0, 120),
    prix: p && p.value ? +p.value : null, devise: p && p.currency || null, enchere,
    fin: it.itemEndDate || null,
    photos, url: it.itemWebUrl || null, lu: new Date().toISOString(),
  }, 200, 'public, max-age=3600');
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

// La photo du vendeur, relayée sans être gardée (l'appli en a besoin pour la mesurer : le site d'eBay ne la prête pas aux pages)
async function photo(request, env, url, ctx, tropDEnvois) {
  let u;
  try { u = new URL(url.searchParams.get('u') || ''); } catch (e) { return json({ erreur: 'adresse' }, 400); }
  if (u.protocol !== 'https:' || !/(^|\.)ebayimg\.com$/.test(u.hostname)) return json({ erreur: 'photo eBay seulement' }, 400);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  let r;
  try { r = await fetch(u.toString(), { cf: { cacheEverything: false } }); } catch (e) { return json({ erreur: 'photo injoignable' }, 502); }
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\//.test(type)) return json({ erreur: 'photo ' + r.status }, 502);
  if (+(r.headers.get('content-length') || 0) > 8e6) return json({ erreur: 'photo trop lourde' }, 413);
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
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

export function routeEbay(request, env, url, ctx, tropDEnvois) {
  if (url.pathname === '/api/ebay/annonces' && request.method === 'GET') return annonces(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/vitrine' && request.method === 'GET') return vitrine(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/annonce' && request.method === 'GET') return uneAnnonce(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/photo' && request.method === 'GET') return photo(request, env, url, ctx, tropDEnvois);
  if (url.pathname === '/api/ebay/suppression') return suppression(request, env, url);
  return null;
}
