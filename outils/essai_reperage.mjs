// CallIt! · Essai : retrouver la carte dans une image de live (main, plastique, carte penchée) en essayant des cadres
// et en comparant au dessin de l'index (10/12/2026). Les vrais coins (reponses.json) disent si le cadre trouvé est bon.
// Compare l'ancienne recherche (chercher d'empreinte.js) à une recherche plus fine (grossière puis affinée pas à pas).
// Images « sans carte » (carte effacée) : pour vérifier qu'aucune carte n'est donnée sûre à tort.
// Usage : node outils/essai_reperage.mjs --dossier /tmp/essai-live
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../empreinte.js');
const sharp = (await import('sharp')).default;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = arg('--dossier', '/tmp/essai-live'), MAXI = +arg('--max', 999);
const rep = JSON.parse(fs.readFileSync(path.join(DIR, 'reponses.json'), 'utf8')).slice(0, MAXI);
const IDX = JSON.parse(fs.readFileSync('data/empreintes.json', 'utf8')), HH = E.decode(IDX.h), NI = IDX.k.length, pos = new Map(IDX.k.map((k, i) => [k, i]));
const sameArt = (a, b) => { if (a === b) return true; const i = pos.get(a), j = pos.get(b); if (i == null || j == null) return false; return E.dist(Uint32Array.from(HH.subarray(i * 6, i * 6 + 6)), HH, j) <= 14; };
const A = 63 / 88;
// Distance (192 bits : dessin, carte, couleurs) à la carte la plus proche de l'index
function proche(q) { let bd = 999; for (let i = 0, o = 0; i < NI; i++, o += 6) { const d = E.pop(q[0] ^ HH[o]) + E.pop(q[1] ^ HH[o + 1]) + E.pop(q[2] ^ HH[o + 2]) + E.pop(q[3] ^ HH[o + 3]) + E.pop(q[4] ^ HH[o + 4]) + E.pop(q[5] ^ HH[o + 5]); if (d < bd) bd = d; } return bd; }

// Image tournée de ang degrés autour du centre, même taille (comme le canvas du navigateur), fond gris
function tourne(px, W, H, ang) {
  if (!ang) return px;
  const o = new Uint8ClampedArray(W * H * 3).fill(128), c = Math.cos(ang * Math.PI / 180), s = Math.sin(ang * Math.PI / 180), mx = W / 2, my = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - mx, dy = y + 0.5 - my, X = c * dx - s * dy + mx - 0.5, Y = s * dx + c * dy + my - 0.5;
    if (X < 0 || Y < 0 || X > W - 1 || Y > H - 1) continue;
    const x0 = X | 0, y0 = Y | 0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = X - x0, fy = Y - y0;
    for (let k = 0; k < 3; k++) o[(y * W + x) * 3 + k] = (px[(y0 * W + x0) * 3 + k] * (1 - fx) + px[(y0 * W + x1) * 3 + k] * fx) * (1 - fy) + (px[(y1 * W + x0) * 3 + k] * (1 - fx) + px[(y1 * W + x1) * 3 + k] * fx) * fy;
  }
  return o;
}
// Coins (normalisés, image d'origine) d'un cadre trouvé dans l'image tournée
function coins(box, ang, W, H) {
  const c = Math.cos(ang * Math.PI / 180), s = Math.sin(ang * Math.PI / 180), mx = W / 2, my = H / 2;
  return [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([u, v]) => { const dx = u * W - mx, dy = v * H - my; return [(c * dx - s * dy + mx) / W, (s * dx + c * dy + my) / H]; });
}
// Écart moyen des coins, en part de la hauteur de la carte
function ecartCoins(q, t, W, H) {
  const h = Math.hypot((t[3][0] - t[0][0]) * W, (t[3][1] - t[0][1]) * H); let s = 0;
  for (let i = 0; i < 4; i++) s += Math.hypot((q[i][0] - t[i][0]) * W, (q[i][1] - t[i][1]) * H); return s / 4 / h;
}
function verdict(I, box) {
  const near = E.nearest([E.describeI(I, box)], HH, NI, 40), ref = Uint32Array.from(HH.subarray(near[0][0] * 6, near[0][0] * 6 + 6));
  const other = near.find(([i]) => E.dist(ref, HH, i) > 14);
  return { key: IDX.k[near[0][0]], d: near[0][1], gap: other ? other[1] - near[0][1] : 99 };
}

