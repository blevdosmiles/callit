'use strict';
/* D'un scellé au suivant (26/12/2026, demande de Jérémie : « comme avec les cartes, pouvoir swiper gauche ou droite selon la liste dans laquelle
   il se trouve »). Toucher un produit retient sa liste, dans son ordre : le bloc « Ça bouge en ce moment », la mosaïque ou la liste avec son tri
   et ses filtres. Sur la fiche, le rang suit le doigt : la boîte d'avant et celle d'après sont de chaque côté, sur la même nébuleuse.
   Ordinateur : glisser à la souris, toucher une voisine, ou les flèches du clavier. Ouvert sans liste : les produits de la même extension.
   Le produit remplace le précédent dans l'historique : « Retour » ramène toujours à la liste (même règle que carte-suivante.js). */
(() => {
  const LIEN = 'a[href^="#/scelle/"]', MS = 420, DOUX = 'cubic-bezier(.3,.7,.25,1)', RETOUR = 'cubic-bezier(.4,0,.2,1)', PETIT = .7;
  const idDe = h => { const m = /^#\/scelle\/(\d+)/.exec(h || ''); return m ? +m[1] : 0; }, ici = () => idDe(location.hash);
  let liste = null, R = null, passe = 0, suit = false, g = null, glisse = false; // R : le rang affiché { id, el, c, v: { '-1', '1' } }

  function retenir(a) {
    const id = idDe(a.getAttribute('href')), V = window.CallItListeScelles, ids = l => [...new Set([...l].map(x => idDe(x.getAttribute('href'))))];
    if (a.closest('.sct')) { liste = CallItScellesHaut.ids(); return; }
    const m = a.closest('.seal-mosa'); if (m) { liste = ids(m.querySelectorAll(LIEN)); return; }
    if (V && V.page === location.hash) { const l = V.ids(); if (l.includes(id)) { liste = l; return; } }
    for (let e = a.parentElement, n = 0; e && e.id !== 'app' && n < 4; e = e.parentElement, n++) { const l = ids(e.querySelectorAll(LIEN)); if (l.length > 1) { liste = l; return; } }
    liste = null;
  }
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest(LIEN); if (a && !e.target.closest('.heart')) retenir(a); }, true);

  const rangee = x => { // sans liste : la même extension, du type le plus demandé au moins demandé
    if (liste && liste.includes(x.id)) return liste; const st = sealSet(x); if (!st) return [x.id];
    const o = y => (SEAL_CAT_ORDER.indexOf(y.catFr) + 99) % 99;
    return SEALED.vente.filter(y => sealSet(y) === st && y.asia === x.asia).sort((a, b) => o(a) - o(b) || (sPrice(b) || 0) - (sPrice(a) || 0)).map(y => y.id);
  };
  const voisin = (x, s) => { const l = rangee(x), i = l.indexOf(x.id); return i < 0 ? null : SEALED.byId.get(l[i + s]) || null; };

  /* Les places : la boîte du centre à sa vraie taille, les voisines plus petites, juste derrière ses bords. Sur un téléphone elles dépassent
     du cadre ; derrière un produit très large, elles attendent dehors. */
  const annonce = x => x.fig && !sealPhoto(x) && window.CallItOuAcheter; // figurine sans photo au catalogue : la photo d'une annonce eBay
  function taille(x, W) { const H = R.c.offsetHeight || 300, v = BOITES[x.id], gem = /class="[^"]*seal-lot/.test(sealPhoto(x)), r = gem ? .515 : v ? +v[1] || 1 : 0, l = W - 32; if (!r) return annonce(x) ? Math.min(l, H) : Math.min(l * .6, 180); return Math.min(l, H * r); }
  const placer = (W, a, b) => Math.max(a / 2 + 14, Math.min(W / 2 - 26, a / 2 + 110)) + b * PETIT / 2; // du centre de l'écran au centre de la voisine
  const pose = (el, x, z) => { el.style.transform = `translate3d(${x.toFixed(1)}px,0,0) scale(${z.toFixed(4)})`; };
  const larg = () => R.el.clientWidth || 340;
  // Où sont les trois boîtes quand le rang a avancé de p (-1 à 1 : 1 = la suivante est au centre)
  function ranger(p) {
    const W = larg(), s = p > 0 ? 1 : -1, k = Math.abs(p), c = SEALED.byId.get(R.id), t = taille(c, W), cote = q => (R.v[q] ? placer(W, t, taille(R.v[q].x, W)) : 0), dv = R.v[s];
    const d1 = dv ? placer(W, taille(dv.x, W), t) : W * .5;
    teinter(dv && dv.x, k); pose(R.c, -s * d1 * k, 1 - (1 - PETIT) * k);
    if (dv) pose(dv.el, s * cote(s) * (1 - k), PETIT + (1 - PETIT) * k);
    const o = R.v[-s]; if (o) pose(o.el, -s * (cote(-s) + W * .8 * k), PETIT);
  }
  const boite = x => { const e = document.createElement('div'); e.className = 'seal-pic seal-rg'; const A = annonce(x); e.innerHTML = (A && A.vignette(x, undefined, 500) || sealPic(x, 56)).replace(/ loading="lazy"/g, ''); e.querySelectorAll('img').forEach(i => { i.draggable = false; }); return e; };
  function voisines(x, garde = {}) {
    for (const s of [-1, 1]) {
      const y = voisin(x, s), a = garde[s]; if (!y) { R.v[s] = null; continue; }
      const el = a && a.x === y ? a.el : boite(y); el.dataset.s = s; if (el.parentNode !== R.el) R.el.prepend(el); R.v[s] = { x: y, el };
    }
  }
  /* D'avance, une fois la fiche posée : les couleurs des voisines et les premières cartes de leur set, pour que rien ne se calcule ni ne se
     charge pendant le geste */
  const PAL = new Map(), PRETES = new Map(), ciel = () => { const n = document.querySelector('.seal-hero .seal-neb'); return n && n._glH ? n : null; };
  const vueDe = el => { const p = el.querySelector('.seal-photo'); return p && (p.getAttribute('src') || (/url\(["']?([^"')]+)/.exec(p.style.backgroundImage) || [])[1]); };
  function preparer(x, el) {
    const src = vueDe(el), A = window.CallItAttente; if (!PAL.has(x.id) && src && !/ebayimg/.test(src) && A && window.CallItCouleursImage) { PAL.set(x.id, null); CallItCouleursImage(src).then(u => u && A.palette(u)).then(c => { if (c && c.length) PAL.set(x.id, c); }).catch(() => PAL.delete(x.id)); }
    if (PRETES.has(x.id) || !window.CallItSet) return; const d = document.createElement('div'); d.innerHTML = CallItSet.bande(x);
    PRETES.set(x.id, [...d.querySelectorAll('.st-bande .cimg img')].slice(0, Math.ceil(innerWidth / 124)).map(i => { const n = new Image(); if (i.srcset) { n.sizes = i.sizes; n.srcset = i.srcset; } n.src = i.src; return n; }));
  }
  let bientot = 0;
  function davance() { clearTimeout(bientot); const id = R.id, l = [1, -1].filter(s => R.v[s]).map(s => R.v[s]); const pas = () => { if (!R || R.id !== id || !l.length) return; if (g) { bientot = setTimeout(pas, 200); return; } const v = l.shift(); preparer(v.x, v.el); bientot = setTimeout(pas, 60); }; bientot = setTimeout(pas, MS + 80); }
  // La nébuleuse prend un peu des couleurs de la voisine à mesure qu'elle approche
  function teinter(x, k) { const n = g && g.va && x && ciel(), c = n && PAL.get(x.id); if (c) CallItAttente.meler(n, c, k * .5); }

  // Appelé à chaque dessin de la fiche (cartes-set.js) : la page se redessine quand les prix arrivent, le rang est remis à sa place tel quel
  function poser(h) {
    const nom = document.querySelector('.seal-t > span'); if (nom && nom.scrollHeight > nom.clientHeight + 2) nom.parentNode.classList.add('long'); // un nom trop long pour sa place s'écrit plus petit, il n'est jamais coupé
    const id = ici(), x = SEALED && SEALED.byId.get(id), pic = h.querySelector('.oa-photo, .seal-pic:not(.seal-rg)'), eb = pic && pic.matches('.oa-photo') ? pic.outerHTML : ''; if (!x || !pic || !BOITES) return;
    if (R && R.id === id && R.liste === liste) { pic.replaceWith(R.el); if (eb && !R.c.querySelector('.oa-photo')) R.c.innerHTML = eb; if (!g) ranger(0); return; }
    const el = document.createElement('div'); el.className = 'seal-rang'; R = { id, liste, el, c: boite(x), v: {} };
    pic.replaceWith(el); if (eb) R.c.innerHTML = eb; el.append(R.c); voisines(x); ranger(0); davance();
  }
  // De l'endroit où il est jusqu'à sa nouvelle place, tout le rang ensemble
  const tous = () => [R.c, ...[-1, 1].filter(s => R.v[s]).map(s => R.v[s].el)];
  const etats = () => new Map(tous().map(e => { const c = getComputedStyle(e); return [e, { transform: c.transform }]; }));
  // RETOUR : un geste trop court ramène la boîte ; le doigt s'est arrêté, elle repart donc en douceur, sans coup sec
  function rejoindre(avant, neufs = {}, courbe = DOUX) {
    if (calmMotion()) return;
    for (const e of tous()) { const a = avant.get(e) || neufs[e.dataset.s]; if (!a) continue; e.getAnimations().forEach(x => x.cancel()); const fin = getComputedStyle(e).transform; e.animate([a, { transform: fin }], { duration: MS, easing: courbe }); }
  }
  function arreter() { const m = etats(); for (const e of m.keys()) { if (!e.getAnimations().length) continue; e.getAnimations().forEach(x => x.cancel()); } return m; }

  function passer(s) {
    const x = R && SEALED.byId.get(R.id), y = x && voisin(x, s); if (!x || R.id !== ici()) return;
    if (!y) { bute(s); return; }
    passe = s; location.replace('#/scelle/' + y.id);
  }
  function bute(s) { const a = arreter(); ranger(0); if (calmMotion()) return; if ([...a.values()].some(v => !/matrix\(1, 0, 0, 1, 0, 0\)|none/.test(v.transform)) && g) { rejoindre(a); return; }
    for (const e of tous()) { const t = e.style.transform; e.animate([{ transform: t }, { transform: `translateX(${-s * 26}px) ${t}` }, { transform: t }], { duration: 380, easing: 'cubic-bezier(.2,.7,.4,1)' }); } }
  /* Les cartes du set (Jérémie, 26/12/2026 : « faudrait mieux les retourner et remplacer avec les nouvelles ») : chacune se tourne à sa place,
     l'ancienne devant, la nouvelle derrière ; son nom et son numéro tournent, son prix roule. Même set : la rangée reste telle quelle. */
  const TOUR = [{ transform: 'perspective(700px) rotateY(0)', easing: 'cubic-bezier(.45,.05,.75,.7)' }, { transform: 'perspective(700px) rotateY(90deg)', offset: .5 }, { transform: 'perspective(700px) rotateY(-90deg)', offset: .5, easing: 'cubic-bezier(.25,.3,.35,1)' }, { transform: 'perspective(700px) rotateY(0)' }], TOUR_MS = 560;
  const chiffre = e => e && (e.dataset.cpt != null ? e.dataset.cpt : e.textContent), liens = b => [...b.children].map(a => a.getAttribute('href')).join();
  const prete = im => (im.complete && im.naturalWidth ? im.decode().catch(() => 0) : new Promise(f => { im.addEventListener('load', f, { once: true }); setTimeout(f, 900); }));
  function rangee1() { const b = un('.st-bande'); return b && { b, y: b.previousElementSibling.getBoundingClientRect().top, n: chiffre(b.previousElementSibling.querySelector('a')) }; }
  function retourner(v, s) {
    const b = un('.st-bande'); if (!v || !b) return; const tete = b.previousElementSibling, dx = v.b.scrollLeft;
    const dy = v.y - tete.getBoundingClientRect().top; if (Math.abs(dy) > 1) for (let e = tete; e; e = e.nextElementSibling) if (!e.matches('.tabs')) e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: MS, easing: DOUX });
    if (liens(b) === liens(v.b)) { b.replaceWith(v.b); v.b.scrollLeft = dx; return; }
    b.scrollLeft = dx; const C = window.CallItSuite, a = tete.querySelector('a'); if (a && v.n !== a.textContent) C.compter(a, v.n);
    const avant = [...v.b.children]; let rang = 0;
    [...b.children].forEach((t, i) => {
      const o = avant[i], r = t.getBoundingClientRect(), c = t.querySelector('.cimg'), im = c && c.querySelector('img'), w = o && o.querySelector('.cimg img:not(.og-dos)'); if (r.right < 0 || r.left > innerWidth || r.top > innerHeight || !im || !w) return;
      const delai = 45 * rang++, neufs = ['.nm', '.mt'].map(q => [t.querySelector(q), o.querySelector(q)]), p = t.querySelector('.from b'), p0 = chiffre(o.querySelector('.from b'));
      const g = w; g.classList.add('og-dos'); g.setAttribute('aria-hidden', 'true'); c.append(g);
      prete(im).then(() => { if (!c.isConnected) return; const o = { duration: TOUR_MS, delay: delai }, k = c.animate(TOUR, o); g.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { ...o, fill: 'both' }); k.onfinish = k.oncancel = () => g.remove(); });
      for (const [n, m] of neufs) if (n && m && n.innerHTML !== m.innerHTML) C.tourner(n, { e: m, t: m.textContent, w: r.width }, s);
      if (p && p0 && p.textContent !== p0) C.compter(p, p0);
    });
  }
  const TEXTES = ['.top .title > span', '.seal-hero + .sub'], PRIX = ':is(.seal-prix, .ev-big) .val', un = s => document.querySelector('#app ' + s);
  // Appelé par app/transitions.js au changement de page
  function suivre(dessiner) {
    if (!passe) return false; const s = passe, y = window.scrollY, rangee0 = rangee1(), x = SEALED.byId.get(ici()), avant = etats(), W = larg(), W8 = W * .8;
    const mots = TEXTES.map(q => { const e = un(q); return e && { e, t: e.textContent, w: e.offsetWidth }; }), prix = [...document.querySelectorAll('#app ' + PRIX)].map(e => (e.dataset.cpt != null ? e.dataset.cpt : e.textContent));
    // Tout le rang avance d'une place : les mêmes images, jamais rechargées
    const c = R.v[s].el, vieux = R.c, sort = R.v[-s]; if (sort) sort.el.remove();
    R.id = x.id; R.c = c; delete c.dataset.s; R.el.append(c); const q = R.v; R.v = {}; voisines(x, { [-s]: { x: SEALED.byId.get(q[s] && rangAvant(x, s)), el: vieux } }); passe = 0; suit = true;
    try { dessiner(); } finally { suit = false; } window.scrollTo(0, y); ranger(0);
    const n = R.v[s]; rejoindre(avant, n ? { [s]: { transform: `translate3d(${s * (W / 2 + W8)}px,0,0) scale(${PETIT})` } } : {});
    davance();
    if (!calmMotion() && window.CallItSuite) {
      retourner(rangee0, s);
      TEXTES.forEach((t, i) => { const e = un(t), a = mots[i]; if (e && a && a.t !== e.textContent) CallItSuite.tourner(e, a, s); });
      document.querySelectorAll('#app ' + PRIX).forEach((e, i) => { if (/\d/.test(prix[i] || '') && /\d/.test(e.textContent) && prix[i] !== e.textContent) CallItSuite.compter(e, prix[i]); });
    }
    return { rang: 0, page: '' };
  }
  const rangAvant = (x, s) => { const l = rangee(x); return l[l.indexOf(x.id) - s]; };

  /* Le geste : le rang suit le doigt, puis part à la suivante (geste vif ou environ le quart du cadre) ou revient. Les bords de l'écran restent au
     geste « retour » du téléphone. */
  const ZONE = '.seal-hero, .seal-hero ~ .sub, .seal-prix', doigts = new Set();
  addEventListener('pointerdown', e => {
    if (e.isPrimary) doigts.clear(); doigts.add(e.pointerId); if (g && doigts.size > 1) { lacher(0); return; }
    if (!R || R.id !== ici() || !R.el.isConnected || e.button || document.querySelector('dialog[open]')) return; if (e.pointerType !== 'mouse' && (e.clientX < 24 || e.clientX > innerWidth - 24)) return;
    if (!e.target.closest || !e.target.closest(ZONE)) return; glisse = false; g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, va: false, souris: e.pointerType === 'mouse' };
  }, true);
  addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.seal-rang')) e.preventDefault(); }, true); // la photo d'une annonce est un lien
  let image = 0;
  addEventListener('pointermove', e => {
    if (!g || g.id !== e.pointerId) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.va) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; if (Math.abs(dx) < Math.abs(dy) * 1.2) { g = null; return; } g.va = glisse = true; arreter(); if (g.souris) document.documentElement.classList.add('seal-tire'); }
    g.dx = dx; if (!image) image = requestAnimationFrame(() => { image = 0; if (!g || !R) return; const s = g.dx < 0 ? 1 : -1, W = larg(), v = R.v[s], k = Math.min(1, Math.abs(g.dx) / (v ? placer(W, taille(SEALED.byId.get(R.id), W), taille(v.x, W)) : W * .6)); ranger(s * (R.v[s] ? k : k * .16)); });
  }, true);
  function lacher(s) { const d = g; g = null; document.documentElement.classList.remove('seal-tire'); cancelAnimationFrame(image); image = 0; if (!d || !d.va || !R) return; if (s && R.v[s]) { passer(s); return; } const a = etats(); ranger(0); rejoindre(a, {}, RETOUR); const n = ciel(); if (n) CallItAttente.relache(n, () => n.isConnected); }
  addEventListener('pointerup', e => {
    doigts.delete(e.pointerId); if (!g || g.id !== e.pointerId) return; const { dx } = g, ms = Math.max(1, e.timeStamp - g.t);
    lacher(g.va && (Math.abs(dx) > Math.min(90, larg() * .26) || Math.abs(dx) > 30 && Math.abs(dx) / ms > .3) ? (dx < 0 ? 1 : -1) : 0);
  }, true);
  addEventListener('pointercancel', e => { doigts.delete(e.pointerId); if (g && g.id === e.pointerId) lacher(0); }, true);
  addEventListener('click', e => { // une voisine touchée vient au centre ; la fin d'un glissement n'est pas un toucher
    if (glisse) { glisse = false; if (e.target.closest && e.target.closest(ZONE)) { e.preventDefault(); e.stopPropagation(); return; } }
    const v = e.target.closest && e.target.closest('.seal-rg[data-s]'); if (v) passer(+v.dataset.s);
  }, true);
  addEventListener('keydown', e => {
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s || !ici() || !R || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], .hrow, .scroll')) return;
    e.preventDefault(); passer(s);
  });
  addEventListener('resize', () => { if (R && R.el.isConnected) ranger(0); });
  window.CallItScelleSuivant = { palette: () => PAL.get(ici()) || null, poser, suivre, enCours: () => suit };
  if (SEALED && ici()) render(true); // fiche ouverte avant l'arrivée de ce fichier
})();
