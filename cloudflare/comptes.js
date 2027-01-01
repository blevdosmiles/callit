// Analyses gardées dans le compte (29/11/2026, étape 2 de l'avis des visiteurs).
// Règle : sans compte, une analyse partagée (image, photos, avis) est effacée après 7 jours ;
// avec un compte gratuit, ses 50 dernières sont gardées (Pro : sans limite, quand l'abonnement existera) ;
// tout est effacé quand il supprime son compte (RGPD).
// Rangement (R2) : analyses/<code>.json porte « garde: true » ; gardees/<code> (contenu : l'id du compte) dit au
// ménage horaire de ne pas l'effacer ; comptes/<id>.json liste les analyses du compte, la plus récente d'abord.
// Une analyse qui sort des 50 reprend la règle des 7 jours après sa création (déjà passés : effacée dans l'heure).
// « Sauvegarder » (31/12/2026) : l'analyse entière (photos, traits, lecture, corrections) gardée pour son propriétaire, sans
// lien public : sauvegardes/<id du compte>/<sid>.json, lue seulement avec son compte. Même liste et même limite de 50 : une ligne
// porte « code » (partagée), « sid » (sauvegardée) ou les deux (sauvegardée puis partagée).
import { effacerPoints } from './points.js';
const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
const DOSSIER = 'analyses/', GARDE = 'gardees/', INDEX = 'comptes/', SAUVE = 'sauvegardes/';
export const SIGNALES = 'signales/'; // signales/<code> : lien signalé, l'équipe ne l'a pas encore regardé (cloudflare/equipe.js)
export const MAX_GRATUIT = 50;
// Analyses de l'équipe citées en exemple dans nos messages (31/12/2026) : elles restent dans sa liste, en plus des 50,
// pour que leur lien reste ouvert. « Effacer » et la suppression du compte les effacent comme les autres.
export const EXEMPLES = ['qp473'];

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
// Défauts d'un lien, chaque numéro une fois, comme sur sa page (blocDefauts, analyse.js) ; null : partagé avant qu'ils partent avec lui
export const nbDefs = a => (a.defs || []).length ? new Set(a.defs.map((z, i) => z.n || 'i' + i)).size : a.lect ? 0 : null;
export const estGardee = (env, code) => env.R2.head(GARDE + code).then(h => !!h).catch(() => false);

const SID = /^[a-z0-9-]{6,80}$/, SAUVE_MAX = 9e6; // deux photos redressées (environ 1 Mo chacune) et la lecture
const cleSauve = (uid, sid) => SAUVE + uid + '/' + sid + '.json';

async function lireIndex(env, uid) {
  const o = await env.R2.get(INDEX + uid + '.json').catch(() => null);
  const l = o ? await o.json().catch(() => null) : null;
  return Array.isArray(l) ? l : [];
}
// Change la liste du compte : relue et réécrite seulement si personne ne l'a changée entre-temps (deux envois en même temps).
// fn reçoit la liste et renvoie la nouvelle. Un fichier illisible n'est jamais pris pour une liste vide.
async function changerIndex(env, uid, fn) {
  const k = INDEX + uid + '.json';
  for (let n = 0; n < 6; n++) {
    const o = await env.R2.get(k), l = o ? await o.json() : [];
    const neuf = fn(Array.isArray(l) ? l : []);
    const ok = await env.R2.put(k, JSON.stringify(neuf), { httpMetadata: { contentType: 'application/json' }, onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) });
    if (ok) return neuf;
  }
  throw new Error('liste occupée');
}
// Ce qui dépasse les 50 lignes est lâché : le lien reprend la règle des 7 jours, la sauvegarde est effacée.
// D'abord les centrages seuls (31/12/2026 : gratuits, ils se refont, une analyse a coûté des crédits), puis les analyses, du plus
// ancien au plus récent. La ligne ajoutée reste ; un lien d'exemple ne compte pas dans les 50 et ne part jamais.
const enTrop = l => { const a = l.filter(x => !EXEMPLES.includes(x.code)), n = a.length - MAX_GRATUIT, v = a.slice(1).reverse(); return n > 0 ? [...v.filter(x => x.seul), ...v.filter(x => !x.seul)].slice(0, n) : []; };
async function ajouterLigne(env, uid, fn) {
  let reste = [];
  await changerIndex(env, uid, l => { const n = fn(l); reste = enTrop(n); return n.filter(x => !reste.includes(x)); });
  for (const x of reste) { if (x.code) await lacher(env, x.code); if (x.sid) await env.R2.delete(cleSauve(uid, x.sid)).catch(() => {}); }
}
async function lireAnalyse(env, code) {
  const o = await env.R2.get(DOSSIER + code + '.json').catch(() => null);
  return o ? await o.json().catch(() => null) : null;
}

