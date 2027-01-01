/* CallIt! · Reconnaissance gratuite d'une carte par son image, sur l'appareil (sans IA, sans envoi de la photo).
   La lecture du texte (Tesseract) rate souvent : texte trop petit, reflets, carte penchée, police stylisée. Ici on compare
   le DESSIN : la carte est repérée sur la photo et remise droite (redresse.js, le même outil que le scan IA), puis on calcule
   son « empreinte » (192 bits) et on la compare à celles des images officielles de toutes les cartes (data/empreintes.json,
   refait chaque semaine par outils/empreintes.mjs avec ce même fichier).
   Empreinte = 3 parties de 64 bits :
   - le dessin (cadre de l'illustration) : basses fréquences de l'image en gris (« pHash », DCT 32 × 32, 63 coefficients
     comparés à leur médiane). Insensible à la luminosité, au contraste, au flou léger, à un décalage de quelques %.
   - la carte entière, de la même façon (couleur du cadre, place du texte, carte pleine illustration…).
   - les couleurs : 4 × 4 cases du dessin et 4 × 4 cases de la carte, deux teintes par case (rouge-vert, jaune-bleu)
     comparées à leur médiane (une lumière jaune ou bleue décale toutes les cases pareil : ça s'annule).
   Distance = nombre de bits différents (0 = même image ; deux cartes au hasard : environ 96 sur 192).
   Ce fichier marche dans le navigateur (window.CallItEmpreinte) et dans Node (outils/empreintes.mjs). */
