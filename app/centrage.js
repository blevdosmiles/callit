/* CallIt! · Centrage : la photo, les huit traits, le type de carte, les rapports, et l'écran « Mesurer le centrage ». L'écran où l'on règle les traits est dans centrage-verifier.js. */
'use strict';

/* ---------- Centrage : photo de la carte, 8 traits (bords extérieurs et cadre intérieur), rapports et note PSA possible.
   La photo reste dans le navigateur : rien n'est envoyé. ---------- */
const CTR = { img: null, side: 'recto', sel: 0, L: null, key: '', prob: '', faces: {}, okd: new Set(), _t: 'cls', tm: '',
  // Type de carte : choisi par la personne pour cette carte, sinon déduit de la carte reconnue (e-Card → bordures e-Card, 30/11/2026)
  // prob : carte pas encore choisie, mais toutes les propositions ont le même type (28/12/2026 : e-Card mesurée comme une carte normale)
  get type() { if (this.tm && (this.tm === this.key || !this.key)) return this._t; const k = this.key || this.prob, f = finitionCarte(k && BYKEY.get(k)); return f && f.ecard ? 'ecard' : f && f.rgb ? 'rgb' : f && f.bande ? 'bande' : this.tm && this.tm !== '*' ? 'cls' : this._t; }, // un choix fait pour une autre carte (e-Card) ne s'applique plus (01/12/2026 : Célébrations CC002 mesurée en e-Card)
  set type(v) { this._t = v; this.tm = this.key || '*'; } }; // okd : photos dont les contours ont été validés // faces : la mesure de l'autre face, gardée pendant qu'on mesure celle-ci
// Seuils PSA (côté le plus large toléré) : recto puis verso
const PSA_CTR = [[10, 55, 75], [9, 60, 90], [8, 65, 90], [7, 70, 90], [6, 80, 90], [5, 85, 90], [4, 85, 90], [3, 90, 90], [2, 90, 90], [1, 100, 100]];
const CTR_NAMES = ['Bord gauche', 'Cadre gauche', 'Cadre droit', 'Bord droit', 'Bord haut', 'Cadre haut', 'Cadre bas', 'Bord bas'];
/* Mew RGB du 30e anniversaire (24/12/2026) : le cadre est fait de deux traits décalés, un blanc et un coloré (vert sur la rouge,
   bleu sur la verte, rouge sur la bleue). La recherche habituelle s'arrêtait au blanc à gauche et au coloré à droite : gauche/droite
   faussé de 6 points en moyenne. TAG compare le blanc au blanc sur les côtés et le coloré au coloré en haut et en bas (vérifié sur
   les scans et les chiffres de ses rapports publics). L'écart entre les deux traits est fixe : on cherche les deux ensemble, dans
   des tranches le long de chaque côté, et on garde la position sur laquelle le plus de tranches tombent d'accord.
   Position des traits, en part de la largeur de la carte, depuis le côté extérieur du trait suivi : b = blanc, c = coloré, t = là où
   l'on pose le trait. Le bord de la carte est repris aussi : ses paillettes font des sauts plus francs que lui, et le trait blanc se posait
   jusqu'à un demi-millimètre trop loin. Renvoie les 8 traits en %, ou null si le cadre n'est pas sûr (dos, reflet, photo trop petite). */
const RGB_CADRE = [ // gauche, droite, haut, bas
  { b: [0, 0.0064], c: [0.0113, 0.0161], t: 0.0032 }, { b: [0, 0.0051], c: [-0.012, -0.0062], t: 0.0026 },
  { b: [-0.0009, 0.0016], c: [0.0016, 0.0067], t: -0.0009 }, { b: [0.0064, 0.0081], c: [-0.0009, 0.0064], t: -0.0009 }];
