'use strict';
/* Petites courbes de prix dans la recherche « Par collection » (24/12/2026, demande de Jérémie).
   Cartes : la valeur du set complet ; Scellés : la display du set, ou son ETB s'il n'a pas de display.
   Données : data/courbes/<jeu>.json (outils/courbes_sets.py, refait à chaque mise en ligne). Sans ce fichier, la liste reste sans courbe.
   Pointillés = le prix de départ du % affiché dessous : le premier relevé des 30 jours, sans les pics, comme sur les fiches et les Indices.
   Tracé de gauche à droite, une fois, quand la ligne arrive à l'écran ; déjà dessinée si on défile vite. */
(() => {
  const DATA = new Map(); // jeu → données ; null : fichier absent ; 'attend' : en route
  const ROUTE = new Map(); // jeu → lecture en route (attendue par rechercheAvance, app/jeux.js : sinon l'écran est redessiné juste après)
  const prete = g => {
    if (!DATA.has(g)) {
      DATA.set(g, 'attend');
      ROUTE.set(g, fetch('data/courbes/' + g + '.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
        DATA.set(g, d && d.j && d.sets ? d : null);
        const redessine = () => { if (g === GAME && document.querySelector('.cs')) render(); };
        if (window.CallItOnglets) CallItOnglets.apres(redessine); else redessine();
      }));
    }
    return ROUTE.get(g);
  };
  const lesDonnees = () => { prete(GAME); return DATA.get(GAME); };
  const points = (d, a) => { const t0 = new Date(d.start + 'T12:00:00').getTime(); return a.map((v, i) => v == null ? null : [new Date(t0 + d.j[i] * 864e5), v / 100]).filter(Boolean); };
  // Même échelle que la mini-courbe du Mode Live (bulle.js) : au moins 12 % de haut en bas, une cote stable reste plate
  function dessin(P, base, sens) {
    const v = P.map(p => p[1]), lo = Math.min(base, ...v), hi = Math.max(base, ...v), mid = (lo + hi) / 2, span = Math.max(hi - lo, mid * 0.12) || 1;
    const a = P[0][0], z = P[P.length - 1][0] - a || 1, y = x => (12 - (x - mid) / span * 18).toFixed(1);
    const l = P.map(p => ((p[0] - a) / z * 80).toFixed(1) + ',' + y(p[1])).join(' '), b = y(base);
    return `<span class="cs-w"><span class="cs-v"><svg class="${sens}" viewBox="0 0 80 24" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="80" y1="${b}" y2="${b}" stroke="currentColor" stroke-dasharray="2 2.5" opacity=".55" vector-effect="non-scaling-stroke"/><polygon points="0,24 ${l} 80,24" fill="currentColor" opacity=".13"/><polyline points="${l}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></span></span>`;
  }
  const signe = x => (x > 0 ? 'gain' : x < 0 ? 'loss' : 'zero');
  const bloc = (cle, trait, pc) => `<span class="cs${VUES.has(cle) ? ' vu' : ''}" data-cs="${esc(cle)}">${trait || '<span class="cs-w"></span>'}<span class="cs-pc">${pc ? esc(F('{0} j', moversJours())) + ' ' + pc : ''}</span></span>`;

  // Set de cartes : ix = setIndex(). '' : pas de courbe pour ce set, la ligne garde ses textes
  function set(st, ix) {
    const d = lesDonnees(); if (!d || !ix || ix.full.n < 3 || ix.full.ch == null) return '';
    const cle = GAME + ':' + st.reg + ':' + st.id;
    if (d === 'attend') return bloc(cle, '', pct(ix.full.ch));
    const a = d.sets[st.reg + ':' + st.id]; if (!a) return '';
    const P = points(d, a), v = ix.full.v;
    // La courbe finit sur le prix affiché à côté : si les deux ne sont pas du même jour, mieux vaut pas de courbe
    if (P.length < 2 || Math.abs(P[P.length - 1][1] / v - 1) > 0.02) return '';
    return bloc(cle, dessin(P, P[0][1], signe(Math.round(ix.full.ch * 1000))), pct(ix.full.ch));
  }
  // Scellés d'un set : { ligne : « Display 168 € », courbe } ou null. Mêmes produits que SCELLES dans outils/courbes_sets.py
  function produit(st, items) {
    const l = items.filter(x => !x.asia && sPrice(x)), exact = t => l.find(x => x.name === st.name.en + ' ' + t);
    return exact('Booster Box') || l.find(x => /Booster Box$/.test(x.name) && !/Enhanced/.test(x.name)) || exact('Elite Trainer Box') || l.find(x => /Elite Trainer Box$/.test(x.name) && !/Center/.test(x.name)) || null;
  }
  function scelle(st, items) {
    const d = st && lesDonnees(), x = d && produit(st, items); if (!x) return null;
    const ligne = F(/Elite Trainer/.test(x.name) ? 'ETB {0}' : 'Display {0}', eur(sPrice(x))), cle = 'scelle:' + x.id;
    if (d === 'attend') return { ligne, courbe: bloc(cle, '', '') };
    const a = d.scelles && d.scelles[x.id], brut = a ? points(d, a) : [], P = cleanSeries(brut).pts;
    if (P.length < 2) return null;
    const dp = Math.round((P[P.length - 1][1] / P[0][1] - 1) * 100);
    return { ligne, courbe: bloc(cle, dessin(P, P[0][1], signe(dp)), `<b class="${signe(dp)}">${dp > 0 ? '+' : dp < 0 ? '−' : ''}${Math.abs(dp)} %</b>`) };
  }

  /* Tracé */
  const VUES = new Set();
  let sy = 0, st = 0, vite = 0;
  addEventListener('scroll', () => { const t = performance.now(); vite = Math.abs(scrollY - sy) / Math.max(1, t - st); sy = scrollY; st = t; }, { passive: true });
  const obs = new IntersectionObserver(es => {
    const pose = vite < 0.9 || performance.now() - st > 120; let k = 0; // défilement rapide : tracer plusieurs courbes à la fois saccade
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const c = e.target; obs.unobserve(c); VUES.add(c.dataset.cs); c.classList.add('vu');
      if (!pose) continue;
      c.style.setProperty('--cs-d', k++ * 60 + 'ms'); c.classList.add('trace');
      c.addEventListener('animationend', () => c.classList.remove('trace'), { once: true });
    }
  }, { rootMargin: innerWidth < 700 ? '0px 0px -84px 0px' : '0px' }); // au téléphone, la barre du bas cache la fin de l'écran
  const verifier = () => document.querySelectorAll('.cs:not(.vu):not([data-o])').forEach(c => { if (c.querySelector('svg')) { c.dataset.o = '1'; obs.observe(c); } });
  // Les lignes hors de l'écran cessent d'être dessinées une fois affichées une première fois, quand le navigateur connaît leur hauteur.
  // Dès leur arrivée, chacune prenait une hauteur supposée le temps d'une image : la liste des Scellés descendait puis remontait (25/12/2026)
  let prevu = false; // une seule fois pour toutes les modifications d'une même image
  const alleger = () => { if (prevu) return; prevu = true; requestAnimationFrame(() => requestAnimationFrame(() => { prevu = false; document.querySelectorAll('.seal-coll:not(.cs-r) > .cs').forEach(c => c.parentNode.classList.add('cs-r')); })); };
  new MutationObserver(() => { verifier(); alleger(); }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

  window.CallItCourbes = { set, scelle, prete };
})();
