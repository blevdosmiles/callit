'use strict';
/* CallIt! · d'une carte à la suivante (25/12/2026, demande de Jérémie : « si je swipe right ou left voir avant ou après selon le
   classement que j'avais choisi »).
   Toucher une carte dans une liste retient cette liste, dans son ordre (tri et filtres compris). Sur la fiche, un geste vif vers la
   gauche ouvre la suivante, vers la droite la précédente ; un geste lent continue de tourner la carte 3D. Ordinateur : flèches du
   clavier. « Précédente / Suivante », en bas de la fiche, suivent le même ordre ; sans liste, celui des numéros du set.
   Un écran qui n'affiche qu'une partie de sa liste (« Voir plus ») donne la liste entière dans window.CallItListe = { page, cles }.
   La carte remplace la précédente dans l'historique : « Retour » ramène toujours à la liste. */
(() => {
  const FICHE = /^#\/carte\/([^?]+)/, LIEN = 'a[href^="#/carte/"]';
  const cleDe = h => { const m = FICHE.exec(h || ''); if (!m) return ''; try { return decodeURIComponent(m[1]); } catch (e) { return ''; } };
  const hrefDe = k => '#/carte/' + encodeURIComponent(k);
  const listes = []; // les dernières listes ouvertes, la plus récente à la fin : { cles, page, liens: clé → adresse touchable (avec ?lang=) }

  // Les cartes affichées autour du lien touché : le premier bloc qui en contient plusieurs, sans sortir de son cadre
  function autour(a) {
    for (let e = a.parentElement, n = 0; e && e.id !== 'app' && n < 4; e = e.parentElement, n++) {
      const l = [...e.querySelectorAll(LIEN)]; if (new Set(l.map(x => cleDe(x.getAttribute('href')))).size > 1) return l;
      if (e.matches('article, section, .panel, dialog')) break;
    }
    return [a];
  }
  function retenir(a) {
    const k = cleDe(a.getAttribute('href')), V = window.CallItListe, liens = new Map(); let cles = null, page = '';
    if (V && V.page === location.hash && !a.closest('.hrow')) { const l = V.cles(); if (l.includes(k)) { cles = [...new Set(l)]; page = V.page; } }
    const vus = autour(a); if (!cles) cles = [...new Set(vus.map(x => cleDe(x.getAttribute('href'))))];
    vus.concat(a).forEach(x => liens.set(cleDe(x.getAttribute('href')), x.getAttribute('href')));
    listes.push({ cles, page, liens }); if (listes.length > 12) listes.shift();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest(LIEN); if (a && !a.matches('.nb') && !e.target.closest('.heart')) retenir(a);
  }, true);

  const listeDe = k => { for (let i = listes.length - 1; i >= 0; i--) if (listes[i].cles.includes(k)) return listes[i]; return null; };
  // Les voisines d'une carte dans la liste d'où elle vient ; null : pas de liste, l'appli garde l'ordre du set
  function voisines(c) {
    const L = listeDe(c.key); if (!L || L.cles.length < 2) return null;
    const i = L.cles.indexOf(c.key), v = d => BYKEY.get(L.cles[i + d]) || null;
    return { prev: v(-1), next: v(1) };
  }
  const ici = () => BYKEY.get(cleDe(location.hash));
  function cible(sens) {
    const c = ici(); if (!c) return null;
    const v = voisines(c); if (v) return sens > 0 ? v.next : v.prev;
    const l = setCards(c).all, i = l.indexOf(c); return i < 0 ? null : l[i + sens] || null;
  }
  const adresse = c => { const L = listeDe(c.key); return L && L.liens.get(c.key) || hrefDe(c.key); };

  // L'image d'une voisine, dans la langue où la liste la montre : elle dépasse au bord de la scène (fiche-3d.js)
  const image = sens => { const c = cible(sens); return c && { key: c.key, html: cimg(c, { big: true, eager: true, lang: new URLSearchParams(adresse(c).split('?')[1] || '').get('lang') || undefined }) }; };
  // Les images des voisines se chargent d'avance : la suivante est déjà là quand le doigt part
  function preparer() {
    for (const s of [1, -1]) { const v = image(s); if (!v) continue;
      const t = document.createElement('template'); t.innerHTML = v.html; const im = t.content.querySelector('img'); if (im) new Image().src = im.src; }
  }
  let prepT = 0; const bientot = () => { clearTimeout(prepT); if (FICHE.test(location.hash)) prepT = setTimeout(() => { if (ici()) preparer(); }, 350); };
  addEventListener('hashchange', bientot);

  let passe = null; // le passage en cours : { sens }
  function passer(sens) {
    const c = cible(sens), scene = window.CallItFiche3D;
    if (!c) { if (scene) scene.bute(sens); return; }
    passe = { sens }; if (scene) scene.part(sens);
    location.replace(adresse(c));
  }
  /* Appelé par app.js au changement de page. L'écran reste à sa hauteur, la nébuleuse reste en place (fiche-3d.js) ; seuls les textes
     du haut arrivent dans le sens du geste. */
  function suivre(dessiner) {
    if (!passe) return false; const { sens } = passe; passe = null; const y = window.scrollY;
    dessiner(); window.scrollTo(0, y);
    const L = listeDe(cleDe(location.hash)), rang = L && L.page ? L.cles.indexOf(cleDe(location.hash)) + 1 : 0;
    if (!calmMotion()) document.querySelectorAll('#app .title, #app .fc-meta, #app .fc-price .fc-v, #app .fc-offres .p').forEach((e, i) => { if (e.animate)
      e.animate([{ opacity: 0, transform: `translateX(${sens * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, delay: i * 20, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }); });
    return { rang, page: L ? L.page : '' };
  }

  /* Le geste : vif (moins d'une demi-seconde), franc et à plat. Au doigt seulement : à la souris, glisser tourne la carte.
     Les bords de l'écran sont laissés au geste « retour » du téléphone. */
  let g = null; const doigts = new Set();
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    if (e.isPrimary) doigts.clear(); doigts.add(e.pointerId); g = null;
    if (doigts.size > 1 || !FICHE.test(location.hash) || e.clientX < 24 || e.clientX > innerWidth - 24) return;
    const z = e.target.closest && e.target.closest('.fiche-a, .fc-top'); if (!z || z.querySelector('.f3d-zoom')) return;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, true);
  addEventListener('pointerup', e => {
    doigts.delete(e.pointerId); const d = g; if (!d || d.id !== e.pointerId) return; g = null;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, ms = e.timeStamp - d.t;
    if (ms > 450 || Math.abs(dx) < 45 || Math.abs(dx) < ms * .25 || Math.abs(dx) < Math.abs(dy) * 1.8 || (window.CallItLoupe && CallItLoupe.actif())) return;
    setTimeout(() => passer(dx < 0 ? 1 : -1), 0); // après les écouteurs de la carte 3D, qui finissent leur propre geste
  }, true);
  addEventListener('pointercancel', e => { doigts.delete(e.pointerId); g = null; }, true);
  addEventListener('keydown', e => {
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!s || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || !FICHE.test(location.hash) || document.querySelector('dialog[open]')) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], .hrow, .scroll')) return;
    e.preventDefault(); passer(s);
  });
  window.CallItSuite = { voisines, suivre, passer, image };
  if (window.CallItFiche3D) CallItFiche3D.entourer(); // fiche ouverte avant la fin du chargement
  bientot();
})();
