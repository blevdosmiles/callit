// Essai local des notifications du serveur du site (cloudflare/rappels.js, cloudflare/lives.js) et de la règle
// « téléphone à retirer » de la fonction notifier. Supabase est remplacé par un faux : aucune demande ne sort.
// Usage : node outils/essai_notifications.mjs
import { readFileSync } from 'node:fs';
import { verifierAnalyses, routeAnalysesEtat } from '../cloudflare/panne-analyses.js';
import { envoyerRappels, annoncerSorties, lireTout, texteRappel } from '../cloudflare/rappels.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const uid = i => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
let tables = {}, appels = [], rangementOk = true, relais = null, brevo = 201, cleRefusee = 0;
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const u = new URL(url), methode = o.method || 'GET';
  appels.push({ url, methode, corps: o.body ? JSON.parse(o.body) : null });
  if (url.length > 8000) return J({ message: 'URI too long' }, 414); // comme la vraie passerelle
  if (u.hostname === 'api.brevo.com') return J({}, brevo);
  if (cleRefusee) return J({ message: 'Invalid API key' }, cleRefusee); // toute la passerelle de Supabase, notifications comprises
  if (u.pathname === '/functions/v1/notifier') return J({ envoyees: 1 });
  if (u.pathname === '/functions/v1/ia-relais') return relais();
  const table = u.pathname.replace('/rest/v1/', '');
  if (table === 'rpc/sl_equipe_attente' && tables.__attente) return J(tables.__attente);
  if (methode === 'GET') {
    let l = tables[table] || [];
    const dans = u.searchParams.get('user_id'); if (dans && dans.startsWith('in.(')) { const s = new Set(dans.slice(4, -1).split(',')); l = l.filter(x => s.has(x.user_id)); }
    const debut = +(u.searchParams.get('offset') || 0), limite = Math.min(1000, +(u.searchParams.get('limit') || 1000)); // 1 000 lignes au plus, comme Supabase
    return J(l.slice(debut, debut + limite));
  }
  if (methode === 'POST' && table === 'sorties_annoncees') { if (!rangementOk) return J({ message: 'refus' }, 500); tables.sorties_annoncees.push(...JSON.parse(o.body)); return new Response(null, { status: 201 }); }
  return new Response(null, { status: 204 });
};
const bilan = [];
const v = (nom, bon, detail) => { bilan.push(!!bon); console.log((bon ? 'OK    ' : 'ÉCHEC ') + nom + (bon || detail === undefined ? '' : '\n        obtenu : ' + JSON.stringify(detail))); };
const env = { SUPABASE_SERVICE_KEY: 'cle-d-essai', ASSETS: { fetch: async () => J({ sorties: tables.__sorties }) } };
const notifs = () => appels.filter(a => a.url.endsWith('/functions/v1/notifier'));

console.log('— Lecture page par page —');
tables = { appareils: Array.from({ length: 2350 }, (_, i) => ({ user_id: uid(i), langue: 'fr' })) };
v('2 350 lignes lues en entier (3 demandes)', (await lireTout(env, '/rest/v1/appareils?select=user_id')).length === 2350 && appels.length === 3, appels.length);

console.log('— Rappel de la veille d’une sortie —');
v('texte dans les 5 langues, anglais sinon', texteRappel('X', 'de').titre === 'Morgen: X' && texteRappel('X', 'it').titre === 'Domani: X' && texteRappel('X', 'es').titre === 'Mañana: X' && texteRappel('X', 'ja').titre === 'Tomorrow: X' && texteRappel('X').titre === 'Demain : X');
const langues = ['fr', 'de', 'it', 'pt'];
tables = { rappels_sorties: Array.from({ length: 1300 }, (_, i) => ({ user_id: uid(i), sortie: 'me03', nom: 'Poings Fluides' })),
  appareils: Array.from({ length: 1300 }, (_, i) => ({ user_id: uid(i), langue: langues[i % 4] })) };
