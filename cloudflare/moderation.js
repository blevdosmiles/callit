// Contrôle automatique des photos et textes du Social par Sightengine (05/12/2026, fil « Protéger les Graders des photos
// inappropriées »). Appelé toutes les 5 minutes (worker.js, scheduled). Sans les secrets SIGHTENGINE_USER, SIGHTENGINE_SECRET et
// SUPABASE_SERVICE_KEY, ne fait rien : la validation à la main (salles-validation.sql) reste la seule règle.
// Photo : nudity-2.1 (1 opération). Texte : text/check.json, modèle « general » en mode « ml » (insultes, propos haineux, sexuel, violence…).
// Douteux = 'refuse' : la publication reste masquée et apparaît dans « À valider » avec « photo douteuse ».
//
// Quand Sightengine ne donne pas de réponse utilisable, rien n'est noté sur la ligne et la raison est écrite dans le journal
// du Worker (07/12/2026 : une demande de texte mal écrite était refusée à chaque fois, sans trace, et toute publication avec
// un texte restait sans résultat). Une ligne est réessayée à chaque passage pendant 30 minutes, puis une fois par heure.
import { compteDe, jetonDe } from './comptes.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const API = 'https://api.sightengine.com/1.0/';
const MAX = 20;                                   // lignes contrôlées par passage (au plus 500 opérations par jour sur l'offre gratuite)
const SEUIL_IMG = { explicite: 0.3, suggestif: 0.75 }, SEUIL_TXT = 0.7;
// Langues de l'appli que les modèles de texte de Sightengine savent lire (leur liste : en, fr, it, pt, es, ru, tr).
// L'allemand n'y est pas : un texte allemand est lu au mieux avec les autres. Une langue hors de leur liste fait refuser
// toute la demande.
const LANGUES = 'fr,en,it,es';
const TEXTE_MAX = 1500;                           // la plus longue publication (salles-questions.sql) ; Sightengine accepte 10 000 signes
const JEUNE = 30 * 60 * 1000, TROIS_JOURS = 3 * 24 * 3600 * 1000;

const H = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' });
const rest = (env, chemin, opt = {}) => fetch(SUPA + '/rest/v1/' + chemin, Object.assign({ headers: H(env) }, opt));
const pret = env => !!(env.SIGHTENGINE_USER && env.SIGHTENGINE_SECRET && env.SUPABASE_SERVICE_KEY);
// Lignes à contrôler. Une lecture refusée par la base est écrite dans le journal du Worker : sans cela, le contrôle s'arrête sans rien dire.
async function aControler(env, chemin) {
  const r = await rest(env, chemin).catch(() => null);
  if (!r || !r.ok) { console.log('moderation: lecture refusée', r ? r.status : 'réseau', chemin.split('?')[0]); return []; }
  const l = await r.json().catch(() => null);
  return Array.isArray(l) ? l : [];
}
// Résultat noté sur la ligne. false = écriture refusée : le passage s'arrête là, sinon les mêmes lignes seraient
// recontrôlées (et comptées par Sightengine) à chaque passage.
async function noter(env, chemin, corps) {
  const r = await rest(env, chemin, { method: 'PATCH', body: JSON.stringify(corps) }).catch(() => null);
  if (!r || !r.ok) { console.log('moderation: écriture refusée', r ? r.status : 'réseau', chemin.split('?')[0]); return false; }
  return true;
}

// Une demande à Sightengine. Les identifiants partent dans le corps de la demande, jamais dans l'adresse (une adresse se
// retrouve dans des journaux). Réponse utilisable : { j }. Sinon { echec: { http, type, code, message } }, d'après le corps
// d'erreur de Sightengine (https://sightengine.com/docs/api-error-codes-and-responses). Une demande refusée n'est pas comptée.
// Sans réponse au bout de 20 secondes, la demande est abandonnée (« reseau ») : le passage ne reste pas en attente.
const ATTENTE = 20000;
async function demander(env, chemin, champs) {
  const corps = new FormData();
  for (const [k, v] of Object.entries({ ...champs, api_user: env.SIGHTENGINE_USER, api_secret: env.SIGHTENGINE_SECRET })) corps.append(k, String(v));
  const r = await fetch(API + chemin, { method: 'POST', body: corps, signal: AbortSignal.timeout(ATTENTE) }).catch(() => null);
  if (!r) return { echec: { http: 0, type: 'reseau', code: 0, message: '' } };
  const j = await r.json().catch(() => null);
  if (r.ok && j && j.status === 'success') return { j };
  const e = (j && j.error) || {};
  return { echec: { http: r.status, type: typeof e.type === 'string' ? e.type.slice(0, 30) : 'inconnu', code: Number(e.code) || 0, message: typeof e.message === 'string' ? e.message.slice(0, 160) : '' } };
}
const SANS_RESULTAT = { echec: { http: 200, type: 'reponse', code: 0, message: '' } }; // « success » sans le résultat attendu

