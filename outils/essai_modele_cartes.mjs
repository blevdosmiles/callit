// CallIt! · Essai : un réseau de neurones déjà entraîné (MobileNet, ImageNet) reconnaît-il mieux que l'empreinte du dessin
// une carte à moitié cachée par la main pendant un live ? (10/12/2026, avant de construire notre propre modèle.)
// Galerie : les cartes du banc d'essai (outils/essai_live_images.mjs) + des cartes au hasard pour brouiller (--leurres).
// Requêtes : la carte découpée sur chaque faux écran avec ses vrais coins (±3 %), pour mesurer la reconnaissance seule.
// Compare : empreinte du dessin (empreinte.js), MobileNet (carte entière), MobileNet (carte entière + moitié haute).
// Usage : node outils/essai_modele_cartes.mjs --dossier /tmp/essai-live [--leurres 3000]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../empreinte.js');
const sharp = (await import('sharp')).default;
const tf = require('@tensorflow/tfjs-node');
const mobilenet = require('@tensorflow-models/mobilenet');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = arg('--dossier', '/tmp/essai-live'), NL = +arg('--leurres', 3000), SANS_MN = process.argv.includes('--sans-mobilenet');
const rep = JSON.parse(fs.readFileSync(path.join(DIR, 'reponses.json'), 'utf8'));
const IDX = JSON.parse(fs.readFileSync('data/empreintes.json', 'utf8')), HH = E.decode(IDX.h), pos = new Map(IDX.k.map((k, i) => [k, i]));
const db = JSON.parse(fs.readFileSync('data/cards.json', 'utf8'));
const byKey = new Map(db.cards.map(c => { c.set = db.sets[c.s]; return [c.set.reg + ':' + c.set.id + ':' + c.num, c]; }));
let seed = 777; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sameArt = (a, b) => { if (a === b) return true; const i = pos.get(a), j = pos.get(b); if (i == null || j == null) return false; return E.dist(Uint32Array.from(HH.subarray(i * 6, i * 6 + 6)), HH, j) <= 14; };
const url = key => { const c = byKey.get(key); if (!c) return []; const L = c.set.reg === 'en' ? ['en', 'fr', 'de'] : ['ja', 'zh-tw', 'ko']; return L.map(l => db.imageBase.replace('{lang}', l).replace('{serie}', encodeURIComponent(c.set.serie)).replace('{set}', encodeURIComponent(c.set.id)).replace('{num}', encodeURIComponent(c.num)).replace('/high.webp', '/low.webp')); };
async function get(key) { for (const u of url(key)) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); } catch (e) {} } return null; }

