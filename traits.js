/* CallIt! · Traits absents de l'image officielle (13/12/2026, demandé par Jérémie : « même avec un recto et un verso, tu dois
   avoir des process pour avoir un grading constant »).
   Sur une photo seule, l'IA voit souvent un pli léger mais le classe « à vérifier », et la note ne baisse pas : le Gengar plié
   (vrai PSA 3-4) sortait PSA 7-9 à chaque essai, même avec des exemples de plis montrés. Ici, un programme fixe, sur l'appareil,
   compare la face redressée à l'image officielle de la carte : il garde les traits fins et allongés qui ne sont pas sur
   l'officielle (ni droits comme les filets imprimés), puis montre chaque trait à l'IA à côté de la même zone de l'officielle.
   L'IA doit choisir : pli, rayure, dessin (imprimé sur l'officielle), doigt (demi-cercle sur un bord) ou autre (reflet, ombre,
   flou, holo différent), sans « à vérifier ».
   Essai du 13/12 (prototype, mêmes réglages) : le pli du Gengar est le seul trait trouvé, et l'IA le classe « pli » ; sur 5 autres
   cartes, les 37 traits trouvés (textes plus nets, holo d'une autre impression) sont tous classés « dessin » ou « autre », et les
   rayures de l'holo du Mackogneur « rayure ». Fichiers d'essai : project-files/essais-ia/comparaison-officielle.
   Tout se fait en JavaScript simple (pas de bibliothèque) : environ 0,3 s sur un téléphone récent. */
