/* CallIt! · Reconnaître une carte à son image : le calcul, à part de la page (voir signature.js), pour que rien ne se fige.
   Deux petits modèles entraînés sur les images officielles des cartes, salies exprès (reflets, or, flou, cadrage de travers) :
   - coins-1.onnx : les 4 coins de la carte dans la photo, debout (premier coin : en haut à gauche de la carte) ;
   - ecriture-1.onnx : le texte est-il asiatique ou en lettres latines ? D'après la forme des lettres, sans les lire ;
   - numero-1.onnx : le numéro de la carte (« 187/132 »), dans les deux coins du bas où il peut être écrit ;
   - carte-1.onnx : la signature de la carte remise droite, 64 nombres. Deux photos de la même carte ont des signatures proches.
   data/signatures.bin : la signature de chaque carte (outils/signatures.mjs). */
'use strict';
let pret = null;
const COTE = 224, L = 160, H = 224, GRIS = 110;
// vendor/ est gardé tel quel sur l'appareil (sw.js) : un nouveau modèle change de nom (carte-2.onnx), ici et dans outils/signatures.mjs
/* bases : où lire ces fichiers. Sur le site, une seule adresse. Dans l'appli du téléphone, [l'appli, le site] : les modèles livrés avec
   l'appli s'ils y sont (à partir de la 0.15), sinon ceux du site ; les signatures du site d'abord, pour les cartes sorties depuis. */
async function preparer(bases) {
  let err; for (const b of bases) try { return await preparerDe(b, [...new Set([bases[bases.length - 1], b])]); } catch (e) { err = e; }
  throw err;
}
async function preparerDe(base, sigs) {
  importScripts(base + 'vendor/ort/ort.wasm.min.js');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = base + 'vendor/ort/';
  const o = { executionProviders: ['wasm'] }, lireDe = (b, f) => fetch(b + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }), lire = f => lireDe(base, f);
  const [a, b, e, u, s] = await Promise.all(['vendor/signature/coins-1.onnx', 'vendor/signature/carte-1.onnx', 'vendor/signature/ecriture-1.onnx', 'vendor/signature/numero-1.onnx'].map(lire).concat(lireDe(sigs[0], 'data/signatures.bin').catch(e => { if (!sigs[1]) throw e; return lireDe(sigs[1], 'data/signatures.bin'); })));
  const n = new DataView(s).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(s, 4, n))), k = [];
  for (const [set, nums] of j.k) for (const x of nums.split('|')) k.push(set + ':' + x);
  const [coins, carte, ecrit, chiffres] = [await ort.InferenceSession.create(a, o), await ort.InferenceSession.create(b, o), await ort.InferenceSession.create(e, o), await ort.InferenceSession.create(u, o)];
  return { coins, carte, ecrit, chiffres, k, d: j.d, S: new Int8Array(s, 4 + n) };
}
const toile = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
// Points RVB (pas de transparence) → entrée des modèles
function entree(d, w, h) {
  const n = w * h, f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (d[i * 4 + c] - 127) / 128;
  return new ort.Tensor('float32', f, [1, 3, h, w]);
}
// Passage du carré (0,0)-(1,1) au contour q (perspective) : { x, y } du point u, v
function perspective(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, a1 = x1 - x2, a2 = x3 - x2, a3 = x0 - x1 + x2 - x3, b1 = y1 - y2, b2 = y3 - y2, b3 = y0 - y1 + y2 - y3, D = a1 * b2 - a2 * b1 || 1e-9;
  const g = (a3 * b2 - a2 * b3) / D, h = (a1 * b3 - a3 * b1) / D;
  return (u, v) => { const w = g * u + h * v + 1; return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w]; };
}
// La carte du contour q (points de l'image I) remise droite en L × H : chaque point est la moyenne de 2 × 2 lectures
function aPlat(I, q) {
  const P = perspective(q), o = new Float32Array(L * H * 4), d = I.data, W = I.width, Hh = I.height;
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const b = (y * L + x) * 4; for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
    const [X, Y] = P((x + dx) / L, (y + dy) / H), x0 = Math.floor(X - 0.5), y0 = Math.floor(Y - 0.5), fx = X - 0.5 - x0, fy = Y - 0.5 - y0;
    for (let c = 0; c < 3; c++) { const p = (i, j) => i < 0 || j < 0 || i >= W || j >= Hh ? GRIS : d[(j * W + i) * 4 + c];
      o[b + c] += ((p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy) / 4; }
  } }
  return o;
}
async function lire(im) {
  const { coins, carte, k, d, S } = pret, w = im.width, h = im.height, m = Math.max(w, h), t0 = performance.now();
  // 1. Les coins, dans la photo entière posée au milieu d'un carré gris
  const [, g] = toile(COTE, COTE), e = COTE / m; g.fillStyle = `rgb(${GRIS},${GRIS},${GRIS})`; g.fillRect(0, 0, COTE, COTE);
  g.imageSmoothingQuality = 'high'; g.drawImage(im, (COTE - w * e) / 2, (COTE - h * e) / 2, w * e, h * e);
  const c = (await coins.run({ x: entree(g.getImageData(0, 0, COTE, COTE).data, COTE, COTE) })).y.data;
  let q = [0, 1, 2, 3].map(i => [c[i * 2] * m - (m - w) / 2, c[i * 2 + 1] * m - (m - h) / 2]);
  // 2. La carte remise droite ; l'image est réduite pour que la carte fasse à peu près la taille lue
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), ht = Math.max(40, (len(q[0], q[3]) + len(q[1], q[2])) / 2), z = Math.min(1, H * 2 / ht);
  const [c2, g2] = toile(Math.round(w * z), Math.round(h * z)); g2.imageSmoothingQuality = 'high'; g2.drawImage(im, 0, 0, c2.width, c2.height);
  const s = (await carte.run({ x: entree(aPlat(g2.getImageData(0, 0, c2.width, c2.height), q.map(p => [p[0] * z, p[1] * z])), L, H) })).y.data;
  // 3. Les cartes à la signature la plus proche (1 : identique)
  const n = k.length, sc = new Float32Array(n); let min = -9; const top = [];
  for (let i = 0, p = 0; i < n; i++) { let t = 0; for (let j = 0; j < d; j++) t += S[p++] * s[j]; sc[i] = t / 127; if (sc[i] > min || top.length < 60) { top.push(i); if (top.length > 240) { top.sort((a, b) => sc[b] - sc[a]); top.length = 60; min = sc[top[59]]; } } }
  top.sort((a, b) => sc[b] - sc[a]); top.length = Math.min(60, top.length);
  // pareil : ressemblance des deux images officielles, avec la première
  const a = top[0], pareil = i => { let t = 0; for (let j = 0; j < d; j++) t += S[a * d + j] * S[i * d + j]; return t / 16129; };
  return { q: q.map(p => [p[0] / w, p[1] / h]), top: top.map(i => [k[i], sc[i], pareil(i)]), ms: Math.round(performance.now() - t0) };
}
// Une image en gris, ramenée à une moyenne de 0 : ni la lumière ni le contraste de la photo ne comptent
function enGris(im) {
  const w = im.width, h = im.height, n = w * h, [, g] = toile(w, h); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, w, h).data, f = new Float32Array(n); let m = 0, v = 0;
  for (let i = 0; i < n; i++) m += f[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  m /= n; for (let i = 0; i < n; i++) v += (f[i] - m) ** 2; v = Math.sqrt(v / n) + 12; for (let i = 0; i < n; i++) f[i] = (f[i] - m) / v;
  return f;
}
// Le bas de la carte remise droite (552 × 420) : plus de 0, écriture asiatique ; moins de 0, lettres latines
const ecriture = async im => (await pret.ecrit.run({ x: new ort.Tensor('float32', enGris(im), [1, 1, im.height, im.width]) })).y.data[0];
/* Le numéro écrit dans un coin du bas : pour chaque colonne de l'image, la lettre la plus probable (0 : rien) ; une lettre répétée sans
   rien entre deux n'en fait qu'une. { t : le texte, p : sa probabilité, toutes les façons de l'écrire sur les colonnes réunies }. */
