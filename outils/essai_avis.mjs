// Essai local des avis des visiteurs et des points (cloudflare/avis.js, points.js) : node outils/essai_avis.mjs
// Faux stockage en mémoire, qui refuse comme le vrai une écriture quand le fichier a changé depuis sa lecture.
// Rien ne sort de la machine (la recherche des pseudos est coupée).
import { routesAvis } from '../cloudflare/avis.js';
import { effacerPoints } from '../cloudflare/points.js';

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
const va = (quoi, corps, jeton, q = '') => routesAvis(new Request('https://x/api/analyse/' + code + '/' + quoi + q, corps ? { method: 'POST', body: JSON.stringify(corps), headers: jeton ? { authorization: 'Bearer ' + jeton } : {} } : {}), env, new URL('https://x/api/analyse/' + code + '/' + quoi + q), async () => '', null, null, uidDe).then(r => r.json());
const app = l => l.repeat(20), def = (x, t = 'rayure') => ({ f: 'recto', x, y: 50, t });
const pts = async u => { const o = await env.R2.get('points/' + u + '.json'); return o ? (await o.json()).t : 0; };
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

console.log('Suppression du compte');
await va('avis', { app: app('d'), n: 6 }, 'bon:' + C);
const avant = [...env.R2.M.keys()].filter(k => k.includes('-avis/')).length;
await effacerPoints(env, A);
const apres = [...env.R2.M.keys()].filter(k => k.includes('-avis/'));
point('son avis est effacé, ceux des autres restent', apres.length === avant - 1 && !apres.some(k => env.R2.M.get(k).v.includes(A)), avant + ' → ' + apres.length);
point('plus de points ni de place au classement', !env.R2.M.has('points/' + A + '.json') && !(A in await cla()) && !env.R2.M.has('avis-de/' + A + '.json'));
point('le compte C garde sa liste d’avis', env.R2.M.has('avis-de/' + C + '.json'));

console.log(`\n${bons} points bons sur ${total}`);
process.exit(bons === total ? 0 : 1);
