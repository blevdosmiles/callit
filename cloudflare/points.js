// Points de participation, rangs et classement du mois (29/11/2026, étape 2c de l'avis des visiteurs).
// Règles validées : seuls les comptes gagnent des points (les visiteurs sans compte votent quand même) ;
// +1 par défaut pointé puis retenu par les autres, −1 s'il est jugé faux par la majorité, 0 pour un simple vote ;
// le propriétaire de l'analyse ne gagne rien sur sa propre carte. Plus le rang est haut, plus le vote pèse.
// 10 rangs (ordre choisi le 29/11, 15 h 21 UTC) ; Dark Grader demande en plus 90 % de justesse et 20 notes confirmées
// par une vraie gradation (pas encore mesurable : personne ne l'a pour l'instant, on ne l'invente pas).
// Classement du mois : les points gagnés dans le mois, remis à zéro chaque 1er. Les crédits de scan offerts seront
// branchés sur ce compteur quand ils existeront (fil « crédits de scan et parrainage »).
// Rangement (R2) : points/<compte>.json, classement/<AAAA-MM>.json, analyses/<code>-pts.json (ce que chaque compte a
// gagné sur cette analyse, pour n'ajouter que la différence à chaque nouvel avis).
const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
const DOSSIER = 'analyses/', PTS = 'points/', CLA = 'classement/';
export const RANGS = [[0, 1], [10, 1], [30, 1.2], [60, 1.4], [120, 1.6], [250, 1.8], [500, 2], [1000, 2.4], [2000, 2.7], [4000, 3]];
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const ecrire = (env, k, o, exp) => env.R2.put(k, JSON.stringify(o), { httpMetadata: { contentType: 'application/json' }, customMetadata: exp ? { exp: String(exp) } : undefined });
const lireJ = (env, k) => env.R2.get(k).then(o => o ? o.json() : null).catch(() => null);
export const moisDe = t => new Date(t).toISOString().slice(0, 7);
// Lire, changer, écrire sans perdre le changement d'un autre arrivé en même temps : l'écriture ne passe que si le
// fichier n'a pas bougé depuis sa lecture, sinon on relit et on recommence (même principe que cloudflare/limites.js).
// change(valeur ou null) rend la nouvelle valeur, ou undefined pour ne rien écrire. Rend ce que change a rendu.
export async function modifier(env, k, change, exp) {
  for (let essai = 0; essai < 8; essai++) {
    if (essai) await new Promise(r => setTimeout(r, Math.random() * 20 * essai));
    const o = await env.R2.get(k).catch(() => null);
    const v = await change(o ? await o.json().catch(() => null) : null);
    if (v === undefined) return v;
    const ecrit = await env.R2.put(k, JSON.stringify(v), { httpMetadata: { contentType: 'application/json' }, customMetadata: exp ? { exp: String(exp) } : undefined, onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) });
    if (ecrit) return v;
  }
  return undefined;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rangDe(p) {
  const t = Math.max(0, (p && p.t) || 0);
  let i = RANGS.length - 1; while (i > 0 && t < RANGS[i][0]) i--;
  if (i === 9) { const ok = p.ok || 0, ko = p.ko || 0; if (!(ok + ko && ok / (ok + ko) >= 0.9 && (p.vraies || 0) >= 20)) i = 8; }
  return i;
}
export const poidsDe = p => RANGS[rangDe(p)][1];

export async function lirePoints(env, uids) {
  const m = new Map();
  await Promise.all([...new Set(uids)].filter(Boolean).map(async u => m.set(u, (await lireJ(env, PTS + u + '.json')) || { t: 0, m: {}, ok: 0, ko: 0 })));
  return m;
}
// Pseudos publics des Salles (sl_profils, lisibles par tous) ; sans pseudo, la personne reste « membre » sans nom
export async function pseudos(uids) {
  const l = [...new Set(uids)].filter(u => UUID.test(u)).slice(0, 200), m = new Map();
  if (!l.length) return m;
  try {
    const r = await fetch(`${SUPA.url}/rest/v1/sl_profils?select=user_id,pseudo&user_id=in.(${l.join(',')})`, { headers: { apikey: SUPA.key, authorization: 'Bearer ' + SUPA.key } });
    if (r.ok) (await r.json()).forEach(x => m.set(x.user_id, x.pseudo));
  } catch (e) { /* sans pseudos : les noms restent masqués */ }
  return m;
}

