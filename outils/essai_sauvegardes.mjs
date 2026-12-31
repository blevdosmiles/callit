// Analyses sauvegardées dans le compte (cloudflare/comptes.js) : node outils/essai_sauvegardes.mjs
// Faux stockage en mémoire, faux comptes (jeton « bon… : <compte> ») : rien ne sort de la machine.
import { analyse } from '../cloudflare/analyse.js';
import { EXEMPLES } from '../cloudflare/comptes.js';
globalThis.fetch = async (u, o) => { const m = /\/auth\/v1\/user$/.test(u) && /^Bearer jeton-de-connexion-(.+)$/.exec(o.headers.authorization); return new Response(JSON.stringify(m ? { id: m[1] } : {}), { status: m ? 200 : 401 }); };
let rates = 0; const t = (nom, ok, vu = '') => { if (!ok) rates++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + JSON.stringify(vu))); };
const M = new Map(); let n = 0; const lent = () => new Promise(r => setTimeout(r, Math.random() * 3));
const env = { R2: {
  async get(k) { await lent(); const o = M.get(k); return o ? { etag: o.etag, json: async () => JSON.parse(o.v), text: async () => o.v } : null; },
  async head(k) { return M.has(k) ? {} : null; },
  async put(k, v, opt = {}) { await lent(); const o = M.get(k), si = opt.onlyIf; if (si instanceof Headers ? !!o : si && (!o || o.etag !== si.etagMatches)) return null; M.set(k, { v: String(v), etag: 'e' + ++n }); return {}; },
  async delete(k) { [].concat(k).forEach(x => M.delete(x)); },
  async list({ prefix }) { return { objects: [...M.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })), truncated: false }; } } };
const A = 'aaaaaaaa-1111', B = 'bbbbbbbb-2222', jeton = u => 'jeton-de-connexion-' + u;
const va = async (m, p, u, corps) => { const url = 'https://x' + p, r = await analyse(new Request(url, { method: m, headers: u ? { authorization: 'Bearer ' + jeton(u) } : {}, body: corps && JSON.stringify(corps) }), env, new URL(url)); return { s: r.status, j: await r.json().catch(() => null) }; };
const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(2000), L = [0, 5, 95, 100, 0, 5, 95, 100];
const corps = (x = {}) => ({ nom: 'Tortank', info: 'Set de Base · 2', carte: 'en:base1:2', psa: 5, mini: IMG, rec: { recto: { img: IMG, L }, ia: { recto: { j: { zones: [{ x: 12, y: 34 }] } } } }, ...x });
const S = '/api/compte/sauvegardes/', liste = async u => (await va('GET', '/api/compte/analyses', u)).j.analyses;

t('sans compte : refusé', (await va('PUT', S + 'photo-1', null, corps())).s === 401 && M.size === 0);
t('avec un compte : sauvegardée', (await va('PUT', S + 'photo-1', A, corps())).s === 200);
let l = await liste(A);
t('dans la liste, sans lien public', l.length === 1 && l[0].sid === 'photo-1' && !l[0].code && l[0].psa === 5 && l[0].mini === IMG, l);
const o = await va('GET', S + 'photo-1', A);
t('rouverte telle quelle, défauts à leur place', JSON.stringify(o.j.rec) === JSON.stringify(corps().rec), o);
t('un autre compte ne peut ni la lire ni l’effacer', (await va('GET', S + 'photo-1', B)).s === 404 && (await va('DELETE', S + 'photo-1', B), (await va('GET', S + 'photo-1', A)).s === 200));
t('sans compte, pas lisible non plus', (await va('GET', S + 'photo-1', null)).s === 401);
t('photo qui n’en est pas une : refusée', (await va('PUT', S + 'photo-x', A, corps({ rec: { recto: { img: 'javascript:1', L } } }))).s === 400);
await va('PUT', S + 'photo-1', A, corps({ psa: 7 })); l = await liste(A);
t('resauvegardée : une seule ligne, à jour', l.length === 1 && l[0].psa === 7, l);

const lien = (x = {}) => va('POST', '/api/analyse', null, { nom: 'Tortank', recto: { lr: 50, tb: 50 }, pub: true, jeton: jeton(A), ...x });
const c1 = (await lien({ sid: 'photo-1' })).j.code; l = await liste(A);
t('partagée ensuite : même ligne, avec son lien', l.length === 1 && l[0].code === c1 && l[0].sid === 'photo-1', l);
const c2 = (await lien({ sid: 'photo-1' })).j.code; l = await liste(A);
t('partagée une 2e fois : le premier lien n’est pas perdu', l.length === 2 && l[0].code === c2 && l[0].sid && l[1].code === c1 && !l[1].sid, l);
await va('DELETE', '/api/compte/analyses/' + c2, A); l = await liste(A);
t('lien effacé : la sauvegarde reste', l.length === 2 && l.some(x => x.sid === 'photo-1' && !x.code), l);
const c3 = (await lien()).j.code; await va('PUT', S + 'photo-3', A, corps({ code: c3 })); l = await liste(A);
t('partagée puis sauvegardée : même ligne', l.filter(x => x.code === c3).length === 1 && l.find(x => x.code === c3).sid === 'photo-3', l);
await va('DELETE', S + 'photo-3', A); l = await liste(A);
t('effacée : la sauvegarde et son lien disparaissent', !l.some(x => x.sid === 'photo-3' || x.code === c3) && ![...M.keys()].some(k => k.includes('photo-3') || k.startsWith('analyses/' + c3)), l);

