// Analyses sauvegardées dans le compte (cloudflare/comptes.js) : node outils/essai_sauvegardes.mjs
// Faux stockage en mémoire, faux comptes (jeton « bon… : <compte> ») : rien ne sort de la machine.
import { analyse } from '../cloudflare/analyse.js';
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
await va('PUT', S + 'photo-b', B, corps()); await va('POST', '/api/compte/effacer', A);
t('compte supprimé : tout est effacé, rien chez les autres', ![...M.keys()].some(k => k.includes(A)) && (await liste(B)).length === 1, [...M.keys()]);
process.exit(rates ? 1 : 0);