const LETTRES = '-0123456789/ABCDEFGHIKLMPRSTVWXY';
async function numero(im) {
  const y = (await pret.chiffres.run({ x: new ort.Tensor('float32', enGris(im), [1, 1, im.height, im.width]) })).y, [, K, T] = y.dims, d = y.data, P = [], mot = [];
  for (let i = 0, avant = 0; i < T; i++) {
    let m = 0, s = 0; const c = new Float64Array(K); for (let k = 1; k < K; k++) if (d[k * T + i] > d[m * T + i]) m = k;
    for (let k = 0; k < K; k++) s += c[k] = Math.exp(d[k * T + i] - d[m * T + i]);
    P.push(c.map(x => x / s)); if (m && m !== avant) mot.push(m); avant = m;
  }
  if (!mot.length) return { t: '', p: 0 };
  // Le mot avec un « rien » possible avant, entre et après chaque lettre ; A : probabilité d'en être à chaque place
  const e = [0, ...mot.flatMap(x => [x, 0])], n = e.length; let A = new Float64Array(n); A[0] = P[0][0]; A[1] = P[0][e[1]];
  for (let i = 1; i < T; i++) { const B = new Float64Array(n); for (let j = 0; j < n; j++) B[j] = (A[j] + (j ? A[j - 1] : 0) + (j > 1 && e[j] && e[j] !== e[j - 2] ? A[j - 2] : 0)) * P[i][e[j]]; A = B; }
  return { t: mot.map(x => LETTRES[x]).join(''), p: A[n - 1] + A[n - 2] };
}
let file = Promise.resolve();
self.onmessage = ({ data: { id, prep, im, texte, num } }) => {
  file = file.then(async () => {
    try { if (prep) { pret = pret || await preparer([].concat(prep)); self.postMessage({ id, r: { n: pret.k.length } }); } else { const r = await (num ? numero(im) : texte ? ecriture(im) : lire(im)); im.close(); self.postMessage({ id, r }); } }
    catch (e) { self.postMessage({ id, err: String(e && e.message || e) }); }
  });
};
