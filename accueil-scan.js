/* CallIt! · « Scanne ta carte » sur l'accueil (30/11/2026, demande de Jérémie).
   1. Le grand bouton de l'accueil (dessiné par accueil-portes.js) : on y allume la nébuleuse de l'Analyse, teintée par la carte du jour.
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
    // Page encore en attente des cartes (homeSkeleton, app.js) : la nébuleuse vient avec elles, son dessin les retardait de 0,7 s (30/12/2026)
    document.querySelectorAll('.scd .scd-st:not([data-neb])').forEach(st => {
      if (st.closest('.sk-page')) return;
      st.dataset.neb = '1';
      try { CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), srcDe(st) || null, () => st.isConnected, true); } catch (e) {}
    });
  }

  /* Carte du jour nette (24/12/2026, Jérémie : « pas en bonne qualité »). L'image fait 600 px de large pour environ 130 à l'écran :
     réduite d'un coup par la carte graphique, elle saute des pixels et le texte paraît haché. On la réduit donc nous-mêmes, par
     moitiés, à deux fois la taille de l'écran (la carte est inclinée : à la taille exacte elle devient floue), dans un canvas posé sur l'image (gardée dessous pour l'agrandissement et la nébuleuse). */
  // Un peu de piqué après la réduction, sinon la carte paraît floue. Un navigateur sans filtre de canvas garde la réduction seule.
  function pique() {
    if (!document.getElementById('scd-pique')) document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="scd-pique" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1" edgeMode="duplicate" result="f"/><feComposite in="SourceGraphic" in2="f" operator="arithmetic" k2="2" k3="-1"/></filter></svg>');
    return 'url(#scd-pique)';
  }
  function nette(im) {
    const L = im.clientWidth, H = im.clientHeight, r = Math.min(2 * (window.devicePixelRatio || 1), im.naturalWidth / (im.clientWidth || 1)), l = Math.round(L * r), h = Math.round(H * r);
    let cv = im.parentElement.querySelector('canvas');
    if (!im.complete || !im.naturalWidth || !l || !h) { if (cv) cv.remove(); im.style.opacity = ''; return; }
    const vu = [im.currentSrc || im.src, l, h].join('|'); if (cv && cv.dataset.vu === vu) return;
    // Même cadrage que object-fit: cover
    const k = Math.min(im.naturalWidth / l, im.naturalHeight / h);
    let src = im, sw = l * k, sh = h * k, sx = (im.naturalWidth - sw) / 2, sy = (im.naturalHeight - sh) / 2;
    const reduire = (c, w, t, filtre) => {
      c.width = w; c.height = t; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; if (filtre) x.filter = filtre;
      x.drawImage(src, sx, sy, sw, sh, 0, 0, w, t); src = c; sx = sy = 0; sw = w; sh = t;
    };
    while (sw >= l * 2 && sh >= h * 2) reduire(document.createElement('canvas'), Math.round(sw / 2), Math.round(sh / 2));
    reduire(document.createElement('canvas'), l, h);
    const neuf = document.createElement('canvas'); reduire(neuf, l, h, pique());
    neuf.dataset.vu = vu; neuf.setAttribute('aria-hidden', 'true');
    neuf.style.cssText = `position:absolute;left:${im.offsetLeft}px;top:${im.offsetTop}px;width:${L}px;height:${H}px;border-radius:${getComputedStyle(im).borderRadius}`;
    if (cv) cv.replaceWith(neuf); else im.after(neuf);
    im.style.opacity = '0';
  }
  // Une seule image par carte : la sienne. Au changement de jeu, la carte se tourne et reçoit en plus l'image de son dos (onglets.js).
  // Traitées toutes les deux, chacune remplaçait sans fin le dessin de l'autre : la page se bloquait et vidait la mémoire (29/12/2026).
  const rendreNette = () => document.querySelectorAll('.scd-cw .cimg').forEach(ci => {
    const im = ci.querySelector(':scope > img[data-key]'); if (!im) return;
    if (!im.dataset.nette) { im.dataset.nette = '1'; im.addEventListener('load', () => { try { nette(im); } catch (e) {} }); }
    try { nette(im); } catch (e) {}
  });
  window.addEventListener('resize', rendreNette); // aussi quand on change le zoom du navigateur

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

  /* La carte du jour agrandie (12/12/2026, Jérémie : « cliquer pour que ça zoome et propose d'ouvrir la page ») :
     elle part de sa place dans le bandeau, se redresse au centre, avec son nom, son set et « Voir la fiche ». */
  function agrandir(cw) {
    const src = srcDe(cw), d = cw.dataset; if (!d.key) return;
    etape('parcours/0-carte-du-jour');
    const back = document.createElement('div'); back.className = 'scz-back';
    const el = document.createElement('div'); el.className = 'scz'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', d.nm || '');
    const esc = t => String(t || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
    el.innerHTML = `<div class="scz-img">${src ? `<img src="${esc(src)}" alt="">` : ''}</div>
      <div class="scz-tx"><b>${esc(d.nm)}</b><span>${esc(d.set)}</span></div>
      <div class="scz-act"><a class="btn primary" href="#/carte/${encodeURIComponent(d.key)}">${tr('Voir la fiche')}</a><button type="button">${tr('Fermer')}</button></div>`;
    document.body.append(back, el);
    const img = el.querySelector('.scz-img'), a = cw.getBoundingClientRect(), b = img.getBoundingClientRect();
    // Départ : la carte à sa place et inclinée comme dans le bandeau
    img.style.transition = 'none';
    img.style.transform = `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${(cw.offsetWidth || a.width) / b.width}) rotate(${new DOMMatrixReadOnly(getComputedStyle(cw).transform).b ? 5 : 0}deg)`;
    img.offsetWidth; img.style.transition = ''; img.style.transform = '';
    requestAnimationFrame(() => { back.classList.add('ouvert'); el.classList.add('ouvert'); });
    let fini = false;
    const fermer = () => { if (fini) return; fini = true; back.remove(); el.remove(); document.removeEventListener('keydown', k); window.removeEventListener('hashchange', fermer); };
    const k = e => { if (e.key === 'Escape') fermer(); };
    back.addEventListener('click', fermer);
    el.addEventListener('click', e => { if (e.target === el) fermer(); });
    el.querySelector('button').addEventListener('click', fermer);
    el.querySelector('.btn.primary').addEventListener('click', () => { etape('parcours/0-carte-du-jour-fiche'); setTimeout(fermer, 0); });
    document.addEventListener('keydown', k); window.addEventListener('hashchange', fermer);
    el.querySelector('.btn.primary').focus({ preventScroll: true });
  }

  window.CallItAgrandir = agrandir; // aussi pour « Où est … ? » (accueil-portes.js)
  function verifier() {
    allumer(); rendreNette();
    // Fenêtre « Scanne ta première carte » retirée (17/12/2026, test avec 6 profils) : le grand bouton de l'accueil dit déjà la même chose.
  }
  // Le grand bouton lui-même
  // Un seul chemin (06/12/2026) : il ouvre le choix une carte / un album / un set, comme le menu et Ma collection
  document.addEventListener('click', e => {
    const cw = e.target.closest && e.target.closest('.scd .scd-cw');
    if (cw) { e.preventDefault(); e.stopPropagation(); agrandir(cw); return; }
    if (!(e.target.closest && e.target.closest('.scd'))) return;
    etape('parcours/0-bouton-scan-accueil');
    if (window.CallItScanSheet) { e.preventDefault(); e.stopPropagation(); window.CallItScanSheet(); }
  }, true);
  new MutationObserver(verifier).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  verifier();
})();