(() => {
  const W = 1000, H = Math.round(W * 88 / 63);

  function gris(src, box) { // box : [x, y, w, h] en px de src (la carte seule) ; null = image entière
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    if (box) g.drawImage(src, box[0], box[1], box[2], box[3], 0, 0, W, H); else g.drawImage(src, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H);
    for (let i = 0; i < o.length; i++) o[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return { g: o, c };
  }
  // Flou gaussien approché (3 flous en boîte, séparables)
  function flou(a, w, h, s) {
    if (s <= 0) return a.slice();
    const r = Math.max(1, Math.round(Math.sqrt(12 * s * s / 3 + 1) / 2 - 0.5));
    let x = a.slice(), t = new Float32Array(a.length);
    const passe = (src, dst, horiz) => {
      const n = horiz ? w : h, m = horiz ? h : w, st = horiz ? 1 : w, ln = horiz ? w : 1;
      for (let j = 0; j < m; j++) {
        const b = j * ln; let acc = 0;
        for (let k = -r; k <= r; k++) acc += src[b + Math.min(n - 1, Math.max(0, k)) * st];
        for (let i = 0; i < n; i++) {
          dst[b + i * st] = acc / (2 * r + 1);
          acc += src[b + Math.min(n - 1, i + r + 1) * st] - src[b + Math.max(0, i - r) * st];
        }
      }
    };
    for (let k = 0; k < 3; k++) { passe(x, t, true); passe(t, x, false); }
    return x;
  }
  function dilate(a, w, h, r) { // maximum sur un carré (2r+1), séparable
    const t = new Float32Array(a.length), o = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, a[y * w + k]); t[y * w + x] = m; }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, t[k * w + x]); o[y * w + x] = m; }
    return o;
  }
  /* Échantillon de la photo déformée : p = décalages (en px de la carte à W de large) des 4 coins, dans l'ordre haut gauche,
     haut droit, bas droit, bas gauche, x puis y. Chaque point de la carte vient du point de la photo donné par le mélange des
     4 coins décalés (déformation douce, assez proche d'une perspective pour une carte déjà redressée à quelques px près). */
  function transforme(a, w, h, p, f) {
    const o = new Float32Array(w * h), k = 1 / (f || 1);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1), a0 = (1 - u) * (1 - v), a1 = u * (1 - v), a2 = u * v, a3 = (1 - u) * v;
        const sxp = x + k * (a0 * p[0] + a1 * p[2] + a2 * p[4] + a3 * p[6]), syp = y + k * (a0 * p[1] + a1 * p[3] + a2 * p[5] + a3 * p[7]);
        const x0 = Math.floor(sxp), y0 = Math.floor(syp), fx = sxp - x0, fy = syp - y0;
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { o[y * w + x] = a[Math.min(h - 1, Math.max(0, Math.round(syp))) * w + Math.min(w - 1, Math.max(0, Math.round(sxp)))]; continue; }
        const i = y0 * w + x0;
        o[y * w + x] = a[i] * (1 - fx) * (1 - fy) + a[i + 1] * fx * (1 - fy) + a[i + w] * (1 - fx) * fy + a[i + w + 1] * fx * fy;
      }
    }
    return o;
  }
  function reduit(a, w, h, f) {
    const ww = Math.floor(w / f), hh = Math.floor(h / f), o = new Float32Array(ww * hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) { let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += a[(y * f + j) * w + x * f + i]; o[y * ww + x] = s / (f * f); }
    return { a: o, w: ww, h: hh };
  }
  function pente(a, w, h) {
    const o = new Float32Array(w * h);
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; o[i] = Math.abs(a[i + 1] - a[i]) + Math.abs(a[i + w] - a[i]); }
    return flou(o, w, h, 1);
  }
  // Recalage : la face redressée et l'officielle ne se superposent jamais au pixel (coins posés à la main à quelques px près,
  // bords coupés différemment) : on cherche le décalage de chaque coin, d'abord en gros (1/4), puis plus finement (1/2)
  /* 20/12/2026 (Jérémie : « y a pas eu d'animation pendant l'analyse », écran d'attente figé sur « La carte arrive », 0:00) :
     ce calcul tenait l'appli plusieurs secondes d'un seul bloc. Il rend la main toutes les 8 ms : l'écran continue de bouger. */
  let tSouffle = 0;
  const souffle = async () => { if (performance.now() - tSouffle < 8) return; await new Promise(r => setTimeout(r, 0)); tSouffle = performance.now(); };
  async function recale(A, B, gros) { // gros : seulement le passage en gros (pour comparer plusieurs cadres de départ)
    const p = new Array(8).fill(0);
    for (const [f, st0, st1, tours] of gros ? [[4, 16, 4, 2]] : [[4, 16, 4, 2], [2, 2, 2, 1]]) {
      const ra = reduit(A, W, H, f), rb = reduit(B, W, H, f), gb = pente(rb.a, rb.w, rb.h);
      const x0 = Math.round(0.04 * ra.w), x1 = Math.round(0.96 * ra.w), y0 = Math.round(0.04 * ra.h), y1 = Math.round(0.96 * ra.h);
      const score = q => {
        const ga = pente(transforme(ra.a, ra.w, ra.h, q, f), ra.w, ra.h); let s = 0;
        for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) s += Math.abs(ga[y * ra.w + x] - gb[y * ra.w + x]);
        return s;
      };
      for (let st = st0; st >= st1; st /= 2) for (let it = 0; it < tours; it++) for (let i = 0; i < 8; i++) {
        let best = [score(p), p[i]];
        await souffle();
        for (const v of [p[i] - st, p[i] + st]) { const q = p.slice(); q[i] = v; const s = score(q); if (s < best[0]) best = [s, v]; await souffle(); }
        p[i] = best[1];
      }
      p.score = score(p) / ((x1 - x0) * (y1 - y0) / 4); // écart restant, par point comparé
    }
    return p;
  }
  function details(a) { const b = flou(a, W, H, 3), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.abs(a[i] - b[i]); return o; }

  /* Cherche les traits. photo : image de la face (carte redressée) ; box : la carte dans cette image (px) ; officielle : image
     officielle chargée (CORS permis). Renvoie { traits: [{ n, x, y, l }] (x, y en % de la carte, l en % de sa largeur),
     planche: dataURL JPEG des paires photo | officielle, ou null s'il n'y a aucun trait }. */
  async function chercher(photo, box, officielle) {
    /* Le recalage part du cadre posé par le calage et peut rester coincé à côté (14/12/2026 : Gengar plié de l'appli, cadre
       décalé d'un demi-pour-cent → bords pris pour 8 traits et pli manqué ; cadre rentré de 0,5 % → le pli seul). On essaie
       donc le cadre tel quel, un peu rentré et un peu sorti, et on garde celui qui se superpose le mieux à l'officielle. */
    const O = gris(officielle, null), b0 = box || [0, 0, photo.naturalWidth || photo.width, photo.naturalHeight || photo.height];
    let P = null, p = null;
    for (const k of [0, -0.005, 0.005, -0.01, 0.01]) {
      const dx = k * b0[2], dy = k * b0[3], b = [b0[0] + dx, b0[1] + dy, b0[2] - 2 * dx, b0[3] - 2 * dy];
      const Pk = gris(photo, b), pk = await recale(Pk.g, O.g);
      if (!p || pk.score < p.score) { P = Pk; p = pk; box = b; }
    }
    // Recalage au bout de sa course : la photo ne se superpose pas à l'officielle (autre carte, carte mal redressée) → rien
    if (p.some(v => Math.abs(v) > 60)) return { traits: [], planche: null, recalage: p, box, rate: true };
    // L'image officielle n'a pas de fond (coins arrondis vides) et ses bords ne tombent jamais pile sur ceux de la photo : on
    // recopie le fond de la photo autour de la carte officielle (idée de Jérémie, 13/12/2026). Ainsi le bord et les coins
    // arrondis se comparent aussi, et les plis d'un coin corné peuvent être trouvés.
    await souffle();
    const A = transforme(P.g, W, H, p, 1), Oc = O.g.slice(), rc = Math.round(0.048 * W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = x < rc ? rc : x > W - 1 - rc ? W - 1 - rc : -1, cy = y < rc ? rc : y > H - 1 - rc ? H - 1 - rc : -1;
      if (cx >= 0 && cy >= 0 && (x - cx) ** 2 + (y - cy) ** 2 > rc * rc) Oc[y * W + x] = A[y * W + x];
    }
    // L'officielle (souvent 600 px de large) est parfois bien plus floue que la photo : la photo est alors floutée, sinon chaque
    // lettre plus nette ressortirait comme un trait (Raichu du groupe Facebook). Pas sur une photo déjà aussi floue (Gengar).
    const moy = a => { let t = 0; for (let i = 0; i < a.length; i += 5) t += a[i]; return t / (a.length / 5); };
    await souffle(); let dA = details(A); await souffle(); const dO = details(Oc), net = moy(dA) / Math.max(1e-3, moy(dO));
    if (net > 1.3) dA = details(flou(A, W, H, 1));
    await souffle(); const dB = dilate(dO, W, H, 3); await souffle();
    let d = new Float32Array(W * H); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, dA[i] - dB[i]);
    d = flou(d, W, H, 1.5); await souffle();
    // Seule une bande de 0,6 % au bord de l'image est écartée (les flous y débordent)
    const e = Math.round(0.006 * W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < e || y < e || x >= W - e || y >= H - e) d[y * W + x] = 0;
    // Seuil relatif (99,8e centile), comme le prototype : les photos n'ont pas toutes la même netteté
    const tri = Float32Array.from(d.filter((v, i) => i % 7 === 0)).sort(), ref = tri[Math.floor(tri.length * 0.998)] || 1;
    let m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i] / ref * 255 > 60 ? 1 : 0;
    // Fermeture 5 × 5 : relie les morceaux d'un même trait
    const ferme = (src, max) => { const f = Float32Array.from(src), o = dilate(max ? f : f.map(v => 1 - v), W, H, 2); return Uint8Array.from(max ? o : o.map(v => 1 - v)); };
    m = ferme(ferme(m, true), false);
    // Zones d'un seul tenant, gardées si fines, allongées et pas droites comme un filet imprimé
    const vu = new Int32Array(W * H), out = [], pile = [];
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || vu[s]) continue;
      const pts = []; pile.push(s); vu[s] = 1;
      while (pile.length) { const i = pile.pop(); pts.push(i); const x = i % W, y = (i - x) / W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && m[j] && !vu[j]) { vu[j] = 1; pile.push(j); } }
      if (pts.length < 40) continue;
      let mx = 0, my = 0; for (const i of pts) { mx += i % W; my += Math.floor(i / W); } mx /= pts.length; my /= pts.length;
      let sxx = 0, syy = 0, sxy = 0; for (const i of pts) { const x = i % W - mx, y = Math.floor(i / W) - my; sxx += x * x; syy += y * y; sxy += x * y; }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const i of pts) { const x = i % W - mx, y = Math.floor(i / W) - my, a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const L = a1 - a0 + 1, Lg = b1 - b0 + 1, deg = Math.abs(ang * 180 / Math.PI) % 90, droit = Math.min(deg, 90 - deg) < 4 && Lg < 16;
      if (!(L >= 0.035 * W && L / Lg >= 4 && !droit)) continue;
      // Forme (règle de Jérémie, 13/12/2026 : un pli est régulier et continu) : le long du trait, par tranches de 8 px, on
      // relève le milieu et l'épaisseur. ond = écart moyen (px à 1 000 de large) du milieu à une courbe douce (parabole) :
      // un pli droit ou en arc reste près de 0-2, un cheveu qui ondule s'en écarte. ep = variation de l'épaisseur.
      const nb = Math.max(2, Math.ceil(L / 8)), cb = new Float32Array(nb), lo = new Float32Array(nb).fill(1e9), hi = new Float32Array(nb).fill(-1e9), nn = new Uint16Array(nb);
      let bord = 1e9;
      for (const i of pts) {
        const X = i % W, Y = Math.floor(i / W), x = X - mx, y = Y - my, a = x * ux + y * uy, b = -x * uy + y * ux, k = Math.min(nb - 1, Math.floor((a - a0) / 8));
        cb[k] += b; nn[k]++; lo[k] = Math.min(lo[k], b); hi[k] = Math.max(hi[k], b); bord = Math.min(bord, X, Y, W - 1 - X, H - 1 - Y);
      }
      const ka = [], kb = [], ke = [];
      for (let k = 0; k < nb; k++) if (nn[k]) { ka.push(k); kb.push(cb[k] / nn[k]); ke.push(hi[k] - lo[k] + 1); }
      let ond = 0, ep = 0;
      if (ka.length >= 4) {
        // parabole b = c0 + c1 k + c2 k² par moindres carrés (équations normales 3 × 3)
        const S = [0, 0, 0, 0, 0], T = [0, 0, 0];
        ka.forEach((k, j) => { let q = 1; for (let e = 0; e < 5; e++) { S[e] += q; if (e < 3) T[e] += q * kb[j]; q *= k; } });
        const M = [[S[0], S[1], S[2], T[0]], [S[1], S[2], S[3], T[1]], [S[2], S[3], S[4], T[2]]];
        for (let c = 0; c < 3; c++) { let r = c; for (let q = c + 1; q < 3; q++) if (Math.abs(M[q][c]) > Math.abs(M[r][c])) r = q; [M[c], M[r]] = [M[r], M[c]]; for (let q = 0; q < 3; q++) if (q !== c && M[c][c]) { const f = M[q][c] / M[c][c]; for (let e = c; e < 4; e++) M[q][e] -= f * M[c][e]; } }
        const C = M.map((row, c) => row[c] ? row[3] / row[c] : 0);
        ka.forEach((k, j) => { ond += Math.abs(kb[j] - (C[0] + C[1] * k + C[2] * k * k)); }); ond /= ka.length;
        const me = ke.reduce((t, v) => t + v, 0) / ke.length; ep = Math.sqrt(ke.reduce((t, v) => t + (v - me) ** 2, 0) / ke.length) / me;
      }
      out.push({ L, x: mx, y: my, ond, ep, bord });
    }
    out.sort((a, b) => b.L - a.L);
    const traits = out.slice(0, 8).map((t, i) => ({ n: i + 1, x: +(100 * t.x / W).toFixed(1), y: +(100 * t.y / H).toFixed(1), l: +(100 * t.L / W).toFixed(1), ond: +t.ond.toFixed(1), ep: +t.ep.toFixed(2), bord: +(100 * t.bord / W).toFixed(1), px: t }));
    if (!traits.length) return { traits: [], planche: null, recalage: p, box, net: +net.toFixed(2) };
    // Planche : 2 paires par rangée, photo recalée à gauche, officielle à droite, numérotées
    const T = 260, pc = document.createElement('canvas'), rows = Math.ceil(traits.length / 2);
    pc.width = 1120; pc.height = rows * 310; const g = pc.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, pc.width, pc.height); g.fillStyle = '#000'; g.font = 'bold 22px sans-serif';
    // la photo recalée, en couleur : même transformation que les gris
    const pr = document.createElement('canvas'); pr.width = W; pr.height = H; const gp = pr.getContext('2d');
    { const src = P.c.getContext('2d').getImageData(0, 0, W, H).data, dst = gp.createImageData(W, H);
      for (let ch = 0; ch < 3; ch++) { const a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = src[i * 4 + ch]; const b = transforme(a, W, H, p, 1); for (let i = 0; i < b.length; i++) { dst.data[i * 4 + ch] = b[i]; dst.data[i * 4 + 3] = 255; } }
      gp.putImageData(dst, 0, 0); }
    traits.forEach((t, i) => {
      const R = Math.max(60, t.px.L * 0.8), x0 = Math.max(0, t.px.x - R), y0 = Math.max(0, t.px.y - R), x1 = Math.min(W, t.px.x + R), y1 = Math.min(H, t.px.y + R);
      const ox = (i % 2) * 560, oy = Math.floor(i / 2) * 310;
      g.fillText(`${t.n}  photo`, ox + 4, oy + 28); g.fillText('officielle', ox + 284, oy + 28);
      g.drawImage(pr, x0, y0, x1 - x0, y1 - y0, ox, oy + 40, T, T); g.drawImage(O.c, x0, y0, x1 - x0, y1 - y0, ox + 280, oy + 40, T, T);
      delete t.px;
    });
    return { traits, planche: pc.toDataURL('image/jpeg', 0.88), recalage: p, box, net: +net.toFixed(2) };
  }

  const QUESTION = `Chaque paire montre une même zone d'une carte à collectionner : à gauche la photo de la carte de la personne, à droite l'image officielle de la carte (scan plus flou, parfois d'une autre impression : l'holo peut être différent et le texte un peu décalé). Un programme a repéré dans chaque zone un trait qui ne serait pas sur l'image officielle.
Pour chaque paire, réponds par une seule catégorie :
- "pli" : une marque DANS la carte : le vernis est cassé, le reflet ou le motif sont un peu déformés le long de la ligne. Un pli a une forme régulière et continue (droite ou en arc doux, sans vagues ni zigzags) et va souvent jusqu'à un bord ou un coin ;
- "rayure" : un trait fin et net qui coupe le motif sur la photo seulement ;
- "dessin" : la même chose est imprimée sur l'officielle (texte, contour, motif holo, même légèrement décalé, plus net ou d'une autre couleur) ;
- "cheveu" : un cheveu, un poil, une fibre ou une poussière posé SUR la carte : trait très fin et net, souvent ondulé ou irrégulier (vagues, petit crochet, épaisseur qui varie), qui commence et s'arrête au milieu de la carte ou en dépasse, sans casser le reflet ni déformer le motif autour ;
- "doigt" : le bout d'un doigt ou d'un ongle posé sur la carte, souvent un petit demi-cercle de couleur peau sur un bord ou un coin ;
- "autre" : reflet, flou, ombre (contour doux, forme trop régulière, souvent celle de la main ou du téléphone), salissure, ou zone où les deux images ne montrent pas la même chose.
Regarde d'abord la forme du trait sur la photo (régulière ou ondulée, où il commence et finit), puis choisis. Ne réponds pas « à vérifier ». Réponds uniquement en JSON : {"zones":[{"n":1,"cat":"pli|rayure|dessin|cheveu|doigt|autre","pourquoi":"8 mots maximum"}]}`;

  // Seuil de forme : au-delà de 2,5 px d'écart moyen à une courbe douce, le trait ondule (Gengar plié : 0,3 à 0,5)
  const ONDULE = 2.5;
  // Un pli vient d'une carte pliée : il touche un bord (ou coupe un coin) ou il est long. Un trait court qui commence et
  // s'arrête au milieu de la carte est un poil ou un cheveu (Gengar du groupe Facebook : 4,4 % de la largeur, à 24 % du bord ;
  // Jérémie, 13/12/2026 : « je pense quand même que c'est un poil »).
  const PLI_LONG = 15, PLI_BORD = 3;
  const pliPossible = t => t.ond <= ONDULE && (t.bord < PLI_BORD || t.l >= PLI_LONG);
  // Les mesures du programme, données à l'IA avec la planche : elle n'a pas à deviner la forme ni le bord
  const mesures = traits => '\nMesures du programme (fiables) :\n' + traits.map(t => `- trait ${t.n} : forme ${t.ond > ONDULE ? 'ondulée' : 'régulière'}, épaisseur ${t.ep > 0.5 ? 'qui varie' : 'à peu près constante'}, longueur ${t.l} % de la largeur de la carte, ${t.bord < PLI_BORD ? 'touche un bord de la carte' : 'ne touche aucun bord'}.`).join('\n');

  /* Carte coupée (14/12/2026, Umbreon rogné dans sa bordure jaune, noté quand même) : pour se poser sur la photo, l'image
     officielle doit être agrandie vers l'extérieur à au moins 3 coins, donc la vraie carte dépasse ce que le calage a pris
     (photo rognée, ou cadre intérieur pris pour la carte). Sur des cartes entières, les coins rentrent ou restent en place
     (de 0 à +64) ; sur l'Umbreon rogné, ils sortent (largeur -28 à -46 aux 4 coins, hauteur -34 et -42 en haut).
     Essai du 14/12 sur 59 photos (banc des langues + photos de groupe), avant et après les 5 cadres de départ : seul
     l'Umbreon est repéré. */
  const SORTIE = -15;
  function coupee(p) {
    if (!Array.isArray(p) || p.length !== 8) return false;
    // Vers l'extérieur sur les deux axes : en largeur aux 4 coins, en hauteur à 2 au moins (3 coins en largeur : fausse alerte
    // sur une carte thaïe entière en pochette). Une carte en pochette fait
    // souvent bouger seulement la hauteur (0 en largeur) : ce n'est pas une carte coupée (3 photos du banc des langues).
    const x = [p[0], -p[2], -p[4], p[6]], y = [p[1], p[3], -p[5], -p[7]];
    return x.filter(v => v < SORTIE).length >= 4 && y.filter(v => v < SORTIE).length >= 2;
  }
  window.CallItTraits = { chercher, QUESTION, mesures, ONDULE, pliPossible, coupee };
})();
