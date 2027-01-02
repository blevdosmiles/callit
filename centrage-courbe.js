/* CallIt! · une carte courbée, sur l'écran « Centrage » (02/01/2027) : « c'est le même outil de centrage, y a rien qui change, c'est juste qu'on le rend plus
   précis ». La petite carte, la loupe, le zoom, les languettes et les flèches sont ceux de centrage-verifier.js ; ici, les traits suivent le bord au lieu d'être droits,
   avec cinq repères par côté et l'écart en mm à chacun. Un repère ne se déplace pas seul : le trait bouge d'un bloc, la réglette « Courbure » creuse ou aplatit les bords.
   Une droite ou un arc, jamais de vague, jamais grossi ni posé sur une photo déformée (les deux refusés).
   CTR.L garde, pour un trait courbé, sa position moyenne le long du côté : le centrage, les mm et les notes suivent la courbe sans autre calcul.
   Un premier relevé, retiré le 18/12/2026, se trompait souvent : voir « courbee », qui demande que les deux bords d'en face soient d'accord. */
(function () {
  'use strict';
  if (typeof CTR === 'undefined' || typeof CTR_SIDE === 'undefined') return;
  const T = [0.06, 0.28, 0.5, 0.72, 0.94], R = 1 / (T[4] - T[0]), X = t => (t - 0.5) * 2 * R, R2 = R * R / 3; // points, en part du côté ; X : de -1 à 1 entre les deux bouts
  const BORD = [0, 3, 4, 7];
  const SEUIL = 0.3, MAXI = 1; // mm : courbure à signaler, bout de la réglette
  const face = () => CTR.img && CTR.courbes && CTR.courbes[CTR.img], on = () => !!(CTR.L && face());

  // L'arc d'un trait : a·x² + b·x + c, par les deux bouts et le milieu
  const arc = ({ p }) => ({ a: (p[0] + p[4]) / 2 - p[2], b: (p[4] - p[0]) / 2, c: p[2] });
  function resous(S, Y) { // moindres carrés : S, sommes des puissances de x ; Y, sommes de y·xⁿ
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const M = [[S[4], S[3], S[2]], [S[3], S[2], S[1]], [S[2], S[1], S[0]]], D = det(M), y = [Y[2], Y[1], Y[0]];
    const [a, b, c] = [0, 1, 2].map(j => det(M.map((l, i) => l.map((v, n) => n === j ? y[i] : v))) / D); return { a, b, c };
  }
  const val = (A, t) => { const x = X(t); return A.a * x * x + A.b * x + A.c; }, moyenne = A => A.c + A.a * R2;
  // Les points au quart se posent toujours sur l'arc
  const pose = o => { const A = arc(o); [1, 3].forEach(k => { o.p[k] = val(A, T[k]); }); return A; };
  function trait(i, o = face()[i], L = CTR.L) { // un trait déplacé d'ailleurs (annulation, type de carte) emporte son arc
    const e = L[i] - moyenne(arc(o)); if (Math.abs(e) > 1e-6) o.p = o.p.map(v => v + e); return o;
  }

  // La taille de la carte sur la photo, pour dire les écarts en mm
  const taille = () => { const m = String((typeof GI === 'object' && GI && GI.size) || '').match(/([\d,.]+)\s*×\s*([\d,.]+)/); return m ? m.slice(1).map(x => parseFloat(x.replace(',', '.'))) : [63, 88]; };
  const mm = i => { const L = CTR.L, v = i < 4, s = taille(); return v ? s[0] / (L[3] - L[0]) : s[1] / (L[7] - L[4]); };
  // Creux du bord vers l'intérieur de la carte, en mm (négatif : bombé vers l'extérieur)
  const creux = i => { const o = trait(i), A = arc(o); return -A.a * mm(i) * (i === 0 || i === 4 ? 1 : -1); };
  /* Courbée : les deux bords d'en face creusés, ou bombés, ensemble. Un seul côté ne suffit pas (un doigt, une ombre, un coin relevé) ; c'est ce qui manquait au
     relevé de novembre, avec ses fausses alertes. c : creux des 4 bords [gauche, droite, haut, bas] en mm, null si illisible. */
  function courbee(c) {
    const p = (a, b) => a == null || b == null || a * b <= 0 || Math.min(Math.abs(a), Math.abs(b)) < SEUIL * 0.6 || Math.abs(a + b) / 2 < SEUIL ? 0 : (a + b) / 2;
    const v = p(c[0], c[1]), h = p(c[2], c[3]); return Math.abs(v) >= Math.abs(h) ? v : h;
  }
  /* La réglette : la courbure des deux bords d'en face, en mm, 0 au centre (« un peu vers la gauche, un peu vers la droite »). À gauche les bords rentrent, à droite ils
     ressortent. Les bouts ne bougent pas, seul le milieu ; le cadre, imprimé sur la même carte, prend la même courbe. */
  const AXES = new Map(); // photo : les deux bords qui se courbent le plus, et si la carte est signalée
  const axe = () => { if (!AXES.has(CTR.img)) { const c = BORD.map(creux), d = courbee(c), v = Math.abs(c[0] + c[1]), h = Math.abs(c[2] + c[3]); AXES.set(CTR.img, { b: v >= h ? [0, 3] : [4, 7], avis: !!d, travers: Math.abs(tourne(pentes())) / DEG * taille()[1] >= PENCHE }); AXES.get(CTR.img).penche = AXES.get(CTR.img).travers; } return AXES.get(CTR.img); };
  const courbure = () => { const { b } = axe(); return -(creux(b[0]) + creux(b[1])) / 2; };
  function creuse(m) {
    const d = courbure() - m; axe().b.forEach(b => { const k = d / mm(b) * (b === 0 || b === 4 ? 1 : -1); [b, b < 2 || b === 4 ? b + 1 : b - 1].forEach(i => { const o = trait(i); o.p[2] += k; CTR.L[i] = moyenne(pose(o)); }); });
  }
  /* Imprimée (ou coupée) de travers (02/01/2027, sa question) : tout le dessin a tourné, les quatre côtés du cadre penchent donc du même angle, dans le même sens, par
     rapport au bord de la carte. Un côté mal lu penche seul. p : pente du cadre moins celle du bord, en mm, [gauche, droite, haut, bas], null si pas lu ; rend l'angle en degrés, 0 sinon.
     Banc du 02/01/2027, 62 photos : 2 cartes, 0,2 et 0,4 degré ; les autres côtés penchent de 0,1 mm en général, chacun dans son sens. */
  const CADRES = [[1, 0], [2, 3], [5, 4], [6, 7]], DEG = 180 / Math.PI;
  const pente = (a, v) => a / DEG * taille()[v ? 1 : 0] / 2 / R * (v ? -1 : 1); // un angle, en pente d'un trait (mm, du milieu au bout) ; v : trait vertical
  function tourne(p) {
    const t = p.map((v, k) => v == null ? null : v / pente(1, k < 2)).filter(v => v != null); if (t.length < 3) return 0;
    const s = Math.sign(t.reduce((a, b) => a + b, 0)), bons = t.filter(v => v * s >= 0.1); if (bons.length < 3 || t.some(v => v * s < 0)) return 0;
    return Math.max(...bons) - Math.min(...bons) <= 0.35 ? bons.reduce((a, b) => a + b, 0) / bons.length : 0;
  }
  /* Un cadre de travers reste droit, il penche : la barre devient alors « Inclinaison » et fait pivoter les quatre côtés d'un bloc, autour de leur milieu. Le centrage, lui, ne
     change pas. En mm : ce qu'une bordure gagne ou perd du haut au bas, positif quand le dessin penche vers la droite. Moins de 0,4 mm : on ne dit rien. */
  const PENCHE = 0.4, pentes = () => CADRES.map(([c, b]) => arc(trait(c)).b * mm(c) - arc(trait(b)).b * mm(b));
  const inclinaison = () => pentes().reduce((t, p, k) => t + p / pente(1, k < 2), 0) / 4 / DEG * taille()[1];
  function incline(m) { const d = (m - inclinaison()) / taille()[1] * DEG; CADRES.forEach(([c], k) => { const o = trait(c), e = pente(d, k < 2) / mm(c); o.p = o.p.map((v, n) => v + e * X(T[n])); }); }
  const nb = m => (m < -0.049 ? '−' : '') + Math.abs(m).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mm';
  /* Le papier gonfle à l'humidité, pas la couche brillante du devant : trop humide, l'avant se creuse ; trop sèche, il se bombe (hypebeast 2022, pokefolio, starcitygames 2021).
     Un milieu plus loin de l'appareil rapetisse, les bords rentrent ; plus près, ils ressortent. Vue de dos, c'est l'inverse. Un pli donne la même chose : on ne tranche pas. */
  const cause = c => (c < 0) === (CTR.side !== 'verso') ? F('Carte peut-être trop humide, ou pliée') : F('Carte peut-être trop sèche, ou pliée');
  function regle(d) { // mise à jour sur place : refaite, elle échapperait au doigt
    if (!d.querySelector('input')) d.innerHTML = `<div class="vc-barre"><button type="button" class="vc-sens"></button><input type="range" min="-${MAXI}" max="${MAXI}" step="0.05"><b class="num"></b></div><span class="vc-avis" role="status"><b></b><span></span></span>`;
    const pn = axe().penche, c = pn ? inclinaison() : courbure(), nom = d.querySelector('.vc-sens'), dit = pn ? F('Inclinaison') : F('Courbure'); if (nom.textContent !== dit) { nom.textContent = dit; d.querySelector('input').setAttribute('aria-label', dit); }
    const i = d.querySelector('input'), m = Math.max(MAXI, Math.ceil(Math.abs(c))), p = 50 + c / m * 50; i.max = m; i.min = -m; if (Math.abs(i.value - c) > 0.03) i.value = c;
    i.style.setProperty('--a', Math.min(50, p) + '%'); i.style.setProperty('--b', Math.max(50, p) + '%'); i.setAttribute('aria-valuetext', nb(c)); d.querySelector('.num').textContent = nb(c);
    const a = d.querySelector('.vc-avis'), x = pn ? [F('Impression ou coupe de travers'), F('{0} d’écart du haut au bas', nb(Math.abs(c)))] : [cause(c), F('Refais la photo sous une plaque de verre.')]; const A = axe(); a.hidden = !A.travers && !A.avis; a.style.visibility = (pn ? A.travers : A.avis) && Math.abs(c) >= (pn ? PENCHE : SEUIL) - 0.01 ? '' : 'hidden'; x.forEach((v, k) => { if (a.children[k].textContent !== v) a.children[k].textContent = v; }); // sa place est gardée tant que la réglette bouge
  }
  // Toucher « Courbure » passe à « Inclinaison », et retour : pour pencher le cadre soi-même quand l'appli ne l'a pas vu
  document.addEventListener('click', e => { if (!on() || !e.target.closest || !e.target.closest('.vc-sens')) return; const A = axe(); A.penche = !A.penche; ctrSoft(); });
  document.addEventListener('input', e => { if (!on() || !e.target.closest || !e.target.closest('.vc-barre')) return; (axe().penche ? incline : creuse)(+e.target.value); ctrSoft(); });

  /* ---------- Les points posés par l'appli (02/01/2027 : « c'est surtout nous qui plaçons les points ») ----------
     Chaque bord est lu en 48 tranches. Dans chacune, les 3 sauts de couleur les plus francs à moins de 1,3 mm du trait ; l'arc gardé est celui sur lequel
     le plus de tranches tombent d'accord : un reflet, un doigt ou une ombre n'en trompent que quelques-unes. Un côté illisible rend null, jamais une supposition. */
  const N = 48;
  function bordLu(S, i, L, pmm, a0, max = 9) { // max : écart permis au trait (mm)
    const v = i < 4, lim = v ? S.w : S.h, o = L[i] / 100 * lim, [n0, n1] = (v ? [L[4], L[7]] : [L[0], L[3]]).map(x => x / 100 * (v ? S.h : S.w)), K = Math.round(1.3 * pmm), g = Math.max(2, Math.round(0.16 * pmm)), C = [];
    for (let j = 0; j < N; j++) {
      const t = 0.06 + 0.88 * j / (N - 1), m = Math.round(n0 + t * (n1 - n0)), e = Math.max(3, Math.round((n1 - n0) * 0.008)), P = [];
      for (let k = -K - 2 * g; k <= K + 2 * g; k++) { const q = Math.round(o) + k; if (q < 0 || q >= lim) { P.push(null); continue; } const c = [0, 0, 0]; let n = 0; for (let u = m - e; u <= m + e; u++) { if (u < 0 || u >= (v ? S.h : S.w)) continue; const z = (v ? u * S.w + q : q * S.w + u) * 4; c[0] += S.d[z]; c[1] += S.d[z + 1]; c[2] += S.d[z + 2]; n++; } P.push(n ? c.map(x => x / n) : null); }
      const G = P.map((_, k) => { let d = 0; for (let h = 1; h <= g; h++) { const a = P[k - h], b = P[k + h]; if (!a || !b) return 0; d += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } return d / g; }), l = [];
      for (let k = 1; k < G.length - 1; k++) if (G[k] > 8 && G[k] >= G[k - 1] && G[k] > G[k + 1]) { let s = 0, w = 0; for (let h = -g; h <= g; h++) { const x = Math.max(0, (G[k + h] || 0) - G[k] * 0.5); s += x * h; w += x; } l.push({ u: (k - K - 2 * g + s / w + Math.round(o) - o) / pmm, f: G[k] }); }
      C.push({ x: X(t), P, l: l.filter(p => Math.abs(p.u) <= max).sort((a, b) => b.f - a.f).slice(0, 3) });
    }
    const A = accorde(C, a0); if (!A || (i !== 0 && i !== 3 && i !== 4 && i !== 7)) return A;
    // L'ombre de la carte sur la table : son bord est souvent plus franc que celui de la carte (02/01/2027, dos sur un bureau clair, signalé courbé à tort). Un autre arc net
    // juste derrière, et entre les deux la couleur de la table en plus sombre : le vrai bord, c'est le second
    const s = i === 0 || i === 4 ? 1 : -1, y = (Z, x) => Z.a * x * x + Z.b * x + Z.c, B = accorde(C.map(c => ({ x: c.x, l: c.l.filter(p => s * (p.u - y(A, c.x)) > 0.12) })));
    if (!B || B.n < 0.6) return A;
    const teinte = (Z, d) => { const k = [[], [], []]; C.forEach(c => { const q = c.P[Math.round((y(Z, c.x) + d) * pmm) + K + 2 * g]; if (q) q.forEach((v, n) => k[n].push(v)); }); return k.map(v => v.sort((a, b) => a - b)[v.length >> 1] || 0); };
    const e = s * (B.c - A.c) / 2, T0 = teinte(A, -0.35 * s), O = teinte(A, s * Math.max(0.06, e)), I = teinte(B, 0.35 * s), som = c => c[0] + c[1] + c[2] + 1, ton = (a, b) => a.reduce((m, v, n) => Math.max(m, Math.abs(v / som(a) - b[n] / som(b))), 0), r = som(O) / som(T0);
    return r > 0.2 && r < 0.93 && ton(O, T0) < 0.035 && ton(O, I) > 0.07 ? B : A;
  }
  // L'arc sur lequel le plus de tranches tombent d'accord ; a0 : sa courbe est déjà connue, il reste à le placer
  function accorde(C, a0) {
    const tol = 0.1, pres = (A, c) => { let r = null; for (const p of c.l) { const d = Math.abs(p.u - (A.a * c.x * c.x + A.b * c.x + A.c)); if (d <= tol && (!r || d < r.d)) r = { d, u: p.u, f: p.f }; } return r; };
    let best = null, gr = 7; const al = n => (gr = (gr * 16807) % 2147483647) % n;
    for (let r = 0; r < 500; r++) {
      const p = [al(16), 16 + al(16), 32 + al(16)].map(j => C[j]), q = p.map(c => c.l.length ? c.l[al(c.l.length)].u : null); if (q.includes(null)) continue;
      const [x1, x2, x3] = p.map(c => c.x); if (a0 != null) q[1] = ((q[0] - a0 * x1 * x1) * (x3 - x2) + (q[2] - a0 * x3 * x3) * (x2 - x1)) / (x3 - x1) + a0 * x2 * x2;
      const d1 = (q[1] - q[0]) / (x2 - x1), d2 = (q[2] - q[1]) / (x3 - x2), a = (d2 - d1) / (x3 - x1), b = d1 - a * (x1 + x2), A = { a, b, c: q[0] - a * x1 * x1 - b * x1 }; if (Math.abs(a) > 1.5 || Math.abs(b) > 1) continue;
      let s = 0; for (const c of C) { const z = pres(A, c); if (z) s += Math.min(60, z.f) * (1 - z.d / tol / 2) / 60 + 0.3; } if (!best || s > best.s) best = { s, A };
    }
    if (!best) return null; let A = best.A, B = [];
    for (let r = 0; r < 4; r++) { // ajusté au plus juste sur les tranches d'accord
      B = C.map(c => ({ x: c.x, z: pres(A, c) })).filter(c => c.z); if (B.length < N * 0.5) return null;
      const s = [0, 0, 0, 0, 0], y = [0, 0, 0]; B.forEach(c => { for (let n = 0; n < 5; n++) s[n] += c.x ** n; for (let n = 0; n < 3; n++) y[n] += (c.z.u - (a0 || 0) * c.x * c.x) * c.x ** n; });
      if (a0 == null) A = resous(s, y); else { const D = s[0] * s[2] - s[1] * s[1]; A = { a: a0, b: (s[0] * y[1] - s[1] * y[0]) / D, c: (s[2] * y[0] - s[1] * y[1]) / D }; }
    }
    return { ...A, n: B.length / N, r: Math.sqrt(B.reduce((s, c) => s + (c.z.u - (A.a * c.x * c.x + A.b * c.x + A.c)) ** 2, 0) / B.length) }; // en mm, depuis le trait
  }
  function pixels(im) { const w = Math.min(1300, im.naturalWidth || im.width), h = Math.round((im.naturalHeight || im.height) * w / (im.naturalWidth || im.width)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); return { w, h, d: g.getImageData(0, 0, w, h).data }; }
  // Ce que l'appli propose pour cette photo : les arcs des 8 traits, et la courbure si les bords d'en face la confirment
  function propose(im, L, max) {
    const R = lit(im, L, max), s = taille(), m = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i < 4 ? (L[3] - L[0]) / s[0] : (L[7] - L[4]) / s[1]);
    const sur = i => R[i] && R[i].n >= 0.85 && R[i].r <= 0.05 && Math.abs(R[i].c) <= 0.7 ? R[i] : null, bord = i => i < 4 ? (i < 2 ? 0 : 3) : i < 6 ? 4 : 7;
    const tr = tourne(CADRES.map(([c, b]) => R[c] && R[c].n >= 0.7 && sur(b) ? R[c].b - R[b].b : null)), pen = i => pente(tr, i < 4); // carte imprimée de travers : ses cadres penchent pour de vrai
    const arcs = L.map((u, i) => { const b = sur(bord(i)); let r = R[i]; if (i !== bord(i)) { // le cadre : lu s'il suit le bord, sinon il en prend la courbe (texte ou dessin qui débordent)
      if (!r || r.n < 0.6 || Math.abs(r.c) > 0.5 || !b || Math.abs(r.b - b.b - pen(i)) > 0.25) r = b && { a: b.a, b: b.b + pen(i), c: -b.a * R2 }; } else r = b;
      return { p: T.map(t => u + (r ? (r.a * X(t) ** 2 + r.b * X(t) + r.c) * m[i] : 0)) }; });
    const b = BORD.map(i => !!sur(i));
    return { arcs, ok: (b[0] && b[1]) || (b[2] && b[3]), c: courbee([0, 3, 4, 7].map(i => { const r = sur(i); return r ? r.a * (i === 0 || i === 4 ? -1 : 1) : null; })) };
  }
  function lit(im, L, max) { const S = pixels(im), px = (L[3] - L[0]) / 100 * S.w / taille()[0], py = (L[7] - L[4]) / 100 * S.h / taille()[1]; const R = [], p = i => i < 4 ? px : py;
    BORD.forEach(i => { R[i] = bordLu(S, i, L, p(i), undefined, max); }); [[1, 0], [2, 3], [5, 4], [6, 7]].forEach(([c, b]) => { R[c] = bordLu(S, c, L, p(c), R[b] ? R[b].a : 0); }); return R; } // le cadre est imprimé sur la même carte : même courbe que le bord

  /* ---------- Le dessin ---------- */
  const PTS = (i, n, o, L = CTR.L, m0 = 0, m1 = 100) => { const A = arc(trait(i, o, L)), v = i < 4, [a, b] = v ? [L[4], L[7]] : [L[0], L[3]]; // le trait dépasse les coins, d'un bord de la photo à l'autre, comme un trait droit
    return Array.from({ length: n + 1 }, (_, k) => { const m = m0 + (m1 - m0) * k / n, u = val(A, (m - a) / (b - a)); return v ? [u, m] : [m, u]; }); };
  const repere = (i, k) => { const v = i < 4, L = CTR.L, [a, b] = v ? [L[4], L[7]] : [L[0], L[3]], m = a + T[k] * (b - a), u = trait(i).p[k]; return v ? [u, m] : [m, u]; };
  const svg = (o, c) => { let s = o.querySelector('svg.' + c); if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', c); s.setAttribute('aria-hidden', 'true'); o.prepend(s); } return s; };
  // Les positions des 8 traits à l'endroit que montre la loupe (m, en % de la photo le long du côté) : elle s'y cale comme sur des traits droits
  function ici(v, m) { const L = CTR.L; if (!on()) return L; return L.map((u, i) => (i < 4) === v ? val(arc(trait(i)), (m - (v ? L[4] : L[0])) / (v ? L[7] - L[4] : L[3] - L[0])) : u); }
  // Appelé par la loupe une fois cadrée : photo de W × H px, décalée de px, py
  function trace(lp, W, H, px, py) {
    regarde(); const t0 = lp.clientWidth + '|' + lp.clientHeight; const act = on(), f = lp.closest('.vg-fin'), w = document.getElementById('ctrwrap'), d = f && f.querySelector('.vc-dit'); if (f) f.classList.toggle('vc-arc', act); if (w) w.classList.toggle('vc-arc', act);
    if (!act) { [lp, w].forEach(o => { const s = o && o.querySelector('svg.vc-tr'); if (s) s.remove(); }); return; }
    if (d) regle(d);
    if (lp.clientWidth + '|' + lp.clientHeight !== t0) return true; // la réglette vient de prendre sa place, la loupe a changé de taille : à recadrer
    const ch = l => 'M' + l.join('L'), cl = i => BORD.includes(i) ? 'b' : 'c', P = ([x, y]) => [(x / 100 * W + px).toFixed(2), (y / 100 * H + py).toFixed(2)], v = CTR.sel < 4, [ib, ic] = CTR_SIDE[ctrSideOf(CTR.sel) || 'l'];
    const s = svg(lp, 'vc-tr'); s.setAttribute('viewBox', `0 0 ${lp.clientWidth} ${lp.clientHeight}`);
    s.innerHTML = [ib, ic].map(i => `<path class="${cl(i)}" d="${ch(PTS(i, 60).map(q => P(q).join(' ')))}"/>`).join('') + T.map((_, k) => { // l'écart entre le bord et le cadre, à chaque repère
      const a = P(repere(ib, k)), b = P(repere(ic, k)), e = Math.abs(trait(ib).p[k] - trait(ic).p[k]) * mm(ib), x = (+a[0] + +b[0]) / 2, y = (+a[1] + +b[1]) / 2;
      const g = Math.sign(v ? b[0] - a[0] : b[1] - a[1]) * 6, l = v ? [[a[0] - g, a[1]], [+b[0] + g, b[1]]] : [[a[0], a[1] - g], [b[0], +b[1] + g]]; // le tiret passe un peu les deux traits, comme sur une règle : un rond donnait envie de le déplacer
      return `<path class="e" d="M${l[0].join(' ')}L${l[1].join(' ')}"/><text x="${v ? x : x + 8}" y="${v ? y - 8 : y + 5}"${v ? ' text-anchor="middle"' : ''}>${nb(e)}</text>`; }).join('');
    if (!w) return; const c = svg(w, 'vc-tr'); c.setAttribute('viewBox', '0 0 100 100'); c.setAttribute('preserveAspectRatio', 'none');
    c.innerHTML = CTR.L.map((_, i) => `<path class="${cl(i)}" d="${ch(PTS(i, 20).map(q => q.map(x => x.toFixed(3)).join(' ')))}"/>`).join('') + // les cinq endroits mesurés de chaque côté : un tiret du bord au cadre, comme les graduations d'une règle
      [[0, 1], [3, 2], [4, 5], [7, 6]].map(([b, q]) => T.map((_, k) => `<path class="pt" d="M${[repere(b, k), repere(q, k)].map(x => x.map(z => z.toFixed(3)).join(' ')).join('L')}"/>`).join('')).join('');
  }

  /* Chaque photo est regardée une fois, traits posés, et les traits suivent le bord qu'elle montre, courbé ou non (« la courbure, elle est naturellement calculée »,
     sans seuil). Bords illisibles : traits droits, comme avant. Des traits déjà validés ne bougent pas. */
  const VUS = new Set();
  function image(src) { return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; }); }
  async function regarde() {
    const src = CTR.img; if (!src || !CTR.L || CTR.lien || VUS.has(src)) return; // CTR.lien : un visiteur juge les traits du lien, tels quels
    VUS.add(src);
    try { await new Promise(r => setTimeout(r, 60)); const im = await image(ctrSrc(src)); if (CTR.img !== src || !CTR.L) { VUS.delete(src); return; }
      const r = propose(im, CTR.L, window.CallItRedresse && CallItRedresse.bordsSurs && CallItRedresse.bordsSurs(src) ? 0.45 : undefined); // bords trouvés avec le dessin (toploader, sleeve) : la courbe s'y tient, sans repartir sur le plastique à 0,6 mm de là (02/01/2027)
      if (!r.ok || on() || CTR.okd.has(src)) return;
      (CTR.courbes = CTR.courbes || {})[src] = r.arcs; r.arcs.forEach((o, i) => { CTR.L[i] = moyenne(pose(o)); }); AXES.delete(src); ctrSoft(); document.dispatchEvent(new Event('change'));
    } catch (e) { /* photo illisible : les traits droits restent */ }
  }
  document.addEventListener('callit-ctr-repart', () => { CTR.courbes = null; VUS.clear(); AXES.clear(); });
  /* Hors de l'écran : les arcs d'une face, avec la photo gardée (app/analyses-gardees.js) et sur l'image partagée (centrage-image.js). Sans arc, des traits droits. */
  const copie = img => { const o = img && CTR.courbes && CTR.courbes[img]; return o ? o.map(({ p }) => ({ p: p.map(v => Math.round(v * 1e4) / 1e4) })) : null; };
  const garde = img => { const c = copie(img); return c ? { courbe: c.map(o => o.p) } : {}; };
  const rend = f => { const c = f && f.courbe; if (Array.isArray(c) && c.length === 8 && c.every(p => Array.isArray(p) && p.length === 5 && p.every(Number.isFinite))) (CTR.courbes = CTR.courbes || {})[f.img] = c.map(p => ({ p: p.slice() })); };
  // Le trait i de la face, de m0 à m1 (en % de la photo, le long du côté)
  const points = (C, L, i, m0, m1) => C ? PTS(i, 40, C[i], L, m0, m1) : [m0, m1].map(m => i < 4 ? [L[i], m] : [m, L[i]]);
  window.CallItCourbe = { copie, garde, rend, points, on, ici, trace, lit, propose, etat: () => face() || null, remet: o => { const C = CTR.courbes = CTR.courbes || {}; if (o) C[CTR.img] = o; else delete C[CTR.img]; } };
})();
