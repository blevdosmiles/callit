// Alertes pour l'équipe, sur son téléphone (29/11/2026) : chaque nouvelle demande « Devenir testeur » (#/testeur)
// et, en option, chaque nouveau compte. Pas d'e-mail pour ces alertes courantes (règle du projet), sauf pour les messages
// « Nous écrire » : un mail part aussi (30/12/2026).
// Qui est prévenu : les comptes de public.stats_admins (ceux qui ouvrent #/stats), sur les téléphones où
// l'appli a les notifications (table appareils), par la fonction Supabase « notifier » (sans type : jamais filtrée).
// Quand : tout de suite (l'appli appelle POST /api/alerte juste après l'inscription) et, en secours,
// toutes les 5 minutes par le cron du Worker (wrangler.jsonc).
// L'appel /api/alerte est sans danger : il ne fait que regarder s'il y a de vraies nouvelles lignes ; rien n'est
// lu ni renvoyé au visiteur. La notification ne contient jamais l'adresse e-mail du testeur.
// Mémoire (R2, alertes/etat.json) : le dernier numéro de demande et la date du dernier compte déjà signalés.
// Au tout premier passage, on note où on en est sans rien envoyer (pas de rafale pour les anciennes demandes).

import { inviterTesteurs, envoyer, MAILS_PAR_JOUR } from './invitations.js';
import { jour, ajouter } from './limites.js';
import { attente } from './equipe.js';
import { pseudos } from './points.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const ETAT = 'alertes/etat.json';
// Nouveaux comptes : au choix (false = seulement les testeurs)
const ALERTE_COMPTES = false;

const PLATEFORME = { android: 'Android', ios: 'iPhone' };
const LANGUE = { fr: 'français', en: 'anglais', it: 'italien', es: 'espagnol', de: 'allemand' };
// Pays (29/11) : nom en français ; XX = « autre pays » ; sans pays (anciennes demandes) on garde la langue
function pays(c) {
  if (!c) return '';
  if (c === 'XX') return 'autre pays';
  try { return new Intl.DisplayNames(['fr'], { type: 'region' }).of(c) || c; } catch (e) { return c; }
}

const entetes = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY });
async function lire(env, chemin, extra = {}) {
  const r = await fetch(SUPA + chemin, { headers: { ...entetes(env), ...extra } });
  if (!r.ok) throw new Error('Supabase ' + r.status);
  return r;
}

// Textes de la notification (exportés pour les essais)
export function texteTesteurs(nouvelles, total) {
  const n = nouvelles.length;
  const titre = n === 1 ? 'Nouvelle demande testeur' : n + ' nouvelles demandes testeur';
  const detail = n === 1
    ? [PLATEFORME[nouvelles[0].plateforme] || nouvelles[0].plateforme, pays(nouvelles[0].pays) || LANGUE[nouvelles[0].langue] || nouvelles[0].langue].filter(Boolean).join(', ')
    : Object.entries(nouvelles.reduce((o, x) => (o[x.plateforme] = (o[x.plateforme] || 0) + 1, o), {})).map(([p, k]) => k + ' ' + (PLATEFORME[p] || p)).join(', ');
  const fin = total ? total + (total > 1 ? ' demandes en tout' : ' demande en tout') : '';
  return { titre, texte: [detail, fin].filter(Boolean).join(' · ') };
}
export function texteComptes(n) {
  return { titre: n === 1 ? 'Nouveau compte CallIt!' : n + ' nouveaux comptes CallIt!', texte: 'Ouvre tes stats pour voir l’activité.' };
}

// Limites du jour de la base (outils/supabase/garde-fous.sql) : l'équipe est prévenue, une fois par jour et par limite, quand
// l'une d'elles est remplie à 80 %. Une vraie affluence ne se retrouve pas refusée sans qu'il le sache.
const SEUIL_LIMITE = 0.8;
const NOM_LIMITE = { testeurs: 'Inscriptions des testeurs', retours: 'Retours envoyés', aide_messages: 'Messages « Nous écrire »', exemples_defauts: 'Exemples de défauts', boutiques_avis: 'Avis des boutiques',
  boutiques_commentaires: 'Commentaires des boutiques', boutiques_signalements: 'Signalements des boutiques', photos: 'Photos du Social', analyses: 'Crédits d’analyse' };
