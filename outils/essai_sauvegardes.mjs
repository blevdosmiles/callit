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
// Photo fine d'un lien neuf (01/01/2027) : la clé du lien, une vraie photo de 3 Mo au plus, effacée avec la face ou le lien
const c8 = await lien({ marge: true }).then(r => r.j), F8 = 'analyses/' + c8.code + '-fine-recto.jpg', jpg = n => { const b = new Uint8Array(n); b.set([255, 216, 255]); return b; };
const met = async (quoi, b, cle = c8.cle) => { const url = `https://x/api/analyse/${c8.code}/${quoi}?cle=${cle}`; return (await analyse(new Request(url, { method: 'PUT', body: b }), env, new URL(url))).status; };
t('photo fine : refusée sans la clé, trop grosse, ou si ce n’est pas une photo', await met('fine-recto', jpg(5000), 'fausse') === 404 && await met('fine-recto', jpg(3000001)) === 400 && await met('fine-recto', new Uint8Array(5000)) === 400 && !M.has(F8));
t('photo fine : rangée avec son lien', await met('fine-recto', jpg(2500000)) === 200 && M.has(F8));
const parCompte = async u => { const url = `https://x/api/analyse/${c8.code}/fine-recto`; return (await analyse(new Request(url, { method: 'PUT', body: jpg(5000), headers: u ? { authorization: 'Bearer ' + jeton(u) } : {} }), env, new URL(url))).status; };
t('photo fine sans la clé : le compte du propriétaire oui, un autre ou personne non', await parCompte(A) === 200 && await parCompte(B) === 404 && await parCompte(null) === 404);
t('face remplacée : l’ancienne photo fine part', await met('recto', jpg(5000)) === 200 && !M.has(F8));
await met('fine-recto', jpg(5000)); await va('DELETE', '/api/compte/analyses/' + c8.code, A);
t('lien effacé : la photo fine aussi', ![...M.keys()].some(k => k.startsWith('analyses/' + c8.code)), [...M.keys()].filter(k => k.includes(c8.code)));
// Demande d'avis coupée puis remise (02/01/2027) : même lien, même ligne, et les photos qui arrivent en même temps n'effacent pas le choix
const C9 = 'cccccccc-3333', trait = { lr: 50, tb: 50, l: [0, 5, 95, 100, 0, 5, 95, 100] }, c9 = (await lien({ jeton: jeton(C9), seul: true, cseul: true, marge: true, recto: trait })).j;
const fiche9 = () => JSON.parse(M.get('analyses/' + c9.code + '.json').v), met9 = async (quoi, b, cle = c9.cle) => { const url = `https://x/api/analyse/${c9.code}/${quoi}?cle=${cle}`; return (await analyse(new Request(url, { method: 'PUT', body: b }), env, new URL(url))).status; };
t('avis : pas sans la clé du lien', await met9('pub', '{"pub":false}', 'fausse') === 404 && fiche9().pub === true);
await Promise.all([met9('recto', jpg(5000)), met9('image', jpg(5000)), met9('pub', '{"pub":false,"seul":true}')]); l = await liste(C9);
t('avis coupé pendant l’envoi des photos : rien ne se perd', fiche9().pub === false && fiche9().seul === false && !!fiche9().image && !!fiche9().faces.recto && !(await pg(c9.code)).includes('avis-cfg'), fiche9());
t('avis coupé : toujours une seule ligne', l.length === 1 && l[0].code === c9.code && l[0].pub === false && l[0].seul === true, l);
await met9('pub', '{"pub":true,"seul":true}'); l = await liste(C9);
t('avis remis : le vote revient, même ligne', l.length === 1 && l[0].pub === true && fiche9().seul === true && (await pg(c9.code)).includes('avis-cfg'), l);
// Centrages gardés (31/12/2026) : dits comme tels, et les premiers à laisser leur place au-delà de 50
const D = 'dddddddd-4444', cen = (x = {}) => corps({ psa: 10, cen: [52, 48], rec: { recto: { img: IMG, L }, ia: { recto: null, verso: null } }, ...x });
await va('PUT', S + 'centr-1', D, cen()); await va('PUT', S + 'analy-1', D, corps({ cen: [52, 52] })); l = await liste(D);
t('centrage seul : dit comme tel, avec ses chiffres', l[1].sid === 'centr-1' && l[1].seul === true && l[1].cen.join() === '52,48' && l[0].sid === 'analy-1' && !l[0].seul, l);
await va('PUT', S + 'centr-1', D, corps()); l = await liste(D);
t('centrage analysé ensuite : la même ligne devient une analyse', l.length === 2 && l[0].sid === 'centr-1' && !l[0].seul && l[0].psa === 5, l);
await va('PUT', S + 'centr-x', D, cen({ cen: ['<b>', 48.4] })); l = await liste(D);
t('chiffres de centrage impossibles : jamais rendus', l[0].seul === true && !l[0].cen, l[0]);
await va('DELETE', S + 'centr-x', D);
await va('PUT', S + 'centr-2', D, cen()); await va('PUT', S + 'centr-3', D, cen()); for (let i = 0; i < 47; i++) await va('PUT', S + 'plein-' + i, D, corps());
l = await liste(D); const la = s => l.some(x => x.sid === s);
t('51e : le plus ancien centrage part, pas la plus ancienne analyse', l.length === 50 && !la('centr-2') && la('centr-3') && la('analy-1') && !M.has('sauvegardes/' + D + '/centr-2.json'), l.length);
await va('PUT', S + 'centr-4', D, cen()); l = await liste(D);
t('un centrage ajouté reste, même quand la liste est pleine', l.length === 50 && l[0].sid === 'centr-4' && !la('centr-3') && la('analy-1'), l.length);
await va('PUT', S + 'plein-x', D, corps()); await va('PUT', S + 'plein-y', D, corps()); l = await liste(D);
t('plus de centrage : la plus ancienne analyse laisse sa place', l.length === 50 && !la('centr-4') && !la('analy-1') && la('centr-1'), l.map(x => x.sid));
// Gardés avant que la ligne le dise (matin du 31/12/2026) : lu une fois dans la sauvegarde, puis noté
const E = 'eeeeeeee-5555'; await va('PUT', S + 'vieux-1', E, cen()); await va('PUT', S + 'vieux-2', E, corps()); await va('PUT', S + 'vieux-3', E, cen({ rec: { type: 'ecard', verso: { img: IMG, L }, ia: {} } }));
const ke = [...M.keys()].find(k => k.includes(E) && !k.startsWith('sauvegardes/')), sansDire = () => M.set(ke, { v: JSON.stringify(JSON.parse(M.get(ke).v).map(({ seul, cen, def, mesure, langue, ...x }) => x)), etag: 'v' + ++n });
sansDire(); l = await liste(E);
t('centrage gardé avant : reconnu, avec ses chiffres', l.map(x => x.sid + x.seul + x.cen).join() === 'vieux-3truenull,vieux-2falsenull,vieux-1true50,50' && JSON.parse(M.get(ke).v).every(x => typeof x.seul === 'boolean'), l);
const lus = []; const get0 = env.R2.get; env.R2.get = k => { lus.push(k); return get0(k); }; await liste(E); env.R2.get = get0;
t('… et lu une seule fois', !lus.some(k => k.startsWith('sauvegardes/')), lus);
// Nombre de défauts, le même que sur l'écran de l'analyse (31/12/2026)
const Z = (critere, x, y, type = '') => ({ critere, x, y, type }), H = 'hhhhhhhh-6666', deuxFaces = (r, v, corr = {}) => corps({ rec: { recto: { img: IMG, L }, verso: { img: IMG, L }, ia: { recto: { j: { zones: r } }, verso: { j: { zones: v } } }, corr } });
const nd = async (sid, c) => { await va('PUT', S + sid, H, c); return (await liste(H)).find(x => x.sid === sid).def; };
t('défauts : le nombre de l’appli', await nd('defau-1', corps({ def: 13 })) === 13);
t('défauts : nombre impossible, compté dans la lecture', await nd('defau-2', { ...deuxFaces([Z('coins', 5, 5), Z('bords', 50, 2)], []), def: '<b>' }) === 2);
t('défauts : un coin vu des deux côtés compte une fois', await nd('defau-3', deuxFaces([Z('coins', 5, 5), Z('surface', 40, 40, 'rayure')], [Z('coins', 95, 6), Z('surface', 60, 40, 'tache')])) === 3);
t('défauts : un pli vu des deux côtés compte une fois', await nd('defau-4', deuxFaces([Z('surface', 40, 40, 'pli')], [Z('surface', 58, 42, 'pli')])) === 1);
t('défauts : retirés et ajoutés par la personne', await nd('defau-5', deuxFaces([Z('coins', 5, 5), Z('bords', 50, 2)], [], { recto: { z: { 0: { v: 'no' } }, add: [{ k: 'surface', x: 30, y: 30 }, { k: 'coins', x: 95, y: 95 }] } })) === 3);
t('défauts : analyse sans défaut, puis centrage', await nd('defau-6', deuxFaces([], [])) === 0 && await nd('defau-7', cen({ def: 4 })) === null);
const kh = [...M.keys()].find(k => k.includes(H) && !k.startsWith('sauvegardes/')); M.set(kh, { v: JSON.stringify(JSON.parse(M.get(kh).v).map(({ def, ...x }) => x)), etag: 'v' + ++n }); l = await liste(H);
t('gardée avant que la ligne le dise : comptée une fois, le reste ne bouge pas', l.map(x => x.sid.slice(-1) + ':' + x.def).join() === '7:null,6:0,5:3,4:1,3:3,2:2,1:0' && l[0].cen.join() === '52,48' && JSON.parse(M.get(kh).v).every(x => x.def !== undefined), l.map(x => x.sid + ' ' + x.def));
// Le centrage dit aussi pour une analyse : il relie un centrage aux défauts trouvés sur le même exemplaire (31/12/2026)
const J = 'jjjjjjjj-8888', mes = async (sid, c) => { await va('PUT', S + sid, J, c); return ((await liste(J)).find(x => x.sid === sid).mesure || []).join(); };
const uneF = { img: IMG, L }, deuxF = { recto: uneF, verso: uneF, lang: 'fr', ia: { recto: { j: {} } } };
t('mesure : celle de l’appli, sinon celle des traits', await mes('mesu-1', corps({ mesure: [57, 44, null, null] })) === '57,44,,' && await mes('mesu-2', corps()) === '50,50,,' && await mes('mesu-3', corps({ mesure: ['<b>', 44, 1, 200] })) === '50,50,,');
t('mesure de chaque face, et bordures inégales par dessin', await mes('mesu-4', cen({ rec: deuxF })) === '50,50,50,50' && await mes('mesu-5', corps({ rec: { type: 'ecard', recto: uneF, ia: { recto: { j: {} } } } })) === ',,,' && await mes('mesu-6', corps({ mesure: [null, null, 51, 47] })) === ',,51,47');
t('langue de la carte : dite, jamais autre chose', (await liste(J)).map(x => x.langue).join() === ',,fr,,,' && (await va('PUT', S + 'mesu-6', J, corps({ rec: { ...deuxF, lang: '<b>' } }))).s === 200 && (await liste(J))[0].langue === '');
const kj = [...M.keys()].find(k => k.includes(J) && !k.startsWith('sauvegardes/')); M.set(kj, { v: JSON.stringify(JSON.parse(M.get(kj).v).map(({ mesure, langue, def, ...x }) => ({ ...x, def: x.sid === 'mesu-1' ? 7 : def }))), etag: 'v' + ++n }); l = await liste(J);
t('gardée avant que la ligne dise sa mesure : lue une fois, le nombre de défauts ne bouge pas', l.map(x => x.sid.slice(-1) + ':' + x.mesure + x.langue).join(' ') === '6:50,50,50,50 5:,,, 4:50,50,50,50fr 3:50,50,, 2:50,50,, 1:50,50,,' && l[5].def === 7 && JSON.parse(M.get(kj).v).every(x => x.mesure !== undefined), l.map(x => ({ ...x, mini: '' })));
// Usure vue par le centrage lui-même (usure.js) : dite dans la liste, comme les défauts d'une analyse (31/12/2026)
const K = 'kkkkkkkk-9999', us = async () => (await liste(K)).map(x => x.sid.slice(-1) + ':' + x.usure).join(' ');
await va('PUT', S + 'usure-1', K, cen({ usure: 'v' })); await va('PUT', S + 'usure-2', K, cen({ usure: '' })); await va('PUT', S + 'usure-3', K, cen()); await va('PUT', S + 'usure-4', K, cen({ usure: '<b>' })); await va('PUT', S + 'usure-5', K, corps({ usure: 'rv' }));
t('usure d’un centrage : vue, rien vu, pas regardée ; jamais pour une analyse', await us() === '5:null 4:null 3:null 2: 1:v', await us());
const note = (u, v) => va('PUT', '/api/compte/usure', u, { vues: v });
t('centrages gardés avant : la réponse de l’appli est notée, et rien d’autre', (await note(K, { 'usure-3': 'rv', 'usure-4': '', 'usure-5': 'v', 'usure-1': 'x', 'inconnu-1': 'v' })).s === 200 && await us() === '5:null 4: 3:rv 2: 1:v' && (await liste(K))[2].cen.join() === '52,48', await us());
t('usure : compte obligatoire, chacun sa liste, demande illisible refusée', (await note(null, { 'usure-2': 'v' })).s === 401 && (await note(A, { 'usure-2': 'v' })).s === 200 && await us() === '5:null 4: 3:rv 2: 1:v' && (await note(K, null)).s === 400 && (await note(K, { 'usure-2': 'v'.repeat(6000) })).s === 400, await us());
const lu = (await lien({ cseul: true, pub: false, usure: 'r', jeton: jeton(K) })).j.code; l = await liste(K); t('lien d’un centrage : l’usure suit', l[0].code === lu && l[0].usure === 'r', l[0]);
const dl = (n, x = 10) => ({ k: 'coins', f: 'recto', x, y: 10, t: 6, n }), ld = (await lien({ marge: true, defs: [dl(1), dl(2, 90), { ...dl(1, 90), f: 'verso' }], jeton: jeton(H) })).j.code; l = await liste(H);
t('défauts d’un lien : chaque numéro une fois', l[0].code === ld && l[0].def === 2 && !l[0].seul && l[0].mesure.join() === '50,50,,' && l[0].langue === '', l[0]);
const lv = (await lien({ seul: true, pub: true, marge: true, recto: { lr: 55, tb: 51, l: [0, 5, 95, 100, 0, 5, 95, 100] }, jeton: jeton(E) })).j.code; l = await liste(E);
t('centrage mis au vote avant : dit comme tel', l[0].code === lv && l[0].seul === true && l[0].cen.join() === '55,51' && l[0].mesure.join() === '55,51,,', l[0]);
const lc = (await lien({ cseul: true, pub: false, langue: 'it', verso: { lr: 47, tb: 53 }, jeton: jeton(D) })).j.code; l = await liste(D);
t('lien d’un centrage : dit comme tel aussi, ses deux faces et sa langue', l[0].code === lc && l[0].seul === true && l[0].cen.join() === '50,50' && l[0].mesure.join() === '50,50,47,53' && l[0].langue === 'it', l[0]);
process.exit(rates ? 1 : 0);
