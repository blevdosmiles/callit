/* CallIt! · Une photo par page de classeur (26/12/2026, idée de Jérémie) : trouver tout seul les cartes d'une page.
   On cherche la grille (3 × 3, 2 × 2…) dont les bords de toutes les cartes suivent le mieux les contours de la photo : d'abord des
   rectangles droits partout dans l'image, puis les 4 coins de la page bougent un à un (photo prise de biais), puis chaque carte
   se cale seule dans sa pochette. Tout se fait dans le téléphone. */
(function () {
  'use strict';
  const RATIO = 88 / 63, LARGE = 300;
  // Contours de la photo réduite : v = bords verticaux, h = bords horizontaux, de 0 à 1, un peu élargis pour tolérer 1 à 2 points
  function contours(src, sw, sh, large = LARGE) {
    const W = large, H = Math.round(sh * W / sw), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, N = W * H, v = new Float32Array(N), h = new Float32Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let a = 0, b = 0; const i = y * W + x;
      for (let k = 0; k < 3; k++) {
        const p = (j) => d[j * 4 + k];
        const gx = Math.abs(p(i - W + 1) + 2 * p(i + 1) + p(i + W + 1) - p(i - W - 1) - 2 * p(i - 1) - p(i + W - 1));
        const gy = Math.abs(p(i + W - 1) + 2 * p(i + W) + p(i + W + 1) - p(i - W - 1) - 2 * p(i - W) - p(i - W + 1));
        if (gx > a) a = gx; if (gy > b) b = gy;
      }
      if (a > b * 1.5) v[i] = a; else if (b > a * 1.5) h[i] = b;
    }
    const borne = m => { const s = Array.from(m).filter((x, i) => i % 5 === 0 && x > 0).sort((p, q) => p - q), t = Math.max(60, s[Math.floor(s.length * 0.7)] || 60); for (let i = 0; i < N; i++) m[i] = Math.min(1, m[i] / t); };
    borne(v); borne(h);
    const large2 = (m, r, pas) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let q = 0; for (let k = -r; k <= r; k++) { const j = i + k * pas; if (j >= 0 && j < N) q = Math.max(q, m[j] * (1 - 0.18 * Math.abs(k))); } o[i] = q; } return o; };
    return { W, H, fin: { v: large2(v, 1, 1), h: large2(h, 1, W) }, gros: { v: large2(v, 3, 1), h: large2(h, 3, W) } };
  }
  // Perspective : carré unité → quadrilatère q (4 coins, dans le sens des aiguilles d'une montre depuis le haut gauche)
  function homographie(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const D = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (dx3 * dy2 - dx2 * dy3) / D, h = (dx1 * dy3 - dx3 * dy1) / D;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
  }
  // Part d'un côté qui suit un contour ; hors de la photo : neutre
  function cote(m, W, H, a, b, n = 12) {
    let s = 0; for (let j = 0; j < n; j++) { const t = 0.08 + 0.84 * j / (n - 1), x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t); s += x < 1 || y < 1 || x >= W - 1 || y >= H - 1 ? 0.25 : m[y * W + x]; }
    return s / n;
  }
  const noteCarte = (C, m, q) => { const x = [cote(m.h, C.W, C.H, q[0], q[1]), cote(m.v, C.W, C.H, q[1], q[2]), cote(m.h, C.W, C.H, q[3], q[2]), cote(m.v, C.W, C.H, q[0], q[3])]; return (x[0] + x[1] + x[2] + x[3]) / 4 * 0.7 + Math.min(...x) * 0.3; };
  // Les cartes d'une grille : gx, gy = écart entre deux cartes, en largeurs et hauteurs de carte
  function cartes(P, co, ra) {
    const f = homographie(P.q), lx = (co - 1) * P.gx + 1, ly = (ra - 1) * P.gy + 1, o = [];
    for (let r = 0; r < ra; r++) for (let c = 0; c < co; c++) { const x = c * P.gx / lx, y = r * P.gy / ly, w = 1 / lx, h = 1 / ly; o.push([f(x, y), f(x + w, y), f(x + w, y + h), f(x, y + h)]); }
    return o;
  }
  const noteGrille = (C, m, P, co, ra) => { const xs = cartes(P, co, ra); let s = 0; for (const q of xs) s += noteCarte(C, m, q); return s / xs.length; };
  // Rend { q : coins de la page, cartes : [4 coins], notes, note } en fractions de la photo
  function trouver(src, sw, sh, co = 3, ra = 3, guide = null) {
    const C = contours(src, sw, sh), { W, H } = C, pistes = [];
    const garde = P => { P.note = noteGrille(C, C.gros, P, co, ra); pistes.push(P); };
    const gx0 = 1.1, gy0 = 1.08, forme = ((ra - 1) * gy0 + 1) * RATIO / ((co - 1) * gx0 + 1);
    const pas = Math.max(3, W * 0.018);
    for (let l = W * 1.02; l > W * 0.5; l *= 0.95) for (const f of [0.94, 1, 1.06]) {
      const h = l * forme * f; if (h > H * 1.04) continue;
      for (let y = -H * 0.02; y + h <= H * 1.02; y += pas) for (let x = -W * 0.04; x + l <= W * 1.04; x += pas) garde({ q: [[x, y], [x + l, y], [x + l, y + h], [x, y + h]], gx: gx0, gy: gy0 });
    }
    if (guide) garde({ q: guide.map(([x, y]) => [x * W, y * H]), gx: gx0, gy: gy0 });
    pistes.sort((a, b) => b.note - a.note);
    // Les meilleures, assez différentes les unes des autres
    const dep = []; for (const P of pistes) { if (dep.length >= 12) break; if (dep.every(D => Math.abs(D.q[0][0] - P.q[0][0]) + Math.abs(D.q[0][1] - P.q[0][1]) + Math.abs(D.q[2][0] - P.q[2][0]) + Math.abs(D.q[2][1] - P.q[2][1]) > W * 0.06)) dep.push(P); }
    const copie = P => ({ q: P.q.map(p => p.slice()), gx: P.gx, gy: P.gy });
    const affine = (P, m, crans) => {
      let n = noteGrille(C, m, P, co, ra);
      for (const s of crans) for (let tour = 0; tour < 6; tour++) {
        let mieux = false;
        const essai = f => { const Q = copie(P); f(Q); if (Q.gx < 1.02 || Q.gx > 1.25 || Q.gy < 1.02 || Q.gy > 1.2) return; const k = noteGrille(C, m, Q, co, ra); if (k > n + 1e-4) { n = k; P = Q; mieux = true; } };
        for (const z of [-s, s]) {
          for (let k = 0; k < 2; k++) essai(Q => Q.q.forEach(p => { p[k] += z; }));
          for (const [i, j, k] of [[0, 1, 1], [1, 2, 0], [2, 3, 1], [3, 0, 0]]) essai(Q => { Q.q[i][k] += z; Q.q[j][k] += z; });
          for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) essai(Q => { Q.q[i][k] += z; });
          essai(Q => { Q.gx += z / 300; }); essai(Q => { Q.gy += z / 300; });
        }
        if (!mieux) break;
      }
      P.note = n; return P;
    };
    const fins = dep.map(P => affine(copie(P), C.gros, [8, 4, 2])).sort((a, b) => b.note - a.note).slice(0, 4).map(P => affine(P, C.fin, [4, 2, 1])).sort((a, b) => b.note - a.note);
    const P = fins[0]; if (!P) return null;
    // Chaque carte se cale dans sa pochette : elle glisse et s'agrandit un peu, sans trop s'éloigner de la grille
    const base = cartes(P, co, ra), notes = [];
    const calees = base.map(q0 => {
      const l = Math.hypot(q0[1][0] - q0[0][0], q0[1][1] - q0[0][1]); let q = q0, n = noteCarte(C, C.fin, q0);
      for (const s of [3, 1.5, 0.8]) for (let tour = 0; tour < 4; tour++) {
        let mieux = false;
        const essai = Q => { const ecart = Q.reduce((a, p, i) => Math.max(a, Math.hypot(p[0] - q0[i][0], p[1] - q0[i][1])), 0) / l; if (ecart > 0.1) return; const k = noteCarte(C, C.fin, Q) - ecart * 0.6; if (k > n + 1e-3) { n = k; q = Q; mieux = true; } };
        for (const z of [-s, s]) { for (let k = 0; k < 2; k++) essai(q.map(p => { const o = p.slice(); o[k] += z; return o; })); for (const [i, j, k] of [[0, 1, 1], [1, 2, 0], [2, 3, 1], [3, 0, 0]]) essai(q.map((p, m) => { const o = p.slice(); if (m === i || m === j) o[k] += z; return o; })); }
        if (!mieux) break;
      }
      notes.push(noteCarte(C, C.fin, q)); return q;
    });
    const fr = q => q.map(([x, y]) => [x / W, y / H]);
    return { q: fr(P.q), cartes: calees.map(fr), notes, note: P.note, gx: P.gx, gy: P.gy };
  }
  window.CallItGrille = { trouver, homographie };
})();