function homography(a, b) {
  const M = [], v = [];
  for (let i = 0; i < 4; i++) { const [x, y] = a[i], [u, w] = b[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); v.push(u); M.push([0, 0, 0, x, y, 1, -w * x, -w * y]); v.push(w); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; [v[c], v[p]] = [v[p], v[c]]; for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k < 8; k++) M[r][k] -= f * M[c][k]; v[r] -= f * v[c]; } }
  const h = v.map((x, i) => x / M[i][i]); h.push(1); return h;
}
const bil = (s, sw, sh, ch, X, Y, k) => { const x0 = Math.max(0, Math.min(sw - 2, X | 0)), y0 = Math.max(0, Math.min(sh - 2, Y | 0)), fx = Math.min(1, Math.max(0, X - x0)), fy = Math.min(1, Math.max(0, Y - y0)), i0 = (y0 * sw + x0) * ch, i1 = i0 + sw * ch; return (s[i0 + k] * (1 - fx) + s[i0 + ch + k] * fx) * (1 - fy) + (s[i1 + k] * (1 - fx) + s[i1 + ch + k] * fx) * fy; };
function unwarp(px, W, H, q, cw = 240) {
  const chh = Math.round(cw * 88 / 63), P = q.map(([x, y]) => [x * W, y * H]);
  const h = homography([[0, 0], [cw, 0], [cw, chh], [0, chh]], P), o = new Uint8ClampedArray(cw * chh * 3);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { const z = h[6] * x + h[7] * y + 1, X = (h[0] * x + h[1] * y + h[2]) / z, Y = (h[3] * x + h[4] * y + h[5]) / z; for (let k = 0; k < 3; k++) o[(y * cw + x) * 3 + k] = bil(px, W, H, 3, X, Y, k); }
  return { px: o, W: cw, H: chh };
}
// Empreinte contre TOUT l'index (41 000 cartes), avec les vrais coins : distance, écart, « sûre » (même règle que match)
{
  const n = IDX.k.length, rows = [];
  for (const r of rep) for (let t = 0; t < r.files.length; t++) {
    const { data, info } = await sharp(path.join(DIR, r.files[t])).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const q = r.quads[t].map(([x, y]) => [x + (rnd() - 0.5) * 0.012, y + (rnd() - 0.5) * 0.009]);
    const w = unwarp(data, info.width, info.height, q);
    const near = E.nearest(E.describeAll(w.px, w.W, w.H, 3, null, null), HH, n, 40);
    const k0 = IDX.k[near[0][0]], ref = Uint32Array.from(HH.subarray(near[0][0] * 6, near[0][0] * 6 + 6));
    const other = near.find(([i]) => E.dist(ref, HH, i) > 14), gap = other ? other[1] - near[0][1] : 99;
    const rank = near.findIndex(([i]) => sameArt(IDX.k[i], r.key));
    rows.push({ ok: sameArt(k0, r.key), d: near[0][1], gap, rank, main: !!r.main, tenue: r.tenue });
  }
  const N = rows.length, f = (x) => `${x}/${N} (${Math.round(100 * x / N)} %)`;
  console.log('\nINDEX COMPLET, vrais coins :', N, 'images');
  console.log(' bonne carte en 1re :', f(rows.filter(r => r.ok).length), '· dans les 5 :', f(rows.filter(r => r.rank >= 0 && r.rank < 5).length));
  for (const [mx, gp] of [[64, 12], [50, 10], [50, 8], [56, 8], [44, 6], [40, 14], [36, 14]]) console.log(` sûre si d ≤ ${mx} et écart ≥ ${gp} : ${rows.filter(r => r.ok && r.d <= mx && r.gap >= gp).length} justes, ${rows.filter(r => !r.ok && r.d <= mx && r.gap >= gp).length} fausses`);
  const q = a => { const s = a.slice().sort((x, y) => x - y); return [0.1, 0.5, 0.9].map(p => s[Math.floor(p * (s.length - 1))]).join(' / '); };
  console.log(' distance (10 %/médiane/90 %) justes', q(rows.filter(r => r.ok).map(r => r.d)), '· fausses', q(rows.filter(r => !r.ok).map(r => r.d)));
  console.log(' écart justes', q(rows.filter(r => r.ok).map(r => r.gap)), '· fausses', q(rows.filter(r => !r.ok).map(r => r.gap)));
  for (const m of [true, false]) { const s = rows.filter(r => r.main === m); console.log(m ? ' avec main' : ' sans main', ': 1re', s.filter(r => r.ok).length + '/' + s.length, '; distance médiane', q(s.filter(r => r.ok).map(r => r.d))); }
}
if (SANS_MN) process.exit(0);
const model = await mobilenet.load({ version: 2, alpha: 1.0 });
// Vecteur MobileNet (1280) normé, d'une image RGB (w × h) ; part : 'tout' | 'haut' (moitié haute, le dessin)
function emb(px, w, h, part) {
  return tf.tidy(() => {
    let t = tf.tensor3d(Uint8Array.from(px), [h, w, 3], 'int32');
    if (part === 'haut') t = t.slice([Math.round(h * 0.08), 0, 0], [Math.round(h * 0.47), w, 3]);
    const e = model.infer(t.toFloat(), true).flatten();
    return e.div(e.norm()).dataSync().slice();
  });
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Galerie
const keys = [...new Set(rep.map(r => r.key))];
while (keys.length < rep.length + NL) { const k = IDX.k[(rnd() * IDX.k.length) | 0]; if (!keys.includes(k)) keys.push(k); }
const G = [];
for (const k of keys) {
  const b = await get(k); if (!b) continue;
  const { data, info } = await sharp(b).removeAlpha().resize(240, 335, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  G.push({ k, tout: emb(data, info.width, info.height, 'tout'), haut: emb(data, info.width, info.height, 'haut') });
  if (G.length % 500 === 0) console.log('galerie', G.length);
}
console.log('galerie :', G.length, 'cartes');
const gi = new Map(G.map((g, i) => [g.k, i]));
// Requêtes
const st = { dessin: 0, tout: 0, mix: 0, n: 0 }, parMain = {};
for (const r of rep) {
  if (!gi.has(r.key)) continue;
  for (let t = 0; t < r.files.length; t++) {
    const { data, info } = await sharp(path.join(DIR, r.files[t])).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const q = r.quads[t].map(([x, y]) => [x + (rnd() - 0.5) * 0.012, y + (rnd() - 0.5) * 0.009]);
    const w = unwarp(data, info.width, info.height, q);
    // Empreinte du dessin, comparée aux cartes de la galerie seulement
    const qs = E.describeAll(w.px, w.W, w.H, 3, null, null);
    let bd = Infinity, bk = null; for (const g of G) { const i = pos.get(g.k); if (i == null) continue; for (const x of qs) { const d = E.dist(x, HH, i); if (d < bd) { bd = d; bk = g.k; } } }
    const et = emb(w.px, w.W, w.H, 'tout'), eh = emb(w.px, w.W, w.H, 'haut');
    let b1 = -9, k1 = null, b2 = -9, k2 = null;
    for (const g of G) { const s1 = dot(et, g.tout); if (s1 > b1) { b1 = s1; k1 = g.k; } const s2 = s1 + dot(eh, g.haut); if (s2 > b2) { b2 = s2; k2 = g.k; } }
    const ok = k => !!k && sameArt(k, r.key);
    st.n++; st.dessin += ok(bk); st.tout += ok(k1); st.mix += ok(k2);
    const m = r.main ? 'main' : 'sans main'; parMain[m] = parMain[m] || { n: 0, dessin: 0, tout: 0, mix: 0 }; const p = parMain[m]; p.n++; p.dessin += ok(bk); p.tout += ok(k1); p.mix += ok(k2);
  }
}
const pc = (x, n) => `${x}/${n} (${Math.round(100 * x / n)} %)`;
console.log('\nRÉSUMÉ MODÈLE (bonne carte en 1re parmi', G.length, 'cartes)');
console.log(' empreinte du dessin :', pc(st.dessin, st.n));
console.log(' MobileNet carte entière :', pc(st.tout, st.n));
console.log(' MobileNet entière + haut :', pc(st.mix, st.n));
for (const [m, p] of Object.entries(parMain)) console.log(' ', m, ': dessin', pc(p.dessin, p.n), '· MobileNet', pc(p.tout, p.n), '· entière + haut', pc(p.mix, p.n));
