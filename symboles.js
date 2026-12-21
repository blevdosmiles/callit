/* CallIt! · Symboles d'énergie comparés à l'image officielle (21/12/2026, demande de Jérémie après le Latias ☆ 105/107 d'un
   groupe Facebook : « on pourrait regarder ces détails lors des analyses à chaque fois aussi ? »). Change sa décision du 27/11
   (pas de comparaison IA avec l'officielle, de peur qu'une photo mal prise mette toujours des doutes) : d'où les garde-fous.
   1. Sur l'appareil, sans IA : les ronds des symboles du bas de l'image officielle (faiblesse, résistance, retraite) sont
      repérés, puis chaque rond est cherché au même endroit sur la face redressée et recalée par traits.js. Une case par symbole :
      rangée du haut la photo, rangée du bas l'officielle, à la même échelle.
   2. L'IA MESURE (deux lectures) la taille du dessin dans son rond, case par case. Lui demander « pareil ou pas ? » ne marche pas :
      sur le Latias, elle répondait « pareil » deux fois sur deux.
   3. Règle fixe : « À vérifier » si les deux lectures trouvent le même symbole 8 points (en % du rond) plus petit ou plus grand.
   Essai du 21/12 (project-files/essais-ia/symboles-officielle) : Latias du post 10 points d'écart (faiblesse, œil) 2 fois sur 2 ;
   4 photos de Dracaufeu authentiques (17 symboles), 3 points au plus. Le décalage du dessin dans le rond ne départageait pas.
   Rien n'est comparé sur une photo trop petite (rond de moins de 10 px) ou mal recalée. Ne change jamais la note. Jamais « fausse ». */
