/* CallIt! · Scan des produits scellés (08/12/2026, fil « Scanner les produits scellés ») : points remarquables de la face avant.
   Gratuit et sans IA : on repère des coins du dessin (FAST) sur 3 tailles, chacun reçoit une petite empreinte de 256 bits (ORB, jsfeat, MIT),
   puis on compte combien d'empreintes de la photo retrouvent leur pareille sur chaque boîte du catalogue (data/scelles-traits.bin).
   Essai du 08/12 (photos simulées depuis les photos produit TCGplayer, catalogue = faces redressées de la salle 3D) :
   OpenCV ORB sur tout le catalogue 89 % en 1re place, 100 % dans les 5 ; l'empreinte globale (couleurs + formes) seule 47 %.
   Même code dans le navigateur et dans Node (outils/scelles_traits.mjs fabrique le catalogue). */
(function (root) {
  'use strict';
  const J = typeof jsfeat !== 'undefined' ? jsfeat : (typeof require === 'function' ? require('./vendor/jsfeat/jsfeat.min.js') : null);
  const NIVEAUX = [1, 0.8, 0.64, 0.51];
  const DROIT = true; // empreintes droites (boîtes photographiées debout) : bien plus fiables que tournantes sur une vraie photo (08/12)

  // Force du coin (Harris, comme OpenCV ORB) : plus stable d'une photo à l'autre que le score FAST, qui préfère les petits points (étoiles, reflets)
  function harris(px, W, x, y) {
    let a = 0, b = 0, c = 0;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
      const i = (y + v) * W + x + u;
      const gx = px[i + 1] - px[i - 1], gy = px[i + W] - px[i - W];
      a += gx * gx; b += gy * gy; c += gx * gy;
    }
    return a * b - c * c - 0.04 * (a + b) * (a + b);
  }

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
      for (let i = 0; i < n; i++) coins[i].score = harris(flou.data, w, coins[i].x, coins[i].y) / 1e6;
      const k = coins.slice(0, n).sort((a, b) => b.score - a.score), cases = new Map(), garde = [];
      const parCase = Math.max(2, Math.ceil(parNiveau / 64));
      for (const c of k) {
        if (garde.length >= parNiveau) break;
        const cle = Math.floor(c.x / w * 8) * 8 + Math.floor(c.y / h * 8), nb = cases.get(cle) || 0;
        if (nb >= parCase) continue; cases.set(cle, nb + 1);
        c.angle = DROIT ? 0 : angle(flou.data, w, c.x, c.y); c.level = li; garde.push(c);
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
    const boite = cat.boite || (cat.boite = new Int32Array(N)); if (!cat.boiteOk) for (let b = 0; b < cat.n; b++) for (let p = cat.debut[b]; p < cat.debut[b + 1]; p++) boite[p] = b; cat.boiteOk = true;
    const votes = new Float32Array(cat.n), meil = new Uint16Array(cat.n);
    for (let a = 0; a < q.n; a++) {
      const o = a * 8, q0 = qw[o], q1 = qw[o + 1], q2 = qw[o + 2], q3 = qw[o + 3], q4 = qw[o + 4], q5 = qw[o + 5], q6 = qw[o + 6], q7 = qw[o + 7];
      meil.fill(999); let d1 = 999;
      for (let p = 0, k = 0; p < N; p++, k += 8) {
        const d = pop(q0 ^ W[k]) + pop(q1 ^ W[k + 1]) + pop(q2 ^ W[k + 2]) + pop(q3 ^ W[k + 3]) + pop(q4 ^ W[k + 4]) + pop(q5 ^ W[k + 5]) + pop(q6 ^ W[k + 6]) + pop(q7 ^ W[k + 7]);
        const b = boite[p]; if (d < meil[b]) { meil[b] = d; if (d < d1) d1 = d; }
      }
      if (d1 >= 64) continue;
      // Les boîtes au même dessin (ETB, ETB Pokémon Center, bundle du même set) se partagent le point : elles votent toutes.
      // Le test du rapport se fait contre la meilleure boîte d'un AUTRE dessin (sinon les sœurs s'annulent : ETB Règne Delta, 08/12).
      let d2 = 999, nb = 0;
      for (let b = 0; b < cat.n; b++) { const d = meil[b]; if (d <= d1 + 3) nb++; else if (d < d2) d2 = d; }
      if (nb <= 4 && d1 < 0.8 * d2) for (let b = 0; b < cat.n; b++) if (meil[b] <= d1 + 3) votes[b] += 1;
    }
    const res = []; for (let b = 0; b < cat.n; b++) if (votes[b] > 0) res.push({ i: b, v: votes[b] });
    return res.sort((a, b) => b.v - a.v).slice(0, garder || 8);
  }

  /* ---------- Vérification fine (2e étape) : une boîte candidate contre la photo ----------
     Chaque point de la photo cherche son pareil sur la face (test du rapport dans cette seule boîte), puis on garde les paires
     qui suivent une même mise en place (déplacement + taille + légère inclinaison, tirages au hasard). Les textes (langue,
     avertissements) ne retrouvent pas leur pareil et ne comptent donc pas : seul le dessin compte.
     Photo de Jérémie du 08/12 (ETB italien Dominio Delta) : la bonne boîte 111 paires, la suivante d'un autre dessin 21. */
  function apparier(f, q, Wf, Hf, Wq, Hq) {
    const fw = new Uint32Array(f.d.buffer, f.d.byteOffset, f.n * 8), qw = new Uint32Array(q.d.buffer, q.d.byteOffset, q.n * 8), M = [];
    for (let i = 0; i < q.n; i++) {
      const o = i * 8; let d1 = 999, d2 = 999, bi = -1;
      for (let k = 0, j = 0; k < f.n; k++, j += 8) {
        const d = pop(qw[o] ^ fw[j]) + pop(qw[o + 1] ^ fw[j + 1]) + pop(qw[o + 2] ^ fw[j + 2]) + pop(qw[o + 3] ^ fw[j + 3]) + pop(qw[o + 4] ^ fw[j + 4]) + pop(qw[o + 5] ^ fw[j + 5]) + pop(qw[o + 6] ^ fw[j + 6]) + pop(qw[o + 7] ^ fw[j + 7]);
        if (d < d1) { d2 = d1; d1 = d; bi = k; } else if (d < d2) d2 = d;
      }
      if (d1 < 64 && d1 < 0.85 * d2) M.push([q.x[i] * Wq, q.y[i] * Hq, f.x[bi] * Wf, f.y[bi] * Hf]);
    }
    return M;
  }
  // Mise en place photo → face (affine) qui explique le plus de paires. Renvoie { n, A: [a, b, c, d, e, f] } : x' = a x + b y + c, y' = d x + e y + f
  function ajuster(M, tol, essais) {
    let best = { n: 0, A: null }, graine = 12345;
    const rnd = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    if (M.length < 3) return best;
    for (let t = 0; t < (essais || 400); t++) {
      const i = Math.floor(rnd() * M.length), j = Math.floor(rnd() * M.length), k = Math.floor(rnd() * M.length);
      if (i === j || j === k || i === k) continue;
      const p = M[i], q = M[j], r = M[k], det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      if (Math.abs(det) < 1e-3) continue;
      const sol = o => { const u0 = q[o] - p[o], u1 = r[o] - p[o], a = (u0 * (r[1] - p[1]) - u1 * (q[1] - p[1])) / det, b = ((q[0] - p[0]) * u1 - (r[0] - p[0]) * u0) / det; return [a, b, p[o] - a * p[0] - b * p[1]]; };
      const X = sol(2), Y = sol(3), sx = Math.hypot(X[0], Y[0]), sy = Math.hypot(X[1], Y[1]);
      if (sx < 0.1 || sx > 10 || sy < 0.1 || sy > 10 || sx / sy > 1.6 || sy / sx > 1.6 || X[0] * Y[1] - X[1] * Y[0] <= 0) continue;
      let n = 0; const t2 = tol * tol;
      for (const m of M) { const ex = X[0] * m[0] + X[1] * m[1] + X[2] - m[2], ey = Y[0] * m[0] + Y[1] * m[1] + Y[2] - m[3]; if (ex * ex + ey * ey < t2) n++; }
      if (n > best.n) best = { n, A: [...X, ...Y] };
    }
    return best;
  }

  const API = { traits, comparer, apparier, ajuster, NIVEAUX };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CallItScellesTraits = API;
})(typeof self !== 'undefined' ? self : this);
