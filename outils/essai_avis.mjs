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
// Chaque appareil d'essai a sa connexion (une adresse tirée de son numéro), sauf si « ip » est donnée ; « lien » : un autre lien
const ipDe = c => '10.' + [...createHash('sha256').update(String((c && c.app) || '')).digest().subarray(0, 3)].join('.');
const va = (quoi, corps, jeton, q = '', ip = ipDe(corps), lien = code) => routesAvis(new Request('https://x/api/analyse/' + lien + '/' + quoi + q, corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'cf-connecting-ip': ip, ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) } } : {}), env, new URL('https://x/api/analyse/' + lien + '/' + quoi + q), async x => createHash('sha256').update(x).digest('hex'), null, null, uidDe).then(r => r.json());
const app = l => l.repeat(20), def = (x, t = 'rayure') => ({ f: 'recto', x, y: 50, t });
// Points hors première participation (10 points, une seule fois), contrôlée à part
const tot = async u => { const o = await env.R2.get('points/' + u + '.json'); return o ? await o.json() : { t: 0 }; };
const pts = async u => { const p = await tot(u); return p.t - (p.pr ? PREMIERE : 0); };
const cla = async () => { const k = [...env.R2.M.keys()].find(k => k.startsWith('classement/')); return k ? JSON.parse(env.R2.M.get(k).v) : {}; };

console.log('La notification ouvre le défaut pointé');
{ const f0 = globalThis.fetch, liens = [], e2 = { R2: fauxR2(), SUPABASE_SERVICE_KEY: 'x' }; let r; globalThis.fetch = async (u, o) => { if (/notifier/.test(u)) liens.push(JSON.parse(o.body).lien); return f0(u, o); };
  for (const [c, d] of [['mnpqr', [def(10)]], ['mnpqs', []]]) { await e2.R2.put('analyses/' + c + '.json', JSON.stringify({ pub: true, marge: true, exp, cree: Date.now(), uid: 'proprio' }));
    r = await (await routesAvis(new Request('https://x/api/analyse/' + c + '/avis', { method: 'POST', body: JSON.stringify({ app: app('z'), d, n: 7 }), headers: { 'cf-connecting-ip': '10.9.9.9' } }), e2, new URL('https://x/api/analyse/' + c + '/avis'), async s => s, null, null, uidDe)).json(); if (c === 'mnpqr') liens.id = r.id; }
  globalThis.fetch = f0; 
  point('un défaut pointé : le lien porte l’analyse et ce défaut', liens[0] === '#/analyses?avis=mnpqr&d=' + liens.id + '0', JSON.stringify(liens));
  point('une note seule : le lien porte l’analyse', liens[1] === '#/analyses?avis=mnpqs', JSON.stringify(liens)); }

console.log('Remercier');
{ const f0 = globalThis.fetch, envois = [], e3 = { R2: fauxR2(), SUPABASE_SERVICE_KEY: 'x' }, c = 'mnpqt'; globalThis.fetch = async (u, o) => { if (/notifier/.test(u)) envois.push(JSON.parse(o.body)); return f0(u, o); };
  await e3.R2.put('analyses/' + c + '.json', JSON.stringify({ pub: true, exp, cree: Date.now(), uid: C, nom: 'Lugia V' }));
  const ici = async (quoi, corps, jeton, q = '') => { const url = 'https://x/api/analyse/' + c + '/' + quoi + q, r = await routesAvis(new Request(url, { method: corps ? 'POST' : 'GET', ...(corps ? { body: JSON.stringify(corps) } : {}), headers: { 'cf-connecting-ip': '10.8.8.8', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) } }), e3, new URL(url), async x => x, null, async x => jeton === 'bon:' + x.uid, uidDe); return { s: r.status, j: await r.json() }; };
  const avA = (await ici('avis', { app: app('f'), d: [def(20)] }, 'bon:' + A)).j; await ici('avis', { app: app('g'), n: 8 }); await ici('avis', { app: app('h'), n: 9 }, 'bon:' + C); envois.length = 0;
  const gens = (await ici('avis', null, 'bon:' + C)).j.gens, gA = gens.find(g => g.compte && !g.moi), gS = gens.find(g => !g.compte), moi = gens.find(g => g.moi);
  point('le propriétaire voit qui a un compte, et son propre avis à part', gens.length === 3 && gA.d === 1 && gS && moi, JSON.stringify(gens));
  point('les visiteurs ne reçoivent pas cette liste', !('gens' in (await ici('avis')).j));
  point('un visiteur ne peut pas remercier, ni le propriétaire se remercier', (await ici('merci', { par: gA.par }, 'bon:' + B)).s === 404 && (await ici('merci', { par: moi.par }, 'bon:' + C)).s === 404 && !envois.length);
  await ici('merci', { par: gA.par }, 'bon:' + C); await ici('merci', { par: gA.par }, 'bon:' + C);
  point('avec un compte : une seule notification, qui ouvre son défaut', envois.length === 1 && envois[0].comptes[0] === A && envois[0].lien === `#/defauts?lien=${c}&vis=${avA.id}0` && envois[0].texte.includes('Lugia V'), JSON.stringify(envois));
  await ici('merci', { par: gS.par }, 'bon:' + C);
  point('sans compte : rien n’est envoyé, la page du lien le lui dira', envois.length === 1 && (await ici('avis', null, null, '?app=' + app('g'))).j.moi.merci === 1 && !(await ici('avis', null, null, '?app=' + app('k'))).j.moi.merci);
  globalThis.fetch = f0; }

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

