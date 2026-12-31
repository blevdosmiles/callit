/* CallIt! · loupe sur la carte, partout où une carte est montrée en grand (13/12/2026, Jérémie : « faut mettre cette
   feature partout de pouvoir zoomer », « reste appuyé pour zoomer et inspecter »). Même geste et même loupe que les fiches
   de Découvrir (decouvrir.js, 12/12) : un appui long (360 ms) sur la carte ouvre une loupe ronde ×3 qui suit le doigt
   (au-dessus du doigt au téléphone, sous la souris à l'ordinateur). Pendant ce temps la page ne défile plus ; en lâchant,
   la loupe disparaît et la carte ne se retourne pas.
   Fichier autonome (aucune fonction de app.js) : il sert aussi à la page du lien court de l'analyse (cloudflare/analyse.js).
   Une carte qui tourne (fiche 3D, vitrine de l'Analyse, lien court) reçoit l'événement « callit:loupe » ({ on: true/false })
   pour se remettre à plat le temps du zoom, et demande CallItLoupe.vient() en lâchant pour ne pas se retourner.
   L'image grossie est celle de la face visible sous le doigt (une <img> ou un fond en url()). */
(() => {
  if (window.CallItLoupe) return;
  const LZ = 3, LT = 360;
  // Les zones où l'appui long zoome : la carte seule, jamais les boutons posés autour (couleur de la nébuleuse, Fermer…)
  const ZONES = [
    '.f3d-cw',                 // fiche d'une carte (carte 3D)
    '.aa-cw',                  // Analyse complète : vitrine sur ordinateur et écran d'attente / de fin
    '.ctr-hero-img',           // Analyse complète sur téléphone : la carte à côté de la note
    '.ctr-zv .ph-view-in',     // la même carte agrandie
    '.dv2-card:not(.zo)',      // « Vérifier les défauts » (la carte avec ses repères) ; déjà zoomée, le doigt la déplace
    '.scz-img',                // carte du jour de l'accueil, agrandie
    '.mc-ph',                  // Ma carte
    '.ph-view-in',             // photos montrées en grand (détails du Scanner, photos de ma carte…)
    '.scn-gq',                 // gros plan d'un détail du Scanner
    '.c3c',                    // page du lien court de l'analyse
    '.c3o',                    // … et sa photo originale
    '.vt-p:not(.ajout)',       // page du lien d'un centrage seul (sauf quand on désigne un défaut)
    '.vz-c.pl'                 // … et la même photo en plein écran, tant qu'elle est entière
  ].join(',');
  let lp = null, vientT = 0;
  // Même loupe que Découvrir (.dc-lens) ; le style est ici pour servir aussi au lien court
  const css = document.createElement('style');
  css.textContent = `.lz-lens{position:fixed;z-index:2147483000;width:168px;height:168px;border-radius:50%;overflow:hidden;pointer-events:none;background-color:#241f2e;background-repeat:no-repeat;border:3px solid #f4f2ee;box-shadow:0 0 0 1px rgba(10,9,14,.5),0 16px 34px rgba(0,0,0,.55)}
@media (min-width:900px){.lz-lens{width:210px;height:210px}}
${ZONES}{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}`;
  (document.head || document.documentElement).appendChild(css);
  const urlFond = el => { const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage || ''); return m ? m[1] : null; };
  // La face visible sous le doigt : première image (ou fond en image) de la pile, dans la zone
  function source(zone, x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (!zone.contains(el)) continue;
      if (el.tagName === 'IMG' && el.naturalWidth) return { el, src: el.currentSrc || el.src };
      if (el.tagName === 'IMG') continue;
      const u = urlFond(el); if (u) return { el, src: u };
      const im = el.querySelector(':scope > img'); if (im && im.naturalWidth) return { el: im, src: im.currentSrc || im.src }; // image qui laisse passer le doigt (fiche 3D)
    }
    const im = zone.tagName === 'IMG' ? zone : zone.querySelector('img'); // pas trouvée sous le doigt : la seule image de la zone
    return im && im.naturalWidth ? { el: im, src: im.currentSrc || im.src } : null;
  }
  function place() {
    if (!lp || !lp.el) return;
    if (!lp.cible.isConnected) { fin(); return; }
    const r = lp.cible.getBoundingClientRect(), D = lp.el.offsetWidth, x = lp.x, y = lp.y;
    const cx = Math.max(r.left, Math.min(r.right, x)), cy = Math.max(r.top, Math.min(r.bottom, y));
    let top = y - D / 2 - (lp.tactile ? D * .75 : 0); if (top < 8) top = y + D * .3; // trop haut : sous le doigt
    lp.el.style.left = Math.max(4, Math.min(innerWidth - D - 4, x - D / 2)) + 'px'; lp.el.style.top = top + 'px';
    // Image en « cover » (fond) ou entière : on grossit le rectangle affiché, comme la loupe de Découvrir
    lp.el.style.backgroundSize = (r.width * LZ) + 'px ' + (r.height * LZ) + 'px';
    lp.el.style.backgroundPosition = (D / 2 - (cx - r.left) * LZ) + 'px ' + (D / 2 - (cy - r.top) * LZ) + 'px';
    if (lp.traits) lp.traits.style.cssText = `position:absolute;width:${r.width * LZ}px;height:${r.height * LZ}px;left:${D / 2 - (cx - r.left) * LZ}px;top:${D / 2 - (cy - r.top) * LZ}px`;
  }
  // La carte se remet à plat pendant le zoom : on suit son rectangle à chaque image
  const suivre = () => { if (!lp || !lp.el) return; place(); lp.raf = requestAnimationFrame(suivre); };
  function fin() {
    if (!lp) return; const l = lp; lp = null; clearTimeout(l.t);
    if (l.el) { cancelAnimationFrame(l.raf); l.el.remove(); vientT = performance.now(); l.zone.classList.remove('lz-on'); l.zone.dispatchEvent(new CustomEvent('callit:loupe', { bubbles: true, detail: { on: false } })); }
  }
  window.addEventListener('pointerdown', e => {
    const zone = e.target.closest && e.target.closest(ZONES);
    if (!zone || (e.pointerType === 'mouse' && e.button) || (e.target.closest('button, a') && !e.target.closest('.ph-view-in, .ctr-hero-img'))) return;
    if (lp) { fin(); return; } // deuxième doigt (pincement de la fiche) : pas de loupe
    lp = { zone, x: e.clientX, y: e.clientY, tactile: e.pointerType !== 'mouse' };
    lp.t = setTimeout(() => {
      if (!lp || lp.el || !zone.isConnected) return;
      const s = source(zone, lp.x, lp.y); if (!s) { lp = null; return; }
      const el = document.createElement('div'); el.className = 'lz-lens'; el.setAttribute('aria-hidden', 'true');
      el.style.backgroundImage = `url("${s.src.replace(/"/g, '%22')}")`;
      // dans une fenêtre ouverte (dialog), la loupe doit être dedans pour passer devant
      (zone.closest('dialog[open]') || document.body).appendChild(el); lp.el = el; lp.cible = s.el;
      // Les traits du centrage posés sur la photo (svg[data-lz]) grossissent avec elle
      const tr = zone.querySelector(':scope > svg[data-lz]'); if (tr) { lp.traits = tr.cloneNode(true); el.appendChild(lp.traits); }
      zone.classList.add('lz-on');
      zone.dispatchEvent(new CustomEvent('callit:loupe', { bubbles: true, detail: { on: true } }));
      suivre();
      try { localStorage.setItem('callit.v1.loupeVue', 'true'); } catch (er) { /* rien */ }
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (er) { /* rien */ }
    }, LT);
  }, true);
  window.addEventListener('pointermove', e => {
    if (!lp) return;
    if (!lp.el) { if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) { clearTimeout(lp.t); lp = null; } return; }
    e.stopImmediatePropagation(); lp.x = e.clientX; lp.y = e.clientY;
  }, true);
  window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true);
  // Après un zoom, le clic qui suit n'ouvre rien (agrandir, fermer la photo, retourner la carte)
  window.addEventListener('click', e => { if (performance.now() - vientT < 450 && e.target.closest && e.target.closest(ZONES)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('touchmove', e => { if (lp && lp.el) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest(ZONES)) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest(ZONES)) e.preventDefault(); });
  window.CallItLoupe = { vient: () => !!lp && !!lp.el || performance.now() - vientT < 450, actif: () => !!(lp && lp.el) };
})();
