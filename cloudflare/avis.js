// Avis des visiteurs sur le lien court d'une analyse (idée du 29/11/2026, maquette apercus/avis-visiteurs).
// Onglet « Analyse publique » de la page du lien : les visiteurs (groupes Facebook) pointent des défauts sur les photos,
// votent « Je le vois » / « Je ne le vois pas », donnent leur note et ajustent le centrage s'ils le trouvent faux.
// Règle absolue : rien de tout ça ne touche l'analyse de l'appli. La note et le centrage des visiteurs s'affichent à part.
//
// Rangement : R2, analyses/<code>-avis/<empreinte>.json, un fichier par appareil (un avis par appareil, modifiable).
// L'empreinte vient d'un nombre tiré au hasard et gardé sur l'appareil du visiteur : rien de personnel n'est gardé.
// Chaque fichier porte la date d'effacement de l'analyse (customMetadata exp) : le ménage horaire (nettoyer) l'efface avec elle.
// Un défaut est « retenu » quand au moins 2 personnes le voient (celle qui l'a pointé compte) et plus qu'il n'y a de « non ».
// Le doute sur l'authenticité n'est montré qu'au propriétaire (avec la clé du lien), jamais au public.

import { vivante, SIGNALES } from './comptes.js';
import { lirePoints, poidsDe, rangDe, pseudos, recalculer, noterAvis, premiereFois, modifier } from './points.js';
import { garder } from './comptes.js';
import { marque, marqueDuJour, placePour } from './limites.js';
const DOSSIER = 'analyses/';
const TYPES = ['rayure', 'pli', 'tache', 'coin_blanchi', 'coin_arrondi', 'bord_blanchi', 'eclat', 'autre', 'points_blancs', 'coin_abime'];
const MAX_AVIS = 300, MAX_DEF = 8, MAX_VOTES = 80, MAX_SIGNALEMENTS = 100;
const PAR_CONNEXION = 5; // nouveaux avis sans compte, par connexion, par lien et par jour (31/12/2026)
const PAR_JOUR = 30; // et sur tous les liens réunis : personne ne remplit de points toutes les photos à la suite (01/01/2027)

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const pc = x => Number.isFinite(+x) && +x >= 0 && +x <= 100 ? Math.round(+x * 10) / 10 : null;
const texte = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n) : '';
async function empreinte(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
const mediane = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// Traits d'un centrage, en % de la photo recadrée sur la carte : gauche (bord, cadre), droite (cadre, bord), haut, bas
// La photo d'un centrage partagé montre 4 % autour de la carte : les bords peuvent y être déplacés (-4 à 104)
const bd = v => Number.isFinite(v) && v >= -4 && v <= 104 ? Math.round(v * 100) / 100 : null;
export const traits = l => Array.isArray(l) && l.length === 8 && l.every(v => typeof v === 'number' && bd(v) != null) && l[0] < l[1] && l[1] < l[2] && l[2] < l[3] && l[4] < l[5] && l[5] < l[6] && l[6] < l[7] ? l.map(bd) : null;
const face = f => f && typeof f === 'object' && pc(f.lr) != null && pc(f.tb) != null ? { lr: pc(f.lr), tb: pc(f.tb) } : null;

// Avis d'un appareil, nettoyé : ce qui n'a pas la bonne forme est simplement ignoré
function propre(d) {
  const def = (Array.isArray(d.d) ? d.d : []).slice(0, MAX_DEF).map((x, i) => x && (x.f === 'recto' || x.f === 'verso') && pc(x.x) != null && pc(x.y) != null && TYPES.includes(x.t)
    ? { i, f: x.f, x: pc(x.x), y: pc(x.y), t: x.t, a: x.t === 'autre' ? texte(x.a, 40) : '' } : null).filter(Boolean);
  const v = {}; if (d.v && typeof d.v === 'object') Object.entries(d.v).slice(0, MAX_VOTES).forEach(([k, s]) => { if (/^[a-f0-9]{6}\d$/.test(k) && (s === 1 || s === -1)) v[k] = s; });
  const n = Number.isInteger(+d.n) && +d.n >= 1 && +d.n <= 10 ? +d.n : null;
  const c = {}; ['recto', 'verso'].forEach(k => { const f = face(d.c && d.c[k]); if (f) { const l = traits(d.c[k].l); c[k] = l ? { ...f, l } : f; } });
  // Vote sur le centrage (29/12/2026) : 1 = il est juste. Une correction vaut un « non » : elle remplace le oui.
  const j = d.j === 1 && !Object.keys(c).length ? 1 : 0;
  // Défauts de l'analyse (31/12/2026), par leur place dans la liste du lien : 1 = c'en est un, -1 = non ; et : ce que c'est, selon lui
  const e = {}, et = {}; if (d.e && typeof d.e === 'object') Object.entries(d.e).slice(0, 48).forEach(([k, s]) => { if (/^([0-9]|[1-3][0-9]|4[0-7])$/.test(k) && (s === 1 || s === -1)) { e[k] = s; const y = d.et && d.et[k]; if (s === 1 && TYPES.includes(y) && y !== 'autre') et[k] = y; } });
  return { d: def, v, n, c, ...(Object.keys(e).length ? { e, et } : {}), dt: d.dt === true, ...(j ? { j } : {}) };
}

export async function lireTous(env, code, masque) {
  const keys = [];
  let cursor;
  do {
    const l = await env.R2.list({ prefix: DOSSIER + code + '-avis/', cursor, limit: 1000 });
    l.objects.forEach(o => keys.push(o.key)); cursor = l.truncated && keys.length < MAX_AVIS ? l.cursor : undefined;
  } while (cursor);
  const out = await Promise.all(keys.slice(0, MAX_AVIS).map(k => env.R2.get(k).then(o => o ? o.json() : null).catch(() => null)));
  const m = new Set(masque || []), parCompte = new Map();
  // Un compte = un avis, même depuis plusieurs appareils : le plus récent compte
  out.forEach(x => { if (x && x.u) { const y = parCompte.get(x.u); if (!y || (x.t || 0) > (y.t || 0)) parCompte.set(x.u, x); } });
  return out.filter(x => x && x.h && !m.has(x.h) && (!x.u || parCompte.get(x.u) === x));
}

/* Corrections du centrage réunies quand elles se ressemblent (29/12/2026 : « comment on voit les différentes corrections,
   si 100 personnes commentent ? ») : à 1 point près dans les deux sens (« ce sera beaucoup plus fin que ça, les corrections »). Le groupe le plus nombreux d'abord ; il montre la mesure
   du milieu et les traits de la personne qui en est la plus proche. */
const PRES = 1, GROUPES = 5;
function regrouper(avis, k, qui) {
  let l = avis.filter(a => a.c && a.c[k]).map(a => ({ ...a.c[k], a })); const g = [], n = l.length;
  const pres = (x, y) => Math.abs(x.lr - y.lr) <= PRES && Math.abs(x.tb - y.tb) <= PRES;
  while (l.length && g.length < GROUPES) {
    let mieux = []; l.forEach(x => { const v = l.filter(y => pres(x, y)); if (v.length > mieux.length) mieux = v; });
    const lr = Math.round(mediane(mieux.map(x => x.lr))), tb = Math.round(mediane(mieux.map(x => x.tb))), loin = x => Math.abs(x.lr - lr) + Math.abs(x.tb - tb);
    const m = mieux.filter(x => x.l).sort((x, y) => loin(x) - loin(y))[0];
    g.push({ lr, tb, n: mieux.length, l: m ? m.l : null, qui: listeQui(mieux.map(x => qui(x.a))) });
    l = l.filter(x => !mieux.includes(x));
  }
  return { g, reste: l.length, n };
}
const listeQui = l => ({ c: l.filter(Boolean).filter(x => x.p).sort((x, y) => y.r - x.r), m: l.filter(x => x && !x.p).length, s: l.filter(x => !x).length });

// Ce que montre l'onglet public : défauts avec leurs votes, note et centrage des visiteurs (médianes).
// proprio = true : en plus, le doute sur l'authenticité et l'empreinte de chaque avis (pour en masquer un).
// P : points des comptes (poids du vote selon le rang) ; N : pseudos publics. Les visiteurs sans compte pèsent 1.
// « qui » : les personnes qui voient ou non chaque défaut (pseudo et rang, ou simplement « sans compte » / « membre »).
export function agreger(avis, proprio, P = new Map(), N = new Map()) {
  const D = new Map(), poids = a => a.u && P.has(a.u) ? poidsDe(P.get(a.u)) : 1;
  const qui = a => a.u ? { p: N.get(a.u) || null, r: rangDe(P.get(a.u)) } : null;
  avis.forEach(a => a.d.forEach(x => D.set(a.h.slice(0, 6) + x.i, { id: a.h.slice(0, 6) + x.i, f: x.f, x: x.x, y: x.y, t: x.t, a: x.a, oui: 1, non: 0, po: poids(a), pn: 0, vo: [qui(a)], vn: [], par: a.h, quand: a.t0 || a.t || 0, q: x.q || 0 })));
  avis.forEach(a => Object.entries(a.v).forEach(([id, s]) => { const d = D.get(id); if (!d || d.par === a.h) return;
    // Un vote donné avant que le défaut ne soit posé à cette place visait un autre défaut, retiré depuis : il ne compte pas
    if (d.q && ((a.w && a.w[id]) || a.t || 0) < d.q) return;
    if (s > 0) { d.oui++; d.po += poids(a); d.vo.push(qui(a)); if (a.u) d.cu = (d.cu || 0) + 1; } else { d.non++; d.pn += poids(a); d.vn.push(qui(a)); } }));
  const defauts = [...D.values()].sort((p, q) => p.quand - q.quand).map(d => {
    // Retenu : au moins 2 voix (pondérées par le rang) qui le voient, et plus que celles qui ne le voient pas
    const o = { id: d.id, f: d.f, x: d.x, y: d.y, t: d.t, a: d.a, oui: d.oui, non: d.non, retenu: d.po >= 2 && d.po > d.pn, faux: d.non >= 2 && d.pn > d.po, cu: d.cu || 0, qui: { oui: listeQui(d.vo), non: listeQui(d.vn) } };
    if (proprio) { o.par = d.par; o.quand = d.quand; }
    return o;
  });
  const notes = avis.map(a => a.n).filter(n => n != null);
  const ctr = {}; ['recto', 'verso'].forEach(k => { const l = avis.map(a => a.c[k]).filter(Boolean); if (l.length) ctr[k] = { lr: Math.round(mediane(l.map(f => f.lr))), tb: Math.round(mediane(l.map(f => f.tb))), n: l.length, ...(({ g, reste }) => ({ g, reste }))(regrouper(avis, k, qui)) }; });
  // Avis sur les défauts de l'analyse : combien les voient ou non, et le type le plus donné. Affiché à part, jamais dans la note.
  const juges = {}; let nJ = 0; avis.forEach(a => { if (!a.e) return; nJ++; Object.entries(a.e).forEach(([k, s]) => { const o = juges[k] = juges[k] || { oui: 0, non: 0, t: {} }; if (s > 0) o.oui++; else o.non++; const y = (a.et || {})[k]; if (y) o.t[y] = (o.t[y] || 0) + 1; }); });
  const r = { personnes: avis.length, juges, nJ, note: notes.length ? Math.floor(mediane(notes)) : null, notes: notes.length, defauts, centrage: ctr, juste: { oui: avis.filter(a => a.j === 1).length, non: avis.filter(a => Object.keys(a.c || {}).length).length } };
  if (proprio) r.doute = avis.filter(a => a.dt).length;
  return r;
}

export async function lireAnalyse(env, code) {
  const o = await env.R2.get(DOSSIER + code + '.json');
  const a = o ? await o.json().catch(() => null) : null;
  return vivante(a) ? a : null;
}
export const ecrireAnalyse = (env, code, a) => env.R2.put(DOSSIER + code + '.json', JSON.stringify(a), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });

