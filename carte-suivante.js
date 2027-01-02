'use strict';
/* CallIt! · d'une carte à la suivante (demande du 25/12/2026 : « si je swipe right ou left voir avant ou après selon le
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
    if (V && V.page === ADR.hash && !a.closest('.hrow')) { const l = V.cles(); if (l.includes(k)) { cles = [...new Set(l)]; page = V.page; } }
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
  const ici = () => BYKEY.get(cleDe(ADR.hash));
  function cible(sens, n = 1) { // n : 2 pour celle d'après
    const c = ici(); if (!c) return null;
    const L = listeDe(c.key); if (L && L.cles.length > 1) return BYKEY.get(L.cles[L.cles.indexOf(c.key) + sens * n]) || null;
    const l = setCards(c).all, i = l.indexOf(c); return i < 0 ? null : l[i + sens * n] || null;
  }
  const adresse = c => { const L = listeDe(c.key); return L && L.liens.get(c.key) || hrefDe(c.key); };

  // L'image d'une voisine, dans la langue où la liste la montre : elle dépasse au bord de la scène (fiche-3d.js)
  const image = (sens, n) => { const c = cible(sens, n); return c && { key: c.key, html: cimg(c, { big: true, eager: true, lang: new URLSearchParams(adresse(c).split('?')[1] || '').get('lang') || undefined }) }; };
  // Les images des voisines se chargent d'avance : la suivante est déjà là quand le doigt part
  function preparer() {
    for (const [s, n] of [[1], [-1], [1, 2], [-1, 2]]) { const v = image(s, n); if (!v) continue;
      const t = document.createElement('template'); t.innerHTML = v.html; const im = t.content.querySelector('img'); if (im) new Image().src = im.src; }
  }
  let prepT = 0; const bientot = () => { clearTimeout(prepT); if (FICHE.test(ADR.hash)) prepT = setTimeout(() => { if (ici()) preparer(); }, 350); };
  addEventListener('hashchange', bientot);

  let passe = null; // le passage en cours : { sens }
  function passer(sens) {
    if (passe) return; const c = cible(sens), scene = window.CallItFiche3D;
    if (!c) { if (scene) scene.bute(sens); return; }
    const moi = passe = { sens }, h = adresse(c), ou = ADR.hash; if (scene) scene.part(sens);
    // Les cartes sont en route avant que la page se redessine : ce travail ne les arrête plus (02/01/2027). Minuterie : onglet en arrière-plan.
    let fait = false; const go = () => { if (fait) return; fait = true; if (ADR.hash !== ou) { if (passe === moi) passe = null; return; } location.replace(h); };
    requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 120);
  }
  /* Les textes passent d'une carte à l'autre comme un compteur (25/12/2026) : chaque chiffre des prix roule jusqu'au nouveau,
     les lignes de texte tournent sur place, vers le haut pour la suivante, vers le bas pour la précédente. Rien ne sort de sa ligne. */
  const LIGNES = ['.fc-titre', '.fc-autre', '.fc-set', '.fc-num', '.fc-an', '.fc-lab', '.fc-sous > .small', '.fc-pill'], PRIX = ['.fc-v, .fc-vide', '.fc-offres .p'];
  const TEMPS = 480, ROULE = 'cubic-bezier(.25,.8,.3,1)', el1 = s => document.querySelector('#app .fiche ' + s) || document.querySelector('#app .top ' + s);
  const texte = e => e ? (e.dataset.cpt != null ? e.dataset.cpt : e.textContent) : '';
  const valeur = t => { const m = /\d[\d\s.,]*/.exec(t); return m ? +m[0].replace(/\s/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.') || 0 : 0; };
  // Ce qui est affiché avant le changement : les lignes telles quelles, les prix en texte
  function releve() { return { lignes: LIGNES.map(s => { const e = el1(s); return e && { e, t: e.textContent, w: e.offsetWidth }; }), prix: PRIX.map(s => texte(el1(s))) }; }
  function changer(avant, sens) {
    if (calmMotion() || !Element.prototype.animate) return;
    LIGNES.forEach((s, i) => { const e = el1(s), a = avant.lignes[i]; if (e && a && a.t !== e.textContent) tourner(e, a, sens); });
    PRIX.forEach((s, i) => { const e = el1(s); if (e && avant.prix[i] !== e.textContent) compter(e, avant.prix[i]); });
  }
  // Une ligne : l'ancienne sort par le haut, la nouvelle la pousse, chacune coupée au bord de la ligne
  function tourner(e, a, sens) {
    const o = { duration: 380, easing: ROULE, fill: 'both' }, haut = 'inset(100% 0 0 0)', bas = 'inset(0 0 100% 0)', plein = 'inset(0 0 0 0)', v = a.e;
    if (e.matches('.fc-pill')) { // la pastille reste en place : sa largeur s'ajuste, son texte tourne dedans
      const w = e.offsetWidth, n = document.createElement('span'); n.className = 'cpt-l'; n.append(...e.childNodes); e.append(n);
      e.animate([{ width: a.w + 'px' }, { width: w + 'px' }], { duration: 380, easing: ROULE });
      const p = document.createElement('span'); p.className = 'cpt-l cpt-p'; p.textContent = a.t; p.setAttribute('aria-hidden', 'true'); e.append(p);
      p.animate([{ transform: 'none' }, { transform: `translateY(${-sens * 150}%)` }], o).onfinish = () => p.remove();
      n.animate([{ transform: `translateY(${sens * 150}%)` }, { transform: 'none' }], o); return;
    }
    v.getAnimations({ subtree: true }).forEach(x => x.cancel()); v.setAttribute('aria-hidden', 'true');
    Object.assign(v.style, { position: 'absolute', left: e.offsetLeft + 'px', top: e.offsetTop + 'px', width: e.offsetWidth + 'px', height: e.offsetHeight + 'px', margin: 0, boxSizing: 'border-box', pointerEvents: 'none' });
    e.parentNode.append(v);
    v.animate([{ transform: 'none', clipPath: plein }, { transform: `translateY(${-sens * 100}%)`, clipPath: sens > 0 ? haut : bas }], o).onfinish = () => v.remove();
    e.animate([{ transform: `translateY(${sens * 100}%)`, clipPath: sens > 0 ? bas : haut }, { transform: 'none', clipPath: plein }], { ...o, fill: 'none' });
  }
  // Un prix : chaque chiffre passe par ceux du milieu, comme un compteur kilométrique ; les places en plus ou en moins s'ouvrent ou se ferment
  function compter(e, avant) {
    const apres = e.textContent, svg = e.querySelector('svg'), droite = !!svg, monte = valeur(apres) >= valeur(avant), fixe = (/^\D*/.exec(apres) || [''])[0], tete = fixe && avant.startsWith(fixe) ? fixe : '', // « dès » ne bouge pas
      A = [...avant.slice(tete.length)], B = [...apres.slice(tete.length)], n = Math.max(A.length, B.length);
    const h = document.createElement('span'), vrai = document.createElement('span'), r = document.createElement('span');
    h.className = 'cpt'; vrai.className = 'cpt-vrai'; r.className = 'cpt-r' + (droite ? ' droite' : ''); r.setAttribute('aria-hidden', 'true');
    [...e.childNodes].forEach(x => { if (x !== svg) vrai.append(x); }); h.append(vrai, r); e.prepend(h); e.dataset.cpt = apres;
    const H = Math.round(parseFloat(getComputedStyle(e).fontSize) * 1.02), P = H, fait = [];
    if (tete) { const t = document.createElement('span'); t.textContent = tete; t.style.cssText = `white-space:pre;line-height:${H}px`; r.append(t); }
    const cases = []; for (let i = n - 1; i >= 0; i--) { // i : rang en partant de la droite
      const x = A[A.length - 1 - i] || '', y = B[B.length - 1 - i] || '', cx = /\d/.test(x), cy = /\d/.test(y), suite = [x];
      if (cx && cy) { let d = +x; while (d !== +y) { d = (d + (monte ? 1 : 9)) % 10; suite.push('' + d); } } else if (x !== y) suite.push(y);
      const c = document.createElement('span'), col = document.createElement('span'); c.className = 'cpt-c'; c.style.height = H + 'px'; c.style.lineHeight = H + 'px'; col.className = 'cpt-col';
      suite.forEach((t, j) => { const g = document.createElement('i'); g.textContent = t; g.style.top = (monte ? j : -j) * P + 'px'; col.append(g); });
      c.append(col); r.append(c); cases.push({ c, col, i, k: suite.length - 1 });
    }
    cases.forEach(o => { const g = o.col.children; o.w0 = g[0].getBoundingClientRect().width; o.w1 = g[o.k].getBoundingClientRect().width; }); // toutes les mesures d'abord
    cases.forEach(({ c, col, i, k, w0, w1 }) => {
      const t = { duration: TEMPS + Math.min(i, 5) * 40, easing: ROULE, fill: 'both' };
      c.style.width = w1 + 'px'; if (w0 !== w1) c.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], t);
      if (k) fait.push(col.animate([{ transform: 'none' }, { transform: `translateY(${(monte ? -1 : 1) * k * P}px)` }], t).finished);
    });
    Promise.all(fait).then(() => { if (!h.isConnected) return; h.replaceWith(...vrai.childNodes); delete e.dataset.cpt; }, () => {});
  }
  /* Appelé par app/transitions.js au changement de page. L'écran reste à sa hauteur, la nébuleuse reste en place (fiche-3d.js) ; seuls les textes
     du haut changent, sur place. */
  function suivre(dessiner) {
    if (!passe) return false; const { sens } = passe; passe = null; const y = window.scrollY;
    const avant = releve(); dessiner(); window.scrollTo(0, y);
    const L = listeDe(cleDe(ADR.hash)), rang = L && L.page ? L.cles.indexOf(cleDe(ADR.hash)) + 1 : 0;
    changer(avant, sens);
    return { rang, page: L ? L.page : '' };
  }

  /* Le geste : vif (moins d'une demi-seconde), franc et à plat. Au doigt seulement : à la souris, glisser tourne la carte.
     Les bords de l'écran sont laissés au geste « retour » du téléphone. */
  let g = null; const doigts = new Set();
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    if (e.isPrimary) doigts.clear(); doigts.add(e.pointerId); g = null;
    if (doigts.size > 1 || !FICHE.test(ADR.hash) || e.clientX < 24 || e.clientX > innerWidth - 24) return;
    const z = e.target.closest && e.target.closest('.fiche-a, .fc-top'); if (!z || z.querySelector('.f3d-zoom')) return;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, true);
  addEventListener('pointerup', e => {
    doigts.delete(e.pointerId); const d = g; if (!d || d.id !== e.pointerId) return; g = null;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, ms = e.timeStamp - d.t;
    if (ms > 450 || Math.abs(dx) < 45 || Math.abs(dx) < ms * .25 || Math.abs(dx) < Math.abs(dy) * 1.8 || (window.CallItLoupe && CallItLoupe.actif())) return;
    passer(dx < 0 ? 1 : -1); // tout de suite : une image plus tard, la carte lâchée revenait déjà vers le milieu avant de repartir (02/01/2027)
  }, true);
  addEventListener('pointercancel', e => { doigts.delete(e.pointerId); g = null; }, true);
  addEventListener('keydown', e => {
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!s || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || !FICHE.test(ADR.hash) || document.querySelector('dialog[open]')) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], .hrow, .scroll')) return;
    e.preventDefault(); passer(s);
  });
  window.CallItSuite = { voisines, suivre, passer, image, releve, changer, tourner, compter }; // tourner, compter : aussi pour les scellés (scelle-suivant.js)
  if (window.CallItFiche3D) CallItFiche3D.entourer(); // fiche ouverte avant la fin du chargement
  bientot();
})();
