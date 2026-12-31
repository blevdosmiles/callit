// Panne des analyses (28/12/2026) : du 26 au 28/12, la clé d'Anthropic avait expiré et plus personne ne pouvait analyser une
// carte, sans que rien ne le signale. Le cron du Worker (worker.js, toutes les 5 minutes) demande au relais (Supabase,
// ia-relais, demande { sonde: true } réservée à la clé de service) si une lecture passe vraiment.
// Tout va bien : un essai tous les quarts d'heure (un seul jeton de réponse, moins d'un centime par jour). Un essai raté : on
// recommence à chaque passage ; au 3e de suite, notification sur le téléphone de l'équipe, puis un rappel par jour tant que ça
// dure, et une dernière quand c'est réparé. Une surcharge de quelques minutes ne le dérange donc pas.
// Mémoire : R2, alertes/analyses.json.

import { prevenirAdmins } from './alertes.js';

const SONDE = 'https://gumeodpxjyjtkihynnsu.supabase.co/functions/v1/ia-relais';
const ETAT = 'alertes/analyses.json';
const QUART = 14 * 60e3, JOUR = 24 * 3600e3, RATES = 3;

// Ce que dit le relais : null = rien à en conclure (sonde pas encore en service), sinon { ok, cause }
async function sonder(env) {
  let r, j = null;
  try {
    r = await fetch(SONDE, { method: 'POST', headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' }, body: '{"sonde":true}', signal: AbortSignal.timeout(20000) });
    j = await r.json().catch(() => null);
  } catch (e) { return { ok: false, cause: 'muet' }; }
  if (r.ok && j && j.sonde === true) return { ok: true };
  if (r.status === 503 && j && j.erreur === 'pas_de_cle') return { ok: false, cause: 'cle' };
  if (r.status === 502 && j && j.erreur === 'anthropic') return { ok: false, cause: [401, 403].includes(j.statut) ? 'cle' : [400, 402].includes(j.statut) ? 'credit' : 'muet' };
  return r.status >= 500 ? { ok: false, cause: 'muet' } : null; // 400, 401 : ancien relais, il ne connaît pas la sonde
}

const CAUSE = {
  cle: 'La clé Anthropic est refusée : elle a sûrement expiré. Il faut en mettre une nouvelle dans Supabase.',
  credit: 'Anthropic refuse les lectures : il n’y a sûrement plus de crédit sur le compte, ou la limite de dépense est atteinte.',
  muet: 'Le service de lecture ne répond plus depuis plus de 10 minutes.',
};

/* /api/analyses/etat → { panne: true } quand la sonde a raté 3 fois de suite, le seuil de l'alerte (29/12/2026). L'appli le demande
   avant de faire payer une Analyse complète (credits.js) : du 26 au 28/12, chaque essai prenait ses crédits au membre pour une
   lecture qui ne pouvait pas partir. Rien d'autre n'est dit (ni la cause ni l'heure). Sans mémoire ou sans réponse : pas de panne. */
export async function routeAnalysesEtat(request, env, url) {
  if (url.pathname !== '/api/analyses/etat') return null;
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' };
  if (request.method !== 'GET') return new Response('{"erreur":"methode"}', { status: 405, headers: h });
  let panne = false;
  try { const o = env.R2 && await env.R2.get(ETAT), e = o && await o.json(); panne = !!(e && e.rates >= RATES); } catch (e) { panne = false; }
  return new Response(JSON.stringify({ panne }), { headers: h });
}

export async function verifierAnalyses(env, maintenant = Date.now()) {
  if (!env.SUPABASE_SERVICE_KEY || !env.R2) return;
  const o = await env.R2.get(ETAT), e = (o && await o.json().catch(() => null)) || {};
  if (!e.rates && e.vu && maintenant - e.vu < QUART) return;
  const s = await sonder(env); if (!s) return;
  let envoi = null;
  const n = { vu: maintenant, rates: s.ok ? 0 : (e.rates || 0) + 1, alerte: e.alerte || 0 };
  if (s.ok) { if (n.alerte) envoi = ['Les analyses remarchent', 'Tout est rentré dans l’ordre.']; n.alerte = 0; }
  else if (n.rates >= RATES && maintenant - n.alerte >= JOUR) { envoi = ['Les analyses sont en panne', CAUSE[s.cause]]; n.alerte = maintenant; }
  // On note d'abord, on envoie ensuite (comme alertes.js) : jamais deux fois la même alerte
  await env.R2.put(ETAT, JSON.stringify(n), { httpMetadata: { contentType: 'application/json' } });
  if (envoi) await prevenirAdmins(env, envoi[0], envoi[1], '#/stats');
}
