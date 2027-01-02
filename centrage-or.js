/* CallIt! · Centrage des cartes dorées et de celles dont la bordure est en partie cachée (voir famille plus bas) (30/12/2026, Méga-Dracaufeu X-ex 130/094 vu dans un groupe : l'appli lisait 30/70 et 71/29).
   Leur bordure est de l'or sur de l'or : elle se voit (les paillettes changent), mais il n'y a pas de saut de couleur franc, et les
   lectures de ctrDetect s'arrêtaient dans la texture ou sur la barre du nom. TAG mesure pourtant cette bordure comme une autre
   (contrôlé sur 7 rapports publics de ce Méga-Dracaufeu). Ici on ne cherche plus la bordure : l'image officielle est calée sur la
   photo, petit carré par petit carré, ce qui dit où est imprimé tout le dessin, donc le cadre. Sur l'image officielle des cartes
   dorées Écarlate et Violet et Méga-Évolution (Pokémon, Dresseurs, Énergies, versions japonaises), la bordure fait 2,5 mm des
   quatre côtés : c'est la seule valeur écrite ici.
   Contrôle : les deux bordures d'en face font ensemble 5 mm. Si ce n'est pas le cas, le contour de la carte est faux (toploader,
   pochette) : on cherche le vrai bord autour, et la personne est priée de vérifier ses traits au lieu de recevoir un chiffre sûr.
   Banc : /mnt/project-files/outils-banc/cartes-dorees-30-12/. Tout se fait sur l'appareil. */
