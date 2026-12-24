/* CallIt! · Onglets qui glissent (13/12/2026, revue des écrans : « des changements qui font un peu vieux »).
   Pour toutes les rangées d'onglets à choix unique (.face, .ce-seg, .chips) : la pastille glisse de l'ancien onglet
   vers le nouveau, et le contenu en dessous arrive en glissant un peu dans le sens du geste (200 ms).
   Rien ne change dans les écrans : on regarde le clic, on attend le nouvel affichage, puis on anime.
   Réglage « moins d'animations » de l'appareil : rien ne bouge. */
(() => {
  const calme = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || (typeof calmMotion === 'function' && calmMotion());
  const ROW = '.face, .ce-seg, .chips';
  const actif = el => el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true';
  const items = row => [...row.children].filter(x => x.matches('a, button'));
  const cle = row => row.className.trim().split(/\s+/).sort().join('.');
  // « + Dossier », ou la langue et l'état à côté d'un filtre allumé, ne sont pas des onglets : ils ouvrent une fenêtre ou une autre page.
  // On attendait qu'ils s'allument, et l'écran restait figé 0,6 s (24/12/2026)
  const chemin = a => (a.getAttribute('href') || '').split('?')[0];
  const memeSorte = (a, b, row) => a.tagName === b.tagName && a.dataset.act === b.dataset.act && (!row.matches('.chips') || chemin(a) === chemin(b));
  function glisse(row, de, vers, ancienL) {
    const r = row.getBoundingClientRect(), b = vers.getBoundingClientRect(), cs = getComputedStyle(vers);
    if (!cs.backgroundColor || cs.backgroundColor === 'rgba(0, 0, 0, 0)') return;
    const g = document.createElement('span'); g.className = 'og-ghost';
    if (getComputedStyle(row).position === 'static') row.style.position = 'relative';
    Object.assign(g.style, { left: (b.left - r.left + row.scrollLeft) + 'px', top: (b.top - r.top) + 'px', width: b.width + 'px', height: b.height + 'px', borderRadius: cs.borderRadius, background: cs.backgroundColor });
    row.insertBefore(g, row.firstChild); row.classList.add('og-row');
    const dx = de.left - b.left - (row.scrollLeft - ancienL), dy = de.top - b.top;
    vers.classList.add('og-cache');
    const a = g.animate([{ transform: `translate(${dx}px, ${dy}px) scaleX(${de.width / b.width})`, transformOrigin: 'left' }, { transform: 'none', transformOrigin: 'left' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    const fin = () => { g.remove(); vers.classList.remove('og-cache'); row.classList.remove('og-row'); };
    a.onfinish = fin; a.oncancel = fin;
  }
  function contenu(row, sens) {
    if (row.closest('[data-og-seul]')) return; // l'écran anime lui-même son contenu (Indices : podium qui se retourne)
    const app = document.getElementById('app'); if (!app) return;
    let bloc = row; while (bloc.parentElement && bloc.parentElement !== app) bloc = bloc.parentElement;
    if (bloc.parentElement !== app) return;
    let n = bloc.nextElementSibling;
    // le contenu : ce qui suit la rangée dans son bloc, puis les blocs suivants de l'écran (sans la barre du bas)
    const cibles = [];
    if (bloc !== row) { let s = row.nextElementSibling; while (s) { cibles.push(s); s = s.nextElementSibling; } }
    while (n) { if (!n.matches('.tabs, script, dialog')) cibles.push(n); n = n.nextElementSibling; }
    // Sans transparence (audit des animations, 13/12/2026) : seules les positions bougent, les cartes ne sont jamais vues en fondu
    cibles.slice(0, 6).forEach(el => el.animate([{ transform: `translateX(${sens * 28}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }));
  }
  // Avec les transitions de vue du navigateur : l'ancien contenu part sur le côté pendant que le nouveau arrive, d'un seul
  // mouvement, comme quand on fait glisser des pages ; en-tête, rangée d'onglets et barre du bas ne bougent pas.
  function carrousel(e, it, row, i, iOld, de, k, ancienL) {
    const nomme = (el, n) => { if (el) el.style.viewTransitionName = n; };
    // Ce qui est au-dessus de la rangée touchée reste en place aussi : les jeux et les onglets de Ma collection partaient sur le côté
    // et revenaient, identiques, entre le titre et la rangée qui ne bougeaient pas (24/12/2026)
    let poses = [];
    const ote = () => { poses.forEach(el => nomme(el, '')); poses = []; };
    const pose = r => {
      ote(); poses = ['#app > .top', '#app .ce-games', '#app .ce-seg'].map(s => document.querySelector(s));
      ['og-entete', 'og-jeux', 'og-seg'].forEach((n, j) => { const el = poses[j]; if (el && el !== r && (!j || el.compareDocumentPosition(r) & 4)) nomme(el, n); }); // & 4 : la rangée est plus bas
      nomme(r, 'og-puces'); poses.push(r);
    };
    e.preventDefault(); e.stopImmediatePropagation();
    pose(row);
    vtClasse('vt-puces', i > iOld ? 'd' : 'g');
    const vt = document.startViewTransition(() => new Promise(res => {
      ote();
      window.ogSansFondu = true; // l'onglet change parfois d'adresse (Vendre, 24/12/2026) : pas une deuxième animation par-dessus
      it.dataset.ogRelance = '1'; it.click(); delete it.dataset.ogRelance;
      const t0 = performance.now();
      const tente = () => {
        const rows = row.isConnected ? [row] : [...document.querySelectorAll(ROW)].filter(r => cle(r) === k);
        for (const r of rows) { const l2 = items(r), v = l2[i]; if (v && actif(v) && l2.filter(actif).length === 1) { pose(r); glisse(r, de, v, ancienL); return res(); } }
        if (performance.now() - t0 < 600) setTimeout(tente, 16); else res();
      };
      tente();
    }));
    vtSuivre(vt, () => { ote(); window.ogSansFondu = false; }, VT_CLASSES); // app.js : ne range pas la transition suivante
  }
  document.addEventListener('click', e => {
    if (calme()) return;
    const it = e.target.closest && e.target.closest('a, button'); if (!it || it.dataset.ogRelance) return;
    const row = it.parentElement; if (!row || !row.matches(ROW)) return;
    const l = items(row), i = l.indexOf(it), olds = l.filter(actif);
    if (i < 0 || olds.length !== 1 || olds[0] === it || !memeSorte(it, olds[0], row)) return;
    const de = olds[0].getBoundingClientRect(), iOld = l.indexOf(olds[0]), k = cle(row), ancienL = row.scrollLeft;
    // Le glissé de tout le contenu est réservé aux onglets d'écran, en haut de page (Ma collection, Recherche…) ; un choix plus bas
    // (période d'une courbe, filtre dans une fiche) ne fait glisser que ce qui le suit
    // et une fenêtre posée par-dessus l'écran (atelier de dessin d'un classeur, 23/12/2026) n'est pas une page : y changer d'outil
    // faisait défiler toute la page comme un rechargement
    const ecran = document.getElementById('app'), enHaut = !!ecran && ecran.contains(row) && row.getBoundingClientRect().top + window.scrollY < 320;
    if (enHaut && document.startViewTransition && !row.closest('[data-og-seul]') && !document.documentElement.classList.contains('vt-glisse')) return carrousel(e, it, row, i, iOld, de, k, ancienL);
    if (it.tagName === 'A') { window.ogSansFondu = true; setTimeout(() => { window.ogSansFondu = false; }, 600); } // onglet = lien : pas de fondu de toute la page, seul le contenu glisse
    const t0 = performance.now();
    let fait = false;
    // On guette le nouvel affichage dès qu'il est posé (avant que l'écran ne soit peint), sinon on voit une image
    // du nouveau contenu en entier puis il disparaît pour revenir en glissant : le « flash ».
    const essaie = () => {
      if (fait) return true;
      const rows = row.isConnected ? [row] : [...document.querySelectorAll(ROW)].filter(r => cle(r) === k);
      for (const r of rows) {
        const l2 = items(r), v = l2[i];
        if (v && actif(v) && l2.filter(actif).length === 1) { fait = true; obs.disconnect(); glisse(r, de, v, ancienL); contenu(r, i > iOld ? 1 : -1); return true; }
      }
      return false;
    };
    const obs = new MutationObserver(() => { essaie(); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-selected'] });
    const cherche = () => { if (essaie()) return; if (performance.now() - t0 < 500) requestAnimationFrame(cherche); else obs.disconnect(); };
    requestAnimationFrame(cherche);
  }, true);
})();
