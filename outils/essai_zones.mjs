// CallIt! · Essai de la lecture par zones (Précis et Expert, live.js : zonesPlanches, ZONES_PROMPT, zonesVersJ), 15/12/2026.
// 1. Rejoue de VRAIES réponses : 5 photos (Gengar recto et verso, Poussifeu, Mew, Noctali) lues 3 fois chacune en Précis avec
//    cette demande (15/12/2026, callitcards.com) : les 3 réponses de chaque photo étaient identiques, à un « caché » près.
//    Seuls les codes sont gardés ici (pas les photos).
// 2. Cas simples des règles fixes (codes → plafonds PSA, notes, textes, repères).
// 3. La vraie fonction de l'Analyse (CallItIA.bords) avec une fausse IA : combien de demandes partent, et avec quoi.
// 4. Pli ou rayure (31/12/2026) : 16 vraies réponses avec le bloc et les deux bouts de chaque défaut, et la place sur la carte
//    d'une marque peinte retrouvée dans les images envoyées ; l'avant et l'arrière comparés (deuxFaces).
// 5. Un seul petit point blanc sur un bord du dos (31/12/2026, Lugia V) : « 8 à 9 ».
// 6. Un défaut retiré parmi d'autres (31/12/2026, Pikachu Star, liens gj6k5 et j5kxz) : notes, phrases et état suivent.
// Usage : node outils/essai_zones.mjs   (lance un petit serveur local et ouvre l'appli dans Chromium)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = srv.address().port;