await Promise.all(['p-aaaa', 'p-bbbb', 'p-cccc'].map(s => va('PUT', S + s, A, corps()))); l = await liste(A);
t('trois sauvegardes en même temps : aucune perdue', ['p-aaaa', 'p-bbbb', 'p-cccc'].every(s => l.some(x => x.sid === s)), l.map(x => x.sid));
for (let i = 0; i < 50; i++) await va('PUT', S + 'suite-' + i, A, corps()); l = await liste(A);
t('au-delà de 50 : la plus ancienne laisse sa place, fichier compris', l.length === 50 && !M.has('sauvegardes/' + A + '/photo-1.json') && [...M.keys()].filter(k => k.startsWith('sauvegardes/' + A)).length === 50, l.length);
const ce = (await lien()).j.code, cn = (await lien()).j.code; EXEMPLES.push(ce);
for (let i = 0; i < 55; i++) await va('PUT', S + 'encore-' + i, A, corps()); l = await liste(A);
t('lien d’exemple : toujours là après 55 autres, l’ordinaire est lâché', l.length === 51 && l[50].code === ce && M.has('gardees/' + ce) && JSON.parse(M.get('analyses/' + ce + '.json').v).garde === true && !M.has('gardees/' + cn) && JSON.parse(M.get('analyses/' + cn + '.json').v).garde === false, l.length);
await va('PUT', S + 'photo-b', B, corps()); await va('POST', '/api/compte/effacer', A);
t('compte supprimé : tout est effacé, rien chez les autres', ![...M.keys()].some(k => k.includes(A)) && (await liste(B)).length === 1, [...M.keys()]);
// Analyse reçue par lien : la lecture du lien, puis une copie dans le compte de la personne
const face = { L: [4, 8, 92, 96, 4, 8, 92, 96], ia: { j: { zones: [{ critere: 'coins', x: 12, y: 34, quoi: { fr: 'l\'usure "blanche" <img src=x onerror=alert(1)>' } }], __proto__x: 1 } }, corr: { z: { 0: { v: 'ok' } }, add: [] } };
const c4 = (await lien({ carte: 'en:base1:2', psa: 5, marge: true, lecture: { lang: 'fr', type: 'cls', recto: face }, jeton: undefined })).j.code;
M.set('analyses/' + c4 + '-recto.jpg', { v: 'x', etag: 'e' });
const q = await va('GET', '/api/analyse/' + c4 + '/lecture');
t('lien : traits, défauts et corrections, sans compte', q.s === 200 && q.j.faces.join() === 'recto' && q.j.lecture.recto.ia.j.zones[0].x === 12 && q.j.lecture.recto.corr.z[0].v === 'ok' && q.j.carte === 'en:base1:2' && q.j.psa === 5, q);
t('lien : aucun texte ne peut devenir du code', !/[<>]|\\"|'/.test(JSON.stringify(q.j.lecture)), q.j.lecture);
t('lien : rien de l’auteur (compte, clé)', !/uid|cle|jeton/.test(JSON.stringify(q.j)), q.j);
const pg = async c => (await analyse(new Request('https://x/' + c), env, new URL('https://x/' + c))).text();
t('page du lien : le bouton est là', (await pg(c4)).includes('garder=' + c4));
await va('PUT', S + 'lien-' + c4, B, corps({ recu: c4 })); await va('PUT', S + 'lien-' + c4, B, corps({ recu: c4, psa: 9 })); l = await liste(B);
t('reçue deux fois : une seule copie, jamais remplacée', l.filter(x => x.sid === 'lien-' + c4).length === 1 && l.find(x => x.sid === 'lien-' + c4).psa === 5 && !l.find(x => x.sid === 'lien-' + c4).code, l);
const c5 = (await lien({ marge: true, lecture: { recto: face } })).j.code; await va('PUT', S + 'lien-' + c5, A, corps({ recu: c5 }));
t('son propre lien : pas de deuxième ligne', (await liste(A)).length === 1, await liste(A));
await va('DELETE', '/api/compte/analyses/' + c5, A);
t('lien effacé : sa lecture aussi', !M.has('analyses/' + c5 + '-lecture.json') && (await va('GET', '/api/analyse/' + c5 + '/lecture')).s === 404);
const c6 = (await lien({ seul: true, marge: true, recto: { lr: 50, tb: 50, l: [0, 5, 95, 100, 0, 5, 95, 100] } })).j.code; M.set('analyses/' + c6 + '-recto.jpg', { v: 'x', etag: 'e' });
const q6 = await va('GET', '/api/analyse/' + c6 + '/lecture');
t('lien d’un centrage d’avant : ses traits suffisent', q6.s === 200 && Math.abs(q6.j.lecture.recto.L[0] - 3.7037) < .001 && Math.abs(q6.j.lecture.recto.L[3] - 96.2963) < .001, q6.j);
const c7 = (await lien({ marge: true })).j.code; M.set('analyses/' + c7 + '-recto.jpg', { v: 'x', etag: 'e' });
t('lien d’une analyse d’avant : pas de bouton', !(await pg(c7)).includes('garder=') && (await va('GET', '/api/analyse/' + c7 + '/lecture')).s === 404);
process.exit(rates ? 1 : 0);
