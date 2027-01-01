'use strict';
/* Indices de prix : courbe de l'indice et petit graphique par carte (demande du 12/12/2026).
   Les deux viennent des relevés du matin (historique/NN.json, les mêmes que la courbe d'une fiche carte).
   Indice d'un jour = la somme des cotes relevées ce matin-là pour ses cartes. Une carte pas relevée un matin garde
   sa dernière cote connue (ou la première, avant son premier relevé) : un trou dans le relevé ne fait pas une chute.
   Le dernier point est donc la somme des cotes du dernier relevé, le chiffre affiché au-dessus. */
(() => {
  let per = 30, data = null; // période choisie (jours) ; séries chargées pour l'indice affiché
  let avant = null, morph = false; // forme et couleur de la courbe affichée, pour passer en douceur à la suivante

  // Courbe lissée qui ne dépasse jamais les points (interpolation monotone) : pas de faux sommet entre deux relevés
  function lisse(P) {
    const n = P.length, f = x => x.toFixed(2);
    if (n < 3) return P.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ');
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0] || 1e-6; m[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    let d = `M${f(P[0][0])} ${f(P[0][1])}`;
    for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += ` C${f(P[i][0] + h)} ${f(P[i][1] + t[i] * h)} ${f(P[i + 1][0] - h)} ${f(P[i + 1][1] - t[i + 1] * h)} ${f(P[i + 1][0])} ${f(P[i + 1][1])}`; }
    return d;
  }
  const fd = (t, long) => new Date(t).toLocaleDateString(LOCALE, long ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
  const couleur = ch => Math.abs(ch) < 0.005 ? 'var(--muted)' : ch > 0 ? 'var(--gain)' : 'var(--loss)';

  async function charge(cards) {
    const fichiers = new Map();
    for (const c of cards) if (c.cm) fichiers.set(histCle(c.cm, c), null);
    await Promise.all([...fichiers.keys()].map(async n => {
      let h = HIST.get(n);
      if (!h) { try { const r = await fetch('historique/' + n + '.json', { cache: 'no-cache' }); h = r.ok ? await r.json() : null; } catch (e) { h = null; } if (h) HIST.set(n, h); }
      fichiers.set(n, h);
    }));
    // Une série par carte : [[date en ms, cote en €], …], sans les pics du dernier mois, comme pour le % de la carte (cleanSeries). Elle
    // s'arrête au guide de prix affiché (histPts) : le dernier point reste la cote affichée, et la somme celle du chiffre au-dessus.
    const series = cards.map(c => {
      const h = c.cm && fichiers.get(histCle(c.cm, c)), l = h ? histPts(h, c.cm) : []; if (!l.length) return [];
      const de = l[l.length - 1][0].getTime() - 30 * 864e5 - 36e5, mois = p => p[0].getTime() >= de;
      return [...l.filter(p => !mois(p)), ...cleanSeries(l.filter(mois)).pts].map(p => [p[0].getTime(), p[1]]);
    });
    // Indice : chaque jour où au moins une carte a été relevée
    const jours = [...new Set(series.flat().map(p => p[0]))].sort((a, b) => a - b);
    const idx = jours.map(t => [t, series.reduce((s, sr) => {
      if (!sr.length) return s;
      let v = sr[0][1]; for (const p of sr) { if (p[0] > t) break; v = p[1]; }
      return s + v;
    }, 0)]);
    return { series, idx };
  }

  const montreCh = () => { const V = indices().vint, e = document.getElementById('ixch'); V.lu = true; if (e) { e.firstElementChild.outerHTML = pct(V.ch); e.style.visibility = ''; } };
  function dessineIndice(box, pts) {
    if (pts.length < 2) { montreCh(); box.innerHTML = `<div class="small">${tr('La courbe de l’indice apparaîtra après quelques relevés.')}</div>`; return; }
    const av = histAvail(pts.map(p => [new Date(p[0]), p[1]]));
    const p = av.includes(per) ? per : av.filter(n => n <= per).pop() || av[0];
    const tn = pts[pts.length - 1][0], vis = pts.filter(x => x[0] >= tn - p * 864e5 - 36e5);
    // Échelle (13/12/2026, « de 44 215 à 43 115 », comme la courbe d'une fiche) : au moins 20 % de la valeur de haut en bas (40 % : « trop large »),
    // pour qu'une baisse de 3 % reste un petit mouvement, et des graduations rondes au lieu du plus haut et du plus bas.
    const vs = vis.map(x => x[1]), lo = Math.min(...vs), hi = Math.max(...vs), cen = (hi + lo) / 2, span = Math.max((hi - lo) * 1.6, cen * 0.2, 0.04);
    const raw = span / 2, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw * 0.999);
    let y0 = Math.floor((cen - span / 2) / step) * step, y1 = Math.ceil((cen + span / 2) / step) * step;
    if (y0 < 0) { y1 -= y0; y0 = 0; }
    const grads = []; for (let v = y1; v >= y0 - step / 2; v -= step) grads.push(v);
    const t0 = vis[0][0], X = t => (tn === t0 ? 1 : (t - t0) / (tn - t0)) * 1000, Y = v => (1 - (v - y0) / (y1 - y0)) * 100;
    const ch = vs[vs.length - 1] / vs[0] - 1;
    // Le chiffre du haut, « sur 30 jours », est celui de la courbe (01/01/2027 : +0,2 % au-dessus d'une courbe à -1,2 %). L'addition des évolutions
    // laissait de côté les cartes sans évolution connue ; il attend donc la courbe, caché, à sa place.
    const mois = pts.filter(x => x[0] >= tn - 30 * 864e5 - 36e5), V = indices().vint; V.ch = mois[mois.length - 1][1] / mois[0][1] - 1; montreCh();
    const col = couleur(ch), d = lisse(vis.map(x => [X(x[0]), Y(x[1])]));
    const tip = esc(JSON.stringify(vis.map(x => [fd(x[0]), eur(x[1]), X(x[0]) / 10, Y(x[1])])));
    box.innerHTML = `<div class="hp">${HIST_PER.map(([n, l]) => `<button class="chip${p === n ? ' on' : ''}" data-act="ixper" data-v="${n}" ${av.includes(n) ? '' : `disabled title="${esc(tr('Pas encore assez de jours relevés'))}"`}>${tr(l)}</button>`).join('')}</div>
      <div class="lc ix-lc" data-pts="${tip}" role="img" aria-label="${esc(tr('Historique de l’indice'))}">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ixg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${col}" stop-opacity=".2"/><stop offset="1" style="stop-color:${col}" stop-opacity="0"/></linearGradient></defs>
          ${grads.map(v => `<line x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" class="lc-grid"/>`).join('')}
          <path class="ix-aire" d="${d} L1000 100 L0 100 Z" fill="url(#ixg)"/><path class="ix-trait" d="${d}" fill="none" style="stroke:${col}" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
        ${vis.length <= 40 ? vis.map(x => `<span class="ix-pt" style="left:${(X(x[0]) / 10).toFixed(2)}%;top:${Y(x[1]).toFixed(2)}%;background:${col}"></span>`).join('') : ''}
        ${grads.map(v => `<span class="ix-v" style="top:${Y(v).toFixed(2)}%">${eur(v)}</span>`).join('')}
        <span class="lc-cur" hidden></span><span class="lc-tip" hidden></span>
      </div>
      <div class="ix-x ix-x-axe"><span>${fd(t0)}</span><span>${fd(tn)}</span></div>
      <div class="small ix-cle">${F('{0} depuis le {1} · la somme des cotes, relevée chaque matin', pct(ch), fd(t0, true))}</div>`;
    const P = vis.map(x => [X(x[0]), Y(x[1])]), R = echantillons(P);
    if (morph && avant && !calme()) transforme(box, avant, R, col, d);
    morph = false; avant = { R, col };
    return t0;
  }

  // Changement de période (demande du 12/12/2026) : l'ancienne courbe se transforme en la nouvelle,
  // et sa couleur passe de l'une à l'autre (rouge ↔ vert). Les deux courbes sont ramenées à 61 points pour le passage.
  const N = 60;
  function echantillons(P) {
    const R = []; let j = 0;
    for (let k = 0; k <= N; k++) {
      const x = k * 1000 / N; while (j < P.length - 2 && P[j + 1][0] < x) j++;
      const a = P[j], b = P[Math.min(j + 1, P.length - 1)], u = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
      R.push(a[1] + (b[1] - a[1]) * u);
    }
    return R;
  }
  function transforme(box, de, R, col, dFinal) {
    const lc = box.querySelector('.ix-lc'), trait = lc.querySelector('.ix-trait'), aire = lc.querySelector('.ix-aire'), stops = lc.querySelectorAll('stop');
    const pose = Y => { const d = lisse(Y.map((y, k) => [k * 1000 / N, y])); trait.setAttribute('d', d); aire.setAttribute('d', d + ' L1000 100 L0 100 Z'); };
    lc.classList.add('ix-morph');
    trait.style.stroke = de.col; stops.forEach(st => { st.style.stopColor = de.col; }); pose(de.R);
    void lc.offsetWidth; // couleur de départ posée, la transition CSS mène à la nouvelle
    trait.style.stroke = col; stops.forEach(st => { st.style.stopColor = col; });
    const t0 = performance.now(), D = 650, ease = t => 1 - Math.pow(1 - t, 3);
    const pas = now => {
      if (!lc.isConnected) return;
      const t = Math.min(1, (now - t0) / D), e = ease(t);
      if (t < 1) { pose(de.R.map((y, k) => y + (R[k] - y) * e)); requestAnimationFrame(pas); }
      else { trait.setAttribute('d', dFinal); aire.setAttribute('d', dFinal + ' L1000 100 L0 100 Z'); }
    };
    requestAnimationFrame(pas);
  }

  function dessineCartes(series, t0) {
    const W = 200, H = 40;
    document.querySelectorAll('.ix-line .ix-spark').forEach(el => {
      const sr = (series[+el.dataset.i] || []).filter(p => p[0] >= t0 - 36e5);
      if (sr.length < 2) { el.innerHTML = ''; return; }
      const vs = sr.map(p => p[1]), mn = Math.min(...vs), mx = Math.max(...vs), flat = mx === mn;
      // Échelle d'au moins 6 % de la cote : +1 % ne doit pas ressembler à une flambée
      const rg = Math.max(mx - mn, (mx + mn) / 2 * 0.06), base = (mx + mn) / 2 - rg / 2;
      const a = sr[0][0], b = sr[sr.length - 1][0];
      const P = sr.map(([t, v]) => [(t - a) / (b - a || 1) * W, flat ? H * 0.55 : 4 + (1 - (v - base) / rg) * (H - 10)]);
      // Un petit point à chaque relevé où la cote a changé (demande du 13/12/2026) ; le gros point = aujourd'hui
      const ch = vs[vs.length - 1] / vs[0] - 1, col = couleur(ch), d = lisse(P), g = 'ixs' + el.dataset.i, z = P[P.length - 1];
      el.innerHTML = `<svg viewBox="-3 -3 ${W + 6} ${H + 6}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
        <line x1="0" x2="${W}" y1="${P[0][1].toFixed(2)}" y2="${P[0][1].toFixed(2)}" class="ix-dep" vector-effect="non-scaling-stroke"/>
        <path d="${d} L${W} ${H} L0 ${H} Z" fill="url(#${g})"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg>
        ${P.slice(1, -1).map((q, k) => vs[k + 1] !== vs[k] ? `<b style="left:${(q[0] / W * 100).toFixed(1)}%;top:${((q[1] + 3) / (H + 6) * 100).toFixed(1)}%;background:${col}"></b>` : '').join('')}
        <i style="left:${(z[0] / W * 100).toFixed(1)}%;top:${((z[1] + 3) / (H + 6) * 100).toFixed(1)}%;background:${col}"></i>
        <em>${flat ? tr('stable') : eur(mn) + ' – ' + eur(mx)}</em>`;
      el.title = F('{0} → {1} depuis le {2}', eur(vs[0]), eur(vs[vs.length - 1]), fd(sr[0][0], true));
    });
    const h = document.querySelector('#ixhead .ix-spark'); if (h) h.textContent = F('Depuis le {0}', fd(t0));
  }

  // Tracé animé (demande du 12/12/2026, sobre) : seulement après un geste (arrivée sur la page,
  // onglet, période). Si l'écran se redessine pendant le tracé, il reprend là où il en était (délai négatif) ;
  // les petites courbes se tracent une seule fois, en arrivant à l'écran.
  const DUREE = 900;
  let debut = 0, attend = true, faites = new Set(), vue = null;
  const geste = () => { attend = true; faites = new Set(); };
  const calme = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function trace(box) {
    if (calme()) return;
    if (attend) { attend = false; debut = performance.now(); } // l'horloge part quand la courbe apparaît
    const ecoule = performance.now() - debut, lc = box.querySelector('.ix-lc');
    if (lc && ecoule < DUREE && !lc.classList.contains('ix-morph')) { lc.classList.add('ix-trace'); lc.style.setProperty('--ix-d', -Math.round(ecoule) + 'ms'); }
    if (vue) vue.disconnect();
    if (!('IntersectionObserver' in window)) return;
    vue = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('ix-trace'); faites.add(e.target.dataset.i); vue.unobserve(e.target); } }), { rootMargin: '0px 0px 25% 0px' });
    document.querySelectorAll('.ix-line .ix-spark').forEach(el => { if (el.firstChild && !faites.has(el.dataset.i)) { el.classList.add('ix-avant'); vue.observe(el); } });
  }

  function dessine() {
    const box = document.getElementById('ixhist'); if (!box || !data) return;
    const t0 = dessineIndice(box, data.idx);
    if (t0 != null) dessineCartes(data.series, t0);
    trace(box);
  }

  // Le temps de lire les relevés : les mêmes lignes que la courbe (périodes, courbe, dates, légende), pour que la liste des 100 cartes
  // ne descende pas de 60 px à son arrivée (25/12/2026)
  const attente = () => `<div class="hp">${HIST_PER.map(([n, l]) => `<button class="chip${n === per ? ' on' : ''}" disabled>${tr(l)}</button>`).join('')}</div><div class="ix-attente"></div><div class="ix-x ix-x-axe">&nbsp;</div>
      <div class="small ix-cle" style="visibility:hidden">${F('{0} depuis le {1} · la somme des cotes, relevée chaque matin', pct(indices().vint.ch), fd(Date.now() - per * 864e5, true))}</div>`;

  // Bandeau sombre (12/12/2026, maquette validée) : la nébuleuse derrière tout le bloc, aux couleurs de la carte n° 1
  function nebuleuse() {
    const p = document.querySelector('.ix-sombre:not([data-neb])'); if (!p || !window.CallItAttente || !CallItAttente.nebuleuse) return;
    p.dataset.neb = '1'; const im = p.querySelector('.ix-f0 img, .ixp-r1 img');
    try { CallItAttente.nebuleuse(p, p.querySelector('.aa-bg'), im ? im.currentSrc || im.src : null, () => p.isConnected, true); } catch (e) { /* sans nébuleuse, le bandeau reste sombre */ }
  }

  window.idxCourbes = async () => {
    nebuleuse();
    const box = document.getElementById('ixhist'); if (!box) return;
    const cards = indices().vint.cards, cle = GAME + ':' + cards.map(c => c.key).join(',');
    if (data && data.cle === cle) { dessine(); return; }
    box.innerHTML = attente();
    const r = await charge(cards);
    data = Object.assign(r, { cle });
    dessine();
  };

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act="ixper"]'); if (!b || b.disabled) return;
    per = +b.dataset.v; morph = !!avant; geste(); dessine();
  });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-act="idx"]')) geste(); }, true);
  window.addEventListener('hashchange', () => { if (/^#\/indices/.test(location.hash)) geste(); });
})();
