// Essai local des avis des visiteurs et des points (cloudflare/avis.js, points.js) : node outils/essai_avis.mjs
// Faux stockage en mémoire, qui refuse comme le vrai une écriture quand le fichier a changé depuis sa lecture.
// Rien ne sort de la machine (la recherche des pseudos est coupée).
import { createHash } from 'node:crypto';
import { routesAvis } from '../cloudflare/avis.js';
import { effacerPoints, PREMIERE } from '../cloudflare/points.js';

globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
let bons = 0, total = 0;
const point = (nom, ok, vu = '') => { total++; if (ok) bons++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + vu)); };

function fauxR2() {
  const M = new Map(); let n = 0;
  const lente = () => new Promise(r => setTimeout(r, Math.random() * 4));
  return {
    M,
    async get(k) { await lente(); const o = M.get(k); return o ? { etag: o.etag, json: async () => JSON.parse(o.v), text: async () => o.v } : null; },
    async put(k, v, opt = {}) {
      await lente(); const o = M.get(k), si = opt.onlyIf;
      if (si instanceof Headers ? (si.get('if-none-match') === '*' && o) : (si && si.etagMatches && (!o || o.etag !== si.etagMatches))) return null;
      M.set(k, { v: String(v), etag: 'e' + (++n) }); return { key: k };
    },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => M.delete(x)); },
    async list({ prefix }) { return { objects: [...M.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })), truncated: false }; }
  };
}
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const env = { R2: fauxR2() };
const code = 'abcde', exp = Date.now() + 864e5;
await env.R2.put('analyses/' + code + '.json', JSON.stringify({ pub: true, exp, cree: Date.now(), uid: 'proprio' }));
// Jeton « bon:<compte> » : connecté ; tout autre jeton : connexion expirée
const uidDe = async r => { const m = (r.headers.get('authorization') || '').match(/^Bearer bon:(.+)$/); return m ? m[1] : null; };
const va = (quoi, corps, jeton, q = '') => routesAvis(new Request('https://x/api/analyse/' + code + '/' + quoi + q, corps ? { method: 'POST', body: JSON.stringify(corps), headers: jeton ? { authorization: 'Bearer ' + jeton } : {} } : {}), env, new URL('https://x/api/analyse/' + code + '/' + quoi + q), async x => createHash('sha256').update(x).digest('hex'), null, null, uidDe).then(r => r.json());
const app = l => l.repeat(20), def = (x, t = 'rayure') => ({ f: 'recto', x, y: 50, t });
// Points hors première participation (10 points, une seule fois), contrôlée à part
const tot = async u => { const o = await env.R2.get('points/' + u + '.json'); return o ? await o.json() : { t: 0 }; };
const pts = async u => { const p = await tot(u); return p.t - (p.pr ? PREMIERE : 0); };
const cla = async () => { const k = [...env.R2.M.keys()].find(k => k.startsWith('classement/')); return k ? JSON.parse(env.R2.M.get(k).v) : {}; };

console.log('Un défaut retenu rapporte un point, une seule fois');
const r1 = await va('avis', { app: app('a'), d: [def(10)] }, 'bon:' + A);
const id = r1.id + '0';
await va('avis', { app: app('b'), v: { [id]: 1 } }, 'bon:' + B);
point('retenu après le vote d’un autre compte : 1 point', await pts(A) === 1, await pts(A));
// Dix avis arrivent ensemble : les points ne doivent pas être comptés plusieurs fois
await Promise.all(Array.from({ length: 10 }, (_, i) => va('avis', { app: app('b'), v: { [id]: 1 }, n: 1 + i % 5 }, 'bon:' + B))); // notes 1 à 5 : la note 7 sert plus bas au test de la connexion expirée
point('dix envois en même temps : toujours 1 point', await pts(A) === 1, await pts(A));
point('… et 1 point au classement du mois', (await cla())[A] === 1, JSON.stringify(await cla()));

console.log('Connexion expirée');
await va('avis', { app: app('a'), d: [def(10)], n: 8 }, 'expiré');
let o = JSON.parse(env.R2.M.get([...env.R2.M.keys()].find(k => k.includes('-avis/') && JSON.parse(env.R2.M.get(k).v).d.length)).v);
point('l’avis reste à son compte', o.u === A, o.u);
point('ses points ne repartent pas', await pts(A) === 1, await pts(A));
await va('avis', { app: app('c'), n: 7 }, 'expiré');
point('un nouvel avis avec une connexion expirée reste sans compte', ![...env.R2.M.values()].some(x => x.v.includes('"n":7') && x.v.includes('"u"')));

console.log('Une place libérée puis reprise par un autre défaut');
await new Promise(r => setTimeout(r, 5));
await va('avis', { app: app('a'), d: [def(80, 'pli')] }, 'bon:' + A);
let pub = await va('avis');
point('le nouveau défaut ne reprend pas le vote de l’ancien', pub.defauts.length === 1 && pub.defauts[0].oui === 1 && !pub.defauts[0].retenu, JSON.stringify(pub.defauts[0]));
point('le point de l’ancien défaut est repris', await pts(A) === 0, await pts(A));
await new Promise(r => setTimeout(r, 5));
await va('avis', { app: app('b'), v: { [id]: -1 } }, 'bon:' + B);
await va('avis', { app: app('b'), v: { [id]: 1 } }, 'bon:' + B);
pub = await va('avis');
point('un vote donné après compte bien', pub.defauts[0].oui === 2 && pub.defauts[0].retenu, JSON.stringify(pub.defauts[0]));
await va('avis', { app: app('a'), d: [def(80, 'pli')], n: 9 }, 'bon:' + A);
pub = await va('avis');
point('modifier sa note ne remet pas les votes à zéro', pub.defauts[0].oui === 2, pub.defauts[0].oui);

