/* CallIt! · Top 5 de la semaine sur l'accueil (30/11/2026, demande de Jérémie, maquette testée sur son téléphone) :
   les 5 plus fortes hausses sur 30 jours (Pokémon : cartes à 20 € et plus) en carrousel 3D sur la nébuleuse de l'Analyse,
   juste avant « Tout CallIt! ». Un seul mouvement continu : pos suit le doigt puis glisse vers la carte la plus proche ;
   cartes et couleurs de la nébuleuse (celles de la carte de devant, option A) sont tous
   calculés à partir de pos. Allégé pour le téléphone : un voile noir au lieu d'un filtre, ni reflet ni ombre au sol (retirés à la demande de Jérémie, 30/11).
   En bas, les grandes cartes s'inclinent sous le doigt (seulement pendant le toucher). Sans WebGL, le fond reste un dégradé. */
(() => {
  const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const mixH = (a, b, t) => { const d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; };
  const DEF = [265, 300, 230];
  // Teintes d'une carte : Pokémon, la zone de l'illustration ; autres jeux, le bandeau du nom (la couleur de la carte)
  const hueOf = src => hueDe(src).then(h => h || (/^https:/.test(src) && location.protocol === 'https:' ? hueDe('/api/image?u=' + encodeURIComponent(src)) : null)).then(h => h || DEF);
  const hueDe = src => new Promise(ok => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try {
      const cv = document.createElement('canvas'); cv.width = 24; cv.height = 34; const g = cv.getContext('2d');
      if (PKM) g.drawImage(im, im.width * .1, im.height * .08, im.width * .8, im.height * .84, 0, 0, 24, 34); // toute la carte sans la bordure (30/11/2026 : le violet du fond d'un Roigada, hors du dessin, était ignoré) else g.drawImage(im, 0, im.height * .86, im.width, im.height * .1, 0, 0, 24, 34);
      const px = g.getImageData(0, 0, 24, 34).data, bins = new Array(12).fill(0);
      for (let i = 0; i < px.length; i += 4) { const r = px[i], gg = px[i + 1], b = px[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn; if (mx < 35 || d / mx < .3) continue; // couleurs sombres comptées aussi (violet foncé)
        const h = (mx === r ? (gg - b) / d : mx === gg ? 2 + (b - r) / d : 4 + (r - gg) / d) * 60; bins[Math.floor(((h + 360) % 360) / 30)] += Math.pow(d / mx, 3); }
      const out = []; for (const [, i] of bins.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0])) { const h = i * 30 + 15; if (out.every(o => dist(o, h) > 50)) out.push(h); if (out.length === 3) break; }
      // jaunes et verts (40 à 110°) : sur le fond sombre ils donnent un nuage olive terne qu'on ne voit presque pas (5e carte du Top 5,
      // Jérémie, 30/11/2026) ; on en garde un seul, en petites nappes (3e place), et on complète avec les violets et bleus de l'accueil
      const terne = h => h >= 40 && h <= 110, vifs = out.filter(h => !terne(h)), ternes = out.filter(terne);
      for (const h of DEF.concat([330, 190])) if (vifs.length < 2 && [...vifs, ...ternes.slice(0, 1)].every(o => dist(o, h) > 50)) vifs.push(h);
      const res = vifs.slice(0, 2).concat(ternes.slice(0, 1), vifs.slice(2)).slice(0, 3);
      while (res.length < 3) res.push(((res[0] || DEF[0]) + 40 * res.length) % 360); ok(res);
    } catch (e) { ok(null); } };
    im.onerror = () => ok(null);
    // adresse marquée (?cors=1) : sur téléphone, l'image déjà affichée sans « crossOrigin » était resservie depuis le cache
    // et refusée ; toutes les cartes prenaient alors les mêmes teintes et la nébuleuse ne changeait plus (Jérémie, 30/11/2026)
    im.src = /^https?:/.test(src) ? src + (src.includes('?') ? '&' : '?') + 'cors=1' : src;
  });
  // carte dont on n'a pas pu lire les couleurs : des teintes de l'accueil décalées selon sa place, pour que la nébuleuse change quand même
  const repli = i => DEF.map(h => (h + 55 * i) % 360);

  let S = null; // le carrousel en cours, gardé tant que l'accueil reste affiché avec les mêmes cartes

  // Les 5 plus fortes hausses qui ont vraiment une image : chaque langue de la carte est essayée dans l'ordre de l'appli,
  // une carte sans aucune image est sautée (Latias Promo Nintendo et Mimiqui Promo SM s'affichaient vides, 30/11/2026)
  const charge = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.naturalWidth > 40); im.onerror = () => ok(false); im.src = src; });
  async function imageDe(c) {
    const t = document.createElement('div'); t.innerHTML = cimg(c, { big: true }); const im = t.querySelector('img'); if (!im) return null;
    const order = (im.dataset.order || '').split(',').filter(Boolean), essais = [im.getAttribute('src')]; try { essais.push(imgUrl(c, im.dataset.lang, 'high')); } catch (e) {}
    for (const l of order.slice(order.indexOf(im.dataset.lang) + 1)) { try { essais.push(imgUrl(c, l, 'high')); } catch (e) {} }
    for (const u of essais) if (u && await charge(u)) return u;
    return null;
  }
  let enCours = null;
  function choisir() {
    if (enCours) return enCours;
    const cands = movers().up.filter(([c]) => (!PKM || c.dex) && price(c) >= 20).slice(0, 12);
    enCours = Promise.all(cands.map(([c]) => imageDe(c))).then(srcs => cands.map(([c, d], i) => ({ c, d, src: srcs[i] })).filter(x => x.src).slice(0, 5));
    enCours.then(() => setTimeout(() => { enCours = null; }, 60000));
    return enCours;
  }

  function construire(top) {
    const n = top.length, sec = document.createElement('section'); sec.className = 't5'; sec.setAttribute('aria-label', tr('Top 5 de la semaine'));
    sec.innerHTML = `<h2 class="h2">${esc(tr('Top 5 de la semaine'))}</h2><div class="t5-st"><div class="aa-bg" aria-hidden="true"></div><div class="t5-sol"></div><div class="t5-cw">${top.map((x, i) => `<a class="t5-c" href="#/carte/${encodeURIComponent(x.c.key)}" draggable="false" aria-label="${esc(cardName(x.c))}"><div class="t5-f"><img src="${esc(x.src)}" alt="" draggable="false"><div class="t5-sp"></div><div class="t5-dk"></div><span class="t5-rk">${i + 1}</span></div></a>`).join('')}</div>
      <div class="t5-inf"></div><div class="t5-dots">${top.map(() => '<i></i>').join('')}</div></div>`;
    const st = sec.querySelector('.t5-st'), inf = sec.querySelector('.t5-inf');
    const cards = [...st.querySelectorAll('.t5-c')].map(el => ({ el, sp: el.querySelector('.t5-sp'), dk: el.querySelector('.t5-dk') })), dots = [...st.querySelectorAll('.t5-dots i')];
    const me = { sec, key: top.map(x => x.c.key).join('|'), dort: true };
    const vivant = () => S === me && sec.isConnected;
    let pos = 0, k = 0, drag = null, vel = 0, shown = -1, last = 0, hues = null, vis = true, tire = 0;
    const t0 = performance.now(), sm = t => t * t * (3 - 2 * t), calme = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(st);
    // Sur un écran large (ordinateur), cartes plus grandes et plus écartées
    let L = 1; new ResizeObserver(() => { L = Math.max(1, Math.min(1.9, st.clientWidth / 420)); }).observe(st);
    Promise.all(top.map(x => hueOf(x.src))).then(hs => { hues = hs.map((h, i) => h || repli(i)); });
    st._aaW = [.7, .5]; st._aaH = DEF.slice();
    const info = i => { const x = top[i]; inf.classList.add('out'); setTimeout(() => { if (shown !== i) return;
      inf.innerHTML = `<div><b>${esc(cardName(x.c))}</b><span class="s">${esc(setName(x.c.set))}</span></div><div class="px"><b>${eurC(price(x.c))}</b><span class="g">+${Math.round(x.d * 100)} % ${esc(tr('en 30 jours'))}</span></div>`; inf.classList.remove('out'); }, shown < 0 ? 0 : 140); shown = i; };
    const frame = now => {
      if (!vivant()) { me.dort = true; me.neb = false; return; } // la nébuleuse rend son dessin quand l'accueil n'est plus affiché : refaite au retour
      const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      if (!drag) { pos += (k - pos) * (calme() ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(k - pos) < .0005) pos = k; }
      const bouge = vis && !calme(), sw = bouge ? Math.sin((now - t0) / 1500) : 0, sx = bouge ? Math.cos((now - t0) / 1900) : 0;
      for (let i = 0; i < n; i++) {
        const C = cards[i], o = i - pos, a = Math.abs(o), near = Math.max(0, 1 - a * 1.5), th = Math.tanh(o * 2.2);
        const x = (o * 78 + 40 * th) * L, z = 20 - 140 * a - 50 * Math.min(1, a), ry = -th * (42 + 6 * Math.min(2, a)) + sw * 13 * near, rx = (4 + sx * 4) * near, op = Math.max(0, Math.min(1, 2.6 - a));
        C.el.style.transform = `translateX(${x.toFixed(1)}px) translateZ(${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
        C.el.style.zIndex = Math.round(100 - a * 10); C.el.style.opacity = op.toFixed(3);
        C.dk.style.opacity = (.28 * Math.min(1, a) + .14 * Math.max(0, a - 1)).toFixed(3);
        C.sp.style.opacity = near.toFixed(3); C.sp.style.transform = `translateX(${(-ry * 1.2).toFixed(1)}%)`;
      }
      for (let i = 0; i < n; i++) { const on = Math.max(0, 1 - Math.abs(i - pos)); dots[i].style.transform = `scaleX(${(1 + 1.7 * on).toFixed(3)})`; dots[i].style.opacity = (.35 + .65 * on).toFixed(3); }
      const r = Math.max(0, Math.min(n - 1, Math.round(pos))); if (r !== shown) info(r);
      if (hues) { const i0 = Math.max(0, Math.min(n - 1, Math.floor(pos))), i1 = Math.min(n - 1, i0 + 1), t = sm(Math.max(0, Math.min(1, pos - i0)));
        for (let j = 0; j < 3; j++) st._aaH[j] = mixH(hues[i0][j], hues[i1][j], t); }
      requestAnimationFrame(frame);
    };
    st.addEventListener('pointerdown', e => { drag = { x: e.clientX, p: pos, m: 0, lx: e.clientX, lt: performance.now() }; vel = 0; });
    st.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; drag.m = Math.max(drag.m, Math.abs(dx));
      let p = drag.p - dx / 120; if (p < 0) p *= .35; if (p > n - 1) p = n - 1 + (p - n + 1) * .35; pos = p;
      const now = performance.now(); vel = -(e.clientX - drag.lx) / 120 / Math.max(.008, (now - drag.lt) / 1000); drag.lx = e.clientX; drag.lt = now; });
    const fin = () => { if (!drag) return; const moved = drag.m > 8; drag = null; if (moved) { tire = performance.now(); k = Math.max(0, Math.min(n - 1, Math.round(pos + vel * .12))); } else k = Math.round(pos); };
    st.addEventListener('pointerup', fin); st.addEventListener('pointercancel', fin);
    // Toucher une carte de côté la fait venir devant ; toucher celle de devant ouvre sa fiche ; pas de fiche après un glissé
    st.addEventListener('click', e => { if (performance.now() - tire < 400) { e.preventDefault(); return; } const a = e.target.closest('.t5-c'); if (!a) return;
      const i = cards.findIndex(C => C.el === a); if (i !== Math.round(pos)) { e.preventDefault(); k = i; } });
    me.boucle = () => { last = 0; requestAnimationFrame(frame); if (!me.neb) { me.neb = true; window.CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), null, vivant, true); } };
    return me;
  }

  // Grandes cartes du bas : inclinaison sous le doigt seulement
  function inclinaisons() {
    document.querySelectorAll('.hrow.hero .tile:not([data-tl])').forEach(t => {
      t.dataset.tl = 1; const c = t.querySelector('.cimg'); if (!c) return;
      const mv = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.style.transform = `perspective(700px) rotateY(${((x - .5) * 16).toFixed(1)}deg) rotateX(${((.5 - y) * 16).toFixed(1)}deg)`; c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%'); };
      t.addEventListener('pointerdown', e => { t.classList.add('tilt'); mv(e); });
      t.addEventListener('pointermove', e => { if (t.classList.contains('tilt')) mv(e); });
      const end = () => { t.classList.remove('tilt'); c.style.transform = ''; };
      t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end); t.addEventListener('pointerleave', end);
    });
  }

  // Au chargement, l'accueil peut déjà être dessiné avant ce fichier : on regarde tout de suite, puis à chaque changement
  function verifier() {
    inclinaisons();
    const tc = document.querySelector('.home-head .tc'); if (!tc || !window.CallItAttente || !CallItAttente.nebuleuse) return;
    if (tc.previousElementSibling && tc.previousElementSibling.classList.contains('t5')) return;
    let p; try { p = choisir(); } catch (e) { return; }
    p.then(top => {
      if (top.length < 3 || !tc.isConnected) return;
      if (tc.previousElementSibling && tc.previousElementSibling.classList.contains('t5')) return;
      const key = top.map(x => x.c.key).join('|');
      if (!S || S.key !== key) S = construire(top);
      tc.parentNode.insertBefore(S.sec, tc);
      if (S.dort) { S.dort = false; S.boucle(); }
    });
  }
  new MutationObserver(verifier).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  verifier();
})();