const N = { hg: 'net', hd: 'net', bg: 'net', bd: 'net' }, B = { gauche_haut: 'net', gauche_bas: 'net', droit_haut: 'net', droit_bas: 'net', haut: 'net', bas: 'net' };
const Z = o => Object.assign({ visible: true, coins: { ...N }, bords: { ...B }, plis: 'aucun', rayures: 'aucune', usure: 'non', taches: 'aucune', poil: false, ou: '', x: 0, y: 0 }, o);
// [photo, face, réponse lue 3 fois sur 3, note maximale attendue]
const VRAIES = [
  ['Gengar recto', 'recto', Z({ plis: 'leger', ou: 'fine ligne courbe claire près du texte', x: 70, y: 70 }), 4],
  ['Gengar verso', 'verso', Z({ coins: { ...N, hg: 'pointe', hd: 'pointe' }, bords: { ...B, gauche_haut: 'un_point', droit_haut: 'points_nets', droit_bas: 'points', haut: 'points' }, usure: 'legere', taches: 'point', ou: 'bord droit haut' }), 7],
  ['Poussifeu', 'recto', Z({}), 10],
  ['Mew', 'recto', Z({}), 10],
  ['Noctali recto', 'recto', Z({ bords: { ...B, droit_haut: 'un_point' }, taches: 'point', ou: 'petit point rouge sur le bord droit' }), 9],
];
const nav = await chromium.launch(), page = await nav.newPage();
await page.route(u => !u.href.startsWith('http://localhost:' + port), r => r.abort()); // rien ne sort : seul le code local tourne
const Z0 = { hg: 0, hd: 0, bg: 0, bd: 0 }, B0 = { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 };
const C = o => Object.assign({ visible: true, coins_blanc_mm: { ...Z0 }, coins_arrondis: [], bords_points: { ...B0 }, bords_continu_mm: { ...B0 }, plis: [{ mm: 0, x: 0, y: 0, ou: '' }], poils: [{ x: 0, y: 0 }], rayures: [{ x: 0, y: 0 }], taches: [{ mm: 0, x: 0, y: 0 }], frottements_pct: 0 }, o);
const bp = a => Object.fromEntries(Object.keys(B0).map((k, i) => [k, a[i]]));
// VRAIS comptes (15/12/2026, Précis, 7 faces lues 3 fois ; une ligne par réponse différente) : [photo, face, comptes, note maximale attendue]
// 103 cartes Beckett vendues chez Goldin : note finale, centrage, coins, bords, surface (24/12/2026)
const COMPTES = [
  ['Gengar recto (pli de 12 mm, les 3 lectures)', 'recto', C({ plis: [{ mm: 12, x: 72, y: 76, ou: 'fine ligne courbe près de Call of the Night' }], taches: [{ mm: 3, x: 63, y: 50 }] }), 4],
  ['Gengar verso', 'verso', C({ coins_blanc_mm: { ...Z0, hg: 0.3, hd: 0.3 }, bords_points: bp([1, 0, 15, 4, 6, 0]), bords_continu_mm: bp([0, 0, 0, 0, 3, 0]), taches: [{ mm: 1, x: 12, y: 68 }], frottements_pct: 3 }), 6],
  ['Poussifeu (3 lectures)', 'recto', C({}), 10],
  ['Mew en toploader (3 lectures)', 'recto', C({}), 10],
  ['Noctali recto (1 rayure dans le ciel, les 3 lectures)', 'recto', C({ rayures: [{ x: 78, y: 24 }], taches: [{ mm: 0.5, x: 96, y: 78 }] }), 6],
  ['Mew blanchi recto', 'recto', C({ bords_points: bp([1, 1, 0, 0, 0, 0]), taches: [{ mm: 1, x: 1, y: 75 }], frottements_pct: 3 }), 8],
  ['Mew blanchi verso, 18,5 mm de blanc continu', 'verso', C({ coins_blanc_mm: { hg: 0.5, hd: 0.5, bg: 0.5, bd: 0.5 }, bords_points: bp([5, 3, 2, 3, 15, 10]), bords_continu_mm: bp([3, 2, 1, 1.5, 6, 5]) }), 4],
  ['Mew blanchi verso, 15,5 mm', 'verso', C({ coins_blanc_mm: { hg: 0.5, hd: 0.5, bg: 0.3, bd: 0.3 }, bords_points: bp([5, 3, 4, 3, 15, 8]), bords_continu_mm: bp([2, 1, 1.5, 1, 6, 4]), frottements_pct: 3 }), 4],
  ['Mew blanchi verso, 20 mm', 'verso', C({ coins_blanc_mm: { hg: 0.5, hd: 0.5, bg: 0.5, bd: 0.5 }, bords_points: bp([5, 3, 3, 3, 15, 10]), bords_continu_mm: bp([3, 2, 2, 2, 6, 5]) }), 4],
  // 31/12/2026 : la tranche blanche de la carte, éclairée, suit tout un bord. Relevée à part, elle n'enlève rien : les points d'un bord usé restent comptés
  ['Tarountula arrière : ligne blanche en haut, aucun point (5 lectures sur 5)', 'verso', C({ bords_ligne: ['haut'] }), 10],
  ['Kadabra arrière, usé : ligne blanche sur 4 morceaux, 24 points comptés', 'verso', C({ coins_blanc_mm: { hg: 0.3, hd: 0.5, bg: 0.5, bd: 0.5 }, bords_points: bp([3, 3, 4, 3, 5, 6]), bords_continu_mm: bp([1, 1, 1, 1, 1.5, 3]), bords_ligne: ['droit_haut', 'droit_bas', 'haut', 'bas'] }), 5],
];
// VRAIES réponses du 31/12/2026 (demande avec « un trait fin qui part du bord de la carte […] est un pli, jamais une rayure ») :
// [photo, face, blocs, réponse, note maximale attendue, place du défaut en % de la carte découpée]. Le reste d'une réponse est à zéro.
const BLOCS4 = { taille: [1125, 1568], blocs: [[0, 0, 55, 55], [45, 0, 55, 55], [0, 45, 55, 55], [45, 45, 55, 55]] }, BLOCS2 = { taille: [1568, 1203], blocs: [[0, 0, 100, 55], [0, 45, 100, 55]] };
const pli = (mm, x1, y1, x2, y2) => ({ plis: [{ mm, bloc: 3, x1, y1, x2, y2, ou: '' }] }), points = (...a) => ({ bords_points: bp(a) });
const VUS_31 = [
  ...[[395, 1415, 415, 1490], [395, 1415, 440, 1500], [410, 1415, 440, 1535], [20, 1440, 75, 1530]].map((b, i) => [`carte pliée vue de face, lecture ${i + 1}`, 'recto', BLOCS4, { ...points(1, 0, 0, 1, 1, i < 3 ? 1 : 0), ...pli(8, ...b) }, 4, i < 3 ? [20.4, 96] : null]),
  ...[[22, 125, 1140, 450, 1480], [25, 130, 1140, 440, 1480]].map((b, i) => [`la même éclairée de côté, lecture ${i + 1}`, 'recto', BLOCS4, { ...points(0, 1, i, 0, 0, 0), ...pli(...b), frottements_pct: 10 - 2 * i }, 3, [14, 91]]),
  ...[[0, 0], [0, 0], [1, 1], [1, 1]].map((b, i) => [`la photo de face, trait effacé, lecture ${i + 1}`, 'recto', BLOCS4, points(0, 0, ...b, 0, 0), b[0] ? 8 : 10, null]),
  ['Noctali, rayure du ciel, lecture 1', 'recto', BLOCS2, { rayures: [{ bloc: 1, x1: 1110, y1: 395, x2: 1260, y2: 330 }], frottements_pct: 3 }, 6, [76, 17]],
  ['Noctali, rayure du ciel, lecture 2', 'recto', BLOCS2, { rayures: [{ bloc: 1, x1: 1130, y1: 420, x2: 1360, y2: 340 }], taches: [{ mm: 0.5, bloc: 1, x: 1488, y: 835 }], frottements_pct: 2 }, 6, [79, 17]],
  ...[[5, 150], [4, 140]].map(([h, x], i) => [`Gengar verso, lecture ${i + 1}`, 'verso', BLOCS2, { coins_blanc_mm: { ...Z0, hg: 0.3, hd: 0.3 }, ...points(1, 2, 15, 15, h, 0), bords_continu_mm: bp([0, 0, 0, 0, 1, 0]), taches: [{ mm: 1, bloc: 2, x, y: 530 }], frottements_pct: 3 }, 6, [9, 69]]),
  ['Poussifeu', 'recto', BLOCS2, {}, 10, null], ['Mew en toploader', 'recto', BLOCS2, {}, 10, null],
  ['carte pliée éclairée de côté, le même trait écrit deux fois : la ligne, puis un morceau', 'recto', BLOCS4, { ...points(0, 0, 0, 0, 0, 0), plis: [...pli(22, 30, 1060, 440, 1480).plis, ...pli(9, 130, 1150, 300, 1330).plis], frottements_pct: 3 }, 3, [11.5, 89.5]],
];
const appels = [], NET30 = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 'net'])); let reponse = C({ coins_blanc_mm: { ...Z0, hd: 1 } }); // NET30 : les bords lus à part, sans défaut (outils/essai_bords.mjs)
await page.route('https://api.anthropic.com/**', async r => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  const b = JSON.parse(r.request().postData() || '{}'), c = b.messages[0].content, txt = c.filter(x => x.type === 'text').map(x => x.text).join('\n'), zones = txt.includes('tu COMPTES et tu MESURES') && txt.includes('chacun avec sa place'), trente = txt.includes('en 30 cases numérotées');
  appels.push({ ligne: txt.includes('La liste des morceaux où une fine ligne blanche régulière suit tout le bord, même coupée.') && txt.includes('"bords_ligne":[]'), pli: txt.includes('part du bord de la carte et y entre sur 2 mm ou plus est un pli, jamais une rayure') && /"bloc", le numéro du bloc.*\((\d+) de large, (\d+) de haut\)/.test(txt), debut: c[0].type === 'text' && c[0].text === 'La carte entière :' && c[1].type === 'image', sorte: zones ? 'zones' : trente ? 'bords' : txt.includes('Tu es un correcteur PSA : juge') ? 'face' : 'autre', modele: b.model, images: c.filter(x => x.type === 'image').length, finition: txt.includes('FINITION-ESSAI') });
  const j = zones ? reponse : trente ? NET30 : { visible: true, plis: 'aucun', taches: 'aucune', coins_niveau: 'parfaits', bords_niveau: 'parfaits', surface_niveau: 'parfaite', coins: 'x', bords: 'x', surface: 'x', defauts: [], caches: [], fiabilite: 'bonne', etat: 'NM', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 }, zones: [], courts: {} };
  return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ id: 'msg_essai', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: JSON.stringify(j) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) });
});
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => window.CallItIA && CallItIA.zones && typeof CallItIA.zones.versJ === 'function', null, { timeout: 30000 });
const res = await page.evaluate(async ({ VRAIES, N, B, COMPTES, VUS_31, VIDE, BLOCS4 }) => {
  const Z = o => Object.assign({ visible: true, coins: { ...N }, bords: { ...B }, plis: 'aucun', rayures: 'aucune', usure: 'non', taches: 'aucune', poil: false, ou: '', x: 0, y: 0 }, o);
  const BOX = [10, 20, 60, 70], lire = (z, side) => CallItIA.zones.versJ(z, side || 'recto', BOX), cap = (z, side) => { const j = lire(z, side); return CallItIA.plafond(j, side || 'recto').cap; };
  const lignes = [], cas = [];
  for (const [nom, side, c, attendu] of COMPTES) { const j = CallItIA.zones.versJ(CallItIA.zones.comptes(c), side, BOX), cp = CallItIA.plafond(j, side).cap; lignes.push(`${nom} : note max ${cp} (${j.psa.join('-')}) · coins ${j.notes.coins}/5 « ${j.coins} » · bords ${j.notes.bords}/5 « ${j.bords} » · surface ${j.notes.surface}/5 « ${j.surface} »`); cas.push([`${nom} : ${attendu}`, cp === attendu && j.psa[1] === attendu]); }
  // Les notes sur 10 de l'analyse (ctrSur10, app/analyse.js) : les mêmes vrais comptes, avec le calcul de « Vérifier une annonce » (27/12/2026)
  const dix = (i, plus) => ctrSur10([{ face: COMPTES[i][1], j: Object.assign(CallItIA.zones.versJ(CallItIA.zones.comptes(COMPTES[i][2]), COMPTES[i][1], BOX), plus) }]), egal = (o, c, b, s) => o.coins === c && o.bords === b && o.surface === s;
  cas.push(['notes sur 10 : Gengar recto 10, 10, 4 ; verso 9, 6, 8 ; Poussifeu 10, 10, 10 ; Noctali 10, 10, 6', egal(dix(0), 10, 10, 4) && egal(dix(1), 9, 6, 8) && egal(dix(2), 10, 10, 10) && egal(dix(4), 10, 10, 6)]);
  cas.push(['notes sur 10 : ancienne analyse sans niveaux, d\'après ses notes sur 5', egal(ctrSur10([{ face: 'recto', j: { notes: { coins: 4, bords: 5, surface: 3 } } }]), 8, 10, 7)]);
  cas.push(['notes sur 10 : surface corrigée par le propriétaire, la lecture d\'origine ne compte plus', dix(2, { surface_lue: { avant: 6, note: 4.5 } }).surface === 4 && dix(2, { surface_lue: { avant: 6, note: 4.5 }, corr: { surface: { t: 'retire' } } }).surface === 10]);
  const mes = (lr, tb) => ({ lr, tb }), ce = (a, b) => (x => x && `${x.face} ${x.n}`)(ctrCentre10(a, b));
  cas.push(['centrage sur 10 : la face qui coûte le plus', ce(mes(50, 51), mes(54, 50)) === 'recto 10' && ce(mes(46, 54), mes(50, 50)) === 'recto 9.5' && ce(mes(52, 50), mes(75, 50)) === 'verso 8' && ce(null, mes(60, 50)) === 'verso 9.5']);
  cas.push(['repères : le pli du Gengar et sa tache posés sur la photo, le pli d\'abord', (j => j.zones.length === 2 && j.zones[0].critere === 'surface' && Math.abs(j.zones[0].x - (10 + 72 * 0.6)) < 0.01 && Math.abs(j.zones[0].y - (20 + 76 * 0.7)) < 0.01 && /pli|crease/i.test(j.zones[0].quoi.fr + j.zones[0].quoi.en))(CallItIA.zones.versJ(CallItIA.zones.comptes(COMPTES[0][2]), 'recto', BOX))]);
  cas.push(['ancienne forme de réponse (nombres sans position) : comptée, sans repère', (j => CallItIA.plafond(j, 'recto').cap === 5 && j.zones.length === 0)(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { rayures: 2, poils: 0, taches: 0, plis: [] })), 'recto', BOX))]);
  // Plusieurs photos de la même face (vrais comptes de l'Aquali plié, 15/12/2026 : photo de face, photo éclairée de côté)
  const AQ = k => Object.assign({ visible: true, coins_blanc_mm: { hg: 0, hd: 0, bg: 0, bd: 0 }, coins_arrondis: [], bords_points: { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 }, bords_continu_mm: { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 }, plis: [], poils: [], rayures: [], taches: [], frottements_pct: 0 }, k);
  const aqFace = AQ({ plis: [{ mm: 6, x: 26, y: 95, ou: 'bas' }], taches: [{ mm: 1, x: 90, y: 66 }] }), aqCote = AQ({ bords_points: { gauche_haut: 0, gauche_bas: 1, droit_haut: 0, droit_bas: 1, haut: 0, bas: 1 }, plis: [{ mm: 28, x: 9, y: 86, ou: 'bas gauche' }], rayures: [{ x: 10, y: 82 }], frottements_pct: 15 });
  const capDe = c => CallItIA.plafond(CallItIA.zones.versJ(CallItIA.zones.comptes(c), 'recto', BOX), 'recto').cap, U = CallItIA.zones.unir;
  cas.push(['plusieurs photos : Aquali de face seul 4, de côté seul 3, les deux réunies 3 (un seul pli et ses branches, 31/12/2026)', capDe(aqFace) === 4 && capDe(aqCote) === 3 && capDe(U([aqFace, aqCote])) === 3 && U([aqFace, aqCote]).plis.length === 1]);
  // Lugia plié (31/12/2026) : 2 plis, pointés à des endroits différents sur 3 photos ; un pli loin des autres reste un pli de plus
  const PL = (...l) => AQ({ plis: l.map(([mm, x, y]) => ({ mm, x, y, ou: '' })) }), lu3 = U([PL([30, 62, 24], [8, 89, 39]), PL([45, 63, 15], [8, 92, 41]), PL([40, 58, 47], [10, 93, 39])]);
  // Vraies réponses du Lugia, 2 lectures de 3 photos (31/12/2026) : 6 et 5 plis avant, 3 au plus (une photo écrit le pli vertical en deux bouts)
  const LU = [[PL([45, 63, 22], [12, 93, 38]), PL([60, 93, 40], [14, 50, 5], [30, 55, 32]), PL([30, 63, 8], [14, 90, 69])], [PL([45, 63, 22], [12, 93, 38]), PL([60, 50, 30], [15, 88, 40]), PL([25, 63, 10], [18, 62, 30], [8, 94, 39])]].map(l => U(l).plis.length);
  cas.push(['plusieurs photos : vraies lectures du Lugia, 3 plis au lieu de 6 et 5 (' + LU.join(', ') + ')', LU.every(n => n === 3)]);
  cas.push(['plusieurs photos : 2 plis vus sur 3 photos = 2 plis ; 2 plis sur une photo restent 2 ; un petit pli ailleurs en plus', lu3.plis.length === 2 && U([PL(), PL([20, 30, 30], [20, 35, 35])]).plis.length === 2 && U([PL([6, 20, 20]), PL([6, 80, 80])]).plis.length === 2]);
  cas.push(['plusieurs photos : le même pli vu deux fois ne compte qu\'une fois, le plus long gardé', (u => u.plis.length === 1 && u.plis[0].mm === 28 && capDe(u) === 3)(U([aqCote, AQ({ plis: [{ mm: 22, x: 8, y: 86, ou: '' }] })]))]);
  cas.push(['plusieurs photos : coin caché sur l\'une, 1 mm de blanc sur l\'autre → 1 mm ; poil au même endroit qu\'un pli retiré ; une seule photo lisible : inchangée', (u => u.coins_blanc_mm.hg === 1 && u.coins_blanc_mm.hd === -1 && u.poils.length === 0)(U([AQ({ coins_blanc_mm: { hg: -1, hd: -1, bg: 0, bd: 0 }, poils: [{ x: 10, y: 85 }] }), AQ({ coins_blanc_mm: { hg: 1, hd: -1, bg: 0, bd: 0 }, plis: [{ mm: 28, x: 9, y: 86, ou: '' }] })])) && U([aqFace, null]) === aqFace]);
  // Cercles de couleur (15/12/2026) : chaque défaut a son type, et un point de bord est centré là où il a été vu
  { const B0 = { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 }, base = Object.assign({}, COMPTES[2][2], { bords_points: Object.assign({}, B0, { droit_haut: 1, bas: 2 }), bords_continu_mm: B0, plis: [{ mm: 12, x: 50, y: 50 }], poils: [{ x: 20, y: 20 }], rayures: [], taches: [] });
    const avec = CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, base, { bords_case: Object.assign({}, B0, { droit_haut: 3 }) })), 'verso', BOX), zb = avec.zones.filter(z => z.critere === 'bords'), dh = zb.find(z => z.cas), bas = zb.find(z => z.large);
    cas.push(['cercles : point du bord droit centré sur la case 3 du morceau (25 % de la carte), morceau sans case = pas de cercle, types usure / pli / doute', !!dh && !!bas && Math.abs(dh.y - (20 + 25 * 0.7)) < 0.01 && Math.abs(dh.x - (10 + 97 * 0.6)) < 0.01 && zb.every(z => z.type === 'usure') && avec.zones.some(z => z.type === 'pli') && avec.zones.some(z => z.type === 'doute'), JSON.stringify(avec.zones.map(z => [z.type, z.large ? 'large' : Math.round(z.x) + ',' + Math.round(z.y)]))]);
    const u = U([Object.assign({}, base, { bords_case: B0 }), Object.assign({}, base, { bords_case: Object.assign({}, B0, { droit_haut: 4 }) })]);
    cas.push(['cercles : plusieurs photos, la case du défaut de bord est gardée', u.bords_case.droit_haut.join() === '4' && u.bords_case.bas.length === 0]);
    const ou = l => { const zz = CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, base, { bords_case: Object.assign({}, B0, { droit_haut: l }) })), 'verso', BOX).zones.filter(z => z.critere === 'bords'), d = zz.find(z => z.cas); return d ? Math.round((d.y - 20) / 0.7 * 10) / 10 : (zz.every(z => z.large) ? 'large' : '?'); };
    cas.push(['cercles : liste de cases, [3] = milieu de la case 3, [3,4] = entre les deux, [1,2,3,4,5] ou [1,4] = pas de cercle, [] = pas de cercle (' + [ou([3]), ou([3, 4]), ou([1, 2, 3, 4, 5]), ou([1, 4]), ou([])].join(' ; ') + ')', ou([3]) === 25 && ou([3, 4]) === 30 && ou([1, 2, 3, 4, 5]) === 'large' && ou([1, 4]) === 'large' && ou([]) === 'large']); }
  // 31/12/2026 : le même trait dit « pli » ou « rayure » selon la lecture ; place donnée par le bloc et ses pixels
  { const Zn = CallItIA.zones, lu = (rep, p, side) => Zn.versJ(Zn.comptes(Zn.placer(Object.assign({}, VIDE, rep), p)), side || 'recto', [0, 0, 100, 100]), cap31 = (j, side) => CallItIA.plafond(j, side || 'recto').cap, surf = j => j.zones.filter(z => z.critere === 'surface');
    for (const [nom, side, p, rep, attendu, ou] of VUS_31) { const j = lu(rep, p, side), c = cap31(j, side), z = surf(j)[0]; cas.push([`31/12, ${nom} : note max ${attendu}` + (ou ? `, défaut vers ${ou.join(' % ; ')} %` : ''), c === attendu && (!ou || (!!z && Math.hypot(z.x - ou[0], z.y - ou[1]) < 3)), JSON.stringify([c, z && z.x, z && z.y])]); }
    const P2 = VUS_31[10][2], R = [{ bloc: 7, x1: 300, y1: 200, x2: 500, y2: 240 }], vide = lu({ plis: [{ mm: 0, bloc: 0, x1: 0, y1: 0, x2: 0, y2: 0, ou: '' }], poils: [{ bloc: 0, x: 0, y: 0 }], rayures: [{ bloc: 2, x1: 0, y1: 0, x2: 0, y2: 0 }], degats: [{ quoi: '', mm: 0, bloc: 0, x: 0, y: 0 }] }, P2), perdu = lu({ rayures: R }, P2), trou = lu({ degats: [{ quoi: 'trou', mm: 1, bloc: 0, x: 700, y: 300 }] }, P2), loin = lu({ rayures: [{ bloc: 1, x1: 2000, y1: 100, x2: 2100, y2: 100 }] }, P2);
    cas.push(['31/12, modèle de réponse rendu tel quel : rien ; bloc inconnu : défaut compté, sans cercle ; pixels hors de l\'image ramenés au bord', cap31(vide) === 10 && !vide.zones.length && cap31(perdu) === 6 && !surf(perdu).length && cap31(trou) === 2 && !surf(trou).length && cap31(loin) === 6 && surf(loin)[0].x === 100, JSON.stringify([cap31(vide), cap31(perdu), cap31(trou), surf(loin)])]);
    // Le même pli, entier sous une lumière de côté et réduit à un bout de face : compté une fois quand il est bien placé (3 lectures de face sur 4)
    const paires = VUS_31.slice(0, 3).flatMap(f => VUS_31.slice(4, 6).map(c => Zn.unir([f, c].map(v => Zn.placer(Object.assign({}, VIDE, v[3]), v[2])))));
    cas.push([`31/12, photo de face et photo éclairée de côté réunies (${paires.length} paires) : un seul pli, le plus long gardé, note max 3`, paires.length === 6 && paires.every(u => u.plis.length === 1 && u.plis[0].mm >= 22 && cap31(Zn.versJ(Zn.comptes(u), 'recto', [0, 0, 100, 100])) === 3), JSON.stringify(paires.map(u => u.plis.map(q => q.mm)))]);
    const deux = Zn.unir([VUS_31[4], [0, 0, BLOCS4, { plis: [{ mm: 9, bloc: 2, x1: 900, y1: 100, x2: 1100, y2: 300 }] }]].map(v => Zn.placer(Object.assign({}, VIDE, v[3]), v[2])));
    cas.push(['31/12, deux plis loin l\'un de l\'autre sur deux photos : tous les deux comptés, note max 2', deux.plis.length === 2 && cap31(Zn.versJ(Zn.comptes(deux), 'recto', [0, 0, 100, 100])) === 2]);
    // Lugia à 2 plis (un du haut vers le milieu, un petit à droite) : 3 photos, 2 lectures, avec les deux bouts de chaque pli
    const B2 = [[0, 0, 100, 55], [0, 45, 100, 55]], LU = [
      [[B2, [1482, 1104], [45, 1, 935, 0, 900, 700]], [B2, [1568, 1169], [12, 1, 1385, 845, 1530, 860], [30, 1, 975, 90, 1000, 560]], [BLOCS4.blocs, BLOCS4.taille, [14, 2, 385, 0, 340, 780], [5, 2, 1030, 1095, 1130, 1115]]],
      [[B2, [1482, 1104], [40, 1, 935, 0, 905, 700]], [B2, [1568, 1169], [20, 1, 1390, 845, 1530, 860], [12, 1, 960, 90, 990, 250]], [BLOCS4.blocs, BLOCS4.taille, [14, 2, 385, 0, 340, 800], [6, 2, 1030, 1095, 1130, 1115]]]
    ].map(l => Zn.unir(l.map(([blocs, taille, ...plis]) => Zn.placer(Object.assign({}, VIDE, { plis: plis.map(([mm, bloc, x1, y1, x2, y2]) => ({ mm, bloc, x1, y1, x2, y2, ou: '' })) }), { blocs, taille }))).plis.map(d => d.mm));
    cas.push([`31/12, Lugia sur 3 photos : ses 2 plis comptés une fois chacun (${LU.map(l => l.join(' et ')).join(' ; ')} mm)`, LU.join() === '45,12,40,20']);
    /* Avant et arrière comparés (CallItIA.deuxFaces) : un pli et un trait au même endroit de l'autre côté sont le même pli, même lu « rayure ».
       Vraies réponses du 31/12 : Léviator plié en travers, 58 mm vus devant, 50 mm derrière. */
    { const LC = [5.357, 9.357, 90.643, 94.643, 3.956, 6.956, 93.044, 96.044], BL = [4.157, 2.756, 91.686, 94.488], P2f = VUS_31[10][2], D = CallItIA.deuxFaces;
      const F = (face, rep) => ({ face, L: LC, j: Zn.versJ(Zn.comptes(Zn.placer(Object.assign({}, VIDE, rep), P2f)), face, BL) }), t = (x1, y1, x2, y2, mm) => ({ bloc: 1, x1, y1, x2, y2, ...(mm ? { mm, ou: '' } : {}) });
      const dv = [20, 690, 1540, 560], dr = [30, 560, 1540, 690], cap2 = l => l.map(x => cap31(x.j, x.face)).join(), types = l => l.map(x => surf(x.j).map(z => z.type).join('+')).join(' / ');
      const pp = [F('recto', { plis: [t(...dv, 58)] }), F('verso', { plis: [t(...dr, 50)] })], pr = [F('recto', { plis: [t(...dv, 58)] }), F('verso', { rayures: [t(...dr)] })], rp = [F('recto', { rayures: [t(...dv), t(300, 1000, 420, 1100)] }), F('verso', { plis: [t(...dr, 50)] })];
      const a = D(pp), b = D(pr), c = D(rp), avant = JSON.stringify(rp);
      cas.push(['deux faces : pli lu des deux côtés, réponses inchangées', a[0].j === pp[0].j && a[1].j === pp[1].j && cap2(a) === '3,3']);
      cas.push([`deux faces : le même trait lu « rayure » derrière devient un pli (${cap2(pr)} → ${cap2(b)})`, cap2(pr) === '3,6' && cap2(b) === '3,3' && types(b) === 'pli / pli' && b[0].j === pr[0].j && !/scratch|rayure/i.test(b[1].j.surface)]);
      cas.push([`deux faces : lu « rayure » devant et « pli » derrière, un pli ; l'autre rayure de l'avant reste une rayure (${types(rp)} → ${types(c)}, ${cap2(rp)} → ${cap2(c)})`, cap2(rp) === '5,3' && cap2(c) === '3,3' && surf(c[0].j).map(z => z.type).sort().join() === 'pli,ray' && types(c).endsWith('/ pli') && JSON.stringify(rp) === avant]);
      const m = [c[0], c[1]].map(x => { const z = surf(x.j).find(z => z.type === 'pli'); return [(z.x - LC[0]) / (LC[3] - LC[0]) * 63, (z.y - LC[4]) / (LC[7] - LC[4]) * 88]; });
      cas.push([`deux faces : le pli est entouré au même endroit devant et derrière (${m.map(p => p.map(v => v.toFixed(1)).join(' ; ')).join(' et ')} mm)`, Math.hypot(63 - m[0][0] - m[1][0], m[0][1] - m[1][1]) < 1.5]);
      cas.push(['deux faces : comparées une 2e fois, rien ne change ; même réponse rendue à chaque appel', D(c)[0].j === c[0].j && D(rp)[0].j === c[0].j && D(rp)[1].j === c[1].j]);
      // Tortank DP du 31/12, plié en travers : deux bouts devant (14 et 12 mm), la ligne entière derrière (60 mm)
      const td = [F('recto', { plis: [t(539, 42, 901, 293, 14), t(1377, 723, 1533, 828, 12)] }), F('verso', { plis: [t(25, 830, 950, 40, 60)] })], tq = D(td), mms = l => l.map(x => x.j.zones_lues.comptes.plis.map(d => d.mm).join('+')).join(' / ');
      cas.push([`deux faces : deux bouts d'un même pli devant, un seul pli, aussi long que derrière (${mms(td)} → ${mms(tq)} mm, ${cap2(td)} → ${cap2(tq)})`, cap2(td) === '2,3' && cap2(tq) === '3,3' && mms(tq) === '60 / 60']);
      // Voltali du 31/12 : sur une carte très rayée, une usure de l'avant et une de l'arrière se superposent (1,3 mm), sans pli
      const rr = [F('recto', { rayures: [t(...dv)] }), F('verso', { rayures: [t(...dr)] })], ur = D(rr);
      cas.push([`deux faces : « rayure » des deux côtés au même endroit, pas de pli ajouté (${types(ur)}, ${cap2(ur)})`, ur[0].j === rr[0].j && ur[1].j === rr[1].j && cap2(ur) === '6,6']);
      const non = { 'rayures en croix': [[600, 400, 900, 420], [810, 260, 820, 560]], 'à 5 mm': [[600, 400, 900, 420], [670, 520, 970, 500]], 'arrière pas retourné': [[200, 300, 210, 700], [200, 300, 210, 700]] };
      cas.push(['deux faces : ' + Object.keys(non).join(', ') + ', une seule face ou place sans les deux bouts : rien ne change', Object.values(non).every(([x, y]) => { const l = [F('recto', { plis: [t(...x, 12)] }), F('verso', { rayures: [t(...y)] })], o = D(l); return o[0].j === l[0].j && o[1].j === l[1].j; }) && D([pp[0]])[0].j === pp[0].j && (l => D(l).every((x, i) => x.j === l[i].j))([pp[0], { face: 'verso', L: LC, j: Zn.versJ(Zn.comptes(Object.assign({}, VIDE, { rayures: [{ x: 50, y: 28 }] })), 'verso', BL) }])]);
      // Les corrections de la personne suivent le rang du défaut : les autres défauts gardent le leur
      const g = [F('recto', { coins_blanc_mm: { hg: 1, hd: 0, bg: 0, bd: 0 }, taches: [{ mm: 2, bloc: 1, x: 900, y: 1000 }], rayures: [t(300, 1000, 420, 1100), t(...dv)] }), F('verso', { plis: [t(...dr, 50)] })], h = D(g), nom = z => z.critere + ' ' + z.type;
      cas.push([`deux faces : chaque défaut garde son rang (${g[0].j.zones.map(nom).join(', ')} → ${h[0].j.zones.map(nom).join(', ')})`, g[0].j.zones.length === h[0].j.zones.length && g[0].j.zones.every((z, i) => { const n = h[0].j.zones[i]; return n.type === 'pli' ? z.type === 'ray' : nom(n) === nom(z) && n.x === z.x && n.y === z.y; })]);
      // Annonce : rayures lues par morceaux agrandis. Le trait mis de côté (« vues ») sert à la comparaison, et la rayure du morceau posée dessus n'est plus recomptée
      const morceau = (i, l) => ({ n: i + 1, rayures: l.length ? 'isolees' : 'aucune', pli: false, traits: l }), M = [morceau(0, []), morceau(1, []), morceau(2, []), morceau(3, []), morceau(4, []), morceau(5, [])]; M[0] = morceau(0, [{ x: 0.5, y: 0.8, l: 0.3 }]);
      const an = (face, rep, m) => { const x = F(face, rep); x.j.zones_lues.comptes.vues = x.j.zones_lues.comptes.rayures; const q = Zn.versJ(Zn.comptes(Object.assign({}, x.j.zones_lues.comptes, { rayures: [] })), face, BL); return { ...x, j: Zn.surface(q, m, LC) }; };
      const e = [an('recto', { rayures: [t(...dv)] }, M), an('verso', { plis: [t(...dr, 50)] }, M.map((_, i) => morceau(i, [])))], k = D(e);
      cas.push([`deux faces, annonce : trait à vérifier devant, pli derrière, donc un pli (${types(e)} → ${types(k)}, ${cap2(e)} → ${cap2(k)})`, types(e) === 'doute / pli' && types(k) === 'pli / pli' && cap2(k) === '3,3' && !k[0].j.raye_doute]);
    }
    // Une marque peinte sur une carte, retrouvée dans l'image de chaque bloc envoyé : la place rendue est celle de la photo
    const charge = b => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = 'data:image/jpeg;base64,' + b.source.data; }), ecarts = [];
    for (const [w, n] of [[1000, 2], [1500, 4], [2400, 4]]) for (const [mx, my] of [[21, 92], [70, 30], [50, 50]]) {
      const c = document.createElement('canvas'), g = c.getContext('2d'), L = [5, 10, 90, 95, 4, 8, 92, 96]; c.width = w; c.height = Math.round(w * 1.4); g.fillStyle = '#123'; g.fillRect(0, 0, w, c.height); g.fillStyle = '#e8c93a'; g.fillRect(w * 0.05, c.height * 0.04, w * 0.9, c.height * 0.92); g.fillStyle = '#f00'; g.fillRect(mx / 100 * w - w * 0.004, my / 100 * c.height - w * 0.004, w * 0.008, w * 0.008);
      const p = await Zn.planches(c, L), im = p.extra.map((b, i, a) => /^Bloc \d, /.test(b.text || '') && a[i + 1]).filter(Boolean); if (im.length !== n || p.blocs.length !== n) { ecarts.push(99); continue; }
      for (let k = 0; k < n; k++) { const i = await charge(im[k]), d = document.createElement('canvas'); d.width = i.naturalWidth; d.height = i.naturalHeight; const h = d.getContext('2d'); h.drawImage(i, 0, 0); const q = h.getImageData(0, 0, d.width, d.height).data; let sx = 0, sy = 0, m = 0; if (d.width !== p.taille[0] || d.height !== p.taille[1]) ecarts.push(98);
        for (let t = 0; t < q.length; t += 4) if (q[t] > 180 && q[t + 1] < 90 && q[t + 2] < 60) { sx += t / 4 % d.width; sy += Math.floor(t / 4 / d.width); m++; } if (!m) continue;
        const z = surf(Zn.versJ(Zn.comptes(Zn.placer(Object.assign({}, VIDE, { rayures: [{ bloc: k + 1, x1: sx / m - 9, y1: sy / m - 9, x2: sx / m + 9, y2: sy / m + 9 }] }), p)), 'recto', p.box))[0]; ecarts.push(Math.hypot(z.x - mx, z.y - my)); } }
    cas.push([`31/12, marque peinte retrouvée à sa place dans ${ecarts.length} blocs (2 et 4 blocs ; écart ${Math.max(...ecarts).toFixed(2)} % au plus)`, ecarts.length >= 9 && Math.max(...ecarts) < 0.3]); }
  // 20/12/2026 (Feunard V : coin arraché écrit « légèrement arrondi ») : un coin cité comme abîmé plafonne à 2, un coin arrondi avec 3 mm de carton à nu à 3
  cas.push(['comptes : coin abîmé = 2, coin arrondi avec 3 mm de carton à nu = 3, 4 mm sans arrondi = 4', ((a, b, c) => a === 2 && b === 3 && c === 4)(...[{ coins_blanc_mm: { hg: 0, hd: 0, bg: 0, bd: 5 }, coins_abimes: ['bd'] }, { coins_blanc_mm: { hg: 0, hd: 3, bg: 0, bd: 0 }, coins_arrondis: ['hd'] }, { coins_blanc_mm: { hg: 0, hd: 4, bg: 0, bd: 0 } }].map(o => CallItIA.plafond(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], o)), 'recto', BOX), 'recto').cap))]);
  // 24/12/2026 : rayures d'une annonce eBay, vraies réponses par morceaux (a : aucune, i : isolées, p : partout, + : pli)
  { const LS = [0, 5, 95, 100, 0, 4, 96, 100], S = (t, o, side = 'recto', sans) => CallItIA.zones.surface(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { rayures: [], taches: [], poils: [], plis: [] }, o)), side, BOX), t.split(' ').map((x, i) => ({ n: i + 1, rayures: { a: 'aucune', i: 'isolees', p: 'partout' }[x[0]], pli: x[1] === '+', traits: x[0] === 'a' || sans ? [] : [{ x: 0.5, y: 0.5, l: 0.2 }, { x: 0.8, y: 0.5, l: 0.1 }] })), LS), np = j => CallItIA.plafond(j, 'recto').cap;
    const t = S('i i p p a i'), d = S('i i i i a i'), m = S('a a a a a a'), u = S('a a a a i a'), de = S('a i a i a a'), n = S('i+ i+ a a a a', { plis: [{ mm: 40, x: 50, y: 30 }] });
    cas.push(['surface par morceaux : Tortank recto 4 « partout », dos 6, Munch 10 sans repère, 2 morceaux 7', np(t) === 4 && t.raye_partout && t.notes.surface === 2 && t.etat === 'PL' && t.zones.length === 1 && t.zones[0].cas && t.zones[0].type === 'ray' && np(d) === 6 && d.zones.length === 3 && !d.raye_partout && np(m) === 10 && !m.zones.length && np(de) === 7]);
    // 30/12/2026 : notes entières, 9,5 seulement pour un défaut minuscule, note CallIt! = la plus basse des 4
    const sj = (j, k) => CallItAnnonceEtat.sousFace(j, 'recto')[k], sf = j => sj(j, 'surface'), fi = (centrage, coins, bords, surface) => CallItAnnonceEtat.finale({ centrage, coins, bords, surface });
    cas.push(['sous-notes : surface 4 pour des rayures partout, 7 pour 2 morceaux, 9,5 pour une micro-rayure à vérifier, 10 sans rayure (' + [sf(t), sf(de), sf(u), sf(m)] + ')', sf(t) === 4 && sf(de) === 7 && sf(u) === 9.5 && sf(m) === 10]);
    const lu = o => CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { rayures: [], taches: [], poils: [], plis: [] }, o)), 'recto', BOX), C0 = { hg: 0, hd: 0, bg: 0, bd: 0 }, E0 = { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 };
    const pt = [sj(lu({ coins_blanc_mm: C0 }), 'coins'), sj(lu({ coins_blanc_mm: { ...C0, hd: 0.2 } }), 'coins'), sj(lu({ coins_blanc_mm: { ...C0, hd: 0.2, bg: 0.2 } }), 'coins'), sj(lu({ coins_blanc_mm: { ...C0, hd: 0.8 } }), 'coins'), sj(lu({ bords_points: { ...E0, haut: 1 }, bords_continu_mm: E0 }), 'bords'), sj(lu({ bords_points: { ...E0, haut: 4 }, bords_continu_mm: E0 }), 'bords')];
    cas.push(['sous-notes : coins nets 10, un point blanc 9,5, deux points ou un coin blanchi moins ; bord avec un point 9,5, quatre points moins (' + pt + ')', pt[0] === 10 && pt[1] === 9.5 && pt[2] <= 9 && pt[3] < 9 && pt[4] === 9.5 && pt[5] < 9]);
    cas.push(['note CallIt! : la plus basse des 4, un critère non vu ne compte pas, un centrage à 9,5 ne baisse rien (' + [fi(9.5, 7, 5, 4), fi(9.5, null, 10, 10), fi(null, null, 8, 8), fi(4, 10, 10, 10), fi(10, 9.5, 10, 10)] + ')', fi(9.5, 7, 5, 4) === 4 && fi(9.5, null, 10, 10) === 10 && fi(null, null, 8, 8) === 8 && fi(4, 10, 10, 10) === 4 && fi(10, 9.5, 10, 10) === 9.5]);
    cas.push(['centrage Beckett : 50/50 10, 55/45 9,5, 60/40 8, 65/35 7, dos 95/5 6, dos seul', bgsCentrage(51, 55) === 10 && bgsCentrage(55, 60) === 9.5 && bgsCentrage(55, 70) === 9 && bgsCentrage(60, 80) === 8 && bgsCentrage(65, null) === 7 && bgsCentrage(50, 95) === 6 && bgsCentrage(null, 80) === 8 && bgsCentrage(97, 50) === 1]);
    cas.push(['surface par morceaux : un seul morceau = à vérifier sans baisser ; sur un pli, le trait n\'est pas recompté', np(u) === 10 && u.zones.length === 1 && u.zones[0].type === 'doute' && !n.zones.some(z => z.type === 'ray') && np(n) === np(S('a a a a a a', { plis: [{ mm: 40, x: 50, y: 30 }] }))]);
    // Le cercle doit tomber sur le trait : morceau 2 (haut droit), milieu à 50 % ; morceau 3 pour « partout »
    const cx = 100 * (0.46 + 0.27), cy = 18.5, r2 = S('a i a i a a').zones[0], v = S('i i p p a i', {}, 'recto', true), w = S('a a a a i a', {}, 'recto', true);
    cas.push(['surface par morceaux : le cercle tombe sur la rayure, une seule vignette si partout, aucune si l\'endroit n\'est pas donné', Math.abs(r2.x - cx) < 0.01 && Math.abs(r2.y - cy) < 0.01 && Math.abs(t.zones[0].y - 50) < 0.01 && S('i i p p a i', { rayures: [{ x: 20, y: 20 }] }).zones.length === 1 && !v.zones.length && v.raye_partout && np(v) === 4 && !w.zones.length && w.raye_doute && np(w) === 10]); }
  // 20/12/2026 : niveaux que rien n'atteignait : éraflures (4 rayures ou plus = 4) et éclats des bords (1 morceau = 5, 2 = 4, 4 = 3)
  cas.push(['comptes : 4 rayures = éraflures (4) ; éclats sur 1, 2, 4 morceaux = 5, 4, 3 ; texte « éclats »', ((r, e1, e2, e4, txt) => r === 4 && e1 === 5 && e2 === 4 && e4 === 3 && /clats|chips/i.test(txt))(
    ...[{ rayures: [{ x: 20, y: 20 }, { x: 40, y: 30 }, { x: 60, y: 50 }, { x: 70, y: 70 }] }, { bords_eclats: ['haut'] }, { bords_eclats: ['haut', 'droit_bas'] }, { bords_eclats: ['haut', 'droit_bas', 'droit_haut', 'bas'] }].map(o => CallItIA.plafond(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], o)), 'recto', BOX), 'recto').cap),
    CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { bords_eclats: ['haut'] })), 'recto', BOX).bords)]);
  // 20/12/2026 : gros dégâts, comptés et notés par une échelle fixe (PSA_PLAF.degats)
  cas.push(['comptes : gros dégâts : petite déchirure 2, grande 1, trou 2, écriture = 2 notes de moins (10 → 8, mention MK), une bosse 6, deux bosses 5, eau 2, manque 1 ; repère placé, surface 1/5 pour une déchirure', ((caps, j) => caps.join() === '2,1,2,8,6,5,2,1' && j.degats === 'dechirure' && j.notes.surface === 1 && j.zones.some(z => z.type === 'degat') && /tear|déchirure/i.test(j.surface))(
    [[{ quoi: 'dechirure', mm: 4, x: 50, y: 3 }], [{ quoi: 'dechirure', mm: 14, x: 50, y: 3 }], [{ quoi: 'trou', mm: 1, x: 50, y: 5 }], [{ quoi: 'ecriture', mm: 20, x: 40, y: 60 }], [{ quoi: 'bosse', mm: 2, x: 30, y: 30 }], [{ quoi: 'bosse', mm: 2, x: 30, y: 30 }, { quoi: 'bosse', mm: 2, x: 60, y: 70 }], [{ quoi: 'eau', mm: 30, x: 50, y: 80 }], [{ quoi: 'manque', mm: 6, x: 95, y: 95 }]]
      .map(d => CallItIA.plafond(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { degats: d })), 'recto', BOX), 'recto').cap),
    CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { degats: [{ quoi: 'dechirure', mm: 4, x: 50, y: 3 }] })), 'recto', BOX))]);
  // 23/12/2026 (Dracaufeu 103/100, « le blanc est sur la page de base ») : bordure jaune imprimée en blanc de 10 à 30 % de la hauteur
  { const image = blanc => { const c = document.createElement('canvas'); c.width = 600; c.height = 838; const g = c.getContext('2d'); g.fillStyle = '#f0e01e'; g.fillRect(0, 0, 600, 838); if (blanc) { g.fillStyle = blanc; g.fillRect(0, 84, 600, 168); } g.fillStyle = '#b03020'; g.fillRect(24, 24, 552, 790); return c; };
    const Zn = CallItIA.zones, imp = Zn.imprimes(image('#eeeede')), uni = Zn.imprimes(image('')), gris = (c => { const g = c.getContext('2d'); g.fillStyle = '#d8dadd'; g.fillRect(0, 0, 600, 838); return Zn.imprimes(c); })(image(''));
    const cc = (pts, mm, cases) => Object.assign({}, COMPTES[2][2], { bords_points: Object.assign({}, COMPTES[2][2].bords_points, { gauche_haut: pts }), bords_continu_mm: Object.assign({}, COMPTES[2][2].bords_continu_mm, { gauche_haut: mm }), bords_case: { gauche_haut: cases } });
    const cap2 = c => CallItIA.plafond(Zn.versJ(Zn.comptes(c), 'recto', BOX), 'recto').cap, a = cc(1, 12, [2, 3]), b = cc(4, 0, [2, 5]), h = cc(1, 12, [4, 5]);
    cas.push(['blanc imprimé : cases 2 et 3 des deux côtés, rien sur une bordure égale (jaune ou grise)', JSON.stringify([imp.gauche_haut, imp.droit_haut, imp.gauche_bas, imp.haut, imp.bas]) === '[[2,3],[2,3],[],[],[]]' && [uni, gris].every(o => Object.values(o).every(l => !l.length)), JSON.stringify([imp, uni, gris])]);
    cas.push(['blanc imprimé : trait continu sur cette zone écarté (5 → 10) et gardé en trace ; ailleurs inchangé ; à cheval, seule la part hors impression compte', cap2(a) === 5 && cap2(Zn.sansImprime(a, imp)) === 10 && Zn.sansImprime(a, imp).imprime.gauche_haut.mm === 12 && Zn.sansImprime(h, imp) === h && (x => x.bords_points.gauche_haut === 2 && x.bords_case.gauche_haut.join() === '5')(Zn.sansImprime(b, imp)) && Zn.sansImprime(a, null) === a]); }
  cas.push(['comptes : coin caché (-1) cité, pointe arrondie = 4, réponse sans comptes refusée', (j => j.caches.length === 1 && CallItIA.plafond(j, 'recto').cap === 4)(CallItIA.zones.versJ(CallItIA.zones.comptes(Object.assign({}, COMPTES[2][2], { coins_blanc_mm: { hg: -1, hd: 0, bg: 2, bd: 0 }, coins_arrondis: ['bg'] })), 'recto', BOX)) && CallItIA.zones.comptes({ coins: {}, bords: {} }) === null]);
  for (const [nom, side, z, attendu] of VRAIES) { const j = lire(z, side), c = CallItIA.plafond(j, side).cap; lignes.push(`${nom} : note max ${c} (${j.psa.join('-')}) · coins ${j.notes.coins}/5 « ${j.coins} » · bords ${j.notes.bords}/5 « ${j.bords} » · surface ${j.notes.surface}/5 « ${j.surface} » · ${j.etat}`); cas.push([`${nom} : ${attendu}`, c === attendu && j.psa[1] === attendu]); }
  const j1 = lire(Z({ coins: { ...N, hd: 'blanchi' }, bords: { ...B, bas: 'cache' }, plis: 'net', ou: 'en travers du texte', x: 50, y: 80 }));
  cas.push(
    ['1 seul point blanc minuscule (coin ou bord) : 10 possible ; 2 coins, ou un coin et un bord : 9', cap(Z({ coins: { ...N, hg: 'pointe' } })) === 10 && cap(Z({ bords: { ...B, haut: 'un_point' } })) === 10 && cap(Z({ coins: { ...N, hg: 'pointe', hd: 'pointe' } })) === 9 && cap(Z({ coins: { ...N, hg: 'pointe' }, bords: { ...B, haut: 'un_point' } })) === 9],
    ['3 coins « pointe » : 8', cap(Z({ coins: { hg: 'pointe', hd: 'pointe', bg: 'pointe', bd: 'net' } })) === 8],
    ['1 coin blanchi : 8 ; 3 coins blanchis : 7', cap(Z({ coins: { ...N, bd: 'blanchi' } })) === 8 && cap(Z({ coins: { hg: 'blanchi', hd: 'blanchi', bg: 'blanchi', bd: 'net' } })) === 7],
    ['coin arrondi : 4 ; blanc continu sur un morceau de bord : 4, sur deux : 3 ; coin arrondi et bord usé ensemble : 3', cap(Z({ coins: { ...N, hg: 'arrondi' } })) === 4 && cap(Z({ bords: { ...B, haut: 'usure' } })) === 4 && cap(Z({ bords: { ...B, haut: 'usure', bas: 'usure' } })) === 3 && cap(Z({ coins: { ...N, hg: 'arrondi' }, bords: { ...B, haut: 'usure' } })) === 3],
    ['verso du Mew blanchi, ses deux lectures : 3 (bord du haut « usure ») et 4 (« points nets »), plus 3 et 7', cap(Z({ coins: { hg: 'blanchi', hd: 'blanchi', bg: 'blanchi', bd: 'blanchi' }, bords: { gauche_haut: 'points_nets', gauche_bas: 'points', droit_haut: 'points_nets', droit_bas: 'points', haut: 'usure', bas: 'points_nets' }, usure: 'legere' }), 'verso') === 3 && cap(Z({ coins: { hg: 'blanchi', hd: 'blanchi', bg: 'blanchi', bd: 'blanchi' }, bords: { gauche_haut: 'points_nets', gauche_bas: 'points', droit_haut: 'points_nets', droit_bas: 'points', haut: 'points_nets', bas: 'points_nets' }, usure: 'legere' }), 'verso') === 4],
    ['points nets sur 2 morceaux seulement : 7 ; sur 3 : 5', cap(Z({ bords: { ...B, haut: 'points_nets', bas: 'points_nets' } })) === 7 && cap(Z({ bords: { ...B, haut: 'points_nets', bas: 'points_nets', droit_bas: 'points_nets' } })) === 5],
    ['tache pâle au recto : 5 ; au verso : 7', cap(Z({ taches: 'legere' })) === 5 && cap(Z({ taches: 'legere' }), 'verso') === 7],
    ['une rayure : 6 ; plusieurs : 5 ; usure légère : 7', cap(Z({ rayures: 'une' })) === 6 && cap(Z({ rayures: 'plusieurs' })) === 5 && cap(Z({ usure: 'legere' })) === 7],
    ['pli léger 4, net 3, plusieurs 2', cap(Z({ plis: 'leger' })) === 4 && cap(Z({ plis: 'net' })) === 3 && cap(Z({ plis: 'plusieurs' })) === 2],
    ['tache nette : 3 au recto, 4 au verso', cap(Z({ taches: 'nette' })) === 3 && cap(Z({ taches: 'nette' }), 'verso') === 4],
    ['petit point : la note ne baisse pas, « à vérifier » dans les défauts', (j => CallItIA.plafond(j, 'recto').cap === 10 && j.defauts.some(d => /vérifier|check/.test(d)) && j.zones.length === 1)(lire(Z({ taches: 'point', x: 30, y: 40 })))],
    ['poil : la note ne baisse pas, pli « aucun »', (j => CallItIA.plafond(j, 'recto').cap === 10 && j.plis === 'aucun' && j.defauts.some(d => /poil|hair/.test(d)))(lire(Z({ poil: true })))],
    ['pli net : surface 2/5, état PO, repère placé dans la photo', j1.notes.surface === 2 && j1.etat === 'PO' && j1.zones[0].critere === 'surface' && Math.abs(j1.zones[0].x - 40) < 0.01 && Math.abs(j1.zones[0].y - 76) < 0.01],
    ['zone cachée : citée, fiabilité moyenne, note inchangée', j1.caches.length === 1 && j1.fiabilite === 'moyenne' && /vérifier|check/.test(j1.bords) && j1.notes.bords === 5],
    ['textes des 5 langues, repères avec leur texte', ['fr', 'en', 'it', 'es', 'de'].every(l => j1.courts[l] && j1.courts[l].coins && j1.courts[l].surface && j1.zones.every(z => z.quoi[l])) && /^Top right: slight whitening$/.test(j1.courts.en.coins) && /^Haut droit : légèrement blanchi$/.test(j1.courts.fr.coins)],
    ['niveau corrigé ensuite : la grille reprend la main', (j => { j.coins_niveau = 'arrondis'; return CallItIA.plafond(j, 'recto').cap === 3; })(lire(Z({ coins: { ...N, hg: 'pointe' } })))],
    ['photo illisible : pas de note', lire(Z({ visible: false })).visible === false],
    ['réponse sans zones : refusée', lire({ visible: true, psa: [9, 10] }) === null],
  );
  return { lignes, cas, exemple: j1 };
}, { VRAIES: [], N, B, COMPTES, VUS_31, BLOCS4, VIDE: C({ plis: [], poils: [], rayures: [], taches: [] }) });
// 3e partie : CallItIA.bords avec la fausse IA
const bout = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 630; c.height = 880; const g = c.getContext('2d'); g.fillStyle = '#e8c93a'; g.fillRect(0, 0, 630, 880); g.fillStyle = '#7a5aa8'; g.fillRect(40, 40, 550, 800);
  const url = c.toDataURL('image/jpeg', 0.9), L = [0, 6, 94, 100, 0, 5, 95, 100];
  localStorage.setItem('callit.anthropicKey', 'cle-d-essai'); localStorage.setItem('callit.liveIA', '1'); localStorage.setItem('callit.iaModel', 'sonnet');
  const r = await CallItIA.bords(url, 'recto', L, { carte: 'FINITION-ESSAI' }); return r.err ? { err: r.err } : { psa: r.j.psa, cap: r.j.plafond && r.j.plafond.cap, k: r.j.plafond && r.j.plafond.k, coins: r.j.coins, zones: r.j.zones.length, x: r.j.zones[0] && Math.round(r.j.zones[0].x) };
});
const a1 = appels.splice(0), z1 = a1.find(a => a.sorte === 'zones') || {}, b1 = a1.find(a => a.sorte === 'bords') || {};
res.cas.push(['Précis : 2 demandes, par zones (6 images dont la carte entière annoncée avant, finition de la carte jointe, « pli » défini pour un trait qui part du bord) et les bords à part (2 images), pas de tri des traits (' + JSON.stringify(a1) + ')', a1.length === 2 && z1.modele === 'claude-sonnet-5-5' && z1.images === 6 && z1.finition && z1.debut && z1.pli && b1.modele === 'claude-sonnet-5-5' && b1.images === 2]);
res.cas.push(['Précis : la fine ligne blanche qui suit tout un bord est relevée à part des points', z1.ligne]);
res.cas.push(['Précis : coin haut droit blanchi → 7-8, limité par les coins, repère en haut à droite (' + JSON.stringify(bout) + ')', !!bout.psa && bout.psa.join('-') === '7-8' && bout.cap === 8 && bout.k === 'coins_niveau' && bout.zones === 1 && bout.x > 90]);
reponse = { n_importe: 'quoi' };
const bout2 = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 630; c.height = 880; const g = c.getContext('2d'); g.fillStyle = '#3a6ae8'; g.fillRect(0, 0, 630, 880);
  const out = {}; let r = await CallItIA.bords(c.toDataURL('image/jpeg', 0.9), 'verso', [0, 6, 94, 100, 0, 5, 95, 100], {}); out.secours = r.err ? { err: r.err } : { psa: r.j.psa };
  localStorage.removeItem('callit.iaModel'); c.getContext('2d').fillRect(0, 0, 10, 10);
  r = await CallItIA.bords(c.toDataURL('image/jpeg', 0.8), 'verso', [0, 6, 94, 100, 0, 5, 95, 100], {}); out.rapide = r.err ? { err: r.err } : { psa: r.j.psa, lectures: r.j.lectures };
  return out;
});
const s = appels.map(a => a.sorte + ' ' + a.modele.replace('claude-', '').replace('-5-5', '')), trio = l => l.slice(0, 2).sort().join() === 'bords sonnet,zones sonnet' && l[2] === 'face sonnet'; // les bords ne sont pas redemandés
res.cas.push(['Précis, réponse par zones inutilisable : la lecture habituelle prend le relais (' + s.slice(0, 3).join(', ') + ')', trio(s) && !!bout2.secours.psa]);
reponse = C({});
const tailles = await page.evaluate(async () => {
  localStorage.setItem('callit.iaModel', 'sonnet'); const out = [];
  for (const w of [1000, 1500, 2400]) { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * 1.4); const g = c.getContext('2d'); g.fillStyle = '#e8c93a'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#2a8a5a'; g.fillRect(w * 0.06, w * 0.06, w * 0.88, w * 1.28);
    const p = await CallItIA.zones.planches(c, [0, 6, 94, 100, 0, 5, 95, 100]); out.push(p.nb + ' blocs, ' + Math.round((p.url.length + p.extra.reduce((a, b) => a + (b.source ? b.source.data.length : 0), 0)) / 1000) + ' k signes');
    await CallItIA.bords(c.toDataURL('image/jpeg', 0.9), 'recto', [0, 6, 94, 100, 0, 5, 95, 100], {}); }
  localStorage.removeItem('callit.iaModel'); return out;
});
const a3 = appels.splice(s.length).map(a => a.sorte + ' ' + a.images);
// Deux photos « sous la lumière » en plus : chaque photo comptée seule, 3 demandes par zones, aucune lecture habituelle
const lumN = await page.evaluate(async () => {
  const mk = t => { const c = document.createElement('canvas'); c.width = 700; c.height = 980; const g = c.getContext('2d'); g.fillStyle = t; g.fillRect(0, 0, 700, 980); return c.toDataURL('image/jpeg', 0.9); };
  const r = await CallItIA.bords(mk('#c9a13a'), 'recto', [0, 6, 94, 100, 0, 5, 95, 100], { lum: [mk('#b9913a'), mk('#a9813a')] }); return r.err ? { err: r.err } : { psa: r.j.psa, photos: r.j.zones_lues && r.j.zones_lues.comptes && r.j.zones_lues.comptes.photos };
});
const a4 = appels.splice(s.length).map(a => a.sorte).sort();
res.cas.push(['plusieurs photos : 2 photos en plus = 3 demandes par zones, réunies, et une seule pour les bords (' + a4.join(', ') + ' ; ' + JSON.stringify(lumN) + ')', a4.join() === 'bords,zones,zones,zones' && !!lumN.psa && lumN.photos === 3]);
// Des zooms dont la place est connue (zooms.js, 31/12/2026) : retrouvés par leur dessin, posés sur une copie de la carte, lue par
// zones comme la photo de départ. Un seul zoom sans place : la lecture d'avant, avec les zooms à part.
const zoo = await page.evaluate(async () => {
  let a = 7; const al = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const c = document.createElement('canvas'); c.width = 1000; c.height = 1400; const g = c.getContext('2d'); g.fillStyle = '#9a8f80'; g.fillRect(0, 0, 1000, 1400);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgb(${al() * 255 | 0},${al() * 255 | 0},${al() * 255 | 0})`; g.fillRect(60 + al() * 850, 80 + al() * 1200, 6 + al() * 40, 6 + al() * 40); }
  const coupe = (x, y, w, h, k) => { const z = document.createElement('canvas'); z.width = w * k; z.height = h * k; z.getContext('2d').drawImage(c, x, y, w, h, 0, 0, z.width, z.height); return z; };
  const L = [5, 9, 91, 95, 5, 9, 91, 95], url = c.toDataURL('image/jpeg', 0.92), zooms = [coupe(500, 700, 450, 630, 2), coupe(50, 70, 450, 630, 1.6)], cartes = CallItZooms.decoupe(c, L);
  const poses = zooms.map(z => CallItZooms.placer(z, cartes)), autre = document.createElement('canvas'); autre.width = autre.height = 600; const ga = autre.getContext('2d'); for (let i = 0; i < 400; i++) { ga.fillStyle = `rgb(${al() * 255 | 0},${al() * 255 | 0},${al() * 255 | 0})`; ga.fillRect(al() * 580, al() * 580, 30, 30); }
  const gros = zooms.map((z, i) => ({ url: z.toDataURL('image/jpeg', 0.9), pose: poses[i] && { face: 'recto', img: url, L, h: poses[i].h, box: poses[i].box } }));
  const r = await CallItIA.bords(url, 'recto', L, { gros }), ok = r.j && { psa: r.j.psa, places: (r.j.gros_plans || []).map(p => [p.x, p.y].map(Math.round)) };
  return { boites: poses.map(p => p && p.box), refus: CallItZooms.placer(autre, cartes), ok, err: r.err, url, gros, L };
});
const a5 = appels.splice(s.length).map(a => a.sorte).sort();
await page.evaluate(({ url, gros, L }) => CallItIA.bords(url + '', 'verso', L, { gros: [gros[0], { url: gros[1].url }] }).then(() => 1), zoo); const a6 = appels.splice(s.length).map(a => a.sorte);
res.cas.push(['zooms : retrouvés à leur place, un dessin étranger refusé (' + JSON.stringify([zoo.boites, zoo.refus]) + ')', zoo.refus === null && zoo.boites.every(Boolean) && Math.abs(zoo.boites[0][0] - 52) < 4 && Math.abs(zoo.boites[0][1] - 52) < 4 && zoo.boites[1][0] < 3 && zoo.boites[1][1] < 3]);
res.cas.push(['zooms posés sur la carte : 2 demandes par zones et une pour les bords, places exactes dans le résultat (' + a5.join(', ') + ' ; ' + JSON.stringify(zoo.ok || zoo.err) + ')', a5.join() === 'bords,zones,zones' && !!zoo.ok && zoo.ok.places.length === 2 && Math.abs(zoo.ok.places[0][0] - 72) < 4]);
// Vrais comptes réunis du Munch verso (4 lectures du 31/12/2026 avec les zooms posés) : le coin blanchi ne compte plus aussi sur les bords
const MUNCH = [[bp([0, 0, 1, 1, 1, 0]), bp([0, 0, 1, 1, 0, 0]), { droit_haut: [1], droit_bas: [5], haut: [5] }], [bp([0, 1, 1, 1, 0, 0]), bp([0, 0, 1, 1, 0, 0]), { gauche_bas: [5], droit_haut: [1], droit_bas: [5] }], [bp([1, 1, 2, 1, 1, 0]), bp([0, 0, 1, 1, 0, 0]), { gauche_haut: [2], gauche_bas: [5], droit_haut: [1], droit_bas: [5], haut: [5] }], [bp([0, 1, 1, 1, 1, 0]), bp([0, 0, 0, 0, 0, 0]), { gauche_bas: [5], droit_haut: [1], droit_bas: [5], haut: [5] }]]
  .map(([p, m, k]) => C({ coins_blanc_mm: { ...Z0, hd: 0.3, bd: 0.5 }, bords_points: p, bords_continu_mm: m, bords_case: k, plis: [], poils: [], rayures: [], taches: [], degats: [] }));
const mu = await page.evaluate(({ M, vide }) => { const Z = CallItIA.zones, lis = c => Z.versJ(Z.comptes(Z.unir([vide, c])), 'verso', [0, 0, 100, 100]);
  const long = JSON.parse(JSON.stringify(M[0])); long.bords_continu_mm.droit_bas = 4; long.bords_case.droit_bas = [4, 5];
  return { psa: M.map(c => lis(c).psa.join('-')), defs: M.map(c => lis(c).defauts.filter(d => /bord|edge/i.test(d)).length), long: lis(long).psa.join('-') }; }, { M: MUNCH, vide: C({ plis: [], poils: [], rayures: [], taches: [], degats: [] }) });
res.cas.push(['coin blanchi : pas compté une 2e fois sur les bords voisins ; une longue marque du bord reste (' + JSON.stringify(mu) + ')', mu.psa.every(x => x === '7-8') && mu.long === '5-6']);
res.cas.push(['un zoom sans place : la lecture d\'avant, et les bords à part (' + a6.join(', ') + ')', a6.includes('face') && a6.filter(x => x === 'bords').length === 1 && !a6.includes('zones')]);
res.cas.push(['Surface : 2 moitiés à 1 000 px, 4 blocs à 1 500 px, 4 blocs aussi à 2 400 px (' + tailles.join(' ; ') + ' ; demandes : ' + a3.join(', ') + ')', a3.filter(x => x !== 'bords 2').join() === 'zones 6,zones 8,zones 8' && a3.length === 6]);
res.cas.push(['Un seul mode : sans réglage, l\'analyse part aussi par zones sur le même modèle, puis la lecture habituelle si la réponse est inutilisable (' + s.slice(3).join(', ') + ')', s.length === 6 && trio(s.slice(3)) && !!bout2.rapide.psa && !bout2.rapide.lectures]);
// 5. Un seul petit point blanc sur un bord du dos = « 8 à 9 » (CallItPSA.unPointDos), sur la vraie lecture du Lugia V (lien dr3p7, 31/12/2026)
const LUGIA = {"recto": {"visible": true, "coins": "Quatre coins propres, sans blanchiment visible. Photos un peu floues.", "bords": "Bords propres, aucun éclat ni point blanc visible. Bord noir régulier.", "surface": "Foil texturé normal, aucune rayure ni pli net visible.", "defauts": [], "plis": "aucun", "taches": "aucune", "coins_niveau": "parfaits", "bords_niveau": "parfaits", "surface_niveau": "parfaite", "fiabilite": "moyenne", "notes": {"coins": 5, "bords": 5, "surface": 5}, "etat": "NM", "psa": [8, 10], "zones": [], "courts": {"fr": {"coins": "Quatre coins propres, sans blanchiment", "bords": "Bords propres, sans éclat", "surface": "Texture normale, aucune rayure"}}, "plafond": {"cap": 10, "k": ""}}, "verso": {"visible": true, "coins": "Quatre coins quasi parfaits ; très petits points clairs possibles en haut droit et bas gauche (à vérifier)", "bords": "Bordure bleue uniforme sur les 4 bords, pas de blanchiment net ; quelques micro-points clairs sur le bord haut près des coins (à vérifier)", "surface": "Dos brillant et texturé, aucune rayure nette, aucun pli visible ; reflets du foil seulement", "defauts": ["micro-points clairs sur le bord haut, côté haut droit (à vérifier)", "petit point clair sur la bordure bas gauche (à vérifier)"], "plis": "aucun", "taches": "aucune", "coins_niveau": "parfaits", "bords_niveau": "points", "surface_niveau": "parfaite", "fiabilite": "bonne", "notes": {"coins": 5, "bords": 4, "surface": 5}, "etat": "NM", "psa": [7, 8], "zones": [{"critere": "bords", "x": 92.146, "y": 4.852, "taille": 4.014, "quoi": {"fr": "micro-points clairs bord haut droit"}}, {"critere": "bords", "x": 7.854, "y": 95.148, "taille": 3.01, "quoi": {"fr": "point clair bordure bas gauche"}}], "courts": {"fr": {"coins": "Quatre coins propres", "bords": "Micro-points possibles, à vérifier", "surface": "Propre, aucune rayure"}}, "plafond": {"cap": 8, "k": "bords_niveau"}}};
const pt = await page.evaluate(({ v }) => {
  const P = CallItPSA, D = CallItDefauts, cp = x => JSON.parse(JSON.stringify(x)), n = j => j.psa.join('-') + '/' + CallItAnnonceEtat.sousFace(j, 'verso').bords, un = f => { const j = cp(v); j.zones = [j.zones[1]]; j.bords = 'Un petit point clair en bas à gauche'; f && f(j); return j; };
  const lu = (j, side = 'verso') => { P.unPointDos(j, side); return n(j); };
  return { deux: lu(cp(v)), un: lu(un()), avant: lu(un(), 'recto'), pluriel: lu(un(j => { j.zones[0].quoi.fr = 'micro-points clairs bord haut'; })), blanchi: lu(un(j => { j.zones[0].quoi.fr = 'point blanchi étendu'; })),
    coin: lu(un(j => { j.coins_niveau = 'tres_leger'; j.zones.push({ critere: 'coins', x: 5, y: 5, quoi: { fr: 'coin blanchi' } }); })), rayure: lu(un(j => { j.surface_niveau = 'une_rayure'; j.psa = [5, 6]; })), sansRepere: lu(un(j => { j.zones = []; })), deuxFois: (() => { const j = un(); lu(j); return lu(j); })() };
}, { v: LUGIA.verso });
res.cas.push(['un seul point au dos : 8 à 9 ; deux points, avant, blanchi, coin, rayure : inchangés (' + JSON.stringify(pt) + ')', pt.un === '8-9/9' && pt.deuxFois === '8-9/9' && [pt.deux, pt.avant, pt.pluriel, pt.blanchi, pt.coin, pt.sansRepere].every(x => x === '7-8/8') && pt.rayure === '5-6/9']);
// Les corrections du propriétaire (« Vérifier les défauts »), lues au démarrage : rangées d'abord, puis la page est rechargée
const CORR = { reel: { z: { 0: { v: 'no' }, 1: { v: 'ok' } } }, points: { z: { 0: { v: 'no' }, 1: { v: 'ok', tags: ['points_blancs'], int: 'l' } } }, blanchi: { z: { 0: { v: 'no' }, 1: { v: 'ok', tags: ['bord_blanchi'], int: 'l' } } }, autre: { z: { 1: { v: 'no' } } }, tous: { z: { 0: { v: 'no' }, 1: { v: 'no' } } } }, PLUS = { ajout: { add: [{ k: 'bords', x: 50, y: 5, tag: 'points_blancs' }] } };
await page.evaluate(C => { const cle = img => { let h = 2166136261 >>> 0; for (let i = 0; i < img.length; i++) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return img.length.toString(36) + '-' + h.toString(36); };
  localStorage.setItem('callit.corr', JSON.stringify(Object.fromEntries(Object.entries(C).map(([n, c]) => [cle('data:image/jpeg;base64,' + n), { t: Date.now(), z: c.z || {}, add: c.add || [] }])))); }, { ...CORR, ...PLUS });
await page.reload(); await page.waitForFunction(() => window.CallItDefauts && window.CallItPSA && window.CallItAnnonceEtat);
const co = await page.evaluate(({ v, noms }) => Object.fromEntries(noms.map(n => { const j = JSON.parse(JSON.stringify(v)); if (n === 'ajout') { j.zones = [j.zones[1]]; j.bords = 'Un petit point clair'; CallItPSA.unPointDos(j, 'verso'); }
  const o = CallItDefauts.corrige(j, 'data:image/jpeg;base64,' + n, 'verso'); return [n, o.psa.join('-') + '/' + CallItAnnonceEtat.sousFace(o, 'verso').bords]; })), { v: LUGIA.verso, noms: [...Object.keys(CORR), 'ajout'] });
res.cas.push(['Lugia V, corrigé par le propriétaire : un seul point laissé = 8 à 9 ; bord blanchi, plusieurs points ou point ajouté = 8 (' + JSON.stringify(co) + ')', co.reel === '8-9/9' && co.points === '8-9/9' && [co.blanchi, co.autre, co.ajout].every(x => x === '7-8/8') && co.tous === '8-9/10']);
// 6. Un défaut retiré parmi d'autres : la face est relue sans lui (CallItIA.sansDefauts), vrais comptes du Pikachu Star
const PIKA = {"recto":{"c":{"visible":true,"coins_blanc_mm":{"hg":0.3,"hd":0,"bg":0,"bd":0},"coins_arrondis":[],"coins_abimes":[],"bords_points":{"gauche_haut":3,"gauche_bas":0,"droit_haut":0,"droit_bas":1,"haut":2,"bas":0},"bords_continu_mm":{"gauche_haut":2,"gauche_bas":0,"droit_haut":0,"droit_bas":2,"haut":3,"bas":0},"bords_eclats":[],"degats":[],"plis":[{"mm":14,"bloc":1,"x1":1010,"y1":30,"x2":1050,"y2":215,"x":66.71,"y":5.69,"bouts":[[65.41,1.39],[68.01,9.99]]},{"mm":12,"bloc":1,"x1":1050,"y1":215,"x2":1120,"y2":420,"x":70.27,"y":14.75,"bouts":[[68.01,9.99],[72.54,19.51]]},{"mm":3,"bloc":4,"x1":965,"y1":1075,"x2":1095,"y2":1070,"x":95.35,"y":82.62,"bouts":[[92.18,82.71],[98.53,82.53]]}],"bords_case":{"gauche_haut":[1,2],"gauche_bas":[],"droit_haut":[],"droit_bas":[4],"haut":[4],"bas":[]},"poils":[],"rayures":[{"bloc":2,"x1":600,"y1":580,"x2":755,"y2":700,"x":78.12,"y":22.45,"bouts":[[74.33,20.34],[81.91,24.55]]}],"vues":[],"taches":[],"frottements_pct":12,"photos":3},"b":[2.46,2.49,95.08,95.01]},"verso":{"c":{"visible":true,"coins_blanc_mm":{"hg":1,"hd":0,"bg":0,"bd":0.3},"coins_arrondis":[],"coins_abimes":["hg"],"bords_points":{"gauche_haut":3,"gauche_bas":0,"droit_haut":0,"droit_bas":0,"haut":3,"bas":0},"bords_continu_mm":{"gauche_haut":4,"gauche_bas":0,"droit_haut":0,"droit_bas":0,"haut":3,"bas":0},"bords_eclats":["gauche_haut","haut"],"degats":[{"quoi":"manque","mm":25,"bloc":1,"x":19.22,"y":11.48}],"plis":[{"mm":8,"bloc":1,"x1":700,"y1":40,"x2":660,"y2":290,"x":33.27,"y":5.79,"bouts":[[34.25,1.4],[32.29,10.17]]}],"bords_case":{"gauche_haut":[1,2],"gauche_bas":[],"droit_haut":[],"droit_bas":[],"haut":[1,2],"bas":[]},"poils":[],"rayures":[],"vues":[],"taches":[{"mm":1,"bloc":1,"x":52.59,"y":17.19},{"mm":12,"bloc":2,"x":65.56,"y":17.54}],"frottements_pct":8,"photos":2},"b":[2.47,2.5,95.07,94.99]}};
const PC = { // [face, défauts retirés : critère + début de la phrase]
  recto7: ['recto', ['coins:coin haut gauche', 'bords:bord gauche']], verso7: ['verso', ['coins:coin haut gauche', 'bords:', 'surface:morceau', 'surface:tache']],
  morceau: ['verso', ['surface:morceau']], coin: ['verso', ['coins:coin haut gauche']], unPli: ['recto', ['surface:plusieurs plis']], tout: ['verso', ['coins:', 'bords:', 'surface:']], rien: ['verso', []] };
const pk = await page.evaluate(({ P, PC }) => { const Z = CallItIA.zones, cp = x => JSON.parse(JSON.stringify(x)), cle = img => { let h = 2166136261 >>> 0; for (let i = 0; i < img.length; i++) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return img.length.toString(36) + '-' + h.toString(36); };
  const lu = f => { const j = Z.versJ(Z.comptes(cp(P[f].c)), f, P[f].b), p = CallItIA.plafond(j, f); j.plafond = p; return j; };
  return Object.fromEntries(Object.entries(PC).map(([n, [f, l]]) => { const j = lu(f), avant = JSON.stringify(j), img = 'data:image/jpeg;base64,pika' + n, z = {}; let un = false;
    j.zones.forEach((q, i) => { if (l.some(t => { const [k, d] = t.split(':'); return q.critere === k && q.quoi.fr.startsWith(d); }) && !(n === 'unPli' && un)) { z[i] = { v: 'no' }; un = true; } });
    CallItDefauts._garder(img, { z, add: [] }); const o = CallItDefauts.corrige(j, img, f), s = CallItAnnonceEtat.sousFace(o, f); CallItDefauts._garder(img, { z: {}, add: [] });
    return [n, [o.psa.join('-'), s.coins, s.bords, s.surface, o.courts.en.coins, o.degats, o.zones.length, o.etat, JSON.stringify(j) === avant].join('|')]; })); }, { P: PIKA, PC });
res.cas.push(['Pikachu Star : chaque défaut retiré compte, le reste ne bouge pas (' + JSON.stringify(pk) + ')', pk.recto7 === '1-2|10|6|2|Defect removed by you|aucun|6|PO|true' && pk.verso7 === '3-4|9.5|10|4|Bottom right: tiny white dot|aucun|3|PL|true' && pk.morceau.startsWith('1-1|2|4|4|') && pk.coin.startsWith('1-1|9|4|1|Bottom right') && pk.unPli.startsWith('1-2|') && pk.tout.startsWith('8-9|10|10|10|') && pk.rien.startsWith('1-1|2|4|1|')]);
console.log(res.lignes.join('\n'));
console.log('\nExemple (coin haut droit blanchi, bord du bas caché, pli net) :\n' + JSON.stringify({ coins: res.exemple.coins, bords: res.exemple.bords, surface: res.exemple.surface, defauts: res.exemple.defauts, courts_en: res.exemple.courts.en, psa: res.exemple.psa }, null, 1) + '\n');
let rate = 0; for (const [nom, ok] of res.cas) { console.log((ok ? 'OK   ' : 'RATÉ ') + nom); if (!ok) rate++; }
await nav.close(); srv.close();
if (rate) { console.error(`\n${rate} cas ratés`); process.exit(1); }
