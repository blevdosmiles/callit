/* CallIt! · Courbes de prix : historique et dessin. */
'use strict';

/* Historique : relevé quotidien (historique/NN.json, rempli chaque matin par GitHub) */
const HIST = new Map();
// Fichier d'historique d'une carte : historique/NN.json pour Pokémon, historique/plus/NN.json pour les cartes hors base (25/12/2026),
// historique/<jeu>/NN.json pour les autres jeux (outils/releve_jeux.py, depuis le 01/12/2026). Il sert aussi de clé dans HIST.
const histCle = (cm, c) => (PKM ? (c && c.x ? 'plus/' : '') : GAME + '/') + String(cm % 100).padStart(2, '0');
// Relevés d'une carte dans son fichier : [[date, prix en €], …], jours sans relevé sautés. Autres jeux : jamais plus loin que le prix
// affiché (leur base est refaite le mercredi) : la fiche montrait deux prix différents, celui du haut et celui de la courbe (25/12/2026).
function histPts(h, cm) {
  const t0 = new Date(h.start + 'T12:00:00').getTime(), fin = PKM || !priceDate() ? Infinity : new Date(priceDate().slice(0, 10) + 'T23:59:00').getTime();
  return (h.p[cm] || []).map((v, i) => v == null || t0 + i * 864e5 > fin ? null : [new Date(t0 + i * 864e5), v / 100]).filter(Boolean);
}
async function loadHist() {
  const box = document.getElementById('hist'); if (!box || !box.dataset.cm) return;
  const cm = +box.dataset.cm, n = histCle(cm, BYKEY.get(box.dataset.key));
  let h = HIST.get(n);
  if (!h) { try { const r = await fetch('historique/' + n + '.json', { cache: 'no-cache' }); h = r.ok ? await r.json() : null; } catch (e) { h = null; } if (h) HIST.set(n, h); }
  if (!document.body.contains(box)) return;
  const intro = 'CallIt! enregistre la cote Cardmarket de chaque carte tous les matins. La courbe s’allonge jour après jour, jusqu’à 3, 6 et 12 mois.';
  if (!h) { box.innerHTML = `<div class="sub" style="line-height:1.45">${intro}</div><div class="small">La courbe apparaîtra dans quelques jours.</div>${cmCurve(box)}`; return; }
  const pts = histPts(h, cm);
  HPTS = { pts, since: (pts.length ? pts[0][0] : new Date(h.start + 'T12:00:00')).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }), intro, box };
  drawHist();
}
let HPTS = null, histPeriod = 30, histClean = true; // 1 mois par défaut : la même période que « Sur 30 jours » du bloc Prix
// Valeurs aberrantes : un point qui s'écarte de plus de 50 % de la médiane de ses 7 voisins (vente isolée, erreur de saisie).
// Le dernier relevé reste toujours : c'est le prix affiché. Même règle que sans_pics() dans outils/courbes_sets.py.
function cleanSeries(pts) {
  if (pts.length < 5) return { pts, out: 0 };
  const keep = pts.filter((p, i) => { const w = pts.slice(Math.max(0, i - 3), i + 4).map(x => x[1]).sort((a, b) => a - b); const m = w[w.length >> 1]; return i === pts.length - 1 || Math.abs(p[1] - m) <= 0.5 * m; });
  return { pts: keep, out: pts.length - keep.length };
}
/* Sources de la courbe. Aujourd'hui une seule (Cardmarket) ; une autre (eBay…) s'ajoutera ici avec ses propres repères,
   puis un choix de source au-dessus de la courbe. Repères : les moyennes de vente du guide du jour, placées 30 et 7 jours
   avant la date du guide, en attendant que nos relevés couvrent la période. */