// Après un avis : ce que chaque compte gagne sur cette analyse, et la différence ajoutée à son total et au classement
export async function recalculer(env, code, a, avis, defauts) {
  const auteur = new Map(avis.map(x => [x.h, x.u]));
  const neuf = {};
  defauts.forEach(d => {
    const u = auteur.get(d.par); if (!u || u === a.uid) return;
    const o = neuf[u] = neuf[u] || { p: 0, ok: 0, ko: 0, okc: 0 };
    // okc : retenu avec au moins un autre compte qui le voit (plus dur à truquer : base des futurs crédits de scan)
    if (d.retenu) { o.ok++; o.p++; if (d.cu) o.okc++; } else if (d.faux) { o.ko++; o.p--; }
  });
  // D'abord la fiche de l'analyse (ce que chacun y a gagné) : c'est elle qui donne la différence à ajouter, et une seule
  // des demandes arrivées ensemble peut l'écrire à partir d'un même état. Les points ne sont donc pas comptés deux fois.
  const mois = moisDe(Date.now());
  let diffs = [];
  const ecrit = await modifier(env, DOSSIER + code + '-pts.json', v => {
    const vieux = v || {}, comptes = new Set([...Object.keys(neuf), ...Object.keys(vieux)]);
    diffs = [...comptes].map(u => { const n = neuf[u] || {}, w = vieux[u] || {}, d = k => (n[k] || 0) - (w[k] || 0); return [u, d('p'), d('ok'), d('ko'), d('okc')]; }).filter(x => x[1] || x[2] || x[3] || x[4]);
    return diffs.length ? neuf : undefined;
  }, a.garde ? null : a.exp);
  if (!ecrit || !diffs.length) return;
  for (const [u, dp, dok, dko, dokc] of diffs) {
    await modifier(env, PTS + u + '.json', v => {
      const p = v || { t: 0, m: {}, ok: 0, ko: 0 };
      p.t = (p.t || 0) + dp; p.ok = Math.max(0, (p.ok || 0) + dok); p.ko = Math.max(0, (p.ko || 0) + dko);
      p.m = p.m || {}; p.m[mois] = (p.m[mois] || 0) + dp;
      p.c = p.c || {}; p.c[mois] = Math.max(0, (p.c[mois] || 0) + dokc); // défauts confirmés par d'autres comptes, ce mois
      Object.keys(p.c).sort().slice(0, -13).forEach(k => delete p.c[k]);
      Object.keys(p.m).sort().slice(0, -13).forEach(k => delete p.m[k]); // un an de mois suffit
      return p;
    });
  }
  await modifier(env, CLA + mois + '.json', v => {
    const cla = v || {};
    for (const [u, dp] of diffs) { cla[u] = (cla[u] || 0) + dp; if (!cla[u]) delete cla[u]; }
    return cla;
  });
}

/* Première participation (idée du 29/12/2026, chiffres validés le même soir) : 10 points, une seule fois par compte, au
   premier avis donné sur la carte de quelqu'un d'autre. Hors classement du mois (ses 3 premiers gagnent des crédits). */
export const PREMIERE = 10;
export async function premiereFois(env, uid) {
  if (!UUID.test(uid)) return 0;
  let gain = 0;
  try { const v = await modifier(env, PTS + uid + '.json', p => { gain = 0; if (p && p.pr) return undefined; gain = PREMIERE; const x = p || { t: 0, m: {}, ok: 0, ko: 0 }; x.t = (x.t || 0) + PREMIERE; x.pr = 1; return x; }); return v ? gain : 0; } catch (e) { return 0; }
}

