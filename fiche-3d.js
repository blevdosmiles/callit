/* CallIt! · carte 3D de la fiche (30/11/2026, idée de Jérémie, maquette validée) : sur la fiche d'une carte (visage Galerie),
   la grande image devient la carte elle-même, devant la nébuleuse de l'Analyse (CallItAttente.nebuleuse). Glisser la fait
   tourner, la toucher la retourne. Au dos : la cote (Cardmarket, même valeur et même variation que le haut de la fiche) et
   mes exemplaires (état, prix payé, valeur, plus-value), calculés par l'appli comme dans Ma collection.
   La photo est l'image officielle déjà chargée par la fiche. Sans image ou sans la nébuleuse, la fiche
   garde son image simple. L'écran se redessine souvent : la scène est gardée pour la même carte et simplement remise en
   place, seul le dos est réécrit (la collection a pu changer). */
(() => {
  let K = null; // la scène en cours : { key, el, ... }
  // 13/12/2026 : la loupe (loupe-carte.js) est dite dans l'astuce, avec les mots de Jérémie
  const astuceVue = () => { try { return !!localStorage.getItem('callit.v1.astuceFiche'); } catch (e) { return true; } };
  const astuce = () => window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches ? tr('Clique ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter') : tr('Touche ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter');
  const reduit = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* 05/12/2026 (Jérémie : « trop fade… en uni », il veut un dos en harmonie avec les couleurs de la carte et de la nébuleuse,
     et qui aide à aller plus vite sur la page) : après plusieurs essais (fond uni, dégradés), il préférait la nébuleuse peinte
     sur le dos ; pour qu'elle ne semble pas transparente, elle est posée dans un fin bord nacré comme l'illustration d'une
     vraie carte (motif(), aux teintes --aa-h1..3), un reflet passe quand la carte tourne, et la cote, l'illustrateur,
     « Ma collection » et le set mènent à leur partie de la fiche (aller()). */
  /* Dos de la carte (30/11/2026 soir, Jérémie : « pas très sexy ») : un vrai dos de carte, teinté par la couleur principale
     de la carte (--aa-h1, la même que la nébuleuse), cadre fin intérieur. Les infos en lignes « nom à gauche, valeur à
     droite » séparées par de fins traits, sans étiquette en majuscules, chiffres en taille normale. */
  function dos(c) {
    const pr = ficheCote(c).pr, dl = ficheDelta(c), owned = collection.filter(it => it.key === c.key);
    const n = owned.reduce((s, it) => s + (it.qty || 1), 0);
    const pd = priceDate(), date = pd ? new Date(pd.slice(0, 10) + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) : '';
    const src = PKM ? (date ? F('Cardmarket, {0}', date) : 'Cardmarket') : esc(SRCc(c));
    const evo = dl && pr > 0 ? `<span class="${dl.weak || !dl.d ? '' : dl.d > 0 ? 'up' : 'down'}">${dl.d > 0 ? '+' : ''}${dl.d} %</span>` : '';
    const ligne = (k, v, cl, go) => `<div class="f3d-l${cl ? ' ' + cl : ''}${go ? ' go' : ''}"${go ? ` data-go="${go}"` : ''}><span>${k}</span><b>${v}</b>${go ? '<i class="chev" aria-hidden="true"></i>' : ''}</div>`;
    const lignes = [
      pr > 0 ? ligne(esc(tr('Cote')), `${evo ? `<small>${evo}</small>` : ''}<span class="num">${eurC(pr)}</span>`, 'cote', 'prix')
        : ligne(esc(tr('Cote')), esc(tr('Pas encore de cote')), 'sans', 'prix'), // une phrase, pas un prix : taille normale (24/12/2026, elle dépassait du cadre)
      rarFr(c) ? ligne(esc(tr('Rareté')), esc(rarFr(c))) : '',
      ill(c) ? ligne(esc(tr('Illustrateur')), esc(ill(c)), '', 'ill') : ''
    ].join('');
    const col = !owned.length ? `<div class="f3d-l vide go" data-go="ajout"><span>${tr('Pas encore dans ta collection')}</span><i class="chev" aria-hidden="true"></i></div>` : owned.slice(0, 2).map(it => {
      const e = ownValue(it, c), paid = ownPaid(it), q = it.qty || 1;
      const pv = e && paid != null ? e.u * q - toUser(paid) * q : null;
      const etat = it.grader ? esc(it.grader + ' ' + (it.grade || '')) : esc(tr((CONDS.find(x => x[0] === it.cond) || ['', '—'])[1]));
      const lang = esc(tr(LANG[it.lang] ? LANG[it.lang].name : it.lang || ''));
      const val = pv != null && Math.round(pv) !== 0 ? `<span class="${pv > 0 ? 'up' : 'down'}">${pv > 0 ? '+' : ''}${ownMoney(pv)}</span>` : e ? ownMoney(e.u) : '';
      return ligne(`${q > 1 ? q + ' × ' : ''}${lang} · ${etat}`, val, 'moi');
    }).join('') + (owned.length > 2 ? `<div class="f3d-l vide"><span>${F('et {0} de plus', owned.length - 2)}</span></div>` : '');
    return `<div class="f3d-dos"><div class="f3d-cadre">
      <div class="f3d-tete"><div class="t">${esc(cardName(c))}</div><div class="s"><u data-go="set">${esc(setName(c.set))}</u> · ${esc(numLabel(c))}${year(c.set) ? ' · ' + year(c.set) : ''}</div></div>
      <div class="f3d-bloc">${lignes}</div>
      <div class="f3d-bloc">${owned.length ? `<div class="f3d-l titre go" data-go="col"><span>${tr('Ma collection')}</span>${n > 1 ? `<b>${n}</b>` : ''}<i class="chev" aria-hidden="true"></i></div>` : `<div class="f3d-l titre"><span>${tr('Ma collection')}</span></div>`}${col}</div>
      <div class="f3d-pied"><span>${pr > 0 ? src : ''}</span><span class="f3d-logo">Call<i>It!</i></span></div>
    </div></div>`;
  }

  // Nuages et étoiles de la nébuleuse peints sur le dos, dans le bord nacré (canvas gardé pour les mêmes teintes)
  const MOTIFS = new Map();
  function motif(h1, h2, h3) {
    const k = h1 + ',' + h2 + ',' + h3; if (MOTIFS.has(k)) return MOTIFS.get(k);
    const W = 232, H = 324, S = Math.min(3, Math.max(2, Math.round(window.devicePixelRatio || 2)));
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; cv.className = 'f3d-motif'; cv.setAttribute('aria-hidden', 'true');
    const g = cv.getContext('2d'); g.scale(S, S);
    const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(11); // même dessin à chaque fois pour une carte donnée
    const nappe = (x, y, rx, ry, h, l, a) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const r = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      r.addColorStop(0, `hsla(${h},80%,${l}%,${a})`); r.addColorStop(.55, `hsla(${h},80%,${l}%,${a * .45})`); r.addColorStop(1, `hsla(${h},80%,${l}%,0)`);
      g.fillStyle = r; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore(); };
    g.fillStyle = `hsl(${h1},45%,8%)`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) { const t = i < 7 ? 0 : i < 11 ? 1 : 2; nappe(rnd() * W, rnd() * H, 40 + rnd() * 90, 30 + rnd() * 60, [h1, h2, h3][t], t ? 52 : 56, t ? .22 : .4); }
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 260; i++) { const r = rnd() < .9 ? .25 + rnd() * .35 : .6 + rnd() * .5; g.fillStyle = `rgba(255,255,255,${(.25 + rnd() * .55).toFixed(2)})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, r, 0, 7); g.fill(); }
    if (MOTIFS.size > 6) MOTIFS.delete(MOTIFS.keys().next().value);
    MOTIFS.set(k, cv); return cv;
  }
  function habiller(me) {
    const st = me.el.style, h = [1, 2, 3].map(i => Math.round(parseFloat(st.getPropertyValue('--aa-h' + i)))), k = h.join(',');
    const d = me.el.querySelector('.f3d-dos'); if (!d || h.some(isNaN)) return; // teintes pas encore lues : fond uni en attendant
    const cur = d.querySelector(':scope > .f3d-motif'); if (cur && me.motif === k) return;
    if (cur) cur.remove(); d.prepend(motif(h[0], h[1], h[2])); me.motif = k;
  }
  /* Le dos a une taille fixe (24/12/2026, capture de Jérémie : la cote dépassait du cadre). Quand un texte ne tient pas, et seulement
     là, il est écrit un peu plus petit (jusqu'à 80 %, 70 % pour un prix, puis « … ») ; si l'ensemble est trop haut, le dos se resserre par
     paliers (classes serre-1 à serre-3) pour que le bas reste visible. */
  function ajuster(me) {
    const cadre = me.el.querySelector('.f3d-cadre'); if (!cadre || !cadre.clientWidth) return;
    const pied = cadre.querySelector('.f3d-pied');
    const large = l => l.scrollWidth > l.clientWidth || [...l.children].some(x => x.scrollWidth > x.clientWidth);
    for (let n = 0; n < 4; n++) {
      cadre.className = 'f3d-cadre' + [' serre-1', ' serre-2', ' serre-3'].slice(0, n).join('');
      cadre.querySelectorAll('.f3d-l').forEach(l => {
        l.style.removeProperty('--f3d-k');
        for (let k = .95; k > (l.classList.contains('cote') ? .69 : .79) && large(l); k -= .05) l.style.setProperty('--f3d-k', k.toFixed(2));
      });
      if (pied.offsetTop + pied.offsetHeight <= cadre.clientHeight - 8) return;
    }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (K && K.el.isConnected) ajuster(K); }); // polices arrivées après la carte
  // Une ligne du dos touchée : aller à sa partie de la fiche
  function aller(go, c) {
    const lisse = reduit() ? 'auto' : 'smooth';
    if (go === 'ill') location.hash = artistHref(ill(c));
    else if (go === 'set') location.hash = '#/recherche?set=' + c.s;
    else if (go === 'ajout') openItemSheet(c.key);
    else if (go === 'col' || go === 'prix') { const v = go === 'col' ? 'infos' : 'prix', t = document.querySelector(`.fc-tabs [data-v="${v}"]`); if (t && t.getAttribute('aria-selected') !== 'true') t.click(); const b = document.querySelector('.fc-tabs'); if (b) b.scrollIntoView({ behavior: lisse, block: 'start' }); }
  }

  // Petite copie de l'image (CORS) pour prendre les couleurs de la carte. Si l'hébergeur ne le permet pas (CardCorpus, par
  // exemple le Mew RGB : nébuleuse aux teintes par défaut, 30/11/2026), la copie passe par callitcards.com/api/image.
  // Sinon la nébuleuse garde ses teintes par défaut.
  function copie(src) {
    return new Promise(ok => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const cv = document.createElement('canvas'); cv.width = 96; cv.height = 134; cv.getContext('2d').drawImage(im, 0, 0, 96, 134); ok(cv.toDataURL('image/jpeg', .8)); } catch (e) { ok(null); } };
      im.onerror = () => ok(null); im.src = src;
    });
  }
  const parCallit = src => /^https:/.test(src) && location.protocol === 'https:' ? '/api/image?u=' + encodeURIComponent(src) : null;
  function couleurs(src) { return copie(src).then(u => u || (parCallit(src) ? copie(parCallit(src)) : null)); }
  window.CallItCouleursImage = couleurs;

  function construire(c, src) {
    const el = document.createElement('div'); el.className = 'f3d';
    el.setAttribute('aria-label', astuce());
    el.innerHTML = `<div class="aa-bg" aria-hidden="true"></div><div class="f3d-sh"></div><div class="f3d-cible" aria-hidden="true"></div>
      <div class="f3d-cw"><div class="f3d-card"><div class="f3d-f"><img src="${esc(src)}" alt="${esc(cardName(c))}" draggable="false"><div class="f3d-spec"></div></div><i class="f3d-ed l"></i><i class="f3d-ed r"></i><div class="f3d-f v"></div></div></div>
      ${astuceVue() ? '' : `<div class="f3d-hint f3d-hint-1">${astuce()}</div>`}`;
    // L'astuce ne se montre qu'à la toute première fiche, 3 secondes (17/12/2026, test avec 6 profils)
    if (!astuceVue()) { try { localStorage.setItem('callit.v1.astuceFiche', '1'); } catch (e) {} }
    const me = { key: c.key, src, el, n: 0, motif: '', ang: -14, tilt: 5, to: null, drag: null, t0: performance.now(), ne: performance.now() };
    el.addEventListener('animationstart', e => { if (e.animationName === 'f3d-neb' && !me.neb) me.neb = performance.now(); });
    const card = el.querySelector('.f3d-card'), sh = el.querySelector('.f3d-sh'), spec = el.querySelector('.f3d-spec');
    const vivant = () => K === me && el.isConnected;
    me.fx = window.CallItReflets ? window.CallItReflets(c, el.querySelector('.f3d-f:not(.v)'), el, () => couleurs(src)) : null; // reflets selon la finition (fiche-reflets.js)
    // Zoom à deux doigts (06/12/2026, demande de Jérémie pour voir la matière de près) : pendant le pincement la carte ne tourne pas
    // et ne se retourne pas ; le milieu des doigts déplace la carte agrandie. Sur ordinateur, pincement du pavé tactile (ctrl + molette).
    const doigts = new Map(), cw = el.querySelector('.f3d-cw'); me.z = 1; me.px = 0; me.py = 0;
    const zoomer = () => { if (me.z < 1.03) { me.z = 1; me.px = me.py = 0; } cw.style.transform = me.z === 1 ? '' : `translate3d(${me.px}px,${me.py}px,0) scale(${me.z})`; el.classList.toggle('f3d-zoom', me.z > 1); };
    const pince = () => { const [a, b] = [...doigts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    el.addEventListener('pointerdown', e => { doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (doigts.size === 2) { const p = pince(); me.pin = { ...p, z: me.z, px: me.px, py: me.py }; me.drag = null; me.to = null; } }, true);
    el.addEventListener('pointermove', e => { if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!me.pin || doigts.size < 2) return; const p = pince(), q = me.pin;
      me.z = Math.max(1, Math.min(3.2, q.z * p.d / q.d)); const r = me.z / q.z; me.px = q.px * r + (p.x - q.x); me.py = q.py * r + (p.y - q.y); zoomer(); }, true);
    const leve = e => { doigts.delete(e.pointerId); if (me.pin && doigts.size < 2) { me.drag = null; if (!doigts.size) me.pin = null; } };
    el.addEventListener('pointerup', leve, true); el.addEventListener('pointercancel', leve, true);
    el.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); me.z = Math.max(1, Math.min(3.2, me.z * Math.exp(-e.deltaY * .01))); zoomer(); }, { passive: false });
    el.addEventListener('dblclick', () => { if (me.z > 1) { me.z = 1; zoomer(); } });
    el.addEventListener('pointerdown', e => { if (me.pin) return; const g = e.target.closest && e.target.closest('[data-go]'); me.drag = { x: e.clientX, y: e.clientY, a: me.ang, t: me.tilt, m: 0, go: g && el.contains(g) ? g.dataset.go : null }; me.to = null; if (me.pose) { me.pose = null; el.style.setProperty('--f3d-lum', '1'); } try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', e => { const d = me.drag; if (!d || me.pin) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m = Math.max(d.m, Math.abs(dx), Math.abs(dy)); me.ang = d.a + dx * .6; me.tilt = Math.max(-70, Math.min(70, d.t - dy * .35)); });
    const auDos = () => { const a = ((me.ang % 360) + 360) % 360; return a > 90 && a < 270; };
    const lache = () => { const d = me.drag; if (!d) return; me.drag = null;
      if (window.CallItLoupe && CallItLoupe.vient()) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; me.flip = true; return; } // on vient de zoomer : la carte reprend sa pose, sans se retourner
      if (d.m < 6 && d.go && auDos()) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; aller(d.go, c); return; }
      const next = d.m < 6 ? me.ang + 180 : me.ang; me.flip = d.m < 6; me.to = Math.round((next + 14) / 180) * 180 - 14; };
    el.addEventListener('pointerup', lache); el.addEventListener('pointercancel', lache);
    // Loupe ouverte (appui long) : la carte se met bien à plat, de face, le temps du zoom
    el.addEventListener('callit:loupe', e => { if (!e.detail.on) return; me.to = Math.round(me.ang / 180) * 180; me.flip = false; });
    me.boucle = () => {
      let last = performance.now();
      const loop = now => {
        if (!vivant()) { me.dort = true; return; }
        const dt = Math.min(.1, (now - last) / 1000); last = now;
        // Arrivée depuis une liste : la carte reste exactement à plat tant qu'elle vole (même pose que l'image qui vole), puis prend
        // sa pose de 3/4 avec un départ et une fin en douceur (14/12/2026 : plus de saut à l'arrivée dans la nébuleuse)
        if (me.pose) { const H = document.documentElement;
          if (H.classList.contains('vt-fiche')) { me.ang = 0; me.tilt = 0; me.pose.t = 0; me.t0 = now; }
          else { if (!me.pose.t) me.pose.t = now; const q = Math.min(1, (now - me.pose.t) / 1100), e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
            me.ang = -14 * e; me.tilt = 5 * e; me.t0 = now; if (q >= 1) me.pose = null; }
          // reflets et éclat de lumière qui arrivent avec la pose, au lieu d'un voile blanc sur la carte qui vient de se poser (14/12/2026)
          el.style.setProperty('--f3d-lum', me.pose ? (me.pose.t ? Math.min(1, (now - me.pose.t) / 1100) : 0).toFixed(3) : '1'); }
        if (me.to != null) { const k = reduit() ? 1 : Math.min(1, dt * 7); me.ang += (me.to - me.ang) * k; if (Math.abs(me.to - me.ang) < .3) { me.ang = me.to; me.to = null; me.flip = false; } }
        if (!me.drag && me.to != null && me.flip) me.tilt += (5 - me.tilt) * (reduit() ? 1 : Math.min(1, dt * 7)); // la carte reste penchée où on la laisse, sauf quand on la retourne
        const lz = cw.classList.contains('lz-on'); // loupe ouverte : à plat, sans balancement
        if (lz) me.tilt += (0 - me.tilt) * (reduit() ? 1 : Math.min(1, dt * 9));
        const sw = me.pose || me.drag || me.to != null || me.z > 1 || lz || reduit() ? 0 : Math.sin((now - me.t0) / 1400) * 6, A = me.ang + sw, rad = A * Math.PI / 180;
        card.style.transform = `rotateX(${me.tilt}deg) rotateY(${A}deg)`;
        spec.style.backgroundPosition = `${50 + Math.sin(rad) * 60}% 0`; if (me.fx) me.fx(A, me.tilt);
        sh.style.transform = `scaleX(${.35 + .65 * Math.abs(Math.cos(rad))})`;
        el.style.setProperty('--f3d-a', Math.sin(rad).toFixed(3)); // reflet du dos
        if (++me.n % 20 === 0 && !me.pose) habiller(me); // teintes de la nébuleuse arrivées ou changées
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      // La nébuleuse démarre une fois la carte posée : son premier dessin est lourd et figeait la carte en plein vol (14/12/2026)
      const apresVol = () => new Promise(ok => { const t = () => document.documentElement.classList.contains('vt-fiche') ? setTimeout(t, 50) : ok(); t(); });
      couleurs(src).then(u => apresVol().then(() => { if (vivant()) window.CallItAttente.nebuleuse(el, el.querySelector('.aa-bg'), u, vivant, true); }));
    };
    return me;
  }

  // La cote du dos suit la version choisie (Normale / Reverse) comme le haut de la fiche
  window.CallItFiche3DCote = c => { if (K && K.key === c.key) { K.el.querySelector('.f3d-f.v').innerHTML = dos(c); ajuster(K); K.motif = ''; habiller(K); } };

  // Une autre langue de la même carte : la scène reste, seule l'image change, une fois prête
  function changer(me, src) {
    me.src = src; const face = () => me.el.querySelector('.f3d-f:not(.v) img'), n = face().cloneNode(); n.src = src;
    n.decode().then(() => { if (me.src === src) face().replaceWith(n); }, () => {});
  }

  function poser(h, c, src) {
    if (!K || K.key !== c.key) { K = construire(c, src); K.dort = true; }
    else if (K.src !== src) changer(K, src);
    if (K.el.parentNode === h) return; // déjà à sa place
    // Remise en place : la nébuleuse et l'astuce continuent où elles en étaient. Une animation CSS repart de zéro sur un élément remis
    // dans la page : la nébuleuse repassait par le noir à chaque geste (25/12/2026).
    const st = K.el.style, t = performance.now();
    if (K.dort) { K.neb = 0; st.removeProperty('--f3d-dn'); } else if (K.neb) st.setProperty('--f3d-dn', Math.round(K.neb - t) + 'ms');
    st.setProperty('--f3d-da', Math.round(K.ne - t) + 'ms');
    K.el.querySelector('.f3d-cible').replaceChildren(); // jamais d'image à plat restée d'un vol précédent sous la carte 3D
    K.el.querySelector('.f3d-f.v').innerHTML = dos(c); K.motif = ''; if (!document.documentElement.classList.contains('vt-fiche')) habiller(K); // sinon le dos se dessine après le vol
    h.appendChild(K.el); h.classList.add('f3d-on'); ajuster(K);
    // Arrivée depuis une liste (carte qui vole, app.js) : elle se pose à plat puis prend doucement sa pose de 3/4, sans saut
    if (document.documentElement.classList.contains('vt-fiche')) { K.ang = 0; K.tilt = 0; K.to = null; K.flip = false; K.pose = { t: 0 }; }
    if (K.dort) { K.dort = false; K.boucle(); }
  }

  const voir = () => {
    const h = document.querySelector('.fiche-img:not([data-f3d])'); if (!h) return;
    h.dataset.f3d = '1';
    if (!window.CallItAttente || !CallItAttente.nebuleuse) return; // 11/12/2026 : aussi en visage Marché (Jérémie : « Y a pas la nébuleuse quand on cherche les cartes ? »)
    const m = location.hash.match(/^#\/carte\/([^?]+)/), c = m && BYKEY.get(decodeURIComponent(m[1])); if (!c) return;
    const img = h.querySelector('.cimg img'); if (!img) return; // pas d'image : la fiche garde son cadre « image indisponible »
    // La même carte, écran redessiné (langue, état, tri, cœur, données qui arrivent) : sa scène revient tout de suite. Avant, on attendait
    // que l'image recréée soit chargée : le petit cadre plat passait 0,2 s, et toute la page remontait de 61 px puis redescendait (25/12/2026).
    if (K && K.key === c.key) poser(h, c, K.src);
    const ok = () => { if (h.isConnected && img.naturalWidth > 40 && !/^data:/.test(img.currentSrc || img.src)) poser(h, c, img.currentSrc || img.src); };
    if (img.complete) ok(); else img.addEventListener('load', ok);
  };
  new MutationObserver(voir).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  voir(); // fiche ouverte par un lien : elle peut être déjà là
})();