// À la création d'un lien par un compte : gardé, ajouté en tête de sa liste ; au-delà de 50, la plus ancienne est lâchée.
// sid : l'analyse est aussi sauvegardée ; le lien rejoint sa ligne (le lien d'avant, s'il y en avait un, garde la sienne).
export async function garder(env, uid, code, a, sid = '') {
  await env.R2.put(GARDE + code, uid);
  await ajouterLigne(env, uid, l => {
    const s = (SID.test(sid) && l.find(x => x.sid === sid)) || l.find(x => x.sid && x.code === code) || null, n = { code, cree: a.cree, nom: a.nom || '', carte: a.carte || '', pub: !!a.pub, ...(a.cseul ? { seul: true } : {}) };
    const autres = l.filter(x => x !== s && x.code !== code);
    if (!s) return [n, ...autres];
    const avant = s.code && s.code !== code ? [{ code: s.code, cree: s.cree, nom: s.nom, carte: s.carte, pub: !!s.pub }] : [];
    return [{ ...s, code, pub: n.pub }, ...avant, ...autres];
  });
}
// Carte corrigée sur un lien déjà partagé : même ligne dans la liste du compte, avec la bonne carte
export async function renommer(env, uid, code, a) {
  await changerIndex(env, uid, l => l.map(y => y.code === code ? { ...y, nom: a.nom || '', carte: a.carte || '' } : y));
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
  await env.R2.delete([GARDE + code, SIGNALES + code]).catch(() => {});
}
// Retire un lien : tout est effacé. Sauvegardée aussi, l'analyse reste dans la liste de son propriétaire, sans le lien.
// Sert à « Effacer » (son propriétaire) et à « Retirer » (l'équipe, cloudflare/equipe.js).
export async function retirerLien(env, code, uid) {
  await effacerAnalyse(env, code);
  if (uid) await changerIndex(env, uid, l => l.map(x => { if (x.code !== code) return x; if (!x.sid) return null; const { code: c, pub, ...reste } = x; return reste; }).filter(Boolean));
}

// Codes gardés (pour le ménage horaire)
export async function codesGardes(env) {
  const s = new Set(); let cursor;
  do { const l = await env.R2.list({ prefix: GARDE, cursor, limit: 1000 }); l.objects.forEach(o => s.add(o.key.slice(GARDE.length))); cursor = l.truncated ? l.cursor : undefined; } while (cursor);
  return s;
}