// Notification sur le téléphone du propriétaire (fonction Supabase « notifier », type « avis » que chacun peut couper
// dans ses Réglages) : un nouvel avis, au plus une fois toutes les 12 heures par analyse. Jamais d'e-mail (29/11).
// Rien ne part sans le secret SUPABASE_SERVICE_KEY du Worker ; si Firebase n'est pas prêt, notifier répond 503 : on ignore.
const NOTIF = { fr: ['Nouvel avis sur ton analyse', 'Quelqu’un a donné son avis sur {0}.'], en: ['New review on your analysis', 'Someone reviewed {0}.'], it: ['Nuovo parere sulla tua analisi', 'Qualcuno ha dato il suo parere su {0}.'], es: ['Nueva opinión sobre tu análisis', 'Alguien ha opinado sobre {0}.'], de: ['Neue Bewertung zu deiner Analyse', 'Jemand hat {0} bewertet.'] };
const CARTE = { fr: 'ta carte', en: 'your card', it: 'la tua carta', es: 'tu carta', de: 'deine Karte' };
async function prevenir(env, code, a, def = '') { // def : le défaut pointé, la notification s'ouvre dessus (01/01/2027)
  if (!env.SUPABASE_SERVICE_KEY) return;
  const k = DOSSIER + code + '-notif.json', o = await env.R2.get(k).then(x => x ? x.json() : null).catch(() => null);
  if (o && Date.now() - o.t < 12 * 3600e3) return;
  await env.R2.put(k, JSON.stringify({ t: Date.now() }), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });
  const lg = NOTIF[a.lang] ? a.lang : 'fr', [titre, texte] = NOTIF[lg];
  try {
    await fetch('https://gumeodpxjyjtkihynnsu.supabase.co/functions/v1/notifier', { method: 'POST', headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ comptes: [a.uid], type: 'avis', titre, texte: texte.replace('{0}', a.nom || CARTE[lg]), lien: `#/analyses?avis=${code}${def && '&d=' + def}` }) });
  } catch (e) { /* pas de notification : l'alerte reste dans l'appli */ }
}