function ctrCadreRGB(d, W, H, ox, oy) {
  const LC = ox[1] - ox[0], HC = oy[1] - oy[0], N = 24, bords = [], cadre = []; if (LC < 300) return null;
  // Couleur du fond de la carte (juste à l'intérieur du bord) : elle dit la couleur du trait
  const f = [0, 0, 0]; for (let y = Math.round(oy[0] + HC * 0.2); y < oy[0] + HC * 0.8; y += 3) for (const x of [ox[0] + LC * 0.012, ox[1] - LC * 0.012]) { const o = (y * W + Math.round(x)) * 4; for (let k = 0; k < 3; k++) f[k] += d[o + k]; }
  const fond = f.indexOf(Math.max(...f)), trait = (fond + 1) % 3;
  for (let ci = 0; ci < 4; ci++) {
    const vert = ci < 2, dir = ci % 2 ? -1 : 1, o = (vert ? ox : oy)[ci % 2] - (dir < 0 ? 1 : 0), G = RGB_CADRE[ci], lim = vert ? W : H, a0 = (vert ? oy : ox)[0], lg = vert ? HC : LC, K = Math.round(LC * 0.105), vus = [];
    // Bord de la carte : le plus grand écart de couleur entre ce qui est juste dehors et juste dedans, sur 1 % de la largeur de chaque côté
    const e = [], E = Math.round(LC * 0.018), F1 = Math.max(3, Math.round(LC * 0.01));
    for (let j = 0; j < N; j++) {
      const y0 = Math.round(a0 + lg * (0.12 + 0.76 * j / N)), n = Math.max(8, Math.round(lg * 0.02)), P = [];
      for (let k = -E - F1; k < E + F1; k++) { const q = o + dir * k; if (q < 0 || q >= lim) { P.push(null); continue; } const m = [0, 0, 0]; for (let v = y0; v < y0 + n; v++) { const i = (vert ? v * W + q : q * W + v) * 4; m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; } P.push(m.map(x => x / n)); }
      const moyP = (u, v) => { const l = P.slice(u, v).filter(Boolean); return l.length > 1 ? [0, 1, 2].map(k => l.reduce((x, y) => x + y[k], 0) / l.length) : null; };
      let best = null; for (let k = -E; k <= E; k++) { const u = moyP(k + E, k + E + F1), v = moyP(k + E + F1, k + E + 2 * F1); if (!u || !v) continue; const g = Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); if (!best || g > best.g) best = { g, k }; }
      if (best) e.push(best.k);
    }
    e.sort((x, y) => x - y); const eb = e.length ? e[e.length >> 1] : 0; bords.push(dir > 0 ? o + eb : o + 1 - eb);
    for (let j = 0; j < N; j++) {
      const y0 = Math.round(a0 + lg * (0.12 + 0.76 * j / N)), n = Math.max(8, Math.round(lg * 0.02)), B = [0], C = [0];
      for (let k = 0; k <= K; k++) {
        const q = o + dir * k, bl = [], co = []; if (q < 0 || q >= lim) return null;
        for (let v = y0; v < y0 + n; v++) { const i = (vert ? v * W + q : q * W + v) * 4; bl.push(Math.min(d[i], d[i + 1], d[i + 2])); co.push(d[i + trait] - d[i + fond]); }
        bl.sort((x, y) => x - y); co.sort((x, y) => x - y);
        B.push(B[k] + bl[Math.floor(n * 0.3)]); C.push(C[k] + co[n >> 1]); // blanc : le 30e centile, les paillettes ne sont jamais blanches partout
      }
      const moy = (S, a, b) => { a = Math.max(0, a); b = Math.min(K, Math.max(b, a + 1)); return (at(S, b) - at(S, a)) / (b - a); };
      const at = (S, p) => { const i = Math.min(K, Math.floor(p)); return S[i] + (S[i + 1] - S[i]) * (p - i); };
      const relief = (S, a, [u, v]) => { const g = LC * 0.003; return moy(S, a + u * LC, a + v * LC) - Math.max(moy(S, a + u * LC - g * 1.6, a + u * LC - g * 0.4), moy(S, a + v * LC + g * 0.4, a + v * LC + g * 1.6)); };
      let best = null;
      for (let a = eb + LC * 0.017; a < eb + LC * 0.062; a += 0.5) {
        const w = relief(B, a, G.b), c = relief(C, a, G.c), sc = w + c;
        if (!best || sc > best.sc) best = { a, sc };
      }
      if (best && best.sc > 18) vus.push(best.a);
    }
    const tol = Math.max(1.5, LC * 0.0028); let gr = []; for (const a of vus) { const g = vus.filter(x => Math.abs(x - a) <= tol); if (g.length > gr.length) gr = g; }
    if (gr.length < N * 0.4) return null;
    const p = gr.reduce((x, y) => x + y, 0) / gr.length + G.t * LC; cadre.push(dir > 0 ? o + p : o + 1 - p);
  }
  return [bords[0], cadre[0], cadre[1], bords[1]].map(v => v / W * 100).concat([bords[2], cadre[2], cadre[3], bords[3]].map(v => v / H * 100));
}
function ctrDetect(img, hint, type = CTR.type) {
  // Bords de la carte : saut le plus net près de chaque bord de la photo. Si la photo sort du calage (hint), on sait
  // à peu près où tombent les bords : on cherche seulement autour, pour ne pas se faire piéger par le fond.
  // Cadre : couleur de la bordure prise juste à l'intérieur du bord, puis on avance vers le centre jusqu'à ce que
  // la couleur change franchement (fin de la bordure jaune, argentée…). Point de départ, à ajuster à la main.
  const W = Math.min(1200, img.naturalWidth), H = Math.round(img.naturalHeight * W / img.naturalWidth), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
  const lum = (x, y) => { const i = (y * W + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
  const col = new Float32Array(W), row = new Float32Array(H);
  for (let y = Math.round(H * 0.25); y < H * 0.75; y += 2) for (let x = 1; x < W; x++) col[x] += Math.abs(lum(x, y) - lum(x - 1, y));
  for (let x = Math.round(W * 0.25); x < W * 0.75; x += 2) for (let y = 1; y < H; y++) row[y] += Math.abs(lum(x, y) - lum(x, y - 1));
  // Couleur moyenne de chaque colonne / ligne (bande du milieu)
  const prof = (n, m, idx) => { const P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = Math.round(m * 0.3); j < m * 0.7; j += 2) { const o = idx(i, j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; } return P; };
  const colC = prof(W, H, (x, y) => y * W + x), rowC = prof(H, W, (y, x) => y * W + x);
  const peak = (p, a, b) => { a = Math.round(a); b = Math.round(b); let best = a, v = -1; for (let i = Math.max(1, a); i < Math.min(p.length, b); i++) if (p[i] > v) { v = p[i]; best = i; } return best; };
  // ancien repère du cadre (premier saut net), gardé en secours
  const first = (p, a, b, dir) => { a = Math.round(a); b = Math.round(b); let mx = 0; for (let i = a; i <= b; i++) mx = Math.max(mx, p[i] || 0); const srt = [...p.slice(a, b + 1)].sort((x, y) => x - y); const th = Math.max(mx * 0.12, (srt[srt.length >> 1] || 0) * 4); const idx = dir > 0 ? [...Array(b - a + 1).keys()].map(k => a + k) : [...Array(b - a + 1).keys()].map(k => b - k); for (const i of idx) if ((p[i] || 0) >= th) { let best = i; for (let j = i; Math.abs(j - i) <= 3; j += dir) if ((p[j] || 0) > (p[best] || 0)) best = j; return best; } return dir > 0 ? a : b; };
  const inner = (P, o, dir, span) => {
    const cd = (i, c) => Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]);
    const s0 = o + dir * Math.max(2, Math.round(span * 0.008)), s1 = o + dir * Math.round(span * 0.02); let c = [0, 0, 0], k = 0;
    for (let i = Math.min(s0, s1); i <= Math.max(s0, s1); i++) { c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; k++; }
    c = c.map(x => x / k); let sd = 0; for (let i = Math.min(s0, s1); i <= Math.max(s0, s1); i++) sd = Math.max(sd, cd(i, c));
    const th = Math.max(28, sd * 2.5);
    // Bord flou (carte tenue en main, Gengar du 29/11/2026) : la bordure fonce un peu avant le cadre et le premier
    // changement tombait dans le jaune. On prend le milieu de la transition : là où la couleur a fait la moitié du
    // chemin entre la bordure et ce qui suit, un peu plus loin.
    for (let i = s1; Math.abs(i - o) < span * 0.15; i += dir) if (cd(i, c) > th && cd(i + dir, c) > th && cd(i + 2 * dir, c) > th) {
      const a = i + dir * Math.round(span * 0.012), b = i + dir * Math.round(span * 0.02); let c2 = [0, 0, 0], k2 = 0;
      for (let j = Math.min(a, b); j <= Math.max(a, b); j++) if (j >= 0 && j * 3 + 2 < P.length) { c2[0] += P[j * 3]; c2[1] += P[j * 3 + 1]; c2[2] += P[j * 3 + 2]; k2++; }
      if (!k2) return i; c2 = c2.map(x => x / k2); const half = Math.hypot(c2[0] - c[0], c2[1] - c[1], c2[2] - c[2]) / 2;
      if (half <= th) return i;
      for (let j = i; Math.abs(j - i) <= span * 0.012; j += dir) if (cd(j, c) >= half) return j;
      return i;
    }
    return null;
  };
  // Bordure holo / dorée : les paillettes brouillent la couleur de la bordure. On prend le changement de couleur
  // le plus franc (moyenné sur toute la bande) entre 2,5 % et 15 % : c'est le cadre de l'illustration et du texte.
  const holo = (P, o, dir, span, part = 0.6, lo = 0.03, hi = 0.15) => {
    const avg = (a, b) => { let r = 0, g2 = 0, bb = 0, k = 0; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) { r += P[i * 3]; g2 += P[i * 3 + 1]; bb += P[i * 3 + 2]; k++; } return [r / k, g2 / k, bb / k]; };
    const w = Math.max(2, Math.round(span * 0.006)), V = [];
    for (let i = o + dir * Math.round(span * lo); Math.abs(i - o) < span * hi; i += dir) { const a = avg(i - dir * w, i - dir), b = avg(i, i + dir * (w - 1)); V.push([i, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])]); }
    if (!V.length) return null; const mx = Math.max(...V.map(v => v[1]));
    // le premier saut franc en partant du bord (le cadre peut commencer par une barre de nom moins contrastée)
    for (let k = 0; k < V.length; k++) if (V[k][1] >= mx * part) { while (k + 1 < V.length && V[k + 1][1] > V[k][1]) k++; return V[k][0]; }
    return null;
  };
  // Photo redressée (hint) : le calage a posé le cadre près du bord de la carte. Parmi les sauts nets à ±2,5 %, la force compte
  // moins que la proximité de ce cadre (poids qui baisse vite avec la distance) : le plus fort pouvait être le bord d'un carton noir ou d'une toploader juste à côté,
  // ou le liseré doré d'une full art (Mew RGB du 29/11/2026 : bleu sur le fond noir, centrage 1/5).
  const proche = (p, c, w) => { const a = Math.max(1, Math.round(c - w)), b = Math.min(p.length - 2, Math.round(c + w)); let mx = 0; for (let i = a; i <= b; i++) mx = Math.max(mx, p[i]);
    let best = peak(p, c - w, c + w), sm = -1; for (let i = a; i <= b; i++) if (p[i] >= mx * 0.4 && p[i] >= p[i - 1] && p[i] >= p[i + 1]) { const sc = p[i] * Math.exp(-Math.abs(i - c) / (w * 0.5)); if (sc > sm) { sm = sc; best = i; } } return best; };
  /* Yu-Gi-Oh!, recto (29/12/2026) : le calage pose maintenant le contour sur le bord du liseré de la carte (lisereYgo, redresse.js).
     À ±2,5 %, le saut le plus net était parfois ailleurs : le bord de la photo, noir dans la marge de l'image redressée, à 1 ou
     1,6 mm du contour (2 photos de vendeurs sur 23 au contour juste), ou le saut liseré → cadre, 2,3 mm dans la carte, quand le
     fond est aussi sombre que le liseré. On cherche donc à ±0,8 mm seulement, et sans saut net on garde le contour du calage. */
  const YGO = typeof GAME !== 'undefined' && GAME === 'ygo' && type === 'cls' && !(typeof CTR !== 'undefined' && CTR.side === 'verso');
  const procheY = (p, c, w) => { let g = 0, mx = 0; for (let i = 1; i < p.length - 1; i++) if (p[i] > g) g = p[i]; for (let i = Math.max(1, Math.round(c - w)); i <= Math.min(p.length - 2, Math.round(c + w)); i++) mx = Math.max(mx, p[i]); return mx >= g * 0.12 ? proche(p, c, w) : Math.round(c); };
  const outer = (p, n, h, mmJeu) => { const w = n * 0.025; if (h && YGO) { const wy = 0.8 * n * (1 - 2 * h / 100) / mmJeu; return [procheY(p, h / 100 * n, wy), procheY(p, (1 - h / 100) * n, wy)]; }
    return h ? [proche(p, h / 100 * n, w), proche(p, (1 - h / 100) * n, w)] : [peak(p, 1, n * 0.2), peak(p, n * 0.8, n - 1)]; };
  // Dos Pokémon classique (bordure bleu foncé) : le tourbillon qui touche le cadre est bleu lui aussi,
  // la recherche « couleur différente de la bordure » s'arrêtait dans le dessin (dos du Noctali et du Gengar, 29/11/2026).
  // Le bord du cadre y est une droite nette : on prend le saut de couleur moyenné sur toute la bande, comme pour une bordure holo.
  // bords : les 4 bords déjà posés sur cette photo, à garder tels quels (type changé après coup) ; en les cherchant à nouveau, on pouvait
  // en trouver un autre, et le cadre se posait par rapport à lui (Empiflor Aquapolis, 28/12/2026 : bordure droite de 0,4 mm)
  const BO = hint && hint.bords, ox = BO ? [BO[0] / 100 * W, BO[3] / 100 * W].map(Math.round) : outer(col, W, hint && hint.x, 59), oy = BO ? [BO[4] / 100 * H, BO[7] / 100 * H].map(Math.round) : outer(row, H, hint && hint.y, 86);
  const bord = (P, o, dir, span) => { let r = 0, g2 = 0, bb = 0, k = 0; for (let i = o + dir * Math.max(2, Math.round(span * 0.008)); Math.abs(i - o) <= span * 0.02; i += dir) { r += P[i * 3]; g2 += P[i * 3 + 1]; bb += P[i * 3 + 2]; k++; } return k ? [r / k, g2 / k, bb / k] : [0, 0, 0]; };
  const marine = c => c[2] > c[0] + 25 && c[2] > c[1] + 10 && c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 110;
  const dos = [[colC, ox, 1, 0], [colC, ox, -1, 1], [rowC, oy, 1, 0], [rowC, oy, -1, 1]].filter(([P, o, dir, j]) => marine(bord(P, o[j] - (dir < 0 ? 1 : 0), dir, o[1] - o[0]))).length >= 3; // 3 côtés sur 4 : un bord mal trouvé ne fait pas rater le dos
  const nette = type === 'holo' || type === 'ecard' || dos;
  /* Fine bande d'une seule couleur (type « bande ») : chaque côté est coupé en 12 tranches. Dans chaque tranche, la couleur
     de chaque ligne est la médiane de ses points (le petit texte du copyright et les paillettes n'y pèsent pas). Une tranche
     compte si sa couleur au bord est celle de la bande (médiane de toutes les tranches des 4 côtés) : là où l'illustration
     recouvre la bande, elle est écartée. La largeur du côté est celle du plus grand groupe de tranches d'accord entre elles. */
  let BF = null; // tranches de la dernière lecture de bandeFine, pour l'arbitre des bordures classiques (plus bas)
  const bandeFine = () => {
    const N = 12, med3 = (xs, ys) => { const n = xs.length, R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n); for (let k = 0; k < n; k++) { const o = (ys[k] * W + xs[k]) * 4; R[k] = d[o]; G[k] = d[o + 1]; B[k] = d[o + 2]; } R.sort(); G.sort(); B.sort(); const m = n >> 1; return [R[m], G[m], B[m]]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lumc = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    const cotes = [[true, ox[0], 1, ox[1] - ox[0], oy], [true, ox[1] - 1, -1, ox[1] - ox[0], oy], [false, oy[0], 1, oy[1] - oy[0], ox], [false, oy[1] - 1, -1, oy[1] - oy[0], ox]], T = [];
    cotes.forEach(([vert, o, dir, span, lg], ci) => {
      const a0 = lg[0] + (lg[1] - lg[0]) * 0.1, pas = (lg[1] - lg[0]) * 0.8 / N, lim = vert ? W : H, K0 = Math.round(span * 0.025), K1 = Math.round(span * 0.15);
      for (let j = 0; j < N; j++) {
        const along = []; for (let v = Math.round(a0 + j * pas); v < a0 + (j + 1) * pas; v += 2) along.push(v);
        const P = []; for (let k = -K0; k <= K1; k++) { const q = o + dir * k; if (q < 0 || q >= lim) { P.push(null); continue; } const qs = along.map(() => q); P.push(vert ? med3(qs, along) : med3(along, qs)); }
        // bord de la carte dans cette tranche : le saut de clarté le plus net autour du trait blanc
        let k0 = K0, g0 = -1; for (let i = 1; i < 2 * K0; i++) if (P[i - 1] && P[i + 1]) { const g = Math.abs(lumc(P[i + 1]) - lumc(P[i - 1])); if (g > g0) { g0 = g; k0 = i; } }
        const s0 = k0 + Math.max(2, Math.round(span * 0.008)), s1 = k0 + Math.max(4, Math.round(span * 0.018)); let c = [0, 0, 0], n = 0;
        for (let i = s0; i <= s1; i++) if (P[i]) { c[0] += P[i][0]; c[1] += P[i][1]; c[2] += P[i][2]; n++; }
        if (!n) continue; c = c.map(x => x / n); T.push({ ci, P, k0, s1, c, span, K0 });
      }
    });
    if (T.length < 16) return null;
    const mc = i => { const v = T.map(t => t.c[i]).sort((a, b) => a - b); return v[v.length >> 1]; }, ref = [mc(0), mc(1), mc(2)], out = [];
    BF = { T, ref };
    for (let ci = 0; ci < 4; ci++) {
      const ws = [];
      for (const t of T) { if (t.ci !== ci || dist(t.c, ref) > 45) continue; const P = t.P, th = 34;
        for (let i = t.s1 + 1; i + 2 < P.length; i++) if (P[i] && P[i + 1] && P[i + 2] && dist(P[i], t.c) > th && dist(P[i + 1], t.c) > th && dist(P[i + 2], t.c) > th) {
          // milieu du passage de la bande à ce qui suit
          const c2 = P[Math.min(P.length - 1, i + Math.max(2, Math.round(t.span * 0.012)))] || P[i + 2], half = dist(c2, t.c) / 2; let j = i; while (j > t.s1 && dist(P[j - 1], t.c) >= half) j--;
          ws.push(j - t.k0); break;
        } }
      if (ws.length < 2) return null;
      const tol = Math.max(2, T.find(t => t.ci === ci).span * 0.006); let best = null;
      for (const w of ws) { const g = ws.filter(x => Math.abs(x - w) <= tol); if (!best || g.length > best.length || (g.length === best.length && w > best.w)) best = Object.assign(g, { w }); }
      if (best.length < 2) return null; best.sort((a, b) => a - b); let w = best[best.length >> 1];
      // Un groupe plus large et d'accord lui aussi l'emporte : ce qui trompe une tranche (texte dans la bande, dessin qui
      // déborde) raccourcit la mesure, alors que ce qui l'allonge ne tombe pas deux fois au même endroit
      const besoin = Math.max(2, Math.ceil(ws.length * 0.25));
      for (const x of ws) { if (x <= w + tol) continue; const g = ws.filter(y => Math.abs(y - x) <= tol).sort((a, b) => a - b); if (g.length >= besoin && g[g.length >> 1] > w) w = g[g.length >> 1]; }
      out.push(w);
    }
    return out; // largeurs en px : gauche, droite, haut, bas
  };
  if (type === 'rgb') { const b = ctrCadreRGB(d, W, H, ox, oy); if (b) return b; }
  if (type === 'bande' && !dos) { let b = null; try { b = bandeFine(); } catch (e) { b = null; }
    if (b) return [ox[0], ox[0] + b[0], ox[1] - b[1], ox[1]].map(v => v / W * 100).concat([oy[0], oy[0] + b[2], oy[1] - b[3], oy[1]].map(v => v / H * 100)); }
  // Dos : la photo n'est jamais tout à fait droite, et un trait de cadre un peu penché se noie dans la moyenne de toute la
  // hauteur (Gengar Fossil, photo de 720 px : trait droit posé dans le tourbillon). On cherche le saut dans 6 bandes
  // et on garde la position du milieu (médiane) : une bande trompée par le dessin ne tire plus le trait.
  const bandes = (n, m, idx) => [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map(a => { const P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = Math.round(m * a); j < m * (a + 0.1); j++) { const o = idx(i, j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; } return P; });
  const med = l => { l = l.filter(v => v != null).sort((a, b) => a - b); return l.length >= 3 ? l[l.length >> 1] : null; };
  // e-Card : on sait où finit la bordure dorée (gauche ≈ 11 % de la largeur, droite ≈ 3,5 %, haut ≈ 2 à 4 % de la hauteur,
  // bas ≈ 6,5 %, mesurés sur les images officielles). Sans cette fenêtre, le saut le plus franc était le bas de la barre du nom
  // (holo pâle, moins contrasté que le dessin) ou la barre Faiblesse : trait du haut sous le nom (Lugia 30 ans, 21/12/2026).
  // À droite et en bas, le cadre est le bord du panneau clair, comme à gauche et en haut (sur l'image officielle : haut = droite et
  // gauche = bas). Le filet jaune du dessin le dépasse à droite, la languette du copyright le dépasse en bas : le trait s'y posait et
  // la bordure sortait trop courte (Lugia 30 ans italien, 25/12/2026 : « droite et bas un peu courts »). On lit donc la
  // droite à hauteur du texte, et le bas près du coin droit, après la languette.
  /* 28/12/2026 (« je prendrais plutôt sous l'illustrateur ») : la gauche se lit au bord de l'illustration, le bas sous la
     ligne de l'illustrateur. Mesuré sur 13 vraies e-Card et l'image entière du Lugia 30 ans (les images officielles d'époque sont rognées) :
     illustration 7,1 mm et sous l'illustrateur 6,5 mm, soit 52/48. Avant, la gauche tombait tantôt sur l'illustration, tantôt sur le
     panneau du texte (7,9 mm), et le bas toujours sur la ligne du dessus (8,5 mm) : une carte bien centrée pouvait sortir à 45/55. */
  const EC = { x: [[0.071, 0.151], [0.015, 0.09]], y: [[0.015, 0.07], [0.055, 0.135]], sous: [0.0136, 0.0307] };
  const profEC = (n, m, [m1, m2], a, b, idx) => { const P = new Float32Array(n * 3), j0 = Math.round(m1 + (m2 - m1) * a), j1 = Math.round(m1 + (m2 - m1) * b); for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = j0; j < j1; j++) { const o = idx(i, j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; } return P; };
  /* 31/12/2026 (Lugia 30 ans de Mael : trait du bas 4 mm trop bas) : les paillettes de la bordure faisaient un faux saut dans le coin droit,
     et la ligne sous l'illustrateur, cherchée par rapport à lui, partait avec. Témoin indépendant : la teinte de chaque rang (médiane, sans la
     clarté : ni les paillettes, ni le texte noir, ni les petites barres n'y pèsent) change entre le dessin et la bordure ; on prend le plus grand
     changement entre les 1,2 mm du dessus et ceux du dessous, de 4,6 à 9 mm du bord. Il ne sert que si la lecture s'en écarte de plus de
     0,3 mm : les e-Card sans paillettes ne bougent pas. Banc : /mnt/project-files/outils-banc/ecard-trait-bas-31-12/ */
  const basEC = () => {
    const pm = (oy[1] - oy[0]) / 88, w = ox[1] - ox[0], x0 = Math.round(ox[0] + w * 0.56), x1 = Math.round(ox[0] + w * 0.82), y0 = Math.round(oy[1] - 10.4 * pm), n = Math.round(7.1 * pm), k = Math.round(1.2 * pm);
    if (!(pm > 4) || y0 < 0 || y0 + n > H) return null;
    const S = [[0, 0, 0]]; // sommes des teintes, rang après rang
    for (let y = y0; y < y0 + n; y++) {
      const m = [0, 1, 2].map(j => { const v = new Uint8Array(x1 - x0); for (let x = x0; x < x1; x++) v[x - x0] = d[(y * W + x) * 4 + j]; return v.sort()[v.length >> 1]; }), t = 384 / (m[0] + m[1] + m[2] + 60), z = S[S.length - 1];
      S.push(m.map((v, j) => z[j] + v * t));
    }
    let best = null, mx = 12; // moins de 12 : pas de vrai changement de teinte, on n'en dit rien
    for (let i = k; i + k <= n; i++) { const h = (oy[1] - y0 - i) / pm; if (h < 4.6 || h > 9) continue; const v = Math.hypot(...[0, 1, 2].map(j => (2 * S[i][j] - S[i - k][j] - S[i + k][j]) / k)); if (v > mx) { mx = v; best = i; } }
    return best == null ? null : y0 + best - 1; // dernier rang du dessin, comme holo
  };
  /* Dos sous plastique (02/01/2027, dos d'un Pikachu-ex en toploader : 85/15 au lieu de 51/49) : bordure dans l'ombre et dessin sombre à côté,
     le saut le plus franc était le tourbillon blanc, 4 mm plus loin. Le dessin du dos est toujours le même : ses bordures gauche et droite
     font ensemble 6,2 mm, celles du haut et du bas 7 mm (mesuré sur l'image entière du dos). Quand les deux traits trouvés s'écartent de
     cette somme de plus de 0,8 mm, l'un des deux est faux : on cherche la paire de sauts, même faibles, qui la respecte, vue par les
     6 bandes. Sinon rien ne bouge. a, b : bordures trouvées, en px ; renvoie les deux bordures ou null. */
  const dosPaire = (B, o1, o2, a, b, vert) => {
    const span = o2 - o1, mm = span / (vert ? 63 : 88), but = (vert ? 6.2 : 7) * mm; if (!(mm > 3) || Math.abs(a + b - but) <= 0.8 * mm) return null;
    const w = Math.max(2, Math.round(0.35 * mm)), k0 = Math.round(0.8 * mm), k1 = Math.round(6.2 * mm);
    const notes = [[o1, 1], [o2 - 1, -1]].map(([o, dir]) => { const S = []; for (let k = k0; k <= k1; k++) { let v = 0;
      for (const P of B) { let g = 0; for (let c = 0; c < 3; c++) { let x = 0, y = 0; for (let j = 0; j < w; j++) { x += P[(o + dir * (k - 1 - j)) * 3 + c]; y += P[(o + dir * (k + j)) * 3 + c]; } g += ((x - y) / w) ** 2; } v += Math.min(1, Math.sqrt(g) / 24); }
      S.push(v / B.length); } return S; });
    let best = null;
    for (let i = 0; i < notes[0].length; i++) for (let j = 0; j < notes[1].length; j++) { const e = Math.abs(i + j + 2 * k0 - but) / mm; if (e > 0.6 || Math.min(notes[0][i], notes[1][j]) < 0.4) continue; const v = notes[0][i] + notes[1][j] - e * 1.5; if (!best || v > best.v) best = { v, r: [i + k0, j + k0] }; }
    return best && best.r;
  };
  const pair = (p, P, n, o, B, ec, P2, P1, sous, vert) => {
    const [o1, o2] = o, span = o2 - o1;
    if (ec) { const e1 = P1 ? holo(P1, o1, 1, span, 1, ec[0][0], ec[0][1]) : holo(P, o1, 1, span, 0.6, ec[0][0], ec[0][1]); let e2 = holo(P2, o2 - 1, -1, span, 0.6, ec[1][0], ec[1][1]);
      // Bas : la ligne du dessus (près du coin droit) est nette ; celle sous l'illustrateur est 1,2 à 2,7 mm plus bas
      if (sous && e2 != null) { const h = (o2 - 1 - e2) / span; e2 = holo(sous, o2 - 1, -1, span, 1, Math.max(0.03, h - EC.sous[1]), h - EC.sous[0]) ?? e2; }
      if (sous) { const t = basEC(); if (t != null && (e2 == null || Math.abs(t - e2) > 0.3 * span / 88)) e2 = t; }
      if (e1 != null && e2 != null) return [o1, e1, e2 + 1, o2].map(v => v / n * 100); }
    const i1 = (B ? med(B.map(Q => holo(Q, o1, 1, span, 0.4))) ?? holo(P, o1, 1, span) : nette ? holo(P, o1, 1, span) : inner(P, o1, 1, span)) ?? first(p, o1 + span * 0.02, o1 + span * 0.14, 1);
    const i2 = (B ? med(B.map(Q => holo(Q, o2 - 1, -1, span, 0.4))) ?? holo(P, o2 - 1, -1, span) : nette ? holo(P, o2 - 1, -1, span) : inner(P, o2 - 1, -1, span)) ?? first(p, o2 - span * 0.14, o2 - span * 0.02, -1);
    const d = B && dosPaire(B, o1, o2, i1 - o1, o2 - 1 - i2, vert); if (d) return [o1, o1 + d[0], o2 - d[1], o2].map(v => v / n * 100);
    return [o1, i1, i2 + 1, o2].map(v => v / n * 100);
  };
  const ec = type === 'ecard' && !dos ? EC : null;
  const Lc = [...pair(col, colC, W, ox, dos && bandes(W, H, (x, y) => y * W + x), ec && ec.x, ec && profEC(W, H, oy, 0.58, 0.84, (x, y) => y * W + x), ec && profEC(W, H, oy, 0.24, 0.40, (x, y) => y * W + x), null, true), ...pair(row, rowC, H, oy, dos && bandes(H, W, (y, x) => y * W + x), ec && ec.y, ec && profEC(H, W, ox, 0.9, 0.955, (y, x) => y * W + x), null, ec && profEC(H, W, ox, 0.56, 0.82, (y, x) => y * W + x))];
  /* 29/12/2026 (revue, 60 photos de vendeurs) : sur une bordure classique, le profil moyen se trompe de trois façons. Trop court :
     une bordure usée ou pliée le long du bord arrête le trait dans la bordure (Tortank Set de Base : bas à 1,7 mm au lieu de 3,2 ;
     Florizarre : droite à 1,1 au lieu de 3,5). Trop long : une illustration qui passe sur le cadre, ou une ligne de texte, lui
     fait manquer le saut (Dracaufeu-ex téracristal : droite à 4 mm au lieu de 2,8). Absurde : la barre du nom a la couleur de la
     bordure et le trait va jusqu'à l'illustration (Rayquaza ex de 2006 : haut à 9,2 mm). Les 12 tranches de bandeFine voient mieux
     ces cas, mais se trompent ailleurs (holos pâles). Elles ne servent donc que de témoin : un côté ne change que si les deux
     lectures sont franchement en désaccord ET que les tranches montrent que le trait posé est faux : la bordure continue juste
     après lui (trop court), ou n'est déjà plus là juste avant lui (trop long). Sinon rien ne bouge. */
  if (type === 'cls' && !dos) {
    let b = null; BF = null; try { b = bandeFine(); } catch (e) { b = null; }
    if (b && BF) {
      const cur = [Lc[1] / 100 * W - ox[0], ox[1] - Lc[2] / 100 * W, Lc[5] / 100 * H - oy[0], oy[1] - Lc[6] / 100 * H];
      const pmm = [(ox[1] - ox[0]) / 63, (ox[1] - ox[0]) / 63, (oy[1] - oy[0]) / 88, (oy[1] - oy[0]) / 88], d3 = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
      const mm = cur.map((v, i) => v / pmm[i]), pose = (ci, w) => { if (ci === 0) Lc[1] = (ox[0] + w) / W * 100; else if (ci === 1) Lc[2] = (ox[1] - w) / W * 100; else if (ci === 2) Lc[5] = (oy[0] + w) / H * 100; else Lc[6] = (oy[1] - w) / H * 100; };
      b.forEach((w, ci) => {
        const c0 = cur[ci], wm = w / pmm[ci]; if (!(c0 > 0) || !(w > 0)) return;
        // aucune bordure classique ne fait plus de 6 mm : le trait est passé sous la barre du nom
        if (mm[ci] > 6 && wm <= 5) { pose(ci, w); return; }
        if (Math.abs(w - c0) <= Math.max(0.8 * pmm[ci], 0.25 * w)) return;
        // les deux côtés d'en face étaient d'accord (à 0,5 mm) et le témoin les mettrait à plus de 1,5 mm l'un de l'autre : on ne le suit pas
        const face = mm[ci ^ 1]; if (Math.abs(mm[ci] - face) <= 0.5 && Math.abs(wm - face) >= 1.5) return;
        const court = c0 < w, prof = Math.max(3, Math.round(0.5 * pmm[ci])); let oui = 0, vues = 0;
        for (const t of BF.T) {
          if (t.ci !== ci || d3(t.c, BF.ref) > 45) continue;
          // trop court : les rangs juste après le trait ; trop long : les rangs juste avant lui
          const i0 = t.K0 + Math.round(c0), a = court ? i0 + 2 : i0 - 1 - prof, z = court ? i0 + 1 + prof : i0 - 2; let n = 0, m = 0;
          for (let i = a; i <= z; i++) if (t.P[i]) { n++; if (d3(t.P[i], t.c) <= 34) m++; }
          if (n < 2) continue; vues++; if (m >= n * 0.7) oui++;
        }
        if (vues < 4) return;
        const part = oui / vues; // part des tranches où c'est encore la bordure
        if (court ? part >= 0.6 : part <= 0.5) pose(ci, w);
      });
    }
  }
  /* Yu-Gi-Oh!, recto (29/12/2026, photo cadrée serré : le trait « sur l'intérieur ») : la bordure d'une carte
     Yu-Gi-Oh! est son liseré gris-bleu, 2,2 mm (de 1 à 3,3 mm selon le centrage), sombre contre le cadre de couleur. Les lectures
     du dessus s'y trompaient sur une photo de vendeur sur deux, même avec un contour juste : la ligne du © est aussi sombre que le
     liseré et le trait du bas filait jusqu'au cadre du texte (5,1 mm), le haut jusqu'à la barre du nom (3,3 à 4,5 mm), ou le trait
     s'arrêtait dans le dégradé du liseré (1,1 mm). On lit donc chaque côté dans 12 tranches (couleur médiane de chaque rang : le
     texte du © n'y pèse pas) : le saut le plus net entre 0,9 et 3,4 mm du bord. Le côté est gardé si au moins 7 tranches tombent
     d'accord à 0,3 mm ; sinon le trait reste où les lectures du dessus l'ont mis (cadre noir ou blanc, carte abîmée).
     Banc : /mnt/project-files/outils-banc/allegement-29-12/soir/ (centrage-banc.js, cadre-ygo-proto.py). */
  // (pas de « !dos » ici : le liseré gris-bleu foncé d'une carte Yu-Gi-Oh! passe souvent pour le dos bleu d'une carte Pokémon)
  if (YGO) {
    // couleur médiane d'un rang de la tranche : rang q, points along (un sur deux)
    const med3 = (vert, q, along) => { const n = along.length, R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n); for (let k = 0; k < n; k++) { const o = (vert ? along[k] * W + q : q * W + along[k]) * 4; R[k] = d[o]; G[k] = d[o + 1]; B[k] = d[o + 2]; } R.sort(); G.sort(); B.sort(); const m = n >> 1; return [R[m], G[m], B[m]]; };
    const d3 = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), N = 12;
    [[true, ox[0], 1, oy, (ox[1] - ox[0]) / 59], [true, ox[1] - 1, -1, oy, (ox[1] - ox[0]) / 59], [false, oy[0], 1, ox, (oy[1] - oy[0]) / 86], [false, oy[1] - 1, -1, ox, (oy[1] - oy[0]) / 86]].forEach(([vert, o, dir, lg, pm], ci) => {
      if (!(pm > 3)) return; // carte trop petite sur la photo pour y lire un liseré
      const a0 = lg[0] + (lg[1] - lg[0]) * 0.1, pas = (lg[1] - lg[0]) * 0.8 / N, lim = vert ? W : H, h = Math.max(2, Math.round(0.25 * pm)), k0 = Math.round(0.9 * pm), k1 = Math.round(3.4 * pm), deb = k0 - h - 1, v = [];
      for (let j = 0; j < N; j++) {
        const along = []; for (let u = Math.round(a0 + j * pas); u < a0 + (j + 1) * pas; u += 2) along.push(u);
        const P = []; for (let k = deb; k <= k1 + h + 1; k++) { const q = o + dir * k; P.push(q < 0 || q >= lim ? null : med3(vert, q, along)); }
        const g = P.map((c, i) => i >= h && i + h < P.length && P[i - h] && P[i + h] ? d3(P[i - h], P[i + h]) : 0); let best = -1;
        for (let i = h + 1; i < P.length - h - 1; i++) { if (g[i] < 35 || (best >= 0 && g[i] <= g[best])) continue; let m = g[i] > g[i + 1]; for (let e = -h; e <= h && m; e++) if (g[i + e] > g[i]) m = false; if (m) best = i; }
        if (best >= 0) v.push(deb + best);
      }
      if (v.length < 7) return; v.sort((a, c) => a - c); const w = v[v.length >> 1];
      if (v.filter(x => Math.abs(x - w) <= 0.3 * pm).length < 7) return;
      if (ci === 0) Lc[1] = (ox[0] + w) / W * 100; else if (ci === 1) Lc[2] = (ox[1] - w) / W * 100; else if (ci === 2) Lc[5] = (oy[0] + w) / H * 100; else Lc[6] = (oy[1] - w) / H * 100;
    });
  }
  return Lc;
}
// Parts gauche et haut (en %) d'une mesure
const ctrShares = L => { const l = L[1] - L[0], r = L[3] - L[2], t = L[5] - L[4], b = L[7] - L[6]; return l > 0 && r > 0 && t > 0 && b > 0 ? [l / (l + r) * 100, t / (t + b) * 100] : null; };
function ctrResult(L = CTR.L, side = CTR.side) {
  if (!L) return null;
  const sh = ctrShares(L); if (!sh) return { bad: true };
  // Cristal (e-card) : la gauche et le bas sont plus larges par design, le haut et la droite ont la même bordure.
  // On compare donc haut ↔ droite et gauche ↔ bas, en pixels (les deux sens n'ont pas la même échelle en %).
  if (side === 'recto' && CTR.type === 'ecard') {
    const asp = CTR.asp || 0.72, l = (L[1] - L[0]) * asp, r = (L[3] - L[2]) * asp, t = L[5] - L[4], b = L[7] - L[6];
    const lr = Math.round(t / (t + r) * 100), tb = Math.round(l / (l + b) * 100), worst = Math.max(lr, 100 - lr, tb, 100 - tb);
    return { lr, tb, worst, psa: (PSA_CTR.find(([, f]) => worst <= f) || [1])[0], ref: false, ecard: true, labs: ['Haut / Droite', 'Gauche / Bas'] };
  }
  let [lr, tb] = sh.map(Math.round);
  // Comparaison avec l'image officielle : on ne compte que l'écart avec une carte parfaitement centrée
  // Bande plus large en bas par dessin (type « bande ») : la comparaison avec l'image officielle se fait toute seule
  if (side === 'recto' && CTR.type === 'bande' && CTR.key && !(CTR.ref && CTR.ref.key === CTR.key)) ctrRefAuto();
  const ref = side === 'recto' && CTR.ref && CTR.ref.on && CTR.ref.key === CTR.key && CTR.ref.sh;
  if (ref) { lr = Math.round(Math.max(1, Math.min(99, 50 + sh[0] - ref[0]))); tb = Math.round(Math.max(1, Math.min(99, 50 + sh[1] - ref[1]))); }
  const worst = Math.max(lr, 100 - lr, tb, 100 - tb), back = side === 'verso';
  const psa = (PSA_CTR.find(([, f, v]) => worst <= (back ? v : f)) || [1])[0];
  return { lr, tb, worst, psa, ref: !!ref, labs: ['Gauche / Droite', 'Haut / Bas'] };
}
// Image officielle de la carte, mesurée exactement comme une photo redressée (même marge, même méthode)
async function ctrRefMeasure(c) {
  await imagesPretes();
  const order = PKM ? imgOrder(c, prefLang(c)).filter(l => l[0] !== '@') : ['x']; // jamais l'image d'un autre set : ses marges ne sont pas celles de cette carte
  for (const l of order) {
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = imgUrl(c, l, 'high'); });
      const W = img.naturalWidth, H = img.naturalHeight, m = 0.06, cw = Math.round(W * (1 + 2 * m)), ch = Math.round(H + 2 * m * W);
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
      g.fillStyle = '#2a2b2a'; g.fillRect(0, 0, cw, ch); g.drawImage(img, m * W, m * W);
      const im2 = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = cv.toDataURL('image/jpeg', 0.92); });
      const L = ctrDetect(im2, { x: m / (1 + 2 * m) * 100, y: m * W / ch * 100 }), sh = ctrShares(L);
      if (sh) return sh;
    } catch (e) {}
  }
  return null;
}
function ctrRefAuto() {
  const key = CTR.key, c = BYKEY.get(key); if (!c) return; CTR.ref = { key, wait: true };
  ctrRefMeasure(c).then(sh => { if (CTR.key !== key || !CTR.ref || CTR.ref.key !== key || !CTR.ref.wait) return; CTR.ref = sh ? { key, sh, on: true } : { key, err: true }; if (['centrage', 'ma-carte', 'scanner', 'a-grader'].includes(parseHash().parts[0])) render(); });
}
function ctrRef() {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || CTR.side !== 'recto' || CTR.type === 'ecard') return '';
  const R = CTR.ref && CTR.ref.key === CTR.key ? CTR.ref : null;
  if (R && R.wait) return `<div class="small" style="text-align:center">${F('Mesure de l’image officielle…')}</div>`;
  if (R && R.on && R.sh) return `<div class="small" style="text-align:center">${F('Comparée à l’image officielle ({0} · {1}) : seul l’écart compte.', Math.round(R.sh[0]) + '/' + Math.round(100 - R.sh[0]), Math.round(R.sh[1]) + '/' + Math.round(100 - R.sh[1]))} <button class="linkbtn" data-act="ctrref" data-v="0">${F('Mesure brute')}</button></div>`;
  if (R && R.err) return `<div class="small" style="text-align:center">${F('Image officielle indisponible pour cette carte.')}</div>`;
  // Bouton retiré le 28/12/2026 : inutile sur une carte classique, et faux sur les vieux sets (images officielles rognées).
  // Il reste aux cartes dont la bande du bas est plus large par dessin, comparées toutes seules, pour revenir après « Mesure brute ».
  return CTR.type !== 'bande' ? '' : `<button class="btn small" data-act="ctrref" data-v="1" style="align-self:center">${F('Comparer à l’image officielle')}</button>`;
}
// Navigateur intégré de Facebook, Instagram, Messenger ou TikTok (lien ouvert depuis un post) : l'appareil photo
// et le choix de fichier y sont souvent bloqués. On le dit, avec un bouton pour ouvrir le vrai navigateur sur Android.
function appIntegree() {
  const ua = navigator.userAgent || '';
  return /Instagram/i.test(ua) ? 'Instagram' : /FBAN\/Messenger|MessengerForiOS|Orca-Android/i.test(ua) ? 'Messenger' : /FBAN|FBAV|FB_IAB|FBIOS/.test(ua) ? 'Facebook' : /musical_ly|BytedanceWebview|TikTok/i.test(ua) ? 'TikTok' : '';
}
function ctrNavIntegre() {
  const app0 = appIntegree(); if (!app0) return '';
  const android = /Android/i.test(navigator.userAgent), host = location.host || 'callitcards.com', url = `https://${host}/?ouvrir=centrage`;
  const intent = `intent://${host}/?ouvrir=centrage#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  return `<div class="note">${F('Tu es dans le navigateur de {0} : il bloque souvent l’appareil photo.', app0)} ${android ? `<a class="btn small primary" href="${intent}" style="margin-top:6px">${F('Ouvrir dans le navigateur')}</a>` : F('Touche ••• en haut à droite, puis « Ouvrir dans le navigateur ».')}</div>`;
}
/* On repart de zéro : photos des deux faces, contours, analyse. Pour une autre carte, ou une nouvelle analyse lancée depuis le
   scan : sans ça, le verso d'avant revenait dans la nouvelle analyse (vu le 28/11/2026 sur le Dracaufeu de Blaine).
   redresse.js écoute l'évènement pour oublier aussi ses calages et la sauvegarde sur l'appareil. */
function ctrRepart() {
  CTR._t = 'cls'; CTR.tm = ''; CTR.prob = ''; CTR.rev = ''; // le type choisi pour la carte d'avant (e-Card…) ne passe pas à la suivante (4/12/2026)
  CTR.gardeVu = false; CTR.itemId = null; CTR.sauve = null; CTR.img = null; CTR.L = null; CTR.sel = 0; CTR.ia = null; CTR.faces = {}; CTR.side = 'recto'; CTR.okd.clear();
  document.dispatchEvent(new Event('callit-ctr-repart'));
}
/* La carte est reconnue (ou choisie) après la photo : si son type change (e-Card : gauche et bas plus larges), les traits verts
   du recto sont replacés pour ce type, comme si on l'avait choisi à la main (4/12/2026 : « ça s'adaptait pas tout le temps »). */
// Traits posés par l'appli, par photo : la carte reconnue après coup ne remplace que ceux-là, jamais un trait déplacé ou
// validé par la personne pendant la lecture (26/12/2026)
const ctrAuto = (src, L) => { (CTR.auto = CTR.auto || new Map()).set(src, L.join()); if (window.CallItOr) CallItOr.suite(); };
const ctrTouche = (src, L) => !!((CTR.vu && CTR.vu.has(src)) || (CTR.auto && CTR.auto.has(src) && CTR.auto.get(src) !== L.join()));
// Type commun à toutes les cartes proposées (« Laquelle est-ce ? ») : la mesure n'attend pas que la personne choisisse
function ctrTypeProbable(l) {
  const t = c => { const f = finitionCarte(c); return f ? [f.ecard, f.rgb, f.bande].map(Boolean).join() : ''; }, L = (l || []).slice(0, 5);
  if (!L.length || !t(L[0])) return '';
  // Toutes du même type, ou les deux premières le même Pokémon dans deux éditions du même type (Boustiflor Aquapolis 42 et H30)
  return L.every(c => t(c) === t(L[0])) || (L[1] && L[0].dex && L[0].dex === L[1].dex && t(L[1]) === t(L[0])) ? L[0].key : '';
}
function ctrAdapteType(avant) {
  if (window.CallItOr) CallItOr.suite(); // carte dorée : traits posés d'après son image officielle (centrage-or.js)
  if (CTR.type === avant) return;
  const lit = src => (CTR.img === src ? CTR.L : ((CTR.faces.recto || {}).img === src ? CTR.faces.recto.L : null));
  const redo = src => { const img = new Image(); img.onload = () => {
    const L = lit(src), touche = !!L && ctrTouche(src, L);
    // 29/12/2026 (Lugia mesurée avant d'être reconnue : « c'est pas le bon truc… qu'on fasse valider après ») : dans le
    // parcours du Scanner, les traits verts sont replacés pour ce type même s'ils avaient été réglés, et le recto est à valider de
    // nouveau ; « Garder mes traits » les rend. Ailleurs (page de l'analyse…), un trait réglé à la main reste.
    const ici = CTR.scan && ['ecard', 'rgb', 'bande', 'full'].includes(CTR.type) && /^#\/(centrage|scanner)/.test(ADR.hash);
    if (!L || (touche && !ici)) { ctrRendDoux(); return; } // photo changée, ou traits réglés entre-temps
    const miens = L.slice();
    try { const N = ctrDetect(img, { x: L[0], y: L[4], bords: CTR.type === 'rgb' ? null : L }), n = L.map((v, i) => [1, 2, 5, 6].includes(i) || (CTR.type === 'rgb' && !CTR.okd.has(src)) ? N[i] : v); if (CTR.img === src) CTR.L = n; else CTR.faces.recto.L = n; ctrAuto(src, n);
      if (ici && /^#\/centrage/.test(ADR.hash)) {
        if (touche) { CTR.okd.delete(src); if (CTR.vu) CTR.vu.delete(src); }
        const c = BYKEY.get(CTR.key), nom = c ? cardName(c) : '', dit = nom ? F('{0} : bordures différentes, vérifie les traits verts.', nom) : F('Bordures différentes sur cette carte, vérifie les traits verts.');
        if (touche) toastAction(dit, F('Garder mes traits'), () => { if (CTR.img === src) CTR.L = miens; else if ((CTR.faces.recto || {}).img === src) CTR.faces.recto.L = miens; ctrAuto(src, n); render(); }, 9000); else toast(dit);
      } } catch (e) { /* traits gardés */ } ctrRendDoux(); }; img.src = src; }; // Mew RGB : le bord de la carte est repris aussi
  const src = CTR.side === 'recto' ? CTR.img : (CTR.faces.recto || {}).img;
  if (src && lit(src)) redo(src);
}
// Redessiner sans gêner : dans le parcours du Scanner, jamais sous un doigt posé ni pendant le calage (scanner-carte.js)
function ctrRendDoux() { if (CTR.scan && window.CallItScanner && CallItScanner.rendDoux) CallItScanner.rendDoux(); else render(); }
/* « Mesurer le centrage » : la photo d'abord, puis la carte reconnue toute seule (la reconnaissance gratuite du scan) et
   « C'est bien elle ? ». Le type (e-Card…) vient alors de la carte ; il n'est demandé que si la carte n'est pas trouvée
   (16/12/2026 : « il prend la photo, on la reconnaît, on lui demande si c'est bien elle, et après go »). */
// Photo choisie (16/12/2026, « le mot d'ordre est fluidité ») : l'écran suivant s'affiche tout de suite, avec la photo et un
// trait qui bouge ; le repérage des coins puis la recherche de la carte, qui occupent l'appli près d'une seconde, ne partent
// qu'ensuite. Rien n'est figé à l'œil : ce qui bouge à ce moment-là ne dépend pas de ces calculs.
// « Lecture de la carte… » : un pourcentage et une jauge qui avancent (16/12/2026 : la barre qui allait et venait
// ne plaisait pas, « un % qui évolue »). Vite jusqu'à 80 %, puis lentement jusqu'à 99 % : la carte arrive en général avant.
// Tout est en transform confié au navigateur : ça continue d'avancer pendant que l'appli cherche la carte, et l'écran
// peut être redessiné sans que le compte reparte de zéro (il reprend à l'instant où il en était).
const ctrChiffres = n => { let h = ''; for (let i = 0; i <= n; i++) h += '<b>' + (n > 9 ? i % 10 : i) + '</b>'; return h; };
const CTR_LECT = { rapide: 1800, total: 9000 };
// La même jauge pour toutes les lectures de carte (Scanner, Ma carte, résultat du scan) : 16/12/2026, « animation
// horrible de la recherche de la carte » = l'ancienne barre suivait la lecture, repartait à zéro à « Lecture de plus près »
// et pouvait reculer. Elle avance maintenant à l'heure, depuis le début de cette lecture (scanState.lectT0).
const lectJauge = () => `<div class="ctr-lect-l"><div class="ctr-jauge"><span></span></div><span class="ctr-pc" aria-hidden="true"><i class="d"><s>${ctrChiffres(9)}</s></i><i class="u"><s>${ctrChiffres(99)}</s></i> %</span></div>`;
window.lectJauge = lectJauge;
function lectAnime(g, H) {
  if (!H || !g || !g.animate || g.dataset.ok) return;
  g.dataset.ok = '1'; if (!H.lectT0) H.lectT0 = performance.now();
  const box = g.closest('.ctr-lect-l') || document, { rapide, total } = CTR_LECT, quand = n => (n <= 80 ? n / 80 * rapide : rapide + (n - 80) / 19 * (total - rapide)) / total;
  const opt = { duration: total, fill: 'both' }, pas = [], diz = [];
  for (let n = 0; n <= 99; n++) { pas.push({ transform: `translateY(${-n}em)`, offset: quand(n), easing: 'steps(1, end)' }); if (n % 10 === 0) diz.push({ transform: `translateY(${-n / 10}em)`, offset: quand(n), easing: 'steps(1, end)' }); }
  pas.push({ transform: 'translateY(-99em)', offset: 1 }); diz.push({ transform: 'translateY(-9em)', offset: 1 });
  const u = box.querySelector('.ctr-pc .u s'), d = box.querySelector('.ctr-pc .d s');
  const anims = [g.animate([{ transform: 'scaleX(0)', offset: 0 }, { transform: 'scaleX(.8)', offset: rapide / total }, { transform: 'scaleX(.99)', offset: 1 }], opt)];
  if (u) anims.push(u.animate(pas, opt)); if (d) anims.push(d.animate(diz, opt));
  const t = performance.now() - H.lectT0; anims.forEach(a => { a.currentTime = t; });
}
window.ctrLectAnime = () => lectAnime(document.querySelector('.ctr-qui-grand .ctr-jauge > span'), CTR.rec); // « C'est bien elle ? » (redresse.js)
// Toute autre jauge de lecture qui apparaît part à l'heure de sa lecture
new MutationObserver(() => {
  document.querySelectorAll('.lect-scan .ctr-jauge > span:not([data-ok])').forEach(g => lectAnime(g, scanState));
}).observe(document.documentElement, { childList: true, subtree: true });
function ctrPhoto(file) {
  const tot = ctrReconnaitPrepare(file);
  if (!tot) { ctrLoad(file); if (CTR.key && CTR.side === 'recto' && !CTR.scan && window.CallItScanner) CallItScanner.langueDe(file, null); return; }
  render(); if (window.CallItRedresse && CallItRedresse.entreQuestion) CallItRedresse.entreQuestion();
  setTimeout(() => { ctrLoad(file); setTimeout(() => ctrReconnait(file, tot), 0); }, 90);
}
// Dit si la carte de cette photo sera cherchée, et prépare l'écran d'attente
function ctrReconnaitPrepare(file) {
  if (CTR.scan || CTR.mode === 'analyser' || CTR.side !== 'recto' || typeof runScan !== 'function') return null;
  if (ADR.hash.replace(/^#\/?/, '').split(/[/?]/)[0] !== 'centrage') return null;
  if (/[?&]carte=/.test(ADR.hash)) return null; // carte donnée par la fiche (dans l'adresse) : rien à reconnaître
  CTR.key = ''; CTR.prob = ''; CTR.ref = null; CTR.recCle = false; CTR.first = false; CTR.rev = ''; CTR.lang = ''; CTR.ed1Vu = ''; // la langue et l'édition de la carte d'avant ne passent pas à celle-ci
  return CTR.rec = { etat: 'lecture', debut: true, file, src: URL.createObjectURL(file) };
}
async function ctrReconnait(file, R) {
  if (!R || CTR.rec !== R) return;
  try { await runScan(file, { reste: true }); } catch (e) { /* pas reconnue : on la cherchera par son nom */ }
  if (CTR.rec !== R) return;
  // Carte reconnue pour de bon : plus de « C'est bien elle ? Oui / Non » (17/12/2026, test avec 6 profils) ; « Ce n'est pas elle ? » reste sous son nom
  const st = typeof scanState !== 'undefined' ? scanState : null, x = st && st.sure && st.results && st.results[0];
  if (x && x.key && !CTR.key) { const av = CTR.type; CTR.key = x.key; CTR.ref = null; CTR.recCle = true; ctrAdapteType(av); }
  ctrExemplaireLu();
  R.etat = 'fini'; render(); if (!CTR.key) window.scrollTo(0, 0);
}
// Carte trouvée ou choisie sur « Mesurer le centrage » : la langue et le tampon « Edition 1 » lus sur la photo sont cochés, comme au
// Scanner (28/12/2026 : « la langue identifiée devrait être sélectionnée »)
function ctrExemplaireLu() { if (CTR.key && CTR.rec && CTR.rec.file && window.CallItScanner) CallItScanner.langueDe(CTR.rec.file, scanState); }
function ctrQui(avantCalage) {
  const R = CTR.rec; if (!R || R.sans || CTR.key || CTR.side !== 'recto' || (!CTR.img && !avantCalage)) return '';
  const ph = `<img class="mc-art ctr-qui-ph" src="${esc(R.src || ctrSrc(CTR.img))}" alt="">`;
  const st = typeof scanState !== 'undefined' ? scanState : null;
  if (R.etat === 'lecture') return `<div class="panel ctr-qui${avantCalage ? ' ctr-qui-grand' : ''}"><div class="mc-row">${ph}<div class="stack" style="gap:8px;flex:1;min-width:0"><b>${F('Lecture de la carte…')}</b>${lectJauge()}</div></div></div>`;
  const res = (st && st.results ? st.results : []).filter(x => x && x.key).slice(0, 7), x = res[0];
  const tuile = y => `<button type="button" class="mc-tile" data-act="ctrqui" data-key="${esc(y.key)}"><span class="mc-art">${cimg(y)}</span><b>${esc(cardName(y))}</b><span class="small">${esc(setName(y.set))} · ${numScan(y)}</span></button>`;
  if (x && !R.non) return `<div class="panel ctr-qui${avantCalage ? ' ctr-qui-grand' : ''}"><div class="mc-row">${ph}<span class="mc-art">${cimg(x)}</span><div class="stack" style="gap:3px;min-width:0"><b>${esc(cardName(x))}</b><span class="small">${esc(setName(x.set))} · ${numScan(x)}</span>
    <div class="row ctr-qui-q" style="gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><span>${F('C’est bien elle ?')}</span><button type="button" class="btn small primary" data-act="ctrqui" data-key="${esc(x.key)}">${F('Oui')}</button><button type="button" class="btn small" data-act="ctrquinon">${F('Non')}</button></div></div></div></div>`;
  const autres = res.slice(x && R.non ? 1 : 0, 7);
  return `<div class="panel ctr-qui stack" style="gap:10px"><b>${F(autres.length ? 'Laquelle est-ce ?' : 'Quelle carte ?')}</b>${autres.length ? `<div class="mc-tiles">${autres.map(tuile).join('')}</div>` : ''}
    <input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div>
    <button type="button" class="linkbtn" data-act="ctrquisans" style="align-self:flex-start">${F('Je ne la trouve pas')}</button></div>`;
}
// La question se pose juste après la photo, avant « Caler la carte » (16/12/2026 : « pourquoi valider c'est bien elle
// après avoir fait les bords ? ») : redresse.js affiche cet écran à la place du calage tant qu'elle n'a pas de réponse.
window.ctrDemandeEcran = () => { const h = ctrQui(true); return h ? `<div class="top top-start">${backBtn()}<h1 class="title">${F('Mesurer le centrage')}</h1></div><div class="pad stack">${h}</div>` : ''; };
// Carte donnée par l'adresse (#/centrage?carte=…) : la photo de la carte d'avant s'en va ; une photo encore sans carte prend celle-ci
function ctrCarteAdresse(params) {
  const key = params.get('carte') || ''; if (!key || key === CTR.key) return;
  if (CTR.key) ctrRepart(); CTR.first = false; CTR.lang = ''; CTR.key = key;
}
const ctrPage = (h, fini) => `<div class="top top-start">${backBtn()}<h1 class="title">${F('Mesurer le centrage')}</h1></div>
  <div class="pad stack${fini ? ' ctr-fini' : ''}" style="gap:12px">${h}</div>${tabs('')}`;
