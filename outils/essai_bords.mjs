// CallIt! · Essai des bords lus à part (live.js : BORDS30_PROMPT, bords30Cases, bords30Comptes, bordsPoser ; gros-plans.js :
// casesBords, planchesBords), 1/1/2027.
// 1. Les images : une fausse carte, avec des marques blanches à des places connues. Chaque marque se voit dans la bonne case, à la
//    bonne place, et nulle part ailleurs, sur la carte à plat comme dans sa photo d'origine ; le côté de la carte est à la même
//    hauteur dans les 30 cases ; un côté éclairé par une lampe est reconnu ; une photo sombre est éclaircie.
// 2. La question : le texte mesuré, au mot près. Il change les réponses : ne pas le retoucher sans relire de vraies cartes.
// 3. Les réponses : écritures acceptées, réponse incomplète refusée ; les règles fixes, une par une ; 13 VRAIES réponses (1/1/2027,
//    Sonnet 5.5) et la note des bords obtenue. Seuls les mots sont gardés ici, pas les photos.
// 4. La vraie fonction de l'Analyse (CallItIA.bords) avec une fausse IA : combien de demandes, acceptées par le contrôle du relais,
//    le cercle sur la marque, une question ratée, un zoom sans place, une annonce, deux photos, un défaut retiré.
// 5. Un détail ajouté après coup à une carte déjà analysée (lumiere.js), avec un faux compte et un faux relais : ses bords ne sont pas
//    relus, la note ne bouge pas, et rien ne part sans ticket en plus de ce qui partait avant.
// Usage : node outils/essai_bords.mjs   (lance un petit serveur local et ouvre l'appli dans Chromium, 20 s environ)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire, stripTypeScriptTypes } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = srv.address().port, cas = [], dit = JSON.stringify;

// Le contrôle des demandes du relais, pris dans son code : ce qu'il refuse n'arrive jamais à l'IA
const relais = (() => {
  const s = fs.readFileSync(path.join(RACINE, 'supabase/functions/ia-relais/index.ts'), 'utf8'), a = s.indexOf('function nettoyer('), f = s.slice(a, s.indexOf('\n}\n', a) + 3);
  const K = ['MODELES', 'HOTES_SITE', 'HOTES_IMAGES', 'IMAGE_SITE', 'MAX_TEXTE', 'MAX_CONSIGNE', 'MAX_IMAGES', 'MAX_VERSIONS', 'MAX_REPONSE', 'MAX_OCTETS'].map(n => (new RegExp('^const ' + n + '\\b[^=]*=[\\s\\S]*?;', 'm').exec(s) || [''])[0]).join('\n');
  return new Function(stripTypeScriptTypes(K + '\n' + f) + '\nreturn brut => brut.length <= MAX_OCTETS && !!nettoyer(JSON.parse(brut));')();
})();

const NET30 = o => Object.assign(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 'net'])), o);
const C0 = { hg: 0, hd: 0, bg: 0, bd: 0 }, B0 = { gauche_haut: 0, gauche_bas: 0, droit_haut: 0, droit_bas: 0, haut: 0, bas: 0 };
const ZONES = o => Object.assign({ visible: true, coins_blanc_mm: { ...C0 }, coins_arrondis: [], bords_points: { ...B0 }, bords_continu_mm: { ...B0 }, plis: [], poils: [], rayures: [], taches: [], frottements_pct: 0 }, o);
const FACE = o => Object.assign({ visible: true, plis: 'aucun', taches: 'aucune', coins_niveau: 'parfaits', bords_niveau: 'parfaits', surface_niveau: 'parfaite', coins: 'x', bords: 'x', surface: 'x', defauts: [], caches: [], fiabilite: 'bonne', etat: 'NM', psa: [9, 10], notes: { coins: 5, bords: 5, surface: 5 }, zones: [], courts: {} }, o);

const nav = await chromium.launch(), page = await nav.newPage();
await page.route(u => !u.href.startsWith('http://localhost:' + port) && !/^(data|blob):/.test(u.href), r => r.abort()); // rien ne sort : seul le code local tourne
const appels = [], REP = {};
await page.route('https://api.anthropic.com/**', async r => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  const brut = r.request().postData() || '{}', b = JSON.parse(brut), c = b.messages[0].content, txt = c.filter(x => x.type === 'text').map(x => x.text).join('\n'), images = c.filter(x => x.type === 'image').length;
  const sorte = txt.includes('en 30 cases numérotées') ? 'bords' : txt.includes('tu COMPTES et tu MESURES') ? 'zones' : txt.includes('Tu es un correcteur PSA : juge') ? 'face' : images === 6 ? 'surface' : 'autre';
  appels.push({ sorte, images, modele: b.model, relais: relais(brut) });
  const j = (REP[sorte + images] || REP[sorte] || { bords: NET30(), zones: ZONES(), face: FACE(), surface: { morceaux: [1, 2, 3, 4, 5, 6].map(n => ({ n, rayures: 'aucune', traits: [], pli: false })) } }[sorte] || {});
  return r.fulfill({ status: 200, headers: h, body: dit({ id: 'msg_essai', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: typeof j === 'string' ? j : dit(j) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) });
});
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => window.CallItIA && CallItIA.zones && CallItIA.zones.bords30 && window.CallItGrosPlans && window.CallItZooms && window.CallItRedresse && CallItRedresse.finesse, null, { timeout: 30000 });