const MERCI = { fr: ['Merci pour ton avis', 'Ton avis sur {0} a été utile, son propriétaire te remercie.'], en: ['Thanks for your review', 'Your review of {0} helped, its owner thanks you.'], it: ['Grazie per il tuo parere', 'Il tuo parere su {0} è stato utile, il proprietario ti ringrazia.'], es: ['Gracias por tu opinión', 'Tu opinión sobre {0} ha sido útil, su propietario te da las gracias.'], de: ['Danke für deine Bewertung', 'Deine Bewertung zu {0} war hilfreich, der Besitzer bedankt sich.'] };
const UNE = { fr: 'une carte', en: 'a card', it: 'una carta', es: 'una carta', de: 'einer Karte' };
const cleMerci = code => DOSSIER + code + '-merci.json';
async function remercier(env, code, a, x) {
  if (!env.SUPABASE_SERVICE_KEY) return;
  const lg = MERCI[a.lang] ? a.lang : 'fr', [titre, texte] = MERCI[lg];
  try {
    await fetch('https://gumeodpxjyjtkihynnsu.supabase.co/functions/v1/notifier', { method: 'POST', headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ comptes: [x.u], type: 'avis', titre, texte: texte.replace('{0}', a.nom || UNE[lg]), lien: x.d.length ? `#/defauts?lien=${code}&vis=${x.h.slice(0, 6) + x.d[0].i}` : '#/analyses' }) });
  } catch (e) { /* le merci reste noté */ }
}

// Points de tous ceux qui ont pointé un défaut sur cette analyse, recomptés après chaque avis
async function points(env, code, a) {
  try {
    const tous = await lireTous(env, code, a.masque);
    const P = await lirePoints(env, tous.map(x => x.u).filter(Boolean));
    await recalculer(env, code, a, tous, agreger(tous, true, P).defauts);
  } catch (e) { /* les points se rattraperont au prochain avis */ }
}

