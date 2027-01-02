/* CallIt! · Passer d'un écran à l'autre : glissement, retour, place gardée dans la page. */
'use strict';

let focusSearch = false;
let lastRoute = '', navDepth = 0, goingBack = false; // pages visitées dans l'appli : « Retour » ne sort jamais du site
const calmMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let vtFrom = null;
let vtRetour = null; // 13/12/2026 : la carte touchée (vignette + prix) qui grandit vers la fiche, et revient au retour
// Le navigateur remettait la position de la liste sur la fiche encore affichée au moment du retour (la fiche sautait
// avant de partir, 14/12/2026) : entre une carte ouverte depuis une liste et son retour, c'est l'appli qui place la liste
const vtDefile = m => { try { history.scrollRestoration = m; } catch (x) {} };
// La rangée qui défile sur le côté et qui contient cette carte (les cartes d'un set sur la fiche d'un scellé), s'il y en a une
const vtRangee = el => { for (let e = el.parentElement; e && e.id !== 'app'; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return e; return null; };
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('a[href^="#/carte/"]');
  const im = t && !e.target.closest('.heart') ? t.querySelector('.cimg') : null;
  vtFrom = im ? { im, px: t.querySelector('.px .num, .px b, .price'), href: t.getAttribute('href'), y: window.scrollY, x: (vtRangee(im) || {}).scrollLeft || 0 } : null;
  if (im) vtDefile('manual'); // posé sur la page de la liste, avant de la quitter : le navigateur ne la replacera pas au retour
}, true);
// Dès que le doigt se pose sur une carte d'une liste, la grande image de sa fiche commence à charger : la carte peut s'envoler
// plus tôt vers la fiche (14/12/2026, « à-coup au début » relevé)
document.addEventListener('pointerdown', e => {
  const im = e.target.closest && e.target.closest('a[href^="#/carte/"] .cimg img[data-key]'); if (!im || im.dataset.pre) return;
  im.dataset.pre = '1'; const c = BYKEY.get(im.dataset.key); if (!c) return;
  try { const pre = new Image(); pre.decoding = 'async'; pre.src = imgSrc(c, im.dataset.lang, 'high'); } catch (x) {}
}, { capture: true, passive: true });
/* Onglets de la fiche (24/12/2026 : « rester dans les mêmes blocs », sans à-coup) : le bloc ne bouge pas, ses anciennes
   lignes s'effacent et les nouvelles montent à leur place, en une vague de haut en bas (jamais de bloc vide) ; la pastille glisse. Réglage « moins d'animations » : changement direct. */