/* #/centrage, sauf le réglage des traits et le résultat du Scanner (centrage-verifier.js) : la question « C'est bien elle ? », la mesure
   validée de « Mesurer le centrage », la photo à prendre, et la page de l'Analyse d'une carte déjà lue. */
function viewCentrage(params) {
  const v = window.CallItVerifier && CallItVerifier.vue(params); if (v) return v;
  if (CTR.rec && CTR.rec.debut && !CTR.rec.sans && CTR.mode !== 'analyser') { const q = window.ctrDemandeEcran(); if (q) return q; } // photo choisie : la suite tout de suite
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null;
  const res = ctrResult(), okd = CTR.img && CTR.okd.has(CTR.img);
  if (ctrCourt(res, okd)) return viewCentrageCourt(c, sc, res);
  const question = ctrQui(); if (question) return ctrPage(question); // seule à l'écran
  const aucune = !CTR.img && !Object.values(CTR.faces).some(f => f && f.img); // pas encore de photo : la photo, rien d'autre
  const nom = c ? ctrTete(c) : sc ? `<div class="small">${esc([sc.name, sc.sub].filter(Boolean).join(' · '))}</div>` : '';
  const faces = aucune || (c && CTR.side === 'recto' && !(CTR.faces.verso && CTR.faces.verso.img)) ? '' : `<div class="face" role="group" aria-label="${F('Face de la carte')}" style="align-self:flex-start">${[['recto', 'Avant'], ['verso', 'Arrière']].map(([k, l]) => { const done = k === CTR.side ? CTR.L : (CTR.faces[k] || {}).L; return `<button data-act="ctrside" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}${done ? ' ✓' : ''}</button>`; }).join('')}</div>`;
  // Mesure validée : l'image du résultat d'abord, le reste à côté (30/12/2026 : « l'image est en dessous du résultat »)
  if (okd && res && !res.bad) return ctrPage(`${ctrImageResultat(true)}<div class="stack" style="gap:12px">${nom}${faces}${mesaDeja() || (window.ctrBlocUsure ? ctrBlocUsure(`<a class="btn primary" href="#/analyse${CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''}">${F('Analyse complète')}</a>`) : '')}
    <div class="panel stack" data-reveal="ctr-${CTR.side}" style="gap:6px">${ctrRef()}${ctrReserves()}${ctrSuite2()}${ctrComment()}<details class="ctr-seuils"><summary>${F('Seuils officiels pour un 10')}</summary><p class="small">${F('Seuils officiels pour un 10 : PSA et CGC 55/45 à l’avant et 75/25 à l’arrière ; Beckett 50/50 à l’avant et 55/45 à l’arrière ; TAG 55/45 à l’avant et 65/35 à l’arrière. Black Label : 10 partout, donc 50/50 à l’avant. Une photo se mesure à 1 ou 2 points près, et le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</p></details></div></div>`, true);
  return ctrPage(`${nom}${faces}${aucune || (CTR.rec && !CTR.rec.sans) ? '' : ctrType()}${ctrNavIntegre()}
    <div class="row ctr-actions" style="gap:8px;flex-wrap:wrap"><label class="btn small primary">${icon('camera', 16)} ${F('Prendre une photo')}<input type="file" accept="image/*" capture="environment" class="sr" id="ctrfile"></label><label class="btn small">${F('Choisir dans la galerie')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label></div>
    ${window.CallItAidePhoto ? CallItAidePhoto.bloc() : ''}`);
}
// Les deux traits de chaque côté de la carte (écran des traits : centrage-verifier.js)
const CTR_SIDE = { l: [0, 1], r: [3, 2], t: [4, 5], b: [7, 6] }; // [bord, cadre]
const ctrSideOf = i => Object.keys(CTR_SIDE).find(k => CTR_SIDE[k].includes(i));
// Type de carte (recto) : la mesure se fait toujours entre le bord et le cadre imprimé ; seul le repère change
const CTR_TYPES = [['cls', 'Bordure'], ['holo', 'Holo'], ['full', 'Sans bordure'], ['ecard', 'e-Card / cristal']];
const CTR_TYPE_TIP = { ecard: 'Cartes de l’époque e-Card (Expedition, Aquapolis, Skyridge, cristal et leurs rééditions) : la gauche et le bas sont plus larges. On compare donc le haut à la droite, et la gauche au bas.', holo: 'Bordure holo ou dorée : place les traits verts sur le cadre de l’illustration et du texte, pas sur les reflets.', full: 'Sans bordure : les gradeurs jugent à l’œil. Place les traits verts sur la barre du nom et le bas du texte, le résultat reste une indication.' };
// Type choisi : photo déjà mesurée, on replace seulement les traits verts selon lui, à vérifier
function ctrTypeChoisi(v) {
  CTR.type = v; CTR.okd.delete(CTR.img); const y = window.scrollY, montre = () => { render(); window.scrollTo(0, y); };
  if (!CTR.img || !CTR.L) { montre(); return; }
  const img = new Image(); img.onload = () => { try { const o = CTR.L, L = ctrDetect(img, { x: o[0], y: o[4], bords: CTR.type === 'rgb' ? null : o }); CTR.L = o.map((x, i) => [1, 2, 5, 6].includes(i) ? L[i] : x); } catch (e) { /* traits gardés */ } montre(); }; img.src = CTR.img;
}
function ctrType(ailleurs) { // ailleurs : le choix ouvre l'écran des traits
  if (CTR.side !== 'recto') return '';
  return `<div class="stack" style="gap:6px"><div class="small" style="font-weight:600">${F('Type de carte')}</div><div class="chips ctr-types"${ailleurs ? ' data-og-non' : ''} role="group" aria-label="${F('Type de carte')}">${CTR_TYPES.map(([k, l]) => `<button class="chip${CTR.type === k ? ' on' : ''}" data-act="ctrtype" data-v="${k}" aria-pressed="${CTR.type === k}">${F(l)}</button>`).join('')}</div>${CTR_TYPE_TIP[CTR.type] ? `<div class="small">${F(CTR_TYPE_TIP[CTR.type])}</div>` : ''}</div>`;
}
// Réglage fin du trait choisi, avec les deux flèches (appui long : ça avance tout seul)
const ctrNudge = d => {
  if (!CTR.L) return; const i = CTR.sel;
  CTR.L[i] = Math.max(0, Math.min(100, CTR.L[i] + d * 0.05));
  const el = document.querySelector(`#ctrwrap [data-i="${i}"]`); if (el) el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
};
let ctrHold = null, ctrHoldClick = false;
/* Au doigt (30/11/2026, retour d'un testeur : « dès que je défilais, les traits rouges et bleus bougeaient ») :
   un doigt qui passe sur une flèche pour faire défiler la page ne bouge plus le trait. Le pas part au lâcher (appui court)
   ou après 0,4 s d'appui immobile ; si la page défile, le navigateur annule le geste et rien ne bouge. */