// Routes /api/analyse/<code>/avis (GET : lire ; POST : donner son avis), /signaler, /masquer. null si rien ne correspond.
export async function routesAvis(request, env, url, cleDe, tropDEnvois, estProprio, uidDe) {
  const m = url.pathname.match(/^\/api\/analyse\/([a-z2-9]{5})\/(avis|signaler|masquer|compte|merci)$/);
  if (!m) return null;
  const [, code, quoi] = m, meth = request.method;
  const a = await lireAnalyse(env, code);
  if (!a || !a.pub) return json({ erreur: 'introuvable' }, 404);
  // Propriétaire : la clé du lien (appareil qui l'a créé) ou son compte (« Mes analyses », sur n'importe quel appareil)
  const proprio = (!!url.searchParams.get('cle') && a.cle === await cleDe(url.searchParams.get('cle'))) || (!!estProprio && !!request.headers.get('authorization') && await estProprio(a));

  if (quoi === 'avis' && meth === 'GET') {
    if (a.sign >= 3 && !proprio) return json({ cache: true });
    const tous = await lireTous(env, code, a.masque);
    const us = tous.map(x => x.u).filter(Boolean);
    const [P, N] = await Promise.all([lirePoints(env, us), pseudos(us)]);
    const r = agreger(tous, proprio, P, N); r.marge = !!a.marge;
    const merci = await env.R2.get(cleMerci(code)).then(o => o ? o.json() : null).catch(() => null) || {};
    const app = url.searchParams.get('app');
    if (app && /^[a-z0-9]{16,40}$/.test(app)) { const h = await empreinte(app + code); const moi = tous.find(x => x.h === h); r.moi = moi ? { d: moi.d, v: moi.v, n: moi.n, c: moi.c, dt: moi.dt, j: moi.j || 0, e: moi.e || {}, et: moi.et || {}, id: h.slice(0, 6), ...(merci[moi.h.slice(0, 16)] ? { merci: 1 } : {}) } : { id: h.slice(0, 6) }; }
    // Pour le propriétaire (01/01/2027 : « est-ce que c'est une personne sans compte ? ») : qui a donné son avis, le dernier d'abord.
    // Le pseudo et le rang sont ceux que la page du lien montre déjà à tous ; « moi » : son propre avis
    if (proprio) r.gens = tous.slice().sort((x, y) => (y.t || 0) - (x.t || 0)).slice(0, 50).map(x => ({ par: x.h, t: x.t || x.t0 || 0, compte: !!x.u, p: (x.u && N.get(x.u)) || '', r: x.u ? rangDe(P.get(x.u)) : 0, d: x.d.length, ...(x.u && x.u === a.uid ? { moi: 1 } : {}), ...(merci[x.h.slice(0, 16)] ? { merci: 1 } : {}) }));
    if (proprio) { r.masques = (a.masque || []).length; r.signalements = a.sign || 0; }
    return json(r);
  }
  if (tropDEnvois && await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const brut = await request.text();
  if (brut.length > 6000) return json({ erreur: 'trop gros' }, 413);
  let d; try { d = JSON.parse(brut || '{}'); } catch (e) { return json({ erreur: 'illisible' }, 400); }
  if (!d || typeof d !== 'object') return json({ erreur: 'illisible' }, 400);

  if (quoi === 'avis' && meth === 'POST') {
    if (typeof d.app !== 'string' || !/^[a-z0-9]{16,40}$/.test(d.app)) return json({ erreur: 'appareil' }, 400);
    const h = await empreinte(d.app + code), cle = DOSSIER + code + '-avis/' + h.slice(0, 32) + '.json';
    const ancien = await env.R2.get(cle).then(o => o ? o.json() : null).catch(() => null);
    const p = propre(d);
    const vide = !p.d.length && !Object.keys(p.v).length && p.n == null && !Object.keys(p.c).length && !p.dt && !p.j && !p.e;
    if (vide) { await env.R2.delete(cle); await points(env, code, a); return json({ ok: true, id: h.slice(0, 6) }); }
    // Avec un compte CallIt! (connecté sur ce navigateur) : l'avis lui rapporte des points (cloudflare/points.js)
    // Connexion expirée ou vérification en panne : l'avis reste à son compte (sinon ses points repartaient).
    const jeton = request.headers.get('authorization');
    let u = uidDe && jeton ? await uidDe(request) : null;
    if (!u && jeton && ancien && ancien.u) u = ancien.u;
    // Sans compte : une famille ou une boutique donnent chacun leur avis, pas une connexion à elle seule pour tout un groupe.
    // Un avis déjà donné se change toujours, et un compte n'est pas concerné (un compte = un avis, voir lireTous).
    if (!u && !ancien && !await placePour(env, 'avis-' + code, await marqueDuJour(request, 'avis-' + code), h.slice(0, 5), PAR_CONNEXION)) return json({ erreur: 'connexion' }, 429);
    if (!u && !ancien && !await placePour(env, 'avis-tous', await marqueDuJour(request, 'avis-tous'), h.slice(0, 5), PAR_JOUR)) return json({ erreur: 'connexion' }, 429);
    // Date de pose de chaque défaut (gardée tant qu'il ne change pas) et date de chaque vote : une place libérée puis
    // reprise par un autre défaut ne récupère pas les votes de l'ancien.
    const t = Date.now(), vieux = ancien || {};
    p.d.forEach(x => { const o = (vieux.d || []).find(y => y.i === x.i); x.q = o && o.f === x.f && o.x === x.x && o.y === x.y && o.t === x.t ? (o.q || vieux.t0 || t) : t; });
    const w = {}; Object.keys(p.v).forEach(id => { w[id] = vieux.v && vieux.v[id] === p.v[id] ? ((vieux.w && vieux.w[id]) || vieux.t || t) : t; });
    const rec = { h, t0: vieux.t0 || t, t, ...p, w, ...(u ? { u } : {}) };
    await env.R2.put(cle, JSON.stringify(rec), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });
    if (u && vieux.u !== u) await noterAvis(env, u, cle);
    await points(env, code, a);
    const gain = u && u !== a.uid ? await premiereFois(env, u) : 0;
    if (!ancien && a.uid && u !== a.uid) await prevenir(env, code, a, p.d.length ? h.slice(0, 6) + p.d[0].i : '');
    return json({ ok: true, id: h.slice(0, 6), gain });
  }
  /* Compte créé après coup (29/12/2026). Avec la clé du lien : le lien rejoint le compte, qui sera prévenu des avis.
     Avec le numéro de l'appareil : l'avis laissé sans compte devient celui du compte, avec les points de la première fois. */
  if (quoi === 'compte' && meth === 'POST') {
    const u = uidDe ? await uidDe(request) : null; if (!u) return json({ erreur: 'compte' }, 401);
    if (url.searchParams.get('cle')) {
      if (!proprio) return json({ erreur: 'introuvable' }, 404);
      if (a.uid && a.uid !== u) return json({ erreur: 'pris' }, 409);
      if (!a.uid) { a.uid = u; a.garde = true; await ecrireAnalyse(env, code, a); await garder(env, u, code, a); }
      return json({ ok: true, garde: true });
    }
    if (typeof d.app !== 'string' || !/^[a-z0-9]{16,40}$/.test(d.app)) return json({ erreur: 'appareil' }, 400);
    const h = await empreinte(d.app + code), cle = DOSSIER + code + '-avis/' + h.slice(0, 32) + '.json';
    const x = await env.R2.get(cle).then(o => o ? o.json() : null).catch(() => null);
    if (!x) return json({ erreur: 'introuvable' }, 404);
    if (x.u && x.u !== u) return json({ erreur: 'pris' }, 409);
    if (!x.u) { x.u = u; await env.R2.put(cle, JSON.stringify(x), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } }); await noterAvis(env, u, cle); await points(env, code, a); }
    return json({ ok: true, gain: u !== a.uid ? await premiereFois(env, u) : 0 });
  }
  /* « Remercier » (01/01/2027) : un merci tout prêt, attaché à l'avis, une fois par personne. Pas de texte libre : les messages privés
     restent réservés aux abonnés mutuels. Avec un compte, la personne a une notification (type « avis », qu'elle peut couper) ; sans
     compte, elle le voit en rouvrant la page du lien. */
  if (quoi === 'merci' && meth === 'POST') {
    if (!proprio) return json({ erreur: 'introuvable' }, 404);
    const x = typeof d.par === 'string' && /^[a-f0-9]{64}$/.test(d.par) ? (await lireTous(env, code, a.masque)).find(y => y.h === d.par) : null;
    if (!x || (x.u && x.u === a.uid)) return json({ erreur: 'introuvable' }, 404);
    const k = x.h.slice(0, 16); let neuf = false;
    const v = await modifier(env, cleMerci(code), m => { neuf = !(m && m[k]); return neuf ? { ...(m || {}), [k]: Date.now() } : undefined; }, a.exp);
    if (neuf && !v) return json({ erreur: 'occupé' }, 503);
    if (neuf && x.u) await remercier(env, code, a, x);
    return json({ ok: true, compte: !!x.u });
  }
  // Un signalement par visiteur et par lien (06/12/2026). La connexion et l'appareil laissent chacun une marque courte
  // dans l'analyse (cloudflare/limites.js : ni l'adresse ni le numéro de l'appareil ne sont gardés). Si l'une des deux
  // y est déjà, la réponse est la même mais le signalement ne compte pas une 2e fois.
  if (quoi === 'signaler' && meth === 'POST') {
    const marques = [await marque(request, 'signalement|' + code)];
    if (typeof d.app === 'string' && /^[a-z0-9]{16,40}$/.test(d.app)) marques.push('a' + (await empreinte('signalement|' + d.app + code)).slice(0, 6));
    const vues = Array.isArray(a.sigs) ? a.sigs : [];
    if (!marques.some(x => vues.includes(x)) && (a.signImg || 0) < MAX_SIGNALEMENTS) {
      await env.R2.put(SIGNALES + code, ''); // l'équipe est prévenue (cloudflare/equipe.js)
      a.sigs = [...vues, ...marques];
      a.sign = (a.sign || 0) + 1; a.signImg = (a.signImg || 0) + 1;
      await ecrireAnalyse(env, code, a);
    }
    return json({ ok: true });
  }
  if (quoi === 'masquer' && meth === 'POST') {
    if (!proprio) return json({ erreur: 'introuvable' }, 404);
    if (typeof d.par === 'string' && /^[a-f0-9]{64}$/.test(d.par)) { const s = new Set(a.masque || []); if (d.annuler) s.delete(d.par); else s.add(d.par); a.masque = [...s].slice(-200); }
    if (d.signalements === 0) a.sign = 0; // le propriétaire a regardé : l'onglet public revient
    await ecrireAnalyse(env, code, a); await points(env, code, a); return json({ ok: true });
  }
  return json({ erreur: 'inconnu' }, 404);
}

