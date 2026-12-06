// Contrôle automatique des photos et textes du Social par Sightengine (05/12/2026, fil « Protéger les Graders des photos
// inappropriées »). Appelé toutes les 5 minutes (worker.js, scheduled). Sans les secrets SIGHTENGINE_USER, SIGHTENGINE_SECRET et
// SUPABASE_SERVICE_KEY, ne fait rien : la validation à la main (salles-validation.sql) reste la seule règle.
// Photo : nudity-2.1 (1 opération). Texte : text/check.json en mode « ml » (insultes, propos haineux, sexuel, violence…).
// Douteux = 'refuse' : la publication reste masquée et apparaît dans « À valider » avec « photo douteuse ».
const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const API = 'https://api.sightengine.com/1.0/';
const MAX = 20;                                   // lignes contrôlées par passage (au plus 500 photos par jour sur l'offre gratuite)
const SEUIL_IMG = { explicite: 0.3, suggestif: 0.75 }, SEUIL_TXT = 0.7;
const LANGUES = 'fr,en,it,es,de';

const H = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' });
const rest = (env, chemin, opt = {}) => fetch(SUPA + '/rest/v1/' + chemin, Object.assign({ headers: H(env) }, opt));
// Lignes à contrôler. Une lecture refusée par la base est écrite dans le journal du Worker : sans cela, le contrôle s'arrête sans rien dire.
async function aControler(env, chemin) {
  const r = await rest(env, chemin).catch(() => null);
  if (!r || !r.ok) { console.log('moderation: lecture refusée', r ? r.status : 'réseau', chemin.split('?')[0]); return []; }
  const l = await r.json().catch(() => null);
  return Array.isArray(l) ? l : [];
}
// Résultat noté sur la ligne. false = écriture refusée : le passage s'arrête là, sinon les mêmes lignes seraient
// recontrôlées (et comptées par Sightengine) toutes les 5 minutes.
async function noter(env, chemin, corps) {
  const r = await rest(env, chemin, { method: 'PATCH', body: JSON.stringify(corps) }).catch(() => null);
  if (!r || !r.ok) { console.log('moderation: écriture refusée', r ? r.status : 'réseau', chemin.split('?')[0]); return false; }
  return true;
}

// Image douteuse ? true / false, ou null si Sightengine ne répond pas (on réessaiera au prochain passage)
export async function imageDouteuse(env, url) {
  const q = new URLSearchParams({ url, models: 'nudity-2.1', api_user: env.SIGHTENGINE_USER, api_secret: env.SIGHTENGINE_SECRET });
  const r = await fetch(API + 'check.json?' + q).catch(() => null); if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null); if (!j || j.status !== 'success' || !j.nudity) return null;
  const n = j.nudity, ex = Math.max(n.sexual_activity || 0, n.sexual_display || 0, n.erotica || 0);
  return ex >= SEUIL_IMG.explicite || (n.very_suggestive || 0) >= SEUIL_IMG.suggestif;
}
// Texte douteux ? (même convention)
export async function texteDouteux(env, texte) {
  if (!texte || !texte.trim()) return false;
  const f = new URLSearchParams({ text: texte.slice(0, 1000), lang: LANGUES, mode: 'ml', api_user: env.SIGHTENGINE_USER, api_secret: env.SIGHTENGINE_SECRET });
  const r = await fetch(API + 'text/check.json', { method: 'POST', body: f }).catch(() => null); if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null); if (!j || j.status !== 'success') return null;
  const c = (j.moderation_classes) || {};
  return Object.entries(c).some(([k, v]) => k !== 'available' && typeof v === 'number' && v >= SEUIL_TXT);
}
const photoUrl = p => /^[0-9a-f-]{36}\/[a-z0-9-]{6,60}\.jpg$/.test(p || '') ? `${SUPA}/storage/v1/object/public/social/${p}` : '';

async function controler(env, texte, photos) { // 'ok' | 'refuse' | null (indisponible)
  for (const p of photos) { const d = await imageDouteuse(env, p); if (d === null) return null; if (d) return 'refuse'; }
  const t = await texteDouteux(env, texte); if (t === null) return null; return t ? 'refuse' : 'ok';
}

export async function modererTout(env) {
  if (!env.SIGHTENGINE_USER || !env.SIGHTENGINE_SECRET || !env.SUPABASE_SERVICE_KEY) return;
  const depuis = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  // 1. publications
  const ps = await aControler(env, `sl_posts?controle=is.null&cree=gte.${depuis}&select=id,user_id,kind,carte,texte,a_valider&order=id.asc&limit=${MAX}`);
  for (const p of ps) {
    // chaque publication à part : une ligne illisible ne retient pas les suivantes
    try {
      let photos = (p.carte && Array.isArray(p.carte.photos) ? p.carte.photos : []).map(photoUrl).filter(Boolean);
      if (p.kind === 'salle') { const s = await rest(env, `sl_salles?user_id=eq.${p.user_id}&select=vignette`).then(r => r.json()).catch(() => []); if (Array.isArray(s) && s[0] && photoUrl(s[0].vignette)) photos = [photoUrl(s[0].vignette)]; }
      const res = await controler(env, typeof p.texte === 'string' ? p.texte : '', photos); if (!res) continue;
      const corps = res === 'ok' ? (p.a_valider ? { controle: 'ok', cache: false, a_valider: false } : { controle: 'ok' }) : { controle: 'refuse', cache: true, a_valider: true, suspect: true };
      if (!await noter(env, `sl_posts?id=eq.${p.id}`, corps)) return;
      if (p.kind === 'salle' && !await noter(env, `sl_salles?user_id=eq.${p.user_id}`, res === 'ok' ? { controle: 'ok', cache: false, a_valider: false } : { controle: 'refuse', cache: true })) return;
    } catch (e) { console.log('moderation: publication', p && p.id, String(e)); }
  }
  // 2. commentaires : visibles tout de suite, masqués si le texte est douteux
  const cs = await aControler(env, `sl_commentaires?controle=is.null&cree=gte.${depuis}&select=id,texte&order=id.asc&limit=${MAX}`);
  for (const c of cs) {
    try {
      const res = await controler(env, typeof c.texte === 'string' ? c.texte : '', []); if (!res) continue;
      if (!await noter(env, `sl_commentaires?id=eq.${c.id}`, res === 'ok' ? { controle: 'ok' } : { controle: 'refuse', cache: true })) return;
    } catch (e) { console.log('moderation: commentaire', c && c.id, String(e)); }
  }
}
