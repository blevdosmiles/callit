// CallIt! · Essai de la règle qui réunit plusieurs lectures d'une même face (CallItIA.fusion, live.js), 15/12/2026.
// Rejoue de VRAIES lectures : 5 photos (Gengar recto et verso, Poussifeu, Mew, Noctali) lues 8 fois chacune en Rapide,
// à deux réglages d'effort, sans rien changer entre deux lectures (15/12/2026, callitcards.com). Seuls les niveaux et la
// fourchette PSA de chaque lecture sont gardés ici (pas les photos ni les textes). La fourchette est celle déjà bornée par
// la grille (comme à l'écran).
// Pour chaque photo : la note maximale avec une lecture, puis avec toutes les combinaisons de 2 et de 3 lectures.
// Usage : node outils/essai_fusion.mjs   (lance un petit serveur local et ouvre l'appli dans Chromium)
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

// Lectures enregistrées : effort (l = low, m = medium) + photo | plis | taches | coins | bords | surface | fourchettes | notes /5
// a aucun(e), d doute ; p parfait(e)s, t tres_leger, o points, u usure_legere
const LECTURES = `
l g-r | adddaddd | aaaaaaaa | ttttttpt | pppppppp | pppppppp | 7-8 7-8 7-8 7-8 7-8 7-8 9-10 7-8 | 4/5/5 4/5/5 4/4/5 4/4/5 4/5/5 4/5/5 5/4/5 4/4/5
l t-r | aaaaaaaa | aaaaaaaa | pppptppp | pppppppp | pppppppp | 9-10 9-10 8-9 9-10 7-8 8-9 9-10 9-10 | 5/5/5 5/5/5 5/5/5 5/5/5 4/5/5 5/5/5 5/5/5 5/5/5
l m-r | aaaaddaa | aaaaaaaa | tttttptt | pppppppp | pppppppp | 7-8 7-8 7-8 7-8 7-8 9-10 7-8 7-8 | 4/5/5 4/5/5 4/5/4 4/5/5 4/5/5 5/5/4 4/5/5 4/5/5
l n-r | aaaaaaaa | aaaaaaaa | pttttptt | pppppppp | pppppppp | 9-10 7-8 7-8 7-8 7-8 9-10 7-8 7-8 | 5/5/5 4/5/5 4/5/5 4/5/5 4/5/5 5/5/5 4/5/5 4/5/5
l g-v | aaaaaaaa | aaaaaaaa | tptpttpp | oppppppp | pppppppp | 7-8 9-10 7-8 8-9 7-8 7-8 7-9 9-10 | 4/4/5 5/4/5 4/4/4 5/4/5 4/4/5 4/4/5 5/4/5 4/4/5
m g-r | dddddddd | aaaaaaaa | tppppppp | pppppppp | pppppppp | 7-8 9-10 7-9 8-9 8-9 8-9 9-10 9-10 | 4/4/5 5/4/5 5/4/5 5/4/5 5/4/4 5/4/5 5/4/5 5/4/5
m t-r | aaaaaaaa | aaaaaaaa | ppptptpp | pppppppp | pppppppp | 9-10 9-10 9-10 7-8 9-10 7-8 9-10 9-10 | 5/5/5 5/5/5 5/5/5 4/5/5 5/5/5 4/5/5 5/5/5 5/5/5
m m-r | aadaaaaa | aaaaaaaa | ppttpttt | pppppppp | pppppppp | 8-10 8-9 7-8 7-8 8-9 7-8 7-8 7-8 | 5/5/5 5/5/5 4/5/4 4/5/5 5/5/5 4/5/5 4/5/5 4/5/5
m n-r | aaaaaaaa | aaaaaaaa | pppptppt | pppppppp | pppppppp | 8-10 9-10 9-10 9-10 7-8 9-10 8-10 7-8 | 5/5/5 5/5/5 5/5/5 5/5/5 4/5/4 5/5/5 5/5/4 4/5/5
m g-v | aaaaaaaa | aaaaaaaa | pttppptp | pppppppp | pppuuppp | 8-10 7-8 7-8 6-7 6-7 9-10 7-8 8-9 | 5/4/5 4/4/4 4/4/5 5/4/4 5/4/4 5/4/5 4/4/4 5/4/4
`.trim().split('\n').map(l => l.split('|').map(x => x.trim()));