appels = [];
const n = await envoyerRappels(env, new Date('2026-12-17T17:30:00Z'), true);
const titres = [...new Set(notifs().map(a => a.corps.titre))].sort();
v('1 300 demandes de rappel : toutes traitées (au-delà des 1 000 lignes d’une page)', n === 1300, n);
v('chaque membre reçoit sa langue (fr, de, it ; portugais → anglais)', JSON.stringify(titres) === JSON.stringify(['Demain : Poings Fluides', 'Domani: Poings Fluides', 'Morgen: Poings Fluides', 'Tomorrow: Poings Fluides']), titres);
v('aucune adresse trop longue, paquets de 100 comptes au plus', appels.every(a => a.url.length < 8000) && notifs().every(a => a.corps.comptes.length <= 100), Math.max(...appels.map(a => a.url.length)));
v('chaque paquet envoyé est coché', appels.filter(a => a.methode === 'PATCH').length === notifs().length);

console.log('— Annonce d’une nouvelle sortie —');
const sortie = id => ({ id, d: '2027-02-06', n: { fr: 'Poings Fluides', en: 'Fluid Fists' } });
tables = { sorties_annoncees: [{ id: 'ancienne' }], appareils: [{ user_id: uid(1), langue: 'fr' }, { user_id: uid(2), langue: 'en' }], __sorties: [sortie('ancienne'), sortie('nouvelle')] };
appels = []; rangementOk = false;
await annoncerSorties(env, new Date('2026-12-17T10:00:00Z'));
v('rangement refusé : aucune notification ne part', notifs().length === 0, notifs().length);
appels = []; await annoncerSorties(env, new Date('2026-12-17T11:00:00Z'));
v('une heure après, toujours refusé : toujours rien (plus d’annonce répétée chaque heure)', notifs().length === 0);
appels = []; rangementOk = true; await annoncerSorties(env, new Date('2026-12-17T12:00:00Z'));
v('rangement accepté : une annonce par langue', notifs().length === 2 && notifs().map(a => a.corps.titre).sort().join('|') === 'New release announced: Fluid Fists|Nouvelle sortie annoncée : Poings Fluides', notifs().map(a => a.corps.titre));
appels = []; await annoncerSorties(env, new Date('2026-12-17T13:00:00Z'));
v('passage suivant : plus rien', notifs().length === 0);

