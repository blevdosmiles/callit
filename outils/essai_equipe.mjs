// Ce que voit l'équipe (cloudflare/equipe.js) : la notification de ce qui l'attend, et les liens d'analyse signalés ou à retirer.
// Usage : node outils/essai_equipe.mjs. Faux stockage en mémoire, faux Supabase : rien ne sort de la machine.
import { analyse } from '../cloudflare/analyse.js';
import { attente, routeEquipe, texteEquipe } from '../cloudflare/equipe.js';
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const u = n => `00000000-0000-4000-8000-00000000000${n}`, EQ = u(1), A = u(2), B = u(3);
let base = [], sql = 200;
globalThis.fetch = async (url, o = {}) => {
  const x = new URL(url), a = (o.headers || {}).authorization || '';
  if (x.pathname === '/auth/v1/user') { const m = /^Bearer jeton-de-connexion-(.+)$/.exec(a); return m ? J({ id: m[1] }) : J({}, 401); }
  if (x.pathname === '/rest/v1/stats_admins') return J(a === 'Bearer cle-du-serveur' && x.searchParams.get('user_id') === 'eq.' + EQ ? [{ user_id: EQ }] : []);
  if (x.pathname === '/rest/v1/sl_profils') return J([{ user_id: A, pseudo: 'Alba' }]);
  if (x.pathname === '/rest/v1/rpc/sl_equipe_attente') return a === 'Bearer cle-du-serveur' && o.method === 'POST' ? J(base, sql) : J({}, 401);
  throw new Error('demande inattendue ' + url);
};
let rates = 0; const t = (nom, ok, vu = '') => { if (!ok) rates++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + JSON.stringify(vu))); };
const M = new Map(); let n = 0;
const env = { SUPABASE_SERVICE_KEY: 'cle-du-serveur', R2: {
  async get(k) { const o = M.get(k); return o ? { etag: o.etag, body: o.v, customMetadata: o.m, json: async () => JSON.parse(o.v), text: async () => o.v } : null; },
  async head(k) { const o = M.get(k); return o ? { uploaded: o.d, customMetadata: o.m } : null; },
  async put(k, v, opt = {}) { const o = M.get(k), si = opt.onlyIf; if (si instanceof Headers ? !!o : si && (!o || o.etag !== si.etagMatches)) return null; M.set(k, { v: String(v), etag: 'e' + ++n, m: opt.customMetadata, d: new Date(1.8e12 + n * 1000) }); return {}; },
  async delete(k) { [].concat(k).forEach(x => M.delete(x)); },
  async list({ prefix }) { return { objects: [...M.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key, uploaded: M.get(key).d })), truncated: false }; } } };
const va = async (m, p, qui, corps, route = routeEquipe) => { const url = 'https://x' + p, r = await route(new Request(url, { method: m, headers: qui ? { authorization: 'Bearer jeton-de-connexion-' + qui } : {}, body: corps && JSON.stringify(corps) }), env, new URL(url)); return { s: r.status, h: r.headers, j: /json/.test(r.headers.get('content-type') || '') ? await r.json() : await r.text() }; };
const lien = (code, x = {}) => { env.R2.put('analyses/' + code + '.json', JSON.stringify({ v: 1, pub: true, cree: 5, exp: Date.now() + 864e5, nom: 'Mew', info: '151', uid: null, recto: { lr: 50, tb: 50 }, ...x })); env.R2.put('analyses/' + code + '-recto.jpg', 'photo ' + code); env.R2.put('analyses/' + code + '-origine-recto.jpg', 'originale'); };
const appareil = l => l.repeat(20), signale = (code, l) => analyse(new Request(`https://x/api/analyse/${code}/signaler`, { method: 'POST', body: JSON.stringify({ app: appareil(l) }), headers: { 'cf-connecting-ip': '10.0.0.' + l.charCodeAt(0) } }), env, new URL(`https://x/api/analyse/${code}/signaler`));
const liens = async () => (await va('GET', '/api/equipe/liens', EQ)).j.liens;