const MO = 1048576;
// e = réponse de la fonction gf_etat. Renvoie les limites proches : [{ nom, texte }] (exporté pour les essais)
export function limitesProches(e) {
  const l = [], nb = x => (typeof x === 'number' && isFinite(x) ? x : 0);
  for (const t of (e && Array.isArray(e.tables) ? e.tables : [])) {
    if (!t || typeof t.nom !== 'string') continue;
    const nom = NOM_LIMITE[t.nom] || t.nom.slice(0, 40);
    if (nb(t.en_tout) > 0 && nb(t.n) >= SEUIL_LIMITE * t.en_tout) l.push({ nom: t.nom, texte: nom + ' : ' + nb(t.n) + ' sur ' + t.en_tout + ' aujourd’hui.' });
    else if (nb(t.mo) > 0 && nb(t.octets) >= SEUIL_LIMITE * t.mo * MO) l.push({ nom: t.nom, texte: nom + ' : ' + Math.round(nb(t.octets) / MO) + ' Mo sur ' + t.mo + ' aujourd’hui.' });
  }
  const ph = e && e.photos;
  if (ph && nb(ph.mo) > 0 && nb(ph.octets) >= SEUIL_LIMITE * ph.mo * MO) l.push({ nom: 'photos', texte: NOM_LIMITE.photos + ' : ' + Math.round(nb(ph.octets) / MO) + ' Mo sur ' + ph.mo + ' en tout.' });
  return l;
}
export function texteLimites(proches) {
  return { titre: proches.length === 1 ? 'Une limite est bientôt atteinte' : proches.length + ' limites sont bientôt atteintes',
    texte: proches.map(x => x.texte).join(' ') + ' Au-delà, les envois sont refusés.' };
}

const notifier = (env, comptes, titre, texte, lien, type) => fetch(SUPA + '/functions/v1/notifier', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' },
  body: JSON.stringify({ comptes, titre, texte, lien, type }) });
export async function prevenirAdmins(env, titre, texte, lien) {
  const admins = await (await lire(env, '/rest/v1/stats_admins?select=user_id')).json();
  const comptes = (admins || []).map(a => a.user_id).filter(Boolean);
  if (comptes.length) await notifier(env, comptes, titre, texte, lien);
}

// « Nous écrire » : le début du message, sans adresse e-mail (elle resterait sur l'écran verrouillé)
const REPONSE = { fr: 'CallIt! t’a répondu', en: 'CallIt! replied to you', it: 'CallIt! ti ha risposto', es: 'CallIt! te ha respondido', de: 'CallIt! hat dir geantwortet' };
const court = t => { const s = String(t || '').replace(/[^\s@]+@[^\s@]+/g, '…').replace(/\s+/g, ' ').trim(); return s.length > 120 ? s.slice(0, 119) + '…' : s; };
// noms : les pseudos publics. Une seule personne : son nom et sa conversation ; plusieurs : la boîte
export function texteMessages(l, noms = new Map()) {
  const d = l[l.length - 1], seul = l.every(x => x.fil === d.fil), nom = seul && d.aide_fils && noms.get(d.aide_fils.user_id);
  return { titre: nom ? nom + ' t’a écrit' : l.length === 1 ? 'Nouveau message' : l.length + ' nouveaux messages', texte: court(d.texte) || 'Capture d’écran', lien: '#/messages' + (seul && d.fil ? '/' + d.fil : '') };
}

// Messages entre membres (01/01/2027) : « Untel t’a écrit », sans le texte, dans la langue du téléphone. Une seule notification par
// personne tant que ses messages ne sont pas lus. l : les derniers messages, du plus récent au plus ancien ; vu : le dernier déjà signalé.
const ECRIT = { fr: '{0} t’a écrit', en: '{0} wrote to you', it: '{0} ti ha scritto', es: '{0} te ha escrito', de: '{0} hat dir geschrieben' };
export function aPrevenir(l, vu) {
  const attend = new Set(l.filter(x => x.id <= vu && !x.lu).map(x => x.de + x.a)), m = new Map();
  l.filter(x => x.id > vu && !x.lu && !attend.has(x.de + x.a)).forEach(x => m.set(x.de + x.a, { de: x.de, a: x.a }));
  return [...m.values()];
}
async function messagesMembres(env, etat) {
  const l = await (await lire(env, '/rest/v1/sl_messages?select=id,de,a,lu&order=id.desc&limit=200')).json(), max = l.length ? l[0].id : 0;
  if (typeof etat.mp !== 'number') { etat.mp = max; return []; }
  const p = aPrevenir(l, etat.mp); etat.mp = Math.max(etat.mp, max); if (!p.length) return [];
  const qui = [...new Set(p.map(x => x.a))].slice(0, 100);
  const [noms, tel] = await Promise.all([pseudos(p.map(x => x.de)), lire(env, `/rest/v1/appareils?select=user_id,langue&user_id=in.(${qui.join(',')})`).then(r => r.json()).catch(() => [])]);
  const lg = new Map(tel.map(x => [x.user_id, x.langue]));
  return p.filter(x => lg.has(x.a) && noms.has(x.de)).map(x => [(ECRIT[lg.get(x.a)] || ECRIT.en).replace('{0}', noms.get(x.de)), '', '#/salles/m/' + x.de, [x.a], 'messages']);
}

