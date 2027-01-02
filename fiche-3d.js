/* CallIt! · carte 3D de la fiche (idée du 30/11/2026, maquette validée) : sur la fiche d'une carte,
   la grande image devient la carte elle-même, devant la nébuleuse de l'Analyse (CallItAttente.nebuleuse). Glisser la fait
   tourner, la toucher la retourne. Au dos : la cote (Cardmarket, même valeur et même variation que le haut de la fiche) et
   mes exemplaires (état, prix payé, valeur, plus-value), calculés par l'appli comme dans Ma collection.
   La photo est l'image officielle déjà chargée par la fiche. Sans image ou sans la nébuleuse, la fiche
   garde son image simple. L'écran se redessine souvent : la scène est gardée pour la même carte et simplement remise en
   place, seul le dos est réécrit (la collection a pu changer). */
(() => {
  let K = null; // la scène en cours : { key, el, ... }
  // 13/12/2026 : la loupe (loupe-carte.js) est dite dans l'astuce
  const astuceVue = () => { try { return !!localStorage.getItem('callit.v1.astuceFiche'); } catch (e) { return true; } };
  const astuce = () => window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches ? tr('Clique ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter') : tr('Touche pour la retourner, glisse vite pour passer à la suivante, reste appuyé pour zoomer');
  const reduit = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* 05/12/2026 (« trop fade… en uni » : un dos en harmonie avec les couleurs de la carte et de la nébuleuse,
     et qui aide à aller plus vite sur la page) : après plusieurs essais (fond uni, dégradés), il préférait la nébuleuse peinte
     sur le dos ; pour qu'elle ne semble pas transparente, elle est posée dans un fin bord nacré comme l'illustration d'une
     vraie carte (motif(), aux teintes --aa-h1..3), un reflet passe quand la carte tourne, et la cote, l'illustrateur,
     « Ma collection » et le set mènent à leur partie de la fiche (aller()). */
  /* Dos de la carte (30/11/2026 soir : « pas très sexy ») : un vrai dos de carte, teinté par la couleur principale
     de la carte (--aa-h1, la même que la nébuleuse), cadre fin intérieur. Les infos en lignes « nom à gauche, valeur à
     droite » séparées par de fins traits, sans étiquette en majuscules, chiffres en taille normale. */
  function dos(c) {
    const pr = ficheCote(c).pr, dl = ficheDelta(c), owned = collection.filter(it => it.key === c.key);
    const n = owned.reduce((s, it) => s + (it.qty || 1), 0);
    const pd = priceDate(), date = pd ? new Date(pd.slice(0, 10) + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) : '';
    const src = PKM ? (date ? F('Cardmarket, {0}', date) : 'Cardmarket') : esc(SRCc(c));
    const evo = dl && pr > 0 ? `<span class="${!dl.d ? '' : dl.d > 0 ? 'up' : 'down'}">${dl.d > 0 ? '+' : ''}${dl.d} %</span>` : '';
    const ligne = (k, v, cl, go) => `<div class="f3d-l${cl ? ' ' + cl : ''}${go ? ' go' : ''}"${go ? ` data-go="${go}"` : ''}><span>${k}</span><b>${v}</b>${go ? '<i class="chev" aria-hidden="true"></i>' : ''}</div>`;
    const lignes = [
      pr > 0 ? ligne(esc(tr('Cote')), `${evo ? `<small>${evo}</small>` : ''}<span class="num">${eurC(pr)}</span>`, 'cote', 'prix')
        : ligne(esc(tr('Cote')), esc(tr('Pas encore de cote')), 'sans', 'prix'), // une phrase, pas un prix : taille normale (24/12/2026, elle dépassait du cadre)
      rarFr(c) ? ligne(esc(tr('Rareté')), rarH(c, true)) : '',
      ill(c) ? ligne(esc(tr('Illustrateur')), esc(ill(c)), '', 'ill') : ''
    ].join('');
    const col = !owned.length ? `<div class="f3d-l vide go" data-go="ajout"><span>${tr('Pas encore dans ta collection')}</span><i class="chev" aria-hidden="true"></i></div>` : owned.slice(0, 2).map(it => {
      const e = ownValue(it, c), paid = ownPaid(it), q = it.qty || 1;
      const pv = e && paid != null ? e.u * q - toUser(paid) * q : null;
      const etat = it.grader ? esc(it.grader + ' ' + (it.grade || '')) : COND_COL[it.cond] ? etatH(it.cond, true) : '—';
      const lang = langueH(it.lang);
      const val = pv != null && Math.round(pv) !== 0 ? `<span class="${pv > 0 ? 'up' : 'down'}">${pv > 0 ? '+' : ''}${ownMoney(pv)}</span>` : e ? ownMoney(e.u) : '';
      return ligne(`${q > 1 ? q + ' × ' : ''}${lang} ${etat}`, val, 'moi');
    }).join('') + (owned.length > 2 ? `<div class="f3d-l vide"><span>${F('et {0} de plus', owned.length - 2)}</span></div>` : '');
    return `<div class="f3d-dos"><div class="f3d-cadre">
      <div class="f3d-tete"><div class="t">${esc(cardName(c))}</div><div class="s"><u data-go="set">${esc(setName(c.set))}</u> · ${esc(numCode(c))}${year(c.set) ? ' · ' + year(c.set) : ''}</div></div>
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
  /* Le dos a une taille fixe (24/12/2026, vu sur une capture : la cote dépassait du cadre). Quand un texte ne tient pas, et seulement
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
    if (go === 'ill') ADR.hash = artistHref(ill(c));
    else if (go === 'set') ADR.hash = '#/recherche?set=' + c.s;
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
  const parCallit = src => /^https:/.test(src) && (SHARE_API || location.protocol === 'https:') ? SHARE_API + '/api/image?u=' + encodeURIComponent(src) : null;
  function couleurs(src) { return copie(src).then(u => u || (parCallit(src) ? copie(parCallit(src)) : null)); }
  window.CallItCouleursImage = couleurs;

  function construire(c, src) {
    const el = document.createElement('div'); el.className = 'f3d';
    el.setAttribute('aria-label', astuce());
    el.innerHTML = `<div class="aa-bg" aria-hidden="true"></div><div class="f3d-sh"></div><div class="f3d-cible" aria-hidden="true"></div>
      ${astuceVue() ? '' : `<div class="f3d-hint f3d-hint-1">${astuce()}</div>`}`;
    // L'astuce ne se montre qu'à la toute première fiche, 3 secondes (17/12/2026, test avec 6 profils)
    if (!astuceVue()) { try { localStorage.setItem('callit.v1.astuceFiche', '1'); } catch (e) {} }
    const me = { key: c.key, src, el, n: 0, motif: '', ang: -14, tilt: 5, to: null, drag: null, t0: performance.now(), ne: performance.now(), vois: { '-1': null, 1: null } };
    el.addEventListener('animationstart', e => { if (e.animationName === 'f3d-neb' && !me.neb) me.neb = performance.now(); });
    const sh = el.querySelector('.f3d-sh');
    // La carte elle-même, posée dans la scène ; en passant à la suivante, seule elle change (monter)
    me.monter = (c, src) => {
      const cw = document.createElement('div'); cw.className = 'f3d-cw'; cw.innerHTML = `<div class="f3d-card"><div class="f3d-f"><img src="${esc(src)}" alt="${esc(cardName(c))}" draggable="false"><div class="f3d-spec"></div></div><i class="f3d-ed l"></i><i class="f3d-ed r"></i><div class="f3d-f v"></div></div>`;
      el.querySelector('.f3d-cible').after(cw); Object.assign(me, { c, key: c.key, src, cw, card: cw.querySelector('.f3d-card'), spec: cw.querySelector('.f3d-spec'), z: 1, px: 0, py: 0, gl: 0, tx: 0, motif: '' });
      me.fx = window.CallItReflets ? window.CallItReflets(c, cw.querySelector('.f3d-f:not(.v)'), el, () => couleurs(src)) : null; // reflets selon la finition (fiche-reflets.js)
    };
    const vivant = () => K === me && el.isConnected;
    me.monter(c, src);
    // Zoom à deux doigts (demande du 06/12/2026 : voir la matière de près) : pendant le pincement la carte ne tourne pas
    // et ne se retourne pas ; le milieu des doigts déplace la carte agrandie. Sur ordinateur, pincement du pavé tactile (ctrl + molette).
    const doigts = new Map();
    const zoomer = () => { const cw = me.cw; if (!cw) return; if (me.z < 1.03) { me.z = 1; me.px = me.py = 0; } cw.style.transform = me.z === 1 ? '' : `translate3d(${me.px}px,${me.py}px,0) scale(${me.z})`; el.classList.toggle('f3d-zoom', me.z > 1); };
    const pince = () => { const [a, b] = [...doigts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    el.addEventListener('pointerdown', e => { doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (doigts.size === 2) { const p = pince(); me.pin = { ...p, z: me.z, px: me.px, py: me.py }; me.drag = null; me.to = null; } }, true);
    el.addEventListener('pointermove', e => { if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!me.pin || doigts.size < 2) return; const p = pince(), q = me.pin;
      me.z = Math.max(1, Math.min(3.2, q.z * p.d / q.d)); const r = me.z / q.z; me.px = q.px * r + (p.x - q.x); me.py = q.py * r + (p.y - q.y); zoomer(); }, true);
    const leve = e => { doigts.delete(e.pointerId); if (me.pin && doigts.size < 2) { me.drag = null; if (!doigts.size) me.pin = null; } };
    el.addEventListener('pointerup', leve, true); el.addEventListener('pointercancel', leve, true);
    el.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); me.z = Math.max(1, Math.min(3.2, me.z * Math.exp(-e.deltaY * .01))); zoomer(); }, { passive: false });
    el.addEventListener('dblclick', () => { if (me.z > 1) { me.z = 1; zoomer(); } });
    el.addEventListener('pointerdown', e => { if (me.pin) return; const g = e.target.closest && e.target.closest('[data-go]'); me.drag = { x: e.clientX, y: e.clientY, a: me.ang, t: me.tilt, m: 0, go: g && el.contains(g) ? g.dataset.go : null, doigt: e.pointerType !== 'mouse', vois: e.target.closest && e.target.closest('.f3d-vois') ? +e.target.closest('.f3d-vois').dataset.s : 0, t0: performance.now() }; me.to = null; if (me.pose) { me.pose = null; el.style.setProperty('--f3d-lum', '1'); } try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', e => { const d = me.drag; if (!d || me.pin) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m = Math.max(d.m, Math.abs(dx), Math.abs(dy)); d.dx = dx; d.dy = dy; me.ang = d.a + dx * .6 * (1 - .8 * me.gl); me.tilt = Math.max(-70, Math.min(70, d.t - dy * .35)); });
    const auDos = () => { const a = ((me.ang % 360) + 360) % 360; return a > 90 && a < 270; };
    const lache = () => { const d = me.drag; if (!d) return; me.drag = null;
      if (window.CallItLoupe && CallItLoupe.vient()) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; me.flip = true; return; } // on vient de zoomer : la carte reprend sa pose, sans se retourner
      if (d.m < 6 && d.vois && window.CallItSuite) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; setTimeout(() => CallItSuite.passer(d.vois), 0); return; } // carte voisine touchée
      if (d.m < 6 && d.go && auDos()) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; aller(d.go, me.c); return; }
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
          if (H.classList.contains('vt-fiche') || el.classList.contains('f3d-passe')) { me.ang = 0; me.tilt = 0; me.pose.t = 0; me.t0 = now; }
          else { if (!me.pose.t) me.pose.t = now; const q = Math.min(1, (now - me.pose.t) / 1100), e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
            me.ang = -14 * e; me.tilt = 5 * e; me.t0 = now; if (q >= 1) me.pose = null; }
          // reflets et éclat de lumière qui arrivent avec la pose, au lieu d'un voile blanc sur la carte qui vient de se poser (14/12/2026)
          el.style.setProperty('--f3d-lum', me.pose ? (me.pose.t ? Math.min(1, (now - me.pose.t) / 1100) : 0).toFixed(3) : '1'); }
        // Geste vif au doigt : la carte suit le doigt au lieu de tourner (elle va passer à la suivante, carte-suivante.js). Dès qu'il ralentit,
        // elle revient au milieu et tourne comme d'habitude.
        const d = me.drag, age = d ? now - d.t0 : 0, vif = !!d && d.doigt && d.dx != null && me.z === 1 && !reduit() && age < 450 && Math.abs(d.dx) > 6 && Math.abs(d.dx) > age * .25 && Math.abs(d.dx) > Math.abs(d.dy) * 1.8;
        if (me.cw && me.z === 1 && (vif || me.gl || me.tx)) {
          me.gl += ((vif ? 1 : 0) - me.gl) * Math.min(1, dt * (vif ? 30 : 9)); if (!vif && me.gl < .01) me.gl = 0;
          if (d && d.dx != null) { me.tx = d.dx * me.gl; me.ang = d.a + d.dx * .6 * (1 - .8 * me.gl); } else me.tx *= 1 - Math.min(1, dt * 10);
          if (Math.abs(me.tx) < .4 && !me.gl) me.tx = 0; me.cw.style.transform = me.tx ? `translate3d(${me.tx.toFixed(1)}px,0,0)` : ''; caler(me);
        }
        if (me.to != null) { const k = reduit() ? 1 : Math.min(1, dt * 7); me.ang += (me.to - me.ang) * k; if (Math.abs(me.to - me.ang) < .3) { me.ang = me.to; me.to = null; me.flip = false; } }
        if (!me.drag && me.to != null && me.flip) me.tilt += (5 - me.tilt) * (reduit() ? 1 : Math.min(1, dt * 7)); // la carte reste penchée où on la laisse, sauf quand on la retourne
        const lz = !!me.cw && me.cw.classList.contains('lz-on'); // loupe ouverte : à plat, sans balancement
        if (lz) me.tilt += (0 - me.tilt) * (reduit() ? 1 : Math.min(1, dt * 9));
        const sw = me.pose || me.drag || me.to != null || me.z > 1 || lz || reduit() ? 0 : Math.sin((now - me.t0) / 1400) * 6, A = me.ang + sw, rad = A * Math.PI / 180;
        if (me.cw) {
          me.card.style.transform = `rotateX(${me.tilt}deg) rotateY(${A}deg)`;
          me.spec.style.backgroundPosition = `${50 + Math.sin(rad) * 60}% 0`; if (me.fx) me.fx(A, me.tilt);
        }
        sh.style.transform = `scaleX(${.35 + .65 * Math.abs(Math.cos(rad))})`;
        el.style.setProperty('--f3d-a', Math.sin(rad).toFixed(3)); // reflet du dos
        if (++me.n % 20 === 0 && !me.pose && me.cw) habiller(me); // teintes de la nébuleuse arrivées ou changées
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      // La nébuleuse démarre une fois la carte posée : son premier dessin est lourd et figeait la carte en plein vol (14/12/2026)
      const apresVol = () => new Promise(ok => { const t = () => document.documentElement.classList.contains('vt-fiche') ? setTimeout(t, 50) : ok(); t(); });
      const k = me.key, meme = () => vivant() && me.key === k; // les couleurs peuvent arriver après le passage à une autre carte (Magmar sur fond bleu, 29/12/2026) : elles sont alors ignorées
      couleurs(me.src).then(u => apresVol().then(() => { if (!vivant()) return; window.CallItAttente.nebuleuse(el, el.querySelector('.aa-bg'), null, vivant, true); if (u && meme()) CallItAttente.reteinter(el, u, meme); }));
    };
    return me;
  }

  // La cote du dos suit la version choisie (Normale / Reverse) comme le haut de la fiche
  window.CallItFiche3DCote = c => { if (K && K.cw && K.key === c.key) { K.el.querySelector('.f3d-f.v').innerHTML = dos(c); ajuster(K); K.motif = ''; habiller(K); } };

  // Une autre langue de la même carte : la scène reste, seule l'image change, une fois prête
  function changer(me, src) {
    me.src = src; const face = () => me.el.querySelector('.f3d-f:not(.v) img'), n = face().cloneNode(); n.src = src;
    n.decode().then(() => { if (me.src !== src) return; face().replaceWith(n); if (me.fx && me.fx.image) me.fx.image(); }, () => {});
  }

  /* D'une carte à la suivante (carte-suivante.js, 25/12/2026) : la carte d'avant et celle d'après dépassent sur les bords, à plat et un peu
     dans l'ombre. Au geste, tout le rang avance d'une place : la voisine vient au centre, la carte du centre prend sa place sur le côté.
     Rien ne passe par le noir, aucune image en transparence. me.vois : -1 à gauche, 1 à droite.
     Le rang part d'un seul bloc dans part(), avant que la page se redessine (02/01/2027, « toujours un petit à-coup » : la voisine attendait
     la nouvelle page pour partir, un dixième de seconde après la carte du centre). me.vol : la voisine en route vers le centre ; la carte 3D se
     pose dessus en vol (entrer), et tout ce qui est lourd (foil, pose de 3/4) attend la fin du glissement (classe f3d-passe). */
  const ECART = 224, PETIT = .82, DUREE = 400, COURBE = 'cubic-bezier(.3,.7,.25,1)';
  const place = (x, z = PETIT) => `translate3d(${x.toFixed(1)}px,0,0) scale(${z})`, large = me => me.el.clientWidth / 2 + 170;
  const ou = e => { const t = getComputedStyle(e).transform; return t && t !== 'none' ? t : 'none'; };
  const caler = me => { for (const s of [-1, 1]) if (me.vois[s]) me.vois[s].style.transform = place(s * ECART + (me.tx || 0)); };
  function voisine(me, sens, key, html) {
    const e = document.createElement('div'); e.className = 'f3d-vois'; e.dataset.s = sens; e.dataset.k = key; e.setAttribute('aria-hidden', 'true'); e.innerHTML = html;
    e.querySelectorAll('img').forEach(x => { x.draggable = false; x.alt = ''; });
    e.style.transform = place(sens * ECART); me.el.querySelector('.f3d-cible').before(e); return e;
  }
  function sortir(e, sens, me) {
    if (reduit()) { e.remove(); return; }
    e.animate([{ transform: ou(e) }, { transform: place(sens * (ECART + large(me))) }], { duration: DUREE, easing: COURBE, fill: 'forwards' }).onfinish = () => e.remove();
  }
  // Pose les voisines de la carte affichée ; celles déjà en place ne bougent pas, les nouvelles arrivent du bord
  function entourer(me) {
    if (K !== me || !me.cw || !me.el.isConnected || !window.CallItSuite) return;
    if (document.documentElement.classList.contains('vt-fiche')) { setTimeout(() => entourer(me), 120); return; } // la carte vole encore depuis la liste
    for (const s of [-1, 1]) {
      const v = CallItSuite.image(s), a = me.vois[s]; if (a && v && a.dataset.k === v.key) continue;
      if (a) { sortir(a, s, me); me.vois[s] = null; } if (!v) continue;
      const e = me.vois[s] = voisine(me, s, v.key, v.html);
      if (!reduit()) e.animate([{ transform: place(s * (ECART + large(me))) }, { transform: place(s * ECART) }], { duration: DUREE, easing: COURBE });
    }
  }
  // La voisine quitte le bord et vient au centre, en sortant de l'ombre
  function avancer(me, v) {
    me.vol = v; delete v.dataset.s; if (reduit()) { v.style.transform = 'none'; return; }
    const o = { duration: DUREE, easing: COURBE, fill: 'forwards' };
    v._vol = v.animate([{ transform: ou(v) }, { transform: 'none' }], o); v.animate([{ opacity: 1 }, { opacity: 0 }], { ...o, pseudoElement: '::after' });
  }
  function part(sens) {
    const me = K; if (!me || !me.el.isConnected) return;
    const cw = me.cw, vieille = me.vois[-sens], v = me.vois[sens], vol = me.vol, n = me.np = (me.np || 0) + 1; me.passe = sens; me.vol = null;
    me.el.classList.add('f3d-passe'); setTimeout(() => { if (me.np === n) me.el.classList.remove('f3d-passe'); }, reduit() ? 0 : DUREE + 40); me.cw = me.fx = me.pose = me.drag = me.to = null; me.el.classList.remove('f3d-zoom'); me.el.style.setProperty('--f3d-lum', '1');
    me.el.querySelectorAll('.f3d-rev, .f3d-hint').forEach(x => x.remove());
    if (vieille) { sortir(vieille, -sens, me); me.vois[-sens] = null; }
    if (v) { // elle part maintenant, et celle d'après entre du bord dans le même mouvement
      const s = CallItSuite.image(sens, 2), e = me.vois[sens] = s ? voisine(me, sens, s.key, s.html) : null; avancer(me, v);
      if (e && !reduit()) e.animate([{ transform: place(sens * (ECART + large(me))) }, { transform: place(sens * ECART) }], { duration: DUREE, easing: COURBE });
    }
    if (vol && cw) vol.remove();
    if (!cw) { // geste très rapide : la carte 3D n'était pas encore posée, c'est son image qui repart sur le côté
      if (!vol) return; me.vois[-sens] = vol; vol.dataset.s = -sens; const de = ou(vol); vol.getAnimations({ subtree: true }).forEach(x => x.cancel()); vol.style.transform = place(-sens * ECART);
      if (!reduit()) vol.animate([{ transform: de }, { transform: place(-sens * ECART) }], { duration: DUREE, easing: COURBE }); return;
    }
    const e = me.vois[-sens] = voisine(me, -sens, me.key, `<div class="cimg"><img src="${esc(me.src)}" alt=""></div>`);
    if (reduit()) { cw.remove(); return; }
    // La carte se remet à plat, de face, et prend la place de côté ; son image à plat la remplace au même endroit
    const o = { duration: DUREE, easing: COURBE, fill: 'forwards' }, om = document.createElement('div'); om.className = 'f3d-ombre'; cw.querySelector('.f3d-f:not(.v)').append(om);
    e.style.visibility = 'hidden';
    om.animate([{ opacity: 0 }, { opacity: 1 }], o); cw.querySelectorAll('.f3d-spec, .f3d-fx').forEach(x => x.animate([{ opacity: getComputedStyle(x).opacity }, { opacity: 0 }], o));
    me.card.animate([{ transform: `rotateX(${me.tilt}deg) rotateY(${me.ang}deg)` }, { transform: `rotateX(0deg) rotateY(${Math.round(me.ang / 360) * 360}deg)` }], o);
    cw.animate([{ transform: ou(cw) }, { transform: place(-sens * ECART) }], o).onfinish = () => { e.style.visibility = ''; requestAnimationFrame(() => requestAnimationFrame(() => cw.remove())); };
  }
  function entrer(me, c, src) {
    const sens = me.passe, v = me.vol, bonne = !!v && v.dataset.k === c.key, va = bonne && v._vol, depart = va ? va.effect.getKeyframes()[0].transform : bonne ? 'none' : place(sens * (ECART + large(me)));
    me.passe = null; if (!bonne) me.vol = null; me.monter(c, src);
    me.ang = me.tilt = 0; me.to = null; me.flip = false; me.t0 = performance.now(); me.pose = reduit() ? null : { t: 0 }; if (reduit()) { me.ang = -14; me.tilt = 5; }
    me.el.querySelector('.f3d-f.v').innerHTML = dos(c); ajuster(me); habiller(me); caler(me);
    if (v && !bonne) sortir(v, sens, me);
    if (bonne) { // l'image à plat reste dessous jusqu'à ce que celle de la carte 3D soit prête, au même endroit
      const fin = () => requestAnimationFrame(() => requestAnimationFrame(() => { if (me.vol === v) { me.vol = null; v.remove(); } }));
      if (reduit()) { me.vol = null; v.remove(); } else me.cw.querySelector('.f3d-f img').decode().then(fin, fin);
    }
    if (!reduit()) {
      const cale = a => { if (va) { a.currentTime = va.currentTime || 0; va.ready.then(() => { a.startTime = va.startTime; }, () => {}); } return a; }; // en route en même temps que son image
      cale(me.cw.animate([{ transform: depart }, { transform: 'none' }], { duration: DUREE, easing: COURBE }));
      const om = document.createElement('div'); om.className = 'f3d-ombre'; me.cw.querySelector('.f3d-f:not(.v)').append(om);
      cale(om.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUREE, easing: COURBE, fill: 'forwards' })).onfinish = () => om.remove();
    }
    entourer(me);
    const vivant = () => K === me && me.key === c.key && me.el.isConnected;
    couleurs(src).then(u => { if (vivant() && CallItAttente.reteinter) CallItAttente.reteinter(me.el, u || [], vivant); }); // image illisible : teintes par défaut, jamais celles de la carte d'avant
  }
  // Première ou dernière carte de la liste : elle avance un peu et revient
  function bute(sens) {
    if (!K || !K.cw || !K.el.isConnected || K.tx || reduit()) return; // déjà décalée par le doigt : elle revient toute seule
    K.cw.animate([{ transform: 'none' }, { transform: `translate3d(${-sens * 34}px,0,0)`, easing: 'cubic-bezier(.3,.1,.3,1)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.7,.4,1)' });
  }
  window.CallItFiche3D = { part, bute, entourer: () => { if (K) entourer(K); } };

  // La scène change de page avec sa nébuleuse, avant même que l'image de la nouvelle carte soit là
  function garder(h, c) {
    const st = K.el.style, t = performance.now(); if (K.neb) st.setProperty('--f3d-dn', Math.round(K.neb - t) + 'ms');
    K.key = c.key; K.src = ''; h.appendChild(K.el); h.classList.add('f3d-on'); if (K.dort) { K.dort = false; K.boucle(); }
  }

  function poser(h, c, src) {
    if (K && K.passe && K.key === c.key && K.el.parentNode === h) { entrer(K, c, src); return; }
    if (!K || K.key !== c.key) { K = construire(c, src); K.dort = true; }
    else if (K.src !== src) changer(K, src);
    if (K.el.parentNode === h) return; // déjà à sa place
    // Remise en place : la nébuleuse et l'astuce continuent où elles en étaient. Une animation CSS repart de zéro sur un élément remis
    // dans la page : la nébuleuse repassait par le noir à chaque geste (25/12/2026).
    const st = K.el.style, t = performance.now();
    if (K.dort) { K.neb = 0; st.removeProperty('--f3d-dn'); } else if (K.neb) st.setProperty('--f3d-dn', Math.round(K.neb - t) + 'ms');
    st.setProperty('--f3d-da', Math.round(K.ne - t) + 'ms');
    K.el.querySelector('.f3d-cible').replaceChildren(); // jamais d'image à plat restée d'un vol précédent sous la carte 3D
    K.el.querySelector('.f3d-cw .f3d-f.v').innerHTML = dos(c); K.motif = ''; if (!document.documentElement.classList.contains('vt-fiche')) habiller(K); // sinon le dos se dessine après le vol
    h.appendChild(K.el); h.classList.add('f3d-on'); ajuster(K);
    // Arrivée depuis une liste (carte qui vole, app/transitions.js) : elle se pose à plat puis prend doucement sa pose de 3/4, sans saut
    if (document.documentElement.classList.contains('vt-fiche')) { K.ang = 0; K.tilt = 0; K.to = null; K.flip = false; K.pose = { t: 0 }; }
    if (K.dort) { K.dort = false; K.boucle(); }
    entourer(K);
  }

  const voir = () => {
    const h = document.querySelector('.fiche-img:not([data-f3d])'); if (!h) return;
    h.dataset.f3d = '1';
    if (K && K.passe && document.documentElement.classList.contains('vt-fiche')) K = null; // passage resté en route, fiche rouverte depuis une liste
    if (!window.CallItAttente || !CallItAttente.nebuleuse) return;
    const m = ADR.hash.match(/^#\/carte\/([^?]+)/), c = m && BYKEY.get(decodeURIComponent(m[1])); if (!c) return;
    const img = h.querySelector(':scope > .cimg img'); if (!img) { if (K && K.passe) K = null; return; } // pas d'image : la fiche garde son cadre « image indisponible »
    // La même carte, écran redessiné (langue, état, tri, cœur, données qui arrivent) : sa scène revient tout de suite. Avant, on attendait
    // que l'image recréée soit chargée : le petit cadre plat passait 0,2 s, et toute la page remontait de 61 px puis redescendait (25/12/2026).
    if (K && K.passe) { garder(h, c);
      // Aucune image finalement (hors connexion) : la scène laisse la place au cadre de la carte
      const vide = () => { if (!h.isConnected || !K || K.el.parentNode !== h || !K.passe) return; if (h.querySelector(':scope > .cimg img')) setTimeout(vide, 400); else { K.el.remove(); K = null; h.classList.remove('f3d-on'); } }; setTimeout(vide, 400);
    } else if (K && K.key === c.key && K.cw) poser(h, c, K.src);
    const ok = () => { if (h.isConnected && img.naturalWidth > 40 && !/^data:/.test(img.currentSrc || img.src)) poser(h, c, img.currentSrc || img.src); };
    if (img.complete) ok(); else img.addEventListener('load', ok);
  };
  new MutationObserver(voir).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  voir(); // fiche ouverte par un lien : elle peut être déjà là
})();