const HIST_SOURCES = [{
  id: 'cm', nom: () => 'Cardmarket', // l'historique vient toujours du guide Cardmarket, même quand le prix affiché est TCGplayer (Yu-Gi-Oh!)
  reperes: c => {
    const m = PKM ? (quote(c) || {}).m : null, a30 = m ? m[4] : moy30(c), a7 = m ? m[3] : pf(c, 'avg7');
    const g = new Date((priceDate() || new Date().toISOString()).slice(0, 10) + 'T12:00:00');
    return [[30, a30, 'Moy. 30 j'], [7, a7, 'Moy. 7 j']].filter(x => x[1] > 0).map(([j, v, l]) => [new Date(g.getTime() - j * 864e5), v, `${tr(l)} ${SRC()}`, 'moy', tr(j === 30 ? 'prix moyen vendu, 30 j' : 'prix moyen vendu, 7 j')]);
  }
}];
// Série affichée : repères de la source (seulement avant notre premier relevé), puis nos relevés du matin
function histSerie(box, rel, src = HIST_SOURCES[0]) { return histSerieCarte(BYKEY.get(box.dataset.key), rel, src); }
function histSerieCarte(c, rel, src = HIST_SOURCES[0]) {
  const t0 = rel.length ? rel[0][0].getTime() : Infinity;
  const rep = c ? src.reperes(c).filter(p => p[0].getTime() < t0 - 36e5) : [];
  return { rep, pts: [...rep, ...rel] };
}
// Périodes de la courbe : disponible quand les données dépassent la période d'avant
const HIST_PER = [[7, '7 j'], [30, '1 mois'], [91, '3 mois'], [182, '6 mois'], [365, '1 an']];
const histAvail = pts => { const span = pts.length > 1 ? Math.round((pts[pts.length - 1][0] - pts[0][0]) / 864e5) : 0; return HIST_PER.filter(([n], i) => !i || span > HIST_PER[i - 1][0]).map(x => x[0]); };
// Courbe d'une période (Mode Live, fenêtre flottante) : nos relevés, sans valeurs aberrantes, comme sur la fiche. Les moyennes de vente du
// guide ne servent qu'à une carte qui n'a pas encore deux relevés, et sans variation : ce ne sont pas des prix du jour (25/12/2026)
function histPer(c, rel, days = 30) {
  const all = rel && rel.length > 1 ? rel : histSerieCarte(c, rel || []).pts; if (all.length < 2) return null;
  const av = histAvail(all); if (!av.includes(days)) days = av.filter(n => n <= days).pop() || av[0];
  const from = all[all.length - 1][0].getTime() - days * 864e5 - 36e5, vis = all.filter(p => p[0].getTime() >= from), rep = vis.some(p => p[3]);
  const out = rep ? vis : cleanSeries(vis).pts;
  if (out.length < 2) return null;
  const base = out[0][1], fin = out[out.length - 1][1];
  return { pts: out, pc: rep ? null : Math.round((fin - base) / base * 100), base, rel: out.filter(p => !p[3]).length, rep, days, av };
}
function drawHist() {
  if (!HPTS || !document.body.contains(HPTS.box)) return;
  const { since, intro, box } = HPTS, src = HIST_SOURCES[0], fiche = box.classList.contains('fc-hist');
  const all = histSerie(box, HPTS.pts, src);
  if (all.pts.length < 2 || HPTS.pts.length < 2) { box.innerHTML = `<div class="sub" style="line-height:1.45">${intro}</div><div class="small">${HPTS.pts.length ? F('Relevé commencé le {0} · {1} jour enregistré. La vraie courbe apparaît dès le deuxième jour.', since, HPTS.pts.length) : tr('La courbe apparaîtra dans quelques jours.')}</div>${cmCurve(box)}`; return; }
  const lastT = all.pts[all.pts.length - 1][0].getTime();
  const periods = HIST_PER, av = histAvail(all.pts), avail = periods.filter(([n]) => av.includes(n));
  const per = av.includes(histPeriod) ? histPeriod : av.filter(n => n <= histPeriod).pop() || av[0];
  const from = lastT - per * 864e5 - 36e5;
  const rel = HPTS.pts.filter(p => p[0].getTime() >= from), rep = all.rep.filter(p => p[0].getTime() >= from);
  const cl = histClean ? cleanSeries(rel) : { pts: rel, out: 0 };
  let pts = [...rep, ...(cl.pts.length >= 2 || rep.length ? cl.pts : rel)];
  if (pts.length < 2) pts = all.pts.slice(-2);
  // Fiche lisible (13/12/2026, « franchement on comprend rien ici ») : la courbe ne montre que la cote relevée chaque matin,
  // à sa propre échelle (valeurs écrites sur l'axe), sans moitié vide avant le premier relevé ni moyennes posées dessus.
  // Au-dessus : la variation depuis le début de la courbe. La cote elle-même n'est écrite qu'en haut de la fiche (29/12/2026, Jérémie : « écrite deux fois »).
  // Les moyennes de vente restent écrites sous la courbe (histCles), avec leur prix.
  const jr = cl.pts.length >= 2 ? cl.pts : rel.length >= 2 ? rel : HPTS.pts.slice(-2);
  const c = BYKEY.get(box.dataset.key), q = PKM && c ? quote(c) : null;
  const v0 = jr[0][1], vn = jr[jr.length - 1][1], dv = vn - v0, dp = v0 ? Math.round(dv / v0 * 100) : 0;
  const sens = Math.abs(dv) < 0.005 ? '' : dv > 0 ? 'gain' : 'loss';
  // Écart arrondi à l'euro dès que la cote dépasse 10 € (comme les prix affichés) : « −1,38 € » entre « 31 € » et « 30 € » se lisait mal.
  // À partir de 100 €, c'est l'écart des deux prix que l'on lit : de 362 € à 344 €, −18 € et pas −19 € (en dessous, il n'irait plus avec le %).
  const exact = toUser(Math.abs(dv)), ad = (toUser(vn) >= 100 && Math.abs(prixAff(vn) - prixAff(v0))) || exact, ecart = vn >= 10 && ad >= 1 ? money(Math.round(ad), null, 0) : eur(Math.abs(dv));
  const dTxt = !sens ? tr('stable') : `${dv > 0 ? '+' : '−'}${ecart} (${dp > 0 ? '+' : dp < 0 ? '−' : ''}${Math.abs(dp)} %)`;
  const debut = jr[0][0].toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  let fx;
  const pied = document.getElementById('hist-notes'); // fiche carte : les explications sont rangées dans « Détail de la cote »
  // Changement de période : la courbe d'avant se transforme en la nouvelle, couleur comprise (mêmes transitions que les Indices)
  const prev = box.querySelector('.lc-axe'), chg = !!(prev && HPTS.per && HPTS.per !== per);
  if (chg) HPTS.morph = { ys: prev.dataset.ys.split(' ').map(Number), col: prev.dataset.col, t0: performance.now() };
  // L'écran peut se redessiner pendant la transformation : elle reprend là où elle en était
  const avant = HPTS.morph && performance.now() - HPTS.morph.t0 < 650 ? HPTS.morph : null, morph = !!avant;
  HPTS.per = per;
  const notes = `<p class="hist-note">${esc(F(PKM ? 'Cote relevée chaque matin depuis le {0}.' : 'Tendance {1} relevée chaque matin depuis le {0}.', since, src.nom()))} ${esc(tr('Touche la courbe pour voir le prix d’un jour.'))}${PKM && q ? ' ' + esc(tr('Dessous : prix moyens payés sur Cardmarket (toutes langues, tous états) ; en vert, celui qui sert à la cote.')) : ''}</p>
  ${PKM && (fx = coteFixe(q || {})) ? `<div class="small" style="line-height:1.45">${esc(fx)}</div>` : ''}`;
  box.innerHTML = `<div class="hp">${periods.map(([n, l]) => `<button class="chip${per === n ? ' on' : ''}" data-act="hp" data-v="${n}" ${avail.some(a => a[0] === n) ? '' : `disabled title="${tr('Pas encore assez de jours relevés')}"`}>${tr(l)}</button>`).join('')}</div>
  <div class="hh">${fiche ? '' : `<b class="num hh-v">${eur(vn)}</b>`}<b class="num hh-d ${sens}">${sens ? (dv > 0 ? '▲ ' : '▼ ') : ''}${esc(dTxt)}</b><span class="sub">${esc(F('depuis le {0}', debut))}</span></div>
  ${lineChart(jr, tr('Historique de la cote'), { axe: true, anim: 'f' + box.dataset.key, morph })}
  ${histCles(pts, BYKEY.get(box.dataset.key), fiche)}
  ${rel.length >= 5 ? `<div class="hist-opts"><label class="sw"><input type="checkbox" data-act="hclean" ${histClean ? 'checked' : ''}><i></i>${tr('Masquer les pics')}${histClean && cl.out ? ` <span class="sub">(${cl.out})</span>` : ''}</label></div>` : ''}
${pied ? '' : notes}`;
  if (pied) pied.innerHTML = notes;
  if (avant) lcTransforme(box.querySelector('.lc-axe'), avant);
}
function lcTransforme(lc, de) {
  if (!lc || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const trait = lc.querySelector('.lc-trait'), aire = lc.querySelector('.lc-aire'), stops = lc.querySelectorAll('stop');
  const R = lc.dataset.ys.split(' ').map(Number), col = lc.dataset.col, dFin = trait.getAttribute('d');
  const pose = Y => { const d = Y.map((y, k) => `${k ? 'L' : 'M'}${(k * 1000 / 60).toFixed(1)} ${y.toFixed(2)}`).join(' '); trait.setAttribute('d', d); aire.setAttribute('d', d + ' L1000 100 L0 100 Z'); };
  lc.classList.add('lc-morph');
  trait.style.stroke = de.col; stops.forEach(st => { st.style.stopColor = de.col; }); pose(de.ys);
  void lc.offsetWidth; // couleur de départ posée, la transition CSS mène à la nouvelle
  trait.style.stroke = col; stops.forEach(st => { st.style.stopColor = col; });
  const t0 = de.t0 || performance.now(), D = 650, ease = t => 1 - Math.pow(1 - t, 3);
  const pas = now => {
    if (!lc.isConnected) return;
    const t = Math.min(1, (now - t0) / D), e = ease(t);
    if (t < 1) { pose(de.ys.map((y, k) => y + (R[k] - y) * e)); requestAnimationFrame(pas); }
    else { trait.setAttribute('d', dFin); aire.setAttribute('d', dFin.replace(/^M/, 'M') + ' L1000 100 L0 100 Z'); }
  };
  requestAnimationFrame(pas);
}

// Sous la courbe de la fiche : chaque repère avec son prix (moyennes de vente en gris, cote du jour en couleur)
function histCles(pts, c, fiche) { // fiche : la cote du jour, déjà en haut, n'est pas répétée
  const last = pts[pts.length - 1], first = pts.find(p => !p[3]) || last, col = Math.abs(last[1] - first[1]) < 0.005 ? 'var(--muted)' : last[1] > first[1] ? 'var(--gain)' : 'var(--loss)';
  const cle = (ic, v, nom, st = '') => `<div class="lc-cle"><b class="num"${st}>${eur(v)}</b><span>${ic}${esc(nom)}</span></div>`;
  // Fiche, ventes affichées : les trois moyennes de vente du guide (30 j, 7 j, hier), celle retenue pour la cote en vert
  if (c && PKM && quote(c)) {
    const q = quote(c), [, , a1, a7, a30] = q.m;
    const v = [[a30, 'moy. 30 j'], [a7, 'moy. 7 j'], [a1, 'hier']].filter(x => x[0] > 0);
    return `<div class="lc-cles lc-ventes">${v.map(([x, l]) => cle('<i class="lc-k pt"></i>', x, tr(l)).replace('class="lc-cle"', x === q.v ? 'class="lc-cle on"' : 'class="lc-cle"')).join('')}</div>`;
  }
  const moy = pts.filter(p => p[3] === 'moy'); if (fiche && !moy.length) return '';
  return `<div class="lc-cles">${moy.map(p => cle('<i class="lc-k pt"></i>', p[1], p[4] || p[2])).join('')}${last[3] === 'moy' ? '' : cle(`<i class="lc-k" style="border-color:${col}"></i>`, last[1], tr(PKM ? 'cote du jour' : 'tendance du jour'), ` style="color:${col}"`)}</div>`;
}
function cmCurve(box) {
  const c = BYKEY.get(box.dataset.key); if (!c) return '';
  const now = Date.now(), pts = [[30, 'prix moyen vendu, 30 j', moy30(c)], [7, 'prix moyen vendu, 7 j', pf(c, 'avg7')], [1, 'prix moyen vendu hier', pf(c, 'avg1')], [0, 'tendance Cardmarket', pf(c, 'trend')]]
    .filter(x => x[2] > (x[0] ? 0 : COTE.ARTEFACT)).map(x => [new Date(now - x[0] * 864e5), x[2], x[1], 'moy', tr(x[1])]);
  if (pts.length < 2) return '';
  return `<div class="small" style="margin-top:4px">${tr('En attendant, les mesures Cardmarket des 30 derniers jours :')}</div>${lineChart(pts, 'Mesures Cardmarket', { labels: true })}${histCles(pts)}`;
}
/* Courbe sobre : hauteur fixe, trait fin, axe qui part de 0, valeur au survol.
   Points : [date, valeur, libellé ?, 'moy' ?]. L'axe des dates suit le temps réel (un repère à 30 jours est loin à gauche).
   Les points 'moy' (moyennes de vente d'une source, pas un relevé du jour) sont reliés en pointillés. */
let LC_ID = 0;
// o.labels : les prix sont donnés sous la courbe (fiche carte) : pas de maximum écrit, moyennes de vente en gris et sans pointillés
// o.axe : échelle à la taille des prix (plus bas et plus haut écrits sur l'axe) au lieu de partir de 0 (fiche carte, 13/12/2026)
// o.anim : la courbe se trace de gauche à droite la première fois qu'elle s'affiche avec ces données (pas à chaque rafraîchissement)
const LC_VUES = new Set();
function lineChart(pts, label, o = {}) {
  const n = pts.length; if (o.axe) return lineChartAxe(pts, label, o);
  const vs = pts.map(x => x[1]), mx = Math.max(...vs) * 1.08 || 1;
  const ts = pts.map(x => x[0] instanceof Date ? x[0].getTime() : NaN), t0 = ts[0], tn = ts[n - 1], timed = n > 1 && ts.every(t => !isNaN(t)) && tn > t0;
  // Fiche carte, tant que nos relevés sont courts : axe coupé en deux (28/11/2026, « le bout de courbe est un peu naze »).
  // À gauche (0 à 40 %) les moyennes Cardmarket, à droite (50 à 100 %) nos relevés, chacun à sa propre échelle de temps.
  const km = pts.reduce((m, x, i) => (x[3] === 'moy' ? i : m), -1), brk = !!o.labels && km >= 0 && km < n - 1 && timed;
  const part = (i, a, b, lo, hi) => (b === a ? hi : lo + (ts[i] - ts[a]) / (ts[b] - ts[a]) * (hi - lo));
  const X = i => brk ? (i <= km ? part(i, 0, km, 0, km ? 40 : 0) : n - 1 === km + 1 ? 100 : part(i, km + 1, n - 1, 50, 100))
    : n === 1 ? 50 : timed ? (ts[i] - t0) / (tn - t0) * 100 : i / (n - 1) * 100, Y = v => 100 - v / mx * 100;
  const P = i => `${(X(i) * 10).toFixed(1)} ${Y(vs[i]).toFixed(2)}`;
  // Les moyennes de vente (pointillés) et la cote relevée (trait plein) ne sont pas les mêmes mesures : elles ne sont plus reliées
  // entre elles (28/11/2026 : une moyenne 7 j à 388 € reliée à une cote à 200 € dessinait une chute qui n'a pas eu lieu).
  const k = pts.reduce((m, x, i) => (x[3] === 'moy' ? i : m), -1), cut = k < 0 ? 0 : k + 1;
  const sep = k >= 0 && cut < n; // des moyennes, puis au moins un relevé
  const solid = cut < n ? pts.slice(cut).map((x, j) => `${j ? 'L' : 'M'}${P(cut + j)}`).join(' ') : '';
  const dashed = k >= 1 && !o.labels ? pts.slice(0, k + 1).map((x, i) => `${i ? 'L' : 'M'}${P(i)}`).join(' ') : '';
  const a = sep ? cut : 0, d = pts.slice(a).map((x, i) => `${i ? 'L' : 'M'}${P(a + i)}`).join(' ');
  const up = vs[n - 1] >= vs[a], col = up ? 'var(--gain)' : 'var(--loss)';
  const fd = x => x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const data = esc(JSON.stringify(pts.map((x, i) => [x[2] || fd(x[0]), eur(x[1]), X(i), Y(x[1])])));
  // Dates sous la courbe : à leur place dans le temps, sans se chevaucher
  let ticks = brk ? [[0, fd(pts[0][0])], [X(km + 1), fd(pts[km + 1][0])], [100, fd(pts[n - 1][0])]] : pts.some(x => x[2] && x[3] !== 'moy') ? pts.map((x, i) => [X(i), x[2]]) : [[0, fd(pts[0][0])], ...(k >= 0 && cut < n - 1 ? [[X(cut), fd(pts[cut][0])]] : []), [100, fd(pts[n - 1][0])]];
  ticks = ticks.filter((t, i) => i === ticks.length - 1 ? true : ticks[ticks.length - 1][0] - t[0] >= 16).filter((t, i, a) => !i || t[0] - a[i - 1][0] >= 16 || i === a.length - 1);
  const tick = ([x, l], i, a) => `<span style="left:${x.toFixed(1)}%;transform:translateX(${i === 0 && x < 8 ? '0' : i === a.length - 1 && x > 92 ? '-100%' : '-50%'})">${esc(String(l))}</span>`;
  return `<div class="lc${o.labels ? ' lc-labs' : ''}${lcAnim(pts, label, o)}" data-pts="${data}" role="img" aria-label="${esc(label)}">
    ${o.labels ? '' : `<div class="lc-max" style="top:calc(${Y(mx / 1.08).toFixed(2)}% - 16px)">${eur(mx / 1.08)}</div>`}<div class="lc-zero">0</div>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="1000" y1="${Y(mx / 1.08).toFixed(2)}" y2="${Y(mx / 1.08).toFixed(2)}" class="lc-grid"/><line x1="0" x2="1000" y1="100" y2="100" class="lc-base"/>
      ${o.labels ? `<defs><linearGradient id="lcg${++LC_ID}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>` : ''}<path d="${d} L${(X(n - 1) * 10).toFixed(1)} 100 L${(X(a) * 10).toFixed(1)} 100 Z" fill="${o.labels ? `url(#lcg${LC_ID})` : col}" opacity="${o.labels ? 1 : .08}"/>${brk ? `<line x1="450" x2="450" y1="0" y2="100" class="lc-brk"/>` : ''}${dashed ? `<path d="${dashed}" fill="none" stroke="${col}" stroke-width="1.75" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>` : ''}<path d="${solid}" fill="none" stroke="${col}" stroke-width="${o.labels ? 2.5 : 1.75}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
    ${pts.map((x, i) => x[3] === 'moy' ? `<span class="lc-dot lc-moy" style="left:${X(i)}%;top:${Y(vs[i])}%;border-color:${o.labels ? 'var(--muted)' : col}"></span>` : '').join('')}
    ${o.labels && n - a <= 32 ? pts.slice(a, n - 1).map((x, j) => `<span class="lc-dot lc-jour" style="left:${X(a + j)}%;top:${Y(vs[a + j])}%;background:${col}"></span>`).join('') : ''}
    <span class="lc-dot" style="left:${X(n - 1)}%;top:${Y(vs[n - 1])}%;background:${col}"></span>
    <span class="lc-cur" hidden></span><span class="lc-tip" hidden></span>
  </div><div class="lc-x">${ticks.map(tick).join('')}</div>`;
}
const lcAnim = (pts, label, o) => {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const k = o.anim || label + '|' + pts.length + '|' + pts[0][1] + '|' + pts[pts.length - 1][1]; // fiche : une seule fois par carte
  if (LC_VUES.has(k)) return ''; LC_VUES.add(k); return ' lc-anim';
};
function lineChartAxe(pts, label, o) {
  // Tout est calculé dans la monnaie affichée : graduations rondes en livres ou en francs aussi (« £1,883 » avant le 24/12/2026)
  const cur = userCur(), rt = rate(cur), n = pts.length, vs = pts.map(x => x[1] * (rt || 1)), lo = Math.min(...vs), hi = Math.max(...vs);
  // Échelle (13/12/2026, « c'est lisible une échelle de 30 à 31 ? ») : au moins 20 % du prix de haut en bas (40 % : « trop large »), pour qu'une baisse
  // de 1 € sur 30 € reste un petit mouvement, et des graduations rondes (25 €, 30 €, 35 €) au lieu du plus haut et du plus bas.
  const cen = (hi + lo) / 2, span = Math.max((hi - lo) * 1.6, cen * 0.2, 0.04);
  const raw = span / 2, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw * 0.999);
  let y0 = Math.floor((cen - span / 2) / step) * step, y1 = Math.ceil((cen + span / 2) / step) * step;
  if (y0 < 0) { y1 -= y0; y0 = 0; }
  const ts = pts.map(x => x[0].getTime()), t0 = ts[0], tn = ts[n - 1];
  const X = i => (tn === t0 ? i / Math.max(1, n - 1) : (ts[i] - t0) / (tn - t0)) * 100, Y = v => (1 - (v - y0) / (y1 - y0)) * 100;
  const d = pts.map((x, i) => `${i ? 'L' : 'M'}${(X(i) * 10).toFixed(1)} ${Y(vs[i]).toFixed(2)}`).join(' ');
  const dv = vs[n - 1] - vs[0], col = Math.abs(dv) < 0.005 ? 'var(--muted)' : dv > 0 ? 'var(--gain)' : 'var(--loss)';
  const fd = x => x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const data = esc(JSON.stringify(pts.map((x, i) => [fd(x[0]), eur(x[1]), X(i), Y(vs[i])])));
  const g = 'lcg' + (++LC_ID);
  // 61 hauteurs régulières de gauche à droite : la courbe suivante part de celle-ci (changement de période, comme sur Indices)
  const ys = []; for (let k = 0, j = 0; k <= 60; k++) { const x = k * 100 / 60; while (j < n - 2 && X(j + 1) < x) j++; const a = X(j), b = X(Math.min(j + 1, n - 1)), u = b === a ? 0 : Math.min(1, Math.max(0, (x - a) / (b - a))); ys.push(+(Y(vs[j]) + (Y(vs[Math.min(j + 1, n - 1)]) - Y(vs[j])) * u).toFixed(2)); }
  const axe = []; for (let v = y1; v >= y0 - step / 2; v -= step) axe.push(+v.toFixed(6));
  const grad = v => money(v, rt ? cur : 'EUR', step >= 1 ? 0 : 2);
  // Place des prix à gauche : « 2 250 € » passait sous la courbe (24/12/2026)
  const place = Math.ceil(Math.max(...axe.map(v => [...grad(v)].reduce((w, ch) => w + (/\d/.test(ch) ? 7.7 : /[\s.,'’]/.test(ch) ? 3.5 : 8.5), 8)))), marge = place > 44 ? ` style="--lc-g:${place}px"` : '';
  // Dates : début, fin, et le milieu quand il y a la place
  const mid = n > 6 ? Math.round((n - 1) / 2) : -1;
  const ticks = [[0, fd(pts[0][0]), '0'], ...(mid > 0 ? [[X(mid), fd(pts[mid][0]), '-50%']] : []), [100, fd(pts[n - 1][0]), '-100%']];
  return `<div class="lc lc-axe${o.morph ? '' : lcAnim(pts, label, o)}" data-pts="${data}" data-ys="${ys.join(' ')}" data-col="${col}" role="img" aria-label="${esc(label)}"${marge}>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${col}" stop-opacity=".24"/><stop offset="1" style="stop-color:${col}" stop-opacity="0"/></linearGradient></defs>
      ${axe.map(v => `<line x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" class="lc-grid"/>`).join('')}<line x1="0" x2="1000" y1="100" y2="100" class="lc-base"/>
      <path class="lc-aire" d="${d} L1000 100 L0 100 Z" fill="url(#${g})"/><path class="lc-trait" d="${d}" fill="none" style="stroke:${col}" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>
    ${axe.map(v => `<span class="lc-yv" style="top:${Y(v).toFixed(2)}%">${grad(v)}</span>`).join('')}
    ${n <= 40 ? pts.slice(0, -1).map((x, i) => `<span class="lc-dot lc-jour" style="left:${X(i)}%;top:${Y(vs[i])}%;background:${col}"></span>`).join('') : ''}
    <span class="lc-dot lc-fin" style="left:100%;top:${Y(vs[n - 1])}%;background:${col}"></span>
    <span class="lc-cur" hidden></span><span class="lc-tip" hidden></span>
  </div><div class="lc-x"${marge}>${ticks.map(([x, l, t]) => `<span style="left:${x.toFixed(1)}%;transform:translateX(${t})">${esc(l)}</span>`).join('')}</div>`;
}
// Survol à la souris, et toucher sur téléphone (le doigt posé ou glissé sur la courbe montre le prix du jour)
const lcPoint = e => {
  const lc = e.target.closest && e.target.closest('.lc'); document.querySelectorAll('.lc-tip:not([hidden]),.lc-cur:not([hidden])').forEach(el => { if (!lc || !lc.contains(el)) el.hidden = true; });
  if (!lc) return;
  const pts = JSON.parse(lc.dataset.pts), r = lc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100;
  let best = pts[0]; for (const p of pts) if (Math.abs(p[2] - x) < Math.abs(best[2] - x)) best = p;
  const tip = lc.querySelector('.lc-tip'), cur = lc.querySelector('.lc-cur');
  tip.hidden = cur.hidden = false; tip.textContent = best[0] + ' · ' + best[1];
  cur.style.left = best[2] + '%'; cur.style.top = best[3] + '%';
  tip.style.left = Math.min(Math.max(best[2], 15), 85) + '%';
};
document.addEventListener('pointermove', lcPoint);
document.addEventListener('pointerdown', lcPoint);
