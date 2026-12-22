// Analyses gardées dans le compte (29/11/2026, étape 2 de l'avis des visiteurs).
// Règle de Jérémie : sans compte, une analyse partagée (image, photos, avis) est effacée après 7 jours ;
// avec un compte gratuit, ses 50 dernières sont gardées (Pro : sans limite, quand l'abonnement existera) ;
// tout est effacé quand il supprime son compte (RGPD).
// Rangement (R2) : analyses/<code>.json porte « garde: true » ; gardees/<code> (contenu : l'id du compte) dit au
// ménage horaire de ne pas l'effacer ; comptes/<id>.json liste les analyses du compte, la plus récente d'abord.
// Une analyse qui sort des 50 reprend la règle des 7 jours après sa création (déjà passés : effacée dans l'heure).
import { effacerPoints } from './points.js';
const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
const DOSSIER = 'analyses/', GARDE = 'gardees/', INDEX = 'comptes/';
export const MAX_GRATUIT = 50;

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const ecrire = (env, k, o, exp) => env.R2.put(k, JSON.stringify(o), { httpMetadata: { contentType: 'application/json' }, customMetadata: exp ? { exp: String(exp) } : undefined });

// Compte CallIt! (Supabase) : la clé publique de l'appli suffit pour demander « à qui est ce jeton ? »
export async function compteDe(jeton) {
  if (typeof jeton !== 'string' || jeton.length < 20 || jeton.length > 4000) return null;
  try {
    const r = await fetch(SUPA.url + '/auth/v1/user', { headers: { apikey: SUPA.key, authorization: 'Bearer ' + jeton } });
    const u = r.ok ? await r.json() : null; return u && typeof u.id === 'string' && /^[\w-]{8,64}$/.test(u.id) ? u.id : null;
  } catch (e) { return null; }
}
export const jetonDe = request => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

// Vivante : pas encore passée, ou gardée dans un compte
export const vivante = a => !!a && (a.garde === true || (a.exp && a.exp > Date.now()));
export const estGardee = (env, code) => env.R2.head(GARDE + code).then(h => !!h).catch(() => false);

async function lireIndex(env, uid) {
  const o = await env.R2.get(INDEX + uid + '.json').catch(() => null);
  const l = o ? await o.json().catch(() => null) : null;
  return Array.isArray(l) ? l : [];
}
async function lireAnalyse(env, code) {
  const o = await env.R2.get(DOSSIER + code + '.json').catch(() => null);
  return o ? await o.json().catch(() => null) : null;
}

// À la création d'un lien par un compte : gardé, ajouté en tête de sa liste ; au-delà de 50, la plus ancienne est lâchée.
export async function garder(env, uid, code, a) {
  await env.R2.put(GARDE + code, uid);
  const l = (await lireIndex(env, uid)).filter(x => x.code !== code);
  l.unshift({ code, cree: a.cree, nom: a.nom || '', carte: a.carte || '', pub: !!a.pub });
  const reste = l.slice(MAX_GRATUIT);
  await ecrire(env, INDEX + uid + '.json', l.slice(0, MAX_GRATUIT));
  for (const x of reste) await lacher(env, x.code);
}
// Carte corrigée sur un lien déjà partagé : même ligne dans la liste du compte, avec la bonne carte
export async function renommer(env, uid, code, a) {
  const l = await lireIndex(env, uid), x = l.find(y => y.code === code); if (!x) return;
  x.nom = a.nom || ''; x.carte = a.carte || ''; await ecrire(env, INDEX + uid + '.json', l);
}
async function lacher(env, code) {
  await env.R2.delete(GARDE + code).catch(() => {});
  const a = await lireAnalyse(env, code);
  if (a) { a.garde = false; await ecrire(env, DOSSIER + code + '.json', a, a.exp); }
}
// Tout ce qui commence par analyses/<code> : la fiche, l'image (et ses langues), les deux faces, les avis
async function effacerAnalyse(env, code) {
  let cursor;
  do {
    const l = await env.R2.list({ prefix: DOSSIER + code, cursor, limit: 1000 });
    const k = l.objects.map(o => o.key).filter(k => k.slice(DOSSIER.length, DOSSIER.length + 5) === code);
    if (k.length) await env.R2.delete(k);
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  await env.R2.delete(GARDE + code).catch(() => {});
}

// Codes gardés (pour le ménage horaire)
export async function codesGardes(env) {
  const s = new Set(); let cursor;
  do { const l = await env.R2.list({ prefix: GARDE, cursor, limit: 1000 }); l.objects.forEach(o => s.add(o.key.slice(GARDE.length))); cursor = l.truncated ? l.cursor : undefined; } while (cursor);
  return s;
}

async function nbAvis(env, code) {
  const l = await env.R2.list({ prefix: DOSSIER + code + '-avis/', limit: 1000 }).catch(() => null);
  return l ? l.objects.length : 0;
}

// /api/compte/analyses (GET : la liste), /api/compte/analyses/<code> (DELETE : en effacer une),
// /api/compte/effacer (POST : tout effacer, appelé par l'appli juste avant la suppression du compte). null sinon.
export async function routesCompte(request, env, url) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/compte/')) return null;
  if (m === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  const uid = await compteDe(jetonDe(request));
  if (!uid) return json({ erreur: 'compte' }, 401);
  if (p === '/api/compte/analyses' && m === 'GET') {
    const l = await lireIndex(env, uid);
    const out = await Promise.all(l.map(async x => {
      const a = await lireAnalyse(env, x.code);
      if (!a || a.uid !== uid || !vivante(a)) return null;
      return { code: x.code, url: 'https://callitcards.com/' + x.code, cree: a.cree, nom: a.nom || '', info: a.info || '', carte: a.carte || '', pub: !!a.pub, image: !!a.image, psa: a.psa, appli: a.appli, recto: a.recto, verso: a.verso, avis: a.pub ? await nbAvis(env, x.code) : 0 };
    }));
    return json({ analyses: out.filter(Boolean), max: MAX_GRATUIT });
  }
  const d = p.match(/^\/api\/compte\/analyses\/([a-z2-9]{5})$/);
  if (d && m === 'DELETE') {
    const a = await lireAnalyse(env, d[1]);
    if (!a || a.uid !== uid) return json({ erreur: 'introuvable' }, 404);
    await effacerAnalyse(env, d[1]);
    await ecrire(env, INDEX + uid + '.json', (await lireIndex(env, uid)).filter(x => x.code !== d[1]));
    return json({ ok: true });
  }
  if (p === '/api/compte/effacer' && m === 'POST') {
    const l = await lireIndex(env, uid);
    for (const x of l) { const a = await lireAnalyse(env, x.code); if (!a || a.uid === uid) await effacerAnalyse(env, x.code); }
    await env.R2.delete(INDEX + uid + '.json').catch(() => {});
    await effacerPoints(env, uid); // points de participation et place dans les classements
    return json({ ok: true, n: l.length });
  }
  return json({ erreur: 'inconnu' }, 404);
}