console.log('Liens signalés');
lien('abcd2'); lien('abcd3', { uid: A, garde: true }); lien('abcd4');
t('rien de signalé : liste vide', !(await liens()).length);
await signale('abcd2', 'a'); await signale('abcd3', 'a'); await signale('abcd3', 'a'); await signale('abcd3', 'b');
let l = await liens();
t('deux liens, le dernier signalé en premier ; un appareil compte une fois', l.map(x => x.code + x.nb).join() === 'abcd32,abcd21', l);
t('la carte, les photos, et le pseudo du propriétaire sans son identifiant', l[0].nom === 'Mew' && l[0].photos.join() === 'recto,origine-recto' && l[0].pseudo === 'Alba' && l[0].compte === true && l[1].compte === false && !JSON.stringify(l).includes(A), l);
for (const [qui, nom] of [[null, 'visiteur'], [A, 'membre, même propriétaire du lien']]) {
  const r = [await va('GET', '/api/equipe/liens', qui), await va('GET', '/api/equipe/lien/abcd3', qui), await va('GET', '/api/equipe/photo/abcd3-recto', qui), await va('POST', '/api/equipe/lien/abcd3', qui, { action: 'retirer' })];
  t(nom + ' : tout est refusé', r.every(x => x.s === 403) && M.has('analyses/abcd3.json'), r.map(x => x.s));
}
await signale('abcd3', 'c'); const page = p => va('GET', p, null, null, analyse);
t('3 signalements : la page ne montre plus la photo, l’équipe si', (await page('/a/abcd3-recto.jpg')).s === 404 && (await va('GET', '/api/equipe/photo/abcd3-recto', EQ)).j === 'photo abcd3' && (await liens())[0].cache === true);
t('photo absente ou adresse mal formée : introuvable', (await va('GET', '/api/equipe/photo/abcd3-verso', EQ)).s === 404 && (await va('GET', '/api/equipe/photo/abcd3-autre', EQ)).s === 404 && (await va('GET', '/api/equipe/lien/..%2Fx', EQ)).s === 404);
t('garder : la photo revient, le lien quitte la liste', (await va('POST', '/api/equipe/lien/abcd3', EQ, { action: 'garder' })).s === 200 && (await page('/a/abcd3-recto.jpg')).s === 200 && (await liens()).map(x => x.code).join() === 'abcd2');
// L'appli du téléphone (https://localhost) lit cette photo pour ouvrir un avis en gros plan : sans l'entête, « Lecture impossible »
t('la photo du lien s’ouvre aussi dans l’appli du téléphone', (await analyse(new Request('https://callitcards.com/a/abcd3-recto.jpg'), env, new URL('https://callitcards.com/a/abcd3-recto.jpg'))).headers.get('access-control-allow-origin') === '*');
await signale('abcd3', 'a'); t('les mêmes ne le signalent pas une 2e fois', (await liens()).length === 1);
await signale('abcd3', 'd'); t('une autre personne, si', (await liens())[0].code === 'abcd3' && (await liens())[0].nb === 1);
await env.R2.put('comptes/' + A + '.json', JSON.stringify([{ code: 'abcd3', cree: 5, nom: 'Mew', pub: true, sid: 'sauve-1' }, { code: 'autre', cree: 4 }])); await env.R2.put('gardees/abcd3', A);
t('retirer : plus aucun fichier du lien', (await va('POST', '/api/equipe/lien/abcd3', EQ, { action: 'retirer' })).s === 200 && ![...M.keys()].some(k => k.includes('abcd3')), [...M.keys()]);
const idx = JSON.parse(M.get('comptes/' + A + '.json').v); t('l’analyse sauvegardée reste à son propriétaire, sans le lien ; ses autres liens aussi', idx.length === 2 && idx[0].sid === 'sauve-1' && !('code' in idx[0]) && idx[1].code === 'autre', idx);
t('un lien jamais signalé se retire aussi', (await va('GET', '/api/equipe/lien/abcd4', EQ)).j.lien.nb === 0 && (await va('POST', '/api/equipe/lien/abcd4', EQ, { action: 'retirer' })).s === 200 && (await va('GET', '/api/equipe/lien/abcd4', EQ)).s === 404);
t('action inconnue ou vide : refusée, rien ne change', (await va('POST', '/api/equipe/lien/abcd2', EQ, { action: 'autre' })).s === 400 && (await va('POST', '/api/equipe/lien/abcd2', EQ)).s === 400 && M.has('analyses/abcd2.json'));
lien('abcd5', { exp: Date.now() - 1 }); await env.R2.put('signales/abcd5', ''); t('lien expiré : pas dans la liste, sa marque part', !(await liens()).some(x => x.code === 'abcd5') && !M.has('signales/abcd5'));
const o = await va('OPTIONS', '/api/equipe/liens'); t('appli téléphone : autorisée à envoyer sa connexion', /authorization/.test(o.h.get('access-control-allow-headers')) && o.h.get('access-control-allow-origin') === '*');
t('une autre adresse n’est pas prise', routeEquipe(new Request('https://x/api/compte/analyses'), env, new URL('https://x/api/compte/analyses')) === null);

