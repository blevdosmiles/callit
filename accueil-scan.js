/* CallIt! · « Scanne ta carte » sur l'accueil (30/11/2026, demande de Jérémie).
   1. Le grand bouton de l'accueil (dessiné par scanDay() dans app.js) : on y allume la nébuleuse de l'Analyse,
      teintée par la carte du jour.
   2. La fenêtre de la première visite : « Scanne ta carte et rejoins les Graders », une seule fois par appareil,
      2 secondes après l'arrivée sur l'accueil. Pas pour ceux qui arrivent par un lien (analyse, carte, centrage…).
   Étapes comptées dans GoatCounter : parcours/0-fenetre-scan-vue, -ok, -plus-tard et parcours/0-bouton-scan-accueil. */
(() => {
  const VU = 'callit.v1.scanpop';
  const arrivee = location.hash; // l'adresse d'arrivée, avant que l'appli la change
  const parLien = !/^(#\/?)?$/.test(arrivee);
  const etape = n => { if (window.CallItEtape) CallItEtape(n); };
  const lu = () => { try { return localStorage.getItem(VU); } catch (e) { return '1'; } };
  const note = () => { try { localStorage.setItem(VU, '1'); } catch (e) {} };
  const srcDe = root => { const im = root && root.querySelector('img'); return im && im.complete && im.naturalWidth > 0 ? (im.currentSrc || im.src) : ''; }; // seulement une image vraiment chargée

  function allumer() {
    if (!window.CallItAttente || !CallItAttente.nebuleuse) return;
    document.querySelectorAll('.scd .scd-st:not([data-neb])').forEach(st => {
      st.dataset.neb = '1';
      try { CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), srcDe(st) || null, () => st.isConnected, true); } catch (e) {}
    });
  }

  let attente = null, ouverte = false;
  function fermer(el, back, pourquoi) {
    if (!ouverte) return; ouverte = false; el.remove(); back.remove(); document.removeEventListener('keydown', fermer.k); window.removeEventListener('hashchange', fermer.h);
    if (pourquoi) etape('parcours/0-fenetre-scan-' + pourquoi);
  }
  function ouvrir() {
    const tuile = document.querySelector('.scd'); if (!tuile || ouverte || lu()) return;
    const sh = location.hash; if (sh && sh !== '#/' && sh !== '#') return;
    note(); ouverte = true; etape('parcours/0-fenetre-scan-vue');
    const src = srcDe(tuile.querySelector('.scd-cw'));
    const cam = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';
    const back = document.createElement('div'); back.className = 'scs-back';
    const el = document.createElement('div'); el.className = 'scs'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'scs-t');
    el.innerHTML = `<div class="t5-st" style="--aa-w2:.7;--aa-w3:.5"><div class="aa-bg" aria-hidden="true"></div><span class="scs-grab" aria-hidden="true"></span>
      ${src ? `<div class="scs-cw" aria-hidden="true"><img src="${src}" alt=""><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i><span class="scs-ln"></span></div>` : ''}</div>
      <div class="scs-in"><h2 id="scs-t">${tr('Scanne ta première carte')}<br>${tr('et rejoins les Graders')}</h2>
      <p>${tr('Une photo suffit : on la reconnaît, on te donne sa cote et une note de son état.')}</p>
      <a class="btn primary" href="#/scanner" data-scneuf>${cam}${tr('Scanner')}</a>
      <button type="button" class="scs-later">${tr('Plus tard')}</button><small>${tr('Gratuit, sans compte.')}</small></div>`;
    document.body.append(back, el);
    // Image absente : on retire son cadre (écouteur ici, la règle de sécurité de la page refuse un onerror écrit dans la balise)
    const im = el.querySelector('.scs-cw img'); if (im) im.addEventListener('error', () => { if (im.parentNode) im.parentNode.remove(); });
    // On quitte l'accueil (bouton retour, lien) : la fenêtre ne reste pas par-dessus la page suivante
    fermer.h = () => { const h = location.hash; if (h && h !== '#/' && h !== '#') fermer(el, back); };
    window.addEventListener('hashchange', fermer.h);
    const st = el.querySelector('.t5-st');
    try { CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), src || null, () => st.isConnected, true); } catch (e) {}
    back.addEventListener('click', () => fermer(el, back, 'plus-tard'));
    el.querySelector('.scs-later').addEventListener('click', () => fermer(el, back, 'plus-tard'));
    el.querySelector('.btn.primary').addEventListener('click', e => {
      if (window.CallItScanSheet) { e.preventDefault(); fermer(el, back, 'ok'); window.CallItScanSheet(); return; }
      setTimeout(() => fermer(el, back, 'ok'), 0);
    });
    fermer.k = e => { if (e.key === 'Escape') fermer(el, back, 'plus-tard'); };
    document.addEventListener('keydown', fermer.k);
    el.querySelector('.btn.primary').focus({ preventScroll: true });
  }

  function verifier() {
    allumer();
    if (parLien || attente || ouverte || lu() || !document.querySelector('.scd')) return;
    attente = setTimeout(ouvrir, 2000);
  }
  // Le grand bouton lui-même
  // Un seul chemin (06/12/2026) : il ouvre le choix une carte / un album / un set, comme le menu et Ma collection
  document.addEventListener('click', e => {
    if (!(e.target.closest && e.target.closest('.scd'))) return;
    etape('parcours/0-bouton-scan-accueil');
    if (window.CallItScanSheet) { e.preventDefault(); e.stopPropagation(); window.CallItScanSheet(); }
  }, true);
  new MutationObserver(verifier).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  verifier();
})();
