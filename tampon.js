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
      if (s < 0.36 || v < 0.35) continue;
      let h; const d = mx - mn || 1;
      if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      // Joues rouges qui tirent sur l'orange sous une lumière chaude : la limite est à 28°, le jaune commence à 33°
      if (h >= 33 && h <= 66 && s >= 0.36 && v >= 0.5) out[i] = 1; // jaune pâle compris (tampon des 30 ans sous une lampe, 16/12/2026)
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
      // Au-dessus : le front. Sur le tampon des 30 ans, les joues sont plus écartées et plus bas sur la tête (Dracaufeu
      // Collection Classique, 16/12/2026) : la bande haute tombait entre les oreilles, on prend aussi une bande plus basse.
      const front = Math.max(jaune(cl, W, H, L.x, cy - 0.85 * k, R.x, cy - 0.35 * k), jaune(cl, W, H, L.x, cy - 0.6 * k, R.x, cy - 0.3 * k));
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
  /* Tampon « Edition 1 » des cartes Wizards (1999-2002) : petit disque noir avec un « 1 » blanc, le mot EDITION en arc au-dessus,
     à gauche sous l'illustration (Dracaufeu Set de Base 1re édition : centre à x 0,12-0,14, y 0,56 de la carte, rayon 1,2 % de la
     largeur). Cherché sur la carte remise droite (pixels RGBA, W × H, W ≈ 500). Renvoie { score, x, y, r } ; score ≥ ED1_MIN : tampon vu.
     Réglé le 4/12/2026 sur 2 Dracaufeu 1re édition (0,94 photo en toploader, 1,12 photo redressée) et les cartes anciennes sans
     tampon des photos du projet (0,73 à 0,78) : seuil 0,9, toujours présenté comme « à vérifier ». Sur une carte à fond
     sombre (Noctali Neo) le disque ne se détache pas : non vu. */
  function edition1(px, W, H) {
    const n = W * H, dark = new Uint8Array(n), bright = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) { const r = px[p], g = px[p + 1], b = px[p + 2]; if (Math.max(r, g, b) < 80) dark[i] = 1; if (r * 0.3 + g * 0.59 + b * 0.11 > 170) bright[i] = 1; }
    let best = null;
    for (let r = Math.max(3, Math.floor(W * 0.009)); r <= Math.floor(W * 0.022); r++) {
      // Les zones autour du centre, en décalages de pixels : disque, bas, haut (le mot EDITION), côtés, cœur (le « 1 »)
      const Z = [[], [], [], [], []], R3 = 3 * r;
      for (let dy = -R3; dy <= R3; dy++) for (let dx = -R3; dx <= R3; dx++) {
        const d = Math.hypot(dx, dy), o = dy * W + dx;
        if (d <= r && d > r * 0.6) Z[0].push(o);
        if (d > r * 1.35 && d < r * 2 && dy > r * 0.3) Z[1].push(o);
        if (d > r * 1.4 && d < r * 2.4 && dy < -r * 0.3) Z[2].push(o);
        if (d > r * 1.3 && d < r * 1.9 && Math.abs(dy) < r * 0.35) Z[3].push(o);
        if (d < r * 0.45) Z[4].push(o);
      }
      const part = (A, c, z) => { let k = 0; for (const o of z) k += A[c + o]; return k / z.length; };
      for (let cy = Math.max(R3, Math.floor(H * 0.51)); cy < H * 0.61 && cy < H - R3; cy++) for (let cx = Math.max(R3, Math.floor(W * 0.04)); cx < W * 0.21; cx++) {
        const c = cy * W + cx, fd = part(dark, c, Z[0]); if (fd < 0.45) continue;
        const fr = part(dark, c, Z[1]), fu = part(dark, c, Z[2]), fs = part(dark, c, Z[3]), fb = part(bright, c, Z[4]);
        const score = Math.min(fd / 0.6, (1 - fr) / 0.85, fu / 0.1, (0.45 - fu) / 0.2, fb / 0.1, (0.4 - fs) / 0.25);
        if (!best || score > best.score) best = { score, x: cx / W, y: cy / H, r: r / W };
      }
    }
    return best;
  }
  const ED1_MIN = 0.9;
  const CORE = { classes, taches, cherche, edition1, ED1_MIN };
  if (typeof module !== 'undefined' && module.exports) { module.exports = CORE; return; }
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  // Sur une photo (fichier ou image) : la carte remise droite en 600 px de large, puis le tampon. null si la carte n'est pas repérée.
  async function vu(src, opt) {
    const R = root.CallItRedresse; if (!R) return null;
    let img = src;
    if (typeof Blob !== 'undefined' && src instanceof Blob) { const u = URL.createObjectURL(src); try { img = await ld(u); } finally { URL.revokeObjectURL(u); } }
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height; if (!W0 || !H0) return null;
    const k = Math.min(1, 1600 / Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0 * k); cv.height = Math.round(H0 * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const im = await ld(cv.toDataURL('image/jpeg', 0.92));
    const d = R.detectCorners(im); let q = d && d.ok && d.q ? d.q : null;
    if (!q && R.findCard) { try { const f = R.findCard(im); if (f && f.score >= 0.7) q = f.q; } catch (e) { q = null; } }
    if (q && R.versCarte) { try { const v = R.versCarte(q, false, im); if (v) q = v; } catch (e) { /* q gardé */ } } // carte dans une toploader
    // Sur la carte remise droite, puis sur toute la photo (repérage raté, carte coupée) : le meilleur des deux
    const lire = (img, Wd, dmin) => {
      const W = Wd, H = Math.round(W * ((img.naturalHeight || img.height) / (img.naturalWidth || img.width))), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
      return cherche(g.getImageData(0, 0, W, H).data, W, H, dmin);
    };
    const res = [];
    if (q && opt && opt.ed1) { // tampon « Edition 1 » : sur la carte remise droite seulement (sa place sur la carte compte)
      const w = await ld(R.warp(im, q, 0, 600)), W = 500, H = Math.round(W * w.naturalHeight / w.naturalWidth), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(w, 0, 0, W, H); return edition1(g.getImageData(0, 0, W, H).data, W, H);
    }
    if (opt && opt.ed1) return null;
    if (q) res.push(lire(await ld(R.warp(im, q, 0, 600)), 500, 0.025));
    if (!res[0] || res[0].score < 1) res.push(lire(im, Math.min(900, Math.max(500, im.naturalWidth)), 0.01));
    return res.filter(Boolean).sort((a, b) => b.score - a.score)[0] || null;
  }
  root.CallItTampon = Object.assign({}, CORE, { vu, ed1: src => vu(src, { ed1: true }) });
})(typeof window !== 'undefined' ? window : globalThis);