// Où chaque compte a laissé un avis (avis-de/<compte>.json : les 1 000 derniers fichiers), pour pouvoir les effacer
// avec le compte sans parcourir toutes les analyses.
const AVIS_DE = 'avis-de/';
export async function noterAvis(env, uid, cle) {
  if (!UUID.test(uid)) return;
  try { await modifier(env, AVIS_DE + uid + '.json', v => { const l = Array.isArray(v) ? v : []; return l.includes(cle) ? undefined : [...l, cle].slice(-1000); }); } catch (e) { /* sans cette note, l'avis reste simplement anonyme à l'effacement */ }
}

// Effacement du compte : ses points, sa place dans tous les classements et les avis qu'il a laissés
export async function effacerPoints(env, uid) {
  await env.R2.delete(PTS + uid + '.json').catch(() => {});
  await env.R2.delete(QUIZ + uid + '.json').catch(() => {});
  const l = await env.R2.list({ prefix: CLA, limit: 1000 }).catch(() => ({ objects: [] }));
  for (const o of l.objects) await modifier(env, o.key, c => { if (!c || !(uid in c)) return undefined; delete c[uid]; return c; });
  // Ses avis sur les analyses des autres
  const avis = (await lireJ(env, AVIS_DE + uid + '.json')) || [];
  const cles = (Array.isArray(avis) ? avis : []).filter(k => typeof k === 'string' && /^analyses\/[a-z2-9]{5}-avis\/[a-f0-9]{32}\.json$/.test(k));
  if (cles.length) await env.R2.delete(cles).catch(() => {});
  await env.R2.delete(AVIS_DE + uid + '.json').catch(() => {});
}