// Mail à l'équipe pour un message reçu, avec le même début de texte que la notification. Compteur à part de celui des testeurs :
// une rafale de messages ne prive personne de son invitation. Au-delà, les messages restent dans #/messages.
export const MAILS_MESSAGES_PAR_JOUR = 30;
async function mailMessages(env, t) {
  const cle = env.BREVO_API_KEY || env.brevo_api_key;
  if (!cle) return;
  const n = await ajouter(env, 'mails', 'messages').catch(() => 0); // compteur en panne : le mail part quand même
  if (n == null || n > MAILS_MESSAGES_PAR_JOUR) return;
  const fin = n === MAILS_MESSAGES_PAR_JOUR ? '\n\nC’est le dernier mail de la journée : les messages suivants sont dans l’appli.' : '';
  await envoyer(cle, { email: 'request@callitcards.com' }, { sujet: t.titre + ' sur CallIt!', texte: t.texte + '\n\nLire et répondre : https://callitcards.com/' + t.lien + fin }, 'message');
}

// Supabase refuse la clé du serveur (401 ; ses anciennes clés « service_role » s'arrêtent début 2027) : la base n'est plus lue, le
// Social n'est plus contrôlé, et aucune notification ne part puisqu'elles passent par cette clé. Reste le mail : au 3e passage
// refusé de suite, puis un par jour tant que ça dure (31/12/2026).
const REFUS = 3;
const MAIL_CLE = { sujet: 'CallIt! : Supabase refuse la clé du site', texte: `Le site ne lit plus sa base : les publications du Social attendent leur contrôle, et plus aucune notification ne part.

1. Copier la clé secrète « default » (Supabase, API Keys, Secret keys) : https://supabase.com/dashboard/project/gumeodpxjyjtkihynnsu/settings/api-keys

2. La coller dans SUPABASE_SERVICE_KEY (Cloudflare, Worker callit, Settings, Variables and Secrets) : https://dash.cloudflare.com/49e9d03173cee583d4128f2f3021fcd9/workers/services/view/callit/production/settings` };

