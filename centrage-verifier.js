/* CallIt! · le centrage dans le parcours du Scanner, simplifié (Jérémie, 04/12/2026 : « mesurer le centrage, c'est juste
   horriblement compliqué la mise en page… on devrait gagner en simplicité », maquettes apercus/centrage-intuitif/).
   Deux écrans à la place de l'ancien écran de mesure, seulement quand on vient de « Scanner une carte » (CTR.scan) :
   1. « Vérifier le centrage » : une face à la fois (Recto 1/2, puis Verso), la photo et ses traits, la mesure et les notes
      PSA, BGS, CGC et Black Label qui bougent avec les traits, ↶ (annuler) et « Recadrer » toujours visibles, un seul bouton
      « C'est bon ». « Réglage fin » ouvre la loupe par côté (Gauche, Haut, Droite, Bas) avec ← → pour le bord et le cadre :
      la proposition « D » choisie par Jérémie (« le D est super sympa »), sans croix de flèches (« pas intuitif »).
   2. « Ton centrage » : le recto et le verso avec leurs chiffres, les notes, puis « Lancer l'analyse » ou « Partager ».
   Les traits, le glisser au doigt, l'annulation et le calage restent ceux d'app.js et de redresse.js : seul l'écran change.
   La mesure seule (#/centrage hors Scanner), « Analyser la carte » et la page de l'Analyse (v25) ne changent pas. */