// La fausse carte : 20 pixels par mm, 100 pixels de fond autour. marques : [côté, début et fin en mm depuis le haut ou la gauche]
const OUTILS = () => {
  const P = 20, M = 100, W = 63 * P + 2 * M, H = 88 * P + 2 * M;
  window.__L = [M / W, (M + 4 * P) / W, (W - M - 4 * P) / W, (W - M) / W, M / H, (M + 4 * P) / H, (H - M - 4 * P) / H, (H - M) / H].map(v => v * 100);
  window.__carte = (marques, { clair = 1, lampe, taille = 1 } = {}) => {
    const c = document.createElement('canvas'); c.width = W * taille; c.height = H * taille; const g = c.getContext('2d'), t = a => 'rgb(' + a.map(v => Math.round(v * clair)).join() + ')'; g.scale(taille, taille);
    g.fillStyle = '#2b2b30'; g.fillRect(0, 0, W, H); g.fillStyle = t([43, 76, 155]); g.fillRect(M, M, W - 2 * M, H - 2 * M); g.fillStyle = t([150, 90, 60]); g.fillRect(M + 4 * P, M + 4 * P, W - 2 * M - 8 * P, H - 2 * M - 8 * P);
    if (lampe) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(W - M - 3 * P, M, 3 * P, H - 2 * M); } // une lumière blanche le long du bord droit
    g.fillStyle = t([250, 250, 250]); for (const [k, a, b] of marques) { const e = 0.4 * P, l = (b - a) * P; g.fillRect(...(k === 'g' ? [M, M + a * P, e, l] : k === 'd' ? [W - M - e, M + a * P, e, l] : k === 'h' ? [M + a * P, M, l, e] : [M + a * P, H - M - e, l, e])); }
    return c;
  };
  // Place d'un point de la carte (en mm) en % de l'image
  window.__pc = (x, y) => [(M + x * P) / W * 100, (M + y * P) / H * 100];
  window.__url = c => c.toDataURL('image/jpeg', 0.95);
};
await page.evaluate(OUTILS);
const MARQUES = [['g', 38, 39, 5], ['g', 66, 66.5, 8], ['d', 5, 6, 11], ['d', 70, 74, 19], ['h', 30, 31, 23], ['b', 57, 58, 30]];

