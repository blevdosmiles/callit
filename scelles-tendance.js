'use strict';
/* « Ça bouge en ce moment » dans la recherche de scellés (26/12/2026, idée de Jérémie : un produit plus gros que les autres, et la courbe
   de son prix selon la période ; elle suit le type et la langue choisis). Même bloc et même hauteur que celui des cartes (tendances.js) : passer de Cartes à Scellés ne fait rien
   descendre. Toucher un petit produit : il grandit à la place du grand, qui prend la sienne. Toucher le grand : sa fiche.
   La place du bloc est gardée pendant qu'il charge. Données : data/courbes/scelles_haut.json (outils/courbes_sets.py). */
(() => {
  const N = 5, PTS = 40, PERIODES = [[7, '7 j'], [30, '1 mois'], [91, '3 mois'], [182, '6 mois'], [365, '1 an']];
  let D = null, route = null, jours = 30, ordre = [], cle = '';
  const charge = () => route || (route = fetch('data/courbes/scelles_haut.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => { D = d || { l: [] }; if (document.querySelector('.srch-ligne') && /t=scelles/.test(location.hash)) render(true); }));
  // Un seul produit par collection, à 100 € et plus d'abord, puis 50 €, puis tous. Hausses et baisses en alternance (Jérémie, 26/12/2026),
  // une hausse en grand. Le bloc suit le type et la langue choisis ; sans aucune hausse (displays chinois en décembre 2026), les prix comme ils sont.
  const GROS = ['Displays', 'ETB', 'Coffrets'];
  function choisis(garde, type) {
    const tout = D.l.map(([id, p, m]) => ({ x: SEALED.byId.get(+id), p, m })).filter(o => o.x && garde(o.x) && (type || GROS.includes(o.x.catFr)) && sealPhoto(o.x));
    const un = (l, n, vus = new Set()) => { const k = o => { const s = sealSet(o.x); return s ? s.id : o.x.id; }, r = []; for (const min of [100, 50, 0]) for (const o of l) if (r.length < n && !r.includes(o) && sPrice(o.x) >= min && !vus.has(k(o))) { vus.add(k(o)); r.push(o); } return r; };
    const sur = (s, l) => [...l.filter(o => o.m === s), ...l.filter(o => o.m !== s)], vus = new Set(); // les mouvements sûrs d'abord
    const H = un(sur(1, tout.filter(o => evol(o.p, 30) > 0)), N, vus); if (!H.length) return { l: un(tout, N), titre: 'Les prix en ce moment' };
    const B = un(sur(-1, tout.filter(o => evol(o.p, 30) < 0).reverse()), N >> 1, new Set(H.slice(0, N - (N >> 1)).map(o => (sealSet(o.x) || o.x).id)));
    if (!B.length) return { l: H, titre: 'Ça monte en ce moment' };
    const l = [], h = H.slice(0, N - B.length), b = [...B]; while (h.length || b.length) { if (h.length) l.push(h.shift()); if (b.length) l.push(b.shift()); }
    return { l, titre: 'Ça bouge en ce moment' };
  }
  const depuis = (p, n) => { const fin = p[p.length - 1][0], q = p.filter(a => a[0] >= fin - n); return q.length > 1 ? q : p; };
  const evol = (p, n) => { const q = depuis(p, n); return Math.round((q[q.length - 1][1] / q[0][1] - 1) * 100); };
  const pc = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' %';
  // La courbe en 40 points, toujours : d'une période ou d'un produit à l'autre, chaque point glisse à sa nouvelle place
  function trace(p, n) {
    const q = depuis(p, n), a = q[0][0], z = q[q.length - 1][0] - a || 1, v = q.map(o => o[1]), lo = Math.min(...v), hi = Math.max(...v), mid = (lo + hi) / 2, h = Math.max(hi - lo, mid * .06) || 1;
    let i = 0; const Y = Array.from({ length: PTS }, (_, k) => { const t = a + z * k / (PTS - 1); while (i < q.length - 2 && q[i + 1][0] < t) i++; const [t0, v0] = q[i], [t1, v1] = q[Math.min(i + 1, q.length - 1)]; return 24 - ((t1 > t0 ? v0 + (v1 - v0) * Math.min(1, (t - t0) / (t1 - t0)) : v0) - mid) / h * 34; });
    return { Y, b: 24 - (q[0][1] - mid) / h * 34, r: +(q[q.length - 1][1] < q[0][1]) }; // r : 1 en baisse (rouge), 0 en hausse (vert)
  }
  const pts = Y => Y.map((y, k) => (k / (PTS - 1) * 200).toFixed(1) + ',' + y.toFixed(1)).join(' ');
  const teint = r => `rgb(${[[125, 255], [240, 150], [178, 132]].map(([v, w]) => Math.round(v + (w - v) * r)).join(',')})`;
  const courbe = ({ Y, b, r }) => `<span class="sct-c" style="color:${teint(r)}"><svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="200" y1="${b}" y2="${b}"/><polygon points="0,48 ${pts(Y)} 200,48"/><polyline points="${pts(Y)}"/></svg><i style="left:100%;top:${Y[PTS - 1] / 48 * 100}%"></i></span>`;
  // La collection d'abord, puis le type : « Flammes Obsidiennes, ETB » se lit entier là où le nom complet était coupé
  const nom = x => { const st = !x.asia && sealSet(x), n = st && setName(st); return n ? [n, /bundle/i.test(x.name) ? 'Bundle' : ({ Displays: tr('Display'), ETB: 'ETB', Coffrets: tr('Coffret') })[x.catFr] || ''] : [sealNom(x).split(':')[0].replace(/Vol\.(?=\d)/, 'Vol. ').replace(/ (?:Booster Box|Display|League Battle Deck)$/, ''), ({ Displays: tr('Display'), ETB: 'ETB', Coffrets: tr('Coffret') })[x.catFr] || '']; };
  const image = x => `<span class="sct-im">${sealPhoto(x)}</span>`;
  const grand = o => `<a class="tdc-un sct-un" href="#/scelle/${o.x.id}">${image(o.x)}<span class="tdc-tx"><span class="sct-tt"><b class="tdc-n">${esc(nom(o.x)[0])}</b><span class="sct-ty">${esc(nom(o.x)[1])}</span><span class="sct-px"><b class="num">${eur(sPrice(o.x))}</b> <span class="tdc-pc num${evol(o.p, jours) < 0 ? ' baisse' : ''}">${pc(evol(o.p, jours))}</span></span></span>${courbe(trace(o.p, jours))}</span></a>`;
  const petit = (o, i) => `<button type="button" data-sct="${i}" aria-label="${esc(sealNom(o.x))}">${image(o.x)}<span class="tdc-b"><b class="tdc-n">${esc(nom(o.x)[0])}</b><span class="sct-ty">${esc(nom(o.x)[1])}</span><span class="tdc-pc num${evol(o.p, jours) < 0 ? ' baisse' : ''}">${pc(evol(o.p, jours))}</span></span></button>`;
  // Les photos du bloc passent avant celles de la mosaïque, et sont prêtes avant qu'on touche « Scellés » (avance, appelé par l'onglet Cartes)
  const demandees = new Set();
  function photos(l) { for (const o of l) { const src = (/url\('([^']+)|src="([^"]+)/.exec(sealPhoto(o.x)) || []).slice(1).find(Boolean); if (!src || demandees.has(src)) continue; demandees.add(src); const i = new Image(); i.fetchPriority = 'high'; i.src = src; } }
  const avance = () => charge().then(() => { if (SEALED && BOITES) photos(choisis(() => true, '').l); reperer(); });
  // L'extension de chaque produit se cherche une fois, par petits morceaux et d'avance : sinon tout d'un coup au premier « Scellés »
  let repere = false;
  function reperer(i = 0) { if (!i && repere || !SEALED || !window.CallItSet) return; repere = true; const l = SEALED.items.slice(i, i + 120); l.forEach(sealSet); if (l.length) setTimeout(reperer, 16, i + 120); }
  function html(garde, k, type) {
    if (!D) { charge(); return '<section class="tdc sct" data-attend></section>'; }
    const { l, titre } = choisis(garde, type); if (l.length < 3) return ''; photos(l); queueMicrotask(apres); /* la page est posée, rien n’est encore dessiné : pas d’image vide */
    if (k !== cle) { cle = k; ordre = l; avantTx = document.querySelector('.sct-vieux') ? [] : textes(); }
    const max = Math.max(...ordre.map(o => o.p[o.p.length - 1][0] - o.p[0][0])), per = PERIODES.filter(([n], i) => i < 2 || max >= n * .95);
    return `<section class="tdc sct"><div class="tdc-h"><h2>${F(titre)}</h2><span class="sct-per" role="group" aria-label="${esc(tr('Période'))}">${per.map(([n, t]) => `<button type="button" data-sctj="${n}" aria-pressed="${n === jours}">${tr(t)}</button>`).join('')}</span></div>${grand(ordre[0])}<div class="tdc-l">${ordre.slice(1).map((o, i) => petit(o, i + 1)).join('')}</div></section>`;
  }
  /* La nébuleuse prend les couleurs du produit en grand (Jérémie, 26/12/2026) : un seul dessin, gardé d'un affichage à l'autre ; quand le
     produit change, ses teintes glissent vers celles du nouveau. Couleur choisie à la main dans l'Analyse : elle reste. */
  let ciel = null, teinte = 0; const PAL = new Map();
  function fond() {
    const S = document.querySelector('.sct'); if (!S || !window.CallItAttente || !window.CallItCouleursImage) return;
    if (ciel && !ciel.dort) { if (ciel.el.parentNode !== S) S.prepend(ciel.el); }
    else { const el = document.createElement('div'), bg = document.createElement('div'); el.className = 'sct-neb'; bg.className = 'aa-bg'; el.append(bg); S.prepend(el); ciel = { el, bg, dort: false, lance: false }; }
    const me = ciel, x = ordre[0].x, ph = S.querySelector('.sct-un .seal-photo'), src = ph && (ph.getAttribute('src') || (/url\(["']?([^"')]+)/.exec(ph.style.backgroundImage) || [])[1]); if (!src) return;
    if (!PAL.has(src)) PAL.set(src, CallItCouleursImage(src).then(u => u ? CallItAttente.palette(u) : []).catch(() => []));
    PAL.get(src).then(c => {
      if (ciel !== me || ordre[0].x !== x || !c.length) return;
      const hs = [0, 1, 2].map(i => c[i] ? c[i].h : (c[0].h + 120 * i) % 360), vers = [hs[1], hs[0], hs[2]];
      if (!me.lance) { me.lance = true; CallItAttente.nebuleuse(me.el, me.bg, null, () => { me.loin = me.el.isConnected ? 0 : (me.loin || 0) + 1; if (me.loin > 3) me.dort = true; return !me.dort; } /* la page réaffichée le repose à l'image suivante */, true); me.main = !!me.el._glH; if (!me.main) me.el._glH = vers; me.el.classList.add('la'); return; }
      if (me.main) return;
      const de = me.el._glH, t0 = performance.now(), n = ++teinte;
      const pas = t => { if (n !== teinte) return; const k = calme() ? 1 : Math.min(1, (t - t0) / 700), e = k * k * (3 - 2 * k); me.el._glH = de.map((h, i) => (h + (((vers[i] - h) % 360 + 540) % 360 - 180) * e + 360) % 360); if (k < 1) requestAnimationFrame(pas); }; pas(t0);
    });
  }
  const doux = 'cubic-bezier(.4,0,.5,1)', MS = 480, calme = () => calmMotion();
  /* La courbe : à l'arrivée elle se trace de gauche à droite, le point au bout de la ligne ; ensuite elle se transforme toujours, de l'ancien
     produit ou de l'ancienne période vers le nouveau. Le dessin suit la page si elle se réaffiche en cours de route. */
  let etat = null, boucle = 0, vu = '', avant = null;
  function dessine() {
    const box = document.querySelector('.sct .sct-c'); if (!box || !etat) return false;
    const k = calme() ? 1 : Math.min(1, (performance.now() - etat.t0) / etat.ms), { de, vers } = etat, e = de ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 2, [li, po, pl] = box.querySelector('svg').children, bout = box.querySelector('i');
    const Y = de ? de.Y.map((y, i) => y + (vers.Y[i] - y) * e) : vers.Y, b = de ? de.b + (vers.b - de.b) * e : vers.b, r = de ? de.r + (vers.r - de.r) * e : vers.r;
    const f = de ? PTS - 1 : e * (PTS - 1), n = Math.floor(f), yf = n >= PTS - 1 ? Y[PTS - 1] : Y[n] + (Y[n + 1] - Y[n]) * (f - n), x = (f / (PTS - 1) * 200).toFixed(1), l = pts(Y.slice(0, n + 1)) + (f > n ? ` ${x},${yf.toFixed(1)}` : '');
    li.setAttribute('y1', b); li.setAttribute('y2', b); pl.setAttribute('points', l); po.setAttribute('points', `0,48 ${l} ${x},48`); bout.style.top = yf / 48 * 100 + '%'; bout.style.left = x / 2 + '%';
    box.style.color = teint(r); etat.la = { Y, b, r };
    if (etat.pcs) document.querySelectorAll('.sct .tdc-pc:not(.sct-vieux *)').forEach((el, i) => { const [p, q] = etat.pcs[i] || []; if (q == null) return; const v = Math.round(p + (q - p) * e); el.textContent = pc(v); el.classList.toggle('baisse', v < 0); });
    if (k === 1) { etat = null; return false; } return true;
  }
  function anime(o) { const de = etat && etat.la && o.de ? etat.la : o.de; avant = o.vers; etat = { ms: MS, ...o, de, t0: performance.now() }; cancelAnimationFrame(boucle); const pas = () => { if (dessine()) boucle = requestAnimationFrame(pas); }; pas(); }
  // Un texte qui change : le « rideau » d'onglets.js, le même bord de gauche à droite, le nouveau derrière lui et l'ancien devant
  const TEXTES = '.sct .sct-tt, .sct .tdc-l .tdc-b', textes = () => [...document.querySelectorAll(TEXTES)].map(el => el.innerHTML);
  function rideau(el, html) {
    if (calme() || !el || !html || el.innerHTML === html) return;
    const g = document.createElement('span'); g.className = el.className + ' sct-vieux'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = html;
    const n = document.createElement('span'); n.className = 'sct-neuf'; n.append(...el.childNodes); el.append(n, g);
    const o = { duration: MS, easing: doux, fill: 'both' };
    n.animate([{ clipPath: 'inset(-4px 100% -60px -4px)' }, { clipPath: 'inset(-4px -4px -60px -4px)' }], o);
    g.animate([{ clipPath: 'inset(-4px -4px -60px 0)' }, { clipPath: 'inset(-4px -4px -60px 100%)' }], o).finished.catch(() => {}).then(() => { g.remove(); if (n.parentNode) n.replaceWith(...n.childNodes); });
  }
  let avantTx = [];
  // Après chaque affichage : nouveau choix (langue, type) = la courbe se transforme et les produits se posent l'un après l'autre
  function apres() {
    const S = document.querySelector('.sct'); if (!S || S.hasAttribute('data-attend') || !ordre.length) return;
    fond(); if (etat) dessine(); if (vu === cle) return;
    const vers = trace(ordre[0].p, jours); vu = cle; anime(avant ? { de: avant, vers } : { vers, ms: 900 });
    if (avantTx.length) document.querySelectorAll(TEXTES).forEach((el, i) => rideau(el, avantTx[i]));
    if (!calme()) S.querySelectorAll('.sct-im > *').forEach((el, i) => el.animate([{ transform: 'translateY(14px) scale(.82)' }, { transform: 'none' }], { duration: MS, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
  }
  document.addEventListener('click', e => {
    const per = e.target.closest('[data-sctj]'), p = e.target.closest('[data-sct]'), S = e.target.closest('.sct'); if (!S || !per && !p) return;
    if (per) {
      const n = +per.dataset.sctj; if (n === jours) return; const av = jours; jours = n;
      S.querySelectorAll('[data-sctj]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sctj === n));
      anime({ de: trace(ordre[0].p, av), vers: trace(ordre[0].p, n), pcs: ordre.map(o => [evol(o.p, av), evol(o.p, n)]) }); return;
    }
    // Les deux images échangent leur place : ce sont les mêmes, déplacées, jamais rechargées
    const i = +p.dataset.sct, ancien = trace(ordre[0].p, jours), G = () => S.querySelector('.sct-un'), P = () => S.querySelector(`[data-sct="${i}"]`), img = el => el.querySelector('.sct-im > *'), tx = [G().querySelector('.sct-tt').innerHTML, P().querySelector('.tdc-b').innerHTML];
    if (S.querySelector('.sct-vieux')) tx[0] = tx[1] = '';
    const g = img(G()), q = img(P()), rg = g.getBoundingClientRect(), rq = q.getBoundingClientRect(); [ordre[0], ordre[i]] = [ordre[i], ordre[0]]; ordre = [...ordre];
    G().outerHTML = grand(ordre[0]); P().outerHTML = petit(ordre[i], i); img(G()).replaceWith(q); img(P()).replaceWith(g); P().focus({ preventScroll: true });
    rideau(G().querySelector('.sct-tt'), tx[0]); rideau(P().querySelector('.tdc-b'), tx[1]);
    anime({ de: ancien, vers: trace(ordre[0].p, jours) }); fond();
    if (calme()) return;
    const pose = (el, de) => { el.getAnimations().forEach(a => a.cancel()); const v = el.getBoundingClientRect(); if (!v.height) return; el.animate([{ transform: `translate(${de.left + de.width / 2 - v.left - v.width / 2}px,${de.top + de.height / 2 - v.top - v.height / 2}px) scale(${de.height / v.height})` }, { transform: 'none' }], { duration: MS, easing: doux }); };
    pose(q, rq); pose(g, rg);
  });
  window.CallItScellesHaut = { html, charge, avance, ids: () => ordre.map(o => o.x.id) };
})();