// ---------- Quiz : niveaux de connaissance et points de grader (demande du 13/12/2026) ----------
// 5 niveaux par jeu ; 7/10 = 1 étoile (le niveau suivant s'ouvre), 9/10 = 2, 10/10 = 3. Chaque étoile gagnée la 1re fois
// rapporte 2 × n° du niveau. Défi du jour : +1 dès 7 bonnes, +2 pour un sans-faute, 2 points par jour au plus (tous jeux).
// Le quiz rapporte 250 points au plus en tout (Loupe d'or) : au-delà, seuls les défauts confirmés font monter, et il ne
// donne jamais de crédits de scan (compteur c[mois] inchangé). Contrôle léger (« qui a envie de tricher à des
// choses comme ça ») : il faut un compte et être en ligne au début et à la fin (ticket du serveur, à usage unique),
// au moins 15 s pour 10 questions, 3 parties comptées par niveau et par jour.
// Rangement : quiz/<compte>.json = { j: { pkm: [étoiles des 5 niveaux] }, q: points gagnés au quiz, d: { jour: points du défi,
// 'jour|jeu': 1 }, e: { 'jour|jeu|niv': parties }, tk: { id: { j, n, t } } }
const QUIZ = 'quiz/', QUIZ_MAX = 250, NIVEAUX = 5, MIN_MS = 15000, ESSAIS = 3, JEU = /^[a-z]{2,6}$/;
const etoilesDe = b => (b >= 10 ? 3 : b >= 9 ? 2 : b >= 7 ? 1 : 0);
const jourUTC = () => new Date().toISOString().slice(0, 10);
async function routesQuiz(request, env, url, uid) {
  const p = url.pathname, Q = (await lireJ(env, QUIZ + uid + '.json')) || {};
  Q.j = Q.j || {}; Q.d = Q.d || {}; Q.e = Q.e || {}; Q.tk = Q.tk || {}; Q.q = Q.q || 0;
  const jour = jourUTC();
  const nettoyer = () => {
    for (const k of Object.keys(Q.d)) if (!k.startsWith(jour)) delete Q.d[k];
    for (const k of Object.keys(Q.e)) if (!k.startsWith(jour)) delete Q.e[k];
    for (const [k, t] of Object.entries(Q.tk)) if (Date.now() - t.t > 3600e3) delete Q.tk[k];
  };
  const etat = jeu => ({ etoiles: Q.j[jeu] || [0, 0, 0, 0, 0], quiz: Q.q, max: QUIZ_MAX, defi: !!Q.d[jour + '|' + jeu] });
  if (p === '/api/quiz/moi') { const jeu = url.searchParams.get('jeu') || ''; return json(JEU.test(jeu) ? etat(jeu) : { erreur: 'jeu' }, JEU.test(jeu) ? 200 : 400); }
  if (request.method !== 'POST') return json({ erreur: 'inconnu' }, 404);
  let b; try { b = await request.json(); } catch (e) { return json({ erreur: 'requete' }, 400); }
  nettoyer();
  // « Tu connais bien Mew ? » (02/01/2027) : niveaux réussis par sujet, { s: { jeu: { 'dex:151': [niveau 1 à 3, date] } } }. Aucun point :
  // l'appareil envoie les siens, le plus haut des deux est gardé et tout revient
  if (p === '/api/quiz/sujets') {
    const jeu = String(b.jeu || ''); if (!JEU.test(jeu)) return json({ erreur: 'requete' }, 400);
    const G = { ...((Q.s || {})[jeu] || {}) }, avant = JSON.stringify(G);
    for (const [k, v] of Object.entries(b.s && typeof b.s === 'object' ? b.s : {}).slice(0, 400)) {
      if (!/^(dex|ill|set):.{1,60}$/.test(k) || !Array.isArray(v) || ![1, 2, 3].includes(v[0]) || (!Object.hasOwn(G, k) && Object.keys(G).length >= 400)) continue;
      const a = Object.hasOwn(G, k) ? G[k] : [0, 0], t = Math.min(Date.now(), Math.max(0, Math.floor(Number(v[1]) || 0)));
      G[k] = [Math.max(a[0], v[0]), Math.max(a[1], t)];
    }
    if (JSON.stringify(G) !== avant) { Q.s = { ...(Q.s || {}), [jeu]: G }; await ecrire(env, QUIZ + uid + '.json', Q); }
    return json({ s: G });
  }
  if (p === '/api/quiz/debut') {
    const jeu = String(b.jeu || ''), n = b.niv == null ? 0 : Number(b.niv); // n = 0 : défi du jour ; 1 à 5 : niveau
    if (!JEU.test(jeu) || !Number.isInteger(n) || n < 0 || n > NIVEAUX) return json({ erreur: 'requete' }, 400);
    const et = Q.j[jeu] || [];
    let compte = true;
    if (n === 0) compte = !Q.d[jour + '|' + jeu];
    else { if (n > 1 && !(et[n - 2] > 0)) return json({ erreur: 'ferme' }, 403); compte = (Q.e[jour + '|' + jeu + '|' + n] || 0) < ESSAIS; }
    if (!compte) return json({ compte: false, ...etat(jeu) });
    const id = crypto.randomUUID().slice(0, 13);
    const ks = Object.keys(Q.tk); if (ks.length >= 6) delete Q.tk[ks[0]];
    Q.tk[id] = { j: jeu, n, t: Date.now() };
    if (n > 0) Q.e[jour + '|' + jeu + '|' + n] = (Q.e[jour + '|' + jeu + '|' + n] || 0) + 1;
    await ecrire(env, QUIZ + uid + '.json', Q);
    return json({ compte: true, ticket: id });
  }
  if (p === '/api/quiz/fin') {
    const t = Q.tk[String(b.ticket || '')], bonnes = Number(b.bonnes);
    if (!t) return json({ erreur: 'ticket' }, 400);
    delete Q.tk[String(b.ticket)];
    if (!Number.isInteger(bonnes) || bonnes < 0 || bonnes > 10) return json({ erreur: 'requete' }, 400);
    let gain = 0, avant = 0, apres = 0;
    if (Date.now() - t.t < MIN_MS) { await ecrire(env, QUIZ + uid + '.json', Q); return json({ erreur: 'vite', ...etat(t.j) }); }
    if (t.n === 0) {
      if (!Q.d[jour + '|' + t.j]) {
        Q.d[jour + '|' + t.j] = 1;
        gain = Math.max(0, Math.min(bonnes >= 10 ? 2 : bonnes >= 7 ? 1 : 0, 2 - (Q.d[jour] || 0)));
        Q.d[jour] = (Q.d[jour] || 0) + gain;
      }
    } else {
      const et = Q.j[t.j] = (Q.j[t.j] || [0, 0, 0, 0, 0]).slice(0, NIVEAUX);
      avant = et[t.n - 1] || 0; apres = Math.max(avant, etoilesDe(bonnes)); et[t.n - 1] = apres;
      gain = (apres - avant) * 2 * t.n;
    }
    gain = Math.max(0, Math.min(gain, QUIZ_MAX - Q.q));
    Q.q += gain;
    await ecrire(env, QUIZ + uid + '.json', Q);
    if (gain) {
      const mois = moisDe(Date.now());
      await modifier(env, PTS + uid + '.json', v => { const P = v || { t: 0, m: {}, ok: 0, ko: 0 }; P.t = (P.t || 0) + gain; P.m = P.m || {}; P.m[mois] = (P.m[mois] || 0) + gain; P.q = Q.q; return P; });
      await modifier(env, CLA + mois + '.json', v => { const cla = v || {}; cla[uid] = (cla[uid] || 0) + gain; return cla; });
    }
    const P = (await lirePoints(env, [uid])).get(uid), r = rangDe(P);
    return json({ gain, avant, apres, ...etat(t.j), total: Math.max(0, P.t || 0), rang: r, prochain: r < 9 ? RANGS[r + 1][0] : null });
  }
  return json({ erreur: 'inconnu' }, 404);
}

