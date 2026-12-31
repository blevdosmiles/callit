/* CallIt! · usure possible repérée dès le centrage (31/12/2026). On ne compte que le blanc DANS la bordure de la carte, jamais ce qui
   est derrière elle : bordure bleue du dos Pokémon, bordure jaune de l'avant. Le vrai bord est retrouvé côté par côté, les coins sont
   suivis selon leur arrondi. Bordure d'une autre couleur, pas unie, ou photo mal calée : pas de mesure, donc rien n'est dit.
   Rien ne part de l'appareil. Une usure légère n'est pas vue : ne jamais écrire « pas d'usure ». */
(function () {
  'use strict';
  const W = 630, H = 880, D = 30, C = 60, SEUIL = { recto: 5, verso: 8 };
  const med = a => { const s = Float64Array.from(a).sort(), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };
  const pct = (a, p) => { const s = Float64Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i); };
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; });
  const f3 = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  // Couleurs (L, a, b) du tour de la carte seulement, après un très léger flou
  function couleurs(px) {
    const q = new Float32Array(W * H * 3), k = [.119, .762, .119];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (x >= C && x < W - C && y >= C && y < H - C) { x = W - C - 1; continue; }
      let r = 0, g = 0, b = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = (Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))) * 4, p = k[i + 1] * k[j + 1]; r += px[o] * p; g += px[o + 1] * p; b += px[o + 2] * p; }
      r = lin[Math.round(r)]; g = lin[Math.round(g)]; b = lin[Math.round(b)];
      const X = f3((.412453 * r + .35758 * g + .180423 * b) / .95047), Y = f3(.212671 * r + .71516 * g + .072169 * b), Z = f3((.019334 * r + .119193 * g + .950227 * b) / 1.08883), o = (y * W + x) * 3;
      q[o] = 116 * Y - 16; q[o + 1] = 500 * (X - Y); q[o + 2] = 200 * (Y - Z);
    }
    return q;
  }
  // px : les pixels de la carte ramenée à 630 × 880, bord à bord. Rend { note, coins: [4 % de blanc], cotes: [g, d, h, b] } ou null
  function calcule(px, face) {
    const q = couleurs(px), dos = face === 'verso';
    // Un côté vu de l'extérieur : t le long du bord, d la profondeur
    const vues = [(t, d) => t * W + d, (t, d) => t * W + W - 1 - d, (t, d) => d * W + t, (t, d) => (H - 1 - d) * W + t].map((o, s) => ({ n: s < 2 ? H : W, o: (t, d) => o(t, d) * 3 }));
    const mediane = pts => [0, 1, 2].map(c => med(pts.map(o => q[o + c])));
    const zone = (v, a, b, d0, d1) => { const r = []; for (let t = a; t < b; t++) for (let d = d0; d < d1; d++) r.push(v.o(t, d)); return r; };
    // La bordure doit avoir la bonne couleur sur presque tout le tour
    let bons = 0, vide = false; vues.forEach(v => { const av = bons; for (let k = 0; k < 8; k++) { const m = mediane(zone(v, Math.floor(v.n * k / 8), Math.floor(v.n * (k + 1) / 8), dos ? 14 : 8, dos ? 24 : 22)), t = Math.atan2(m[2], m[1]) * 180 / Math.PI, c = Math.hypot(m[1], m[2]); if (c > 18 && (dos ? m[2] < -10 && t < -30 && t > -130 : m[0] > 30 && t > 55 && t < 115)) bons++; } if (bons - av < 3) vide = true; });
    if (vide) return null; // une bordure entière hors de la photo
    if (bons < (dos ? 20 : 29)) return null; // un dos très abîmé a perdu une partie de son bleu
    const G = mediane([].concat(...vues.map(v => zone(v, 60, v.n - 60, 14, 24)))), part = dos ? .45 : .6;
    const ref = pts => { const m = mediane(pts); return (dos ? m[2] < G[2] * part : m[2] > G[2] * part) && Math.abs(m[0] - G[0]) < 18 ? m : null; }; // null : là, la bordure n'a plus sa couleur (reflet, ombre) : on ne juge pas cet endroit
    const blanc = (o, m) => (dos ? q[o] - m[0] > 12 : q[o] > m[0] - 4) && Math.hypot(q[o + 1], q[o + 2]) < Math.hypot(m[1], m[2]) * (dos ? .65 : .5);
    const lignes = [], cotes = [];
    for (const v of vues) {
      const n = v.n, K = 10, F = new Float64Array(n), refs = [];
      for (let k = 0; k < K; k++) { const a = Math.floor(n * k / K), b = Math.floor(n * (k + 1) / K), rl = refs[k] = ref(zone(v, a, b, 14, 24)), r = rl || G;
        for (let t = a; t < b; t++) { let d = 0; for (; d < D; d++) { const o = v.o(t, d); if (Math.sqrt(.35 * (q[o] - r[0]) ** 2 + (q[o + 1] - r[1]) ** 2 + (q[o + 2] - r[2]) ** 2) < 16) break; } F[t] = d; } }
      // Le vrai bord : une droite, penchée ou non
      const P = []; for (let k = 1; k < 11; k++) P.push([n * (k + .5) / 12, pct(F.subarray(Math.floor(n * k / 12), Math.floor(n * (k + 1) / 12)), .25)]);
      const pentes = []; for (let i = 0; i < 10; i++) for (let j = 0; j < i; j++) pentes.push((P[j][1] - P[i][1]) / (P[j][0] - P[i][0]));
      const p = med(pentes), b0 = pct(P.map(([x, y]) => y - p * x), .4), L = Float64Array.from({ length: n }, (_, t) => Math.min(24, Math.max(0, p * t + b0))), m = med(L);
      // Sombre dehors puis blanc : ce blanc-là est sur la carte, ce n'est pas le fond
      const clarte = d => { const r = []; for (let t = 60; t < n - 60; t++) r.push(q[v.o(t, d)]); return med(r); }; let vif = -1; for (let d = 0; d < Math.max(Math.floor(m), 2); d++) vif = Math.max(vif, clarte(d));
      const lisere = vif - med(zone(v, 60, n - 60, 0, 2).map(o => q[o])) > 12, garde = m < 4 || m > 18 || lisere;
      for (let t = 0; t < n; t++) L[t] = garde ? Math.min(L[t], 1.5) : L[t] + 1;
      lignes.push(L); let nb = 0, tot = 0;
      for (let t = 46; t < n - 46; t++) { const r = refs[Math.min(K - 1, Math.floor((t + .5) * K / n))]; if (r) for (let d = 0; d < D; d++) { const e = d - L[t]; if (e < 1 || e >= 13) continue; tot++; if (blanc(v.o(t, d), r)) nb++; } }
      cotes.push(100 * nb / Math.max(1, tot));
    }
    const coins = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dr, ba]) => {
      const Z = [], A = [], X0 = [], R = 34;
      for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const X = dr ? W - 1 - x : x, Y = ba ? H - 1 - y : y, u = x - lignes[dr][Y], w = y - lignes[2 + ba][X], d = u < R && w < R ? R - Math.hypot(R - u, R - w) : Math.min(u, w), o = (Y * W + X) * 3;
        if (d < -4 && x + y < 16) X0.push(o); if (d >= 15 && d < 24) A.push(o); if (d >= 3 && d < 15 && u < 46 && w < 46) Z.push(o); }
      const r = ref(A), f = X0.length > 7 ? mediane(X0) : null, fond = o => f && Math.hypot(q[o] - f[0], q[o + 1] - f[1], q[o + 2] - f[2]) < 14; // la couleur de derrière, vue au-delà de l'arrondi
      return !r ? 0 : 100 * Z.filter(o => blanc(o, r) && !fond(o)).length / Math.max(1, Z.length);
    });
    return { note: Math.max((cotes[0] + cotes[1] + cotes[2] + cotes[3]) / 4, Math.max(...coins) / 2), coins, cotes };
  }

  const vues = new Map(), non = new Set(); // une mesure par photo et par traits ; « Ce n'est pas de l'usure » pour ces mêmes photos
  const cle = (k, img, L) => k + '|' + img.length + '|' + img.slice(-80) + '|' + (L || []).map(v => Math.round(v * 10)).join();
  // Avant : bordure jaune unie seulement. De 2003 à 2010, elle passe au blanc à l'impression (blanc-imprimé), et sans la carte on ne sait pas
  const permis = (k, carte, type) => { if ((carte ? gameOf(carte) : GAME) !== 'pkm') return false; if (k === 'verso') return true; const c = carte && BYKEY.get(carte), d = c && c.set.date || ''; return !!d && type !== 'full' && (d < '2003-01' || d >= '2011-01'); };
  async function mesure(img, L, k) {
    const i = new Image(); i.src = img; await i.decode();
    const c = document.createElement('canvas'), w = i.naturalWidth / 100, h = i.naturalHeight / 100; c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(i, L[0] * w, L[4] * h, (L[3] - L[0]) * w, (L[7] - L[4]) * h, 0, 0, W, H);
    const r = calcule(g.getImageData(0, 0, W, H).data, k); if (!r || r.note < SEUIL[k]) return null;
    // Gros plans des endroits les plus touchés : coins d'abord, sinon le milieu du côté
    const gros = (x, y) => { const e = document.createElement('canvas'); e.width = e.height = 216; const t = 130, a = i.naturalWidth * (L[3] - L[0]) / 100 / W, b = i.naturalHeight * (L[7] - L[4]) / 100 / H; e.getContext('2d').drawImage(i, L[0] * w + x * a, L[4] * h + y * b, t * a, t * b, 0, 0, 216, 216); return e.toDataURL('image/jpeg', .85); };
    const P = [[0, 0], [W - 130, 0], [0, H - 130], [W - 130, H - 130]].map((p, n) => [r.coins[n] / 2, p]).concat([[0, 375], [W - 130, 375], [250, 0], [250, H - 130]].map((p, n) => [r.cotes[n], p])).sort((a, b) => b[0] - a[0]);
    return { face: k, note: r.note, vues: P.slice(0, 2).map(([, p]) => gros(...p)) };
  }
  // Les faces validées de la mesure en cours, telles qu'elles sont maintenant
  function faces() { return ['recto', 'verso'].map(k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; return { k, img: f.img, L: f.L }; }).filter(f => f.img && f.L && CTR.okd.has(f.img) && permis(f.k, CTR.key, CTR.type)); }
  function lance(l = faces()) {
    return l.map(f => { const c = cle(f.k, f.img, f.L); if (!vues.has(c)) { if (vues.size > 40) vues.delete(vues.keys().next().value); const o = { c, r: undefined }; o.p = mesure(f.img, f.L.slice(), f.k).catch(() => null).then(r => o.r = r); vues.set(c, o); } return vues.get(c); });
  }
  const choix = l => l.filter(o => o.r && !non.has(o.c)).map(o => o.r);
  window.CallItUsure = {
    calcule,
    pret: () => { const l = lance(); return l.every(o => o.r !== undefined) ? choix(l) : null; }, // null : mesure en cours
    attend: () => { const l = lance(); return Promise.all(l.map(o => o.p)).then(() => choix(l)); },
    // Une sauvegarde, sans l'ouvrir (« Mes analyses », 31/12/2026) ; pasUsure : les faces où la personne a répondu « Ce n'est pas de l'usure »
    de: rec => Promise.all(lance(['recto', 'verso'].filter(k => rec[k] && permis(k, rec.key, rec.type) && !(rec.pasUsure || '').includes(k[0])).map(k => ({ k, img: rec[k].img, L: rec[k].L }))).map(o => o.p)).then(l => l.filter(Boolean)),
    lettres: l => l.map(x => x.face[0]).join(''), // « r », « v », « rv », ou rien
    refusees: () => faces().filter(f => non.has(cle(f.k, f.img, f.L))).map(f => f.k[0]).join(''),
    signe: () => faces().map(f => +non.has(cle(f.k, f.img, f.L))).join(''),
    retirer: (l = 'rv') => faces().forEach(f => { if (l.includes(f.k[0])) non.add(cle(f.k, f.img, f.L)); }),
    phrase: l => !l.length ? '' : l.length > 1 ? 'Usure possible à l’avant et à l’arrière' : l[0].face === 'recto' ? 'Usure possible à l’avant' : 'Usure possible à l’arrière',
  };
})();
