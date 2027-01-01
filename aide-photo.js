'use strict';
/* CallIt! · « Comment prendre ma photo » (31/12/2026) : quatre petites scènes avec une vraie carte, sur une table et un tapis noir.
   Sans toploader ni sleeve ; à plat, sur un fond uni ; bien de face, les 4 coins visibles ; sans flash ni reflet.
   - Scanner : une ligne au-dessus des cases, tant qu'il n'y a pas de photo ; elle ouvre les scènes dans une fenêtre. Rien n'est
     dessiné avant ; seule l'image de la carte est prise d'avance, une fois l'écran affiché.
   - « Mesurer le centrage », avant la photo : la page a la place, les mêmes scènes y sont visibles directement.
   Les mouvements sont en CSS (aide-photo.css) ; ici, on choisit seulement la scène qui joue. Elles passent toutes seules, l'une
   après l'autre, sans saut à la fin du tour ; un geste sur l'image prend la main. */
(() => {
  const T = s => tr(s), DUREE = 3600; // DUREE : la même que --d dans aide-photo.css
  const TITRE = 'Comment prendre ma photo', TEXTES = ['Sans toploader ni sleeve', 'À plat, sur un fond uni', 'Bien de face, les 4 coins visibles', 'Sans flash ni reflet'];
  const svg = (p, n, l) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${l || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ligne = () => (avance(), `<button type="button" class="pho-tab" data-aidephoto aria-haspopup="dialog">${icon('camera', 20)}<span>${T(TITRE)}</span>${svg('<path d="M9 6l6 6-6 6"/>', 18, 2.2)}</button>`);

  // Une carte connue à bordure nette, toujours la même dans chaque jeu ; sinon la carte du jour, sinon une carte dessinée
  function carte(dessus) {
    const c = BYKEY.get('en:base1:58') || (VX_CADRES[GAME] && BYKEY.get(VX_CADRES[GAME][0])) || vrCartes(3)[1];
    return `<span class="pho-k a">${c ? cimg(c, { eager: true }) : '<svg viewBox="0 0 63 88"><rect width="63" height="88" fill="#f3d36b"/><rect x="6" y="9" width="51" height="36" fill="#7fb6d9"/><g fill="#c9a640"><rect x="6" y="51" width="51" height="4"/><rect x="6" y="59" width="38" height="3.5"/><rect x="6" y="66" width="44" height="3.5"/></g></svg>'}${dessus || ''}</span>`;
  }
  // L'image vient d'un autre site : le plus souvent en moins de 0,1 s, mais 3,6 s la première fois que l'aide a été ouverte en ligne
  let prise = null;
  function avance() {
    if (prise) return; prise = document.createElement('div');
    (window.requestIdleCallback || setTimeout)(() => { prise.innerHTML = carte(); const im = prise.querySelector('img'); if (!im || /^data:/.test(im.src)) prise = null; });
  }
  // La première scène une 2e fois, à la fin : le tour recommence sans revenir en arrière sous les yeux
  // cle : un nom par jeu de scènes, sinon onglets.js rend la place de l'ancien (Android, 2e scène) au nouveau (iPhone)
  const corps = (titre, textes, S, style, cle) => `<div class="pho-vue"${style ? ` style="${style}"` : ''}><div class="pho-car${cle ? ` ${cle}-car` : ''}" tabindex="0" role="group" aria-label="${esc(T(titre))}">${[...S, S[0]].map((s, i) => `<div class="pho-s pho-${i % S.length + 1}" aria-hidden="true">${s}</div>`).join('')}</div></div>
      <div class="pho-cap">${textes.map(t => `<span><span>${T(t)}</span></span>`).join('')}</div>
      <div class="pho-traits" aria-hidden="true">${textes.map((t, i) => `<button type="button" tabindex="-1" data-scene="${i}"><i></i></button>`).join('')}</div>`;
  function corpsPhoto() {
    const k = carte(), tapis = '<span class="pho-tapis a"></span>', ok = `<span class="pho-ok a">${svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18, 3)}</span>`;
    const S = [
      `${tapis}${k}<span class="pho-sleeve a"></span><span class="pho-top a"></span>${ok}`,
      `${tapis}<span class="pho-ombre a"></span>${k}${ok}`,
      `${tapis}${k}<span class="pho-viseur a">${`<b class="a">${'<i></i>'.repeat(4)}</b>`.repeat(2)}</span>${ok}`,
      `${tapis}${carte('<span class="pho-tache a"></span>')}<span class="pho-flash"><svg class="a" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2L5 13.5h5.5L9.5 22 19 10h-6z"/></svg><i class="a"></i></span>${ok}`,
    ];
    return corps(TITRE, TEXTES, S);
  }

  /* Les scènes d'un bloc. E = où on en est : i, la scène qui joue ; t0, quand elle a commencé (0 : pas encore) ; main, la personne
     a pris la main */
  function jouer(d, E) {
    const car = d.querySelector('.pho-car'), sc = [...d.querySelectorAll('.pho-s')], cap = [...d.querySelectorAll('.pho-cap > span')], tr = [...d.querySelectorAll('.pho-traits button')], N = tr.length;
    let minuteur = 0, doigt = false;
    const calme = calmMotion(), temps = (el, t) => { if (el.getAnimations) el.getAnimations({ subtree: true }).forEach(a => { a.currentTime = t; }); };
    const vers = (n, doux) => car.scrollTo({ left: sc[n].offsetLeft - sc[0].offsetLeft, behavior: doux && !calme ? 'smooth' : 'instant' });
    function mettre(n, t) { // la scène n joue, à partir de t ms
      E.i = n; E.t0 = performance.now() - t;
      sc.forEach((s, j) => s.classList.toggle('on', j === n)); cap.forEach((s, j) => s.classList.toggle('on', j === n % N));
      tr.forEach((s, j) => { s.classList.toggle('on', j === n % N); s.classList.toggle('fait', j < n % N); });
      if (calme) return;
      temps(sc[n], t); temps(tr[n % N], t); clearTimeout(minuteur); minuteur = setTimeout(suite, DUREE - t);
    }
    function suite() {
      if (!d.isConnected) return;
      if (!E.main) { minuteur = setTimeout(suite, DUREE); vers(Math.min(E.i + 1, N), true); }
    }
    function pose() { // plus rien ne bouge : la copie laisse sa place à la première scène, et les scènes cachées reviennent à leur début
      if (doigt || !car.clientWidth) return; // fenêtre qui se ferme : plus rien n'est affiché
      const n = Math.round(car.scrollLeft / car.clientWidth); if (Math.abs(car.scrollLeft - (sc[n].offsetLeft - sc[0].offsetLeft)) > 1) return;
      if (n === N) { const t = Math.min(performance.now() - E.t0, DUREE); vers(0); mettre(0, t); }
      if (!calme) sc.forEach((s, j) => { if (j !== E.i) temps(s, 0); });
    }
    const prendre = () => { if (E.main) return; E.main = true; d.classList.add('main'); };
    car.addEventListener('scroll', () => { const n = Math.round(car.scrollLeft / car.clientWidth); if (n !== E.i && sc[n]) mettre(n, 0); pose(); }, { passive: true });
    car.addEventListener('scrollend', pose);
    car.addEventListener('touchstart', () => { doigt = true; prendre(); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(e => car.addEventListener(e, () => { doigt = false; pose(); }, { passive: true }));
    car.addEventListener('wheel', e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) prendre(); }, { passive: true });
    car.addEventListener('keydown', e => { if (/^Arrow(Left|Right)$/.test(e.key)) prendre(); });
    car.addEventListener('click', () => { prendre(); vers(Math.min(E.i + 1, N), true); }); // à la souris, sans glisser
    tr.forEach((b, i) => b.addEventListener('click', () => { prendre(); vers(i, true); }));
    if (E.main || calme) d.classList.add('main');
    if (E.i) vers(E.i);
    const im = car.querySelector('.pho-k img'), la = () => !im || (im.complete && im.naturalWidth > 1);
    const partir = () => { if (!E.t0) E.t0 = performance.now(); mettre(E.i, Math.min(performance.now() - E.t0, DUREE - 1)); };
    if (E.t0 || calme || la()) partir();
    else { // la carte n'est pas encore arrivée : la première scène l'attend, 3 s au plus
      cap[0].classList.add('on'); minuteur = setTimeout(partir, 3000);
      im.addEventListener('load', () => { if (d.isConnected && !E.t0 && la()) partir(); });
    }
    return () => clearTimeout(minuteur);
  }

  function ouvrir() {
    const d = document.createElement('dialog'); d.className = 'sheet pho'; d.tabIndex = -1; d.setAttribute('aria-label', T(TITRE));
    d.innerHTML = `<div class="sheet-in"><div class="between"><b>${T(TITRE)}</b><button type="button" class="iconbtn" aria-label="${esc(T('Fermer'))}">${VT_X}</button></div>${corpsPhoto()}</div>`;
    document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true });
    const fin = jouer(d, { i: 0, t0: 0, main: false });
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.iconbtn')) d.close(); });
    d.addEventListener('close', () => { fin(); d.remove(); });
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-aidephoto]')) ouvrir(); });

  /* Au Scanner : dès qu'une photo est choisie, la suite de l'écran remonte par-dessus la ligne, qui s'efface ; l'inverse si la
     photo n'a pas pu être lue, ou pour une nouvelle carte. L'écran peut se redessiner pendant ce temps : le mouvement reprend
     où il en était. Appelé par scanner-carte.js avant le dessin ; la fonction rendue est appelée après. */
  const DOUX = 'cubic-bezier(.3,.7,.2,1)', DT = 320; // comme scanner-carte.js
  let M = null; // le mouvement en cours : t0 son début, dy l'écart de départ, op l'opacité de départ de la ligne, l la ligne qui part
  function passage() {
    const ici = () => ['.scn > .pho-tab:not([inert])', '.scn > .scn-faces'].map(s => app.querySelector(s)), haut = e => e.getBoundingClientRect().top;
    const [l, f] = ici(), pas = l && f ? haut(f) - haut(l) : 0, st = e => getComputedStyle(e);
    const reste = f ? new DOMMatrix(st(f).transform).m42 : 0, op = M && M.l && M.l.isConnected ? +st(M.l).opacity : l && M ? +st(l).opacity : l ? 1 : 0;
    return () => {
      const [l2, f2] = ici(); if (!f || !f2 || calmMotion()) { M = null; return; }
      if (!l !== !l2) M = { t0: performance.now(), dy: l ? pas : haut(l2) - haut(f2) + reste, op, l };
      const t = M ? performance.now() - M.t0 : DT; if (t >= DT) { M = null; return; }
      const joue = (e, de, a, o) => { const x = e.animate([de, a], { duration: DT, easing: DOUX, ...o }); x.currentTime = t; return x; };
      if (l2) joue(l2, { opacity: M.op }, { opacity: 1 });
      else if (M.l && t < DT / 2) { // elle garde sa place sans en prendre
        const q = M.l; q.inert = true; f2.before(q); q.style.marginBottom = 0; q.style.marginBottom = haut(q) - haut(f2) + 'px';
        joue(q, { opacity: M.op }, { opacity: 0 }, { duration: DT / 2, fill: 'forwards' }).onfinish = () => q.remove();
      }
      for (let e = f2; e; e = e.nextElementSibling) joue(e, { transform: `translateY(${M.dy}px)` }, { transform: 'none' });
    };
  }

  // « Mesurer le centrage » : la page se redessine quand les prix arrivent, les scènes reprennent là où elles en étaient. Une autre
  // page, puis retour : elles recommencent.
  // « Devenir testeur » (01/01/2027) donne ses propres scènes : o = { cle, titre, textes, scenes, style }.
  const bloc = o => `<div class="pho pho-bloc${o ? ' ' + o.cle : ''}" data-cle="${o ? o.cle : ''}">${o ? corps(o.titre, o.textes, o.scenes, o.style, o.cle) : corpsPhoto()}</div>`;
  let vu = null, etat = null, fin = null;
  ecran(() => () => {
    const d = app.querySelector('.pho-bloc'); if (d === vu) return;
    if (fin) fin(); vu = d; fin = null; if (!d) return;
    if (!etat || etat.cle !== d.dataset.cle) etat = { cle: d.dataset.cle, i: 0, t0: 0, main: false };
    fin = jouer(d, etat);
  });
  addEventListener('hashchange', () => { etat = null; }, true); // avant que l'écran suivant se dessine
  window.CallItAidePhoto = { ligne, bloc, passage };
  if (/^#\/(centrage|testeur)\b/.test(location.hash)) render(); // réseau lent : la page a pu se dessiner avant ce fichier
})();