function ficheTabGlisse(de, vers) {
  const pans = [...app.querySelectorAll('.fc-panel')], pOld = app.querySelector('#fp-' + de), pNew = app.querySelector('#fp-' + vers), bloc = pNew && pNew.parentElement;
  const lignes = p => [...p.children].flatMap(x => x.matches('.fc-lignes') ? [...x.children] : [x]).filter(x => x.getClientRects().length);
  const montre = () => pans.forEach(p => { p.hidden = p.id !== 'fp-' + vers; if (p.hidden) p.querySelectorAll('details[open]').forEach(d => { d.open = false; }); });
  if (!pOld || !pNew || pOld === pNew || pOld.hidden || calmMotion() || !pOld.animate) return montre();
  bloc.querySelectorAll('.fc-part').forEach(x => x.remove()); // toucher rapide : la sortie précédente s'arrête là
  pans.forEach(p => p.querySelectorAll('*').forEach(x => { if (x._fc) { x._fc.cancel(); x._fc = null; } }));
  const tabs = app.querySelector('.fc-tabs'), b0 = tabs.querySelector('[data-v="' + de + '"]').getBoundingClientRect(), b1 = tabs.querySelector('[data-v="' + vers + '"]').getBoundingClientRect(), rt = tabs.getBoundingClientRect();
  const h0 = bloc.offsetHeight, haut = pOld.offsetHeight;
  // l'ancien contenu : une copie posée au même endroit, le temps de s'effacer
  const part = pOld.cloneNode(true); part.className = 'fc-part fp-' + de; part.inert = true; part.setAttribute('aria-hidden', 'true'); part.removeAttribute('id'); part.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  part.style.height = haut + 'px'; bloc.appendChild(part);
  montre();
  const y0 = bloc.getBoundingClientRect().top, vague = x => Math.max(0, Math.min(1, (x.getBoundingClientRect().top - y0) / 520)) * 230; // le moment où la vague passe sur cette ligne
  const quand = l => l.map(x => [x, vague(x)]); // toutes les mesures avant la première animation
  const sortie = quand(lignes(part)), entree = quand(lignes(pNew)); let der;
  sortie.forEach(([x, d]) => { der = x.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 130, delay: d, easing: 'ease-in', fill: 'both' }); });
  if (der) der.onfinish = () => part.remove(); else part.remove();
  const joue = (x, k, o) => { x._fc = x.animate(k, o); x._fc.onfinish = () => { x._fc = null; }; };
  entree.forEach(([x, d]) => {
    const delay = 85 + d;
    joue(x, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'none' }], { duration: 340, delay, easing: 'cubic-bezier(.22,1.3,.36,1)', fill: 'backwards' });
    x.querySelectorAll('.lg, .btn').forEach((y, j) => joue(y, [{ transform: 'scale(.8)' }, { transform: 'none' }], { duration: 300, delay: delay + 20 + j * 20, easing: 'cubic-bezier(.3,1.6,.4,1)', fill: 'backwards' }));
    x.querySelectorAll('.lc-dot').forEach((y, j, t) => joue(y, [{ scale: 0 }, { scale: 1 }], { duration: 200, delay: delay + 230 + j / t.length * 160, easing: 'cubic-bezier(.3,1.6,.4,1)', fill: 'backwards' }));
    const courbe = x.matches('.lc') && x.querySelector('svg'); if (courbe) joue(courbe, [{ transform: 'scaleY(0)', transformOrigin: 'bottom' }, { transform: 'none', transformOrigin: 'bottom' }], { duration: 380, delay, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' });
  });
  const h1 = bloc.offsetHeight; // même hauteur en général ; sinon (un pli était ouvert) le bloc se resserre et la suite l'accompagne
  if (Math.abs(h1 - h0) > 1) { bloc.style.overflow = 'clip'; bloc.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 340, easing: 'cubic-bezier(.3,.8,.3,1)' }).onfinish = () => { bloc.style.overflow = ''; }; }
  const g = document.createElement('span'); g.className = 'fc-past'; tabs.querySelectorAll('.fc-past').forEach(x => x.remove());
  Object.assign(g.style, { left: (b1.left - rt.left + tabs.scrollLeft) + 'px', top: (b1.top - rt.top) + 'px', width: b1.width + 'px', height: b1.height + 'px' });
  tabs.classList.add('fc-gl'); tabs.prepend(g);
  g.animate([{ transform: `translateX(${b0.left - b1.left}px) scaleX(${b0.width / b1.width})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.15,.4,1)' }).onfinish = () => { if (g.isConnected) { g.remove(); tabs.classList.remove('fc-gl'); } };
}
/* Fin d'une transition d'écran (24/12/2026). Deux gestes rapprochés (double appui, retour avant la fin) : le navigateur arrête la
   première transition, et sa fin retirait les classes de la seconde, qui finissait en fondu avec l'ancien écran en transparence.
   Chaque transition ne range donc que si elle est encore la dernière. Une transition refusée n'est pas une erreur : l'écran est déjà changé. */
let vtDerniere = null, vtDebut = 0;
function vtSuivre(vt, ranger, classes) {
  vtDerniere = vt; vtDebut = performance.now(); vt.ready.catch(() => {});
  const fin = () => { ranger && ranger(); if (vtDerniere !== vt) return; vtDerniere = null; const H = document.documentElement; H.classList.remove(...classes); delete H.dataset.vtSens; };
  vt.finished.then(fin, fin);
}
// Pendant une transition, le navigateur n'envoie aucun toucher à la page : on revenait d'une fiche, on touchait une autre carte et rien
// ne se passait (24/12/2026). Le toucher termine maintenant l'animation, puis arrive à sa place. Avant 0,35 s c'est un double appui :
// il reste sans effet, sinon il ouvrirait ce qui vient d'apparaître sous le doigt.
document.addEventListener('click', e => {
  const vt = vtDerniere; if (!vt || !e.isTrusted || e.target !== document.documentElement) return;
  const x = e.clientX, y = e.clientY, surRangee = [...document.querySelectorAll('#app > .tabs, #app .srch-ligne')].some(el => { const r = el.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
  if (performance.now() - vtDebut < 350 && !(document.documentElement.classList.contains('vt-onglet') && surRangee)) return; // d'un onglet à l'autre sans attendre
  const vers = () => { const el = document.elementFromPoint(x, y); if (el && el !== document.documentElement) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y })); }; // pas el.click() : absent sur les dessins (svg)
  vt.finished.then(vers, vers); vt.skipTransition();
}, true);
const VT_CLASSES = ['vt-fondu', 'vt-menu', 'vt-onglet', 'vt-ouvre', 'vt-type', 'vt-fiche', 'vt-net', 'vt-seul'];
function vtClasse(c, sens) { const H = document.documentElement; H.classList.remove(...VT_CLASSES); H.classList.add(c); H.dataset.vtSens = sens; }
/* Onglets de la barre du bas (01/01/2027 : « très brut, pas de transition ») : le nouvel écran se fond sur l'ancien, qui reste entier dessous
   (jamais de fond vide entre les deux), et le fond gris de la barre glisse jusqu'à l'onglet touché. Rend la fonction à lancer une fois l'écran changé. */
function barreGlisse() {
  const actif = () => { const a = document.querySelector('#app > .tabs nav > a[aria-current="page"]'); return a && innerWidth < 700 && a.offsetParent ? a : null; };
  const past = document.querySelector('#app > .tabs .tb-past'), a0 = actif(), r0 = a0 && (past || a0).getBoundingClientRect();
  return () => {
    const a = actif(); if (!r0 || !a || calmMotion()) return;
    const nav = a.parentElement, n = nav.getBoundingClientRect(), r = a.getBoundingClientRect(); if (Math.abs(r.left - r0.left) < 1) return;
    const g = document.createElement('span'); g.className = 'tb-past'; g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { left: r.left - n.left + 'px', top: r.top - n.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    nav.prepend(g); nav.classList.add('tb-gl');
    const fin = () => { g.remove(); nav.classList.remove('tb-gl'); };
    const m = g.animate([{ transform: `translateX(${r0.left - r.left}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,.8,.3,1)' }); m.onfinish = m.oncancel = fin;
  };
}
// Le nouvel écran se fond sur l'ancien, resté opaque dessous (01/01/2027) : thème clair / sombre, page ouverte depuis le menu ☰
function vtFondu(fn, menu) {
  vtClasse('vt-fondu', ''); if (menu) document.documentElement.classList.add('vt-menu');
  const vt = document.startViewTransition(fn); vtSuivre(vt, null, VT_CLASSES); return vt;
}
// Les images déjà chargées du nouvel écran sont décodées avant le fondu (0,12 s au plus) : sinon un trou noir à leur place pendant un instant
function vtImages() {
  const l = [...app.querySelectorAll('img')].filter(im => { const r = im.getBoundingClientRect(); return r.width && r.top < innerHeight && r.bottom > 0; });
  return Promise.race([Promise.all(l.map(im => im.decode().catch(() => {}))), new Promise(r => setTimeout(r, 120))]);
}
/* Un passage par geste (01/01/2027 : « si tu changes de page, c'est pas pareil que quand tu ouvres un truc ») :
   · barre du bas : les pages sont côte à côte, l'écran se fond sur place (vt-onglet) ;
   · menu ☰ : le menu se referme et la page est dessous (vt-menu) ;
   · toucher quelque chose dans la page l'ouvre : l'écran s'avance depuis le doigt, et y retourne avec « Retour » (vt-ouvre) ;
   · un bouton de la page (Cartes / Scellés, filtres) : seul ce qui est sous lui change (vt-type, onglets.js). */
let vtTouche = null; // le dernier endroit touché ; page : dans la barre du bas ou le menu, on change de page sans rien ouvrir
const vtPoints = new Map(); // page ouverte → l'endroit d'où elle est partie
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('a, button'); if (!el) { vtTouche = null; return; }
  const b = el.getBoundingClientRect(), doigt = e.clientX || e.clientY; // au clavier, le clic n'a pas de place : le milieu du bouton
  vtTouche = { x: doigt ? e.clientX : b.left + b.width / 2, y: doigt ? e.clientY : b.top + b.height / 2, page: !!el.closest('.tabs, .dw'), t: performance.now() };
}, true);
function vtOuvre(sens, pt, fn) {
  const H = document.documentElement; vtClasse('vt-ouvre', sens);
  H.style.setProperty('--vx', Math.round(pt.x) + 'px'); H.style.setProperty('--vy', Math.round(pt.y) + 'px');
  vtSuivre(document.startViewTransition(fn), null, VT_CLASSES);
}
let enterT = 0; // la classe s'en va une fois l'écran arrivé : restée posée, chaque nouvel affichage le faisait remonter encore (24/12/2026)
function pageEnter() { app.classList.remove('enter'); if (window.ogSansFondu) { window.ogSansFondu = false; return; } if (calmMotion()) return; void app.offsetWidth; app.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => app.classList.remove('enter'), 300); }
/* Où l'on en est dans les pages visitées (24/12/2026). Le geste retour du téléphone comptait comme une page de plus : l'écran glissait
   dans le mauvais sens, et la flèche ← finissait par sortir de CallIt! (retour sur Facebook). La place dans l'historique est donnée par
   le navigateur ; les plus anciens ne la donnent pas, on compare alors avec la page d'avant. */
