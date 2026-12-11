/* Carte courbée ? (29/11/2026, demande de Jérémie)
   Une carte gondolée par l'humidité ou l'usure ne se remet pas à plat sur une photo : le redressement corrige une photo prise
   de biais (4 coins), pas une carte qui n'est pas plane. L'aplanir par logiciel reviendrait à inventer des pixels.
   On se contente donc de la repérer : sur une carte plate, une fois la photo redressée, les bords de la carte et le cadre
   imprimé sont des droites. Sur une carte courbée, ils se bombent (le milieu d'un côté n'est plus aligné avec ses deux bouts),
   et la bordure n'a plus la même épaisseur tout le long d'un même côté.
   Mesure : le long de chaque côté, 11 points entre 12 % et 88 % (loin des coins arrondis) ; pour chacun, la position du bord
   (saut de couleur avec le fond) et celle du cadre (saut de couleur à la fin de la bordure), cherchées autour des traits
   posés par ctrDetect. On ajuste une parabole sur chaque série : sa flèche (écart du milieu par rapport aux bouts) dit si
   le trait est bombé. Un côté compte seulement si le bord ET le cadre se bombent dans le même sens : un défaut de coupe, un
   bord blanchi ou un reflet ne touchent que l'un des deux.
   Rien n'est envoyé, rien n'est corrigé : l'appli propose seulement de refaire la photo à plat, ou de ne pas compter le centrage. */