(() => {
  const W = 1000, H = Math.round(W * 88 / 63);
  const ECART = 8;      // points (taille du dessin en % du diamètre du rond) pour « À vérifier », trouvés par les deux lectures
  const RMIN_PHOTO = 10; // rayon du rond sur la photo d'origine, en px, en dessous : photo trop petite pour comparer
  const T = 180;         // côté d'une case de la planche envoyée à l'IA

  function rgba(src, box) { // la carte à W × H ; box : [x, y, w, h] en px de src, null = image entière
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    if (box) g.drawImage(src, box[0], box[1], box[2], box[3], 0, 0, W, H); else g.drawImage(src, 0, 0, W, H);
    return g.getImageData(0, 0, W, H);
  }
  // Même déformation que traits.js (transforme) : p = décalages des 4 coins (px à W de large), appliquée aux 3 couleurs
  function recaler(id, p) {
    const s = id.data, o = new ImageData(W, H), d = o.data;
    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1), a0 = (1 - u) * (1 - v), a1 = u * (1 - v), a2 = u * v, a3 = (1 - u) * v;
        const sx = Math.min(W - 1.001, Math.max(0, x + a0 * p[0] + a1 * p[2] + a2 * p[4] + a3 * p[6]));
        const sy = Math.min(H - 1.001, Math.max(0, y + a0 * p[1] + a1 * p[3] + a2 * p[5] + a3 * p[7]));
        const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = (y0 * W + x0) * 4, j = (y * W + x) * 4;
        for (let k = 0; k < 3; k++) d[j + k] = s[i + k] * (1 - fx) * (1 - fy) + s[i + 4 + k] * fx * (1 - fy) + s[i + W * 4 + k] * (1 - fx) * fy + s[i + W * 4 + 4 + k] * fx * fy;
        d[j + 3] = 255;
      }
    }
    return o;
  }
  const gris = id => { const s = id.data, o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = 0.299 * s[i * 4] + 0.587 * s[i * 4 + 1] + 0.114 * s[i * 4 + 2]; return o; };

  /* Ronds des symboles sur l'officielle : votes le long de la pente (Hough) dans le bas de la carte, puis on ne garde que les
     cercles nets sur presque tout leur tour (les reflets d'un holo font des demi-cercles), et pleins : l'intérieur n'a pas la
     couleur du fond autour (un « O » ou un « e » du texte, si). Rayons : 1,7 à 3,4 % de la largeur. */
  function ronds(G, C) {
    const y0 = Math.round(0.78 * H), y1 = Math.round(0.965 * H), hb = y1 - y0, r0 = 17, r1 = 34, nr = r1 - r0 + 1;
    const gx = new Float32Array(W * hb), gy = new Float32Array(W * hb);
    for (let y = 1; y < hb - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y + y0) * W + x, a = G;
      gx[y * W + x] = (a[i - W + 1] + 2 * a[i + 1] + a[i + W + 1]) - (a[i - W - 1] + 2 * a[i - 1] + a[i + W - 1]);
      gy[y * W + x] = (a[i + W - 1] + 2 * a[i + W] + a[i + W + 1]) - (a[i - W - 1] + 2 * a[i - W] + a[i - W + 1]);
    }
    const acc = new Uint16Array(nr * hb * W);
    for (let y = 1; y < hb - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, m = Math.hypot(gx[i], gy[i]); if (m < 80) continue;
      const ux = gx[i] / m, uy = gy[i] / m;
      for (let r = r0; r <= r1; r++) for (const sg of [1, -1]) {
        const cx = Math.round(x - sg * r * ux), cy = Math.round(y - sg * r * uy);
        if (cx >= 0 && cx < W && cy >= 0 && cy < hb) acc[((r - r0) * hb + cy) * W + cx]++;
      }
    }
    // Votes réunis sur 3 × 3 px et 3 rayons voisins (l'arrondi des directions les disperse), centres gardés s'ils dominent autour
    const cands = [], S = (k, y, x) => { let t = 0; for (let dk = -1; dk <= 1; dk++) { const kk = k + dk; if (kk < 0 || kk >= nr) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += acc[(kk * hb + y + dy) * W + x + dx]; } return t; };
    for (let k = 0; k < nr; k++) { const r = r0 + k, seuil = 0.6 * 2 * Math.PI * r;
      for (let y = 2; y < hb - 2; y++) for (let x = 2; x < W - 2; x++) {
        const i = (k * hb + y) * W + x; if (acc[i] < 3) continue;
        let max = true; for (let dy = -2; dy <= 2 && max; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx || dy) && acc[i + dy * W + dx] > acc[i]) { max = false; break; }
        if (!max) continue;
        const v = S(k, y, x); if (v >= seuil) cands.push({ x, y: y + y0, r, v: v / (2 * Math.PI * r) });
      } }
    // Netteté du tour : part des 72 directions où la pente est forte et tournée vers le centre
    const tour = c => { let ok = 0;
      for (let a = 0; a < 72; a++) { const t = a * Math.PI / 36, ct = Math.cos(t), st = Math.sin(t); let best = 0;
        for (const dr of [-1.5, -0.75, 0, 0.75, 1.5]) { const px = Math.round(c.x + (c.r + dr) * ct), py = Math.round(c.y - y0 + (c.r + dr) * st);
          if (px < 1 || px >= W - 1 || py < 1 || py >= hb - 1) continue; const i = py * W + px, m = Math.hypot(gx[i], gy[i]); if (!m) continue;
          best = Math.max(best, Math.abs(gx[i] * ct + gy[i] * st) / m * Math.min(1, m / 60)); }
        if (best > 0.6) ok++; }
      return ok / 72; };
    // Couleur moyenne d'un anneau (rayons a à b, en parts de r) ; plein = intérieur loin de l'extérieur
    const anneau = (c, a, b) => { const d = C.data; let n = 0, R = 0, V = 0, B = 0;
      for (let y = Math.floor(c.y - b * c.r); y <= c.y + b * c.r; y++) for (let x = Math.floor(c.x - b * c.r); x <= c.x + b * c.r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = Math.hypot(x - c.x, y - c.y) / c.r; if (q < a || q > b) continue;
        const i = (y * W + x) * 4; R += d[i]; V += d[i + 1]; B += d[i + 2]; n++; }
      return n ? [R / n, V / n, B / n] : [0, 0, 0]; };
    const plein = c => { const a = anneau(c, 0.15, 0.6), b = anneau(c, 1.3, 1.6); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    cands.sort((a, b) => b.v - a.v);
    const tous = [];
    for (const c of cands.slice(0, 2000)) {
      if (tous.some(o => Math.hypot(o.x - c.x, o.y - c.y) < (o.r + c.r) * 0.9)) continue;
      c.s = tour(c); if (c.s >= 0.8 && (c.p = plein(c)) >= 20) tous.push(c);
      if (tous.length >= 40) break;
    }
    /* Les symboles d'une même ligne se touchent souvent (3 étoiles de retraite) : leur tour est moins net. On part des ronds
       presque parfaits, puis on prend aussi les ronds moins nets de la même ligne et de taille voisine. Les lettres rondes du
       texte (« O », « e ») n'ont jamais un tour aussi net. Essai du 21/12 : Latias, Dracaufeu FR et EN, M-Dracaufeu EX. */
    const forts = tous.filter(c => c.s >= 0.95);
    const out = tous.filter(c => c.s >= 0.95 || forts.some(f => Math.abs(c.y - f.y) <= 0.35 * f.r && c.r / f.r >= 0.7 && c.r / f.r <= 1.3));
    return out.sort((a, b) => b.s - a.s).slice(0, 6).sort((a, b) => a.x - b.x || a.y - b.y);
  }
  // Le rond sur la photo recalée : le recalage laisse quelques px d'écart, on cherche autour la place qui ressemble le plus
  function placer(P, O, c) {
    const R = Math.round(1.3 * c.r), m = Math.max(6, Math.round(0.5 * c.r)), n = (2 * R + 1) ** 2;
    let mo = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) mo += O[(c.y + y) * W + c.x + x]; mo /= n;
    let so = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) so += (O[(c.y + y) * W + c.x + x] - mo) ** 2;
    let best = { ncc: -2, dx: 0, dy: 0 };
    for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) {
      const cx = c.x + dx, cy = c.y + dy; if (cx - R < 0 || cx + R >= W || cy - R < 0 || cy + R >= H) continue;
      let mp = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) mp += P[(cy + y) * W + cx + x]; mp /= n;
      let sp = 0, sx = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const a = P[(cy + y) * W + cx + x] - mp; sp += a * a; sx += a * (O[(c.y + y) * W + c.x + x] - mo); }
      const ncc = sx / Math.sqrt(sp * so + 1e-6); if (ncc > best.ncc) best = { ncc, dx, dy };
    }
    return best;
  }
  const TOILES = new WeakMap();
  function decoupe(id, cx, cy, r, side) { // case carrée de côté 3,4 r autour du rond, agrandie à side px
    const c = document.createElement('canvas'); c.width = c.height = side; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    let t = TOILES.get(id); if (!t) { t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(id, 0, 0); TOILES.set(id, t); }
    const h = 1.7 * r; g.drawImage(t, cx - h, cy - h, 2 * h, 2 * h, 0, 0, side, side); return c;
  }

  /* Planche des symboles. photo : image de la face ; tc : réponse de CallItTraits.chercher (box et recalage) ; off : officielle
     chargée (CORS permis). Renvoie null (rien à comparer) ou { planche (dataURL), n, paires: [{ photo, off }] (petites vignettes) }. */
  async function planche(photo, tc, off) {
    if (!tc || tc.rate || !tc.box || !Array.isArray(tc.recalage)) return null;
    const pause = () => new Promise(r => setTimeout(r, 0));
    const Oi = rgba(off, null), O = gris(Oi); await pause();
    const cs = ronds(O, Oi); if (!cs.length) return null;
    if (cs[0].r * tc.box[2] / W < RMIN_PHOTO) return { petite: true };
    await pause(); const Pi = recaler(rgba(photo, tc.box), tc.recalage), P = gris(Pi); await pause();
    // Ressemblance de moins de 0,6 : autre symbole (autre version de la carte, M-Dracaufeu EX essayé le 21/12) ou rond illisible
    const gardes = [];
    for (const c of cs) { const b = placer(P, O, c); if (b.ncc >= 0.6) gardes.push({ c, b }); await pause(); }
    if (!gardes.length) return null;
    const n = gardes.length, gap = 8, lw = n * T + (n - 1) * gap, can = document.createElement('canvas');
    can.width = lw; can.height = 2 * T + 14; const g = can.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, can.width, can.height);
    const paires = gardes.map(({ c, b }, i) => {
      const a = decoupe(Pi, c.x + b.dx, c.y + b.dy, c.r, T), o = decoupe(Oi, c.x, c.y, c.r, T);
      g.drawImage(a, i * (T + gap), 0); g.drawImage(o, i * (T + gap), T + 14);
      const v = s => { const k = document.createElement('canvas'); k.width = k.height = 96; k.getContext('2d').drawImage(s, 0, 0, 96, 96); return k.toDataURL('image/jpeg', 0.8); };
      return { photo: v(a), off: v(o), x: +(c.x / W * 100).toFixed(1), y: +(c.y / H * 100).toFixed(1) };
    });
    return { planche: can.toDataURL('image/jpeg', 0.9), n, paires };
  }

  const QUESTION = `Cette image n'est pas la carte entière. Rangée du haut : les symboles d'énergie du bas d'une carte PHOTOGRAPHIÉE, recadrés à la même échelle. Rangée du bas : les mêmes symboles sur l'image OFFICIELLE, dans le même ordre. Pour CHAQUE case des deux rangées, mesure : "taille" = largeur du dessin noir (étoile, œil, poing, goutte…) en % du diamètre du rond qui l'entoure ; "dx" et "dy" = décalage du centre du dessin par rapport au centre du rond, en % du diamètre (dx positif = vers la droite, dy positif = vers le bas). Mesure vraiment, case par case, sans supposer que les deux rangées sont pareilles. Réponds uniquement avec un objet JSON : {"haut":[{"taille":0,"dx":0,"dy":0}],"bas":[{"taille":0,"dx":0,"dy":0}]}`;
  const SCHEMA = (() => { const m = { type: 'object', properties: { taille: { type: 'number' }, dx: { type: 'number' }, dy: { type: 'number' } }, required: ['taille', 'dx', 'dy'], additionalProperties: false };
    return { type: 'object', properties: { haut: { type: 'array', items: m }, bas: { type: 'array', items: m } }, required: ['haut', 'bas'], additionalProperties: false }; })();

  /* Règle fixe sur les lectures : écart de taille (photo moins officielle) de chaque symbole dans chaque lecture ; un symbole est
     « à vérifier » si TOUTES les lectures (au moins 2) le trouvent à ECART points ou plus, dans le même sens. */
  function verdict(lectures, n) {
    const ok = (lectures || []).filter(l => l && Array.isArray(l.haut) && Array.isArray(l.bas) && l.haut.length === n && l.bas.length === n);
    if (ok.length < 2) return null;
    const ecarts = Array.from({ length: n }, (_, i) => ok.map(l => Math.round(+l.haut[i].taille - +l.bas[i].taille)));
    const hors = ecarts.map(e => e.every(v => isFinite(v) && v >= ECART) ? 1 : e.every(v => isFinite(v) && v <= -ECART) ? -1 : 0);
    return { ecarts, hors, alerte: hors.some(Boolean) };
  }
  window.CallItSymboles = { planche, verdict, ronds, QUESTION, SCHEMA, ECART, RMIN_PHOTO };
})();
