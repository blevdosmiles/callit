// Worker de callitcards.com.
// Pages des langues (/fr/, /en/, /de/, /es/, /it/) et images (/img/) : lues dans R2.
// Liens courts des analyses partagées (callitcards.com/zu42g, 7 jours) : cloudflare/analyse.js.
// Tout le reste : fichiers du site (env.ASSETS), comme sur GitHub Pages.

import { analyse, nettoyer, tropDEnvois } from './analyse.js';
import { routeAlerte, verifierAlertes } from './alertes.js';
import { verifierAnalyses, routeAnalysesEtat } from './panne-analyses.js';
import { modererTout, routeModeration } from './moderation.js';
import { routeEquipe } from './equipe.js';
import { envoyerRappels, annoncerSorties } from './rappels.js';
import { verifierLives } from './lives.js';
import { routeEbay } from './ebay.js';
import { routeSport } from './sport.js';
import { routeListe, pageListe, LISTE } from './listes.js';
import { routeWise } from './wise.js';
import { routeImport } from './import.js';
import { envoyerReponses } from './reponses.js';
import { menage } from './limites.js';
import { menageDeNuit } from './menage.js';
import { routeJour } from './compte-jour.js';
import { lireImage, TYPES_IMAGES, typeDe } from './images.js';
import { TESTEUR, pageTesteur } from './apercu-testeur.js';
// Anciennes adresses de pages renommées (nom d'illustrateur corrigé) → nouvelle adresse. Fait par outils/pages_seo.py.
import ANCIENNES from './anciennes-adresses.json';

const TYPES = {
  html: 'text/html; charset=utf-8', xml: 'application/xml; charset=utf-8',
  json: 'application/json; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', webp: 'image/webp', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8',
};
const R2_DOSSIERS = /^\/(img|fr|en|de|es|it)(\/|$)/;

// Fichiers de l'appli : mêmes adresses que GitHub Pages (« /x.html » reste « /x.html »,
// « /dossier/ » sert index.html, « /x » essaie x.html puis x/).
async function servirFichier(request, env, url) {
  const r = await env.ASSETS.fetch(request);
  if (r.status !== 404) return r;
  const p = url.pathname;
  const essai = (chemin) => env.ASSETS.fetch(new Request(new URL(chemin + url.search, url), request));
  if (p.endsWith('/')) {
    const i = await essai(p + 'index.html');
    if (i.status !== 404) return i;
  } else if (!/\.[a-z0-9]+$/i.test(p)) {
    const h = await essai(p + '.html');
    if (h.status !== 404) return h;
    const d = await essai(p + '/index.html');
    if (d.status !== 404) return Response.redirect(url.origin + p + '/' + url.search, 301);
  }
  return r;
}

