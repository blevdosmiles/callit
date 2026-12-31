// Pour l'équipe, les comptes de public.stats_admins (31/12/2026) :
//   - ce qui l'attend la prévient sur son téléphone : signalements, publications à valider, liens d'analyse signalés ;
//   - les liens signalés se traitent dans la même liste que le reste (#/salles/moderation, signalements.js), et n'importe quel lien
//     d'analyse peut y être retiré.
// Un lien signalé laisse une marque dans R2, signales/<code> (cloudflare/avis.js) ; elle part avec la décision, ou avec le lien.
import { compteDe, jetonDe, retirerLien, SIGNALES } from './comptes.js';
import { lireAnalyse, ecrireAnalyse } from './avis.js';
import { pseudos } from './points.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co', DOSSIER = 'analyses/';
const H = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' });

// Le compte de ce jeton est-il de l'équipe ? (aussi pour cloudflare/moderation.js)
export async function estEquipe(env, jeton) {
  const uid = env.SUPABASE_SERVICE_KEY ? await compteDe(jeton) : null; if (!uid) return false;
  const l = await fetch(`${SUPA}/rest/v1/stats_admins?user_id=eq.${uid}&select=user_id`, { headers: H(env) }).then(r => r.ok ? r.json() : null).catch(() => null);
  return Array.isArray(l) && l.length === 1 && l[0].user_id === uid;
}

// ── Notification ────────────────────────────────────────────────────────────────────────────────────────────────────
// Genres donnés par la base (sl_equipe_attente, outils/supabase/garde-fous-3.sql), et « lien » : un lien d'analyse signalé.
const GENRE = { post: ['publication', 'publications'], commentaire: ['commentaire', 'commentaires'], salle: ['salle 3D', 'salles 3D'], profil: ['profil', 'profils'],
  message: ['message privé', 'messages privés'], groupe: ['groupe', 'groupes'], live: ['live', 'lives'], avis: ['avis de boutique', 'avis de boutiques'], lien: ['analyse partagée', 'analyses partagées'],
  photo: ['publication à valider', 'publications à valider'], erreur: ['photo d’erreur à valider', 'photos d’erreur à valider'], boutique: ['boutique à vérifier', 'boutiques à vérifier'] };
const A_VALIDER = ['photo', 'erreur', 'boutique'];
const MOTIF = { insulte: 'insulte', choquant: 'contenu choquant', arnaque: 'arnaque', perso: 'données personnelles', faux: 'faux live ou lien trompeur', hors_sujet: 'rien à voir avec les cartes' };
// Jamais le contenu signalé ni un pseudo : la notification s'affiche sur un écran verrouillé (exporté pour les essais)
export function texteEquipe(l) {
  const n = l.filter(x => !A_VALIDER.includes(x.genre)).length, par = {};
  l.forEach(x => { par[x.genre] = (par[x.genre] || 0) + 1; });
  const detail = Object.entries(par).map(([g, k]) => k + ' ' + (GENRE[g] || ['contenu', 'contenus'])[k > 1 ? 1 : 0]).join(', ');
  return { titre: n > 1 ? n + ' nouveaux signalements' : n ? 'Nouveau signalement' : 'À valider sur CallIt!', texte: detail + (l.length === 1 && MOTIF[l[0].motif] ? ' : ' + MOTIF[l[0].motif] : '') };
}
async function marques(env) {
  const m = []; let cursor;
  do { const l = await env.R2.list({ prefix: SIGNALES, cursor, limit: 1000 }); l.objects.forEach(o => m.push({ code: o.key.slice(SIGNALES.length), t: +new Date(o.uploaded) || 0 })); cursor = l.truncated ? l.cursor : undefined; } while (cursor);
  return m;
}
// Ce qui est arrivé depuis la dernière notification : { titre, texte }, ou null. etat.equipe garde ce qui a déjà été annoncé et l'heure ;
// une chose traitée en sort, elle serait donc annoncée à nouveau si elle revenait. Une notification par heure au plus : ce qui
// arrive entre-temps est dit d'un coup dans la suivante. Sans le fichier SQL, ne fait rien.
const PAUSE = 3600e3;
export async function attente(env, etat, maintenant = Date.now()) {
  const r = await fetch(SUPA + '/rest/v1/rpc/sl_equipe_attente', { method: 'POST', headers: H(env), body: '{}' }), l = r.ok ? await r.json() : null;
  if (!Array.isArray(l)) return null;
  const tout = [...l.filter(x => x && typeof x.cle === 'string'), ...(await marques(env)).map(m => ({ cle: 'lien:' + m.code, genre: 'lien' }))];
  const e = etat.equipe || {}, cles = tout.map(x => x.cle), vues = (e.vues || []).filter(c => cles.includes(c)), neufs = tout.filter(x => !vues.includes(x.cle));
  const partir = neufs.length && maintenant - (e.t || 0) >= PAUSE;
  etat.equipe = partir ? { vues: cles, t: maintenant } : { vues, t: e.t || 0 };
  return partir ? texteEquipe(neufs) : null;
}

