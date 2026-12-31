/* CallIt! · Top 5 de la semaine sur l'accueil (30/11/2026, demande de Jérémie, maquette testée sur son téléphone) :
   les 5 plus fortes hausses sur 30 jours (Pokémon : cartes à 20 € et plus) en carrousel 3D sur la nébuleuse de l'Analyse,
   à la place gardée par top5Place() (app/accueil.js), dans le haut de l'accueil (accueil-portes.js). Un seul mouvement continu : pos suit le doigt
   puis glisse vers la carte voulue. Depuis le 26/12/2026 les cartes tournent en boucle, toutes seules et en douceur (0,9 s par carte) ;
   cartes et couleurs de la nébuleuse (celles de la carte de devant, option A) sont tous
   calculés à partir de pos. Allégé pour le téléphone : un voile noir au lieu d'un filtre, ni reflet ni ombre au sol (retirés à la demande de Jérémie, 30/11).
   En bas, les grandes cartes s'inclinent sous le doigt (seulement pendant le toucher). Sans WebGL, le fond reste un dégradé. */
(() => {
  const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const mixH = (a, b, t) => { const d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; };
  const DEF = [265, 300, 230];
  // Teintes de la nébuleuse à partir des pixels d'une carte (05/12/2026, « la nébuleuse n'est pas bien calculée », Riolu orange sur fond violet) :
  // avant, les jaunes-orangés (40 à 110°) passaient en 3e place en petites nappes, et une couleur absente de la carte pouvait être prise
  // (Riolu : bleu presque absent + rose inexistant). Maintenant : la couleur la plus présente fait le grand nuage, les suivantes ne sont
  // gardées que si elles couvrent assez de la carte (8 %), leur teinte est la moyenne des vrais pixels, et les tons pastel comptent aussi.
  // Les jaunes sont rendus en or et les verts-jaunes en vert franc : sur le fond sombre, le jaune pur donnait un nuage olive terne.
  function teintesDe(px, ill) {
    const bins = new Array(36).fill(0), cx = new Array(36).fill(0), cy = new Array(36).fill(0); let tot = 0;
    for (let i = 0; i < px.length; i += 4) { const r = px[i], gg = px[i + 1], b = px[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
      if (mx < 40 || d / mx < .12) continue;
      const h = ((mx === r ? (gg - b) / d : mx === gg ? 2 + (b - r) / d : 4 + (r - gg) / d) * 60 + 360) % 360, w = d / mx * (i < ill * 4 ? 2 : 1), k = Math.floor(h / 10) % 36;
      bins[k] += w; cx[k] += w * Math.cos(h * Math.PI / 180); cy[k] += w * Math.sin(h * Math.PI / 180); tot += w; }
    const out = [];
    if (tot > 0) for (let n = 0; n < 3; n++) {
      // pic suivant : la plus forte fenêtre de 30° encore libre (à plus de 40° des couleurs déjà prises)
      let best = -1, bw = 0;
      for (let k = 0; k < 36; k++) { const hk = k * 10 + 5; if (out.some(o => dist(o.h, hk) < 40)) continue; let s = 0; for (let j = -1; j <= 1; j++) s += bins[(k + j + 36) % 36]; if (s > bw) { bw = s; best = k; } }
      if (best < 0 || (out.length && bw / tot < .08)) break;
      let x = 0, y = 0; for (let j = -1; j <= 1; j++) { const q = (best + j + 36) % 36; x += cx[q]; y += cy[q]; }
      const h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; out.push({ h });
    }
    const vue = h => h >= 38 && h < 72 ? 38 : h >= 72 && h < 115 ? 125 : h; // or et vert franc au lieu du jaune et de l'olive
    const res = []; for (const o of out) { const h = Math.round(vue(o.h)); if (res.every(v => dist(v, h) > 35)) res.push(h); }
    for (const h of DEF.concat([330, 190])) if (res.length < 3 && res.every(v => dist(v, h) > 50)) res.push(h);
    while (res.length && res.length < 3) res.push((res[0] + 40 * res.length) % 360);
    return res.length ? res : null;
  }
  // Teintes d'une carte : Pokémon, la zone de l'illustration ; autres jeux, le bandeau du nom (la couleur de la carte)
  const hueOf = src => hueDe(src).then(h => h || (/^https:/.test(src) && (SHARE_API || location.protocol === 'https:') ? hueDe(SHARE_API + '/api/image?u=' + encodeURIComponent(src)) : null)); // illisible : null, la carte prend alors repli(i)
  // les couleurs sont lues sur 48 × 68 points : la petite image suffit (15 Ko au lieu de 90, une demande à part à cause de ?cors=1)
  const petite = src => src.replace(/^(https:\/\/assets\.tcgdex\.net\/.+)\/high\.webp$/, '$1/low.webp');
  // Teintes déjà lues, gardées sur l'appareil (les 40 dernières cartes) : la nébuleuse a tout de suite ses couleurs au retour (30/12/2026)
  const teintes = load('t5teintes', {});
  const hueDe = src => teintes[src] ? Promise.resolve(teintes[src]) : lireTeintes(src).then(h => {
    if (h) { teintes[src] = h; const l = Object.keys(teintes); l.slice(0, Math.max(0, l.length - 40)).forEach(k => delete teintes[k]); try { localStorage.setItem(STORE + 't5teintes', JSON.stringify(teintes)); } catch (e) { /* appareil plein */ } }
    return h; });
  const lireTeintes = src => new Promise(ok => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try {
      const cv = document.createElement('canvas'); cv.width = 48; cv.height = 68; const g = cv.getContext('2d'); // 48 × 68 : lecture plus stable qu'en 24 × 34 (05/12/2026)
      // toute la carte sans la bordure (30/11/2026 : le violet du fond d'un Roigada, hors du dessin, était ignoré) ; autres jeux, le bandeau du nom
      // (05/12/2026 : ce « else » était resté dans le commentaire, rien n'était dessiné pour les autres jeux et leurs teintes sortaient au hasard)
      if (PKM) g.drawImage(im, im.width * .1, im.height * .08, im.width * .8, im.height * .84, 0, 0, 48, 68);
      else g.drawImage(im, 0, im.height * .86, im.width, im.height * .1, 0, 0, 48, 68);
      ok(teintesDe(g.getImageData(0, 0, 48, 68).data, PKM ? 34 * 48 : 0)); // Pokémon : l'illustration (34 premières rangées) compte double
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
    // Première visite : la petite image (15 Ko au lieu de 90) si elle arrive avant la grande, qui la remplace dès qu'elle est là (construire)
    const u0 = essais[0], p0 = u0 && !garde ? petite(u0) : u0;
    if (p0 !== u0) { const g = charge(u0), v = await Promise.any([g, charge(p0)].map((p, i) => p.then(ok => ok ? [u0, p0][i] : Promise.reject()))).catch(() => null); if (v) return { src: v, grande: v === u0 ? null : g.then(ok => ok ? u0 : null) }; }
    // Les autres langues, par trois : une carte sans image française faisait attendre tout le bloc, un essai après l'autre
    const reste = [...new Set(essais)].filter(u => u && (p0 === u0 || u !== u0));
    for (let par = p0 === u0 ? 1 : 3; reste.length; par = 3) { const lot = reste.splice(0, par), k = (await Promise.all(lot.map(charge))).indexOf(true); if (k >= 0) return { src: lot[k] }; }
    return null;
  }
  // Magic : les adresses des images arrivent après les cartes (app/base.js, chargerImages). Essayées trop tôt, aucune n'avait d'image et tout le
  // bloc était retiré : l'accueil remontait de 444 px (25/12/2026)
  const adresses = cs => new Promise(ok => { let fini = false; imagesPretes().then(() => { fini = true; }); const t = () => (fini || !cs.some(imAttente) ? ok() : setTimeout(t, 60)); t(); });
  let enCours = null, enJeu = null; // gardé une minute, pour le jeu en cours seulement (sinon le Top 5 Pokémon restait sur l'accueil d'un autre jeu)
  function choisir() {
    const jeu = typeof GAME === 'string' ? GAME : '';
    if (enCours && enJeu === jeu) return enCours;
    enJeu = jeu;
    // 18/12/2026 (Jérémie : « toujours les mêmes, c'est redondant ») : la hausse est mesurée sur 30 jours, les 5 premières ne bougeaient
    // presque pas d'une semaine à l'autre. Maintenant : toutes les hausses fiables (Pokémon : dès 10 €), une carte par Pokémon,
    // 5 par jour à tour de rôle (le même choix pour tout le monde, jamais les mêmes deux jours de suite), de la plus forte hausse à la plus faible.
    const vus = new Set(), tous = movers().up.filter(([c]) => (!PKM || c.dex) && price(c) >= (PKM ? 10 : 20) && !(PKM && vus.has(c.dex)) && vus.add(PKM ? c.dex : c.key));
    // 26/12/2026 (Jérémie : « c'est très long ») : les grandes images de TOUTES les hausses (17, 1,6 Mo) étaient chargées pour n'en montrer que 5.
    // Maintenant seulement les 5 du jour ; une carte sans image est remplacée par la suivante de la liste.
    const n = tous.length, d0 = n > 5 ? (Math.floor(Date.now() / 864e5) % Math.ceil(n / 5)) * 5 : 0;
    const prendre = async () => {
      const pris = [], tour = tous.map((_, k) => tous[(d0 + k) % n]);
      // 5 cartes, puis 5 de réserve s'il en manque, puis tout le reste d'un coup (images injoignables : on n'attend pas lot après lot)
      for (const [a, b] of [[0, 5], [5, 10], [10, n]]) {
        if (pris.length >= 5) break;
        const lot = tour.slice(a, b);
        (await Promise.all(lot.map(([c]) => imageDe(c)))).forEach((im, k) => { if (im && pris.length < 5) pris.push({ c: lot[k][0], d: lot[k][1], ...im }); });
      }
      return pris.sort((a, b) => b.d - a.d);
    };
    enCours = tous.some(([c]) => imAttente(c)) ? adresses(tous.map(([c]) => c)).then(prendre) : prendre(); // adresses déjà là : les images partent tout de suite
    const ce = enCours; ce.then(() => setTimeout(() => { if (enCours === ce) enCours = null; }, 60000));
    return enCours;
  }

  function construire(top, depart = 0) {
    const n = top.length, sec = document.createElement('section'); sec.className = 't5'; sec.setAttribute('aria-label', tr('En hausse ce mois-ci'));
    sec.innerHTML = `<div class="t5-st"><div class="aa-bg" aria-hidden="true"></div><div class="t5-sol"></div><div class="t5-cw">${top.map((x, i) => `<a class="t5-c" href="#/carte/${encodeURIComponent(x.c.key)}" draggable="false" aria-label="${esc(cardName(x.c))}"><div class="t5-f"><img src="${esc(x.src)}" alt="" draggable="false"><div class="t5-sp"></div><div class="t5-dk"></div><span class="t5-rk">${i + 1}</span></div></a>`).join('')}</div>
      <b class="acp-t t5-ti"><span>${esc(tr('En hausse ce mois-ci'))}</span><span>${esc(tr('En hausse'))}</span></b><div class="t5-inf"></div><div class="t5-dots">${top.map(() => '<i></i>').join('')}</div>
      <div class="t5-fl">${[['-1', 'Carte précédente', 'M14.5 6l-6 6 6 6'], ['1', 'Carte suivante', 'M9.5 6l6 6-6 6']].map(([v, l, d]) => `<button type="button" data-v="${v}" aria-label="${esc(tr(l))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div></div>`;
    const st = sec.querySelector('.t5-st'), inf = sec.querySelector('.t5-inf');
    const cards = [...st.querySelectorAll('.t5-c')].map(el => ({ el, sp: el.querySelector('.t5-sp'), dk: el.querySelector('.t5-dk') })), dots = [...st.querySelectorAll('.t5-dots i')];
    const me = { sec, jeu: GAME, key: top.map(x => x.c.key).join('|'), dort: true };
    const vivant = () => S === me && sec.isConnected;
    let pos = depart, k = depart, gl = null, repos = 0, drag = null, vit = 0, shown = -1, last = 0, hues = null, arrive = 0, vis = true, tire = 0;
    const t0 = performance.now(), sm = t => t * t * (3 - 2 * t), calme = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    new IntersectionObserver(es => { vis = es[es.length - 1].isIntersecting; repos = performance.now(); }).observe(st);
    // La boucle : pos avance sans fin, la carte i est à la distance la plus courte ; on voit surtout celles qui arrivent (à droite)
    const mod = v => ((v % n) + n) % n, tour = d => { d = mod(d); return d > (large ? n - .7 : n / 2) ? d - n : d; }, va = v => { k = v; vit = 0; gl = { a: pos, t: performance.now() }; repos = performance.now(); };
    let large = !matchMedia('(max-width: 540px)').matches; new ResizeObserver(() => { large = st.clientWidth > 500; }).observe(st);
    top.forEach((x, i) => { if (x.grande) x.grande.then(u => { if (u) cards[i].el.querySelector('img').src = u; }); });
    Promise.all(top.map(x => hueOf(petite(x.src)))).then(hs => { hues = hs.map((h, i) => h || repli(i)); if (performance.now() - t0 < 60) arrive = 1; }); // déjà connues : pas de fondu
    st._aaW = [.7, .5]; st._aaH = DEF.slice();
    // Un style n'est réécrit que s'il change : sinon le téléphone repeint tout le bloc à chaque image (26/12/2026, Jérémie : « pas l'air très fluide »)
    const pose = (el, k, v) => { const m = el._p || (el._p = {}); if (m[k] !== v) { m[k] = v; el.style[k] = v; } };
    // La carte de devant reste sous le doigt : px = où elle est pour un écart o, pxDe = le chemin du doigt, posDe = l'inverse
    const px = o => large ? (o < 0 ? o * 50 + 24 * Math.tanh(o * 2.2) : o * 118 + 78 * Math.tanh(o * 2.2)) : o * 78 + 42 * Math.tanh(o * 2.2);
    const PAS = 2 * (.5 * 78 + 42 * Math.tanh(1.1)), pxDe = p => { const c = Math.round(p); return c * PAS + (p - c) * 78 + 42 * Math.tanh((p - c) * 2.2); };
    const posDe = d => { const c = Math.round(d / PAS), v = d - c * PAS; let a = -.5, b = .5; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (m * 78 + 42 * Math.tanh(m * 2.2) < v) a = m; else b = m; } return c + (a + b) / 2; };
    // Nom et prix défilent avec les cartes, comme un compteur : l'ancien monte pendant que le nouveau arrive d'en dessous, au même rythme.
    // Ils s'éteignaient puis se rallumaient avec le nouveau prix (28/12/2026, Jérémie : « y a un flash avec un nouveau prix »).
    inf.innerHTML = ['', 'px'].map(c => `<div class="t5-w ${c}">${top.map(() => '<div class="t5-l"></div>').join('')}</div>`).join('');
    const lig = [...inf.children].map(w => [...w.children]);
    const info = i => { shown = i; top.forEach((x, q) => [`<b>${esc(cardName(x.c))}</b><span class="s">${esc(setName(x.c.set))}</span>`,
      `<b>${eurC(price(x.c))}</b><span class="g">+${Math.round(x.d * 100)} % ${esc(F('en {0} jours', moversJours()))}</span>`].forEach((h, w) => { const e = lig[w][q]; if (e._h !== h) { e._h = h; e.innerHTML = h; } })); };
    const frame = now => {
      if (!vivant()) { me.dort = true; me.neb = false; return; } // la nébuleuse rend son dessin quand l'accueil n'est plus affiché : refaite au retour
      const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      if (!vis) { requestAnimationFrame(frame); return; } // hors de l'écran : rien à calculer
      // Toutes les 4,2 s la suivante, sauf si on vient d'y toucher ou si la souris est dessus
      if (!drag && !gl && !calme() && now - repos > 4200 && !st.matches(':hover') && !document.hidden) va(Math.round(pos) + 1);
      if (gl && !drag) { const q = calme() ? 1 : Math.min(1, (now - gl.t) / 900); pos = gl.a + (k - gl.a) * (q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2); if (q === 1) gl = null; }
      else if (!drag && (pos !== k || vit)) { // ressort sans rebond, qui part à la vitesse du doigt : pas d'à-coup au lâcher
        const d = pos - k, w = 11, j = vit + w * d, x = Math.exp(-w * dt); pos = k + (d + j * dt) * x; vit = (vit - w * j * dt) * x;
        if (calme() || Math.abs(k - pos) < .0008 && Math.abs(vit) < .01) { pos = k; vit = 0; } }
      const bouge = vis && !calme(), sw = bouge ? Math.sin((now - t0) / 1500) : 0, sx = bouge ? Math.cos((now - t0) / 1900) : 0;
      for (let i = 0; i < n; i++) {
        const C = cards[i], o = tour(i - pos), a = Math.abs(o), near = Math.max(0, 1 - a * 1.5), th = Math.tanh(o * 2.2);
        // Téléphone : une carte de chaque côté, pour donner envie de glisser. Écran large : les cartes suivantes s'alignent à droite de celle de devant, presque à plat ; celle qui part s'efface à gauche
        const x = px(o), z = large ? 20 - 46 * a - 44 * Math.min(1, a) : 20 - 140 * a - 50 * Math.min(1, a),
          ry = -th * (large ? 30 : 42 + 6 * Math.min(2, a)) + sw * 13 * near, rx = (4 + sx * 4) * near, op = large ? (o < 0 ? Math.max(0, 1 + o * 1.5) : Math.min(1, Math.max(0, 4.2 - a))) : Math.max(0, Math.min(1, 2.4 - a));
        C.el.style.transform = `translateX(${x.toFixed(1)}px) translateZ(${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
        pose(C.el, 'zIndex', String(100 - Math.round(a * 2))); pose(C.el, 'opacity', op.toFixed(2)); pose(C.el, 'visibility', op < .01 ? 'hidden' : 'visible');
        pose(C.dk, 'opacity', (.28 * Math.min(1, a) + .14 * Math.max(0, a - 1)).toFixed(2));
        pose(C.sp, 'opacity', near.toFixed(2)); if (near > 0) pose(C.sp, 'transform', `translateX(${(-ry * 1.2).toFixed(1)}%)`);
      }
      for (let i = 0; i < n; i++) { const e = mod(i - pos + n / 2) - n / 2, on = Math.max(0, 1 - Math.abs(e)); pose(dots[i], 'transform', `scaleX(${(1 + 1.7 * on).toFixed(2)})`); pose(dots[i], 'opacity', (.35 + .65 * on).toFixed(2));
        for (const w of lig) { pose(w[i], 'visibility', on > 0 ? 'visible' : 'hidden'); if (on > 0) pose(w[i], 'transform', `translateY(calc(${e.toFixed(3)} * (100% + 16px)))`); } }
      if (drag || gl || vit) window.CallItAttente.repos(st); // les autres nébuleuses (le scan) gardent leur dernière image pendant que les cartes bougent
      const r = mod(Math.round(pos)); if (r !== shown) info(r);
      if (hues) { const f0 = Math.floor(pos), i0 = mod(f0), i1 = (i0 + 1) % n, t = sm(pos - f0);
        // La couleur suit la carte, en même temps qu'elle (28/12/2026) ; le fondu ne sert qu'à l'arrivée des vraies couleurs
        arrive = Math.min(1, arrive + dt / .8); for (let j = 0; j < 3; j++) st._aaH[j] = mixH(DEF[j], mixH(hues[i0][j], hues[i1][j], t), sm(arrive)); }
      requestAnimationFrame(frame);
    };
    st.addEventListener('pointerdown', e => { if (e.target.closest('.t5-fl')) return; gl = null; vit = 0; drag = { x: e.clientX, p: pos, u: pxDe(pos), m: 0, h: [[e.clientX, e.timeStamp]] }; });
    st.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; drag.m = Math.max(drag.m, Math.abs(dx));
      pos = large ? drag.p - dx / 150 : posDe(drag.u - dx); drag.h.push([e.clientX, e.timeStamp]); while (drag.h.length > 2 && e.timeStamp - drag.h[0][1] > 80) drag.h.shift(); });
    // Au lâcher : la vitesse des 80 dernières ms ; un petit geste (24 px, ou rapide) suffit pour passer à la carte suivante
    const fin = e => { if (!drag) return; const d = drag, moved = d.m > 8, dx = e.clientX - d.x, [x0, t0] = d.h[0], ms = e.timeStamp - t0; drag = null; repos = performance.now() + 4000; if (!moved) { k = Math.round(pos); return; }
      tire = performance.now(); const v = e.type === 'pointercancel' || ms < 1 || e.timeStamp - d.h[d.h.length - 1][1] > 90 ? 0 : -(d.h[d.h.length - 1][0] - x0) / ms * 1000 / (large ? 150 : PAS);
      vit = Math.max(-9, Math.min(9, v)); k = Math.round(pos + vit * .14); const c = Math.round(d.p); if (k === c && e.type !== 'pointercancel' && Math.abs(dx) > 24 && vit * -dx >= 0) k = c - Math.sign(dx); };
    st.addEventListener('pointerup', fin); st.addEventListener('pointercancel', fin);
    // Toucher une carte de côté la fait venir devant ; toucher celle de devant ouvre sa fiche ; pas de fiche après un glissé
    st.addEventListener('click', e => { if (performance.now() - tire < 400) { e.preventDefault(); return; }
      const fl = e.target.closest('.t5-fl button'); if (fl) { va(Math.round(gl ? k : pos) + +fl.dataset.v); repos += 4000; return; }
      const a = e.target.closest('.t5-c'); if (!a) return;
      const i = cards.findIndex(C => C.el === a); const o = Math.round(tour(i - Math.round(pos))); if (o) { e.preventDefault(); va(Math.round(pos) + o); repos += 4000; } });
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
  let attendu = null; // le carrousel laissé en place en attendant le suivant
  // Retour sur l'accueil (demarrage.js) : le carrousel gardé, sans mouvement, reste à l'écran jusqu'à ce que le vrai soit prêt. Avant le
  // 30/12/2026 il laissait la place à un bloc noir pendant près d'une seconde (Jérémie : « l'affichage un peu long »).
  let garde = (window.CALLIT_PRE || {}).t5 || null; // mis de côté par app.js
  const jeuGarde = GAME;
  const devant = sec => { let m = null; sec.querySelectorAll('.t5-c').forEach(a => { if (!m || +a.style.zIndex > +m.style.zIndex) m = a; }); return m ? m.getAttribute('href') : ''; };
  function verifier() {
    inclinaisons();
    const bl = document.querySelector('.home-head .acp-h'); if (!bl || !window.CallItAttente || !CallItAttente.nebuleuse || !CARDS.length) return;
    const fait = () => { const e = bl.lastElementChild; return e && e.classList.contains('t5') && !e.classList.contains('t5-place') && e !== attendu; };
    if (fait()) return;
    let p; try { p = choisir(); } catch (e) { return; }
    // L'accueil garde la place du Top 5 (app/accueil.js, top5Place). Le carrousel déjà affiché la reprend aussitôt ; si un autre jeu vient d'être
    // choisi, il y reste, cartes face cachée, jusqu'à ce que celui du nouveau soit prêt : pas de bloc vide entre les deux
    const libre = bl.querySelector('.t5-place');
    if (libre && S && (S.jeu === GAME || !S.dort)) { attendu = S.sec; attendu.inert = S.jeu !== GAME; libre.replaceWith(attendu); reveille(); }
    else if (libre && !S && garde && GAME === jeuGarde) { attendu = garde; libre.replaceWith(garde); }
    p.then(top => {
      if (!bl.isConnected || fait()) return;
      const la = attendu && attendu.isConnected, vieux = la ? S : null, place = la ? attendu : bl.querySelector('.t5-place'); attendu = null;
      if (top.length < 3) { if (place) place.remove(); return; }
      if (vieux && vieux.key === top.map(x => x.c.key).join('|')) return;
      const avant = vieux && [...vieux.sec.querySelectorAll('.t5-f')].map(f => (f.querySelector('.og-tourne') || f.querySelector('img')).src);
      if (!S || S.key !== top.map(x => x.c.key).join('|')) S = construire(top, la && !vieux ? Math.max(0, top.findIndex(x => '#/carte/' + encodeURIComponent(x.c.key) === devant(place))) : 0); // la carte de devant reste devant
      garde = null;
      if (place) place.replaceWith(S.sec); else bl.append(S.sec);
      reveille();
      if (avant && window.CallItOnglets) CallItOnglets.releve([...S.sec.querySelectorAll('.t5-f')].map((f, i) => [f, avant[i] || avant[0]]));
    });
  }
  const reveille = () => { if (S.dort) { S.dort = false; S.boucle(); } };
  new MutationObserver(verifier).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  window.CallItTop5 = { avance: choisir };
  verifier();
})();