// Aperçu du lien de l'accueil (Facebook, WhatsApp…) dans la langue du lecteur : callitcards.com/?l=en (le # qui suit
// éventuellement, comme #/analyse, n'est pas lu par Facebook). Le robot de Facebook ne dit pas la langue de celui qui lit :
// depuis le 14/12/2026, sans ?l, l'aperçu est en ANGLAIS (groupes anglais et italiens) ; ?l=fr garde l'aperçu français.
// Sans ?l, seules les balises og/twitter changent : le titre et la description lus par Google restent ceux d'index.html.
// L'appli, elle, s'ouvre toujours dans la langue du navigateur du lecteur (i18n.js), quel que soit ?l.
const APERCU = {
  en: { titre: 'CallIt! (Call It Cards) · daily prices and card collection', desc: 'Search in every language, daily prices in your currency, collection and wishlist. Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam and Digimon. Free, nothing to install.', locale: 'en_GB' },
  it: { titre: 'CallIt! (Call It Cards) · quotazione del giorno e collezione di carte', desc: 'Ricerca in tutte le lingue, quotazione del giorno nella tua valuta, collezione e lista dei desideri. Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam e Digimon. Gratis, senza installazione.', locale: 'it_IT' },
  es: { titre: 'CallIt! (Call It Cards) · cotización del día y colección de cartas', desc: 'Búsqueda en todos los idiomas, cotización del día en tu moneda, colección y lista de deseos. Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam y Digimon. Gratis, sin instalación.', locale: 'es_ES' },
  de: { titre: 'CallIt! (Call It Cards) · Tagespreise und Kartensammlung', desc: 'Suche in allen Sprachen, Tagespreise in deiner Währung, Sammlung und Wunschliste. Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam und Digimon. Kostenlos, ohne Installation.', locale: 'de_DE' },
};
function apercuLangue(reponse, l, apercuSeul) {
  const t = APERCU[l], contenu = v => ({ element(e) { e.setAttribute('content', v); } });
  const h = new HTMLRewriter();
  if (l === 'fr') return h.on('meta[property="og:url"]', contenu('https://callitcards.com/?l=fr')).transform(reponse); // index.html est déjà en français
  if (!apercuSeul) h
    .on('html', { element(e) { e.setAttribute('lang', l); } })
    .on('title', { element(e) { e.setInnerContent(t.titre); } })
    .on('meta[name="description"]', contenu(t.desc));
  return h
    .on('meta[property="og:title"]', contenu(t.titre))
    .on('meta[property="og:description"]', contenu(t.desc))
    .on('meta[property="og:url"]', contenu(apercuSeul ? 'https://callitcards.com/' : 'https://callitcards.com/?l=' + l))
    .on('meta[property="og:type"]', { element(e) { e.after(`<meta property="og:locale" content="${t.locale}">`, { html: true }); } })
    .transform(reponse);
}

const HOTES_IMAGES = new Set(['img.cardcorpus.com', 'assets.tcgdex.net', 'images.pokemontcg.io', 'cards.scryfall.io', 'en.onepiece-cardgame.com', 'cdn.malie.io', 'archives.bulbagarden.net', 'asia.pokemon-card.com']); // cdn.malie.io : gravure en pleine définition (fiche-reflets.js) ; archives.bulbagarden.net : images prises à la main et promos chinoises du site officiel asiatique (IMAGES_MANUELLES de outils/verifier_images.py)
async function copieImage(url, ctx) {
  let u; try { u = new URL(url.searchParams.get('u') || ''); } catch (e) { return new Response('Adresse invalide', { status: 400 }); }
  if (u.protocol !== 'https:' || !HOTES_IMAGES.has(u.hostname)) return new Response('Hébergeur non autorisé', { status: 403 });
  const cache = caches.default, cle = new Request('https://callitcards.com/api/image?u=' + encodeURIComponent(u.href));
  let r = await cache.match(cle);
  if (r && !TYPES_IMAGES.has(typeDe(r))) r = null; // copie gardée avant le contrôle du type (06/12/2026)
  if (!r) {
    const headers = { 'user-agent': 'CallIt/1.0 (+https://callitcards.com)', accept: 'image/*' };
    // Seule une vraie image est gardée 30 jours ; un refus, une minute (panne de TCGdex du 02/01/2027 : un 404 gardé 30 jours aurait
    // laissé l'image absente longtemps après). En cas de refus, une seconde demande sans copie passe outre un 404 gardé avant ce jour.
    const o = await lireImage(u, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 2592000, '300-599': 60 } }, headers })
      || await lireImage(u, { cache: 'no-store', headers });
    if (!o) return new Response('Image introuvable', { status: 404 });
    r = new Response(o.body, { headers: { 'content-type': typeDe(o), 'cache-control': 'public, max-age=2592000', 'access-control-allow-origin': '*' } });
    ctx.waitUntil(cache.put(cle, r.clone()));
  }
  return r;
}