console.log('« Ce centrage te paraît juste ? »');
const T8 = (x, y) => [0, x, 95, 100, 0, y, 95, 100], corr = (lr, tb) => ({ recto: { lr, tb, l: T8(4, 5) } });
const avant0 = (await va('avis')).juste;
point('rien compté avant le premier vote', avant0.oui === 0 && avant0.non === 0, JSON.stringify(avant0));
const ch = i => 'abcdefghijklmnopqrstuvwxyz'[i % 26].repeat(16) + String(i).padStart(4, '0');
for (let i = 0; i < 72; i++) await va('avis', { app: ch(i), j: 1 });
for (let i = 72; i < 100; i++) await va('avis', { app: ch(i), j: 1, c: i < 91 ? corr(49 + i % 3, 46) : i < 97 ? corr(42, 46) : corr(46, 60) });
pub = await va('avis'); const gr = pub.centrage.recto;
point('100 avis : 72 oui, 28 corrections (une correction n’est jamais aussi un oui)', pub.juste.oui === 72 && pub.juste.non === 28, JSON.stringify(pub.juste));
point('3 groupes, le plus nombreux d’abord', JSON.stringify(gr.g.map(x => [x.lr, x.tb, x.n])) === '[[50,46,19],[42,46,6],[46,60,3]]' && gr.reste === 0, JSON.stringify(gr.g.map(x => [x.lr, x.tb, x.n])));
point('chaque groupe a des traits à montrer', gr.g.every(x => x.l && x.l.length === 8 && x.qui.s === x.n));
await va('avis', { app: ch(80), c: { recto: { lr: 50, tb: 46, l: [0, 9, 5, 100, 0, 5, 95, 100] } } });
point('traits croisés : la mesure reste, les traits sont ignorés', (await va('avis')).centrage.recto.g[0].n === 19);

console.log('Première participation et compte créé après coup');
const D = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const g1 = await va('compte', { app: ch(3) }, 'bon:' + D), g2 = await va('compte', { app: ch(3) }, 'bon:' + D);
point('l’avis sans compte rejoint le compte : 10 points, une seule fois', g1.gain === PREMIERE && g2.gain === 0 && (await tot(D)).t === PREMIERE, JSON.stringify([g1, g2, await tot(D)]));
point('hors classement du mois', !(D in await cla()));
const g3 = await va('compte', { app: ch(3) }, 'bon:' + B);
point('l’avis d’un compte ne se prend pas', g3.erreur === 'pris', JSON.stringify(g3));
const P0 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
await env.R2.put('analyses/' + code + '.json', JSON.stringify({ pub: true, exp, cree: Date.now(), uid: P0 }));
await va('avis', { app: app('p'), j: 1 }, 'bon:' + P0);
point('le propriétaire ne gagne rien sur sa carte', (await tot(P0)).t === 0);
await env.R2.put('analyses/' + code + '.json', JSON.stringify({ pub: true, exp, cree: Date.now(), uid: null, cle: createHash('sha256').update('secret').digest('hex') }));
point('sans la bonne clé, un lien ne se prend pas', (await va('compte', {}, 'bon:' + D, '?cle=faux')).erreur === 'introuvable');
await va('compte', {}, 'bon:' + D, '?cle=secret');
o = JSON.parse(env.R2.M.get('analyses/' + code + '.json').v);
point('avec la clé, le lien rejoint le compte et y est gardé', o.uid === D && o.garde === true && env.R2.M.has('gardees/' + code), JSON.stringify(o));
point('… et ne change plus de compte', (await va('compte', {}, 'bon:' + B, '?cle=secret')).erreur === 'pris');

console.log('Suppression du compte');
await va('avis', { app: app('d'), n: 6 }, 'bon:' + C);
const avant = [...env.R2.M.keys()].filter(k => k.includes('-avis/')).length;
await effacerPoints(env, A);
const apres = [...env.R2.M.keys()].filter(k => k.includes('-avis/'));
point('son avis est effacé, ceux des autres restent', apres.length === avant - 1 && !apres.some(k => env.R2.M.get(k).v.includes(A)), avant + ' → ' + apres.length);
point('plus de points ni de place au classement', !env.R2.M.has('points/' + A + '.json') && !(A in await cla()) && !env.R2.M.has('avis-de/' + A + '.json'));
point('le compte C garde sa liste d’avis', env.R2.M.has('avis-de/' + C + '.json'));

console.log('Défauts de l’analyse contestés (31/12/2026)');
await va('avis', { app: app('m'), e: { 0: 1, 1: -1, 99: 1, x: 1, 2: 5 }, et: { 0: 'pli', 1: 'pli' } });
await va('avis', { app: app('n'), e: { 0: 1, 1: 1 }, et: { 0: 'pli', 1: 'nimporte' } });
const J = await va('avis', null, '', '?app=' + app('m'));
point('oui et non comptés par défaut', J.juges[0].oui === 2 && J.juges[1].oui === 1 && J.juges[1].non === 1 && J.nJ === 2, JSON.stringify(J.juges));
point('le type n’est compté qu’avec un oui, et s’il existe', J.juges[0].t.pli === 2 && !Object.keys(J.juges[1].t).length, JSON.stringify(J.juges));
point('numéros et valeurs inconnus ignorés, ma réponse relue', Object.keys(J.moi.e).join() === '0,1', JSON.stringify(J.moi.e));
await va('avis', { app: app('m') });
point('réponse vidée : elle ne compte plus', (await va('avis')).nJ === 1);

console.log(`\n${bons} points bons sur ${total}`);
process.exit(bons === total ? 0 : 1);