let ctrTouchNudge = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-act="ctrnudge"]'); if (!b || !CTR.L) return;
  e.preventDefault(); const d = +b.dataset.v; let n = 0;
  const touch = e.pointerType === 'touch';
  if (!touch) ctrNudge(d);
  ctrTouchNudge = touch ? { id: e.pointerId, d, rep: false } : null;
  ctrHoldClick = true; clearTimeout(ctrHold);
  ctrHold = setTimeout(function rep() { if (ctrTouchNudge) ctrTouchNudge.rep = true; n++; ctrNudge(n > 25 ? d * 4 : d); ctrHold = setTimeout(rep, 55); }, 400);
});
const ctrHoldEnd = e => {
  const t = ctrTouchNudge; ctrTouchNudge = null;
  if (t && e.type === 'pointerup' && e.pointerId === t.id && !t.rep) ctrNudge(t.d);
  if (ctrHold) { clearTimeout(ctrHold); ctrHold = null; ctrSoft(); }
};
document.addEventListener('pointerup', ctrHoldEnd); document.addEventListener('pointercancel', ctrHoldEnd);
// Traits changés : mis à jour sur place quand ils sont à l'écran, avec la loupe et les notes (centrage-verifier.js)
function ctrSoft() {
  if (!CTR.L || !document.getElementById('ctrwrap')) { render(); return; }
  document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => { const i = +el.dataset.i; el.classList.toggle('sel', i === CTR.sel); el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; });
  ctrLoupe();
}
function ctrLoupe() { if (window.CallItVerifier) CallItVerifier.suivre(); }
/* Défiler la page sans bouger les traits (30/11/2026, retour d'un testeur sur téléphone : « dès que je défilais, les traits
   rouges et bleus bougeaient ») : au doigt, un trait du haut ou du bas ne se prend qu'après ce temps posé, en ms ; sinon la page
   défile (centrage-verifier.js, et le cadre de redresse.js). */
const CTR_HOLD = 220;