// Appli des stores (06/12/2026) : elle tourne sur https://localhost et lit index.html, version.json et data/ sur ce site
// pour prendre le code et les prix à jour (mobile/natif/chargeur.js, natif.js). GitHub Pages répondait à tout le monde ;
// sans cette entête, le téléphone refusait la réponse et l'appli restait sur la copie livrée avec elle (ancien menu, vieux prix).
// Le site est public : l'ouvrir à toutes les origines ne donne accès à rien de plus.
function ouvert(r) {
  if (r.status >= 300 && r.status < 400) return r;
  const o = new Response(r.body, r);
  o.headers.set('access-control-allow-origin', '*');
  return o;
}

// Protections posées sur toutes les réponses du Worker (06/12/2026). Les fichiers servis sans lui les reçoivent par _headers.
const PROTECTION = {
  'x-content-type-options': 'nosniff', // le navigateur s'en tient au type annoncé, il ne le devine pas
  'referrer-policy': 'strict-origin-when-cross-origin', // les autres sites voient « callitcards.com », jamais la page ni la recherche
  'strict-transport-security': 'max-age=15552000', // 180 jours : le navigateur revient toujours en https
};
function proteger(r) {
  const o = new Response(r.body, r); // une redirection ou une réponse sortie du cache a des en-têtes figés : on la recopie
  for (const k in PROTECTION) o.headers.set(k, PROTECTION[k]);
  return o;
}

// Pages de l'outil de centrage (mêmes adresses que CTO dans outils/pages_seo.py)
const OUTIL_CENTRAGE = {
  centering: '/en/card-centering-tool.html', centring: '/en/card-centering-tool.html', centrage: '/fr/outil-centrage-carte.html',
  centratura: '/it/centratura-carte.html', centrado: '/es/centrado-cartas.html', zentrierung: '/de/karten-zentrierung.html',
};

// Adresse inconnue (02/01/2027, avant : une ligne de texte sans lien) : on garde le 404, que Google attend, et la personne arrive sur
// la page 404 de l'appli (viewIntrouvable, app/morceaux.js). Seulement pour une page : une image ou un fichier qui manque répond comme avant.
const PAGE = /(^|\/)[^./]*$|\.html$/i;
const pageIntrouvable = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>CallIt!</title><meta http-equiv="refresh" content="0;url=/#/404"><a href="/">CallIt!</a>',
  { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });

const coeur = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Ancienne adresse www → adresse principale (comme le faisait GitHub Pages), et toujours en https.
    const www = url.hostname === 'www.callitcards.com';
    const enHttp = url.protocol === 'http:' && /(^|\.)callitcards\.com$/.test(url.hostname) && request.headers.get('x-forwarded-proto') !== 'https';
    if (www || enHttp) {
      if (www) url.hostname = 'callitcards.com';
      if (enHttp) url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    // Pays du visiteur d'après son adresse IP (donné par Cloudflare, rien n'est gardé) : c'est ce qu'utilise Amazon pour
    // rediriger, donc les liens Amazon des guides le suivent (amazon-pays.js). Le fuseau horaire d'un ordinateur peut être
    // « Paris » en Italie (même heure), vu le 04/12/2026.
    if (url.pathname === '/api/pays') {
      return new Response(JSON.stringify({ pays: (request.cf && request.cf.country) || null }), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'access-control-allow-origin': '*' }, // lu aussi par l'appli du téléphone (guide.js)
      });
    }

    // Adresse courte à partager : callitcards.com/testeur → écran « Devenir testeur » de l'appli.
    // Servie comme une page (et non plus un renvoi) pour avoir son propre aperçu, dans sa langue (cloudflare/apercu-testeur.js)
    if (TESTEUR.test(url.pathname)) {
      const r = await env.ASSETS.fetch(new Request(new URL('/index.html', url)));
      return ouvert(r.ok ? pageTesteur(url, r) : r);
    }

    // Adresse courte de l'outil de centrage, facile à dire et à écrire : callitcards.com/centering, /centrage
    const oc = url.pathname.toLowerCase().match(/^\/(centering|centring|centrage|centratura|centrado|zentrierung)\/?$/);
    if (oc) return Response.redirect(url.origin + OUTIL_CENTRAGE[oc[1]], 301);

    // Alerte sur le téléphone de l'équipe après une demande testeur (cloudflare/alertes.js)
    const al = routeAlerte(request, env, url, ctx, tropDEnvois);
    if (al) return al;

    // Les analyses sont-elles en panne ? L'appli le demande avant de prendre des crédits (cloudflare/panne-analyses.js)
    const pa = await routeAnalysesEtat(request, env, url);
    if (pa) return pa;

    // L'équipe vérifie que le contrôle automatique du Social répond (cloudflare/moderation.js)
    const mo = routeModeration(request, env, url, tropDEnvois);
    if (mo) return mo;

    // L'équipe : liens d'analyse signalés, et retirer un lien (cloudflare/equipe.js)
    const eq = routeEquipe(request, env, url);
    if (eq) return eq;

    // Copie d'une image de carte pour lire ses couleurs (nébuleuse de la fiche et du Top 5) : certains hébergeurs d'images
    // (CardCorpus) ne permettent pas à la page de lire les pixels ; seulement les hébergeurs d'images de cartes déjà utilisés.
    if (url.pathname === '/api/image' && request.method === 'GET') return copieImage(url, ctx);

    // Importer sa collection depuis une page publique de PriceCharting, sans leurs prix (cloudflare/import.js, 13/12/2026)
    const im = routeImport(request, env, url, ctx, tropDEnvois);
    if (im) return im;

    // Annonces eBay en cours d'une carte + avis de suppression de compte imposé par eBay (cloudflare/ebay.js)
    const eb = routeEbay(request, env, url, ctx, tropDEnvois);
    if (eb) return eb;

    // Change d'une annonce eBay dans une autre devise : Wise et taux des banques (cloudflare/wise.js)
    const wi = routeWise(request, env, url, ctx);
    if (wi) return wi;

    // Question du jour et vote de l'accueil : combien ont répondu quoi (cloudflare/compte-jour.js)
    const jo = routeJour(request, env, url, tropDEnvois);
    if (jo) return jo;

    // Cartes de sport : recherche dans la base CardSight AI et petite image de la carte (cloudflare/sport.js)
    const spo = routeSport(request, env, url, ctx, tropDEnvois);
    if (spo) return spo;

    // Liste de cadeaux partagée : données (/api/liste) et lien callitcards.com/liste-ab3cd4 (cloudflare/listes.js)
    const li = await routeListe(request, env, url);
    if (li) return li;
    if (LISTE.test(url.pathname) && request.method === 'GET') return pageListe(env, url, await env.ASSETS.fetch(new Request(new URL('/index.html', url))));

    const a = await analyse(request, env, url);
    if (a) return a;

    const l = url.searchParams.get('l');
    if ((url.pathname === '/' || url.pathname === '/index.html') && request.method === 'GET') {
      // Applis des stores (chargeur.js : « index.html?t=… ») : leur page, avec les fichiers regroupés et appli-ouvre.js en premier
      // (outils/regrouper.mjs). Le site, lui, reçoit index.html.
      if (url.pathname === '/index.html' && url.searchParams.has('t')) {
        const complete = await env.ASSETS.fetch(new Request(new URL('/index-appli.html', url), request));
        if (complete.ok) return ouvert(complete);
      }
      const r = await servirFichier(request, env, url);
      const choisie = (APERCU[l] || l === 'fr') ? l : null;
      return ouvert(r.ok ? apercuLangue(r, choisie || 'en', !choisie) : r);
    }
    if (!R2_DOSSIERS.test(url.pathname)) { const r = await servirFichier(request, env, url); return r.status === 404 && PAGE.test(url.pathname) && !url.pathname.startsWith('/api/') ? pageIntrouvable() : ouvert(r); }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Méthode non autorisée', { status: 405 });
    }

    // Petit cache Cloudflare devant R2 : moins de lectures, pages plus rapides.
    const cache = caches.default;
    const enCache = await cache.match(request);
    if (enCache) return enCache;

    let chemin;
    try { chemin = decodeURIComponent(url.pathname.slice(1)); }
    catch (e) { return new Response('Adresse invalide', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
    // /fr → /fr/ (même comportement que GitHub Pages)
    if (/^(fr|en|de|es|it)$/.test(chemin)) {
      return Response.redirect(url.origin + '/' + chemin + '/' + url.search, 301);
    }
    const essais = chemin.endsWith('/')
      ? [chemin + 'index.html']
      : [chemin, chemin + '.html'];
    let objet = null, cle = null;
    for (const c of essais) {
      objet = await env.R2.get(c);
      if (objet) { cle = c; break; }
    }
    if (!objet && !chemin.endsWith('/') && !/\.[a-z0-9]+$/i.test(chemin)) {
      const dossier = await env.R2.head(chemin + '/index.html');
      if (dossier) return Response.redirect(url.origin + '/' + chemin + '/' + url.search, 301);
    }
    // Page renommée : on renvoie vers la nouvelle adresse (Google suit le 301 et oublie l'ancienne).
    if (!objet && ANCIENNES['/' + chemin]) return Response.redirect(url.origin + ANCIENNES['/' + chemin], 301);
    if (!objet && PAGE.test(url.pathname)) return pageIntrouvable();
    if (!objet) return new Response('Page introuvable', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });

    const ext = cle.split('.').pop().toLowerCase();
    const entetes = new Headers();
    entetes.set('content-type', TYPES[ext] || 'application/octet-stream');
    entetes.set('etag', objet.httpEtag);
    // Images : elles ne changent pas. Pages : 10 minutes, comme GitHub Pages.
    entetes.set('cache-control', ext === 'html' ? 'public, max-age=600' : 'public, max-age=86400');
    entetes.set('access-control-allow-origin', '*');
    const reponse = new Response(request.method === 'HEAD' ? null : objet.body, { headers: entetes });
    if (request.method === 'GET') ctx.waitUntil(cache.put(request, reponse.clone()));
    return reponse;
  },
};