console.log('Notification');
const x = (genre, motif = null, id = 1) => ({ cle: genre + ':' + id, genre, motif });
const dit = l => { const r = texteEquipe(l); return r.titre + ' | ' + r.texte; };
t('un signalement, avec son motif', dit([x('post', 'choquant')]) === 'Nouveau signalement | 1 publication : contenu choquant', dit([x('post', 'choquant')]));
t('plusieurs, comptés par genre', dit([x('post', 'choquant'), x('post', null, 2), x('live', 'arnaque')]) === '3 nouveaux signalements | 2 publications, 1 live', dit([x('post', 'choquant'), x('post', null, 2), x('live', 'arnaque')]));
t('seulement des choses à valider', dit([x('photo'), x('boutique')]) === 'À valider sur CallIt! | 1 publication à valider, 1 boutique à vérifier', dit([x('photo'), x('boutique')]));
t('motif « autre » ou inconnu : pas de motif', dit([x('commentaire', 'autre')]) === 'Nouveau signalement | 1 commentaire' && dit([x('nouveau', 'zzz')]) === 'Nouveau signalement | 1 contenu');
await env.R2.delete('signales/abcd2'); const etat = {}, H = 3600e3, T0 = 1.8e12, passe = m => attente(env, etat, T0 + m * 60e3);
base = [x('post', 'insulte')]; let r = await passe(0); t('premier passage : ce qui attendait déjà est dit', r && r.titre === 'Nouveau signalement', r);
t('passage suivant : rien de neuf, rien ne part', await passe(5) === null && await passe(65) === null);
base = [x('live', 'faux'), x('post', 'insulte')]; r = await passe(70); t('nouveau signalement : seul le nouveau est dit', r && r.texte === '1 live : faux live ou lien trompeur', r);
base = [x('commentaire', 'insulte'), ...base]; t('moins d’une heure après : on attend', await passe(75) === null); base = [x('groupe', 'autre'), ...base];
await signale('abcd2', 'e'); r = await passe(131); t('une heure après : tout ce qui est arrivé, en une fois, liens d’analyse compris', r && r.titre === '3 nouveaux signalements' && r.texte === '1 groupe, 1 commentaire, 1 analyse partagée', r);
base = [x('groupe', 'autre')]; await passe(200); t('ce qui est traité sort de la mémoire', etat.equipe.vues.join() === 'groupe:1,lien:abcd2' || etat.equipe.vues.sort().join() === 'groupe:1,lien:abcd2', etat);
base = [x('post', 'insulte'), x('groupe', 'autre')]; r = await passe(205); t('… et serait redit s’il était signalé à nouveau', r && r.texte === '1 publication : insulte', r);
sql = 404; const avant = JSON.stringify(etat); t('sans le fichier SQL : rien, et la mémoire ne bouge pas', await passe(400) === null && JSON.stringify(etat) === avant);
sql = 200; r = await passe(405); t('rien de neuf au retour', r === null);
console.log(rates ? rates + ' raté(s)' : 'Tout est bon.'); process.exit(rates ? 1 : 0);