// Image douteuse ? { douteux: true | false }, ou { echec } si Sightengine ne donne pas de réponse utilisable
export async function imageDouteuse(env, url) {
  const r = await demander(env, 'check.json', { url, models: 'nudity-2.1' }); if (r.echec) return r;
  const n = r.j.nudity; if (!n || typeof n !== 'object') return SANS_RESULTAT;
  const ex = Math.max(n.sexual_activity || 0, n.sexual_display || 0, n.erotica || 0);
  return { douteux: ex >= SEUIL_IMG.explicite || (n.very_suggestive || 0) >= SEUIL_IMG.suggestif };
}
// Texte douteux ? (même convention). Un texte vide n'est pas envoyé.
export async function texteDouteux(env, texte) {
  if (!texte || !texte.trim()) return { douteux: false };
  const r = await demander(env, 'text/check.json', { text: texte.slice(0, TEXTE_MAX), lang: LANGUES, models: 'general', mode: 'ml' }); if (r.echec) return r;
  const c = r.j.moderation_classes; if (!c || typeof c !== 'object') return SANS_RESULTAT;
  return { douteux: Object.entries(c).some(([k, v]) => k !== 'available' && typeof v === 'number' && v >= SEUIL_TXT) };
}
const photoUrl = p => /^[0-9a-f-]{36}\/[a-z0-9-]{6,60}\.jpg$/.test(p || '') ? `${SUPA}/storage/v1/object/public/social/${p}` : '';

// { res: 'ok' | 'refuse' }, ou { echec, quoi } quand le contrôle n'a pas pu se faire. Le texte passe en premier : s'il est
// refusé ou si le service ne répond pas, aucune photo n'est contrôlée (donc comptée) pour rien.
async function controler(env, texte, photos) {
  const t = await texteDouteux(env, texte); if (t.echec) return { echec: t.echec, quoi: 'texte' }; if (t.douteux) return { res: 'refuse' };
  for (const p of photos) { const d = await imageDouteuse(env, p); if (d.echec) return { echec: d.echec, quoi: 'photo' }; if (d.douteux) return { res: 'refuse' }; }
  return { res: 'ok' };
}
// Raison écrite dans le journal du Worker : la table, le numéro de la ligne et le refus de Sightengine. Jamais le contenu.
const journal = (table, id, c) => console.log('moderation: pas de résultat pour', c.quoi, table, id, ':', c.echec.http, c.echec.type, c.echec.code);
// Le refus tient à cette photo-là (introuvable, pas une image…). Tout autre refus (service en panne, quota du jour,
// identifiants, demande mal écrite) vaudrait pour les lignes suivantes : le passage s'arrête, on réessaiera.
const dePhoto = c => c.quoi === 'photo' && c.echec.type === 'media_error';
// Photo que Sightengine ne saura jamais lire (10 : pas une image, 14 : trop lourde, 16 : trop petite) : la redemander ne sert à rien.
const jamaisLisible = c => dePhoto(c) && [10, 14, 16].includes(c.echec.code);

// maintenant : l'heure prévue du passage (event.scheduledTime). Le premier passage de chaque heure reprend aussi les lignes
// de plus de 30 minutes restées sans résultat ; les autres ne regardent que les lignes récentes.
export async function modererTout(env, maintenant = Date.now()) {
  if (!pret(env)) return;
  maintenant = Number(maintenant); if (!(maintenant > 1.7e12)) maintenant = Date.now(); // heure absente ou fantaisiste : celle du moment
  const reprise = new Date(maintenant).getUTCMinutes() < 5;
  const depuis = new Date(maintenant - (reprise ? TROIS_JOURS : JEUNE)).toISOString();
  const vieille = l => !(Date.parse(l.cree) > maintenant - JEUNE);
  // 1. publications
  const ps = await aControler(env, `sl_posts?controle=is.null&cree=gte.${depuis}&select=id,user_id,kind,carte,texte,a_valider,cree&order=id.asc&limit=${MAX}`);
  for (const p of ps) {
    // chaque publication à part : une ligne illisible ne retient pas les suivantes
    try {
      let photos = (p.carte && Array.isArray(p.carte.photos) ? p.carte.photos : []).map(photoUrl).filter(Boolean);
      if (p.kind === 'salle') { const s = await rest(env, `sl_salles?user_id=eq.${p.user_id}&select=vignette`).then(r => r.json()).catch(() => []); if (Array.isArray(s) && s[0] && photoUrl(s[0].vignette)) photos = [photoUrl(s[0].vignette)]; }
      const c = await controler(env, typeof p.texte === 'string' ? p.texte : '', photos);
      if (c.echec) {
        journal('sl_posts', p.id, c);
        if (!dePhoto(c)) return;
        // Photo illisible, ou encore introuvable après 30 minutes sur une publication retenue : à l'équipe de regarder.
        // Une publication déjà visible n'est jamais masquée parce qu'une photo n'a pas pu être téléchargée.
        if (!(jamaisLisible(c) || (p.a_valider && vieille(p)))) continue;
      }
      const res = c.res || 'refuse';
      const corps = res === 'ok' ? (p.a_valider ? { controle: 'ok', cache: false, a_valider: false } : { controle: 'ok' }) : { controle: 'refuse', cache: true, a_valider: true, suspect: true };
      if (!await noter(env, `sl_posts?id=eq.${p.id}`, corps)) return;
      if (p.kind === 'salle' && !await noter(env, `sl_salles?user_id=eq.${p.user_id}`, res === 'ok' ? { controle: 'ok', cache: false, a_valider: false } : { controle: 'refuse', cache: true })) return;
    } catch (e) { console.log('moderation: publication', p && p.id, String(e)); }
  }
  // 2. commentaires : visibles tout de suite, masqués si le texte est douteux
  const cs = await aControler(env, `sl_commentaires?controle=is.null&cree=gte.${depuis}&select=id,texte&order=id.asc&limit=${MAX}`);
  for (const c of cs) {
    try {
      const k = await controler(env, typeof c.texte === 'string' ? c.texte : '', []);
      if (k.echec) { journal('sl_commentaires', c.id, k); return; }
      if (!await noter(env, `sl_commentaires?id=eq.${c.id}`, k.res === 'ok' ? { controle: 'ok' } : { controle: 'refuse', cache: true })) return;
    } catch (e) { console.log('moderation: commentaire', c && c.id, String(e)); }
  }
}