export default {
  async fetch(request, env, ctx) { return proteger(await coeur.fetch(request, env, ctx)); },

  // Crons (wrangler.jsonc, « triggers ») : chaque heure, efface les analyses partagées de plus de 7 jours ;
  // chaque heure aussi, les rappels « Me prévenir » des sorties (cloudflare/rappels.js, envoi à 18 h) ;
  // toutes les 5 minutes, regarde s'il y a de nouvelles demandes testeur à signaler (cloudflare/alertes.js).
  async scheduled(event, env, ctx) {
    if (event.cron === '23 * * * *') { ctx.waitUntil(nettoyer(env)); ctx.waitUntil(envoyerRappels(env)); ctx.waitUntil(annoncerSorties(env)); ctx.waitUntil(menage(env).catch(() => {})); ctx.waitUntil(menageDeNuit(env).catch(() => {})); } // rappels « Me prévenir » : seulement à 18 h (Paris) ; ménage de nuit : une fois par jour
    ctx.waitUntil(verifierAlertes(env));
    ctx.waitUntil(envoyerReponses(env).catch(e => console.log('reponse: erreur', String(e)))); // « CallIt! t'a répondu », par mail
    if (event.cron === '*/5 * * * *') ctx.waitUntil(verifierAnalyses(env).catch(() => {})); // analyses en panne : l'équipe est prévenue (cloudflare/panne-analyses.js)
    ctx.waitUntil(verifierLives(env).catch(() => {})); // lives des vendeurs : « Ta carte passe en live » et rappel du début (cloudflare/lives.js)
    ctx.waitUntil(modererTout(env, event.scheduledTime).catch(() => {})); // photos et textes du Social (cloudflare/moderation.js), sans les secrets : ne fait rien
  },
};
