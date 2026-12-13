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
    cibles.slice(0, 6).forEach(el => el.animate([{ opacity: 0, transform: `translateX(${sens * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' }));
  }
  document.addEventListener('click', e => {
    if (calme()) return;
    const it = e.target.closest && e.target.closest('a, button'); if (!it) return;
    const row = it.parentElement; if (!row || !row.matches(ROW)) return;
    const l = items(row), i = l.indexOf(it), olds = l.filter(actif);
    if (i < 0 || olds.length !== 1 || olds[0] === it) return;
    const de = olds[0].getBoundingClientRect(), iOld = l.indexOf(olds[0]), k = cle(row), ancienL = row.scrollLeft;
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