// GET /api/moderation : l'équipe (comptes de stats_admins) vérifie que le contrôle répond. Une phrase et une image du site
// sont envoyées à Sightengine (2 opérations) ; rien n'est lu ni écrit dans le Social.
const ESSAI = { texte: 'Bonjour, voici ma carte préférée.', photo: 'https://callitcards.com/icons/icon-512.png' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'authorization', 'cache-control': 'no-store' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });
async function equipe(env, jeton) {
  const uid = env.SUPABASE_SERVICE_KEY ? await compteDe(jeton) : null; if (!uid) return false;
  const l = await rest(env, `stats_admins?user_id=eq.${uid}&select=user_id`).then(r => r.ok ? r.json() : null).catch(() => null);
  return Array.isArray(l) && l.length === 1 && l[0].user_id === uid;
}
const etat = r => r.echec ? { ok: false, ...r.echec } : { ok: true, douteux: r.douteux };
// TEMPORAIRE, retiré avant la fusion : ce que Sightengine répond à l'ancienne demande et à la nouvelle, pour la même phrase d'essai.
async function diagnostic(env) {
  const id = { api_user: env.SIGHTENGINE_USER, api_secret: env.SIGHTENGINE_SECRET };
  const lire = async (nom, r) => {
    const j = r ? await r.json().catch(() => null) : null, e = (j && j.error) || {};
    return { nom, http: r ? r.status : 0, etat: j ? j.status : null, type: e.type, code: e.code, message: typeof e.message === 'string' ? e.message.slice(0, 200) : undefined,
      cles: j ? Object.keys(j) : [], classes: j && j.moderation_classes ? Object.keys(j.moderation_classes) : undefined, operations: j && j.request ? j.request.operations : undefined };
  };
  const texte = async (nom, champs, formulaire) => {
    const corps = formulaire ? new FormData() : new URLSearchParams();
    for (const [k, v] of Object.entries({ text: ESSAI.texte, mode: 'ml', ...champs, ...id })) corps.append(k, String(v));
    return lire(nom, await fetch(API + 'text/check.json', { method: 'POST', body: corps, signal: AbortSignal.timeout(ATTENTE) }).catch(() => null));
  };
  const photoGet = async nom => lire(nom, await fetch(API + 'check.json?' + new URLSearchParams({ url: ESSAI.photo, models: 'nudity-2.1', ...id }), { signal: AbortSignal.timeout(ATTENTE) }).catch(() => null));
  return [
    await texte('texte, ancienne demande', { lang: 'fr,en,it,es,de' }),
    await texte('texte, ancienne demande avec models', { lang: 'fr,en,it,es,de', models: 'general' }),
    await texte('texte, ancienne demande sans allemand', { lang: 'fr,en,it,es' }),
    await texte('texte, nouvelle demande', { lang: LANGUES, models: 'general' }, true),
    await photoGet('photo, ancienne demande'),
  ];
}
export function routeModeration(request, env, url, tropDEnvois) {
  if (url.pathname !== '/api/moderation') return null;
  if (request.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-max-age': '86400' } });
  if (request.method !== 'GET') return json({ erreur: 'GET seulement' }, 405);
  return (async () => {
    if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
    if (!await equipe(env, jetonDe(request))) return json({ erreur: 'interdit' }, 403);
    if (!pret(env)) return json({ pret: false });
    if (url.searchParams.get('diag') === '1') return json({ pret: true, diag: await diagnostic(env) }); // TEMPORAIRE
    return json({ pret: true, texte: etat(await texteDouteux(env, ESSAI.texte)), photo: etat(await imageDouteuse(env, ESSAI.photo)) });
  })();
}