// Sauvegarde : seulement ce que l'appli envoie, borné ; les photos sont des images, le reste est rendu tel quel à son propriétaire
const court = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const deux = v => Array.isArray(v) && v.length === 2 && v.every(x => Number.isInteger(x) && x >= 0 && x <= 100) ? v : null; // 52, 48 : gauche et haut
export const usureDe = v => typeof v === 'string' && /^r?v?$/.test(v) ? v : null; // usure vue sur un centrage (usure.js) : avant, arrière, les deux, ou rien ; null : pas regardée
// Centrage seul (31/12/2026) : la liste montre ses chiffres, pas une note que les coins ou un pli feraient baisser
const sansAnalyse = rec => !(rec.ia && (rec.ia.recto || rec.ia.verso));
// Nombre de défauts d'une analyse, montré dans la liste (31/12/2026). L'appli l'envoie ; ici, pour une sauvegarde qui ne le dit pas, la
// même règle que son écran (defauts.js, jumeaux) : un coin, un bord ou un pli vu des deux côtés, en miroir à 15 % près, compte une fois.
const nb = v => Number.isInteger(v) && v >= 0 && v <= 99 ? v : null;
function compteDefauts(rec) {
  const o = { recto: [], verso: [] };
  for (const f of ['recto', 'verso']) {
    const j = ((rec.ia || {})[f] || {}).j || {}, c = (rec.corr || {})[f] || {}, L = (rec[f] || {}).L || [0, 0, 100, 100, 0, 0, 100, 100], e = i => (c.z || {})[i] || {};
    const place = (k, ty, x, y) => o[f].push({ k: k === 'surface' ? (ty === 'pli' ? k : '') : k, x: (x - L[0]) / (L[3] - L[0] || 1), y: (y - L[4]) / (L[7] - L[4] || 1) });
    (Array.isArray(j.zones) ? j.zones : []).forEach((z, i) => { if (z && ['coins', 'bords', 'surface'].includes(z.critere) && isFinite(+z.x) && isFinite(+z.y) && e(i).v !== 'no') place(z.critere, z.type, +(e(i).mv || z).x, +(e(i).mv || z).y); });
    (Array.isArray(c.add) ? c.add : []).forEach(a => { if (a) place(a.k, '', +a.x, +a.y); });
  }
  const pris = new Set(), jumeau = v => v.k && o.recto.map(r => ({ r, d: Math.max(Math.abs(1 - v.x - r.x), Math.abs(v.y - r.y)) })).filter(({ r, d }) => r.k === v.k && !pris.has(r) && d <= .15).sort((a, b) => a.d - b.d)[0];
  return Math.min(99, o.recto.length + o.verso.filter(v => { const m = jumeau(v); if (m) pris.add(m.r); return !m; }).length);
}
// La carte en main (31/12/2026) : son centrage, avant puis arrière, et sa langue disent qu'un centrage et une analyse gardés à part sont
// le même exemplaire (app/mes-analyses.js). Les traits suffisent, sauf bordures inégales par dessin (« ecard », « bande »).
const quatre = v => Array.isArray(v) && v.length === 4 && (deux(v.slice(0, 2)) || deux(v.slice(2))) ? [...(deux(v.slice(0, 2)) || [null, null]), ...(deux(v.slice(2)) || [null, null])] : null;
export const langueEx = v => typeof v === 'string' && /^[a-z-]{2,8}$/.test(v) ? v : '';
function chiffres(rec) {
  const part = (a, b) => Math.round(a / (a + b) * 100), egales = rec.type !== 'ecard' && rec.type !== 'bande';
  return ['recto', 'verso'].flatMap(k => { const L = (rec[k] || {}).L; return egales && Array.isArray(L) && deux([part(L[1] - L[0], L[3] - L[2]), part(L[5] - L[4], L[7] - L[6])]) || [null, null]; });
}
// Gardés avant que la ligne le dise (31/12/2026) : lu une fois dans la sauvegarde, puis noté dans la liste
async function direSeuls(env, uid, l) {
  const dit = new Map();
  for (const x of l.filter(x => x.sid && (x.def === undefined || x.mesure === undefined)).slice(0, 12)) {
    const o = await env.R2.get(cleSauve(uid, x.sid)).catch(() => null), rec = o && ((await o.json().catch(() => null)) || {}).rec; if (!rec) continue;
    const seul = sansAnalyse(rec), mesure = chiffres(rec);
    dit.set(x.sid, { seul, cen: seul ? deux(mesure.slice(0, 2)) || deux(mesure.slice(2)) : null, def: seul ? null : compteDefauts(rec), mesure, langue: langueEx(rec.lang) });
  }
  return dit.size ? changerIndex(env, uid, l => l.map(x => (dit.has(x.sid) ? { ...dit.get(x.sid), ...x } : x))).catch(() => l) : l; // ce que la ligne dit déjà reste
}
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
async function sauver(request, env, uid, sid) {
  if (env.LIMITE_PARTAGE) { const r = await env.LIMITE_PARTAGE.limit({ key: 'sauve-' + uid }).catch(() => null); if (r && !r.success) return json({ erreur: 'trop' }, 429); }
  if (+(request.headers.get('content-length') || 0) > SAUVE_MAX) return json({ erreur: 'trop gros' }, 413);
  const brut = await request.text(); if (brut.length > SAUVE_MAX) return json({ erreur: 'trop gros' }, 413);
  let d; try { d = JSON.parse(brut); } catch (e) { return json({ erreur: 'illisible' }, 400); }
  const rec = d && d.rec, faces = rec && typeof rec === 'object' ? ['recto', 'verso'].filter(k => rec[k]) : [];
  if (!faces.length || !faces.every(k => PHOTO.test(rec[k].img) && Array.isArray(rec[k].L) && rec[k].L.length === 8 && rec[k].L.every(Number.isFinite))) return json({ erreur: 'photos' }, 400);
  // Reçue par lien (31/12/2026) : on ne l'enregistre qu'une fois. Déjà dans le compte (reprise, ou lien à soi) : rien n'est remplacé, ses corrections restent
  const recu = typeof d.recu === 'string' && /^[a-z2-9]{5}$/.test(d.recu) ? d.recu : '';
  if (recu && (await lireIndex(env, uid)).some(x => x.sid === sid || x.code === recu)) return json({ ok: true, sid, deja: true });
  const n = +d.psa, mini = typeof d.mini === 'string' && d.mini.length < 12000 && PHOTO.test(d.mini) ? d.mini : '';
  const seul = sansAnalyse(rec);
  const ligne = { sid, cree: Date.now(), nom: court(d.nom, 80), info: court(d.info, 120), carte: court(d.carte, 60), psa: n >= 1 && n <= 10 ? n : null, mini, seul, cen: seul ? deux(d.cen) : null, def: seul ? null : nb(d.def) ?? compteDefauts(rec), mesure: quatre(d.mesure) || chiffres(rec), langue: langueEx(rec.lang), usure: seul ? usureDe(d.usure) : null };
  await env.R2.put(cleSauve(uid, sid), JSON.stringify({ v: 1, cree: ligne.cree, rec }), { httpMetadata: { contentType: 'application/json' } });
  const code = typeof d.code === 'string' && /^[a-z2-9]{5}$/.test(d.code) ? d.code : ''; // déjà partagée : même ligne que son lien
  await ajouterLigne(env, uid, l => {
    const s = l.find(x => x.sid === sid), c = code && l.find(x => x.code === code && !x.sid), lien = c || (s && s.code ? s : null);
    // Un autre lien de la même analyse garde sa propre ligne : on ne perd jamais un lien partagé
    const avant = s && c && s.code ? [{ code: s.code, cree: s.cree, nom: s.nom, carte: s.carte, pub: !!s.pub }] : [];
    return [{ ...ligne, ...(lien ? { code: lien.code, pub: !!lien.pub } : {}) }, ...avant, ...l.filter(x => x !== s && x !== c)];
  });
  return json({ ok: true, sid });
}