// A : la recherche actuelle (empreinte.js chercher), 440 px
function ancienne(px0, W0, H0) {
  const cands = [], rots = new Map();
  for (const ang of [-10, 0, 10]) {
    const px = tourne(px0, W0, H0, ang), I = E.integrale(px, W0, H0, 3); rots.set(ang, I);
    for (const hf of [0.28, 0.36, 0.45, 0.56, 0.7, 0.86]) {
      const ch = hf * Math.min(H0, W0 / A), cw = ch * A; if (cw > W0 * 0.98 || ch < 70) continue;
      for (let y = 0; y + ch <= H0 + 0.5; y += ch * 0.2) for (let x = 0; x + cw <= W0 + 0.5; x += cw * 0.2) {
        const box = [x / W0, y / H0, (x + cw) / W0, (y + ch) / H0]; cands.push({ d: E.plusProcheDessin(E.describeI(I, box), HH, NI)[1], ang, box });
      }
    }
  }
  cands.sort((p, q) => p.d - q.d); let best = null, ev = cands.length;
  for (const c of cands.slice(0, 12)) {
    const [x0, y0, x1, y1] = c.box, w = x1 - x0, h = y1 - y0;
    for (const s of [1, 0.95, 1.05]) for (const dy of [0, -0.04, 0.04]) for (const dx of [0, -0.04, 0.04]) {
      const bw = w * s, bh = h * s, cx = x0 + w / 2 + dx * w, cy = y0 + h / 2 + dy * h, b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
      if (b[0] < -0.01 || b[1] < -0.01 || b[2] > 1.01 || b[3] > 1.01) continue;
      const r = E.nearest([E.describeI(rots.get(c.ang), b)], HH, NI, 1)[0]; ev++;
      if (r && (!best || r[1] < best.d)) best = { d: r[1], box: b, ang: c.ang };
    }
  }
  return { ...best, I: rots.get(best.ang), ev };
}

// B : grossière (5 angles, tailles ×1,18, pas 15 %) puis chaque bon départ affiné pas à pas (place, taille, angle de 2,5°)
function fine(px0, W0, H0, o = {}) {
  const angs = o.angs || [-15, -7.5, 0, 7.5, 15], rots = new Map(), pas = o.pas || 0.15, K = o.K || 8;
  const rot = a => { a = Math.round(a * 2) / 2; if (!rots.has(a)) rots.set(a, E.integrale(tourne(px0, W0, H0, a), W0, H0, 3)); return rots.get(a); };
  const cands = []; let ev = 0;
  for (const ang of angs) {
    const I = rot(ang);
    for (let hf = o.hmin || 0.3; hf <= 0.95; hf *= o.facteur || 1.18) {
      const ch = hf * Math.min(H0, W0 / A), cw = ch * A; if (cw > W0 * 1.02) continue;
      for (let y = -0.04 * ch; y + ch <= H0 + 0.04 * ch; y += ch * pas) for (let x = -0.04 * cw; x + cw <= W0 + 0.04 * cw; x += cw * pas) {
        const box = [x / W0, y / H0, (x + cw) / W0, (y + ch) / H0]; ev++;
        cands.push({ d: o.dessin ? E.plusProcheDessin(E.describeI(I, box), HH, NI)[1] : proche(E.describeI(I, box)), ang, cx: (x + cw / 2) / W0, cy: (y + ch / 2) / H0, h: ch / H0 });
      }
    }
  }
  cands.sort((p, q) => p.d - q.d);
  // départs distincts (pas deux fois le même endroit)
  const deps = [];
  for (const c of cands) { if (deps.length >= K) break; if (deps.some(p => Math.abs(p.cx - c.cx) * W0 < 0.3 * c.h * H0 * A && Math.abs(p.cy - c.cy) < 0.3 * c.h && Math.abs(Math.log(p.h / c.h)) < 0.25)) continue; deps.push(c); }
  const boxOf = s => { const hh = s.h, ww = s.h * H0 * A / W0; return [s.cx - ww / 2, s.cy - hh / 2, s.cx + ww / 2, s.cy + hh / 2]; };
  const score = s => { ev++; const q = E.describeI(rot(s.ang), boxOf(s)); return o.dessin ? E.plusProcheDessin(q, HH, NI)[1] : proche(q); };
  let best = null;
  for (const d0 of deps) {
    let s = { ...d0 }, sd = score(s);
    for (const st of o.etapes || [0.06, 0.03, 0.015]) {
      let mieux = true, tours = 0;
      while (mieux && tours++ < 8) {
        mieux = false;
        for (const [k, v] of [['cx', st * s.h * H0 / W0 * A], ['cx', -st * s.h * H0 / W0 * A], ['cy', st * s.h], ['cy', -st * s.h], ['h', st * s.h], ['h', -st * s.h], ['ang', st >= 0.03 ? 2.5 : 1], ['ang', st >= 0.03 ? -2.5 : -1]]) {
          const t = { ...s, [k]: s[k] + v }; if (Math.abs(t.ang) > 20) continue; const td = score(t);
          if (td < sd) { s = t; sd = td; mieux = true; }
        }
      }
    }
    if (!best || sd < best.d) best = { s, d: sd };
  }
  const box = boxOf(best.s), ang = Math.round(best.s.ang * 2) / 2;
  return { box, ang, I: rot(ang), ev };
}