export async function verifierAlertes(env) {
  if (!env.SUPABASE_SERVICE_KEY || !env.R2) return;
  const o = await env.R2.get(ETAT).catch(() => null);
  const etat = (o && await o.json().catch(() => null)) || {};
  const avant = JSON.stringify(etat);
  const envois = [];
  let mail = null, mailCle = false;

  // Demandes testeur
  try {
    const r = await lire(env, '/rest/v1/testeurs?select=id,plateforme,langue,pays&order=id.desc&limit=50', { prefer: 'count=exact' });
    const lignes = await r.json();
    delete etat.refus;
    const total = Number((r.headers.get('content-range') || '').split('/')[1]) || lignes.length;
    const max = lignes.length ? lignes[0].id : 0;
    if (typeof etat.testeur !== 'number') etat.testeur = max; // premier passage : rien d'envoyé
    else {
      const nouvelles = lignes.filter(x => x.id > etat.testeur).reverse();
      if (nouvelles.length) { etat.testeur = max; const t = texteTesteurs(nouvelles, total); envois.push([t.titre, t.texte, '#/stats']); }
    }
  } catch (e) { // on réessaie au prochain passage
    if (e.message === 'Supabase 401') {
      etat.refus = Math.min(REFUS, (etat.refus || 0) + 1);
      if (etat.refus === REFUS && etat.mailCle !== jour()) { etat.mailCle = jour(); mailCle = true; }
    }
  }

  // Nouveaux comptes (option)
  if (ALERTE_COMPTES) {
    try {
      const { users } = await (await lire(env, '/auth/v1/admin/users?page=1&per_page=1000')).json();
      const dates = (users || []).map(u => Date.parse(u.created_at)).filter(Boolean);
      const max = dates.length ? Math.max(...dates) : 0;
      if (typeof etat.compte !== 'number') etat.compte = max;
      else {
        const n = dates.filter(d => d > etat.compte).length;
        if (n) { etat.compte = max; const t = texteComptes(n); envois.push([t.titre, t.texte, '#/stats']); }
      }
    } catch (e) { /* idem */ }
  }

  // « Nous écrire » (30/12/2026) : un message reçu prévient l'équipe, notre réponse prévient la personne si elle a un compte
  try {
    const l = await (await lire(env, '/rest/v1/aide_messages?select=id,fil,de_nous,texte,aide_fils(user_id,langue)&order=id.desc&limit=50')).json();
    const max = l.length ? l[0].id : 0;
    if (typeof etat.aide !== 'number') etat.aide = max;
    else if (max > etat.aide) {
      const neufs = l.filter(x => x.id > etat.aide).reverse(), recus = neufs.filter(x => !x.de_nous); etat.aide = max;
      if (recus.length) { const t = mail = texteMessages(recus, await pseudos(recus.map(x => x.aide_fils && x.aide_fils.user_id).filter(Boolean))); envois.push([t.titre, t.texte, t.lien]); }
      for (const f of new Map(neufs.filter(x => x.de_nous && x.aide_fils && x.aide_fils.user_id).map(x => [x.aide_fils.user_id, x])).values()) {
        envois.push([REPONSE[f.aide_fils.langue] || REPONSE.en, court(f.texte), '#/signaler', [f.aide_fils.user_id]]);
      }
    }
  } catch (e) { /* tables pas encore créées, ou réseau : on réessaie au prochain passage */ }

  try { envois.push(...await messagesMembres(env, etat)); } catch (e) { /* droit pas encore donné (nous-ecrire.sql), ou réseau */ }

  // Signalements et validations qui attendent l'équipe (31/12/2026, cloudflare/equipe.js)
  try { const t = await attente(env, etat); if (t) envois.push([t.titre, t.texte, '#/salles/moderation']); } catch (e) { /* idem */ }

  // Limites du jour de la base. Fonction absente (fichier SQL pas encore lancé) ou illisible : rien, on réessaie au prochain passage
  try {
    const r = await fetch(SUPA + '/rest/v1/rpc/gf_etat', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' }, body: '{}' });
    if (r.ok) {
      const dits = etat.limites && etat.limites.jour === jour() && Array.isArray(etat.limites.noms) ? etat.limites.noms : [];
      const proches = limitesProches(await r.json()).filter(x => !dits.includes(x.nom));
      if (proches.length) { etat.limites = { jour: jour(), noms: [...dits, ...proches.map(x => x.nom)] }; const t = texteLimites(proches); envois.push([t.titre, t.texte, '#/stats']); }
    }
  } catch (e) { /* idem */ }

  // On note d'abord, on envoie ensuite : deux passages en même temps n'envoient pas deux fois la même alerte
  if (JSON.stringify(etat) !== avant) await env.R2.put(ETAT, JSON.stringify(etat), { httpMetadata: { contentType: 'application/json' } });
  for (const [titre, texte, lien, comptes, type] of envois) {
    try { await (comptes ? notifier(env, comptes, titre, texte, lien, type) : prevenirAdmins(env, titre, texte, lien)); } catch (e) { console.log('alerte: pas de notification cette fois', String(e)); }
  }
  const brevo = env.BREVO_API_KEY || env.brevo_api_key;
  if (mailCle && brevo) await envoyer(brevo, { email: 'request@callitcards.com' }, MAIL_CLE, 'cle').catch(() => {});
  if (mail) await mailMessages(env, mail).catch(e => console.log('message: pas de mail cette fois', String(e)));
  // Mail d'invitation aux testeurs, dans leur langue (cloudflare/invitations.js)
  try {
    const r = await inviterTesteurs(env);
    // Plafond de mails du jour atteint : l'équipe est prévenue une fois dans la journée, les demandes attendent le lendemain
    if (r && r.attente && etat.pause !== jour()) {
      etat.pause = jour();
      await env.R2.put(ETAT, JSON.stringify(etat), { httpMetadata: { contentType: 'application/json' } });
      await prevenirAdmins(env, 'Mails des testeurs en pause', MAILS_PAR_JOUR + ' mails automatiques sont partis aujourd’hui. Les demandes suivantes recevront le leur demain.', '#/stats');
    }
  } catch (e) { console.log('invitation: erreur', String(e)); }
}

// POST /api/alerte : appelé par l'appli après une inscription testeur. Répond tout de suite, vérifie en arrière-plan.
export function routeAlerte(request, env, url, ctx, tropDEnvois) {
  if (url.pathname !== '/api/alerte') return null;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'access-control-max-age': '86400' } });
  if (request.method !== 'POST') return new Response('POST seulement', { status: 405, headers: cors });
  ctx.waitUntil(tropDEnvois(env, request).then(trop => trop ? null : verifierAlertes(env)));
  return new Response(null, { status: 204, headers: cors });
}
