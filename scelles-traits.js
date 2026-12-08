/* CallIt! · Scan des produits scellés (08/12/2026, fil « Scanner les produits scellés ») : points remarquables de la face avant.
   Gratuit et sans IA : on repère des coins du dessin (FAST) sur 3 tailles, chacun reçoit une petite empreinte de 256 bits (ORB, jsfeat, MIT),
   puis on compte combien d'empreintes de la photo retrouvent leur pareille sur chaque boîte du catalogue (data/scelles-traits.bin).
   Essai du 08/12 (photos simulées depuis les photos produit TCGplayer, catalogue = faces redressées de la salle 3D) :
   OpenCV ORB sur tout le catalogue 89 % en 1re place, 100 % dans les 5 ; l'empreinte globale (couleurs + formes) seule 47 %.
   Même code dans le navigateur et dans Node (outils/scelles_traits.mjs fabrique le catalogue). */
(function (root) {
  'use strict';
  const J = typeof jsfeat !== 'undefined' ? jsfeat : (typeof require === 'function' ? require('./vendor/jsfeat/jsfeat.min.js') : null);
  const NIVEAUX = [1, 0.75, 0.56];

  // Orientation du coin par le centre de gravité de la lumière autour de lui (comme ORB)
  const R = 15, UMAX = (() => { const u = new Int32Array(R + 1); for (let v = 0; v <= R; v++) u[v] = Math.round(Math.sqrt(R * R - v * v)); return u; })();
  function angle(px, W, x, y) {
    let m01 = 0, m10 = 0; const c = y * W + x;
    for (let u = -R; u <= R; u++) m10 += u * px[c + u];
    for (let v = 1; v <= R; v++) {
      let s = 0; const d = UMAX[v];
      for (let u = -d; u <= d; u++) { const a = px[c + u + v * W], b = px[c + u - v * W]; s += a - b; m10 += u * (a + b); }
      m01 += v * s;
    }
    return Math.atan2(m01, m10);
  }

  // gray : niveaux de gris (Uint8Array W×H). max : nombre de points gardés. Renvoie { n, d: Uint8Array(n×32), x, y } (x, y entre 0 et 1)
  function traits(gray, W, H, max) {
    const parNiveau = Math.ceil(max / NIVEAUX.length) * 3; // on en cherche plus, puis on étale sur l'image
    const tous = [];
    for (let li = 0; li < NIVEAUX.length; li++) {
      const s = NIVEAUX[li], w = Math.round(W * s), h = Math.round(H * s);
      if (w < 64 || h < 64) continue;
      const img = new J.matrix_t(w, h, J.U8_t | J.C1_t), flou = new J.matrix_t(w, h, J.U8_t | J.C1_t);
      if (s === 1) img.data.set(gray); else { const src = new J.matrix_t(W, H, J.U8_t | J.C1_t); src.data.set(gray); J.imgproc.resample(src, img, w, h); }
      J.imgproc.gaussian_blur(img, flou, 5, 2);
      const coins = []; for (let i = 0; i < w * h / 4; i++) coins.push(new J.keypoint_t(0, 0, 0, 0, -1));
      J.fast_corners.set_threshold(18);
      const n = J.fast_corners.detect(img, coins, 18);
      // Étaler : au plus quelques points par case d'une grille 8×8, les plus marqués d'abord
      const k = coins.slice(0, n).sort((a, b) => b.score - a.score), cases = new Map(), garde = [];
      const parCase = Math.max(2, Math.ceil(parNiveau / 64));
      for (const c of k) {
        if (garde.length >= parNiveau) break;
        const cle = Math.floor(c.x / w * 8) * 8 + Math.floor(c.y / h * 8), nb = cases.get(cle) || 0;
        if (nb >= parCase) continue; cases.set(cle, nb + 1);
        c.angle = angle(flou.data, w, c.x, c.y); c.level = li; garde.push(c);
      }
      if (!garde.length) continue;
      const des = new J.matrix_t(32, garde.length, J.U8_t | J.C1_t);
      J.orb.describe(flou, garde, garde.length, des);
      garde.forEach((c, i) => tous.push({ score: c.score, x: c.x / w, y: c.y / h, d: des.data.subarray(i * 32, i * 32 + 32) }));
    }
    tous.sort((a, b) => b.score - a.score);
    const out = tous.slice(0, max), d = new Uint8Array(out.length * 32), x = new Float32Array(out.length), y = new Float32Array(out.length);
    out.forEach((t, i) => { d.set(t.d, i * 32); x[i] = t.x; y[i] = t.y; });
    return { n: out.length, d, x, y };
  }

  // Nombre de bits différents entre deux empreintes (8 mots de 32 bits)
  function pop(v) { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }

  // Catalogue : cat = { n: nombre de boîtes, debut: Uint32Array(n+1) (rang du 1er point de chaque boîte), w: Uint32Array(points×8) }
  // q : traits() de la photo. Renvoie [{ i, v }] trié : v = points de la photo qui retrouvent leur pareil sur la boîte i.
  function comparer(cat, q, garder) {
    const N = cat.debut[cat.n], W = cat.w, qw = new Uint32Array(q.d.buffer, q.d.byteOffset, q.n * 8);
    const boite = new Int32Array(N); for (let b = 0; b < cat.n; b++) for (let p = cat.debut[b]; p < cat.debut[b + 1]; p++) boite[p] = b;
    const votes = new Float32Array(cat.n);
    for (let a = 0; a < q.n; a++) {
      const o = a * 8, q0 = qw[o], q1 = qw[o + 1], q2 = qw[o + 2], q3 = qw[o + 3], q4 = qw[o + 4], q5 = qw[o + 5], q6 = qw[o + 6], q7 = qw[o + 7];
      let d1 = 999, d2 = 999, b1 = -1;
      for (let p = 0, k = 0; p < N; p++, k += 8) {
        const d = pop(q0 ^ W[k]) + pop(q1 ^ W[k + 1]) + pop(q2 ^ W[k + 2]) + pop(q3 ^ W[k + 3]) + pop(q4 ^ W[k + 4]) + pop(q5 ^ W[k + 5]) + pop(q6 ^ W[k + 6]) + pop(q7 ^ W[k + 7]);
        if (d < d1) { if (boite[p] !== b1) d2 = d1; d1 = d; b1 = boite[p]; } else if (d < d2 && boite[p] !== b1) d2 = d;
      }
      // Test du rapport : le meilleur doit être nettement meilleur que le meilleur d'une AUTRE boîte
      if (b1 >= 0 && d1 < 64 && d1 < 0.8 * d2) votes[b1] += 1;
    }
    const res = []; for (let b = 0; b < cat.n; b++) if (votes[b] > 0) res.push({ i: b, v: votes[b] });
    return res.sort((a, b) => b.v - a.v).slice(0, garder || 8);
  }

  const API = { traits, comparer, NIVEAUX };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CallItScellesTraits = API;
})(typeof self !== 'undefined' ? self : this);