// C : d'abord les BORDS (la carte est un rectangle net, la main n'en cache en général qu'un côté), sans l'index ;
// l'index ne juge que les ~30 meilleurs cadres (moins de hasards), affinés pas à pas.
function gradients(px, W, H) {
  const g = new Float32Array(W * H); for (let i = 0; i < W * H; i++) g[i] = 0.299 * px[i * 3] + 0.587 * px[i * 3 + 1] + 0.114 * px[i * 3 + 2];
  const X = new Float64Array((W + 1) * (H + 1)), Y = new Float64Array((W + 1) * (H + 1)), L = W + 1;
  for (let y = 0; y < H; y++) { let sx = 0, sy = 0; for (let x = 0; x < W; x++) {
    const gx = x > 0 && x < W - 1 ? Math.abs(g[y * W + x + 1] - g[y * W + x - 1]) : 0, gy = y > 0 && y < H - 1 ? Math.abs(g[(y + 1) * W + x] - g[(y - 1) * W + x]) : 0;
    sx += gx; sy += gy; X[(y + 1) * L + x + 1] = X[y * L + x + 1] + sx; Y[(y + 1) * L + x + 1] = Y[y * L + x + 1] + sy; } }
  return { X, Y, W, H };
}
function moy(S, G, x0, y0, x1, y1) {
  const { W, H } = G, L = W + 1; x0 = Math.max(0, Math.min(W, Math.round(x0))); x1 = Math.max(0, Math.min(W, Math.round(x1))); y0 = Math.max(0, Math.min(H, Math.round(y0))); y1 = Math.max(0, Math.min(H, Math.round(y1)));
  const a = (x1 - x0) * (y1 - y0); if (a <= 0) return 0; return (S[y1 * L + x1] - S[y0 * L + x1] - S[y1 * L + x0] + S[y0 * L + x0]) / a;
}
// Note des bords d'un cadre (pixels) : chaque côté = contraste sur la ligne moins autour ; les 3 meilleurs côtés comptent
function noteBords(G, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0, t = Math.max(1, 0.012 * h), o = 0.06 * h, mx = 0.12 * w, my = 0.1 * h;
  const cote = (S, a0, b0, a1, b1, d, horiz) => {
    const L = horiz ? moy(S, G, a0, b0 - t, a1, b0 + t) : moy(S, G, a0 - t, b0, a0 + t, b1);
    const i = horiz ? moy(S, G, a0, b0 + d - t, a1, b0 + d + t) : moy(S, G, a0 + d - t, b0, a0 + d + t, b1);
    const e = horiz ? moy(S, G, a0, b0 - d - t, a1, b0 - d + t) : moy(S, G, a0 - d - t, b0, a0 - d + t, b1);
    return L - (i + e) / 2;
  };
  const s = [cote(G.Y, x0 + mx, y0, x1 - mx, 0, o, true), cote(G.Y, x0 + mx, y1, x1 - mx, 0, o, true), cote(G.X, x0, y0 + my, 0, y1 - my, o, false), cote(G.X, x1, y0 + my, 0, y1 - my, o, false)].sort((a, b) => b - a);
  return s[0] + s[1] + s[2];
}
function bords(px0, W0, H0, o = {}) {
  const angs = o.angs || [-15, -10, -5, 0, 5, 10, 15], R = new Map(), K = o.K || 30;
  const rot = a => { a = Math.round(a * 2) / 2; if (!R.has(a)) { const p = tourne(px0, W0, H0, a); R.set(a, { p, G: gradients(p, W0, H0), I: null }); } return R.get(a); };
  const integ = a => { const r = rot(a); if (!r.I) r.I = E.integrale(r.p, W0, H0, 3); return r.I; };
  const cands = [];
  for (const ang of angs) {
    const G = rot(ang).G;
    for (let ch = 0.18 * H0; ch <= Math.min(H0, W0 / A) * 1.02; ch *= 1.08) {
      const cw = ch * A, st = Math.max(2, ch * 0.04);
      for (let y = -0.05 * ch; y + ch <= H0 + 0.05 * ch; y += st) for (let x = -0.05 * cw; x + cw <= W0 + 0.05 * cw; x += st * 0.75)
        cands.push({ n: noteBords(G, x, y, x + cw, y + ch), ang, cx: (x + cw / 2) / W0, cy: (y + ch / 2) / H0, h: ch / H0 });
    }
  }
  cands.sort((p, q) => q.n - p.n);
  const deps = [];
  for (const c of cands) { if (deps.length >= K) break; if (deps.some(p => Math.abs(p.cx - c.cx) * W0 < 0.25 * c.h * H0 * A && Math.abs(p.cy - c.cy) < 0.25 * c.h && Math.abs(Math.log(p.h / c.h)) < 0.2)) continue; deps.push(c); }
  const boxOf = s => { const ww = s.h * H0 * A / W0; return [s.cx - ww / 2, s.cy - s.h / 2, s.cx + ww / 2, s.cy + s.h / 2]; };
  let ev = 0; const score = s => { ev++; return proche(E.describeI(integ(s.ang), boxOf(s))); };
  let best = null;
  for (const d0 of deps) {
    let s = { ...d0 }, sd = score(s);
    for (const st of [0.03, 0.015]) {
      let mieux = true, tours = 0;
      while (mieux && tours++ < 4) {
        mieux = false;
        for (const [k, v] of [['cx', st * s.h * H0 / W0 * A], ['cx', -st * s.h * H0 / W0 * A], ['cy', st * s.h], ['cy', -st * s.h], ['h', st * s.h], ['h', -st * s.h], ['ang', st >= 0.03 ? 2 : 1], ['ang', st >= 0.03 ? -2 : -1]]) {
          const t = { ...s, [k]: s[k] + v }; if (Math.abs(t.ang) > 20) continue; const td = score(t); if (td < sd) { s = t; sd = td; mieux = true; }
        }
      }
    }
    if (!best || sd < best.d) best = { s, d: sd };
  }
  const box = boxOf(best.s), ang = Math.round(best.s.ang * 2) / 2;
  // où était le vrai cadre dans le classement des bords (diagnostic)
  return { box, ang, I: integ(ang), ev, nc: cands.length };
}
async function charge(f, maxc) {
  const im = sharp(path.join(DIR, f)).removeAlpha(), m = await im.metadata(), k = Math.min(1, maxc / Math.max(m.width, m.height));
  const { data, info } = await im.resize(Math.round(m.width * k), Math.round(m.height * k)).raw().toBuffer({ resolveWithObject: true });
  return { px: data, W: info.width, H: info.height };
}
// Même image avec la carte effacée (couleur moyenne du fond + bruit) : rien ne doit être donné sûr
function efface(px, W, H, q) {
  const o = Uint8ClampedArray.from(px), P = q.map(([x, y]) => [x * W, y * H]);
  const dedans = (x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % 4]; s += Math.sign((c - a) * (y - b) - (d - b) * (x - a)); } return Math.abs(s) === 4; };
  let m = [0, 0, 0], n = 0; for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) if (!dedans(x, y)) { for (let k = 0; k < 3; k++) m[k] += px[(y * W + x) * 3 + k]; n++; }
  m = m.map(v => v / n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dedans(x, y)) for (let k = 0; k < 3; k++) o[(y * W + x) * 3 + k] = m[k] + (Math.random() - 0.5) * 30;
  return o;
}