// Combien d'avis, et la date du dernier (donné ou changé)
async function nbAvis(env, code) {
  const l = await env.R2.list({ prefix: DOSSIER + code + '-avis/', limit: 1000 }).catch(() => null);
  return { avis: l ? l.objects.length : 0, dernier: l ? Math.max(0, ...l.objects.map(o => +new Date(o.uploaded) || 0)) : 0 };
}

// /api/compte/analyses (GET : la liste), /api/compte/analyses/<code> (DELETE : en effacer une),
// /api/compte/sauvegardes/<sid> (PUT : sauvegarder, GET : rouvrir, DELETE : effacer avec son lien),
// /api/compte/usure (PUT : usure vue sur des centrages déjà gardés),
// /api/compte/effacer (POST : tout effacer, appelé par l'appli juste avant la suppression du compte). null sinon.
export async function routesCompte(request, env, url) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/compte/')) return null;
  if (m === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  const uid = await compteDe(jetonDe(request));
  if (!uid) return json({ erreur: 'compte' }, 401);
  if (p === '/api/compte/analyses' && m === 'GET') {
    const l = await direSeuls(env, uid, await lireIndex(env, uid));
    const out = await Promise.all(l.map(async x => {
      let a = x.code ? await lireAnalyse(env, x.code) : null;
      if (a && (a.uid !== uid || !vivante(a))) a = null;
      const s = x.sid ? { sid: x.sid, cree: x.cree, nom: x.nom || '', info: x.info || '', carte: x.carte || '', psa: x.psa, mini: x.mini || '', seul: !!x.seul, cen: x.cen || null, def: nb(x.def), mesure: x.mesure || null, langue: x.langue || '', usure: x.seul ? usureDe(x.usure) : null } : null;
      if (!a) return s;
      const cs = a.cseul === true || a.seul === true; // « seul » : les centrages mis au vote avant le 31/12/2026
      const lien = { code: x.code, url: 'https://callitcards.com/' + x.code, cree: a.cree, nom: a.nom || '', info: a.info || '', carte: a.carte || '', pub: !!a.pub, image: !!a.image, marge: !!a.marge, psa: a.psa, appli: a.appli, recto: a.recto, verso: a.verso, ...(a.pub ? await nbAvis(env, x.code) : { avis: 0 }), seul: cs, cen: cs ? [(a.recto || a.verso).lr, (a.recto || a.verso).tb] : null, def: cs ? null : nbDefs(a), mesure: ['recto', 'verso'].flatMap(k => a[k] ? [a[k].lr, a[k].tb] : [null, null]), langue: a.langue || '', usure: cs ? usureDe(a.usure) : null };
      return s ? { ...lien, ...s } : lien;
    }));
    return json({ analyses: out.filter(Boolean), max: Math.max(MAX_GRATUIT, l.length) });
  }
  // Centrages gardés sans dire s'ils ont vu de l'usure : l'appli a regardé leurs photos (app/mes-analyses.js) et le dit ici, { vues: { <sid>: 'v' } }
  if (p === '/api/compte/usure' && m === 'PUT') {
    const t = await request.text(); let v = null; if (t.length < 5000) try { v = JSON.parse(t).vues; } catch (e) { /* illisible */ }
    if (!v || typeof v !== 'object') return json({ erreur: 'illisible' }, 400);
    await changerIndex(env, uid, l => l.map(x => x.sid && x.seul && Object.hasOwn(v, x.sid) && usureDe(v[x.sid]) != null ? { ...x, usure: v[x.sid] } : x));
    return json({ ok: true });
  }
  const d = p.match(/^\/api\/compte\/analyses\/([a-z2-9]{5})$/);
  if (d && m === 'DELETE') {
    const a = await lireAnalyse(env, d[1]);
    if (!a || a.uid !== uid) return json({ erreur: 'introuvable' }, 404);
    await retirerLien(env, d[1], uid);
    return json({ ok: true });
  }
  const sv = p.match(/^\/api\/compte\/sauvegardes\/([a-z0-9-]{6,80})$/);
  if (sv && m === 'PUT') return sauver(request, env, uid, sv[1]);
  if (sv && m === 'GET') {
    const o = await env.R2.get(cleSauve(uid, sv[1])); if (!o) return json({ erreur: 'introuvable' }, 404);
    return new Response(await o.text(), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'access-control-allow-origin': '*' } });
  }
  if (sv && m === 'DELETE') {
    const x = (await lireIndex(env, uid)).find(y => y.sid === sv[1]);
    if (x && x.code) { const a = await lireAnalyse(env, x.code); if (a && a.uid === uid) await effacerAnalyse(env, x.code); }
    await env.R2.delete(cleSauve(uid, sv[1]));
    await changerIndex(env, uid, l => l.filter(y => y.sid !== sv[1]));
    return json({ ok: true });
  }
  if (p === '/api/compte/effacer' && m === 'POST') {
    const l = await lireIndex(env, uid);
    for (const x of l.filter(x => x.code)) { const a = await lireAnalyse(env, x.code); if (!a || a.uid === uid) await effacerAnalyse(env, x.code); }
    for (let c = 1; c;) { const s = await env.R2.list({ prefix: SAUVE + uid + '/', limit: 1000 }); if (s.objects.length) await env.R2.delete(s.objects.map(o => o.key)); c = s.truncated; }
    await env.R2.delete(INDEX + uid + '.json').catch(() => {});
    await effacerPoints(env, uid); // points de participation et place dans les classements
    return json({ ok: true, n: l.length });
  }
  return json({ erreur: 'inconnu' }, 404);
}