const nav = await chromium.launch(), page = await nav.newPage();
await page.route(u => !u.href.startsWith('http://localhost:' + port), r => r.abort()); // rien ne sort : seul le code local tourne
// Fausse IA pour la 2e partie : compte les demandes par modèle et répond à tour de rôle « coins parfaits » / « très léger »
const appels = [];
const REP = [{ coins_niveau: 'parfaits', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 } }, { coins_niveau: 'tres_leger', psa: [7, 8], notes: { coins: 4, bords: 5, surface: 5 }, zones: [{ critere: 'coins', x: 5, y: 5, taille: 4, quoi: { fr: 'coin haut gauche' } }] }, { coins_niveau: 'parfaits', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 } }];
await page.route('https://api.anthropic.com/**', async r => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  const b = JSON.parse(r.request().postData() || '{}'), bords = JSON.stringify(b.messages).includes('en 30 cases numérotées'), tri = b.max_tokens <= 4096; appels.push((bords ? 'bords ' : tri ? 'tri ' : 'face ') + b.model);
  const j = bords ? Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 'net'])) : tri ? { zones: [] } : Object.assign({ visible: true, plis: 'aucun', taches: 'aucune', bords_niveau: 'parfaits', surface_niveau: 'parfaite', coins: 'x', bords: 'x', surface: 'x', defauts: [], caches: [], fiabilite: 'moyenne', etat: 'NM', zones: [] }, REP[appels.filter(a => a.startsWith('face')).length % 3]);
  return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ id: 'msg_essai', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: JSON.stringify(j) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) });
});
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => window.CallItIA && typeof CallItIA.fusion === 'function', null, { timeout: 30000 });
const res = await page.evaluate(LECTURES => {
  const PL = { a: 'aucun', d: 'doute' }, TA = { a: 'aucune' }, CO = { p: 'parfaits', t: 'tres_leger' }, BO = { p: 'parfaits', o: 'points' }, SU = { p: 'parfaite', u: 'usure_legere' };
  const haut = (j, side) => Math.min(Math.max(...j.psa), CallItIA.plafond(j, side).cap);
  const dist = a => { const d = {}; a.forEach(x => d[x] = (d[x] || 0) + 1); return Object.entries(d).sort((x, y) => y[0] - x[0]).map(([k, v]) => `${k} : ${Math.round(100 * v / a.length)} %`).join(', '); };
  const saut = a => { const min = Math.min(...a), max = Math.max(...a); return max - min; };
  const lignes = [], bilan = { une: 0, trois: 0 };
  for (const [nom, pl, ta, co, bo, su, ps, no] of LECTURES) {
    const side = nom.endsWith('g-v') ? 'verso' : 'recto', P = ps.split(' '), N = no.split(' ');
    const V = [...pl].map((c, i) => ({ visible: true, plis: PL[pl[i]], taches: TA[ta[i]], coins_niveau: CO[co[i]], bords_niveau: BO[bo[i]], surface_niveau: SU[su[i]], psa: P[i].split('-').map(Number), notes: Object.fromEntries(['coins', 'bords', 'surface'].map((k, n) => [k, +N[i].split('/')[n]])), zones: [], defauts: [] }));
    const une = V.map(v => haut(v, side)), deux = [], trois = [];
    for (const a of V) for (const b of V) { deux.push(haut(CallItIA.fusion([a, b], side), side)); for (const c of V) trois.push(haut(CallItIA.fusion([a, b, c], side), side)); }
    const ecart = (a, d) => Math.round(100 * a.filter(x => Math.abs(x - d) >= 2).length / a.length);
    const mode = a => +Object.entries(a.reduce((d, x) => (d[x] = (d[x] || 0) + 1, d), {})).sort((x, y) => y[1] - x[1])[0][0];
    lignes.push(`${nom} | 1 lecture : ${dist(une)} (étendue ${saut(une)}) | 2 : ${dist(deux)} | 3 : ${dist(trois)} (à 2 points ou plus de la note la plus fréquente : ${ecart(trois, mode(trois))} %)`);
    bilan.une = Math.max(bilan.une, ecart(une, mode(une))); bilan.trois = Math.max(bilan.trois, ecart(trois, mode(trois)));
  }
  // Cas simples de la règle
  const L = (o) => Object.assign({ visible: true, plis: 'aucun', taches: 'aucune', coins_niveau: 'parfaits', bords_niveau: 'parfaits', surface_niveau: 'parfaite', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 }, zones: [], defauts: [] }, o);
  const pli = L({ plis: 'leger', psa: [3, 4], zones: [{ critere: 'surface', x: 50, y: 50, quoi: { fr: 'pli' } }] }), net = L({}), coin = L({ coins_niveau: 'tres_leger', psa: [7, 8], coins: 'coin haut gauche', zones: [{ critere: 'coins', x: 5, y: 5 }] });
  const cas = [
    ['3 lectures propres : 10', haut(CallItIA.fusion([net, net, net], 'recto'), 'recto') === 10],
    ['pli vu par 1 lecture sur 3 : 9, « doute »', (j => haut(j, 'recto') === 9 && j.plis === 'doute')(CallItIA.fusion([pli, net, net], 'recto'))],
    ['pli vu par 2 lectures sur 3 : 4, « leger », son repère gardé', (j => haut(j, 'recto') === 4 && j.plis === 'leger' && j.zones.length === 1)(CallItIA.fusion([pli, net, pli], 'recto'))],
    ['coin très léger vu par 1 sur 3 : 9', haut(CallItIA.fusion([coin, net, net], 'recto'), 'recto') === 9],
    ['coin très léger vu par 2 sur 3 : 9, texte et repère du coin', (j => haut(j, 'recto') === 9 && j.coins_niveau === 'tres_leger' && j.zones.some(z => z.critere === 'coins'))(CallItIA.fusion([net, coin, coin], 'recto'))],
    ['coin très léger vu par 3 sur 3 : 8', haut(CallItIA.fusion([coin, coin, coin], 'recto'), 'recto') === 8],
    ['2 lectures, 1 pli : 9', haut(CallItIA.fusion([pli, net], 'recto'), 'recto') === 9],
    ['1 seule lecture : inchangée', CallItIA.fusion([pli], 'recto') === pli],
    ['niveau corrigé ensuite : la grille reprend la main', (j => { j.coins_niveau = 'arrondis'; return CallItIA.plafond(j, 'recto').cap === 3; })(CallItIA.fusion([coin, net, net], 'recto'))],
    ['carte pas visible pour 2 lectures sur 3 : pas visible', CallItIA.fusion([L({ visible: false }), L({ visible: false }), net], 'recto').visible === false],
  ];
  return { lignes, cas, bilan };
}, LECTURES);
// 2e partie : la vraie fonction de l'Analyse (CallItIA.bords) avec la fausse IA : combien de demandes partent, et le résultat
const bout = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 630; c.height = 880; const g = c.getContext('2d'); g.fillStyle = '#e8c93a'; g.fillRect(0, 0, 630, 880); g.fillStyle = '#7a5aa8'; g.fillRect(40, 40, 550, 800);
  const url = c.toDataURL('image/jpeg', 0.9), L = [0, 6, 94, 100, 0, 5, 95, 100], out = {};
  localStorage.setItem('callit.anthropicKey', 'cle-d-essai'); localStorage.setItem('callit.liveIA', '1');
  for (const [nom, mod] of [['rapide', null], ['precis', 'sonnet']]) {
    if (mod) localStorage.setItem('callit.iaModel', mod); else localStorage.removeItem('callit.iaModel');
    const r = await CallItIA.bords(url, 'recto', L, {}); out[nom] = r.err ? { err: r.err } : { psa: r.j.psa, lectures: r.j.lectures || 1, coins: r.j.coins_niveau, cap: r.j.plafond && r.j.plafond.cap };
  }
  return out;
});
const nb = m => appels.filter(a => a === m).length;
// Un seul mode (15/12/2026) : avec ou sans réglage du Mode Live, l'analyse part sur le même modèle et donne le même résultat
res.cas.push(['Un seul mode : aucune demande sur le petit modèle, aucune lecture en triple (' + appels.join(', ') + ')', appels.length > 0 && appels.every(a => /claude-sonnet-5-5$/.test(a)) && bout.rapide.lectures === 1 && bout.precis.lectures === 1]);
res.cas.push(['Un seul mode : une note avec ou sans réglage (' + JSON.stringify(bout.rapide) + ' ; ' + JSON.stringify(bout.precis) + ')', !!bout.rapide.psa && !!bout.precis.psa]);
console.log(res.lignes.join('\n'));
console.log(`\nLectures à 2 points ou plus de la note la plus fréquente, au pire : ${res.bilan.une} % avec 1 lecture, ${res.bilan.trois} % avec 3.`);
let rate = 0; for (const [nom, ok] of res.cas) { console.log((ok ? 'OK   ' : 'RATÉ ') + nom); if (!ok) rate++; }
await nav.close(); srv.close();
if (rate || res.bilan.trois > 5) { console.error(`\n${rate} cas ratés`); process.exit(1); }
