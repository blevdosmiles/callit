/* CallIt! · Tampon anniversaire (30/11/2026)
   Les réimpressions des « Collection Classique » (Célébrations 25 ans, 30ᵉ Anniversaire) ont le même dessin et le même
   numéro que la carte d'origine (ex. Lugia Aquapolis 149/147), avec en plus un tampon : une tête de Pikachu jaune dont les
   joues rouges forment « 25 » ou « 30 ». Le dessin seul ne les sépare pas : on cherche ce tampon sur la carte remise droite.
   Signature cherchée : deux petites taches rouges (les joues) à la même hauteur, entourées de jaune vif, avec du jaune
   au-dessus (le front). */
(function (root) {
  // Couleur d'un pixel : 1 jaune vif, 2 rouge, 0 autre
  function classes(px, W, H) {
    const out = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      const r = px[p], g = px[p + 1], b = px[p + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0;
      if (s < 0.42 || v < 0.35) continue;
      let h; const d = mx - mn || 1;
      if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      // Joues rouges qui tirent sur l'orange sous une lumière chaude : la limite est à 28°, le jaune commence à 33°
      if (h >= 33 && h <= 66 && s >= 0.5 && v >= 0.55) out[i] = 1;
      else if ((h <= 28 || h >= 335) && s >= 0.5 && v >= 0.35) out[i] = 2;
    }
    return out;
  }
  // Taches rouges (composantes connexes) de taille plausible pour une joue du tampon
  function taches(cl, W, H) {
    const seen = new Uint8Array(W * H), out = [], amin = Math.max(4, W * W * 0.00003), amax = W * W * 0.002, st = [];
    for (let i0 = 0; i0 < W * H; i0++) {
      if (cl[i0] !== 2 || seen[i0]) continue;
      let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, sx = 0, sy = 0; st.push(i0); seen[i0] = 1;
      while (st.length) {
        const i = st.pop(), x = i % W, y = (i / W) | 0; n++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx; if (!seen[j] && cl[j] === 2) { seen[j] = 1; st.push(j); }
        }
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (n >= amin && n <= amax && w <= W * 0.07 && h <= W * 0.07) out.push({ n, x: sx / n, y: sy / n, w, h, x0, x1, y0, y1 });
    }
    return out;
  }
  // Part de jaune dans un rectangle (pixels rouges exclus)
  function jaune(cl, W, H, xa, ya, xb, yb) {
    xa = Math.max(0, Math.round(xa)); ya = Math.max(0, Math.round(ya)); xb = Math.min(W - 1, Math.round(xb)); yb = Math.min(H - 1, Math.round(yb));
    let y1 = 0, t = 0;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const c = cl[y * W + x]; if (c === 2) continue; t++; if (c === 1) y1++; }
    return t ? y1 / t : 0;
  }
  // Part de pixels sombres (pointes des oreilles) dans un rectangle
  function sombre(px, W, H, xa, ya, xb, yb) {
    xa = Math.max(0, Math.round(xa)); ya = Math.max(0, Math.round(ya)); xb = Math.min(W - 1, Math.round(xb)); yb = Math.min(H - 1, Math.round(yb));
    let n = 0, t = 0;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const p = (y * W + x) * 4; t++; if (Math.max(px[p], px[p + 1], px[p + 2]) < 75) n++; }
    return t ? n / t : 0;
  }
  /* Cherche le tampon sur une carte remise droite (pixels RGBA, W × H). Renvoie { score, x, y, d } (en parts de la carte)
     ou null. score ≥ 1 : tampon vu. */
  function cherche(px, W, H, dmin = 0.025) {
    const cl = classes(px, W, H), T = taches(cl, W, H);
    if (T.length > 400) return null; // carte pleine de rouge : on ne cherche pas
    let best = null;
    for (let a = 0; a < T.length; a++) for (let b = 0; b < T.length; b++) {
      const L = T[a], R = T[b]; if (R.x <= L.x) continue;
      const dx = R.x - L.x, dy = Math.abs(R.y - L.y), sz = Math.max(L.w, L.h, R.w, R.h);
      if (dx < 2.2 * sz || dx > W * 0.13 || dx < W * dmin || dy > 0.35 * dx) continue;
      if (Math.max(L.n, R.n) > 4 * Math.min(L.n, R.n)) continue;
      const cy = (L.y + R.y) / 2, k = dx;
      const entre = jaune(cl, W, H, L.x1 + 1, cy - 0.18 * k, R.x0 - 1, cy + 0.18 * k); // entre les joues
      const front = jaune(cl, W, H, L.x, cy - 0.85 * k, R.x, cy - 0.35 * k);           // au-dessus
      const autourL = jaune(cl, W, H, L.x0 - 0.2 * k, L.y0 - 0.2 * k, L.x1 + 0.2 * k, L.y1 + 0.2 * k);
      const autourR = jaune(cl, W, H, R.x0 - 0.2 * k, R.y0 - 0.2 * k, R.x1 + 0.2 * k, R.y1 + 0.2 * k);
      // Les oreilles : pointes noires au-dessus et un peu en dehors des joues
      const oreilleL = sombre(px, W, H, L.x - 0.55 * k, cy - 1.45 * k, L.x + 0.1 * k, cy - 0.75 * k);
      const oreilleR = sombre(px, W, H, R.x - 0.1 * k, cy - 1.45 * k, R.x + 0.55 * k, cy - 0.75 * k);
      const score = Math.min(entre / 0.85, front / 0.72, autourL / 0.5, autourR / 0.5, (oreilleL + oreilleR) / 2 / 0.025); // une oreille peut se fondre dans le bord
      if (!best || score > best.score) best = { score, x: (L.x + R.x) / 2 / W, y: cy / H, d: dx / W, entre, front, autourL, autourR, oreilleL, oreilleR };
    }
    return best;
  }
  const CORE = { classes, taches, cherche };
  if (typeof module !== 'undefined' && module.exports) { module.exports = CORE; return; }
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  // Sur une photo (fichier ou image) : la carte remise droite en 600 px de large, puis le tampon. null si la carte n'est pas repérée.
  async function vu(src) {
    const R = root.CallItRedresse; if (!R) return null;
    let img = src;
    if (typeof Blob !== 'undefined' && src instanceof Blob) { const u = URL.createObjectURL(src); try { img = await ld(u); } finally { URL.revokeObjectURL(u); } }
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height; if (!W0 || !H0) return null;
    const k = Math.min(1, 1600 / Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0 * k); cv.height = Math.round(H0 * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const im = await ld(cv.toDataURL('image/jpeg', 0.92));
    const d = R.detectCorners(im); let q = d && d.ok && d.q ? d.q : null;
    if (!q && R.findCard) { try { const f = R.findCard(im); if (f && f.score >= 0.7) q = f.q; } catch (e) { q = null; } }
    // Sur la carte remise droite, puis sur toute la photo (repérage raté, carte coupée) : le meilleur des deux
    const lire = (img, Wd, dmin) => {
      const W = Wd, H = Math.round(W * ((img.naturalHeight || img.height) / (img.naturalWidth || img.width))), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
      return cherche(g.getImageData(0, 0, W, H).data, W, H, dmin);
    };
    const res = [];
    if (q) res.push(lire(await ld(R.warp(im, q, 0, 600)), 500, 0.025));
    if (!res[0] || res[0].score < 1) res.push(lire(im, Math.min(900, Math.max(500, im.naturalWidth)), 0.01));
    return res.filter(Boolean).sort((a, b) => b.score - a.score)[0] || null;
  }
  root.CallItTampon = Object.assign({}, CORE, { vu });
})(typeof window !== 'undefined' ? window : globalThis);
