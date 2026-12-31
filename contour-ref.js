/* CallIt! · Contours de la carte retrouvés grâce à son image de référence (15/12/2026, idée de Jérémie :
   « si elle reconnaît la carte, elle peut en dessiner les contours en reprenant l'image de la carte »).
   Quand le repérage par les bords échoue (pochette, fond chargé, carte holo), on cherche le DESSIN de la carte reconnue
   dans la photo : points remarquables (coins du dessin) dans les deux images, chacun décrit par 256 comparaisons de
   luminosité autour de lui (tourné selon son orientation, comme ORB), associés deux à deux, puis la transformation
   (homographie) qui envoie le plus de points de la référence sur la photo (RANSAC). Les 4 coins de l'image de référence,
   transportés par elle, sont les 4 coins de la carte sur la photo. Tout se fait sur l'appareil, sans IA.
   Le texte peut être dans une autre langue que la référence : seuls les points qui se correspondent vraiment comptent. */
(function () {
  'use strict';
  const PAIRES = (() => { // 256 paires de points dans un disque de rayon 13, toujours les mêmes (graine fixe)
    let s = 12345; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 4.2; };
    const out = new Float32Array(256 * 4);
    for (let i = 0; i < 256; i++) { let a, b, c, d; do { a = g(); b = g(); c = g(); d = g(); } while (Math.hypot(a, b) > 13 || Math.hypot(c, d) > 13 || (Math.abs(a - c) + Math.abs(b - d)) < 2);
      out[i * 4] = a; out[i * 4 + 1] = b; out[i * 4 + 2] = c; out[i * 4 + 3] = d; }
    return out;
  })();
  const R = 18; // marge : un point trop près du bord n'a pas tout son voisinage
  /* Les longs calculs (trouver, caler) avancent par morceaux : d'un trait, ou en laissant l'écran répondre entre deux (trouverDoux,
     calerDoux, 31/12/2026). Le résultat est le même. */
  const dUnTrait = g => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
  const enDouceur = async g => { for (;;) { const r = g.next(); if (r.done) return r.value; await new Promise(ok => setTimeout(ok, 0)); } };

  // Image en niveaux de gris (Float32), plus grand côté = maxSide
  function gris(img, maxSide) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, k = maxSide / Math.max(W0, H0);
    const w = Math.max(8, Math.round(W0 * k)), h = Math.max(8, Math.round(H0 * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return { w, h, L, k };
  }
  function flou(G, r) { // flou par boîtes (deux passes) : les paillettes d'un holo ne font plus de faux coins
    const { w, h, L } = G, A = new Float32Array(w * h), B = new Float32Array(w * h), n = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += L[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { A[y * w + x] = s / n; s += L[y * w + Math.min(w - 1, x + r + 1)] - L[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += A[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { B[y * w + x] = s / n; s += A[Math.min(h - 1, y + r + 1) * w + x] - A[Math.max(0, y - r) * w + x]; } }
    return { w, h, L: B };
  }
  // Points remarquables (Shi-Tomasi), répartis sur une grille pour ne pas tous tomber dans la zone la plus chargée
  function points(G, max) {
    const { w, h, L } = G, N = w * h, xx = new Float32Array(N), yy = new Float32Array(N), xy = new Float32Array(N);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, gx = L[i + 1] - L[i - 1], gy = L[i + w] - L[i - w]; xx[i] = gx * gx; yy[i] = gy * gy; xy[i] = gx * gy; }
    const sx = flou({ w, h, L: xx }, 2).L, sy = flou({ w, h, L: yy }, 2).L, sxy = flou({ w, h, L: xy }, 2).L, rep = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = sx[i], b = sy[i], c = sxy[i]; rep[i] = (a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + c * c); }
    const cand = [];
    for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { const i = y * w + x, v = rep[i]; if (v < 30) continue; let mx = true;
      for (let dy = -3; dy <= 3 && mx; dy++) for (let dx = -3; dx <= 3; dx++) if ((dx || dy) && rep[i + dy * w + dx] > v) { mx = false; break; }
      if (mx) cand.push([x, y, v]); }
    const C = 8, par = Math.ceil(max / (C * C)) * 2, cases = new Map();
    cand.sort((a, b) => b[2] - a[2]);
    const out = [];
    for (const p of cand) { const k = Math.floor(p[0] * C / w) + ',' + Math.floor(p[1] * C / h), n = cases.get(k) || 0; if (n >= par) continue; cases.set(k, n + 1); out.push(p); if (out.length >= max) break; }
    return out;
  }
  // Descripteur : orientation par le centre de gravité de la luminosité, puis 256 comparaisons tournées avec elle
  function decrire(G, S, pts) {
    const { w, L } = S, D = [];
    for (const [x, y] of pts) {
      let m01 = 0, m10 = 0; for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { if (dx * dx + dy * dy > 81) continue; const v = G.L[(y + dy) * w + x + dx]; m10 += dx * v; m01 += dy * v; }
      const a = Math.atan2(m01, m10), c = Math.cos(a), s = Math.sin(a), b = new Uint32Array(8);
      for (let i = 0; i < 256; i++) {
        const p = i * 4, x1 = Math.round(x + c * PAIRES[p] - s * PAIRES[p + 1]), y1 = Math.round(y + s * PAIRES[p] + c * PAIRES[p + 1]);
        const x2 = Math.round(x + c * PAIRES[p + 2] - s * PAIRES[p + 3]), y2 = Math.round(y + s * PAIRES[p + 2] + c * PAIRES[p + 3]);
        if (L[y1 * w + x1] < L[y2 * w + x2]) b[i >> 5] |= 1 << (i & 31);
      }
      D.push({ x, y, b });
    }
    return D;
  }
  const pop = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const ham = (a, b) => { let t = 0; for (let i = 0; i < 8; i++) t += pop(a[i] ^ b[i]); return t; };
  // Associations référence → photo : la plus proche nettement meilleure que la deuxième, et réciproque
  function associer(A, B) {
    const best = new Int32Array(B.length).fill(-1), bestD = new Int32Array(B.length).fill(999), out = [];
    const pre = A.map(a => { let d1 = 999, d2 = 999, j1 = -1; for (let j = 0; j < B.length; j++) { const d = ham(a.b, B[j].b); if (d < d1) { d2 = d1; d1 = d; j1 = j; } else if (d < d2) d2 = d; }
      return { j1, d1, d2 }; });
    pre.forEach((m, i) => { if (m.j1 >= 0 && m.d1 < bestD[m.j1]) { bestD[m.j1] = m.d1; best[m.j1] = i; } });
    pre.forEach((m, i) => { if (m.j1 >= 0 && m.d1 <= 100 && m.d1 < m.d2 * 0.95 && best[m.j1] === i) out.push([A[i], B[m.j1], m.d1]); });
    return out;
  }
  // Homographie par moindres carrés (h33 = 1) : n ≥ 4 paires [x, y] → [u, v]
  function homographie(P, Q) {
    const M = Array.from({ length: 8 }, () => new Float64Array(9));
    const add = (r, t) => { for (let i = 0; i < 8; i++) { if (!r[i]) continue; for (let j = 0; j < 8; j++) M[i][j] += r[i] * r[j]; M[i][8] += r[i] * t; } };
    for (let k = 0; k < P.length; k++) { const [x, y] = P[k], [u, v] = Q[k]; add([x, y, 1, 0, 0, 0, -x * u, -y * u], u); add([0, 0, 0, x, y, 1, -x * v, -y * v], v); }
    for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-10) return null; [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let j = c; j < 9; j++) M[r][j] -= f * M[c][j]; } }
    const h = []; for (let i = 0; i < 8; i++) h.push(M[i][8] / M[i][i]); h.push(1); return h;
  }
  const appl = (h, x, y) => { const z = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
  // Les 4 coins transportés forment-ils un quadrilatère convexe aux angles raisonnables, de taille raisonnable ?
  function plausible(Q, W, H) {
    let sg = 0; for (let i = 0; i < 4; i++) { const a = Q[(i + 3) % 4], b = Q[i], c = Q[(i + 1) % 4], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (lu < 20 || lv < 20) return false; const cr = u[0] * v[1] - u[1] * v[0], s = Math.sign(cr); if (!s || (sg && s !== sg)) return false; sg = s;
      const ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) * 180 / Math.PI; if (ang < 55 || ang > 125) return false; }
    const aire = Math.abs(Q.reduce((t, p, i) => t + p[0] * Q[(i + 1) % 4][1] - Q[(i + 1) % 4][0] * p[1], 0)) / 2;
    return aire > W * H * 0.05 && Q.every(([x, y]) => x > -W * 0.25 && y > -H * 0.25 && x < W * 1.25 && y < H * 1.25);
  }
  function ransac(M, seuil, W, H, wR, hR, mini) {
    if (M.length < 8) return null;
    let s = 987654321; const rnd = n => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % n; }; // xorshift (un tirage qui ne se bloque jamais)
    let best = null;
    for (let it = 0; it < 4000; it++) {
      const ix = new Set(); for (let g = 0; ix.size < 4 && g < 50; g++) ix.add(rnd(M.length)); if (ix.size < 4) continue; const E = [...ix].map(i => M[i]);
      const h = homographie(E.map(m => [m[0].x, m[0].y]), E.map(m => [m[1].x, m[1].y])); if (!h) continue;
      const Q = [[0, 0], [wR, 0], [wR, hR], [0, hR]].map(([x, y]) => appl(h, x, y)); if (!plausible(Q, W, H)) continue;
      let n = 0; for (const m of M) { const [u, v] = appl(h, m[0].x, m[0].y); if (Math.hypot(u - m[1].x, v - m[1].y) < seuil) n++; }
      if (!best || n > best.n) best = { h, n };
    }
    if (!best || best.n < (mini || 10)) return null;
    // Affinage sur tous les points d'accord, deux fois
    let h = best.h, inl = [];
    for (let k = 0; k < 2; k++) { inl = M.filter(m => { const [u, v] = appl(h, m[0].x, m[0].y); return Math.hypot(u - m[1].x, v - m[1].y) < seuil; }); const h2 = inl.length >= 6 && homographie(inl.map(m => [m[0].x, m[0].y]), inl.map(m => [m[1].x, m[1].y])); if (h2) h = h2; }
    return { h, n: inl.length, m: M.length };
  }
  // Vrai format (hauteur / largeur) du rectangle vu en perspective par ses 4 coins (méthode de Zhang et He, comme redresse.js)
  function rapportVrai(P, W, H) {
    const m = P.map(([x, y]) => [x - W / 2, y - H / 2, 1]), X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const [m1, m2, m4, m3] = m, c14 = X3(m1, m4), k2 = D(c14, m3) / (D(X3(m2, m4), m3) || 1e-9), k3 = D(c14, m2) / (D(X3(m3, m4), m2) || 1e-9);
    const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]), den = n2[2] * n3[2];
    let f2 = Math.abs(den) > 1e-12 ? -(n2[0] * n3[0] + n2[1] * n3[1]) / den : 0; if (!(f2 > 0) || !isFinite(f2)) f2 = 0;
    const w2 = n2[0] ** 2 + n2[1] ** 2 + f2 * n2[2] ** 2, h2 = n3[0] ** 2 + n3[1] ** 2 + f2 * n3[2] ** 2;
    return Math.sqrt(h2 / (w2 || 1e-9));
  }
  // Une recherche à une taille de photo donnée : les cadres possibles (un par taille de la référence), coins en fractions de la photo
  // pistes (facultatif) : reçoit aussi les cadres trop peu sûrs pour être gardés tels quels, que souple() vérifiera
  function* essai(photo, ref, base, pistes) {
    const P0 = gris(photo, base), W = P0.w, H = P0.h, PS = flou(P0, 1), P1 = flou(P0, 2), DP = decrire(P1, PS, points(P1, 2000)), out = [];
    if (DP.length < 20) return out;
    // La carte peut occuper peu ou toute la photo : la référence est essayée à plusieurs tailles
    for (const f of [0.95, 0.75, 0.58, 0.45, 0.35]) {
      yield;
      const side = Math.round(Math.max(W, H) * f); if (side < 120) continue;
      const R0 = gris(ref, side), RS = flou(R0, 1), R1 = flou(R0, 2), DR = decrire(R1, RS, points(R1, 1000));
      const r = ransac(associer(DR, DP), Math.max(4, Math.max(W, H) * 0.008), W, H, R0.w, R0.h, pistes ? 7 : 10);
      if (!r) continue;
      const Q = [[0, 0], [R0.w, 0], [R0.w, R0.h], [0, R0.h]].map(([x, y]) => appl(r.h, x, y));
      if (pistes) pistes.push({ q: Q.map(([x, y]) => [x / W, y / H]), n: r.n });
      if (r.n < 12) continue;
      // Le cadre doit être l'image d'un rectangle au format de la référence (à 8 % près) : sinon la transformation est tordue
      if (Math.abs(rapportVrai(Q, W, H) / (R0.h / R0.w) - 1) > 0.08) continue;
      // Photo prise d'au-dessus, à peu près : côtés opposés de longueurs voisines (un cadre très en trapèze vient d'un mauvais accord)
      const lg = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), op = (a, b) => Math.min(a, b) / Math.max(a, b);
      if (op(lg(Q[0], Q[1]), lg(Q[3], Q[2])) < 0.85 || op(lg(Q[0], Q[3]), lg(Q[1], Q[2])) < 0.85) continue;
      out.push({ q: Q.map(([x, y]) => [x / W, y / H]), n: r.n });
    }
    return out;
  }
  // Ressemblance (corrélation, de -1 à 1) entre la référence et la photo remise à plat sur le cadre q : la vérification finale
  function ressemblance(P, Rg, q) {
    const { w, h, L } = P, n = Rg.w * Rg.h, A = new Float32Array(n), B = Rg.L;
    const D = q.map(([x, y]) => [x * w, y * h]), hm = homographie([[0, 0], [1, 0], [1, 1], [0, 1]], D); if (!hm) return -1;
    for (let v = 0; v < Rg.h; v++) for (let u = 0; u < Rg.w; u++) {
      const [x, y] = appl(hm, (u + 0.5) / Rg.w, (v + 0.5) / Rg.h), xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= h - 1) { A[v * Rg.w + u] = NaN; continue; }
      const fx = x - xi, fy = y - yi, i = yi * w + xi;
      A[v * Rg.w + u] = L[i] * (1 - fx) * (1 - fy) + L[i + 1] * fx * (1 - fy) + L[i + w] * (1 - fx) * fy + L[i + w + 1] * fx * fy;
    }
    let k = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) if (!isNaN(A[i])) { k++; sa += A[i]; sb += B[i]; }
    if (k < n * 0.5) return -1; const ma = sa / k, mb = sb / k; let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < n; i++) if (!isNaN(A[i])) { const a = A[i] - ma, b = B[i] - mb; ab += a * b; aa += a * a; bb += b * b; }
    return ab / Math.sqrt(aa * bb || 1);
  }
  /* photo, ref : images chargées. Renvoie { q (4 coins en fractions de la photo, en haut à gauche de la carte d'abord), n, s, rognee } ou null.
     n = points d'accord, s = ressemblance de la carte remise à plat avec la référence, rognee = la référence est un scan rogné
     (le cadre q est alors un peu plus petit que la carte). Plusieurs tailles de photo sont essayées
     (les paillettes d'un holo brouillent les détails fins) et le cadre retenu est celui où la carte remise à plat ressemble le
     plus à la référence : un mauvais cadre peut réunir assez de points d'accord, jamais une carte remise à plat ressemblante. */
  /* L'image de référence montre-t-elle la carte entière ? (18/12/2026, Gengar Gym Heroes : contour posé trop court, 36/64 au
     lieu de 46/54.) Une carte entière a des coins arrondis : dans les 4 coins de l'image on voit le fond (transparent, blanc…).
     Les vieux scans (Set de Base, Gym, Neo, e-Card…) sont rognés : la bordure va jusque dans les coins, et il en manque un peu
     de chaque côté. Le cadre transporté depuis une telle image est donc plus petit que la vraie carte : redresse.js cherche
     alors le bord de la carte sur la photo, juste au-delà. Vrai si au moins 3 coins de l'image ont la couleur de la bordure. */
  function rognee(ref) {
    const W0 = ref.naturalWidth || ref.width, H0 = ref.naturalHeight || ref.height, w = 240, h = Math.max(8, Math.round(H0 * w / W0));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ref, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
    const pat = (x, y) => { const t = [0, 0, 0, 0]; let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.min(w - 1, Math.max(0, Math.round(x) + i)), Y = Math.min(h - 1, Math.max(0, Math.round(y) + j)), k = (Y * w + X) * 4; for (let m = 0; m < 4; m++) t[m] += d[k + m]; n++; } return t.map(v => v / n); };
    const e = 0.012 * w; let pareil = 0;
    for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [1, 0, -1, 1], [1, 1, -1, -1], [0, 1, 1, -1]]) {
      const X = cx * (w - 1), Y = cy * (h - 1), k = pat(X + sx * e, Y + sy * e), a = pat(X + sx * 0.14 * w, Y + sy * e), b = pat(X + sx * e, Y + sy * 0.14 * w);
      if (k[3] < 250) return false; // coin transparent : carte entière, aux coins arrondis
      if (Math.abs(k[0] - (a[0] + b[0]) / 2) + Math.abs(k[1] - (a[1] + b[1]) / 2) + Math.abs(k[2] - (a[2] + b[2]) / 2) < 45) pareil++;
    }
    return pareil >= 3;
  }
  // o.souple : la carte est déjà connue, on cherche seulement où elle est (parReference) ; jamais pour la reconnaître
  function* trouver(photo, ref, o) {
    const pistes = o && o.souple ? [] : null, cands = []; for (const base of [400, 560, 720]) { cands.push(...(yield* essai(photo, ref, base, pistes))); yield; }
    const P = flou(gris(photo, 400), 1), Rg = flou(gris(ref, 40), 1);
    let best = null; for (const c of cands) { c.s = ressemblance(P, Rg, c.q); if (!best || c.s > best.s) best = c; }
    if (!best || best.s < 0.5) best = pistes ? yield* souple(photo, ref, pistes) : null; // cartes justes : 0,6 à 0,9 (essais du 15/12)
    if (!best) return null;
    try { best.rognee = rognee(ref); } catch (e) { best.rognee = false; }
    return best;
  }
  /* 24/12/2026 (Lugia dorée italienne de Jérémie, tenue en main dans un étui, sur une nappe à carreaux : « pourquoi il ne
     cherche pas directement les bordures correspondantes ? ») : petite photo, 8 à 11 points d'accord seulement, sous le seuil de
     12, donc cadre jeté alors qu'il était presque juste. Ici chaque piste est ajustée sur l'image de la carte (affiner) :
     une bonne piste finit à 0,7 de ressemblance, une mauvaise reste loin derrière. Autre cas gardé : beaucoup de points
     d'accord mais une carte voilée par un reflet, dont la ressemblance reste basse. */
  function* souple(photo, ref, pistes) {
    let best = null;
    const P = flou(gris(photo, 400), 1), Rg = flou(gris(ref, 40), 1), L = pistes.map(c => ({ ...c, s: ressemblance(P, Rg, c.q) })).sort((a, b) => b.s - a.s);
    for (const c of L.slice(0, 3)) {
      yield;
      const a = affiner(photo, ref, c.q); if (a && (!best || a.s > best.s)) best = { q: a.q, n: c.n, s: a.s, souple: true };
      if (best && best.s >= 0.7) break;
    }
    return best && (best.s >= SOUPLE || (best.n >= 20 && best.s >= 0.4)) ? best : null;
  }
  const SOUPLE = 0.62;
  // Ressemblance d'un contour avec l'image de la carte (meilleur des 4 sens) : dit en quelques millisecondes s'il est absurde
  function note(photo, ref, q) {
    const P = flou(gris(photo, 400), 1), Rg = flou(gris(ref, 40), 1);
    return Math.max(...[0, 1, 2, 3].map(t => ressemblance(P, Rg, q.map((_, i) => q[(i + t) % 4]))));
  }
  /* 21/12/2026 (Mewtwo-ex 30 ans de Jérémie, petite photo floue sur un tissu sombre : « mal calé encore ») : trop peu de points
     remarquables pour trouver(), et le bas de la carte, sombre sur fond sombre, échappait aux bords. Ici on part d'un contour
     approximatif q0 (celui des bords) et on le déplace par petits pas, coin par coin puis côté par côté, tant que la carte
     remise à plat ressemble davantage à l'image de référence. Renvoie { q, s, s0 } (s0 = ressemblance de départ) ou null. */
  function affiner(photo, ref, q0) {
    const P = flou(gris(photo, 900), 1), Rg = flou(gris(ref, 150), 1), asp = P.w / P.h;
    let q = null, s = -1;
    for (let t = 0; t < 4; t++) { const c = q0.map((_, i) => q0[(i + t) % 4].slice()), v = ressemblance(P, Rg, c); if (v > s) { s = v; q = c; } }
    if (!(s > 0.3)) return null;
    const s0 = s, hc = (Math.hypot((q[3][0] - q[0][0]) * asp, q[3][1] - q[0][1]) + Math.hypot((q[2][0] - q[1][0]) * asp, q[2][1] - q[1][1])) / 2;
    // déplacements : chaque coin dans 4 sens, chaque côté (ses deux coins ensemble) dans 2 sens ; pas en fraction de la hauteur de la carte
    const G = []; for (let i = 0; i < 4; i++) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) G.push([[i], d]);
    for (let i = 0; i < 4; i++) for (const d of i % 2 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) G.push([[i, (i + 1) % 4], d]);
    for (const pas of [0.016, 0.008, 0.004, 0.002, 0.001]) {
      for (let tour = 0; tour < 8; tour++) { let mieux = false;
        for (const [ids, d] of G) { const c = q.map(p => p.slice()); for (const i of ids) { c[i][0] += d[0] * pas * hc / asp; c[i][1] += d[1] * pas * hc; }
          const v = ressemblance(P, Rg, c); if (v > s + 1e-4) { s = v; q = c; mieux = true; } }
        if (!mieux) break; }
    }
    return { q, s, s0 };
  }
  /* 28/12/2026 (Lugia 30 ans italien de Jérémie, bas de la carte dans l'ombre : « ça fait de la merde ») : les bords avaient pris la
     carte en haut et à gauche, mais le panneau du texte à droite et en bas, et affiner() s'arrêtait en chemin, trompé par
     l'ombre. Ici chaque point est comparé à la moyenne de son voisinage (l'ombre et les reflets larges ne comptent plus), et on
     part aussi du même contour agrandi d'un ou de plusieurs côtés. Renvoie { q, s, ss (note de chaque départ) } : s autour de 0,5 pour la bonne carte,
     sous 0,2 pour une autre (0,39 au plus pour une autre carte de même mise en page, contour juste quand même). */
  function local(G, r) {
    const n = G.L.length, C = new Float32Array(n), m = flou(G, r).L; for (let i = 0; i < n; i++) C[i] = G.L[i] * G.L[i];
    const m2 = flou({ w: G.w, h: G.h, L: C }, r).L, L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = (G.L[i] - m[i]) / (Math.sqrt(Math.max(0, m2[i] - m[i] * m[i])) + 6);
    return { w: G.w, h: G.h, L };
  }
  function* caler(photo, ref, departs) { const q0 = departs[0];
    const P0 = flou(gris(photo, 700), 1), asp = P0.w / P0.h, lg = (q, a, b) => Math.hypot((q[a][0] - q[b][0]) * asp, q[a][1] - q[b][1]), haut = q => (lg(q, 0, 3) + lg(q, 1, 2)) / 2;
    const hc = haut(q0), P = local(P0, Math.max(4, Math.round(hc * P0.h * 0.05)));
    const refs = [56, 120].map(n => { const R0 = gris(ref, n * 4), R1 = local(flou(R0, 1), Math.round(n * 4 * 0.05)), w = Math.round(R1.w / 4), h = Math.round(R1.h / 4), L = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) t += R1.L[Math.min(R1.h - 1, y * 4 + j) * R1.w + Math.min(R1.w - 1, x * 4 + i)]; L[y * w + x] = t / 16; } return { w, h, L }; });
    // photo lissée à la taille des cases de la référence, sinon le grain compte plus que le dessin
    const Ps = refs.map(r => flou(P, Math.max(1, Math.round(hc * P0.h / r.h / 2))));
    // format : une carte fait 63 × 88 mm ; un cadre qui s'en écarte perd des points
    const forme = q => Math.max(0, Math.abs(rapportVrai(q.map(([x, y]) => [x * P.w, y * P.h]), P.w, P.h) / (88 / 63) - 1) - 0.03) * 2;
    const val = (q, n) => ressemblance(Ps[n], refs[n], q) - forme(q);
    const G = []; for (let i = 0; i < 4; i++) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) G.push([[i], d]);
    for (let i = 0; i < 4; i++) for (const d of i % 2 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) G.push([[i, (i + 1) % 4], d]);
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) G.push([[0, 1, 2, 3], d]);
    const monte = (q, n, pasL) => { let s = val(q, n);
      for (const pas of pasL) for (let tour = 0; tour < 10; tour++) { let mieux = false;
        for (const [ids, d] of G) { const c = q.map(p => p.slice()); for (const i of ids) { c[i][0] += d[0] * pas * hc / asp; c[i][1] += d[1] * pas * hc; } const v = val(c, n); if (v > s + 1e-4) { s = v; q = c; mieux = true; } }
        if (!mieux) break; }
      return { q, s }; };
    // départs : chaque contour connu, dans les 4 sens, chaque côté laissé en place ou poussé de 7 % vers l'extérieur
    const pousse = (q, m) => { const o = q.map(p => p.slice()), u = (a, b) => [(q[a][0] - q[b][0]) * 0.07, (q[a][1] - q[b][1]) * 0.07];
      [[0, 3], [1, 0], [2, 1], [3, 2]].forEach(([a, b], k) => { if (!(m >> k & 1)) return; const c = (k + 1) % 4, d = (b + 3) % 4, v1 = u(a, b), v2 = u(c, d); o[a][0] += v1[0]; o[a][1] += v1[1]; o[c][0] += v2[0]; o[c][1] += v2[1]; }); return o; };
    yield; const D = []; for (const q1 of departs) for (let t = 0; t < 4; t++) { const c = q1.map((_, i) => q1[(i + t) % 4].slice()); for (let m = 0; m < 16; m++) { const q = pousse(c, m); D.push({ q, v: val(q, 0) }); } }
    D.sort((a, b) => b.v - a.v); let best = null;
    for (const d of D.slice(0, 6)) { yield; const r = monte(d.q, 0, [0.02, 0.01, 0.005]); if (!best || r.s > best.s) best = r; }
    return { ...monte(best.q, 1, [0.008, 0.004, 0.002, 0.001]), ss: departs.map(q => Math.max(...[0, 1, 2, 3].map(t => val(q.map((_, i) => q[(i + t) % 4]), 1)))) };
  }
  const d1 = f => (...a) => dUnTrait(f(...a)), dx = f => (...a) => enDouceur(f(...a));
  window.CallItContourRef = { trouver: d1(trouver), trouverDoux: dx(trouver), rognee, affiner, caler: d1(caler), calerDoux: dx(caler), note, outils: { gris, flou, points, decrire, associer, homographie, appl, local } }; // outils : zooms.js
})();