(function () {
  const N = 11, T0 = 0.12, T1 = 0.88;
  // Parabole p = a + b·u + c·u², u = t - 0,5 ; renvoie la flèche (écart du milieu à la corde, en px) et l'écart résiduel
  function fit(ts, ps) {
    const pts = ts.map((t, i) => [t - 0.5, ps[i]]).filter(p => p[1] != null);
    const solve = P => {
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
      for (const [u, y] of P) { const u2 = u * u; s0++; s1 += u; s2 += u2; s3 += u2 * u; s4 += u2 * u2; y0 += y; y1 += u * y; y2 += u2 * y; }
      const M = [[s0, s1, s2, y0], [s1, s2, s3, y1], [s2, s3, s4, y2]];
      for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-9) return null; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };
    let P = pts;
    for (let pass = 0; pass < 3; pass++) {
      if (P.length < 7) return null;
      const k = solve(P); if (!k) return null;
      const res = P.map(([u, y]) => Math.abs(y - (k[0] + k[1] * u + k[2] * u * u)));
      const srt = [...res].sort((a, b) => a - b), mad = srt[srt.length >> 1], worst = res.indexOf(srt[srt.length - 1]);
      // On écarte au plus deux points isolés (une paillette holo, un doigt, une étiquette)
      if (pass < 2 && srt[srt.length - 1] > Math.max(1.5, mad * 4)) { P = P.filter((_, i) => i !== worst); continue; }
      const h = (T1 - T0) / 2, rms = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / res.length);
      return { sag: k[2] * h * h, rms, n: P.length, k };
    }
    return null;
  }

  function mesure(img, L) {
    if (!img || !L || L.length !== 8) return null;
    const W = Math.min(1000, img.naturalWidth || img.width), H = Math.round((img.naturalHeight || img.height) * W / (img.naturalWidth || img.width));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
    const X = L.slice(0, 4).map(v => v / 100 * W), Y = L.slice(4).map(v => v / 100 * H), cw = X[3] - X[0], ch = Y[3] - Y[0];
    if (!(cw > 150 && ch > 150)) return null;
    const ts = [...Array(N).keys()].map(k => T0 + (T1 - T0) * k / (N - 1));
    const w = Math.max(2, Math.round(cw * 0.004)), half = Math.max(2, Math.round(ch * 0.02));
    // Profil de couleur perpendiculaire au côté, moyenné sur une petite bande autour du point t
    const profil = (vert, t, a, b) => {
      a = Math.max(0, Math.floor(a)); b = Math.min((vert ? W : H) - 1, Math.ceil(b)); const n = b - a + 1; if (n < 6) return null;
      const P = new Float32Array(n * 3), c = vert ? Y[0] + ch * t : X[0] + cw * t, hb = vert ? half : Math.round(half * cw / ch), m = vert ? H : W;
      for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = Math.max(0, Math.round(c - hb)); j <= Math.min(m - 1, Math.round(c + hb)); j++) { const o = (vert ? j * W + a + i : (a + i) * W + j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; }
      return { P, a, n };
    };
    // Saut de couleur le plus franc près de g (± R px), avec sa position à la fraction de pixel près
    const saut = (vert, t, g0, R) => {
      const pr = profil(vert, t, g0 - R - w, g0 + R + w); if (!pr) return null; const { P, a, n } = pr;
      const avg = (i0, i1) => { let r = 0, gg = 0, bb = 0; for (let i = i0; i <= i1; i++) { r += P[i * 3]; gg += P[i * 3 + 1]; bb += P[i * 3 + 2]; } const k = i1 - i0 + 1; return [r / k, gg / k, bb / k]; };
      const V = new Float32Array(n); for (let i = w; i <= n - w; i++) { const A = avg(i - w, i - 1), B = avg(i, i + w - 1); V[i] = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); }
      let bi = -1, bv = 0; for (let i = w + 1; i < n - w; i++) if (V[i] > bv) { bv = V[i]; bi = i; }
      if (bi < 0 || bv < 18) return null;
      const l = V[bi - 1], r = V[bi + 1], den = l - 2 * bv + r, off = den < 0 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * den))) : 0;
      return a + bi + off;
    };
    const R_OUT = Math.round(cw * 0.03), R_IN = Math.round(cw * 0.02);
    // [côté, trait du bord, trait du cadre, vertical ?, coordonnée qui grandit vers l'intérieur]
    const cotes = [['l', 0, 1, true, 1], ['r', 3, 2, true, -1], ['t', 4, 5, false, 1], ['b', 7, 6, false, -1]];
    const out = {}, raw = {};
    for (const [k, io, ii, vert, dir] of cotes) {
      const go = vert ? X[io] : Y[io - 4], gi = vert ? X[ii] : Y[ii - 4];
      const po = ts.map(t => saut(vert, t, go, R_OUT)), pi = ts.map(t => saut(vert, t, gi, R_IN));
      const fo = fit(ts, po), fi = fit(ts, pi); raw[k] = { po, pi };
      // Épaisseur de la bordure le long du côté : écart entre le plus épais et le plus fin, rapporté à l'épaisseur moyenne
      const ep = ts.map((_, i) => po[i] != null && pi[i] != null ? (pi[i] - po[i]) * dir : null).filter(v => v != null && v > 0);
      const moy = ep.length ? ep.reduce((s, v) => s + v, 0) / ep.length : 0;
      // flèche positive = le milieu du trait part vers l'intérieur de la carte
      out[k] = { bord: fo && { sag: fo.sag * dir / cw * 100, rms: fo.rms / cw * 100 }, cadre: fi && { sag: fi.sag * dir / cw * 100, rms: fi.rms / cw * 100 },
        ecart: ep.length >= 7 && moy > 2 ? (Math.max(...ep) - Math.min(...ep)) / moy : null,
        // points relevés, en % de la photo, pour tracer le vrai bord et le vrai cadre sur l'écran
        // courbes lissées (parabole ajustée), en % de la photo, pour tracer le vrai bord et le vrai cadre sans zigzag
        pts: (() => { const U = [...Array(21).keys()].map(n => 0.06 + 0.88 * n / 20), pos = f => f ? U.map(t => { const u = t - 0.5; return (f.k[0] + f.k[1] * u + f.k[2] * u * u) / (vert ? W : H) * 100; }) : null;
          return { t: U.map(t => (vert ? Y[0] + ch * t : X[0] + cw * t) / (vert ? H : W) * 100), bord: pos(fo), cadre: fi && fi.rms / cw * 100 < 0.12 ? pos(fi) : null }; })() };
    }
    // Idée de Jérémie (29/11) : l'épaisseur totale des bordures d'un même sens (gauche + droite, haut + bas) ne dépend pas
    // du centrage. Sur une carte plate elle est la même près des coins et au milieu ; sur une carte courbée, elle change.
    const tot = (a1, a2) => ts.map((_, i) => { const A = a1.po[i], B = a1.pi[i], C = a2.po[i], D = a2.pi[i]; return [A, B, C, D].every(v => v != null) ? Math.abs(B - A) + Math.abs(C - D) : null; });
    const varie = T => { const bout = [T[0], T[1], T[N - 2], T[N - 1]].filter(v => v != null), mil = T.slice(3, N - 3).filter(v => v != null);
      if (bout.length < 3 || mil.length < 3) return null; const m = l => l.reduce((x, y) => x + y, 0) / l.length, mm = m(mil); return mm > 2 ? { var: (m(bout) - mm) / mm, tot: mm / cw * 100 } : null; };
    // Seulement si les 4 traits de ce sens sont lus proprement (holo, full art : le cadre se lit mal, l'écart ne veut rien dire)
    const net = (a1, a2) => [out[a1].bord, out[a1].cadre, out[a2].bord, out[a2].cadre].every(f => f && f.rms < 0.12);
    out.sx = net('l', 'r') ? varie(tot(raw.l, raw.r)) : null; out.sy = net('t', 'b') ? varie(tot(raw.t, raw.b)) : null;
    return out;
  }

  /* Verdict : un côté est « bombé » quand son bord est une courbe régulière (pas du bruit) dont la flèche dépasse SEUIL % de la
     largeur de la carte (0,45 % ≈ 0,3 mm sur 63 mm). Réglage du 29/11/2026 : sur 45 vraies photos de cartes à plat, la plus
     forte flèche nette était 0,28 % (léger effet d'objectif) ; une carte simulée relevée de 3 mm aux bouts donne 0,65 %.
     Si le cadre imprimé se lit bien et ne suit pas du tout le bord, c'est le bord seul qui est abîmé (coupe, bord blanchi,
     reflet) : le côté ne compte pas. Sur une carte courbée, le cadre se bombe avec le bord. */
  const SEUIL = 0.45, SEUIL_EP = 0.06;
  /* sansBord (cartes sans bordure, full art / AR, 29/11) : pas de bordure unie, donc ni cadre ni épaisseur de bordure à
     comparer. Seul compte le bord de la carte contre le fond. */
  function verdict(m, sansBord) {
    if (!m) return null;
    const cotes = ['l', 'r', 't', 'b'].filter(k => { const { bord: b, cadre: c } = m[k];
      if (!b || b.rms > 0.12 || Math.abs(b.sag) < SEUIL) return false;
      // Bord lu avec du bruit (bordure holo pailletée, 11/12/2026 : Gengar 30e plat, bas à 0,53 % avec rms 0,11) : il faut une
      // flèche nettement plus forte pour conclure (une vraie carte relevée de 3 mm donne 0,65 %)
      if (b.rms > 0.09 && Math.abs(b.sag) < SEUIL * 1.4) return false;
      return sansBord || !(c && c.rms < 0.2 && Math.abs(c.sag - b.sag) > Math.abs(b.sag) * 0.6); });
    if (sansBord) return { courbe: cotes.length > 0, fort: cotes.some(k => Math.abs(m[k].bord.sag) >= SEUIL * 2) || cotes.length >= 2, cotes };
    // 2e signe (idée de Jérémie) : bordures plus épaisses ou plus fines près des coins qu'au milieu, à épaisseur totale égale
    // sur une carte plate. Vraies photos à plat lues proprement : 3,4 % d'écart au plus ; dos du Gengar du 28/11 : 7,7 %.
    const sens = ['sx', 'sy'].filter(k => m[k] && m[k].tot >= 5 && Math.abs(m[k].var) >= SEUIL_EP);
    cotes.push(...sens);
    const fort = cotes.some(k => (m[k].bord ? Math.abs(m[k].bord.sag) >= SEUIL * 2 : Math.abs(m[k].var) >= SEUIL_EP * 1.7)) || cotes.length >= 2;
    return { courbe: cotes.length > 0, fort, cotes };
  }

  // CTR.courbe = { img, v } : calculé une fois par photo et par position des traits
  /* Zones hors bordure (demande de Jérémie, 29/11) : la bordure attendue est la bande entre le trait bleu (bord, coins
     arrondis compris) et le trait vert (cadre). On compare chaque pixel autour de cette bande à la couleur de la bordure de
     son côté : un pixel de la bande d'une autre couleur (le violet qui rentre, le fond dans un coin), ou un pixel de la
     couleur de la bordure hors de la bande (le jaune qui dépasse), forme une zone. Les petites taches isolées sont ignorées.
     Renvoie une image transparente (contour rouge en pointillé, fond rouge léger) à poser sur la photo, et la surface. */
  function zones(img, L) {
    if (!img || !L || L.length !== 8) return null;
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, W = Math.min(1200, nw), H = Math.round(nh * W / nw);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
    const [X0, X1, X2, X3] = L.slice(0, 4).map(v => v / 100 * W), [Y0, Y1, Y2, Y3] = L.slice(4).map(v => v / 100 * H), cw = X3 - X0;
    if (!(cw > 120 && Y3 - Y0 > 120 && X1 > X0 && X2 > X1 && X3 > X2 && Y1 > Y0 && Y2 > Y1 && Y3 > Y2)) return null;
    const R = cw * 0.048, m = cw * 0.03, tol = Math.max(1.5, cw * 0.004);
    // distance (signée) au rectangle arrondi de la carte : < 0 dedans
    const sdCard = (x, y) => { const cx = (X0 + X3) / 2, cy = (Y0 + Y3) / 2, hx = (X3 - X0) / 2 - R, hy = (Y3 - Y0) / 2 - R, qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R; };
    // côté le plus proche (pour la couleur de référence) : 0 gauche, 1 droite, 2 haut, 3 bas
    const cote = (x, y) => { const e = [x - X0, X3 - x, y - Y0, Y3 - y]; let k = 0; for (let i = 1; i < 4; i++) if (e[i] < e[k]) k = i; return k; };
    // couleur de la bordure de chaque côté : médiane sur le milieu de la bande (30 % à 70 %)
    const ech = [[], [], [], []], pousse = (k, x, y) => { x = Math.round(x); y = Math.round(y); const o = (y * W + x) * 4; ech[k].push([d[o], d[o + 1], d[o + 2]]); };
    for (let y = Y0 + (Y3 - Y0) * 0.3; y < Y0 + (Y3 - Y0) * 0.7; y += 2) { for (let x = X0 + tol * 2; x < X1 - tol * 2; x++) pousse(0, x, y); for (let x = X2 + tol * 2; x < X3 - tol * 2; x++) pousse(1, x, y); }
    for (let x = X0 + cw * 0.3; x < X0 + cw * 0.7; x += 2) { for (let y = Y0 + tol * 2; y < Y1 - tol * 2; y++) pousse(2, x, y); for (let y = Y2 + tol * 2; y < Y3 - tol * 2; y++) pousse(3, x, y); }
    const med = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
    const ref = ech.map(e => { if (e.length < 20) return null; const c = [0, 1, 2].map(i => med(e.map(p => p[i]))), dd = e.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])); return { c, th: Math.max(38, med(dd) * 3.5) }; });
    if (ref.filter(Boolean).length < 3) return null;
    // Couleur de bordure, ombres comprises (29/11, doigts et ombres sur la photo) : une ombre garde la teinte de la bordure et
    // n'en change que la clarté. Un pixel plus sombre ou plus clair mais de même teinte compte donc comme de la bordure.
    const chroma = (r, g2, b) => { const t = r + g2 + b + 1; return [r / t, g2 / t]; };
    ref.forEach(r => { if (r) { r.ch = chroma(...r.c); r.l = r.c[0] + r.c[1] + r.c[2] + 1; } });
    const estBord = (x, y, r, strict) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return false; const o = (y * W + x) * 4, a = d[o], b = d[o + 1], c = d[o + 2];
      if (Math.hypot(a - r.c[0], b - r.c[1], c - r.c[2]) < r.th * (strict ? 0.6 : 1)) return true;
      const q = chroma(a, b, c), k = (a + b + c + 1) / r.l; return !strict && k > 0.35 && k < 1.35 && Math.hypot(q[0] - r.ch[0], q[1] - r.ch[1]) < 0.035; };
    /* Le long de chaque côté, en dehors des carrés des coins (là, l'arrondi fait un creux normal) : on cherche où commence
       vraiment la bordure en venant du fond (vrai bord) et où elle finit en venant du dessin (vrai cadre). Les positions
       sont lissées sur toute la longueur, puis la zone entre le trait droit et la vraie limite est coloriée en rouge. */
    const mi = cw * 0.015, run = 3, out = document.createElement('canvas'); out.width = W; out.height = H; const og = out.getContext('2d');
    let aire = 0; const decal = {}, chemins = [], traits = [], uid = Math.random().toString(36).slice(2, 7);
    /* Une carte courbée se bombe d'un seul tenant : la vraie limite d'un côté est une droite ou une courbe douce, jamais une
       vague (retour de Jérémie, 29/11). On ajuste donc une parabole sur les positions relevées, en écartant les points
       qui s'en éloignent trop (ombre d'un doigt, reflet, tache) : ils ne forment pas de zone. */
    const lisse = (T, v) => {
      let P = T.map((u, i) => [u, v[i]]).filter(p2 => p2[1] != null); const n0 = P.length; if (n0 < T.length * 0.5) return null;
      const u0 = (T[0] + T[T.length - 1]) / 2, sc2 = (T[T.length - 1] - T[0]) / 2 || 1; let k = null;
      for (let pass = 0; pass < 5; pass++) {
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
        for (const [u, y] of P) { const x = (u - u0) / sc2, x2 = x * x; s0++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; y0 += y; y1 += x * y; y2 += x2 * y; }
        const M = [[s0, s1, s2, y0], [s1, s2, s3, y1], [s2, s3, s4, y2]];
        for (let c = 0; c < 3; c++) { let pv = c; for (let r2 = c + 1; r2 < 3; r2++) if (Math.abs(M[r2][c]) > Math.abs(M[pv][c])) pv = r2; [M[c], M[pv]] = [M[pv], M[c]]; if (Math.abs(M[c][c]) < 1e-9) return null; for (let r2 = 0; r2 < 3; r2++) if (r2 !== c) { const f = M[r2][c] / M[c][c]; for (let q = c; q < 4; q++) M[r2][q] -= f * M[c][q]; } }
        k = [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
        const res = P.map(([u, y]) => { const x = (u - u0) / sc2; return Math.abs(y - (k[0] + k[1] * x + k[2] * x * x)); });
        const mad = [...res].sort((a2, b2) => a2 - b2)[res.length >> 1], lim = Math.max(1.5, mad * 3);
        const P2 = P.filter((_, i2) => res[i2] <= lim); if (P2.length === P.length || P2.length < n0 * 0.5) break; P = P2;
      }
      return T.map(u => { const x = (u - u0) / sc2; return k[0] + k[1] * x + k[2] * x * x; });
    };
    // [côté, vertical ?, position du trait bleu, du trait vert, sens vers l'intérieur, début et fin le long du côté]
    const cotes = [[0, true, X0, X1, 1, Y1, Y2], [1, true, X3, X2, -1, Y1, Y2], [2, false, Y0, Y1, 1, X1, X2], [3, false, Y3, Y2, -1, X1, X2]];
    for (const [k, vert, b0, c0, dir, a, z] of cotes) {
      const r = ref[k] || ref.find(Boolean), at = (u, v) => vert ? [v, u] : [u, v];
      const T = [], vb = [], vc = [];
      for (let u = Math.floor(a); u <= Math.ceil(z); u++) {
        T.push(u);
        // vrai bord : du fond vers l'intérieur, premier pixel de bordure suivi de run-1 autres
        let pb = null; for (let v = b0 - dir * m; dir > 0 ? v <= c0 : v >= c0; v += dir) { let ok = true; for (let t = 0; t < run && ok; t++) ok = estBord(...at(u, v + dir * t), r); if (ok) { pb = v; break; } }
        /* Bord flou (29/11, Jérémie : « il ne prend pas tout ce qui dépasse à gauche du trait jaune ») : les 2-3 pixels de
           transition entre le fond et la bordure sont déjà de la carte. On recule tant que le pixel ressemble plus à la
           bordure qu'au fond. */
        if (pb != null) { const px2 = (v2) => { const [x2, y2] = at(u, v2).map(Math.round); if (x2 < 0 || y2 < 0 || x2 >= W || y2 >= H) return null; const o = (y2 * W + x2) * 4; return [d[o], d[o + 1], d[o + 2]]; };
          const fond = px2(pb - dir * 7); if (fond) { const dist = c2 => Math.hypot(c2[0] - r.c[0], c2[1] - r.c[1], c2[2] - r.c[2]), dF = dist(fond);
            for (let t = 1; t <= 4; t++) { const c2 = px2(pb - dir); if (!c2 || dist(c2) > dF * 0.5) break; pb -= dir; } } }
        // vrai cadre : du dessin vers l'extérieur, premier pixel de bordure (critère strict : le dessin peut avoir sa couleur)
        // (29/11, haut droit du dos du Gengar) : la limite est prise là où la couleur change le plus, à ±1,5 % du trait vert,
        // et pas au dernier pixel franchement « bordure » : le flou de la photo la faisait remonter d'un ou deux pixels.
        let pc = null, best = 22;
        for (let v = Math.round(c0 - dir * mi); dir > 0 ? v <= c0 + mi : v >= c0 - mi; v += dir) {
          const p1 = at(u, v - dir * 3), p2 = at(u, v + dir * 3); // ±3 px : un passage progressif (dessin sombre) se voit aussi
          if (Math.min(...p1, ...p2) < 0 || p1[0] >= W || p2[0] >= W || p1[1] >= H || p2[1] >= H) continue;
          const o1 = (Math.round(p1[1]) * W + Math.round(p1[0])) * 4, o2 = (Math.round(p2[1]) * W + Math.round(p2[0])) * 4;
          const dd = Math.hypot(d[o1] - d[o2], d[o1 + 1] - d[o2 + 1], d[o1 + 2] - d[o2 + 2]);
          // le côté « bordure » doit être vers l'extérieur
          // dessin sombre (haut gauche du dos) : il suffit que le côté dessin s'éloigne nettement de la couleur de la bordure
          const ec = q => { const o = (Math.round(q[1]) * W + Math.round(q[0])) * 4; return Math.hypot(d[o] - r.c[0], d[o + 1] - r.c[1], d[o + 2] - r.c[2]); };
          if (dd > best && estBord(...p1, r) && ec(p2) > ec(p1) + 18) { best = dd; pc = v; } }
        vb.push(pb); vc.push(pc);
      }
      const IDX = [[0, 1], [3, 2], [4, 5], [7, 6]][k];
      for (const [vals, ligne, brut] of [[lisse(T, vb), b0, vb], [lisse(T, vc), c0, vc]]) {
        if (!vals) continue;
        /* Affichage sobre (05/12, Jérémie : les zones de couleur « font un peu cheap ») : un seul trait fin blanc qui suit la
           courbe relevée du vrai bord, seulement là où il s'écarte du trait droit. */
        if (ligne === b0 && vals.some(v => Math.abs(v - ligne) > Math.max(1.5, cw * 0.002))) traits.push(`<path d="M${T.filter((_, i) => i % 4 === 0 || i === T.length - 1).map(u => { const v = vals[T.indexOf(u)], [x, y] = at(u, v); return x.toFixed(1) + ' ' + y.toFixed(1); }).join('L')}" fill="none" stroke="#fff" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linecap="round"/>`);
        /* Trait mal posé (29/11, bord droit du dos du Gengar : orange tout le long) : si la vraie limite est décalée du même
           côté sur presque toute la longueur, c'est le trait qui est à côté, pas la carte qui se courbe. On propose de le
           déplacer de l'écart médian (en % de la photo), au plus 1,5 % de la largeur de la carte. */
        { const dv = vals.map(v => v - ligne).sort((a2, b2) => a2 - b2), md = dv[dv.length >> 1], sg0 = Math.sign(md), part = dv.filter(x => Math.sign(x) === sg0 && Math.abs(x) > 0.5).length / dv.length;
          if (Math.abs(md) > Math.max(1.5, cw * 0.002) && Math.abs(md) < cw * 0.015 && part > 0.85) decal[IDX[ligne === b0 ? 0 : 1]] = md / (vert ? W : H) * 100; }
        // on ne colorie que là où l'écart dépasse 0,2 % de la largeur (≈ 0,13 mm ; 0,6 % puis 0,35 % avant : le haut droit et le bord droit du dos du Gengar n'étaient pas remplis, 29/11) : en dessous, c'est le flou normal de la photo
        // ou un trait posé à un pixel près. Les bouts de zone sont fondus vers le trait pour un dessin continu.
        /* La courbe dit OÙ il y a une zone (pas de vague) ; la zone est remplie jusqu'à la vraie limite de la couleur relevée
           sur la photo, plus un pixel, pour ne pas laisser de bleu foncé entre le rouge et le dessin (retour de Jérémie, 29/11). */
        /* Bord de zone (29/11, Jérémie) : une ligne continue, sans dents de scie, qui va jusqu'à la vraie couleur, même pour
           un dépassement de 2 ou 3 pixels (« plein de trucs qui débordent pas notés »). Pour chaque sens, on prend l'écart
           relevé au-delà du trait, on enlève les pixels isolés (médiane), on garde le plus grand écart du voisinage puis on
           adoucit : le bord suit la couleur en douceur et la couvre entièrement. */
        const n = T.length, fil = brut.map(v => v), lis = vals;
        { let last = null; for (let i = 0; i < n; i++) { if (fil[i] != null) { if (last != null && i - last > 1) for (let t = last + 1; t < i; t++) fil[t] = fil[last] + (fil[i] - fil[last]) * (t - last) / (i - last); last = i; } }
          const f0 = fil.findIndex(v => v != null); let f1 = n - 1; while (f1 >= 0 && fil[f1] == null) f1--; for (let i = 0; i < f0; i++) fil[i] = f0 >= 0 ? fil[f0] : lis[i]; for (let i = f1 + 1; i < n; i++) fil[i] = f1 >= 0 ? fil[f1] : lis[i]; }
        // points très loin de la courbe d'ensemble (ombre du doigt, reflet) : écartés comme dans le lissage
        { const rs = fil.map((v, i) => Math.abs(v - lis[i])), md2 = [...rs].sort((x, y) => x - y)[rs.length >> 1], lim = Math.max(3, md2 * 4); for (let i = 0; i < n; i++) if (rs[i] > lim) fil[i] = lis[i]; }
        const sig = Math.max(3, n * 0.012), win = Math.round(sig), med = (a2, h) => a2.map((_, i) => { const w2 = a2.slice(Math.max(0, i - h), i + h + 1).sort((x, y) => x - y); return w2[w2.length >> 1]; });
        const lissage = a2 => { const R = Math.ceil(sig * 3), g = []; for (let t = -R; t <= R; t++) g.push(Math.exp(-t * t / (2 * sig * sig))); return a2.map((_, i) => { let sw = 0, sv = 0; for (let t = -R; t <= R; t++) { const j2 = i + t; if (j2 < 0 || j2 >= n) continue; sw += g[t + R]; sv += g[t + R] * a2[j2]; } return sv / sw; }); };
        const bande = sg => { // écart (>= 0) au-delà du trait dans le sens sg * dir
          const f = med(fil.map(v => { const e3 = (v - ligne) * dir * sg; return e3 < 1.5 ? 0 : e3; }), 4) /* moins de 1,5 px : précision du relevé, pas un défaut (29/11, haut du dos) */, mx = f.map((_, i) => Math.max(...f.slice(Math.max(0, i - win), i + win + 1)));
          /* Bord de zone = UNE droite ou UN arc (Jérémie, 29/11 : « un trait droit et continu ») : parabole ajustée sur
             l'écart, poussée vers l'extérieur juste assez pour couvrir la couleur (97 % des points), coupée au trait. */
          const g2 = lissage(mx); if (g2.filter(v => v >= 0.8).length < n * 0.04) return g2.map(() => 0);
          const xs = T.map((_, i) => i / (n - 1) * 2 - 1); let S = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
          xs.forEach((x, i) => { const r3 = [1, x, x * x]; for (let a3 = 0; a3 < 3; a3++) { for (let b3 = 0; b3 < 3; b3++) S[a3][b3] += r3[a3] * r3[b3]; S[a3][3] += r3[a3] * g2[i]; } });
          for (let c = 0; c < 3; c++) { for (let r2 = 0; r2 < 3; r2++) if (r2 !== c) { const fct = S[r2][c] / S[c][c]; for (let q2 = c; q2 < 4; q2++) S[r2][q2] -= fct * S[c][q2]; } }
          const kk = [S[0][3] / S[0][0], S[1][3] / S[1][1], S[2][3] / S[2][2]], fit = xs.map(x => kk[0] + kk[1] * x + kk[2] * x * x);
          const rr = f.map((v, i) => v - fit[i]).filter((_, i) => f[i] >= 0.8).sort((x, y) => x - y), q3 = rr.length ? Math.max(0, rr[Math.floor(rr.length * 0.97)]) : 0;
          return fit.map(v => { const w3 = v + q3 + 0.6; return w3 < 1 ? 0 : w3; }); };
        /* « En trop » (rouge) et « manquant » (orange), idée de Jérémie (29/11) : la bordure est en trop quand le vrai bord sort
           du trait bleu ou que la bordure entre dans le dessin ; elle manque quand le bord rentre (le fond se voit entre le
           trait et la carte) ou que le dessin entre dans la bordure. */
        const estBordLigne = ligne === b0;
        for (const sg of [1, -1]) {
          const off = 0, bd = bande(sg), e2 = bd.map(v => v ? ligne + dir * sg * Math.max(v, off + 0.5) : ligne); if (e2.every(v => v === ligne)) continue;
          const trop = estBordLigne ? sg < 0 : sg > 0;
          /* Zone dessinée en vecteur (SVG), pas en image (29/11, Jérémie : orange au-dessus du trait du haut une fois
             zoomé) : une image agrandie bave d'un demi-pixel de l'autre côté du trait ; un tracé reste exact à tout zoom.
             La zone part exactement du trait et ne passe jamais de l'autre côté. */
          const pts = []; T.forEach((u, i) => pts.push(at(u, e2[i]))); for (let i = T.length - 1; i >= 0; i--) pts.push(at(T[i], ligne));
          const pas = Math.max(1, Math.floor(T.length / 300)), pp = pts.filter((_, i) => i % pas === 0 || i === T.length - 1 || i === T.length || i === pts.length - 1);
          chemins.push(`<path d="M${pp.map(q4 => q4[0].toFixed(1) + ' ' + q4[1].toFixed(1)).join('L')}Z" fill="url(#${trop ? 'zt' : 'zm'}${uid})"/>`);
          bd.forEach(v => { aire += v; });
        }
      }
    }
    // Coins (29/11) : au-delà de l'arrondi attendu, il ne devrait y avoir que le fond. De la couleur de la bordure qui dépasse
    // là est soulignée aussi. Le creux à l'intérieur de l'arrondi, lui, est normal : on n'y marque rien.
    const cm = document.createElement('canvas'); cm.width = W; cm.height = H; const cg = cm.getContext('2d'), cd2 = cg.createImageData(W, H), px = cd2.data;
    const coins = [[X0, Y0, X1, Y1], [X2, Y0, X3, Y1], [X0, Y2, X1, Y3], [X2, Y2, X3, Y3]];
    for (const [ax, ay, bx, by] of coins) {
      const k = ref[ay === Y0 ? 2 : 3] || ref.find(Boolean);
      for (let y = Math.max(0, Math.floor(ay - m)); y <= Math.min(H - 1, Math.ceil(by + m)); y++) for (let x = Math.max(0, Math.floor(ax - m)); x <= Math.min(W - 1, Math.ceil(bx + m)); x++) {
        if (x > X1 && x < X2 || y > Y1 && y < Y2) continue;
        const sc = sdCard(x, y); if (sc < tol * 1.5 || sc > m) continue;
        if (estBord(x, y, k, true)) { const o = (y * W + x) * 4; px[o] = 230; px[o + 1] = 30; px[o + 2] = 30; px[o + 3] = 158; aire += 1 / Math.max(1, (Y3 - Y0) / 100); }
      }
    }
    cg.putImageData(cd2, 0, 0); og.save(); og.filter = 'blur(0.8px)'; og.drawImage(cm, 0, 0); og.restore();
    /* Hachures fines (05/12, Jérémie : les aplats « font un peu cheap ») : ~3 px à l'écran. */
    const hs = Math.max(6, W / 110);
    return { url: out.toDataURL('image/png'), svg: `<svg class="ctr-courbe-zones" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="zt${uid}" patternUnits="userSpaceOnUse" width="${hs}" height="${hs}" patternTransform="rotate(45)"><rect width="${hs}" height="${hs}" fill="rgba(214,40,40,0.38)"/><rect width="${hs * 0.38}" height="${hs}" fill="rgba(214,40,40,0.85)"/></pattern><pattern id="zm${uid}" patternUnits="userSpaceOnUse" width="${hs}" height="${hs}" patternTransform="rotate(45)"><rect width="${hs}" height="${hs}" fill="rgba(240,130,0,0.4)"/><rect width="${hs * 0.38}" height="${hs}" fill="rgba(240,130,0,0.9)"/></pattern></defs>${chemins.join('')}</svg>`, trait: `<svg class="ctr-courbe-zones" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${traits.join('')}</svg>`, part: aire / (cw * (Y3 - Y0)) * 100, decal };
  }

  // o.sansBord : carte sans bordure (pas de zones en couleur : il n'y a pas de couleur de bordure à suivre)
  function pour(src, L, o = {}) {
    return new Promise(ok => { const im = new Image(); im.onload = () => { try { const m = mesure(im, L); if (o.sansBord) { ['l', 'r', 't', 'b'].forEach(k => { if (m[k]) { m[k].cadre = null; if (m[k].pts) m[k].pts.cadre = null; } }); m.sx = m.sy = null; } ok({ m, v: verdict(m, o.sansBord), z: o.sansBord ? null : zones(im, L) }); } catch (e) { ok(null); } }; im.onerror = () => ok(null); im.src = src; });
  }
  window.CallItCourbure = { mesure, verdict, zones, pour, SEUIL };
})();