// Contrôle : le cadre tiré des vrais coins (angle du bord haut, carte droite dans l'image tournée)
let VRAI = null;
function vrais(px0, W0, H0) {
  const q = VRAI.map(([x, y]) => [x * W0, y * H0]), ang = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180 / Math.PI;
  const c = Math.cos(-ang * Math.PI / 180), s = Math.sin(-ang * Math.PI / 180), mx = W0 / 2, my = H0 / 2;
  const r = q.map(([x, y]) => { const dx = x - mx, dy = y - my; return [c * dx - s * dy + mx, s * dx + c * dy + my]; });
  const box = [Math.min(...r.map(p => p[0])) / W0, Math.min(...r.map(p => p[1])) / H0, Math.max(...r.map(p => p[0])) / W0, Math.max(...r.map(p => p[1])) / H0];
  return { box, ang, I: E.integrale(tourne(px0, W0, H0, ang), W0, H0, 3), ev: 1 };
}
const METH = {
  vrais: { maxc: 440, f: vrais },
  bords30: { maxc: 440, f: (p, W, H) => bords(p, W, H) },
  bords12: { maxc: 440, f: (p, W, H) => bords(p, W, H, { K: 12 }) },
  ancienne440: { maxc: 440, f: ancienne },
  fine440: { maxc: 440, f: (p, W, H) => fine(p, W, H) },
  fine440leger: { maxc: 440, f: (p, W, H) => fine(p, W, H, { angs: [-12, 0, 12], pas: 0.2, facteur: 1.22, K: 6 }) },
  fine440dessin: { maxc: 440, f: (p, W, H) => fine(p, W, H, { dessin: true }) },
};
const choix = (arg('--methodes', Object.keys(METH).join(','))).split(',');
const REGLES = [[36, 14], [40, 14], [44, 10], [44, 8], [48, 10], [50, 12], [56, 14], [40, 8]];
for (const nom of choix) {
  const M = METH[nom], rows = [], negs = []; let t0 = Date.now(), evs = 0;
  for (const r of rep) for (let t = 0; t < r.files.length; t++) {
    const { px, W, H } = await charge(r.files[t], M.maxc);
    VRAI = r.quads[t]; const a = Date.now(), res = M.f(px, W, H), ms = Date.now() - a; evs += res.ev;
    const v = verdict(res.I, res.box), q = coins(res.box, res.ang, W, H), e = ecartCoins(q, r.quads[t], W, H);
    rows.push({ ok: sameArt(v.key, r.key), ...v, e, ms, main: !!r.main, tenue: r.tenue });
    if (t === 0) { const pn = efface(px, W, H, r.quads[t]), rn = M.f(pn, W, H); negs.push(verdict(rn.I, rn.box)); }
  }
  const N = rows.length, pc = x => Math.round(100 * x / N) + ' %', q = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? [0.1, 0.5, 0.9].map(p => s[Math.floor(p * (s.length - 1))]).join(' / ') : '-'; };
  console.log(`\n=== ${nom} : ${N} images, ${Math.round((Date.now() - t0) / 1000)} s, ${Math.round(evs / N)} cadres/image, temps ${q(rows.map(r => r.ms))} ms`);
  console.log(` carte bien placée (coins à moins de 10 %) : ${pc(rows.filter(r => r.e < 0.1).length)} · à moins de 20 % : ${pc(rows.filter(r => r.e < 0.2).length)}`);
  console.log(` bonne carte en 1re : ${pc(rows.filter(r => r.ok).length)} (avec main ${rows.filter(r => r.ok && r.main).length}/${rows.filter(r => r.main).length}, sans ${rows.filter(r => r.ok && !r.main).length}/${rows.filter(r => !r.main).length})`);
  console.log(` distance justes ${q(rows.filter(r => r.ok).map(r => r.d))} · fausses ${q(rows.filter(r => !r.ok).map(r => r.d))} · sans carte ${q(negs.map(r => r.d))}`);
  console.log(` écart justes ${q(rows.filter(r => r.ok).map(r => r.gap))} · fausses ${q(rows.filter(r => !r.ok).map(r => r.gap))} · sans carte ${q(negs.map(r => r.gap))}`);
  for (const [mx, gp] of REGLES) console.log(`  sûre si d ≤ ${mx} et écart ≥ ${gp} : ${rows.filter(r => r.ok && r.d <= mx && r.gap >= gp).length} justes, ${rows.filter(r => !r.ok && r.d <= mx && r.gap >= gp).length} fausses, ${negs.filter(r => r.d <= mx && r.gap >= gp).length}/${negs.length} sans carte`);
}
