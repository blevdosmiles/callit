// Cartes de sport : la base CardSight AI (compte gratuit « CallIt », ouvert le 12/12/2026 par Jérémie avec request@).
//
// 1) /api/sport/cherche?q=…&sp=foot : cartes qui correspondent (joueur, année, série, numéro, parallèle, tirage).
// 2) /api/sport/image/<id de la carte> : sa petite image (vraie photo de la carte), quand CardSight en a une ; 404 sinon.
//
// Conditions de CardSight (lues le 12/12/2026, cardsight.ai/terms, section 3) : on les interroge en direct pour nos
// utilisateurs ; copie gardée seulement « à court terme » pour aller plus vite (ici : le cache Cloudflare, 1 jour) ;
// interdit de s'en faire une base. L'appli ne garde donc que l'identifiant de la carte, jamais l'image.
// Images : appels gratuits chez eux. Recherches : 750 appels par mois avec l'offre gratuite, d'où le plafond du jour.
//
// Secret du Worker (jamais dans le dépôt) : CARDSIGHT_KEY. Réglage facultatif : CARDSIGHT_PAR_JOUR (recherches par jour).

import { marqueDuJour, lire, ajouter } from './limites.js';
import { TYPES_IMAGES, typeDe } from './images.js';

const API = 'https://api.cardsight.ai/v1';
const UN_JOUR = 86400;
// 750 recherches par mois gratuites : 24 par jour pour tout CallIt!, 8 par connexion. Une recherche déjà en cache ne compte pas.
const PAR_JOUR = 24, PAR_PERSONNE = 8;
// Nos sports → « segments » de CardSight (le « football » de CardSight est le football américain)
const SEGMENTS = { foot: 'Soccer', basket: 'Basketball', nfl: 'Football', hockey: 'Hockey', baseball: 'Baseball' };
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (d, statut = 200, cache = 'no-store') => new Response(JSON.stringify(d), {
  status: statut,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
});

// Une carte telle que l'appli la lit (noms courts, rien d'autre que ce qui remplit la fiche)
export function carte(x) {
  const t = v => (v == null ? '' : String(v)).trim().slice(0, 80);
  return {
    id: t(x.id), nom: t(x.name), annee: t(x.year), marque: t(x.manufacturerName), serie: t(x.releaseName),
    sous: t(x.setName), num: t(x.cardNumber), par: t(x.parallelName), tirage: x.numberedTo > 0 ? Math.round(x.numberedTo) : null,
  };
}

async function cherche(request, env, url, ctx, tropDEnvois) {
  if (!env.CARDSIGHT_KEY) return json({ erreur: 'pas encore branché' }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (q.length < 3) return json({ erreur: 'recherche trop courte' }, 400);
  const seg = SEGMENTS[url.searchParams.get('sp')] || '';
  const cle = new Request(`https://cache.callitcards.com/sport1?q=${encodeURIComponent(q.toLowerCase())}&s=${seg}`);
  const cache = caches.default;
  const gardee = await cache.match(cle);
  if (gardee) return new Response(gardee.body, gardee);
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  // Part du jour : pour tout le monde, puis pour cette connexion
  const max = parseInt(env.CARDSIGHT_PAR_JOUR, 10) || PAR_JOUR;
  let qui = null;
  try {
    qui = await marqueDuJour(request, 'sport');
    const [moi, tous] = await Promise.all([lire(env, 'sport', qui), lire(env, 'sport', 'total')]);
    if (tous >= max || moi >= PAR_PERSONNE) return json({ erreur: 'plus aujourd’hui' }, 429);
  } catch (e) { /* compteur illisible : on laisse passer */ }
  const p = new URLSearchParams({ q, type: 'card', take: '20' });
  if (seg) p.set('segment', seg);
  let r;
  try { r = await fetch(`${API}/catalog/search?${p}`, { headers: { 'X-API-Key': env.CARDSIGHT_KEY } }); } catch (e) { r = null; }
  if (qui) ctx.waitUntil(Promise.all([ajouter(env, 'sport', qui), ajouter(env, 'sport', 'total')]).catch(() => {}));
  if (!r || !r.ok) return json({ erreur: 'injoignable' }, 502);
  let d; try { d = await r.json(); } catch (e) { return json({ erreur: 'illisible' }, 502); }
  const cartes = (d.results || []).filter(x => x && x.type === 'card' && ID.test(x.id || '')).map(carte);
  const rep = json({ cartes, total: d.total_count || cartes.length }, 200, `public, max-age=${UN_JOUR}`);
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

async function image(request, env, url, ctx) {
  if (!env.CARDSIGHT_KEY) return new Response('Pas encore branché', { status: 503 });
  const id = url.pathname.slice('/api/sport/image/'.length);
  if (!ID.test(id)) return new Response('Identifiant invalide', { status: 400 });
  const cle = new Request('https://cache.callitcards.com/sport-image1/' + id.toLowerCase());
  const cache = caches.default;
  const gardee = await cache.match(cle);
  if (gardee) return new Response(gardee.body, gardee);
  let r;
  try { r = await fetch(`${API}/images/cards/${id}?format=raw`, { headers: { 'X-API-Key': env.CARDSIGHT_KEY } }); } catch (e) { r = null; }
  // Pas d'image chez CardSight : on s'en souvient un jour aussi, pour ne pas redemander à chaque affichage
  if (r && r.status === 404) {
    const non = new Response('Pas d’image', { status: 404, headers: { 'cache-control': `public, max-age=${UN_JOUR}`, 'access-control-allow-origin': '*' } });
    ctx.waitUntil(cache.put(cle, non.clone()));
    return non;
  }
  if (!r || !r.ok || !TYPES_IMAGES.has(typeDe(r))) return new Response('Image introuvable', { status: 502 });
  const rep = new Response(r.body, { headers: { 'content-type': typeDe(r), 'cache-control': `public, max-age=${UN_JOUR}`, 'access-control-allow-origin': '*' } });
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

export function routeSport(request, env, url, ctx, tropDEnvois) {
  if (request.method !== 'GET') return null;
  if (url.pathname === '/api/sport/cherche') return cherche(request, env, url, ctx, tropDEnvois);
  if (url.pathname.startsWith('/api/sport/image/')) return image(request, env, url, ctx);
  return null;
}