console.log('Avis sans compte : 5 par connexion, par lien et par jour (31/12/2026)');
for (const l of ['fghjk', 'mnpqr']) await env.R2.put('analyses/' + l + '.json', JSON.stringify({ pub: true, exp, cree: Date.now() }));
const box = i => '2001:db8:12:34:' + (i + 1).toString(16) + '::1', nv = i => 'n' + ch(i); // une même box : 4 premiers groupes identiques
const L1 = (i, corps = { n: 5 }, jeton, ip = box(i), lien = 'fghjk') => va('avis', { app: nv(i), ...corps }, jeton, '', ip, lien);
const vague = await Promise.all(Array.from({ length: 12 }, (_, i) => L1(i)));
const pris = vague.map((x, i) => x.ok ? i : -1).filter(i => i >= 0), non = vague.map((x, i) => x.erreur === 'connexion' ? i : -1).filter(i => i >= 0);
point('douze appareils ensemble sur une connexion : 5 avis', pris.length === 5 && non.length === 7 && (await va('avis', null, '', '', '', 'fghjk')).personnes === 5, JSON.stringify([pris, non]));
point('un avis déjà donné se change', (await L1(pris[0], { n: 9 })).ok === true);
point('… et se redonne après avoir été retiré', (await L1(pris[0], {})).ok === true && (await L1(pris[0], { n: 8 })).ok === true);
point('avec un compte : accepté', (await L1(non[0], { n: 5 }, 'bon:' + B)).ok === true);
point('une autre connexion : acceptée', (await L1(non[1], { n: 5 }, '', '10.9.8.7')).ok === true);
point('un autre lien : accepté', (await L1(non[2], { n: 5 }, '', box(0), 'mnpqr')).ok === true);
// Une connexion qui passe de photo en photo (01/01/2027) : 30 avis par jour, tous liens réunis
let passes = 0, refus = 0; for (let k = 0; k < 8; k++) { const l = 'qqqq' + 'abcdefgh'[k]; await env.R2.put('analyses/' + l + '.json', JSON.stringify({ pub: true, exp, cree: Date.now() })); for (let i = 0; i < 5; i++) { const x = await L1(i, { n: 5 }, '', '10.1.1.1', l); if (x.ok) passes++; else if (x.erreur === 'connexion') refus++; } }
point('40 avis sur 8 photos depuis une connexion : 30 passent', passes === 30 && refus === 10, [passes, refus].join());
point('… avec un compte, toujours accepté', (await L1(4, { n: 5 }, 'bon:' + B, '10.1.1.1', 'qqqqh')).ok === true);
const lim = [...env.R2.M.keys()].filter(k => k.startsWith('limites/'));
point('rien ne garde l’adresse ni le numéro de l’appareil', lim.length > 0 && !lim.some(k => /2001|10\.9/.test(k + env.R2.M.get(k).v) || env.R2.M.get(k).v.split(' ').some(x => !/^[0-9a-f]{5}$/.test(x))), lim.slice(0, 2).join());

console.log(`\n${bons} points bons sur ${total}`);
process.exit(bons === total ? 0 : 1);