const navPlace = () => { const x = window.navigation && window.navigation.currentEntry; return x ? x.index : -1; };
let navIci = Math.max(0, navPlace()), navBase = navIci, navPile = [ADR.hash || '#/'];
function navSuivre(ici, avant) { // vrai : c'est un retour en arrière
  let recule = goingBack, p = navPlace(); goingBack = false;
  if (p < 0) {
    const n = navPile.length, k = navPile.slice(0, n - 1).lastIndexOf(ici); navPile[n - 1] = avant;
    if (k >= 0 && (recule || k === n - 2)) navPile.length = k + 1; else { if (recule) navPile.length = Math.max(0, n - 2); navPile.push(ici); }
    p = navPile.length - 1;
  }
  recule = recule || p < navIci; navIci = p; navBase = ici.split('?')[0] === '#/' ? p : Math.min(navBase, p); navDepth = p - navBase;
  return recule;
}
let versArriere = false; // flèche ← sur la première page ouverte : c'est une nouvelle page, mais l'écran repart vers la droite comme un retour
let dejaGlisse = false; // l'écran a déjà glissé sous le doigt (geste retour des téléphones récents) : l'appli ne l'anime pas une deuxième fois
addEventListener('popstate', e => { dejaGlisse = !!e.hasUAVisualTransition; });
const navHaut = new Map(); // page quittée → sa hauteur, pour la retrouver au retour (elle repartait du haut quand le téléphone réduit les animations)
let pageAvant = ''; // adresse complète de la page qu'on vient de quitter
// Même écran, autre contenu : une collection, un Pokémon ou une recherche touchés plus bas dans la page s'ouvrent en haut, et « Retour » rend
// la place d'avant (25/12/2026, une collection s'ouvrait au milieu). Un filtre retiré est touché en haut de l'écran : rien ne bouge.
const SUJETS = ['set', 'dex', 'ill', 'preset', 'q', 'voir'];
function autreSujet(ici, avant, retour) {
  const [a, b] = [ici, avant].map(h => new URLSearchParams(h.split('?')[1] || ''));
  return SUJETS.some(k => (retour || a.get(k)) && a.get(k) !== b.get(k));
}
window.addEventListener('hashchange', e => {
  // D'une carte à la suivante (carte-suivante.js) : la page est remplacée, l'écran ne glisse pas, « Retour » vise la nouvelle carte
  const remplace = () => { lastRoute = ADR.hash.split('?')[0]; navPile[navPile.length - 1] = ADR.hash; render(); };
  const suite = window.CallItSuite && CallItSuite.suivre(remplace) || window.CallItScelleSuivant && CallItScelleSuivant.suivre(remplace); // d'un scellé au suivant : scelle-suivant.js
  if (suite) { vtFrom = null; if (vtRetour) { vtRetour.href = ADR.hash; vtRetour.suite = true; } if (suite.page.startsWith('#/recherche') && suite.rang > shown) shown = Math.ceil(suite.rang / 60) * 60; return; }
  pageAvant = '#' + (ADR.fr(e.oldURL || '').split('#')[1] || '/');
  const r = ADR.hash.split('?')[0], ici = ADR.hash || '#/', retour = navSuivre(ici, pageAvant), glisse = dejaGlisse, arriere = retour || versArriere; dejaGlisse = versArriere = false;
  if (!retour) navHaut.set(pageAvant, window.scrollY);
  if (r === '#/centrage' && r !== lastRoute) CTR.mode = 'mesurer'; // « Mesurer le centrage » ; #/analyse pose 'analyser' dans render()
  const changed = r !== lastRoute; if (changed && r === '#/illustrateurs') suivisVus = follows.slice();
  const chezSoi = emprunt && (ici === emprunt.page || ONGLETS_BAS.includes(ici)); // on retrouve son jeu
  const autre = !changed && autreSujet(ici, pageAvant, retour);
  const go = () => { if (!(chezSoi && ouvreJeu(emprunt && emprunt.g))) render(); if (r !== lastRoute || autre) { window.scrollTo(0, (retour && navHaut.get(ici)) || 0); lastRoute = r; } };
  const touche = vtTouche && performance.now() - vtTouche.t < 1500 ? vtTouche : null; vtTouche = null;
  const point = retour ? vtPoints.get(pageAvant) : touche && !touche.page && !arriere ? touche : null; // d'où la page s'ouvre, ou vers où elle repart
  if (!retour) { if (point) vtPoints.set(ici, point); else vtPoints.delete(ici); }
  const from = vtFrom; vtFrom = null; const yListe = from ? from.y : 0;
  const nomme = (el, n) => { if (el) el.style.viewTransitionName = n; return el; };
  // Carte de la fiche : la carte 3D sur la nébuleuse quand elle est posée (fiche-3d.js), sinon l'image simple
  const ficheEls = () => [document.querySelector('.fiche-img.f3d-on .f3d-cible') || document.querySelector('.fiche-img .cimg'), document.querySelector('.fc-price .fc-v')];
  // Attend que la fiche ait sa carte 3D (0,3 s au plus) : la carte qui vole tombe à sa vraie place, sans saut à l'arrivée
  const ficheProte = () => new Promise(res => { const t0 = performance.now(); const t = () => { if (document.querySelector('.fiche-img.f3d-on') || performance.now() - t0 > 300 || !document.querySelector('.fiche-img')) res(); else setTimeout(t, 16); }; t(); });
  // La carte ne revient à sa place que si cette place est entièrement visible (ni sous la barre du bas, ni sous l'en-tête) :
  // sinon elle part avec la fiche, au lieu de filer vers le bas de l'écran (14/12/2026)
  const visible = el => { if (!el) return false; const b = el.getBoundingClientRect(), bas = document.querySelector('.tabs'), lim = bas && bas.offsetParent ? bas.getBoundingClientRect().top : innerHeight; return b.width > 0 && b.top >= 48 && b.bottom <= lim - 4 && b.left + b.width / 2 > 0 && b.left + b.width / 2 < innerWidth; };
  // Image de la carte posée à plat à la place de la carte 3D (une vraie image décodée, nette) : c'est elle qui vole
  const aPlat = f => { const im3 = f && f.classList.contains('f3d-cible') && document.querySelector('.fiche-img .f3d-f img'); if (!im3) return null;
    const plat = im3.cloneNode(); Object.assign(plat.style, { width: '100%', height: '100%', objectFit: 'cover', borderRadius: '11px', display: 'block' }); f.appendChild(plat); return plat; };
  const decode = im => im && im.decode ? Promise.race([im.decode().catch(() => {}), new Promise(r2 => setTimeout(r2, 120))]) : Promise.resolve();
  enAttente = null;
  const attends = ms => { const b = besoins(ici, ms), moi = b && {}; if (b) enAttente = moi; return b && b.then(() => { if (enAttente === moi) enAttente = null; }); };
  // Animations de page : la carte touchée s'agrandit vers sa fiche (View Transitions, si le navigateur sait faire),
  // sinon un léger fondu à chaque changement de page. Rien si l'appareil demande moins d'animations.
  const vole = changed && !glisse && !calmMotion() && !!window.CallItVoyage && CallItVoyage.partir(lastRoute, r); // En voyage : l'image de la ville grandit (voyage.js)
  const peut = document.startViewTransition && !calmMotion() && !glisse;
  if (peut && from && document.body.contains(from.im) && r.startsWith('#/carte/')) {
    // Aller : la vignette touchée grandit jusqu'à la grande image, son prix glisse jusqu'à la cote
    nomme(from.im, 'carte'); nomme(from.px, 'cote');
    vtClasse('vt-fiche', 'd');
    let plat = null, noms = [];
    const vt = document.startViewTransition(() => { nomme(from.im, ''); nomme(from.px, ''); go(); return ficheProte().then(() => { const [f, v] = ficheEls(); noms = [f, v]; nomme(f, 'carte'); if (from.px) nomme(v, 'cote');
      plat = aPlat(f); if (plat) { if (vtDerniere === vt) document.documentElement.classList.add('vt-net'); return decode(plat); } }); });
    // On retire le nom des éléments qui l'ont reçu : si la carte 3D arrive après, ficheEls() ne rend plus les mêmes, et un nom oublié
    // sur l'image simple faisait refuser l'animation du retour (24/12/2026)
    vtSuivre(vt, () => { noms.forEach(el => nomme(el, '')); if (plat) plat.remove(); }, VT_CLASSES);
    vtRetour = { href: from.href, liste: lastRoute, y: yListe, x: from.x }; vtDefile('manual');
  } else if (peut && vtRetour && r === vtRetour.liste && document.querySelector('.fiche-img .cimg')) {
    // Retour : la grande image redescend à sa place dans la liste, si la ligne est à l'écran
    const back = vtRetour; vtRetour = null; vtDefile('auto'); const [f] = ficheEls(); // la carte seule : le prix ne vole plus avec elle (02/01/2027, « de trop »)
    // Carte 3D : on pose son image à plat à la même place (une vraie image déjà décodée), c'est elle qui redescend dans la liste
    const plat = aPlat(f);
    const lancer = () => {
      if (ADR.hash.split('?')[0] !== r) { if (plat) plat.remove(); return; } // déjà reparti ailleurs pendant le décodage
      nomme(f, 'carte'); vtClasse('vt-fiche', 'g');
      let cible = [];
      const vt = document.startViewTransition(() => {
        nomme(f, ''); go(); if (back.y) window.scrollTo(0, back.y); // la liste revient où on l'avait laissée
        const a = [...document.querySelectorAll('a[href^="#/carte/"]')].find(x => x.getAttribute('href') === back.href), im = a && a.querySelector('.cimg');
        // Rangée qui défile sur le côté : elle revient où elle était, et jusqu'à la carte si elle n'y est pas. Redessinée, elle repartait du
        // début et la carte s'envolait hors de l'écran (Pomdorochi, 02/01/2027)
        const rang = im && vtRangee(im); if (rang) { rang.scrollLeft = back.x || 0; const b = im.getBoundingClientRect(), r = rang.getBoundingClientRect(); if (b.left < r.left || b.right > r.right) rang.scrollLeft += b.left + b.width / 2 - r.left - r.width / 2; }
        if (back.suite && im && !visible(im)) a.scrollIntoView({ block: 'center' }); // une autre carte que celle touchée : la liste se place sur elle
        if (visible(im)) { cible = [nomme(im, 'carte')]; } else document.documentElement.classList.add('vt-seul');
      });
      // L'image à plat est retirée de la carte 3D : celle-ci est gardée (fiche-3d.js) et resservait l'image à la prochaine ouverture
      // de la même carte, posée sous la carte 3D qui tourne (Pyroli, 14/12/2026)
      vtSuivre(vt, () => { if (plat) plat.remove(); cible.forEach(el => nomme(el, '')); }, VT_CLASSES);
    };
    if (plat) decode(plat).then(lancer); else lancer();
  } else {
    if (!r.startsWith('#/carte/') && vtRetour) { vtRetour = null; vtDefile('auto'); }
    // Pas de passage sous l'écran d'attente de l'Analyse (17/12/2026 : « la page semble s'être rechargée »)
    const anime = (changed || autre) && !vole && r !== '#/signaler' && !window.ogSansFondu && !(window.CallItAttente && CallItAttente.ouvert());
    // « Cartes / Scellés » : le même fondu, sous la rangée des filtres qui reste en place (onglets.js y fait glisser la pastille)
    const type = h => new URLSearchParams(h.split('?')[1] || '').get('t') || '', cartesScelles = !changed && !autre && r === '#/recherche' && type(ici) !== type(pageAvant);
    const onglet = cartesScelles || anime && changed && !point, glisseBarre = onglet ? barreGlisse() : null;
    // Depuis le menu ☰ : il se referme, la page touchée est déjà dessous. L'appli ne le referme pas elle-même : il se verrait deux fois (01/01/2027)
    const menu = document.querySelector('.dw-wrap.open');
    if (peut && menu && changed && r !== '#/signaler') {
      vtFondu(() => Promise.resolve(attends(300)).then(() => { menu.classList.remove('open'); document.body.classList.remove('dw-lock'); go(); if (r.startsWith('#/carte/')) return ficheProte(); }), true);
    } else if (peut && onglet) {
      vtClasse('vt-onglet', ''); if (cartesScelles) document.documentElement.classList.add('vt-type');
      vtSuivre(document.startViewTransition(() => Promise.resolve(attends(300)).then(() => { if ((ADR.hash || '#/') !== ici) return; go(); glisseBarre(); return r.startsWith('#/carte/') ? ficheProte() : vtImages(); })), null, VT_CLASSES);
    } else if (peut && anime && point) {
      vtOuvre(arriere ? 'g' : 'd', point, () => Promise.resolve(attends(300)).then(() => { go(); return r.startsWith('#/carte/') ? ficheProte() : vtImages(); }));
    } else { const suite = () => { if ((ADR.hash || '#/') !== ici) return; go(); if (glisseBarre) glisseBarre(); if ((changed || autre) && !vole && r !== '#/signaler' && !glisse) pageEnter(); }; const manque = attends(700); if (manque) manque.then(suite); else suite(); }
  }
});
const ONGLETS_BAS = ['#/', '#/recherche', '#/salles', '#/collection', '#/salles/moi'];
