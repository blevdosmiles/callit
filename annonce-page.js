/* CallIt! · « Vérifier une annonce eBay » sans à-coup (24/12/2026, Jérémie : « la manière dont ça s'affiche quand on rentre
   l'annonce est très brusque », « à chaque fois avec alt tab la carte se recharge toujours vers la droite sur la courbe de
   prix », « pas de changement d'écran et fluidité toujours »).
   Avant, chaque réponse (annonce, centrage, annonces eBay, évolution) refaisait toute la page : elle sautait 4 ou 5 fois et
   toutes les animations rejouaient, même au retour sur l'onglet.
   - poser(el, html) : la page garde ses éléments et ne change que ce qui a changé. Ce qui se décale glisse à sa nouvelle place,
     un texte nouveau arrive en fondu, un bloc qui contient des images s'ouvre vers le bas. Même html : rien ne bouge.
   - la photo (.av-ctr-img, data-v = ce qu'elle montre) : la photo du vendeur se redresse sur place quand le centrage est posé,
     et se retourne quand on change de face. Jamais d'image en fondu (règle de Jérémie, 13/12/2026).
   - reglage(…) : traits ou coins déplacés au doigt sur la photo, avec une loupe.
   Tout en transform, clip-path et opacity ; rien si la personne a coupé les animations. */