// Textes de l'onglet public, dans les 5 langues de la page
export const TA = {
  fr: { mercP: "Le propriétaire de la carte te remercie pour ton avis", dQ: "Ces défauts te paraissent justes ?", dO: "Oui, ils sont justes", dN: "Non, je vérifie", dP: "Pointer un défaut", dV: "Pointés par les visiteurs", dA: "{0} personnes ont donné leur avis", dA1: "1 personne a donné son avis", dA0: "Pas encore d’avis sur ces défauts.", vOk: "Tu as validé ce centrage", vZ: "Agrandir la photo", vMoins: "Dézoomer", vPlus: "Zoomer", v1: "Ce centrage te paraît juste ?", v0: "Tu es la première personne à donner ton avis.", vOui: "{0} personnes sur {1} disent oui", vOui1: "1 personne sur {1} dit oui", vO: "Oui, il est juste", vN: "Non, je l’ajuste", vM: "Merci, ton avis compte", vCh: "Changer d’avis", vCpt: "Garde ton avis avec un compte gratuit :", vCptS: "{0} points de grader pour ta première participation, et {1} analyses rapides offertes chaque mois.", vCr: "Créer mon compte", vMes: "Mesure partagée", vTaM: "Ta mesure", vP: "{0} personnes", vP1: "1 personne", vAu: "{0} autres corrections", vAu1: "1 autre correction", vRep: "Reprendre ces traits", vCo: "{0} corrections", vCo1: "1 correction", vPl: "Première participation : +{0} points", vDef: "Pointer un défaut", vAtt: "Pas encore d’avis sur ce centrage.", ctg: "Centrage", quiC: "Qui a corrigé ainsi ?", classer: "Classement", qui: "Voir qui", quiT: "Qui le voit ?", sans: "{0} visiteurs sans compte", sans1: "Un visiteur sans compte", membres: "{0} membres sans pseudo", membre1: "Un membre sans pseudo", personne: "Personne pour l’instant.", tonOeil: "Ton œil", pts: "{0} points", ptsMois: "{0} ce mois", classement: "Classement du mois", gagner: "Avec ton compte CallIt!, chaque défaut que tu pointes et que d’autres confirment te rapporte des points.", connecter: "Se connecter", videC: "Personne encore ce mois-ci. Pointe un défaut pour entrer dans le classement.", place: "{0}e", fermer: "Fermer", rangs: ["Débutant", "Apprenti", "Œil de lynx", "Œil d’or", "Loupe d’argent", "Loupe d’or", "Fin connaisseur", "Maître Grader", "Empereur du Grade", "Dark Grader"], pub: 'Analyse publique', app: 'Analyse CallIt!', avisDe: 'Avis de {0} personnes', avisDe1: 'Avis d’une personne', aucun: 'Pas encore d’avis. Tu vois un défaut ? Montre-le sur la photo.', auMieux: 'au mieux', retenus: '{0} défauts retenus', retenu1: '1 défaut retenu', ctr: 'Centrage {0} ({1} avis)', pointer: 'Pointer un défaut', touche: 'Touche la carte là où est le défaut', annuler: 'Annuler', quoi: 'Qu’est-ce que c’est ?', precise: 'Précise', taNote: 'Ta note (facultatif) :', envoyer: 'Envoyer', unAvis: 'Un avis par personne.', voit: 'Je le vois', voitPas: 'Je ne le vois pas', pasRetenu: 'Pas encore retenu', ajCtr: 'Ajuster le centrage', ctrT: 'Ton centrage', ctrAide: 'Bleu : bord de la carte · Vert : début du dessin', cotes: ['Gauche', 'Haut', 'Droite', 'Bas'], plus: ['Déplacer le trait vers l’arrière', 'Déplacer le trait vers l’avant'], ctrAideB: 'Blanc : bord de la carte · Vert : début du dessin', ctrApp: 'Appli', doute: 'Doute sur l’authenticité', douteS: 'Seul le propriétaire le voit.', douteOn: 'Doute envoyé au propriétaire', signaler: 'Signaler', signale: 'Merci, c’est noté.', merci: 'Merci, ton avis est envoyé.', erreur: 'Envoi impossible, réessaie.', plein: 'Trop d’avis depuis cette connexion aujourd’hui. Connecte-toi pour donner le tien.', cache: 'Avis masqués le temps que le propriétaire regarde.', legende: '✓ Je le vois · ✕ Je ne le vois pas', retirer: 'Retirer', sombre: 'Mode sombre', clair: 'Mode clair', partie: { coins: 'Coins', bords: 'Bords', surface: 'Surface' },
    types: { points_blancs: 'Points blancs', coin_abime: 'Coin abîmé', rayure: 'Rayure', pli: 'Pli', tache: 'Tache', coin_blanchi: 'Coin blanchi', coin_arrondi: 'Coin arrondi', bord_blanchi: 'Bord blanchi', eclat: 'Éclat au bord', autre: 'Autre' } },
  en: { mercP: "The card's owner thanks you for your review", dQ: "Do these flaws look right?", dO: "Yes, they’re right", dN: "No, let me check", dP: "Point out a flaw", dV: "Pointed out by visitors", dA: "{0} people gave their opinion", dA1: "1 person gave their opinion", dA0: "No opinion on these flaws yet.", vOk: "You confirmed this centering", vZ: "Enlarge the photo", vMoins: "Zoom out", vPlus: "Zoom in", v1: "Does this centering look right?", v0: "You are the first to give an opinion.", vOui: "{0} out of {1} people say yes", vOui1: "1 out of {1} people says yes", vO: "Yes, it’s right", vN: "No, let me adjust it", vM: "Thanks, your opinion counts", vCh: "Change my answer", vCpt: "Keep your opinion with a free account:", vCptS: "{0} grader points for your first contribution, and {1} free quick analyses every month.", vCr: "Create my account", vMes: "Shared measurement", vTaM: "Your measurement", vP: "{0} people", vP1: "1 person", vAu: "{0} other corrections", vAu1: "1 other correction", vRep: "Use these lines", vCo: "{0} corrections", vCo1: "1 correction", vPl: "First contribution: +{0} points", vDef: "Point out a defect", vAtt: "No opinion on this centering yet.", ctg: "Centering", quiC: "Who corrected it this way?", classer: "Ranking", qui: "See who", quiT: "Who sees it?", sans: "{0} visitors without an account", sans1: "One visitor without an account", membres: "{0} members without a nickname", membre1: "One member without a nickname", personne: "Nobody yet.", tonOeil: "Your eye", pts: "{0} points", ptsMois: "{0} this month", classement: "This month’s ranking", gagner: "With your CallIt! account, every defect you point out that others confirm earns you points.", connecter: "Sign in", videC: "Nobody yet this month. Point out a defect to enter the ranking.", place: "#{0}", fermer: "Close", rangs: ["Beginner", "Apprentice", "Lynx Eye", "Golden Eye", "Silver Loupe", "Golden Loupe", "Connoisseur", "Master Grader", "Grade Emperor", "Dark Grader"], pub: 'Public analysis', app: 'CallIt! analysis', avisDe: 'Opinion of {0} people', avisDe1: 'Opinion of one person', aucun: 'No opinions yet. See a defect? Show it on the photo.', auMieux: 'at best', retenus: '{0} defects agreed', retenu1: '1 defect agreed', ctr: 'Centering {0} ({1} opinions)', pointer: 'Point out a defect', touche: 'Tap the card where the defect is', annuler: 'Cancel', quoi: 'What is it?', precise: 'Specify', taNote: 'Your grade (optional):', envoyer: 'Send', unAvis: 'One opinion per person.', voit: 'I see it', voitPas: 'I don’t see it', pasRetenu: 'Not agreed yet', ajCtr: 'Adjust the centering', ctrT: 'Your centering', ctrAide: 'Blue: card edge · Green: start of the artwork', cotes: ['Left', 'Top', 'Right', 'Bottom'], plus: ['Move the line back', 'Move the line forward'], ctrAideB: 'White: card edge · Green: start of the artwork', ctrApp: 'App', doute: 'Doubt about authenticity', douteS: 'Only the owner sees it.', douteOn: 'Doubt sent to the owner', signaler: 'Report', signale: 'Thanks, noted.', merci: 'Thanks, your opinion is sent.', erreur: 'Could not send, try again.', plein: 'Too many opinions from this connection today. Sign in to give yours.', cache: 'Opinions hidden while the owner takes a look.', legende: '✓ I see it · ✕ I don’t see it', retirer: 'Remove', sombre: 'Dark mode', clair: 'Light mode', partie: { coins: 'Corners', bords: 'Edges', surface: 'Surface' },
    types: { points_blancs: 'White spots', coin_abime: 'Damaged corner', rayure: 'Scratch', pli: 'Crease', tache: 'Stain', coin_blanchi: 'Whitened corner', coin_arrondi: 'Rounded corner', bord_blanchi: 'Whitened edge', eclat: 'Edge chip', autre: 'Other' } },
  it: { mercP: "Il proprietario della carta ti ringrazia per il parere", dQ: "Questi difetti ti sembrano giusti?", dO: "Sì, sono giusti", dN: "No, controllo", dP: "Segnala un difetto", dV: "Segnalati dai visitatori", dA: "{0} persone hanno dato il loro parere", dA1: "1 persona ha dato il suo parere", dA0: "Ancora nessun parere su questi difetti.", vOk: "Hai confermato questa centratura", vZ: "Ingrandisci la foto", vMoins: "Riduci", vPlus: "Ingrandisci", v1: "Questa centratura ti sembra giusta?", v0: "Sei la prima persona a dare un parere.", vOui: "{0} persone su {1} dicono sì", vOui1: "1 persona su {1} dice sì", vO: "Sì, è giusta", vN: "No, la correggo", vM: "Grazie, il tuo parere conta", vCh: "Cambia risposta", vCpt: "Conserva il tuo parere con un account gratuito:", vCptS: "{0} punti grader per la prima partecipazione e {1} analisi rapide gratis ogni mese.", vCr: "Crea il mio account", vMes: "Misura condivisa", vTaM: "La tua misura", vP: "{0} persone", vP1: "1 persona", vAu: "{0} altre correzioni", vAu1: "1 altra correzione", vRep: "Usa queste linee", vCo: "{0} correzioni", vCo1: "1 correzione", vPl: "Prima partecipazione: +{0} punti", vDef: "Segnala un difetto", vAtt: "Ancora nessun parere su questa centratura.", ctg: "Centratura", quiC: "Chi ha corretto così?", classer: "Classifica", qui: "Vedi chi", quiT: "Chi lo vede?", sans: "{0} visitatori senza account", sans1: "Un visitatore senza account", membres: "{0} membri senza nickname", membre1: "Un membro senza nickname", personne: "Ancora nessuno.", tonOeil: "Il tuo occhio", pts: "{0} punti", ptsMois: "{0} questo mese", classement: "Classifica del mese", gagner: "Con il tuo account CallIt!, ogni difetto che segnali e che altri confermano ti fa guadagnare punti.", connecter: "Accedi", videC: "Ancora nessuno questo mese. Segnala un difetto per entrare in classifica.", place: "{0}°", fermer: "Chiudi", rangs: ["Principiante", "Apprendista", "Occhio di lince", "Occhio d’oro", "Lente d’argento", "Lente d’oro", "Fine intenditore", "Maestro Grader", "Imperatore del Grado", "Dark Grader"], pub: 'Analisi pubblica', app: 'Analisi CallIt!', avisDe: 'Parere di {0} persone', avisDe1: 'Parere di una persona', aucun: 'Ancora nessun parere. Vedi un difetto? Mostralo sulla foto.', auMieux: 'al massimo', retenus: '{0} difetti confermati', retenu1: '1 difetto confermato', ctr: 'Centratura {0} ({1} pareri)', pointer: 'Segnala un difetto', touche: 'Tocca la carta dove c’è il difetto', annuler: 'Annulla', quoi: 'Che cos’è?', precise: 'Specifica', taNote: 'Il tuo voto (facoltativo):', envoyer: 'Invia', unAvis: 'Un parere a persona.', voit: 'Lo vedo', voitPas: 'Non lo vedo', pasRetenu: 'Non ancora confermato', ajCtr: 'Regola la centratura', ctrT: 'La tua centratura', ctrAide: 'Blu: bordo della carta · Verde: inizio del disegno', cotes: ['Sinistra', 'Alto', 'Destra', 'Basso'], plus: ['Sposta la linea indietro', 'Sposta la linea avanti'], ctrAideB: 'Bianco: bordo della carta · Verde: inizio del disegno', ctrApp: 'App', doute: 'Dubbio sull’autenticità', douteS: 'Lo vede solo il proprietario.', douteOn: 'Dubbio inviato al proprietario', signaler: 'Segnala', signale: 'Grazie, ricevuto.', merci: 'Grazie, il tuo parere è inviato.', erreur: 'Invio non riuscito, riprova.', plein: 'Troppi pareri da questa connessione oggi. Accedi per dare il tuo.', cache: 'Pareri nascosti finché il proprietario non controlla.', legende: '✓ Lo vedo · ✕ Non lo vedo', retirer: 'Togli', sombre: 'Modalità scura', clair: 'Modalità chiara', partie: { coins: 'Angoli', bords: 'Bordi', surface: 'Superficie' },
    types: { points_blancs: 'Punti bianchi', coin_abime: 'Angolo rovinato', rayure: 'Graffio', pli: 'Piega', tache: 'Macchia', coin_blanchi: 'Angolo sbiancato', coin_arrondi: 'Angolo arrotondato', bord_blanchi: 'Bordo sbiancato', eclat: 'Scheggiatura sul bordo', autre: 'Altro' } },
  es: { mercP: "El propietario de la carta te da las gracias por tu opinión", dQ: "¿Estos defectos te parecen correctos?", dO: "Sí, son correctos", dN: "No, los reviso", dP: "Señalar un defecto", dV: "Señalados por los visitantes", dA: "{0} personas han opinado", dA1: "1 persona ha opinado", dA0: "Aún no hay opiniones sobre estos defectos.", vOk: "Has confirmado este centrado", vZ: "Ampliar la foto", vMoins: "Alejar", vPlus: "Acercar", v1: "¿Este centrado te parece correcto?", v0: "Eres la primera persona en opinar.", vOui: "{0} de {1} personas dicen que sí", vOui1: "1 de {1} personas dice que sí", vO: "Sí, es correcto", vN: "No, lo ajusto", vM: "Gracias, tu opinión cuenta", vCh: "Cambiar mi respuesta", vCpt: "Guarda tu opinión con una cuenta gratuita:", vCptS: "{0} puntos de grader por tu primera participación y {1} análisis rápidos gratis cada mes.", vCr: "Crear mi cuenta", vMes: "Medida compartida", vTaM: "Tu medida", vP: "{0} personas", vP1: "1 persona", vAu: "{0} correcciones más", vAu1: "1 corrección más", vRep: "Usar estas líneas", vCo: "{0} correcciones", vCo1: "1 corrección", vPl: "Primera participación: +{0} puntos", vDef: "Señalar un defecto", vAtt: "Aún no hay opiniones sobre este centrado.", ctg: "Centrado", quiC: "¿Quién lo ha corregido así?", classer: "Clasificación", qui: "Ver quién", quiT: "¿Quién lo ve?", sans: "{0} visitantes sin cuenta", sans1: "Un visitante sin cuenta", membres: "{0} miembros sin apodo", membre1: "Un miembro sin apodo", personne: "Nadie por ahora.", tonOeil: "Tu ojo", pts: "{0} puntos", ptsMois: "{0} este mes", classement: "Clasificación del mes", gagner: "Con tu cuenta CallIt!, cada defecto que señalas y que otros confirman te da puntos.", connecter: "Iniciar sesión", videC: "Nadie todavía este mes. Señala un defecto para entrar en la clasificación.", place: "{0}.º", fermer: "Cerrar", rangs: ["Principiante", "Aprendiz", "Ojo de lince", "Ojo de oro", "Lupa de plata", "Lupa de oro", "Gran conocedor", "Maestro Grader", "Emperador del Grado", "Dark Grader"], pub: 'Análisis público', app: 'Análisis CallIt!', avisDe: 'Opinión de {0} personas', avisDe1: 'Opinión de una persona', aucun: 'Aún no hay opiniones. ¿Ves un defecto? Muéstralo en la foto.', auMieux: 'como máximo', retenus: '{0} defectos confirmados', retenu1: '1 defecto confirmado', ctr: 'Centrado {0} ({1} opiniones)', pointer: 'Señalar un defecto', touche: 'Toca la carta donde está el defecto', annuler: 'Cancelar', quoi: '¿Qué es?', precise: 'Precisa', taNote: 'Tu nota (opcional):', envoyer: 'Enviar', unAvis: 'Una opinión por persona.', voit: 'Lo veo', voitPas: 'No lo veo', pasRetenu: 'Aún no confirmado', ajCtr: 'Ajustar el centrado', ctrT: 'Tu centrado', ctrAide: 'Azul: borde de la carta · Verde: inicio del dibujo', cotes: ['Izquierda', 'Arriba', 'Derecha', 'Abajo'], plus: ['Mover la línea hacia atrás', 'Mover la línea hacia delante'], ctrAideB: 'Blanco: borde de la carta · Verde: inicio del dibujo', ctrApp: 'App', doute: 'Duda sobre la autenticidad', douteS: 'Solo lo ve el propietario.', douteOn: 'Duda enviada al propietario', signaler: 'Denunciar', signale: 'Gracias, anotado.', merci: 'Gracias, tu opinión se ha enviado.', erreur: 'No se pudo enviar, inténtalo de nuevo.', plein: 'Demasiadas opiniones desde esta conexión hoy. Inicia sesión para dar la tuya.', cache: 'Opiniones ocultas mientras el propietario las revisa.', legende: '✓ Lo veo · ✕ No lo veo', retirer: 'Quitar', sombre: 'Modo oscuro', clair: 'Modo claro', partie: { coins: 'Esquinas', bords: 'Bordes', surface: 'Superficie' },
    types: { points_blancs: 'Puntos blancos', coin_abime: 'Esquina dañada', rayure: 'Rayón', pli: 'Pliegue', tache: 'Mancha', coin_blanchi: 'Esquina blanqueada', coin_arrondi: 'Esquina redondeada', bord_blanchi: 'Borde blanqueado', eclat: 'Astilla en el borde', autre: 'Otro' } },
  de: { mercP: "Der Besitzer der Karte dankt dir für deine Bewertung", dQ: "Stimmen diese Mängel?", dO: "Ja, sie stimmen", dN: "Nein, ich prüfe", dP: "Mangel zeigen", dV: "Von Besuchern gezeigt", dA: "{0} Personen haben ihre Meinung abgegeben", dA1: "1 Person hat ihre Meinung abgegeben", dA0: "Noch keine Meinung zu diesen Mängeln.", vOk: "Du hast diese Zentrierung bestätigt", vZ: "Foto vergrößern", vMoins: "Verkleinern", vPlus: "Vergrößern", v1: "Stimmt diese Zentrierung?", v0: "Du gibst die erste Meinung ab.", vOui: "{0} von {1} Personen sagen ja", vOui1: "1 von {1} Personen sagt ja", vO: "Ja, sie stimmt", vN: "Nein, anpassen", vM: "Danke, deine Meinung zählt", vCh: "Antwort ändern", vCpt: "Behalte deine Meinung mit einem kostenlosen Konto:", vCptS: "{0} Grader-Punkte für deinen ersten Beitrag und jeden Monat {1} kostenlose Schnellanalysen.", vCr: "Konto erstellen", vMes: "Geteilte Messung", vTaM: "Deine Messung", vP: "{0} Personen", vP1: "1 Person", vAu: "{0} weitere Korrekturen", vAu1: "1 weitere Korrektur", vRep: "Diese Linien übernehmen", vCo: "{0} Korrekturen", vCo1: "1 Korrektur", vPl: "Erster Beitrag: +{0} Punkte", vDef: "Mangel zeigen", vAtt: "Noch keine Meinung zu dieser Zentrierung.", ctg: "Zentrierung", quiC: "Wer hat so korrigiert?", classer: "Rangliste", qui: "Wer?", quiT: "Wer sieht es?", sans: "{0} Besucher ohne Konto", sans1: "Ein Besucher ohne Konto", membres: "{0} Mitglieder ohne Spitznamen", membre1: "Ein Mitglied ohne Spitznamen", personne: "Noch niemand.", tonOeil: "Dein Auge", pts: "{0} Punkte", ptsMois: "{0} diesen Monat", classement: "Rangliste des Monats", gagner: "Mit deinem CallIt!-Konto bringt dir jeder Mangel, den du zeigst und den andere bestätigen, Punkte.", connecter: "Anmelden", videC: "Diesen Monat noch niemand. Zeig einen Mangel, um in die Rangliste zu kommen.", place: "Platz {0}", fermer: "Schließen", rangs: ["Anfänger", "Lehrling", "Luchsauge", "Goldauge", "Silberlupe", "Goldlupe", "Kenner", "Meister-Grader", "Kaiser des Grades", "Dark Grader"], pub: 'Öffentliche Analyse', app: 'CallIt!-Analyse', avisDe: 'Meinung von {0} Personen', avisDe1: 'Meinung einer Person', aucun: 'Noch keine Meinungen. Siehst du einen Mangel? Zeig ihn auf dem Foto.', auMieux: 'höchstens', retenus: '{0} Mängel bestätigt', retenu1: '1 Mangel bestätigt', ctr: 'Zentrierung {0} ({1} Meinungen)', pointer: 'Mangel zeigen', touche: 'Tippe auf die Stelle mit dem Mangel', annuler: 'Abbrechen', quoi: 'Was ist es?', precise: 'Genauer', taNote: 'Deine Note (freiwillig):', envoyer: 'Senden', unAvis: 'Eine Meinung pro Person.', voit: 'Sehe ich', voitPas: 'Sehe ich nicht', pasRetenu: 'Noch nicht bestätigt', ajCtr: 'Zentrierung anpassen', ctrT: 'Deine Zentrierung', ctrAide: 'Blau: Kartenrand · Grün: Beginn des Bildes', cotes: ['Links', 'Oben', 'Rechts', 'Unten'], plus: ['Linie zurück verschieben', 'Linie vor verschieben'], ctrAideB: 'Weiß: Kartenrand · Grün: Beginn des Bildes', ctrApp: 'App', doute: 'Zweifel an der Echtheit', douteS: 'Nur der Besitzer sieht es.', douteOn: 'Zweifel an den Besitzer gesendet', signaler: 'Melden', signale: 'Danke, notiert.', merci: 'Danke, deine Meinung ist gesendet.', erreur: 'Senden fehlgeschlagen, versuch es noch einmal.', plein: 'Heute zu viele Meinungen über diese Verbindung. Melde dich an, um deine abzugeben.', cache: 'Meinungen ausgeblendet, bis der Besitzer nachsieht.', legende: '✓ Sehe ich · ✕ Sehe ich nicht', retirer: 'Entfernen', sombre: 'Dunkler Modus', clair: 'Heller Modus', partie: { coins: 'Ecken', bords: 'Kanten', surface: 'Oberfläche' },
    types: { points_blancs: 'Weiße Punkte', coin_abime: 'Beschädigte Ecke', rayure: 'Kratzer', pli: 'Knick', tache: 'Fleck', coin_blanchi: 'Weiße Ecke', coin_arrondi: 'Runde Ecke', bord_blanchi: 'Weiße Kante', eclat: 'Kantenausbruch', autre: 'Sonstiges' } }
};
