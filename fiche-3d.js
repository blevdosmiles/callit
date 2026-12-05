/* CallIt! · carte 3D de la fiche (30/11/2026, idée de Jérémie, maquette validée) : sur la fiche d'une carte (visage Galerie),
   la grande image devient la carte elle-même, devant la nébuleuse de l'Analyse (CallItAttente.nebuleuse). Glisser la fait
   tourner, la toucher la retourne. Au dos : la cote (Cardmarket, même valeur et même variation que le haut de la fiche) et
   mes exemplaires (état, prix payé, valeur, plus-value), calculés par l'appli comme dans Ma collection.
   La photo est l'image officielle déjà chargée par la fiche. Sans image, sans la nébuleuse ou en visage Marché, la fiche
   garde son image simple. L'écran se redessine souvent : la scène est gardée pour la même carte et simplement remise en
   place, seul le dos est réécrit (la collection a pu changer). */
(() => {
  let K = null; // la scène en cours : { key, el, ... }
  const astuce = () => window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches ? tr('Clique sur la carte pour la retourner') : tr('Touche la carte pour la retourner');
  const reduit = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* 05/12/2026 (Jérémie : « trop fade… en uni », il veut un dos en harmonie avec les couleurs de la carte et de la nébuleuse,
     et qui aide à aller plus vite sur la page ; puis « une sorte de fond uni qui reprend les couleurs de la nébuleuse ») : fond
     plein en dégradé doux des trois teintes de la nébuleuse (--aa-h1..3), un léger reflet suit la rotation, et la cote,
     l'illustrateur, « Ma collection » et le set mènent à leur partie de la fiche (aller()). */
  /* Dos de la carte (30/11/2026 soir, Jérémie : « pas très sexy ») : un vrai dos de carte, teinté par la couleur principale
     de la carte (--aa-h1, la même que la nébuleuse), cadre fin intérieur. Les infos en lignes « nom à gauche, valeur à
     droite » séparées par de fins traits, sans étiquette en majuscules, chiffres en taille normale. */
  function dos(c) {
    const pr = price(c), dl = ficheDelta(c), owned = collection.filter(it => it.key === c.key);
    const n = owned.reduce((s, it) => s + (it.qty || 1), 0);
    const pd = priceDate(), date = pd ? new Date(pd.slice(0, 10) + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) : '';
    const src = PKM ? (date ? F('Cardmarket, {0}', date) : 'Cardmarket') : esc(SRCc(c));
    const evo = dl && pr > 0 ? `<span class="${dl.weak || !dl.d ? '' : dl.d > 0 ? 'up' : 'down'}">${dl.d > 0 ? '+' : ''}${dl.d} %</span>` : '';
    const ligne = (k, v, cl, go) => `<div class="f3d-l${cl ? ' ' + cl : ''}${go ? ' go' : ''}"${go ? ` data-go="${go}"` : ''}><span>${k}</span><b>${v}</b>${go ? '<i class="chev" aria-hidden="true"></i>' : ''}</div>`;
    const lignes = [
      ligne(esc(tr('Cote')), pr > 0 ? `${evo ? `<small>${evo}</small>` : ''}<span class="num">${eurC(pr)}</span>` : esc(tr('Pas encore de cote')), 'cote', 'prix'),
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

  // Une ligne du dos touchée : aller à sa partie de la fiche
  function aller(go, c) {
    const lisse = reduit() ? 'auto' : 'smooth';
    if (go === 'ill') location.hash = artistHref(ill(c));
    else if (go === 'set') location.hash = '#/recherche?set=' + c.s;
    else if (go === 'ajout') openItemSheet(c.key);
    else if (go === 'col') { const o = document.querySelector('.fc-owned'); if (o) o.scrollIntoView({ behavior: lisse, block: 'center' }); }
    else if (go === 'prix') { const t = document.querySelector('.fc-tabs [data-v="prix"]'); if (t && t.getAttribute('aria-selected') !== 'true') t.click(); const b = document.querySelector('.fc-tabs'); if (b) b.scrollIntoView({ behavior: lisse, block: 'start' }); }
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
    el.innerHTML = `<div class="aa-bg" aria-hidden="true"></div><div class="f3d-sh"></div>
      <div class="f3d-cw"><div class="f3d-card"><div class="f3d-f"><img src="${esc(src)}" alt="${esc(cardName(c))}" draggable="false"><div class="f3d-spec"></div></div><i class="f3d-ed l"></i><i class="f3d-ed r"></i><div class="f3d-f v"></div></div></div>
      <div class="f3d-hint">${astuce()}</div>`;
    const me = { key: c.key, src, el, ang: -14, tilt: 5, to: null, drag: null, t0: performance.now() };
    const card = el.querySelector('.f3d-card'), sh = el.querySelector('.f3d-sh'), spec = el.querySelector('.f3d-spec');
    const vivant = () => K === me && el.isConnected;
    el.addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('[data-go]'); me.drag = { x: e.clientX, y: e.clientY, a: me.ang, t: me.tilt, m: 0, go: g && el.contains(g) ? g.dataset.go : null }; me.to = null; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', e => { const d = me.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m = Math.max(d.m, Math.abs(dx), Math.abs(dy)); me.ang = d.a + dx * .6; me.tilt = Math.max(-25, Math.min(25, d.t - dy * .25)); });
    const auDos = () => { const a = ((me.ang % 360) + 360) % 360; return a > 90 && a < 270; };
    const lache = () => { const d = me.drag; if (!d) return; me.drag = null;
      if (d.m < 6 && d.go && auDos()) { me.to = Math.round((me.ang + 14) / 180) * 180 - 14; aller(d.go, c); return; }
      const next = d.m < 6 ? me.ang + 180 : me.ang; me.to = Math.round((next + 14) / 180) * 180 - 14; };
    el.addEventListener('pointerup', lache); el.addEventListener('pointercancel', lache);
    me.boucle = () => {
      let last = performance.now();
      const loop = now => {
        if (!vivant()) { me.dort = true; return; }
        const dt = Math.min(.1, (now - last) / 1000); last = now;
        if (me.to != null) { const k = reduit() ? 1 : Math.min(1, dt * 7); me.ang += (me.to - me.ang) * k; me.tilt += (5 - me.tilt) * k; if (Math.abs(me.to - me.ang) < .3) { me.ang = me.to; me.to = null; } }
        const sw = me.drag || me.to != null || reduit() ? 0 : Math.sin((now - me.t0) / 1400) * 6, A = me.ang + sw, rad = A * Math.PI / 180;
        card.style.transform = `rotateX(${me.tilt}deg) rotateY(${A}deg)`;
        spec.style.backgroundPosition = `${50 + Math.sin(rad) * 60}% 0`;
        sh.style.transform = `scaleX(${.35 + .65 * Math.abs(Math.cos(rad))})`;
        el.style.setProperty('--f3d-a', Math.sin(rad).toFixed(3)); // reflet du dos
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      couleurs(src).then(u => { if (vivant()) window.CallItAttente.nebuleuse(el, el.querySelector('.aa-bg'), u, vivant, true); });
    };
    return me;
  }

  function poser(h, c, src) {
    if (!K || K.key !== c.key || K.src !== src) { K = construire(c, src); K.dort = true; }
    K.el.querySelector('.f3d-f.v').innerHTML = dos(c);
    h.appendChild(K.el); h.classList.add('f3d-on');
    if (K.dort) { K.dort = false; K.boucle(); }
  }

  new MutationObserver(() => {
    const h = document.querySelector('.fiche-img:not([data-f3d])'); if (!h) return;
    h.dataset.f3d = '1';
    if (!window.CallItAttente || !CallItAttente.nebuleuse || document.body.dataset.face === 'marche') return;
    const m = location.hash.match(/^#\/carte\/([^?]+)/), c = m && BYKEY.get(decodeURIComponent(m[1])); if (!c) return;
    const img = h.querySelector('.cimg img'); if (!img) return; // pas d'image : la fiche garde son cadre « image indisponible »
    const ok = () => { if (h.isConnected && img.naturalWidth > 40 && !/^data:/.test(img.currentSrc || img.src)) poser(h, c, img.currentSrc || img.src); };
    if (img.complete) ok(); else img.addEventListener('load', ok);
  }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
})();