(function () {
  'use strict';
  const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches, EZ = 'cubic-bezier(.3,.7,.2,1)';

  /* ---------- Garder ce qui n'a pas changé ----------
     _src : le html d'origine de l'élément, avant la traduction ou l'habillage du nom CallIt! (i18n.js) ; _at : ses attributs d'origine. */
  const srcDe = n => n.nodeType === 1 ? n.outerHTML : n.nodeValue;
  function marquer(n) { n._src = srcDe(n); if (n.nodeType === 1) { n._at = Object.fromEntries([...n.attributes].map(a => [a.name, a.value])); n.childNodes.forEach(marquer); } }
  const nom = n => n.nodeType === 1 ? n.tagName + '.' + (n.classList[0] || '') + '.' + (n.getAttribute('data-i') || '') : '#' + n.nodeType;
  function attributs(o, nb) {
    const av = o._at || {}, ap = nb._at;
    for (const k in ap) if (ap[k] !== av[k]) o.setAttribute(k, ap[k]);
    for (const k in av) if (!(k in ap)) o.removeAttribute(k);
    if (o.tagName === 'INPUT' && o !== document.activeElement && ap.value !== av.value) o.value = ap.value || '';
    o._at = ap;
  }
  function fusion(a, b, neufs) {
    const vieux = [...a.childNodes], pris = new Set(), nouv = [...b.childNodes], choix = nouv.map(nb => { const o = vieux.find(x => !pris.has(x) && x._src === nb._src); if (o) pris.add(o); return o; });
    nouv.forEach((nb, i) => {
      if (choix[i]) return;
      const o = nb.nodeType === 8 ? null : vieux.find(x => !pris.has(x) && x._src != null && nom(x) === nom(nb));
      if (!o) { choix[i] = nb; if (nb.nodeType === 1) neufs.push(nb); return; }
      pris.add(o); choix[i] = o;
      if (nb.nodeType === 1) { attributs(o, nb); fusion(o, nb, neufs); if (o.tagName === 'SELECT') { const s = [...o.options].findIndex(x => x.hasAttribute('selected')); if (s >= 0) o.selectedIndex = s; } } else o.nodeValue = nb.nodeValue;
      o._src = nb._src;
    });
    for (const o of vieux) if (!pris.has(o)) o.remove();
    choix.forEach((n, i) => { const ici = a.childNodes[i]; if (ici !== n) a.insertBefore(n, ici || null); });
  }

  /* ---------- Les mouvements ---------- */
  const BLOCS = '.av-src, .av-attend, .av-hero, .av-hero > *, .av-ctr > *, .av-ctr-info > *, .av-bas > *, [data-en-verdict] > *, .av-px > *, .av-ruler-wrap > *, .av-side > *';
  const PAGE = '.av-top';
  const mesures = el => new Map([...el.querySelectorAll(BLOCS)].map(n => [n, n.getBoundingClientRect()]));
  const vue = el => el.querySelector('.av-ctr-img[data-v]');
  function bouger(el, avant, neufs) {
    const apres = mesures(el), d = new Map();
    for (const [n, r] of apres) { const v = avant.get(n); d.set(n, v ? { x: v.left - r.left, y: v.top - r.top } : null); }
    // Ordinateur : la photo se place dans le grand cadre de gauche, pas dans .av-ctr (encheres.css) ; faire glisser .av-ctr la posait une demi-seconde sur le texte (31/12/2026)
    const ctr = el.querySelector('.av-ctr'); if (ctr && getComputedStyle(ctr).position === 'static') d.set(ctr, null);
    for (const [n, m] of d) {
      if (n.classList.contains('av-ctr-img')) continue;
      let p = n.parentElement, pm = null; while (p && p !== el && !(pm = d.get(p))) p = p.parentElement; // le parent glisse déjà : on ne compte que l'écart en plus
      if (m) { const x = m.x - (pm ? pm.x : 0), y = m.y - (pm ? pm.y : 0); if (Math.abs(x) > 1 || Math.abs(y) > 1) n.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 420, easing: EZ }); }
      const v = avant.get(n), h = v ? apres.get(n).height - v.height : 0;
      if (h > 4 && n.classList.contains('panel')) n.animate([{ clipPath: `inset(0 0 ${h}px 0 round 14px)` }, { clipPath: 'inset(0 0 0 0 round 14px)' }], { duration: 420, easing: EZ });
    }
    for (const n of neufs) {
      if (!n.isConnected || n.closest('.av-ctr-img, .av-ruler, svg, select')) continue;
      if (n.matches('.panel, .videriche') || n.querySelector('img, .panel') && !n.closest('.av-hero')) n.animate([{ clipPath: 'inset(0 0 100% 0 round 14px)' }, { clipPath: 'inset(0 0 0 0 round 14px)' }], { duration: 480, easing: EZ });
      else n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 90, easing: 'ease', fill: 'backwards' });
    }
  }
  // La photo : v0 = ce qu'elle montrait, copie = la photo d'avant, r0 = sa place
  function photo(el, v0, copie, r0) {
    const b = vue(el); if (!b) return;
    const r = b.getBoundingClientRect(), v = b.dataset.v, change = v !== v0, q = change && b.dataset.q ? b.dataset.q.split(',').map(Number) : null;
    if (r0 && (Math.abs(r0.width - r.width) > 2 || Math.abs(r0.left - r.left) > 1 || Math.abs(r0.top - r.top) > 1)) // plus grande pour régler, puis de retour à sa place
      b.animate([{ transform: `translate(${r0.left - r.left}px,${r0.top - r.top}px) scale(${r0.width / r.width},${r0.height / r.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 460, easing: EZ });
    if (!change || !copie) return;
    copie.classList.add('av-avant'); copie.removeAttribute('data-v'); copie.setAttribute('aria-hidden', 'true');
    const im = copie.querySelector('img'), place = () => { copie.style.cssText = `left:${b.offsetLeft}px;top:${b.offsetTop}px;width:${b.offsetWidth}px;height:${b.offsetHeight}px`; b.parentElement.append(copie); };
    if (q && im && im._w && b.dataset.de === v0) { // la même photo, redressée : la carte vient remplir le cadre, puis la photo droite prend sa place
      place();
      const W = b.offsetWidth, H = b.offsetHeight, s = Math.max(W / im._w, H / im._h), P = [0, 2, 4, 6].map(i => [(q[i] - .5) * im._w * s, (q[i + 1] - .5) * im._h * s]);
      const cx = P.reduce((t, p) => t + p[0], 0) / 4, cy = P.reduce((t, p) => t + p[1], 0) / 4, a = Math.atan2(P[1][1] - P[0][1] + P[2][1] - P[3][1], P[1][0] - P[0][0] + P[2][0] - P[3][0]);
      const large = (Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) + Math.hypot(P[2][0] - P[3][0], P[2][1] - P[3][1])) / 2, k = W / 1.12 / large, c = Math.cos(-a), n = Math.sin(-a);
      b.classList.add('av-pose'); setTimeout(() => b.classList.remove('av-pose'), 1500); // les traits se tracent une fois la photo droite
      im.animate([{ transform: 'none' }, { transform: `translate(${-k * (cx * c - cy * n)}px,${-k * (cx * n + cy * c)}px) rotate(${-a}rad) scale(${k})` }], { duration: 620, easing: 'cubic-bezier(.45,.05,.15,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => copie.remove());
      return;
    }
    place(); // une autre face, une autre photo : la carte se retourne
    copie.animate([{ transform: 'perspective(900px) rotateY(0)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => copie.remove());
    b.animate([{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0)' }], { duration: 260, delay: 190, easing: 'ease-out', fill: 'backwards' });
  }

  function poser(el, html, sec) { // sec : sans mouvement (la règle des prix mesurée, dans la foulée du premier dessin)
    const page = el.querySelector(PAGE);
    if (page && page._src != null && el._avHtml === html) return; // retour sur l'onglet, compte relu : rien n'a changé
    const t = document.createElement('template'); t.innerHTML = html; t.content.childNodes.forEach(marquer);
    if (!page || page._src == null) { el.replaceChildren(t.content); el._avHtml = html; return; }
    const doux = !sec && !calme(), avant = doux && mesures(el), b0 = doux && vue(el), v0 = b0 && b0.dataset.v, r0 = b0 && b0.getBoundingClientRect(), i0 = b0 && b0.querySelector('img');
    let copie = null; if (b0) { copie = b0.cloneNode(true); const im = copie.querySelector('img'); if (im && i0 && i0.naturalWidth) { im._w = i0.naturalWidth; im._h = i0.naturalHeight; } }
    const neufs = []; fusion(el, t.content, neufs); el._avHtml = html;
    if (doux) { bouger(el, avant, neufs); photo(el, v0, copie, r0); }
  }

  /* ---------- Régler au doigt, sur la page même ----------
     o.L : les 8 traits (en % de la photo) ou o.q : les 4 coins (en part de la photo) ; changés sur place.
     o.bouge() à chaque mouvement, o.fini() quand le doigt se lève. La loupe montre l'endroit exact, dans l'angle opposé. */
  let R = null, D = null;
  const LOUPE = 112, FOIS = 4;
  const zone = () => document.querySelector('.av-regle .av-ctr-img');
  // Changé à la main, hors de poser() : le prochain dessin doit le comparer, pas le croire identique
  const change = e => { if (e._at) e._at = Object.assign({}, e._at, { style: null, d: null, class: null }); for (let p = e; p; p = p.parentElement) { if (p._src != null) p._src = '~'; if (p._avHtml) p._avHtml = ''; } };
  function placer(z, i) {
    const e = z.querySelector(`[data-i="${i}"]`); if (!e) return; change(e);
    if (R.q) { e.style.left = R.q[i][0] * 100 + '%'; e.style.top = R.q[i][1] * 100 + '%'; const p = z.querySelector('.av-quad path'); if (p) change(p), p.setAttribute('d', CallItRedresse.traceCarte(R.q.map(([x, y]) => [x * 100, y * 100]))); }
    else e.style[i < 4 ? 'left' : 'top'] = R.L[i] + '%';
  }
  function loupe(z, i, px, py) {
    let l = z.querySelector('.av-loupe'); const im = z.querySelector('img'); if (!im) return;
    if (!l) { l = document.createElement('div'); l.className = 'av-loupe'; l.innerHTML = '<i></i><i></i>'; z.append(l); l.style.backgroundImage = `url("${im.currentSrc || im.src}")`; }
    const W = z.clientWidth, H = z.clientHeight, x = R.q ? R.q[i][0] : i < 4 ? R.L[i] / 100 : px, y = R.q ? R.q[i][1] : i < 4 ? py : R.L[i] / 100;
    l.className = 'av-loupe' + (R.q ? ' q' : i < 4 ? ' v' : ' h') + (px > .5 ? ' g' : ' d') + (py > .5 ? ' haut' : ' bas');
    l.style.backgroundSize = `${W * FOIS}px ${H * FOIS}px`; l.style.backgroundPosition = `${LOUPE / 2 - x * W * FOIS}px ${LOUPE / 2 - y * H * FOIS}px`;
  }
  document.addEventListener('pointerdown', e => {
    const z = R && e.target.closest && e.target.closest('.av-regle .av-ctr-img'); if (!z || D) return;
    e.preventDefault(); const r = z.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const l = R.q ? R.q.map(p => Math.hypot((p[0] - x) * r.width, (p[1] - y) * r.height)) : R.L.map((v, i) => i < 4 ? Math.abs(v / 100 - x) * r.width : Math.abs(v / 100 - y) * r.height), i = l.indexOf(Math.min(...l));
    D = { id: e.pointerId, i, x, y, v: R.q ? R.q[i].slice() : R.L[i] }; R.sel = i;
    z.querySelectorAll('[data-i]').forEach(n => { change(n); n.classList.toggle('sel', +n.dataset.i === i); }); loupe(z, i, x, y); R.bouge();
  });
  document.addEventListener('pointermove', e => {
    const z = D && D.id === e.pointerId && zone(); if (!z) return;
    const r = z.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, b = v => Math.max(0, Math.min(1, v));
    if (R.q) R.q[D.i] = [b(D.v[0] + x - D.x), b(D.v[1] + y - D.y)]; else R.L[D.i] = borne(D.i, D.v + (D.i < 4 ? x - D.x : y - D.y) * 100);
    placer(z, D.i); loupe(z, D.i, b(x), b(y)); R.bouge();
  });
  // Un trait ne passe jamais de l'autre côté de son voisin
  const borne = (i, v) => { const g = i < 4 ? 0 : 4; return Math.max(i > g ? R.L[i - 1] + .1 : 0, Math.min(i < g + 3 ? R.L[i + 1] - .1 : 100, v)); };
  const leve = e => { if (!D || D.id !== e.pointerId) return; D = null; document.querySelectorAll('.av-loupe').forEach(n => n.remove()); if (R) R.fini(); };
  document.addEventListener('pointerup', leve); document.addEventListener('pointercancel', leve);
  // Pas fin (flèches à l'écran ou au clavier) : un vingtième de pour cent de la photo
  function pas(sens) { const z = zone(); if (!R || !z || !R.L) return; R.L[R.sel] = borne(R.sel, R.L[R.sel] + sens * .1); placer(z, R.sel); R.bouge(); R.fini(); }
  document.addEventListener('keydown', e => {
    if (!R || !zone() || /INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName)) return;
    const s = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (s && R.L) { e.preventDefault(); pas(s); } else if (e.key === 'Escape') R.annule();
  });
  const reglage = o => { R = o; D = null; };

  window.CallItPage = { poser, reglage, pas, change };
})();
