/* CallIt! · vérifier le centrage : le même écran partout, pour le Scanner, « Mesurer le centrage », « Ajuster le centrage » d'une analyse
   et le centrage d'un lien partagé.
   1. « Centrage » (viewVerifier) : une face à la fois, la carte en petit, l'endroit réglé en grand dans la loupe, ← → pour pousser le
      trait choisi, et les notes (PSA, CGC, BGS, TAG, PCA, Black Label) qui bougent avec les traits.
   2. « Ton centrage » (viewResultat) : l'image du résultat, puis partager, l'ajouter à sa collection ou lancer l'analyse.
   Les traits, l'annulation et le calage restent ceux de app/centrage.js et de redresse.js. */
(function () {
  'use strict';
  if (typeof viewCentrage !== 'function' || typeof CTR === 'undefined' || typeof ctrLoupe !== 'function') return;
  const FACES = ['recto', 'verso'];
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const LOf = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L;
  const okF = f => { const i = imgOf(f); return !!(i && CTR.okd.has(i)); };
  const presentes = () => FACES.filter(f => imgOf(f) && LOf(f));
  const fini = () => { const p = presentes(); return p.length > 0 && p.every(okF); };
  const actif = () => CTR.mode !== 'analyser'; // partout, sauf sur la page de l'Analyse
  const retouche = () => CTR.mode === 'retouche'; // « Ajuster le centrage » d'une analyse, voir plus bas
  let typeOuvert = false; // « Changer le type » touché : le choix du type est ouvert
  const SIDES = [['l', 'Gauche'], ['t', 'Haut'], ['r', 'Droite'], ['b', 'Bas']];
  const etapes = n => CTR.scan && !retouche() && window.CallItScanner && CallItScanner.etapes ? CallItScanner.etapes(n) : '';

  /* ---------- La mesure et les notes, en direct ---------- */
  function mesures() {
    const rr = LOf('recto') ? ctrResult(LOf('recto'), 'recto') : null;
    const rv = LOf('verso') && (CTR.side === 'verso' || okF('verso')) ? ctrResult(LOf('verso'), 'verso') : null;
    return { rr: rr && !rr.bad ? rr : null, rv: rv && !rv.bad ? rv : null };
  }
  /* La largeur de chaque bordure en millimètres (07/12/2026 : « c'est ce que les gens aiment bien »). Les notes se
     jugent au ratio ; les mm se déduisent de la taille réelle de la carte (63 × 88 mm, ou celle du jeu choisi), sans rien mesurer de plus. */
  function bordsMM() {
    const L = CTR.L; if (!L) return null;
    const m = String((typeof GI === 'object' && GI && GI.size) || '').match(/([\d,.]+)\s*×\s*([\d,.]+)/);
    const [W, H] = m ? [parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.'))] : [63, 88];
    const lw = L[3] - L[0], lh = L[7] - L[4]; if (!(lw > 0 && lh > 0)) return null;
    return { l: (L[1] - L[0]) / lw * W, r: (L[3] - L[2]) / lw * W, t: (L[5] - L[4]) / lh * H, b: (L[7] - L[6]) / lh * H };
  }
  const mmTxt = v => (Math.round(Math.max(0, v) * 10) / 10).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  /* Les deux ratios en pastilles (07/12/2026) : du rouge au vert selon l'écart, et noir écrit en blanc à 50/50 tout rond.
     Teinte : vert jusqu'à 52/48, puis vers le rouge, rouge franc à partir de 65/35. */
  // Les mm des deux bordures à côté de leur ratio, dans le bandeau collé en haut (11/12/2026)
  const LETTRE = { l: 'G', r: 'D', t: 'H', b: 'B' }; // initiales des onglets Gauche, Droite, Haut, Bas
  function duo(pastille, a, b) { const v = bordsMM(), l = k => `<span><em>${F(LETTRE[k])}</em> ${mmTxt(v[k])}<i>mm</i></span>`; const mm = v ? `<span class="vc-mm num">${l(a)}${l(b)}</span>` : ''; return `<span class="vc-duo-mm">${a === 'l' ? mm + pastille : pastille + mm}</span>`; } // G/D tout à gauche, H/B tout à droite, les ratios au centre (11/12/2026)
  function ratio(fl, lab, a) {
    const d = Math.abs(a - 50), h = d === 0 ? 0 : Math.round(140 * Math.max(0, Math.min(1, 1 - (d - 2) / 13)));
    return `<span class="vc-r${d === 0 ? ' parfait' : ''}" style="--h:${h}" title="${F(lab)}"><span aria-hidden="true">${fl}</span><b class="num">${a}<i class="vc-sl">/</i>${100 - a}</b></span>`;
  }
  // PSA, CGC, BGS, TAG, PCA et Black Label sur une ligne, au téléphone comme sur ordinateur
  function notes(G) {
    const n = x => x.toLocaleString(LOCALE), c = (nom, v, cl) => `<span class="${cl}"><small>${nom}</small><b class="num">${v}</b></span>`;
    const bl = G.bl === 'oui' ? ['ok', '✓'] : G.bl === 'limite' ? ['lim', F('limite')] : ['non', '✗'];
    return `<div class="vg-notes">${c('PSA', G.psa, G.psa >= 9 ? 'ok' : G.psa <= 7 ? 'bas' : '')}${c('CGC', G.cgc || '&lt; 9', G.cgc === 10 ? 'ok' : '')}${c('BGS', G.bgs ? n(G.bgs) : '&lt; 8', G.bgs >= 9.5 ? 'ok' : '')}${c('TAG', G.tag ? n(G.tag) : '&lt; ' + n(8.5), G.tag === 10 ? 'ok' : '')}${c('PCA', G.pca || '&lt; 10', G.pca ? 'ok' : '')}${c('Black Label', bl[1], bl[0])}</div>`;
  }
  function live() {
    const res = ctrResult();
    if (!res) return '';
    if (res.bad) return `<div class="vc-live"><span class="small" style="text-align:center">${F('Les traits se croisent : remets chaque trait blanc à l’extérieur de son trait vert.')}</span></div>`;
    const { rr, rv } = mesures(), G = ctrGrades(rr, rv);
    return `<div class="vc-live vc-haut">${rr ? notes(G) : `<span class="small">${F('Vérifie aussi l’avant pour la note.')}</span>`}<div class="vc-m">${duo(ratio('↔', res.labs[0], res.lr), 'l', 'r')}${duo(ratio('↕', res.labs[1], res.tb), 't', 'b')}</div></div>`;
  }

  /* ---------- La loupe : la photo agrandie sur le côté choisi, avec son trait blanc (bord) et son trait vert (cadre) ---------- */
  // Cadrage gardé (11/12/2026 : « les boutons font toujours dézoomer ») : avant, dès qu'un trait passait près du
  // bord de la fenêtre, la loupe recalculait son zoom à chaque appui. Maintenant, même côté et même photo, le zoom ne change
  // plus ; si un trait sort de la fenêtre, elle glisse pour le suivre. Il ne change que si les deux traits n'y tiennent plus.
  // Gardé hors de l'élément : la loupe peut être refaite avec le panneau sans perdre son cadrage.
  let WIN = null, resserre = 0;
  const glisse = lp => { if (!lp || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return; lp.classList.add('vc-glisse'); clearTimeout(lp._g); lp._g = setTimeout(() => lp.classList.remove('vc-glisse'), 320); };
  // Endroit montré le long du côté (0 à 1), par photo et par côté : le milieu, ou là où le doigt a amené la loupe sur la petite carte.
  // Le tampon des cartes 30 ans, par exemple, cache le milieu (18/12/2026 : « j'ai le gros tampon 30 ans »).
  const OU = {}, ouT = sd => { const t = OU[CTR.img + '|' + sd]; return t == null ? 0.5 : t; };
  // Trait choisi pas encore bougé (26/12/2026 : « faudrait le faire clignoter pour que l'œil comprenne lequel est
  // sélectionné ») : il clignote doucement dans la loupe et sur la photo ; dès qu'il a bougé une fois, il reste fixe.
  const BOUGES = new Set(); let suivi = null;
  function clignote() {
    const k = CTR.img + '|' + CTR.sel, u = CTR.L[CTR.sel];
    if (suivi && suivi.k === k && Math.abs(suivi.u - u) > 1e-6) BOUGES.add(k);
    suivi = { k, u };
    ['vcloupe', 'ctrwrap'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('vc-attend', !BOUGES.has(k)); });
  }
  /* Zoom de la loupe (30/12/2026 : « faudrait pouvoir zoomer encore plus facilement ») : − et + dans la loupe,
     ou deux doigts dessus. Agrandie, elle suit le trait choisi quand les deux n'y tiennent plus. */
  let LZ = 1; const LZMAX = 6;
  function zoomLoupe(n) { LZ = Math.max(1, Math.min(LZMAX, n)); if (LZ < 1.08) LZ = 1; WIN = null; loupe(); const o = document.querySelector('.vg-lz'); if (o) { o.children[0].disabled = LZ <= 1; o.children[1].disabled = LZ >= LZMAX; } }
  function loupe() {
    const lp = document.getElementById('vcloupe'), L = CTR.L; if (!lp || !L || !CTR.img) return;
    clignote();
    if (window.CallItCourbe && CallItCourbe.loupe(lp)) { WIN = null; return; } // bord courbé, réglé point par point (centrage-courbe.js)
    const sd = ctrSideOf(CTR.sel) || 'l', v = sd === 'l' || sd === 'r', [ib, ic] = CTR_SIDE[sd];
    const im = document.querySelector('#ctrwrap img'), w = lp.clientWidth, h = lp.clientHeight;
    const asp = im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : 0.716;
    const ecart = Math.abs(L[ib] - L[ic]), mil = (L[ib] + L[ic]) / 2, borne = (z, x) => Math.max(0, Math.min(100 - z, x));
    // Zoom maximal (18/12/2026, le bas d'une e-Card : « c'est même pas zoomé ») : la photo agrandie doit toujours
    // remplir la loupe. Si la bordure est trop large pour y faire tenir les deux traits, la loupe suit le trait choisi.
    // Zoom minimal : pas plus de 3 fois la taille réelle de la photo, au-delà on ne voit que du flou (« on voit rien »)
    const nat = im && im.naturalWidth ? (v ? im.naturalWidth : im.naturalHeight) : 0, zNet = nat ? (v ? w : h) * 100 / (nat * 3) : 6;
    const zMax = Math.max(v ? w * 100 / (h * asp) : h * 100 * asp / w, 1);
    // Zone montrée : 3,2 fois l'écart entre le bord et le cadre (2,4 fois en haut et en bas, où la loupe est moins haute que large)
    const large = ecart * (v ? 3.2 : 2.4), tenu = large <= zMax;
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
  }
  // Pendant le glisser et les petites flèches : la mesure, les notes et la loupe suivent sans refaire la page
  let attente = 0;
  function maj() {
    if (attente || !actif() || !document.querySelector('.vc-live')) return;
    attente = requestAnimationFrame(() => { attente = 0; const o = document.querySelector('.vc-live'); if (!o) return; const t = document.createElement('div'); t.innerHTML = live(); if (t.firstElementChild) o.replaceWith(t.firstElementChild); const b = document.querySelector('[data-vc="garder"]'); if (b) b.textContent = motGarder(); loupe(); });
  }
  const suivre = () => { coteLoupe(); maj(); }; // appelé par ctrLoupe (app/centrage.js) dès que le trait choisi bouge

  /* ---------- La petite carte, les côtés et les flèches (29/12/2026) ---------- */
  const CADRE = i => i % 4 === 1 || i % 4 === 2;
  function fleche(d) { const v = CTR.sel < 4; return `<button class="btn soft vg-f" data-act="ctrnudge" data-v="${d}" aria-label="${F(v ? (d < 0 ? 'Vers la gauche' : 'Vers la droite') : (d < 0 ? 'Vers le haut' : 'Vers le bas'))}">${v ? (d < 0 ? '←' : '→') : (d < 0 ? '↑' : '↓')}</button>`; }
  function barre(ph) {
    const sd = ctrSideOf(CTR.sel) || 'l', v = sd === 'l' || sd === 'r';
    // Les languettes sont dans la loupe, une par trait, sans légende (essai du 29/12/2026 : « ça surcharge » sur la carte) : dessinées en CSS sur ses deux traits
    // Grande loupe (30/12/2026, son choix entre trois maquettes) : la carte en petit à gauche, l'endroit réglé en grand à droite
    return `<div class="vg-fin" data-sd="${sd}">${ph}<div class="vc-loupe ${v ? 'v' : 'h'}" id="vcloupe"><i class="b" aria-hidden="true"></i><i class="c" aria-hidden="true"></i><span class="vg-lz" role="group" aria-label="${F('Zoom')}"><button type="button" data-vc="lz" data-v="-1" aria-label="${F('Dézoomer')}"${LZ <= 1 ? ' disabled' : ''}>−</button><button type="button" data-vc="lz" data-v="1" aria-label="${F('Zoomer')}"${LZ >= LZMAX ? ' disabled' : ''}>+</button></span></div>
      <div class="face vg-cotes" role="group" aria-label="${F('Côté de la carte')}">${SIDES.map(([k, l]) => `<button type="button" data-vc="cote" data-v="${k}" aria-pressed="${sd === k}">${F(l)}</button>`).join('')}</div>
      <div class="vg-pas">${fleche(-1)}<button class="btn soft vc-undo2" data-rd="undo" data-k="m" aria-label="${motDefaire()}" title="${motDefaire()}">↶</button>${fleche(1)}${window.CallItCourbe ? `<button class="btn soft vc-courbe" data-vc="courbe" aria-pressed="${CallItCourbe.on()}">${F('Courbe')}</button>` : ''}</div><div class="small vc-dit" role="status"></div></div>`;
  }
  /* Zone montrée dans la loupe : claire sur la petite carte, le reste un peu assombri (30/12/2026 : « gros cadre blanc, pas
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
    const [a, b] = v ? [L[5], L[6]] : [L[1], L[2]]; const ou = OU[CTR.img + '|' + sd] = Math.max(0, Math.min(1, ((v ? y : x) - a) / (b - a))); if (window.CallItCourbe) CallItCourbe.va(sd, ou); ctrLoupe();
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

  /* ---------- Écran 1 : vérifier une face ---------- */
  /* Carte encore en lecture (29/12/2026) : les traits se règlent déjà, mais on ne valide et on ne copie qu'une fois la carte
     connue, car une e-Card ou une carte sans bordure ne se mesure pas pareil. 12 s au plus : jamais bloqué par une lecture trop longue. */
  let lecture = { img: '', t: 0, r: 0 };
  function attendCarte() {
    const sc = window.CallItScanner, img = imgOf('recto'); if (sc && sc.SC && sc.SC.contour) return true; // bords comparés à l'image de la carte (scanner-carte.js, 6 s au plus)
    if (img && window.CallItOr && CallItOr.attend()) return true; // carte dorée : traits en cours de pose (centrage-or.js)
    if (CTR.key || !img || !sc || !sc.enLecture || !sc.enLecture()) return false;
    if (lecture.img !== img) { clearTimeout(lecture.r); lecture = { img, t: Date.now(), r: setTimeout(() => { if (app.querySelector('.vc')) (sc.rendDoux || render)(); }, 12100) }; }
    return Date.now() - lecture.t < 12000;
  }
  const lignes = () => CTR.L.map((v, i) => `<div class="ctr-line ${i < 4 ? 'v' : 'h'} ${i % 4 === 0 || i % 4 === 3 ? 'out' : 'in'}${CTR.sel === i ? ' sel' : ''}" style="${i < 4 ? 'left' : 'top'}:${v}%" data-i="${i}"></div>`).join('');
  function photo() {
    return `<div class="ctr-scroll" id="ctrscroll"${CTR.asp ? ` style="aspect-ratio:${CTR.asp}"` : ''}><div class="ctr-wrap" id="ctrwrap"><img src="${ctrSrc(CTR.img)}" alt="" draggable="false">${lignes()}<div class="vg-zone" aria-hidden="true"></div></div></div>`;
  }
  function viewVerifier(c, res) {
    mesaPrete();
    const deux = presentes().length > 1, rt = retouche(), seul = CTR.scan || rt; // seul : pas de photo à changer depuis cet écran
    const autre = CTR.scan && !rt && FACES.find(f => f !== CTR.side && imgOf(f) && !CallItScanner.valide(f));
    const tog = !deux ? '' : `<div class="face" role="group" aria-label="${F('Face de la carte')}">${FACES.filter(f => imgOf(f)).map(f => `<button data-act="ctrside" data-v="${f}" aria-pressed="${CTR.side === f}">${F(f === 'recto' ? 'Avant' : 'Arrière')}${okF(f) && f !== CTR.side ? ' ✓' : ''}</button>`).join('')}</div>`;
    const lit = !rt && attendCarte(), li = CTR.lien;
    const ok = rt ? (res && !res.bad ? `<button class="btn primary" data-vc="garder">${motGarder()}</button>` : '') : li ? (res && !res.bad ? `<button class="btn primary" data-vc="envoyer">${F(li.mien ? 'Mettre à jour mon lien' : 'Envoyer mon avis')}</button>` : '') : lit ? `<button class="btn primary" disabled>${F('Lecture de la carte…')}</button>` : res && !res.bad ? `<button class="btn primary" data-act="ctrok">${F(autre === 'recto' ? 'C’est bon, à l’avant' : autre ? 'C’est bon, à l’arrière' : 'C’est bon, voir le résultat')}</button>` : '';
    // Carte reconnue : son type (e-Card, sans bordure…) vient d'elle, on ne le demande plus (17/12/2026 : « t'avais pas dit
    // qu'on les détectait ? ») ; le lien reste quand la carte n'est pas reconnue, ou pour dire qu'elle est mesurée en e-Card.
    const inconnue = CTR.scan && !rt && !lit && !CTR.key && window.CallItScanner && CallItScanner.choisirCarte;
    const vcI = `<button class="vc-i" data-vc="regle" aria-label="${F('Comment cette carte est mesurée')}">${icon('info', 18)}</button>`;
    const type = lit || li ? '' : CTR.side === 'recto' && window.CallItOr && CallItOr.doute(CTR.img) ? `<div class="small vc-type vc-regle">${F('Bordure peu visible : vérifie les traits.')}${vcI}</div>` : CTR.side === 'recto' && window.CallItOr && CallItOr.deduit() ? `<div class="small vc-type vc-regle">${F(CallItOr.deduit())}${vcI}</div>` : regleDe() ? `<div class="small vc-type vc-regle">${F(CTR.type === 'ecard' ? 'e-Card / cristal' : 'Bordure devinée grâce au dessin.')}${vcI}</div>` : CTR.side === 'recto' && inconnue && !typeOuvert ? `<div class="small vc-type">${F('Carte pas reconnue')} · <button class="linkbtn" data-vc="choisir">${F('Choisir la carte')}</button> · <button class="linkbtn" data-vc="type">${F('Changer le type')}</button></div>` : CTR.side === 'recto' && (typeOuvert || !CTR.key || CTR.type === 'ecard' || (!seul && !CTR.recCle)) ? (typeOuvert ? ctrType() : `<div class="small vc-type">${F(CTR.type === 'ecard' ? 'Mesurée comme une e-Card : la gauche et le bas sont plus larges par design.' : 'Carte sans bordure ou e-Card ?')} <button class="linkbtn" data-vc="type">${F('Changer le type')}</button></div>`) : '';
    const ph = `<div class="vg-photo">${photo()}</div>`;
    return `<div class="top top-start vg-top">${backBtn()}<h1 class="${deux ? 'sr' : 'title'}">${F('Centrage')}</h1>${tog}<span class="vg-site" data-noi18n>${logo(20)}<small>callitcards.com</small></span></div>
    <div class="pad vc vg${type || !seul ? ' vg-t' : ''}">${etapes(1)}${live()}
      ${barre(ph)}
      <div class="vg-go">${!ok || lit || li || rt || autre ? ok : `<button class="btn primary" data-vc="lien">${F('Copier le lien')}</button><button class="btn soft" data-vc="copier">${F('Copier l’image')}</button><button class="btn soft" data-act="ctrok">${F('Suivant')}</button>`}</div>${seul ? type : `<div class="vg-bas">${type}<div class="small vc-type"><label class="linkbtn">${F('Choisir une autre photo')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label></div></div>`}
    </div>${tabs('')}`;
  }

  /* Le petit « i » (30/12/2026) : seulement sur les cartes qui ont une règle de mesure à elles, avec sa propre photo.
     Le cadre est plein là où il est imprimé, en pointillé là où il est déduit. */
  const regleDe = () => CTR.side !== 'recto' ? '' : CTR.type === 'ecard' ? 'ecard' : (window.CallItOr && CallItOr.famille()) || '';
  function regle() {
    const f = regleDe(), L = CTR.L; if (!f || !L) return;
    const d = document.createElement('dialog'), w = L[3] - L[0], h = L[7] - L[4], pc = (a, b) => (a - b) * 100;
    const pourquoi = f === 'ecard' ? F('Sur ces cartes, le cadre est décalé exprès : on compare le haut à la droite et la gauche au bas, comme les sociétés de gradation.')
      : f === 'or' ? F('Sur les cartes dorées, la bordure est de l’or sur de l’or.') : f === 'VMAX' ? F('Sur les VMAX, la bordure s’efface vers le haut.') : f === 'V' || f === 'VSTAR' ? F('Sur les {0}, le logo et les reflets cachent une partie de la bordure.', f) : F('Sur les {0}, le Pokémon et les effets débordent sur la bordure.', f);
    d.className = 'sheet vc-regle-s';
    /* Le haut, en gros plan (30/12/2026 : « c'est quoi les indications qui permettent de regarder la ligne du haut ») : le même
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
  /* Étiquette de boîtier (04/12/2026 : le bloc recto/verso + notes était « très plat ») : en haut le nom de la
     carte et la note PSA au mieux en grand, puis recto et verso en grand, puis BGS, CGC et la cote. Prend la place de
     l'image du résultat quand elle n'a pas pu se faire (imageResultat). */
  function dalle(sansModif) {
    const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return '';
    const G = ctrGrades(rr, rv), n = x => x.toLocaleString(LOCALE);
    const c = CTR.key && BYKEY.get(CTR.key), q = c ? ctrCote(c) : null, nom = c ? cardName(c) : F('Ta carte');
    const face = f => {
      const src = imgOf(f), r = f === 'recto' ? rr : rv; if (!src || !r) return '';
      return `<div class="vd-f"><span class="vd-img"><img src="${ctrSrc(src)}" alt="">${(LOf(f) || []).map((v, i) => `<i class="vd-t ${i < 4 ? 'v' : 'h'} ${i % 4 === 0 || i % 4 === 3 ? 'out' : 'in'}" style="${i < 4 ? 'left' : 'top'}:${v}%"></i>`).join('')}</span><span class="small">${F(f === 'recto' ? 'Avant' : 'Arrière')}</span>
        <span class="vd-m" title="${F(r.labs[0])}"><i aria-hidden="true">↔</i><b class="num">${r.lr}/${100 - r.lr}</b></span><span class="vd-m" title="${F(r.labs[1])}"><i aria-hidden="true">↕</i><b class="num">${r.tb}/${100 - r.tb}</b></span>${sansModif ? '' : `<button class="linkbtn" data-vc="modif" data-v="${f}">${F('Modifier')}</button>`}</div>`;
    };
    const chip = (t, v) => `<span class="vd-chip">${t} <b>${v}</b></span>`;
    const bgs = G.bgs == null ? '' : chip('BGS', G.bgs ? n(G.bgs) : '&lt;8');
    const cgc = G.cgc == null ? '' : chip('CGC', G.cgc === 10 ? '10' : G.cgc === 9 ? '9' : '&lt;9');
    const tag = G.tag == null ? '' : chip('TAG', G.tag ? n(G.tag) : '&lt;' + n(8.5));
    const mid = `<b class="ctr-mid">${F('limite')}</b>`;
    const bl = G.bl === 'oui' ? F('Black Label possible côté centrage : 50/50 à l’avant.') : G.bl === 'limite' ? F('Black Label : {0}. Il faut 50/50 à l’avant dans les deux sens, ici {1}.', mid, G.fw) : G.bl === 'front' ? F('Pas de Black Label : il faut 50/50 à l’avant, ici {0}.', G.fw) : G.bl === 'back' ? F('Pas de Black Label : il faut 55/45 à l’arrière, ici {0}.', G.bw) : '';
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
  // Le résultat est l'image que l'on partage (30/12/2026 : « c'est l'ancien »), la même sur la page de l'Analyse
  let IM = { k: '', url: '' }, LIEN = null;
  const imCle = () => [UI, CTR.key, CTR.type, ...FACES.map(f => okF(f) ? (LOf(f) || []).join() : '')].join('|');
  // Le lien créé en copiant ou en partageant : l'image à l'écran le montre, tant que la mesure est la même (31/12/2026)
  window.ctrImageLien = l => { LIEN = { k: imCle(), l }; const c = app.querySelector('.vc-image'); if (c) { const g = c.closest('.vc-face-g'), t = document.createElement('div'); t.innerHTML = imageResultat(!g.querySelector('[data-vc="modif"]')); if (IM.url) c.innerHTML = `<img src="${IM.url}" alt="">`; } };
  function imageResultat(sansModif) {
    const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return '';
    const base = imCle(), lien = LIEN && LIEN.k === base ? LIEN.l : null, k = [base, lien ? lien.url : '', ctrIaFaces().length ? 'lue' : window.CallItUsure ? CallItUsure.signe() : ''].join('|');
    if (IM.k !== k) {
      if (IM.url) URL.revokeObjectURL(IM.url); const moi = IM = { k, url: '' };
      ctrImageCentrage(UI, rr, rv, lien).catch(() => null).then(b => { if (IM !== moi) return; if (!b) { moi.rate = true; const g = app.querySelector('.vc-face-g'); if (g) g.outerHTML = imageResultat(sansModif); return; } moi.url = URL.createObjectURL(b); const c = app.querySelector('.vc-image'); if (c) c.innerHTML = `<img src="${moi.url}" alt="">`; });
    }
    if (IM.rate) return `<div class="vc-face-g">${dalle(sansModif)}</div>`; // pas d'image (hors ligne, mémoire pleine) : les chiffres
    return `<div class="vc-face-g"><div class="vc-image">${IM.url ? `<img src="${IM.url}" alt="">` : `<img class="vc-attente" src="${ctrSrc(imgOf(rr ? 'recto' : 'verso'))}" alt="">`}</div>${sansModif ? '' : `<div>${presentes().map(f => `<button class="linkbtn" data-vc="modif" data-v="${f}">${F('Modifier')}${presentes().length > 1 ? ' · ' + F(f === 'recto' ? 'Avant' : 'Arrière') : ''}</button>`).join(' ')}</div>`}</div>`;
  }
  window.ctrImageResultat = imageResultat; // montrée aussi par « Mesurer le centrage » (app/centrage.js) et par la ligne « Centrage » de l'Analyse (app/analyse.js)
  // Usure repérée sur les bordures, sans analyse (usure.js) : les endroits en gros plan, et l'analyse pour en juger
  function blocUsure(bouton) {
    if (!window.CallItUsure || ctrIaFaces().length) return '';
    const l = CallItUsure.pret(); if (!l) { const k = imCle(); CallItUsure.attend().then(r => { if (r.length && imCle() === k && app.querySelector('.vc-image')) render(); }).catch(() => {}); return ''; }
    if (!l.length) return '';
    const v = l.length > 1 ? l.map(x => x.vues[0]) : l[0].vues;
    return `<div class="panel stack vc-grader vc-usure"><b>${F(CallItUsure.phrase(l))}</b><div class="vc-usure-v">${v.map(s => `<img src="${s}" alt="">`).join('')}<div class="sub">${F('Du blanc apparaît dans la bordure. La note peut baisser, même bien centrée.')}</div></div><div class="vc-l">${bouton}<span class="small">${F('Pour une note plus juste.')}</span></div><button type="button" class="linkbtn" data-vc="pasusure">${F('Ce n’est pas de l’usure')}</button></div>`;
  }
  window.ctrBlocUsure = blocUsure;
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
      // Le centrage seul ne dit pas s'il faut grader (17/12/2026 : « avec la pliure ça n'aurait pas de sens ») :
      // tant que les défauts n'ont pas été regardés, on propose l'analyse, pas un verdict. Le jury des Graders est juste dessous.
      if (A && !A.vide && !A.N) { sansEtat = true; grader = `<div class="panel stack vc-grader" style="gap:6px"><b>${F('À grader ?')}</b><div class="sub">${F('Le centrage seul ne le dit pas. Regarde d’abord ses défauts : un pli change tout.')}</div><div class="vc-l" style="margin-top:8px">${ana.replace('class="btn"', 'class="btn primary"')}<span class="small">${F(ok || membre() ? 'Coins, bords, surface et note, puis une page à partager.' : 'Coins, bords, surface et note · compte gratuit.')}</span></div></div>`; }
      else if (A && !A.vide) grader = `<div class="ag-verdict ${A.cls} mc-verdict vc-grader"><div class="small">${F('À grader ?')}</div><b class="ag-big">${F(A.verdict)}</b><div class="ag-why">${A.why}</div><a class="btn small" href="#/a-grader" style="align-self:flex-start;margin-top:8px">${F('Voir le détail')}</a></div>`;
    } catch (e) {}
    const us = blocUsure(ana.replace('class="btn"', 'class="btn primary"')), deja = mesaDeja(); if (deja || us) { grader = deja || us; sansEtat = true; } // carte déjà analysée : c'est l'analyse qui parle de son état
    // Recto seul : le verso se propose ici (20/12/2026 : « il m'a pas proposé de mettre le verso après le recto »).
    // La photo se prend sur place (scanner-carte.js, data-scverso) puis ses traits s'affichent.
    const verso = sc && imgOf('recto') && !imgOf('verso') ? `<div class="vc-l"><label class="btn">${F('Ajouter l’arrière')}<input type="file" accept="image/*" class="sr" data-scverso="1"></label><span class="small">${F('Pour mesurer aussi son centrage.')}</span></div>` : '';
    return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Ton centrage')}</h1></div>
    <div class="pad stack vc">${etapes(2)}
      <div class="vc-deux">${imageResultat()}
      <div class="stack" style="gap:12px">${grader}
        <div class="vc-choix">${choisir}${verso}${ajout}<div class="vc-l">${sauveBtn()}<span class="small">${F(me || membre() ? 'À retrouver dans « Mes analyses ».' : 'Dans « Mes analyses », avec un compte gratuit.')}</span></div>
        <div class="vc-l"><button class="btn${sansEtat ? '' : ' primary'}" data-act="ctrshare">${icon('share', 16)} ${F('Partager mon centrage')}</button><button class="btn" data-vc="copier">${F('Copier')}</button></div>
        ${sansEtat && !deja ? '' : `<div class="vc-l">${ana}<span class="small">${F(ok || membre() ? 'Coins, bords, surface et note, puis une page à partager.' : 'Coins, bords, surface et note · compte gratuit.')}</span></div>`}
        </div>
        ${ctrCaseGraders()}${fiche ? `<div class="vc-choix">${fiche}</div>` : ''}${ctrComment()}</div></div>
    </div>${tabs('')}`;
  }

  /* ---------- Centrage d'un lien partagé (30/12/2026) ---------- */
  /* « Non, je l'ajuste » sur la page d'un lien (« pourquoi tu reprends pas l'écran de l'appli ») : ce même écran, avec la
     photo et les traits du lien. « Envoyer » rapporte les traits à la page, qui les ajoute aux avis (lien-avis.js, retourAppli) :
     rien n'est rangé dans l'appli du visiteur. */
  let lienLu = '';
  addEventListener('hashchange', () => { if (!/^#\/centrage/.test(location.hash)) lienLu = ''; }); // quitté : le même centrage se rouvre
  const lienTraits = v => { const t = String(v || '').split('_').map(Number); return t.length === 8 && t.every(x => x >= -4 && x <= 104) ? t : null; };
  async function lienOuvre(q) {
    const code = q.get('lien'), M = q.get('m') === '4' ? 4 : 0, face = q.get('face') === 'verso' ? 'verso' : 'recto', page = lienPage(code), T = {}, ph = {};
    FACES.forEach(f => { T[f] = lienTraits(q.get(f)); });
    if (!/^[a-z2-9]{5}$/.test(code) || !T[face]) { location.replace(/^[a-z2-9]{5}$/.test(code) ? page : '#/centrage'); return; }
    await Promise.all(FACES.map(async f => { if (T[f]) ph[f] = await lienPhoto(code, f); }));
    if (parseHash().q.get('lien') !== code) return; // parti ailleurs entre-temps
    if (!ph[face]) { toast(F('Lecture impossible. Vérifie ta connexion.')); setTimeout(() => lienRetour(page, true), 1800); return; }
    ctrRepart(); CTR.key = ''; CTR.scan = true; CTR.mode = 'scanner'; CTR.side = face; CTR.img = ph[face]; CTR.L = lienSur(T[face], M); CTR.asp = 63 / 88;
    const a = face === 'recto' ? 'verso' : 'recto'; if (ph[a]) CTR.faces[a] = { img: ph[a], L: lienSur(T[a], M) };
    CTR.lien = { code, M, page, avant: Object.fromEntries(FACES.map(f => [f, (LOf(f) || []).join()])) }; render(); window.scrollTo(0, 0);
  }
  function lienEnvoie() {
    const { code, M, page, avant } = CTR.lien, l = {};
    presentes().forEach(f => { const L = LOf(f), r = ctrResult(L, f); if (r && !r.bad && L.join() !== avant[f]) l[f] = L.map(v => Math.round((v * (100 + 2 * M) / 100 - M) * 100) / 100); });
    if (!Object.keys(l).length) { lienRetour(page); return; } // aucun trait déplacé : ce n'est pas une correction
    try { sessionStorage.setItem('callit.centrageLien', JSON.stringify({ code, face: CTR.side, l })); } catch (e) { toast(F('Lecture impossible. Vérifie ta connexion.')); return; }
    lienRetour(page);
  }
  /* Le propriétaire (30/12/2026 : « pq y a encore écrit partager mon centrage ? ») : son lien est déjà partagé, un seul bouton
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
    lienRetour(page);
  }
  document.addEventListener('callit-ctr-repart', () => { CTR.lien = null; CTR.repris = false; });
  document.addEventListener('click', e => { // la flèche ramène au lien, sans rien envoyer
    if (CTR.lien && parseHash().parts[0] === 'centrage' && e.target.closest && e.target.closest('[data-act="back"]')) { e.preventDefault(); e.stopPropagation(); lienRetour(CTR.lien.page); }
  }, true);

  /* ---------- « Ajuster le centrage » d'une analyse (31/12/2026) ---------- */
  /* « Faut toujours passer sur l'écran du scanner » : la page de l'Analyse ouvre cet écran à son adresse, #/centrage/traits. En partir
     remet les traits et le type d'avant, gardés dans CTR.retouche ; « C'est bon » y met d'abord les nouveaux. */
  const TRAITS = '#/centrage/traits', surTraits = () => location.hash.split('?')[0] === TRAITS;
  let typeVoulu = ''; // type choisi sous l'analyse (« Autre photo ») : posé une fois cet écran là
  const ajuster = v => { typeVoulu = v || ''; location.hash = TRAITS + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); };
  const oublieGestes = () => { if (window.CallItRedresse && CallItRedresse.neuf) CallItRedresse.neuf(); }; // ↶ ne remonte pas avant cet écran
  function gardeAvant(mode) {
    CTR.retouche = { mode, type: [CTR._t, CTR.tm, CTR.prob], side: [CTR.side, ...FACES].find(ctrLue), faces: presentes().map(f => ({ f, img: imgOf(f), L: LOf(f).slice(), ok: okF(f) })) };
    oublieGestes();
  }
  function remetAvant() {
    const R = CTR.retouche; CTR.retouche = null; CTR.mode = R.mode;
    R.faces.forEach(({ f, img, L, ok }) => { if (imgOf(f) !== img) return; if (f === CTR.side) CTR.L = L; else CTR.faces[f].L = L; if (ok) CTR.okd.add(img); });
    [CTR._t, CTR.tm, CTR.prob] = R.type; oublieGestes();
    if (!ctrLue(CTR.side)) ctrFace(R.side); // la page de l'Analyse montre une face lue
    document.dispatchEvent(new Event('change')); // le travail gardé sur l'appareil (redresse.js) reprend ces traits
  }
  /* La lecture se fait sur la carte recadrée par les 4 traits blancs : déplacés pour de bon, elle est à refaire. Les traits verts ne
     changent que le centrage. Une vieille lecture n'a pas gardé ses traits : ce sont ceux d'avant la retouche. */
  const traitsLus = f => ctrLecture(imgOf(f)).L || CTR.retouche.faces.find(x => x.f === f).L;
  const aRefaire = () => !!(window.CallItIA && CallItIA.ready()) && presentes().some(f => ctrLue(f) && !CallItIA.memesBords(traitsLus(f), LOf(f)));
  const motGarder = () => F(aRefaire() ? 'C’est bon, refaire l’analyse' : 'C’est bon, voir l’analyse');
  async function garder(b) {
    const croise = presentes().find(f => { const r = ctrResult(LOf(f), f); return !r || r.bad; }); // traits croisés : l'écran montre cette face et le dit
    if (croise) { if (croise === CTR.side) render(); else ctrFace(croise); return; }
    b.disabled = true;
    const refaire = aRefaire(), A = window.CallItAttente;
    if (refaire) presentes().filter(ctrLue).forEach(f => { ctrLecture(imgOf(f)).L = traitsLus(f); }); // ctrIaRun relit les faces dont les bords ont bougé
    presentes().forEach(f => { CTR.okd.add(imgOf(f)); (CTR.vu = CTR.vu || new Set()).add(imgOf(f)); });
    gardeAvant(CTR.retouche.mode); ctrGarde();
    // L'analyse repart d'ici : la carte s'envole de cet écran et la page change derrière, comme au Scanner
    if (refaire && A) { A.ouvrir({ pre: true, devant: CTR.side, faces: Object.fromEntries(presentes().map(f => [f, { img: imgOf(f), L: LOf(f) }])) }); await A.parti(); }
    const arrive = new Promise(ok => { addEventListener('hashchange', ok, { once: true }); setTimeout(ok, 400); });
    goingBack = true; history.back(); await arrive;
    if (refaire) ctrIaRun().finally(() => { if (A) A.annule(); });
  }
  document.addEventListener('callit-ctr-repart', () => { if (CTR.retouche) CTR.mode = CTR.retouche.mode; CTR.retouche = null; });

  /* ---------- Branchement ---------- */
  function vue(params) { // rien : cet écran-là est dans app/centrage.js (viewCentrage)
    const li = params.get('lien');
    if (li && !(CTR.lien && CTR.lien.code === li)) {
      if (lienLu !== location.hash) { lienLu = location.hash; lienOuvre(params); }
      return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Centrage')}</h1></div><div class="pad small">${F('Chargement…')}</div>${tabs('')}`;
    }
    if (!actif() || !CTR.img || !CTR.L) return '';
    const res = ctrResult(), okd = CTR.okd.has(CTR.img), c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
    if (retouche()) return viewVerifier(c, res);
    if (ctrCourt(res, okd)) return '';
    // « Mesurer le centrage » : « C'est bien elle ? » et le résultat restent ceux de app/centrage.js
    if (!CTR.scan) return ctrQui() || (okd && !res.bad) ? '' : viewVerifier(c, res);
    if (fini()) return viewResultat();
    // La face affichée est déjà validée mais l'autre pas : on passe à l'autre, en la calant d'abord si besoin (08/12/2026)
    if (okd) { const f = FACES.find(x => imgOf(x) && !okF(x)); if (f) setTimeout(async () => { ctrFace(f); if (window.CallItScanner && CallItScanner.calerAvant && await CallItScanner.calerAvant(f)) render(); }, 0); }
    return viewVerifier(c, res);
  }
  window.CallItVerifier = { vue, suivre, ajuster };
  // Après chaque rendu de ces écrans : la loupe, et l'état du bouton ↶ (redresse.js le tient à jour au « change »)
  ecran(function () {
    if (surTraits()) { // rouvert par « Suivant » du navigateur : on repart de l'analyse du moment ; plus d'analyse (page rechargée) : l'adresse simple
      if (!CTR.retouche && ctrLue(CTR.side)) { typeOuvert = !!typeVoulu; gardeAvant(CTR.mode); }
      if (CTR.retouche) CTR.mode = 'retouche'; else history.replaceState(null, '', location.hash.replace(TRAITS, '#/centrage'));
    } else if (CTR.retouche) remetAvant();
    if (CTR.lien && parseHash().q.get('lien') !== CTR.lien.code) { ctrRepart(); CTR.scan = false; lienLu = ''; } // parti ailleurs dans l'appli : la photo du lien n'y reste pas
    return () => { // une fois l'écran dessiné
      if (!app.querySelector('.vc')) return;
      if (typeVoulu && retouche()) { const v = typeVoulu; typeVoulu = ''; setTimeout(() => ctrTypeChoisi(v), 0); }
      loupe();
      setTimeout(() => document.dispatchEvent(new Event('change')), 0);
    };
  });
  /* Glisser dans la loupe (06/12/2026, « on peut faire mieux pour régler les bordures ») : le doigt prend le trait le plus
     proche (bleu ou vert) et le déplace agrandi, donc bien plus finement que sur la petite photo. */
  // Au doigt, comme sur la photo (30/11) : défiler la page ne bouge jamais un trait. Côté gauche/droite, le doigt doit partir
  // sur le côté ; côté haut/bas, il doit rester posé un instant (CTR_HOLD) avant de glisser. Sinon la page défile.
  // 25/12/2026 (« je peux pas bouger au doigt la barre ») : posé sur un trait (à LD_PRISE pixels près), le doigt le prend
  // tout de suite, dans tous les sens. Ailleurs dans la loupe, la page défile toujours.
  const LD_PRISE = 20;
  let LD = null, LP = null; const doigts = new Map(); // LP : deux doigts sur la loupe
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !(e.target.closest && e.target.closest('#vcloupe')) || e.target.closest('.vg-lz')) return;
    doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (doigts.size === 2) { const [a, b] = [...doigts.values()]; if (LD && LD.v0 != null && CTR.L) CTR.L[LD.i] = LD.v0; LD = null; LP = { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), z: LZ }; }
  }, true);
  document.addEventListener('pointermove', e => {
    if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (LP && doigts.size === 2) { e.stopPropagation(); const [a, b] = [...doigts.values()]; zoomLoupe(LP.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / LP.d); }
  }, true);
  const lpFin = e => { doigts.delete(e.pointerId); if (!doigts.size) LP = null; };
  document.addEventListener('pointerup', lpFin, true); document.addEventListener('pointercancel', lpFin, true);
  document.addEventListener('pointerdown', e => {
    const lp = e.target.closest && e.target.closest('#vcloupe'); if (!lp || !CTR.L || !lp._win || LP || e.target.closest('.vg-lz') || (LD && LD.id !== e.pointerId)) return;
    const sd = lp._win.sd, v = sd === 'l' || sd === 'r', [ib, ic] = CTR_SIDE[sd], R = lp.getBoundingClientRect(), size = v ? R.width : R.height;
    const at = (v ? e.clientX - R.left : e.clientY - R.top) / size * lp._win.z + lp._win.x0;
    // Le trait le plus proche ; entre les deux, celui qui est déjà choisi
    const loin = i => Math.abs(CTR.L[i] - at) / lp._win.z * size, px = i => loin(i) * (i === CTR.sel ? 0.6 : 1), i = px(ib) <= px(ic) ? ib : ic;
    const touch = e.pointerType === 'touch', pris = loin(i) <= LD_PRISE;
    LD = { id: e.pointerId, sd, v, i, v0: CTR.L[i], z: lp._win.z, x0: lp._win.x0, size, p: v ? e.clientX : e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp, armed: !touch, tap: touch, pris };
    if (!touch) { e.preventDefault(); try { lp.setPointerCapture(e.pointerId); } catch (er) {} CTR.sel = i; ctrSoft(); }
  });
  // Trait sous le doigt : le premier mouvement ne doit pas lancer le défilement. En Gauche / Droite, monter ou descendre défile.
  document.addEventListener('touchmove', e => { if (LD && (LD.armed || (LD.pris && !LD.v)) && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointermove', e => {
    if (!LD || e.pointerId !== LD.id || !CTR.L) return;
    if (LD.tap) {
      const dx = e.clientX - LD.x, dy = e.clientY - LD.y; if (Math.hypot(dx, dy) < 4) return;
      if (!(LD.v ? Math.abs(dx) > Math.abs(dy) : LD.pris || e.timeStamp - LD.t0 >= CTR_HOLD)) { LD = null; return; } // la page défile
      LD.tap = false; LD.armed = true; LD.p = LD.v ? e.clientX : e.clientY; CTR.sel = LD.i; ctrSoft();
    }
    const p = LD.v ? e.clientX : e.clientY, d = (p - LD.p) / LD.size * LD.z; LD.p = p; const i = CTR.sel;
    CTR.L[i] = Math.max(0, Math.min(100, CTR.L[i] + d));
    const el = document.querySelector(`#ctrwrap [data-i="${i}"]`); if (el) el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
  });
  const ldUp = e => { if (!LD || e.pointerId !== LD.id) return; const tap = LD.tap && e.type === 'pointerup', i = LD.i; LD = null;
    if (tap) CTR.sel = i; // simple appui : choisit le trait le plus proche
    ctrSoft(); document.dispatchEvent(new Event('change')); };
  document.addEventListener('pointerup', ldUp); document.addEventListener('pointercancel', ldUp);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-vc]'); if (!b) return;
    const a = b.dataset.vc;
    if (a === 'ajuster') { ajuster(); return; }
    if (!actif()) return;
    if (a === 'garder') { garder(b); return; }
    if (a === 'regle') { regle(); return; }
    if (a === 'envoyer') { b.disabled = true; if (CTR.lien.mien) lienMaj(b); else lienEnvoie(); return; }
    /* 29/12/2026 (beaucoup partagent une capture d'écran, « juste un bouton copier et puis ça verrouille tout de suite le
       centrage ») : l'image ou le lien se copie avec les traits du moment, sans quitter l'écran. */
    if (a === 'copier' || a === 'lien') { const avant = new Set(CTR.okd), verif = !!app.querySelector('.vg'); if (verif) CTR.okd.add(CTR.img);
      const rr = agFace('recto'), rv = agFace('verso'); if (verif && typeof ctrGarde === 'function') ctrGarde();
      if (a === 'copier') ctrCopieCentrage(rr, rv);
      else { const lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI, img = CTR.img, L = CTR.L.join(), valide = new Set(CTR.okd);
        ctrCopieLien(rr, rv, b).then(async l => { if (!l) return; const bl = await ctrShareImage(lang, rr, rv, l).catch(() => null); if (CTR.img !== img || CTR.L.join() !== L) return; // traits changés entre-temps : cette image ne va plus avec ce lien
          if (bl) ctrLinkImage(l, bl, lang, rr, rv); const o = CTR.okd; CTR.okd = valide; ctrLinkFaces(l); CTR.okd = o; }); }
      if (verif) CTR.okd = avant; return; } // on reste sur l'écran : « Suivant » mène au résultat
    if (a === 'cote') { if (ctrSideOf(CTR.sel) === b.dataset.v) return; CTR.sel = CTR_SIDE[b.dataset.v][CADRE(CTR.sel) ? 1 : 0]; document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === CTR.sel)); WIN = null; if (window.CallItCourbe) CallItCourbe.va('', 0.5); ctrLoupe(); return; }
    if (a === 'courbe') { glisse(document.getElementById('vcloupe')); WIN = null; CallItCourbe.bascule(); return; }
    if (a === 'lz' && window.CallItCourbe && CallItCourbe.zoom(+b.dataset.v)) return;
    if (a === 'lz') { zoomLoupe(+b.dataset.v > 0 ? LZ * 1.6 : LZ / 1.6); return; }
    if (a === 'pasusure') { CallItUsure.retirer(); render(); return; }
    if (a === 'choisir') CallItScanner.choisirCarte();
    else if (a === 'type') { typeOuvert = true; render(); }
    else if (a === 'ajout') { if (CTR.key && typeof quickAdd === 'function') { quickAdd(CTR.key); const n = collection[collection.length - 1]; if (n && n.key === CTR.key) CTR.itemId = n.id; if (typeof ctrGarde === 'function') ctrGarde(); render(); } }
    else if (a === 'remplace') { const it = [...collection].reverse().find(x => x.key === CTR.key); if (it && typeof ctrGarde === 'function') { CTR.itemId = it.id; CTR.gardeVu = false; ctrGarde(); render(); } }
    else if (a === 'modif') { const f = b.dataset.v; ctrFace(f); CTR.okd.delete(CTR.img); render(); window.scrollTo(0, 0); }
  });
  document.addEventListener('callit-ctr-repart', () => { typeOuvert = false; }); // nouvelle carte : choix du type refermé
  window.addEventListener('resize', () => { if (app.querySelector('.vc')) loupe(); });
})();