// ── Liens d'analyse ─────────────────────────────────────────────────────────────────────────────────────────────────
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, authorization', 'cache-control': 'private, no-store' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });
const PHOTOS = ['recto', 'verso', 'origine-recto', 'origine-verso'];
// Ce que la liste montre d'un lien : la carte, son propriétaire, combien de signalements, les photos enregistrées
async function fiche(env, code) {
  const a = await lireAnalyse(env, code); if (!a) return null;
  const h = await Promise.all(PHOTOS.map(f => env.R2.head(DOSSIER + code + '-' + f + '.jpg').catch(() => null)));
  return { code, nom: a.nom || '', info: a.info || '', uid: a.uid || '', nb: a.signImg || 0, cache: (a.signImg || 0) >= 3, cree: a.cree || 0, photos: PHOTOS.filter((f, i) => h[i]) };
}
async function signales(env) {
  const l = (await marques(env)).sort((a, b) => b.t - a.t).slice(0, 50);
  const f = await Promise.all(l.map(async m => { const x = await fiche(env, m.code); if (!x) await env.R2.delete(SIGNALES + m.code).catch(() => {}); return x && { ...x, signale: m.t }; })); // sinon : lien expiré ou effacé par son propriétaire
  return f.filter(Boolean);
}
async function avecPseudos(l) { const n = await pseudos(l.map(x => x.uid).filter(Boolean)); return l.map(({ uid, ...x }) => ({ ...x, compte: !!uid, pseudo: n.get(uid) || '' })); }

// /api/equipe/liens (GET : les liens signalés), /api/equipe/lien/<code> (GET : un lien ; POST { action: 'garder' | 'retirer' }),
// /api/equipe/photo/<code>-<photo> (GET : la photo, même quand la page ne la montre plus). null si l'adresse n'est pas d'ici.
export function routeEquipe(request, env, url) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/equipe/')) return null;
  if (m === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-max-age': '86400' } });
  return (async () => {
    if (!await estEquipe(env, jetonDe(request))) return json({ erreur: 'interdit' }, 403);
    if (p === '/api/equipe/liens' && m === 'GET') return json({ liens: await avecPseudos(await signales(env)) });
    const ph = p.match(/^\/api\/equipe\/photo\/([a-z2-9]{5})-((?:origine-)?(?:recto|verso))$/);
    if (ph && m === 'GET') {
      const o = await env.R2.get(DOSSIER + ph[1] + '-' + ph[2] + '.jpg'); if (!o) return json({ erreur: 'introuvable' }, 404);
      return new Response(o.body, { headers: { 'content-type': 'image/jpeg', ...CORS } });
    }
    const l = p.match(/^\/api\/equipe\/lien\/([a-z2-9]{5})$/);
    if (!l) return json({ erreur: 'inconnu' }, 404);
    if (m === 'GET') { const f = await fiche(env, l[1]); return f ? json({ lien: (await avecPseudos([f]))[0] }) : json({ erreur: 'introuvable' }, 404); }
    if (m !== 'POST') return json({ erreur: 'méthode' }, 405);
    const d = await request.json().catch(() => null), a = await lireAnalyse(env, l[1]);
    if (!a) return json({ erreur: 'introuvable' }, 404);
    if (d && d.action === 'retirer') await retirerLien(env, l[1], a.uid);
    // Gardé : la page remontre ses photos et ses avis. Ceux qui l'ont signalé ne comptent pas une 2e fois (a.sigs reste).
    else if (d && d.action === 'garder') { a.sign = 0; a.signImg = 0; await ecrireAnalyse(env, l[1], a); await env.R2.delete(SIGNALES + l[1]); }
    else return json({ erreur: 'action' }, 400);
    return json({ ok: true });
  })();
}