(function (root) {
  'use strict';
  const ART = [0.12, 0.13, 0.88, 0.47];  // dans le cadre de l'illustration, sur les cartes classiques comme anciennes
  const FULL = [0.04, 0.03, 0.96, 0.97]; // la carte sans ses coins arrondis (le fond de la photo s'y voit)
  const N = 32, K = 8;
  const COS = new Float64Array(K * N);
  for (let u = 0; u < K; u++) for (let x = 0; x < N; x++) COS[u * N + x] = Math.cos(Math.PI * (2 * x + 1) * u / (2 * N));

  // Moyenne des pixels de la zone rect (parts de la largeur et de la hauteur) en n × m cases : gris, ou les 3 couleurs
  function cells(px, W, H, ch, rect, n, m, rot) {
    const g = new Float64Array(n * m), r = new Float64Array(n * m), v = new Float64Array(n * m), b = new Float64Array(n * m);
    const x0 = rect[0] * W, y0 = rect[1] * H, cw = (rect[2] - rect[0]) * W / n, chh = (rect[3] - rect[1]) * H / m;
    const cx = x => Math.max(0, Math.min(W - 1, x)), cy = y => Math.max(0, Math.min(H - 1, y));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const xa = cx(Math.floor(x0 + i * cw)), xb = Math.max(xa + 1, cx(Math.floor(x0 + (i + 1) * cw))), ya = cy(Math.floor(y0 + j * chh)), yb = Math.max(ya + 1, cy(Math.floor(y0 + (j + 1) * chh)));
      let sr = 0, sg = 0, sb = 0, c = 0;
      for (let y = ya; y < yb && y < H; y++) for (let x = xa; x < xb && x < W; x++) {
        // rot : la carte est à l'envers sur la photo (tête en bas) : on lit le pixel symétrique
        const X = rot ? W - 1 - x : x, Y = rot ? H - 1 - y : y, k = (Y * W + X) * ch;
        sr += px[k]; sg += px[k + 1]; sb += px[k + 2]; c++;
      }
      const o = j * n + i; c = c || 1; r[o] = sr / c; v[o] = sg / c; b[o] = sb / c; g[o] = 0.299 * r[o] + 0.587 * v[o] + 0.114 * b[o];
    }
    return { g, r, v, b };
  }
  const median = a => { const s = Array.from(a).sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  // 64 valeurs → 2 mots de 32 bits (bit à 1 : au-dessus de la médiane)
  function bits(vals, out, at) {
    const md = median(vals); let a = 0, b = 0;
    for (let i = 0; i < vals.length && i < 64; i++) if (vals[i] > md) { if (i < 32) a |= 1 << i; else b |= 1 << (i - 32); }
    out[at] = a >>> 0; out[at + 1] = b >>> 0;
  }
  function phash(px, W, H, ch, rect, rot, out, at) {
    const g = cells(px, W, H, ch, rect, N, N, rot).g, t = new Float64Array(N * K), c = [];
    for (let y = 0; y < N; y++) for (let u = 0; u < K; u++) { let s = 0; for (let x = 0; x < N; x++) s += g[y * N + x] * COS[u * N + x]; t[y * K + u] = s; }
    for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) { if (!u && !v) continue; let s = 0; for (let y = 0; y < N; y++) s += t[y * K + u] * COS[v * N + y]; c.push(s); }
    bits(c, out, at); // 63 coefficients (sans la luminosité moyenne) : le 64e bit reste à 0
  }
  function hues(px, W, H, ch, rect, rot) {
    const { r, v, b } = cells(px, W, H, ch, rect, 4, 4, rot), rg = [], yb = [];
    for (let i = 0; i < 16; i++) { const s = r[i] + v[i] + b[i] + 30; rg.push((r[i] - v[i]) / s); yb.push(((r[i] + v[i]) / 2 - b[i]) / s); }
    return [rg, yb];
  }
  // Zone r (parts de la carte) dans l'image, quand la carte n'occupe que la boîte box de l'image (marge, cadrage un peu faux)
  const inBox = (r, box) => !box ? r : [box[0] + r[0] * (box[2] - box[0]), box[1] + r[1] * (box[3] - box[1]), box[0] + r[2] * (box[2] - box[0]), box[1] + r[3] * (box[3] - box[1])];
  // Empreinte d'une image de carte droite (pixels RGB ou RGBA, ch = 3 ou 4). rot : la lire tête en bas. box : où est la carte dans l'image.
  /* bande : une bande horizontale de la carte (parts de sa hauteur, carte à l'endroit) remplacée par du gris neutre, sur
     l'image officielle comme sur la photo. Sert à One Piece : les images officielles portent « SAMPLE » en travers, pas les
     vraies cartes. Les deux côtés sont masqués pareil, donc le filigrane ne compte plus. */
  const BANDES = { op: [0.42, 0.64] };
  function masque(px, W, H, ch, rot, box, bande) {
    const b = box || [0, 0, 1, 1], q = new Uint8ClampedArray(px), a = rot ? 1 - bande[1] : bande[0], z = rot ? 1 - bande[0] : bande[1];
    const y0 = Math.max(0, Math.floor((b[1] + a * (b[3] - b[1])) * H)), y1 = Math.min(H, Math.ceil((b[1] + z * (b[3] - b[1])) * H));
    const x0 = Math.max(0, Math.floor(b[0] * W)), x1 = Math.min(W, Math.ceil(b[2] * W));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * ch; q[k] = q[k + 1] = q[k + 2] = 128; }
    return q;
  }
  function describe(px, W, H, ch, rot, box, bande) {
    if (bande) px = masque(px, W, H, ch, rot, box, bande);
    const out = new Uint32Array(6), A = inBox(ART, box), Fu = inBox(FULL, box);
    phash(px, W, H, ch, A, rot, out, 0);
    phash(px, W, H, ch, Fu, rot, out, 2);
    const [a1, a2] = hues(px, W, H, ch, A, rot), [f1, f2] = hues(px, W, H, ch, Fu, rot);
    const col = A => { let w = 0; const m = median(A); for (let i = 0; i < 16; i++) if (A[i] > m) w |= 1 << i; return w; };
    out[4] = (col(a1) | (col(a2) << 16)) >>> 0;
    out[5] = (col(f1) | (col(f2) << 16)) >>> 0;
    return out;
  }
  const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  // Distances séparées (dessin, carte, couleurs) entre l'empreinte q et la carte i de l'index H (6 mots par carte)
  function parts(q, H, i) {
    const o = i * 6;
    return [pop(q[0] ^ H[o]) + pop(q[1] ^ H[o + 1]), pop(q[2] ^ H[o + 2]) + pop(q[3] ^ H[o + 3]), pop(q[4] ^ H[o + 4]) + pop(q[5] ^ H[o + 5])];
  }
  const W_COL = 1; // mesuré : les couleurs départagent bien les dessins proches, même sous une lampe colorée
  const dist = (q, H, i) => { const p = parts(q, H, i); return p[0] + p[1] + W_COL * p[2]; };
  // Les cartes de l'index les plus proches d'une ou plusieurs empreintes (la carte à l'endroit et tête en bas) : [[rang, distance]]
  function nearest(qs, H, n, top) {
    const best = []; let worst = Infinity;
    for (let i = 0; i < n; i++) {
      let d = Infinity; for (const q of qs) { const x = dist(q, H, i); if (x < d) d = x; }
      if (best.length < top || d < worst) {
        best.push([i, d]); best.sort((a, b) => a[1] - b[1]); if (best.length > top) best.pop(); worst = best.length < top ? Infinity : best[best.length - 1][1];
      }
    }
    return best;
  }
  // Index : base64 de 6 mots de 32 bits par carte (petit-boutiste)
  function decode(b64) {
    const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Uint32Array(u8.buffer, 0, u8.length >> 2);
  }
  function encode(words) {
    const u8 = new Uint8Array(words.buffer, words.byteOffset, words.length * 4);
    if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
    let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s);
  }
  /* Le repérage des coins de la carte n'est jamais exact (pochette, ombre, coin caché) : on calcule aussi l'empreinte de la
     carte un peu plus grande et un peu plus petite (±3 %), à l'endroit et tête en bas, et chaque carte de l'index garde
     la plus petite distance. box : la carte dans l'image (sans box : toute l'image). */
  function describeAll(px, W, H, ch, box, bande) {
    const b = box || [0, 0, 1, 1], out = [];
    for (const k of [0, -0.03, 0.03]) {
      const dx = (b[2] - b[0]) * k / 2, dy = (b[3] - b[1]) * k / 2, bb = [b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy];
      out.push(describe(px, W, H, ch, false, bb, bande), describe(px, W, H, ch, true, bb, bande));
    }
    return out;
  }
  /* Même empreinte que describe (à l'endroit), calculée à partir d'images intégrales (sommes cumulées des 3 couleurs) :
     chaque case se moyenne en 4 lectures au lieu de parcourir ses pixels. Sert à essayer des centaines de cadres sur une
     même image (chercher, « Lire le live »). integrale(px, W, H, ch) → I ; describeI(I, box). */
  function integrale(px, W, H, ch) {
    const S = new Float64Array((W + 1) * (H + 1) * 3), L = (W + 1) * 3;
    for (let y = 0; y < H; y++) { let r = 0, g = 0, b = 0; for (let x = 0; x < W; x++) { const k = (y * W + x) * ch; r += px[k]; g += px[k + 1]; b += px[k + 2]; const o = (y + 1) * L + (x + 1) * 3; S[o] = S[o - L] + r; S[o + 1] = S[o - L + 1] + g; S[o + 2] = S[o - L + 2] + b; } }
    return { S, W, H };
  }
  function cellsI(I, rect, n, m) {
    const { S, W, H } = I, L = (W + 1) * 3, g = new Float64Array(n * m), r = new Float64Array(n * m), v = new Float64Array(n * m), b = new Float64Array(n * m);
    const x0 = rect[0] * W, y0 = rect[1] * H, cw = (rect[2] - rect[0]) * W / n, chh = (rect[3] - rect[1]) * H / m;
    const cx = x => Math.max(0, Math.min(W - 1, x)), cy = y => Math.max(0, Math.min(H - 1, y));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const xa = cx(Math.floor(x0 + i * cw)), xb = Math.min(W, Math.max(xa + 1, cx(Math.floor(x0 + (i + 1) * cw)))), ya = cy(Math.floor(y0 + j * chh)), yb = Math.min(H, Math.max(ya + 1, cy(Math.floor(y0 + (j + 1) * chh))));
      const c = (xb - xa) * (yb - ya) || 1, o = j * n + i, A = ya * L + xa * 3, B = ya * L + xb * 3, C = yb * L + xa * 3, D = yb * L + xb * 3;
      r[o] = (S[D] - S[B] - S[C] + S[A]) / c; v[o] = (S[D + 1] - S[B + 1] - S[C + 1] + S[A + 1]) / c; b[o] = (S[D + 2] - S[B + 2] - S[C + 2] + S[A + 2]) / c;
      g[o] = 0.299 * r[o] + 0.587 * v[o] + 0.114 * b[o];
    }
    return { g, r, v, b };
  }
  function describeI(I, box) {
    const out = new Uint32Array(6), A = inBox(ART, box), Fu = inBox(FULL, box);
    const ph = (rect, at) => {
      const g = cellsI(I, rect, N, N).g, t = new Float64Array(N * K), c = [];
      for (let y = 0; y < N; y++) for (let u = 0; u < K; u++) { let s = 0; for (let x = 0; x < N; x++) s += g[y * N + x] * COS[u * N + x]; t[y * K + u] = s; }
      for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) { if (!u && !v) continue; let s = 0; for (let y = 0; y < N; y++) s += t[y * K + u] * COS[v * N + y]; c.push(s); }
      bits(c, out, at);
    };
    ph(A, 0); ph(Fu, 2);
    const hu = rect => { const { r, v, b } = cellsI(I, rect, 4, 4), rg = [], yb = []; for (let i = 0; i < 16; i++) { const s = r[i] + v[i] + b[i] + 30; rg.push((r[i] - v[i]) / s); yb.push(((r[i] + v[i]) / 2 - b[i]) / s); } return [rg, yb]; };
    const [a1, a2] = hu(A), [f1, f2] = hu(Fu);
    const col = X => { let w = 0; const m = median(X); for (let i = 0; i < 16; i++) if (X[i] > m) w |= 1 << i; return w; };
    out[4] = (col(a1) | (col(a2) << 16)) >>> 0; out[5] = (col(f1) | (col(f2) << 16)) >>> 0;
    return out;
  }
  // Distance du dessin seul (2 mots) à la carte la plus proche de l'index : tri rapide des cadres essayés
  function plusProcheDessin(q, H, n) { let bd = 999, bi = -1; const a = q[0], b = q[1]; for (let i = 0, o = 0; i < n; i++, o += 6) { const d = pop(a ^ H[o]) + pop(b ^ H[o + 1]); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; }
  const CORE = { describe, describeAll, BANDES, parts, dist, decode, encode };
  if (typeof module !== 'undefined' && module.exports) { module.exports = CORE; return; }

  /* ---------- Dans l'appli ---------- */
  /* Un index par jeu : data/empreintes.json (Pokémon), data/empreintes-<jeu>.json (Magic, Yu-Gi-Oh!, One Piece, depuis le 30/11/2026).
     Les autres jeux gardent une empreinte par image différente (h) et, pour chaque carte, le rang de son empreinte (m) :
     les cartes à la même illustration (Yu-Gi-Oh! réimprimé dans plusieurs sets) partagent la leur. */
  const IDXS = new Map(), idxPs = new Map();
  const jeu = () => (typeof GAME !== 'undefined' && GAME) || 'pkm';
  const ficher = g => g === 'pkm' ? 'data/empreintes.json' : 'data/empreintes-' + g + '.json';
  // L'index n'est chargé qu'au premier scan (de 0,3 à 1,8 Mo selon le jeu), puis gardé (service worker)
  function load(g) {
    g = g || jeu(); if (g === 'sport') return Promise.reject(new Error('pas d’images pour le sport'));
    if (IDXS.has(g)) return Promise.resolve(IDXS.get(g));
    if (idxPs.has(g)) return idxPs.get(g);
    const p = fetch(ficher(g)).then(r => { if (!r.ok) throw new Error('empreintes ' + r.status); return r.json(); }).then(j => {
      const H = decode(j.h), keys = j.k, n = Math.min(j.m ? j.n : keys.length, H.length / 6 | 0);
      // keysOf[i] : les cartes de l'empreinte i
      const keysOf = j.m ? Array.from({ length: n }, () => []) : null;
      if (j.m) j.m.forEach((h, i) => { if (h < n) keysOf[h].push(keys[i]); });
      const ix = { H, keys, keysOf, n, v: j.v, jeu: g, has: new Set(keys) };
      IDXS.set(g, ix); return ix;
    }).catch(e => { idxPs.delete(g); throw e; });
    idxPs.set(g, p); return p;
  }
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const aImg = async b => { const u = URL.createObjectURL(b); try { return await ld(u); } finally { URL.revokeObjectURL(u); } };
  // La carte sur la photo, remise droite : { px, W, H } ; null si on ne la trouve pas.
  // Même repérage que le zoom du scan IA (cardZoom dans live.js) : CallItRedresse.detectCorners puis warp.
  async function cardPixels(src, sansAllonge, dur, coins) {
    let img = src;
    if (typeof src === 'string') img = await ld(src);
    else if (typeof Blob !== 'undefined' && src instanceof Blob) { const u = URL.createObjectURL(src); try { img = await ld(u); } finally { URL.revokeObjectURL(u); } }
    let W0 = img.naturalWidth || img.videoWidth || img.width, H0 = img.naturalHeight || img.videoHeight || img.height; if (!W0 || !H0) return null;
    // Image réduite à 1 200 px : le repérage travaille en 400 px, et le dessin n'a pas besoin de plus
    const k = Math.min(1, 1200 / Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0 * k); cv.height = Math.round(H0 * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const im = await ld(cv.toDataURL('image/jpeg', 0.92)), R = window.CallItRedresse, photo = src instanceof Blob && !src.callitQ && R && R.carteDe;
    let card = null, how = 'photo';
    // Coins déjà validés au calage du Scanner (28/12/2026, Mew-ex sur un tissu : bords introuvables tout seuls) : rien à chercher
    const cale = (src && src.callitQ) || coins, d = R && !cale && (photo ? await R.carteDe(src, { dur }) : R.detectCorners(im)); // photo : la carte trouvée par l'outil commun, remise debout (redresse.js) ; caméra en direct : plus rapide
    // Caméra : bords pas trouvés par la couleur, on cherche les 4 bords droits sur toute l'image. Une photo l'a déjà fait (carteDe)
    let q = cale || (d && d.ok && d.q ? d.q : null);
    if (!q && !photo && R && R.findCard) { try { const f = R.findCard(im); if (f && f.score >= BORDS_MIN) q = f.q; } catch (e) { q = null; } }
    // Carte dans une toploader ou posée sur un fond aux coins carrés : la carte elle-même (coins arrondis), comme le calage
    // (versCarte). Lugia 30 ans en toploader (4/12/2026) : le plastique était pris pour la carte, dessin à 54, Flygon proposé.
    if (q && !cale && !photo && R && R.versCarte) { try { const v = R.versCarte(q, false, im); if (v) q = v; } catch (e) { /* q gardé */ } }
    let long = false;
    if (q && !cale && !photo && !sansAllonge) { const q2 = allonge(q, cv.width, cv.height); long = q2 !== q; q = q2; }
    if (q) {
      const P = q.map(([x, y]) => [x * cv.width, y * cv.height]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const w = (len(P[0], P[1]) + len(P[3], P[2])) / 2, h = (len(P[0], P[3]) + len(P[1], P[2])) / 2, ar = w / h, area = w * h / (cv.width * cv.height);
      // Carte remise droite avec 5 % de fond autour : de quoi essayer un cadrage un peu plus grand (describeAll)
      if (ar > 0.6 && ar < 0.8 && area > 0.03 && Math.min(w, h) >= 80) { card = await ld(R.warp(im, q, MARGE, 300)); how = 'carte'; }
    }
    if (!card) {
      /* Carte pas repérée (fond chargé, carte tenue en main, dans un toploader ou un boîtier gradé…) : on essaie des cadres de
         la forme d'une carte, de plusieurs tailles et à plusieurs places, sur la photo réduite (400 px) ; match() garde le cadre
         dont le dessin ressemble le plus à une carte de l'index, avec des seuils plus stricts. La photo entière en fait partie. */
      const s = Math.min(1, 400 / Math.max(cv.width, cv.height)), W = Math.round(cv.width * s), H = Math.round(cv.height * s);
      const c3 = document.createElement('canvas'); c3.width = W; c3.height = H; const g3 = c3.getContext('2d', { willReadFrequently: true }); g3.drawImage(cv, 0, 0, W, H);
      return { px: g3.getImageData(0, 0, W, H).data, W, H, how: 'grille', boxes: gridBoxes(W, H) };
    }
    const W = 264, H = Math.round(W * (card.naturalHeight / card.naturalWidth)), c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(card, 0, 0, W, H);
    // Où est la carte dans l'image : warp ajoute la même marge (en pixels) de chaque côté
    const mx = MARGE / (1 + 2 * MARGE), my = MARGE * card.naturalWidth / (1 + 2 * MARGE) / card.naturalHeight;
    return { px: g.getImageData(0, 0, W, H).data, W, H, how, box: [mx, my, 1 - mx, 1 - my], long };
  }
  /* Carte trouvée trop courte (15/12/2026, Gem Pack chinoises posées en pile sur une table) : la barre argentée
     « Faiblesse / Retraite » de ces cartes brillantes est prise pour le bas de la carte, le cadre trouvé est presque carré et la
     carte n'était plus lue. Le haut et les côtés sont justes : on prolonge les côtés vers le bas jusqu'au format d'une carte. */
  function allonge(q, W, H) {
    if (!q || q.length !== 4) return q;
    const P = q.map(([x, y]) => [x * W, y * H]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w = (len(P[0], P[1]) + len(P[3], P[2])) / 2, hl = len(P[0], P[3]), hr = len(P[1], P[2]), ar = w / ((hl + hr) / 2);
    if (!(ar > 0.8 && ar < 1.1) || !hl || !hr) return q;
    const h2 = w * 88 / 63, bl = [P[0][0] + (P[3][0] - P[0][0]) * h2 / hl, P[0][1] + (P[3][1] - P[0][1]) * h2 / hl], br = [P[1][0] + (P[2][0] - P[1][0]) * h2 / hr, P[1][1] + (P[2][1] - P[1][1]) * h2 / hr];
    if (Math.max(bl[1], br[1]) > H * 1.03) return q; // la carte sortirait de la photo : ce n'était pas ça
    return [q[0], q[1], [br[0] / W, br[1] / H], [bl[0] / W, bl[1] / H]];
  }
  // Cadres de la forme d'une carte (63 × 88) dans une image W × H, en parts de l'image : la photo entière (si elle a la forme
  // d'une carte), puis 6 tailles, chacune à plusieurs places (au plus 5 × 5)
  function gridBoxes(W, H) {
    const out = [], a = 63 / 88, ar = W / H;
    if (ar > 0.62 && ar < 0.82) out.push([0, 0, 1, 1]);
    for (const hf of [0.97, 0.85, 0.72, 0.6, 0.5, 0.4]) {
      let ch = hf * H, cw = ch * a; if (cw > W * 0.97) { cw = W * 0.97; ch = cw / a; }
      if (ch < 60) continue;
      const nx = Math.min(5, 1 + Math.floor((W - cw) / (cw * 0.18))), ny = Math.min(5, 1 + Math.floor((H - ch) / (ch * 0.18)));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = nx > 1 ? (W - cw) * i / (nx - 1) : (W - cw) / 2, y = ny > 1 ? (H - ch) * j / (ny - 1) : (H - ch) / 2;
        out.push([x / W, y / H, (x + cw) / W, (y + ch) / H]);
      }
    }
    return out;
  }
  /* Les cartes dont le dessin ressemble le plus à la photo. Renvoie { list: [{ c, d }], sure, how } ou null (pas de carte vue, ou index absent).
     sure : la 1re est nettement plus proche que toute carte au dessin différent. Les réimpressions (même dessin dans un autre set,
     même carte dans une autre langue) ont presque la même empreinte : elles restent groupées en tête (group), et c'est le texte lu
     (numéro, nom) qui choisit entre elles. Seuils mesurés sur des photos (outils/essai_empreintes.mjs). */
  const SURE_MAX = 64, SURE_GAP = 12, SAME = 14, MARGE = 0.05, BORDS_MIN = 0.7;
  /* Même illustration (réimpression, autre langue) : empreintes à 14 près, ou dessin presque identique (≤ 10) et carte à 34 près.
     Les cartes pleine illustration japonaises et occidentales ont le même dessin mais un texte placé autrement : Mega Skarmory ex
     POR 106/088 et sa jumelle japonaise M3 099 sont à 30 (dessin 8). Mesuré sur 3 000 cartes de l'index (13/12/2026) : 1 190 paires
     de réimpressions trouvées avant, 2 444 avec cette règle, et 7 paires de Pokémon différents (dresseurs à plusieurs Pokémon). */
  // autreRegion : seulement entre une carte japonaise et une occidentale. Dans une même région, deux cartes à 22 au même dessin
  // sont deux cartes différentes (M-Dracaufeu EX 13/106 et sa version dorée 107/106) : on garde la règle stricte.
  const memeImage = (q, H, i, autreRegion) => { const p = parts(q, H, i), d = p[0] + p[1] + W_COL * p[2]; return d <= SAME || (!!autreRegion && p[0] <= 10 && d <= 34); };
  const reg = c => (c && c.set && c.set.reg) || String(c && c.key || c || '').split(':')[0];
  /* Gem Pack chinois (CBB1C à CBB7C, 15/12/2026) : chaque Pokémon y existe en 5 ou 6 versions au même dessin, numérotées
     0101, 0102… (les 2 premiers chiffres = le Pokémon, les 2 derniers = la version : normale, reverse Poké Ball…). Le motif
     brillant change l'empreinte de la carte entière (jusqu'à 26 entre deux versions) : elles n'étaient pas groupées, le dessin
     n'était jamais « sûr » et aucune carte n'était ajoutée. Même set, même Pokémon, dessin à 16 près → même dessin ; le code
     lu en bas (« 0101/07 ») choisit ensuite la version. */
  const variante = c => c && c.tot && c.set && /^\d{4}$/.test(String(c.num || '')) ? c.set.id + ':' + String(c.num).slice(0, 2) : '';
  const memeCarte = (ref, H, x, c0) => {
    const v = variante(c0) || variante(x.c);
    if (!v) return false;
    const p = parts(ref, H, x.i);
    if (variante(x.c) === variante(c0)) return p[0] <= 16;
    /* Une version du Gem Pack et la carte japonaise ou occidentale d'origine (Rattatac de la Team Rocket CBB7C 0101 et SV10
       077) : même dessin, texte chinois autour, comme une autre langue */
    return !!(c0 && x.c && c0.set && x.c.set && c0.set.id !== x.c.set.id) && p[0] <= 10 && p[0] + p[1] + W_COL * p[2] <= 34;
  };
  /* 28/12/2026 (Lugia 30 ans et cartes couchées) : la carte lue sous plusieurs contours. Un bord perdu dans l'ombre
     ou pris sur le panneau du texte suffit à éloigner l'empreinte (52 au lieu de 28) ; on essaie donc le contour repéré, puis
     le même poussé de 7 % vers l'extérieur sur un ou plusieurs côtés (o.pousse). o.quarts : la photo tournée d'un quart de
     tour aussi. Renvoie { d, q, quart, envers } : distance du dessin, contour (dans la photo tournée de quart × 90°), carte
     tête en bas, bords : trouvé sur les bords, pas poussé ; null si rien n'est à POSE_MAX (bonnes cartes : 20 à 34, autres cartes : 46 au moins). */
  const POSE_MAX = 40;
  // Empreintes de la carte dans le contour q (parts de l'image), sans la remettre à plat en grand : 132 × 184 points lus
  function lireQuad(I, q) {
    const W = 132, H = 184, px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H, f = k => (q[0][k] * (1 - u) + q[1][k] * u) * (1 - v) + (q[3][k] * (1 - u) + q[2][k] * u) * v;
      const X = Math.max(0, Math.min(I.width - 1, Math.round(f(0) * I.width))), Y = Math.max(0, Math.min(I.height - 1, Math.round(f(1) * I.height))), a = (Y * I.width + X) * 4, b = (y * W + x) * 4;
      px[b] = I.data[a]; px[b + 1] = I.data[a + 1]; px[b + 2] = I.data[a + 2]; px[b + 3] = 255;
    }
    return describeAll(px, W, H, 4, null, BANDES[jeu()] || null);
  }
  const toile = (im, quart, max, net) => {
    const W0 = im.naturalWidth || im.width, H0 = im.naturalHeight || im.height, k = Math.min(1, max / Math.max(W0, H0)), w = Math.round(W0 * k), h = Math.round(H0 * k), c = document.createElement('canvas');
    c.width = quart % 2 ? h : w; c.height = quart % 2 ? w : h;
    const g = c.getContext('2d', { willReadFrequently: true }); if (net) g.imageSmoothingQuality = 'high'; g.translate(c.width / 2, c.height / 2); g.rotate(quart * Math.PI / 2); g.drawImage(im, -w / 2, -h / 2, w, h); return c;
  };
  /* Distance du dessin sous le contour q, carte debout puis tête en bas. L'image est d'abord réduite pour que la carte fasse environ
     260 points de large : lue point par point dans la grande photo, une bonne carte passait pour inconnue (31/12/2026, Dracaufeu-EX à
     32, compté plus de 40). */
  function distQuad(im, q, ix) {
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, l = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H), w = Math.min(l(q[0], q[1]), l(q[0], q[3])) || 1;
    const c = toile(im, 0, Math.min(1200, Math.max(300, 260 / w * Math.max(W, H))), true), Q = lireQuad(c.getContext('2d').getImageData(0, 0, c.width, c.height), q);
    return [0, 1].map(s => nearest(Q.filter((_, i) => i % 2 === s), ix.H, ix.n, 1)[0][1]);
  }
  const pousser = (q, m, v) => {
    const o = q.map(p => p.slice()), u = (a, b) => [(q[a][0] - q[b][0]) * v, (q[a][1] - q[b][1]) * v];
    [[0, 3], [1, 0], [2, 1], [3, 2]].forEach(([a, b], k) => { if (!(m >> k & 1)) return; const c = (k + 1) % 4, d = (b + 3) % 4, v1 = u(a, b), v2 = u(c, d); o[a][0] += v1[0]; o[a][1] += v1[1]; o[c][0] += v2[0]; o[c][1] += v2[1]; });
    return o;
  };
  async function pose(im, o = {}) {
    if (jeu() === 'sport') return null;
    const R = window.CallItRedresse, ix = await load(jeu()); if (!R || !R.detectCorners) return null;
    let best = null, bord = null;
    const essai = (I, q, quart, bords) => { const Q = lireQuad(I, q); for (const s of [0, 1]) { const d = nearest(Q.filter((_, i) => i % 2 === s), ix.H, ix.n, 1)[0][1]; if (!best || d < best.d) best = { d, q, quart, envers: !!s, bords: !!bords }; } };
    for (const quart of o.quarts || [0]) {
      const c = toile(im, quart, 1200), I = c.getContext('2d').getImageData(0, 0, c.width, c.height), ic = await ld(c.toDataURL('image/jpeg', 0.92)), L = [];
      for (const cherche of [() => R.detectCorners(ic), () => R.findCard(ic)]) {
        let r = null; try { r = cherche(); } catch (e) { r = null; }
        if (!r || !r.q) continue;
        L.push(r.q); essai(I, r.q, quart, true); if (best.bords) bord = best; if (best.d <= 30) return best;
        await new Promise(ok => setTimeout(ok));
      }
      if (o.pousse) for (const q of L) { for (let m = 1; m < 16; m++) essai(I, pousser(q, m, 0.07), quart); if (best.d <= 30) return best; await new Promise(ok => setTimeout(ok)); }
    }
    // o.bords : à ressemblance proche, le contour trouvé sur les bords passe devant le même poussé (seul le premier se mesure)
    if (o.bords && bord && bord.d <= POSE_MAX && bord.d < best.d + 10) return bord;
    return best && best.d <= POSE_MAX ? best : null;
  }
  // Quart de tour (0 à 3, sens des aiguilles) qui met debout la carte lue dans le contour q d'une image W × H
  const versDebout = (q, envers, W, H) => { const s = envers ? -1 : 1, a = Math.atan2(s * (q[1][1] - q[0][1]) * H, s * (q[1][0] - q[0][0]) * W); return ((4 - Math.round(a / (Math.PI / 2))) % 4 + 4) % 4; };
  /* La photo remise droite quand la carte y est couchée ou à l'envers : { file, q } (q : son contour dans la nouvelle photo, ou
     null si les bords suffisent), false si la carte est reconnue et déjà debout, null si elle n'est pas reconnue. q : le contour trouvé. */
  async function redresser(file, q) {
    if (jeu() === 'sport' || !(file instanceof Blob)) return null;
    const u = URL.createObjectURL(file);
    try {
      const im = await ld(u), ix = await load(jeu()), W = im.naturalWidth, H = im.naturalHeight; let p = null;
      if (q) {
        const [d0, d1] = distQuad(im, q, ix);
        if (Math.min(d0, d1) <= POSE_MAX) p = { q, quart: 0, envers: d1 < d0, bords: true };
      }
      if (!p) p = await pose(im, { quarts: [0, 1], pousse: W > H });
      if (!p) return null;
      const t = versDebout(p.q, p.envers, p.quart % 2 ? H : W, p.quart % 2 ? W : H), n = (p.quart + t) % 4;
      if (!n) return false;
      let Q = p.q.map(z => z.slice()); for (let k = 0; k < t; k++) Q = Q.map(([x, y]) => [1 - y, x]);
      if (p.envers) Q = [2, 3, 0, 1].map(k => Q[k]);
      const f = await tourner(im, file, n); return f ? { file: f, q: Q, bords: p.bords } : null;
    } catch (e) { return null; } finally { URL.revokeObjectURL(u); }
  }
  // La photo tournée de n quarts de tour (tous les jeux). L'Analyse retrouve celle d'avant, en pleine taille (redresse.js finesse)
  async function quart(file, n) { return tourner(await aImg(file), file, n == null ? 1 : n); }
  async function tourner(im, file, n) {
    const c = toile(im, n, 4000), b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95)); if (!b) return null;
    const f = new File([b], file.name || 'photo.jpg', { type: 'image/jpeg', lastModified: file.lastModified || Date.now() }), R = window.CallItRedresse;
    if (R && R.vientDe) R.vientDe(f, file, n); return f;
  }
  /* Le sens de la carte sur l'image im : { q, approx }, coins remis dans l'ordre de la carte (haut gauche de la carte d'abord) ; null si
     aucune carte connue n'est vue. q : le contour déjà trouvé. o.cherche : pas reconnu, on cherche la carte (pose), 'debout' seulement ou
     dans 'tout' sens ; le contour rendu est approché (approx), sauf s'il a été trouvé sur les bords. Pour redresse.js carteDe. */
  async function sens(im, q, o = {}) {
    if (jeu() === 'sport') return undefined;
    const ix = await load(jeu()), tour = (z, e) => e ? [2, 3, 0, 1].map(k => z[k]) : z;
    if (q) {
      const [d0, d1] = distQuad(im, q, ix);
      // Un peu au-dessus du seuil mais un sens bien plus proche que l'autre : même contour, sens connu (autres cartes : 46 au moins)
      if (Math.min(d0, d1) <= (Math.abs(d0 - d1) >= 14 ? 44 : POSE_MAX)) return { q: tour(q, d1 < d0), approx: false };
    }
    if (!o.cherche) return null;
    const p = await pose(im, o.cherche === 'tout' ? { quarts: [0, 1], pousse: true, bords: true } : { pousse: true, bords: true }); if (!p) return null;
    // contour lu dans la photo tournée d'un quart de tour : ramené dans la photo d'origine
    return { q: tour(p.quart % 2 ? p.q.map(([x, y]) => [y, 1 - x]) : p.q, p.envers), approx: !p.bords };
  }
  // Le contour q de cette photo montre-t-il, debout, une carte connue ?
  async function montre(file, q) {
    return distQuad(await aImg(file), q, await load(jeu()))[0] <= POSE_MAX;
  }
  /* La signature de l'image d'abord (signature.js, 01/01/2027) : elle trouve la carte sous un reflet, dorée ou penchée, là où l'empreinte
     et les bords échouent, et bien plus vite. Même réponse que match() : la ressemblance (1 : identique) devient une distance, et les
     éditions au même dessin restent groupées ; c'est toujours le texte (langue, numéro) qui choisit entre elles.
     null : pas prête, ou rien d'assez ressemblant. Seuils choisis sur 208 photos connues (01/01/2027). */
  const SIG_MIN = 0.6, SIG_SURE = 0.8, SIG_NET = 0.86, SIG_ECART = 0.05, SIG_PAREIL = 0.9, versD = s => Math.round((1 - s) * 130);
  async function parSignature(src) {
    const S = window.CallItSignature; if (!S || !S.on()) return null;
    const [ix, r] = await Promise.all([load('pkm'), S.lire(src)]); if (!r || jeu() !== 'pkm' || r.top[0][1] < SIG_MIN) return null;
    const list = [], vues = new Set(), r0 = r.top[0][0].slice(0, 2);
    /* Une carte d'Occident au même dessin et presque aussi ressemblante passe devant l'asiatique : l'image seule ne les distingue pas,
       et c'est la version que la personne a le plus souvent. Un texte asiatique lu ensuite remet l'asiatique devant. */
    for (const [k, s, p] of r.top) { const c = BYKEY.get(k); if (!c || vues.has(c)) continue; vues.add(c); list.push({ c, i: rangDe(ix, k), s: r0 === 'ja' && reg(c) === 'en' && p >= SIG_PAREIL - 0.05 ? s + 0.03 : s, p }); }
    if (!list.length) return null;
    list.sort((a, b) => b.s - a.s); list.forEach(x => { x.d = versD(Math.min(1, x.s)); });
    const a = list[0], ref = a.i == null ? null : Uint32Array.from(ix.H.subarray(a.i * 6, a.i * 6 + 6)), ra = reg(a.c);
    /* Deux versions du même dessin dans un même set (reflets étoilés, Poké Ball en fond…) que l'empreinte confond : très ressemblante à l'une et loin de
       l'autre, la photo n'est pas l'autre. Entre deux sets ou deux langues, seuls le numéro et le texte décident. */
    const loin = x => a.s >= 0.9 && a.s - x.s >= 0.1 && x.c.set === a.c.set;
    const same = x => x === a || !loin(x) && ((x.p >= SIG_PAREIL && a.p >= SIG_PAREIL - 0.05 && reg(x.c) !== ra) || (ref && x.i != null && (memeImage(ref, ix.H, x.i, reg(x.c) !== ra) || memeCarte(ref, ix.H, x, a.c))));
    const group = list.filter(same), other = list.find(x => !same(x)), ecart = other ? a.s - other.s : 1, sure = a.s >= SIG_SURE && ecart >= SIG_ECART;
    // best au-dessus de DESSIN_NET (scan-photo.js) : ressemblance moyenne, le numéro ou le nom doit confirmer
    const res = { list, group: group.map(x => x.c), sure, weak: false, best: a.s < SIG_NET ? Math.max(a.d, 41) : a.d, gap: sure ? Math.max(16, versD(1 - ecart)) : Math.min(SURE_GAP - 1, versD(1 - ecart)), how: 'carte', q: r.q };
    Object.defineProperty(res, '_sig', { value: true }); return res;
  }
  /* La signature d'abord ; si elle hésite, l'empreinte donne aussi son avis : sûre, c'est elle ; sinon les deux listes sont réunies, et
     une carte trouvée par les deux passe devant. */
  async function match(src, opts = {}) {
    if (typeof CARDS === 'undefined' || typeof BYKEY === 'undefined' || jeu() === 'sport') return null;
    const a = jeu() === 'pkm' ? await parSignature(src) : null; if (a && a.sure) return a;
    // Elle hésite : le numéro, lu d'abord dans ses propositions (opts.avant, scan-photo.js), évite la longue recherche des bords
    if (a && opts.avant) { const c = await opts.avant(a).catch(() => null); if (c) { a.list = [a.list.find(x => x.c === c), ...a.list.filter(x => x.c !== c)]; a.group = [c]; a.parNum = true; return a; } }
    // Les coins de la signature, posés sur les vrais bords, servent aussi à l'empreinte : la carte n'est pas cherchée une deuxième fois
    if (a) opts = { ...opts, coins: await CallItSignature.coins(src) };
    const b = await parEmpreinte(src, opts); if (!a || (b && b.sure)) return b; if (!b) return a;
    const A = new Map(a.list.map(x => [x.c, x])), B = new Map(b.list.map(x => [x.c, x])), bas = a.list[a.list.length - 1].s - 0.02;
    const note = c => (A.has(c) ? A.get(c).s : bas) + 0.004 * (70 - Math.min(70, B.has(c) ? B.get(c).d : 70));
    const list = [...new Set([...A.keys(), ...B.keys()])].map(c => ({ ...(A.get(c) || B.get(c)), n: note(c) })).sort((x, y) => y.n - x.n); let d = 0;
    for (const x of list) { d = x.d = Math.max(d, A.has(x.c) ? A.get(x.c).d : versD(bas)); delete x.n; }
    const devant = list[0].c, res = { ...a, list, group: a.group.includes(devant) ? a.group : b.group.includes(devant) ? b.group : [devant] };
    if (b._q) Object.defineProperty(res, '_q', { value: b._q }); return res;
  }
  const GRID_MAX = 40, GRID_GAP = 16; // carte trouvée par les cadres essayés (pas par le repérage) : plus strict
  async function parEmpreinte(src, opts) {
    const g = jeu(), [ix, cp0] = await Promise.all([load(g), cardPixels(src, false, opts.dur, opts.coins)]);
    let cp = cp0;
    if (!cp) return null;
    /* Cadre prolongé (allonge) mais dessin loin de tout : ce n'était pas une carte coupée, on reprend sans prolonger
       (banc du 15/12/2026 : un dresseur posé à plat, cadre carré pris ailleurs, se lisait par les cadres essayés) */
    if (cp.long) {
      const qs0 = describeAll(cp.px, cp.W, cp.H, 4, cp.box, BANDES[g] || null), n0 = nearest(qs0, ix.H, ix.n, 1)[0];
      if (!n0 || n0[1] > 44) { const cp2 = await cardPixels(src, true); if (cp2) cp = cp2; }
    }
    let box = cp.box; const bande = BANDES[g] || null;
    if (cp.how === 'grille') {
      // Le cadre dont le dessin est le plus proche d'une carte de l'index
      let bd = Infinity;
      for (const b of cp.boxes) {
        const r = nearest([describe(cp.px, cp.W, cp.H, 4, false, b, bande), describe(cp.px, cp.W, cp.H, 4, true, b, bande)], ix.H, ix.n, 1)[0];
        if (r && r[1] < bd) { bd = r[1]; box = b; }
      }
      if (!box) return null;
    }
    let qs = describeAll(cp.px, cp.W, cp.H, 4, box, bande);
    let near = nearest(qs, ix.H, ix.n, opts.top || 40);
    /* Carte repérée mais dessin loin de tout : souvent le repérage a pris le plastique d'une toploader ou un fond aux coins
       carrés (Lugia 30 ans en toploader, 4/12/2026 : distance 54, Flygon proposé). On essaie des cadres un peu plus petits dans
       ce cadre-là, et on garde le plus proche s'il l'est nettement. */
    if (cp.how === 'carte' && near.length && near[0][1] > 44) {
      const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0; let mieux = null;
      for (const k of [0.94, 0.9, 0.86, 0.82]) for (const dy of [-0.04, -0.02, 0, 0.02, 0.04]) for (const dx of [-0.02, 0, 0.02]) {
        const bw = w * k, bh = h * k, cx = x0 + w / 2 + dx * w, cy = y0 + h / 2 + dy * h, b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
        if (b[0] < 0 || b[1] < 0 || b[2] > 1 || b[3] > 1) continue;
        const r = nearest([describe(cp.px, cp.W, cp.H, 4, false, b, bande), describe(cp.px, cp.W, cp.H, 4, true, b, bande)], ix.H, ix.n, 1)[0];
        if (r && (!mieux || r[1] < mieux[0])) mieux = [r[1], b];
      }
      if (mieux && mieux[0] <= near[0][1] - 8) { box = mieux[1]; qs = describeAll(cp.px, cp.W, cp.H, 4, box, bande); near = nearest(qs, ix.H, ix.n, opts.top || 40); }
    }
    if (jeu() !== g) return null; // le jeu a changé pendant la lecture
    const list = []; for (const [i, d] of near) for (const k of ix.keysOf ? ix.keysOf[i] : [ix.keys[i]]) { const c = BYKEY.get(k); if (c) list.push({ c, d, i }); }
    if (!list.length) return null;
    // Même dessin que la 1re (réimpression, autre langue) : distance entre leurs empreintes officielles
    const ref = Uint32Array.from(ix.H.subarray(list[0].i * 6, list[0].i * 6 + 6));
    const r0 = reg(list[0].c), same = x => memeImage(ref, ix.H, x.i, reg(x.c) !== r0) || memeCarte(ref, ix.H, x, list[0].c);
    const group = list.filter(same);
    const other = list.find(x => !same(x));
    const gap = other ? other.d - list[0].d : 99, grid = cp.how === 'grille';
    const sure = list[0].d <= (grid ? GRID_MAX : SURE_MAX) && gap >= (grid ? GRID_GAP : SURE_GAP);
    // Dessin vraiment loin de tout (rien de net, pas une carte) : il ne sert qu'à départager ce que le texte a trouvé
    const weak = !sure && list[0].d > (grid ? GRID_MAX : SURE_MAX);
    const res = { list, group: group.map(x => x.c), sure, weak, best: list[0].d, gap, how: cp.how };
    // Gardé (non énumérable) pour proche() : l'empreinte de la carte repérée
    if (cp.how === 'carte') Object.defineProperty(res, '_q', { value: { qs, g }, enumerable: false });
    return res;
  }
  /* Distance du dessin de la carte repérée à quelques cartes précises (celles que le texte lu désigne). Sert quand le dessin
     seul hésite entre des cartes au hasard mais que le texte ne laisse que quelques cartes : le dessin les départage.
     Seulement quand la carte a été repérée sur la photo (sans repérage, chercher un cadre pour chaque carte trouve toujours
     un cadre qui lui ressemble un peu : essayé le 13/12/2026, la Metagross italienne n'en sortait pas). Map(carte → distance) ou null. */
  function proche(im, cards) {
    const o = im && im._q; if (!o || !cards || !cards.length) return null;
    const ix = IDXS.get(o.g); if (!ix || jeu() !== o.g) return null;
    const out = new Map();
    for (const c of cards) { const i = rangDe(ix, c.key); if (i == null) continue; let d = Infinity; for (const q of o.qs) d = Math.min(d, dist(q, ix.H, i)); out.set(c, d); }
    return out.size ? out : null;
  }
  /* Quelle carte, parmi quelques-unes seulement (les réimpressions à tampon, 29/12/2026) ? img : la carte remise droite, parfois
     avec le bord de la toploader autour : on essaie des cadres un peu plus petits. Peu de cartes comparées, donc peu de risque
     de ressemblance par hasard. Renvoie [[carte, distance]], la plus proche d'abord ; [] si l'index n'est pas chargé. */
  function parmi(img, cards) {
    const ix = IDXS.get(jeu()), W0 = img && (img.naturalWidth || img.width); if (!ix || !W0) return [];
    const W = 264, H = Math.round(W * (img.naturalHeight || img.height) / W0), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const I = integrale(g.getImageData(0, 0, W, H).data, W, H, 4), out = cards.map(x => [x, rangDe(ix, x.key), Infinity]).filter(x => x[1] != null);
    for (const k of [1, 0.96, 0.92, 0.88, 0.84, 0.8]) { const r = (1 - k) / 2, pas = r ? [-r, -r / 2, 0, r / 2, r] : [0];
      for (const dy of pas) for (const dx of pas) { const q = describeI(I, [r + dx, r + dy, 1 - r + dx, 1 - r + dy]); for (const o of out) o[2] = Math.min(o[2], dist(q, ix.H, o[1])); } }
    return out.map(o => [o[0], o[2]]).sort((x, y) => x[1] - y[1]);
  }
  /* Chercher la carte dans une image où le repérage a échoué ou s'est trompé (« Lire le live », 10/12/2026 : la main du
     vendeur, une toploader ou un boîtier cassent les bords). Banc d'essai : avec les vrais coins, le dessin reconnaît la carte
     même à moitié cachée (100 % sur 354 images) ; c'est le repérage qui rate. On essaie donc des cadres de la forme d'une
     carte, penchés de −10° à +10°, de plusieurs tailles et à plusieurs places : un tri rapide par le dessin seul garde les
     meilleurs, puis l'empreinte complète décide. Renvoie la même chose que match(), avec des seuils plus stricts (beaucoup
     de cadres essayés = plus de risque de ressemblance par hasard). */
  const CH_MAX = 36, CH_GAP = 14;
  async function chercher(src, opts = {}) {
    if (typeof CARDS === 'undefined' || typeof BYKEY === 'undefined' || jeu() === 'sport') return null;
    const g = jeu(), ix = await load(g);
    const W0 = src.naturalWidth || src.width, H0 = src.naturalHeight || src.height; if (!W0 || !H0) return null;
    const k = Math.min(1, 440 / Math.max(W0, H0)), W = Math.round(W0 * k), H = Math.round(H0 * k);
    const cands = [];
    for (const ang of opts.angles || [-10, 0, 10]) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true });
      c.fillStyle = '#808080'; c.fillRect(0, 0, W, H);
      c.translate(W / 2, H / 2); c.rotate(-ang * Math.PI / 180); c.translate(-W / 2, -H / 2); c.drawImage(src, 0, 0, W, H);
      let px = c.getImageData(0, 0, W, H).data;
      const I = integrale(px, W, H, 4), a = 63 / 88;
      for (const hf of opts.tailles || [0.28, 0.36, 0.45, 0.56, 0.7, 0.86]) {
        let ch = hf * Math.min(H, W / a), cw = ch * a; if (cw > W * 0.98 || ch < 70) continue;
        const sx = cw * 0.2, sy = ch * 0.2;
        for (let y = 0; y + ch <= H + 0.5; y += sy) for (let x = 0; x + cw <= W + 0.5; x += sx) {
          const box = [x / W, y / H, (x + cw) / W, (y + ch) / H], q = describeI(I, box), [, d] = plusProcheDessin(q, ix.H, ix.n);
          cands.push({ d, ang, box, I });
        }
      }
    }
    if (!cands.length) return null;
    cands.sort((p, q) => p.d - q.d);
    // Les 12 meilleurs cadres : empreinte complète, et un cran plus fin autour (taille ±5 %, place ±4 %)
    let best = null;
    for (const c of cands.slice(0, 12)) {
      const [x0, y0, x1, y1] = c.box, w = x1 - x0, h = y1 - y0;
      for (const s of [1, 0.95, 1.05]) for (const dy of [0, -0.04, 0.04]) for (const dx of [0, -0.04, 0.04]) {
        const bw = w * s, bh = h * s, cx = x0 + w / 2 + dx * w, cy = y0 + h / 2 + dy * h, b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
        if (b[0] < -0.01 || b[1] < -0.01 || b[2] > 1.01 || b[3] > 1.01) continue;
        const q = describeI(c.I, b), r = nearest([q], ix.H, ix.n, 1)[0];
        if (r && (!best || r[1] < best.d)) best = { d: r[1], box: b, I: c.I, ang: c.ang };
      }
    }
    if (!best) return null;
    const near = nearest([describeI(best.I, best.box)], ix.H, ix.n, 40);
    if (jeu() !== g) return null;
    const list = []; for (const [i, d] of near) for (const kk of ix.keysOf ? ix.keysOf[i] : [ix.keys[i]]) { const c = BYKEY.get(kk); if (c) list.push({ c, d, i }); }
    if (!list.length) return null;
    const ref = Uint32Array.from(ix.H.subarray(list[0].i * 6, list[0].i * 6 + 6));
    const r0 = reg(list[0].c), same = x => memeImage(ref, ix.H, x.i, reg(x.c) !== r0) || memeCarte(ref, ix.H, x, list[0].c);
    const group = list.filter(same), other = list.find(x => !same(x));
    const gap = other ? other.d - list[0].d : 99, sure = list[0].d <= CH_MAX && gap >= CH_GAP;
    return { list, group: group.map(x => x.c), sure, weak: !sure, best: list[0].d, gap, how: 'cherche', essais: cands.length, ang: best.ang };
  }
  /* Deux cartes au même dessin (réimpression, autre langue) ? Index du jeu déjà chargé ; null si on ne sait pas.
     Sert au vote de « Lire le live » (bulle.js) : les lectures d'une même carte sous deux éditions comptent ensemble. */
  const rangs = new Map();
  function rangDe(ix, key) {
    let r = rangs.get(ix); if (!r) { r = new Map(); ix.keys.forEach((k, i) => r.set(k, ix.m ? null : i)); if (ix.keysOf) ix.keysOf.forEach((ks, i) => ks.forEach(k => r.set(k, i))); rangs.set(ix, r); }
    return r.get(key);
  }
  function memeDessin(a, b) {
    if (a === b) return true;
    const ix = IDXS.get(jeu()); if (!ix) return null;
    const i = rangDe(ix, a), j = rangDe(ix, b); if (i == null || j == null) return null;
    return memeImage(Uint32Array.from(ix.H.subarray(i * 6, i * 6 + 6)), ix.H, j, reg(a) !== reg(b));
  }
  // La carte a-t-elle sa propre image dans un index chargé ?
  const aImage = k => { for (const ix of IDXS.values()) if (ix && ix.has && ix.has.has(k)) return true; return false; };
  window.CallItEmpreinte = Object.assign({}, CORE, { aImage, allonge, load, match, chercher, pose, redresser, quart, montre, sens, memeDessin, proche, parmi, SURE_MAX, on: () => { try { return localStorage.getItem('scanEmpreinte') !== 'non'; } catch (e) { return true; } } });
})(typeof self !== 'undefined' ? self : this);
