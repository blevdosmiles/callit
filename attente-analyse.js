/* CallIt! · écran d'attente de l'Analyse complète : la table lumineuse du gradeur.
   Pendant que l'IA regarde les photos, la carte (les vraies photos, recadrées sur ses bords) descend en tournant
   devant une lumière aux couleurs de la carte : lumière rasante, règles qui mesurent les marges du centrage déjà mesuré, loupe
   qui grossit la vraie photo sur chaque coin et chaque bord. L'animation dure le temps de la réponse et ne montre
   jamais de défaut inventé : à la fin, seuls les défauts renvoyés par l'analyse (zones) sont pointés.
   CallItAttente.ouvrir({ faces: { recto: { img, L }, verso: { img, L } }, devant: 'recto' })
   CallItAttente.fin(img, réponse)  · quand toutes les faces ont répondu, les défauts s'affichent
   CallItAttente.fermer() */
(() => {
  const tx = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[+i]));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let S = null; // la séance en cours

  // Photo recadrée sur les 4 traits bleus (bords de la carte), assez grande pour la loupe
  const crop = (img, L) => cropToile(img, L).then(cv => { if (!cv) return null; if (cv === img) return img; try { const u = cv.toDataURL('image/webp', 0.9); return u.startsWith('data:image/webp') ? u : cv.toDataURL('image/png'); } catch (e) { return img; } });
  function cropToile(img, L) {
    return new Promise(ok => {
      const im = new Image();
      im.onload = () => {
        try {
          const x0 = L[0] / 100 * im.width, x1 = L[3] / 100 * im.width, y0 = L[4] / 100 * im.height, y1 = L[7] / 100 * im.height;
          const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), k = Math.min(1, 1100 / Math.max(w, h));
          const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
          // Coins arrondis comme une vraie carte (rayon ≈ 3 mm sur 63), un rien en retrait pour ne rien garder du fond de la photo
          const g = cv.getContext('2d'), e = cv.width * .004, r = cv.width * .05, W = cv.width - 2 * e, H = cv.height - 2 * e;
          g.beginPath(); g.moveTo(e + r, e); g.arcTo(e + W, e, e + W, e + H, r); g.arcTo(e + W, e + H, e, e + H, r); g.arcTo(e, e + H, e, e, r); g.arcTo(e, e, e + W, e, r); g.closePath(); g.clip();
          g.drawImage(im, x0, y0, w, h, 0, 0, cv.width, cv.height);
          ok(cv);
        } catch (e) { ok(img); }
      };
      im.onerror = () => ok(null); im.src = img;
    });
  }
  // Les couleurs principales de la photo (3 teintes vives), pour la lumière du fond
  function palette(src) {
    return new Promise(ok => {
      const im = new Image(); im.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = 24; cv.height = 34; const g = cv.getContext('2d'); const mx = im.width * .14, my = im.height * .12; g.drawImage(im, mx, my, im.width - 2 * mx, im.height - 2 * my, 0, 0, 24, 34); // sans la bordure, pour garder les couleurs de l'illustration
          const px = g.getImageData(0, 0, 24, 34).data, box = {}; let vives = 0, vus = 0; // l'écart moyen entre la plus forte et la plus faible des trois couleurs : presque rien sur une boîte noire, grise ou blanche
          for (let i = 0; i < px.length; i += 4) {
            const r = px[i], gg = px[i + 1], b = px[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0; if (px[i + 3] > 127) { vus++; vives += mx - mn; } if (mx < 50 || sat < .15) continue;
            const k = (r >> 5) + '-' + (gg >> 5) + '-' + (b >> 5), e = box[k] || (box[k] = { n: 0, r: 0, g: 0, b: 0, w: 0 }); e.n++; e.r += r; e.g += gg; e.b += b; e.w += sat;
          }
          const hue = e => { const r = e.r / e.n, gg = e.g / e.n, b = e.b / e.n, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn || 1; return (mx === r ? (gg - b) / d : mx === gg ? 2 + (b - r) / d : 4 + (r - gg) / d) * 60; };
          // 30/11/2026 : les deux couleurs les plus présentes, puis la couleur bien différente la plus présente (le bleu des ailes
          // d'un Dracaufeu orange), pour que la nébuleuse ne soit pas d'une seule teinte ; chacune pèse selon sa place sur la carte
          const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)), tri = Object.values(box).sort((a, b) => b.n - a.n), tot = tri.reduce((t, e) => t + e.n, 0) || 1;
          const out = [], mk = h => ({ h: (h + 360) % 360 | 0, c: `hsl(${(h + 360) % 360 | 0} 85% 62%)` });
          // 30/11/2026 (soir) : trois teintes bien séparées (50° au moins), comme la nébuleuse de l'accueil ; une carte presque d'une
          // seule couleur (Dracaufeu jaune-orange) est complétée par les violets et bleus de l'accueil, sinon la nébuleuse restait unie
          for (const e of tri) { const h = (hue(e) + 360) % 360; if (out.every(o => dist(o.h, h) > 50)) out.push(mk(h)); if (out.length === 2) break; }
          const loin = tri.find(e => { const h = (hue(e) + 360) % 360; return out.every(o => dist(o.h, h) > 70); });
          if (loin) out.push(mk((hue(loin) + 360) % 360)); else for (const e of tri) { const h = (hue(e) + 360) % 360; if (out.length < 3 && out.every(o => dist(o.h, h) > 50)) out.push(mk(h)); }
          for (const h of [265, 300, 230, 190, 330]) if (out.length > 0 && out.length < 3 && out.every(o => dist(o.h, h) > 50)) out.push(mk(h));
          out.forEach(o => { o.n = 0; });
          for (const e of tri) { const h = (hue(e) + 360) % 360; let best = null; for (const o of out) if (!best || dist(o.h, h) < dist(best.h, h)) best = o; if (best && dist(best.h, h) <= 40) best.n += e.n; }
          out.forEach(o => { o.part = o.n / tot; });
          // une couleur à peine présente (moins de 5 % de l'illustration : le vert d'un Dracaufeu) est remplacée par un violet ou un bleu de l'accueil
          const garde = out.filter((o, i) => i === 0 || o.part >= .05);
          for (const h of [265, 300, 230, 190, 330]) if (garde.length < 3 && garde.every(o => dist(o.h, h) > 50)) garde.push(Object.assign(mk(h), { n: 0, part: 0 }));
          garde.terne = vus ? Math.max(0, Math.min(1, (16 - vives / vus) / 6)) : 0; if (garde.terne && !garde.length) [265, 230, 300].forEach(h => garde.push(Object.assign(mk(h), { n: 0, part: 0 })));
          ok(garde);
        } catch (e) { ok([]); }
      }; im.onerror = () => ok([]); im.src = src;
    });
  }
  // Couleur de la nébuleuse au choix (29/11/2026, demande de Jérémie, comme sur le profil) : « Auto » = teintes de la carte ;
  // sinon la teinte choisie et deux voisines. Le choix est gardé sur l'appareil (callit.nebuleuse) et sert à toutes les nébuleuses.
  const NEB = 'callit.nebuleuse';
  const nebChoix = () => { try { const v = localStorage.getItem(NEB); return v == null || v === '' || isNaN(+v) ? null : +v; } catch (e) { return null; } };
  function teintes(st, c) {
    if (c) st._pal = c; c = st._pal || []; const h = nebChoix();
    // 30/11/2026 (soir) : même recette que la nébuleuse de l'accueil (trois teintes bien séparées, poids 0,7 et 0,5). Dans le dessin,
    // la 2e teinte fait le grand nuage : on y met la couleur principale (de la carte, ou celle choisie à la main), les deux
    // autres autour. Couleur choisie à la main : elle et deux teintes voisines à 40° et 80° (comme les violets et bleus de l'accueil ; avant, 35° de part et
    // d'autre donnait une nébuleuse presque unie, rose et rouge).
    const hs = h != null ? [h, (h + 320) % 360, (h + 280) % 360] : c.length ? [0, 1, 2].map(i => c[i] ? c[i].h : (c[0].h + 120 * i) % 360) : null;
    if (hs) hs.forEach((v, i) => st.style.setProperty('--aa-h' + (i + 1), v)); else [1, 2, 3].forEach(i => st.style.removeProperty('--aa-h' + i));
    st._glH = hs ? [hs[1], hs[0], hs[2]] : null; // ordre du dessin (frise, loupe et bouton gardent --aa-h1 = couleur principale)
    st._terne = h == null && st.matches('.seal-neb, .sct-neb') ? c.terne || 0 : 0; // scellés seulement
    c.forEach((v, i) => st.style.setProperty('--aa-c' + (i + 1), v.c));
    st.style.setProperty('--aa-w2', .7); st.style.setProperty('--aa-w3', .5);
    const b = st.querySelector('.aa-nebb'); if (b) b.style.setProperty('--nb', `hsl(${hs ? hs[0] : 270} 80% 58%)`);
  }
  const NEB_BTN = () => `<button type="button" class="aa-nebb" aria-label="${esc(tx('Couleur de la nébuleuse'))}"><i></i></button><div class="aa-nebp" hidden></div>`;
  function nebPicker(st) {
    const b = st.querySelector('.aa-nebb'), pp = st.querySelector('.aa-nebp'); if (!b) return;
    const stop = e => e.stopPropagation(); [b, pp].forEach(x => { x.addEventListener('pointerdown', stop); x.addEventListener('click', stop); });
    const pose = v => { try { if (v == null) localStorage.removeItem(NEB); else localStorage.setItem(NEB, String(v)); } catch (e) {} document.querySelectorAll('.aa-stage').forEach(x => teintes(x)); remplir(); };
    const remplir = () => { const cur = nebChoix(), hs = (st._pal || []).map(v => v.h); [265, 190, 330].forEach(h => { if (hs.length < 5 && hs.every(x => Math.min(Math.abs(x - h), 360 - Math.abs(x - h)) > 30)) hs.push(h); });
      pp.innerHTML = `<button type="button" data-h="" class="auto${cur == null ? ' on' : ''}">${esc(tx('Auto'))}</button>` + hs.map(h => `<button type="button" data-h="${h}" style="background:hsl(${h} 80% 58%)" class="${cur === h ? 'on' : ''}" aria-label="${h}"></button>`).join('') + `<button type="button" class="plus${cur != null && !hs.includes(cur) ? ' on' : ''}" aria-label="${esc(tx('Autre couleur'))}"${cur != null && !hs.includes(cur) ? ` style="background:hsl(${cur} 80% 58%)"` : ''}>${cur != null && !hs.includes(cur) ? '' : '+'}</button>` +
        `<div class="aa-teinte"${barre ? '' : ' hidden'}><input type="range" min="0" max="359" value="${cur != null ? cur : 265}" style="--h:hsl(${cur != null ? cur : 265} 80% 58%)" aria-label="${esc(tx('Couleur de la nébuleuse'))}"></div>`; };
    let barre = false;
    b.addEventListener('click', () => { if (pp.hidden) remplir(); pp.hidden = !pp.hidden; });
    pp.addEventListener('click', e => { if (e.target.closest('.plus')) { barre = !barre; remplir(); return; } const x = e.target.closest('[data-h]'); if (x) { barre = false; pose(x.dataset.h === '' ? null : +x.dataset.h); } });
    pp.addEventListener('input', e => { if (e.target.type !== 'range') return; const h = +e.target.value; e.target.style.setProperty('--h', `hsl(${h} 80% 58%)`);
      try { localStorage.setItem(NEB, String(h)); } catch (x) {} document.querySelectorAll('.aa-stage').forEach(x => teintes(x));
      const pl = pp.querySelector('.plus'); if (pl) { pl.textContent = ''; pl.style.background = `hsl(${h} 80% 58%)`; pl.classList.add('on'); } pp.querySelectorAll('[data-h]').forEach(x => x.classList.remove('on')); });
  }
  // Traits du centrage rapportés à la carte recadrée (0 à 100 sur la carte)
  const onCard = L => { const X = v => (v - L[0]) / (L[3] - L[0]) * 100, Y = v => (v - L[4]) / (L[7] - L[4]) * 100; return [X(L[0]), X(L[1]), X(L[2]), X(L[3]), Y(L[4]), Y(L[5]), Y(L[6]), Y(L[7])]; };
  const ratio = (a, b) => { const s = a + b; return s > 0 ? Math.round(a / s * 100) : null; };
  const lrOf = L => ratio(L[1] - L[0], L[3] - L[2]), tbOf = L => ratio(L[5] - L[4], L[7] - L[6]);
  // Mêmes chiffres que la mesure (ctrResult d'app/centrage.js) : sur une e-Card, haut ↔ droite et gauche ↔ bas (06/12/2026, Mew
  // Expedition : 75/25 ici pour 55/45 mesuré). Sinon gauche/droite et haut/bas.
  const parts = (L, f) => { try { if (typeof ctrResult === 'function') { const r = ctrResult(L, f); if (r && !r.bad && r.lr != null) return [r.lr, r.tb]; } } catch (e) { /* calcul simple */ } return [lrOf(L), tbOf(L)]; };
  const partsDe = (d, f) => d.lr != null ? [d.lr, d.tb] : parts(d.L, f); // lr, tb donnés : photo d'une annonce, déjà mesurée
  const okL = L => Array.isArray(L) && L.length === 8 && L[3] > L[0] && L[7] > L[4];

  // Pas de photo du verso : le vrai dos qui va avec la carte choisie (Jérémie, 24/12/2026 : « mettre le dos selon la carte
  // choisie »), avec « Verso non photographié » en petit sous la carte (.aa-dos-nt) : rien n'est analysé sur ce dos. Pokémon n'en a que deux : le bleu
  // (toutes les langues, coréen, chinois, thaï et indonésien compris) et le japonais, à bord doré depuis le 19/07/2001.
  // Dos qu'on n'a pas en image (japonais d'avant 2001, autres jeux) ou carte pas encore reconnue : le dos dessiné, sobre, avec le jeu.
  // Images lues sur le site : l'appli téléphone n'embarque pas img/.
  const DOS_TEINTE = { pkm: '#1d3c8c', mtg: '#4a3426', ygo: '#5b3a1c', op: '#2b2b30', lor: '#3a2f52', fab: '#3b2a24', rb: '#1f3346', gun: '#2a3446', dg: '#3a2d1e', sport: '#2f3a33' };
  const DOS_IMG = { intl: '/img/dos-pokemon.webp', jp: '/img/dos-pokemon-jp.webp' }, DOS_JP_DEPUIS = '2001-07-01';
  function dosDe(cle, langue) {
    const c = cle && typeof BYKEY !== 'undefined' ? BYKEY.get(cle) : null;
    if (!c || !c.set || !/^(en|ja):/.test(c.key)) return ''; // autre jeu, ou carte hors base dont on ne connaît pas la langue
    const jp = langue ? langue === 'ja' : c.set.reg === 'ja' && c.langs.includes('ja');
    // Set japonais sans date : ce sont les récents (les anciens ont tous la leur)
    return !jp ? 'intl' : c.set.date && c.set.date < DOS_JP_DEPUIS ? '' : 'jp';
  }
  function dosType(cle) {
    const deCtr = cle === undefined && typeof CTR !== 'undefined', d = DOS_IMG[dosDe(deCtr ? CTR.key : cle, deCtr ? CTR.lang : '')];
    if (d) return `<div class="aa-dos vrai"><img src="${typeof SHARE_API !== 'undefined' ? SHARE_API : ''}${d}" alt="" draggable="false"></div>`;
    const g = typeof GAME !== 'undefined' ? GAME : 'pkm', nom = typeof GAMES !== 'undefined' && GAMES[g] ? GAMES[g].name : '';
    return `<div class="aa-dos" style="--dos:${DOS_TEINTE[g] || '#2b2b30'}"><div class="aa-dos-in"><b>${esc(nom)}</b><span>${esc(tx('L’arrière n’est pas photographié'))}</span></div></div>`;
  }
  // Ouverte d'avance (17/12/2026, Jérémie : « j'ai cliqué sur Lancer l'analyse, il s'est rien passé ») : le Scanner ouvre
  // l'écran dès le toucher, pendant la préparation des photos ; l'analyse qui démarre ensuite le reprend tel quel.
  const memes = o => { const f = (o && o.faces) || {}; return S && !S.done && S.pre && ['recto', 'verso'].every(k => ((f[k] || {}).img || null) === ((S.faces[k] || {}).img || null)); };
  function annule() { if (S && S.pre) fermer(); }
  // Refermé par la personne pendant la préparation (23/12/2026) : l'analyse continue, l'écran ne se rouvre pas tout seul
  let quitte = null;
  async function ouvrir(o) {
    if (quitte && !(o || {}).pre) { const q = quitte; quitte = null; if (performance.now() - q.t < 20000 && ['recto', 'verso'].every(k => (((o.faces || {})[k] || {}).img || null) === ((q.faces[k] || {}).img || null))) return; }
    quitte = null;
    if (S && S.pre && S.hors && o.hors && !o.pre && !S.done) { await suite(S, o); return; }
    if (memes(o)) { S.pre = false; for (const k in S.faces) { const L = o.faces[k].L; if (okL(L)) S.faces[k].L = L; } return; }
    fermer();
    const faces = {}; for (const k of ['recto', 'verso']) { const d = (o.faces || {})[k]; if (d && d.img) faces[k] = { img: d.img, L: okL(d.L) ? d.L : null, lr: d.lr, tb: d.tb }; }
    const devant = faces[o.devant] ? o.devant : Object.keys(faces)[0]; if (!devant) return;
    const autre = devant === 'recto' ? 'verso' : 'recto';
    const me = S = { pre: !!o.pre, hors: !!o.hors, cle: o.hors ? o.cle || '' : undefined, faces, /* hors : photos d'une annonce (annonce-etat.js), pas celles de CTR */ devant, res: {}, done: false, t0: performance.now(), ang: devant === 'recto' ? 0 : 180, anim: null, sway: 0 };
    const L0 = faces[devant].L, ctr = L0 ? partsDe(faces[devant], devant)[0] : null;
    me.parti = new Promise(ok => { me.partir = ok; });
    /* Annonce sur ordinateur (24/12/2026, Jérémie : « d'un coup, il y a un grand vide », « l'image a l'air décentrée ») : la page reste,
       la nébuleuse s'ouvre dans le cadre de la photo et le résultat arrive à côté. Sur téléphone, l'écran d'attente habituel. */
    me.ici = me.hors && matchMedia('(min-width:900px)').matches ? document.querySelector('.av-hero') : null;
    const vol = !calm() && !!document.body.animate, el = document.createElement('div'); el.className = (vol ? 'aa vol' : 'aa') + (me.ici ? ' ici' : ''); if (vol) el.style.animation = 'none'; el.setAttribute('role', me.ici ? 'region' : 'dialog'); el.setAttribute('aria-label', tx('Analyse complète'));
    el.innerHTML = `<div class="aa-fond"></div><div class="aa-in">
      <div class="aa-head"><button type="button" class="iconbtn" data-aa="close" aria-label="${esc(tx('Retour'))}">${typeof icon === 'function' ? icon('back') : '←'}</button><h2>${esc(tx('Analyse complète'))}</h2></div>
      <div class="aa-stage"><div class="aa-bg" aria-hidden="true"></div>${NEB_BTN()}<div class="aa-status"><span class="aa-tt">${esc(tx('Analyse en cours'))}</span><b class="aa-time">0:00</b></div>
        <div class="aa-shadow" style="opacity:0"></div>
        <div class="aa-cw"><div class="aa-card">
          <div class="aa-face" data-f="recto"></div><i class="aa-edge l"></i><i class="aa-edge r"></i><i class="aa-edge t"></i><i class="aa-edge b"></i><div class="aa-face v" data-f="verso"></div><span class="aa-dos-nt">${esc(tx('L’arrière n’est pas photographié'))}</span>
        </div></div><div class="aa-mes"></div>
      <div class="aa-foot"><div class="aa-what" aria-live="polite">${esc(tx(o.dit || 'La carte arrive'))}</div>
      <div class="aa-steps">
        <div class="aa-st" data-s="centrage"><i class="ic"></i>${esc(tx('Centrage'))}${ctr != null ? `<span class="v">${ctr}/${100 - ctr}</span>` : ''}</div>
        <div class="aa-st" data-s="coins"><i class="ic"></i>${esc(tx('Coins'))}</div>
        <div class="aa-st" data-s="bords"><i class="ic"></i>${esc(tx('Bords'))}</div>
        <div class="aa-st" data-s="surface"><i class="ic"></i>${esc(tx('Surface'))}</div>
      </div></div></div>
      <button type="button" class="btn primary aa-go" data-aa="close">${esc(tx('Voir le résultat'))}</button>
    </div>`;
    if (me.ici) { placeIci(me); document.body.classList.add('aa-la'); }
    document.body.appendChild(el); me.el = el; if (me.ici) placeIci(me);
    { const st = el.querySelector('.aa-stage'); teintes(st); nebPicker(st); }
    el.addEventListener('click', e => { if (e.target.closest('[data-aa="close"]')) fermer(true); });
    me.key = e => { if (e.key === 'Escape') fermer(true); }; document.addEventListener('keydown', me.key);
    // Les deux faces de la carte 3D : la photo recadrée, sinon un dos uni. La toile du recadrage est montrée telle quelle ;
    // l'image encodée sert aux couleurs, à la loupe et à la fin.
    await Promise.all([devant, autre].map(async f => {
      const d = faces[f], box = el.querySelector(`.aa-face[data-f="${f}"]`); if (!d) { if (box) box.innerHTML = dosType(me.cle); return; }
      const cv = d.L ? await cropToile(d.img, d.L) : d.img; if (S !== me || !cv) return;
      box.innerHTML = '<div class="aa-spec"></div><div class="aa-rake"></div>';
      if (cv.getContext) { d.cv = cv; box.prepend(cv); } else { d.src = cv; const im = new Image(); im.alt = ''; im.draggable = false; im.src = cv; box.prepend(im); if (im.decode) await im.decode().catch(() => {}); }
      // 18/12/2026 : les teintes de la carte sont lues avant de lancer la nébuleuse (avant, elle changeait de couleurs d'un coup)
      if (cv.getContext) { const e = encode(me, d); if (f !== devant) return; await e; if (S !== me) return; }
      if (f === devant) { const c = await palette(d.src); if (S === me) teintes(el.querySelector('.aa-stage'), c); }
    }));
    if (S !== me) return;
    glFond(me); await image(); await image(); if (S !== me) return; // la nébuleuse est dessinée avant de s'ouvrir
    run(me);
  }
  /* Annonce : l'écran s'ouvre dès le toucher, puis le tri des photos peut trouver le dos ou un recto plus net (24/12/2026). La
     face est changée pendant que la carte la cache ; si c'est elle qu'on regarde, la carte se retourne d'abord. */
  async function suite(me, o) {
    const N = o.faces || {}, cote = () => Math.round(me.ang / 180) % 2 ? 'verso' : 'recto';
        for (const f of cote() === 'recto' ? ['verso', 'recto'] : ['recto', 'verso']) { // la face cachée d'abord
      const a = me.faces[f], n = N[f]; if (S !== me) return; if (!n && !a) continue;
      if (n && a && a.img === n.img) { Object.assign(a, { L: okL(n.L) ? n.L : a.L, lr: n.lr, tb: n.tb }); continue; }
      const d = n && { img: n.img, L: okL(n.L) ? n.L : null, lr: n.lr, tb: n.tb };
      me.suite = true; while (S === me && (me.anim || me.occupe)) await wait(40); // la mesure en cours se termine d'abord
      if (S !== me) return; if (me.vues) delete me.vues[f];
      if (d) { const cv = d.L ? await cropToile(d.img, d.L) : d.img; if (S !== me) return; if (cv && cv.getContext) { d.cv = cv; await encode(me, d); } else d.src = cv || d.img; if (S !== me) return; }
      if (a && cote() === f) { await goTo(me, f === 'recto' ? 'verso' : 'recto', 0, 900); if (S !== me) return; }
      const box = me.el.querySelector(`.aa-face[data-f="${f}"]`); if (!d) { delete me.faces[f]; box.innerHTML = dosType(me.cle); continue; }
      box.innerHTML = '<div class="aa-spec"></div><div class="aa-rake"></div>'; if (d.cv) box.prepend(d.cv); else { const im = new Image(); im.alt = ''; im.draggable = false; im.src = d.src; box.prepend(im); }
      if (a && a.url) URL.revokeObjectURL(a.url); me.faces[f] = d;
    }
    me.devant = me.faces[o.devant] ? o.devant : Object.keys(me.faces)[0]; if (!me.devant) { fermer(); return; }
    const v = me.el.querySelector('[data-s="centrage"] .v'), d = me.faces[me.devant]; if (v && d.L) { const x = partsDe(d, me.devant)[0]; v.textContent = `${x}/${100 - x}`; }
    me.pre = false;
  }
  // Dans la page : l'écran suit le cadre de la photo (fenêtre redimensionnée, page qui change)
  function placeIci(me) { if (!me.ici.isConnected) me.ici = document.querySelector('.av-hero') || me.ici; if (!me.el || !me.ici.isConnected) return; const r = me.ici.getBoundingClientRect(), c = getComputedStyle(me.ici, '::before'); Object.assign(me.el.style, { left: r.left + scrollX + parseFloat(c.left) + 'px', top: r.top + scrollY + parseFloat(c.top) + 'px', width: c.width, height: c.height }); }
  window.addEventListener('resize', () => { if (!S || !S.ici) return; if (innerWidth < 900) fermer(); else placeIci(S); });
  window.addEventListener('hashchange', () => { if (S && S.ici && !location.hash.startsWith('#/annonce')) fermer(); });
  // Résultat affiché à côté : toucher une face ou les traits rend la photo de la page
  document.addEventListener('click', e => { if (!S || !S.ici || !S.pret) return; const b = e.target.closest && e.target.closest('[data-av-face], [data-av-ajuster], [data-en-chk]'); if (!b) return;
    // La page se dessine d'abord sous l'écran (sans son propre retournement), puis la carte y rentre
    const me = S; me.vers = b.dataset.avFace || me.vers; setTimeout(() => image().then(() => { if (S !== me) return; placeIci(me); me.ici.getAnimations({ subtree: true }).forEach(x => { try { x.finish(); } catch (e2) { /* animation sans fin */ } }); image().then(() => { if (S === me) fermer(); }); }), 0); }, true);
  const image = () => new Promise(r => { let ok = false; const go = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 200); });
  // La photo encodée (couleurs de la nébuleuse, loupe, fin à deux faces), sans bloquer la page
  const encode = (me, d) => new Promise(ok => {
    try { d.cv.toBlob(b => { if (b && S === me) d.src = d.url = URL.createObjectURL(b); else d.src = d.img; ok(); }, 'image/webp', 0.9); } catch (e) { d.src = d.img; ok(); }
  });

  /* ---------- Le départ (23/12/2026, Jérémie : « on voit la carte partir en analyse, sans impression de faux raccord ») ----------
     La carte qu'on voit sur la page est celle qui part : l'écran d'attente se pose par-dessus sans rien montrer, sa carte 3D
     exactement sur la photo de la page. Elle se décolle, vole jusqu'à sa place, et la nébuleuse s'ouvre derrière elle. Si l'autre
     face est aussi à l'écran, elle vient se ranger derrière : les deux photos deviennent la même carte. Tout est en
     transform et opacity (fluide même si la page calcule) ; aucun voile, aucun cadre vide. */
  // Où est la carte sur la page : { x, y } son centre, sa largeur, son angle, et ce qu'il faut effacer dessous
  function surPage(d, f) {
    const urls = [d.img]; try { if (typeof ctrSrc === 'function') urls.push(ctrSrc(d.img)); } catch (e) { /* la photo telle quelle */ }
    const l = [];
    document.querySelectorAll('#app img').forEach(e => {
      if (!urls.includes(e.currentSrc) && !urls.includes(e.src)) return;
      const r = e.getBoundingClientRect(); if (r.width < 24 || getComputedStyle(e).visibility === 'hidden') return;
      const L = d.L || [0, 0, 0, 100, 0, 0, 0, 100], x0 = r.left + r.width * L[0] / 100, x1 = r.left + r.width * L[3] / 100, y0 = r.top + r.height * L[4] / 100, y1 = r.top + r.height * L[7] / 100;
      l.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, a: 0, el: e });
    });
    // Vignettes du Scanner : la photo d'origine, la carte y est dans son contour (parfois de biais)
    document.querySelectorAll(`#app [data-scdrop="${f}"] svg.scn-cont`).forEach(e => {
      const p = e.querySelector('path'), m = p && p.getScreenCTM(), n = m && ((p.dataset.coins || '').match(/-?[\d.]+/g) || []).map(Number); if (!n || n.length !== 8) return;
      const P = [0, 2, 4, 6].map(i => [n[i] * m.a + n[i + 1] * m.c + m.e, n[i] * m.b + n[i + 1] * m.d + m.f]), D = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
      const w = (D(0, 1) + D(3, 2)) / 2; if (w < 24) return;
      l.push({ x: P.reduce((t, q) => t + q[0], 0) / 4, y: P.reduce((t, q) => t + q[1], 0) / 4, w, h: (D(0, 3) + D(1, 2)) / 2, a: Math.atan2(P[1][1] - P[0][1] + P[2][1] - P[3][1], P[1][0] - P[0][0] + P[2][0] - P[3][0]) * 180 / Math.PI, el: e });
    });
    // Page de l'analyse sur ordinateur : la carte 3D de la vitrine, si c'est cette face qu'on voit
    if (V && V.el.isConnected && V.faces[f] && V.faces[f].img === d.img && (Math.round(V.ang / 180) % 2 ? 'verso' : 'recto') === f) {
      const e = V.el.querySelector('.aa-cw'), r = e.getBoundingClientRect(); if (r.width > 24) l.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, a: 0, el: e });
    }
    const vu = o => o.y + o.h / 2 > 20 && o.y - o.h / 2 < innerHeight - 20 && o.x + o.w / 2 > 0 && o.x - o.w / 2 < innerWidth;
    l.forEach(o => { o.vu = vu(o); });
    return l.sort((a, b) => b.vu - a.vu || b.w - a.w)[0] || null;
  }
  async function depart(me) {
    const el = me.el, cw = el.querySelector('.aa-cw'), bg = el.querySelector('.aa-bg'), st = el.querySelector('.aa-stage'), autre = me.devant === 'recto' ? 'verso' : 'recto';
    const pd = surPage(me.faces[me.devant], me.devant), pa = me.faces[autre] ? surPage(me.faces[autre], autre) : null;
    // La carte part de la face qu'on regarde ; si c'est l'autre (traits du verso tout juste validés), elle se retourne en vol
    const tourne = !!(pa && pa.vu && !(pd && pd.vu)), R = cw.getBoundingClientRect(), B = st.getBoundingClientRect(), cx = R.left + R.width / 2, cy = R.top + R.height / 2;
    const o = tourne ? pa : pd || { x: innerWidth / 2, y: innerHeight + 140, w: R.width * .8, h: R.height * .8, a: 0 }; // carte absente de la page : elle monte du bas
    // Défilée plus haut ou plus bas que l'écran : elle part juste du bord
    const y = Math.max(-o.h / 2 - 8, Math.min(innerHeight + o.h / 2 + 8, o.y)), k = o.w / R.width, LEVE = o.vu ? 170 : 0, D = 820, T = LEVE + D, EZ = 'cubic-bezier(.45,.05,.15,1)';
    const pose = (q, qy, z) => `translate(${q.x - cx}px,${qy - cy}px) rotate(${q.a}deg) scale(${z})`, an = (e, kf, opt) => e.animate(kf, Object.assign({ fill: 'both' }, opt));
    const suite = [an(cw, [{ transform: pose(o, y, k), easing: 'ease-out' }, { transform: pose(o, y, k * (LEVE ? 1.06 : 1)), offset: LEVE / T, easing: EZ }, { transform: 'translate(0px,0px) rotate(0deg) scale(1)' }], { duration: T })];
    // La nébuleuse naît cachée derrière la carte et s'ouvre avec elle
    const s0 = Math.min(o.w * .9 / B.width, o.h * .9 / B.height), petit = `translate(${o.x - B.left - B.width / 2}px,${y - B.top - B.height / 2}px) scale(${s0})`;
    suite.push(an(bg, [{ transform: petit, easing: 'linear' }, { transform: petit, offset: LEVE / T, easing: EZ }, { transform: 'translate(0px,0px) scale(1)' }], { duration: T }));
    // L'autre face vient se ranger derrière la première
    let c2 = null;
    if (!tourne && pa && pa.vu && pd && pd.vu) {
      const d = me.faces[autre]; let im; if (d.cv) { im = document.createElement('canvas'); im.width = d.cv.width; im.height = d.cv.height; im.getContext('2d').drawImage(d.cv, 0, 0); } else { im = new Image(); im.src = d.src; }
      c2 = document.createElement('div'); c2.className = 'aa-cw'; c2.innerHTML = '<div class="aa-face"></div>'; c2.firstChild.append(im); st.insertBefore(c2, cw);
      const k2 = pa.w / R.width; suite.push(an(c2, [{ transform: pose(pa, pa.y, k2), easing: 'ease-out' }, { transform: pose(pa, pa.y, k2 * 1.06), offset: LEVE / T, easing: EZ }, { transform: 'translate(0px,0px) rotate(0deg) scale(.95)', offset: .9 }, { transform: 'translate(0px,0px) rotate(0deg) scale(.95)' }], { duration: T }));
    }
    // Le reste de la page s'efface sous la carte ; le titre et la frise de l'attente arrivent quand la carte se pose
    an(el.querySelector('.aa-fond'), [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: LEVE * .6, easing: 'ease' });
    const base = me.devant === 'recto' ? 0 : 180; me.ang = base;
    if (tourne) { me.ang = base - 180; me.anim = { from: base - 180, to: base, t: performance.now() + LEVE, ms: D, r() {}, v0: 0 }; }
    el.querySelector('.aa-card').style.transform = `rotateY(${me.ang}deg)`; // tout de suite la bonne face
    el.classList.add('part');
    // Sous la carte, la photo de la page s'efface pendant qu'elle se décolle : jamais deux fois la même carte
    const caches = [o, c2 && pa].filter(q => q && q.el).map(q => an(q.el, [{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(1, LEVE) }));
    [['.aa-head', T - 320], ['.aa-status', T - 60], ['.aa-nebb', T - 60], ['.aa-foot', T - 60]].forEach(([q, delay]) => an(el.querySelector(q), [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay, easing: 'ease', fill: 'backwards' }));
    an(el.querySelector('.aa-shadow'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: T - 200, fill: 'backwards' });
    me.nettoie = () => { me.nettoie = null; caches.forEach(a => a.cancel()); if (c2) c2.remove(); };
    await Promise.race([Promise.all(suite.map(a => a.finished.catch(() => {}))), wait(T + 600)]);
    if (S !== me) return;
    el.classList.remove('vol', 'part'); suite.forEach(a => a.cancel()); if (me.nettoie) me.nettoie();
  }
  // Les calculs lourds (préparation des photos, page suivante) attendent que la carte soit posée
  const parti = () => S ? S.parti : Promise.resolve();

  const $$ = (me, s) => [...me.el.querySelectorAll(s)];
  const say = (me, t) => { const s = me.el.querySelector('.aa-what'); if (s) s.textContent = t; };
  // Case en cours = rond qui tourne ; case finie = coche (verte pour le centrage, déjà mesuré ; les autres passent au vert à la réponse)
  const STEPS = ['centrage', 'coins', 'bords', 'surface'];
  const step = (me, k) => {
    $$(me, '.aa-st').forEach(e => {
      const ic = e.querySelector('.ic');
      if (e.dataset.s === k) { e.classList.add('now'); ic.textContent = ''; }
      else if (e.classList.contains('now')) { e.classList.remove('now'); e.classList.add(e.dataset.s === 'centrage' ? 'ok' : 'vu'); ic.textContent = '✓'; }
    });
    const st = me.el.querySelector('.aa-steps'); if (st && STEPS.includes(k)) st.style.setProperty('--aa-k', STEPS.indexOf(k) / 3); // le trait avance jusqu'à l'étape en cours
  };
  const live = me => S === me && !me.done;

  // Se tourner face à une face (en faisant un tour en route), en douceur
  // Un mouvement qui en remplace un autre part de la vitesse qu'avait la carte (17/12/2026 : avant, il repartait de zéro en
  // plein élan, d'où un à-coup) ; s'il reste de l'élan, la carte va au moins assez loin pour freiner sans revenir en arrière.
  const goTo = (me, f, turns, ms) => new Promise(r => {
    const base = f === 'recto' ? 0 : 180, v = calm() ? 0 : me.vel || 0, min = me.ang + Math.max(0, v) * ms / 1000 / 3;
    const to = base + Math.ceil((min - base) / 360 + turns) * 360; if (me.anim) me.anim.r();
    me.anim = { from: me.ang, to, t: performance.now(), ms: calm() ? 1 : ms, r, v0: Math.max(0, v) * ms / 1000 };
  });
  function rect(me) { const r = me.el.querySelector('.aa-cw').getBoundingClientRect(), s = me.el.querySelector('.aa-stage').getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }
  function mk(me, cls, css) { const e = document.createElement('div'); e.className = cls; Object.assign(e.style, css); me.el.querySelector('.aa-mes').appendChild(e); return e; }

  async function rake(me, f) { const r = me.el.querySelector(`.aa-face[data-f="${f}"] .aa-rake`); if (!r) return; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); await wait(1900); }
  // Taille réelle de la carte du jeu choisi (63 × 88 mm par défaut), pour donner chaque marge en millimètres
  const cardMM = () => { const m = String((typeof GI === 'object' && GI && GI.size) || '').match(/([\d,.]+)\s*×\s*([\d,.]+)/); return m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : [63, 88]; };
  const mm = v => (Math.round(v * 10) / 10).toLocaleString(typeof UI === 'string' ? UI : 'fr', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mm';
  async function measure(me, f) {
    const d = me.faces[f]; if (!d.L) return;
    step(me, 'centrage'); const R = rect(me), L = onCard(d.L), X = v => R.x + R.w * v / 100, Y = v => R.y + R.h * v / 100, px = n => n + 'px';
    const [lr, tb] = partsDe(d, f), [W, H] = cardMM();
    // Le cadre intérieur, tracé sur la carte
    const frame = mk(me, 'aa-frame', { left: px(X(L[1])), top: px(Y(L[5])), width: px(X(L[2]) - X(L[1])), height: px(Y(L[6]) - Y(L[5])) });
    const all = [frame];
    // Après chaque attente, l'analyse a pu finir entre-temps : on n'écrit plus rien (18/12/2026 : « Marge du bas : 5,8 mm » venait
    // parfois remplacer « 3 défauts à vérifier » sous la carte, la réponse étant arrivée pendant les 40 ms d'attente d'une mesure)
    await wait(60); if (!live(me)) { frame.remove(); return; }
    frame.classList.add('on'); say(me, tx(f === 'verso' ? 'Cadre de l’arrière repéré' : 'Cadre de l’avant repéré')); await wait(650);
    // Puis chaque marge : la bande, la cote d'un bord à l'autre et sa mesure
    const cy = R.y + R.h * .5, cx = R.x + R.w * .5, side = [
      ['Marge gauche', W * (L[1] - L[0]) / 100, 'h', X(L[0]), X(L[1]), cy - R.h * .18, { left: px(R.x - 12), top: px(cy - R.h * .18), transform: 'translate(-100%,-50%)' }],
      ['Marge droite', W * (L[3] - L[2]) / 100, 'h', X(L[2]), X(L[3]), cy - R.h * .18, { left: px(R.x + R.w + 12), top: px(cy - R.h * .18), transform: 'translateY(-50%)' }],
      ['Marge du haut', H * (L[5] - L[4]) / 100, 'v', Y(L[4]), Y(L[5]), cx + R.w * .22, { left: px(cx + R.w * .22), top: px(R.y - 12), transform: 'translate(-50%,-100%)' }],
      ['Marge du bas', H * (L[7] - L[6]) / 100, 'v', Y(L[6]), Y(L[7]), cx + R.w * .22, { left: px(cx + R.w * .22), top: px(R.y + R.h + 12), transform: 'translateX(-50%)' }]];
    for (const [t, v, o, a0, a1, at, tag] of side) {
      if (!live(me)) break;
      const band = o === 'h' ? mk(me, 'aa-band', { left: px(a0), width: px(a1 - a0), top: px(R.y), height: px(R.h) }) : mk(me, 'aa-band', { top: px(a0), height: px(a1 - a0), left: px(R.x), width: px(R.w) });
      const dim = o === 'h' ? mk(me, 'aa-dim h', { left: px(a0), width: px(Math.max(2, a1 - a0)), top: px(at) }) : mk(me, 'aa-dim v', { top: px(a0), height: px(Math.max(2, a1 - a0)), left: px(at) });
      const lead = o === 'h' ? mk(me, 'aa-lead h', a0 < cx ? { left: px(R.x - 12), width: px(a0 - R.x + 12), top: px(at) } : { left: px(a1), width: px(R.x + R.w + 12 - a1), top: px(at) })
        : mk(me, 'aa-lead v', a0 < cy ? { top: px(R.y - 12), height: px(a0 - R.y + 12), left: px(at) } : { top: px(a1), height: px(R.y + R.h + 12 - a1), left: px(at) });
      const chip = mk(me, 'aa-tag', tag); chip.innerHTML = `<b>${mm(v)}</b>`;
      all.push(band, dim, lead, chip); await wait(40); if (!live(me)) break;
      [band, dim, lead, chip].forEach(e => e.classList.add('on')); say(me, tx(t) + ' : ' + mm(v)); await wait(620);
      band.classList.remove('on');
    }
    if (!live(me)) { all.forEach(p => p.remove()); return; }
    say(me, tx(f === 'verso' ? 'Centrage de l’arrière : {0} et {1}' : 'Centrage de l’avant : {0} et {1}', `${lr}/${100 - lr}`, `${tb}/${100 - tb}`));
    await wait(1300); all.forEach(p => p.classList.remove('on')); await wait(350); all.forEach(p => p.remove());
  }
  // La loupe grossit la vraie photo à l'endroit regardé
  const COINS = [[6.5, 5, 'Coin haut gauche'], [93.5, 5, 'Coin haut droit'], [93.5, 95, 'Coin bas droit'], [6.5, 95, 'Coin bas gauche']];
  const BORDS = [[50, 4.5, 'Bord du haut'], [95.5, 50, 'Bord droit'], [50, 95.5, 'Bord du bas'], [4.5, 50, 'Bord gauche']];
  async function loupe(me, f, spots, k) {
    const d = me.faces[f]; if (!d.src) return;
    // Audit des animations (13/12/2026) : la loupe et la photo grossie se déplacent par translate (fluide même pendant les calculs),
    // plus par left/top/background-position que le téléphone recalcule à chaque image
    step(me, k); const R = rect(me), Z = 3.2;
    const lp = mk(me, 'aa-loupe', { left: '0px', top: '0px' }), im = document.createElement('div'); im.className = 'aa-loupe-i';
    Object.assign(im.style, { backgroundImage: `url("${d.src}")`, width: R.w * Z + 'px', height: R.h * Z + 'px' }); lp.prepend(im);
    const pos = (x, y) => { lp.style.translate = `${R.x + R.w * x / 100}px ${R.y + R.h * y / 100}px`; im.style.translate = `${-(R.w * Z * x / 100 - 46)}px ${-(R.h * Z * y / 100 - 46)}px`; };
    pos(spots[0][0], spots[0][1]); void lp.offsetWidth;
    for (const [x, y, t] of spots) { if (!live(me)) break; pos(x, y); lp.classList.add('on'); say(me, tx(t)); await wait(950); }
    lp.classList.remove('on'); await wait(300); lp.remove();
  }
  async function inspect(me, f) {
    await goTo(me, f, 1, 1700); if (!live(me)) return; me.sway = 3;
    if (!(me.vues || {})[f]) await measure(me, f); if (!live(me)) return;
    await loupe(me, f, COINS, 'coins'); if (!live(me)) return;
    await loupe(me, f, BORDS, 'bords'); if (!live(me)) return;
    step(me, 'surface'); say(me, tx(f === 'verso' ? 'Lumière rasante sur l’arrière' : 'Lumière rasante sur l’avant')); await rake(me, f); if (!live(me)) return;
    say(me, tx(f === 'verso' ? 'Surface de l’arrière, sous un autre angle' : 'Surface de l’avant, sous un autre angle')); await rake(me, f);
  }

  async function run(me) {
    const el = me.el, card = el.querySelector('.aa-card'), time = el.querySelector('.aa-time'), shadow = el.querySelector('.aa-shadow');
    let last = performance.now();
    const loop = now => {
      if (S !== me) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      const a0 = me.ang;
      if (me.anim) { const a = me.anim, p = Math.max(0, Math.min(1, (now - a.t) / a.ms)), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        me.ang = a.v0 ? a.from + a.v0 * (p * p * p - 2 * p * p + p) + (a.to - a.from) * (3 * p * p - 2 * p * p * p) : a.from + (a.to - a.from) * e; // élan gardé : courbe d'Hermite
        if (p >= 1) { me.anim = null; a.r(); } }
      if (dt > 0) me.vel = (me.ang - a0) / dt;
      // Le balancement s'installe et s'éteint en douceur (17/12/2026, Jérémie : un à-coup à la fin : il passait de 3° à 0 d'un coup)
      me.swc = (me.swc || 0) + ((calm() ? 0 : me.sway || 0) - (me.swc || 0)) * Math.min(1, dt * 2.5);
      const sw = Math.sin(now / 900) * me.swc, A = me.ang + sw, rad = A * Math.PI / 180;
      card.style.transform = `rotateY(${A}deg)`;
      el.querySelectorAll('.aa-spec').forEach(s => { s.style.backgroundPosition = `${50 + Math.sin(rad) * 60}% 0`; });
      shadow.style.transform = `scaleX(${.35 + .65 * Math.abs(Math.cos(rad))})`;
      if (!me.done) { const s = Math.floor((now - me.t0) / 1000); time.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    // Arrivée : la carte quitte la page et vole jusqu'ici (depart) ; puis la lumière passe dessus, le temps que l'analyse se lance
    if (el.classList.contains('vol')) await depart(me);
    if (S !== me) return; me.partir();
    const tp = performance.now(); rake(me, me.devant); await wait(700);
    // Annonce : pendant le tri des photos, le centrage déjà posé est montré face par face ; coins, bords et surface attendent les bonnes photos
    if (me.hors) {
      const tri = () => S === me && me.pre && !me.suite, autre = f => f === 'recto' ? 'verso' : 'recto'; let f = me.devant; me.vues = {}; me.occupe = true;
      while (tri()) {
        me.sway = 3; if (!me.vues[f] && me.faces[f].L) { me.vues[f] = true; await measure(me, f); } else { rake(me, f); await wait(1600); }
        if (!tri()) break; say(me, tx('Lecture des photos…')); if (me.faces[autre(f)]) { f = autre(f); await goTo(me, f, 0, 1300); }
      }
      me.occupe = false; while (S === me && me.pre) await wait(60);
    } else while (S === me && me.pre && performance.now() - tp < 4000) await wait(60);
    while (live(me)) for (const f of [me.devant, me.devant === 'recto' ? 'verso' : 'recto']) { if (!live(me)) break; if (me.faces[f]) await inspect(me, f); }
  }

  // Défauts à pointer : zones renvoyées par l'IA (en % de la photo), rapportées à la carte recadrée
  const CRIT = { coins: 'Coins', bords: 'Bords', surface: 'Surface' };
  function pins(face, r, tous) {
    const j = r && r.j; if (!j || j.visible === false || !Array.isArray(j.zones)) return [];
    const L = face.L, lang = typeof UI === 'string' ? UI : 'fr', court = ((j.courts || {})[lang]) || {};
    // 4 au plus par face, pris tour à tour dans Coins, Bords, Surface pour que chaque critère ait le sien
    const zs = j.zones.filter(z => z && typeof z === 'object'), ord = [];
    for (let i = 0; ord.length < zs.length && i < zs.length; i++) ['coins', 'bords', 'surface', ''].forEach(k => { const l = zs.filter(z => (['coins', 'bords', 'surface'].includes(String(z.critere).toLowerCase()) ? String(z.critere).toLowerCase() : '') === k); if (l[i]) ord.push(l[i]); });
    return ord.map(z => {
      let x = +z.x, y = +z.y; if (!z || !isFinite(x) || !isFinite(y)) return null;
      if (L) { x = (x - L[0]) / (L[3] - L[0]) * 100; y = (y - L[4]) / (L[7] - L[4]) * 100; }
      if (x < -3 || x > 103 || y < -3 || y > 103) return null;
      const k = String(z.critere || '').toLowerCase();
      const q = z.quoi && typeof z.quoi === 'object' ? (z.quoi[lang] || z.quoi.fr) : (typeof z.quoi === 'string' ? z.quoi : '');
      return { o: z, x: Math.max(2, Math.min(98, x)), y: Math.max(2, Math.min(98, y)), k: CRIT[k] ? k : '', ty: z.type || '', t: tx(CRIT[k] || 'Défaut'), c: typeof q === 'string' && q ? q : (typeof court[k] === 'string' ? court[k] : '') };
    }).filter(Boolean).slice(0, tous ? 99 : 4);
  }

  async function fin(img, r) {
    const me = S; if (!me || me.done) return;
    while (S === me && me.suite && me.pre) await wait(60); if (S !== me || me.done) return; // une photo est en train d'être changée
    const f = Object.keys(me.faces).find(k => me.faces[k].img === img); if (!f) return;
    me.res[f] = r; if (Object.keys(me.res).length < Object.keys(me.faces).length) return;
    // Une face sans réponse utilisable (erreur, photo floue) : on referme, le message s'affiche sur la page
    if (Object.values(me.res).some(x => !x || x.err || !x.j || x.j.visible === false)) { fermer(true); return; }
    // Les mêmes défauts que le résultat : un trait vu au même endroit des deux côtés est un pli (CallItIA.deuxFaces)
    if (window.CallItIA && CallItIA.deuxFaces) CallItIA.deuxFaces(Object.keys(me.res).map(k => ({ face: k, j: me.res[k].j, L: me.res[k].L || me.faces[k].L }))).forEach(x => { me.res[x.face] = Object.assign({}, me.res[x.face], { j: x.j }); });
    // Fin sans à-coup (17/12/2026) : le balancement s'éteint, la loupe et les mesures s'effacent en fondu, le dernier
    // mouvement part de l'élan de la carte (avant, il repartait de zéro en plein tour), puis la carte se pose face visible.
    me.done = true; me.sway = 0; step(me, null);
    const vieux = $$(me, '.aa-mes > *'); vieux.forEach(e => e.classList.remove('on')); setTimeout(() => vieux.forEach(e => e.remove()), 450);
    const base = me.devant === 'recto' ? 0 : 180, face = !me.anim && Math.abs(me.vel || 0) < 1 && Math.abs(((me.ang - base) % 360 + 540) % 360 - 180) < 1;
    if (!face) { await goTo(me, me.devant, 0, 1300); if (S !== me) return; }
    const el = me.el; el.classList.add('fin'); el.querySelector('.aa-tt').textContent = tx('Analyse terminée');
    $$(me, '.aa-st').forEach(e => { e.classList.remove('now', 'vu'); e.classList.add('ok'); e.querySelector('.ic').textContent = '✓'; });
    { const st = el.querySelector('.aa-steps'); if (st) st.style.setProperty('--aa-k', 1); }
    // Le même nombre que « Vérifier les défauts » (tous les défauts repérés, recto + verso), et combien sont montrés ici
    // (17/12/2026, Jérémie : « 8 points à regarder » pour 4 cercles, puis 16 défauts à vérifier).
    const vu = pins(me.faces[me.devant], me.res[me.devant]).length, n = Object.values(me.res).reduce((a, r) => a + (r && r.j && Array.isArray(r.j.zones) ? r.j.zones.length : 0), 0);
    /* Recto et verso photographiés (20/12/2026, Jérémie : « bizarre que tous les défauts soient en haut à droite », « tous les
       noter direct et dire combien au recto et au verso ») : la carte se range à gauche, l'autre face apparaît à droite, et tous
       les défauts des deux faces sont numérotés. Une seule face photographiée : rien ne change. */
    const autre = me.devant === 'recto' ? 'verso' : 'recto', pa = me.faces[autre] && me.res[autre] ? pins(me.faces[autre], me.res[autre], true) : null;
    const pt = !me.hors && typeof ctrPetite === 'function' ? Object.keys(me.res).filter(f => me.res[f] && ctrPetite(f)) : []; // 22/12/2026 : photo trop petite, dit ici aussi
    if (pa && n > 0) {
      const pd = pins(me.faces[me.devant], me.res[me.devant], true), nz = f => { const r = me.res[f]; return r && r.j && Array.isArray(r.j.zones) ? r.j.zones.length : 0; };
      // 22/12/2026 : un endroit abîmé vu des deux côtés n'est compté qu'une fois dans le total (CallItDefauts.comptes)
      const cp = (() => { try { return !me.hors && window.CallItDefauts && CallItDefauts.comptes && typeof ctrIaFaces === 'function' ? CallItDefauts.comptes(ctrIaFaces(true)) : null; } catch (er) { return null; } })(), n1 = cp && cp.doubles && cp.n + cp.doubles === n ? cp.n : n;
      say(me, (n1 === 1 ? tx('{0} défaut à vérifier', 1) : tx('{0} défauts à vérifier', n1)) + (n1 < n ? ', ' : ' · ') + (n1 < n ? tx(n - n1 > 1 ? 'dont {0} visibles des deux côtés' : 'dont {0} visible des deux côtés', n - n1) : tx('{0} à l’avant, {1} à l’arrière', nz('recto'), nz('verso'))) + (pt.length ? ' · ' + tx(pt.length > 1 ? 'Photos trop petites pour voir les petits défauts' : pt[0] === 'verso' ? 'Photo de l’arrière trop petite pour voir les petits défauts' : 'Photo de l’avant trop petite pour voir les petits défauts') : ''));
      await duo(me, autre, pd, pa);
    } else {
    say(me, n === 0 ? tx('Rien de visible sur ces photos') : (n === 1 ? tx('{0} défaut à vérifier', 1) : tx('{0} défauts à vérifier', n)) + (vu && vu < n ? ' · ' + tx('{0} montrés ici', vu) : ''));
    await bulles(me, pins(me.faces[me.devant], me.res[me.devant]));
    }
    if (me.ici) { if (S === me) { me.pret = true; document.body.classList.remove('aa-la'); if (me.apres) { const fn = me.apres; me.apres = null; fn(); placeIci(me); } } return; } // le résultat arrive à côté, sans bouton
    const go = el.querySelector('.aa-go'); if (go) go.focus({ preventScroll: true });
  }
  /* Bulles des défauts (17/12/2026, Jérémie : « Surface », « Bords »… empilées les unes sur les autres, illisibles).
     Une bulle par critère (ses repères reliés par un trait fin), rangée à gauche ou à droite de la table : jamais sur une autre
     bulle, jamais sur un repère, entre le haut de la table et le texte du bas. Les textes sont ceux de l'analyse, tels quels. */
  // Fin à deux faces : le recto à gauche, le verso à droite, tous les repères numérotés à la suite, une seule liste dessous
  // Une annonce : les numéros viennent du compte rendu (annonce-etat.js), et un repère touché ouvre son gros plan
  function annote(me, pts) {
    const AE = window.CallItAnnonceEtat; if (!me.hors || !AE || !AE.numeros) return;
    const M = AE.numeros(['recto', 'verso'].filter(f => me.res[f] && me.res[f].j).map(f => ({ face: f, L: me.faces[f].L, j: me.res[f].j })));
    pts.forEach(p => { const m = M.get(p.z.o); if (m) { p.n = m.n; p.rg = m.i; } });
  }
  const touche = (me, e, p) => { if (!me.hors || p.rg == null) return; e.dataset.k = e.dataset.aeZoom = p.z.k; e.dataset.i = p.rg; e.setAttribute('role', 'button'); };
  async function duo(me, autre, zd, za) {
    const el = me.el, st = el.querySelector('.aa-stage'), cw = el.querySelector('.aa-cw'), sh = el.querySelector('.aa-shadow');
    const foot0 = el.querySelector('.aa-foot'), W = st.clientWidth, H = st.clientHeight, fh = foot0 ? foot0.offsetHeight - 22 : 120, k = Math.max(.7, Math.min(1, (W - 60) / 344, (H - fh - 56 - 84) / 240)), haut = Math.max(50, Math.round(44 + (H - fh - 44 - (240 * k + 84)) / 2)), dx = (172 * k + 20) / 2, sx = me.devant === 'recto' ? -dx : dx, y0 = Math.round(H * .41), dy = haut + 120 * k - y0;
    const src = me.faces[autre].src || me.faces[autre].img, c2 = document.createElement('div'); c2.className = 'aa-cw aa-cw2';
    c2.innerHTML = '<div class="aa-face"><img alt=""></div>'; c2.querySelector('img').src = src;
    for (const c of [cw, c2]) c.style.top = y0 + 'px'; // en px : la scène peut grandir ensuite sans déplacer les cartes
    c2.style.opacity = 0; c2.style.transform = `translate(${-sx}px,${dy}px) scale(${k * .94})`; st.insertBefore(c2, cw.nextSibling);
    if (sh) { sh.style.transition = 'opacity .3s'; sh.style.opacity = 0; }
    await wait(30); if (S !== me) return;
    cw.style.transition = c2.style.transition = calm() ? 'none' : 'transform .7s cubic-bezier(.3,.7,.2,1), opacity .45s .2s'; // sans animation, les repères se posaient sur la place d'avant (23/12/2026)
    cw.style.transform = `translate(${sx}px,${dy}px) scale(${k})`; c2.style.transform = `translate(${-sx}px,${dy}px) scale(${k})`; c2.style.opacity = 1;
    await wait(calm() ? 60 : 760); if (S !== me) return;
    const s0 = st.getBoundingClientRect(), R = c => { const r = c.getBoundingClientRect(); return { x: r.left - s0.left, y: r.top - s0.top, w: r.width, h: r.height }; };
    // Numéros rangés par catégorie (Coins, puis Bords, puis Surface), recto d'abord : chaque colonne a des numéros qui se suivent
    const g = me.devant === 'recto' ? [[cw, zd], [c2, za]] : [[c2, za], [cw, zd]], pts = [], rang = z => { const i = ['coins', 'bords', 'surface'].indexOf(z.k); return i < 0 ? 3 : i; }; let bas = 0;
    g.forEach(([c, zs], f) => { const r = R(c); bas = Math.max(bas, r.y + r.h); pts.push(...zs.map(z => ({ f, x: r.x + r.w * z.x / 100, y: r.y + r.h * z.y / 100, z }))); });
    pts.sort((a, b) => rang(a.z) - rang(b.z) || a.f - b.f || a.y - b.y || a.x - b.x);
    /* 22/12/2026 (Jérémie : « ça devrait pas reprendre le même numéro pour le 8 et le 13 ? ») : un coin ou un morceau de bord
       vu au recto et au verso (en miroir, à 15 % près) porte le même numéro sur les deux faces ; les autres se suivent. */
    { const pris = new Set(); const lie = p => p.z.k === 'coins' || p.z.k === 'bords' || (p.z.k === 'surface' && p.z.ty === 'pli'); pts.filter(p => p.f === 1 && lie(p)).forEach(v => { const m = pts.filter(r => r.f === 0 && lie(r) && r.z.k === v.z.k && !pris.has(r)).map(r => ({ r, d: Math.max(Math.abs(100 - v.z.x - r.z.x), Math.abs(v.z.y - r.z.y)) })).filter(o => o.d <= 15).sort((a, b) => a.d - b.d)[0]; if (m) { pris.add(m.r); v.jum = m.r; } });
      let m = 0; pts.forEach(p => { if (!p.jum) p.n = ++m; }); pts.forEach(p => { if (p.jum) p.n = p.jum.n; }); }
    annote(me, pts); // une annonce : les numéros du compte rendu
    if (me.hors) g.forEach(([c], f) => { const r = R(c), d = me.faces[f ? 'verso' : 'recto'], m = d && window.CallItAnnonceEtat && CallItAnnonceEtat.marges ? CallItAnnonceEtat.marges(d, f ? 'verso' : 'recto', true) : ''; if (m) mk(me, 'ae-mg', { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }).innerHTML = m; });
    pts.forEach((p, i) => { for (const q of pts.slice(0, i)) { const ex = p.x - q.x, ey = p.y - q.y, d = Math.hypot(ex, ey); if (d < 20) { if (d) { p.x += ex / d * (20 - d); p.y += ey / d * (20 - d); } else p.y += 20; } } });
    for (const p of pts) { if (S !== me) return; const e = mk(me, 'aa-pin', { left: p.x + 'px', top: p.y + 'px' }); e.textContent = p.n; touche(me, e, p); await wait(30); e.classList.add('on'); await wait(70); }
    if (S !== me) return;
    // Trois colonnes côte à côte : la catégorie, son nombre, les numéros de ses défauts (le détail est dans le résultat)
    const ul = mk(me, 'aa-liste aa-cats', { left: '50%', top: Math.round(bas + 18) + 'px' });
    const cats = ['coins', 'bords', 'surface'].map(k => ({ k, t: tx(CRIT[k]), l: pts.filter(p => p.z.k === k && !p.jum) })), reste = pts.filter(p => !p.z.k);
    if (reste.length) cats.push({ t: tx('Défaut'), l: reste });
    ul.innerHTML = cats.map(c => `<div class="aa-cat${c.l.length ? '' : ' vide'}" data-k="${c.k || ''}"><b>${esc(c.t)} · ${c.l.length}</b><span>${c.l.map(p => `<i class="aa-n">${p.n}</i>`).join('')}</span></div>`).join('');
    // La liste ne passe pas sous la frise : la scène grandit juste de ce qu'il faut
    const foot = el.querySelector('.aa-foot'), besoin = Math.round(bas + 16 + ul.offsetHeight + (foot ? foot.offsetHeight - 22 : 0));
    if (besoin > H) { st.style.transition = 'height .35s'; st.style.height = besoin + 'px'; }
    await wait(30); ul.classList.add('on');
  }
  async function bulles(me, zs) {
    // 17/12/2026 (Jérémie : bulles par-dessus la carte, traits le long du bord, « t'as fait pire ») : seulement des cercles
    // numérotés sur la carte et, juste dessous, la liste numérotée des défauts. Rien ne cache la carte, aucun trait.
    if (!zs.length) return;
    const R = rect(me);
    const pts = zs.map(z => ({ x: R.x + R.w * z.x / 100, y: R.y + R.h * z.y / 100, z })).sort((a, b) => a.y - b.y || a.x - b.x);
    // deux repères presque l'un sur l'autre sont écartés juste assez pour lire leurs numéros
    /* 22/12/2026 (Jérémie : « ça devrait pas reprendre le même numéro pour le 8 et le 13 ? ») : un coin ou un morceau de bord
       vu au recto et au verso (en miroir, à 15 % près) porte le même numéro sur les deux faces ; les autres se suivent. */
    { const pris = new Set(); const lie = p => p.z.k === 'coins' || p.z.k === 'bords' || (p.z.k === 'surface' && p.z.ty === 'pli'); pts.filter(p => p.f === 1 && lie(p)).forEach(v => { const m = pts.filter(r => r.f === 0 && lie(r) && r.z.k === v.z.k && !pris.has(r)).map(r => ({ r, d: Math.max(Math.abs(100 - v.z.x - r.z.x), Math.abs(v.z.y - r.z.y)) })).filter(o => o.d <= 15).sort((a, b) => a.d - b.d)[0]; if (m) { pris.add(m.r); v.jum = m.r; } });
      let m = 0; pts.forEach(p => { if (!p.jum) p.n = ++m; }); pts.forEach(p => { if (p.jum) p.n = p.jum.n; }); }
    pts.forEach((p, i) => { for (const q of pts.slice(0, i)) { const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (d < 22) { if (d) { p.x += dx / d * (22 - d); p.y += dy / d * (22 - d); } else p.y += 22; } } });
    for (const p of pts) { if (S !== me) return; const e = mk(me, 'aa-pin', { left: p.x + 'px', top: p.y + 'px' }); e.textContent = p.n; touche(me, e, p); await wait(40); e.classList.add('on'); await wait(140); }
    // même critère et même texte : une seule ligne avec les numéros de ses repères
    const grp = []; pts.forEach(p => { const g = grp.find(g => g.t === p.z.t && g.c === p.z.c); if (g) g.n.push(p.n); else grp.push({ t: p.z.t, c: p.z.c, n: [p.n] }); });
    if (S !== me) return;
    const ul = mk(me, 'aa-liste', { left: '50%', top: Math.round(R.y + R.h + 12) + 'px' });
    ul.innerHTML = grp.map(g => `<div class="aa-li">${g.n.map(n => `<i class="aa-n">${n}</i>`).join('')}<b>${esc(g.t)}</b>${g.c ? `<span>${esc(g.c)}</span>` : ''}</div>`).join('');
    await wait(30); ul.classList.add('on');
  }


  // Fond « nébuleuse » dessiné par la carte graphique, aux teintes de l'illustration (--aa-h1..3). Sans WebGL, le dégradé CSS reste.
  // highp quand le téléphone l'a. Le hachage n'utilise plus sin() : sur beaucoup de téléphones, sin() d'un grand nombre est
  // calculé grossièrement et la nébuleuse sortait noire (mediump, 30/11/2026) puis en gros carrés (vus par Jérémie le même
  // jour). Ce hachage-ci (fract et multiplications) donne le même bruit sur ordinateur et sur téléphone.
  const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
float h(vec2 p){ p = mod(p, 289.); vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
uniform vec2 R, W; uniform float T, RI, TR; uniform vec3 C1, C2, C3;
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * n(p); p = p * 2.03 + 3.1; a *= .5; } return v; }
// étoiles : au plus une par case, à un endroit et d'une taille au hasard ; dens règle combien de cases en ont (amas et vides).
// Chaque point regarde les 4 cases les plus proches et le halo s'éteint avant 0,5 case : plus de halo coupé net au bord de sa
// case (les « carrés » autour des grosses étoiles vus par Jérémie sur téléphone le 30/11/2026).
vec3 star1(vec2 id, vec2 f, float sz, float dens){
  float r = h(id), r2 = h(id + 7.3), r3 = h(id + 3.9);
  if (r3 > dens) return vec3(0.);
  vec2 d = f - (vec2(r, r2) - .5) * .9; float rad = (.015 + .09 * pow(h(id + 1.7), 6.)) * sz, l = length(d);
  float tw = .75 + .25 * sin(T * (.3 + r * 1.7) + r2 * 40.) * sin(T * (.17 + r2) + r * 9.);
  float core = smoothstep(rad, 0., l), halo = exp(-dot(d, d) / (rad * rad * 12.)) * .3 * smoothstep(.5, .2, l);
  vec3 tint = mix(vec3(.72, .82, 1.), vec3(1., .86, .68), h(id + 5.5));
  return tint * (core + halo) * tw * (.35 + .65 * h(id + 2.2));
}
vec3 star(vec2 uv, float sc, float sz, float dens){
  vec2 g = uv * sc, b = floor(g - .5); vec3 s = vec3(0.);
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec2 id = b + vec2(float(i), float(j)); s += star1(id, g - id - .5, sz, dens); }
  return s;
}
void main(){
  vec2 uv = gl_FragCoord.xy / R.y, q = gl_FragCoord.xy / R; vec2 c = uv - vec2(R.x / R.y * .5, .55);
  // Nébuleuse : nuages de couleur irréguliers qui se tordent lentement, bandes de poussière sombre, étoiles en amas
  vec2 p = uv * 1.6 + vec2(.3, -.2); vec2 w = vec2(fbm(p + T * .035), fbm(p * 1.3 + 5.2 - T * .025));
  float f = fbm(p + 2.8 * w + fbm(p * .5 - T * .01)); float big = fbm(uv * .7 + 11.); float lane = smoothstep(.5, .75, fbm(p * 2.2 + w * 1.5 + 21.));
  vec3 neb = (C1 * pow(f, 2.) * 1.25 + C2 * pow(w.x, 2.6) * .7 * big + C3 * pow(w.y * big, 3.) * .6) * (.55 + .9 * big);
  // version riche (partout depuis le 30/11/2026) : les trois couleurs de la carte en nuages d'égale force, comme la maquette du profil
  float g2 = fbm(p * .8 + w * 1.2 + 41.), g3 = fbm(p * .9 - w * 1.1 + 77.);
  // chaque couleur selon sa place sur la carte (W) ; la place laissée par une couleur rare revient à la principale
  // une couleur peu présente garde sa vraie teinte, mais en nappes plus petites (W règle la surface, pas l'intensité)
  float m2 = smoothstep(.60 - .18 * W.x, .72 - .18 * W.x, g2), m3 = smoothstep(.60 - .18 * W.y, .72 - .18 * W.y, g3);
  vec3 base = C1 * (pow(f, 2.2) * .95 + pow(g2, 2.) * .35 + pow(g3, 2.) * .35);
  vec3 rich = (base * (1. - m2 * .75) * (1. - m3 * .75) + C2 * m2 * pow(g2, 1.4) * 1.25 + C3 * m3 * pow(g3, 1.4) * 1.15) * (.6 + .7 * big);
  // TR (30/11/2026, « je vois pas trois couleurs ») : les trois couleurs par grandes zones qui glissent lentement (une à gauche,
  // une au milieu, une à droite selon le bruit), la forme et la lumière du nuage restent les mêmes. L'accueil (TR = 0) ne change pas.
  float sel = fbm(uv * .8 + vec2(T * .012, -T * .008) + 31.);
  vec3 cz = mix(C1, C2, smoothstep(.39, .45, sel)); cz = mix(cz, C3, smoothstep(.54, .60, sel));
  float lum = max(rich.r, max(rich.g, rich.b)); rich = mix(rich, cz / max(cz.r, max(cz.g, cz.b)) * lum * 1.15, TR * .85);
  vec3 col = vec3(.015, .015, .03) + mix(neb, rich, RI);
  col *= 1. - lane * .65; col *= smoothstep(1.3, .15, length(c - vec2(.08 * sin(T * .05), 0.)));
  float dens = .18 + .6 * smoothstep(.25, .75, f + big * .3);
  col += star(uv, 48., .6, dens) * 1.1 + star(uv + 3.1, 90., .45, dens * .8) * .8 + star(uv + 7.7, 17., 1., .22) * 1.3 + star(uv + 1.9, 8., 1.3, .07) * 1.2;
  gl_FragColor = vec4(col, 1.);
}`;
  /* À l'écran, le même dessin en deux temps (26/12/2026, Jérémie : « faut qu'on gagne en fluidité ») : les nuages, tout en douceur, sur une
     petite image, puis les étoiles, nettes, à la vraie taille. Environ dix fois moins de travail pour la carte graphique, même aspect. */
  const [NUAGES, ETOILES] = (() => {
    const i = FRAG.indexOf('  col += star('), m = FRAG.indexOf('void main(){');
    return [FRAG.slice(0, i) + 'gl_FragColor = vec4(sqrt(clamp(col, 0., 1.)), clamp(dens, 0., 1.));\n}', // racine : les tons sombres gardent leur finesse
      FRAG.slice(0, m) + 'uniform sampler2D N;\nvoid main(){\n  vec2 uv = gl_FragCoord.xy / R.y; vec4 a = texture2D(N, gl_FragCoord.xy / R); vec3 col = a.rgb * a.rgb; float dens = a.a;\n' + FRAG.slice(i, FRAG.lastIndexOf('gl_FragColor')) + 'gl_FragColor = vec4(col, 1.);\n}'];
  })();
  const FIN_NUAGES = .5; // points de nuage par pixel de page (les étoiles : jusqu'à 1,5)
  // Une boîte sans couleur (Pitch Black, 26/12/2026, Jérémie : « un peu surpris de la couleur ») a une nébuleuse de brume grise, pas les teintes de deux ou trois points
  const ton = (h, terne = 0) => hsl2rgb(h, .8 - .72 * terne, .55 - .13 * terne);
  function hsl2rgb(hh, s, l) { const k = n => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)]; }
  function glFond(me) { glSur(me.el.querySelector('.aa-stage'), me.el.querySelector('.aa-bg'), () => S === me || !!me.part); }
  // Le programme de la nébuleuse sur un contexte WebGL (partagé par glSur et par l'image partagée) ; null s'il ne se prépare pas
  function glProg(gl, frag = FRAG) {
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    return Object.fromEntries([['pr', pr], ...['R', 'W', 'T', 'RI', 'TR', 'C1', 'C2', 'C3', 'N'].map(k => [k, gl.getUniformLocation(pr, k)])]);
  }
  // Nébuleuse fixe aux couleurs d'une carte, pour l'image partagée (app/partage-analyse.js, ctrShareImage, 23/12/2026). Rend un canvas, ou null
  // sans WebGL (l'image garde alors son fond uni). La dernière est gardée : l'image se refait dans les 5 langues à la suite.
  let IMG = null;
  function nebImage(w, h, img, L) {
    const cle = [w, h, img, L, nebChoix()].join('|'); if (IMG && IMG.cle === cle) return IMG.p;
    const p = (async () => {
      // Même recadrage que la photo envoyée sur la page du lien (app/lien-analyse.js, ctrLinkFaces) : l'image et la page ont les mêmes couleurs
      const src = await new Promise(ok => { const i = new Image(); i.onerror = () => ok(null); i.onload = () => { const nw = i.naturalWidth, nh = i.naturalHeight, c = document.createElement('canvas'); c.width = 630; c.height = 880;
        c.getContext('2d').drawImage(i, L[0] / 100 * nw, L[4] / 100 * nh, (L[3] - L[0]) / 100 * nw, (L[7] - L[4]) / 100 * nh, 0, 0, 630, 880); ok(c.toDataURL('image/jpeg', .85)); }; i.src = img; });
      const st = document.createElement('div'); teintes(st, src ? await palette(src) : []);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const gl = cv.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true }), u = gl && glProg(gl); if (!u) return null;
      const H = st._glH || [270, 30, 190];
      gl.viewport(0, 0, w, h); gl.uniform2f(u.R, w, h); gl.uniform1f(u.RI, 1); gl.uniform1f(u.TR, 1); gl.uniform2f(u.W, .7, .5); gl.uniform1f(u.T, 4);
      [1, 2, 3].forEach(i => gl.uniform3fv(u['C' + i], hsl2rgb(H[i - 1], .8, .55)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(cv, 0, 0);
      const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      return out;
    })().catch(() => null);
    IMG = { cle, p }; return p;
  }
  let defile = -1e9; addEventListener('scroll', () => { defile = performance.now(); }, { passive: true, capture: true });
  let geste = -1e9, sauf = null; // repos(st) : un bloc bouge, les autres nébuleuses gardent leur dernière image, la sienne (sauf) continue
  let pas = 30, vuA = 0, juste = false; // temps entre deux dessins : l'écran qui n'arrive plus à suivre espace les siens (15 puis 8 par seconde), au lieu de saccader
  const mesure = t => { if (t === vuA) return; const d = t - vuA; vuA = t; if (juste && d < 400) pas = Math.min(120, Math.max(30, pas + (d > 34 ? 12 : d < 22 ? -1 : 0))); juste = false; };
  function glSur(st, bg, alive, riche) {
    riche = riche !== false; // nébuleuse riche partout depuis le 30/11/2026 (demande de Jérémie) ; false = l'ancienne
    let gl = null, cv = null, u = null, e = null, petit = null, T = 0, avant = 0, vues = ''; // u : les nuages, e : les étoiles, petit : l'image des nuages, T : l'heure de la nébuleuse
    // 04/12/2026 (« des fois la nébuleuse ne fonctionne pas ») : chaque écran créait un contexte WebGL sans jamais le rendre ; au-delà
    // d'une dizaine (moins sur téléphone), le navigateur coupait les plus anciens et la nébuleuse restait noire. Maintenant un seul
    // dessin par fond, rendu dès que l'écran n'est plus affiché, et refait tout seul si le navigateur le coupe quand même.
    bg.querySelectorAll('canvas.aa-gl').forEach(c => { if (c._stop) c._stop(); else c.remove(); });
    let fini = false;
    const rendre = () => { if (fini) return; fini = true; if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } if (cv) cv.remove(); gl = null; };
    /* 30 images par seconde au plus suffisent à des nuages aussi lents. Rien n'est redessiné hors de l'écran ni pendant que la page défile : la
       dernière image reste, et l'heure de la nébuleuse n'avance que quand elle est dessinée, donc elle repart d'où elle était, sans saut. */
    const dessiner = () => {
      const t = performance.now(), change = !!st._glC; if (vues && (t - avant < (change ? Math.min(pas, 34) : pas) || !change && (t - defile < 140 || st !== sauf && t - geste < 140))) return; // couleurs en train de changer : le dessin ne s'arrête pas
      const r = st.getBoundingClientRect(); if (vues && (r.bottom < 0 || r.top > innerHeight)) return;
      const k = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(r.width * k), hh = Math.round(r.height * k); if (!w || !hh) return;
      const pw = Math.max(1, Math.round(r.width * FIN_NUAGES)), ph = Math.max(1, Math.round(r.height * FIN_NUAGES)), taille = [w, hh, pw, ph].join();
      if (vues !== taille) {
        vues = taille; cv.width = w; cv.height = hh; gl.bindTexture(gl.TEXTURE_2D, petit.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, petit.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, petit.t, 0);
      }
      if (avant) T += Math.min(t - avant, 140) / 1000; avant = t; const h = calm() ? 4 : T;
      const gh = st._aaH || st._glH, cs = gh && st._aaW ? null : getComputedStyle(st), hu = i => gh ? gh[i - 1] : parseFloat(cs.getPropertyValue('--aa-h' + i)) || [270, 30, 190][i - 1], // _aaH / _aaW : teintes et poids donnés directement (Top 5 de l'accueil, sans relire le style à chaque image)
        wv = i => { const v = parseFloat(cs.getPropertyValue('--aa-w' + i)); return isNaN(v) ? 1 : v; };
      gl.useProgram(u.pr); gl.bindFramebuffer(gl.FRAMEBUFFER, petit.f); gl.viewport(0, 0, pw, ph);
      gl.uniform2f(u.R, pw, ph); gl.uniform1f(u.T, h); gl.uniform1f(u.RI, riche ? 1 : 0); gl.uniform1f(u.TR, st._aaH ? 0 : 1); /* l'accueil garde son mélange */
      if (st._aaW) gl.uniform2f(u.W, st._aaW[0], st._aaW[1]); else gl.uniform2f(u.W, wv(2), wv(3));
      [1, 2, 3].forEach(i => gl.uniform3fv(u['C' + i], change ? st._glC[i - 1] : ton(hu(i), st._terne)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(e.pr); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, hh); gl.uniform2f(e.R, w, hh); gl.uniform1f(e.T, h); gl.uniform1i(e.N, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); juste = true;
    };
    const tick = h => {
      if (fini) return; mesure(h);
      if (!alive()) { rendre(); return; }
      if (!gl && cv !== false) {
        cv = document.createElement('canvas'); cv.className = 'aa-gl'; cv._stop = rendre; gl = cv.getContext('webgl', { antialias: false, alpha: false });
        if (gl) cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cv.remove(); gl = null; cv = null; }); // coupé par le navigateur : refait à l'image suivante
        if (!gl) { cv = false; } else {
          u = glProg(gl, NUAGES); e = u && glProg(gl, ETOILES);
          if (!u || !e) { gl = null; cv = false; } else {
            bg.appendChild(cv); vues = ''; petit = { t: gl.createTexture(), f: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, petit.t);
            for (const [a, b] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + a], gl[b]);
          }
        }
      }
      if (gl && !gl.isContextLost()) dessiner();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* Vitrine du résultat, sur ordinateur (28/11/2026, idée de Jérémie) : la même carte sur la même nébuleuse, qu'on fait tourner à la
     souris (un clic la retourne). La lumière glisse sur la photo quand elle tourne, et la lumière rasante repasse sur la face qui
     arrive devant : on y voit les traces de doigts et les rayures. L'écran se redessine souvent : la vitrine est gardée et
     simplement remise à sa place (vitrine(host, o)), sans refaire la nébuleuse. Elle s'arrête quand elle n'est plus affichée. */
  let V = null;
  function vitrine(host, o) {
    if (!host) return;
    const faces = {}; for (const k of ['recto', 'verso']) { const d = (o.faces || {})[k]; if (d && d.img) faces[k] = { img: d.img, L: okL(d.L) ? d.L : null }; }
    const key = ['recto', 'verso'].map(k => (faces[k] || {}).img || '').join('|') + (faces.recto && faces.verso ? '' : '|' + dosDe(CTR.key, CTR.lang)); if (!faces.recto && !faces.verso) return;
    if (!V || V.key !== key) V = vitBuild(faces, faces[o.devant] ? o.devant : Object.keys(faces)[0], key);
    if (V.el.parentNode !== host) host.appendChild(V.el);
    if (V.sleep) { V.sleep = false; vitLoops(V); }
  }
  function vitBuild(faces, devant, key) {
    const autre = devant === 'recto' ? 'verso' : 'recto';
    const el = document.createElement('div'); el.className = 'aa-vit';
    el.innerHTML = `<div class="aa-stage"><div class="aa-bg" aria-hidden="true"></div>${NEB_BTN()}<div class="aa-shadow"></div>
      <div class="aa-cw"><div class="aa-card"><div class="aa-face" data-f="recto"></div><i class="aa-edge l"></i><i class="aa-edge r"></i><i class="aa-edge t"></i><i class="aa-edge b"></i><div class="aa-face v" data-f="verso"></div><span class="aa-dos-nt">${esc(tx('L’arrière n’est pas photographié'))}</span></div></div></div>`;
    const me = { el, key, faces, devant, ang: devant === 'recto' ? -16 : 164, tilt: 4, to: null, drag: null, sleep: false };
    for (const f of [devant, autre]) {
      const d = faces[f], box = el.querySelector(`.aa-face[data-f="${f}"]`); if (!d) { if (box) box.innerHTML = dosType(); continue; }
      (d.L ? crop(d.img, d.L) : Promise.resolve(d.img)).then(src => {
        if (!src) return; box.innerHTML = `<img src="${src}" alt="" draggable="false"><div class="aa-spec"></div><div class="aa-rake"></div>`;
        if (f === devant) { palette(src).then(c => teintes(el.querySelector('.aa-stage'), c)); setTimeout(() => vitRake(me), 500); }
      });
    }
    const st = el.querySelector('.aa-stage'); teintes(st); nebPicker(st);
    st.addEventListener('pointerdown', e => { me.drag = { x: e.clientX, y: e.clientY, a: me.ang, t: me.tilt, m: 0 }; me.to = null; st.setPointerCapture(e.pointerId); e.preventDefault(); });
    st.addEventListener('pointermove', e => { const d = me.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m = Math.max(d.m, Math.abs(dx), Math.abs(dy)); me.ang = d.a + dx * .6; me.tilt = Math.max(-25, Math.min(25, d.t - dy * .25)); });
    const up = () => { const d = me.drag; if (!d) return; me.drag = null; if (window.CallItLoupe && CallItLoupe.vient()) { me.to = Math.round((me.ang + 16) / 180) * 180 - 16; me.tiltTo = 4; return; } /* on vient de zoomer (loupe-carte.js) : pas de retournement */ const next = d.m < 6 ? me.ang + 180 : me.ang, plat = el.querySelector('.aa-cw').classList.contains('dcar-plat'); /* défauts montrés (defauts.js) : la carte retombe à plat, de face */ me.to = plat ? Math.round(next / 180) * 180 : Math.round((next + 16) / 180) * 180 - 16; me.tiltTo = plat ? 0 : 4; };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    // Loupe ouverte (appui long, 13/12/2026) : la carte se met à plat, de face, le temps du zoom
    st.addEventListener('callit:loupe', e => { if (!e.detail.on) return; const fv = e.detail.face, b0 = fv === 'verso' ? 180 : 0; me.to = fv ? Math.round((me.ang - b0) / 360) * 360 + b0 : Math.round(me.ang / 180) * 180; me.tiltTo = 0; });
    vitLoops(me); return me;
  }
  function vitRake(me) { const f = Math.round(((me.ang % 360) + 360) % 360 / 180) % 2 ? 'verso' : 'recto', r = me.el.querySelector(`.aa-face[data-f="${f}"] .aa-rake`); if (!r || calm()) return; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); }
  function vitLoops(me) {
    const el = me.el, card = el.querySelector('.aa-card'), shadow = el.querySelector('.aa-shadow'); let last = performance.now();
    const alive = () => { if (V !== me) return false; if (!el.isConnected) { me.sleep = true; return false; } return true; };
    const loop = now => {
      if (!alive()) return; const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (me.to != null) { const k = calm() ? 1 : Math.min(1, dt * 7); me.ang += (me.to - me.ang) * k; me.tilt += ((me.tiltTo ?? 4) - me.tilt) * k; if (Math.abs(me.to - me.ang) < .3) { me.ang = me.to; me.to = null; vitRake(me); } }
      const sw = me.drag || me.to != null || calm() || card.parentNode.classList.contains('lz-on') || card.parentNode.classList.contains('dcar-plat') ? 0 : Math.sin(now / 1400) * 5, A = me.ang + sw, rad = A * Math.PI / 180;
      card.style.transform = `rotateX(${me.tilt}deg) rotateY(${A}deg)`;
      el.querySelectorAll('.aa-spec').forEach(s => { s.style.backgroundPosition = `${50 + Math.sin(rad) * 60}% 0`; });
      shadow.style.transform = `scaleX(${.35 + .65 * Math.abs(Math.cos(rad))})`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    glSur(el.querySelector('.aa-stage'), el.querySelector('.aa-bg'), alive);
  }

  // La page derrière l'écran d'attente n'est redessinée qu'à sa fermeture (17/12/2026) : la redessiner à l'arrivée de la
  // réponse bloquait l'animation un quart de seconde (l'à-coup vu par Jérémie juste avant « Analyse terminée »).
  function apres(fn) { if (S && !S.pret) S.apres = fn; else fn(); }
  /* Le retour sur l'annonce (24/12/2026, Jérémie : « pas de changement d'écran ») : le départ à l'envers. La carte revole jusqu'à
     sa photo sur la page, la nébuleuse se referme derrière elle, le résultat est déjà là. Seulement pour une annonce (hors). */
  function retour(me, ote) {
    const vers = me.faces[me.vers] ? me.vers : me.devant, el = me.el, d = me.faces[vers], cw = el && el.querySelector('.aa-cw:not(.aa-cw2)'), c2 = el && el.querySelector('.aa-cw2'), bg = el && el.querySelector('.aa-bg');
    const p = me.hors && el && cw && !calm() && el.animate ? surPage(d, vers) : null; if (!p || !p.vu) { ote(); return; }
    const B = bg.getBoundingClientRect(), T = 560, EZ = 'cubic-bezier(.45,.05,.15,1)', suite = [], sy = el.scrollTop;
    const vole = c => { const r = c.getBoundingClientRect(), t0 = getComputedStyle(c).transform, t = t0 === 'none' ? '' : t0; suite.push([c, [{ transform: `translate(0px,0px) ${t} scale(1)` }, { transform: `translate(${p.x - r.left - r.width / 2}px,${p.y - r.top - r.height / 2}px) ${t} scale(${p.w / r.width})` }], { duration: T, easing: EZ, fill: 'both' }]); };
    vole(cw); if (c2) vole(c2);
    suite.push([bg, [{ transform: 'translate(0px,0px) scale(1)' }, { transform: `translate(${p.x - B.left - B.width / 2}px,${p.y - B.top - B.height / 2}px) scale(${Math.min(p.w * .9 / B.width, p.h * .9 / B.height)})` }], { duration: T, easing: EZ, fill: 'both' }]);
    el.classList.add('vol', 'part'); el.scrollTop = sy; el.style.pointerEvents = 'none'; cw.style.transition = 'none'; (vers === me.devant || !c2 ? cw : c2).style.zIndex = 9; if (c2) c2.style.transition = 'none';
    suite.push([el.querySelector('.aa-fond'), [{ opacity: 1 }, { opacity: 0 }], { duration: T * .8, easing: 'ease', fill: 'both' }]);
    el.querySelectorAll('.aa-head, .aa-status, .aa-nebb, .aa-foot, .aa-mes, .aa-go, .aa-shadow').forEach(e => suite.push([e, [{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 180, fill: 'both' }]));
    Promise.race([Promise.all(suite.map(([e, k, o]) => e.animate(k, o).finished.catch(() => {}))), wait(T + 400)]).then(ote);
  }
  function fermer(montrer) {
    const me = S; if (!me) return; me.part = me.hors; S = null; if (me.ici) document.body.classList.remove('aa-la'); if (montrer && me.pre) quitte = { faces: me.faces, t: performance.now() }; me.partir(); if (me.nettoie) me.nettoie();
    document.removeEventListener('keydown', me.key);
    const ote = () => { me.part = false; if (me.el) me.el.remove(); // (part : la nébuleuse reste allumée pendant le retour sur l'annonce)
      for (const f in me.faces) if (me.faces[f].url) URL.revokeObjectURL(me.faces[f].url); if (montrer) { const b = document.querySelector('.ctr-full'); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
    if (!me.apres) { if (me.hors) retour(me, ote); else ote(); return; }
    // La page se redessine encore cachée ; si elle change d'adresse (« Ma carte » → résultat), on attend ce dernier dessin pour
    // ne jamais laisser voir l'écran d'avant entre les deux
    try { me.apres(); } catch (e) { console.error(e); }
    let fait = false; const go = () => { if (fait) return; fait = true; window.removeEventListener('hashchange', h); requestAnimationFrame(() => retour(me, ote)); }, h = () => setTimeout(go, 0);
    window.addEventListener('hashchange', h); setTimeout(go, 150);
  }


  // Nébuleuse seule sur un fond donné (écran « Vérifier les défauts », 29/11/2026) : mêmes couleurs que l'Analyse
  // riche (par défaut) : les trois couleurs à égalité ; false = l'ancienne nébuleuse à une couleur dominante
  function nebuleuse(st, bg, src, alive, riche) { teintes(st); if (src) palette(src).then(c => { if (alive()) teintes(st, c); }); glSur(st, bg, alive, riche); }
  /* Une autre carte devant la même nébuleuse (fiche, 25/12/2026) : le dessin ne s'arrête pas, chaque nuage passe tout droit de son ancienne
     couleur à la nouvelle (26/12/2026, Jérémie : « les changements de couleur sont pas très fluides » : les teintes faisaient le tour de la
     roue, un bleu devenait jaune en passant par le vert). _glC : les trois couleurs du moment, le temps du passage. */
  const couleursDe = st => st._glC || (st._glH ? st._glH.map(h => ton(h, st._terne)) : null), entre = (a, b, e) => a.map((c, i) => c.map((v, k) => v + (b[i][k] - v) * e));
  function passer(st, de, alive) {
    if (!de || !st._glH || calm()) { st._glC = null; return; }
    const moi = st._glP = {}, t0 = performance.now(), D = 900, pas = () => { if (st._glP !== moi) return; if (!alive()) { st._glC = null; return; } const q = Math.min(1, (performance.now() - t0) / D), e = q < .5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2; st._glC = q < 1 && st._glH ? entre(de, st._glH.map(h => ton(h, st._terne)), e) : null; if (q < 1) requestAnimationFrame(pas); };
    st._glC = de; requestAnimationFrame(pas);
  }
  // c : la palette du nouveau produit, ou l'adresse de son image
  function reteinter(st, c, alive) { if (c) (Array.isArray(c) ? { then: f => f(c) } : palette(c)).then(p => { if (!alive()) return; const de = couleursDe(st); teintes(st, p); passer(st, de, alive); }); }
  const versTeintes = (st, hs, alive, terne = 0) => { const de = couleursDe(st); st._glH = hs; st._terne = terne; passer(st, de, alive); };
  // Pendant un glissement : une part k des couleurs du voisin, sous le doigt ; relache les ramène
  function meler(st, c, k) { if (!st._glH || !c || !c.length || nebChoix() != null || calm()) return; st._glP = null; const h = [0, 1, 2].map(i => (c[i] ? c[i].h : (c[0].h + 120 * i) % 360)); st._glC = entre(st._glH.map(v => ton(v, st._terne)), [h[1], h[0], h[2]].map(v => ton(v, c.terne)), k); }
  const relache = (st, alive) => { if (st._glC) passer(st, st._glC, alive); };
  window.CallItAttente = { repos: st => { geste = performance.now(); sauf = st; }, reteinter, versTeintes, meler, relache, ouvrir, annule, fin, fermer, apres, parti, vitrine, nebuleuse, nebImage, palette, dos: dosDe, ouvert: () => !!S, davance: () => !!(S && S.pre) };
})();
