/* CallIt! · Tampon anniversaire (30/11/2026)
   Les réimpressions des « Collection Classique » (Célébrations 25 ans, 30ᵉ Anniversaire) ont le même dessin et le même
   numéro que la carte d'origine (ex. Lugia Aquapolis 149/147), avec en plus un tampon : une tête de Pikachu jaune dont les
   joues rouges forment « 25 » ou « 30 ». Le dessin seul ne les sépare pas : on cherche ce tampon sur la carte remise droite.
   Signature cherchée : deux petites taches rouges (les joues) à la même hauteur, entourées de jaune vif, avec du jaune
   au-dessus (le front). */
(function (root) {
  // Couleur d'un pixel : 1 jaune vif, 2 rouge, 0 autre
  // teintes : [rouge jusqu'à, jaune à partir de]. ORANGE (29/12/2026, Lugia 30 ans) : sur une petite photo ou sous une
  // lumière chaude, les chiffres fins se mélangent au jaune et sortent orange (29 à 38°) : aucune joue n'était vue.
  const ROUGE = [28, 33], ORANGE = [38, 41];
  function classes(px, W, H, teintes = ROUGE) {
    const [rouge, jaune0] = teintes;
    const out = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      const r = px[p], g = px[p + 1], b = px[p + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0;
      if (s < 0.36 || v < 0.35) continue;
      let h; const d = mx - mn || 1;
      if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
      // Joues rouges qui tirent sur l'orange sous une lumière chaude : la limite est à 28°, le jaune commence à 33°
      if (h >= jaune0 && h <= 66 && s >= 0.36 && v >= 0.5) out[i] = 1; // jaune pâle compris (tampon des 30 ans sous une lampe, 16/12/2026)
      else if ((h <= rouge || h >= 335) && s >= 0.5 && v >= 0.35) out[i] = 2;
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
  /* droite : px est la carte remise droite. Le tampon y est toujours à la même place (55 images officielles : centre des joues à
     x 0,135 ou 0,862 de la largeur, joues écartées de 0,103) : avec les teintes ORANGE, plus larges, on l'exige (marge pour une
     toploader ou un cadrage un peu grand). Sinon la gueule du Dracaufeu de 1999 passait pour un tampon (x 0,59). */
  const PLACE = b => ((b.x > 0.08 && b.x < 0.28) || (b.x > 0.74 && b.x < 0.93)) && b.y > 0.3 && b.y < 0.9 && b.d > 0.075 && b.d < 0.125;
  function cherche(px, W, H, dmin = 0.025, droite = false) {
    const a = chercheAvec(px, W, H, dmin, ROUGE); if (!droite || (a && a.score >= 1)) return a;
    const b = chercheAvec(px, W, H, dmin, ORANGE, PLACE); return b && b.score >= 1 ? b : a;
  }
  function chercheAvec(px, W, H, dmin, teintes, place) {
    const cl = classes(px, W, H, teintes), T = taches(cl, W, H);
    if (T.length > 400) return null; // carte pleine de rouge : on ne cherche pas
    let best = null;
    for (let a = 0; a < T.length; a++) for (let b = 0; b < T.length; b++) {
      const L = T[a], R = T[b]; if (R.x <= L.x) continue;
      const dx = R.x - L.x, dy = Math.abs(R.y - L.y), sz = Math.max(L.w, L.h, R.w, R.h);
      if (dx < 2.2 * sz || dx > W * 0.13 || dx < W * dmin || dy > 0.35 * dx) continue;
      if (Math.max(L.n, R.n) > 4 * Math.min(L.n, R.n)) continue;
      const cy = (L.y + R.y) / 2, k = dx; if (place && !place({ x: (L.x + R.x) / 2 / W, y: cy / H, d: dx / W })) continue;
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
      if (!best || score > best.score) best = { score, teintes, x: (L.x + R.x) / 2 / W, y: cy / H, d: dx / W, entre, front, autourL, autourR, oreilleL, oreilleR };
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
  const CORE = { taches, cherche, edition1, ED1_MIN };
  if (typeof module !== 'undefined' && module.exports) { module.exports = CORE; return; }
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const TOUTES = new WeakMap(); // photo → tampon cherché sur toute la photo
  const BRUTS = new WeakMap(); // photo → tampon cherché sur le contour des bords
  // Sur une photo (fichier ou image) : la carte remise droite en 600 px de large, puis le tampon. null si la carte n'est pas repérée.
  async function vu(src, opt) {
    const R = root.CallItRedresse; if (!R) return null;
    let img = src;
    if (typeof Blob !== 'undefined' && src instanceof Blob) { const u = URL.createObjectURL(src); try { img = await ld(u); } finally { URL.revokeObjectURL(u); } }
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height; if (!W0 || !H0) return null;
    const k = Math.min(1, 1600 / Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0 * k); cv.height = Math.round(H0 * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const im = await ld(cv.toDataURL('image/jpeg', 0.92));
    // Sur la carte remise droite, puis sur toute la photo (repérage raté, carte coupée) : le meilleur des deux
    const lire = (img, Wd, dmin, droite) => {
      const W = Wd, H = Math.round(W * ((img.naturalHeight || img.height) / (img.naturalWidth || img.width))), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
      return cherche(g.getImageData(0, 0, W, H).data, W, H, dmin, droite);
    };
    // Tampon sur la carte à plat (r.carte), mesuré sur la carte remise droite, gardée pour lire les chiffres
    const sur = async q => { const wq = await ld(R.warp(im, q, 0, 1200)), r = lire(wq, 500, 0.025, true); if (r) { r.carte = true; r.img = wq; } return r; };
    /* Tampon vu sur toute la photo : il donne la carte autour de lui. Ses joues sont toujours écartées de 0,1035 de la largeur, à 0,135
       du bord gauche ou 0,862, vers 0,48 de la hauteur (images officielles). Gardé si le tampon s'y revoit à sa place. (31/12/2026) */
    const partout = async () => { if (!(src instanceof Blob)) return toute(); if (!TOUTES.has(src)) TOUTES.set(src, toute()); return TOUTES.get(src); };
    const toute = async () => {
      const r = lire(im, Math.min(900, Math.max(500, im.naturalWidth)), 0.01); if (!r || !(r.score >= 1)) return r;
      const w = r.d / 0.1035, h = w * 88 / 63 * im.naturalWidth / im.naturalHeight;
      for (const x of [0.135, 0.862]) {
        const x0 = r.x - x * w, y0 = r.y - 0.48 * h; if (x0 < -0.1 || y0 < -0.1 || x0 + w > 1.1 || y0 + h > 1.1) continue;
        const c = await sur([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]]); if (c && c.score >= 1 && PLACE(c)) return c;
      }
      return r;
    };
    /* Le contour déjà trouvé sur les bords d'abord : le tampon à sa place, debout, suffit à le confirmer. La vérification du sens par le
       dessin (carteDe) prenait 3 s de plus sur une photo difficile (31/12/2026). opt.sens : tout de suite avec elle. */
    // Coins déjà trouvés par la signature de l'image (signature.js) : rien à chercher sur les bords
    const coins = window.CallItSignature && !(opt && opt.sens) ? await CallItSignature.coins(src) : null;
    let q0 = null, r0 = null;
    if (!(opt && (opt.ed1 || opt.sens)) && R.contourBrut && typeof Blob !== 'undefined' && src instanceof Blob && !src.callitQ) {
      try {
        let e = BRUTS.get(src); if (!e) { const c = coins ? { ok: true, q: coins } : await R.contourBrut(src); e = c && c.ok ? { q: c.q, r: await sur(c.q) } : {}; BRUTS.set(src, e); }
        q0 = e.q || null; r0 = e.r || null; if (r0 && r0.score >= 1 && PLACE(r0)) { r0.brut = true; return r0; }
      } catch (e) { q0 = null; }
    }
    // Seulement ce premier regard ; contour raté (Lugia 30 ans tenue en main, 31/12/2026) : le tampon sur toute la photo
    if (opt && opt.vite) return partout();
    let q = coins; if (!q) try { const c = await R.carteDe(src); if (c.ok) q = c.q; } catch (e) { q = null; } // outil commun (redresse.js)
    const res = [];
    if (q && opt && opt.ed1) { // tampon « Edition 1 » : sur la carte remise droite seulement (sa place sur la carte compte)
      const w = await ld(R.warp(im, q, 0, 600)), W = 500, H = Math.round(W * w.naturalHeight / w.naturalWidth), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(w, 0, 0, W, H); return edition1(g.getImageData(0, 0, W, H).data, W, H);
    }
    if (opt && opt.ed1) return null;
    // Coins de la signature : un « tampon » ailleurs qu'à sa place n'en est pas un (ventre d'un Dracaufeu de base, 01/01/2027)
    if (q) { const r = q0 && String(q0) === String(q) ? r0 : await sur(q); if (!coins || (r && PLACE(r))) res.push(r); }
    if (!res[0] || res[0].score < 1) res.push(await partout());
    return res.filter(Boolean).sort((a, b) => b.score - a.score)[0] || null;
  }
  /* Les deux chiffres des joues, chacun ramené à un dessin de 20 × 20 cases (rouge ou non), cadré sur le chiffre.
     img : la carte remise droite (ou une image officielle) ; tp : { x, y, d } du tampon, en parts de cette image. */
  function chiffres(img, tp) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, d = tp.d * W0, K = 160, w = 2 * K, h = K, N = 20;
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const g = c2.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    g.drawImage(img, tp.x * W0 - d, tp.y * H0 - d / 2, 2 * d, d, 0, 0, w, h);
    const cl = classes(g.getImageData(0, 0, w, h).data, w, h, tp.teintes), out = [];
    for (const cx of [K / 2, K * 1.5]) {
      // le chiffre : la plus grande tache rouge d'un seul tenant près de la joue attendue (un reflet rouge à côté ne compte pas)
      const R = K * 0.4, cy = h / 2, seen = new Uint8Array(w * h); let best = null;
      for (let i0 = 0; i0 < w * h; i0++) {
        if (cl[i0] !== 2 || seen[i0] || Math.hypot(i0 % w - cx, ((i0 / w) | 0) - cy) > R) continue;
        const st = [i0], P = []; seen[i0] = 1; let x0 = w, x1 = -1, y0 = h, y1 = -1;
        while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; P.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (!seen[k] && cl[k] === 2 && Math.hypot(xx - cx, yy - cy) <= R) { seen[k] = 1; st.push(k); } } }
        if (!best || P.length > best.P.length) best = { P, x0, x1, y0, y1 };
      }
      if (!best || best.P.length < 60 || best.x1 - best.x0 < 8 || best.y1 - best.y0 < 8) return null;
      const dans = new Uint8Array(w * h); for (const i of best.P) dans[i] = 1;
      const { x0, x1, y0, y1 } = best, m = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // case rouge si plus de la moitié de ses points le sont
        let r = 0, t = 0; for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) { const x = Math.round(x0 + (i + (u + 0.5) / 3) / N * (x1 - x0 + 1) - 0.5), y = Math.round(y0 + (j + (v + 0.5) / 3) / N * (y1 - y0 + 1) - 0.5); t++; if (dans[y * w + x]) r++; }
        m[j * N + i] = r * 2 > t ? 1 : 0; }
      out.push(m);
    }
    return out;
  }
  /* 25 ou 30 ans ? (21/12/2026, Dracaufeu « 30 » lu comme celui des 25 ans.) Le tampon est à la même place et de la
     même taille sur les deux réimpressions (mesuré : écart 1 %), seuls les chiffres changent. Chaque chiffre de la photo est comparé
     aux 4 chiffres relevés sur les images officielles (Dracaufeu Célébrations pour « 2 » et « 5 », Dracaufeu 30ᵉ Anniversaire pour
     « 3 » et « 0 ») : part de cases communes. On ne tranche que si l'écart est net (0,08) ; sinon 0, et l'appli propose les deux.
     Essais : vraie photo 0,67 / 0,86 ; images officielles floutées et réduites (carte de 1 000, 650, 420 px de large) :
     25 ans 0,84-0,90 / 0,71-0,73, 30 ans 0,71-0,75 / 0,79-0,91 ; photos trop petites (chiffres en pâté) : 0,78 / 0,79, pas tranché. */
  const GABARITS = { 0: '0000000111111100000000000011111111110000000001111111111111000000111111111111111000111111111111111110001111111111111111110111111110000111111101111111100001111111011111110000001111111111111000000011111111111110000000111111111111100000001111111111111000000111111111111111000011111110011111111111111111100111111111111111110000111111111111111000001111111111111100000000111111111100000000000111111110000000', 2: '0000001111111000000000001111111111100000000111111111111110000011111111111111110001111111111111111100011111111111111111101111111111111111111011111111001111111110111111110001111111001111111000111111110001111100011111111000000000001111111100000000111111111110001100011111111111101111000111111111111111110001111111111111111100011111111111111110000011111111111111000000000111111111100000000000111111100000', 3: '0000001111111100000000011111111111110000001111111111111110001111111111111111100011111111111111111000111111100000111110001111100000011111000001100000011111110000000001111111111110000000111111111111110000000111111001111110000000111000001111110000000000000011111100111000000011111111001111111111111111110011111111111111111000111111111111111100000111111111111111000000111111111111000000000011111111000000', 5: '0000000111111111100000001111111111111110000111111111111111110001111111111111111100011111111111111111000111111110111111110001111111000011111000111111110000000000001111111111111110000111111111111111111011111111111111111110011111111001111111101000111000011111111111110000011111111110111111111111111111000111111111111111110001111111111111111000000111111111111100000001111111111100000000000111111110000000' };
  function quelAn(tp) {
    if (!tp || !tp.carte || !tp.img || !(tp.score >= 1)) return null;
    let m = null; try { m = chiffres(tp.img, tp); } catch (e) { m = null; } if (!m) return null;
    const pareil = (a, g) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const b = g.charCodeAt(k) === 49; if (a[k] && b) i++; if (a[k] || b) u++; } return u ? i / u : 0; };
    const s25 = (pareil(m[0], GABARITS[2]) + pareil(m[1], GABARITS[5])) / 2, s30 = (pareil(m[0], GABARITS[3]) + pareil(m[1], GABARITS[0])) / 2;
    return { an: s25 - s30 >= 0.08 ? 25 : s30 - s25 >= 0.08 ? 30 : 0, s25, s30 };
  }
  root.CallItTampon = Object.assign({}, CORE, { vu, chiffres, quelAn, ed1: src => vu(src, { ed1: true }) });
})(typeof window !== 'undefined' ? window : globalThis);