console.log('— Téléphone à retirer de la liste (fonction notifier) —');
const src = readFileSync(new URL('../supabase/functions/notifier/index.ts', import.meta.url), 'utf8');
const m = src.match(/export function jetonMort\(statut: number, corps: string\): boolean \{([\s\S]*?)\n\}/);
const jetonMort = new Function('statut', 'corps', m[1]);
v('appli désinstallée (404) : retiré', jetonMort(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}') === true);
v('jeton qui n’en est pas un (400) : retiré', jetonMort(400, '{"error":{"code":400,"message":"The registration token is not a valid FCM registration token","status":"INVALID_ARGUMENT"}}') === true);
v('message refusé pour sa taille (400) : le téléphone reste', jetonMort(400, '{"error":{"code":400,"message":"Android message is too big","status":"INVALID_ARGUMENT"}}') === false);
v('champ mal écrit (400) : le téléphone reste', jetonMort(400, '{"error":{"code":400,"message":"Invalid value at \'message.data[0].value\' (TYPE_STRING), 12","status":"INVALID_ARGUMENT"}}') === false);
v('Firebase en panne (500, 503) ou trop de demandes (429) : le téléphone reste', !jetonMort(500, '') && !jetonMort(503, '') && !jetonMort(429, ''));

console.log('— Clés de Supabase (anciennes retirées début 2027) —');
for (const f of ['notifier', 'ia-relais']) {
  const code = readFileSync(new URL(`../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8'), k = code.match(/function cleSupabase\(liste: string, ancienne: string\): string \{([\s\S]*?)\n\}/);
  const lue = env2 => new Function('liste', 'ancienne', 'Deno', k[1])('NEUVES', 'ANCIENNE', { env: { get: n => env2[n] } });
  v(f + ' : la nouvelle clé passe avant l’ancienne', lue({ NEUVES: '{"autre":"sb_secret_b","default":" sb_secret_a "}', ANCIENNE: 'eyJ' }) === 'sb_secret_a');
  v(f + ' : liste absente, vide, illisible ou sans « default » : l’ancienne', [undefined, '', '{', 'null', '[]', '{}', '{"default":""}', '{"default":3}', '{"autre":"x"}'].every(x => lue({ NEUVES: x, ANCIENNE: 'eyJ' }) === 'eyJ'));
  v(f + ' : ni l’une ni l’autre : vide', lue({}) === '');
  v(f + ' : les anciennes variables ne sont plus lues ailleurs', [...code.replace(/^\s*\/\/.*$/gm, '').matchAll(/SUPABASE_(ANON|SERVICE_ROLE)_KEY/g)].length === (f === 'notifier' ? 1 : 2));
}

console.log('— Analyses en panne —');
{
  const range = new Map(), R2 = { get: async k => range.has(k) ? { json: async () => JSON.parse(range.get(k)) } : null, put: async (k, x) => { range.set(k, x); } };
  tables = { stats_admins: [{ user_id: uid(1) }] };
  const e2 = { ...env, R2 }, MIN = 60e3; let t = Date.parse('2026-12-28T10:00:00Z');
  const passe = async (n, rep) => { relais = rep; appels = []; let essais = 0; for (let i = 0; i < n; i++) { const a = appels.length; await verifierAnalyses(e2, t); if (appels.length > a) essais++; t += 5 * MIN; } return { titres: notifs().map(a => a.corps.titre), textes: notifs().map(a => a.corps.texte), essais }; };
  const ok = () => J({ sonde: true }), ko = s => () => J({ erreur: 'anthropic', statut: s }, 502);
  // Ce que l'appli demande avant de faire payer une analyse (/api/analyses/etat, 29/12/2026)
  const ETAT_URL = 'https://callitcards.com/api/analyses/etat', etat = async (e = e2, m = 'GET') => { const x = await routeAnalysesEtat(new Request(ETAT_URL, { method: m }), e, new URL(ETAT_URL)); return [x.status, (await x.json()).panne]; };
  let r = await passe(12, ok); v('tout va bien : un essai par quart d’heure, aucune notification', r.essais === 4 && !r.titres.length, r);
  v('état public : pas de panne', (await etat())[1] === false, await etat());
  r = await passe(2, ko(529)); v('état public : deux essais ratés ne font pas une panne', (await etat())[1] === false, await etat());
  const r2 = await passe(3, ok); v('surcharge de 5 à 10 minutes : aucune notification', !r.titres.length && !r2.titres.length, [r, r2]);
  t += 15 * MIN; r = await passe(12, ko(401)); v('clé expirée : une seule notification en une heure, qui parle de la clé', r.titres.length === 1 && /en panne/.test(r.titres[0]) && /clé/.test(r.textes[0]), r);
  v('état public : en panne, et rien d’autre n’est dit', JSON.stringify(await etat()) === '[200,true]' && Object.keys(await (await routeAnalysesEtat(new Request(ETAT_URL), e2, new URL(ETAT_URL))).json()).join() === 'panne', await etat());
  r = await passe(288, ko(401)); v('toujours en panne : un rappel par jour', r.titres.length === 1, r.titres);
  r = await passe(6, ok); v('réparé : une notification, puis plus rien', r.titres.length === 1 && /remarchent/.test(r.titres[0]), r);
  v('état public : réparé', (await etat())[1] === false, await etat());
  v('état public : sans mémoire ou mémoire illisible, pas de panne', (await etat({ ...env }))[1] === false && (await etat({ ...env, R2: { get: async () => { throw new Error('coupé'); } } }))[1] === false);
  v('état public : lecture seule, et aucune autre adresse', (await etat(e2, 'POST'))[0] === 405 && await routeAnalysesEtat(new Request('https://callitcards.com/api/pays'), e2, new URL('https://callitcards.com/api/pays')) === null);
  t += 15 * MIN; r = await passe(3, ko(400)); v('crédit épuisé : notification qui parle du crédit', r.titres.length === 1 && /crédit/.test(r.textes[0]), r);
  await passe(1, ok); t += 15 * MIN; r = await passe(4, () => { throw new Error('coupé'); }); v('relais muet : notification', r.titres.length === 1 && /ne répond plus/.test(r.textes[0]), r);
  await passe(1, ok); t += 15 * MIN; r = await passe(6, () => J({ erreur: 'demande' }, 400)); v('ancien relais, sans la sonde : aucune fausse alerte', !r.titres.length, r);
}

// Ce qui attend l'équipe (31/12/2026, cloudflare/equipe.js) : elle seule est prévenue, et la notification ouvre la liste
{
  const { verifierAlertes } = await import('../cloudflare/alertes.js');
  let r2 = null; const e4 = { ...env, R2: { get: async () => r2 && { json: async () => JSON.parse(r2) }, put: async (k, x) => { r2 = x; }, list: async () => ({ objects: [], truncated: false }) } };
  tables = { testeurs: [], stats_admins: [{ user_id: uid(1) }], aide_messages: [], __attente: [] };
  const passe = async () => { appels = []; await verifierAlertes(e4); return notifs().map(a => a.corps); };
  v('équipe : rien n’attend, rien ne part', !(await passe()).length);
  tables.__attente = [{ cle: 'live:4', genre: 'live', motif: 'arnaque' }];
  const r = await passe(); v('équipe : un live signalé, notification à l’équipe seule, vers la liste', r.length === 1 && String(r[0].comptes) === uid(1) && r[0].titre === 'Nouveau signalement' && r[0].texte === '1 live : arnaque' && r[0].lien === '#/salles/moderation', r);
  v('équipe : pas deux fois', !(await passe()).length);
}

// « Nous écrire » (30/12/2026) : message reçu → l'équipe ; réponse → la personne, seulement si elle a un compte
{
  const { verifierAlertes } = await import('../cloudflare/alertes.js');
  let r2 = null; const e3 = { ...env, R2: { get: async () => r2 && { json: async () => JSON.parse(r2) }, put: async (k, x) => { r2 = x; } } };
  const m = (id, de_nous, texte, user_id, langue = 'it') => ({ id, de_nous, texte, aide_fils: { user_id, langue } });
  const passe = async () => { appels = []; await verifierAlertes(e3); return appels.filter(a => /notifier/.test(a.url)).map(a => a.corps); };
  tables = { testeurs: [], stats_admins: [{ user_id: uid(1) }], aide_messages: [m(1, false, 'ancien', null)] };
  v('nous écrire : premier passage, rien pour les anciens messages', !(await passe()).length);
  tables.aide_messages.unshift(m(2, false, 'Écris à moi@exemple.it  merci', null));
  let r = await passe(); v('nous écrire : message reçu, équipe prévenue, sans adresse e-mail', r.length === 1 && r[0].comptes[0] === uid(1) && r[0].texte === 'Écris à … merci' && r[0].lien === '#/messages', r);
  v('nous écrire : pas deux fois', !(await passe()).length);
  tables.aide_messages.unshift(m(4, true, 'Corrigé !', uid(7)), m(3, true, 'Réponse', null));
  r = await passe(); v('nous écrire : réponse, seul le compte est prévenu, dans sa langue', r.length === 1 && r[0].comptes[0] === uid(7) && r[0].titre === 'CallIt! ti ha risposto', r);

  // Le mail à l'équipe
  const mails = () => appels.filter(a => /api\.brevo\.com/.test(a.url)).map(a => a.corps);
  const compte = {}; e3.BREVO_API_KEY = 'cle-d-essai';
  const r2get = e3.R2.get, r2put = e3.R2.put;
  e3.R2.get = async k => !k.startsWith('limites/') ? r2get(k) : k in compte ? { etag: 'e', text: async () => compte[k] } : null;
  e3.R2.put = async (k, x) => { if (!k.startsWith('limites/')) return r2put(k, x); compte[k] = x; return {}; };
  let id = 5; const recu = async t => { tables.aide_messages.unshift(m(id++, false, t, null)); return passe(); };
  await recu('Bonjour, écris à moi@exemple.it');
  let c = mails(); v('mail : un seul, à request@, sans l’adresse du visiteur, avec le lien', c.length === 1 && c[0].to[0].email === 'request@callitcards.com' && c[0].subject === 'Nouveau message sur CallIt!' && c[0].textContent.startsWith('Bonjour, écris à …') && c[0].textContent.includes('https://callitcards.com/#/messages') && !JSON.stringify(c).includes('moi@'), c);
  await passe(); v('mail : pas deux fois', !mails().length);
  tables.aide_messages.unshift(m(id++, true, 'Réponse', uid(7))); await passe(); v('mail : aucun pour nos réponses', !mails().length);
  brevo = 500; r = await recu('Brevo en panne'); v('mail refusé : la notification part quand même', r.length === 1 && mails().length === 1); brevo = 201;
  let partis = 0, dernier = ''; for (let i = 0; i < 40; i++) { await recu('rafale ' + i); for (const x of mails()) { partis++; dernier = x.textContent; } }
  v('mail : 30 par jour au plus, le dernier le dit', partis === 28 && dernier.includes('dernier mail de la journée'), partis);
  v('mail : compteur à part de celui des testeurs', !Object.keys(compte).some(k => k.endsWith('mails/total')), Object.keys(compte));

  // Pseudo de la personne, et messages entre membres (01/01/2027)
  tables.sl_profils = [{ user_id: uid(7), pseudo: 'Psykokwak38' }, { user_id: uid(8), pseudo: 'Evoli_62' }]; tables.appareils = [{ user_id: uid(7), langue: 'it' }];
  tables.aide_messages.unshift({ ...m(id++, false, 'Salut', uid(7)), fil: 12 }); await passe(); let q = notifs();
  v('membre qui nous écrit : son pseudo, et le lien de sa conversation', q.length === 1 && q[0].corps.titre === 'Psykokwak38 t’a écrit' && q[0].corps.lien === '#/messages/12', q.map(a => a.corps));
  const mp = (i, de, a, lu = null) => ({ id: i, de: uid(de), a: uid(a), lu });
  { const e = JSON.parse(r2); delete e.mp; r2 = JSON.stringify(e); } tables.sl_messages = [mp(1, 8, 7)]; await passe(); v('messages entre membres, premier passage : rien pour les anciens', !notifs().length);
  tables.sl_messages = [mp(4, 8, 9), mp(3, 9, 7), mp(2, 8, 7), mp(1, 8, 7, 'lu')]; await passe(); q = notifs();
  v('un message privé : une alerte coupable dans les Réglages, dans sa langue, sans le texte', q.length === 1 && q[0].corps.titre === 'Evoli_62 ti ha scritto' && !q[0].corps.texte && q[0].corps.type === 'messages' && q[0].corps.comptes[0] === uid(7) && q[0].corps.lien === '#/salles/m/' + uid(8), q.map(a => a.corps));
  tables.sl_messages.unshift(mp(5, 8, 7)); await passe(); v('… pas de deuxième alerte tant que ce n’est pas lu', !notifs().length);
  tables.sl_messages = [mp(6, 8, 7), ...tables.sl_messages.map(x => ({ ...x, lu: 'lu' }))]; await passe(); v('… une nouvelle une fois lu', notifs().length === 1);

  // Supabase refuse la clé du serveur : plus aucune notification possible, il reste le mail
  const refus = async (n, code) => { cleRefusee = code; let l = []; for (let i = 0; i < n; i++) { await passe(); l = l.concat(mails()); } cleRefusee = 0; return l; };
  v('clé du serveur refusée deux fois : on attend', !(await refus(2, 401)).length);
  c = await refus(1, 401); v('… au 3e passage de suite : un mail à request@, avec les deux pages à ouvrir', c.length === 1 && c[0].to[0].email === 'request@callitcards.com' && /clé/.test(c[0].subject) && /supabase\.com\/dashboard\/project\/[a-z]+\/settings\/api-keys/.test(c[0].htmlContent) && /dash\.cloudflare\.com\/[0-9a-f]{32}\/workers/.test(c[0].htmlContent) && !JSON.stringify(c[0]).includes('cle-d-essai'), c);
  v('… puis plus rien ce jour-là', !(await refus(20, 401)).length);
  const heure = Date.now; Date.now = () => heure() + 864e5;
  v('… et un seul le lendemain si ça dure', !(await refus(3, 503)).length && (await refus(20, 401)).length === 1); Date.now = heure;
  await passe(); v('clé remise : on repart de zéro', !('refus' in JSON.parse(r2)) && !(await refus(2, 401)).length, r2);
  await passe(); v('Supabase en panne (503) : pas de mail sur la clé', !(await refus(10, 503)).length);
}
// Mail « CallIt! t'a répondu » (01/01/2027, cloudflare/reponses.js)
{
  const { envoyerReponses, REPONSES_PAR_JOUR } = await import('../cloudflare/reponses.js');
  const range = new Map(); let etag = 0, pendant = null;
  const R2 = { get: async k => { const o = range.get(k); return o ? { etag: o[1], json: async () => JSON.parse(o[0]), text: async () => o[0] } : null; },
    put: async (k, x, opt = {}) => { const o = range.get(k), c = opt.onlyIf; if (c && (c instanceof Headers ? o : !o || o[1] !== c.etagMatches)) return null; range.set(k, [x, 'e' + ++etag]); return {}; } };
  const e5 = { ...env, R2, BREVO_API_KEY: 'cle-d-essai' }, MIN = 60e3; let t = Date.now();
  const nous = (id, fil, texte, il_y_a, qui = 7, langue = 'fr', vu = 600) => ({ id, fil, texte, cree: new Date(t - il_y_a * MIN).toISOString(), aide_fils: { user_id: qui ? uid(qui) : null, langue, vu_lui: new Date(t - vu * MIN).toISOString() } });
  const faux = globalThis.fetch, adresse = { [uid(7)]: 'lea@exemple.fr', [uid(8)]: 'max@exemple.de' };
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url), c = u.pathname.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
    if (c) { if (pendant) { const f = pendant; pendant = null; await f(); } return J({ id: c[1], email: adresse[c[1]] }); }
    if (u.pathname === '/rest/v1/aide_messages' && u.searchParams.get('de_nous') === 'is.false') return J([{ texte: tables.__sien }]);
    return faux(url, o);
  };
  const passe = async (e = e5) => { appels = []; await envoyerReponses(e, t); return appels.filter(a => /api\.brevo\.com/.test(a.url)).map(a => a.corps); };
  tables = { __sien: 'Le scan <b>bloque</b> & rien', aide_messages: [nous(1, 1, 'Salut', 59)] };
  v('réponse de moins d’une heure : pas encore de mail', !(await passe()).length);
  t += 2 * MIN; let c = await passe();
  v('une heure après : un mail à la personne, sa langue, la réponse, son message et le lien', c.length === 1 && c[0].to[0].email === 'lea@exemple.fr' && c[0].subject === 'CallIt! t’a répondu' && c[0].htmlContent.includes('>Salut<') && c[0].htmlContent.includes('https://callitcards.com/#/signaler') && c[0].textContent.includes('Salut'), c);
  v('texte de la personne écrit tel quel, jamais lu comme du code', c[0].htmlContent.includes('&lt;b&gt;bloque&lt;/b&gt; &amp; rien') && !c[0].htmlContent.includes('<b>bloque'));
  v('pas deux fois', !(await passe()).length);
  tables.aide_messages.push(nous(2, 1, 'Encore', 90)); v('autre réponse le même jour : pas de second mail', !(await passe()).length);
  t += 24 * 60 * MIN; c = await passe(); v('… elle part le lendemain, seule', c.length === 1 && c[0].htmlContent.includes('Encore') && !c[0].htmlContent.includes('>Salut<'), c);
  tables.aide_messages = [nous(3, 2, 'Un', 80, 8, 'de'), nous(4, 2, 'Deux', 70, 8, 'de')]; c = await passe();
  v('deux réponses à la suite : un seul mail avec les deux, en allemand', c.length === 1 && c[0].subject === 'CallIt! hat dir geantwortet' && c[0].htmlContent.includes('>Un<') && c[0].htmlContent.includes('>Deux<'), c);
  tables.aide_messages = [nous(5, 3, 'Un', 80), nous(6, 3, 'Deux', 20)]; v('on attend une heure après la dernière', !(await passe()).length);
  tables.aide_messages = [nous(7, 4, 'Lue', 80, 7, 'fr', 10)]; v('réponse déjà lue : aucun mail', !(await passe()).length);
  tables.aide_messages = [nous(8, 5, 'Sans compte', 80, null)]; v('sans compte : aucun mail', !(await passe()).length);
  tables.aide_messages = [nous(9, 6, 'Ja', 80, 7, 'ja')]; tables.__sien = ''; c = await passe(); v('autre langue : anglais ; capture seule : pas de ligne vide', c.length === 1 && c[0].subject === 'CallIt! replied to you' && !c[0].htmlContent.includes('Your message'), c);
  tables.aide_messages = [nous(10, 7, 'Double', 80)]; let autre = []; pendant = async () => { const a = appels; await envoyerReponses(e5, t); autre = a; };
  await passe(); v('deux passages en même temps : un seul mail', appels.filter(a => /api\.brevo\.com/.test(a.url)).length === 1, appels.length);
  tables.aide_messages = [nous(11, 8, 'Panne', 80)]; brevo = 500; let essais = 0; for (let i = 0; i < 6; i++) essais += (await passe()).length; v('Brevo refuse : 3 essais, pas plus', essais === 3, essais);
  tables.aide_messages = [nous(12, 9, 'Retour', 80)]; await passe(); brevo = 201; v('… et si Brevo revient, le mail part', (await passe()).length === 1);
  range.clear(); tables.aide_messages = Array.from({ length: 70 }, (_, i) => nous(100 + i, 100 + i, 'x', 80)); let n = (await passe()).length + (await passe()).length;
  v('50 par jour au plus', n === REPONSES_PAR_JOUR, n);
  for (const k of [...range.keys()]) if (k.startsWith('limites/')) range.delete(k);
  n = (await passe()).length; v('… les autres partent le lendemain', n === 20, n);
  v('sans clé Brevo : rien', !(await passe({ ...env, R2 })).length);
  globalThis.fetch = faux;
}
v('la clé du serveur part dans les deux en-têtes vers les fonctions (seule écriture acceptée avec les nouvelles clés)', ['alertes', 'avis', 'lives', 'rappels', 'panne-analyses', 'reponses'].every(f => {
  const code = readFileSync(new URL(`../cloudflare/${f}.js`, import.meta.url), 'utf8');
  return !/headers: \{ authorization: 'Bearer ' \+ env\.SUPABASE_SERVICE_KEY/.test(code) && /apikey: env\.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' \+ env\.SUPABASE_SERVICE_KEY/.test(code);
}));

console.log(`\n${bilan.filter(Boolean).length} points bons sur ${bilan.length}` + (bilan.every(Boolean) ? '' : ' — DES ÉCHECS'));
process.exit(bilan.every(Boolean) ? 0 : 1);