(function () {
  'use strict';
  const F = 2.5, LM = 63, HM = 88, m = 3; // bordure, carte, et marge regardée autour d'elle (mm)
  const pause = () => new Promise(r => setTimeout(r, 0));
  // Gris d'une zone de l'image ramenée à W × H
  const lit = (img, W, H, zone) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#c9a227'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(img, ...zone, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (let i = 0; i < W * H; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; return L; };
  const flou = (L, w, h) => { const A = new Float32Array(w * h), B = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; A[i] = (L[i - (x > 0 ? 1 : 0)] + 2 * L[i] + L[i + (x < w - 1 ? 1 : 0)]) / 4; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; B[i] = (A[i - (y > 0 ? w : 0)] + 2 * A[i] + A[i + (y < h - 1 ? w : 0)]) / 4; } return B; };
  // Meilleur décalage d'un carré (n × n) de l'image officielle dans la photo, autour de (bx, by), à ± R ; un point sur deux suffit
  function cherche(A, wa, B, wb, hb, x, y, n, bx, by, R) {
    const q = n >> 1, N = q * q, a = new Float32Array(N); let sa = 0, aa = 0, k = 0;
    for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const v = A[(y + j) * wa + x + i]; a[k++] = v; sa += v; aa += v * v; }
    const va = aa - sa * sa / N; if (va < N * 60) return null; // carré uni : rien à suivre
    const w = 2 * R + 1, S = new Float32Array(w * w).fill(-1); let best = -2, bi = -1;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X + n > wb || Y + n > hb) continue;
      let s = 0, ss = 0, ab = 0; k = 0; for (let j = 0; j < n; j += 2) { const o = (Y + j) * wb + X; for (let i = 0; i < n; i += 2) { const v = B[o + i]; s += v; ss += v * v; ab += v * a[k++]; } }
      const vb = ss - s * s / N; if (vb < N * 4) continue; const c = (ab - sa * s / N) / Math.sqrt(va * vb), z = (dy + R) * w + dx + R; S[z] = c; if (c > best) { best = c; bi = z; } }
    if (bi < 0) return null; const ix = bi % w, iy = (bi / w) | 0; if (ix < 1 || iy < 1 || ix >= w - 1 || iy >= w - 1) return null;
    const sub = (l, c, r) => { const d = l - 2 * c + r; return d < 0 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0; };
    return { c: best, dx: ix - R + sub(S[bi - 1], best, S[bi + 1]), dy: iy - R + sub(S[bi - w], best, S[bi + w]) };
  }
  // déplacement de l'impression (mm) : décalage, échelle, penché et perspective, les mêmes 8 nombres pour x et y
  const U = v => { const x = (v.x - 31.5) / 31.5, y = (v.y - 44) / 44; return [x, y]; };
  const lig = (x, y) => [[1, x, y, 0, 0, 0, x * x, x * y], [0, 0, 0, 1, x, y, x * y, y * y]];
  const mc = (V, np) => { const M = Array.from({ length: np }, () => new Float64Array(np + 1)); for (const v of V) { const [x, y] = U(v); lig(x, y).forEach((u, q) => { const t = q ? v.dy : v.dx; for (let i = 0; i < np; i++) { if (!u[i]) continue; for (let j = 0; j < np; j++) M[i][j] += u[i] * u[j]; M[i][np] += u[i] * t; } }); }
    for (let i = 0; i < np; i++) { let p = i; for (let r = i + 1; r < np; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; if (Math.abs(M[p][i]) < 1e-7) return null;[M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < np; r++) if (r !== i) { const f = M[r][i] / M[i][i]; if (f) for (let j = i; j <= np; j++) M[r][j] -= f * M[i][j]; } } const s = new Float64Array(8); for (let i = 0; i < np; i++) s[i] = M[i][np] / M[i][i]; return s; };
  const ev = (s, x, y) => { const [u, v] = U({ x, y }), l = lig(u, v); return l.map(r => r.reduce((t, c, i) => t + c * s[i], 0)); };
  const ec = (s, v) => { const [a, b] = ev(s, v.x, v.y); return Math.hypot(v.dx - a, v.dy - b); };
  const ajuste = (V, tol) => { if (V.length < 12) return null; let s = 7, best = []; const rnd = n => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; };
    for (let t = 0; t < 500; t++) { const f = mc([V[rnd(V.length)], V[rnd(V.length)], V[rnd(V.length)]], 6); if (!f || Math.max(Math.abs(f[1]), Math.abs(f[2]), Math.abs(f[4]), Math.abs(f[5])) > 3) continue; const I = V.filter(v => ec(f, v) < tol * 1.6); if (I.length > best.length) best = I; }
    if (best.length < 12) return null; let I = best, f; for (let t = 0; t < 4; t++) { f = mc(I, 8); if (!f || Math.abs(f[6]) > 1.5 || Math.abs(f[7]) > 1.5) f = mc(I, 6); if (!f) return null; I = V.filter(v => ec(f, v) < tol); if (I.length < 12) return null; } return { f, I, n: V.length }; };
  /* Le dessin de l'image officielle retrouvé sur la photo à plat, petit carré par petit carré : { at, n, zone } ou null. at(x, y) : de combien
     (mm) le point (x, y) de la carte officielle tombe à côté de sa place, à 0,2 mm près. Sert aux traits (mesurer) et au contour
     d'une carte sous plastique (redresse.js, bordsDessin). img : photo à plat (image ou canvas) ; b : bords de la carte en %. */
  async function retrouve(img, b, ref) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, X0 = b[0] / 100 * iw, X1 = b[1] / 100 * iw, Y0 = b[2] / 100 * ih, Y1 = b[3] / 100 * ih, rw = ref.naturalWidth, rh = ref.naturalHeight;
    if (!(X1 > X0 && Y1 > Y0) || rh / rw < 1.35 || rh / rw > 1.43) return null; // image officielle qui n'est pas une carte entière
    const zone = [X0 - m / LM * (X1 - X0), Y0 - m / HM * (Y1 - Y0), (1 + 2 * m / LM) * (X1 - X0), (1 + 2 * m / HM) * (Y1 - Y0)];
    let g = null;
    const passe = async (k, n, R, pas) => {
      const wr = LM * k, hr = HM * k, wp = (LM + 2 * m) * k, hp = (HM + 2 * m) * k, A = flou(lit(ref, wr, hr, [0, 0, rw, rh]), wr, hr), B = flou(lit(img, wp, hp, zone), wp, hp), V = []; let t = performance.now();
      for (let y = Math.round(2.6 * k); y + n < hr - k; y += pas) {
        for (let x = Math.round(2.6 * k); x + n < wr - 2.6 * k; x += pas) {
          const cx = (x + n / 2) / k, cy = (y + n / 2) / k, d = g ? ev(g.f, cx, cy) : [0, 0], ex = Math.round((m + d[0]) * k), ey = Math.round((m + d[1]) * k);
          const r = cherche(A, wr, B, wp, hp, x, y, n, x + ex, y + ey, R); if (r && r.c >= 0.5) V.push({ x: cx, y: cy, dx: (ex + r.dx) / k - m, dy: (ey + r.dy) / k - m }); }
        if (performance.now() - t > 40) { await pause(); t = performance.now(); } // l'écran reste fluide
      }
      return V; };
    g = ajuste(await passe(4, 24, 13, 14), 0.5); if (!g) return null;
    const h = ajuste(await passe(8, 40, 6, 28), 0.2); if (!h) return null;
    const quarts = new Set(h.I.map(v => (v.x > LM / 2 ? 1 : 0) + (v.y > 58 ? 4 : v.y > 29 ? 2 : 0))).size;
    if (h.I.length < 40 || quarts < 5) return null;
    return { at: (x, y) => ev(h.f, x, y), n: h.I.length, zone, X0, X1, Y0, Y1, iw, ih };
  }
  /* img : photo à plat ; b : bords actuels de la carte en % [gauche, droite, haut, bas] ; ref : image officielle entière.
     Renvoie { L (les 8 traits), sur } ou null si le dessin n'est pas retrouvé pour de bon. */
  async function mesurer(img, b, ref, tol = 0.6) { // tol : écart permis entre les deux bordures d'en face et 5 mm (0,4 pour les VMAX, V, VSTAR, EX et ex, dont la bordure se perd vite dans un fond sombre)
    const D0 = await retrouve(img, b, ref); if (!D0) return null; const { at, zone, X0, X1, Y0, Y1, iw, ih } = D0;
    const cad = [F + at(F, HM / 2)[0], LM - F + at(LM - F, HM / 2)[0], F + at(LM / 2, F)[1], HM - F + at(LM / 2, HM - F)[1]];
    const ech = [(cad[1] - cad[0]) / (LM - 2 * F), (cad[3] - cad[2]) / (HM - 2 * F)], act = [cad[0], LM - cad[1], cad[2], HM - cad[3]]; // vraie échelle du dessin, bordures avec le contour actuel
    await pause();
    // Bords possibles : sauts de couleur entre 0,5 et 4,6 mm au-delà du cadre, sur 14 tranches de chaque côté
    const k = 10, wp = (LM + 2 * m) * k, hp = (HM + 2 * m) * k, c = document.createElement('canvas'); c.width = wp; c.height = hp; const G = c.getContext('2d', { willReadFrequently: true }); G.drawImage(img, ...zone, 0, 0, wp, hp); const d = G.getImageData(0, 0, wp, hp).data;
    const N = 14, K0 = 5, K1 = 46, e = 4;
    const pics = [0, 1, 2, 3].map(ci => { const vert = ci < 2, dir = ci % 2 ? 1 : -1, lg = vert ? HM : LM, lim = vert ? wp : hp, larg = vert ? LM : HM, f0 = dir < 0 ? F : larg - F, S = [];
      for (let j = 0; j < N; j++) { const p0 = lg * (0.1 + 0.8 * j / N), p1 = lg * (0.1 + 0.8 * (j + 1) / N), pm = (p0 + p1) / 2, base = Math.floor((f0 + (vert ? at(f0, pm)[0] : at(pm, f0)[1]) + m) * k), P = [];
        for (let q = K0 - e; q <= K1 + e; q++) { const o = base + dir * q; if (o < 0 || o >= lim) { P.push(null); continue; } let r = 0, v = 0, bl = 0, n = 0; for (let u = Math.round((p0 + m) * k); u < (p1 + m) * k; u += 2) { const i = (vert ? u * wp + o : o * wp + u) * 4; if (d[i + 3] < 200) continue; r += d[i]; v += d[i + 1]; bl += d[i + 2]; n++; } P.push(n ? [r / n, v / n, bl / n] : null); }
        const s = new Float32Array(K1 - K0 + 1); for (let q = K0; q <= K1; q++) { const i = q - (K0 - e), a = [0, 0, 0], z = [0, 0, 0]; let ok = true; for (let t = 1; t <= e && ok; t++) { if (!P[i - t] || !P[i + t]) { ok = false; break; } for (let y = 0; y < 3; y++) { a[y] += P[i - t][y] / e; z[y] += P[i + t][y] / e; } } s[q - K0] = ok ? Math.hypot(a[0] - z[0], a[1] - z[1], a[2] - z[2]) : 0; }
        S.push(s); }
      // il faut que 65 % des tranches voient le saut, à 0,1 mm près : un doigt ou un reflet n'y suffit pas
      const M = new Float32Array(K1 - K0 + 1); for (let q = 0; q < M.length; q++) M[q] = S.map(s => Math.max(s[q], q ? s[q - 1] : 0, q < s.length - 1 ? s[q + 1] : 0)).sort((a, z) => a - z)[Math.floor(N * 0.35)];
      const l = []; for (let q = 1; q < M.length - 1; q++) if (M[q] >= M[q - 1] && M[q] > M[q + 1] && M[q] > 9) { let i = q, j = q; while (i > 0 && M[i - 1] >= M[q] * 0.85) i--; while (j < M.length - 1 && M[j + 1] >= M[q] * 0.85) j++; l.push([((i + j) / 2 + K0) / k, M[q]]); }
      return l; });
    let sur = true; const bords = act.slice();
    [0, 1].forEach(ax => { const i = ax * 2, u = ech[ax], net = ci => pics[ci].some(p => Math.abs(p[0] - act[ci]) <= 0.35 && p[1] >= 12);
      if (act[i] / u > 0.6 && act[i + 1] / u > 0.6 && Math.abs((act[i] + act[i + 1]) / u - 2 * F) <= tol && net(i) && net(i + 1)) return; // contour juste : les traits blancs ne bougent pas
      sur = false; let best = null; // sinon la paire de bords la plus nette qui fait 5 mm, les bordures très inégales étant rares
      for (const p of pics[i]) for (const q of pics[i + 1]) { const x = p[0] / u, y = q[0] / u, ec2 = Math.abs(x + y - 2 * F); if (ec2 > 0.6 || Math.min(x, y) < 0.9) continue; const s = Math.sqrt(p[1] * q[1]) * (1 - ec2 * 0.4) * (1 - Math.abs(x - y) / 6); if (!best || s > best.s) best = { s, p, q }; }
      if (best) { bords[i] = best.p[0]; bords[i + 1] = best.q[0]; } });
    const px = (v, ax) => ax ? (Y0 + v / HM * (Y1 - Y0)) / ih * 100 : (X0 + v / LM * (X1 - X0)) / iw * 100;
    if (Math.min(...bords) <= 0.3) return null;
    const R = [px(cad[0] - bords[0], 0), px(cad[0], 0), px(cad[1], 0), px(cad[1] + bords[1], 0), px(cad[2] - bords[2], 1), px(cad[2], 1), px(cad[3], 1), px(cad[3] + bords[3], 1)];
    // place : où tombe un point de la carte officielle (mm) sur la photo à plat (%), pour l'explication du « i »
    const place = (x, y) => { const d = at(x, y); return [px(x + d[0], 0), px(y + d[1], 1)]; };
    return { L: R, sur, n: D0.n, place, ref: ref.src };
  }

  /* ---------- Dans l'appli ---------- */
  const estOr = c => { if (!c || !PKM || !c.set) return false; const s = c.set.serie, r = rar(c) || ''; return (c.set.reg === 'ja' ? /^(SV|M)$/ : /^(sv|me)$/).test(s || '') && /^(mega )?hyper rare$/i.test(r); };
  /* VMAX d'Épée et Bouclier (30/12/2026, Ectoplasma VMAX 157/264) : le cadre n'est imprimé que sur la moitié basse, il s'efface
     vers le haut. TAG compte pourtant un haut / bas, comme si le cadre de 2,5 mm faisait tout le tour (déduit de ses rapports
     publics sur 4 VMAX : Ectoplasma, Dracaufeu, Noctali, Rayquaza ; ce n'est pas une règle qu'il publie). Même lecture que les
     cartes dorées, donc, et le haut est dit « deviné ». Seulement les cartes normales des sets occidentaux : ni Rainbow et autres
     numéros au-delà du set, ni galeries (TG, GG, SV), ni promos, ni Célébrations, ni japonaises (pas contrôlées). */
  /* V, VSTAR, EX (Noir et Blanc, XY) et ex « Double rare » (Écarlate et Violet, Méga-Évolution), le même jour : même cadre de 2,5 mm,
     en partie sous le logo ou les effets (contrôlé sur 1 055 images officielles). Contre 8 rapports TAG : 0 à 3 points d'écart, un VSTAR à 5.
     Pas prises : Méga-EX (jusqu'à 6 points d'écart), GX et Tag Team (autre cadre), 30th et Double Danger (cadre différent), V-UNION, BREAK. */
  const famille = c => {
    if (!c || !PKM || !c.set) return ''; if (estOr(c)) return 'or';
    if (c.set.reg === 'ja' || !/^\d+$/.test(c.num) || +c.num > c.set.count || /^(cel25|30th|dc1)$/.test(c.set.id)) return '';
    const s = c.set.serie, n = cardName(c, 'en');
    if (s === 'swsh') return /(tg|gg|sv)$/.test(c.set.id) ? '' : (/ (VMAX|VSTAR|V)$/.exec(n) || [])[1] || '';
    if (s === 'bw' || s === 'xy') return /[ -]EX$/.test(n) && !/^(M|Mega|Primal) /.test(n) ? 'EX' : '';
    return (s === 'sv' || s === 'me') && / ex$/.test(n) && /^double rare$/i.test(rar(c) || '') ? 'ex' : '';
  };
  const est = c => !!famille(c);
  const charge = (src, cors) => new Promise((ok, ko) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  // Image officielle de la carte (jamais celle d'un autre set, ni un scan rogné), d'abord dans sa langue : plus de texte en commun
  async function pour(img, b, c) {
    if (typeof imagesPretes === 'function') await imagesPretes();
    const l = imgOrder(c, prefLang(c)).filter(x => x[0] !== '@'), L = [...new Set([...(CTR.lang && l.includes(CTR.lang) ? [CTR.lang] : []), ...l])].slice(0, 2);
    for (const x of L) { try { const u = imgUrl(c, x, 'high'), ref = await charge(u, true).catch(() => charge(u + (u.includes('?') ? '&' : '?') + 'cors=1', true)); // déjà affichée sans « crossOrigin » : le cache la refuse (accueil-top5.js)
      if (window.CallItContourRef && CallItContourRef.rognee(ref)) continue; const r = await mesurer(img, b, ref, famille(c) === 'or' ? 0.6 : 0.4); if (r) return r; } catch (e) { /* image absente : la suivante */ } }
    return null;
  }
  const FAIT = new Map(); let enCours = '';
  const doute = src => { const r = src && FAIT.get(src + '|' + CTR.key); return !!(r && r !== 'attend' && !r.sur && !(CTR.vu && CTR.vu.has(src)) && !(CTR.L && ctrTouche(src, CTR.L))); };
  // Traits du recto reposés dès que la carte est connue ; jamais ceux que la personne a réglés ou validés (ctrTouche)
  async function suite() {
    const c = CTR.key && BYKEY.get(CTR.key), src = CTR.side === 'recto' ? CTR.img : (CTR.faces.recto || {}).img; if (!est(c) || !src) return;
    const k = src + '|' + CTR.key; if (FAIT.has(k)) return; if (FAIT.size > 12) FAIT.clear();
    const lu = () => CTR.img === src ? (CTR.side === 'recto' ? CTR.L : null) : (CTR.faces.recto || {}).img === src ? CTR.faces.recto.L : null;
    FAIT.set(k, 'attend'); enCours = k;
    let r = null; try { await pause(); const L = lu(); if (L && !ctrTouche(src, L)) { const img = await charge(typeof ctrSrc === 'function' ? ctrSrc(src) : src); r = await pour(img, [L[0], L[3], L[4], L[7]], c); } } catch (e) { r = null; }
    if (enCours === k) enCours = '';
    const L = lu(); if (!L || CTR.key !== c.key || ctrTouche(src, L)) { FAIT.set(k, { sur: true }); ctrRendDoux(); return; }
    FAIT.set(k, r || { sur: false });
    if (!(r && r.sur)) CTR.okd.delete(src); // un chiffre incertain n'est jamais tenu pour validé
    if (r) { const n = r.L.map(v => Math.round(v * 1000) / 1000); if (CTR.img === src) CTR.L = n; else CTR.faces.recto.L = n; ctrAuto(src, n); }
    if (window.CallItEtape) CallItEtape((famille(c) === 'or' ? 'parcours/doree-' : 'parcours/' + (famille(c) === 'EX' ? 'ex-xy' : famille(c).toLowerCase()) + '-') + (!r ? 'pas-trouvee' : r.sur ? 'sure' : 'a-verifier'));
    ctrRendDoux();
  }
  /* Le symbole d'énergie, à côté des PV, toujours imprimé au même endroit : c'est lui qui montre au mieux d'où vient la bordure du haut
     (30/12/2026). Haut du symbole, en mm depuis le bord de la carte officielle, relevé sur 1 200 images, à 0,1 mm près. */
  const SYMB = { VMAX: 2.7, V: 2.7, VSTAR: 2.7, or: 2.6, ex: 2.95, EX: 3.2 }, SYMB_X = 57.5;
  function repere() {
    const c = CTR.key && BYKEY.get(CTR.key), f = famille(c), r = CTR.img && FAIT.get(CTR.img + '|' + CTR.key), y = SYMB[f];
    if (!y || !r || !r.place || !CTR.L || (f === 'or' && !/[ -]ex$/i.test(cardName(c, 'en')))) return null; // Dresseurs et Énergies dorés : pas de symbole en haut
    return { ref: r.ref, off: y, toi: (r.place(SYMB_X, y)[1] - CTR.L[4]) / (CTR.L[7] - CTR.L[4]) * HM };
  }
  window.CallItOr = { mesurer, retrouve, est, famille: () => famille(CTR.key && BYKEY.get(CTR.key)),
    // ce que les écrans et l'image partagée disent de la mesure ('' : rien à dire)
    deduit: () => { const f = famille(CTR.key && BYKEY.get(CTR.key)); return !f || f === 'or' ? '' : f === 'VMAX' ? 'Haut deviné grâce au dessin.' : 'Bordure devinée grâce au dessin.'; }, pour, suite, doute, repere, attend: () => !!enCours };
})();
