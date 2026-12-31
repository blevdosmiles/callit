/* CallIt! · Zooms posés à leur place sur la carte (31/12/2026, « c'est comme si elle les superposait »).
   Une photo prise de près (un coin, un bord, un morceau de la carte) est retrouvée sur la photo de la carte entière grâce à
   son dessin : points remarquables des deux images, associés deux à deux, puis la transformation qui met le plus de points
   d'accord (mêmes outils que contour-ref.js). Tout se fait sur l'appareil, sans IA.
   Les zooms trouvés sont remis à plat sur une copie de la carte, chacun à sa place : l'Analyse lit cette copie avec la même
   demande que la photo de départ, et les deux lectures sont réunies par zonesUnir (live.js) : un défaut vu deux fois au même
   endroit compte une fois. */
(function () {
  'use strict';
  const O = () => window.CallItContourRef && CallItContourRef.outils;
  const taille = i => [i.naturalWidth || i.width, i.naturalHeight || i.height];
  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  // La carte seule, découpée sur ses contours (L : comme CTR.L, en % de la photo)
  function decoupe(im, L) {
    const [W, H] = taille(im), x = L[0] / 100 * W, y = L[4] / 100 * H, w = (L[3] - L[0]) / 100 * W, h = (L[7] - L[4]) / 100 * H, c = toile(w, h);
    c.getContext('2d').drawImage(im, x, y, w, h, 0, 0, c.width, c.height); return c;
  }
  const lg = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // La carte transportée sur le zoom doit rester un rectangle vu presque d'en face ; elle peut dépasser de la photo
  function plausible(Q, W, H) {
    let sg = 0;
    for (let i = 0; i < 4; i++) {
      const a = Q[(i + 3) % 4], b = Q[i], c = Q[(i + 1) % 4], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (!isFinite(lu + lv) || lu < 40 || lv < 40) return false; const cr = u[0] * v[1] - u[1] * v[0], s = Math.sign(cr); if (s <= 0 && s !== -1 || sg && s !== sg) return false; sg = s;
      const ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) * 180 / Math.PI; if (ang < 62 || ang > 118) return false;
    }
    const op = (a, b) => Math.min(a, b) / Math.max(a, b), l = (lg(Q[0], Q[1]) + lg(Q[3], Q[2])) / 2, h = (lg(Q[0], Q[3]) + lg(Q[1], Q[2])) / 2;
    if (op(lg(Q[0], Q[1]), lg(Q[3], Q[2])) < 0.65 || op(lg(Q[0], Q[3]), lg(Q[1], Q[2])) < 0.65) return false;
    return l / h > 0.55 && l / h < 0.92 && l * h > W * H * 0.15 && l < 9 * Math.max(W, H);
  }
  function accord(M, W, H, wR, hR) {
    const { homographie, appl } = O(); if (M.length < 10) return null;
    let s = 987654321; const rnd = n => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % n; };
    const seuil = Math.max(3, Math.max(W, H) * 0.006), coins = [[0, 0], [wR, 0], [wR, hR], [0, hR]], P = m => [m[0].x, m[0].y], Q = m => [m[1].x, m[1].y];
    const bon = (h, m) => { const [u, v] = appl(h, m[0].x, m[0].y); return Math.hypot(u - m[1].x, v - m[1].y) < seuil; };
    let best = null, tours = 3000;
    for (let it = 0; it < tours; it++) {
      const ix = new Set(); for (let g = 0; ix.size < 4 && g < 50; g++) ix.add(rnd(M.length)); if (ix.size < 4) continue;
      const E = [...ix].map(i => M[i]), h = homographie(E.map(P), E.map(Q)); if (!h || !plausible(coins.map(([x, y]) => appl(h, x, y)), W, H)) continue;
      let n = 0; for (const m of M) if (bon(h, m)) n++;
      if (!best || n > best.n) { best = { h, n }; tours = Math.min(3000, Math.max(200, Math.ceil(-7 / Math.log(1 - Math.min(0.99, n / M.length) ** 4)))); } // assez de tirages pour être sûr à 99,9 %
    }
    if (!best) return null;
    let h = best.h, I = [];
    for (let k = 0; k < 4; k++) { I = M.filter(m => bon(h, m)); const h2 = I.length >= 8 && homographie(I.map(P), I.map(Q)); if (h2) h = h2; }
    return plausible(coins.map(([x, y]) => appl(h, x, y)), W, H) ? { h, n: I.length, I } : null;
  }
  /* Peu de points d'accord (zoom sombre ou flou) : deux points suffisent si la photo est prise presque d'en face (tourner, agrandir,
     déplacer). Les 4 meilleures places différentes, à juger sur la ressemblance puis à affiner. */
  function accordSimple(M, W, H, wR, hR) {
    const seuil = Math.max(W, H) * 0.02, L = [], N = Math.min(M.length, 90), T = M.slice().sort((a, b) => a[2] - b[2]).slice(0, N);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const [a, b] = T[i], [c, d] = T[j], dx = c.x - a.x, dy = c.y - a.y, q = dx * dx + dy * dy; if (q < 400) continue; const ex = d.x - b.x, ey = d.y - b.y, m = (dx * ex + dy * ey) / q, n = (dx * ey - dy * ex) / q, k = Math.hypot(m, n);
      if (k * wR < W * 0.35 || k * wR > W * 9) continue; const h = [m, -n, b.x - m * a.x + n * a.y, n, m, b.y - n * a.x - m * a.y, 0, 0, 1]; let v = 0;
      for (const [p, r] of T) if (Math.hypot(h[0] * p.x + h[1] * p.y + h[2] - r.x, h[3] * p.x + h[4] * p.y + h[5] - r.y) < seuil) v++;
      if (v >= 4) L.push({ h, n: v });
    }
    L.sort((a, b) => b.n - a.n); const G = [], { appl } = O(), pt = h => [appl(h, wR / 2, hR / 2), appl(h, 0, 0)];
    for (const l of L) { const p = pt(l.h); if (G.every(g => { const q = pt(g.h); return lg(p[0], q[0]) + lg(p[1], q[1]) > Math.max(W, H) * 0.2; })) G.push(l); if (G.length >= 4) break; }
    return G;
  }
  // Ressemblance du dessin, là où le zoom couvre la carte (moyenne locale retirée : ni l'ombre ni un reflet large ne comptent)
  function verifie(carte, zoom, h) {
    const { gris, flou, local, appl } = O(), C = gris(carte, 420), Z0 = gris(zoom, 1200), [wc, hc] = taille(carte), A = local(flou(C, 1), 10);
    // le zoom lu aux points de la carte, puis traité comme elle
    const kz = Z0.k, larg = lg(appl(h, 0, 0), appl(h, wc, 0)) * kz / C.w, Zf = flou(Z0, Math.max(1, Math.round(larg / 2))), B = new Float32Array(C.w * C.h), ok = new Uint8Array(C.w * C.h); let n = 0, moy = 0;
    for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) { const [u, v] = appl(h, (x + 0.5) / C.k, (y + 0.5) / C.k), X = Math.round(u * kz), Y = Math.round(v * kz), i = y * C.w + x; if (X > 1 && Y > 1 && X < Z0.w - 2 && Y < Z0.h - 2) { ok[i] = 1; B[i] = Zf.L[Y * Z0.w + X]; n++; moy += B[i]; } }
    if (n < C.w * C.h * 0.01) return { s: -1, part: n / (C.w * C.h) };
    moy /= n; for (let i = 0; i < B.length; i++) if (!ok[i]) B[i] = moy;
    const D = local(flou({ w: C.w, h: C.h, L: B }, 1), 10).L; let ma = 0, mb = 0, k = 0;
    for (let i = 0; i < B.length; i++) if (ok[i]) { ma += A.L[i]; mb += D[i]; k++; } ma /= k; mb /= k; let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < B.length; i++) if (ok[i]) { const a = A.L[i] - ma, b = D[i] - mb; ab += a * b; aa += a * a; bb += b * b; }
    return { s: ab / Math.sqrt(aa * bb || 1), part: n / (C.w * C.h) };
  }
  // Placement affiné : le zoom remis à plat sur la carte, chaque point remarquable de la carte est cherché à quelques pixels de là
  function ajuster(carte, zoom, h) {
    const { gris, flou, points, decrire, homographie, appl } = O(), C = gris(carte, 900), F = flou(C, 2), Z0 = gris(zoom, 1400), kz = Z0.k, [wc] = taille(carte), larg = lg(appl(h, 0, 0), appl(h, wc, 0)) * kz / C.w;
    const Zf = flou(Z0, Math.max(0, Math.round((larg - 1) / 2))), B = { w: C.w, h: C.h, L: new Float32Array(C.w * C.h) }, vu = (x, y) => { const [u, v] = appl(h, x / C.k, y / C.k); return [u * kz, v * kz]; };
    for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) { const [u, v] = vu(x, y), X = Math.round(u), Y = Math.round(v); if (X >= 0 && Y >= 0 && X < Z0.w && Y < Z0.h) B.L[y * C.w + x] = Zf.L[Y * Z0.w + X]; }
    const dans = p => { const [u, v] = vu(p[0], p[1]); return u > 12 && v > 12 && u < Z0.w - 12 && v < Z0.h - 12; }, FB = flou(B, 2);
    const ham = (a, b) => { let t = 0; for (let i = 0; i < 8; i++) { let v = a[i] ^ b[i]; while (v) { v &= v - 1; t++; } } return t; };
    const A = decrire(F, flou(C, 1), points(F, 2500).filter(dans)), D = decrire(FB, flou(B, 1), points(FB, 3000).filter(dans)); let M = [];
    for (const a of A) { let d1 = 999, j = null; for (const b of D) { if (Math.abs(a.x - b.x) > 14 || Math.abs(a.y - b.y) > 14) continue; const d = ham(a.b, b.b); if (d < d1) { d1 = d; j = b; } } if (j && d1 <= 70) { const [u, v] = appl(h, j.x / C.k, j.y / C.k); M.push([[a.x / C.k, a.y / C.k], [u, v], j.x - a.x, j.y - a.y]); } }
    if (M.length < 12) return null;
    let H = null; const tol = [10, 6, 3, 2.5]; for (const t of tol) { // écart toléré, en pixels de la carte de travail (900 de haut : 10 pixels pour 1 mm)
      const I = H ? M.filter(([p, q]) => { const [u, v] = appl(H, p[0], p[1]); return Math.hypot(u - q[0], v - q[1]) * kz / larg < t; }) : (() => { const md = i => M.map(m => m[i]).sort((a, b) => a - b)[M.length >> 1], x = md(2), y = md(3); return M.filter(m => Math.hypot(m[2] - x, m[3] - y) < t); })();
      if (I.length < 12) return null; const h2 = homographie(I.map(m => m[0]), I.map(m => m[1])); if (!h2) return null; H = h2; H.n = I.length; }
    return { h: H.slice(0, 9), n: H.n };
  }
  /* Où est ce zoom sur la carte ? carte : la carte découpée (decoupe). Renvoie { h (carte → zoom, en pixels des images), n (points
     d'accord), s (ressemblance), part (part de la carte couverte), box ([x, y, l, h] en % de la carte) } ou null. */
  function placer(zoom, carte) {
    const o = O(); if (!o) return null; const { gris, flou, points, decrire, associer } = o, desc = (im, c, n) => { const G = gris(im, c), F = flou(G, 2); return { G, D: decrire(F, flou(G, 1), points(F, n)) }; };
    const [wz, hz] = taille(zoom), [wc, hc] = taille(carte), simples = [], C = [420, 640, 960].filter((c, i) => !i || c <= Math.max(wc, hc) * 1.3).map(c => desc(carte, c, 1200)); let best = null;
    // Chaque accord possible est jugé sur la ressemblance du dessin, pas sur le nombre de points : le dos d'une carte se ressemble
    // à l'endroit et à l'envers (« Pokémon » écrit deux fois), un zoom du bas y trouvait des points d'accord en haut.
    essais: for (const b of [360, 560, 840]) {
      const Z = desc(zoom, b, 1400); if (Z.D.length < 12) continue;
      for (const K of C) {
        let M = associer(K.D, Z.D); const M0 = M, a = K.G.k, z = Z.G.k, pix = h => [h[0] * a / z, h[1] * a / z, h[2] / z, h[3] * a / z, h[4] * a / z, h[5] / z, h[6] * a, h[7] * a, 1]; // des pixels de travail aux pixels des images
        for (let tour = 0; tour < 2; tour++) {
          const r = accord(M, Z.G.w, Z.G.h, K.G.w, K.G.h); if (!r || r.n < 8) break; M = M.filter(m => !r.I.includes(m));
          const H = pix(r.h), v = verifie(carte, zoom, H);
          if (!best || v.s > best.s) best = { h: H, n: r.n, ...v };
          if (best.s >= 0.9 && best.n >= 40) break essais;
        }
        if (!best || best.s < 0.6) for (const r of accordSimple(M0, Z.G.w, Z.G.h, K.G.w, K.G.h)) { const h = pix(r.h), v = verifie(carte, zoom, h); if (v.s > 0.1) simples.push({ h, s: v.s }); }
      }
    }
    if (!best || best.s < 0.6) for (const c of simples.sort((x, y) => y.s - x.s).slice(0, 5)) { const r = ajuster(carte, zoom, c.h), v = r && verifie(carte, zoom, r.h); if (v && (!best || v.s > best.s)) best = { h: r.h, n: r.n, ...v }; if (best && best.s >= 0.85) break; }
    if (!best || best.s < 0.3) return null;
    // Le même accord, carte retournée d'un demi-tour : l'autre moitié du dos, si elle ressemble davantage
    { const h = best.h, T = [-h[0], -h[1], h[0] * wc + h[1] * hc + h[2], -h[3], -h[4], h[3] * wc + h[4] * hc + h[5], -h[6], -h[7], h[6] * wc + h[7] * hc + 1].map((v, i, t) => v / t[8]), r = best.s < 0.9 && ajuster(carte, zoom, T), v = r && verifie(carte, zoom, r.h); if (v && v.s > best.s) best = { h: r.h, n: r.n, ...v }; }
    for (let k = 0; k < 2; k++) { const h = ajuster(carte, zoom, best.h), v = h && verifie(carte, zoom, h.h); if (v && v.s >= best.s - 0.01) best = { h: h.h, n: h.n, ...v }; }
    if (!(best.s >= 0.6 && best.n >= 12)) return null;
    // la zone couverte : les points de la carte qui tombent dans le zoom
    let x0 = 100, y0 = 100, x1 = 0, y1 = 0; for (let y = 0; y <= 100; y += 2) for (let x = 0; x <= 100; x += 2) { const [u, w] = o.appl(best.h, x / 100 * wc, y / 100 * hc); if (u >= 0 && w >= 0 && u <= wz && w <= hz) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
    best.box = [x0, y0, x1 - x0, y1 - y0]; return best;
  }
  // Zooms qui se recouvrent beaucoup (deux photos du même coin, un coin et une photo de la surface) : une copie de la carte chacun, 2 au plus
  function couches(poses) {
    const aire = b => b[2] * b[3], com = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])), C = [[], []];
    const cache = (p, l) => l.reduce((t, q) => Math.max(t, com(p.box, q.box) / Math.min(aire(p.box), aire(q.box))), 0);
    poses.slice().sort((a, b) => aire(a.box) - aire(b.box)).forEach(p => { const v = C.map(l => cache(p, l)); C[v[0] <= 0.45 || v[0] <= v[1] ? 0 : 1].push(p); });
    return C.filter(l => l.length);
  }
  /* La copie de la carte avec les zooms posés dessus. im : la photo redressée, L : ses contours, poses : [{ im, h, box }]. Même
     cadrage que im (les mêmes L servent). Là où deux zooms se recouvrent, le plus fin gagne. La lumière générale du zoom est
     ramenée à celle de la carte et son bord est fondu : sans cela, la limite d'un zoom ressemble à un pli. */
  function poser(im, L, poses) {
    const { appl } = O(), [W, H] = taille(im), larg = (L[3] - L[0]) / 100 * W, X0 = L[0] / 100 * W, Y0 = L[4] / 100 * H;
    const fin = p => { const b = p.box, cx = (b[0] + b[2] / 2) / 100 * larg, cy = (b[1] + b[3] / 2) / 100 * (L[7] - L[4]) / 100 * H; return lg(appl(p.h, cx - 5, cy), appl(p.h, cx + 5, cy)) / 10; }; // pixels du zoom pour 1 pixel de la carte
    const P = poses.map(p => ({ ...p, e: fin(p) })).sort((a, b) => a.e - b.e), k = Math.max(1, Math.min(1600 / larg, Math.max(...P.map(p => p.e)))), w = Math.round(W * k), h = Math.round(H * k);
    const c = toile(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); const D = g.getImageData(0, 0, w, h), d = D.data;
    // grille grossière (une case = 3 % de la largeur de la carte) pour comparer la lumière générale des deux photos
    const pas = Math.max(4, Math.round(larg * k * 0.03)), gw = Math.ceil(w / pas), gh = Math.ceil(h / pas), bord = Math.max(3, larg * k * 0.025), base = new Uint8ClampedArray(d);
    for (const p of P) {
      // zoom beaucoup plus fin que la copie : réduit d'abord, sinon un pixel sur n serait lu
      const [wz, hz] = taille(p.im), q = Math.min(1, k / p.e * 1.5), z = toile(wz * q, hz * q), zg = z.getContext('2d', { willReadFrequently: true }); zg.imageSmoothingQuality = 'high'; zg.drawImage(p.im, 0, 0, z.width, z.height);
      const S = zg.getImageData(0, 0, z.width, z.height).data, ww = z.width, hh = z.height, qx = ww / wz, qy = hh / hz, ech = p.e * q / k; // ech : pixels du zoom réduit pour 1 pixel de la copie
      const V = new Uint8ClampedArray(w * h * 3), F = new Float32Array(w * h), sa = new Float64Array(gw * gh * 3), sb = new Float64Array(gw * gh * 3), sn = new Float64Array(gw * gh);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const [u0, v0] = appl(p.h, (x + 0.5) / k - X0, (y + 0.5) / k - Y0), u = u0 * qx - 0.5, v = v0 * qy - 0.5, a = Math.floor(u), b = Math.floor(v); if (!(a >= 1 && b >= 1 && a < ww - 2 && b < hh - 2)) continue;
        const f = u - a, t = v - b, i = (b * ww + a) * 4, j = y * w + x, r = Math.floor(y / pas) * gw + Math.floor(x / pas); F[j] = Math.min(1, Math.min(u, v, ww - 1 - u, hh - 1 - v) / ech / bord); sn[r]++;
        for (let n = 0; n < 3; n++) { const c1 = (S[i + n] * (1 - f) + S[i + 4 + n] * f) * (1 - t) + (S[i + ww * 4 + n] * (1 - f) + S[i + ww * 4 + 4 + n] * f) * t; V[j * 3 + n] = c1; sa[r * 3 + n] += base[j * 4 + n]; sb[r * 3 + n] += c1; }
      }
      /* Écart de lumière, ajouté point par point : les détails fins du zoom restent intacts. La clarté est lissée (milieu de 7 × 7
         cases). La teinte générale (case par case) reste celle de la photo de départ : sinon un reflet coloré de l'holo déteint sur
         la bordure et ressemble à une tache. */
      const E = new Float32Array(gw * gh * 3), ec = (r, n) => sn[r] ? (sa[r * 3 + n] - sb[r * 3 + n]) / sn[r] : 0, cl = r => (ec(r, 0) + ec(r, 1) + ec(r, 2)) / 3;
      const libre = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && sn[y * gw + x];
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const l = [], t = [0, 0, 0]; let q = 0, r = y * gw + x;
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (libre(x + i, y + j)) l.push(cl(r + j * gw + i));
        const m = l.length ? l.sort((a, b) => a - b)[l.length >> 1] : 0;
        // case hors du zoom : la teinte de ses voisines, pour ne pas laisser de liseré
        for (const [i, j] of sn[r] ? [[0, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) if (libre(x + i, y + j)) { const v = r + j * gw + i, c = cl(v); q++; for (let n = 0; n < 3; n++) t[n] += ec(v, n) - c; }
        for (let n = 0; n < 3; n++) E[r * 3 + n] = m + (q ? t[n] / q : 0);
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const j = y * w + x, f = F[j]; if (!f) continue;
        const X = Math.max(0, Math.min(gw - 1.001, x / pas - 0.5)), Y = Math.max(0, Math.min(gh - 1.001, y / pas - 0.5)), a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, r = (b * gw + a) * 3, r2 = Math.min(gh - 1, b + 1) * gw * 3 + a * 3, dx = a + 1 < gw ? 3 : 0;
        for (let n = 0; n < 3; n++) { const e = (E[r + n] * (1 - u) + E[r + dx + n] * u) * (1 - v) + (E[r2 + n] * (1 - u) + E[r2 + dx + n] * u) * v; d[j * 4 + n] = d[j * 4 + n] * (1 - f) + (V[j * 3 + n] + e) * f; }
      }
    }
    g.putImageData(D, 0, 0); return c;
  }
  window.CallItZooms = { decoupe, placer, couches, poser };
})();
