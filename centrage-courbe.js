/* CallIt! · une carte courbée, sur l'écran « Centrage » (02/01/2027, essai) : l'appli pose cinq points le long de chaque bord et fait passer un arc par eux. La petite carte
   montre les points, la loupe celui qu'on a choisi, à ses vraies proportions (une vue tassée en longueur a été refusée) ; chaque point se tire à la main. L'arc passe par les deux bouts et le milieu, les
   points au quart et aux trois quarts se posent dessus ; l'un d'eux déplacé à la main compte aussi, l'arc passe alors au mieux entre tous. Une droite ou un arc, jamais de vague.
   CTR.L garde, pour un trait courbé, sa position moyenne le long du côté : le centrage, les mm et les notes suivent la courbe sans autre calcul.
   Un premier relevé, retiré le 18/12/2026, se trompait souvent : voir « courbee », qui demande que les deux bords d'en face soient d'accord. */
(function () {
  'use strict';
  if (typeof CTR === 'undefined' || typeof CTR_SIDE === 'undefined') return;
  const T = [0.06, 0.28, 0.5, 0.72, 0.94], R = 1 / (T[4] - T[0]), X = t => (t - 0.5) * 2 * R, R2 = R * R / 3; // points, en part du côté ; X : de -1 à 1 entre les deux bouts
  const SEUIL = 0.3, FAUX = 0.15; // mm : courbure à signaler, écart d'un point à l'arc
  const GROS = 6; // vue d'ensemble : 0,4 mm sur 88 ne se voit pas (« il semble droit »), l'arc y est donc dessiné 6 fois plus creusé, et c'est écrit
  let pt = 2, tire = null, ens = true; // point choisi, geste en cours, carte entière affichée
  const face = () => CTR.img && CTR.courbes && CTR.courbes[CTR.img], on = () => !!(CTR.L && face());

  // L'arc d'un trait : a·x² + b·x + c. Par les deux bouts et le milieu ; avec un quart corrigé, au plus juste entre tous les points posés
  function arc(o) {
    const k = [0, 2, 4].concat(o.q); if (k.length === 3) { const [p, , m, , r] = o.p; return { a: (p + r) / 2 - m, b: (r - p) / 2, c: m }; }
    const S = [0, 0, 0, 0, 0], Y = [0, 0, 0]; k.forEach(i => { const x = X(T[i]); for (let n = 0; n < 5; n++) S[n] += x ** n; for (let n = 0; n < 3; n++) Y[n] += o.p[i] * x ** n; });
    return resous(S, Y);
  }
  function resous(S, Y) { // moindres carrés : S, sommes des puissances de x ; Y, sommes de y·xⁿ
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const M = [[S[4], S[3], S[2]], [S[3], S[2], S[1]], [S[2], S[1], S[0]]], D = det(M), y = [Y[2], Y[1], Y[0]];
    const [a, b, c] = [0, 1, 2].map(j => det(M.map((l, i) => l.map((v, n) => n === j ? y[i] : v))) / D); return { a, b, c };
  }
  const val = (A, t) => { const x = X(t); return A.a * x * x + A.b * x + A.c; }, moyenne = A => A.c + A.a * R2;
  // Les points au quart suivent l'arc tant qu'on ne les a pas touchés
  const pose = o => { const A = arc(o); [1, 3].forEach(k => { if (!o.q.includes(k)) o.p[k] = val(A, T[k]); }); return A; };
  function trait(i) { // un trait déplacé d'ailleurs (annulation, type de carte) emporte son arc
    const o = face()[i], e = CTR.L[i] - moyenne(arc(o)); if (Math.abs(e) > 1e-6) o.p = o.p.map(v => v + e); return o;
  }
  const voisin = i => Object.values(CTR_SIDE).find(c => c.includes(i)).find(j => j !== i);
  function bouge(i, k, d) {
    const fait = (j, m) => { const o = trait(j); o.p[k] = Math.max(0, Math.min(100, o.p[k] + m)); if (k % 2 && !o.q.includes(k)) o.q.push(k); CTR.L[j] = moyenne(pose(o)); };
    const v = voisin(i), f = face(); fait(i, d); f[i].moi = true;
    if (!f[v].moi && !(k % 2)) fait(v, d); // le cadre est imprimé sur la même carte : il prend la même courbe, tant qu'on ne l'a pas réglé lui-même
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
  function phrase() {
    const faux = [0, 3, 4, 7].some(i => { const o = trait(i), A = arc(o); return [0, 1, 2, 3, 4].some(k => Math.abs(o.p[k] - val(A, T[k])) * mm(i) > FAUX); });
    if (faux) return F('Un point ne suit pas l’arc : vérifie-le, ou un coin est relevé.');
    const c = courbee([0, 3, 4, 7].map(creux)); if (!c) return F('Tire un point s’il tombe à côté du bord.');
    return `<b>${F('Semble courbée de {0} mm', Math.abs(c).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}${ens ? ` <small>· ${F('arc grossi {0} fois', GROS)}</small>` : ''}</b><span>${F('Reprends la photo avec une plaque de verre posée dessus.')}</span>`;
  }

  /* ---------- Les points posés par l'appli (02/01/2027 : « c'est surtout nous qui plaçons les points ») ----------
     Chaque bord est lu en 48 tranches. Dans chacune, les 3 sauts de couleur les plus francs à moins de 1,3 mm du trait ; l'arc gardé est celui sur lequel
     le plus de tranches tombent d'accord : un reflet, un doigt ou une ombre n'en trompent que quelques-unes. Un côté illisible rend null, jamais une supposition. */
  const N = 48;
  function bordLu(S, i, L, pmm) {
    const v = i < 4, lim = v ? S.w : S.h, o = L[i] / 100 * lim, [n0, n1] = (v ? [L[4], L[7]] : [L[0], L[3]]).map(x => x / 100 * (v ? S.h : S.w)), K = Math.round(1.3 * pmm), g = Math.max(2, Math.round(0.16 * pmm)), C = [];
    for (let j = 0; j < N; j++) {
      const t = 0.06 + 0.88 * j / (N - 1), m = Math.round(n0 + t * (n1 - n0)), e = Math.max(3, Math.round((n1 - n0) * 0.008)), P = [];
      for (let k = -K - 2 * g; k <= K + 2 * g; k++) { const q = Math.round(o) + k; if (q < 0 || q >= lim) { P.push(null); continue; } const c = [0, 0, 0]; let n = 0; for (let u = m - e; u <= m + e; u++) { if (u < 0 || u >= (v ? S.h : S.w)) continue; const z = (v ? u * S.w + q : q * S.w + u) * 4; c[0] += S.d[z]; c[1] += S.d[z + 1]; c[2] += S.d[z + 2]; n++; } P.push(n ? c.map(x => x / n) : null); }
      const G = P.map((_, k) => { let d = 0; for (let h = 1; h <= g; h++) { const a = P[k - h], b = P[k + h]; if (!a || !b) return 0; d += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } return d / g; }), l = [];
      for (let k = 1; k < G.length - 1; k++) if (G[k] > 8 && G[k] >= G[k - 1] && G[k] > G[k + 1]) { let s = 0, w = 0; for (let h = -g; h <= g; h++) { const x = Math.max(0, (G[k + h] || 0) - G[k] * 0.5); s += x * h; w += x; } l.push({ u: (k - K - 2 * g + s / w + Math.round(o) - o) / pmm, f: G[k] }); }
      C.push({ x: X(t), l: l.sort((a, b) => b.f - a.f).slice(0, 3) });
    }
    const tol = 0.1, pres = (A, c) => { let r = null; for (const p of c.l) { const d = Math.abs(p.u - (A.a * c.x * c.x + A.b * c.x + A.c)); if (d <= tol && (!r || d < r.d)) r = { d, u: p.u, f: p.f }; } return r; };
    let best = null, gr = 7; const al = n => (gr = (gr * 16807) % 2147483647) % n;
    for (let r = 0; r < 500; r++) {
      const p = [al(16), 16 + al(16), 32 + al(16)].map(j => C[j]), q = p.map(c => c.l.length ? c.l[al(c.l.length)].u : null); if (q.includes(null)) continue;
      const [x1, x2, x3] = p.map(c => c.x), d1 = (q[1] - q[0]) / (x2 - x1), d2 = (q[2] - q[1]) / (x3 - x2), a = (d2 - d1) / (x3 - x1), b = d1 - a * (x1 + x2), A = { a, b, c: q[0] - a * x1 * x1 - b * x1 }; if (Math.abs(a) > 1.5 || Math.abs(b) > 1) continue;
      let s = 0; for (const c of C) { const z = pres(A, c); if (z) s += Math.min(60, z.f) * (1 - z.d / tol / 2) / 60 + 0.3; } if (!best || s > best.s) best = { s, A };
    }
    if (!best) return null; let A = best.A, B = [];
    for (let r = 0; r < 4; r++) { // ajusté au plus juste sur les tranches d'accord
      B = C.map(c => ({ x: c.x, z: pres(A, c) })).filter(c => c.z); if (B.length < N * 0.5) return null;
      const s = [0, 0, 0, 0, 0], y = [0, 0, 0]; B.forEach(c => { for (let n = 0; n < 5; n++) s[n] += c.x ** n; for (let n = 0; n < 3; n++) y[n] += c.z.u * c.x ** n; }); A = resous(s, y);
    }
    return { ...A, n: B.length / N, r: Math.sqrt(B.reduce((s, c) => s + (c.z.u - (A.a * c.x * c.x + A.b * c.x + A.c)) ** 2, 0) / B.length) }; // en mm, depuis le trait
  }
  function pixels(im) { const w = Math.min(1300, im.naturalWidth || im.width), h = Math.round((im.naturalHeight || im.height) * w / (im.naturalWidth || im.width)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); return { w, h, d: g.getImageData(0, 0, w, h).data }; }
  // Ce que l'appli propose pour cette photo : les arcs des 8 traits, et la courbure si les bords d'en face la confirment
  function propose(im, L) {
    const R = lit(im, L), s = taille(), m = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i < 4 ? (L[3] - L[0]) / s[0] : (L[7] - L[4]) / s[1]);
    const sur = i => R[i] && R[i].n >= 0.85 && R[i].r <= 0.05 ? R[i] : null, bord = i => i < 4 ? (i < 2 ? 0 : 3) : i < 6 ? 4 : 7;
    const arcs = L.map((u, i) => { const b = sur(bord(i)); let r = R[i]; if (i !== bord(i)) { // le cadre : lu s'il suit le bord, sinon il en prend la courbe (texte ou dessin qui débordent)
      if (!r || r.n < 0.6 || Math.abs(r.c) > 0.5 || !b || Math.abs(r.a - b.a) > 0.2 || Math.abs(r.b - b.b) > 0.25) r = b && { a: b.a, b: 0, c: -b.a * R2 }; } else r = b;
      return { p: T.map(t => u + (r ? (r.a * X(t) ** 2 + r.b * X(t) + r.c) * m[i] : 0)), q: [], moi: !!r }; });
    return { arcs, c: courbee([0, 3, 4, 7].map(i => { const r = sur(i); return r ? r.a * (i === 0 || i === 4 ? -1 : 1) : null; })) };
  }
  function lit(im, L) { const S = pixels(im), px = (L[3] - L[0]) / 100 * S.w / taille()[0], py = (L[7] - L[4]) / 100 * S.h / taille()[1]; return [0, 1, 2, 3, 4, 5, 6, 7].map(i => bordLu(S, i, L, i < 4 ? px : py)); }

  /* ---------- La loupe : autour du point choisi, jamais déformée ---------- */
  const cote = () => typeof ctrSideOf === 'function' && ctrSideOf(CTR.sel) || 'l';
  let vue = null;
  function loupe(lp) {
    const f = lp.closest('.vg-fin'), p = f && f.querySelector('.vc-courbe'), d = f && f.querySelector('.vc-dit'), act = on();
    if (p) p.setAttribute('aria-pressed', String(act)); if (f) { f.classList.toggle('vc-arc', act); f.classList.toggle('vc-peut', act || !!(VUS.get(CTR.img) || {}).c); } if (d && act) d.innerHTML = phrase();
    if (f) f.classList.toggle('vc-ens', act && ens); const lz = lp.querySelectorAll('.vg-lz button'); if (act && lz[1]) { lz[0].disabled = ens; lz[1].disabled = !ens; }
    let s = lp.querySelector('svg'); regarde(); if (!act) petite(false); if (!act) { if (s) s.remove(); vue = null; return false; }
    const L = CTR.L, sd = cote(), v = sd === 'l' || sd === 'r', [ib, ic] = CTR_SIDE[sd], w = lp.clientWidth, h = lp.clientHeight, [n0, n1] = v ? [L[4], L[7]] : [L[0], L[3]];
    const im = document.querySelector('#ctrwrap img'), nat = im && im.naturalWidth ? (v ? im.naturalWidth : im.naturalHeight) : 1200, asp = im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : 0.716;
    if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); lp.prepend(s); }
    if (ens) { ensemble(lp, s, w, h); return true; }
    const ub = trait(ib).p[pt], uc = trait(ic).p[pt], k = sd + pt + CTR.img, dans = u => vue && u > vue.x0 + vue.z * 0.06 && u < vue.x0 + vue.z * 0.94;
    if (!vue || (!tire && (vue.k !== k || vue.w !== w || vue.h !== h || !dans(ub) || !dans(uc)))) { // le cadrage ne bouge ni sous le doigt, ni entre deux appuis sur les flèches
      const z = Math.max(Math.abs(ub - uc) * (v ? 3.2 : 2.4), (v ? w : h) * 100 / (nat * 3)), E = (v ? w : h) * 100 / z, G = v ? E / asp : E * asp, l = (v ? h : w) * 100 / G;
      vue = { k, w, h, sd, v, ib, ic, z, E, G, l, x0: Math.max(0, Math.min(100 - z, (ub + uc) / 2 - z / 2)), a: Math.max(0, Math.min(100 - l, n0 + T[pt] * (n1 - n0) - l / 2)) };
    }
    const { x0, a, E, G } = vue;
    if (lp._src !== CTR.img) { lp.style.backgroundImage = `url("${ctrSrc(CTR.img)}")`; lp._src = CTR.img; }
    lp.style.backgroundSize = v ? `${E}px ${G}px` : `${G}px ${E}px`; lp.style.backgroundPosition = v ? `${-x0 / 100 * E}px ${-a / 100 * G}px` : `${-a / 100 * G}px ${-x0 / 100 * E}px`;
    lp._win = null;
    s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const P = (u, t) => { const x = (u - x0) / 100 * E, y = (n0 + t * (n1 - n0) - a) / 100 * G; return v ? [x, y] : [y, x]; };
    vue.P = P;
    s.innerHTML = [ib, ic].sort((i, j) => (i === CTR.sel) - (j === CTR.sel)).map(i => {
      const o = trait(i), A = arc(o), ch = i === CTR.sel, t = []; for (let k = 0; k <= 40; k++) t.push(P(val(A, 0.03 + 0.94 * k / 40), 0.03 + 0.94 * k / 40).map(q => q.toFixed(2)).join(' '));
      return `<g class="${i === ib ? 'b' : 'c'}${ch ? ' sel' : ''}"><path d="M${t.join('L')}"/>${T.map((u, k) => { const [x, y] = P(o.p[k], u), auto = k % 2 && !o.q.includes(k); return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${ch ? k === pt ? 9 : auto ? 5 : 7 : 3.5}"${auto ? ' class="auto"' : ''}/>`; }).join('')}</g>`;
    }).join('');
    petite(true); return true;
  }
  /* La carte entière, à ses vraies proportions : l'arc grossi sur les bords qui se courbent, et les points. Tout en
     pointillé fin, sans remplissage : un trait plein cachait la bordure. */
  function ensemble(lp, s, w, h) {
    const L = CTR.L; vue = null; lp._win = null; if (lp._src !== CTR.img) { lp.style.backgroundImage = `url("${ctrSrc(CTR.img)}")`; lp._src = CTR.img; }
    lp.style.backgroundSize = `${w}px ${h}px`; lp.style.backgroundPosition = '0 0'; s.setAttribute('viewBox', `0 0 ${w} ${h}`); const PT = [], cr = [0, 3, 4, 7].map(creux), plie = [courbee([cr[0], cr[1], null, null]), courbee([null, null, cr[2], cr[3]])]; let d = '', c = '';
    for (const i of [1, 2, 5, 6, 0, 3, 4, 7]) {
      const v = i < 4, A = arc(trait(i)), [a, b] = v ? [L[4], L[7]] : [L[0], L[3]], e0 = val(A, T[0]), e1 = val(A, T[4]), cad = i % 4 === 1 || i % 4 === 2;
      const P = (t, u) => { const q = [u / 100 * (v ? w : h), (a + t * (b - a)) / 100 * (v ? h : w)]; return v ? q : q.reverse(); }, droit = t => e0 + (e1 - e0) * (t - T[0]) / (T[4] - T[0]), gros = (t, u) => droit(t) + (u - droit(t)) * (plie[v ? 0 : 1] ? GROS : 1);
      const l = []; for (let k = 0; k <= 30; k++) { const t = T[0] + (T[4] - T[0]) * k / 30; l.push(P(t, gros(t, val(A, t))).map(x => x.toFixed(2)).join(' ')); }
      d += `<g class="${cad ? 'c' : 'b sel'}"><path d="M${l.join('L')}"/></g>`;
      if (!cad) T.forEach((t, k) => { const q = P(t, gros(t, trait(i).p[k])); PT.push({ i, k, q }); c += `<circle cx="${q[0].toFixed(2)}" cy="${q[1].toFixed(2)}" r="3.5"/>`; });
    }
    s.innerHTML = d + c; lp._pts = PT; petite(false);
  }
  // La petite carte : les mêmes arcs, à leur vraie taille ; la zone claire couvre tout le côté réglé
  function petite(act) {
    const w = document.getElementById('ctrwrap'); if (!w) return; let s = w.querySelector('svg.vc-arcs'); w.classList.toggle('vc-arc', act); if (!act) { if (s) s.remove(); return; }
    if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'vc-arcs'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true'); w.appendChild(s); }
    const L = CTR.L; s.innerHTML = L.map((_, i) => { const A = arc(trait(i)), v = i < 4, [a, b] = v ? [L[4], L[7]] : [L[0], L[3]], p = []; for (let k = 0; k <= 20; k++) { const t = k / 20, q = [val(A, t), a + t * (b - a)]; p.push((v ? q : q.reverse()).map(x => x.toFixed(3)).join(' ')); }
      return `<path class="${i % 4 === 0 || i % 4 === 3 ? 'b' : 'c'}${i === CTR.sel ? ' sel' : ''}" d="M${p.join('L')}"/>`; }).join('');
    // Les points posés le long des quatre bords ; celui de la loupe en vert
    s.innerHTML += [0, 3, 4, 7].map(i => { const o = trait(i), v = i < 4, [a, b] = v ? [L[4], L[7]] : [L[0], L[3]], moi = CTR_SIDE[cote()].includes(i); return T.map((t, k) => { const q = [o.p[k], a + t * (b - a)]; return `<path class="pt${moi && k === pt ? ' ici' : ''}" d="M${(v ? q : q.reverse()).map(x => x.toFixed(3)).join(' ')}h.001"/>`; }).join(''); }).join('');
    const o = w.querySelector('.vg-zone'); if (!o || !vue) return; const A = [Math.max(0, vue.x0), Math.min(100, vue.x0 + vue.z)], B = [Math.max(0, vue.a), Math.min(100, vue.a + vue.l)], [x, y] = vue.v ? [A, B] : [B, A];
    o.style.left = x[0] + '%'; o.style.top = y[0] + '%'; o.style.width = x[1] - x[0] + '%'; o.style.height = y[1] - y[0] + '%';
  }
  // Petite carte touchée : le point le plus proche
  function va(sd, t) { if (!on()) return; ens = false; pt = T.reduce((m, x, k) => Math.abs(x - t) < Math.abs(T[m] - t) ? k : m, 0); }

  /* ---------- Les gestes ---------- */
  document.addEventListener('pointerdown', e => {
    const lp = e.target.closest && e.target.closest('#vcloupe'); if (!lp || !on() || e.target.closest('.vg-lz')) return;
    if (ens) { e.stopPropagation(); e.preventDefault(); const r = lp.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, n = (lp._pts || []).reduce((m, p) => { const d = Math.hypot(p.q[0] - x, p.q[1] - y); return !m || d < m.d ? { d, p } : m; }, null); if (n) { CTR.sel = n.p.i; pt = n.p.k; ens = false; ctrSoft(); } return; } // un point touché : la loupe y va
    if (!vue) return;
    e.stopPropagation(); e.preventDefault(); if (tire) return;
    const r = lp.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null;
    [vue.ib, vue.ic].forEach(i => { const [a, b] = vue.P(trait(i).p[pt], T[pt]), d = (vue.v ? Math.abs(a - x) : Math.abs(b - y)) - (i === CTR.sel ? 6 : 0); if (!best || d < best.d) best = { d, i }; });
    CTR.sel = best.i; tire = { id: e.pointerId, p: vue.v ? e.clientX : e.clientY }; try { lp.setPointerCapture(e.pointerId); } catch (er) { /* pointeur déjà levé */ } ctrSoft();
  }, true);
  document.addEventListener('pointermove', e => { if (!tire || e.pointerId !== tire.id || !on()) return; e.stopPropagation(); const p = vue.v ? e.clientX : e.clientY, d = (p - tire.p) / vue.E * 100; tire.p = p; if (d) { bouge(CTR.sel, pt, d); ctrSoft(); } }, true);
  const fin = e => { if (!tire || e.pointerId !== tire.id) return; tire = null; ctrSoft(); document.dispatchEvent(new Event('change')); };
  document.addEventListener('pointerup', fin, true); document.addEventListener('pointercancel', fin, true);
  /* Chaque photo est regardée une fois, traits posés. Courbée : les arcs et leurs points s'affichent tout seuls. Sinon rien ne change à l'écran,
     pas même le bouton « Courbe », qui sert à revenir aux traits droits. Les traits déjà réglés ou validés ne bougent pas sans qu'on touche le bouton. */
  const VUS = new Map();
  function image(src) { return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; }); }
  async function regarde() {
    const src = CTR.img; if (!src || !CTR.L || VUS.has(src)) return; VUS.set(src, null);
    try { await new Promise(r => setTimeout(r, 60)); const im = await image(ctrSrc(src)); if (CTR.img !== src || !CTR.L) { VUS.delete(src); return; }
      const r = propose(im, CTR.L); VUS.set(src, r); if (r.c && !on() && !CTR.okd.has(src) && !tire) pose5(r); } catch (e) { /* photo illisible : les traits droits restent */ }
  }
  function pose5(r) { const C = CTR.courbes = CTR.courbes || {}; C[CTR.img] = JSON.parse(JSON.stringify(r.arcs)); C[CTR.img].forEach((o, i) => { CTR.L[i] = moyenne(pose(o)); }); pt = 2; ens = true; CTR.sel = CTR_SIDE[cote()][0]; ctrSoft(); document.dispatchEvent(new Event('change')); }
  async function bascule() {
    if (on()) { delete CTR.courbes[CTR.img]; ctrSoft(); document.dispatchEvent(new Event('change')); return; }
    const src = CTR.img, im = await image(ctrSrc(src)).catch(() => null); if (CTR.img !== src) return; // relue avec les traits du moment
    pose5(im ? propose(im, CTR.L) : { arcs: CTR.L.map(u => ({ p: [u, u, u, u, u], q: [], moi: false })) });
  }
  document.addEventListener('callit-ctr-repart', () => { CTR.courbes = null; VUS.clear(); });
  window.CallItCourbe = { on, va, lit, propose, loupe, bascule, zoom: n => { if (!on()) return false; ens = n < 0; ctrSoft(); return true; }, pas: d => { if (!on()) return false; if (ens) { ens = false; ctrSoft(); return true; } bouge(CTR.sel, pt, d); ctrSoft(); return true; }, etat: () => face() || null, remet: o => { const C = CTR.courbes = CTR.courbes || {}; if (o) C[CTR.img] = o; else delete C[CTR.img]; } };
})();