(function () {
  'use strict';
  if (typeof viewCentrage !== 'function' || typeof CTR === 'undefined' || typeof ctrLoupe !== 'function') return;
  const FACES = ['recto', 'verso'];
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const LOf = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L;
  const okF = f => { const i = imgOf(f); return !!(i && CTR.okd.has(i)); };
  const presentes = () => FACES.filter(f => imgOf(f) && LOf(f));
  const fini = () => { const p = presentes(); return p.length > 0 && p.every(okF); };
  const actif = () => CTR.mode !== 'analyser'; // Scanner, et « Mesurer le centrage » depuis le 30/12/2026 (le même écran pour régler les traits)
  // Photo bloquée (cadenas) : retenue d'une fois sur l'autre ; débloquée par défaut pour que la page défile au doigt (30/11)
  const VC = { fin: false, type: false, lock: (() => { try { return localStorage.getItem('callit-ctr-fige') === '1'; } catch (e) { return false; } })() };
  const SIDES = [['l', 'Gauche'], ['t', 'Haut'], ['r', 'Droite'], ['b', 'Bas']];
  const etapes = n => CTR.scan && window.CallItScanner && CallItScanner.etapes ? CallItScanner.etapes(n) : '';

  /* ---------- La mesure et les notes, en direct ---------- */
  function mesures() {
    const rr = LOf('recto') ? ctrResult(LOf('recto'), 'recto') : null;
    const rv = LOf('verso') && (CTR.side === 'verso' || okF('verso')) ? ctrResult(LOf('verso'), 'verso') : null;
    return { rr: rr && !rr.bad ? rr : null, rv: rv && !rv.bad ? rv : null };
  }
  /* La largeur de chaque bordure en millimètres (Jérémie, 07/12/2026 : « c'est ce que les gens aiment bien »). Les notes se
     jugent au ratio ; les mm se déduisent de la taille réelle de la carte (63 × 88 mm, ou celle du jeu choisi), sans rien mesurer de plus. */
  function bordsMM() {
    const L = CTR.L; if (!L) return null;
    const m = String((typeof GI === 'object' && GI && GI.size) || '').match(/([\d,.]+)\s*×\s*([\d,.]+)/);
    const [W, H] = m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : [63, 88];
    const lw = L[3] - L[0], lh = L[7] - L[4]; if (!(lw > 0 && lh > 0)) return null;
    return { l: (L[1] - L[0]) / lw * W, r: (L[3] - L[2]) / lw * W, t: (L[5] - L[4]) / lh * H, b: (L[7] - L[6]) / lh * H };
  }
  const mmTxt = v => (Math.round(Math.max(0, v) * 10) / 10).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Chaque largeur posée sur sa bordure, dans la photo, comme une cote sur un plan
  function cotesPhoto() {
    const v = bordsMM(), L = CTR.L; if (!v || ctrResult()?.bad) return '<div class="vc-cph"></div>';
    const lab = (k, x, y) => `<span class="vc-cp vc-cp-${k}" style="left:${x}%;top:${y}%"><b class="num">${mmTxt(v[k])}</b><i>mm</i></span>`;
    return `<div class="vc-cph" aria-hidden="true">${lab('l', (L[0] + L[1]) / 2, 50)}${lab('r', (L[2] + L[3]) / 2, 50)}${lab('t', 50, (L[4] + L[5]) / 2)}${lab('b', 50, (L[6] + L[7]) / 2)}</div>`;
  }
  /* Les deux ratios en pastilles (Jérémie, 07/12/2026) : du rouge au vert selon l'écart, et noir écrit en blanc à 50/50 tout rond.
     Teinte : vert jusqu'à 52/48, puis vers le rouge, rouge franc à partir de 65/35. */
  // Les mm des deux bordures à côté de leur ratio, dans le bandeau collé en haut (Jérémie, 11/12/2026)
  const LETTRE = { l: 'G', r: 'D', t: 'H', b: 'B' }; // initiales des onglets Gauche, Droite, Haut, Bas
  function duo(pastille, a, b) { const v = bordsMM(), l = k => `<span><em>${F(LETTRE[k])}</em> ${mmTxt(v[k])}<i>mm</i></span>`; const mm = v ? `<span class="vc-mm num">${l(a)}${l(b)}</span>` : ''; return `<span class="vc-duo-mm">${a === 'l' ? mm + pastille : pastille + mm}</span>`; } // G/D tout à gauche, H/B tout à droite, les ratios au centre (11/12/2026)
  function ratio(fl, lab, a) {
    const d = Math.abs(a - 50), h = d === 0 ? 0 : Math.round(140 * Math.max(0, Math.min(1, 1 - (d - 2) / 13)));
    return `<span class="vc-r${d === 0 ? ' parfait' : ''}" style="--h:${h}" title="${F(lab)}"><span aria-hidden="true">${fl}</span><b class="num">${a}<i class="vc-sl">/</i>${100 - a}</b></span>`;
  }
  /* Téléphone (29/12/2026, Jérémie sur Centering50 : « faire au moins aussi bien qu'eux ») : la carte en grand, une poignée par
     trait, la loupe dessous. L'ordinateur garde son écran. */
  const TEL = window.matchMedia ? matchMedia('(max-width: 899px)') : { matches: false };
  const grand = () => true; // la grande loupe partout, Scanner sur ordinateur compris (30/12/2026, Jérémie : « pq c'est encore l'ancienne version ? »)
  function notesTel(G) {
    const n = x => x.toLocaleString(LOCALE), c = (nom, v, cl) => `<span class="${cl}"><small>${nom}</small><b class="num">${v}</b></span>`;
    const bl = G.bl === 'oui' ? ['ok', '✓'] : G.bl === 'limite' ? ['lim', F('limite')] : ['non', '✗'];
    return `<div class="vg-notes">${c('PSA', G.psa, G.psa >= 9 ? 'ok' : G.psa <= 7 ? 'bas' : '')}${c('CGC', G.cgc || '&lt; 9', G.cgc === 10 ? 'ok' : '')}${c('BGS', G.bgs ? n(G.bgs) : '&lt; 8', G.bgs >= 9.5 ? 'ok' : '')}${c('TAG', G.tag ? n(G.tag) : '&lt; ' + n(8.5), G.tag === 10 ? 'ok' : '')}${c('PCA', G.pca || '&lt; 10', G.pca ? 'ok' : '')}${c('Black Label', bl[1], bl[0])}</div>`;
  }
  function live() {
    const res = ctrResult();
    if (!res) return '';
    if (res.bad) return `<div class="vc-live"><span class="small" style="text-align:center">${F('Les traits se croisent : remets chaque trait blanc à l’extérieur de son trait vert.')}</span></div>`;
    const { rr, rv } = mesures(), G = ctrGrades(rr, rv);
    const pas = rr ? '' : `<span class="small">${F('Vérifie aussi l’avant pour la note.')}</span>`;
    const bl = G.bl === 'oui' ? ['ok', '✓'] : G.bl === 'limite' ? ['lim', F('limite')] : ['non', '✗'];
    const notes = rr && grand() ? notesTel(G) : rr ? `<div class="vc-notes"><!-- PSA, CGC, BGS, TAG (17/12/2026) puis Black Label (une note BGS) à côté, 11/12/2026 -->
      <span class="${G.psa >= 9 ? 'ok' : G.psa <= 7 ? 'bas' : ''}">PSA <b class="num">${G.psa}</b></span>
      <span class="${G.cgc === 10 ? 'ok' : ''}">CGC <b class="num">${G.cgc || '< 9'}</b></span>
      <span class="${G.bgs >= 9.5 ? 'ok' : ''}">BGS <b class="num">${G.bgs ? G.bgs.toLocaleString(LOCALE) : '< 8'}</b></span>
      <span class="${G.tag === 10 ? 'ok' : ''}">TAG <b class="num">${G.tag ? G.tag.toLocaleString(LOCALE) : '< ' + (8.5).toLocaleString(LOCALE)}</b></span>
      <span class="bl ${bl[0]}">Black Label ${bl[1]}</span></div>` : pas;
    return `<div class="vc-live vc-haut">${notes}<div class="vc-m">${duo(ratio('↔', res.labs[0], res.lr), 'l', 'r')}${duo(ratio('↕', res.labs[1], res.tb), 't', 'b')}</div></div>`;
  }

  /* ---------- Réglage fin : la loupe d'un côté, le bord et le cadre ---------- */
  function reglage() {
    const sd = ctrSideOf(CTR.sel) || 'l', v = sd === 'l' || sd === 'r';
    const fl = d => `<button class="btn soft" data-act="ctrnudge" data-v="${d}" aria-label="${F(v ? (d < 0 ? 'Vers la gauche' : 'Vers la droite') : (d < 0 ? 'Vers le haut' : 'Vers le bas'))}">${v ? (d < 0 ? '←' : '→') : (d < 0 ? '↑' : '↓')}</button>`;
    // 21/12/2026 (Jérémie : « Bord » et « Cadre » pas clairs, cercle jaune pris pour une alerte) : chaque trait porte son nom
    // dans la loupe, un interrupteur blanc / vert choisit le trait, une seule paire de flèches le pousse.
    const cad = CTR.sel % 4 === 1 || CTR.sel % 4 === 2;
    return `<div class="panel vc-fin" data-sd="${sd}">
      <div class="vc-ligne"><div class="face vc-cotes" role="group" aria-label="${F('Côté de la carte')}">${SIDES.map(([k, l]) => `<button data-act="ctrside2" data-v="${k}" aria-pressed="${sd === k}">${F(l)}</button>`).join('')}</div><button class="btn small soft vc-undo2" data-rd="undo" data-k="m" aria-label="${motDefaire()}" title="${motDefaire()}">↶</button></div>
      <div class="vc-loupe ${v ? 'v' : 'h'}" id="vcloupe"><i class="b" aria-hidden="true"></i><i class="c" aria-hidden="true"></i><button type="button" class="vc-tag b${cad ? '' : ' on'}" data-vc="trait" data-v="0">${F('Bord de la carte')}</button><button type="button" class="vc-tag c${cad ? ' on' : ''}" data-vc="trait" data-v="1">${F('Fin de la bordure')}</button><button type="button" class="vc-ail" data-vc="ail">${F('Autre endroit')}</button></div>
      <div class="vc-duo"><button type="button" class="vc-sw${cad ? ' c' : ''}" data-vc="trait" aria-label="${F('Changer de trait')}" title="${F('Changer de trait')}"><b class="vc-sw-k" aria-hidden="true"></b><i class="b" aria-hidden="true"></i><i class="c" aria-hidden="true"></i></button><span class="vc-fl">${fl(-1)}${fl(1)}</span></div></div>`;
  }
  // La loupe montre la photo agrandie sur le côté choisi, avec son trait bleu (bord) et son trait vert (cadre)
  // Cadrage gardé (11/12/2026, Jérémie : « les boutons font toujours dézoomer ») : avant, dès qu'un trait passait près du
  // bord de la fenêtre, la loupe recalculait son zoom à chaque appui. Maintenant, même côté et même photo, le zoom ne change
  // plus ; si un trait sort de la fenêtre, elle glisse pour le suivre. Il ne change que si les deux traits n'y tiennent plus.
  // Gardé hors de l'élément : la loupe peut être refaite avec le panneau sans perdre son cadrage.
  let WIN = null, resserre = 0;
  const glisse = lp => { if (!lp || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return; lp.classList.add('vc-glisse'); clearTimeout(lp._g); lp._g = setTimeout(() => lp.classList.remove('vc-glisse'), 320); };
  // « Autre endroit » (18/12/2026, Jérémie : « je peux pas, j'ai le gros tampon 30 ans ») : la loupe montrait toujours le
  // milieu du côté, là où le tampon des cartes 30 ans cache la bordure. Le bouton la fait passer du milieu vers le haut puis
  // le bas du côté (ou gauche puis droite pour Haut et Bas), retenu par photo et par côté.
  const ENDROITS = [0.5, 0.2, 0.8], OU = {};
  const ouT = sd => { const t = OU[CTR.img + '|' + sd]; return t == null ? 0.5 : t; };
  // Trait choisi pas encore bougé (26/12/2026, Jérémie : « faudrait le faire clignoter pour que l'œil comprenne lequel est
  // sélectionné ») : il clignote doucement dans la loupe et sur la photo ; dès qu'il a bougé une fois, il reste fixe.
  const BOUGES = new Set(); let suivi = null;
  function clignote() {
    const k = CTR.img + '|' + CTR.sel, u = CTR.L[CTR.sel];
    if (suivi && suivi.k === k && Math.abs(suivi.u - u) > 1e-6) BOUGES.add(k);
    suivi = { k, u };
    ['vcloupe', 'ctrwrap'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('vc-attend', !BOUGES.has(k)); });
  }
  /* Zoom de la loupe au téléphone (30/12/2026, Jérémie : « faudrait pouvoir zoomer encore plus facilement ») : − et + dans la loupe,
     ou deux doigts dessus. Agrandie, elle suit le trait choisi quand les deux n'y tiennent plus. */
  let LZ = 1; const LZMAX = 6;
  function zoomLoupe(n) { LZ = Math.max(1, Math.min(LZMAX, n)); if (LZ < 1.08) LZ = 1; WIN = null; loupe(); const o = document.querySelector('.vg-lz'); if (o) { o.children[0].disabled = LZ <= 1; o.children[1].disabled = LZ >= LZMAX; } }
  function loupe() {
    const lp = document.getElementById('vcloupe'), L = CTR.L; if (!lp || !L || !CTR.img) return;
    clignote(); zoomSuit();
    const sd = ctrSideOf(CTR.sel) || 'l', v = sd === 'l' || sd === 'r', [ib, ic] = CTR_SIDE[sd];
    const im = document.querySelector('#ctrwrap img'), w = lp.clientWidth, h = lp.clientHeight;
    const asp = im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : 0.716;
    // Zone montrée : en largeur, 2,6 fois l'écart bord-cadre autour des deux traits ; en hauteur, le milieu du côté
    const ecart = Math.abs(L[ib] - L[ic]), mil = (L[ib] + L[ic]) / 2, borne = (z, x) => Math.max(0, Math.min(100 - z, x));
    // Zoom maximal (18/12/2026, Jérémie sur le bas d'une e-Card : « c'est même pas zoomé ») : la photo agrandie doit toujours
    // remplir la loupe. Si la bordure est trop large pour y faire tenir les deux traits, la loupe suit le trait choisi.
    // Zoom minimal : pas plus de 3 fois la taille réelle de la photo, au-delà on ne voit que du flou (« on voit rien »)
    const nat = im && im.naturalWidth ? (v ? im.naturalWidth : im.naturalHeight) : 0, zNet = nat ? (v ? w : h) * 100 / (nat * 3) : 6;
    const zMax = Math.max(v ? w * 100 / (h * asp) : h * 100 * asp / w, 1);
    // Haut et Bas : la loupe est bien moins haute que large, on serre davantage autour des deux traits (25/12/2026, Jérémie :
    // « ça m'a pas l'air zoomé en bas »)
    // Grande loupe de l'ordinateur (26/12/2026) : assez haute pour garder autour des traits autant de photo que Gauche et Droite
    const large = ecart * (grand() ? (v ? 3.2 : 2.4) : v || h >= 200 ? 2.6 : 1.6), tenu = large <= zMax;
    const zb = Math.min(Math.max(large, zNet, 3), zMax), tient = LZ > 1 ? zb / LZ > ecart * 1.25 : tenu;
    const sel = CTR.sel === ib || CTR.sel === ic ? L[CTR.sel] : mil, centre = tient ? mil : sel;
    let z = Math.max(zb / LZ, Math.min(zb, 1.2)), x0 = borne(z, centre - z / 2); const juste = z;
    if (LD && LD.armed && LD.sd === sd) { // pendant le glisser, la loupe ne bouge pas sous le doigt, sauf si le trait arrive au bord
      z = LD.z; const u = L[CTR.sel]; x0 = LD.x0 = borne(z, Math.min(u - z * 0.08, Math.max(u - z * 0.92, LD.x0)));
    }
    else if (WIN && WIN.sd === sd && WIN.img === CTR.img && Math.abs(WIN.z - z) < 1e-6) {
      const dans = u => u > WIN.x0 + z * 0.06 && u < WIN.x0 + z * 0.94;
      x0 = (tient ? dans(L[ib]) && dans(L[ic]) : dans(sel)) ? WIN.x0 : borne(z, centre - z / 2);
    } else if (WIN && WIN.sd === sd && WIN.img === CTR.img && tient && ecart < WIN.z * 0.8) {
      z = WIN.z; const dans = u => u > WIN.x0 + z * 0.06 && u < WIN.x0 + z * 0.94;
      x0 = dans(L[ib]) && dans(L[ic]) ? WIN.x0 : borne(z, mil - z / 2);
    }
    WIN = { z, x0, sd, img: CTR.img }; lp._win = WIN;
    // Trait ramené de loin : la loupe restait dézoomée. Une fois le réglage au repos, elle se resserre (jamais pendant le geste
    // ni entre deux appuis sur les flèches).
    clearTimeout(resserre); if (z > juste * 1.3) resserre = setTimeout(() => { if (LD || !document.getElementById('vcloupe')) return; glisse(document.getElementById('vcloupe')); WIN = null; loupe(); }, 700);
    let W, H, px, py;
    const t = ouT(sd), le = (a, b) => a + (b - a) * t;
    if (v) { W = w * 100 / z; H = W / asp; px = -x0 / 100 * W; py = -(le(L[5], L[6]) / 100 * H - h / 2); }
    else { H = h * 100 / z; W = H * asp; py = -x0 / 100 * H; px = -(le(L[1], L[2]) / 100 * W - w / 2); }
    if (lp._src !== CTR.img) { lp.style.backgroundImage = `url("${ctrSrc(CTR.img)}")`; lp._src = CTR.img; }
    lp.style.backgroundSize = `${W}px ${H}px`; lp.style.backgroundPosition = `${px}px ${py}px`;
    zone(sd, v, x0, z, v ? h / H * 100 : w / W * 100, le);
    const pos = i => (L[i] - x0) / z * 100 + '%';
    const [eb, ec] = lp.querySelectorAll('i');
    eb.style[v ? 'left' : 'top'] = pos(ib); ec.style[v ? 'left' : 'top'] = pos(ic);
    eb.style[v ? 'top' : 'left'] = ''; ec.style[v ? 'top' : 'left'] = ''; // sinon, après Gauche → Haut, le trait commençait au milieu
    eb.classList.toggle('sel', CTR.sel === ib); ec.classList.toggle('sel', CTR.sel === ic);
    // Étiquettes collées à leur trait, du côté du milieu de la loupe (où il y a la place) ; celle du bord en bas et celle de
    // la bordure en haut (Gauche, Droite), ou celle du bord à gauche et celle de la bordure à droite (Haut, Bas), pour ne pas se chevaucher
    const [tb, tc] = lp.querySelectorAll('.vc-tag'), cad = CTR.sel === ic;
    [[tb, ib], [tc, ic]].forEach(([t, i]) => { if (!t) return; const u = (L[i] - x0) / z;
      t.style.left = v ? u * 100 + '%' : ''; t.style.top = v ? '' : u * 100 + '%';
      t.classList.toggle('avant', u > 0.5); t.classList.toggle('on', i === (cad ? ic : ib)); });
    const sw = document.querySelector('.vc-fin .vc-sw'); if (sw) sw.classList.toggle('c', cad);
  }
  // Pendant le glisser et les petites flèches : la mesure, les notes et la loupe suivent sans refaire la page
  let attente = 0;
  function maj() {
    if (!actif() || !document.querySelector('.vc-live')) return;
    if (attente) return;
    attente = requestAnimationFrame(() => { attente = 0; const o = document.querySelector('.vc-live'); if (!o) return; const t = document.createElement('div'); t.innerHTML = live(); if (t.firstElementChild) o.replaceWith(t.firstElementChild);
      const fo = document.querySelector('.vc-fin'), sd = ctrSideOf(CTR.sel) || 'l'; if (fo && fo.dataset.sd !== sd && !LD) { const u = document.createElement('div'); u.innerHTML = reglage(); fo.replaceWith(u.firstElementChild); }
      document.querySelectorAll('.vc-fin [data-act="ctrside2"]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === sd));
      const cp = document.querySelector('#ctrwrap .vc-cph'); if (cp) { const w = document.createElement('div'); w.innerHTML = cotesPhoto(); cp.replaceWith(w.firstElementChild); }
      loupe(); });
  }
  // Gauche / Haut / Droite / Bas (17/12/2026, Jérémie : « une animation bizarre comme si la page rechargeait ») : avant, le
  // changement de côté passait par ctrSoft, qui refaisait des blocs entiers de la page. Ici, seul le panneau du réglage change :
  // les boutons, les flèches et la loupe, qui glisse jusqu'au nouveau côté.
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.vc-fin [data-act="ctrside2"]'); if (!b || !actif()) return;
    e.stopPropagation(); e.preventDefault();
    const fo = b.closest('.vc-fin'), sd = b.dataset.v, cadre = CTR.sel % 4 === 1 || CTR.sel % 4 === 2; if (fo.dataset.sd === sd) return;
    CTR.sel = CTR_SIDE[sd][cadre ? 1 : 0];
    const u = document.createElement('div'); u.innerHTML = reglage(); const nf = u.firstElementChild;
    fo.dataset.sd = sd;
    fo.querySelectorAll('[data-act="ctrside2"]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === sd));
    const lp = fo.querySelector('#vcloupe'), nl = nf.querySelector('#vcloupe');
    if (lp && nl) { lp.className = nl.className; const t = lp.querySelector('.vc-lg'), nt = nl.querySelector('.vc-lg'); if (t && nt) t.textContent = nt.textContent; }
    const d = fo.querySelector('.vc-fl'), nd = nf.querySelector('.vc-fl'); if (d && nd) d.replaceWith(nd);
    document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === CTR.sel));
    glisse(lp);
    WIN = null; loupe();
  }, true);
  const baseLoupe = ctrLoupe;
  ctrLoupe = function () { baseLoupe(); poseP(); maj(); }; // eslint-disable-line no-global-assign

  /* ---------- Zoom de la photo (26/12/2026, Jérémie : « donner la possibilité de zoomer un peu plus sur la photo ») ----------
     − / + (sous la photo sur ordinateur, à côté au téléphone), molette sur ordinateur, deux doigts au téléphone (déjà là).
     Le zoom part du trait choisi, et la photo agrandie glisse jusqu'au trait qu'on choisit ensuite. */
  const ZMAX = 6, zoomEcrit = z => '×' + (Math.round(z * 10) / 10).toLocaleString(LOCALE);
  const zoomBtn = cls => { const z = CTR.zoom || 1; return `<span class="vc-zoom ${cls}" role="group" aria-label="${F('Zoom')}"><button type="button" data-vc="zoom" data-v="-1" aria-label="${F('Dézoomer')}"${z <= 1 ? ' disabled' : ''}>−</button><b class="num">${zoomEcrit(z)}</b><button type="button" data-vc="zoom" data-v="1" aria-label="${F('Zoomer')}"${z >= ZMAX ? ' disabled' : ''}>+</button></span>`; };
  function zoomDit() { const z = CTR.zoom || 1; document.querySelectorAll('.vc-zoom').forEach(o => { o.querySelector('b').textContent = zoomEcrit(z); o.querySelector('[data-v="-1"]').disabled = z <= 1; o.querySelector('[data-v="1"]').disabled = z >= ZMAX; }); }
  // Milieu du trait choisi, en part de la photo
  const visee = () => { const L = CTR.L, i = CTR.sel; return i < 4 ? [L[i] / 100, (L[5] + L[6]) / 200] : [(L[1] + L[2]) / 200, L[i] / 100]; };
  let zoomA = 0;
  function zoomVers(nz) {
    const sc = document.getElementById('ctrscroll'), wrap = document.getElementById('ctrwrap'); if (!sc || !wrap || !CTR.L) return;
    cancelAnimationFrame(zoomA);
    const w = sc.clientWidth, h = sc.clientHeight, oz = CTR.zoom || 1, [cx, cy] = visee(), b = (x, m) => Math.max(0, Math.min(m, x));
    const S0 = [sc.scrollLeft, sc.scrollTop], S1 = [b(cx * w * nz - w / 2, w * (nz - 1)), b(cy * h * nz - h / 2, h * (nz - 1))];
    const pose = e => { const z = oz + (nz - oz) * e; CTR.zoom = z; wrap.style.width = z * 100 + '%'; sc.scrollLeft = S0[0] + (S1[0] - S0[0]) * e; sc.scrollTop = S0[1] + (S1[1] - S0[1]) * e; CTR.sx = sc.scrollLeft; CTR.sy = sc.scrollTop; };
    const fin = () => { CTR.zoom = nz; pose(1); zoomDit(); };
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { fin(); return; }
    const t0 = performance.now(), pas = t => { if (!wrap.isConnected) { CTR.zoom = nz; CTR.sx = S1[0]; CTR.sy = S1[1]; return; } const v = Math.min(1, Math.max(0, (t - t0) / 280)); if (v >= 1) { fin(); return; } pose(1 - Math.pow(1 - v, 3)); zoomA = requestAnimationFrame(pas); };
    zoomA = requestAnimationFrame(pas);
  }
  // Trait choisi hors de la photo agrandie : elle glisse jusqu'à lui
  let zoomSel = '';
  function zoomSuit() {
    const k = CTR.img + '|' + CTR.sel; if (k === zoomSel) return; zoomSel = k;
    const z = CTR.zoom || 1, sc = document.getElementById('ctrscroll'); if (z <= 1.01 || !sc || LD) return;
    const v = CTR.sel < 4, u = visee()[v ? 0 : 1] * (v ? sc.clientWidth : sc.clientHeight) * z - (v ? sc.scrollLeft : sc.scrollTop), m = v ? sc.clientWidth : sc.clientHeight;
    if (u < 16 || u > m - 16) zoomVers(z);
  }
  document.addEventListener('wheel', e => {
    if (!actif() || !(e.target.closest && e.target.closest('.vc #ctrscroll'))) return;
    const z = CTR.zoom || 1; if (e.deltaY >= 0 && z <= 1) return; // déjà en entier : la page défile
    e.preventDefault(); cancelAnimationFrame(zoomA); ctrZoomTo(z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * .004), e.clientX, e.clientY); if (CTR.zoom < 1.03) ctrZoomTo(1); zoomDit();
  }, { passive: false });
  document.addEventListener('pointerup', () => { if (document.querySelector('.vc-zoom')) zoomDit(); }); // après deux doigts

  /* ---------- Téléphone : zone de la loupe, côtés et flèches (29/12/2026) ---------- */
  const CADRE = i => i % 4 === 1 || i % 4 === 2;
  // La loupe reste sous la carte, ses flèches de chaque côté
  function fleche(d) { const v = CTR.sel < 4; return `<button class="btn soft vg-f" data-act="ctrnudge" data-v="${d}" aria-label="${F(v ? (d < 0 ? 'Vers la gauche' : 'Vers la droite') : (d < 0 ? 'Vers le haut' : 'Vers le bas'))}">${v ? (d < 0 ? '←' : '→') : (d < 0 ? '↑' : '↓')}</button>`; }
  function barre(ph) {
    const sd = ctrSideOf(CTR.sel) || 'l', v = sd === 'l' || sd === 'r';
    // Les languettes sont dans la loupe, une par trait, sans légende (essai du 29/12/2026 : « ça surcharge » sur la carte) : dessinées en CSS sur ses deux traits
    // Grande loupe (30/12/2026, son choix entre trois maquettes) : la carte en petit à gauche, l'endroit réglé en grand à droite
    return `<div class="vg-fin" data-sd="${sd}">${ph}<div class="vc-loupe ${v ? 'v' : 'h'}" id="vcloupe"><i class="b" aria-hidden="true"></i><i class="c" aria-hidden="true"></i><span class="vg-lz" role="group" aria-label="${F('Zoom')}"><button type="button" data-vc="lz" data-v="-1" aria-label="${F('Dézoomer')}"${LZ <= 1 ? ' disabled' : ''}>−</button><button type="button" data-vc="lz" data-v="1" aria-label="${F('Zoomer')}"${LZ >= LZMAX ? ' disabled' : ''}>+</button></span></div>
      <div class="face vc-cotes vg-cotes" role="group" aria-label="${F('Côté de la carte')}">${SIDES.map(([k, l]) => `<button type="button" data-vc="cote" data-v="${k}" aria-pressed="${sd === k}">${F(l)}</button>`).join('')}</div>
      <div class="vg-pas">${fleche(-1)}<button class="btn soft vc-undo2" data-rd="undo" data-k="m" aria-label="${motDefaire()}" title="${motDefaire()}">↶</button>${fleche(1)}</div></div>`;
  }
  /* Zone montrée dans la loupe : claire sur la petite carte, le reste un peu assombri (30/12/2026, Jérémie : « gros cadre blanc, pas
     très beau »). Le doigt sur la petite carte y amène la loupe, tout autour ; les traits se règlent dans la loupe, en grand. */
  function zone(sd, v, x0, z, long, le) {
    const o = document.querySelector('.vg-zone'); if (!o) return;
    const L = CTR.L, m = v ? le(L[5], L[6]) : le(L[1], L[2]);
    const d0 = Math.max(0, m - long / 2), d1 = Math.min(100, m + long / 2); // la zone ne sort jamais de la photo
    o.style.left = (v ? x0 : d0) + '%'; o.style.top = (v ? d0 : x0) + '%';
    o.style.width = (v ? z : d1 - d0) + '%'; o.style.height = (v ? d1 - d0 : z) + '%';
  }
  let ZG = null;
  function vaA(e) {
    const w = document.getElementById('ctrwrap'), L = CTR.L; if (!w || !L) return;
    const r = w.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100, now = ctrSideOf(CTR.sel) || 'l';
    const d = { l: Math.abs(x - (L[0] + L[1]) / 2) * r.width / 100, r: Math.abs(x - (L[2] + L[3]) / 2) * r.width / 100, t: Math.abs(y - (L[4] + L[5]) / 2) * r.height / 100, b: Math.abs(y - (L[6] + L[7]) / 2) * r.height / 100 };
    d[now] -= 6; // le côté en cours l'emporte de peu : pas de saut dans les coins
    const sd = Object.keys(d).sort((a, b) => d[a] - d[b])[0], v = sd === 'l' || sd === 'r';
    if (sd !== now) { CTR.sel = CTR_SIDE[sd][CADRE(CTR.sel) ? 1 : 0]; WIN = null; w.querySelectorAll('.ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === CTR.sel)); coteLoupe(); }
    const [a, b] = v ? [L[5], L[6]] : [L[1], L[2]]; OU[CTR.img + '|' + sd] = Math.max(0, Math.min(1, ((v ? y : x) - a) / (b - a))); ctrLoupe();
  }
  document.addEventListener('pointerdown', e => {
    if (!CTR.L || !(e.target.closest && e.target.closest('.vg #ctrwrap'))) return;
    e.stopPropagation(); if (ZG != null) return; e.preventDefault(); ZG = e.pointerId; vaA(e);
  }, true);
  document.addEventListener('pointermove', e => { if (ZG === e.pointerId && CTR.L) { e.stopPropagation(); vaA(e); } }, true);
  const zgFin = e => { if (ZG === e.pointerId) ZG = null; };
  document.addEventListener('pointerup', zgFin, true); document.addEventListener('pointercancel', zgFin, true);
  // Sens de la loupe et des flèches quand on change de côté
  function coteLoupe() {
    const f = document.querySelector('.vg-fin'), lp = f && f.querySelector('#vcloupe'); if (!lp) return;
    document.querySelectorAll('.vg-cotes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ctrSideOf(CTR.sel))));
    f.dataset.sd = ctrSideOf(CTR.sel) || 'l'; const v = CTR.sel < 4; if (lp.classList.contains(v ? 'v' : 'h')) return;
    lp.classList.toggle('v', v); lp.classList.toggle('h', !v);
    f.querySelectorAll('.vg-f').forEach(b => { const d = document.createElement('div'); d.innerHTML = fleche(+b.dataset.v); b.textContent = d.textContent; b.setAttribute('aria-label', d.firstElementChild.getAttribute('aria-label')); });
    lp.querySelectorAll('i').forEach(x => { x.style.left = x.style.top = ''; });
  }
  function poseP() {
    coteLoupe();
  }
  if (TEL.addEventListener) TEL.addEventListener('change', () => { if (app.querySelector('.vc')) render(); });

  /* ---------- Écran 1 : vérifier une face ---------- */
  /* Carte encore en lecture (29/12/2026, Jérémie) : les traits se règlent déjà, mais on ne valide et on ne copie qu'une fois la carte
     connue, car une e-Card ou une carte sans bordure ne se mesure pas pareil. 12 s au plus : jamais bloqué par une lecture trop longue. */
  let lecture = { img: '', t: 0, r: 0 };
  function attendCarte() {
    const sc = window.CallItScanner, img = imgOf('recto'); if (sc && sc.SC && sc.SC.contour) return true; // bords comparés à l'image de la carte (scanner-carte.js, 6 s au plus)
    if (img && window.CallItOr && CallItOr.attend()) return true; // carte dorée : traits en cours de pose (centrage-or.js)
    if (CTR.key || !img || !sc || !sc.enLecture || !sc.enLecture()) return false;
    if (lecture.img !== img) { clearTimeout(lecture.r); lecture = { img, t: Date.now(), r: setTimeout(() => { if (app.querySelector('.vc')) (sc.rendDoux || render)(); }, 12100) }; }
    return Date.now() - lecture.t < 12000;
  }
  function photo(lines) {
    return `<div class="ctr-scroll${VC.lock && !grand() ? ' vc-bloque' : ''}" id="ctrscroll"${CTR.ar ? ` style="aspect-ratio:${CTR.ar}"` : ''}><div class="ctr-wrap${typeof ctrCourbeVu === 'function' && ctrCourbeVu() ? ' ctr-courbe-on' : ''}" id="ctrwrap" style="width:${(CTR.zoom || 1) * 100}%"><img src="${ctrSrc(CTR.img)}" alt="" draggable="false">${typeof ctrCourbeTrace === 'function' ? ctrCourbeTrace() : ''}${lines}${cotesPhoto()}</div></div>`;
  }
  function viewVerifier(c, res, lines) {
    const p = presentes(), deux = p.length > 1, n = p.indexOf(CTR.side) + 1;
    const autre = CTR.scan && FACES.find(f => f !== CTR.side && imgOf(f) && !okF(f));
    const tog = `<div class="face" role="group" aria-label="${F('Face de la carte')}">${FACES.filter(f => imgOf(f)).map(f => `<button data-act="ctrside" data-v="${f}" aria-pressed="${CTR.side === f}">${F(f === 'recto' ? 'Avant' : 'Arrière')}${okF(f) && f !== CTR.side ? ' ✓' : ''}${deux && f === CTR.side ? ` · ${n}/2` : ''}</button>`).join('')}</div>`;
    const lit = attendCarte(), li = CTR.lien;
    const ok = li ? (res && !res.bad ? `<button class="btn primary" data-vc="envoyer">${F(li.mien ? 'Mettre à jour mon lien' : 'Envoyer mon avis')}</button>` : '') : lit ? `<button class="btn primary" disabled>${F('Lecture de la carte…')}</button>` : res && !res.bad ? `<button class="btn primary" data-act="ctrok">${F(autre === 'recto' ? 'C’est bon, à l’avant' : autre ? 'C’est bon, à l’arrière' : 'C’est bon, voir le résultat')}</button>` : '';
    // Carte reconnue : son type (e-Card, sans bordure…) vient d'elle, on ne le demande plus (17/12/2026, Jérémie : « t'avais pas dit
    // qu'on les détectait ? ») ; le lien reste quand la carte n'est pas reconnue, ou pour dire qu'elle est mesurée en e-Card.
    const inconnue = CTR.scan && !lit && !CTR.key && window.CallItScanner && CallItScanner.choisirCarte;
    const vcI = `<button class="vc-i" data-vc="regle" aria-label="${F('Comment cette carte est mesurée')}">${icon('info', 18)}</button>`;
    const type = lit || li ? '' : CTR.side === 'recto' && window.CallItOr && CallItOr.doute(CTR.img) ? `<div class="small vc-type vc-regle">${F('Bordure peu visible : vérifie les traits.')}${vcI}</div>` : CTR.side === 'recto' && window.CallItOr && CallItOr.deduit() ? `<div class="small vc-type vc-regle">${F(CallItOr.deduit())}${vcI}</div>` : regleDe() ? `<div class="small vc-type vc-regle">${F(CTR.type === 'ecard' ? 'e-Card / cristal' : 'Bordure devinée grâce au dessin.')}${vcI}</div>` : CTR.side === 'recto' && inconnue && !VC.type ? `<div class="small vc-type">${F('Carte pas reconnue')} · <button class="linkbtn" data-vc="choisir">${F('Choisir la carte')}</button> · <button class="linkbtn" data-vc="type">${F('Changer le type')}</button></div>` : CTR.side === 'recto' && (VC.type || !CTR.key || CTR.type === 'ecard' || (!CTR.scan && !CTR.recCle)) ? (VC.type ? ctrType() : `<div class="small vc-type">${F(CTR.type === 'ecard' ? 'Mesurée comme une e-Card : la gauche et le bas sont plus larges par design.' : 'Carte sans bordure ou e-Card ?')} <button class="linkbtn" data-vc="type">${F('Changer le type')}</button></div>`) : '';
    const ph = `<div class="vg-photo">${photo(lines + '<div class="vg-zone" aria-hidden="true"></div>')}</div>`;
    return `<div class="top top-start vg-top">${backBtn()}<h1 class="${deux ? 'sr' : 'title'}">${F('Centrage')}</h1>${deux ? tog.replace(/ · \d\/2/, '') : ''}<span class="vg-site" data-noi18n>${logo(20)}<small>callitcards.com</small></span></div>
    <div class="pad vc vg${type || !CTR.scan ? ' vg-t' : ''}">${etapes(1)}${live()}
      ${res ? barre(ph) : ph}
      <div class="vg-go">${!ok || lit || li || autre ? ok : `<button class="btn primary" data-vc="lien">${F('Copier le lien')}</button><button class="btn soft" data-vc="copier">${F('Copier l’image')}</button><button class="btn soft" data-act="ctrok">${F('Suivant')}</button>`}</div>${res && !res.bad && !li && typeof ctrCourbeBloc === 'function' ? ctrCourbeBloc() : ''}${CTR.scan ? type : `<div class="vg-bas">${type}<div class="small vc-type"><label class="linkbtn">${F('Choisir une autre photo')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label></div></div>`}
    </div>${tabs('')}`;
  }

  /* Le petit « i » (Jérémie, 30/12/2026) : seulement sur les cartes qui ont une règle de mesure à elles, avec sa propre photo.
     Le cadre est plein là où il est imprimé, en pointillé là où il est déduit. */
  const regleDe = () => CTR.side !== 'recto' ? '' : CTR.type === 'ecard' ? 'ecard' : (window.CallItOr && CallItOr.famille()) || '';
  function regle() {
    const f = regleDe(), L = CTR.L; if (!f || !L) return;
    const d = document.createElement('dialog'), w = L[3] - L[0], h = L[7] - L[4], pc = (a, b) => (a - b) * 100;
    const pourquoi = f === 'ecard' ? F('Sur ces cartes, le cadre est décalé exprès : on compare le haut à la droite et la gauche au bas, comme les sociétés de gradation.')
      : f === 'or' ? F('Sur les cartes dorées, la bordure est de l’or sur de l’or.') : f === 'VMAX' ? F('Sur les VMAX, la bordure s’efface vers le haut.') : f === 'V' || f === 'VSTAR' ? F('Sur les {0}, le logo et les reflets cachent une partie de la bordure.', f) : F('Sur les {0}, le Pokémon et les effets débordent sur la bordure.', f);
    d.className = 'sheet vc-regle-s';
    /* Le haut, en gros plan (Jérémie, 30/12/2026 : « c'est quoi les indications qui permettent de regarder la ligne du haut ») : le même
       symbole sur la carte officielle et sur sa photo, avec sa distance au bord. Vraies mesures, rien n'est dessiné à la main. */
    const R = f !== 'ecard' && CallItOr.repere();
    if (R) {
      const X = 39.5, Y = -1.3, W = 24, H = 8.6, mm = v => v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), y = v => (v - Y) / H * 100;
      const bande = (t, src, l, k, v, cl) => `<figure><figcaption>${t}</figcaption><div class="vc-regle-h"><img class="${cl}" src="${src}" alt="" style="left:${(l[0] - X) / W * 100}%;top:${y(l[1])}%;width:${k[0] / W * 100}%;height:${k[1] / H * 100}%"><i style="top:${y(0)}%;height:${v / H * 100}%"></i><b style="top:${y(v / 2)}%">${mm(v)} mm</b></div></figure>`;
      const bord = (L[5] - L[4]) / h * 88, r1 = v => Math.round(v * 10), ds = r1(R.off) - r1(R.toi), db = 25 - r1(bord);
      const suite = Math.abs(ds - db) > 1 ? F('Le dessin est un peu penché sur ta photo : au milieu, elle fait {0} mm.', mm(bord)) : db > 0 && ds > 0 ? F('Sur ta carte, le symbole est plus près du bord : elle fait donc {0} mm.', mm(bord)) : db < 0 && ds < 0 ? F('Sur ta carte, le symbole est plus loin du bord : elle fait donc {0} mm.', mm(bord)) : F('D’après la place du symbole, elle fait {0} mm sur ta carte.', mm(bord));
      d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b>${F('Comment cette carte est mesurée')}</b><button class="iconbtn" aria-label="${F('Fermer')}">${VT_X}</button></div>
        <div class="vc-rep"><p>${pourquoi} ${F('Il faut donc la deviner.')}</p>${bande(F('Carte officielle'), esc(R.ref), [0, 0], [63, 88], R.off, 'off')}${bande(F('Ta photo'), ctrSrc(CTR.img), [-L[0] / w * 63, -L[4] / h * 88], [6300 / w, 8800 / h], R.toi, '')}
        <p>${F('Sur la carte officielle, la bordure du haut fait 2,5 mm.')} ${suite}${f === 'VMAX' ? '' : ' ' + F('Même calcul pour les autres côtés.')}</p></div></form>`;
    } else d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b>${F('Comment cette carte est mesurée')}</b><button class="iconbtn" aria-label="${F('Fermer')}">${VT_X}</button></div><div class="vc-regle-c"><div class="vc-regle-p"><img src="${ctrSrc(CTR.img)}" alt="" style="width:${10000 / w}%;left:${-pc(L[0], 0) / w}%;top:${-pc(L[4], 0) / h}%"><i class="${f === 'ecard' ? '' : f === 'VMAX' ? 'haut' : 'tout'}" style="left:${pc(L[1], L[0]) / w}%;right:${pc(L[3], L[2]) / w}%;top:${pc(L[5], L[4]) / h}%;bottom:${pc(L[7], L[6]) / h}%"></i></div><div><p>${pourquoi}${f === 'ecard' ? '' : ' ' + F('Elle fait 2,5 mm de chaque côté, même là où elle ne se voit pas.')}</p>${f === 'ecard' ? '' : `<p class="small">${F('Règle tirée des rapports publics de TAG.')}</p>`}</div></div></form>`;
    document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.showModal();
  }

  /* ---------- Écran 2 : ton centrage ---------- */
  /* Étiquette de boîtier (Jérémie, 04/12/2026 : le bloc recto/verso + notes était « très plat ») : en haut le nom de la
     carte et la note PSA au mieux en grand, puis recto et verso en grand, puis BGS, CGC et la cote. Mêmes chiffres que ctrVerdict. */
  function dalle() {
    const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return '';
    const G = ctrGrades(rr, rv), n = x => x.toLocaleString(LOCALE);
    const c = CTR.key && BYKEY.get(CTR.key), q = c ? ctrCote(c) : null, nom = c ? cardName(c) : F('Ta carte');
    const face = f => {
      const src = imgOf(f), r = f === 'recto' ? rr : rv; if (!src || !r) return '';
      return `<div class="vd-f"><span class="vd-img"><img src="${ctrSrc(src)}" alt="">${(LOf(f) || []).map((v, i) => `<i class="vd-t ${i < 4 ? 'v' : 'h'} ${i % 4 === 0 || i % 4 === 3 ? 'out' : 'in'}" style="${i < 4 ? 'left' : 'top'}:${v}%"></i>`).join('')}</span><span class="small">${F(f === 'recto' ? 'Avant' : 'Arrière')}</span>
        <span class="vd-m" title="${F(r.labs[0])}"><i aria-hidden="true">↔</i><b class="num">${r.lr}/${100 - r.lr}</b></span><span class="vd-m" title="${F(r.labs[1])}"><i aria-hidden="true">↕</i><b class="num">${r.tb}/${100 - r.tb}</b></span><button class="linkbtn" data-vc="modif" data-v="${f}">${F('Modifier')}</button></div>`;
    };
    const chip = (t, v) => `<span class="vd-chip">${t} <b>${v}</b></span>`;
    const bgs = G.bgs == null ? '' : chip('BGS', G.bgs ? n(G.bgs) : '&lt;8');
    const cgc = G.cgc == null ? '' : chip('CGC', G.cgc === 10 ? '10' : G.cgc === 9 ? '9' : '&lt;9');
    const tag = G.tag == null ? '' : chip('TAG', G.tag ? n(G.tag) : '&lt;' + n(8.5));
    const mid = `<b class="ctr-mid">${F('limite')}</b>`;
    const bl = G.bl === 'oui' ? F('Black Label possible côté centrage : 50/50 à l’avant.') : G.bl === 'limite' ? F('Black Label : {0}. Il faut 50/50 à l’avant dans les deux sens, ici {1}.', mid, G.fw) : G.bl === 'front' ? F('Pas de Black Label : il faut 50/50 à l’avant, ici {0}.', G.fw) : G.bl === 'back' ? F('Pas de Black Label : il faut 55/45 à l’arrière, ici {0}.', G.bw) : G.bl === 'courbe' ? F('Carte courbée : pas de 10 possible, même avec ce centrage.') : '';
    const pr = G.pr === 'oui' ? F('Pristine 10 possible : 50/50 à l’avant.') : G.pr === 'limite' ? F('Pristine 10 : {0}, il faut 50/50.', mid) : '';
    // Photo trop petite (carte de moins de 350 px de large) : la mesure bouge d'un point, on le dit ici aussi (revue du 23/12/2026 :
    // la même carte donnait PSA 10 en grand et PSA 9 en petit, sans réserve ; la ligne n'existait que dans l'analyse)
    const petite = typeof ctrPetite === 'function' && ['recto', 'verso'].some(f => (f === 'recto' ? rr : rv) && ctrPetite(f));
    const notes = [petite ? F('Photo trop petite : centrage à 1 point près.') : '', bl, pr, !rr ? F('Mesure l’avant pour la note.') : '', rr && window.CallItOr && CallItOr.deduit() ? F(CallItOr.deduit()) : '', CTR.type === 'full' && rr ? F('Carte sans bordure : simple indication, les gradeurs jugent à l’œil.') : ''].filter(Boolean);
    const coul = G.psa <= 7 ? 'loss' : 'gain';
    return `<div class="vd"><div class="vd-tete"><div class="vd-nom"><span class="small">${F('Centrage')} CallIt!</span><b>${nom}</b>
        <span class="small">${F(rr && rv ? 'Avant et arrière' : rr ? 'L’avant seulement' : 'L’arrière seulement')}</span></div>
      ${rr ? `<div class="vd-note ${coul}"><b>${G.psa}</b><span>${F('PSA au mieux')}</span></div>` : ''}</div>
      <div class="vd-faces">${FACES.map(face).join('')}</div>
      <div class="vd-chips">${bgs}${cgc}${tag}${q ? chip(F('Cote'), ownMoney(q.u)) : ''}</div>
      ${q ? `<div class="small vd-pied">${F(q.estim ? 'estimation, non gradée' : 'non gradée')} · ${ownMoney(q.lo)} – ${ownMoney(q.hi)}</div>` : ''}
      ${notes.map(t => `<div class="small vd-pied">${t}</div>`).join('')}</div>`;
  }
  // Centrage repris depuis un lien (30/12/2026, Jérémie : « c'est l'ancien ») : le résultat est l'image que l'on partage
  let IM = { k: '', url: '' };
  function imageResultat(sansModif) {
    const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return '';
    const k = [UI, CTR.key, CTR.type, ...FACES.map(f => okF(f) ? (LOf(f) || []).join() : '')].join('|');
    if (IM.k !== k) {
      if (IM.url) URL.revokeObjectURL(IM.url); const moi = IM = { k, url: '' };
      ctrShareImage(UI, rr, rv, null).catch(() => null).then(b => { if (IM !== moi) return; if (!b) { const c = app.querySelector('.vc-image'); if (c) c.outerHTML = dalle(); return; } moi.url = URL.createObjectURL(b); const c = app.querySelector('.vc-image'); if (c) c.innerHTML = `<img src="${moi.url}" alt="">`; });
    }
    return `<div class="vc-face-g"><div class="vc-image">${IM.url ? `<img src="${IM.url}" alt="">` : `<img class="vc-attente" src="${ctrSrc(imgOf(rr ? 'recto' : 'verso'))}" alt="">`}</div>${sansModif ? '' : `<div>${presentes().map(f => `<button class="linkbtn" data-vc="modif" data-v="${f}">${F('Modifier')}${presentes().length > 1 ? ' · ' + F(f === 'recto' ? 'Avant' : 'Arrière') : ''}</button>`).join(' ')}</div>`}</div>`;
  }
  window.ctrImageResultat = imageResultat; // « Mesurer le centrage » montre la même image, à côté de ses chiffres (app.js)
  function viewResultat() {
    const sc = window.CallItScanner, ok = sc && sc.iaOk && sc.iaOk();
    const ana = `<button class="btn" data-act="${ok ? 'ctrscanana' : 'ctrcompte'}"><span class="vc-etoile">✦</span> ${F('Lancer l’analyse')}</button>`;
    // La carte scannée : un accès à sa fiche (cote, offres), et le rappel qu'elle est dans la collection quand elle y est
    const cf = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key), dans = cf && typeof collection !== 'undefined' && collection.some(it => it.key === cf.key);
    // Pas encore dans la collection : l'ajouter d'ici, en un toucher, avec ce centrage (17/12/2026, critique : le parcours
    // du nouveau venu se terminait sans ce bouton et sa collection restait vide)
    // Déjà dans la collection AVEC un centrage, et ce scan n'est pas parti de cet exemplaire : il garde le sien (revue du
    // 23/12/2026, le double d'un ami remplaçait la mesure de sa propre carte). On propose d'en ajouter une, ou de le remplacer.
    const garde = dans && CTR.itemId && collection.some(it => it.id === CTR.itemId && it.key === cf.key);
    const ajout = cf && !dans ? `<div class="vc-l"><button class="btn" data-vc="ajout">${F('Ajouter à ma collection')}</button><span class="small">${F('Avec ce centrage.')}</span></div>`
      : cf && !garde ? `<div class="vc-l"><button class="btn" data-vc="ajout">${F('Ajouter un double')}</button><span class="small">${F('Ta carte garde son centrage.')} <button type="button" class="linkbtn vc-remplace" data-vc="remplace">${F('Le remplacer')}</button></span></div>` : '';
    const fiche = cf ? `<div class="vc-l"><a class="btn" href="#/carte/${encodeURIComponent(cf.key)}">${F('Voir la fiche')}</a><span class="small">${F(garde ? 'Elle est dans ta collection, avec ce centrage.' : 'Sa cote, sa courbe de prix et les offres.')}</span></div>` : '';
    // Mesurée avant que la carte soit connue (26/12/2026) : elle se choisit d'ici, puis on revient avec la même mesure
    const choisir = !cf && sc && sc.choisirCarte && !sc.enLecture() ? `<div class="vc-l"><button class="btn" data-vc="choisir">${F('Choisir la carte')}</button><span class="small">${F('Pour voir sa cote et l’ajouter à ta collection.')}</span></div>` : '';
    // « À grader ? » ici même (17/12/2026, test avec 6 profils) : le verdict et son gain, sans repasser par un autre écran
    let grader = '', sansEtat = false;
    try {
      const A = cf && typeof agCalc === 'function' ? agCalc() : null;
      // Le centrage seul ne dit pas s'il faut grader (17/12/2026, Jérémie : « avec la pliure ça n'aurait pas de sens ») :
      // tant que les défauts n'ont pas été regardés, on propose l'analyse, pas un verdict. Le jury des Graders est juste dessous.
      if (A && !A.vide && !A.N) { sansEtat = true; grader = `<div class="panel stack vc-grader" style="gap:6px"><b>${F('À grader ?')}</b><div class="sub">${F('Le centrage seul ne le dit pas. Regarde d’abord ses défauts : un pli change tout.')}</div><div class="vc-l" style="margin-top:8px">${ana.replace('class="btn"', 'class="btn primary"')}<span class="small">${F(ok || membre() ? 'Coins, bords, surface et note, puis une page à partager.' : 'Coins, bords, surface et note · compte gratuit.')}</span></div></div>`; }
      else if (A && !A.vide) grader = `<div class="ag-verdict ${A.cls} mc-verdict vc-grader"><div class="small">${F('À grader ?')}</div><b class="ag-big">${F(A.verdict)}</b><div class="ag-why">${A.why}</div><a class="btn small" href="#/a-grader" style="align-self:flex-start;margin-top:8px">${F('Voir le détail')}</a></div>`;
    } catch (e) {}
    // Recto seul : le verso se propose ici (20/12/2026, Jérémie : « il m'a pas proposé de mettre le verso après le recto »).
    // La photo se prend sur place (scanner-carte.js, data-scverso) puis ses traits s'affichent.
    const verso = sc && imgOf('recto') && !imgOf('verso') ? `<div class="vc-l"><label class="btn">${F('Ajouter l’arrière')}<input type="file" accept="image/*" class="sr" data-scverso="1"></label><span class="small">${F('Pour mesurer aussi son centrage.')}</span></div>` : '';
    return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Ton centrage')}</h1></div>
    <div class="pad stack vc" style="gap:12px">${etapes(2)}
      <div class="vc-deux">${imageResultat() || dalle()}
      <div class="stack" style="gap:12px">${grader}
        <div class="vc-choix">${choisir}${verso}${ajout}<div class="vc-l"><button class="btn${sansEtat ? '' : ' primary'}" data-act="ctrshare">${icon('share', 16)} ${F('Partager mon centrage')}</button><button class="btn" data-vc="copier">${F('Copier')}</button></div>
        <div class="vc-l">${sauveBtn()}<span class="small">${F(me || membre() ? 'À retrouver dans « Mes analyses ».' : 'Dans « Mes analyses », avec un compte gratuit.')}</span></div>
        ${sansEtat ? '' : `<div class="vc-l">${ana}<span class="small">${F(ok || membre() ? 'Coins, bords, surface et note, puis une page à partager.' : 'Coins, bords, surface et note · compte gratuit.')}</span></div>`}
        </div>
        ${ctrCaseGraders()}${fiche ? `<div class="vc-choix">${fiche}</div>` : ''}${ctrComment()}</div></div>
    </div>${tabs('')}`;
  }

  /* ---------- Centrage d'un lien partagé (30/12/2026) ---------- */
  /* « Non, je l'ajuste » sur la page d'un lien (Jérémie : « pourquoi tu reprends pas l'écran de l'appli ») : ce même écran, avec la
     photo et les traits du lien. « Envoyer » rapporte les traits à la page, qui les ajoute aux avis (lien-avis.js, retourAppli) :
     rien n'est rangé dans l'appli du visiteur. */
  let lienLu = '';
  const lienTraits = v => { const t = String(v || '').split('_').map(Number); return t.length === 8 && t.every(x => x >= -4 && x <= 104) ? t : null; };
  async function lienOuvre(q) {
    const code = q.get('lien'), M = q.get('m') === '4' ? 4 : 0, face = q.get('face') === 'verso' ? 'verso' : 'recto', page = `/${code}?l=${UI}`, T = {}, ph = {};
    FACES.forEach(f => { T[f] = lienTraits(q.get(f)); });
    if (!/^[a-z2-9]{5}$/.test(code) || !T[face]) { location.replace(/^[a-z2-9]{5}$/.test(code) ? page : '#/centrage'); return; }
    await Promise.all(FACES.map(async f => { if (T[f]) ph[f] = await lienPhoto(code, f); }));
    if (parseHash().q.get('lien') !== code) return; // parti ailleurs entre-temps
    if (!ph[face]) { toast(F('Lecture impossible. Vérifie ta connexion.')); setTimeout(() => location.replace(page), 1800); return; }
    ctrRepart(); CTR.key = ''; CTR.scan = true; CTR.mode = 'scanner'; CTR.side = face; CTR.img = ph[face]; CTR.L = lienSur(T[face], M); CTR.asp = 63 / 88;
    const a = face === 'recto' ? 'verso' : 'recto'; if (ph[a]) CTR.faces[a] = { img: ph[a], L: lienSur(T[a], M) };
    CTR.lien = { code, M, page, avant: Object.fromEntries(FACES.map(f => [f, (LOf(f) || []).join()])) }; render(); window.scrollTo(0, 0);
  }
  function lienEnvoie() {
    const { code, M, page, avant } = CTR.lien, l = {};
    presentes().forEach(f => { const L = LOf(f), r = ctrResult(L, f); if (r && !r.bad && L.join() !== avant[f]) l[f] = L.map(v => Math.round((v * (100 + 2 * M) / 100 - M) * 100) / 100); });
    if (!Object.keys(l).length) { location.href = page; return; } // aucun trait déplacé : ce n'est pas une correction
    try { sessionStorage.setItem('callit.centrageLien', JSON.stringify({ code, face: CTR.side, l })); } catch (e) { toast(F('Lecture impossible. Vérifie ta connexion.')); return; }
    location.href = page;
  }
  /* Le propriétaire (30/12/2026, Jérémie : « pq y a encore écrit partager mon centrage ? ») : son lien est déjà partagé, un seul bouton
     y met ses nouveaux traits. La photo du lien ne change pas, les avis des visiteurs gardent donc leur place. */
  async function lienMaj(b) {
    const { M, page, mien: l } = CTR.lien, d = { recto: null, verso: null, seul: true, marge: true }, r = {};
    const rate = () => { b.disabled = false; b.textContent = F('Mettre à jour mon lien'); toast(F('Pas envoyé : vérifie ta connexion et réessaie.')); };
    FACES.forEach(f => { const L = LOf(f), x = L && ctrResult(L, f); if (x && !x.bad) { r[f] = x; d[f] = { lr: x.lr, tb: x.tb, l: L.map(v => Math.round((v * (100 + 2 * M) / 100 - M) * 100) / 100) }; } else if (l.mes[f]) d[f] = l.mes[f]; });
    const G = ctrGrades(r.recto || null, r.verso || null); Object.assign(d, { psa: G.psa, bgs: G.bgs, cgc: G.cgc, tag: G.tag });
    b.textContent = F('Mise à jour…');
    const images = Promise.all([UI, ...SHARE_LANGS.filter(x => x !== UI)].map(async x => [x, await ctrShareImage(x, r.recto || null, r.verso || null, l).catch(() => null)]));
    const ok = await avisFetch(l, 'mesures', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }).then(x => x.ok).catch(() => false);
    if (!ok) { rate(); return; }
    const G2 = load('liensAvis', []), o = G2.find(x => x.code === l.code); if (o) { o.mes = { recto: d.recto, verso: d.verso }; save('liensAvis', G2); }
    save('centrageValide', [l.code, ...load('centrageValide', []).filter(x => x !== l.code)].slice(0, 50)); // ses propres traits : plus de question sur la page
    // L'aperçu du lien (Facebook) montre les nouveaux chiffres. L'une après l'autre : chaque envoi réécrit la fiche du lien.
    // Carte inconnue de l'appli ouverte : son image perdrait son nom, l'ancienne reste.
    if (!l.carte || CTR.key === l.carte) for (const [x, im] of await images) if (im) await fetch(`${SHARE_API}/api/analyse/${l.code}/image?cle=${encodeURIComponent(l.cle)}&lang=${x}${x === UI ? '' : '&main=0'}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: im }).catch(() => null);
    location.href = page;
  }
  document.addEventListener('callit-ctr-repart', () => { CTR.lien = null; CTR.repris = false; });
  document.addEventListener('click', e => { // la flèche ramène au lien, sans rien envoyer
    if (CTR.lien && parseHash().parts[0] === 'centrage' && e.target.closest && e.target.closest('[data-act="back"]')) { e.preventDefault(); e.stopPropagation(); location.href = CTR.lien.page; }
  }, true);

  /* ---------- Branchement ---------- */
  const baseView = viewCentrage;
  viewCentrage = function (params) { // eslint-disable-line no-global-assign
    const li = params.get('lien');
    if (li && !(CTR.lien && CTR.lien.code === li)) {
      if (lienLu !== location.hash) { lienLu = location.hash; lienOuvre(params); }
      return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Centrage')}</h1></div><div class="pad small">${F('Chargement…')}</div>${tabs('')}`;
    }
    if (!actif() || !CTR.img || !CTR.L) return baseView(params);
    const key = params.get('carte') || ''; if (key && key !== CTR.key) return baseView(params);
    const res = ctrResult(), okd = CTR.img && CTR.okd.has(CTR.img);
    if (ctrCourt(res, okd)) return baseView(params);
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
    const lignes = () => CTR.L.map((v, i) => `<div class="ctr-line ${i < 4 ? 'v' : 'h'} ${i % 4 === 0 || i % 4 === 3 ? 'out' : 'in'}${CTR.sel === i ? ' sel' : ''}" style="${i < 4 ? 'left' : 'top'}:${v}%" data-i="${i}"></div>`).join('');
    // « Mesurer le centrage » : « C'est bien elle ? » et le résultat restent ceux d'app.js
    if (!CTR.scan) return okd || (!c && !(window.CallItSport && CallItSport.agInfo(CTR.key)) && CTR.rec && !CTR.rec.sans && CTR.side === 'recto') ? baseView(params) : viewVerifier(c, res, lignes());
    if (fini()) return viewResultat();
    // La face affichée est déjà validée mais l'autre pas : on passe à l'autre, en la calant d'abord si besoin (08/12/2026)
    if (okd) { const f = FACES.find(x => imgOf(x) && !okF(x)); if (f) setTimeout(async () => { ctrFace(f); if (window.CallItScanner && CallItScanner.calerAvant && await CallItScanner.calerAvant(f)) render(); }, 0); }
    return viewVerifier(c, res, lignes());
  };
  // Après chaque rendu de ces écrans : la loupe, et l'état du bouton ↶ (redresse.js le tient à jour au « change »)
  const baseRender = render;
  render = function (keepFocus) { // eslint-disable-line no-global-assign
    if (CTR.lien && parseHash().q.get('lien') !== CTR.lien.code) { ctrRepart(); CTR.scan = false; lienLu = ''; } // parti ailleurs dans l'appli : la photo du lien n'y reste pas
    baseRender(keepFocus);
    window.CTR_LIBRE = !!app.querySelector('.vg'); // au téléphone, l'écran tient sans défiler : un trait se prend tout de suite
    window.CTR_FIGE = !!(VC.lock && !grand() && app.querySelector('.vc-bloque'));
    if (!app.querySelector('.vc')) return;
    loupe(); astuce();
    setTimeout(() => document.dispatchEvent(new Event('change')), 0);
  };
  /* Glisser dans la loupe (06/12/2026, « on peut faire mieux pour régler les bordures ») : le doigt prend le trait le plus
     proche (bleu ou vert) et le déplace agrandi, donc bien plus finement que sur la petite photo. */
  // Au doigt, comme sur la photo (30/11) : défiler la page ne bouge jamais un trait. Côté gauche/droite, le doigt doit partir
  // sur le côté ; côté haut/bas, il doit rester posé un instant (CTR_HOLD) avant de glisser. Sinon la page défile.
  // 25/12/2026 (Jérémie : « je peux pas bouger au doigt la barre ») : posé sur un trait (à LD_PRISE pixels près) ou sur son
  // étiquette, le doigt le prend tout de suite, dans tous les sens. Ailleurs dans la loupe, la page défile toujours.
  const LD_PRISE = 20;
  let LD = null, LP = null; const doigts = new Map(); // LP : deux doigts sur la loupe
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !grand() || !(e.target.closest && e.target.closest('#vcloupe')) || e.target.closest('.vg-lz')) return;
    doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (doigts.size === 2) { const [a, b] = [...doigts.values()]; if (LD && LD.v0 != null && CTR.L) CTR.L[LD.i] = LD.v0; LD = null; LP = { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), z: LZ }; const lp = document.getElementById('vcloupe'); if (lp) lp.classList.remove('vc-bouge'); }
  }, true);
  document.addEventListener('pointermove', e => {
    if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (LP && doigts.size === 2) { e.stopPropagation(); const [a, b] = [...doigts.values()]; zoomLoupe(LP.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / LP.d); }
  }, true);
  const lpFin = e => { doigts.delete(e.pointerId); if (!doigts.size) LP = null; };
  document.addEventListener('pointerup', lpFin, true); document.addEventListener('pointercancel', lpFin, true);
  document.addEventListener('pointerdown', e => {
    const lp = e.target.closest && e.target.closest('#vcloupe'); if (!lp || !CTR.L || !lp._win || LP || e.target.closest('.vc-ail, .vg-lz') || (LD && LD.id !== e.pointerId)) return;
    const sd = lp._win.sd, v = sd === 'l' || sd === 'r', [ib, ic] = CTR_SIDE[sd], R = lp.getBoundingClientRect(), size = v ? R.width : R.height;
    const at = (v ? e.clientX - R.left : e.clientY - R.top) / size * lp._win.z + lp._win.x0;
    // Le trait le plus proche ; entre les deux, celui qui est déjà choisi. Sur une étiquette, le trait qu'elle nomme.
    const tag = e.target.closest('.vc-tag'), px = i => Math.abs(CTR.L[i] - at) / lp._win.z * size * (i === CTR.sel ? 0.6 : 1);
    const i = tag ? (tag.dataset.v === '1' ? ic : ib) : px(ib) <= px(ic) ? ib : ic, touch = e.pointerType === 'touch';
    const pris = !!tag || Math.abs(CTR.L[i] - at) / lp._win.z * size <= LD_PRISE;
    LD = { id: e.pointerId, sd, v, i, v0: CTR.L[i], z: lp._win.z, x0: lp._win.x0, size, p: v ? e.clientX : e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp, armed: !touch, tap: touch, pris }; lp.classList.toggle('vc-bouge', !touch);
    if (!touch) { e.preventDefault(); try { lp.setPointerCapture(e.pointerId); } catch (er) {} CTR.sel = i; ctrSoft(); }
  });
  // Trait sous le doigt : le premier mouvement ne doit pas lancer le défilement. En Gauche / Droite, monter ou descendre défile.
  document.addEventListener('touchmove', e => { if (LD && (LD.armed || (LD.pris && !LD.v)) && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointermove', e => {
    if (!LD || e.pointerId !== LD.id || !CTR.L) return;
    if (LD.tap) {
      const dx = e.clientX - LD.x, dy = e.clientY - LD.y; if (Math.hypot(dx, dy) < 4) return;
      if (!(LD.v ? Math.abs(dx) > Math.abs(dy) : LD.pris || e.timeStamp - LD.t0 >= CTR_HOLD)) { LD = null; return; } // la page défile
      LD.tap = false; LD.armed = true; LD.p = LD.v ? e.clientX : e.clientY; CTR.sel = LD.i; const lp = document.getElementById('vcloupe'); if (lp) lp.classList.add('vc-bouge'); ctrSoft();
    }
    const p = LD.v ? e.clientX : e.clientY, d = (p - LD.p) / LD.size * LD.z; LD.p = p; const i = CTR.sel;
    CTR.L[i] = Math.max(0, Math.min(100, CTR.L[i] + d));
    const el = document.querySelector(`#ctrwrap [data-i="${i}"]`); if (el) el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
  });
  const ldUp = e => { if (!LD || e.pointerId !== LD.id) return; const tap = LD.tap && e.type === 'pointerup', i = LD.i; LD = null; const lp = document.getElementById('vcloupe'); if (lp) lp.classList.remove('vc-bouge');
    if (tap) CTR.sel = i; // simple appui : choisit le trait le plus proche
    ctrSoft(); document.dispatchEvent(new Event('change')); };
  document.addEventListener('pointerup', ldUp); document.addEventListener('pointercancel', ldUp);
  // Choisit le trait du côté affiché : true = fin de la bordure, false = bord de la carte, null = l'autre
  function choisirTrait(cadre) {
    const sd = ctrSideOf(CTR.sel) || 'l', [ib, ic] = CTR_SIDE[sd];
    CTR.sel = cadre == null ? (CTR.sel === ic ? ib : ic) : cadre ? ic : ib;
    document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === CTR.sel));
    loupe();
  }
  // Indice de la première fois (21/12/2026, Jérémie : des tips pour la première fois, sans charger la page) : sans texte,
  // l'interrupteur passe tout seul sur l'autre trait puis revient, une seule fois par appareil. Un toucher l'arrête.
  const ASTUCE = 'callit-ctr-astuce-trait';
  let astuceT = [];
  function astuceVue() { astuceT.forEach(clearTimeout); astuceT = []; try { localStorage.setItem(ASTUCE, '1'); } catch (e) {} }
  function astuce() {
    const sw = document.querySelector('.vc-fin .vc-sw'); if (astuceT.length || !sw) return;
    try { if (localStorage.getItem(ASTUCE)) return; } catch (e) { return; }
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Seulement quand l'interrupteur se voit (au téléphone, il est sous la photo ou sous la barre du bas) : sinon, au défilement
    const r = sw.getBoundingClientRect(), vu = r.top >= 0 && r.bottom <= innerHeight && sw.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    if (!vu) { window.addEventListener('scroll', astuce, { passive: true, once: true }); return; }
    astuceT = [setTimeout(() => choisirTrait(null), 1200), setTimeout(() => { choisirTrait(null); astuceVue(); }, 2300)];
  }
  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { if (astuceT.length) astuceVue(); }, true));
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-vc]'); if (!b || (!actif() && b.dataset.vc !== 'modif')) return;
    const a = b.dataset.vc;
    if (a === 'regle') { regle(); return; }
    if (a === 'envoyer') { b.disabled = true; if (CTR.lien.mien) lienMaj(b); else lienEnvoie(); return; }
    if (a === 'trait') { astuceVue(); choisirTrait(b.dataset.v != null ? b.dataset.v === '1' : null); return; }
    /* 29/12/2026 (Jérémie : beaucoup partagent une capture d'écran, « juste un bouton copier et puis ça verrouille tout de suite le
       centrage ») : l'image ou le lien se copie avec les traits du moment, sans quitter l'écran. */
    if (a === 'copier' || a === 'lien') { const avant = new Set(CTR.okd), verif = !!app.querySelector('.vg'); if (verif) CTR.okd.add(CTR.img);
      const rr = agFace('recto'), rv = agFace('verso'); if (verif && typeof ctrGarde === 'function') ctrGarde();
      if (a === 'copier') ctrCopieCentrage(rr, rv);
      else { const lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI, img = CTR.img, L = CTR.L.join(), valide = new Set(CTR.okd);
        ctrCopieLien(rr, rv, b).then(async l => { if (!l) return; const bl = await ctrShareImage(lang, rr, rv, l).catch(() => null); if (CTR.img !== img || CTR.L.join() !== L) return; // traits changés entre-temps : cette image ne va plus avec ce lien
          if (bl) ctrLinkImage(l, bl, lang, rr, rv); const o = CTR.okd; CTR.okd = valide; ctrLinkFaces(l); CTR.okd = o; }); }
      if (verif) CTR.okd = avant; return; } // on reste sur l'écran : « Suivant » mène au résultat
    if (a === 'cote') { if (ctrSideOf(CTR.sel) === b.dataset.v) return; CTR.sel = CTR_SIDE[b.dataset.v][CADRE(CTR.sel) ? 1 : 0]; document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === CTR.sel)); WIN = null; ctrLoupe(); return; }
    if (a === 'lz') { zoomLoupe(+b.dataset.v > 0 ? LZ * 1.6 : LZ / 1.6); return; }
    if (a === 'zoom') { const z = CTR.zoom || 1, n = +b.dataset.v > 0 ? z * 1.5 : z / 1.5; zoomVers(n < 1.1 ? 1 : Math.min(ZMAX, n)); return; }
    if (a === 'ail') { const sd = ctrSideOf(CTR.sel) || 'l', k = CTR.img + '|' + sd; OU[k] = ENDROITS[(ENDROITS.indexOf(ouT(sd)) + 1) % ENDROITS.length]; const lp = document.getElementById('vcloupe');
      glisse(lp);
      loupe(); return; }
    if (a === 'fin') { VC.fin = !VC.fin; render(); const r = VC.fin && app.querySelector('.vc-fin'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (a === 'lock') { VC.lock = !VC.lock; try { localStorage.setItem('callit-ctr-fige', VC.lock ? '1' : '0'); } catch (e) {} render(); }
    else if (a === 'choisir') CallItScanner.choisirCarte();
    else if (a === 'type') { VC.type = true; render(); }
    else if (a === 'ajout') { if (CTR.key && typeof quickAdd === 'function') { quickAdd(CTR.key); const n = collection[collection.length - 1]; if (n && n.key === CTR.key) CTR.itemId = n.id; if (typeof ctrGarde === 'function') ctrGarde(); render(); } }
    else if (a === 'remplace') { const it = [...collection].reverse().find(x => x.key === CTR.key); if (it && typeof ctrGarde === 'function') { CTR.itemId = it.id; CTR.gardeVu = false; ctrGarde(); render(); } }
    else if (a === 'modif') { const f = b.dataset.v; ctrFace(f); CTR.okd.delete(CTR.img); render(); window.scrollTo(0, 0); }
  });
  // Nouvelle carte : réglage fin et type refermés
  document.addEventListener('callit-ctr-repart', () => { VC.fin = false; VC.type = false; });
  window.addEventListener('resize', () => { if (app.querySelector('.vc')) loupe(); });
})();
// « Carte courbée ? » replié : il reste ouvert ou fermé d'un rendu à l'autre (11/12/2026)
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('ctr-courbe') && typeof CTR !== 'undefined') CTR.courbeOuvert = e.target.open; }, true);