// /api/points/moi (son rang, ses points), /api/classement?mois=AAAA-MM (top 10 du mois). null sinon.
export async function routesPoints(request, env, url, uidDe) {
  const p = url.pathname;
  if (p.startsWith('/api/quiz/')) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
    const uid = request.headers.get('authorization') ? await uidDe(request) : null;
    if (!uid) return json({ erreur: 'compte' }, 401);
    return routesQuiz(request, env, url, uid);
  }
  if (p !== '/api/points/moi' && p !== '/api/classement' && p !== '/api/rang') return null;
  if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'authorization', 'access-control-max-age': '86400' } });
  if (request.method !== 'GET') return json({ erreur: 'inconnu' }, 404);
  // /api/rang?u=<compte> (04/12/2026) : le rang seul, montré sur le profil du Social ; seulement pour un compte qui a un
  // pseudo public (les autres gardent leur rang pour eux), et sans les points
  if (p === '/api/rang') {
    const u = url.searchParams.get('u') || '';
    if (!UUID.test(u)) return json({ erreur: 'compte' }, 400);
    const ps = await pseudos([u]); if (!ps.has(u)) return json({ rang: null });
    return json({ rang: rangDe((await lirePoints(env, [u])).get(u)) });
  }
  const uid = request.headers.get('authorization') ? await uidDe(request) : null;
  const mois = /^\d{4}-\d{2}$/.test(url.searchParams.get('mois') || '') ? url.searchParams.get('mois') : moisDe(Date.now());
  if (p === '/api/points/moi') {
    if (!uid) return json({ erreur: 'compte' }, 401);
    const P = (await lirePoints(env, [uid])).get(uid), r = rangDe(P), cla = (await lireJ(env, CLA + mois + '.json')) || {};
    const place = (cla[uid] || 0) > 0 ? Object.values(cla).filter(n => n > cla[uid]).length + 1 : null;
    return json({ total: Math.max(0, P.t || 0), mois: Math.max(0, (P.m || {})[mois] || 0), rang: r, prochain: r < 9 ? RANGS[r + 1][0] : null, ok: P.ok || 0, ko: P.ko || 0, quiz: P.q || 0, confirmes: (P.c || {})[mois] || 0, place });
  }
  const cla = (await lireJ(env, CLA + mois + '.json')) || {};
  const tri = Object.entries(cla).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]).slice(0, 40);
  const [ps, P] = await Promise.all([pseudos(tri.map(x => x[0])), lirePoints(env, tri.map(x => x[0]))]);
  // Seuls ceux qui ont un pseudo public (Salles) apparaissent ; les autres gardent leurs points sans être montrés
  const top = tri.filter(([u]) => ps.has(u)).slice(0, 10).map(([u, n]) => ({ p: ps.get(u), r: rangDe(P.get(u)), n, moi: u === uid || undefined }));
  return json({ mois, top });
}
