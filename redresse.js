/* CallIt! · Redressement de la photo avant de mesurer le centrage.
   Une carte prise de biais forme un trapèze : la mesure gauche/droite serait faussée. On repère les 4 coins
   (automatiquement, puis ajustables au doigt), on remet la carte à plat en rectangle (perspective), et seulement
   ensuite l'outil de centrage (ctrDetect, traits) travaille sur l'image redressée. Tout se fait sur l'appareil.
   ctrLoad(), qui ouvre une photo, est ici, et le calage s'ajoute au rendu de #/centrage. */
(function () {
  'use strict';
  if (typeof ctrDetect !== 'function' || typeof render !== 'function') return;
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  const RD = { open: false, src: null, img: null, q: null, lock: new Set(), sel: 0 };
  let RATIO = typeof GAME !== 'undefined' && GAME === 'ygo' ? 86 / 59 : 88 / 63; // format de la carte (hauteur / largeur)
  window.addEventListener('callit:jeu', () => { RATIO = GAME === 'ygo' ? 86 / 59 : 88 / 63; }); // changement de jeu sans recharger
  const MARGIN = 0.06;     // fond gardé autour de la carte redressée, pour que l'outil voie les bords

  /* ---------- Détection automatique des 4 coins (proposition de départ, ajustable au doigt) ----------
     On estime la couleur du fond, on sépare carte / fond par un seuil automatique (Otsu), puis on garde
     la PLUS GRANDE zone d'un seul tenant : les bandes noires, la barre du téléphone ou le texte d'une capture
     d'écran sont écartés. Les points extrêmes (x+y, x−y) de cette zone donnent les 4 coins.
     Renvoie { q, ok } : ok = la forme ressemble vraiment à une carte. */
  function detectCorners(img) {
    // Précision : 400 px de large. Chaque côté est une droite ajustée sur le contour (les coins arrondis ne tirent plus le cadre vers l'intérieur).
    const W = 400, H = Math.max(2, Math.round(img.naturalHeight * W / img.naturalWidth));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, N = W * H;
    const border = []; for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) border.push(y * W, y * W + W - 1);
    const med = k => { const v = border.map(i => d[i * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
    const bg = [med(0), med(1), med(2)];
    const dist = new Float32Array(N); for (let i = 0; i < N; i++) dist[i] = Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]);
    const hist = new Float64Array(256); for (let i = 0; i < N; i++) hist[Math.min(255, dist[i] / 3 | 0)]++;
    let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let wB = 0, sB = 0, best = 0, th = 20;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB || wB === N) continue; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / (N - wB), v = wB * (N - wB) * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
    th = Math.max(20, th) * 3;
    // Plusieurs façons de séparer la carte du fond, essayées dans l'ordre : la première qui donne une carte crédible gagne.
    const tryMask = m => {
      const lab = new Int32Array(N), stack = new Int32Array(N); let bestLab = 0, bestN = 0, cur = 0;
      for (let i = 0; i < N; i++) {
        if (!m[i] || lab[i]) continue; cur++; let n = 0, sp = 0; stack[sp++] = i; lab[i] = cur;
        while (sp) { const j = stack[--sp]; n++; const x = j % W, y = (j / W) | 0;
          if (x > 0 && m[j - 1] && !lab[j - 1]) { lab[j - 1] = cur; stack[sp++] = j - 1; }
          if (x < W - 1 && m[j + 1] && !lab[j + 1]) { lab[j + 1] = cur; stack[sp++] = j + 1; }
          if (y > 0 && m[j - W] && !lab[j - W]) { lab[j - W] = cur; stack[sp++] = j - W; }
          if (y < H - 1 && m[j + W] && !lab[j + W]) { lab[j + W] = cur; stack[sp++] = j + W; } }
        if (n > bestN) { bestN = n; bestLab = cur; }
      }
      if (!bestLab || bestN < N * 0.05) return null;
      // Boîte de la zone, puis points du contour sur la partie centrale de chaque côté
      let x0 = W, x1 = 0, y0 = H, y1 = 0;
      for (let i = 0; i < N; i++) if (lab[i] === bestLab) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const L = [], R = [], T = [], B = [];
      for (let y = Math.round(y0 + (y1 - y0) * 0.15); y <= y0 + (y1 - y0) * 0.85; y++) { let a = -1, b = -1; for (let x = x0; x <= x1; x++) if (lab[y * W + x] === bestLab) { if (a < 0) a = x; b = x; } if (a >= 0) { L.push([y, a]); R.push([y, b + 1]); } }
      for (let x = Math.round(x0 + (x1 - x0) * 0.15); x <= x0 + (x1 - x0) * 0.85; x++) { let a = -1, b = -1; for (let y = y0; y <= y1; y++) if (lab[y * W + x] === bestLab) { if (a < 0) a = y; b = y; } if (a >= 0) { T.push([x, a]); B.push([x, b + 1]); } }
      // Droite v = p*u + c, ajustée deux fois en écartant les points éloignés (encoche, reflet, doigt…)
      const fit = pts => { let P = pts; let p = 0, c = 0; for (let k = 0; k < 3; k++) { const n = P.length; if (n < 5) break; let su = 0, sv = 0, suu = 0, suv = 0; for (const [u, v] of P) { su += u; sv += v; suu += u * u; suv += u * v; } p = (n * suv - su * sv) / (n * suu - su * su || 1); c = (sv - p * su) / n; const res = P.map(([u, v]) => Math.abs(v - (p * u + c))).sort((a, b) => a - b); const lim = Math.max(1.5, res[Math.floor(res.length * 0.6)] * 2.5); P = pts.filter(([u, v]) => Math.abs(v - (p * u + c)) <= lim); } return { p, c, n: P.length / Math.max(1, pts.length) }; };
      const fl = fit(L), fr = fit(R), ft = fit(T), fb = fit(B);
      // Intersection d'une droite verticale x = p*y + c et d'une horizontale y = q*x + e
      const cross = (v, h) => { const y = (h.p * v.c + h.c) / (1 - h.p * v.p); return [v.p * y + v.c, y]; };
      const P = [cross(fl, ft), cross(fr, ft), cross(fr, fb), cross(fl, fb)];
      const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const top = len(P[0], P[1]), bot = len(P[3], P[2]), lef = len(P[0], P[3]), rig = len(P[1], P[2]);
      const area = Math.abs(P.reduce((s3, p, k) => { const q2 = P[(k + 1) % 4]; return s3 + p[0] * q2[1] - q2[0] * p[1]; }, 0)) / 2;
      const ratio = ((lef + rig) / 2) / ((top + bot) / 2);
      const inside = P.every(([x, y]) => x > -W * 0.02 && y > -H * 0.02 && x < W * 1.02 && y < H * 1.02);
      // Côtés à peu près d'équerre : une forme penchée de travers vient d'une mauvaise séparation carte / fond.
    const square = Math.abs(fl.p + ft.p) < 0.12 && Math.abs(fr.p + fb.p) < 0.12 && Math.abs(fl.p - fr.p) < 0.12 && Math.abs(ft.p - fb.p) < 0.12;
    const fitsOk = square && [fl, fr, ft, fb].every(f => f.n > 0.5);
      let solid = 0; for (let y = y0; y <= y1; y++) { let a = -1, b = -1; for (let x = x0; x <= x1; x++) if (lab[y * W + x] === bestLab) { if (a < 0) a = x; b = x; } if (a >= 0) solid += b - a + 1; }
      const checks = { area: area > N * 0.08, fill: solid / area, sym: Math.min(top, bot) / Math.max(top, bot) > 0.75 && Math.min(lef, rig) / Math.max(lef, rig) > 0.75, ratio, inside, fitsOk };
      const ok = checks.area && checks.fill > 0.85 && checks.fill < 1.08 && checks.sym && ratio > RATIO * 0.8 && ratio < RATIO * 1.25 && inside && fitsOk;
      return { q: P.map(p => [p[0] / W, p[1] / H]), ok };
    };
    // Carte sombre (dos bleu) sur fond sombre : on remplit le fond depuis le pourtour de la photo tant que la couleur
    // reste grise (fond neutre) ou proche du fond ; tout ce que ce remplissage n'atteint pas fait partie de la carte.
    const chroma = new Float32Array(N); for (let i = 0; i < N; i++) chroma[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const p90 = a => { const v = border.map(i => a[i]).sort((x, y) => x - y); return v[Math.floor(v.length * 0.9)]; };
    const flood = isBg => { const seen = new Uint8Array(N), st = new Int32Array(N); let sp = 0;
      for (const i of border) if (isBg(i) && !seen[i]) { seen[i] = 1; st[sp++] = i; }
      while (sp) { const j = st[--sp], x = j % W; for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (k >= 0 && k < N && !seen[k] && isBg(k)) { seen[k] = 1; st[sp++] = k; } }
      const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = seen[i] ? 0 : 1; return m; };
    const cb = p90(chroma), db = p90(dist); let r = null;
    // Fond neutre (gris, noir) : la couleur suffit à trouver la carte, et une pochette transparente reste grise,
    // donc on cadre la carte et pas la pochette.
    if (cb < 40) { const tc = Math.max(40, cb * 2.5); r = tryMask(flood(i => chroma[i] <= tc)); if (r && r.ok) return r; }
    const m1 = new Uint8Array(N); for (let i = 0; i < N; i++) m1[i] = dist[i] > th ? 1 : 0;
    r = tryMask(m1); if (r && r.ok) return r;
    const tl = Math.max(60, db * 1.3); if (tl < th) { r = tryMask(flood(i => dist[i] <= tl)); if (r && r.ok) return r; }
    return { q: defaultCorners(), ok: false };
  }

  const defaultCorners = () => [[0.1, 0.08], [0.9, 0.08], [0.9, 0.92], [0.1, 0.92]];

  /* ---------- Recherche de la carte dans toute la photo, par ses 4 bords droits ----------
     Sert quand le repérage par la couleur se trompe (fond à motif, tissu, capture d'écran) et pour « Coller aux bords »
     quand le cadre est loin de la carte ou penché autrement. On repère les longues droites de la photo (transformée de
     Hough sur les contours), puis on essaie les rectangles qu'elles forment : on garde celui au format carte dont les
     4 côtés suivent vraiment un contour sur toute leur longueur. Renvoie { q, score } ou null. */
  let EDGES = null;
  function edgeMap(img) {
    if (EDGES && EDGES.img === img) return EDGES;
    const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.max(8, Math.round(img.naturalWidth * k)), H = Math.max(8, Math.round(img.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, N = W * H, mag = new Float32Array(N), gxA = new Float32Array(N), gyA = new Float32Array(N);
    // Gradient couleur (Sobel) : pour chaque point, la couche (rouge, vert, bleu) qui change le plus. Jaune sur blanc ne se voit qu'en bleu.
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let bm = 0, bx = 0, by = 0;
      for (let c = 0; c < 3; c++) {
        const p = (yy, xx) => d[((y + yy) * W + x + xx) * 4 + c];
        const gx = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1), gy = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
        const m = gx * gx + gy * gy; if (m > bm) { bm = m; bx = gx; by = gy; }
      }
      const i = y * W + x; mag[i] = Math.sqrt(bm); gxA[i] = bx; gyA[i] = by;
    }
    const s = Array.from(mag.filter((v, i) => i % 7 === 0)).sort((a, b) => a - b), thr = Math.max(60, s[Math.floor(s.length * 0.85)]);
    EDGES = { img, k, W, H, mag, gx: gxA, gy: gyA, thr };
    return EDGES;
  }
  // Part d'un côté (de a à b, en px réduits) qui suit un contour orienté comme lui
  function sideCover(E, a, b) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L, nx = -ty, ny = tx, n = 40;
    let hit = 0;
    for (let j = 0; j < n; j++) {
      const u = 0.1 + 0.8 * j / (n - 1), px = a[0] + (b[0] - a[0]) * u, py = a[1] + (b[1] - a[1]) * u; let ok = false;
      for (let r = -2; r <= 2 && !ok; r++) {
        const x = Math.round(px + nx * r), y = Math.round(py + ny * r); if (x < 1 || y < 1 || x >= E.W - 1 || y >= E.H - 1) continue;
        const i = y * E.W + x, m = E.mag[i]; if (m < E.thr * 0.6) continue;
        if (Math.abs(E.gx[i] * nx + E.gy[i] * ny) / m > 0.85) ok = true; // le contour est bien parallèle au côté
      }
      if (ok) hit++;
    }
    return hit / n;
  }
  function quadCover(E, P) { const c = [0, 1, 2, 3].map(i => sideCover(E, P[i], P[(i + 1) % 4])); return { min: Math.min(...c), mean: c.reduce((a, b) => a + b, 0) / 4 }; }
  // Note d'un cadre (coins en fractions de la photo) : 0 = ne suit aucun bord, 1 = suit les 4 bords
  function frameCover(img, q) { const E = edgeMap(img); const c = quadCover(E, q.map(([x, y]) => [x * E.W, y * E.H])); return c.min * 0.6 + c.mean * 0.4; }
  function sideStrength(E, a, b, nx, ny, o) {
    let t = 0; const n = 40;
    for (let j = 0; j < n; j++) {
      const u = 0.1 + 0.8 * j / (n - 1), px = a[0] + (b[0] - a[0]) * u + nx * o, py = a[1] + (b[1] - a[1]) * u + ny * o; let m = 0;
      for (let r = -1; r <= 1; r += 0.5) { const x = Math.round(px + nx * r), y = Math.round(py + ny * r); if (x < 1 || y < 1 || x >= E.W - 1 || y >= E.H - 1) continue; const i = y * E.W + x; m = Math.max(m, Math.abs(E.gx[i] * nx + E.gy[i] * ny)); }
      t += m;
    }
    return t / n;
  }
  // Suit deux côtés opposés du rectangle P au-delà de ses coins, tant qu'un bord y passe ; renvoie le rectangle au format carte, ou null
  function prolonger(E, P) {
    const { W, H, mag, gx, gy, thr } = E, len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const bord = (x, y, ux, uy) => { x = Math.round(x); y = Math.round(y); if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (y + dy) * W + x + dx, m = mag[i]; if (m > thr * 0.6 && Math.abs(gx[i] * ux + gy[i] * uy) < m * 0.5) return true; } return false; };
    // Jusqu'où le bord continue le long de a→b (t en longueurs de a→b), dans un sens (s = -1 avant a, +1 après b)
    const bout = (a, b, s) => { const L = len(a, b) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let last = s < 0 ? 0 : 1, miss = 0;
      for (let k = 1; k < L * 0.9; k++) { const t = (s < 0 ? 0 : 1) + s * k / L, ok = bord(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ux, uy);
        if (ok) { last = t; miss = 0; } else if (++miss > 16) break; }
      return last; };
    let best = null;
    for (const [A, B] of [[[P[0], P[3]], [P[1], P[2]]], [[P[0], P[1]], [P[3], P[2]]]]) {
      const t0 = (bout(A[0], A[1], -1) + bout(B[0], B[1], -1)) / 2, t1 = (bout(A[0], A[1], 1) + bout(B[0], B[1], 1)) / 2;
      const r = len(A[0], B[0]) * 0.035 / (len(A[0], A[1]) || 1); // l'arrondi du coin : le bord droit s'arrête un peu avant le coin
      const at = (S, t) => [S[0][0] + (S[1][0] - S[0][0]) * t, S[0][1] + (S[1][1] - S[0][1]) * t], u0 = t0 - (t0 < 0 ? r : 0), u1 = t1 + (t1 > 1 ? r : 0);
      const Q = A === P || A[1] === P[3] ? [at(A, u0), at(B, u0), at(B, u1), at(A, u1)] : [at(A, u0), at(A, u1), at(B, u1), at(B, u0)];
      const a = (len(Q[0], Q[1]) + len(Q[2], Q[3])) / 2, b2 = (len(Q[1], Q[2]) + len(Q[3], Q[0])) / 2, ra = Math.max(a, b2) / Math.min(a, b2), gain = (u1 - u0);
      if (gain > 1.15 && Math.abs(ra / RATIO - 1) < 0.06 && (!best || Math.abs(ra / RATIO - 1) < best.e)) best = { Q, e: Math.abs(ra / RATIO - 1) };
    }
    return best && best.Q;
  }
  /* Tranche d'une carte couchée (15/12/2026, Lugia 30 ans dans un boîtier, carte couchée et coupée par la photo) :
     l'illustration d'une carte, couchée, a le même format qu'une carte debout, et ses deux grands côtés sont ceux de la carte.
     Si deux côtés opposés du rectangle continuent nettement au-delà de ses coins, ce n'est qu'une tranche d'un rectangle plus
     grand : la carte entière est le long de ces deux bords, au format carte, calée sur le bout où le bord s'arrête. Si l'autre
     bout sort de la photo, la carte est coupée. Renvoie { Q, coupee }, { rejet } (une tranche qui ne donne pas une carte : un
     mélange de bords, comme la pochette et le cadre du texte sur le Lugia en pochette du 15/12) ou null (pas une tranche). */
  function trancheCarte(E, P) {
    const { W, H, mag, gx, gy, thr } = E, len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const dans = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
    const bord = (x, y, ux, uy) => { x = Math.round(x); y = Math.round(y); if (!dans(x, y)) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (y + dy) * W + x + dx, m = mag[i]; if (m > thr * 0.6 && Math.abs(gx[i] * ux + gy[i] * uy) < m * 0.5) return true; } return false; };
    // Jusqu'où le bord continue au-delà d'un bout (en longueurs de a→b) ; sort = le bord va jusqu'au bout de la photo
    const bout = (a, b, s) => { const L = len(a, b) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let last = 0, miss = 0, sort = false;
      for (let k = 1; k < L * 1.5; k++) { const t = (s < 0 ? 0 : 1) + s * k / L, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        if (!dans(x, y)) { sort = miss <= 16; break; }
        if (bord(x, y, ux, uy)) { last = k / L; miss = 0; } else if (++miss > 16) break; }
      return { d: last, sort }; };
    const paires = [[[P[0], P[1]], [P[3], P[2]]], [[P[1], P[2]], [P[0], P[3]]]].map(([A, B]) => {
      const a0 = bout(A[0], A[1], -1), b0 = bout(B[0], B[1], -1), a1 = bout(A[0], A[1], 1), b1 = bout(B[0], B[1], 1);
      return { A, B, av: Math.min(a0.d, b0.d), ap: Math.min(a1.d, b1.d), sAv: a0.sort && b0.sort, sAp: a1.sort && b1.sort };
    });
    // Les deux côtés d'une paire continuent ensemble de plus de 15 % ; ceux de l'autre paire s'arrêtent aux coins (sinon : grille, classeur)
    const pr = paires.findIndex((p, i) => Math.max(p.av, p.ap) > 0.15 && Math.max(paires[1 - i].av, paires[1 - i].ap) < 0.06);
    if (pr < 0) return null;
    const { A, B, av, ap, sAv, sAp } = paires[pr], La = len(A[0], A[1]) || 1, larg = (len(A[0], B[0]) + len(A[1], B[1])) / 2, long = larg * RATIO;
    // Les deux bords continuent : la carte est couchée le long d'eux (sa largeur = l'écart entre eux)
    let t0 = -av, t1 = 1 + ap; const manque = long / La - (t1 - t0);
    if (manque < -0.12) return { rejet: true }; // plus long qu'une carte : une tranche d'autre chose (pochette, cadre du texte…), pas la carte
    let coupee = false;
    if (manque > 0.04) {
      if (sAv && !sAp) t0 -= manque; else if (sAp && !sAv) t1 += manque;
      else if (sAv && sAp) { t0 -= manque / 2; t1 += manque / 2; } else return { rejet: true }; // le bord s'arrête des deux côtés avant la longueur d'une carte
      coupee = true;
    } else { const m = manque / 2; t0 -= m; t1 += m; }
    const at = (S, t) => [S[0][0] + (S[1][0] - S[0][0]) * t, S[0][1] + (S[1][1] - S[0][1]) * t];
    const Q = [at(A, t0), at(A, t1), at(B, t1), at(B, t0)];
    return { Q, coupee: coupee || Q.some(([x, y]) => x < -2 || y < -2 || x > W + 2 || y > H + 2) };
  }
  function expandOut(E, P) {
    const cx = P.reduce((t, p) => t + p[0], 0) / 4, cy = P.reduce((t, p) => t + p[1], 0) / 4;
    const short = Math.min(Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1])), dmax = Math.max(3, short * 0.09);
    const L = [0, 1, 2, 3].map(i => {
      const a = P[i], b = P[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      // force moyenne du contour le long du côté décalé de o ; on garde le décalage le plus fort s'il vaut presque le côté actuel
      let off = 0, bestS = 0; const s0 = sideStrength(E, a, b, nx, ny, 0);
      for (let o = 2; o <= dmax; o += 0.5) { const st = sideStrength(E, a, b, nx, ny, o); if (st > bestS) { bestS = st; off = o; } }
      if (bestS < s0 * 0.75 || sideCover(E, [a[0] + nx * off, a[1] + ny * off], [b[0] + nx * off, b[1] + ny * off]) < 0.55) off = 0;
      return { p: [a[0] + nx * off, a[1] + ny * off], d: [b[0] - a[0], b[1] - a[1]] };
    });
    const X = (u, v) => { const den = u.d[0] * v.d[1] - u.d[1] * v.d[0]; if (Math.abs(den) < 1e-9) return null; const t = ((v.p[0] - u.p[0]) * v.d[1] - (v.p[1] - u.p[1]) * v.d[0]) / den; return [u.p[0] + u.d[0] * t, u.p[1] + u.d[1] * t]; };
    const Q = [0, 1, 2, 3].map(i => X(L[(i + 3) % 4], L[i]));
    return Q.some(q => !q) ? P : Q;
  }
  function findCard(img) {
    const E = edgeMap(img), { W, H, mag, gx, gy, thr } = E, NT = 180, diag = Math.ceil(Math.hypot(W, H)), NR = 2 * diag + 1;
    const acc = new Float32Array(NT * NR), cs = [], sn = [];
    for (let t = 0; t < NT; t++) { cs.push(Math.cos(t * Math.PI / NT)); sn.push(Math.sin(t * Math.PI / NT)); }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, m = mag[i]; if (m < thr) continue;
      let th = Math.atan2(gy[i], gx[i]); if (th < 0) th += Math.PI; if (th >= Math.PI) th -= Math.PI;
      const t0 = Math.round(th * NT / Math.PI);
      for (let dt = -3; dt <= 3; dt++) { const t = (t0 + dt + NT) % NT, r = Math.round(x * cs[t] + y * sn[t]) + diag; acc[t * NR + r] += 1; }
    }
    // Les droites les plus marquées (maximum local), 40 au plus
    const peaks = [], minV = Math.max(15, Math.min(W, H) * 0.12);
    for (let t = 0; t < NT; t++) for (let r = 2; r < NR - 2; r++) {
      const v = acc[t * NR + r]; if (v < minV) continue; let mx = true;
      for (let dt = -3; dt <= 3 && mx; dt++) for (let dr = -4; dr <= 4; dr++) { if (!dt && !dr) continue; const tt = t + dt, rr = r + dr; if (tt < 0 || tt >= NT || rr < 0 || rr >= NR) continue; const w = acc[tt * NR + rr]; if (w > v || (w === v && (dt < 0 || (!dt && dr < 0)))) { mx = false; break; } }
      if (mx) peaks.push({ t, r: r - diag, v });
    }
    peaks.sort((a, b) => b.v - a.v); const Lp = peaks.slice(0, 40).map(p => ({ ...p, th: p.t * Math.PI / NT }));
    const cross = (a, b) => { const c1 = Math.cos(a.th), s1 = Math.sin(a.th), c2 = Math.cos(b.th), s2 = Math.sin(b.th), den = c1 * s2 - s1 * c2; if (Math.abs(den) < 1e-3) return null; return [(a.r * s2 - b.r * s1) / den, (c1 * b.r - c2 * a.r) / den]; };
    const angD = (a, b) => { let d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d); };
    // Paires de droites presque parallèles et assez écartées
    const pairs = []; for (let i = 0; i < Lp.length; i++) for (let j = i + 1; j < Lp.length; j++) {
      const a = Lp[i], b = Lp[j]; if (angD(a.th, b.th) > 6 * Math.PI / 180) continue;
      const rb = Math.abs(a.th - b.th) > Math.PI / 2 ? -b.r : b.r; if (Math.abs(a.r - rb) < Math.min(W, H) * 0.12) continue;
      pairs.push([a, b]);
    }
    let best = null; const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), cands = [];
    for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
      const [a1, a2] = pairs[i], [b1, b2] = pairs[j]; if (Math.abs(angD(a1.th, b1.th) - Math.PI / 2) > 10 * Math.PI / 180) continue;
      const P0 = [cross(a1, b1), cross(b1, a2), cross(a2, b2), cross(b2, a1)]; if (P0.some(p => !p)) continue;
      if (!P0.every(([x, y]) => x > -W * 0.03 && y > -H * 0.03 && x < W * 1.03 && y < H * 1.03)) continue;
      // Coins dans l'ordre des aiguilles d'une montre, autour du centre
      const cx = P0.reduce((s, p) => s + p[0], 0) / 4, cy = P0.reduce((s, p) => s + p[1], 0) / 4;
      const P = P0.slice().sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
      const s0 = (len(P[0], P[1]) + len(P[2], P[3])) / 2, s1 = (len(P[1], P[2]) + len(P[3], P[0])) / 2, ratio = Math.max(s0, s1) / Math.min(s0, s1);
      if (ratio < RATIO * 0.82 || ratio > Math.min(RATIO * 1.22, 1.72) || s0 * s1 < W * H * 0.04) continue; // 1,72 : pas un cadre vidéo 16:9 (Mode Live)
      const c = quadCover(E, P); if (c.min < 0.45) continue;
      const score = c.min * 0.6 + c.mean * 0.4; const la = len(P0[3], P0[0]) + len(P0[1], P0[2]), lb = len(P0[0], P0[1]) + len(P0[2], P0[3]);
      cands.push({ P, score, area: s0 * s1, sh: la < lb ? pairs[i] : pairs[j], lg: la < lb ? pairs[j] : pairs[i] });
      if (!best || score > best.score) best = cands[cands.length - 1];
    }
    if (!best) return null;
    // Une demi-carte (coupée au niveau du texte) a aussi le format carte, et le bord jaune intérieur aussi : tant qu'un
    // rectangle plus grand garde deux côtés opposés du rectangle retenu (mêmes droites) et suit aussi bien ses bords, on l'agrandit.
    const same = (l, m) => angD(l.th, m.th) < 2.5 * Math.PI / 180 && Math.abs(l.r - (Math.abs(l.th - m.th) > Math.PI / 2 ? -m.r : m.r)) < 5;
    // B prolonge A en carte entière : les petits côtés de A (deux bords longs de la carte) sont les grands côtés de B
    const share = (A, B) => { const [l1, l2] = A.sh, [m1, m2] = B.lg; return (same(l1, m1) && same(l2, m2)) || (same(l1, m2) && same(l2, m1)); };
    const top = cands.filter(c => c.score >= best.score - 0.02).sort((a, b) => b.area - a.area); let pick = top[0];
    for (const c of cands) if (c.area > pick.area * 1.5 && c.area < pick.area * 2.6 && c.score >= best.score * 0.85 && share(pick, c)) pick = c;
    // Le bord intérieur du cadre jaune (jaune → illustration) est souvent plus net que le bord de la carte sur un fond clair :
    // un rectangle un peu plus grand, centré pareil et de même angle, qui suit lui aussi ses bords, est le vrai bord de la carte.
    const ctr = c => [c.P.reduce((t, p) => t + p[0], 0) / 4, c.P.reduce((t, p) => t + p[1], 0) / 4], ang = c => Math.atan2(c.P[1][1] - c.P[0][1], c.P[1][0] - c.P[0][0]);
    const encl = cands.filter(c => { const a = ctr(c), b = ctr(pick); let da = Math.abs(ang(c) - ang(pick)) % (Math.PI / 2); da = Math.min(da, Math.PI / 2 - da);
      return c.area > pick.area * 1.08 && c.area < pick.area * 1.5 && c.score >= best.score * 0.75 && da < 3 * Math.PI / 180 && Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.sqrt(pick.area) * 0.06
        && (c.area < pick.area * 1.25 || bandeUnie(img, pick.P, c.P, E)); }); // au-delà, seulement si l'entre-deux est une bordure imprimée (sinon c'est une toploader)
    if (encl.length) pick = encl.sort((a, b) => b.score - a.score || b.area - a.area)[0];
    // Carte dans une toploader (13/12/2026, vraies photos : Lugia, Dracaufeu, dos en toploader dans la main) : la toploader
    // (76 × 101 mm) et la carte (63 × 88) sont deux rectangles au format carte, emboîtés, qui suivent aussi bien leurs bords ; le plus
    // grand gagnait. La carte est le rectangle de même angle, tout entier dedans, 1,3 à 1,7 fois plus petit (le cadre imprimé d'une
    // carte nue, lui, n'est que 1,2 fois plus petit) et centré en largeur (le plastique la serre des deux côtés).
    const dedans = (c, o) => { const C = ctr(c); let da = Math.abs(ang(c) - ang(o)) % (Math.PI / 2); da = Math.min(da, Math.PI / 2 - da); if (da > 4 * Math.PI / 180) return false;
      const sg = o.P.map((p, i) => { const q = o.P[(i + 1) % 4]; return (q[0] - p[0]) * (C[1] - p[1]) - (q[1] - p[1]) * (C[0] - p[0]); });
      if (!(sg.every(v => v > 0) || sg.every(v => v < 0))) return false;
      // tous les coins de c dans o (un peu de marge pour le trait)
      return c.P.every(([x, y]) => { const z = o.P.map((p, i) => { const q = o.P[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / l; }); return z.every(v => v * Math.sign(sg[0]) > -2); }); };
    const largeur = c => Math.min(len(c.P[0], c.P[1]), len(c.P[1], c.P[2])), axeL = c => { const [a, b] = len(c.P[0], c.P[1]) < len(c.P[1], c.P[2]) ? [c.P[0], c.P[1]] : [c.P[1], c.P[2]]; const l = len(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    // Un rectangle extérieur aux coins arrondis (au moins 2, aucun carré) est déjà la carte, ou sa pochette : on ne cherche rien dedans
    const S0 = pix(img), k0 = S0.w / W, arO = coinsArrondis(S0, pick.P.map(([x, y]) => [x * k0, y * k0])), dejaUneCarte = arO.filter(v => v === 1).length >= 2 && !arO.includes(0);
    const carteDedans = dejaUneCarte ? [] : cands.filter(c => { if (c.area * 1.3 > pick.area || c.area * 1.7 < pick.area || c.score < best.score * 0.85 || !dedans(c, pick)) return false;
      // Dans le même sens que la toploader (29/12/2026, Noctali VMAX sur fond noir) : un morceau du dessin plus large que haut
      // passait pour une carte couchée dans une toploader debout, et la carte s'affichait tournée d'un quart de tour
      const ax = axeL(c), ao = axeL(pick); if (Math.abs(ax[0] * ao[0] + ax[1] * ao[1]) < 0.9) return false;
      // plus étroite ET moins haute : un rectangle qui garde les bords gauche et droit de la carte (bande du nom → texte) n'est pas une carte dedans
      const hauteur = o => Math.max(len(o.P[0], o.P[1]), len(o.P[1], o.P[2])), rl = largeur(pick) / largeur(c), rh = hauteur(pick) / hauteur(c);
      if (rl < 1.16 || rl > 1.35 || rh < 1.04 || rh > 1.35) return false; // toploader : 76 / 63 = 1,21 en largeur ; pochette de couleur → cadre imprimé : 1,16
      const u = axeL(pick), a = ctr(c), b = ctr(pick); if (Math.abs((a[0] - b[0]) * u[0] + (a[1] - b[1]) * u[1]) >= largeur(pick) * 0.05) return false;
      // Entre les deux : la bordure imprimée d'une carte nue est d'une seule couleur tout autour (jaune, argent, bleu du dos) ;
      // à travers le plastique d'une toploader, on voit la main, la table, des reflets : des couleurs qui changent.
      if (bandeUnie(img, c.P, pick.P, E)) return false;
      // Bordure vive d'une autre couleur que la table (31/12/2026, Dracaufeu McDonald's posé sur du bois : le bord jaune passait pour une
      // toploader, parce que le rectangle du dedans s'arrêtait plus haut que le cadre) : le grand rectangle est déjà la carte
      const part = o => o.P.map(([x, y]) => [x / W, y / H]); return !bordureCouleur(part(pick), part(c), img); });
    if (carteDedans.length) pick = { ...carteDedans.sort((a, b) => b.score - a.score || b.area - a.area)[0], dans: true, hors: pick.P };
    // Chaque côté est poussé vers l'extérieur tant qu'un bord parallèle bien suivi s'y trouve (jusqu'à 9 % de la largeur) :
    // sur fond clair, le bord jaune → illustration ressort mieux que le bord de la carte, juste à côté.
    // Rectangle qui n'a pas le format carte (Méga-Dracaufeu EX du 06/12/2026 : bande entre le cartouche du nom et l'attaque,
    // prise pour une carte couchée) : on suit ses deux côtés qui sont des bords de la carte jusqu'au bout, et on garde la carte entière.
    const rat = Q => { const a = (len(Q[0], Q[1]) + len(Q[2], Q[3])) / 2, b = (len(Q[1], Q[2]) + len(Q[3], Q[0])) / 2; return Math.max(a, b) / Math.min(a, b); };
    // Tranche d'une carte couchée (illustration au format carte) : la carte entière le long de ses deux bords, même coupée par la photo
    const pr0 = Math.abs(rat(pick.P) / RATIO - 1) > 0.06 ? prolonger(E, pick.P) : null; // pas au format carte : prolonger d'abord (Méga-Dracaufeu)
    const tr = !pick.dans && !pr0 && Math.abs(rat(pick.P) / RATIO - 1) <= 0.06 && trancheCarte(E, pick.P); // seulement un rectangle au format carte
    if (tr && tr.rejet) return null; // mieux vaut « Carte pas repérée » qu'un cadre posé en travers de la carte
    if (tr) { let Q = tr.Q; if (len(Q[0], Q[1]) > len(Q[1], Q[2])) Q = [Q[1], Q[2], Q[3], Q[0]]; if ((Q[0][1] + Q[1][1]) > (Q[2][1] + Q[3][1])) Q = [Q[2], Q[3], Q[0], Q[1]];
      return { q: Q.map(([x, y]) => [x / W, y / H]), score: pick.score, dans: false, coupee: tr.coupee }; }
    if (pr0) pick = { ...pick, P: pr0 };
    let P = pick.dans ? pick.P : expandOut(E, pick.P);
    // Premier coin = en haut à gauche de la carte debout : le côté du haut est un petit côté
 if (len(P[0], P[1]) > len(P[1], P[2])) P = [P[1], P[2], P[3], P[0]];
    // des deux petits côtés, celui du haut est le plus haut sur la photo
    if ((P[0][1] + P[1][1]) > (P[2][1] + P[3][1])) P = [P[2], P[3], P[0], P[1]];
    return { q: P.map(([x, y]) => [x / W, y / H]), score: pick.score, dans: !!pick.dans, hors: pick.hors && pick.hors.map(([x, y]) => [x / W, y / H]) };
  }

  // La bande entre un rectangle intérieur I et un rectangle extérieur O (coins en px de la carte des contours E) est-elle d'une seule couleur ?
  function bandeUnie(img, I, O, E) {
    const S = pix(img), k = S.w / E.W, v = [];
    for (let i = 0; i < 4; i++) for (let u = 0.15; u <= 0.851; u += 0.05) {
      const a = [I[i][0] + (I[(i + 1) % 4][0] - I[i][0]) * u, I[i][1] + (I[(i + 1) % 4][1] - I[i][1]) * u], b = [O[i][0] + (O[(i + 1) % 4][0] - O[i][0]) * u, O[i][1] + (O[(i + 1) % 4][1] - O[i][1]) * u];
      // au milieu de la bande, en face du même point des deux côtés (les coins des deux rectangles sont dans le même ordre)
      const c = coul(S, (a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k); if (c) v.push(c);
    }
    if (v.length < 20) return false;
    const med = [0, 1, 2].map(j => v.map(c => c[j]).sort((x, y) => x - y)[v.length >> 1]), d = v.map(c => dc(c, med)).sort((x, y) => x - y);
    return d[Math.floor(d.length * 0.75)] < 60;
  }
  /* ---------- Perspective : homographie et rééchantillonnage ---------- */
  // Matrice qui envoie les 4 points a[i] sur b[i] (résolution d'un système 8×8)
  function homography(a, b) {
    const M = [], v = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = a[i], [u, w] = b[i];
      M.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); v.push(u);
      M.push([0, 0, 0, x, y, 1, -w * x, -w * y]); v.push(w);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; [v[c], v[p]] = [v[p], v[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k < 8; k++) M[r][k] -= f * M[c][k]; v[r] -= f * v[c]; }
    }
    const h = v.map((x, i) => x / M[i][i]); h.push(1); return h;
  }
  const warp = (img, q, margin = MARGIN, maxW = 900) => mettreAPlat(img, q, margin, maxW).url;
  // { url, r } : r = où est la carte dans l'image rendue ([gauche, haut, droite, bas], de 0 à 1)
  function mettreAPlat(img, q, margin, maxW) {
    const len0 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), Q0 = q.map(([x, y]) => [x * img.naturalWidth, y * img.naturalHeight]);
    const cw0 = Math.max(len0(Q0[0], Q0[1]), len0(Q0[3], Q0[2])), red = Math.min(1, maxW * 1.25 / Math.max(1, cw0), Math.sqrt(MAX_PX / (img.naturalWidth * img.naturalHeight)));
    const sw = Math.max(1, Math.round(img.naturalWidth * red)), sh = Math.max(1, Math.round(img.naturalHeight * red));
    const s = document.createElement('canvas'); s.width = sw; s.height = sh; const sg = s.getContext('2d'); sg.drawImage(img, 0, 0, sw, sh);
    const sd = sg.getImageData(0, 0, sw, sh).data;
    // Taille de sortie : largeur de la carte ≈ largeur mesurée sur la photo (au plus maxW : 900 px par défaut, 1 600 px pour le centrage
    // et le scan, qui relit le numéro en 1 600 px). Jamais agrandie : une petite photo reste à sa taille.
    const P = q.map(([x, y]) => [x * sw, y * sh]);
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const cw = Math.min(maxW, Math.max(300, Math.round((len(P[0], P[1]) + len(P[3], P[2])) / 2)));
    const ch = Math.round(cw * RATIO), mx = Math.round(cw * margin), W = cw + 2 * mx, H = ch + 2 * mx;
    const dst = [[mx, mx], [mx + cw, mx], [mx + cw, mx + ch], [mx, mx + ch]];
    const h = homography(dst, P); // de l'image redressée vers la photo
    const out = new ImageData(W, H), o = out.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const z = h[6] * x + h[7] * y + 1, X = (h[0] * x + h[1] * y + h[2]) / z, Y = (h[3] * x + h[4] * y + h[5]) / z;
      const j = (y * W + x) * 4;
      if (X < 0 || Y < 0 || X >= sw - 1 || Y >= sh - 1) { o[j] = o[j + 1] = o[j + 2] = 0; o[j + 3] = 255; continue; }
      const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, i0 = (y0 * sw + x0) * 4, i1 = i0 + sw * 4;
      for (let k = 0; k < 3; k++) o[j + k] = (sd[i0 + k] * (1 - fx) + sd[i0 + 4 + k] * fx) * (1 - fy) + (sd[i1 + k] * (1 - fx) + sd[i1 + 4 + k] * fx) * fy;
      o[j + 3] = 255;
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(out, 0, 0);
    return { url: c.toDataURL('image/jpeg', 0.92), r: [mx / W, mx / H, (mx + cw) / W, (mx + ch) / H] };
  }

  /* Coins connus à 1 ou 2 % près (signature.js, lus sur une petite image) : chaque côté est posé sur le bord le plus net à moins de
     2 % de lui. La carte est lue à plat en 360 px, 40 points par côté. 01/01/2027 : sans cela, des numéros n'étaient plus lus. */
  function serrer(im, q) {
    const W = 360, m = 21.6, H = Math.round(W * RATIO), R = 8, n = 40, l = R * 2 + 5;
    const red = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), sw = Math.round(im.naturalWidth * red), sh = Math.round(im.naturalHeight * red);
    const c = document.createElement('canvas'); c.width = sw; c.height = sh; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, sw, sh);
    const sd = g.getImageData(0, 0, sw, sh).data, D = [[m, m], [W - m, m], [W - m, H - m], [m, H - m]], h = homography(D, q.map(([x, y]) => [x * sw, y * sh]));
    const la = (x, y) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
    const lignes = D.map((A, s) => {
      const B = D[(s + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], no = [-u[1], u[0]], G = new Float32Array(n * (l - 3)), P = new Float32Array(l * 3);
      for (let i = 0; i < n; i++) {
        const t = 0.07 + 0.86 * i / (n - 1), x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
        for (let j = 0; j < l; j++) {
          const [X, Y] = la(x + no[0] * (j - R - 2), y + no[1] * (j - R - 2)), X0 = Math.max(0, Math.min(sw - 2, X - 0.5)), Y0 = Math.max(0, Math.min(sh - 2, Y - 0.5)), a = X0 | 0, b = Y0 | 0, fx = X0 - a, fy = Y0 - b, k0 = (b * sw + a) * 4;
          for (let k = 0; k < 3; k++) P[j * 3 + k] = (sd[k0 + k] * (1 - fx) + sd[k0 + 4 + k] * fx) * (1 - fy) + (sd[k0 + sw * 4 + k] * (1 - fx) + sd[k0 + sw * 4 + 4 + k] * fx) * fy;
        }
        for (let j = 0; j < l - 3; j++) { let e = 0; for (let k = 0; k < 3; k++) e += Math.abs(P[j * 3 + 9 + k] + P[j * 3 + 6 + k] - P[j * 3 + 3 + k] - P[j * 3 + k]); G[i * (l - 3) + j] = Math.min(160, e); }
      }
      let mieux = -1, da = 0, db = 0; // le côté peut pencher : un écart à chaque bout
      for (let a = -R; a <= R; a++) for (let b = Math.max(-R, a - R); b <= Math.min(R, a + R); b++) {
        let e = 0; for (let i = 0; i < n; i++) e += G[i * (l - 3) + Math.min(l - 4, Math.round(a + (b - a) * i / (n - 1) + R + 0.5))];
        e *= 1 - 0.125 * (Math.abs(a) + Math.abs(b)) / R; if (e > mieux) { mieux = e; da = a; db = b; }
      }
      return [[A[0] + no[0] * da, A[1] + no[1] * da], [B[0] + no[0] * db, B[1] + no[1] * db]];
    });
    const X = (a, b) => a[0] * b[1] - a[1] * b[0], croise = ([p, a], [c, d]) => { const r = [a[0] - p[0], a[1] - p[1]], e = [d[0] - c[0], d[1] - c[1]], t = X([c[0] - p[0], c[1] - p[1]], e) / X(r, e); return [p[0] + r[0] * t, p[1] + r[1] * t]; };
    return lignes.map((L, i) => { const [x, y] = la(...croise(lignes[(i + 3) % 4], L)); return [x / sw, y / sh]; });
  }

  // La collection s'en sert pour la photo d'un exemplaire (collection.js) : mêmes coins, même remise à plat, sans fond autour.
  /* Tracé du contour avec les angles arrondis d'une vraie carte (24/12/2026) : dessin seulement, les 4 coins de la mesure ne bougent pas.
     L'arrondi (3 mm environ) est pris en part de chaque côté, il suit donc la carte même de biais. */
  function traceCarte(P) {
    const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], n = p => p.map(v => +v.toFixed(2)).join(' '), L = 0.05, H = 0.036;
    return P.map((p, i) => { const h = i % 2; return `${i ? 'L' : 'M'}${n(at(p, P[(i + 3) % 4], h ? L : H))}Q${n(p)} ${n(at(p, P[(i + 1) % 4], h ? H : L))}`; }).join('') + 'Z';
  }
  // dansBoitier, lisere et avantLisere : pour les bancs d'essai
  window.CallItRedresse = { traceCarte, entreQuestion: () => entreQuestion(), detectCorners, warp, findCard, dansBoitier: (img, q, dbg) => dansBoitier(img, q, dbg), versCarte: (q, dbg, im) => versCarte(q, dbg, im), lisere: (q, dbg) => lisereYgo(q || RD.avLis, dbg), avantLisere: () => RD.avLis || null, recadrer: () => snapAnywhere() };

  /* ---------- Chargement de la photo : on passe d'abord par les coins ---------- */
  // Photo illisible (format HEIC sur ordinateur, fichier abîmé…) : on le dit au lieu de ne rien faire
  const loadFail = () => { if (typeof CTR !== 'undefined' && CTR.rec && CTR.rec.debut) { CTR.rec = null; render(); } if (typeof toast === 'function') toast(T('Cette photo ne s’ouvre pas. Reprends-la, ou choisis une photo JPEG ou PNG.')); };
  // Très grandes photos (24 ou 48 Mpx) : l'iPhone refuse les images de plus de 16 Mpx dans un canvas. On les réduit
  // à 12 Mpx au chargement (la carte garde bien plus que les 2 576 px envoyés à l'analyse complète).
  const MAX_PX = 12e6;
  const pause = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  function shrink(img, src, done) {
    const W = img.naturalWidth, H = img.naturalHeight;
    if (W * H <= MAX_PX) { done(img, src); return; }
    try {
      const k = Math.sqrt(MAX_PX / (W * H)), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', 0.92), im2 = new Image();
      im2.onload = () => done(im2, url); im2.onerror = () => done(img, src); im2.src = url;
    } catch (e) { done(img, src); }
  }
  /* « Analyser la carte » : une nouvelle photo du recto, c'est une nouvelle analyse. Le verso d'avant (et son calage) est oublié,
     sinon il revenait tout seul à l'étape Verso (vu le 28/11/2026). Pareil dans « Mesurer le centrage » depuis le 29/11/2026. */
  function nouveauRecto() {
    if (CTR.side !== 'recto') return;
    delete CTR.faces.verso; delete RDF.verso;
    // Sans carte dans l'adresse, l'ancienne carte (son nom, sa cote) ne suit pas la nouvelle photo
    if (!/[?&]carte=/.test(ADR.hash)) CTR.key = '';
    try { idbDo('readwrite', st => st.delete('work')).catch(() => {}); } catch (e) { /* stockage indisponible */ }
  }
  window.ctrLoad = function (file) { // appelée par app/, annonce-photos.js, reponse-express.js et les applis des stores
    const r = new FileReader();
    r.onerror = loadFail;
    r.onload = () => { const img0 = new Image(); img0.onerror = loadFail; img0.onload = () => shrink(img0, r.result, (img, src) => { try {
      // Photo d'un dos posée sur le recto : elle va au verso toute seule (17/12/2026, dos.js) ; « C'est le recto » la remet
      RD.dosVu = null; RD.doute = null; if (CTR.side === 'recto' && !RD.sansDos && window.CallItDos && CallItDos.estDos(img)) { ctrFace('verso'); RD.dosVu = file; }
      RDT++; RD.sansDos = false; nouveauRecto(); UNDO.m = []; UNDO.c = []; RD.back = false; CTR.img = null; CTR.L = null; const c = ouvre(img, src, file); BRUTS.set(file, c); CTR.ia = null; RD.open = true; render(); window.scrollTo(0, 0);
      if (CTR.side === 'verso') setTimeout(() => { parDos().catch(() => {}).then(() => setTimeout(douteDos, 60)); }, 30); else setTimeout(() => { remetDroite(file).catch(() => {}); }, 30); // dos d'Europe : cadre sur son bord bleu (18/12/2026)
    } catch (e) { loadFail(); } }); img0.src = r.result; };
    r.readAsDataURL(file);
  };
  // Photo posée dans le calage, cadre sur la carte
  function ouvre(img, src, file) {
    const det = detectCorners(img); RD.src = src; RD.fich = { de: src, f: file }; RD.img = img; RD.lock = new Set(); RD.sel = 0; RD.q = det.q; RD.auto = det.ok; RD.soucis = []; RD.reperage = null; const ok = frameFrom(det.q, det.ok); RD.h0 = FR.h;
    return brut(ok, det, frameCorners().map(([x, y]) => [x / img.naturalWidth, y / img.naturalHeight]), img.naturalWidth, img.naturalHeight);
  }
  // Une autre photo qu'un dos posée au verso (31/12/2026) : dit sur la photo, comme au Scanner (la carte seule, remise droite) ; rien n'est bloqué
  function douteDos() {
    const src = RD.src, D = window.CallItDos, ici = () => RD.open && RD.src === src && CTR.side === 'verso'; if (!D || GAME !== 'pkm' || !ici() || D.estDos(RD.img)) return;
    const im = new Image(); im.onload = () => { if (ici() && !D.estDos(im)) { RD.doute = src; if (RD.main) return; RD.vient = true; render(); RD.vient = false; } }; im.src = warp(RD.img, RD.q, 0, 400);
  }
  // Centrage : la carte redressée garde jusqu'à 1 600 px de large (900 avant le 28/11/2026). L'Analyse complète lit alors
  // les coins, les bords et la surface dans une photo de téléphone presque deux fois plus fine (l'IA lit jusqu'à 3,75 Mpx).
  const CTR_W = 1600;
  // Photo d'origine de chaque photo redressée (23/12/2026), pour « Montrer la photo originale » sur la page du lien. Rangée par
  // photo redressée, jamais par face : la photo d'une autre carte ne peut pas être envoyée par erreur.
  const ORIG = new Map();
  const rdFichier = () => RD.fich && RD.fich.de === RD.src && estBlob(RD.fich.f) ? RD.fich.f : null; // le fichier de la photo en cours
  function origNote(url, src) { if (!url || !src) return; ORIG.delete(url); ORIG.set(url, src); if (ORIG.size > 6) ORIG.delete(ORIG.keys().next().value); }
  /* L'Analyse découpe ses gros plans dans la photo d'origine (31/12/2026 : « si quelqu'un nous envoie en qualité, autant l'utiliser,
     zoomer » ; gros-plans.js). La carte à plat reste à 1 600 px : c'est elle qu'on voit et qu'on mesure, et le calage reste rapide.
     FIN : image à plat -> { f ou src : la photo d'où elle vient (son fichier, sinon son adresse), q : coins de la carte dans cette photo,
     r : place de la carte sur l'image à plat }. DE : image faite par l'appli (réduite, ou tournée de n quarts de tour dans le sens des
     aiguilles) -> { f, n }, celle d'avant. Tout s'oublie avec la page, sauf q et r, gardés avec le travail en cours (save). */
  const FIN = new Map(), DE = new Map(), DEF = new WeakMap(), TOUT = { q: [[0, 0], [1, 0], [1, 1], [0, 1]], r: [0, 0, 1, 1] };
  function noteFin(url, o) {
    FIN.delete(url); FIN.set(url, o); const ici = [url, CTR.img, ...Object.values(CTR.faces || {}).map(f => f && f.img)];
    if (FIN.size > 24) FIN.delete([...FIN.keys()].find(k => !ici.includes(k)));
  }
  function vientDe(x, f, n = 0) { if (typeof x !== 'string') { DEF.set(x, { f, n }); return; } DE.delete(x); DE.set(x, { f, n }); if (DE.size > 10) DE.delete(DE.keys().next().value); }
  function racine(x) { let n = 0; for (let d; (d = typeof x === 'string' ? DE.get(x) : x && DEF.get(x)); x = d.f) n = (n + d.n) % 4; return { f: x, n }; }
  // La photo la plus fine que l'on ait pour une image à plat : { im, de (son fichier ou son adresse), q, r }, ou null (elle-même). Fichier disparu : la photo gardée par l'appli
  async function finesse(url) {
    const o = FIN.get(url) || { src: url, ...TOUT }, garde = o.src || ORIG.get(url), { f, n } = racine(o.f || garde);
    for (const [x, k] of [[f, n], [garde, 0]]) {
      if (!x || x === url) continue;
      try { const im = await (estBlob(x) ? chargeFichier(x) : chargeImg(x)); let q = o.q; for (let i = 0; i < k; i++) q = q.map(([X, Y]) => [Y, 1 - X]); return { im, de: x, q, r: o.r }; } catch (e) { /* illisible */ }
    }
    return null;
  }
  // Une face à mesurer et à analyser : à plat pour l'écran, avec la note de sa photo d'origine (f : son fichier, src : son adresse)
  function aPlatFace(img, q, src, f) { const p = mettreAPlat(img, q, MARGIN, CTR_W); noteFin(p.url, { f, src: f ? null : src, q: q.map(z => z.slice()), r: p.r }); return p.url; }
  function apply(straighten, fin) {
    if (straighten && CTR.side === 'verso' && (RD.auto || RD.main)) { const q = dosDebout(RD.img, RD.q); if (q !== RD.q) { frameFromQuad(q); RD.q = q; } }
    const url = straighten ? aPlatFace(RD.img, RD.q, RD.src, rdFichier()) : RD.src; origNote(url, RD.src); if (!straighten && rdFichier()) vientDe(url, rdFichier()); // gardée telle quelle : son fichier est peut-être plus fin
    const img = new Image();
    // Retour au calage : on garde les traits seulement si les coins n'ont pas bougé. Sinon la carte redressée n'est plus la
    // même et les anciens traits tombaient à côté (Noctali du 29/11/2026 : coins replacés, traits de l'ancien calage).
    const memeQ = RD.qBack && RD.q && RD.q.every((p, i) => Math.abs(p[0] - RD.qBack[i][0]) < 0.002 && Math.abs(p[1] - RD.qBack[i][1]) < 0.002);
    const keep = RD.back && memeQ && CTR.L ? CTR.L.slice() : null; RD.back = false;
    // Image partagée : « Photo redressée automatiquement » seulement si les coins ont été trouvés par l'appli (RD.auto)
    if (straighten) (CTR.redr = CTR.redr || {})[url] = RD.auto && !RD.main ? 'auto' : 'main';
    // Contour posé par bordsDessin : il est déjà sur le bord de la carte. Le chercher encore, c'était retomber sur l'ombre ou le plastique à côté
    const fins = straighten && RD.fin && RD.fin.src === RD.src && RD.q.every(p => RD.fin.q.some(z => Math.abs(p[0] - z[0]) < 0.0005 && Math.abs(p[1] - z[1]) < 0.0005));
    const img0 = CTR.img; // traits réglés à la main avant ce calage : ils le restent (ctrTouche)
    const face0 = CTR.side; // la face en cours peut changer pendant le chargement : la photo redressée ne va jamais sur l'autre face (16/12/2026)
    img.onload = () => { if (CTR.side !== face0) { if (fin) fin(); return; } CTR.img = url; if (fins) { if (SURS.size > 12) SURS.clear(); SURS.add(url); } CTR.asp = img.naturalWidth / img.naturalHeight; if (keep) { if (typeof ctrTouche === 'function' && ctrTouche(img0, keep)) ctrAuto(url, []); CTR.L = keep; } else { try { const mx = MARGIN / (1 + 2 * MARGIN) * 100, my = MARGIN / (RATIO + 2 * MARGIN) * 100; CTR.L = ctrDetect(img, straighten ? { x: mx, y: my, bords: fins ? [mx, 0, 0, 100 - mx, my, 0, 0, 100 - my] : null } : null);
        if (fins && RD.fin.cadre) { // cadre imprimé retrouvé avec le dessin : photo → photo à plat (%)
          const h = homography(RD.q.map(([x, y]) => [x * 1000, y * 1000]), [[mx, my], [100 - mx, my], [100 - mx, 100 - my], [mx, 100 - my]]), C = RD.fin.cadre.map(([x, y]) => { x *= 1000; y *= 1000; const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; });
          CTR.L[1] = C[0][0]; CTR.L[2] = C[1][0]; CTR.L[5] = C[2][1]; CTR.L[6] = C[3][1]; }
      } catch (e) { CTR.L = [3, 8, 92, 97, 3, 8, 92, 97]; } ctrAuto(url, CTR.L); CTR.sel = 0; } RD.open = false; render(); saveSoon(); if (fin) fin(); };
    img.src = url;
  }

  /* ---------- Vue « Caler le cadre » ----------
     Une carte est toujours un rectangle aux mêmes proportions : on propose un cadre à ce format, calé
     automatiquement si possible, que l'on fait glisser (un doigt), agrandir et tourner (deux doigts) pour le
     poser sur la carte. Les 4 loupes montrent les coins de près ; boutons pour les derniers réglages fins. */
  const FR = { c: [0, 0], h: 0, a: 0, t: 0, s: 0, q: 1, w: 1 }; // centre (px de la photo), hauteur (px), angle (radians), inclinaison, hauteur relative
  // Coins du cadre sur la photo. t (inclinaison) et q (hauteur) servent quand la photo est prise de biais.
  const frameCorners = () => {
    const hw = FR.h / RATIO * (FR.w || 1) / 2, hh = FR.h * FR.q / 2, ca = Math.cos(FR.a), sa = Math.sin(FR.a), [cx, cy] = FR.c;
    const s = FR.s || 0;
    const D = FR.d || [[0, 0], [0, 0], [0, 0], [0, 0]]; // petits écarts propres à chaque coin (bords pas tout à fait parallèles)
    return [[-hw * (1 - FR.t), -hh * (1 + s)], [hw * (1 - FR.t), -hh * (1 - s)], [hw * (1 + FR.t), hh * (1 - s)], [-hw * (1 + FR.t), hh * (1 + s)]]
      .map(([x, y], i) => [x + D[i][0] * FR.h, y + D[i][1] * FR.h]).map(([x, y]) => [cx + ca * x - sa * y, cy + sa * x + ca * y]);
  };
  // Cadre posé sur 4 coins quelconques (photo penchée) : position, angle, taille et inclinaison dans les deux sens
  function frameFromQuad(q) {
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, P = q.map(([x, y]) => [x * W, y * H]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    FR.c = [P.reduce((t, p) => t + p[0], 0) / 4, P.reduce((t, p) => t + p[1], 0) / 4];
    FR.a = (Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) + Math.atan2(P[2][1] - P[3][1], P[2][0] - P[3][0])) / 2;
    let wt = len(P[0], P[1]), wb = len(P[3], P[2]), hl = len(P[0], P[3]), hr = len(P[1], P[2]);
    // Carte couchée sur la photo (06/12/2026, Méga-Dracaufeu) : le cadre tourne d'un quart de tour pour la prendre debout
    if (wt + wb > (hl + hr) * 1.15) { P.unshift(P.pop()); FR.a = (Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) + Math.atan2(P[2][1] - P[3][1], P[2][0] - P[3][0])) / 2; wt = len(P[0], P[1]); wb = len(P[3], P[2]); hl = len(P[0], P[3]); hr = len(P[1], P[2]); }
    const cl = v => Math.max(-0.4, Math.min(0.4, v));
    FR.t = cl((wb - wt) / (wb + wt)); FR.s = cl((hl - hr) / (hl + hr));
    FR.h = (wt + wb) / 2 * RATIO; FR.q = Math.max(0.5, Math.min(1.5, (hl + hr) / 2 / FR.h)); FR.w = 1;
    // Ce qui reste (un côté plus penché que l'autre…) : écart de chaque coin, pour que le cadre colle exactement aux 4 bords
    FR.d = null; const M = frameCorners(), ca = Math.cos(FR.a), sa = Math.sin(FR.a);
    FR.d = P.map((p, i) => { const dx = p[0] - M[i][0], dy = p[1] - M[i][1]; return [(ca * dx + sa * dy) / FR.h, (-sa * dx + ca * dy) / FR.h]; });
  }
  // « Coller aux bords » : autour du cadre posé à la main, on cherche le vrai bord de la carte de chaque côté
  // (changement de couleur le plus net), on y ajuste une droite, et les 4 croisements deviennent le cadre.
  let SNAP = null;
  // o (18/12/2026) : { dedans, dehors } en parts de la hauteur de la carte. Sans o, on cherche des deux côtés du cadre (3,5 %).
  function snapEdges(o) {
    const img = RD.img; if (!img) return null;
    if (!SNAP || SNAP.img !== img) { const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); SNAP = { img, k, w, h, d: g.getImageData(0, 0, w, h).data }; }
    const { k, w, h, d } = SNAP, C = frameCorners().map(([x, y]) => [x * k, y * k]);
    const px = (x, y) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); y = Math.max(0, Math.min(h - 1, Math.round(y))); const o = (y * w + x) * 4; return [d[o], d[o + 1], d[o + 2]]; };
    const lines = [];
    for (let s0 = 0; s0 < 4; s0++) {
      const A = C[s0], B = C[(s0 + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, ty = (B[1] - A[1]) / L, nx = ty, ny = -tx; // normale vers l'extérieur
      // Pour chaque point du côté : tous les sauts nets (le bord de la carte, mais aussi celui d'une pochette ou
      // le cadre imprimé). On garde ensuite la droite qui passe par le plus de points sur toute la longueur :
      // un mélange (pochette en haut, carte en bas) ne fait pas une droite et n'est donc jamais retenu.
      const R = Math.max(6, FR.h * k * 0.035), S = [];
      const r0 = o ? -Math.max(2, FR.h * k * o.dedans) : -R, r1 = o ? FR.h * k * o.dehors : R, pmax = o ? 0.03 : 0.08;
      for (let u = 0.12; u <= 0.881; u += 0.02) {
        const bx = A[0] + (B[0] - A[0]) * u, by = A[1] + (B[1] - A[1]) * u; let best = 0; const G = [];
        for (let r = r0; r <= r1; r += 0.5) { const a = px(bx + nx * (r - 1.5), by + ny * (r - 1.5)), b = px(bx + nx * (r + 1.5), by + ny * (r + 1.5)); const g2 = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); G.push([r, g2]); if (g2 > best) best = g2; }
        const cand = []; if (best > 40) for (let j = 1; j < G.length - 1; j++) if (G[j][1] >= best * 0.4 && G[j][1] >= G[j - 1][1] && G[j][1] >= G[j + 1][1]) cand.push([G[j][0], G[j][1] / best]);
        cand.sort((a, b) => b[1] - a[1]); cand.length = Math.min(cand.length, 6);
        S.push({ u: u * L, bx, by, cand });
      }
      const used = S.filter(x => x.cand.length); if (used.length < 8) return null;
      const tol = 1.5, fits = [];
      const ecart = Math.max(4, Math.floor(used.length / 3)); // deux points assez éloignés donnent la pente : 3 fois moins de paires
      for (let i = 0; i < used.length; i++) for (let j = i + ecart; j < used.length; j++) for (const [ri] of used[i].cand) for (const [rj] of used[j].cand) {
        const sl = (rj - ri) / (used[j].u - used[i].u); if (Math.abs(sl) > pmax) continue;
        // score : force des sauts que la droite traverse ; d : distance moyenne au cadre repéré
        let n = 0, dsum = 0; for (const x of used) { const e = ri + sl * (x.u - used[i].u); let w = 0; for (const [r, g3] of x.cand) if (Math.abs(r - e) <= tol && g3 > w) w = g3; n += w; dsum += Math.abs(e); }
        fits.push({ ri, sl, u0: used[i].u, n, d: dsum / used.length, m: ri + sl * ((used[0].u + used[used.length - 1].u) / 2 - used[i].u) });
      }
      if (!fits.length) return null;
      const nmax = fits.reduce((m, f) => Math.max(m, f.n), 0); if (nmax < Math.max(5, used.length * 0.3)) return null;
      // parmi les droites bien suivies (au moins la moitié du score de la meilleure), la plus proche du cadre repéré
      let fit = fits.filter(f => f.n >= nmax * 0.5).sort((a, b) => a.d - b.d)[0];
      // Recherche vers l'extérieur : ce choix dit QUEL bord (le premier au-delà du cadre) ; la droite gardée est ensuite la mieux
      // suivie de ce bord-là (même distance au milieu, à 3 px près), sinon une droite en biais, qui coupe le bord, pouvait passer
      if (o) fit = fits.filter(f => Math.abs(f.m - fit.m) <= 3).sort((a, b) => b.n - a.n)[0];
      const pts = []; for (const x of used) { const e = fit.ri + fit.sl * (x.u - fit.u0); let r0 = null; for (const [r] of x.cand) if (Math.abs(r - e) <= tol && (r0 == null || Math.abs(r - e) < Math.abs(r0 - e))) r0 = r; if (r0 != null) pts.push([x.bx + nx * r0, x.by + ny * r0]); }
      if (pts.length < 6) return null;
      let line; { const mx = pts.reduce((t, p) => t + p[0], 0) / pts.length, my = pts.reduce((t, p) => t + p[1], 0) / pts.length;
        let sxx = 0, sxy = 0, syy = 0; for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
        const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); line = { mx, my, dx: Math.cos(th), dy: Math.sin(th) }; }
      lines.push(line);
    }
    const X = (a, b) => { const den = a.dx * b.dy - a.dy * b.dx; if (Math.abs(den) < 1e-6) return null; const t = ((b.mx - a.mx) * b.dy - (b.my - a.my) * b.dx) / den; return [a.mx + a.dx * t, a.my + a.dy * t]; };
    const Q = [X(lines[3], lines[0]), X(lines[0], lines[1]), X(lines[1], lines[2]), X(lines[2], lines[3])];
    if (Q.some(q => !q)) return null;
    return Q.map(([x, y]) => [x / k / img.naturalWidth, y / k / img.naturalHeight]);
  }
  // Cadre au format carte, au milieu de la photo : la carte n'est pas repérée
  function cadreNeutre(W, H) { FR.t = 0; FR.s = 0; FR.q = 1; FR.w = 1; FR.d = null; FR.c = [W / 2, H / 2]; FR.h = Math.min(H * 0.75, W * 0.75 * RATIO); FR.a = 0; }
  // Pose le cadre sur la carte repérée. Si le repérage par la couleur ne suit pas les bords (fond à motif, capture d'écran…),
  // on cherche la carte par ses 4 bords droits. Renvoie true si la carte est vraiment repérée.
  function frameFrom(q, ok) {
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight;
    FR.t = 0; FR.s = 0; FR.q = 1; FR.w = 1; FR.d = null;
    const cov = ok ? frameCover(RD.img, q) : 0;
    // Un coin hors de la photo : le repérage a suivi un reflet ou le plastique d'une toploader, et le cadre penche
    // (Dracaufeu 1re édition du 29/11/2026, coin haut droit à -1,7 % : carte pas redressée, 58/42 · 36/64). On reprend
    // alors le rectangle au format carte, s'il est net.
    const dehors = ok && q.some(([x, y]) => x < -0.005 || x > 1.005 || y < -0.005 || y > 1.005);
    let hors = null; // la toploader (ou le boîtier) autour de la carte trouvée dedans
    if (cov < 0.6 || dehors) { const f = findCard(RD.img); if (f && (f.score > cov || dehors && f.score >= 0.9)) { q = f.q; ok = true; hors = f.hors; } }
    // Le cadre trouvé n'est qu'une moitié d'une carte couchée (même hauteur, deux fois moins large) : on prend la carte entière
    else if (ok) { const f = findCard(RD.img), aire = Q => { const Z = Q.map(([x, y]) => [x * W, y * H]); return Math.abs(Z.reduce((t, p, k) => { const n = Z[(k + 1) % 4]; return t + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2; };
      if (f && f.score >= 0.75) { const r = aire(f.q) / (aire(q) || 1), cx = q.reduce((t, p) => t + p[0], 0) / 4, cy = q.reduce((t, p) => t + p[1], 0) / 4, xs = f.q.map(p => p[0]), ys = f.q.map(p => p[1]);
        if (r > 1.5 && r < 2.6 && cx > Math.min(...xs) && cx < Math.max(...xs) && cy > Math.min(...ys) && cy < Math.max(...ys) && !(formatYgo(q) && !formatYgo(f.q))) q = f.q;
        // Le repérage par la couleur a pris la toploader, et la recherche par les bords a trouvé la carte dedans : on prend la carte
        else if (f.dans && r > 1 / 1.75 && r < 1 / 1.25 && !estCarte(q) && !formatYgo(q) && !bordureCouleur(q, f.q)) { const qx = q.map(p => p[0]), qy = q.map(p => p[1]);
          if (f.q.every(([x, y]) => x > Math.min(...qx) && x < Math.max(...qx) && y > Math.min(...qy) && y < Math.max(...qy))) q = f.q; } } }
    // Carte posée sur un carton ou dans une toploader : on prend la carte (coins arrondis) ; sinon, carte dans un boîtier gradé ?
    let carte = null; // la carte trouvée dans son fond : déjà calée sur son bord, le recalage fin pourrait repartir sur le fond
    // Rectangle emboîté dans un plus grand : si le grand est un boîtier gradé, sa carte se trouve comme avant (étiquette, fenêtre)
    // Yu-Gi-Oh! (29/12/2026) : un rectangle qui a déjà le format de la carte EST la carte, on ne cherche rien dedans (voir formatYgo).
    // Pour le grand rectangle d'une paire emboîtée, le format ne suffit pas (un boîtier Beckett vu de près fait −2,7 %) : il
    // faut aussi lire le liseré de la carte sur ses côtés.
    const nueHors = hors && formatYgo(hors) && lisereYgo(hors, 'lu'), bh = hors && !nueHors && dansBoitier(RD.img, hors);
    if (nueHors) q = hors;
    else if (bh) q = bh.q;
    else if (ok && !formatYgo(q)) { const v = versCarte(q); if (v) q = carte = v; else if (!dejaCarte(q)) { const b = dansBoitier(RD.img, q); if (b) q = b.q; } }
    RD.auto = ok; RD.main = false;
    if (!ok) { cadreNeutre(W, H); return false; }
    frameFromQuad(q); if (!carte) refineSnap(q);
    // Forme impossible pour une carte (13/12/2026) : on reprend le repérage sans le recalage fin, puis la carte trouvée par
    // ses 4 bords droits ; si rien n'a une forme de carte, cadre au format carte posé au même endroit, et la carte reste à caler.
    const fin = () => frameCorners().map(([x, y]) => [x / W, y / H]);
    if (!formeCarte(fin(), W, H)) {
      frameFromQuad(q);
      if (!formeCarte(fin(), W, H)) {
        const f = findCard(RD.img), v = f && (!formatYgo(f.q) && versCarte(f.q) || f.q);
        if (v && formeCarte(v, W, H)) frameFromQuad(v);
        else { frameFromQuad(q); FR.t = 0; FR.s = 0; FR.q = 1; FR.d = null; RD.auto = false; return false; }
      }
    }
    // Yu-Gi-Oh! : un côté posé sur le bord intérieur du liseré part sur son bord extérieur (le vrai bord de la carte)
    const av = fin(), lis = lisereYgo(av), lus = lusYgo; RD.avLis = av; if (lis) frameFromQuad(lis);
    const c = completerFormat(RD.img, fin(), lus); if (c) frameFromQuad(c);
    return true;
  }
  /* Cadre trop court pour une carte (16/12/2026, Dracaufeu Collection Classique 30 ans : la bande dorée du bas,
     holographique comme le reste de la bordure, n'était pas prise ; cadre arrêté sur le bas du texte, 0,746 au lieu de 0,716).
     Une carte fait toujours 63 × 88 mm : s'il manque plus de 2,5 % sur un sens, on cherche, en haut puis en bas (ou à gauche
     et à droite), un bord net à la place qui donne le bon format, et les deux côtés doivent continuer jusque-là. */
  // lus (Yu-Gi-Oh!) : les côtés dont le liseré vient d'être lu, [haut, droite, bas, gauche]. Ceux-là sont sur le bord de la carte :
  // on ne les rallonge pas (boîtier CGC du banc : le haut remonté de 2 mm, le format « manquait » de largeur et la droite, pourtant
  // lue sur son liseré, partait 7 mm plus loin sur le bord du boîtier).
  function completerFormat(img, q, lus) {
    const E = edgeMap(img), A = q.map(([x, y]) => [x * E.W, y * E.H]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w0 = (len(A[0], A[1]) + len(A[3], A[2])) / 2, h0 = (len(A[0], A[3]) + len(A[1], A[2])) / 2, debout = h0 >= w0, r = debout ? h0 / w0 : w0 / h0;
    const long = r < RATIO * 0.975; if (!long && !(r > RATIO * 1.025 && r < RATIO * 1.2)) return null;
    // On rallonge toujours P0→P3 (et P1→P2) : la hauteur de la carte si elle est trop courte, sinon sa largeur
    const tourne = debout !== long, P = tourne ? [A[1], A[2], A[3], A[0]] : A, T = long ? RATIO : 1 / RATIO;
    const larg = (len(P[0], P[1]) + len(P[3], P[2])) / 2, haut = (len(P[0], P[3]) + len(P[1], P[2])) / 2, D = larg * T - haut;
    if (!(D > 0)) return null;
    const u = (a, b) => { const l = len(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, uL = u(P[0], P[3]), uR = u(P[1], P[2]);
    const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
    let best = null;
    for (let f = 0.6; f <= 1.451; f += 0.05) {
      const k = f * D, bas = [P[0], P[1], add(P[2], uR, k), add(P[3], uL, k)], hautQ = [add(P[0], uL, -k), add(P[1], uR, -k), P[2], P[3]];
      // le nouveau côté doit suivre un bord net, et les deux côtés doivent continuer jusqu'à lui
      for (const [Q, cote, suit, s] of [[bas, sideCover(E, bas[2], bas[3]), Math.min(sideCover(E, P[2], bas[2]), sideCover(E, bas[3], P[3])), tourne ? 3 : 2],
        [hautQ, sideCover(E, hautQ[0], hautQ[1]), Math.min(sideCover(E, hautQ[1], P[1]), sideCover(E, P[0], hautQ[0])), tourne ? 1 : 0]]) {
        if (lus && lus[s]) continue;
        const ra = ((len(Q[0], Q[3]) + len(Q[1], Q[2])) / 2) / ((len(Q[0], Q[1]) + len(Q[3], Q[2])) / 2);
        if (Math.abs(ra / T - 1) > 0.03 || suit < 0.6) continue;
        const sc = cote + suit * 0.3; if (!best || sc > best.sc) best = { Q, sc, cote };
      }
    }
    if (!best || best.cote < 0.6) return null;
    const Q = tourne ? [best.Q[3], best.Q[0], best.Q[1], best.Q[2]] : best.Q, res = Q.map(([x, y]) => [x / E.W, y / E.H]);
    return formeCarte(res, img.naturalWidth, img.naturalHeight) ? res : null;
  }
  /* ---------- L'outil commun : la carte d'une photo, trouvée, remise droite et mise à plat (31/12/2026) ----------
     Avant, chaque écran choisissait lui-même son contour (quinze endroits), et une carte couchée ou à
     l'envers n'était remise droite qu'au Scanner. RÈGLE : un écran qui lit, mesure ou montre une carte prise en photo passe par
     carteDe ou aPlat, jamais par detectCorners ou findCard directement. Une amélioration du contour se fait dans frameFrom.
     Restent à part, exprès : l'image de la caméra en direct (photo-guidee.js, scan-continu.js : plusieurs lectures par seconde,
     detectCorners seul ; la photo prise ensuite passe par ici) et les photos à plusieurs cartes (page-grille.js, sport.js en lot).
     reperer : le contour d'une image par les bords, avec les mêmes règles que « Caler la carte », sans toucher au calage en cours. */
  function reperer(img) {
    const av = { img: RD.img, auto: RD.auto, main: RD.main, lis: RD.avLis, lus: lusYgo, fr: snapC() };
    try {
      const W = img.naturalWidth, H = img.naturalHeight, det = detectCorners(img); RD.img = img;
      return brut(frameFrom(det.q, det.ok), det, frameCorners().map(([x, y]) => [x / W, y / H]), W, H);
    } finally { RD.img = av.img; RD.auto = av.auto; RD.main = av.main; RD.avLis = av.lis; lusYgo = av.lus; for (const k in FR) delete FR[k]; Object.assign(FR, JSON.parse(av.fr)); }
  }
  // sur : trouvé aussi par la couleur du fond, pas seulement par des bords droits. coupee : la carte sort de la photo.
  function brut(ok, det, q, W, H) {
    let sur = ok && !!det.ok;
    // Carte trouvée trop courte (barre brillante prise pour le bas, empreinte.js allonge) : prolongée au format d'une carte
    if (!ok && det.ok && window.CallItEmpreinte && CallItEmpreinte.allonge) { const l = CallItEmpreinte.allonge(det.q, W, H); if (l !== det.q && l.every(([x, y]) => x > -0.015 && y > -0.015 && x < 1.015 && y < 1.015)) { q = l; ok = true; sur = false; } }
    return { q, ok, sur, coupee: ok && q.some(([x, y]) => x < -0.015 || y < -0.015 || x > 1.015 || y > 1.015) };
  }
  const BRUTS = new WeakMap(), CARTES = new WeakMap(); // un contour par photo : le dessin, le numéro, le tampon… lisent la même carte
  const chargeImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const estBlob = x => typeof Blob !== 'undefined' && x instanceof Blob;
  const chargeFichier = async f => { const u = URL.createObjectURL(f); try { return await chargeImg(u); } finally { URL.revokeObjectURL(u); } };
  // Photo (fichier, image, canvas ou adresse) en image de 12 Mpx au plus
  async function enImage(src) {
    let im = src;
    if (estBlob(src)) im = await chargeFichier(src);
    else if (typeof src === 'string') im = await chargeImg(src);
    else if (!src.naturalWidth) im = await chargeImg(src.toDataURL('image/jpeg', 0.95));
    const n = im.naturalWidth * im.naturalHeight; if (n <= MAX_PX) return im;
    const k = Math.sqrt(MAX_PX / n), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return chargeImg(c.toDataURL('image/jpeg', 0.92));
  }
  // Toujours cherché sur la photo entière (31/12/2026) : le dessin le cherchait à 1 200 px, le tampon à 1 600, et le premier arrivé
  // décidait pour tous. Sur 170 photos, la bonne carte arrive en tête 49 fois au lieu de 42 (100 photos à la réponse connue).
  async function contourBrut(src, im) { let c = estBlob(src) && BRUTS.get(src); if (!c) { c = reperer(im || await enImage(src)); if (estBlob(src)) BRUTS.set(src, c); } return c; }
  /* carteDe : { im, q, ok, sur, coupee, reconnu, approx }. q : coins dans le sens de la carte (haut gauche, haut droit, bas droit, bas
     gauche), même si elle est couchée ou à l'envers sur la photo : c'est son dessin qui dit le sens (empreinte.js sens).
     - reconnu : le contour montre bien une carte connue, debout ;
     - approx : carte retrouvée par son dessin seulement, contour juste à quelques % près : bon pour lire, pas pour mesurer ;
     - coupee : la carte sort de la photo, ou un côté est posé sur son bord sans que le dessin soit reconnu ;
     - contour couché sur la photo que le dessin ne reconnaît pas : refusé (ok false), c'est souvent un morceau d'une carte debout
       (31/12/2026, bas d'un Dracaufeu : 14/86 et « Note possible PSA 3 »).
     La forme seule décide, jamais les bordures : une moitié de LÉGENDE ou un quart de V-UNION est une carte entière.
     o.sens false : dos de carte, son sens se lit sur la Poké Ball (teteEnBas), pas sur un dessin. o.vite : pas de 2e recherche si le contour n'est pas reconnu (direct).
     o.dur : appelée (et attendue) juste avant cette 2e recherche, longue au téléphone : le scan lance alors la lecture du texte. */
  async function carteDe(src, o = {}) {
    const im = await enImage(src);
    if (src.callitQ) return { im, q: src.callitQ, ok: true, sur: true, coupee: false, reconnu: false, approx: false }; // coins validés par la personne
    const cle = (o.sens === false ? 's' : '') + (o.vite ? 'v' : '') + (typeof GAME !== 'undefined' ? GAME : ''), vus = estBlob(src) && (CARTES.get(src) || {});
    let p = vus && vus[cle]; if (!p) { p = sensDe(src, im, o); if (vus) { vus[cle] = p; CARTES.set(src, vus); } }
    return { im, ...await p };
  }
  /* Arrière photographié tête en bas : sur tous les dos Pokémon (Europe, Japon d'hier et d'aujourd'hui), la moitié rouge de la Poké Ball est en
     haut. 31/12/2026, 29 arrières d'annonces : les 2 tête en bas vus, aucun autre tourné. Un pli se compare d'une face à l'autre
     au même endroit (live.js deuxFaces) : il faut les deux faces debout. */
  function teteEnBas(img, q) {
    if (typeof GAME !== 'undefined' && GAME && GAME !== 'pkm') return false;
    const S = pix(img), n = [0, 0], en = (k, a, b) => (q[0][k] * (1 - a) + q[1][k] * a) * (1 - b) + (q[3][k] * (1 - a) + q[2][k] * a) * b; let t = 0;
    for (let v = -15; v <= 15; v++) for (let u = -15; u <= 15; u++) {
      if (u * u + v * v > 225) continue; const a = 0.5 + u * 0.014, b = 0.5 + v * 0.01, [r, g, l] = coul(S, en(0, a, b) * S.w, en(1, a, b) * S.h); t++;
      if (r > 60 && r > 1.6 * g && r > 1.6 * l) n[v < 0 ? 0 : 1]++;
    }
    return n[1] > t * 0.04 && n[1] > 3 * n[0];
  }
  const dosDebout = (img, q) => teteEnBas(img, q) ? [2, 3, 0, 1].map(i => q[i]) : q; // même contour, premier coin en haut à gauche de la carte
  async function sensDe(src, im, o) {
    const c = { reconnu: false, approx: false, ...await contourBrut(src, im) }, E = window.CallItEmpreinte;
    if (o.sens === false && c.ok) c.q = dosDebout(im, c.q);
    if (o.sens === false || !E || !E.sens || !E.on()) return c;
    const borne = p => Promise.race([p.catch(() => undefined), new Promise(r => setTimeout(r, 6000))]);
    let x = c.ok ? await borne(E.sens(im, c.q)) : null;
    if (x === null && !o.vite) { if (o.dur) try { await o.dur(); } catch (e) { /* rien */ } x = await borne(E.sens(im, null, { cherche: c.sur && !couche(c.q, im) ? 'debout' : 'tout' })); }
    if (x) return { q: x.q, ok: true, sur: !x.approx, coupee: x.approx ? false : c.coupee, reconnu: true, approx: x.approx };
    if (x === null && c.ok && couche(c.q, im)) c.ok = c.sur = false;
    if (x === null && c.ok && auBord(c.q)) c.coupee = true;
    return c;
  }
  // Dessin pas reconnu et un côté posé sur le bord de la photo : la carte continue sans doute au-delà (les 4 côtés : un scan, carte entière)
  const auBord = q => { const n = [[1, 0], [0, 1], [1, 1], [0, 0]].filter(([k, v]) => q.filter(p => Math.abs(p[k] - v) < 0.02).length >= 2).length; return n > 0 && n < 4; };
  const couche = (q, im) => Math.abs((q[1][1] - q[0][1]) * im.naturalHeight) > Math.abs((q[1][0] - q[0][0]) * im.naturalWidth);
  // La carte seule, à plat et debout : carteDe plus url (image JPEG), ou null si elle n'est pas trouvée. o.marge : fond gardé autour
  // (part de la largeur) ; o.large : largeur au plus ; o.sur : seulement un contour sûr.
  async function aPlat(src, o = {}) {
    const c = await carteDe(src, o); if (!c.ok || (o.sur && !c.sur && !c.reconnu)) return null;
    c.url = warp(c.im, c.q, o.marge || 0, o.large || 1600); return c;
  }
  /* ---------- Carte dans un boîtier (PSA, Beckett, CGC…) ----------
     Le repérage trouve d'abord le boîtier ou sa fenêtre (vu le 28/11/2026 sur un Méga-Ectoplasma Beckett : 83/17 au lieu de 51/49).
     Dans la zone trouvée, on cherche les longues droites horizontales et verticales, puis le rectangle au format exact d'une carte
     (63 × 88 mm, à 3 % près) dont les 4 côtés suivent un bord. Renvoie { q, liste } (coins en fractions de la photo) ou null. */
  function dansBoitier(img, q, dbg) {
    const W0 = img.naturalWidth, H0 = img.naturalHeight, xs = q.map(p => p[0] * W0), ys = q.map(p => p[1] * H0);
    const bx = Math.max(0, Math.min(...xs)), by = Math.max(0, Math.min(...ys)), bw = Math.min(W0, Math.max(...xs)) - bx, bh = Math.min(H0, Math.max(...ys)) - by;
    if (bw < 50 || bh < 50) return null;
    const k = 700 / Math.max(bw, bh), W = Math.round(bw * k), H = Math.round(bh * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, bx, by, bw, bh, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, N = W * H, lum = new Float32Array(N);
    for (let i = 0; i < N; i++) lum[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const GX = new Float32Array(N), GY = new Float32Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x;
      GX[i] = Math.abs(lum[i - W + 1] + 2 * lum[i + 1] + lum[i + W + 1] - lum[i - W - 1] - 2 * lum[i - 1] - lum[i + W - 1]);
      GY[i] = Math.abs(lum[i + W - 1] + 2 * lum[i + W] + lum[i + W + 1] - lum[i - W - 1] - 2 * lum[i - W] - lum[i - W + 1]); }
    // Profils : force moyenne d'un bord vertical à chaque x (sur la partie centrale de la hauteur), pareil en y
    const prof = (n, m, at) => { const v = new Float32Array(n); for (let a = 2; a < n - 2; a++) { let t = 0, c2 = 0; for (let b = Math.round(m * 0.2); b < m * 0.8; b += 2) { t += at(a, b); c2++; } v[a] = t / c2; } return v; };
    const PV = prof(W, H, (x, y) => Math.max(GX[y * W + x], GX[y * W + x - 1], GX[y * W + x + 1])), PH = prof(H, W, (y, x) => Math.max(GY[y * W + x], GY[(y - 1) * W + x], GY[(y + 1) * W + x]));
    const pics = v => { const mx = Math.max(...v), out = []; for (let a = 3; a < v.length - 3; a++) { let ok = v[a] > mx * 0.15; for (let e = -4; e <= 4 && ok; e++) if (e && v[a + e] > v[a]) ok = false; if (ok && a > v.length * 0.03 && a < v.length * 0.97) out.push([a, v[a] / mx]); } return out.sort((p1, p2) => p2[1] - p1[1]).slice(0, 20); };
    const VX = pics(PV), HY = pics(PH);
    // Part d'un côté qui suit vraiment un bord (et pas un reflet sur une partie seulement)
    const suit = (vert, pos, a0, a1) => { let n = 0, t = 0; const G = vert ? GX : GY;
      for (let a = a0 + (a1 - a0) * 0.08; a <= a0 + (a1 - a0) * 0.92; a += 2) { t++; let m = 0; for (let e = -1; e <= 1; e++) { const i = vert ? Math.round(a) * W + pos + e : (pos + e) * W + Math.round(a); m = Math.max(m, G[i] || 0); } if (m > 60) n++; }
      return t ? n / t : 0; };
    const cands = [];
    for (const [l] of VX) for (const [r] of VX) if (r > l) for (const [t] of HY) for (const [b] of HY) if (b > t) {
      const w = r - l, h = b - t, ra = h / w, port = Math.abs(ra / RATIO - 1) < 0.03, pays = Math.abs(ra * RATIO - 1) < 0.03;
      if (!port && !pays) continue;
      const A = w * h / N; if (A < 0.25 || A > 0.78) continue; // une carte seule a son cadre intérieur à ~85 % : écarté
      // Dans un boîtier, la carte est tournée comme lui et au milieu (le cadre de l'illustration d'une carte seule, lui, est couché ou tout en haut)
      if (port !== H > W) continue;
      const eq = (u, v) => Math.max(u, v) <= 3 * Math.max(4, Math.min(u, v));
      if (!eq(l, W - r) || !eq(t, H - b)) continue;
      const cv = [suit(true, l, t, b), suit(true, r, t, b), suit(false, t, l, r), suit(false, b, l, r)], mn = Math.min(...cv);
      if (mn < 0.5) continue;
      cands.push({ l, r, t, b, port, A, s: mn * 0.6 + cv.reduce((x, y) => x + y, 0) / 4 * 0.4 });
    }
    if (dbg) return { VX, HY, cands: cands.sort((x, y) => y.s - x.s).slice(0, 40).map(o => ({ ...o, s: +o.s.toFixed(2), A: +o.A.toFixed(2) })) };
    if (!cands.length) return null;
    cands.sort((x, y) => y.s - x.s); const best = cands[0]; if (best.s < 0.85) return null;
    const P = [[best.l, best.t], [best.r, best.t], [best.r, best.b], [best.l, best.b]].map(([x, y]) => [(bx + x / k) / W0, (by + y / k) / H0]);
    // Carte couchée : le premier coin devient celui du haut à gauche de la carte debout
    let Q = best.port ? P : [P[3], P[0], P[1], P[2]];
    // Étiquette en haut : beaucoup plus de contours (texte, code-barres) au-delà d'un petit côté que de l'autre
    const E = edgeMap(img), bande = i => { const Z = Q.map(([x, y]) => [x * E.W, y * E.H]), a = Z[i], b = Z[i + 1], c2 = Z[(i + 2) % 4], h = Math.hypot(c2[0] - b[0], c2[1] - b[1]) || 1, nx = (b[0] - c2[0]) / h, ny = (b[1] - c2[1]) / h; let n = 0, t = 0;
      for (let u = 0.08; u <= 0.92; u += 0.04) for (let o = 0.04; o <= 0.35; o += 0.015) { const x = Math.round(a[0] + (b[0] - a[0]) * u + nx * o * h), y = Math.round(a[1] + (b[1] - a[1]) * u + ny * o * h); if (x < 1 || y < 1 || x >= E.W - 1 || y >= E.H - 1) continue; t++; if (E.mag[y * E.W + x] > E.thr) n++; }
      return t ? n / t : 0; };
    const haut = bande(0), bas = bande(2);
    if (bas > haut * 1.4 && bas > 0.05) Q = [Q[2], Q[3], Q[0], Q[1]];
    return { q: Q, s: best.s };
  }
  // Recalage fin sur le bord exact ; il ne doit qu'affiner : s'il déplace un coin de plus de 3 % de la hauteur, on garde le repérage
  // serre (part de la hauteur de la carte) : le bord n'est cherché qu'à ± serre du cadre posé. Pour le dos (18/12/2026) : son
  // image donne le bord à 1 % près, et le bord d'une sleeve est souvent à 2-4 % de celui de la carte : une recherche large le prenait
  function refineSnap(q, serre) {
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, s2 = serre ? snapEdges({ dedans: serre, dehors: serre }) : snapEdges();
    if (s2 && (serre ? formeCarte(s2, W, H) : true) && s2.every((p, i) => Math.hypot((p[0] - q[i][0]) * W, (p[1] - q[i][1]) * H) < FR.h * (serre ? serre * 1.5 : 0.03))) frameFromQuad(s2);
  }
  /* ---------- Carte posée sur un fond plus grand (toploader avec un carton noir, boîtier, cadre) ----------
     Vu le 29/11/2026 sur une Mew RGB en toploader posée sur un carton noir : le calage prenait le carton (coins carrés)
     au lieu de la carte rouge. Repère sûr (règle des contours) : une carte a des COINS ARRONDIS. Si le rectangle trouvé a
     des coins carrés, on cherche juste à l'intérieur un bord parallèle sur les 4 côtés ; s'il a des coins arrondis, c'est la carte. */
  let PIX = null;
  function pix(img) {
    if (!PIX || PIX.img !== img) { const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); PIX = { img, w, h, d: g.getImageData(0, 0, w, h).data }; }
    return PIX;
  }
  // Couleur moyenne (3 × 3) autour d'un point
  const coul = (S, x, y) => { let r = 0, g = 0, b = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X < 0 || Y < 0 || X >= S.w || Y >= S.h) continue; const o = (Y * S.w + X) * 4; r += S.d[o]; g += S.d[o + 1]; b += S.d[o + 2]; n++; } return n ? [r / n, g / n, b / n] : null; };
  const dc = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const moy = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // Pour chaque coin : 1 = arrondi (le point tout près du coin, à l'intérieur du rectangle, a la couleur du dehors),
  // 0 = carré (il a la couleur du dedans), null = on ne sait pas (pas assez de contraste)
  function coinsArrondis(S, Q) {
    const w = Math.min(Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]));
    return Q.map((P, i) => {
      const a = unit(P, Q[(i + 1) % 4]), b = unit(P, Q[(i + 3) % 4]), at = (u, v) => coul(S, P[0] + a[0] * u * w + b[0] * v * w, P[1] + a[1] * u * w + b[1] * v * w);
      const c = at(0.009, 0.009), d1 = at(0.12, 0.022), d2 = at(0.022, 0.12), h1 = at(0.12, -0.009), h2 = at(-0.009, 0.12);
      if (!c || !d1 || !d2 || !h1 || !h2) return null;
      const dedans = moy(d1, d2), dehors = moy(h1, h2); if (dc(dedans, dehors) < 45) return null;
      const r = dc(c, dedans) / (dc(c, dedans) + dc(c, dehors) || 1);
      return r > 0.6 ? 1 : r < 0.4 ? 0 : null;
    });
  }
  // Le bord parallèle le plus net juste à l'intérieur de chaque côté (de 0,6 % à 9 % de la largeur), puis le rectangle qu'ils forment
  function bordInterieur(S, Q) {
    const cx = Q.reduce((t, p) => t + p[0], 0) / 4, cy = Q.reduce((t, p) => t + p[1], 0) / 4;
    const w = Math.min(Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]));
    const L = [];
    for (let s0 = 0; s0 < 4; s0++) {
      const A = Q[s0], B = Q[(s0 + 1) % 4], t = unit(A, B); let n = [-t[1], t[0]];
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; if ((cx - mx) * n[0] + (cy - my) * n[1] < 0) n = [-n[0], -n[1]]; // vers l'intérieur
      const pts = [];
      for (let u = 0.15; u <= 0.851; u += 0.02) {
        const bx = A[0] + (B[0] - A[0]) * u, by = A[1] + (B[1] - A[1]) * u, G = [];
        for (let r = 0.006 * w; r <= 0.09 * w; r += 0.5) { const p1 = coul(S, bx + n[0] * (r - 2), by + n[1] * (r - 2)), p2 = coul(S, bx + n[0] * (r + 2), by + n[1] * (r + 2)); G.push({ r, g: p1 && p2 ? dc(p1, p2) : 0, p1, p2 }); }
        const best = G.reduce((m, x) => Math.max(m, x.g), 0); if (best <= 45) continue;
        // les sauts nets en entrant, dans l'ordre. Le PREMIER est le bord de la carte (le liseré doré d'une full art est souvent plus vif)
        const pk = []; for (let j = 1; j < G.length - 1; j++) if (G[j].g >= Math.max(45, best * 0.3) && G[j].g >= G[j - 1].g && G[j].g >= G[j + 1].g && (!pk.length || G[j].r - pk[pk.length - 1].r > 3)) pk.push(G[j]);
        if (!pk.length) continue;
        // Carton ou intercalaire sombre derrière la carte (le cas de la Mew) : le saut qui part du sombre vers plus clair
        const mx = q => Math.max(q[0], q[1], q[2]), c = pk.find(x => mx(x.p1) < 70 && mx(x.p2) >= mx(x.p1) + 30) || pk[0];
        pts.push([u, c.r]);
      }
      if (pts.length < 18) return null;
      const med = pts.map(p => p[1]).sort((x, y) => x - y)[pts.length >> 1], ok = pts.filter(p => Math.abs(p[1] - med) < 0.008 * w);
      if (ok.length < 15) return null;
      // droite r(u) = r0 + pente·u (le bord intérieur peut être un peu penché par rapport au fond)
      const mu = ok.reduce((t, p) => t + p[0], 0) / ok.length, mr = ok.reduce((t, p) => t + p[1], 0) / ok.length;
      let sxx = 0, sxy = 0; for (const [u, r] of ok) { sxx += (u - mu) ** 2; sxy += (u - mu) * (r - mr); }
      const sl = sxx ? sxy / sxx : 0, r0 = mr - sl * mu, rA = r0, rB = r0 + sl;
      L.push({ p: [A[0] + n[0] * rA, A[1] + n[1] * rA], d: [B[0] + n[0] * rB - A[0] - n[0] * rA, B[1] + n[1] * rB - A[1] - n[1] * rA] });
    }
    const X = (u, v) => { const den = u.d[0] * v.d[1] - u.d[1] * v.d[0]; if (Math.abs(den) < 1e-9) return null; const k = ((v.p[0] - u.p[0]) * v.d[1] - (v.p[1] - u.p[1]) * v.d[0]) / den; return [u.p[0] + u.d[0] * k, u.p[1] + u.d[1] * k]; };
    const R = [0, 1, 2, 3].map(i => X(L[(i + 3) % 4], L[i]));
    return R.some(p => !p) ? null : R;
  }
  // Renvoie les coins de la carte (fractions de la photo) si q est un fond aux coins carrés avec la carte dedans, sinon null
  function versCarte(q, dbg, im) {
    const img = im || RD.img; if (!img || !q) return null;
    const S = pix(img); let Q = q.map(([x, y]) => [x * S.w, y * S.h]); const trace = [];
    const nb = (a, v) => a.filter(x => x === v).length, aire = P => Math.abs(P.reduce((t, p, i) => t + p[0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * p[1], 0)) / 2;
    for (let niv = 0; niv < 3; niv++) {
      const ar = coinsArrondis(S, Q); trace.push({ Q, ar });
      if (nb(ar, 1) >= 2 && !nb(ar, 0)) return niv ? (dbg ? trace : Q.map(([x, y]) => [x / S.w, y / S.h])) : (dbg ? trace : null); // coins arrondis : c'est la carte
      const I = bordInterieur(S, Q); if (!I) break;
      if (aire(I) < aire(Q) * 0.75) break; // trop petit : ce serait le dessin, pas la carte
      Q = I;
    }
    return dbg ? trace : null;
  }
  // « Coller aux bords » : d'abord autour du cadre posé à la main ; si rien de convaincant là, dans toute la photo
  function snapAnywhere() {
    // Le cadre est déjà sur une carte (coins arrondis) : un recalage qui l'envoie sur un fond aux coins carrés est refusé
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, ici = frameCorners().map(([x, y]) => [x / W, y / H]), surCarte = estCarte(ici);
    const pose = q => { if (surCarte && !estCarte(q)) return; frameFromQuad(q); };
    // Yu-Gi-Oh! (29/12/2026) : les deux règles de l'ouverture de la photo valent ici aussi (formatYgo, lisereYgo)
    const liser = () => { const l = lisereYgo(frameCorners().map(([x, y]) => [x / W, y / H])); if (l) frameFromQuad(l); return true; };
    const q = snapEdges(); if (q && frameCover(RD.img, q) >= 0.55) { pose(!formatYgo(q) && versCarte(q) || q); return liser(); }
    const f = findCard(RD.img); if (!f) return false;
    const v = !formatYgo(f.q) && versCarte(f.q); if (v) pose(v); else { pose(f.q); if (!surCarte || estCarte(f.q)) refineSnap(f.q); } return liser();
  }
  /* 26/12/2026 (Alakazam e-Card : « les contours présélectionnés n'ont aucun sens ») : le bon contour était remplacé
     par le cadre intérieur, pris pour une carte dans une toploader (la bordure des e-Card est très large). À travers le plastique
     d'une toploader on voit le fond ; une bordure imprimée est vive et d'une autre couleur que le fond de la photo : le grand
     rectangle est alors déjà la carte. Mesuré sur 299 images : la règle ne servait que 9 fois, toujours à tort. */
  function bordureCouleur(ext, int, im) {
    const S = pix(im || RD.img), med = v => v.sort((a, b) => a - b)[v.length >> 1], med3 = L => [0, 1, 2].map(k => med(L.map(p => p[k])));
    const at = (q, u, v) => [0, 1].map(k => (q[0][k] * (1 - u) + q[1][k] * u) * (1 - v) + (q[3][k] * (1 - u) + q[2][k] * u) * v), B = [], F = [];
    for (let j = 0; j < 40; j++) { const t = 0.1 + 0.8 * j / 39;
      for (const [u, v] of [[t, 0], [1, t], [t, 1], [0, t]]) { const a = at(ext, u, v), b = at(int, u, v);
        for (const m of [0.35, 0.5, 0.65]) { const c = coul(S, (a[0] + (b[0] - a[0]) * m) * S.w, (a[1] + (b[1] - a[1]) * m) * S.h); if (c) B.push(c); }
        const f = coul(S, 3 + u * (S.w - 7), 3 + v * (S.h - 7)); if (f) F.push(f); } }
    if (B.length < 200 || F.length < 80) return false;
    const b = med3(B), f = med3(F), vif = med(B.map(c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])));
    return vif >= 70 && Math.abs(b[0] - f[0]) + Math.abs(b[1] - f[1]) + Math.abs(b[2] - f[2]) >= 180;
  }
  // Rectangle aux coins arrondis (au moins deux arrondis, aucun carré) : c'est une carte
  // Le cadre trouvé est déjà la carte (format carte à 3 % près et coins arrondis) : on ne cherche pas de carte dans un boîtier,
  // sinon le cadre noir d'une Neo (Noctali du 29/11/2026), lui aussi au format carte, était pris pour la carte.
  function dejaCarte(q) {
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, P = q.map(([x, y]) => [x * W, y * H]), dd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w = (dd(P[0], P[1]) + dd(P[3], P[2])) / 2, h = (dd(P[0], P[3]) + dd(P[1], P[2])) / 2;
    return Math.abs(h / w / RATIO - 1) < 0.03 && estCarte(q);
  }
  function estCarte(q) { const S = pix(RD.img), ar = coinsArrondis(S, q.map(([x, y]) => [x * S.w, y * S.h])); return ar.filter(x => x === 1).length >= 2 && !ar.includes(0); }
  /* ---------- Une forme de carte possible (13/12/2026) ----------
     « tu suggères des formes de cartes qui n'ont aucun sens ». Une carte photographiée de biais reste l'image d'un
     rectangle de 63 × 88 mm vu par un appareil photo. Des 4 coins, on retrouve le vrai format du rectangle (méthode de Zhang et He,
     centre optique au milieu de la photo) : hauteur / largeur doit valoir 88 / 63 à 12 % près, la forme être convexe et ses angles
     rester entre 50° et 130°. Sinon le cadre vient d'un mélange de bords (carte, pochette, doigt) et on ne le propose pas. */
  function rapportVrai(P, W, H) {
    const m = P.map(([x, y]) => [x - W / 2, y - H / 2, 1]), X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const [m1, m2, m4, m3] = m, c14 = X(m1, m4), k2 = D(c14, m3) / (D(X(m2, m4), m3) || 1e-9), k3 = D(c14, m2) / (D(X(m3, m4), m2) || 1e-9);
    const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]), den = n2[2] * n3[2];
    let f2 = Math.abs(den) > 1e-12 ? -(n2[0] * n3[0] + n2[1] * n3[1]) / den : 0; if (!(f2 > 0) || !isFinite(f2)) f2 = 0;
    const w2 = n2[0] ** 2 + n2[1] ** 2 + f2 * n2[2] ** 2, h2 = n3[0] ** 2 + n3[1] ** 2 + f2 * n3[2] ** 2;
    return { r: Math.sqrt(h2 / (w2 || 1e-9)), f: Math.sqrt(f2) };
  }
  function formeCarte(q, W, H) {
    const P = q.map(([x, y]) => [x * W, y * H]); let sg = 0;
    for (let i = 0; i < 4; i++) {
      const a = P[(i + 3) % 4], b = P[i], c = P[(i + 1) % 4], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (lu < 8 || lv < 8) return false;
      const cr = u[0] * v[1] - u[1] * v[0], s = Math.sign(cr); if (!s || (sg && s !== sg)) return false; sg = s; // convexe
      const ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) * 180 / Math.PI; if (ang < 50 || ang > 130) return false;
    }
    let r = rapportVrai(P, W, H).r; if (r < 1) r = 1 / r; // carte couchée : même format
    return Math.abs(r / RATIO - 1) < 0.12;
  }
  /* ---------- Yu-Gi-Oh! : la carte nue et son liseré (29/12/2026) ----------
     Sur une photo cadrée serré : « le trait à droite, il est sur l'intérieur ». Mesuré sur 31 photos de vendeurs : le
     contour finissait à l'intérieur de la carte une fois sur deux, pour deux raisons.
     1. Les coins d'une carte Yu-Gi-Oh! sont arrondis sur 1 mm à peine (3 mm pour une carte Pokémon) : au test des coins, elle
        passe pour un fond aux coins carrés, et les règles des cartes sous étui cherchaient une carte « dedans ». Elles en
        trouvaient une : le liseré, le cadre de couleur et le bloc illustration + texte sont des rectangles emboîtés, presque au
        format carte. formatYgo : un rectangle qui a déjà le format 59 × 86 mm est la carte, on ne cherche rien dedans
        (un boîtier gradé fait 11 % de plus et au-delà, une toploader 9 % de moins : eux gardent les règles d'avant).
     2. Le tour de la carte est un liseré gris-bleu d'environ 2,2 mm, en dégradé (clair au bord, sombre contre le cadre). Le
        repérage par la couleur s'arrête au cadre de couleur, et le saut liseré → cadre est bien plus net que le bord de la
        carte : le contour se posait sur le bord INTÉRIEUR du liseré. lisereYgo lit chaque côté sur 4,6 mm dehors et dedans :
        les sauts nets parallèles au côté (même penché de 4°), et l'endroit où la couleur quitte celle du fond. Deux bords
        écartés de 1 à 3,3 mm font une lecture possible du côté : le bord de la carte, puis le saut liseré → cadre. Il garde
        la lecture où les côtés racontent la même carte : le même cadre (même teinte), le même filet sombre contre ce cadre,
        et des largeurs de liseré qui font la carte (gauche + droite ≈ 4,4 mm, haut + bas ≈ 4,4 mm, quel que soit le
        centrage). Un côté posé sur le bord intérieur du liseré part alors sur son bord extérieur, avec sa pente. Rien ne
        bouge si la lecture « rien ne bouge » explique autant de côtés, ni pour moins de 0,8 mm. Un côté lu n'est plus
        rallongé ensuite par completerFormat.
     Banc : /mnt/project-files/outils-banc/allegement-29-12/soir/ (32 photos de vendeurs + 9 sous boîtier). Les 4 côtés sur le
     bord de la carte, au milieu de chaque côté, à 0,5 mm près, jugés sur des gros plans : 4 photos sur 31 avant, 23 après.
     Les 71 photos Pokémon du banc ne bougent pas (tout est réservé à GAME === 'ygo'). Reste faux : carte sur un tapis de jeu
     chargé quand le premier repérage se trompe de rectangle ; cadre blanc, gris ou noir (Synchro, Xyz : rien ne relie les
     côtés, la règle ne lit pas) ; ombre portée sur un fond clair (1 mm trop loin) ; carte sous boîtier gradé (aucune en moins
     bien, mais le haut peut se poser sur le bord du logement, 0,7 mm trop loin, et un bas reste dans la carte). */
  function formatYgo(q) {
    if (typeof GAME === 'undefined' || GAME !== 'ygo' || !q || !RD.img) return false;
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight; let r = rapportVrai(q.map(([x, y]) => [x * W, y * H]), W, H).r; if (r < 1) r = 1 / r;
    return r > RATIO * 0.955 && r < RATIO * 1.055; // le cadre de couleur seul (sans liseré) fait 2,2 % de plus : il compte aussi
  }
  let lusYgo = null; // les côtés lus par le dernier appel de lisereYgo (pour completerFormat)
  function lisereYgo(q, dbg) {
    lusYgo = null;
    if (typeof GAME === 'undefined' || GAME !== 'ygo' || !q || !RD.img) return null;
    const S = pix(RD.img), Q = q.map(([x, y]) => [x * S.w, y * S.h]), dd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const wc = (dd(Q[0], Q[1]) + dd(Q[3], Q[2])) / 2, hc = (dd(Q[0], Q[3]) + dd(Q[1], Q[2])) / 2, mm = wc / 59;
    if (mm < 4 || hc < wc) return null; // carte trop petite sur la photo pour y lire un liseré de 2 mm
    const cx = Q.reduce((t, p) => t + p[0], 0) / 4, cy = Q.reduce((t, p) => t + p[1], 0) / 4;
    const R = 4.6 * mm, pas = 0.5, h = Math.max(2, 0.3 * mm), hN = Math.round(h / pas), tol = Math.max(1.5, 0.3 * mm), NP = 37, N = Math.round(2 * R / pas) + 1;
    const med = v => { v = v.slice().sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }, med3 = L => [0, 1, 2].map(k => med(L.map(c => c[k])));
    // Un liseré fait 2,2 mm ; lu sur les photos du banc, de 1,3 à 2,9 mm selon le centrage. En dehors de 1 à 3,3 mm, ce n'en est pas un
    // (le filet sombre seul fait 0,8 mm ; liseré + cadre du texte, 3,3 mm et plus).
    const minL = Math.max(1.0 * mm, 2 * h + 1), maxL = 3.3 * mm, cotes = [], U = j => 0.14 + 0.02 * j;
    const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, teinte = c => { const m = (c[0] + c[1] + c[2]) / 3; return [c[0] - m, c[1] - m, c[2] - m]; }, norme = v => Math.hypot(v[0], v[1], v[2]);
    // Le contour peut pencher par rapport au vrai bord (le repérage par les bords droits va de degré en degré, et une photo en
    // biais donne jusqu'à 4° : Jinzo du banc, effet-176089930388). Tous les bords d'un côté sont parallèles : la pente retenue,
    // jusqu'à 4,5°, est celle qui les rend tous nets à la fois (somme des carrés des votes).
    const pente = (pts, ls) => {
      const ds = tol / 0.72, nk = Math.ceil(0.08 * ls / ds), tb = Math.round(tol / pas), off = R + 0.36 * nk * ds + (tb + 1) * pas, nb = Math.round(2 * off / pas) + 1, acc = new Uint16Array(nb);
      let best = null;
      for (let k = -nk; k <= nk; k++) { const sl = k * ds; acc.fill(0);
        for (const [u, r] of pts) { const b = Math.round((r - sl * u + off) / pas); for (let d = -tb; d <= tb; d++) acc[b + d]++; }
        let f = 0; for (let b = 0; b < nb; b++) f += acc[b] * acc[b];
        if (!best || f > best.f || (f === best.f && Math.abs(k) < Math.abs(best.k))) best = { f, k, sl }; }
      return best ? best.sl : 0;
    };
    // La droite r = a + sl × (u − 0,5) la mieux suivie par des points [u − 0,5, r, endroit], pour une pente voisine de sl0.
    // Chaque endroit compte une fois : 1 quand son point est à moins de 0,15 mm de la droite, puis de moins en moins, 0 à 0,3 mm.
    // Entre deux bords voisins (les stries d'un boîtier PSA, à 0,6 mm l'une de l'autre) il n'y a donc pas de pic, et un bord un peu
    // flou garde le sien. La droite est gardée si plus de la moitié des endroits la suivent à 0,2 mm : parallèle aux autres bords
    // du côté, ou avec sa propre pente (presque parallèle) si elle est mieux suivie ainsi.
    const vu = new Float32Array(NP), suivent = (pts, a, sl, w) => { const vus = new Map(); for (const p of pts) { const e = Math.abs(p[1] - a - sl * p[0]); if (e <= w && (!vus.has(p[2]) || e < vus.get(p[2])[0])) vus.set(p[2], [e, p]); } return [...vus.values()].map(v => v[1]); };
    const droite = (pts, sl0) => {
      if (pts.length < NP * 0.55) return null;
      let b = null; for (let r = -R - tol; r <= R + tol; r += pas) { vu.fill(0); for (const p of pts) { const e = Math.abs(p[1] - sl0 * p[0] - r); if (e < tol) { const w = Math.min(1, 2 - 2 * e / tol); if (w > vu[p[2]]) vu[p[2]] = w; } }
        let c = 0; for (let j = 0; j < NP; j++) c += vu[j]; if (!b || c > b.c) b = { r, c, r2: r }; else if (c === b.c && r - b.r2 <= pas + 1e-6) b.r2 = r; }
      if (!b || b.c < NP * 0.3) return null;
      const rate = { a: (b.r + b.r2) / 2, sl: sl0, n: 0 }; // un pic, mais pas une droite
      let G = suivent(pts, rate.a, sl0, tol); if (G.length < 8) return rate;
      const aA = med(G.map(p => p[1] - sl0 * p[0])), GA = suivent(pts, aA, sl0, tol * 0.7); // parallèle aux autres bords du côté
      let a = aA, sl = sl0, GB = GA;
      for (let it = 0; it < 3 && G.length >= 8; it++) { const mu = G.reduce((t, p) => t + p[0], 0) / G.length, mr = G.reduce((t, p) => t + p[1], 0) / G.length; let sxx = 0, sxy = 0; for (const [u, r] of G) { sxx += (u - mu) ** 2; sxy += (u - mu) * (r - mr); }
        sl = Math.max(sl0 - tol / 0.72, Math.min(sl0 + tol / 0.72, sxx ? sxy / sxx : sl0)); a = mr - sl * mu; G = GB = suivent(pts, a, sl, tol * 0.7); }
      const d = GB.length > GA.length ? { a, sl, n: GB.length } : { a: aA, sl: sl0, n: GA.length };
      return d.n >= NP * 0.55 ? d : rate;
    };
    for (let s = 0; s < 4; s++) {
      const A = Q[s], B = Q[(s + 1) % 4], t = unit(A, B), ls = dd(A, B); let n = [-t[1], t[0]];
      if ((cx - (A[0] + B[0]) / 2) * n[0] + (cy - (A[1] + B[1]) / 2) * n[1] < 0) n = [-n[0], -n[1]]; // vers l'intérieur de la carte
      const at = (u, r) => coul(S, A[0] + (B[0] - A[0]) * u + n[0] * r, A[1] + (B[1] - A[1]) * u + n[1] * r);
      // À 37 endroits du côté, le long de la perpendiculaire (r < 0 : dehors) :
      // – les sauts nets (un pic qui dépasse nettement ses voisins : le dégradé du liseré, lui, change doucement et n'en est pas un) ;
      // – l'endroit où la couleur quitte celle du fond, prise à plus de 4 mm du côté : le bord de la carte vu du dehors.
      let P = []; const quitte = [], lB = Math.round(0.8 * mm / pas), iF = Math.round(0.6 * mm / pas), tenu = Math.max(2, Math.round(0.3 * mm / pas)), i0 = Math.round(R / pas);
      for (let j = 0; j < NP; j++) {
        const p = []; for (let i = 0; i < N; i++) p.push(at(U(j), -R + i * pas));
        const g = new Float32Array(N); for (let i = hN; i < N - hN; i++) g[i] = p[i - hN] && p[i + hN] ? dc(p[i - hN], p[i + hN]) : 0;
        for (let i = hN; i < N - hN; i++) { if (g[i] < 40) continue; let m = true; for (let k = -hN; k <= hN && m; k++) if (g[i + k] > g[i] || (k < 0 && g[i + k] === g[i])) m = false; if (!m) continue;
          let bg = g[i], bd = g[i]; for (let k = 1; k <= lB; k++) { if (i - k >= hN) bg = Math.min(bg, g[i - k]); if (i + k < N - hN) bd = Math.min(bd, g[i + k]); }
          if (g[i] - Math.max(bg, bd) >= Math.max(25, g[i] * 0.4)) P.push([U(j) - 0.5, -R + i * pas, j]); }
        const loin = p.slice(0, iF + 1).filter(Boolean); if (loin.length < iF * 0.7) continue;
        const F = med3(loin), T = Math.max(34, 3 * med(loin.map(c => dc(c, F))) + 12);
        for (let i = iF + 1; i < i0 - tenu; i++) { if (!p[i] || dc(p[i], F) <= T) continue; let ok = true; for (let k = 1; k <= tenu && ok; k++) if (!p[i + k] || dc(p[i + k], F) <= T) ok = false; if (!ok) continue;
          let b = i; for (let k = Math.max(hN, i - Math.round(0.2 * mm / pas)); k <= Math.min(N - hN - 1, i + Math.round(0.45 * mm / pas)); k++) if (g[k] > g[b]) b = k; // le plus fort de la transition
          quitte.push([U(j) - 0.5, -R + b * pas, j]); break; }
      }
      const np = P.length, P0 = dbg === 2 ? P.slice() : null, sl0 = pente(P, ls), L = []; for (let tour = 0; tour < 16 && L.length < 9; tour++) { const d = droite(P, sl0); if (!d) break; if (d.n) L.push(d); P = P.filter(p => Math.abs(p[1] - d.a - d.sl * p[0]) > (d.n ? tol : tol / 2)); }
      L.sort((x, y) => x.a - y.a);
      const bd = droite(quitte, sl0), bord = bd && bd.n ? bd : null; // le bord de la carte vu du dehors
      const apres = (l, d) => { const c = []; for (let j = 0; j < NP; j++) { const p = at(U(j), l.a + l.sl * (U(j) - 0.5) + d); if (p) c.push(p); } return c.length < NP * 0.7 ? null : med3(c); }; // couleur à d px d'une droite (d > 0 : vers l'intérieur)
      // Les lectures possibles du côté : deux bords parallèles, celui de la carte puis le saut liseré → cadre, écartés de la largeur
      // d'un liseré. Le bord de la carte peut être un saut net, l'endroit où le fond s'arrête, ou le côté lui-même quand rien ne s'y
      // voit (carte sur un fond de sa couleur). Le liseré a aussi un filet sombre contre le cadre, et le fond a parfois ses propres
      // lignes : chaque paire donne une lecture, et les 4 côtés départagent. De chaque lecture on garde le filet sombre du liseré
      // (à 0,3 mm du cadre) et le cadre juste après. La bande du ©, entre le cadre et le cadre du texte, ressemble à un liseré
      // de 2,2 à 2,9 mm mais elle a la couleur du cadre : un liseré est gris, toujours moins coloré que le cadre.
      // Le côté ne « part » que si le bord lu s'en écarte de plus de 0,8 mm, au milieu ou à un bout (contour penché) : en
      // dessous, on ne sait pas dire lequel des deux a raison, et le côté reste où il est.
      // Vers l'intérieur (« rentre »), la lecture n'est gardée plus bas que si 3 côtés au moins rentrent ensemble : une carte
      // dans une pochette ou un cadre sombre. Un côté seul ne rentre jamais (le cadre du texte dessine de faux liserés).
      const ext = L.slice(), cand = [];
      if (bord && !L.some(l => Math.abs(l.a - bord.a) <= 0.35 * mm)) ext.push(bord);
      if (!L.some(l => Math.abs(l.a) <= 0.4 * mm)) ext.push({ a: 0, sl: 0, cote: true });
      for (const e of ext) for (const i of L) { const w = i.a - e.a; if (w < minL || w > maxL) continue;
        const som = apres(i, -Math.min(0.3 * mm, w / 2)), fr = apres(i, 0.5 * mm); if (!som || !fr || dc(som, fr) < 40) continue;
        if (norme(teinte(som)) > 0.85 * norme(teinte(fr))) continue; // un liseré est gris-bleu, moins coloré que le cadre qu'il borde
        const part = !e.cote && Math.abs(e.a) + Math.abs(e.sl) / 2 > 0.8 * mm;
        cand.push({ type: !part ? 'dedans' : e.a > 0.8 * mm ? 'rentre' : e.a < -0.8 * mm ? 'dehors' : 'penche', w, som, fr, J0: part ? e : null, dep: part ? -e.a : 0 }); }
      cand.sort((x, y) => Math.abs(x.w / (2.2 * mm) - 1) - Math.abs(y.w / (2.2 * mm) - 1)); if (cand.length > 10) cand.length = 10;
      cotes.push({ A, B, n, L, bord, cand, np, sl0, P0 });
    }
    // La lecture commune : au moins 3 côtés lus, qui racontent la même carte. Même cadre (même teinte, quelle que soit la lumière),
    // même filet sombre par rapport au cadre, et des largeurs de liseré qui font la carte : 2,2 mm de chaque côté quand elle est
    // centrée, 4,4 mm à deux quel que soit le centrage. On ne déplace un côté que si cette lecture explique plus de côtés que
    // la meilleure lecture « rien ne bouge ».
    let pick = null, fixe = null; const opt = cotes.map(c => [null, ...c.cand]);
    for (const c0 of opt[0]) for (const c1 of opt[1]) for (const c2 of opt[2]) for (const c3 of opt[3]) {
      const inf = [c0, c1, c2, c3].filter(Boolean); if (inf.length < 3) continue;
      const nr = inf.filter(c => c.type === 'rentre').length; if (nr && (nr < 3 || inf.some(c => c.type === 'dehors'))) continue;
      const Tm = med3(inf.map(c => teinte(c.fr))), kT = norme(Tm), rap = c => (lum(c.som) + 8) / (lum(c.fr) + 8), Rm = med(inf.map(rap)); let ec = 0, bon = true;
      // Cadre sans couleur (blanc, gris, noir) : rien ne relie les côtés entre eux, et les stries ou le joint gris d'un boîtier
      // gradé se lisent comme autant de liserés (Beckett et CGC du banc). On ne lit donc que les cartes à cadre de couleur.
      if (kT < 24) continue;
      for (const c of inf) { const t = teinte(c.fr), kt = norme(t), dr = Math.abs(Math.log(rap(c) / Rm));
        // le même cadre : la même couleur à 22° près, ni délavée ni forcée de plus de 40 % (le cadre du texte, plus pâle, a
        // souvent la teinte du cadre de la carte)
        const dt = kt < kT * 0.6 || kt > kT / 0.6 ? 9 : (1 - (t[0] * Tm[0] + t[1] * Tm[1] + t[2] * Tm[2]) / (kt * kT)) / 0.073;
        if (dt > 1 || dr > 0.6 || (rap(c) < 1) !== (Rm < 1)) { bon = false; break; } ec += dt + dr / 0.6; }
      if (!bon) continue;
      const Wn = wc + (c1 ? c1.dep : 0) + (c3 ? c3.dep : 0), Hn = hc + (c0 ? c0.dep : 0) + (c2 ? c2.dep : 0); let pen = 0;
      if (c1 && c3) { const t = (c1.w + c3.w) / Wn; if (t < 0.048 || t > 0.098) continue; pen += Math.abs(t / 0.0725 - 1); } // gauche + droite : 4,3 mm sur 59, à un tiers près
      if (c0 && c2) { const t = (c0.w + c2.w) / Hn; if (t < 0.033 || t > 0.069) continue; pen += Math.abs(t / 0.051 - 1); } // haut + bas : 4,4 mm sur 86
      const seul = inf.reduce((t, c) => t + Math.abs(c.w / (2.2 * mm) - 1), 0) / inf.length;
      const r = { c: [c0, c1, c2, c3], n: inf.length, note: inf.length * 10 - ec / inf.length / 2 - 2 * pen - seul / 2 };
      if (inf.some(c => c.J0)) { if (!pick || r.note > pick.note) pick = r; } else if (!fixe || r.note > fixe.note) fixe = r;
    }
    const bouge = !!pick && (!fixe || pick.n > fixe.n), lue = bouge ? pick : fixe;
    lusYgo = lue ? lue.c.map(Boolean) : null;
    if (dbg === 'lu') return !!(pick || fixe);
    if (dbg) { const ar = v => v.map(x => Math.round(x)), m2 = v => +(v / mm).toFixed(2);
      return { mm: +mm.toFixed(2), bouge, choix: pick && pick.c.map(c => c && c.type + ' ' + m2(c.w)), fixe: fixe && fixe.c.map(c => c && c.type + ' ' + m2(c.w)), cotes: cotes.map(c => ({ L: c.L.map(l => ({ mm: m2(l.a), n: l.n, p: +(l.sl / mm).toFixed(2) })), bord: c.bord && { mm: m2(c.bord.a), n: c.bord.n }, np: c.np, sl0: m2(c.sl0), pts: c.P0 ? c.P0.map(p => [p[2], m2(p[1])]) : undefined, cand: c.cand.map(k => ({ type: k.type, mm: m2(k.w), de: m2(k.dep), sg: [ar(k.som)], fr: ar(k.fr) })) })) }; }
    if (!bouge) return null;
    const D = cotes.map((c, s) => { const k = pick.c[s], l = k && k.J0; if (!l) return { p: c.A, d: [c.B[0] - c.A[0], c.B[1] - c.A[1]] };
      const pA = [c.A[0] + c.n[0] * (l.a - l.sl / 2), c.A[1] + c.n[1] * (l.a - l.sl / 2)], pB = [c.B[0] + c.n[0] * (l.a + l.sl / 2), c.B[1] + c.n[1] * (l.a + l.sl / 2)]; return { p: pA, d: [pB[0] - pA[0], pB[1] - pA[1]] }; });
    const X = (u, v) => { const den = u.d[0] * v.d[1] - u.d[1] * v.d[0]; if (Math.abs(den) < 1e-9) return null; const k = ((v.p[0] - u.p[0]) * v.d[1] - (v.p[1] - u.p[1]) * v.d[0]) / den; return [u.p[0] + u.d[0] * k, u.p[1] + u.d[1] * k]; };
    const Z = [0, 1, 2, 3].map(i => X(D[(i + 3) % 4], D[i])); if (Z.some(p => !p)) return null;
    // Le contour déplacé doit rester un quadrilatère de carte : angles de 60 à 120°. Pas de contrôle du format ici : les largeurs
    // de liseré l'ont déjà fait, côté par côté. formeCarte s'emballe quand deux côtés deviennent parallèles sur la photo (focale
    // estimée à 11 000 px et +12 % sur un contour juste, photo normal-147632661083 du banc), et le simple rapport des longueurs
    // est faux sur une photo prise en biais (Jinzo du banc : 1,28 au lieu de 1,46 pour le bon contour).
    for (let i = 0; i < 4; i++) { const a = Z[(i + 3) % 4], b = Z[i], c = Z[(i + 1) % 4], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (lu < 8 || lv < 8 || Math.abs((u[0] * v[0] + u[1] * v[1]) / (lu * lv)) > 0.5) return null; }
    return Z.map(([x, y]) => [x / S.w, y / S.h]);
  }
  /* Le cadre au format carte reste fixe à l'écran ; c'est la photo qui bouge, grandit et tourne dessous
     (comme le recadrage d'une photo de profil). FR décrit où tombe le cadre sur la photo d'origine. */
  const LZ = 4; // grossissement des loupes
  /* Écran du 25/12/2026 (« aérer », « sobre, style Apple ») : une loupe par coin, sans rien dessus ; le coin en cours (RD.sel)
     garde sa loupe éclairée et un peu plus grande, les trois autres s'effacent. Une seule croix de flèches, cadenas au centre, le règle. */
  const CHEV = r => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" style="transform:rotate(${r}deg)"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  // Cadenas : un coin bien placé ne bouge plus par accident (demande du 05/12/2026)
  const LK = (o, t) => `<svg viewBox="0 0 16 16" width="${t}" height="${t}" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/><path d="${o ? 'M5.5 7V5a2.5 2.5 0 0 1 4.9-.7' : 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const COINS = ['Coin en haut à gauche', 'Coin en haut à droite', 'Coin en bas à droite', 'Coin en bas à gauche'];
  const lp = i => `<div class="rd-lp${RD.lock.has(i) ? ' lock' : ''}${RD.sel === i ? ' on vif' : ''}"><canvas class="rd-loupe" data-i="${i}" role="button" tabindex="0" aria-pressed="${RD.sel === i}" aria-label="${T(COINS[i])}"></canvas><span class="rd-lkb">${LK(false, 12)}</span></div>`;
  const nomCadenas = () => T(RD.lock.has(RD.sel) ? 'Déverrouiller ce coin' : 'Verrouiller ce coin');
  const croix = () => { const i = RD.sel, on = RD.lock.has(i); return `<div class="rd-croix${on ? ' lock' : ''}" role="group" aria-label="${T(COINS[i])}">${[['u', 90, 'Haut'], ['l', 0, 'Gauche'], ['r', 180, 'Droite'], ['d', -90, 'Bas']].map(([k, r, n]) => `<button type="button" class="rd-ca rd-ca-${k}" data-rc="${i}" data-k="${k}" aria-label="${T(n)}">${CHEV(r)}</button>`).join('')}<button type="button" class="rd-lk" data-rl="${i}" aria-pressed="${on}" aria-label="${nomCadenas()}">${LK(!on, 18)}</button></div>`; };
  // Coin en cours : sa loupe s'éclaire, la croix passe sur lui (sans redessiner l'écran, pour que le passage reste continu)
  function choisir(i) {
    RD.sel = i; const x = document.querySelector('.rd-croix'), on = RD.lock.has(i); if (!x) return;
    x.classList.toggle('lock', on); x.setAttribute('aria-label', T(COINS[i])); x.querySelectorAll('[data-rc]').forEach(b => { b.dataset.rc = i; });
    const k = x.querySelector('.rd-lk'); k.dataset.rl = i; k.setAttribute('aria-pressed', on); k.setAttribute('aria-label', nomCadenas()); k.innerHTML = LK(!on, 18);
    eclaire();
  }
  // Un bord ou toute la photo qui bouge : les loupes des coins concernés s'éclairent aussi le temps du geste
  function eclaire() {
    const m = document.querySelector('.rd-mid'); if (m) m.classList.toggle('main', aLaMain());
    document.querySelectorAll('.rd-lp').forEach(l => { const c = l.firstElementChild, i = +c.dataset.i, on = RD.sel === i;
      l.classList.toggle('on', on); l.classList.toggle('lock', RD.lock.has(i)); c.setAttribute('aria-pressed', on);
      l.classList.toggle('vif', on || PTS.size > 0 || !!(CD && CD.e != null && (CD.e === i || (CD.e + 1) % 4 === i))); });
  }
  const aLaMain = () => !!RD.main && peutDefaire('c');
  // Message au-dessus de « Recadrer » seulement s'il y a quelque chose à savoir ; il laisse sa place à « Annuler » au premier réglage
  function etatPhoto() {
    if (RD.doute && RD.doute === RD.src && CTR.side === 'verso') return `<div class="rd-msg${RD.vient ? ' vient' : ''}"><span class="rd-state">${T('Dos non reconnu')}</span></div>`;
    if (RD.soucis && RD.soucis.length && RD.soucisDe === RD.src) return `<div class="rd-state warn" title="${T(RD.soucis[0].l)}">⚠ ${T(RD.soucis[0].c)}</div>`;
    if (dosIci()) return `<div class="rd-msg"><span class="rd-state">${T('L’arrière est reconnu')}</span><button class="linkbtn rd-dos" data-rd="recto">${T('C’est l’avant')}</button></div>`;
    return RD.auto ? '' : `<div class="rd-msg"><span class="rd-state">${T('Carte pas trouvée')}</span></div>`;
  }
  // Fenêtre du bas de l'écran (la même que dans toute l'appli), touchée à côté : elle se ferme
  function feuille(cls, h) {
    const d = document.createElement('dialog'); d.className = 'sheet ' + cls; d.innerHTML = `<div class="sheet-in">${h}</div>`; document.body.appendChild(d);
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.showModal(); return d;
  }
  // Comment caler : montré une seule fois par appareil, puis avec le bouton « Aide »
  const AIDE_VUE = 'callit-calage-aide';
  function aideOuvre() {
    if (document.querySelector('dialog.rd-aide-f')) return;
    try { localStorage.setItem(AIDE_VUE, '1'); } catch (e) { /* stockage indisponible */ }
    const tr = d => `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    feuille('rd-aide-f', `<h2 class="h2">${T('Placer les coins')}</h2>
      <p><i>${tr('<path d="M5 20V11a6 6 0 0 1 6-6h9"/><circle cx="7" cy="7" r="2.6" fill="currentColor"/>')}</i>${T('Touche le coin à régler')}</p>
      <p><i>${tr('<path d="M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>')}</i>${T('Pose le trait vert sur son bord')}</p>
      <p><i>${LK(false, 24)}</i>${T('Bloque-le quand il est bon')}</p>
      <button type="button" class="btn primary" data-close autofocus>${T('C’est parti')}</button>`);
  }
  let aideT = null;
  function aideUneFois() {
    try { if (localStorage.getItem(AIDE_VUE)) return; } catch (e) { return; }
    clearTimeout(aideT); aideT = setTimeout(() => { if (RD.open && !CD && document.getElementById('rdview') && !document.querySelector('dialog[open]')) aideOuvre(); }, 1100); // la photo est posée, le cadre aussi
  }
  // Autre photo : au téléphone, la reprendre ou en choisir une ; sur ordinateur, le bouton ouvre directement les fichiers
  const fichier = (cls, nom, dans, id, cap) => `<label class="${cls}"${nom ? ` aria-label="${T(nom)}" title="${T(nom)}"` : ''}>${dans}<input type="file" accept="image/*"${cap ? ' capture="environment"' : ''} class="sr" id="${id}"></label>`;
  function photoBtn() {
    if (window.CallItAnnonce && CallItAnnonce.actif()) return ''; // la photo vient de l'annonce
    const ic = icon('camera', 20);
    return matchMedia('(pointer: coarse)').matches ? `<button type="button" class="btn small soft rd-photo" data-rd="photo" aria-label="${T('Autre photo')}">${ic}</button>` : fichier('btn small soft rd-photo', 'Autre photo', ic, 'ctrfile2');
  }
  function photoOuvre() {
    const d = feuille('rd-photo-f', `${fichier('btn primary', '', `${icon('camera', 18)} ${T('Reprendre la photo')}`, 'ctrfile', true)}${fichier('btn soft', '', T('Choisir une photo'), 'ctrfile2')}`);
    d.addEventListener('change', () => d.close());
  }
  function view() { const q = !scanEnCours() && typeof window.ctrDemandeEcran === 'function' ? window.ctrDemandeEcran() : ''; if (!q) setTimeout(parCarte, 60); return q || pmSliders(view0()); }
  // Calage ouvert depuis « Scanner une carte » (scanner-carte.js) : pas d'étape « Mesurer », on revient au scan (29/11/2026)
  const scanEnCours = () => !!(window.CallItScanner && window.CallItScanner.SC && window.CallItScanner.SC.recal);
  // Chaque curseur a un − à gauche et un + à droite pour avancer d'un cran
  const pmSliders = h => h.replace(/(<input type="range" id="(\w+)"[^>]*>)/g, (m, inp, id) => `<button type="button" class="rs-pm" data-rs="${id}" data-d="-1" aria-label="−">−</button>${inp}<button type="button" class="rs-pm" data-rs="${id}" data-d="1" aria-label="+">+</button>`);
  const dosIci = () => !!(RD.dosVu && CTR.side === 'verso');
  function view0() {
    const deg = Math.round(-FR.a * 1800 / Math.PI) / 10;
    // ← revient à la mesure (ou au scan) quand il y en a une ; sinon, à l'écran d'avant
    const S = window.CallItScanner, retour = CTR.img ? backBtn().replace('data-act="back"', 'data-rd="back" data-back') : backBtn();
    return `<div class="top top-start rd-top">${retour}<h1 class="title">${T('Cadrer la carte')}</h1>${photoBtn()}<button type="button" class="btn small soft" data-rd="aide">${T('Aide')}</button></div>
    <div class="pad stack rd-ecran">
      ${S && S.etapes ? S.etapes(scanEnCours() && CTR.scan ? 1 : 0) : ''}
      <div class="rd-cal stack"><div class="rd-crow">${lp(0)}<div class="rd-mid${aLaMain() ? ' main' : ''}">${etatPhoto()}<button class="btn small soft" data-rd="snap" aria-label="${T('Recadrer tout seul')}"><span class="rd-mire" aria-hidden="true">⌖</span> ${T('Recadrer')}</button>${undoBtn('c').replace('btn small', 'btn small soft')}</div>${lp(1)}</div>
      <div class="rd-view${RD.lock.size ? ' lk' : ''}" id="rdview"><canvas id="rdcv"></canvas><svg class="rd-frame" id="rdframe"><path class="rd-dim" fill-rule="evenodd"/><path class="rd-fr"/><g class="rd-es">${[0, 1, 2, 3].map(i => `<g class="rd-e" data-e="${i}"><rect class="rd-e-o" x="-22" y="-14" width="44" height="28" rx="14"/><rect class="rd-e-i" x="-13" y="-3.5" width="26" height="7" rx="3.5"/></g>`).join('')}</g><g class="rd-hs">${[0, 1, 2, 3].map(i => `<g class="rd-h" data-i="${i}"><circle class="rd-h-o" r="17"/><circle class="rd-h-i" r="6"/></g>`).join('')}</g></svg></div>
      <div class="rd-crow">${lp(3)}<div class="rd-mid">${croix()}</div>${lp(2)}</div></div>
      <button class="btn primary rd-ok" data-rd="ok">${T('Valider')}</button>
      <details class="rd-fin"${RD.fin ? ' open' : ''}><summary>${T('Réglages fins')}</summary><div class="stack" style="gap:12px;margin-top:10px">
      <label class="rd-slider"><span>${T('Échelle')}</span><input type="range" id="rdscale" min="-100" max="100" step="1" value="0"><b class="num" id="rdzoom">×1</b></label>
      <label class="rd-slider"><span>${T('Angle')}</span><input type="range" id="rdangle" min="-300" max="300" step="1" value="${Math.round(deg * 10)}"><b class="num" id="rddeg">${deg}°</b></label>
      <div class="rd-nudge"><div class="row" style="justify-content:space-between;align-items:center"><span class="small">${T('Ajuster doucement')}</span></div>
        <div class="rd-nb">${[[['l', '←'], ['r', '→'], ['u', '↑'], ['d', '↓']]].map(g => `<span class="rd-grp">${g.map(([k, s]) => `<button class="btn small" data-rn="${k}" aria-label="${k}">${s}</button>`).join('')}</span>`).join('')}</div></div>
      <div class="rd-incl">
        <div class="row" style="justify-content:space-between;align-items:center"><b class="small">${T('Inclinaison')}</b>${FR.t || FR.s || FR.q !== 1 || (FR.w || 1) !== 1 || FR.d ? `<button class="btn small" data-rd="flat">${T('Remettre à plat')}</button>` : ''}</div>
        <div class="small rd-incl-help"><b>${T('Photo prise de biais ?')}</b><ol class="rd-steps"><li>${T('Fais rouler la boule jusqu’à ce que le cadre colle à la carte.')}</li><li>${T('Affine avec les petites flèches.')}</li><li>${T('Ajuste la largeur ou la hauteur si besoin.')}</li></ol>${T('Double appui sur le pad : tout remettre à plat.')}</div>
        <div class="rd-padrow"><button type="button" class="rs-pm" data-rp="s" data-d="-1" aria-label="${T('Gauche')}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="transform:rotate(0deg)"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <div class="rd-padcol"><button type="button" class="rs-pm" data-rp="t" data-d="-1" aria-label="${T('Haut')}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="transform:rotate(90deg)"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <div class="rd-pad" id="rdpad" role="slider" aria-label="${T('Inclinaison')}"><i class="rd-pad-h"></i><i class="rd-pad-v"></i><span class="rd-ball" id="rdball"></span></div>
            <button type="button" class="rs-pm" data-rp="t" data-d="1" aria-label="${T('Bas')}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="transform:rotate(-90deg)"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
          <button type="button" class="rs-pm" data-rp="s" data-d="1" aria-label="${T('Droite')}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="transform:rotate(180deg)"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
        <div class="rd-padv"><span class="rd-pv">${T('Haut / Bas')} <b class="num" id="rdpvt">0</b></span><span class="rd-pv">${T('Gauche / Droite')} <b class="num" id="rdpvs">0</b></span></div>
        <label class="rd-slider"><span>${T('Largeur')}</span><input type="range" id="rdw" min="-50" max="50" step="1" value="${Math.round(((FR.w || 1) - 1) * 100)}"><b class="num" id="rdwv">${Math.round(((FR.w || 1) - 1) * 100)}</b></label>
        <label class="rd-slider"><span>${T('Hauteur')}</span><input type="range" id="rdq" min="-50" max="50" step="1" value="${Math.round((FR.q - 1) * 100)}"><b class="num" id="rdqv">${Math.round((FR.q - 1) * 100)}</b></label>
      </div>
      ${CTR.img ? '' : `<button class="btn small" data-rd="skip" style="align-self:flex-start">${T('Garder la photo telle quelle')}</button>`}
      </div></details>
    </div>`;
  }
  // Géométrie de l'écran : taille de la vue, cadre fixe au centre, échelle photo → écran
  function geo() {
    const v = document.getElementById('rdview'); if (!v) return null;
    const vw = v.clientWidth, vh = v.clientHeight, fh = vh * 0.84, fw = fh / RATIO;
    return { v, vw, vh, fw, fh, F: [vw / 2, vh / 2], k: fh / FR.h };
  }
  // Dessine la photo telle qu'elle tombe sous le cadre (ctx déjà placé dans le repère de l'écran)
  function paint(ctx, G) {
    ctx.translate(G.F[0], G.F[1]); ctx.rotate(-FR.a); ctx.scale(G.k, G.k); ctx.translate(-FR.c[0], -FR.c[1]);
    ctx.drawImage(RD.img, 0, 0);
  }
  // Contour du cadre aux coins arrondis, comme une vraie carte (rayon ≈ 5 % de la largeur)
  function roundPath(C, r) {
    const at = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(d / l, .5); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    let d = '';
    C.forEach((p, i) => { const a = at(p, C[(i + 3) % 4], r), b = at(p, C[(i + 1) % 4], r); d += `${i ? 'L' : 'M'}${a[0]} ${a[1]}Q${p[0]} ${p[1]} ${b[0]} ${b[1]}`; });
    return d + 'Z';
  }
  // Coins du cadre à l'écran (repère de la vue de la photo)
  function coinsEcran(G) {
    const ca = Math.cos(FR.a), sa = Math.sin(FR.a), toS = ([x, y]) => { const dx = x - FR.c[0], dy = y - FR.c[1]; return [G.F[0] + (ca * dx + sa * dy) * G.k, G.F[1] + (-sa * dx + ca * dy) * G.k]; };
    return frameCorners().map(toS);
  }
  function fit(cv) { const r = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); } return r; }
  function refresh() {
    const G = geo(); if (!G || !RD.img) return; padShow();
    const cv = document.getElementById('rdcv'), r = fit(cv), ctx = cv.getContext('2d');
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, G.vw, G.vh); ctx.save(); paint(ctx, G); ctx.restore();
    const C0 = coinsEcran(G), fr = document.getElementById('rdframe');
    // Photo qui arrive (13/12/2026) : le cadre part du tour de la photo et se resserre sur la carte, d'un seul mouvement doux
    let C = C0;
    if (RD.arrive) {
      const v = Math.max(0, Math.min(1, (performance.now() - RD.arrive) / 520)), e = 1 - Math.pow(1 - v, 3), m = 10;
      const B = [[m, m], [G.vw - m, m], [G.vw - m, G.vh - m], [m, G.vh - m]];
      C = C0.map((p, i) => [B[i][0] + (p[0] - B[i][0]) * e, B[i][1] + (p[1] - B[i][1]) * e]);
      fr.style.setProperty('--rd-a', e.toFixed(3));
      if (v < 1) requestAnimationFrame(() => { if (RD.arrive && RD.open) refresh(); }); else { RD.arrive = 0; fr.style.removeProperty('--rd-a'); }
    }
    fr.querySelectorAll('.rd-h').forEach(h => { const p = C[+h.dataset.i]; h.setAttribute('transform', `translate(${p[0]} ${p[1]})`); h.classList.toggle('on', RD.sel === +h.dataset.i); h.classList.toggle('lk', RD.lock.has(+h.dataset.i)); });
    fr.querySelectorAll('.rd-e').forEach(h => { const i = +h.dataset.e, a = C[i], b = C[(i + 1) % 4], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      h.setAttribute('transform', `translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${ang})`); h.classList.toggle('on', !!(CD && CD.e === i));
      h.classList.toggle('lk', RD.lock.has(i) && RD.lock.has((i + 1) % 4)); });
    eclaire();
    fr.setAttribute('viewBox', `0 0 ${G.vw} ${G.vh}`); const rp = roundPath(C, G.fw * 0.05); fr.querySelector('.rd-fr').setAttribute('d', rp);
    fr.querySelector('.rd-dim').setAttribute('d', `M0 0H${G.vw}V${G.vh}H0Z ${rp}`);
    document.querySelectorAll('canvas.rd-loupe').forEach(el => {
      const i = +el.dataset.i, rr = fit(el), lw = el.clientWidth, lh = el.clientHeight, c = el.getContext('2d');
      c.setTransform(rr, 0, 0, rr, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, lw, lh);
      c.save(); c.translate(lw / 2, lh / 2); c.scale(LZ, LZ); c.translate(-C0[i][0], -C0[i][1]); paint(c, G); c.restore();
      const P = C0[(i + 3) % 4], N2 = C0[(i + 1) % 4], L = p => [lw / 2 + (p[0] - C0[i][0]) * LZ, lh / 2 + (p[1] - C0[i][1]) * LZ]; // l'angle du cadre
      c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--gain').trim() || '#0a7a44'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(...L(P)); c.arcTo(lw / 2, lh / 2, ...L(N2), G.fw * 0.05 * LZ); c.lineTo(...L(N2)); c.stroke();
    });
    const sl = document.getElementById('rdangle'), deg = -FR.a * 180 / Math.PI; if (sl && document.activeElement !== sl) sl.value = Math.round(deg * 10);
    const dg = document.getElementById('rddeg'); if (dg) dg.textContent = (Math.round(deg * 10) / 10) + '°';
    const sc = document.getElementById('rdscale'); if (sc && document.activeElement !== sc && RD.h0) sc.value = Math.round(Math.log2(RD.h0 / FR.h) * 100);
    const zm = document.getElementById('rdzoom'); if (zm && RD.h0) zm.textContent = '×' + (Math.round(RD.h0 / FR.h * 10) / 10);
  }
  // Déplacer la photo de (dx, dy) pixels d'écran ; tourner/agrandir la photo autour du centre du cadre
  const movePhoto = (dx, dy, k) => { const ca = Math.cos(FR.a), sa = Math.sin(FR.a); FR.c = [FR.c[0] - (ca * dx - sa * dy) / k, FR.c[1] - (sa * dx + ca * dy) / k]; };
  const PTS = new Map(); let g0 = null, CD = null;
  // Le doigt est-il sur le rond d'un coin libre ?
  const coinPres = e => { const G = geo(); if (!G) return false; const R0 = G.v.getBoundingClientRect(), x = e.clientX - R0.left, y = e.clientY - R0.top;
    return coinsEcran(G).some((p, j) => !RD.lock.has(j) && Math.hypot(p[0] - x, p[1] - y) < 30) || bordPres(G, x, y) >= 0; };
  // Poignée au milieu d'un bord (06/12/2026) : on pousse tout le bord, seulement de travers (il reste parallèle à lui-même)
  const bordPres = (G, x, y) => { const C = coinsEcran(G); let i = -1, dmin = 26;
    C.forEach((a, j) => { const b = C[(j + 1) % 4]; if (RD.lock.has(j) && RD.lock.has((j + 1) % 4)) return; const d = Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y); if (d < dmin) { dmin = d; i = j; } });
    return i; };
  // Coin déplacé seul : l'écart du coin (FR.d) est compté dans le repère du cadre, en hauteurs de cadre ;
  // à l'écran il vaut écart × FR.h × échelle, et la loupe grossit LZ fois : le coin suit le doigt dans la loupe.
  document.addEventListener('pointermove', e => {
    if (!CD || e.pointerId !== CD.id) return; const G = geo(); if (!G) return;
    const dx = e.clientX - CD.xy[0], dy = e.clientY - CD.xy[1]; CD.xy = [e.clientX, e.clientY];
    // Rond sur la photo : le coin suit le doigt. Loupe : la photo suit le doigt sous la croix fixe (comme sur la grande vue),
    // donc le coin bouge en sens inverse ; avant, la photo partait à l'opposé du doigt dans la loupe (« inversé », 29/11).
    const D = (FR.d || [[0, 0], [0, 0], [0, 0], [0, 0]]).map(p => p.slice()), f = CD.rond ? 1 / (G.k * FR.h) : -1 / (LZ * G.k * FR.h);
    if (CD.e != null) { // bord : seulement la part du geste perpendiculaire au bord, appliquée à ses deux coins libres
      const C = coinsEcran(G), a = C[CD.e], b = C[(CD.e + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], pr = (dx * n[0] + dy * n[1]) * f;
      [CD.e, (CD.e + 1) % 4].forEach(j => { if (!RD.lock.has(j)) D[j] = [D[j][0] + n[0] * pr, D[j][1] + n[1] * pr]; });
    } else D[CD.i] = [D[CD.i][0] + dx * f, D[CD.i][1] + dy * f];
    FR.d = D; refresh();
  });
  const cdUp = e => { if (CD && e.pointerId === CD.id) { CD = null; refresh(); saveSoon(); } };
  document.addEventListener('pointerup', cdUp); document.addEventListener('pointercancel', cdUp);
  const gesture = () => {
    const v = [...PTS.values()].map(p => p.xy);
    if (v.length >= 2) { const [p, q] = v; return { two: true, d: Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ang: Math.atan2(q[1] - p[1], q[0] - p[0]), m: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }; }
    return { two: false, m: v[0] };
  };
  /* Défiler la page ne bouge plus rien (06/12/2026, « faudra vérifier qu'en scrollant tout ne dégage pas ») : au doigt, la
     photo, ses ronds et les loupes laissent défiler la page ; un geste ne part que si le doigt reste posé un instant
     (CTR_HOLD, comme les traits du centrage) avant de glisser, ou si deux doigts se posent (agrandir, tourner). */
  const HOLD = typeof CTR_HOLD === 'number' ? CTR_HOLD : 220;
  let RW = null; // doigt posé, geste pas encore décidé
  const vise = t => t && t.closest && (t.closest('#rdview') || t.closest('canvas.rd-loupe'));
  document.addEventListener('pointerdown', e => {
    if (!RD.open || e.pointerType !== 'touch' || !vise(e.target)) return;
    if (RW && RW.id !== e.pointerId && !CD) { const w = RW; RW = null; downReel(w.ev); downReel(e); return; } // 2e doigt : on agrandit / tourne
    if (CD || PTS.size) { downReel(e); return; }
    // Doigt posé sur le rond d'un coin ou la poignée d'un bord (13/12/2026 : « je peux pas recaler avec les doigts si je
    // veux aller plus vite ») : on tire tout de suite, sans attendre l'appui long qui sert à ne pas gêner le défilement
    if (e.target.closest('#rdview') && coinPres(e)) { downReel(e); return; }
    RW = { id: e.pointerId, t0: e.timeStamp, x: e.clientX, y: e.clientY, ev: { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, target: e.target, preventDefault() {} } };
  });
  document.addEventListener('pointermove', e => {
    if (!RW || e.pointerId !== RW.id) return;
    if (Math.hypot(e.clientX - RW.x, e.clientY - RW.y) < 4) return;
    const w = RW; RW = null; if (e.timeStamp - w.t0 < HOLD) return; // parti tout de suite : la page défile
    downReel(w.ev);
  });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => { if (RW && e.pointerId === RW.id) RW = null; }));
  document.addEventListener('touchstart', e => {
    if (!RD.open || !vise(e.target) || !e.cancelable) return;
    // deux doigts (agrandir, tourner) ou un doigt sur un rond / une poignée : la page ne défile pas
    if (e.touches.length >= 2 || (e.touches.length === 1 && e.target.closest('#rdview') && coinPres(e.touches[0]))) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', e => { if (RD.open && (CD || PTS.size) && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') downReel(e); });
  function downReel(e) {
    if (!RD.open || !e.target.closest) return;
    const onView = e.target.closest('#rdview'), lp = e.target.closest('canvas.rd-loupe'); if (!onView && !lp) return;
    RD.arrive = 0; push('c'); RD.main = true;
    // Un coin verrouillé : la photo ne glisse plus (sinon tous les coins bougeraient avec elle), le doigt fait défiler la page
    if (onView && RD.lock.size && !coinPres(e)) return;
    e.preventDefault();
    // Dans une loupe, le doigt déplace seulement CE coin du cadre (les trois autres restent en place)
    if (lp && RD.lock.has(+lp.dataset.i)) return;
    if (lp) { choisir(+lp.dataset.i); CD = { id: e.pointerId, i: +lp.dataset.i, xy: [e.clientX, e.clientY] }; try { lp.setPointerCapture(e.pointerId); } catch (er) {} return; }
    // Un doigt posé sur un rond de coin (ou tout près) : on tire ce coin seul, pour suivre un bord penché
    const G = geo();
    if (G && !PTS.size) {
      const R0 = G.v.getBoundingClientRect(), x = e.clientX - R0.left, y = e.clientY - R0.top, C = coinsEcran(G);
      let i = -1, dmin = 30; C.forEach((p, j) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < dmin && !RD.lock.has(j)) { dmin = d; i = j; } });
      if (i >= 0) { choisir(i); CD = { id: e.pointerId, i, xy: [e.clientX, e.clientY], rond: true }; try { G.v.setPointerCapture(e.pointerId); } catch (er) {} refresh(); return; }
      const be = bordPres(G, x, y);
      if (be >= 0) { CD = { id: e.pointerId, e: be, xy: [e.clientX, e.clientY], rond: true }; try { G.v.setPointerCapture(e.pointerId); } catch (er) {} refresh(); return; }
    }
    PTS.set(e.pointerId, { xy: [e.clientX, e.clientY], gain: 1 }); g0 = gesture();
  }
  document.addEventListener('pointermove', e => {
    const pt = PTS.get(e.pointerId); if (!pt || !g0) return; pt.xy = [e.clientX, e.clientY];
    const G = geo(); if (!G) return; const g = gesture();
    movePhoto((g.m[0] - g0.m[0]) * pt.gain, (g.m[1] - g0.m[1]) * pt.gain, G.k);
    if (g0.two && g.two) { FR.h = Math.max(10, FR.h * g0.d / g.d); FR.a -= g.ang - g0.ang; }
    g0 = g; refresh();
  });
  const up = e => { if (!PTS.has(e.pointerId)) return; PTS.delete(e.pointerId); g0 = PTS.size ? gesture() : null; eclaire(); };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('input', e => {
    if (!RD.open) return;
    if (e.target.id === 'rdangle') { FR.a = -(+e.target.value / 10) * Math.PI / 180; refresh(); }
    else if (e.target.id === 'rdw') { FR.w = 1 + +e.target.value / 100; document.getElementById('rdwv').textContent = e.target.value; refresh(); }
    else if (e.target.id === 'rdq') { FR.q = 1 + +e.target.value / 100; document.getElementById('rdqv').textContent = e.target.value; refresh(); }
    else if (e.target.id === 'rdscale' && RD.h0) { FR.h = RD.h0 / Math.pow(2, +e.target.value / 100); refresh(); }
  });
  // Pad d'inclinaison : on fait rouler la boule. Gauche / droite penche les côtés, haut / bas penche le haut et le bas.
  // Le doigt déplace la boule en relatif (pas de saut au toucher) ; double appui = remettre à plat.
  const PADMAX = 0.4; let pad0 = null, padTap = 0;
  const padShow = () => {
    const b = document.getElementById('rdball'), vt = document.getElementById('rdpvt'), vs = document.getElementById('rdpvs'); if (!b) return;
    b.style.left = (50 + (FR.s || 0) / PADMAX * 42) + '%'; b.style.top = (50 + (FR.t || 0) / PADMAX * 42) + '%';
    if (vt) vt.textContent = Math.round(FR.t * 100); if (vs) vs.textContent = Math.round((FR.s || 0) * 100);
  };
  const clampP = v => Math.max(-PADMAX, Math.min(PADMAX, Math.round(v * 1000) / 1000));
  document.addEventListener('pointerdown', e => {
    const pd = RD.open && e.target.closest && e.target.closest('#rdpad'); if (!pd) return;
    e.preventDefault(); const now = Date.now();
    if (now - padTap < 300) { FR.t = 0; FR.s = 0; padShow(); refresh(); saveSoon(); padTap = 0; return; }
    padTap = now; pad0 = { id: e.pointerId, x: e.clientX, y: e.clientY, s: FR.s || 0, t: FR.t || 0, w: pd.clientWidth };
    try { pd.setPointerCapture(e.pointerId); } catch (er) {}
  });
  document.addEventListener('pointermove', e => {
    if (!pad0 || e.pointerId !== pad0.id) return;
    const k = PADMAX / (pad0.w * 0.42) * 0.25; // sensibilité faible : il faut traverser le pad 4 fois pour aller au bout, on vise juste
    FR.s = clampP(pad0.s + (e.clientX - pad0.x) * k); FR.t = clampP(pad0.t + (e.clientY - pad0.y) * k); padShow(); refresh();
  });
  const padUp = e => { if (pad0 && e.pointerId === pad0.id) { pad0 = null; saveSoon(); } };
  document.addEventListener('pointerup', padUp); document.addEventListener('pointercancel', padUp);
  const rpStep = (k, d) => { FR[k] = clampP((FR[k] || 0) + d * 0.005); padShow(); refresh(); };
  // Ordinateur : molette = échelle, Maj + molette = angle
  document.addEventListener('wheel', e => {
    if (!RD.open || RD.lock.size || !(e.target.closest && e.target.closest('#rdview'))) return; e.preventDefault();
    if (e.shiftKey) FR.a += (e.deltaY > 0 ? 1 : -1) * Math.PI / 1800; else FR.h *= e.deltaY > 0 ? 1.01 : 0.99; refresh();
  }, { passive: false });
  window.addEventListener('resize', () => { if (RD.open) refresh(); });
  // Petits boutons : ajuster tout doucement (appui long = répète)
  const nudge = k => {
    const G = geo(); if (!G) return; const s = 0.5;
    if (k === 'l') movePhoto(-s, 0, G.k); else if (k === 'r') movePhoto(s, 0, G.k); else if (k === 'u') movePhoto(0, -s, G.k); else if (k === 'd') movePhoto(0, s, G.k);
    refresh();
  };
  let rnT = null, hlT = null; const rnStop = () => { clearTimeout(rnT); clearInterval(rnT); rnT = null; };
  // Flèche d'une loupe : le coin bouge d'un demi-point d'écran dans le sens de la flèche, son rond s'allume sur la photo
  const coinPas = (i, k) => {
    if (RD.lock.has(i)) return; const G = geo(); if (!G) return; const f = 0.5 / (G.k * FR.h), v = { u: [0, -f], d: [0, f], l: [-f, 0], r: [f, 0] }[k];
    const D = (FR.d || [[0, 0], [0, 0], [0, 0], [0, 0]]).map(p => p.slice()); D[i] = [D[i][0] + v[0], D[i][1] + v[1]]; FR.d = D;
    RD.hl = i; clearTimeout(hlT); hlT = setTimeout(() => { RD.hl = null; if (RD.open) refresh(); }, 700); refresh();
  };
  document.addEventListener('pointerdown', e => {
    const b = RD.open && e.target.closest && e.target.closest('[data-rc]'); if (!b) return; e.preventDefault();
    const i = +b.dataset.rc, k = b.dataset.k; rnStop();
    // Au doigt : le pas part au lâcher, ou après un appui immobile ; un doigt qui fait défiler la page ne pousse pas le coin
    if (e.pointerType === 'touch') { RC = { id: e.pointerId, i, k, x: e.clientX, y: e.clientY, rep: false }; rnT = setTimeout(() => { if (!RC) return; RC.rep = true; coinPas(i, k); rnT = setInterval(() => coinPas(i, k), 50); }, 400); return; }
    coinPas(i, k); rnT = setTimeout(() => { rnT = setInterval(() => coinPas(i, k), 50); }, 350);
  });
  let RC = null;
  document.addEventListener('pointermove', e => { if (RC && e.pointerId === RC.id && Math.hypot(e.clientX - RC.x, e.clientY - RC.y) > 8) { RC = null; rnStop(); } });
  document.addEventListener('pointerup', e => { if (RC && e.pointerId === RC.id) { const c = RC; RC = null; if (!c.rep) { push('c'); RD.main = true; coinPas(c.i, c.k); saveSoon(); } } }, true);
  document.addEventListener('pointercancel', e => { if (RC && e.pointerId === RC.id) { RC = null; rnStop(); } });
  document.addEventListener('pointerup', () => { if (RD.open && RD.hl != null) saveSoon(); });
  document.addEventListener('click', e => {
    const b = RD.open && e.target.closest && e.target.closest('[data-rl]'); if (!b) return;
    const i = +b.dataset.rl, on = !RD.lock.has(i); if (on) RD.lock.add(i); else RD.lock.delete(i);
    const v = document.getElementById('rdview'); if (v) v.classList.toggle('lk', RD.lock.size > 0);
    choisir(i); refresh();
  });
  // Toucher une loupe la choisit ; sur la photo, un coin bloqué aussi (un coin libre est choisi dès qu'on pose le doigt dessus)
  document.addEventListener('click', e => {
    if (!RD.open || !e.target.closest) return; const l = e.target.closest('canvas.rd-loupe'); if (l) { choisir(+l.dataset.i); refresh(); return; }
    const G = e.target.closest('#rdview') && RD.lock.size && geo(); if (!G) return;
    const R0 = G.v.getBoundingClientRect(), i = coinsEcran(G).findIndex((p, j) => RD.lock.has(j) && Math.hypot(p[0] - e.clientX + R0.left, p[1] - e.clientY + R0.top) < 30);
    if (i >= 0) { choisir(i); refresh(); }
  });
  document.addEventListener('keydown', e => { const l = RD.open && (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('canvas.rd-loupe'); if (l) { e.preventDefault(); choisir(+l.dataset.i); refresh(); } });
  document.addEventListener('pointerdown', e => {
    const b = RD.open && e.target.closest && e.target.closest('[data-rn]'); if (!b) return; e.preventDefault();
    rnStop(); nudge(b.dataset.rn); rnT = setTimeout(() => { rnT = setInterval(() => nudge(b.dataset.rn), 50); }, 350);
  });
  document.addEventListener('pointerdown', e => {
    const b = RD.open && e.target.closest && e.target.closest('[data-rp]'); if (!b) return; e.preventDefault();
    const k = b.dataset.rp, d = +b.dataset.d; rnStop(); rpStep(k, d); rnT = setTimeout(() => { rnT = setInterval(() => rpStep(k, d), 60); }, 350);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, rnStop));
  const rsStep = (id, d) => { const i = document.getElementById(id); if (!i) return; i.value = +i.value + d; i.dispatchEvent(new Event('input', { bubbles: true })); };
  document.addEventListener('pointerdown', e => {
    const b = RD.open && e.target.closest && e.target.closest('[data-rs]'); if (!b) return; e.preventDefault();
    push('c'); rnStop(); rsStep(b.dataset.rs, +b.dataset.d); rnT = setTimeout(() => { rnT = setInterval(() => rsStep(b.dataset.rs, +b.dataset.d), 60); }, 350);
  });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-rs]')) e.preventDefault(); }, true);
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('rd-fin')) RD.fin = e.target.open; }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-rd]'); if (!b) return;
    const a = b.dataset.rd;
    if (a === 'recto') { const f = RD.dosVu; RD.dosVu = null; if (!f) return; ctrFace('recto'); RD.sansDos = true; ctrLoad(f); return; }
    if (a === 'ok') { if (b.disabled) return; b.disabled = true; RD.valide = true; RD.dosVu = null; const W = RD.img.naturalWidth, H = RD.img.naturalHeight; RD.q = frameCorners().map(([x, y]) => [x / W, y / H]);
      // La carte se remet à plat sous les yeux (13/12/2026) ; la vraie remise à plat (apply) se fait quand elle est posée
      const A = window.CallItRedresseAnim, v = document.getElementById('rdview');
      // Départ = l'écran tel qu'il est (coins du cadre à l'écran) ; arrivée = la carte sur l'écran suivant, à la place exacte de la photo
      // redressée (marge MARGIN autour de la carte) : on ne voit qu'une seule image qui passe d'un écran à l'autre
      const G = geo(), cible = () => { const im = document.querySelector('#ctrwrap img'); if (!im || !im.complete || !im.naturalWidth || RD.open) return null;
        const r = im.getBoundingClientRect(); if (!r.width) return null; const fx = MARGIN / (1 + 2 * MARGIN), fy = MARGIN / (RATIO + 2 * MARGIN);
        return { left: r.left + r.width * fx, top: r.top + r.height * fy, width: r.width * (1 - 2 * fx), height: r.height * (1 - 2 * fy) }; };
      if (A && v && G) A.jouer({ el: v, src: RD.src, w: W, h: H, q: RD.q, S0: coinsEcran(G), pendant: () => apply(true), cible, plat: () => CTR.img, marge: MARGIN }); else pause().then(() => apply(true)); }
    else if (a === 'aide') aideOuvre();
    else if (a === 'photo') photoOuvre();
    else if (a === 'skip') apply(false);
    else if (a === 'back') { RD.open = false; RD.back = false; render(); window.scrollTo(0, 0); }
    else if (a === 'again' && RD.src) { RD.back = !!CTR.img; RD.qBack = RD.q && RD.q.map(p => p.slice()); RD.open = true; render(); window.scrollTo(0, 0); }
    else if (a === 'undo') undo();
    else if (a === 'flat') { push('c'); FR.t = 0; FR.s = 0; FR.q = 1; FR.w = 1; FR.d = null; render(); saveSoon(); }
    else if (a === 'snap') {
      // « Recadrer tout seul » : les bords dans toute la photo ; si rien, l'IA quand elle est disponible
      if (b.disabled) return; b.disabled = true; push('c'); b.classList.add('cherche'); b.setAttribute('aria-busy', 'true');
      pause().then(() => {
      if (snapAnywhere()) { RD.auto = true; RD.main = false; render(); saveSoon(); toast(T('Cadre collé aux bords de la carte')); }
      else if (window.CallItIA && CallItIA.ready() && !RD.iaWait) {
        const src = RD.src; RD.iaWait = true; toast(T('Recherche de la carte…'));
        CallItIA.coins(src).then(r => { RD.iaWait = false; if (RD.src !== src) return; if (r.err || !r.q) { RD.auto = false; toast(T('Carte pas trouvée : place le cadre avec les doigts')); } else { frameFromQuad(r.q); RD.auto = true; RD.main = false; } render(); saveSoon(); });
      } else { RD.auto = false; render(); toast(T('Carte pas trouvée : place le cadre avec les doigts')); }
      });
    }
  });

  // Écran de la question : chaque état arrive une seule fois en mouvement (jamais rejoué quand la page est redessinée).
  // La photo monte à sa place, puis la carte proposée se retourne à côté d'elle et son nom apparaît.
  function entreQuestion() {
    if (window.ctrLectAnime) window.ctrLectAnime();
    const R = typeof CTR !== 'undefined' && CTR && CTR.rec, g = document.querySelector('.ctr-qui-grand'); if (!R || !g || !g.animate) return;
    const st = R.etat === 'lecture' ? 'lecture' : R.non ? 'choix' : 'carte', avant = R.vuEtat; if (avant === st) return; R.vuEtat = st;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const doux = 'cubic-bezier(.3,.7,.2,1)';
    if (!avant) g.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: doux });
    if (st === 'carte') {
      const c = g.querySelector('.mc-row > span.mc-art'), t = g.querySelector('.mc-row > .stack');
      if (c) c.animate([{ transform: 'perspective(600px) rotateY(88deg)' }, { transform: 'perspective(600px) rotateY(0deg)' }], { duration: 420, easing: doux });
      if (t) t.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 120, easing: doux, fill: 'backwards' });
    } else if (st === 'choix') g.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: doux });
  }
  // La photo part de la vignette de la question et se pose là où le calage la dessine (même place, même angle) : une seule
  // image qui passe d'un écran à l'autre, en transform seulement. Le cadre vert ne se pose qu'une fois la photo arrivée.
  function volPhoto(r0, src) {
    const G = geo(), v = G && G.v; if (!v || !src || !v.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    const R = v.getBoundingClientRect(), W = RD.img.naturalWidth, H = RD.img.naturalHeight, w = W * G.k, hh = H * G.k;
    // Centre de la photo à l'écran (même calcul que paint)
    const ca = Math.cos(FR.a), sa = Math.sin(FR.a), dx = W / 2 - FR.c[0], dy = H / 2 - FR.c[1];
    const cx = R.left + G.F[0] + (ca * dx + sa * dy) * G.k, cy = R.top + G.F[1] + (-sa * dx + ca * dy) * G.k;
    const im = document.createElement('img'); im.src = src; im.alt = ''; im.className = 'rd-vol-ph';
    im.style.cssText = `position:fixed;left:${cx - w / 2}px;top:${cy - hh / 2}px;width:${w}px;height:${hh}px;z-index:60;pointer-events:none;transform-origin:50% 50%;will-change:transform`;
    const e0 = Math.max(r0.width / w, r0.height / hh), tx = r0.left + r0.width / 2 - cx, ty = r0.top + r0.height / 2 - cy;
    // La photo ne dépasse pas du cadre noir à l'arrivée : même découpe que lui
    const clipFin = `inset(${Math.max(0, R.top - (cy - hh / 2))}px ${Math.max(0, cx + w / 2 - R.right)}px ${Math.max(0, cy + hh / 2 - R.bottom)}px ${Math.max(0, R.left - (cx - w / 2))}px round 12px)`;
    v.classList.add('rd-vol'); const pad = v.closest('.pad'); if (pad) pad.classList.add('rd-entre');
    document.body.append(im);
    const fin = () => { im.remove(); v.classList.remove('rd-vol'); if (pad) pad.classList.remove('rd-entre'); RD.reperage = null; if (RD.open) { RD.arrive = performance.now(); refresh(); } };
    const an = im.animate([{ transform: `translate(${tx}px, ${ty}px) scale(${e0})`, clipPath: 'inset(0px round 6px)' }, { transform: `rotate(${-FR.a}rad)`, clipPath: clipFin }], { duration: 460, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
    an.onfinish = fin; an.oncancel = fin; setTimeout(() => { if (im.isConnected) fin(); }, 900);
    return true;
  }
  /* ---------- Branchement dans le rendu de #/centrage ---------- */
  // #/analyse et #/analysis sont l'écran du centrage (app.js réécrit l'adresse, mais on ne dépend pas de l'ordre)
  const route = () => { const r = ADR.hash.replace(/^#\/?/, '').split(/[/?]/)[0]; return r === 'analyse' || r === 'analysis' ? 'centrage' : r; };
  ecran(function () {
    if (DB && route() === 'centrage' && RD.open && RD.src) {
      // « Analyse terminée » restait par-dessus le calage quand on touchait Recaler (29/11/2026) : on le referme
      if (window.CallItAttente && CallItAttente.ouvert() && !(CallItAttente.davance && CallItAttente.davance())) CallItAttente.fermer(); // pas l'écran ouvert d'avance par « Lancer l'analyse » (17/12/2026)
      if (typeof CTR !== 'undefined' && CTR.rec) CTR.rec.debut = false; // la photo est chargée : c'est le calage qui tient l'écran
      const h = view();
      // De « C'est bien elle ? » au calage (16/12/2026 : « Caler la carte apparaît d'un coup ») : la photo de la question
      // vole jusqu'à sa place dans le cadre noir, le reste de l'écran arrive en même temps, puis le cadre vert se pose.
      const ph0 = h.indexOf('id="rdview"') >= 0 ? document.querySelector('.ctr-qui-grand .ctr-qui-ph') : null;
      const r0 = ph0 && ph0.getBoundingClientRect(), src0 = ph0 && ph0.src;
      app.innerHTML = h; document.title = 'Centrage · CallIt!';
      if (h.indexOf('id="rdview"') < 0) { entreQuestion(); return true; } // « C'est bien elle ? » d'abord : le calage s'ouvre à la réponse
      refresh(); aideUneFois();
      if (r0 && r0.width && volPhoto(r0, src0)) return true;
      // Photo qui arrive : le cadre vert se pose en douceur sur la carte (13/12/2026)
      if (RD.reperage) { RD.reperage = null; if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { RD.arrive = performance.now() + 120; refresh(); } }
      return true;
    }
    if (route() !== 'centrage') RD.open = false;
    return () => { // une fois l'écran dessiné
      if (route() !== 'centrage') return;
      if (!restored) { restored = true; if (!CTR.img && !RD.src) restore(); }
      if (!CTR.img && RD.src && !RD.open) {
        // Photo chargée mais calage quitté : on la reprend là où on en était
        const t = app.querySelector('.face');
        if (t && !app.querySelector('[data-rd="again"]')) t.insertAdjacentHTML('afterend', `<button class="btn small primary" data-rd="again" style="align-self:flex-start">${T('Reprendre ma photo')}</button>`);
      }
    };
  });

  /* ---------- Annuler (retour en arrière) et sauvegarde automatique du travail en cours ----------
     Chaque geste (trait déplacé, cadre bougé, petit bouton, curseur) garde d'abord l'état d'avant :
     « Annuler » y revient, une étape à la fois. Le travail (photos, calage, traits, recto et verso) est
     gardé sur l'appareil (IndexedDB) : fermer l'appli ou revenir en arrière ne fait rien perdre. */
  const UNDO = { m: [], c: [] };
  // Un appui sans effet (toucher une loupe pour la choisir) n'allume pas « Annuler »
  const peutDefaire = k => { const cur = k === 'm' ? snapM() : snapC(); return UNDO[k].some(st => st !== cur); };
  function undoBtn(k) { return `<button class="btn small" data-rd="undo" data-k="${k}"${peutDefaire(k) ? '' : ' disabled'}>↶ ${motDefaire()}</button>`; }
  const snapM = () => JSON.stringify({ L: CTR.L, sel: CTR.sel, arc: window.CallItCourbe ? CallItCourbe.etat() : null });
  const snapC = () => JSON.stringify(FR);
  function push(k) {
    const st = k === 'm' ? snapM() : snapC(), u = UNDO[k];
    if (u[u.length - 1] !== st) { u.push(st); if (u.length > 80) u.shift(); }
  }
  function undo() {
    const k = RD.open ? 'c' : 'm', u = UNDO[k]; if (!u.length) return;
    const cur = k === 'm' ? snapM() : snapC(); let st = u.pop();
    while (st === cur && u.length) st = u.pop(); // un geste sans effet ne compte pas
    if (st === cur) return;
    const o = JSON.parse(st);
    if (k === 'm') { CTR.L = o.L; CTR.sel = o.sel; if (window.CallItCourbe) CallItCourbe.remet(o.arc); } else Object.assign(FR, o);
    render(); saveSoon();
  }
  // Avant chaque geste, on garde l'état (phase de capture : avant que le geste ne change quoi que ce soit)
  document.addEventListener('pointerdown', e => {
    if (route() !== 'centrage' || !e.target.closest) return;
    // Un geste à la main sur le cadre : l'image partagée ne dira plus « Photo redressée automatiquement » (vu sur la Mew, 29/11/2026)
    if (RD.open) { if (e.target.closest('[data-rn], [data-rc], [data-rp], #rdpad, .rd-slider input, [data-rd="flat"], .rs-pm')) { push('c'); RD.main = true; } }
    else if (CTR.L && e.target.closest('#ctrwrap, #vcloupe, [data-act="ctrnudge"], .vc-barre input')) push('m');
  }, true);
  document.addEventListener('keydown', e => { if (RD.open && e.target.closest && e.target.closest('.rd-slider input')) push('c'); }, true);
  const refreshUndo = () => { document.querySelectorAll('[data-rd="undo"]').forEach(b => { b.disabled = !peutDefaire(b.dataset.k); }); if (RD.open) eclaire(); };
  ['pointerup', 'change'].forEach(t => document.addEventListener(t, () => { if (route() === 'centrage') { setTimeout(refreshUndo, 0); saveSoon(); } }));

  // Recto / verso : chaque face garde aussi sa photo d'origine et son calage
  const RDF = {};
  let RDT = 0; // rdPut : une photo chargée pendant le changement de face passe avant le calage gardé de cette face
  const rdSnap = () => RD.src ? { src: RD.src, fich: RD.fich, fr: { ...FR }, auto: RD.auto, main: !!RD.main, h0: RD.h0, q: RD.q, w: RD.img && RD.img.naturalWidth, h: RD.img && RD.img.naturalHeight } : null;
  function rdPut(o, done) {
    const tok = ++RDT;
    if (!o) { RD.src = null; RD.img = null; if (done) done(); return; }
    const img = new Image(); img.onload = () => { if (tok !== RDT) return; RD.img = img; RD.src = o.src; RD.fich = o.fich; Object.assign(FR, o.fr); RD.auto = o.auto; RD.main = !!o.main; RD.h0 = o.h0; RD.q = o.q; if (done) done(); }; img.src = o.src;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act="ctrside"]'); if (!b || b.dataset.v === CTR.side) return;
    RDF[CTR.side] = rdSnap(); const to = b.dataset.v; UNDO.m = []; UNDO.c = [];
    RD.src = null; RD.img = null; rdPut(RDF[to], () => { if (RDF[to]) render(); saveSoon(); }); // rien à recharger : app/actions.js dessine l'autre face juste après
  }, true);

  // Sauvegarde sur l'appareil
  let restored = false, saveT = null;
  const idb = () => new Promise((ok, ko) => { const r = indexedDB.open('callit-centrage', 1); r.onupgradeneeded = () => r.result.createObjectStore('w'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const idbDo = (mode, f) => idb().then(db => new Promise((ok, ko) => { const t = db.transaction('w', mode), st = t.objectStore('w'), r = f(st); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }));
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(save, 600); }
  // Une analyse en échec ou en cours ne se garde pas : revenue d'une sauvegarde, elle bloquait la face sur « L'IA n'a pas pu
  // lire cette image » ou « L'IA examine la carte… », sans bouton pour relancer (vu le 28/11/2026 sur le Gengar).
  const sansEchec = f => { if (f && f.ia && (f.ia.err || f.ia.wait)) { f = { ...f }; delete f.ia; } return f; };
  const finGarde = url => { const o = FIN.get(url); return o ? { q: o.q, r: o.r } : null; }, finRend = (url, o, rd) => { if (url && o && o.q && o.r && rd && rd.src) noteFin(url, { src: rd.src, q: o.q, r: o.r }); };
  function save() {
    if (!CTR.img && !RD.src) return;
    if (window.CallItAnnonce && CallItAnnonce.actif()) return; // photo d'un vendeur eBay : jamais gardée (licence eBay, 04/12/2026)
    const faces = {}; for (const k of ['recto', 'verso']) faces[k] = k === CTR.side ? null : { ...sansEchec(CTR.faces[k] || {}), rd: RDF[k] || null, fin: finGarde((CTR.faces[k] || {}).img) };
    const w = { at: Date.now(), side: CTR.side, key: CTR.key, img: CTR.img, L: CTR.L, sel: CTR.sel, rd: rdSnap(), fin: finGarde(CTR.img), open: RD.open, faces };
    try { idbDo('readwrite', st => st.put(JSON.parse(JSON.stringify(w, (k, v) => k === 'fich' ? undefined : v)), 'work')).catch(() => {}); } catch (e) { /* stockage indisponible */ }
  }
  function restore() {
    try {
      idbDo('readonly', st => st.get('work')).then(w => {
        if (!w || CTR.img || RD.src || route() !== 'centrage') return;
        if (!w.at || Date.now() - w.at > 30 * 60e3) return; // vieux travail (une autre carte, plus tôt) : on part de zéro
        if (w.key && CTR.key && w.key !== CTR.key) return; // le travail gardé est celui d'une autre carte
        CTR.side = w.side || 'recto'; if (w.key && !CTR.key) CTR.key = w.key; CTR.img = w.img || null; CTR.L = w.L || null; CTR.sel = w.sel || 0;
        for (const k of ['recto', 'verso']) { const f = w.faces && w.faces[k]; if (f) { RDF[k] = f.rd || null; if (f.rd) origNote(f.img, f.rd.src); finRend(f.img, f.fin, f.rd); delete f.rd; delete f.fin; CTR.faces[k] = sansEchec(f); } }
        if (w.rd) origNote(w.img, w.rd.src); finRend(w.img, w.fin, w.rd);
        rdPut(w.rd, () => { RD.open = false; render(); // on revient sur l'écran avec « Prendre une photo » et « Reprendre ma photo », jamais bloqué dans le calage
           if (typeof toast === 'function') toast(T('Ton centrage en cours est revenu')); });
      }).catch(() => {});
    } catch (e) { /* stockage indisponible */ }
  }
  // ctrRepart (app/centrage.js) : on oublie aussi les calages des deux faces et la sauvegarde sur l'appareil
  document.addEventListener('callit-ctr-repart', () => {
    clearTimeout(saveT); delete RDF.recto; delete RDF.verso; RD.src = null; RD.img = null; RD.open = false; UNDO.m = []; UNDO.c = [];
    try { idbDo('readwrite', st => st.delete('work')).catch(() => {}); } catch (e) { /* stockage indisponible */ }
  });
  /* « Scanner une carte » (scanner-carte.js) : la photo est calée toute seule quand ses coins sont trouvés, sans passer par
     l'écran du calage. Sinon le calage reste ouvert (RD.open) : scanner-carte.js l'affiche dans #/analyse. */
  // q0 : contour déjà connu par le dessin de la carte (empreinte.js redresser), à confirmer ensuite avec son image, sauf s'il vient des bords (sur)
  function chargerAuto(file, q0, sur) {
    return new Promise(done => {
      const ko = () => { loadFail(); done({ ok: false, err: true }); }, r = new FileReader();
      r.onerror = ko;
      r.onload = () => { const img0 = new Image(); img0.onerror = ko; img0.onload = () => pause().then(() => shrink(img0, r.result, async (img, src) => {
        try {
          RDT++; UNDO.m = []; UNDO.c = []; RD.back = false; CTR.img = null; CTR.L = null; CTR.ia = null;
          await pause(); const det = q0 ? { q: q0, ok: !!sur } : detectCorners(img); RD.src = src; RD.fich = { de: src, f: file }; RD.img = img; RD.q = det.q; RD.auto = det.ok;
          await pause(); let trouve = false; if (q0) { frameFromQuad(q0); refineSnap(q0); trouve = !!sur; RD.auto = trouve; } else trouve = frameFrom(det.q, det.ok); RD.h0 = FR.h; await pause();
          const W = img.naturalWidth, H = img.naturalHeight; RD.q = frameCorners().map(([x, y]) => [x / W, y / H]); if (!q0) BRUTS.set(file, brut(trouve, det, RD.q, W, H));
          // Ce que l'appli voit sur la photo (reflet, lumière, flou) et repérage des bords montré à l'ouverture du calage (13/12/2026)
          const AN = window.CallItRedresseAnim; RD.soucis = AN && AN.soucis ? AN.soucis(img, RD.q, !!det.ok) : []; RD.soucisDe = src; RD.reperage = { ok: !!det.ok };
          // Carte coupée par le bord de la photo (15/12/2026, Lugia couché) : le cadre la prend entière, au-delà de la photo, et on le dit
          const coupee = RD.q.some(([x, y]) => x < -0.015 || y < -0.015 || x > 1.015 || y > 1.015);
          if (coupee) RD.soucis = [{ c: 'Carte coupée', l: 'Carte coupée : prends-la en entier dans la photo' }, ...RD.soucis.filter(o => o.c !== 'Carte pas repérée')];
          // Coins pas trouvés (08/12/2026 : « caler la carte et faire le centrage à la suite, sans sortir ») : la photo
          // est calée au mieux tout de suite, et « Caler la carte » s'ouvrira juste avant les traits de cette face
          apply(true, () => done({ ok: !!det.ok && trouve && !coupee, carre: coinsCarres(), aCaler: !det.ok || !trouve || coupee }));
        } catch (e) { ko(); }
      })); img0.src = r.result; };
      r.readAsDataURL(file);
    });
  }
  /* Calage automatique, carte remise droite comprise : { res, file, su }. La carte reconnue couchée ou à l'envers, c'est la photo entière qui
     tourne, dès l'aperçu. file : la photo gardée ; su : son sens
     est connu. o.texte : lecture du sens par le texte quand le dessin n'est pas reconnu (scanner-carte.js). */
  async function chargerDroit(file, o = {}) {
    const E = window.CallItEmpreinte, rend = (res, f, su) => ({ res, file: f, su: !!su }), res = await chargerAuto(file);
    if (res.err || CTR.side !== 'recto' || !E || !E.redresser || !E.on()) return rend(res, file);
    const t0 = RDT, ici = () => RDT === t0, droit = await E.redresser(file, frameCorners().map(([x, y]) => [x / RD.img.naturalWidth, y / RD.img.naturalHeight]));
    if (!ici()) return rend(res, file); // une autre photo entre-temps
    try {
      if (droit) {
        let r2 = await chargerAuto(droit.file);
        if (!r2.err && !(await E.montre(droit.file, frameCorners().map(([x, y]) => [x / RD.img.naturalWidth, y / RD.img.naturalHeight])))) r2 = await chargerAuto(droit.file, droit.q, droit.bords); // les bords ont pris autre chose que la carte
        if (!r2.err) return rend(r2, droit.file, true);
        await chargerAuto(file);
      } else if (droit === null) { // carte pas reconnue : le sens de son texte
        const n = o.texte ? await o.texte(file) : null, t = n ? await E.quart(file, n) : null; if (!ici()) return rend(res, file);
        if (n === 0) return rend(res, file, true);
        if (t) { const r2 = await chargerAuto(t); if (!r2.err) return rend(r2, t, true); await chargerAuto(file); }
        else if (res.ok && auBord(RD.q)) { RD.soucis = [{ c: 'Carte coupée', l: 'Carte coupée : prends-la en entier dans la photo' }]; return rend({ ...res, ok: false, aCaler: true }, file); }
      } else return rend(res, file, true);
    } catch (e) { /* photo d'origine gardée */ }
    return rend(res, file);
  }
  // « Mesurer le centrage » : la photo est déjà à l'écran, elle tourne si la carte y est couchée ou à l'envers, tant que la personne n'a rien réglé
  async function remetDroite(file) {
    const E = window.CallItEmpreinte, t0 = RDT, libre = () => RDT === t0 && RD.open && !RD.main && !RD.back && CTR.side === 'recto'; if (!E || !E.redresser || !E.on() || !libre()) return;
    const cadre = () => frameCorners().map(([x, y]) => [x / RD.img.naturalWidth, y / RD.img.naturalHeight]), droit = await E.redresser(file, cadre()); if (!droit || !libre()) return;
    const u = await new Promise((ok, ko) => { const r = new FileReader(); r.onerror = ko; r.onload = () => ok(r.result); r.readAsDataURL(droit.file); }), im = await chargeImg(u); if (!libre()) return;
    ouvre(im, u, droit.file); if (!(await E.montre(droit.file, cadre()).catch(() => true)) && RD.src === u && !RD.main) { frameFromQuad(droit.q); refineSnap(droit.q); RD.auto = !!droit.bords; RD.q = cadre(); }
    if (RD.src === u && RD.open) render();
  }
  /* 24/12/2026 (Minidraco Team Rocket : contour « sûr » posé sur le cadre intérieur) : une carte a des coins arrondis. Au moins
     deux coins carrés et aucun arrondi : le contour est douteux, scanner-carte.js le vérifie avec l'image de la carte. */
  function coinsCarres() { const S = pix(RD.img), ar = coinsArrondis(S, RD.q.map(([x, y]) => [x * S.w, y * S.h])); return ar.filter(x => x === 0).length >= 2 && !ar.includes(1); }
  /* Contours retrouvés grâce à l'image de la carte reconnue (contour-ref.js, 15/12/2026) : quand les bords n'ont pas suffi,
     on cherche le dessin de la carte dans la photo. Le cadre est posé sur les 4 coins trouvés (orientation comprise : carte
     couchée ou à l'envers, elle revient debout) ; le calage reste à valider par la personne. Renvoie true si le cadre a bougé,
     'garde' si le contour déjà trouvé sur les bords est confirmé par l'image et gardé tel quel, 'approx' si la carte a été
     retrouvée de justesse (souple, contour-ref.js) : bonne carte, bord juste à 1 % près environ, à vérifier avant de mesurer.
     18/12/2026 (Gengar Gym Heroes : recto 36/64 au lieu de 46/54) : l'image de la carte dit OÙ est la carte, les bords de la
     photo disent où elle S'ARRÊTE. L'image de référence peut être un scan rogné (vieux sets) : le cadre qu'elle donne est alors
     plus petit que la carte, et le recalage fin l'accrochait au bas du cadre jaune. Désormais :
     - le contour trouvé sur les bords, s'il entoure ce cadre de près, est gardé (seule l'orientation vient de l'image) ;
     - sinon, pour un scan rogné, le bord de la carte est le premier bord net au-delà du cadre (versDehors) ;
     - sans bord net, le cadre de l'image est posé tel quel et la carte reste « pas repérée » : à caler à la main.
     29/12/2026 (Noctali VMAX sur fond noir : « comment il peut pas reprendre les contours selon l'original ? ») : un
     contour qui semblait sûr n'était jamais comparé à l'image. o.verifie : il l'est aussi, et seule une carte retrouvée pour de
     bon (trouver, sans les rattrapages) peut le remplacer ; au moindre doute, il reste tel quel. */
  // Le contour E (trouvé par les bords) et le cadre R (venu de l'image) désignent-ils la même carte ? Coins en px de la photo.
  // Renvoie le décalage k (E[(i + k) % 4] est le coin i de la carte), ou -1. Scan rogné : E doit entourer R, de 5 % au plus.
  function accordRef(E, R, rognee) {
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), h = (len(R[0], R[3]) + len(R[1], R[2])) / 2 || 1;
    let k = 0, dk = Infinity; for (let t = 0; t < 4; t++) { const d = R.reduce((v, p, i) => v + len(E[(i + t) % 4], p), 0); if (d < dk) { dk = d; k = t; } }
    const ok = R.every((p, i) => {
      const e = E[(i + k) % 4]; if (!rognee) return len(e, p) <= h * 0.015;
      // écart du coin le long de chacun des deux côtés qui en partent : vers l'intérieur (0,6 % au plus) ou vers l'extérieur (5 % au plus)
      return [R[(i + 1) % 4], R[(i + 3) % 4]].every(n => { const l = len(p, n) || 1, v = ((e[0] - p[0]) * (n[0] - p[0]) + (e[1] - p[1]) * (n[1] - p[1])) / l; return v <= h * 0.006 && v >= -h * 0.05; });
    });
    return ok ? k : -1;
  }
  // Cadre venu d'un scan rogné, déjà posé (frameFromQuad) : le bord de la carte est le premier bord net juste au-delà, sur les
  // 4 côtés. Renvoie les 4 coins (fractions de la photo) ou null si un côté n'a pas de bord net ou si la forme n'est pas une carte.
  function versDehors(q) {
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, s2 = snapEdges({ dedans: 0.006, dehors: 0.05 });
    if (!s2 || !formeCarte(s2, W, H)) return null;
    return s2.every((p, i) => Math.hypot((p[0] - q[i][0]) * W, (p[1] - q[i][1]) * H) < FR.h * 0.075) ? s2 : null;
  }
  // Tous les coins de C (px) sont dans le quadrilatère Q (px), à tol près
  function dansQuad(C, Q, tol) {
    const aire = Q.reduce((v, p, i) => { const n = Q[(i + 1) % 4]; return v + p[0] * n[1] - n[0] * p[1]; }, 0), sg = aire > 0 ? 1 : -1;
    return C.every(([x, y]) => Q.every((p, i) => { const n = Q[(i + 1) % 4], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1; return sg * ((n[0] - p[0]) * (y - p[1]) - (n[1] - p[1]) * (x - p[0])) / l >= -tol; }));
  }
  /* Contrôle rapide d'un contour qui semble sûr : on l'ajuste sur l'image de la carte (affiner, 0,1 s, contre 0,8 s pour trouver).
     S'il ne bouge presque pas, il est bon. Mesuré le 29/12/2026 : contours justes, 1 % au plus ; faux, 3 % ou plus. Une image
     rognée (vieux sets) est plus petite que la carte : on tolère davantage. C : coins en px de la photo. */
  function contourConfirme(img, ref, C) {
    const W = img.naturalWidth, H = img.naturalHeight, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), h = (len(C[0], C[3]) + len(C[1], C[2])) / 2 || 1;
    try { const X = window.CallItContourRef, a = X.affiner(img, ref, C.map(([x, y]) => [x / W, y / H])), tol = X.rognee(ref) ? 0.045 : 0.015;
      return !!a && a.s >= 0.5 && a.q.every(([x, y], i) => len([x * W, y * H], C[i]) <= h * tol);
    } catch (e) { return true; }
  }
  async function parReference(url, o) {
    const img = RD.img, src = RD.src, face0 = CTR.side; if (!img || !url || !window.CallItContourRef) return false;
    let ref = null; try { ref = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = url; }); } catch (e) { return false; }
    if (RD.img !== img || RD.src !== src || (o && o.si && !o.si())) return false; // une autre photo entre-temps, ou plus sur l'écran qui l'a demandé
    const W = img.naturalWidth, H = img.naturalHeight, verifie = !!(o && o.verifie);
    // Les 4 côtés suivent un bord net d'un bout à l'autre : c'est le vrai bord, plus sûr que l'image (Gengar Diamant et Perle : l'image le
    // décalait de 3 %). Mesuré le 29/12/2026 : ce Gengar 1, contours faux 0,96 au plus.
    if (verifie && (frameCover(img, frameCorners().map(([x, y]) => [x / W, y / H])) >= 0.97 || contourConfirme(img, ref, frameCorners()))) return 'garde';
    // o.doux (Scanner) : l'écran répond pendant ces longs calculs ; la photo, la face ou l'écran ont donc pu changer avant la fin
    const doux = !!(o && o.doux), change = () => doux && (RD.img !== img || RD.src !== src || CTR.side !== face0 || !!(o.si && !o.si()));
    let r = null; try { r = await window.CallItContourRef[doux ? 'trouverDoux' : 'trouver'](img, ref, { souple: !(o && o.bleu) && !verifie }); } catch (e) { r = null; }
    if (change()) return false;
    if (verifie && (!r || !formeCarte(r.q, W, H))) return false;
    if (!r && !(o && o.bleu) && RD.auto && !RD.main && window.CallItContourRef.affiner) {
      // 21/12/2026 (Mewtwo-ex, petite photo floue) : image de la carte pas retrouvée dans la photo. On part du contour
      // des bords et on l'ajuste sur l'image de la carte ; gardé seulement si la ressemblance monte nettement et qu'il bouge peu.
      let a = null, rg = true; try { rg = window.CallItContourRef.rognee(ref); if (!rg) a = window.CallItContourRef.affiner(img, ref, frameCorners().map(([x, y]) => [x / W, y / H])); } catch (e) { a = null; }
      if (a && a.s >= 0.55 && a.s >= a.s0 + 0.05) r = { q: a.q, n: 0, s: a.s, rognee: false, affine: true };
    }
    // 28/12/2026 (Lugia 30 ans dans l'ombre) : dessin pas retrouvé pour de bon, contour vérifié sans tenir compte de la lumière
    // ou retrouvé par peu de points (17 pour ce Lugia, et un cadre de travers) : le nouveau contour doit alors ressembler nettement plus.
    if (!verifie && (!r || r.souple || r.affine || r.n < 40) && !(o && o.bleu) && RD.auto && !RD.main && window.CallItContourRef.caler) {
      let a = null; try { a = await window.CallItContourRef[doux ? 'calerDoux' : 'caler'](img, ref, [frameCorners().map(([x, y]) => [x / W, y / H]), ...(r ? [r.q] : [])]); } catch (e) { a = null; }
      if (a && a.s >= 0.35 && (!r || a.s >= a.ss[1] + 0.06) && formeCarte(a.q, W, H)) r = { q: a.q, n: 0, s: a.s, rognee: window.CallItContourRef.rognee(ref), souple: a.s < 0.42, cale: true };
    }
    if (change() || RD.img !== img || CTR.side !== face0) return false;
    if (!r || !formeCarte(r.q, W, H)) {
      // Carte introuvable par son image, et le contour des bords ne lui ressemble pas du tout (cartes bien calées : 0,29 au moins,
      // contours absurdes : 0,13 au plus, 24/12/2026) : il est retiré, cadre neutre au milieu, à caler à la main
      let n = 1; if (!(o && (o.bleu || o.suite)) && RD.auto && !RD.main) try { n = window.CallItContourRef.note(img, ref, frameCorners().map(([x, y]) => [x / W, y / H])); } catch (e) { n = 1; }
      if (n < 0.2) {
        push('c'); cadreNeutre(W, H); RD.auto = false; RD.q = frameCorners().map(([x, y]) => [x / W, y / H]);
        if (!(RD.soucis || []).length) RD.soucis = [{ c: 'Carte pas repérée', l: 'Carte pas repérée : pose-la sur un fond uni, sans motif' }];
        if (RD.open) { render(); saveSoon(); } else await new Promise(fin => apply(true, fin));
      }
      return false;
    }
    const frac = P => P.map(([x, y]) => [x / W, y / H]), Rpx = r.q.map(([x, y]) => [x * W, y * H]);
    // Le contour déjà trouvé sur la photo par les bords (pas le cadre posé par défaut, ni un cadre réglé à la main)
    const E = RD.auto && !RD.main ? frameCorners() : null, k = E ? accordRef(E, Rpx, !!r.rognee) : -1;
    const Ek = k >= 0 ? frac(E.map((p, i) => E[(i + k) % 4])) : null;
    let pose = null, garde = false, sur = true; // pose : le cadre à poser (null = on garde celui des bords)
    if (Ek && (!r.rognee || verifie || estCarte(Ek))) garde = true; // même carte, et coins arrondis vus sur la photo : c'est bien son bord
    else if (r.rognee) {
      const av = snapC(); frameFromQuad(r.q); const s2 = versDehors(r.q); Object.assign(FR, JSON.parse(av));
      // Le premier bord net au-delà du cadre est celui que les bords avaient trouvé (à 0,8 % près) : on garde ce contour
      if (Ek && (!s2 || s2.every((p, i) => Math.hypot((p[0] - Ek[i][0]) * W, (p[1] - Ek[i][1]) * H) < FR.h * 0.008))) garde = true;
      else if (s2) pose = s2;
      else if (verifie) return false;
      else { pose = r.q; sur = false; } // aucun bord net autour : cadre de l'image, plus petit que la carte, à caler à la main
    }
    if (garde && o && o.bleu) {
      // 21/12/2026 : dos en sleeve sur fond clair, contour des bords et image du dos d'accord à 1,5 % près mais tous deux un peu
      // sur la sleeve (à droite et en bas). La fin du bleu, trouvée sur les 4 côtés, est le vrai bord : elle remplace le contour.
      const Epx = Ek.map(([x, y]) => [x * W, y * H]), hc = (Math.hypot(Epx[3][0] - Epx[0][0], Epx[3][1] - Epx[0][1]) + Math.hypot(Epx[2][0] - Epx[1][0], Epx[2][1] - Epx[1][1])) / 2;
      let b = null; try { b = bordBleu(Epx) || bordQuad(Epx); } catch (e) { b = null; }
      const ec = b ? b.map((p, i) => Math.hypot(p[0] - Epx[i][0], p[1] - Epx[i][1])) : [];
      if (b && !b.deduit && formeCarte(frac(b), W, H) && ec.every(d => d < hc * 0.03) && ec.some(d => d > hc * 0.004)) { pose = frac(b); garde = false; }
    }
    if (!garde && !pose && !r.rognee) { let b = null; try { b = await bordsDessin(img, r.q, ref, !!(o && o.bleu)); } catch (e) { b = null; } if (change() || RD.img !== img || RD.src !== src || CTR.side !== face0) return false; if (b) { pose = b.q; RD.fin = { src, q: b.q, cadre: b.cadre }; } }
    if (garde) {
      if (k) { push('c'); frameFromQuad(Ek); } // carte à l'envers ou couchée : même contour, remis debout
    } else {
      const av = snapC(); push('c'); frameFromQuad(pose || r.q);
      if (!pose && o && o.bleu) { // dos : chaque côté posé sur la fin du bord bleu (bordBleu), sinon le cadre de l'image tel quel
        const F0 = frameCorners(), b = bordBleu(F0), Wp = img.naturalWidth, Hp = img.naturalHeight;
        let bleuOk = false;
        if (b && formeCarte(b.map(([x, y]) => [x / Wp, y / Hp]), Wp, Hp) && b.every((p, i) => Math.hypot(p[0] - F0[i][0], p[1] - F0[i][1]) < FR.h * 0.045)) { frameFromQuad(b.map(([x, y]) => [x / Wp, y / Hp])); bleuOk = !b.deduit; }
        // 20/12/2026 (dos d'un Feunard V, sans sleeve, « callage horrible ») : les bords nets de la photo avaient trouvé
        // la carte au pixel près, et l'image du dos posait le cadre 1 à 2 % à côté, sur le fond. L'image du dos sert à trouver la
        // carte DANS une sleeve ou un toploader : son cadre doit tenir dans le contour des bords. S'il en sort, on garde les bords.
        // 21/12/2026 (Lugia 30 ans en sleeve sur fond clair : « le bord bleu est mal reconnu ») : cette règle rendait
        // la main aux bords de la photo, qui avaient pris la sleeve sur deux côtés. Quand la fin du bleu a été trouvée pour de bon
        // sur les 4 côtés (bleuOk), c'est elle le bord de la carte, même si elle dépasse un peu du contour des bords.
        if (E && !bleuOk && !dansQuad(frameCorners(), E, FR.h * 0.004)) { Object.assign(FR, JSON.parse(av)); UNDO.c.pop(); garde = true; }
      } else if (!pose) { const m = E && !r.rognee ? unCoinFaux(E, Rpx) : null; if (m) frameFromQuad(frac(m));
        else { // contour calé sur l'image : chaque côté fini là où la couleur de la bordure s'arrête, si les 4 côtés le permettent
          let b = null; if (r.cale) try { b = bordQuad(Rpx); } catch (e) { b = null; }
          if (b && formeCarte(frac(b), W, H) && b.every((p, i) => Math.hypot(p[0] - Rpx[i][0], p[1] - Rpx[i][1]) < FR.h * 0.02)) frameFromQuad(frac(b)); else refineSnap(r.q, o && o.serre); } }
    }
    RD.q = frameCorners().map(([x, y]) => [x / W, y / H]); RD.auto = sur; RD.main = false;
    const coupee = RD.q.some(([x, y]) => x < -0.015 || y < -0.015 || x > 1.015 || y > 1.015);
    RD.soucis = (RD.soucis || []).filter(o => (o.c !== 'Carte pas repérée' || !sur) && o.c !== 'Carte coupée');
    if (!sur && !RD.soucis.length) RD.soucis.push({ c: 'Carte pas repérée', l: 'Carte pas repérée : pose-la sur un fond uni, sans motif' });
    if (coupee) RD.soucis.unshift({ c: 'Carte coupée', l: 'Carte coupée : prends-la en entier dans la photo' });
    RD.soucisDe = src;
    if (garde && !k) { if (RD.open) render(); saveSoon(); return 'garde'; } // rien n'a bougé : la photo remise à plat reste la même
    if (RD.open) { render(); saveSoon(); return garde ? 'garde' : r.souple ? 'approx' : true; }
    await new Promise(fin => apply(true, fin)); return garde ? 'garde' : r.souple ? 'approx' : true;
  }
  /* Dos des cartes d'Europe et des États-Unis (18/12/2026 : « même dans une sleeve, tu es incapable de t'arrêter aux
     contours bleus »). Le dos est toujours le même : son image (img/dos-pokemon.webp, carte entière aux coins arrondis) sert de
     référence comme le dessin d'un recto reconnu. Le bord bleu foncé du dos est le bord de la carte : le cadre s'y pose même
     quand les bords de la photo ont pris la sleeve ou la toploader. Toujours essayé sur la face du verso (Pokémon) : la recherche
     elle-même vérifie que la photo remise à plat ressemble au dos (sinon rien ne bouge). Le dos japonais (bord jaune) n'a pas encore
     d'image de référence. */
  /* Bord bleu du dos (18/12/2026, vraie photo en sleeve : le cadre donné par l'image du dos tombait 1,5 % trop haut).
     Le cadre de l'image est juste à 2-3 % près ; chaque côté est ensuite posé là où le bleu du bord s'arrête : le long de
     50 traits perpendiculaires au côté, la couleur du bord bleu est relevée juste à l'intérieur, puis on avance vers
     l'extérieur jusqu'au premier changement franc de couleur (sleeve sombre, sleeve bleue plus claire, fond) ; une droite passe
     par ces points (les points isolés sont écartés). Un côté sans bord net (reflet blanc de la sleeve sur le bord) est placé par le format de la carte (63 × 88)
     à partir des trois autres. q : 4 coins en pixels de la photo, renvoie 4 coins en pixels ou null. */
  function bordBleu(q) {
    const S = pix(RD.img), W0 = RD.img.naturalWidth, k = S.w / W0, P = q.map(([x, y]) => [x * k, y * k]);
    const col = (x, y) => { x = Math.max(0, Math.min(S.w - 1, Math.round(x))); y = Math.max(0, Math.min(S.h - 1, Math.round(y))); const o = (y * S.w + x) * 4; return [S.d[o], S.d[o + 1], S.d[o + 2]]; };
    const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), h = (len(P[0], P[3]) + len(P[1], P[2])) / 2; if (h < 120) return null;
    const N = 141, pas = 0.0005, o0 = -0.035, off = []; for (let i = 0; i < N; i++) off.push(o0 + i * pas);
    const cotes = [];
    for (let sd = 0; sd < 4; sd++) {
      const A = P[sd], B = P[(sd + 1) % 4], L = len(A, B), tx = (B[0] - A[0]) / L, ty = (B[1] - A[1]) / L, nx = ty, ny = -tx, pts = [];
      for (let j = 0; j < 50; j++) {
        const u = 0.1 + 0.8 * j / 49, cx = A[0] + (B[0] - A[0]) * u, cy = A[1] + (B[1] - A[1]) * u, C = [];
        for (let i = 0; i < N; i++) { const x = cx + nx * off[i] * h, y = cy + ny * off[i] * h, a1 = col(x - tx * 3, y - ty * 3), a2 = col(x, y), a3 = col(x + tx * 3, y + ty * 3); C.push([0, 1, 2].map(c => (a1[c] + a2[c] + a3[c]) / 3)); }
        // couleur du bord bleu : médiane entre -2,6 % et -1,6 % (le cadre de l'image est juste à 2 % près)
        const ref = [0, 1, 2].map(c => { const v = []; for (let i = 0; i < N; i++) if (off[i] >= -0.026 && off[i] <= -0.016) v.push(C[i][c]); v.sort((x, y) => x - y); return v[v.length >> 1]; });
        if (ref[2] - (ref[0] + ref[1]) / 2 < 20) continue; // pas du bleu ici (reflet de la sleeve) : ce point ne compte pas
        // écart = surtout la perte du bleu (une sleeve sur fond noir ne change la couleur que de 40), plus l'écart de couleur
        const bl = c => c[2] - (c[0] + c[1]) / 2, b0 = bl(ref), dist = C.map(c => 2 * Math.abs(bl(c) - b0) + (Math.abs(c[0] - ref[0]) + Math.abs(c[1] - ref[1]) + Math.abs(c[2] - ref[2])) / 2), T = 60;
        // depuis le bord bleu, le premier endroit où la couleur change franchement (sur 0,2 % au moins) : la fin de la carte
        let i0 = off.findIndex(o => o >= -0.026); while (i0 < N - 1 && !(dist[i0] < T && dist[i0 + 1] < T)) i0++;
        let e = -1; for (let i = i0; i < N - 4; i++) if (dist[i] >= T && dist[i + 1] >= T && dist[i + 2] >= T && dist[i + 3] >= T) { e = i; break; }
        if (e > 0) pts.push([u, off[e] - pas / 2]);
      }
      // droite offset = a + b·u, en écartant deux fois les points loin d'elle
      let pp = pts, ab = null;
      for (let it = 0; it < 3 && pp.length >= 12; it++) {
        const n = pp.length, mu = pp.reduce((t, p) => t + p[0], 0) / n, mo = pp.reduce((t, p) => t + p[1], 0) / n;
        let sxy = 0, sxx = 0; for (const [u, o] of pp) { sxy += (u - mu) * (o - mo); sxx += (u - mu) ** 2; }
        const b = sxx ? sxy / sxx : 0, a = mo - b * mu; ab = [a, b];
        const r = pp.map(([u, o]) => Math.abs(a + b * u - o)), med = r.slice().sort((x, y) => x - y)[Math.floor(n / 2)];
        pp = pp.filter((p, i) => r[i] <= Math.max(0.002, med * 2.5));
      }
      // le cadre de l'image est juste à 2 % près et presque parallèle au bord : un côté plus loin ou plus penché est un faux bord
      cotes.push(ab && pp.length >= 12 && Math.abs(ab[0]) <= 0.02 && Math.abs(ab[0] + ab[1]) <= 0.02 && Math.abs(ab[1]) <= 0.012 ? { a: ab[0], b: ab[1] } : null);
    }
    const manque = cotes.filter(c => !c).length; if (manque > 1) return null;
    if (manque === 1) { // côté sans bord net : le format de la carte le place, depuis le côté opposé
      const i = cotes.indexOf(null), m = j => cotes[j].a + cotes[j].b / 2, R = 63 / 88;
      const v = i === 1 || i === 3 ? R * (1 + m(0) + m(2)) - R - m(4 - i) : (R + m(1) + m(3)) / R - 1 - m(2 - i);
      cotes[i] = { a: v, b: 0 };
    }
    const ligne = sd => { const A = P[sd], B = P[(sd + 1) % 4], L = len(A, B), nx = (B[1] - A[1]) / L, ny = -(B[0] - A[0]) / L, c = cotes[sd];
      return [[A[0] + nx * c.a * h, A[1] + ny * c.a * h], [B[0] + nx * (c.a + c.b) * h, B[1] + ny * (c.a + c.b) * h]]; };
    const inter = (l1, l2) => { const r = [l1[1][0] - l1[0][0], l1[1][1] - l1[0][1]], s2 = [l2[1][0] - l2[0][0], l2[1][1] - l2[0][1]], cr = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(cr) < 1e-9) return null;
      const t = ((l2[0][0] - l1[0][0]) * s2[1] - (l2[0][1] - l1[0][1]) * s2[0]) / cr; return [l1[0][0] + r[0] * t, l1[0][1] + r[1] * t]; };
    const C = [0, 1, 2, 3].map(i => inter(ligne((i + 3) % 4), ligne(i)));
    if (C.some(c => !c)) return null;
    const out = C.map(([x, y]) => [x / k, y / k]); out.deduit = manque > 0; return out;
  }
  /* Recto dans une sleeve (21/12/2026, Lugia 30 ans sur fond clair : « les photos ne sont plus remises droites ») :
     les bords de la photo avaient 3 coins sur la carte et le 4e sur la sleeve, et l'image de la carte, à 2 % près, donnait un
     cadre de travers. Quand 3 coins des bords (E) tombent d'accord avec l'image (R) et qu'un seul s'en écarte, le côté fautif
     est repris : depuis l'intérieur de la carte, le premier changement franc de couleur vers l'extérieur (comme bordBleu), le
     long de 50 traits, puis une droite. E, R : 4 coins en px de la photo. Renvoie les 4 coins (ordre de R) ou null. */
  function unCoinFaux(E, R) {
    const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), h = (len(R[0], R[3]) + len(R[1], R[2])) / 2; if (!(h > 120)) return null;
    let k = 0, dk = Infinity; for (let t = 0; t < 4; t++) { const d = R.reduce((v, p, i) => v + len(E[(i + t) % 4], p), 0); if (d < dk) { dk = d; k = t; } }
    const Q = R.map((p, i) => E[(i + k) % 4]), loin = Q.map((p, i) => len(p, R[i]) > h * 0.03);
    if (loin.filter(Boolean).length !== 1) return null;
    const c = loin.indexOf(true), S = pix(RD.img), kk = S.w / RD.img.naturalWidth, sc = p => [p[0] * kk, p[1] * kk];
    const dist = (p, a, b) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (len(a, b) || 1);
    const L = [0, 1, 2, 3].map(i => [sc(Q[i]), sc(Q[(i + 1) % 4])]); let repris = 0; // côté i : du coin i au coin i + 1
    for (const sd of [(c + 3) % 4, c]) {
      if (dist(R[c], Q[sd], Q[(sd + 1) % 4]) <= h * 0.018) continue; // ce côté passe bien par le coin de l'image : il est bon
      const l = bordCote(S, sd === c ? sc(R[c]) : L[sd][0], sd === c ? L[sd][1] : sc(R[c]), h * kk); if (!l) return null;
      L[sd] = l; repris++;
    }
    if (!repris) return null;
    const inter = (l1, l2) => { const r = [l1[1][0] - l1[0][0], l1[1][1] - l1[0][1]], s2 = [l2[1][0] - l2[0][0], l2[1][1] - l2[0][1]], cr = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(cr) < 1e-9) return null;
      const t = ((l2[0][0] - l1[0][0]) * s2[1] - (l2[0][1] - l1[0][1]) * s2[0]) / cr; return [l1[0][0] + r[0] * t, l1[0][1] + r[1] * t]; };
    const C = [0, 1, 2, 3].map(i => inter(L[(i + 3) % 4], L[i])); if (C.some(p => !p)) return null;
    const out = C.map(([x, y]) => [x / kk, y / kk]), W = RD.img.naturalWidth, H = RD.img.naturalHeight;
    // le coin repris reste près de l'image (2,5 %), les 3 autres ne bougent presque pas, et la forme reste celle d'une carte
    if (len(out[c], R[c]) > h * 0.025 || out.some((p, i) => i !== c && len(p, Q[i]) > h * 0.012) || !formeCarte(out.map(([x, y]) => [x / W, y / H]), W, H)) return null;
    return out;
  }
  // Les 4 côtés par bordCote (dos dont le bord bleu paraît gris sous une lumière chaude : bordBleu ne le reconnaît pas). Q en px
  // de la photo ; renvoie les 4 coins ou null si un côté manque.
  function bordQuad(Q) {
    const S = pix(RD.img), kk = S.w / RD.img.naturalWidth, P = Q.map(p => [p[0] * kk, p[1] * kk]), len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const h = (len(P[0], P[3]) + len(P[1], P[2])) / 2; if (!(h > 120)) return null;
    const L = [0, 1, 2, 3].map(i => bordCote(S, P[i], P[(i + 1) % 4], h)); if (L.some(l => !l)) return null;
    const inter = (l1, l2) => { const r = [l1[1][0] - l1[0][0], l1[1][1] - l1[0][1]], s2 = [l2[1][0] - l2[0][0], l2[1][1] - l2[0][1]], cr = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(cr) < 1e-9) return null;
      const t = ((l2[0][0] - l1[0][0]) * s2[1] - (l2[0][1] - l1[0][1]) * s2[0]) / cr; return [l1[0][0] + r[0] * t, l1[0][1] + r[1] * t]; };
    const C = [0, 1, 2, 3].map(i => inter(L[(i + 3) % 4], L[i])); if (C.some(p => !p)) return null;
    return C.map(([x, y]) => [x / kk, y / kk]);
  }
  // Un côté (de A à B, px de l'image réduite S, carte à droite du sens A → B) : la droite où la couleur de la carte s'arrête
  function bordCote(S, A, B, h) {
    const col = (x, y) => { x = Math.max(0, Math.min(S.w - 1, Math.round(x))); y = Math.max(0, Math.min(S.h - 1, Math.round(y))); const o = (y * S.w + x) * 4; return [S.d[o], S.d[o + 1], S.d[o + 2]]; };
    const N = 141, pas = 0.0005, o0 = -0.035, off = []; for (let i = 0; i < N; i++) off.push(o0 + i * pas);
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, tx = (B[0] - A[0]) / L, ty = (B[1] - A[1]) / L, nx = ty, ny = -tx, pts = [];
    for (let j = 0; j < 50; j++) {
      const u = 0.1 + 0.8 * j / 49, cx = A[0] + (B[0] - A[0]) * u, cy = A[1] + (B[1] - A[1]) * u, C = [];
      for (let i = 0; i < N; i++) { const x = cx + nx * off[i] * h, y = cy + ny * off[i] * h, a1 = col(x - tx * 3, y - ty * 3), a2 = col(x, y), a3 = col(x + tx * 3, y + ty * 3); C.push([0, 1, 2].map(c => (a1[c] + a2[c] + a3[c]) / 3)); }
      // couleur de la carte : médiane entre -3 % et -1,8 % ; seuil : 3 fois ce qui varie déjà là (paillettes d'un bord holo), 70 au moins
      const dans = []; for (let i = 0; i < N; i++) if (off[i] >= -0.03 && off[i] <= -0.018) dans.push(i);
      const ref = [0, 1, 2].map(c => { const v = dans.map(i => C[i][c]).sort((x, y) => x - y); return v[v.length >> 1]; });
      const d = C.map(c => Math.abs(c[0] - ref[0]) + Math.abs(c[1] - ref[1]) + Math.abs(c[2] - ref[2]));
      const bruit = dans.map(i => d[i]).sort((x, y) => x - y)[Math.floor(dans.length * 0.8)], T = Math.max(70, bruit * 3);
      let e = -1; for (let i = dans[dans.length - 1]; i < N - 4; i++) if (d[i] >= T && d[i + 1] >= T && d[i + 2] >= T && d[i + 3] >= T) { e = i; break; }
      if (e > 0) pts.push([u, off[e] - pas / 2]);
    }
    let pp = pts, ab = null;
    for (let it = 0; it < 3 && pp.length >= 12; it++) {
      const n = pp.length, mu = pp.reduce((t, p) => t + p[0], 0) / n, mo = pp.reduce((t, p) => t + p[1], 0) / n;
      let sxy = 0, sxx = 0; for (const [u, o] of pp) { sxy += (u - mu) * (o - mo); sxx += (u - mu) ** 2; }
      const b = sxx ? sxy / sxx : 0, a = mo - b * mu; ab = [a, b];
      const r = pp.map(([u, o]) => Math.abs(a + b * u - o)), med = r.slice().sort((x, y) => x - y)[Math.floor(n / 2)];
      pp = pp.filter((p, i) => r[i] <= Math.max(0.002, med * 2.5));
    }
    if (!ab || pp.length < 20 || Math.abs(ab[0]) > 0.025 || Math.abs(ab[0] + ab[1]) > 0.025) return null;
    return [[A[0] + nx * ab[0] * h, A[1] + ny * ab[0] * h], [B[0] + nx * (ab[0] + ab[1]) * h, B[1] + ny * (ab[0] + ab[1]) * h]];
  }
  /* Carte sous plastique (02/01/2027, Pikachu-ex en toploader : 39/61 à l'avant au lieu de 48/52) : l'image de la carte
     disait bien OÙ elle est, puis chaque côté allait seul au saut de couleur le plus proche, souvent le bord du plastique. Or les
     quatre côtés se tiennent : le dessin a une taille fixe, donc ce que la bordure perd à gauche, elle le gagne à droite (pareil en
     haut et en bas). Le dessin est d'abord calé finement sur la photo (centrage-or.js, retrouve) : on sait alors où tomberaient
     les bords d'une carte parfaitement centrée. Ensuite les deux côtés d'en face sont cherchés ENSEMBLE, à 2,2 mm au plus de là : la
     paire de droites la mieux suivie dont les deux écarts se compensent. Le plastique n'a jamais son pendant de l'autre côté.
     q : cadre venu de l'image (fractions). Renvoie { q (fractions) } ou null au moindre doute : les règles
     d'avant prennent alors la suite. */
  const SURS = new Set(); // photos à plat dont les bords viennent de bordsDessin : centrage-courbe.js ne les cherche plus loin
  async function bordsDessin(img, q, ref, dos, dbg) {
    const OR = window.CallItOr; if (!OR || !OR.retrouve) return null;
    const W = img.naturalWidth, H = img.naturalHeight, LM = 63, HM = 88, p0 = mettreAPlat(img, q, 0.07, 900), plat = await chargeImg(p0.url);
    const D = await OR.retrouve(plat, [p0.r[0] * 100, p0.r[2] * 100, p0.r[1] * 100, p0.r[3] * 100], ref); if (!D) return null;
    const coins = [[0, 0], [LM, 0], [LM, HM], [0, HM]], ap = (h, x, y) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
    const versPhoto = homography(coins, q.map(([x, y]) => [x * W, y * H])), nominal = coins.map(([x, y]) => { const d = D.at(x, y); return ap(versPhoto, x + d[0], y + d[1]); });
    const S = pix(img), k = S.w / W, M = homography(coins, nominal.map(([x, y]) => [x * k, y * k])); // mm de la carte centrée → photo
    const N = 40, PAS = 0.1, R = 3, n = Math.round(2 * R / PAS) + 1, L = [], LU = [];
    for (let c = 0; c < 4; c++) { // haut, droite, bas, gauche ; t : distance au bord nominal, vers l'extérieur (mm)
      const lg = c % 2 ? HM : LM, pt = (u, t) => c === 0 ? [u, -t] : c === 1 ? [LM + t, u] : c === 2 ? [u, HM + t] : [-t, u], G = [], lus = []; LU.push(lus);
      for (let j = 0; j < N; j++) {
        const u0 = lg * (0.09 + 0.82 * j / (N - 1)), C = [];
        for (let i = -4; i < n + 4; i++) { const t = -R + i * PAS, m = [0, 0, 0]; let nb = 0; for (let e = -3; e <= 3; e++) { const a = coul(S, ...ap(M, ...pt(u0 + e * 0.22, t))); if (a) { m[0] += a[0]; m[1] += a[1]; m[2] += a[2]; nb++; } } C.push(nb > 4 ? m.map(v => v / nb) : null); }
        const g = new Float32Array(n); for (let i = 0; i < n; i++) { const a = [0, 0, 0], b = [0, 0, 0]; let ok = true; for (let e = 1; e <= 4 && ok; e++) { const x = C[i + 4 - e], y = C[i + 3 + e]; if (!x || !y) { ok = false; break; } for (let z = 0; z < 3; z++) { a[z] += x[z] / 4; b[z] += y[z] / 4; } } g[i] = ok ? dc(a, b) : 0; }
        G.push(g); lus.push(C);
      }
      // droites possibles : écart o au milieu, pente s (mm d'un bout à l'autre). Un point compte selon son saut de couleur, comparé aux sauts les plus
      // francs de ce côté : un fond moucheté en a partout, mais de petits
      const max = G.map(g => g.reduce((m, v) => Math.max(m, v), 0)).sort((x, y) => x - y), cap = Math.max(60, Math.min(260, max[N >> 1])), fits = [];
      for (let o = -2.2; o <= 2.2001; o += PAS) for (let s = -0.9; s <= 0.9001; s += 0.15) {
        let v = 0, vus = 0; for (let j = 0; j < N; j++) { const z = (o + s * (j / (N - 1) - 0.5) + R) / PAS, i = Math.floor(z), f = z - i, g = (G[j][i] || 0) * (1 - f) + (G[j][i + 1] || 0) * f; v += Math.min(1, g / cap); if (g > cap * 0.35) vus++; }
        fits.push({ o, s, v: v / N - Math.abs(s) * 0.03, vus: vus / N });
      }
      L.push(fits);
    }
    /* Sleeve à fond noir (02/01/2027, Lugia 30 ans) : son bord brillant fait un saut bien plus fort que celui de la carte, 0,4 mm plus haut, et aucune paire
       ne se compensait. Quand on n'en trouve pas, chaque côté part de son saut le plus franc ; si la couleur de la bordure s'arrête avant lui, il
       recule jusque-là, au même endroit dans les trois tiers. */
    const recule = c => { const f = L[c].reduce((r, x) => x.vus >= 0.9 && x.o <= 2 && (!r || x.v > r.v) ? x : r, null); if (!f || f.v < 0.7) return null;
      const med = (z, a, b) => { const v = [[], [], []]; for (let j = z * 13; j < z * 13 + 14; j++) for (let t = a; t <= b + 0.001; t += PAS) { const x = LU[c][j][Math.round((f.o + f.s * (j / (N - 1) - 0.5) + t + R) / PAS) + 4]; if (x) for (let q = 0; q < 3; q++) v[q].push(x[q]); } return v[0].length > 9 ? v.map(l => l.sort((x, y) => x - y)[l.length >> 1]) : null; }, fins = [];
      for (let z = 0; z < 3; z++) { const d = med(z, -1.7, -1.2), i = med(z, -0.2, -0.1), e = med(z, 0.3, 0.5); if (!d || !i || !e) return null;
        const D = dc(d, i); if (D < 0.35 * dc(i, e) || D < 30) { fins.push(0); continue; } // la bordure va bien jusqu'au saut
        let t = -1.1; for (; t < -0.1; t += PAS) { const x = med(z, t - 0.05, t + 0.05); if (x && dc(d, x) > D * 0.5) break; } fins.push(t); }
      return Math.max(...fins) - Math.min(...fins) > 0.35 ? null : { ...f, o: f.o + fins.reduce((x, y) => x + y, 0) / 3, s: f.s + fins[2] - fins[0] }; };
    const best = [], seuls = [];
    for (const [a, b] of [[0, 2], [3, 1]]) { let m = null;
      const A = L[a].filter(f => f.vus >= 0.55), B = L[b].filter(f => f.vus >= 0.55);
      for (const x of A) for (const y of B) { const e = Math.max(0, Math.abs(x.o + y.o - 0.15) - 0.2); if (e > 0.5) continue; const v = x.v + y.v - e * 1.2 - Math.abs(x.o - y.o) * 0.02; if (!m || v > m.v) m = { v, x, y }; }
      // un côté qu'on ne voit pas bien, un côté à peine suivi alors qu'un saut deux fois plus net existe tout près, ou deux bordures à plus de 2,2 mm l'une de l'autre : la paire est douteuse
      const net = f => f.reduce((v, x) => Math.max(v, x.v), 0), faible = (f, l) => f.v < 0.42 || (f.v < 0.5 && f.v < net(l) * 0.55);
      if (!m || Math.abs(m.x.o) > 2.1 || Math.abs(m.y.o) > 2.1 || faible(m.x, L[a]) || faible(m.y, L[b]) || Math.abs(m.x.o - m.y.o) > 2.2) {
        const x = recule(a), y = x && recule(b); if (!y || Math.abs(x.o + y.o - 0.15) > 0.7 || Math.abs(x.o - y.o) > 2.2) return null; // rien de sûr : on ne dit rien
        m = { x, y }; seuls.push(a, b); }
      best[a] = m.x; best[b] = m.y; }
    /* Ombre de la carte sur la table : lumière de côté, la carte posée sur le plastique laisse à côté d'elle une bande sombre de 0,3 à 1 mm, dont
       le bord est plus franc que celui d'une carte à bordure noire ou bleu nuit. Une ombre a la teinte du fond, en plus sombre : on
       la reconnaît à cela, et le côté rentre jusqu'à l'endroit où la couleur de la bordure s'arrête, le même dans les trois tiers du côté. */
    const ombre = c => { const f = best[c], tiers = [0, 1, 2].map(z => { const P = []; for (let t = -2; t <= 0.9001; t += PAS) { const v = [[], [], []]; for (let j = z * 13; j < z * 13 + 14; j++) { const a = LU[c][j][Math.round((f.o + f.s * (j / (N - 1) - 0.5) + t + R) / PAS) + 4]; if (a) for (let q = 0; q < 3; q++) v[q].push(a[q]); } P.push(v.map(l => l.sort((x, y) => x - y)[l.length >> 1])); } return P; });
      const at = t => Math.round((t + 2) / PAS), mo = (P, a, b) => [0, 1, 2].map(q => { let r = 0, m = 0; for (let i = at(a); i <= at(b); i++) { r += P[i][q]; m++; } return r / m; }), fins = [];
      for (const P of tiers) { if (P.some(x => x.some(y => y == null))) return;
        const b = mo(P, 0.4, 0.8), i0 = mo(P, -0.35, -0.15), c0 = mo(P, -1.9, -1.3), lum = x => x[0] + x[1] + x[2], k1 = lum(i0) / (lum(b) || 1);
        if (k1 < 0.15 || k1 > 0.7 || dc(i0, b.map(v => v * k1)) > 0.12 * lum(b) * k1 + 12) return; // pas la teinte du fond assombrie
        let e = null, pic = 0; for (let i = at(-1.1); i <= at(-0.2); i++) pic = Math.max(pic, dc(P[i], c0)); if (pic < Math.max(40, lum(c0) / 3 * 0.5)) return;
        for (let i = at(-1.2); i <= at(-0.2); i++) if (dc(P[i], c0) >= pic * 0.4) { e = i * PAS - 2; break; } if (e == null || e > -0.25) return;
        // filet clair entre l'ombre et la bordure : la tranche blanche du carton, qui fait partie de la carte
        const h = P.slice(at(-1.1), at(-0.2) + 1).reduce((m, x, i) => lum(x) > lum(m.x) ? { x, i } : m, { x: [0, 0, 0], i: 0 }); if (lum(h.x) > lum(i0) * 1.15) e = (h.i + at(-1.1)) * PAS - 2 + 0.05;
        fins.push(e); }
      if (Math.max(...fins) - Math.min(...fins) > 0.35) return;
      best[c] = { ...f, o: f.o + fins.reduce((x, y) => x + y, 0) / 3, s: f.s + (fins[2] - fins[0]) * 1.5, ombre: true }; };
    for (let c = 0; c < 4; c++) { if (seuls.includes(c)) continue; const f = best[c]; ombre(c); if (best[c] !== f && Math.abs(best[c].o + best[(c + 2) % 4].o - 0.15) > 0.5) best[c] = f; }
    const dr = c => { const f = best[c], lg = c % 2 ? HM : LM, pt = (u, t) => c === 0 ? [u, -t] : c === 1 ? [LM + t, u] : c === 2 ? [u, HM + t] : [-t, u], t = u => f.o + f.s * ((u / lg - 0.09) / 0.82 - 0.5); return [pt(0, t(0)), pt(lg, t(lg))]; };
    const inter = (l1, l2) => { const r = [l1[1][0] - l1[0][0], l1[1][1] - l1[0][1]], s2 = [l2[1][0] - l2[0][0], l2[1][1] - l2[0][1]], cr = r[0] * s2[1] - r[1] * s2[0], t = ((l2[0][0] - l1[0][0]) * s2[1] - (l2[0][1] - l1[0][1]) * s2[0]) / (cr || 1e-9); return [l1[0][0] + r[0] * t, l1[0][1] + r[1] * t]; };
    const out = [inter(dr(3), dr(0)), inter(dr(0), dr(1)), inter(dr(1), dr(2)), inter(dr(2), dr(3))].map(([x, y]) => ap(M, x, y)).map(([x, y]) => [x / k / W, y / k / H]);
    if (!formeCarte(out, W, H)) return null;
    /* Le cadre imprimé, tant qu'on y est : sa place dans le dessin est connue (dos : mesurée sur son image ; avant : 2,5 mm des quatre côtés si
       l'image officielle le montre, à 0,25 mm près, sinon on n'en dit rien). Dans l'ombre du plastique, les traits verts s'en écartaient de 0,7 mm. */
    let b = dos ? [2.9, 3.3, 3.5, 3.4] : null; // gauche, droite, haut, bas
    if (!b && CTR.type === 'cls') try { const l = ctrDetect(ref, { x: 0, y: 0, bords: [0, 0, 0, 100, 0, 0, 0, 100] }, 'cls'); if ([l[1] * 0.63, (100 - l[2]) * 0.63, l[5] * 0.88, (100 - l[6]) * 0.88].every(v => Math.abs(v - 2.5) <= 0.25)) b = [2.5, 2.5, 2.5, 2.5]; } catch (e) { b = null; }
    const cadre = b && [[b[0], HM / 2], [LM - b[1], HM / 2], [LM / 2, b[2]], [LM / 2, HM - b[3]]].map(([x, y]) => ap(M, x, y)).map(([x, y]) => [x / k / W, y / k / H]); // milieu de chaque côté
    return { q: out, cadre, n: D.n, nominal: nominal.map(([x, y]) => [x / W, y / H]), ...(dbg ? { best } : {}) };
  }
  const DOS_REF = 'img/dos-pokemon.webp';
  async function parDos() {
    const img = RD.img; if (!img || !window.CallItContourRef) return false;
    if (typeof GAME !== 'undefined' && GAME && GAME !== 'pkm') return false;
    return parReference(typeof surSite === 'function' ? surSite(DOS_REF) : DOS_REF, { bleu: true }); // surSite : img/ n'est pas dans l'appli téléphone (24/12/2026)
  }
  /* « Cadrer la carte » hors du Scanner, carte connue (30/12/2026, Ectoplasma VMAX de Florian : le cadre suivait l'ombre à gauche,
     44/56 au lieu de 46/54) : même contrôle avec l'image de la carte qu'au Scanner, une fois par photo et par carte. Rien ne bouge
     si le contour est bon, au moindre doute, ou dès que la personne a touché au cadre. */
  let carteVue = '', carteSrc = null;
  function parCarte() {
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key), src = RD.src;
    const libre = () => RD.open && RD.src === src && !RD.main && !RD.back && CTR.side === 'recto' && !CTR.scan;
    if (!c || !src || !libre() || (carteSrc === src && carteVue === c.key)) return;
    carteSrc = src; carteVue = c.key; let url = null;
    try { const l = imgOrder(c, PKM ? prefLang(c) : 'x')[0]; url = l && imgUrl(c, l, 'high'); } catch (e) { url = null; }
    if (url) parReference(url, { verifie: !!RD.auto, si: () => libre() && CTR.key === c.key }).catch(() => {});
  }
  // Mettre la carte à l'endroit : le cadre tourne d'un demi-tour et la carte est redressée à nouveau
  function retourner(fin) {
    if (!RD.src || !RD.img) return false;
    const W = RD.img.naturalWidth, H = RD.img.naturalHeight, C = frameCorners();
    push('c'); frameFromQuad([C[2], C[3], C[0], C[1]].map(([x, y]) => [x / W, y / H]));
    if (RD.open) { render(); saveSoon(); if (fin) fin(); return true; }
    RD.back = false; RD.q = frameCorners().map(([x, y]) => [x / W, y / H]); apply(true, fin); return true;
  }
  // Rouvrir le calage de la face affichée (bouton « Recadrer »)
  const recaler = () => { if (!RD.src) return false; RD.back = !!CTR.img; RD.qBack = RD.q && RD.q.map(p => p.slice()); RD.open = true; return true; };
  // Contour retenu d'une face (photo d'origine + 4 coins de 0 à 1), pour le dessiner sur la vignette du Scanner (11/12/2026)
  const contour = f => { const o = f === CTR.side ? (RD.src && RD.img ? { src: RD.src, q: RD.q, w: RD.img.naturalWidth, h: RD.img.naturalHeight, main: RD.main } : null) : RDF[f]; return o && o.q && o.w ? { src: o.src, q: o.q, w: o.w, h: o.h, main: !!o.main } : null; };
  Object.assign(window.CallItRedresse, { finesse, noteFin, vientDe, aPlatFace, homographie: homography, dosDebout, oublier: f => { delete CTR.faces[f]; delete RDF[f]; }, contour, origine: img => ORIG.get(img) || null, parReference, parDos, bordsDessin, bordsSurs: src => SURS.has(src),
    // Mesure en cours, photo à plat et traits ensemble (30/12/2026) : le contour repris pendant la mesure refait la photo, les traits
    // d'avant n'iraient plus dessus. « Garder mes traits » rend donc les deux. neuf() : les retours en arrière visaient l'ancienne photo.
    mesure: () => CTR.img && CTR.L ? { img: CTR.img, L: CTR.L.slice(), sel: CTR.sel, asp: CTR.asp, side: CTR.side, rd: rdSnap() } : null,
    rendMesure: o => { UNDO.m = []; UNDO.c = []; CTR.img = o.img; CTR.L = o.L.slice(); CTR.sel = o.sel; CTR.asp = o.asp; rdPut(o.rd, () => { RD.open = false; render(); saveSoon(); }); },
    neuf: () => { UNDO.m = []; UNDO.c = []; }, trouvee: () => !!(RD.src && RD.auto && !RD.main), cadre: () => RD.img && frameCorners().map(([x, y]) => [x / RD.img.naturalWidth, y / RD.img.naturalHeight]), chargerAuto, chargerDroit, carteDe, enImage, serrer, aPlat, reperer, contourBrut, recaler, retourner, ouvert: () => !!(RD.open && RD.src), vientDeValider: () => { const v = !!RD.valide; RD.valide = false; return v; }, fermer: () => { RD.open = false; } });
  window.addEventListener('pagehide', () => { if (route() === 'centrage') save(); });
})();
