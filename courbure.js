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
  function verdict(m) {
    if (!m) return null;
    const cotes = ['l', 'r', 't', 'b'].filter(k => { const { bord: b, cadre: c } = m[k];
      if (!b || b.rms > 0.12 || Math.abs(b.sag) < SEUIL) return false;
      return !(c && c.rms < 0.2 && Math.abs(c.sag - b.sag) > Math.abs(b.sag) * 0.6); });
    // 2e signe (idée de Jérémie) : bordures plus épaisses ou plus fines près des coins qu'au milieu, à épaisseur totale égale
    // sur une carte plate. Vraies photos à plat lues proprement : 3,4 % d'écart au plus ; dos du Gengar du 28/11 : 7,7 %.
    const sens = ['sx', 'sy'].filter(k => m[k] && m[k].tot >= 5 && Math.abs(m[k].var) >= SEUIL_EP);
    cotes.push(...sens);
    const fort = cotes.some(k => (m[k].bord ? Math.abs(m[k].bord.sag) >= SEUIL * 2 : Math.abs(m[k].var) >= SEUIL_EP * 1.7)) || cotes.length >= 2;
    return { courbe: cotes.length > 0, fort, cotes };
  }

  // CTR.courbe = { img, v } : calculé une fois par photo et par position des traits
  function pour(src, L) {
    return new Promise(ok => { const im = new Image(); im.onload = () => { try { const m = mesure(im, L); ok({ m, v: verdict(m) }); } catch (e) { ok(null); } }; im.onerror = () => ok(null); im.src = src; });
  }
  window.CallItCourbure = { mesure, verdict, pour, SEUIL };
})();