// 1. Les images
const im = await page.evaluate(async MARQUES => {
  const B = CallItIA.zones, ld = async u => { const i = new Image(); await new Promise((ok, ko) => { i.onload = ok; i.onerror = ko; i.src = u; }); return i; }, px = async u => { const i = await ld(u), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
  // Les 30 cases relues dans les deux planches : 5 par colonne, 1 mm = 66 pixels, 0,9 mm de fond en haut
  const relire = async b => { const S = await Promise.all(b.images.map(px)), out = []; for (let i = 0; i < 30; i++) {
    const D = S[i < 20 ? 0 : 1], n = i < 20 ? i : i - 20, w = Math.round((i < 20 ? 8.1 : 11.2) * 66), h = 172, X = 56 + Math.floor(n / 5) * (w + 56), Y = 10 + n % 5 * (h + 12), p = (x, y) => { const k = ((Y + y) * D.width + X + x) * 4; return [D.data[k], D.data[k + 1], D.data[k + 2]]; };
    let blancs = 0, min = 1e9, max = -1, arete = 0; for (let y = 62; y < h; y++) for (let x = 2; x < w - 2; x++) if (Math.min(...p(x, y)) > 170) { blancs++; min = Math.min(min, x); max = Math.max(max, x); }
    for (let y = 1; y < h && !arete; y++) if (p(w - 20, y)[2] - p(w - 20, y)[0] > 50) arete = y; out.push({ blancs, de: min / 66, a: (max + 1) / 66, arete: arete / 66, bleu: p(w >> 1, 128) }); } return { cases: out, tailles: S.map(d => [d.width, d.height]) }; };
  const lire = async c => { const p = await B.planches(c, __L, { bords: true }); return { ...await relire(p.bords), lampe: p.bords.lampe, places: p.bords.places, box: p.box, actuelles: p.extra.filter(x => x.type === 'image').length + 1 }; };
  // La même carte, 2 fois plus fine et penchée de 3 degrés sur sa photo : mise à plat par l'appli, ses bords sont pris dans la photo
  const photo = async () => {
    const c = __carte(MARQUES, { taille: 2 }), W = 3400, H = 4400, t = 3 * Math.PI / 180, d = document.createElement('canvas'), g = d.getContext('2d'); d.width = W; d.height = H; g.fillStyle = '#2b2b30'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); g.rotate(t); g.drawImage(c, -c.width / 2, -c.height / 2);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const u = a * 63 * 20, v = b * 88 * 20; return [(u * Math.cos(t) - v * Math.sin(t) + W / 2) / W, (u * Math.sin(t) + v * Math.cos(t) + H / 2) / H]; });
    const f = await new Promise(ok => d.toBlob(b => ok(new File([b], 'photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.95)), url = await CallItRedresse.aPlatFace(await ld(URL.createObjectURL(f)), q, null, f), [a, b, e, k] = (await CallItRedresse.finesse(url)).r.map(v => v * 100);
    return relire((await B.planches(await ld(url), [a, a + 5, e - 5, e, b, b + 4, k - 4, k], { url, bords: true })).bords);
  };
  const sans = await B.planches(__carte([]), __L, {}), rien = await B.planches(__carte([]), null, { bords: true });
  return { marques: await lire(__carte(MARQUES)), lampe: (await lire(__carte([], { lampe: true }))).lampe, sombre: await lire(__carte([], { clair: 0.2 })), photo: await photo(), sans: sans.bords || null, rien: rien.bords || null, L: __L };
}, MARQUES);
const debut = n => n <= 20 ? [3.5, 44][Math.floor((n - 1) / 5) % 2] + (n - 1) % 5 * 8.1 : 3.5 + (n - 1) % 5 * 11.2, K = im.marques.cases, vues = K.flatMap((c, i) => c.blancs > 20 ? [i + 1] : []);
cas.push(['images : chaque marque dans sa case, et rien dans les autres (' + vues.join(', ') + ')', vues.join() === MARQUES.map(m => m[3]).join()]);
const ecarts = K => MARQUES.map(([, a, b, n]) => Math.max(Math.abs(K[n - 1].de + debut(n) - a), Math.abs(K[n - 1].a + debut(n) - b))), e1 = ecarts(K), KP = im.photo.cases, e2 = ecarts(KP), mm = l => l.map(e => e.toFixed(2)).join(', ');
cas.push(['images : début et fin de chaque marque à moins de 0,1 mm (' + mm(e1) + ')', e1.every(e => e < 0.1)]);
cas.push(['images : pareil depuis la photo d\'origine, carte penchée (' + mm(e2) + ')', e2.every(e => e < 0.1) && KP.every((c, i) => c.blancs > 20 === vues.includes(i + 1) && Math.abs(c.arete - 0.9) < 0.05)]);
cas.push(['images : le fond en haut, le côté de la carte à 0,9 mm dans les 30 cases (' + [Math.min(...K.map(c => c.arete)), Math.max(...K.map(c => c.arete))].map(v => v.toFixed(2)) + ')', K.every(c => Math.abs(c.arete - 0.9) < 0.05)]);
cas.push(['images : 2 planches de 2 376 et 1 602 pixels de large, sans changer les autres images (' + dit([im.marques.tailles, im.marques.actuelles]) + ')', dit(im.marques.tailles) === '[[2376,930],[1602,930]]' && im.marques.actuelles === 8]);
cas.push(['images : pas demandées, ou contours de la carte inconnus : pas de bords à part', im.sans === null && im.rien === null]);
cas.push(['lampe : aucune case sur une carte éclairée partout pareil, les 10 cases du côté droit éclairé (' + dit([im.marques.lampe, im.lampe]) + ')', !im.marques.lampe.length && im.lampe.join() === '11,12,13,14,15,16,17,18,19,20']);
const B2 = im.sombre.cases.map(c => c.bleu[2]), B1 = K.map(c => c.bleu[2]);
cas.push([`photo sombre : bordure éclaircie (bleu de 31 à ${Math.min(...B2)}-${Math.max(...B2)}), une photo normale reste telle quelle (155 : ${Math.min(...B1)}-${Math.max(...B1)})`, B2.every(v => v > 54 && v < 70) && B1.every(v => Math.abs(v - 155) < 6)]);

// 2. La question, au mot près
const Q = await page.evaluate(() => ['recto', 'verso'].map(CallItIA.zones.bords30.question)), sceau = Q.map(q => createHash('sha256').update(q).digest('hex').slice(0, 16));
cas.push(['question : le texte mesuré le 1/1/2027, pas un mot changé (' + sceau.join(', ') + ')', sceau.join() === 'de9c3cb90e83c2c6,f87df76742fca0a0']);

// 3. Les réponses et les règles fixes
const suite = (a, b, t) => Object.fromEntries(Array.from({ length: b - a + 1 }, (_, i) => [a + i, t]));
const REGLES = [ // [cas, réponse, cases sous la lampe, note des bords attendue, vérification sur les comptes]
  ['30 cases nettes', {}, [], 10, c => !c.bords_eclats.length && !Object.keys(c.bords_ou).length],
  ['un point de 0,3 mm', { 7: 'marque 0.3' }, [], 9, c => c.bords_points.gauche_bas === 1 && c.bords_continu_mm.gauche_bas === 0 && c.bords_case.gauche_bas.join() === '2'],
  ['une ligne sur les 30 cases : lampe ou tranche, ne compte pas', suite(1, 30, 'ligne'), [], 10],
  ['des reflets partout', suite(1, 30, 'reflet'), [], 10],
  ['un trait de 4 mm', { 5: 'marque 4' }, [], 6, c => c.bords_points.gauche_haut === 1 && c.bords_continu_mm.gauche_haut === 4],
  ['deux marques sur deux morceaux', { 12: 'marque 0.5', 23: 'ligne, marque 0.4' }, [], 8, c => c.bords_points.droit_haut === 1 && c.bords_points.haut === 1],
  ['un éclat sans blanc : un seul point, même sur 3 cases du morceau', suite(17, 19, 'eclat'), [], 9, c => c.bords_points.droit_bas === 1 && !c.bords_eclats.length],
  ['un éclat avec du blanc dans la même case', { 4: 'eclat, marque 0.5' }, [], 5, c => c.bords_eclats.join() === 'gauche_haut'],
  ['un éclat avec une ligne dans la même case', { 28: 'ligne, eclat' }, [], 5, c => c.bords_eclats.join() === 'bas' && c.bords_points.bas === 0],
  ['un éclat dans une case, du blanc dans une autre', { 4: 'eclat', 2: 'marque 0.5' }, [], 8, c => !c.bords_eclats.length && c.bords_points.gauche_haut === 2],
  ['un éclat sous la lampe ne compte pas, sa marque oui', { 21: 'eclat', 22: 'eclat, marque 0.3' }, [21, 22], 9, c => !c.bords_eclats.length && c.bords_points.haut === 1],
  ['un morceau caché en entier', suite(16, 20, 'cache'), [], 10, c => c.bords_points.droit_bas === -1 && c.bords_continu_mm.droit_bas === -1],
  ['caché sur 4 cases sur 5', suite(16, 19, 'cache'), [], 10, c => c.bords_points.droit_bas === 0],
  ['caché, mais une marque s\'y voit', { ...suite(16, 20, 'cache'), 18: 'cache, marque 3' }, [], 6, c => c.bords_points.droit_bas === 1 && c.bords_continu_mm.droit_bas === 3],
  ['30 points sur un morceau : 15 au plus', suite(26, 30, 'marque 0.3, marque 0.3, marque 0.3, marque 0.3, marque 0.3, marque 0.3'), [], 7, c => c.bords_points.bas === 15],
  ['rien ne se perd : ce qui est écrit reste dans la réponse', { 5: 'ligne, marque 0.5', 9: 'reflet' }, [9], 9, c => dit(c.bords_vus) === dit({ 5: 'ligne, marque 0.5', 9: 'reflet', lampe: [9] })],
];
const VRAIES = [ // [carte, réponse (les cases nettes ne sont pas écrites), cases sous la lampe, note des bords]
  ['dos, un trait de 4 mm à gauche', '5:marque 4;11-20:ligne', '11-16 22-29', 6],
  ['dos, lumière partout, bas caché', '1:reflet;3-9:ligne;10:ligne, marque 0.3;11-12:reflet;13-15:ligne;19:ligne;21-25:ligne;26-30:cache', '1 11 21-30', 9],
  ['dos sombre, un trait au milieu d\'un côté caché', '3-4:marque 0.3;11-13:cache;14:cache, marque 3;15-20:cache', '', 6],
  ['dos propre, éclats vus sous la lampe', '1-3:eclat;9-10:reflet;17-18:ligne;19:ligne, marque 0.3;21-23:eclat;27-30:ligne', '1-5 21-23', 9],
  ['dos, éclat et points en bas', '4:eclat, marque 0.5;11:marque 0.5;21:reflet;22:cache;23-24:reflet;26:marque 2;27:marque 1.5;28:marque 0.5;30:marque 0.5, marque 0.5, marque 0.5', '21-25', 5],
  ['dos très usé', '1-2:ligne;3:ligne, reflet;4:ligne;5:ligne, reflet;6:ligne;7:ligne, reflet, eclat;8:ligne, eclat, reflet;9:ligne, eclat;10-11:ligne;12:ligne, eclat;13:ligne;14-17:ligne, eclat;18-20:ligne;21:ligne, marque 1;22:ligne, eclat;23-24:ligne, eclat, marque 1;25:ligne;26:ligne, reflet;27-28:ligne, reflet, eclat;29:ligne, eclat;30:ligne', '11-20 25', 4],
  ['avant propre', '22-23:reflet', '22', 10],
  ['dos, 12 petits blancs et un trait', '2:marque 1;11:ligne;12:marque 1;14:marque 3;16:marque 2;21:marque 0.5, marque 0.5, marque 0.5, marque 0.5;22:marque 0.5;27:marque 5;29-30:marque 2', '', 5],
  ['avant ébréché sur trois morceaux', '3-4:reflet;11-12:ligne;13:eclat, marque 1;14:ligne;15-16:eclat;17:eclat, ligne;18:ligne, marque 0.3;19:ligne, marque 0.4;20:ligne, eclat;23:eclat, marque 1;24-25:eclat;28:ligne, marque 5;29:ligne', '', 4],
  ['avant, un point et un éclat sans blanc', '12:ligne;19:marque 0.3;20:eclat;21-25:ligne', '', 8],
  ['dos, petits points partout', '2:marque 0.4, marque 0.4;6:marque 0.8;8:marque 0.3;11:marque 0.6;16:marque 0.3;19:marque 0.8;21:marque 0.3, marque 0.4;24:marque 0.4;26:marque 1.2;30:marque 0.8', '', 7],
  ['avant, reflets seulement', '17-20:reflet;27-30:reflet', '11-12 19-25 27-30', 10],
  ['dos presque entièrement caché', '1-10:cache;11:ligne;12:ligne, reflet;13-17:ligne;18:reflet;19:ligne, reflet;20:reflet;21-30:cache', '6-7 11-14 17-21 25 27', 10],
].map(([n, t, l, v]) => { const plage = x => { const [a, b = a] = x.split('-').map(Number); return [a, b]; }; return [n, Object.assign({}, ...t.split(';').map(x => { const [k, ...r] = x.split(':'), [a, b] = plage(k); return suite(a, b, r.join(':')); })), l ? l.split(' ').flatMap(x => { const [a, b] = plage(x); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }) : [], v]; });
const lues = await page.evaluate(({ l, places, vide }) => l.map(([r, lampe]) => { const Z = CallItIA.zones, c = Z.bords30.comptes(Z.bords30.cases(r), { lampe, places }, null); return { c, note: Z.comptes(Object.assign({}, vide, c)).caps.bords }; }), { l: [...REGLES, ...VRAIES].map(([, r, l]) => [NET30(r), l]), places: im.marques.places, vide: ZONES() });
REGLES.forEach(([n, , , v, f], i) => cas.push([`règle : ${n} → ${lues[i].note}`, lues[i].note === v && (!f || f(lues[i].c))]));
VRAIES.forEach(([n, , , v], i) => { const { note } = lues[REGLES.length + i]; cas.push([`vraie réponse : ${n} → ${note}`, note === v]); });
const ecrits = await page.evaluate(({ bons, mauvais }) => { const f = CallItIA.zones.bords30.cases, mot = c => [c.mm.join('+'), c.ligne, c.eclat, c.cache].join('|'); return { bons: bons.map(r => mot(f(r)[3])), mauvais: mauvais.map(r => { try { f(r); return 'lu'; } catch (e) { return 'refusé'; } }) }; },
  { bons: ['marque 0,5', ['ligne', 'marque 2'], 'Éclat, marque 1.5 mm', 'marques 0.3', 'marque', 'caché', 'ligne claire, reflet'].map(x => NET30({ 4: x })), mauvais: [{}, null, { ...NET30(), 12: undefined }, NET30({ 9: 'je ne sais pas' }), NET30({ 9: '' })] });
cas.push(['réponse : virgule, liste, accent, unité, pluriel, mots en trop acceptés (' + ecrits.bons.join(' ; ') + ')', ecrits.bons.join() === ['0.5|false|false|false', '2|true|false|false', '1.5|false|true|false', '0.3|false|false|false', '0|false|false|false', '|false|false|true', '|true|false|false'].join()]);
cas.push(['réponse : une case sans réponse, ou un mot inconnu, refuse la lecture (' + ecrits.mauvais.join(', ') + ')', ecrits.mauvais.every(x => x === 'refusé')]);
// Le blanc déjà imprimé sur l'image officielle (bordsImprimes) : les cases des bords à part commencent à 3,5 mm du coin
const imp = await page.evaluate(({ r, places }) => { const Z = CallItIA.zones, c = document.createElement('canvas'); c.width = 630; c.height = 880; const g = c.getContext('2d'); g.fillStyle = '#f0e01e'; g.fillRect(0, 0, 630, 880); g.fillStyle = '#eeeede'; g.fillRect(0, 197, 630, 81); g.fillStyle = '#b03020'; g.fillRect(25, 25, 580, 830); // blanc imprimé de 19,7 à 27,8 mm : la 3e case
  const a = Z.imprimes(c, 3.5), x = Z.bords30.comptes(Z.bords30.cases(r), { lampe: [], places }, a); return { a, points: x.bords_points.gauche_haut, mm: x.bords_continu_mm.gauche_haut, ecarte: x.imprime }; }, { r: NET30({ 3: 'marque 8', 5: 'marque 0.5' }), places: im.marques.places });
cas.push(['blanc imprimé : la 3e case écartée des deux côtés, gardée en trace ; le point de la 5e reste (' + dit(imp) + ')', dit([imp.a.gauche_haut, imp.a.droit_haut, imp.a.gauche_bas, imp.a.haut, imp.a.bas]) === '[[3],[3],[],[],[]]' && imp.points === 1 && imp.mm === 0 && dit(imp.ecarte) === '{"gauche_haut":{"cases":[3],"points":2,"mm":8}}']);

// 4. La vraie fonction de l'Analyse, avec la fausse IA
await page.evaluate(() => { localStorage.setItem('callit.anthropicKey', 'cle-d-essai'); localStorage.setItem('callit.liveIA', '1'); });
let tour = 0; // une photo différente à chaque fois : aucune réponse gardée ne sert
const lire = async (rep, o = {}, side = 'verso') => {
  for (const k of Object.keys(REP)) delete REP[k]; Object.assign(REP, rep); appels.length = 0;
  const r = await page.evaluate(async ({ o, side, tour, MARQUES }) => {
    const c = __carte(MARQUES); c.getContext('2d').fillRect(tour * 3, 0, 2, 2); const url = __url(c), p = { carte: '', passage: true };
    if (o.surface) p.surface = true; if (o.lum) p.lum = [__url(__carte([], { taille: 0.5 }))]; if (o.zoom) p.gros = [{ url: __url(__carte([])) }];
    const r = await CallItIA.bords(url, side, __L, p); if (r.err) return { err: r.err }; window.__lue = { url, avant: r.j };
    const j = r.j, res = { psa: (j.psa || []).join('-'), vu: j.visible, niveau: j.bords_niveau, texte: j.courts && j.courts.fr && j.courts.fr.bords, cercles: (j.zones || []).filter(z => z.critere === 'bords').map(z => ({ x: z.x, y: z.y, t: z.taille, cas: !!z.cas, large: !!z.large })), lus: !!j.bords_lus, mots: (((j.zones_lues || {}).comptes || {}).bords_vus || {})[19] };
    if (o.retire) { const n = CallItIA.sansDefauts(j, side, j.zones.filter(z => z.critere === 'bords')); res.apres = n && { psa: n.psa.join('-'), niveau: n.bords_niveau, cercles: n.zones.length }; }
    return res;
  }, { o, side, tour: ++tour, MARQUES });
  return { ...r, appels: appels.map(a => a.sorte).sort().join(), relais: appels.every(a => a.relais && a.modele === 'claude-sonnet-5-5') };
};
const [cx, cy] = await page.evaluate(() => __pc(62, 72.35)), trait = { bords: NET30({ 19: 'marque 4' }) }, pres = z => z && z.cas && Math.abs(z.x - cx) < 0.3 && Math.abs(z.y - cy) < 0.3;
const a = await lire(trait, { retire: true });
cas.push(['Analyse : 2 demandes, acceptées par le relais ; trait de 4 mm vu → 5-6, le cercle sur le trait, les mots gardés (' + dit(a) + ')', a.appels === 'bords,zones' && a.relais && a.psa === '5-6' && a.cercles.length === 1 && pres(a.cercles[0]) && a.mots === 'marque 4']);
cas.push(['défaut retiré par l\'utilisateur : la note remonte', !!a.apres && a.apres.psa === '9-10' && a.apres.niveau === 'parfaits' && a.apres.cercles === 0]);
const b = await lire({ zones: ZONES({ bords_points: { ...B0, haut: 5 }, bords_case: { haut: [2] } }) });
cas.push(['les bords à part remplacent ceux de la question des zones (' + dit(b) + ')', b.psa === '9-10' && b.niveau === 'parfaits' && !b.cercles.length]);
const c = await lire({ bords: { ...NET30(), 12: undefined } }), d = await lire({ bords: 'aucune idée', zones: ZONES({ visible: false }) });
cas.push(['question des bords ratée : la face est à refaire, pas de note à moitié (' + dit(c) + ')', !!c.err && !c.psa]);
cas.push(['carte pas visible : son message reste, même si les bords ont raté (' + dit(d) + ')', !d.err && d.vu === false]);
const e = await lire({}, { surface: true });
cas.push(['annonce : 3 demandes par face, surface agrandie comprise (ticket : analyse_bords.sql)', e.appels === 'bords,surface,zones' && e.relais && e.psa === '9-10']);
const f = await lire({ ...trait, zones6: ZONES({ bords_points: { ...B0, haut: 2 }, bords_case: { haut: [2, 3] } }) }, { lum: true });
cas.push(['deux photos : une seule question des bords, chaque défaut à sa place (' + dit(f) + ')', f.appels === 'bords,zones,zones' && f.psa === '5-6' && f.cercles.length === 2 && f.cercles.some(pres) && f.cercles.some(z => z.y < 8 && Math.abs(z.x - 40) < 6)]);
const g = await lire(trait, { zoom: true }), h = await lire({ face: FACE({ bords_niveau: 'usure_nette', psa: [2, 3], notes: { coins: 5, bords: 1, surface: 5 } }), ...trait }, { zoom: true }), i = await lire({ face: FACE({ bords_niveau: 'points', psa: [7, 8], notes: { coins: 5, bords: 4, surface: 5 } }) }, { zoom: true });
cas.push(['zoom sans place : lecture habituelle et bords à part, le plus sévère des deux reste (' + dit([g, h, i].map(x => [x.appels, x.psa, x.niveau, x.cercles.length])) + ')', [g, h, i].every(x => x.appels === 'bords,face' && x.lus) && g.psa === '5-6' && pres(g.cercles[0]) && h.niveau === 'usure_nette' && !h.cercles.length && i.niveau === 'points']);

// 5. Un détail ajouté après coup : la réponse d'avant sert pour les bords, tant que les contours de la carte n'ont pas bougé
const ajoute = async (p, dx, lampe) => { appels.length = 0; const r = await p.evaluate(async ({ dx, lampe }) => { const { url, avant } = __lue, r = await CallItIA.bords(url, 'verso', __L.map((v, i) => i < 4 ? v + dx : v), Object.assign({ avant, passage: true }, lampe ? { lum: [__url(__carte([], { taille: 0.5 }))] } : { gros: [{ url: __url(__carte([])) }] }));
  return r.err ? { err: r.err } : { psa: r.j.psa.join('-'), cercles: r.j.zones.filter(z => z.critere === 'bords'), lus: !!r.j.bords_lus }; }, { dx, lampe }); return { ...r, appels: appels.map(a => a.sorte).sort().join(), tickets: appels.filter(a => a.ticket).length }; };
await lire(trait); REP.bords = NET30(); // relus maintenant, les bords seraient nets : on verrait tout de suite qu'ils l'ont été
const k1 = await ajoute(page, 0, true), k2 = await ajoute(page, 0, false), k3 = await ajoute(page, 2, true), suit = k => k.lus && k.psa === '5-6' && k.cercles.some(pres);
cas.push(['détail ajouté après coup : bords pas relus, même note, même cercle (' + dit([k1, k2].map(k => [k.appels, k.psa])) + ')', k1.appels === 'zones,zones' && k2.appels === 'face' && suit(k1) && suit(k2)]);
cas.push(['contours déplacés entre les deux : les bords sont relus (' + dit([k3.appels, k3.psa]) + ')', k3.appels === 'bords,zones,zones' && k3.psa === '9-10']);
// Le lien court montre une photo recadrée (lectureLien) : les contours gardés avec les bords la suivent, sinon ils seraient relus chez celui qui l'ouvre
await lire(trait);
const lien = await page.evaluate(() => { const { url, avant } = __lue, e = { img: url, j: avant, L: __L.slice() }; Object.assign(CTR, { side: 'verso', img: url, L: __L.slice(), faces: {}, ia: e, iaAll: { [url]: e } }); CTR.okd.add(url); const o = lectureLien(); return o && { L: o.verso.L, lus: o.verso.ia.j.bords_lus.L, mots: o.verso.ia.j.bords_lus.c.bords_vus[19] }; });
cas.push(['lien court : les bords gardés suivent la photo du lien (' + dit(lien) + ')', !!lien && lien.mots === 'marque 4' && lien.L.length === 8 && lien.L.every((v, i) => Math.abs(v - lien.lus[i]) < 0.02) && lien.L[0] < 5])

// Le même parcours avec un compte : tout passe par le relais, l'analyse a son ticket, le détail ajouté après n'en a pas
const REF = 'gumeodpxjyjtkihynnsu', moi = { id: '11111111-1111-1111-1111-111111111111', email: 'essai@exemple.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' };
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json' }, b64 = o => Buffer.from(dit(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 86400;
const membre = await (await nav.newContext({ serviceWorkers: 'block' })).newPage();
await membre.route('**/*', r => { const u = new URL(r.request().url()), rend = (o, status = 200) => r.fulfill({ status, headers: H, body: dit(o) });
  if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? r.abort() : r.continue();
  if (u.protocol === 'blob:' || u.protocol === 'data:') return r.continue();
  if (u.hostname !== REF + '.supabase.co') return r.abort(); // rien ne sort
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
  if (!u.pathname.endsWith('/ia-relais')) return rend(u.pathname.includes('/auth/') ? moi : u.pathname.endsWith('/rpc/credits_statut') ? { ok: true, offre: 'gratuit', reste: 300 } : u.pathname.includes('/rpc/') ? null : []);
  const b = JSON.parse(r.request().postData() || '{}'); if (b.statut) return rend({ acces: true, testeur: true, offre: 'gratuit', reste: 300, reste_jour: 300 });
  const t = dit(b.messages), sorte = t.includes('en 30 cases') ? 'bords' : t.includes('tu COMPTES') ? 'zones' : 'face'; appels.push({ sorte, ticket: b.ticket || null });
  return rend({ id: 'x', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: dit({ bords: trait.bords, zones: ZONES(), face: FACE() }[sorte]) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }); });
await membre.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-' + REF + '-auth-token', dit({ access_token: [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: moi.id, exp, role: 'authenticated', aud: 'authenticated' }), 'x'].join('.'), refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: moi })]);
await membre.goto(`http://localhost:${port}/index.html`); await membre.waitForFunction(() => window.CallItIA && window.CallItGrosPlans && window.CallItRedresse && CallItRedresse.finesse && typeof me === 'object' && !!me, null, { timeout: 30000 });
await membre.evaluate(OUTILS); await membre.evaluate(() => CallItIA.rafraichir());
const lireMembre = async ticket => { appels.length = 0; const r = await membre.evaluate(async ({ ticket, MARQUES }) => { const url = __url(__carte(MARQUES)); CallItIA.ticket(ticket); const r = await CallItIA.bords(url, 'verso', __L, { passage: true }); CallItIA.ticket(null); if (!r.err) window.__lue = { url, avant: r.j }; return r.err ? { err: r.err } : { relais: CallItIA.relais(), psa: r.j.psa.join('-'), lus: !!r.j.bords_lus }; }, { ticket, MARQUES }); return { ...r, appels: appels.map(a => a.sorte).sort().join(), tickets: appels.filter(a => a.ticket).length }; };
const m1 = await lireMembre('00000000-0000-4000-8000-000000000001'), m2 = await ajoute(membre, 0, false), m3 = await lireMembre(null), m4 = await ajoute(membre, 0, false);
cas.push(['membre, analyse payée d\'avance : les deux demandes portent le ticket (' + dit(m1) + ')', m1.relais && m1.appels === 'bords,zones' && m1.tickets === 2 && m1.psa === '5-6']);
cas.push(['membre, détail ajouté après : une seule demande, comme avant, et les bords gardés (' + dit([m2.appels, m2.tickets, m2.psa]) + ')', m2.appels === 'face' && !m2.tickets && suit(m2)]);
cas.push(['membre, sans ticket ni bords déjà lus : pas de demande en plus (' + dit([m3.appels, m4.appels]) + ')', m3.appels === 'zones' && m4.appels === 'face' && !m3.lus && !m4.lus && m4.psa === '9-10']);

let rate = 0; for (const [nom, bon] of cas) { console.log((bon ? 'OK   ' : 'RATÉ ') + nom); if (!bon) rate++; }
await nav.close(); srv.close();
if (rate) { console.error(`\n${rate} cas ratés`); process.exit(1); }
